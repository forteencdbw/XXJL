import { describe, expect, it } from "vitest";
import { GAME } from "./config";
import type { RootElement } from "./logic";
import {
  arrayCap, arraySiteCount, arraySites, arraySubmitCheck, beneficiarySites, cultMultiplier, geoBonus, layoutIsLegal,
  layoutsEqual, localValue, localValues, reachable, sanitizeArrayLayout,
} from "./array";
import type { ArrayLayout } from "./array";
import { chanceParts, newCultivation, ratePerMinute } from "./cultivation";

const C = GAME.array;
const CAP = arrayCap(3);
const IDS = C.sites.map((s) => s.id);
const FOUR_ROOT: RootElement[] = ["metal", "wood", "water", "fire"];
const S0 = [0, 1, 2];
const S1 = [0, 1, 2, 3, 4];

// 三份可行摆法（见 docs/adr/0029）：铺开 / 混合 / 集中
const A: ArrayLayout = { s5: "qi", s6: "zhu", s10: "qi", s11: "zhu" };
const B: ArrayLayout = { s0: "qi", s5: "qi", s6: "zhu", s11: "zhu" };
const C_LAYOUT: ArrayLayout = { s0: "zhu", s4: "zhu", s6: "zhu", s11: "zhu" };

/** 长线修为读数：各受益位的修炼速度之和。 */
const rate = (layout: ArrayLayout, ids: number[]) => {
  const seats = beneficiarySites(ids);
  return ids.reduce(
    (sum, id) => sum + ratePerMinute(newCultivation(0, 1), FOUR_ROOT, null, 0, cultMultiplier(localValue(layout, seats[id]))),
    0,
  );
};
/** 突破成数读数：瓶颈角色（id 0）受益位经地利进入拆解后的值。 */
const geo = (layout: ArrayLayout, ids: number[]) => {
  const parts = chanceParts({
    c: newCultivation(0, 1), root: FOUR_ROOT, element: "earth", guardianRealms: [], meridianPills: 0,
    now: 0, geo: geoBonus(localValue(layout, beneficiarySites(ids)[0])),
  });
  return parts.find((p) => p.label === "地利")!.value;
};
type Reading = { rate: number; geo: number };
const reading = (layout: ArrayLayout, ids: number[]): Reading => ({ rate: rate(layout, ids), geo: geo(layout, ids) });
/** 只在测试里判定两维压倒，生产代码没有评分、权重或求解器。 */
const dominates = (a: Reading, b: Reading) =>
  a.rate >= b.rate && a.geo >= b.geo && (a.rate > b.rate || a.geo > b.geo);

const check = (over: Partial<Parameters<typeof arraySubmitCheck>[0]> = {}) =>
  arraySubmitCheck({
    session: "idle", settling: false, coins: 100, cost: C.resetCost, cap: CAP,
    layout: A, current: B, ...over,
  });

describe("聚灵阵：规格验收", () => {
  it("场景 1 平稳期长线修为：三份摆法都在 Pareto 前线，互不压倒", () => {
    const [a, b, c] = [A, B, C_LAYOUT].map((l) => reading(l, S0));
    expect(a.rate).toBeGreaterThan(b.rate);
    expect(b.rate).toBeGreaterThan(c.rate);
    expect(c.geo).toBeGreaterThan(b.geo);
    expect(b.geo).toBeGreaterThan(a.geo);
    expect(dominates(a, b)).toBe(false);
    expect(dominates(b, a)).toBe(false);
    expect(dominates(a, c)).toBe(false);
    expect(dominates(c, a)).toBe(false);
    expect(dominates(b, c)).toBe(false);
    expect(dominates(c, b)).toBe(false);
    expect(check()).toBeNull(); // 经营 gate 通过
  });

  it("场景 2 瓶颈期突破冲刺：读数不变，目的只换关注的一维", () => {
    const parts = [A, B, C_LAYOUT].map((l) => reading(l, S0));
    expect(parts[2].geo).toBeGreaterThan(parts[1].geo);
    expect(parts[2].geo).toBeLessThanOrEqual(C.geoCap);
    expect(parts.every((p) => p.geo >= 0)).toBe(true);
    expect(chanceParts({ c: newCultivation(0, 1), root: FOUR_ROOT, element: "earth", guardianRealms: [], meridianPills: 0, now: 0 })
      .find((p) => p.label === "地利")!.value).toBe(0);
  });

  it("场景 3 结算后经营压力：付费改阵被挡，两维读数一个都没变", () => {
    const before = [A, B, C_LAYOUT].map((l) => reading(l, S0));
    expect(check({ coins: C.resetCost - 1 })).toBe("balance");
    expect(check({ coins: -1 })).toBe("balance");
    expect([A, B, C_LAYOUT].map((l) => reading(l, S0))).toEqual(before);
    expect(check({ session: "running" })).toBe("phase");
    expect(check({ settling: true })).toBe("phase");
  });

  it("一次指派周期跃迁后，旧摆法仍可行、自身不降，但被已有可行摆法压倒", () => {
    const a0 = reading(A, S0);
    const a1 = reading(A, S1);
    const b1 = reading(B, S1);
    expect(check({ layout: B, current: A })).toBeNull(); // gate 仍全过，失效来自「被压倒」
    expect(a1.rate).toBeGreaterThanOrEqual(a0.rate);
    expect(a1.geo).toBe(a0.geo);
    expect(dominates(b1, a1)).toBe(true);
    expect(dominates(a1, b1)).toBe(false);
    expect(dominates(a1, reading(C_LAYOUT, S1))).toBe(false);
    // 落点单射、稳定，多出的角色不改变已有角色的落点
    expect(beneficiarySites(S1)).toEqual({ 0: "s0", 1: "s5", 2: "s10", 3: "s3", 4: "s8" });
    expect(beneficiarySites([0, ...Array.from({ length: 11 }, (_, i) => i + 1)])).toEqual({
      ...beneficiarySites(S1), 5: "s1", 6: "s6", 7: "s11", 8: "s4", 9: "s9", 10: "s2", 11: "s7",
    });
    expect(new Set(Object.values(beneficiarySites(S1))).size).toBe(S1.length);
  });
});

describe("聚灵阵：规则边界", () => {
  it("图半径是跳数可达子图，局部值按受益位分别保留且有上限", () => {
    const r1 = reachable("s0", 1);
    const r2 = reachable("s0", 2);
    expect(r1).toContain("s0");
    expect(r2.length).toBeGreaterThan(r1.length);
    expect(r1.every((id) => r2.includes(id))).toBe(true);
    const vals = localValues(C_LAYOUT, IDS);
    expect(Object.keys(vals)).toEqual(IDS);
    expect(new Set(Object.values(vals)).size).toBeGreaterThan(1);
    expect(Object.values(vals).every((v) => v >= 0 && v <= C.localCap)).toBe(true);
    expect(localValue(C_LAYOUT, "nope")).toBe(0);
  });

  it("倍率与地利都边际递减，末端等于各自 cap", () => {
    const rateDelta = [0, 1, 2, 3].map((i) => cultMultiplier(i + 1) - cultMultiplier(i));
    const geoDelta = [0, 1, 2, 3].map((i) => geoBonus(i + 1) - geoBonus(i));
    expect(rateDelta.every((d, i) => i === 0 || d <= rateDelta[i - 1] + 1e-9)).toBe(true);
    expect(geoDelta.every((d, i) => i === 0 || d <= geoDelta[i - 1] + 1e-9)).toBe(true);
    expect(cultMultiplier(C.localCap + 10)).toBeCloseTo(1 + C.rateCap);
    expect(geoBonus(C.localCap + 10)).toBeCloseTo(C.geoCap);
  });

  it("可用聚灵位按等级解锁前缀，规则层与合法性只认前缀", () => {
    expect([1, 2, 3, 6, 10, 99].map(arraySiteCount)).toEqual([3, 3, 5, 8, 12, 12]);
    expect([1, 3, 6, 10].map(arraySites)).toEqual([IDS.slice(0, 3), IDS.slice(0, 5), IDS.slice(0, 8), IDS]);
    expect([1, 2, 3, 6, 10, 99].every((l) => arrayCap(l) <= arraySiteCount(l))).toBe(true);
    expect(reachable("s0", 9, 1)).toEqual(["s0", "s1", "s2"]);
    expect(localValue({ s4: "zhu" }, "s0", 1)).toBe(0);
    expect(localValue({ s4: "zhu" }, "s0")).toBeGreaterThan(0);
    expect(sanitizeArrayLayout({ s0: "zhu", s5: "qi" }, 4, 1)).toEqual({ s0: "zhu" });
    expect(layoutIsLegal({ s5: "qi" }, 4, 1)).toBe(false);
    expect(layoutIsLegal({ s5: "qi" }, 4)).toBe(true);
    expect(check({ layout: { s5: "qi" }, level: 1 })).toBe("legal");
  });

  it("受益位只落可用聚灵位，单射且人数超过位点时落不到的人不受益", () => {
    const ids = Array.from({ length: 8 }, (_, i) => i);
    for (const level of [1, 3, 6, 10]) {
      const seats = beneficiarySites(ids, level);
      expect(Object.keys(seats).length).toBe(Math.min(ids.length, arraySiteCount(level)));
      expect(new Set(Object.values(seats)).size).toBe(Object.keys(seats).length);
      expect(Object.values(seats).every((s) => arraySites(level).includes(s))).toBe(true);
    }
    expect(beneficiarySites(ids)).toEqual(beneficiarySites(ids, 10));
  });

  it("容量随等级平坦扩展且不超位点数；清洗只给读档用", () => {
    expect([1, 2, 3, 6, 10, 99].map(arrayCap)).toEqual([2, 2, 4, 6, 8, 8]);
    expect(arrayCap(99)).toBeLessThanOrEqual(IDS.length);
    expect(sanitizeArrayLayout({ s0: "zhu", bogus: "qi", s5: "nope", s6: 7 }, CAP)).toEqual({ s0: "zhu" });
    expect(sanitizeArrayLayout(A, 2)).toEqual({ s5: "qi", s6: "zhu" });
    expect(layoutIsLegal(A, CAP)).toBe(true);
    expect(layoutIsLegal({ s5: "qi", s6: "zhu", s10: "qi", bogus: "zhu" }, CAP)).toBe(false);
    expect(layoutIsLegal(A, 2)).toBe(false);
    expect(layoutsEqual(A, { s11: A.s11, s10: A.s10, s6: A.s6, s5: A.s5 })).toBe(true);
    expect(layoutsEqual(A, B)).toBe(false);
  });

  it("提交顺序是阶段 / 合法性 / 余额 / 差异，完全相同算空操作", () => {
    expect(check({ session: "running", coins: -1, layout: { bogus: "qi" }, current: A })).toBe("phase");
    expect(check({ coins: -1, layout: { bogus: "qi" }, current: A })).toBe("legal");
    expect(check({ coins: -1, current: A })).toBe("balance");
    expect(check({ current: A })).toBe("same");
    expect(check()).toBeNull();
  });
});
