// 聚灵阵（纯逻辑，不依赖 Phaser/DOM）：按等级解锁的位点图、局部聚灵值、受益位落点与改阵提交检查。
// 规则口径见 docs/juling-array-design-spec.md 与 docs/adr/0029-juling-array-v1.md、0030-juling-array-progressive-unlock.md。
import { GAME } from "./config";

const A = GAME.array;
/** 缺省等级是全解锁口径（纯规则测试与最终档），场景侧必须显式传当前酒楼等级。 */
const FULL_LEVEL = A.siteThresholds[A.siteThresholds.length - 1].level;

/** 聚灵位 id → 聚灵物 id；一个位点最多一颗聚灵物。 */
export type ArrayLayout = Record<string, string>;
export type SubmitReason = "phase" | "legal" | "balance" | "same";

const siteIds = A.sites.map((s) => s.id);
const siteById = new Map(A.sites.map((s) => [s.id, s]));
const itemById = new Map(A.items.map((it) => [it.id, it]));
const neighbors = new Map<string, string[]>();
for (const [a, b] of A.edges) {
  neighbors.set(a, [...(neighbors.get(a) ?? []), b]);
  neighbors.set(b, [...(neighbors.get(b) ?? []), a]);
}

/** 可用聚灵位数：随酒楼等级平坦扩展，不超过位点总数。 */
export function arraySiteCount(level = FULL_LEVEL): number {
  let n = 0;
  for (const t of A.siteThresholds) if (level >= t.level) n = t.sites;
  return Math.min(siteIds.length, n);
}

/** 当前解锁的聚灵位：固定位点图的前缀，顺序决定受益位探测顺序。 */
export function arraySites(level = FULL_LEVEL): string[] {
  return siteIds.slice(0, arraySiteCount(level));
}

/** 可摆放聚灵物上限：随酒楼等级平坦扩展，不超过可用聚灵位数。 */
export function arrayCap(level: number): number {
  let cap = 0;
  for (const t of A.capThresholds) if (level >= t.level) cap = t.cap;
  return Math.min(arraySiteCount(level), cap);
}

export function layoutIsLegal(layout: ArrayLayout, cap: number, level = FULL_LEVEL): boolean {
  const keys = Object.keys(layout);
  const sites = new Set(arraySites(level));
  if (keys.length > cap) return false;
  return keys.every((k) => sites.has(k) && itemById.has(layout[k]));
}

/** 读档 / 导入专用清洗：未解锁位点、未知位点、未知聚灵物、超上限一律丢，按配置顺序稳定。 */
export function sanitizeArrayLayout(raw: unknown, cap: number, level = FULL_LEVEL): ArrayLayout {
  const rec = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const out: ArrayLayout = {};
  for (const id of arraySites(level)) {
    if (Object.keys(out).length >= cap) break;
    const v = rec[id];
    if (typeof v === "string" && itemById.has(v)) out[id] = v;
  }
  return out;
}

export function layoutsEqual(a: ArrayLayout, b: ArrayLayout): boolean {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => b[k] === a[k]);
}

function hopsFrom(from: string, allowed: Set<string>): Map<string, number> {
  const hops = new Map<string, number>([[from, 0]]);
  const queue = [from];
  for (let i = 0; i < queue.length; i++) {
    const d = hops.get(queue[i])!;
    for (const next of neighbors.get(queue[i]) ?? []) {
      if (hops.has(next) || !allowed.has(next)) continue;
      hops.set(next, d + 1);
      queue.push(next);
    }
  }
  return hops;
}

/** 图半径内的可达子图：跳数 ≤ radius（含所在位），与像素距离无关；只走可用聚灵位。 */
export function reachable(from: string, radius: number, level = FULL_LEVEL): string[] {
  return [...hopsFrom(from, new Set(arraySites(level)))].filter(([, hop]) => hop <= radius).map(([id]) => id);
}

/** 某个受益位上的局部聚灵值；不同受益位分别保留，不压成全局标量。 */
export function localValue(layout: ArrayLayout, at: string, level = FULL_LEVEL): number {
  const sites = arraySites(level);
  if (!sites.includes(at)) return 0;
  const allowed = new Set(sites);
  let sum = 0;
  for (const [siteId, itemId] of Object.entries(layout)) {
    const item = itemById.get(itemId);
    const site = siteById.get(siteId);
    if (!item || !site || !allowed.has(siteId)) continue;
    const hop = hopsFrom(siteId, allowed).get(at);
    if (hop === undefined || hop > item.radius) continue;
    sum += item.power * Math.pow(A.decay, hop) * (site.element === item.element ? 1 + A.matchBonus : 1);
  }
  return Math.min(A.localCap, sum);
}

export function localValues(layout: ArrayLayout, sites: string[], level = FULL_LEVEL): Record<string, number> {
  return Object.fromEntries(sites.map((id) => [id, localValue(layout, id, level)]));
}

function curve(points: [number, number][], x: number): number {
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return points[points.length - 1][1];
}

/** 长线修为：该受益位对应的修炼速度倍率。 */
export function cultMultiplier(local: number): number {
  return 1 + curve(A.rateCurve, local);
}

/** 突破冲刺：该受益位对应的地利成数增量（已含 cap 与边际递减）。 */
export function geoBonus(local: number): number {
  return curve(A.geoCurve, local);
}

/** 按最终档位点数挑的步长；早期档位不保证互质，单射由线性探测保证。 */
const SEAT_STRIDE = 5;

/** 受益位落点：员工 id 升序 + 线性探测，单射且与指派顺序、视觉显隐无关；只落可用聚灵位。 */
export function beneficiarySites(ids: number[], level = FULL_LEVEL): Record<number, string> {
  const sites = arraySites(level);
  const used = new Set<string>();
  const out: Record<number, string> = {};
  for (const id of [...new Set(ids)].sort((a, b) => a - b)) {
    const start = ((id * SEAT_STRIDE) % sites.length + sites.length) % sites.length;
    for (let k = 0; k < sites.length; k++) {
      const site = sites[(start + k) % sites.length];
      if (used.has(site)) continue;
      used.add(site);
      out[id] = site;
      break;
    }
  }
  return out;
}

/** 改阵提交的四个前置：阶段 → 合法性 → 余额 → 差异；返回 null 才可扣费。 */
export function arraySubmitCheck(ctx: {
  session: string;
  settling: boolean;
  coins: number;
  cost: number;
  cap: number;
  level?: number;
  layout: ArrayLayout;
  current: ArrayLayout;
}): SubmitReason | null {
  if (ctx.session !== "idle" || ctx.settling) return "phase";
  if (!layoutIsLegal(ctx.layout, ctx.cap, ctx.level)) return "legal";
  if (ctx.coins < 0 || ctx.coins < ctx.cost) return "balance";
  if (layoutsEqual(ctx.layout, ctx.current)) return "same";
  return null;
}
