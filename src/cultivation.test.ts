import { describe, expect, it } from "vitest";
import { GAME } from "./config";
import {
  REALMS,
  addXp,
  chanceParts,
  chanceTotal,
  dailyElement,
  isBottleneck,
  newCultivation,
  resolveSeclusion,
  sanitizeCultivation,
  settle,
  stageName,
  startSeclusion,
  toCheng,
  weatherBonus,
} from "./cultivation";
import { sanitizeEmployees } from "./logic";
import type { RootElement } from "./logic";

const HOUR = 3_600_000;
const FOUR_ROOT: RootElement[] = ["metal", "wood", "water", "fire"]; // cultRate ×1
const fill = (c: ReturnType<typeof newCultivation>) => addXp(c, REALMS[c.realm].stageNeed * REALMS[c.realm].stages);

describe("修为增长", () => {
  it("小层满了自动升层，名字随层变", () => {
    const c = newCultivation(0);
    expect(stageName(c)).toBe("炼气一层");
    addXp(c, REALMS[0].stageNeed * 2.5);
    expect([c.stage, c.xp]).toEqual([2, REALMS[0].stageNeed * 0.5]);
    expect(stageName(c)).toBe("炼气三层");
    expect(stageName({ realm: 1, stage: 3 })).toBe("筑基圆满");
  });

  it("修满最后一层进入瓶颈，溢出的修为全部转成根基", () => {
    const c = newCultivation(0);
    fill(c);
    expect(isBottleneck(c)).toBe(true);
    expect(c.foundation).toBe(0);
    addXp(c, 50);
    expect(c.foundation).toBe(50);
    expect(c.stage).toBe(REALMS[0].stages - 1);
  });

  it("按墙钟时间结算，速度 = 境界基础 × 灵根倍率", () => {
    const c = newCultivation(0);
    settle(c, FOUR_ROOT, null, HOUR);
    expect(c.xp).toBeCloseTo(REALMS[0].rate);
    const single = newCultivation(0);
    settle(single, ["fire"], null, HOUR);
    expect(single.xp).toBeCloseTo(REALMS[0].rate * GAME.staff.roots[0].cultRate);
  });

  it("离线期间伤势到期：受伤那段降速、之后全速", () => {
    const c = newCultivation(0);
    c.injury = { until: HOUR, severity: 1 };
    settle(c, FOUR_ROOT, null, 2 * HOUR);
    const r = REALMS[0].rate;
    expect(c.xp).toBeCloseTo(r * (1 - GAME.cultivation.injury.slow) + r);
    expect(c.injury).toBeNull();
  });

  it("掌柜指点：境界越高于伙计加得越多，不及伙计则无效", () => {
    const at = (mentor: number) => {
      const c = newCultivation(0);
      settle(c, FOUR_ROOT, mentor, HOUR);
      return c.xp;
    };
    expect(at(0)).toBeGreaterThan(REALMS[0].rate);
    expect(at(2)).toBeGreaterThan(at(0));
    const high = { ...newCultivation(0), realm: 2 };
    settle(high, FOUR_ROOT, 1, HOUR);
    expect(high.xp).toBeCloseTo(REALMS[2].rate);
  });
});

describe("突破成功率", () => {
  const input = (over: Partial<Parameters<typeof chanceParts>[0]> = {}) => {
    const c = newCultivation(0);
    fill(c);
    return { c, root: FOUR_ROOT, element: "earth" as RootElement, guardianRealms: [], meridianPills: 0, now: 0, ...over };
  };

  it("成数向下取整，只有正好 100% 才是十成", () => {
    expect(toCheng(0.93)).toBe(9);
    expect(toCheng(0.9999)).toBe(9);
    expect(toCheng(1)).toBe(10);
    expect(chanceTotal([{ label: "a", value: 0.7 }, { label: "b", value: 0.3 }])).toBe(1);
  });

  it("根基与护脉丹都是边际递减", () => {
    const base = chanceTotal(chanceParts(input()));
    const one = input();
    one.c.foundation = REALMS[0].stageNeed;
    const three = input();
    three.c.foundation = REALMS[0].stageNeed * 3;
    const f1 = chanceTotal(chanceParts(one)) - base;
    const f3 = chanceTotal(chanceParts(three)) - base;
    expect(f1).toBeGreaterThan(0);
    expect(f3 - f1).toBeLessThan(f1);
    const pill = (n: number) => chanceParts(input({ meridianPills: n })).find((p) => p.label === "护脉丹")!.value;
    expect(pill(2) - pill(1)).toBeCloseTo(pill(1) / 2);
  });

  it("天时：本命五行加得最多，相生其次，相克扣分；灵根越杂单日加成越小", () => {
    expect(weatherBonus(["fire"], "fire")).toBeCloseTo(GAME.cultivation.weather.same);
    expect(weatherBonus(["fire"], "wood")).toBeCloseTo(GAME.cultivation.weather.same / 2);
    expect(weatherBonus(["fire"], "water")).toBeCloseTo(-GAME.cultivation.weather.clash);
    expect(weatherBonus(["metal", "wood", "water", "fire", "earth"], "fire")).toBeCloseTo(GAME.cultivation.weather.same / 5);
    expect(dailyElement("2026-12-01")).toBe(dailyElement("2026-12-01"));
  });

  it("经脉受损扣的比感悟补的多：带伤立刻重试一定吃亏", () => {
    const fresh = chanceTotal(chanceParts(input()));
    const c = input().c;
    startSeclusion(c, 0.9, [], 0, () => 0.99);
    expect(resolveSeclusion(c, 0)).toBe(false);
    expect(c.insight).toBe(1);
    expect(c.foundation).toBe(0);
    const retry = chanceTotal(chanceParts(input({ c, now: 0 })));
    expect(retry).toBeLessThan(fresh);
  });

  it("闭关结果发起时就定好；成功进下一境界初期并清空根基与感悟", () => {
    const c = input().c;
    c.foundation = 100;
    c.insight = 2;
    startSeclusion(c, 0.5, [3], 0, () => 0.1);
    expect(c.seclusion).toMatchObject({ success: true, guardians: [3], endsAt: REALMS[1].sealHours * HOUR });
    expect(resolveSeclusion(c, c.seclusion!.endsAt)).toBe(true);
    expect([c.realm, c.stage, c.xp, c.foundation, c.insight]).toEqual([1, 0, 0, 0, 0]);
  });
});

describe("读档", () => {
  it("旧档员工没有 cult：从炼气一层 0 修为开始", () => {
    const [e] = sanitizeEmployees([
      { id: 1, name: "阿福", root: ["fire"], stars: {}, jobs: [], level: 1, exp: 0, statPoints: 0 },
    ]);
    expect(e.cult).toMatchObject({ realm: 0, stage: 0, xp: 0, seclusion: null });
  });

  it("脏数据夹到合法范围；结算时间晚于现在就从现在算", () => {
    const c = sanitizeCultivation({ realm: 99, stage: 99, xp: -5, settledAt: 5000, insight: "x" }, 1000);
    expect([c.realm, c.stage, c.xp, c.insight, c.settledAt]).toEqual([REALMS.length - 1, 3, 0, 0, 1000]);
  });
});
