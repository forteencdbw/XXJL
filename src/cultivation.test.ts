import { describe, expect, it } from "vitest";
import { GAME } from "./config";
import {
  REALMS,
  addXp,
  chanceParts,
  chanceTotal,
  cultTotal,
  dailyElement,
  formatXp,
  isBottleneck,
  newCultivation,
  ratePerMinute,
  resolveSeclusion,
  sanitizeCultivation,
  settle,
  stageName,
  stageNeed,
  startSeclusion,
  toCheng,
  weatherBonus,
} from "./cultivation";
import { sanitizeEmployees } from "./logic";
import type { RootElement } from "./logic";

const MINUTE = 60_000;
const FOUR_ROOT: RootElement[] = ["metal", "wood", "water", "fire"]; // cultRate ×1
/** 修满当前境界的每一层，停在最后一层满格（瓶颈）。 */
const fill = (c: ReturnType<typeof newCultivation>) => {
  const needs = REALMS[c.realm].stageNeeds;
  addXp(c, needs.reduce((a, b) => a + b, 0) - c.xp);
};

describe("修为增长", () => {
  it("引气只有一层，名字就是境界名；炼气按层数、筑基按初中后期圆满", () => {
    expect(stageName(newCultivation(0, 0))).toBe("引气");
    expect(stageName({ realm: 1, stage: 2 })).toBe("炼气三层");
    expect(stageName({ realm: 2, stage: 3 })).toBe("筑基圆满");
  });

  it("同一境界前薄后厚：后面的层要修更久", () => {
    const needs = REALMS[1].stageNeeds;
    for (let i = 1; i < needs.length; i++) expect(needs[i]).toBeGreaterThan(needs[i - 1]);
  });

  it("小层满了自动升层", () => {
    const c = newCultivation(0, 1);
    const [a, b] = REALMS[1].stageNeeds;
    addXp(c, a + b / 2);
    expect([c.stage, c.xp]).toEqual([1, b / 2]);
    expect(stageName(c)).toBe("炼气二层");
  });

  it("修满最后一层进入瓶颈，溢出的修为全部转成根基", () => {
    const c = newCultivation(0, 1);
    fill(c);
    expect(isBottleneck(c)).toBe(true);
    expect(c.foundation).toBe(0);
    addXp(c, 50);
    expect(c.foundation).toBe(50);
    expect(c.stage).toBe(REALMS[1].stageNeeds.length - 1);
  });

  it("按墙钟结算：速度为每分钟多少修为，乘灵根倍率", () => {
    const c = { ...newCultivation(0, 1), stage: 4 };
    settle(c, FOUR_ROOT, null, MINUTE);
    expect(c.xp).toBeCloseTo(REALMS[1].rate);
    const single = { ...newCultivation(0, 1), stage: 4 };
    settle(single, ["fire"], null, MINUTE);
    expect(single.xp).toBeCloseTo(REALMS[1].rate * GAME.staff.roots[0].cultRate);
  });

  it("最慢的杂灵根每 3 秒也至少涨 1", () => {
    const slowest = (c: ReturnType<typeof newCultivation>) =>
      REALMS[c.realm].rate * GAME.staff.roots[GAME.staff.roots.length - 1].cultRate * 3;
    expect(slowest(newCultivation(0, 1))).toBeGreaterThanOrEqual(1);
  });

  it("炼气九层按掌柜双灵根不吃加速约 72 小时修满", () => {
    const total = REALMS[1].stageNeeds.reduce((a, b) => a + b, 0);
    const hours = total / (REALMS[1].rate * 2) / 60;
    expect(hours).toBeGreaterThan(70);
    expect(hours).toBeLessThan(75);
  });

  it("离线期间伤势到期：受伤那段降速、之后全速", () => {
    const c = newCultivation(0, 1);
    c.injury = { until: MINUTE, severity: 1 };
    settle(c, FOUR_ROOT, null, 2 * MINUTE);
    const r = REALMS[1].rate;
    expect(c.xp).toBeCloseTo(r * (1 - GAME.cultivation.injury.slow) + r);
    expect(c.injury).toBeNull();
  });

  it("不在修炼去处时不涨修为：时间照走、伤势照到期", () => {
    const c = newCultivation(0, 1);
    c.injury = { until: MINUTE, severity: 1 };
    settle(c, FOUR_ROOT, null, 2 * MINUTE, false);
    expect(c.xp).toBe(0);
    expect(c.injury).toBeNull();
    expect(c.settledAt).toBe(2 * MINUTE);
  });

  it("掌柜指点：境界越高于伙计加得越多，不及伙计则无效", () => {
    const at = (mentor: number) => {
      const c = newCultivation(0, 1);
      settle(c, FOUR_ROOT, mentor, MINUTE);
      return c.xp;
    };
    expect(at(1)).toBeGreaterThan(REALMS[1].rate);
    expect(at(3)).toBeGreaterThan(at(1));
    const high = { ...newCultivation(0, 3) };
    settle(high, FOUR_ROOT, 2, MINUTE);
    expect(high.xp).toBeCloseTo(REALMS[3].rate);
  });

  it("累计总修为随境界跨过各层之和", () => {
    const c = newCultivation(0, 0);
    expect(cultTotal(c)).toBe(0);
    fill(c);
    const first = cultTotal(c);
    addXp(c, 0);
    c.realm = 1;
    c.stage = 0;
    c.xp = 0;
    expect(cultTotal(c)).toBe(first);
  });
});

describe("突破成功率", () => {
  const input = (over: Partial<Parameters<typeof chanceParts>[0]> = {}) => {
    const c = newCultivation(0, 1);
    fill(c);
    return { c, root: FOUR_ROOT, element: "earth" as RootElement, guardianRealms: [], meridianPills: 0, now: 0, ...over };
  };

  it("成数向下取整，只有正好 100% 才是十成", () => {
    expect(toCheng(0.93)).toBe(9);
    expect(toCheng(0.9999)).toBe(9);
    expect(toCheng(1)).toBe(10);
    expect(chanceTotal([{ label: "a", value: 0.7 }, { label: "b", value: 0.3 }])).toBe(1);
  });

  it("引气与筑基不挑日子也能到九成以上", () => {
    expect(REALMS[1].baseChance).toBe(1);
    expect(REALMS[2].baseChance + GAME.cultivation.foundationCurve[GAME.cultivation.foundationCurve.length - 1][1]).toBeGreaterThan(0.9);
  });

  it("根基与护脉丹都是边际递减", () => {
    const base = chanceTotal(chanceParts(input()));
    const one = input();
    one.c.foundation = stageNeed(one.c);
    const three = input();
    three.c.foundation = stageNeed(three.c) * 3;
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

  it("聚灵阵倍率线性作用于修炼速度，settle 与 ratePerMinute 同源", () => {
    const base = ratePerMinute(newCultivation(0, 1), FOUR_ROOT, null, 0);
    expect(ratePerMinute(newCultivation(0, 1), FOUR_ROOT, null, 0, 1.3)).toBeCloseTo(base * 1.3);
    const a = newCultivation(0, 1);
    const b = newCultivation(0, 1);
    settle(a, FOUR_ROOT, null, MINUTE);
    settle(b, FOUR_ROOT, null, MINUTE, true, 1.3);
    expect(b.xp).toBeCloseTo(a.xp * 1.3);
  });

  it("地利是一项逐项展示的 part；闭关快照不随换阵重算改变", () => {
    const withGeo = chanceParts(input({ geo: 0.12 }));
    expect(withGeo.find((p) => p.label === "地利")!.value).toBe(0.12);
    const c = input().c;
    startSeclusion(c, chanceTotal(withGeo), [], 0, () => 0.1);
    const snap = { chance: c.seclusion!.chance, success: c.seclusion!.success };
    expect(chanceTotal(chanceParts(input({ c, geo: 0 })))).toBeLessThan(chanceTotal(withGeo));
    expect(c.seclusion).toMatchObject(snap);
    expect(resolveSeclusion(c, c.seclusion!.endsAt)).toBe(true);
  });

  it("闭关结果发起时就定好；成功进下一境界初期并清空根基与感悟", () => {
    const c = input().c;
    c.foundation = 100;
    c.insight = 2;
    startSeclusion(c, 0.5, [3], 0, () => 0.1);
    expect(c.seclusion).toMatchObject({ success: true, guardians: [3], endsAt: REALMS[2].sealMinutes * MINUTE });
    expect(resolveSeclusion(c, c.seclusion!.endsAt)).toBe(true);
    expect([c.realm, c.stage, c.xp, c.foundation, c.insight]).toEqual([2, 0, 0, 0, 0]);
  });
});

describe("显示与读档", () => {
  it("修为数字取整，过万过亿缩写", () => {
    expect(formatXp(0.9)).toBe("0");
    expect(formatXp(1234.7)).toBe("1234");
    expect(formatXp(12_500)).toBe("1.2万");
    expect(formatXp(340_000_000)).toBe("3.4亿");
  });

  it("旧档员工没有 cult：从炼气一层开始；掌柜从引气开始", () => {
    const raw = [{ id: 1, name: "阿福", root: ["fire"], stars: {}, jobs: [], level: 1, exp: 0, statPoints: 0 }];
    expect(sanitizeEmployees(raw)[0].cult).toMatchObject({ realm: 1, stage: 0, xp: 0, seclusion: null });
    expect(sanitizeEmployees(raw, 0)[0].cult.realm).toBe(0);
  });

  it("脏数据夹到合法范围；结算时间晚于现在就从现在算", () => {
    const c = sanitizeCultivation({ realm: 99, stage: 99, xp: -5, settledAt: 5000, insight: "x" }, 1000);
    expect([c.realm, c.stage, c.xp, c.insight, c.settledAt]).toEqual([REALMS.length - 1, 3, 0, 0, 1000]);
  });
});
