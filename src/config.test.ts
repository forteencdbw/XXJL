import { describe, expect, it } from "vitest";
import { GAME, validateConfig } from "./config";

describe("validateConfig", () => {
  it("默认配置合法", () => {
    expect(validateConfig(GAME)).toEqual([]);
  });

  it("指出填错的具体项", () => {
    const bad = structuredClone(GAME);
    bad.start.coins = -1;
    bad.reputation.levels[2].threshold = 10;
    bad.patronKinds[0].favorites = ["nope"];
    bad.dishes = [];
    bad.staff.workLines.cook = [];
    const errors = validateConfig(bad).join("\n");
    expect(errors).toContain("start.coins");
    expect(errors).toContain("reputation.levels[2].threshold");
    expect(errors).toContain("「nope」");
    expect(errors).toContain("dishes 不能为空");
    expect(errors).toContain("staff.workLines.cook 不能为空");
  });

  it("聚灵阵形状件、阵盘档位与曲线填错时指出具体项", () => {
    const bad = structuredClone(GAME);
    bad.array.pieces[0].effect = "nope" as never;
    bad.array.pieces[1].cells = [[0, 0], [0, 0]];
    bad.array.pieces[2].power = 0;
    bad.array.boardThresholds[1].cols = 2;
    bad.array.startPieces = ["nope"];
    (bad.tasks[0].reward as { arrayItem?: string }).arrayItem = "nope";
    const errors = validateConfig(bad).join("\n");
    expect(errors).toContain("array.pieces[0] 的聚灵效果「nope」不认识");
    expect(errors).toContain("array.pieces[1] 的格子不能重复");
    expect(errors).toContain("array.pieces[2] 的 power 要大于 0");
    expect(errors).toContain("array.boardThresholds[1]");
    expect(errors).toContain("array.startPieces 引用了不存在的形状件");
    expect(errors).toContain("tasks「assign_shopkeeper」奖励引用了不存在的形状件");
    const curve = structuredClone(GAME);
    curve.array.geoCurve[1][1] = 0.01;
    expect(validateConfig(curve).join("\n")).toContain("边际递减");
    const final = structuredClone(GAME);
    final.array.boardThresholds[4].cols = 7;
    expect(validateConfig(final).join("\n")).toContain("array.boardThresholds 的末档要是 8×7");
  });

  it("十成校验不依赖地利，也不因地利放松", () => {
    const generous = structuredClone(GAME);
    generous.array.geoCap = 0.99;
    generous.array.geoCurve[3][1] = 0.99;
    expect(validateConfig(generous).join("\n")).not.toContain("各项拉满也到不了十成");
    const low = structuredClone(GAME);
    low.realms[1].baseChance = 0.01;
    expect(validateConfig(low).join("\n")).toContain("各项拉满也到不了十成");
  });
});
