// 二级页面：修为。列表页（掌柜横卡 + 伙计两列）与个人详情（修为、指点、成数拆解、五行日历、护法、闭关突破）。
import Phaser from "phaser";
import { GAME } from "../../config";
import {
  HEAL_PILL,
  MERIDIAN_PILL,
  PILL_NAMES,
  REALMS,
  breakthroughPill,
  chanceTotal,
  chengLabel,
  formatRate,
  formatXp,
  dailyElement,
  foundationLayers,
  isBottleneck,
  isFinalRealm,
  mentorFactor,
  stageName,
  stageNeed,
  weatherFit,
} from "../../cultivation";
import { ELEMENT_NAMES, SHOPKEEPER_ID, getRootName, localDateKey } from "../../logic";
import type { Employee } from "../../logic";
import { XIAN_FONT } from "../constants";
import type { TavernScene } from "../TavernScene";

const DAY_MS = 86_400_000;

/** 剩余毫秒 → h:mm:ss（闭关动辄十几个小时）。 */
function formatLong(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

/** 闭关时长：不足一小时按分钟。 */
function formatSeal(minutes: number): string {
  return minutes < 60 ? `${minutes} 分钟` : `${minutes / 60} 小时`;
}

/** 成数拆解里的一项：+2.2 成。 */
function chengDelta(v: number): string {
  return `${v >= 0 ? "+" : "−"}${Math.abs(v * 10).toFixed(1)} 成`;
}

export class CultivationOverlayMethods {
  /** 修为页：列表或某人的详情；每 250ms 刷新修为条与倒计时。 */
  buildCultivationOverlay(this: TavernScene) {
    this.staffMasks.forEach((m) => m.destroy());
    this.staffMasks = [];
    const focus = this.employeeById(this.cultivationFocus);
    const layer = focus
      ? this.openSubsystemPage(focus.name, "返回", () => {
          this.cultivationFocus = null;
          this.cultGuardians = [];
          this.cultMeridianPills = 0;
          this.buildCultivationOverlay();
        })
      : this.openSubsystemPage("修为");
    this.cultivationOverlayLayer = layer;
    this.addJadeChip(layer);
    const refreshers: (() => void)[] = [];
    if (focus) this.buildCultivationDetail(layer, focus, refreshers);
    else this.buildCultivationList(layer, refreshers);
    const timer = this.time.addEvent({
      delay: 250,
      loop: true,
      callback: () => (this.overlay !== layer ? timer.remove() : refreshers.forEach((r) => r())),
    });
  }

  /** 修为条 + 下方说明；返回刷新函数。 */
  addCultBar(this: TavernScene, layer: Phaser.GameObjects.Container, e: Employee, x: number, y: number, w: number, fontSize: string) {
    layer.add(this.add.rectangle(x, y, w, 12, 0x2a2a36).setOrigin(0, 0));
    const fill = this.add.rectangle(x, y, 1, 12, 0x7fe8dd).setOrigin(0, 0);
    const label = this.add.text(x, y + 18, "", { fontSize, color: "#b8c8d8" });
    layer.add([fill, label]);
    return () => {
      const c = e.cult;
      const bottleneck = isBottleneck(c);
      fill.width = Math.max(1, w * Math.min(1, c.xp / stageNeed(c)));
      fill.fillColor = bottleneck ? 0xffd25a : 0x7fe8dd;
      label.setText(
        bottleneck
          ? `瓶颈 · 根基 ${Math.floor(foundationLayers(c) * 100)}%`
          : `${formatXp(c.xp)} / ${formatXp(stageNeed(c))}`,
      );
    };
  }

  /** 一行状态：去处、闭关/护法/采集/受伤/指点。 */
  cultStatus(this: TavernScene, e: Employee): { text: string; color: string } {
    const now = Date.now();
    const place = this.placeOf(e);
    if (place === "seclusion")
      return { text: `闭关中 · ${formatLong(e.cult.seclusion!.endsAt - now)}`, color: "#ffd98a" };
    if (place === "guardian") {
      const leader = this.workforce().find((o) => o.cult.seclusion?.guardians.includes(e.id));
      return leader
        ? { text: `为${leader.name}护法 · ${formatLong(leader.cult.seclusion!.endsAt - now)}`, color: "#ffd98a" }
        : { text: "护法中", color: "#ffd98a" };
    }
    if (place === "gathering") return { text: `采集中 · ${this.placeDetail(e)}`, color: "#9aa8b8" };
    if (place === "business") return { text: "营业中 · 不修炼", color: "#9aa8b8" };
    if (place === "idle") return { text: "空闲 · 未安排", color: "#777777" };
    if (e.cult.injury && e.cult.injury.until > now)
      return { text: `经脉受损 · ${formatLong(e.cult.injury.until - now)}`, color: "#ff9a8a" };
    if (e.id === this.mentee) return { text: "受掌柜指点", color: "#9fe870" };
    return { text: "", color: "#9aa8b8" };
  }

  rateLabel(this: TavernScene, e: Employee): string {
    const rate = this.cultRate(e);
    return rate > 0 ? formatRate(rate) : "未在修炼";
  }

  /** 列表页：掌柜固定在顶部横卡，伙计在下面两列。 */
  buildCultivationList(this: TavernScene, layer: Phaser.GameObjects.Container, refreshers: (() => void)[]) {
    const open = (e: Employee) => {
      this.cultivationFocus = e.id;
      this.cultGuardians = [];
      this.cultMeridianPills = 0;
      this.buildCultivationOverlay();
    };
    const card = (x: number, y: number, w: number, h: number, e: Employee, keeper: boolean) => {
      layer.add(
        this.add
          .rectangle(x, y, w, h, keeper ? 0x2a2418 : 0x1e2636)
          .setOrigin(0, 0)
          .setStrokeStyle(keeper ? 2 : 1, keeper ? 0x8a6a3a : 0x3a4660)
          .setInteractive({ useHandCursor: true })
          .on("pointerup", () => open(e)),
      );
    };

    const k = this.shopkeeper;
    card(40, 110, 640, 230, k, true);
    this.addHeadshot(layer, 115, 200, 120, k, false, () => open(k));
    layer.add(this.add.text(200, 128, `掌柜 · ${stageName(k.cult)}`, { fontSize: "28px", color: "#ffe6a8", fontFamily: XIAN_FONT }));
    layer.add(this.add.text(200, 172, getRootName(k.root), { fontSize: "17px", color: "#d9b45a" }));
    refreshers.push(this.addCultBar(layer, k, 200, 212, 450, "16px"));
    const kRate = this.add.text(200, 262, "", { fontSize: "16px", color: "#bbbbbb" });
    const kStatus = this.add.text(200, 292, "", { fontSize: "16px" });
    layer.add([kRate, kStatus, this.add.text(664, 300, "详情 ›", { fontSize: "16px", color: "#8a9aac" }).setOrigin(1, 0)]);
    refreshers.push(() => {
      const mentee = this.employeeById(this.mentee);
      kRate.setText(
        this.cultRate(k) > 0
          ? `修炼速度 ${this.rateLabel(k)}${mentee ? ` · 指点${mentee.name}` : ""}`
          : "未在修炼 · 去【指派】安排",
      );
      const st = this.cultStatus(k);
      kStatus.setText(st.text).setColor(st.color);
    });

    if (this.employees.length === 0) {
      layer.add(this.add.text(360, 420, "还没有伙计", { fontSize: "18px", color: "#777777" }).setOrigin(0.5, 0));
    }
    this.employees.forEach((e, i) => {
      const x = 40 + (i % 2) * 330;
      const y = 360 + Math.floor(i / 2) * 192;
      card(x, y, 310, 180, e, false);
      this.addHeadshot(layer, x + 50, y + 60, 76, e, false, () => open(e));
      layer.add(this.add.text(x + 100, y + 14, e.name, { fontSize: "20px", color: "#ffffff" }));
      layer.add(this.add.text(x + 100, y + 44, stageName(e.cult), { fontSize: "17px", color: "#ffe6a8", fontFamily: XIAN_FONT }));
      refreshers.push(this.addCultBar(layer, e, x + 100, y + 80, 194, "14px"));
      const status = this.add.text(x + 100, y + 140, "", { fontSize: "14px" });
      layer.add(status);
      refreshers.push(() => {
        const st = this.cultStatus(e);
        status.setText(st.text || this.rateLabel(e)).setColor(st.text ? st.color : "#9aa8b8");
      });
    });
    refreshers.forEach((r) => r());
  }

  /** 个人详情：常驻修为与速度；瓶颈期展开突破准备；闭关中显示倒计时。 */
  buildCultivationDetail(this: TavernScene, layer: Phaser.GameObjects.Container, e: Employee, refreshers: (() => void)[]) {
    const c = e.cult;
    const keeper = e.id === SHOPKEEPER_ID;
    const now = Date.now();
    this.addHeadshot(layer, 100, 175, 110, e, false, () => {});
    layer.add(this.add.text(180, 118, stageName(c), { fontSize: "30px", color: "#ffe6a8", fontFamily: XIAN_FONT }));
    layer.add(this.add.text(180, 162, getRootName(e.root), { fontSize: "17px", color: "#d9b45a" }));
    const rate = this.add.text(180, 194, "", { fontSize: "17px", color: "#bbbbbb" });
    const status = this.add.text(180, 222, "", { fontSize: "16px" });
    layer.add([rate, status]);
    refreshers.push(() => {
      rate.setText(this.cultRate(e) > 0 ? `修炼速度 ${this.rateLabel(e)}` : "未在修炼 · 去【指派】安排");
      const st = this.cultStatus(e);
      status.setText(st.text).setColor(st.color);
    });
    refreshers.push(this.addCultBar(layer, e, 40, 262, 640, "16px"));
    // 开着页面时修满进入瓶颈，或伤好了：重画以展开突破准备
    const shape = () => `${isBottleneck(c)}|${c.realm}|${!!c.seclusion}|${!!c.injury}`;
    const initial = shape();
    refreshers.push(() => {
      if (shape() !== initial) this.buildCultivationOverlay();
    });

    // 指点、疗伤、跳时
    let y = 316;
    if (keeper) {
      const mentee = this.employeeById(this.mentee);
      layer.add(
        this.add.text(40, y + 6, mentee ? `正在指点：${mentee.name}（到伙计详情里更换）` : "指点：到伙计详情里选一位", {
          fontSize: "16px",
          color: "#b8d8c8",
        }),
      );
    } else {
      const on = this.mentee === e.id;
      const factor = mentorFactor(c.realm, this.shopkeeper.cult.realm);
      this.addChip(layer, 40, y, on ? "✓ 受掌柜指点" : "请掌柜指点", on ? "#2f5a3a" : "#3a3a4a", () => this.toggleMentee(e));
      layer.add(
        this.add.text(230, y + 8, factor > 1 ? `修炼速度 ×${factor.toFixed(2)}（同时只能指点一人）` : "掌柜境界不及他，指点无效", {
          fontSize: "15px",
          color: "#8a9aac",
        }),
      );
    }
    y += 50;
    const { jade: skipJade, hours } = GAME.speedup.cultSkip;
    const skipKey = `cultskip:${e.id}`;
    if (!this.gainsCultivation(e)) {
      if (this.isAway(e.id)) {
        this.addChip(
          layer,
          40,
          y,
          `${this.placeLabel(e)} · 回店后改派`,
          "#2a2a36",
          () => this.showHint(`${e.name}正在${this.placeLabel(e)}，回来后才能改派`),
          "#8a8a8a",
        );
      } else {
        this.addChip(
          layer,
          40,
          y,
          `当前${this.placeLabel(e)} · 去【指派】安排`,
          "#2a3a4a",
          () => this.buildAssignmentOverlay(),
          "#9fd8ff",
        );
      }
    } else {
      this.addChip(
        layer,
        40,
        y,
        this.isSpeedupConfirm(skipKey) ? `再点确认 · ${skipJade} 仙玉` : `仙玉 ${skipJade} · 立得 ${hours} 小时修为`,
        "#2a3a4a",
        () => this.requestCultivationSkip(e),
        "#9fd8ff",
      );
    }
    if (c.injury && c.injury.until > now) {
      this.addChip(layer, 400, y, `疗伤丹（有 ${this.pills[HEAL_PILL] ?? 0}）`, "#5a2a2a", () => this.healInjury(e));
    }
    y += 64;

    const target = REALMS[c.realm + 1];
    if (c.seclusion) {
      const s = c.seclusion;
      layer.add(this.add.text(40, y, `闭关冲击${target.name}`, { fontSize: "26px", color: "#ffe6a8", fontFamily: XIAN_FONT }));
      const left = this.add.text(40, y + 44, "", { fontSize: "20px", color: "#ffd98a" });
      layer.add(left);
      refreshers.push(() => left.setText(`出关还需 ${formatLong(s.endsAt - Date.now())}（${chengLabel(s.chance)}）`));
      const names = s.guardians.flatMap((id) => this.employeeById(id)?.name ?? []);
      layer.add(this.add.text(40, y + 84, names.length ? `护法：${names.join("、")}` : "无人护法", { fontSize: "16px", color: "#b8c8d8" }));
      const key = `seclusion:${e.id}`;
      this.addChip(
        layer,
        40,
        y + 124,
        this.isSpeedupConfirm(key) ? `再点确认 · ${GAME.speedup.seclusion} 仙玉` : `仙玉 ${GAME.speedup.seclusion} · 立刻出关`,
        "#2a3a4a",
        () => this.requestSeclusionSpeedup(e),
        "#9fd8ff",
      );
      refreshers.forEach((r) => r());
      return;
    }
    if (isFinalRealm(c)) {
      layer.add(this.add.text(40, y, "已至渡劫，飞升暂未开放", { fontSize: "20px", color: "#b8c8d8" }));
      refreshers.forEach((r) => r());
      return;
    }
    if (!isBottleneck(c)) {
      layer.add(
        this.add.text(40, y, `修满${REALMS[c.realm].name}最后一层后，可闭关冲击${target.name}`, { fontSize: "18px", color: "#8a9aac" }),
      );
      refreshers.forEach((r) => r());
      return;
    }

    // 瓶颈期：突破准备
    layer.add(this.add.text(40, y, `冲击${target.name}`, { fontSize: "26px", color: "#ffe6a8", fontFamily: XIAN_FONT }));
    const parts = this.breakthroughParts(e);
    const total = chanceTotal(parts);
    layer.add(this.add.text(680, y + 2, `合计 ${chengLabel(total)}`, { fontSize: "26px", color: "#ffd25a", fontFamily: XIAN_FONT }).setOrigin(1, 0));
    y += 46;
    parts.forEach((p, i) => {
      const px = 40 + (i % 2) * 330;
      const py = y + Math.floor(i / 2) * 28;
      layer.add(this.add.text(px, py, p.label, { fontSize: "16px", color: "#b8c8d8" }));
      layer.add(
        this.add
          .text(px + 300, py, p.note ?? chengDelta(p.value), { fontSize: "16px", color: p.note ? "#666666" : p.value < 0 ? "#ff9a8a" : "#9fe870" })
          .setOrigin(1, 0),
      );
    });
    y += Math.ceil(parts.length / 2) * 28 + 14;

    // 五行日历：与灵根相合的日子高亮
    layer.add(this.add.text(40, y, "天时 · 未来七日五行", { fontSize: "16px", color: "#8a9aac" }));
    y += 26;
    const fitColor = { same: 0xd9b45a, generate: 0x4a8a5a, clash: 0x8a3a3a, none: 0x2a2a36 };
    for (let d = 0; d < 7; d++) {
      const el = dailyElement(localDateKey(new Date(now + d * DAY_MS)));
      const x = 40 + d * 92;
      layer.add(this.add.rectangle(x, y, 84, 56, fitColor[weatherFit(e.root, el)]).setOrigin(0, 0));
      layer.add(this.add.text(x + 42, y + 4, d === 0 ? "今日" : d === 1 ? "明日" : `${d} 日后`, { fontSize: "13px", color: "#dddddd" }).setOrigin(0.5, 0));
      layer.add(this.add.text(x + 42, y + 24, ELEMENT_NAMES[el], { fontSize: "22px", color: "#ffffff", fontFamily: XIAN_FONT }).setOrigin(0.5, 0));
    }
    y += 70;

    // 护法：只能选在店里、手上没活的人
    const maxGuardians = target.guardians;
    layer.add(this.add.text(40, y, `人和 · 护法（最多 ${maxGuardians} 人，护法期间同样离店）`, { fontSize: "16px", color: "#8a9aac" }));
    y += 28;
    const candidates = this.workforce().filter((o) => o.id !== e.id && !this.isAway(o.id));
    if (candidates.length === 0) layer.add(this.add.text(40, y + 6, "没有能护法的人", { fontSize: "15px", color: "#666666" }));
    candidates.forEach((o, i) => {
      const on = this.cultGuardians.includes(o.id);
      this.addChip(
        layer,
        40 + (i % 3) * 215,
        y + Math.floor(i / 3) * 44,
        `${on ? "✓ " : ""}${o.name} · ${REALMS[o.cult.realm].name}`,
        on ? "#2f5a3a" : "#2a2a36",
        () => {
          if (on) this.cultGuardians = this.cultGuardians.filter((id) => id !== o.id);
          else if (this.cultGuardians.length < maxGuardians) this.cultGuardians.push(o.id);
          else this.showHint(`最多 ${maxGuardians} 人护法`);
          this.buildCultivationOverlay();
        },
      );
    });
    y += Math.max(1, Math.ceil(candidates.length / 3)) * 44 + 10;

    // 丹药
    const owned = this.pills[MERIDIAN_PILL] ?? 0;
    layer.add(this.add.text(40, y + 6, `护脉丹 服 ${this.cultMeridianPills} 颗（有 ${owned}）`, { fontSize: "17px", color: "#dddddd" }));
    this.addChip(layer, 330, y, "−", "#2a2a36", () => {
      this.cultMeridianPills = Math.max(0, this.cultMeridianPills - 1);
      this.buildCultivationOverlay();
    });
    this.addChip(layer, 380, y, "+", "#2a2a36", () => {
      if (this.cultMeridianPills < owned) this.cultMeridianPills += 1;
      else this.showHint("护脉丹不够，去灵石商行买");
      this.buildCultivationOverlay();
    });
    const pill = breakthroughPill(c)!;
    const have = this.pills[pill] ?? 0;
    layer.add(
      this.add.text(450, y + 6, `${PILL_NAMES[pill]} ${have} / 需 1`, { fontSize: "17px", color: have > 0 ? "#9fe870" : "#ff9a8a" }),
    );
    y += 56;

    const block = this.breakthroughBlock(e);
    const btn = this.add
      .text(360, y, block ? `闭关突破 · ${block}` : `闭关突破（${formatSeal(target.sealMinutes)}）`, {
        fontSize: "24px",
        color: block ? "#888888" : "#1a120c",
        backgroundColor: block ? "#3a3a3a" : "#ffd25a",
        padding: { x: 24, y: 12 },
        fontFamily: XIAN_FONT,
      })
      .setOrigin(0.5, 0)
      .setInteractive({ useHandCursor: true })
      .on("pointerup", () => this.startBreakthrough(e));
    layer.add(btn);
    refreshers.forEach((r) => r());
  }
}
