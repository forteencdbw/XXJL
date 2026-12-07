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

  it("聚灵阵图、五行、容量与曲线填错时指出具体项", () => {
    const bad = structuredClone(GAME);
    bad.array.edges[0] = ["s0", "nope"];
    bad.array.edges[1] = ["s0", "s0"];
    bad.array.sites[0].element = "lightning" as never;
    bad.array.sites[1].id = "s0";
    bad.array.capThresholds[3].cap = 99;
    bad.array.items[0].radius = 0;
    const errors = validateConfig(bad).join("\n");
    expect(errors).toContain("array.edges[0] 引用了不存在的聚灵位");
    expect(errors).toContain("array.edges[1] 不能有自环");
    expect(errors).toContain("五行「lightning」不认识");
    expect(errors).toContain("array.sites 里有重复的 id");
    expect(errors).toContain("array.capThresholds 的上限不能超过位点数");
    expect(errors).toContain("array.items[0] 的 radius");
    const curve = structuredClone(GAME);
    curve.array.geoCurve[1][1] = 0.01;
    expect(validateConfig(curve).join("\n")).toContain("边际递减");
  });

  it("可用聚灵位阈值填错时指出具体项", () => {
    const bad = structuredClone(GAME);
    bad.array.siteThresholds[1].sites = 2;
    expect(validateConfig(bad).join("\n")).toContain("array.siteThresholds[1] 的 level 与 sites 都要大于上一项");
    const partial = structuredClone(GAME);
    partial.array.siteThresholds[3].sites = 11;
    expect(validateConfig(partial).join("\n")).toContain("array.siteThresholds 的末档要开放全部聚灵位");
    const cap = structuredClone(GAME);
    cap.array.siteThresholds[3].sites = 9;
    cap.array.capThresholds[3].cap = 10;
    expect(validateConfig(cap).join("\n")).toContain("array.capThresholds 的上限不能超过同级可用聚灵位数");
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
