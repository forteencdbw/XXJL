import { describe, expect, it } from "vitest";
import { GAME } from "./config";
import {
  DISHES,
  SPECIAL_GUESTS,
  estimateSessionDurationMs,
  estimateSessionRevenue,
  getRepLevel,
  pickSpecialGuest,
  reputationFromRevenue,
  unlockedSpecialGuests,
} from "./logic";
import type { SessionInput } from "./logic";

const small: SessionInput = {
  menu: [{ dishId: "stirfry", portions: 10 }],
  level: 1,
  stoveLevel: 0,
  cookStars: 4,
  cooks: 1,
  floorsBuilt: 0,
  day: 1,
  specialDishId: null,
  regularWishDishIds: [],
  reputation: 0,
};

const dish = (id: string) => DISHES.find((d) => d.id === id)!;

describe("营业时长（ADR-0026）", () => {
  it("菜单越厚、菜越久，营业越长", () => {
    const one = estimateSessionDurationMs(small);
    const two = estimateSessionDurationMs({ ...small, menu: [...small.menu, { dishId: "porridge", portions: 10 }] });
    const expensive = estimateSessionDurationMs({ ...small, menu: [{ dishId: "ginseng", portions: 10 }] });
    expect(two).toBeGreaterThan(one);
    expect(expensive).toBeGreaterThan(one);
  });

  it("掌勺神识越高、灶台越精，营业越短", () => {
    expect(estimateSessionDurationMs({ ...small, cookStars: 10 })).toBeLessThan(
      estimateSessionDurationMs({ ...small, cookStars: 1 }),
    );
    expect(estimateSessionDurationMs({ ...small, stoveLevel: 5 })).toBeLessThan(
      estimateSessionDurationMs({ ...small, stoveLevel: 0 }),
    );
  });

  it("酒楼等级越高，营业越长", () => {
    expect(estimateSessionDurationMs({ ...small, level: 10 })).toBeGreaterThan(
      estimateSessionDurationMs({ ...small, level: 1 }),
    );
  });

  it("份数只做轻微加成：每份固定加 perPortionMs", () => {
    const ten = estimateSessionDurationMs(small);
    const hundred = estimateSessionDurationMs({ ...small, menu: [{ dishId: "stirfry", portions: 100 }] });
    expect(hundred - ten).toBe(90 * GAME.session.perPortionMs);
  });

  it("夹在上下限之间", () => {
    const huge = estimateSessionDurationMs({ ...small, menu: [{ dishId: "stirfry", portions: 100_000 }] });
    const tiny = estimateSessionDurationMs({ ...small, level: 1, menu: [], cookStars: 10, stoveLevel: 10 });
    expect(huge).toBe(GAME.session.maxDurationMs);
    expect(tiny).toBe(GAME.session.minDurationMs);
  });

  it("前期一局十几分钟，后期能拉到小时级", () => {
    const early = estimateSessionDurationMs(small);
    const late = estimateSessionDurationMs({
      ...small,
      menu: DISHES.map((d) => ({ dishId: d.id, portions: 60 })),
      level: 15,
      stoveLevel: 8,
      cookStars: 10,
      cooks: 3,
      floorsBuilt: 2,
    });
    expect(early / 60_000).toBeGreaterThan(10);
    expect(early / 60_000).toBeLessThan(30);
    expect(late / 3_600_000).toBeGreaterThan(2);
  });
});

describe("营业收益（ADR-0026）", () => {
  it("份数 × 单价 × 质量，份数为 0 时不计", () => {
    const r = estimateSessionRevenue(small);
    const expected = Math.round(dish("stirfry").price * 10 * (0.85 + 0.035 * 4));
    expect(r.total).toBe(expected);
    expect(estimateSessionRevenue({ ...small, menu: [{ dishId: "stirfry", portions: 0 }] }).total).toBe(0);
  });

  it("常客点名菜 +50%，今日招牌 +25%", () => {
    const plain = estimateSessionRevenue(small).total;
    expect(estimateSessionRevenue({ ...small, regularWishDishIds: ["stirfry"] }).total).toBe(
      Math.round(dish("stirfry").price * 10 * (0.85 + 0.035 * 4) * 1.5),
    );
    expect(estimateSessionRevenue({ ...small, specialDishId: "stirfry" }).total).toBe(
      Math.round(dish("stirfry").price * 10 * (0.85 + 0.035 * 4) * 1.25),
    );
    expect(plain).toBeLessThan(estimateSessionRevenue({ ...small, regularWishDishIds: ["stirfry"] }).total);
  });

  it("灯会当天收益 ×1.5", () => {
    const normal = estimateSessionRevenue({ ...small, day: 1 }).total;
    const festival = estimateSessionRevenue({ ...small, day: GAME.festival.interval }).total;
    expect(festival).toBe(Math.round(normal * GAME.festival.revenueMultiplier));
  });

  it("酒楼等级与楼层抬高单份收益", () => {
    expect(estimateSessionRevenue({ ...small, level: 10 }).total).toBeGreaterThan(
      estimateSessionRevenue(small).total,
    );
    expect(estimateSessionRevenue({ ...small, floorsBuilt: 2 }).total).toBeGreaterThan(
      estimateSessionRevenue(small).total,
    );
  });

  it("按收益折算声望", () => {
    expect(reputationFromRevenue(0)).toBe(0);
    expect(reputationFromRevenue(10 * GAME.revenue.coinsPerRep)).toBe(10);
    expect(reputationFromRevenue(-5)).toBe(0);
  });
});


describe("特殊客人（ADR-0026）", () => {
  it("池子按声望等级解锁，低等级看不到高门槛的客人", () => {
    const low = unlockedSpecialGuests(0);
    expect(low.length).toBeGreaterThan(0);
    expect(low.every((g) => g.minRepLevel <= getRepLevel(0))).toBe(true);
    expect(low.some((g) => g.minRepLevel >= 7)).toBe(false);
    const high = unlockedSpecialGuests(99999);
    expect(high.length).toBe(SPECIAL_GUESTS.length);
  });

  it("按权重抽人，空池返回 null", () => {
    const pool = SPECIAL_GUESTS.filter((g) => g.minRepLevel <= 1);
    for (const roll of [0, 0.3, 0.999]) {
      const guest = pickSpecialGuest(pool, roll);
      expect(guest).not.toBeNull();
      expect(pool).toContain(guest);
    }
    expect(pickSpecialGuest([], 0.5)).toBeNull();
  });
});
