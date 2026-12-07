// 二级页面：聚灵阵。固定位点图、免费预览与一次整份摆法提交；预览不进读数或存档。
import { GAME } from "../../config";
import { arrayCap, localValue } from "../../array";
import { ELEMENT_NAMES } from "../../logic";
import { ARRAY_SITE_POS } from "../constants";
import { StoneText } from "../stoneText";
import type { TavernScene } from "../TavernScene";

export class ArrayOverlayMethods {
  buildArrayOverlay(this: TavernScene) {
    const cap = arrayCap(this.level);
    const cost = GAME.array.resetCost;
    const editable = this.session === "idle" && !this.settling;
    const seats = this.arrayBeneficiaries();
    const names: Record<string, string> = {};
    for (const [id, site] of Object.entries(seats)) names[site] = this.employeeById(Number(id))?.name ?? "";

    const layer = this.openSubsystemPage("聚灵阵");
    layer.add(this.add.text(40, 108, "点位点循环摆放；受益位随指派变化，一位最多一颗聚灵物。", { fontSize: "16px", color: "#c8b8a0" }));
    const paths = this.add.graphics();
    paths.lineStyle(2, 0x8a6a3a, 0.45);
    for (const [a, b] of GAME.array.edges) {
      paths.lineBetween(ARRAY_SITE_POS[a].x, ARRAY_SITE_POS[a].y, ARRAY_SITE_POS[b].x, ARRAY_SITE_POS[b].y);
    }
    layer.add(paths);
    for (const site of GAME.array.sites) {
      const p = ARRAY_SITE_POS[site.id];
      const item = GAME.array.items.find((it) => it.id === this.arrayDraft[site.id]);
      const beneficiary = names[site.id];
      layer.add(
        this.add
          .circle(p.x, p.y, 34, beneficiary ? 0x24424a : 0x14100c, 0.98)
          .setStrokeStyle(2, beneficiary ? 0x7fe8dd : 0x8a6a3a)
          .setInteractive({ useHandCursor: true })
          .on("pointerup", () => this.cycleArrayDraft(site.id)),
      );
      layer.add(this.add.text(p.x, p.y - 14, item?.name ?? ELEMENT_NAMES[site.element], { fontSize: "15px", color: item ? "#ffe6a8" : "#b8a080" }).setOrigin(0.5));
      layer.add(this.add.text(p.x, p.y + 6, `灵 ${localValue(this.arrayDraft, site.id).toFixed(1)}`, { fontSize: "13px", color: "#9fe8dd" }).setOrigin(0.5));
      if (beneficiary) layer.add(this.add.text(p.x, p.y + 44, `受益位 · ${beneficiary}`, { fontSize: "13px", color: "#7fe8dd" }).setOrigin(0.5));
    }

    layer.add(new StoneText(this, 40, 770, `改阵一次付 ${cost} 灵石 · 提交后不退款、不撤销`, { fontSize: "18px", color: "#ffd98a" }));
    layer.add(this.add.text(40, 806, `已摆 ${Object.keys(this.arrayDraft).length}/${cap} 颗（预览）· 酒楼 Lv${this.level}`, { fontSize: "17px", color: "#dddddd" }));
    layer.add(this.add.text(40, 838, `受益位 ${Object.keys(seats).length} 人：${Object.values(names).join("、") || "暂无人在修炼"}`, { fontSize: "16px", color: "#b8c8d8" }));
    GAME.array.items.forEach((it, i) => {
      layer.add(this.add.text(40 + i * 220, 878, `${it.name} · 半径 ${it.radius} · ${ELEMENT_NAMES[it.element]}`, { fontSize: "15px", color: "#c8b8a0" }));
    });
    if (!editable) {
      layer.add(this.add.text(40, 926, "营业中、待结算或结算弹窗期间只读；打烊结算后可改阵", { fontSize: "16px", color: "#ff9a8a" }));
    }
    this.addChip(layer, 40, 990, `提交改阵（${cost} 灵石）`, editable ? "#5a4a1a" : "#3a3a3a", () => this.submitArray(), editable ? "#ffe6a8" : "#888888");
    this.addChip(layer, 330, 990, "取消预览", "#2a2a36", () => {
      this.arrayDraft = { ...this.arrayLayout };
      this.buildArrayOverlay();
    });
  }

  /** 预览：点位点循环「空 → 三类聚灵物 → 空」，免费且不写存档。 */
  cycleArrayDraft(this: TavernScene, siteId: string) {
    if (this.session !== "idle" || this.settling) {
      this.showHint("营业中或结算时不能改阵");
      return;
    }
    const order = ["", ...GAME.array.items.map((it) => it.id)];
    const next = order[(order.indexOf(this.arrayDraft[siteId] ?? "") + 1) % order.length];
    const cap = arrayCap(this.level);
    if (next && !this.arrayDraft[siteId] && Object.keys(this.arrayDraft).length >= cap) {
      this.showHint(`最多摆 ${cap} 颗聚灵物`);
      return;
    }
    const draft = { ...this.arrayDraft };
    if (next) draft[siteId] = next;
    else delete draft[siteId];
    this.arrayDraft = draft;
    this.buildArrayOverlay();
  }
}
