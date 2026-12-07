// 二级页面：聚灵阵。按等级解锁的位点图、免费预览与一次整份摆法提交；预览不进读数或存档。
import { GAME } from "../../config";
import { arrayCap, arraySites, localValue } from "../../array";
import { ELEMENT_NAMES } from "../../logic";
import { ARRAY_SITE_POS, XIAN_FONT } from "../constants";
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
    const unlocked = new Set(arraySites(this.level));
    const sites = GAME.array.sites.filter((s) => unlocked.has(s.id));
    const cultivators = this.workforce().filter((e) => this.gainsCultivation(e)).length;

    const layer = this.openSubsystemPage("聚灵阵");
    layer.add(this.add.text(40, 108, "点位点循环摆放；受益位随指派变化，一位最多一颗聚灵物。", { fontSize: "16px", color: "#c8b8a0" }));
    this.addChip(layer, 560, 100, "摆阵说明 ›", "#2a3a4a", () => this.showArrayInfo(), "#ffe6a8");
    if (sites.length < GAME.array.sites.length) {
      layer.add(this.add.text(40, 144, "酒楼升级可开更多聚灵位", { fontSize: "15px", color: "#8a7a62" }));
    }
    const paths = this.add.graphics();
    paths.lineStyle(2, 0x8a6a3a, 0.45);
    for (const [a, b] of GAME.array.edges) {
      if (!unlocked.has(a) || !unlocked.has(b)) continue;
      paths.lineBetween(ARRAY_SITE_POS[a].x, ARRAY_SITE_POS[a].y, ARRAY_SITE_POS[b].x, ARRAY_SITE_POS[b].y);
    }
    layer.add(paths);
    for (const site of sites) {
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
      layer.add(this.add.text(p.x, p.y + 6, `灵 ${localValue(this.arrayDraft, site.id, this.level).toFixed(1)}`, { fontSize: "13px", color: "#9fe8dd" }).setOrigin(0.5));
      if (beneficiary) layer.add(this.add.text(p.x, p.y + 44, `受益位 · ${beneficiary}`, { fontSize: "13px", color: "#7fe8dd" }).setOrigin(0.5));
    }

    layer.add(new StoneText(this, 40, 770, `改阵一次付 ${cost} 灵石 · 提交后不退款、不撤销`, { fontSize: "18px", color: "#ffd98a" }));
    layer.add(this.add.text(40, 806, `已摆 ${Object.keys(this.arrayDraft).length}/${cap} 颗（预览）· 酒楼 Lv${this.level}`, { fontSize: "17px", color: "#dddddd" }));
    const missing = cultivators - Object.keys(seats).length;
    layer.add(this.add.text(40, 838, `受益位 ${Object.keys(seats).length}/${cultivators} 人在修炼${missing ? ` · 另有 ${missing} 人暂未受益` : ""}：${Object.values(names).join("、") || "暂无人在修炼"}`, { fontSize: "16px", color: "#b8c8d8" }));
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

  /** 静态摆阵说明：单按钮模态卡片，不切走当前页、预览草稿不受影响。 */
  showArrayInfo(this: TavernScene) {
    this.dismissConfirm();
    const cam = this.cameras.main;
    const holder = this.add.container(cam.scrollX, cam.scrollY).setDepth(200);
    this.confirmLayer = holder;
    holder.add(this.add.rectangle(0, 0, 760, 1280, 0x000000, 0.64).setOrigin(0, 0).setInteractive());
    holder.add(this.add.rectangle(380, 640, 620, 700, 0x14100c, 0.98).setOrigin(0.5).setStrokeStyle(2, 0xd9b45a));
    holder.add(this.add.text(380, 320, "摆阵说明", { fontSize: "28px", color: "#ffe6a8", fontFamily: XIAN_FONT }).setOrigin(0.5));
    const lines = [
      "点位点循环摆放「空 → 聚灵珠 / 引灵旗 / 镇脉鼎 → 空」，一位最多一颗；摆放可以免费预览。",
      "受益位由正在修炼或闭关的人动态产生，标在聚灵位上；位点上的「灵 X.X」是该受益位的局部聚灵值，分别决定修炼速度倍率与突破地利。",
      "聚灵物按通灵路径的跳数影响邻近位点，每跳衰减；与所在位地脉相合有加成。半径大的引灵旗铺得开，威力大的聚灵珠贴得近。",
      "改阵按整份摆法提交一次，固定付一笔灵石，不退款、不撤销；营业中、待结算或结算弹窗期间只读。",
      "酒楼升级会开更多聚灵位与可摆放数；早期修炼的人可能多于受益位，多出来的人暂时没有加成。",
      "【要点】先看受益位在哪，把聚灵物摆到能覆盖受益位的位点附近，别把珠子全堆一处。",
      "【要点】聚灵物与位点地脉相合加成最大；想长线修为就照顾多个受益位的倍率，想突破冲刺就集中抬高瓶颈角色的地利，按当前指派取舍。",
    ];
    // 中文没有空格，要开 useAdvancedWrap 才会折行；折行后按实际高度往下排
    let y = 364;
    for (const line of lines) {
      const text = this.add.text(80, y, line, {
        fontSize: "17px",
        color: line.startsWith("【要点】") ? "#ffe6a8" : "#dddddd",
        wordWrap: { width: 560, useAdvancedWrap: true },
        lineSpacing: 6,
      });
      holder.add(text);
      y += text.height + 14;
    }
    holder.add(
      this.add
        .text(380, 940, "知道了", { fontSize: "22px", color: "#f5e6c8", backgroundColor: "#3a3a4a", padding: { x: 26, y: 12 } })
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true })
        .on("pointerup", () => this.dismissConfirm()),
    );
  }

  /** 预览：点位点循环「空 → 三类聚灵物 → 空」，免费且不写存档。 */
  cycleArrayDraft(this: TavernScene, siteId: string) {
    if (this.session !== "idle" || this.settling) {
      this.showHint("营业中或结算时不能改阵");
      return;
    }
    if (!arraySites(this.level).includes(siteId)) {
      this.showHint("该聚灵位尚未开启");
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
