import { describe, expect, it } from "vitest";
import { GAME } from "./config";
import {
  arrayOutput, boardCells, canPlace, cultMultiplier, geoBonus, grantArrayPiece, pieceCells,
  pieceDefs, rotatedCells, sanitizeArrayState, seatedEmployees, startingArrayState,
} from "./array";
import type { ArrayPiece, ArrayState } from "./array";

const A = GAME.array;
const at = (id: string, defId: string, x: number, y: number, rotation = 0, employeeId?: number): ArrayPiece => ({
  id, defId, cell: { x, y }, rotation, ...(employeeId === undefined ? {} : { employeeId }),
});
const state = (...pieces: ArrayPiece[]): ArrayState => ({ pieces });
const power = (id: string) => pieceDefs.find((p) => p.id === id)!.power;

describe("聚灵阵：阵盘与形状件", () => {
  it("阵盘随酒楼等级扩大，坐标集合从 (0,0) 起且固定不重排", () => {
    expect([1, 3, 6, 10, 15, 99].map((l) => boardCells(l).length)).toEqual([9, 16, 25, 36, 56, 56]);
    expect(boardCells(1)[0]).toEqual({ x: 0, y: 0 });
    expect(boardCells(15)).toContainEqual({ x: 7, y: 6 });
  });

  it("90° 四向旋转，不做镜像；四次转回原形", () => {
    const shape: [number, number][] = [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]];
    expect(rotatedCells(shape, 1)).toEqual(rotatedCells(shape, 1).map((c) => c));
    expect(rotatedCells(shape, 4)).toEqual(rotatedCells(shape, 0));
    expect(new Set(rotatedCells(shape, 0).map((c) => `${c.x},${c.y}`)).size).toBe(shape.length);
    for (const r of [0, 1, 2, 3]) {
      expect(rotatedCells(shape, r).every((c) => c.x >= 0 && c.y >= 0)).toBe(true);
    }
    expect(rotatedCells([[0, 0], [1, 0]], 1)).toEqual([{ x: 0, y: 0 }, { x: 0, y: 1 }]);
  });

  it("落下合法性：全部格子在阵盘内、且不与其它件重叠", () => {
    const s = state(
      at("p1", "zhu", 0, 0), at("p2", "qi", 2, 0, 1),
      { id: "p3", defId: "zhu", cell: null, rotation: 0 },
    );
    expect(canPlace(s, "p3", { x: 2, y: 2 }, 0, 1)).toBe(true); // 3×3 内
    expect(canPlace(s, "p3", { x: 3, y: 0 }, 0, 1)).toBe(false); // 越界
    expect(canPlace(s, "p3", { x: 0, y: 0 }, 0, 1)).toBe(false); // 压到 zhu
    expect(canPlace(s, "p3", { x: 2, y: 2 }, 0, 15)).toBe(true);
    expect(canPlace(s, "nope", { x: 1, y: 1 }, 0, 1)).toBe(false);
    expect(pieceCells(at("p", "qi", 0, 0, 1))).toEqual([{ x: 0, y: 0 }, { x: 0, y: 1 }]);
  });

  it("未摆放件不占格子，越界/重叠的件读档后退回右侧栏", () => {
    expect(startingArrayState().pieces.map((p) => p.defId)).toEqual(A.startPieces);
    const granted = grantArrayPiece(startingArrayState(), "pan");
    expect(granted.pieces[granted.pieces.length - 1]).toEqual({ id: "p4", defId: "pan", cell: null, rotation: 0 });
    expect(grantArrayPiece(startingArrayState(), "nope").pieces.length).toBe(3);
  });
});

describe("聚灵阵：逐件折叠的聚灵总值", () => {
  it("基础值逐件叠加每个聚灵物的效果，蒲垫自己不产出", () => {
    expect(arrayOutput(state())).toBe(A.base);
    expect(arrayOutput(state(at("p1", "cushion", 0, 0)))).toBe(A.base);
    expect(arrayOutput(state(at("p1", "zhu", 0, 0)))).toBe(A.base + power("zhu"));
    expect(arrayOutput(state(at("p1", "cushion", 0, 0), at("p2", "zhu", 1, 0)))).toBe(A.base + power("zhu"));
  });

  it("贴边协同、相合五行、蒲垫贴边、多样形状与塞满格子都是单个件的特效", () => {
    // qi 横放 (0,0)(1,0)，zhu 贴其右端 (2,0)
    const s = state(at("p1", "qi", 0, 0), at("p2", "zhu", 2, 0));
    expect(arrayOutput(s)).toBe(A.base + power("qi") + power("zhu"));
    // ding 占 3 格，按已占阵格数加成
    const ding = state(at("p1", "ding", 0, 0));
    expect(arrayOutput(ding)).toBeCloseTo(A.base + power("ding") * 3);
    // 云纹与同五行的另一块云纹贴边时才有相合加成
    const twoYun = state(at("p1", "yun", 0, 0), at("p2", "yun", 2, 0));
    expect(arrayOutput(twoYun)).toBeCloseTo(A.base + power("yun") * 2);
    expect(arrayOutput(state(at("p1", "yun", 0, 0)))).toBe(A.base);
    // 灵枢按与蒲垫的贴边数加成；星盘按相邻不同形状件数加成
    expect(arrayOutput(state(at("p1", "shu", 0, 0), at("p2", "cushion", 3, 0)))).toBeCloseTo(A.base + power("shu"));
    expect(arrayOutput(state(at("p1", "pan", 0, 0), at("p2", "zhu", 3, 1)))).toBeCloseTo(A.base + power("pan") + power("zhu"));
  });

  it("第一版效果全是加法，折叠顺序与件顺序无关；行优先仍是稳定口径", () => {
    const s = state(
      at("p1", "qi", 0, 0), at("p2", "zhu", 2, 0), at("p3", "ding", 0, 1), at("p4", "cushion", 6, 6),
    );
    const value = arrayOutput(s);
    expect(arrayOutput(state(...[...s.pieces].reverse()))).toBe(value);
    expect(arrayOutput(state(...[...s.pieces].sort((a, b) => b.id.localeCompare(a.id))))).toBe(value);
  });

  it("倍率与地利都边际递减，末端等于各自 cap", () => {
    const rateDelta = [0, 4, 8, 12].map((x) => cultMultiplier(x + 4) - cultMultiplier(x));
    const geoDelta = [0, 4, 8, 12].map((x) => geoBonus(x + 4) - geoBonus(x));
    expect(rateDelta.every((d, i) => i === 0 || d <= rateDelta[i - 1] + 1e-9)).toBe(true);
    expect(geoDelta.every((d, i) => i === 0 || d <= geoDelta[i - 1] + 1e-9)).toBe(true);
    expect(cultMultiplier(0)).toBe(1);
    expect(cultMultiplier(1000)).toBeCloseTo(1 + A.rateCap);
    expect(geoBonus(1000)).toBeCloseTo(A.geoCap);
  });

  it("受益位只认已摆放蒲垫上的指派", () => {
    const s = state(
      at("p1", "cushion", 0, 0, 0, 3), at("p2", "cushion", 2, 2, 0, 7),
      { id: "p3", defId: "cushion", cell: null, rotation: 0, employeeId: 9 },
    );
    expect([...seatedEmployees(s).entries()]).toEqual([[3, "p1"], [7, "p2"]]);
  });
});

describe("聚灵阵：读档清洗", () => {
  it("未知件、重复 id、坏旋转、越界或重叠、无效指派一律清掉", () => {
    const dirty = {
      pieces: [
        { id: "p1", defId: "cushion", cell: { x: 0, y: 0 }, rotation: 0, employeeId: 0 },
        { id: "p1", defId: "zhu", cell: { x: 1, y: 0 } },
        { id: "p2", defId: "nope", cell: { x: 2, y: 2 } },
        { id: "p3", defId: "qi", cell: { x: 9, y: 9 }, rotation: 9 },
        { id: "p4", defId: "zhu", cell: { x: 0, y: 0 } },
        { id: "p5", defId: "cushion", cell: { x: 1, y: 1 }, rotation: 0, employeeId: 999 },
        { id: "p6", defId: "cushion", cell: { x: 2, y: 2 }, rotation: 0, employeeId: 0 },
      ],
    };
    const out = sanitizeArrayState(dirty, 1, new Set([0]));
    expect(out.pieces.map((p) => p.id)).toEqual(["p1", "p3", "p4", "p5", "p6"]);
    expect(out.pieces[0].employeeId).toBe(0);
    expect(out.pieces[1].cell).toBeNull();
    expect(out.pieces[1].rotation).toBe(1);
    expect(out.pieces[2].cell).toBeNull();
    expect(out.pieces[3].employeeId).toBeUndefined();
    expect(out.pieces[4].employeeId).toBeUndefined();
    expect(sanitizeArrayState(null, 15, new Set())).toEqual({ pieces: [] });
  });
});
