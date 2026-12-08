// 修炼在场景这一侧：每秒结算全员修为、闭关到期判定、发起闭关、指点、丹药与仙玉跳时。
// 规则本身在 src/cultivation.ts（纯逻辑，有单测）；修为页的画面在 overlays/cultivation.ts。
import { GAME } from "../config";
import {
  HEAL_PILL,
  MERIDIAN_PILL,
  PILL_NAMES,
  PILL_PRICES,
  REALMS,
  addXp,
  breakthroughPill,
  chanceParts,
  chanceTotal,
  chengLabel,
  cultTotal,
  formatXp,
  dailyElement,
  isBottleneck,
  isFinalRealm,
  ratePerMinute,
  resolveSeclusion,
  settle,
  stageName,
  startSeclusion,
} from "../cultivation";
import type { ChancePart } from "../cultivation";
import { SHOPKEEPER_ID, localDateKey } from "../logic";
import type { Employee } from "../logic";
import type { TavernScene } from "./TavernScene";

/** 修为结算与显示的节拍：每 3 秒一跳（ADR-0024）。 */
const CULT_TICK_MS = 3000;
/** 离开超过这么久，回来时弹「修行所得」。 */
const AWAY_SUMMARY_MS = 10 * 60_000;

export class CultivationMethods {
  /** 受指点的伙计按掌柜境界加速，其余人不加；掌柜不在店里时指点不生效。 */
  mentorRealmFor(this: TavernScene, e: Employee): number | null {
    if (e.id === SHOPKEEPER_ID || e.id !== this.mentee) return null;
    if (this.isAway(this.shopkeeper.id)) return null;
    return this.shopkeeper.cult.realm;
  }

  /** 当前修炼速度；不在修炼去处的人为 0（营业、空闲、采集、护法）。 */
  cultRate(this: TavernScene, e: Employee): number {
    return this.gainsCultivation(e) ? ratePerMinute(e.cult, e.root, this.mentorRealmFor(e), Date.now(), this.arrayRateFor(e)) : 0;
  }

  /** 把全员修为结算到现在（改指点、改去处、治伤、跳时之前都要先结一次，旧速度只管过去）。 */
  settleAllCultivation(this: TavernScene) {
    const now = Date.now();
    for (const e of this.workforce()) settle(e.cult, e.root, this.mentorRealmFor(e), now, this.gainsCultivation(e), this.arrayRateFor(e));
  }

  /** 每帧调用、每 3 秒结算一次（显示的修为也随之 3 秒一跳）；闭关到期就出关见分晓。修为走墙钟，关页面也照涨。 */
  tickCultivation(this: TavernScene, force = false) {
    const now = Date.now();
    if (!force && now - this.cultTickAt < CULT_TICK_MS) return;
    this.cultTickAt = now;
    const gainers = this.workforce().filter((e) => this.gainsCultivation(e));
    const before = new Map(gainers.map((e) => [e.id, stageName(e.cult)]));
    this.settleAllCultivation();
    this.syncArraySeats();
    // 小层自动升层：轻量提示（修为页开着就飘一行），都写进见闻录
    for (const e of gainers) {
      const name = stageName(e.cult);
      if (before.get(e.id) === name) continue;
      this.log(`${e.name}修为精进，至${name}`);
      if (this.overlay && this.overlay === this.cultivationOverlayLayer) this.showHint(`${e.name} · ${name}`);
    }
    let resolved = false;
    for (const e of this.workforce()) {
      const s = e.cult.seclusion;
      if (!s || s.endsAt > now) continue;
      const target = REALMS[e.cult.realm + 1].name;
      const ok = resolveSeclusion(e.cult, now);
      resolved = true;
      if (ok) {
        this.log(`${e.name}出关，突破至${target}！`);
        this.showEventToast(`${e.name}突破至${target}`, true);
        if (e.id === SHOPKEEPER_ID) {
          this.meta = { ...this.meta, peakRealm: Math.max(this.meta.peakRealm, e.cult.realm) };
          this.refreshPlayerAura();
        }
      } else {
        this.log(`${e.name}冲击${target}失败，经脉受损，得一分感悟`);
        this.showEventToast(`${e.name}突破失败 · 经脉受损`, false);
      }
    }
    if (!resolved) return;
    this.returnFromSeclusion();
    this.save();
    if (this.overlay && this.overlay === this.cultivationOverlayLayer) this.buildCultivationOverlay();
  }

  /**
   * 读档后补算离线修为；离开超过 10 分钟就弹「修行所得」，列出修炼中的人涨了多少、升到哪层。
   * 必须在 UI 建好之后调用。
   */
  showAwaySummary(this: TavernScene) {
    const now = Date.now();
    const team = this.workforce().filter((e) => this.gainsCultivation(e));
    const away = team.length ? now - Math.min(...team.map((e) => e.cult.settledAt)) : 0;
    const before = new Map(team.map((e) => [e.id, { name: stageName(e.cult), total: cultTotal(e.cult) }]));
    this.tickCultivation(true);
    if (team.length === 0 || away < AWAY_SUMMARY_MS) return;
    const hours = Math.floor(away / 3_600_000);
    const minutes = Math.floor(away / 60_000) % 60;
    const layer = this.openSubsystemPage("修行所得", "知道了");
    layer.add(
      this.add.text(40, 120, `离开 ${hours ? `${hours} 小时 ` : ""}${minutes} 分钟，修炼中的人修为照常增长：`, { fontSize: "18px", color: "#b8c8d8" }),
    );
    team.forEach((e, i) => {
      const b = before.get(e.id)!;
      const name = stageName(e.cult);
      const line = `${e.name}　修为 +${formatXp(cultTotal(e.cult) - b.total)}${name !== b.name ? `　→ ${name}` : ""}`;
      layer.add(this.add.text(40, 170 + i * 40, line, { fontSize: "20px", color: "#ffe6a8" }));
    });
  }

  /** 出关的人（和护法）回到岗位；修炼视图里直接回法坛打坐。 */
  returnFromSeclusion(this: TavernScene) {
    for (const e of this.workforce()) {
      const rt = this.staffRt.get(e.id);
      if (!rt || this.isAway(e.id) || rt.task) continue;
      const home = this.staffHome(e);
      rt.char.teleportTo(home.x, home.y);
    }
    if (this.view === "cultivation") this.seatForNight();
    else this.refreshBoothVisibility();
  }

  /** 成功率逐项拆解：按页面上选好的护法与护脉丹。 */
  breakthroughParts(this: TavernScene, e: Employee): ChancePart[] {
    return chanceParts({
      c: e.cult,
      root: e.root,
      element: dailyElement(localDateKey()),
      guardianRealms: this.cultGuardians.flatMap((id) => this.employeeById(id)?.cult.realm ?? []),
      meridianPills: this.cultMeridianPills,
      geo: this.arrayGeoFor(e),
      now: Date.now(),
    });
  }

  /** 发起闭关前的拦截原因；可以发起时返回 null。 */
  breakthroughBlock(this: TavernScene, e: Employee): string | null {
    if (e.cult.seclusion) return "闭关中";
    if (isFinalRealm(e.cult)) return "飞升暂未开放";
    if (!isBottleneck(e.cult)) return "修为未满";
    // 待结算时不落盘，此时发起闭关刷新就能重掷
    if (this.session === "ended") return "先去结算今日";
    if (this.isAway(e.id)) return "人不在店里";
    if (this.staffRt.get(e.id)?.task) return "手上有活";
    const pill = breakthroughPill(e.cult)!;
    if ((this.pills[pill] ?? 0) < 1) return `缺${PILL_NAMES[pill]}`;
    if ((this.pills[MERIDIAN_PILL] ?? 0) < this.cultMeridianPills) return "护脉丹不够";
    return null;
  }

  /** 闭关突破：耗突破丹与护脉丹，本人与护法离店，结果当场掷定、到时出关揭晓。 */
  startBreakthrough(this: TavernScene, e: Employee) {
    this.settleAllCultivation();
    const block = this.breakthroughBlock(e);
    if (block) {
      this.showHint(block);
      return;
    }
    const guardians = this.cultGuardians.filter(
      (id) => id !== e.id && !this.isAway(id) && !this.staffRt.get(id)?.task && this.employeeById(id),
    );
    this.cultGuardians = guardians;
    const begin = () => {
      const fresh = this.breakthroughBlock(e);
      if (fresh) {
        this.showHint(fresh);
        return;
      }
      const chance = chanceTotal(this.breakthroughParts(e));
      const pill = breakthroughPill(e.cult)!;
      this.pills[pill] -= 1;
      this.pills[MERIDIAN_PILL] = (this.pills[MERIDIAN_PILL] ?? 0) - this.cultMeridianPills;
      startSeclusion(e.cult, chance, guardians, Date.now(), Math.random);
      for (const id of [e.id, ...guardians]) this.staffRt.get(id)?.char.setVisible(false);
      this.cultGuardians = [];
      this.cultMeridianPills = 0;
      this.log(`${e.name}闭关冲击${REALMS[e.cult.realm + 1].name}（${chengLabel(chance)}）`);
      this.save();
      this.buildCultivationOverlay();
    };
    // 当班的人、正在修炼的护法都算被占用；闭关是大事，先确认再打断
    const interrupted = [e, ...guardians.flatMap((id) => this.employeeById(id) ?? [])].filter(
      (p) => p.assignment === "business" || (p.id !== e.id && p.assignment === "cultivating"),
    );
    if (interrupted.length === 0) {
      begin();
      return;
    }
    const names = interrupted.map((p) => `${p.name}（${this.placeLabel(p)}）`).join("、");
    this.showConfirm(`${names}，闭关/护法会中断当前的事。`, begin);
  }

  /** 花仙玉立刻出关（二次确认）。 */
  requestSeclusionSpeedup(this: TavernScene, e: Employee) {
    const s = e.cult.seclusion;
    if (!s) return;
    const cost = GAME.speedup.seclusion;
    const key = `seclusion:${e.id}`;
    if (this.jade < cost) {
      this.showHint(`仙玉不足：出关需要 ${cost} 仙玉，先看广告`);
      return;
    }
    if (!this.isSpeedupConfirm(key)) {
      this.setSpeedupConfirm(key);
      this.buildCultivationOverlay();
      return;
    }
    this.jade -= cost;
    this.clearSpeedupConfirm();
    s.endsAt = Date.now();
    this.tickCultivation(true);
  }

  /** 仙玉跳时：立得 N 小时修为（按当前速度）；卡在瓶颈时照样转成根基（二次确认）。 */
  requestCultivationSkip(this: TavernScene, e: Employee) {
    const { jade: cost, hours } = GAME.speedup.cultSkip;
    const key = `cultskip:${e.id}`;
    if (this.session === "ended") {
      this.showHint("先去结算今日");
      return;
    }
    if (!this.gainsCultivation(e)) {
      this.showHint(`只有修炼中的人才能用仙玉跳时；${e.name}当前在${this.placeLabel(e)}`);
      return;
    }
    if (this.jade < cost) {
      this.showHint(`仙玉不足：需要 ${cost} 仙玉，先看广告`);
      return;
    }
    if (!this.isSpeedupConfirm(key)) {
      this.setSpeedupConfirm(key);
      this.buildCultivationOverlay();
      return;
    }
    this.jade -= cost;
    this.clearSpeedupConfirm();
    this.settleAllCultivation();
    const before = stageName(e.cult);
    addXp(e.cult, this.cultRate(e) * hours);
    this.showEventToast(`${e.name}得 ${hours} 小时的修为${stageName(e.cult) !== before ? ` · ${stageName(e.cult)}` : ""}`, true);
    this.save();
    this.buildCultivationOverlay();
  }

  /** 服疗伤丹：立刻治好经脉受损。 */
  healInjury(this: TavernScene, e: Employee) {
    if (!e.cult.injury) return;
    if ((this.pills[HEAL_PILL] ?? 0) < 1) {
      this.showHint("没有疗伤丹，去灵石商行买");
      return;
    }
    this.settleAllCultivation();
    this.pills[HEAL_PILL] -= 1;
    e.cult.injury = null;
    this.log(`${e.name}服下疗伤丹，经脉复原`);
    this.save();
    this.buildCultivationOverlay();
  }

  /** 掌柜指点某位伙计（同时只能一人）；再点同一人取消。 */
  toggleMentee(this: TavernScene, e: Employee) {
    if (e.id === SHOPKEEPER_ID) return;
    this.settleAllCultivation();
    this.mentee = this.mentee === e.id ? null : e.id;
    this.save();
    this.buildCultivationOverlay();
  }

  /** 灵石商行买丹药；欠债期间冻结，和营造、雇人一样。 */
  buyPill(this: TavernScene, id: string) {
    const price = PILL_PRICES[id];
    if (price === undefined) return;
    if (this.coins < 0) {
      this.showHint("欠债期间不能买丹药");
      return;
    }
    if (this.coins < price) {
      this.showHint(`灵石不足：${PILL_NAMES[id]}要 ${price} 灵石`);
      return;
    }
    this.coins -= price;
    this.displayedCoins = this.coins;
    this.pills[id] = (this.pills[id] ?? 0) + 1;
    this.save();
    this.buildBankOverlay();
  }
}
