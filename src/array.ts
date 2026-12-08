// 聚灵阵（纯逻辑，不依赖 Phaser/DOM）：阵格坐标、形状件旋转与摆放合法性、逐件折叠的聚灵总值、读档清洗。
// 规则口径见 docs/adr/0031-juling-array-grid-packing.md。
import { GAME } from "./config";
import type { RootElement } from "./logic";

const A = GAME.array;

export type ArrayEffectKind = "none" | "flat" | "adjacent" | "occupied" | "affinity" | "seatEdge" | "variety";
export type Cell = { x: number; y: number };

export interface ArrayPieceDef {
  id: string;
  name: string;
  /** 相对锚点的格子；rotation 按 90° 四向旋转 */
  cells: [number, number][];
  element: RootElement;
  effect: ArrayEffectKind;
  power: number;
}

/** 一件独立获得的聚灵物或蒲垫；cell 为 null 时未摆放（在右侧栏）。 */
export interface ArrayPiece {
  id: string;
  defId: string;
  cell: Cell | null;
  rotation: number;
  /** 只有蒲垫能指派一名人物 */
  employeeId?: number | null;
}

export interface ArrayState {
  pieces: ArrayPiece[];
}

export const CUSHION_ID = "cushion";
export const pieceDefs = A.pieces as ArrayPieceDef[];
const defById = new Map(pieceDefs.map((d) => [d.id, d]));
const DIRS: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export const cellKey = (c: Cell): string => `${c.x},${c.y}`;

/** 阵盘 = 一组可用阵格坐标；本期由矩形档位生成，以后可直接换成任意格子集合（异形盘）。 */
export function boardCells(level: number): Cell[] {
  let cols = 0;
  let rows = 0;
  for (const t of A.boardThresholds) if (level >= t.level) { cols = t.cols; rows = t.rows; }
  const out: Cell[] = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) out.push({ x, y });
  return out;
}

/** 90° 四向旋转后归一化到 (0,0) 起；不做镜像翻转。 */
export function rotatedCells(cells: [number, number][], rotation: number): Cell[] {
  const r = ((rotation % 4) + 4) % 4;
  const turned = cells.map(([x, y]) => {
    switch (r) {
      case 1: return { x: -y, y: x };
      case 2: return { x: -x, y: -y };
      case 3: return { x: y, y: -x };
      default: return { x, y };
    }
  });
  const minX = Math.min(...turned.map((c) => c.x));
  const minY = Math.min(...turned.map((c) => c.y));
  return turned.map((c) => ({ x: c.x - minX, y: c.y - minY }));
}

export function pieceCells(p: ArrayPiece): Cell[] {
  const def = defById.get(p.defId);
  if (!def || !p.cell) return [];
  return rotatedCells(def.cells, p.rotation).map((c) => ({ x: p.cell!.x + c.x, y: p.cell!.y + c.y }));
}

/** 松手落下的合法性：全部格子在阵盘内、且不与其它件重叠。 */
export function canPlace(state: ArrayState, pieceId: string, cell: Cell, rotation: number, level: number): boolean {
  const piece = state.pieces.find((p) => p.id === pieceId);
  const def = piece && defById.get(piece.defId);
  if (!def) return false;
  const board = new Set(boardCells(level).map(cellKey));
  const occupied = new Set<string>();
  for (const other of state.pieces) if (other.id !== pieceId) for (const c of pieceCells(other)) occupied.add(cellKey(c));
  const cells = rotatedCells(def.cells, rotation).map((c) => ({ x: cell.x + c.x, y: cell.y + c.y }));
  return cells.every((c) => board.has(cellKey(c)) && !occupied.has(cellKey(c)));
}

interface EffectContext {
  neighbors: ArrayPieceDef[];
  occupied: number;
  seatEdges: number;
}

/** 第一版全是加法类效果，折叠在数学上与顺序无关；顺序仍为后续非交换效果保留。 */
function effectDelta(def: ArrayPieceDef, ctx: EffectContext): number {
  switch (def.effect) {
    case "flat": return def.power;
    case "adjacent": return def.power * ctx.neighbors.length;
    case "occupied": return def.power * ctx.occupied;
    case "affinity": return def.power * ctx.neighbors.filter((n) => n.element === def.element).length;
    case "seatEdge": return def.power * ctx.seatEdges;
    case "variety": return def.power * ctx.neighbors.filter((n) => n.id !== def.id).length;
    default: return 0;
  }
}

/**
 * 聚灵总值：基础值依次过每个已摆放件（锚点阵格行优先）的聚灵效果。
 * 上下文只含该件自身、贴边件、蒲垫位置与已占阵格数，不读员工属性。
 */
export function arrayOutput(state: ArrayState): number {
  const infos = state.pieces
    .filter((p) => p.cell && defById.has(p.defId))
    .sort((a, b) => a.cell!.y - b.cell!.y || a.cell!.x - b.cell!.x || a.id.localeCompare(b.id))
    .map((piece) => ({ piece, def: defById.get(piece.defId)!, cells: pieceCells(piece) }));
  const occupied = infos.reduce((n, i) => n + i.cells.length, 0);
  const cushionCells = new Set<string>();
  for (const i of infos) if (i.def.id === CUSHION_ID) for (const c of i.cells) cushionCells.add(cellKey(c));
  const byCell = new Map<string, number>();
  infos.forEach((i, idx) => i.cells.forEach((c) => byCell.set(cellKey(c), idx)));

  let value = A.base;
  infos.forEach((i, idx) => {
    const neighborIdx = new Set<number>();
    let seatEdges = 0;
    for (const c of i.cells) {
      for (const [dx, dy] of DIRS) {
        const n = { x: c.x + dx, y: c.y + dy };
        const j = byCell.get(cellKey(n));
        if (j !== undefined && j !== idx) neighborIdx.add(j);
        if (cushionCells.has(cellKey(n))) seatEdges++;
      }
    }
    value += effectDelta(i.def, { neighbors: [...neighborIdx].map((j) => infos[j].def), occupied, seatEdges });
  });
  return value;
}

function curve(points: [number, number][], x: number): number {
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return points[points.length - 1][1];
}

/** 全员共享的修炼速度倍率。 */
export function cultMultiplier(output: number): number {
  return 1 + curve(A.rateCurve, output);
}

/** 突破冲刺的地利成数增量。 */
export function geoBonus(output: number): number {
  return curve(A.geoCurve, output);
}

/** 已摆放蒲垫上的员工 id → 该蒲垫件 id。 */
export function seatedEmployees(state: ArrayState): Map<number, string> {
  const out = new Map<number, string>();
  for (const p of state.pieces) {
    if (p.cell && p.defId === CUSHION_ID && typeof p.employeeId === "number") out.set(p.employeeId, p.id);
  }
  return out;
}

/** 读档 / 导入专用清洗：未知件、重复 id、坏旋转、越界或重叠、无效指派一律清掉。 */
export function sanitizeArrayState(raw: unknown, level: number, staffIds: Set<number>): ArrayState {
  const root = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const list = Array.isArray(root.pieces) ? root.pieces : [];
  const board = new Set(boardCells(level).map(cellKey));
  const occupied = new Set<string>();
  const seenIds = new Set<string>();
  const usedEmployees = new Set<number>();
  const pieces: ArrayPiece[] = [];
  const rec = (v: unknown) => (v && typeof v === "object" ? (v as Record<string, unknown>) : null);
  for (const entry of list) {
    const r = rec(entry);
    const id = r && typeof r.id === "string" && r.id && !seenIds.has(r.id) ? r.id : null;
    const def = r && typeof r.defId === "string" ? defById.get(r.defId) : undefined;
    if (!r || !id || !def) continue;
    seenIds.add(id);
    const rotation = Number.isInteger(r.rotation) ? (((r.rotation as number) % 4) + 4) % 4 : 0;
    const c = rec(r.cell);
    let cell: Cell | null = null;
    if (c && Number.isInteger(c.x) && Number.isInteger(c.y)) {
      const cand = { x: c.x as number, y: c.y as number };
      const cells = rotatedCells(def.cells, rotation).map((o) => ({ x: cand.x + o.x, y: cand.y + o.y }));
      if (cells.every((k) => board.has(cellKey(k)) && !occupied.has(cellKey(k)))) {
        cell = cand;
        cells.forEach((k) => occupied.add(cellKey(k)));
      }
    }
    let employeeId: number | null = null;
    if (def.id === CUSHION_ID && cell && typeof r.employeeId === "number" && staffIds.has(r.employeeId) && !usedEmployees.has(r.employeeId)) {
      employeeId = r.employeeId;
      usedEmployees.add(employeeId);
    }
    pieces.push({ id, defId: def.id, cell, rotation, ...(employeeId !== null ? { employeeId } : {}) });
  }
  return { pieces };
}

/** 开局赠送的独立件。 */
export function startingArrayState(): ArrayState {
  return { pieces: A.startPieces.filter((id) => defById.has(id)).map((defId, i) => ({ id: `p${i + 1}`, defId, cell: null, rotation: 0 })) };
}

/** 主线任务奖励投放一件形状件；从当前最大编号推出新 id，不写额外计数状态。 */
export function grantArrayPiece(state: ArrayState, defId: string): ArrayState {
  if (!defById.has(defId)) return state;
  const max = state.pieces.reduce((n, p) => Math.max(n, Number(p.id.match(/^p(\d+)$/)?.[1] ?? 0)), 0);
  return { pieces: [...state.pieces, { id: `p${max + 1}`, defId, cell: null, rotation: 0 }] };
}
