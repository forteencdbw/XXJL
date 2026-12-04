// 一局的生命周期：开张时锁定剧本、墙钟倒计时、离线续上、延后结算；三个视图之间的切换；现实天色。
import Phaser from "phaser";
import { playSfx } from "../audio";
import { clearBooth, departBooth } from "../booth";
import { GAME } from "../config";
import {
  DISHES,
  INGREDIENT_BY_ID,
  adjustIngredient,
  estimateSessionDurationMs,
  estimateSessionRevenue,
  formatDuration,
  formatRealClockLabel,
  gainReputation,
  getDailyRent,
  getDaylightProgress,
  getDishById,
  getEffectiveStars,
  getFloorRent,
  getLoanDue,
  getNightProgress,
  getRealMinutes,
  getRepLevel,
  isDaylight,
  NIGHT_COLOR,
  pickLossIngredient,
  pickRandomEvent,
  pickRewardIngredient,
  pickSpecialGuest,
  unlockedSpecialGuests,
  realSkyColor,
  reputationFromRevenue,
  spreadSchedule,
  updateMeta,
} from "../logic";
import type { MenuPortion, SessionInput } from "../logic";
import type { ScriptedEvent, ScriptedSpecial } from "./types";
import { getAncientOnly, getClockStyle } from "../clocksettings";
import { CAMERA_CLOSED_X, CAMERA_OPEN_X, FLOOR_Y, MAX_EVENTS_PER_SESSION, SCREEN_H, SCREEN_W } from "./constants";
import type { TavernScene } from "./TavernScene";

export class SessionMethods {
  /** 营业中可以自由管理，改动从下一局生效（ADR-0026）；只有待结算时锁定。 */
  canManage(this: TavernScene): boolean {
    return this.session !== "ended" && !this.settling;
  }

  // ===== 营业（后台倒计时）=====
  tickRunningSession(this: TavernScene, time: number) {
    if (this.session !== "running") return;
    const elapsed = Date.now() - this.sessionStartedAt;
    if (Date.now() >= this.sessionEndsAt) {
      this.finishSession();
      return;
    }
    // 表演层：食客与事件的出场时刻铺满整局，收益在开张时已锁定
    if (this.patronsSpawned < this.patronsTotal && elapsed >= this.arrivalTimes[this.patronsSpawned]) {
      this.spawnPatron(time);
      this.patronsSpawned += 1;
    }
    if (this.eventsThisSession < this.eventTimes.length && elapsed >= this.eventTimes[this.eventsThisSession]) {
      this.triggerRandomEvent();
    }
    if (
      this.specialsThisSession < this.specialScript.length &&
      elapsed >= this.specialScript[this.specialsThisSession].atMs
    ) {
      this.showSpecialGuest();
    }

    this.queue = this.queue.filter((patron) => {
      // 还在路上（走进来、御剑落地）的客人不算排队，耐心从站定那一刻起算
      if (!patron.char.arrived) patron.expiresAt = time + patron.patienceMs;
      if (time >= patron.expiresAt) {
        if (this.focusChar === patron.char) this.returnFromFocus();
        patron.char.say("等太久了……", "cold");
        this.patronWalk(patron.char, patron.kind, 1620, true, () => patron.char.destroy());
        this.log(`${patron.kind.name}候得不耐，拂袖离去`);
        return false;
      }
      return true;
    });
    this.queue.forEach((patron) => {
      patron.char.setPatience((patron.expiresAt - time) / patron.patienceMs);
    });

    this.resolveStaffTasks(time);

    this.booths.forEach((booth, index) => {
      if (booth.state === "cooking" && time >= booth.cookDoneAt) {
        this.finishCook(index, time);
      } else if (booth.state === "dining" && time >= booth.departAt && booth.currentDish) {
        const r = departBooth(booth, time);
        if (!r) return;
        const { matched, hasWish } = r;
        const dishName = r.dish.name;
        const guest = r.name ?? r.kind?.name ?? "食客";
        if (hasWish && !matched) booth.patronChar?.say("这不是我想吃的……", "cold");
        this.walkPatronOut(booth, r.kind, false);
        this.sessionServed += 1;
        this.notifyTask("serve");
        if (matched) this.showWishReaction(this.tablePosition(index).x, FLOOR_Y - 140);
        // 吃到想吃的，或本来就没点名、安稳吃完的，都可能记住这家店
        if (r.rememberDishId) this.rememberRegular(r.name, r.kind, r.rememberDishId, r.regular);
        this.log(
          matched
            ? `${guest}吃到了想吃的${dishName}，满意离店`
            : hasWish
              ? `${guest}没吃到想吃的${dishName}，只付半价`
              : `${guest}用罢${dishName}离店`,
        );
        if (this.session === "running") this.save();
      }
    });

    this.assignStaffWork();
    // 两桌同时用膳时，每 7 秒至少给一次碰杯，不靠随机闲聊撞运气
    if (!this.focusing && time - this.lastClinkAt > 7000) {
      const dining = this.booths.filter((b) => b.state === "dining" && b.patronChar);
      // 三层同屏后，只让同一层的两人碰杯，避免隔楼对话
      const first = dining[0];
      const mate = first ? dining.slice(1).find((b) => b.floor === first.floor) : undefined;
      if (first?.patronChar && mate?.patronChar) this.showClink(first.patronChar, mate.patronChar);
    }
  }

  /** 收益与声望入账：本地打烊与离线补记共用，credited 保证只记一次。 */
  creditSessionRevenue(this: TavernScene) {
    if (this.sessionCredited) return;
    const revenue = this.sessionEstimate?.total ?? this.sessionRevenue;
    this.sessionRevenue = revenue;
    this.coins += revenue;
    this.displayedCoins = this.coins;
    const rep = reputationFromRevenue(revenue);
    this.reputation = gainReputation(this.reputation, rep);
    this.repGainedToday = rep;
    this.sessionCredited = true;
    this.save();
  }

  /** 到点打烊：本局锁定的收益入账、按收益折算声望，清场等结算（ADR-0026）。 */
  finishSession(this: TavernScene) {
    if (this.session !== "running") return;
    this.speedupConfirm = null;
    this.sessionRevenue = this.sessionEstimate?.total ?? 0;
    this.creditSessionRevenue();
    this.session = "ended";
    if (this.focusing) this.returnFromFocus();
    this.queue.forEach((patron) => patron.char.destroy());
    this.queue = [];
    this.booths.forEach((booth) => {
      booth.patronChar?.destroy();
      booth.patronChar = undefined;
      booth.diningProp?.destroy();
      booth.diningProp = undefined;
      clearBooth(booth);
    });
    this.staffRt.forEach((rt) => {
      rt.task = null;
      rt.char.setCarrying(false);
    });
    this.notifyTask("session_done");
    this.log(`营业结束，本局收入 ${this.sessionRevenue} 灵石`);
    this.showEventToast("营业结束", true);
    // 待结算也落盘：关页不能丢掉这一局的收益
    this.save();
    if (this.view === "business") this.settleFinishedSession();
    else if (this.view === "cultivation") this.seatForNight();
  }

  // ===== 视图切换 =====
  /** 回主界面：营业可以在后台继续跑。 */
  enterHome(this: TavernScene) {
    if (false) return;
    const apply = () => {
      this.destroyOverlay();
      this.stopCelebration();
      this.settling = false;
      this.focusTimer?.remove();
      this.focusTimer = undefined;
      this.focusing = false;
      this.clearFocusCard();
      this.setFocusUiHidden(false);
      this.view = "home";
      const cam = this.cameras.main;
      cam.centerOn(CAMERA_CLOSED_X, SCREEN_H / 2);
      cam.setZoom(1);
      this.positionUi(false);
      this.refreshHud();
    };
    if (this.view === "business" && !this.transitioning) {
      this.transitioning = true;
      this.cameras.main.fadeOut(220, 0, 0, 0, () => {
        apply();
        this.cameras.main.fadeIn(220, 0, 0, 0);
        this.transitioning = false;
      });
    } else {
      apply();
    }
  }

  /** 进营业视图；如果这一局已经打烊，进来即结算。 */
  enterBusinessView(this: TavernScene) {
    if (this.transitioning) return;
    const apply = () => {
      this.view = "business";
      this.settling = false;
      const cam = this.cameras.main;
      cam.centerOn(CAMERA_OPEN_X, SCREEN_H / 2);
      cam.setZoom(1);
      // 若刚从修炼视图过来，先把打坐的人放回各自站位，再结算/庆祝
      if (this.session === "ended") {
        for (const e of this.workforce()) {
          const rt = this.staffRt.get(e.id);
          if (!rt) continue;
          rt.task = null;
          rt.char.setCarrying(false);
          rt.char.setMeditating(false);
          if (this.isAway(e.id)) {
            rt.char.setVisible(false);
            continue;
          }
          const home = this.staffHome(e);
          rt.char.teleportTo(home.x, home.y);
        }
      }
      this.positionUi(true);
      this.refreshHud();
      if (this.session === "ended") this.settleFinishedSession();
    };
    if (this.view === "business") {
      apply();
      return;
    }
    this.destroyOverlay();
    this.stopCelebration();
    this.transitioning = true;
    this.cameras.main.fadeOut(220, 0, 0, 0, () => {
      apply();
      this.cameras.main.fadeIn(220, 0, 0, 0);
      this.transitioning = false;
    });
  }

  /** 进修炼视图；营业可以继续在后台跑，修炼的人仍坐在法坛上。 */
  enterCultivationView(this: TavernScene) {
    if (this.transitioning) return;
    const apply = () => {
      this.view = "cultivation";
      this.settling = false;
      this.stopCelebration();
      const cam = this.cameras.main;
      cam.centerOn(CAMERA_CLOSED_X, SCREEN_H / 2);
      cam.setZoom(1);
      this.seatForNight();
      this.positionUi(false);
      this.refreshHud();
    };
    if (this.view === "business") {
      this.destroyOverlay();
      this.transitioning = true;
      this.cameras.main.fadeOut(220, 0, 0, 0, () => {
        apply();
        this.cameras.main.fadeIn(220, 0, 0, 0);
        this.transitioning = false;
      });
    } else {
      apply();
    }
  }

  // ===== 回合 =====
  /** 营业视图第一格：未开业开张、营业中不可点、待结算打开结算单。 */
  onBusinessAction(this: TavernScene) {
    if (this.session === "running" || this.transitioning || this.settling) return;
    if (this.session === "ended") {
      this.settleFinishedSession();
      return;
    }
    if (this.businessCount() === 0) {
      this.showHint("还没有人当班，先在【指派】里安排");
      this.buildAssignmentOverlay();
      return;
    }
    this.openMenu();
  }

  openMenu(this: TavernScene) {
    if (this.session !== "idle" || this.transitioning) return;
    this.refreshTodayWeather();
    this.view = "menu";
    this.buildMenuOverlay();
  }

  startSession(this: TavernScene) {
    if (this.session !== "idle" || this.transitioning) return;
    const menu = this.getMenuPortions();
    if (menu.length === 0) {
      this.showHint("至少选一道菜，并且备够食材才能开张");
      return;
    }
    if (this.businessCount() === 0) {
      this.showHint("还没有人当班，先去【指派】安排");
      this.buildAssignmentOverlay();
      return;
    }
    const input = this.currentSessionInput(menu);
    const durationMs = estimateSessionDurationMs(input);
    const estimate = estimateSessionRevenue(input);
    // 开张即按份数扣料；本局收益与时长就此锁定（ADR-0026）
    this.consumeSessionStock(menu);
    this.destroyOverlay();
    this.stopCelebration();
    this.transitioning = true;

    this.cameras.main.fadeOut(450, 0, 0, 0, () => {
      this.session = "running";
      this.view = "business";
      this.settling = false;
      // 跨过零点后重新取天气：同一天内始终一致
      this.refreshTodayWeather();
      this.cameras.main.centerOn(CAMERA_OPEN_X, SCREEN_H / 2);
      this.cameras.main.setZoom(1);
      this.focusTimer?.remove();
      this.focusing = false;
      this.positionUi(true);
      this.sessionStartedAt = Date.now();
      this.sessionEndsAt = this.sessionStartedAt + durationMs;
      this.sessionDurationMs = durationMs;
      this.sessionEstimate = estimate;
      this.menuAtOpen = menu;
      this.sessionCredited = false;

      this.queue.forEach((p) => p.char.destroy());
      this.queue = [];
      this.booths.forEach((booth) => {
        booth.patronChar?.destroy();
        booth.patronChar = undefined;
        booth.diningProp?.destroy();
        booth.diningProp = undefined;
        clearBooth(booth);
      });
      this.pendingFireId = null;

      for (const e of this.workforce()) {
        const rt = this.staffRt.get(e.id);
        if (!rt) continue;
        rt.task = null;
        rt.floor = 0;
        rt.char.setCarrying(false);
        rt.char.setMeditating(false);
        rt.char.setDepth(20);
        if (this.isAway(e.id) || e.assignment === "cultivating") {
          rt.char.setVisible(false);
          continue;
        }
        const h = this.staffHome(e);
        rt.char.teleportTo(h.x, h.y);
      }

      this.dishCursor = 0;
      this.sessionServed = 0;
      this.firstGuestShown = false;
      this.activeFloor = 0;
      this.applyFloorLook();
      this.relayoutTables();
      this.refreshBoothVisibility();
      this.refreshFloorTabs();
      this.sessionRevenue = 0;
      this.lastGift = null;
      this.regularsToday.clear();
      this.regularDueToday = this.regulars.length > 0;
      this.lastClinkAt = 0;
      const specialDish = DISHES.find((d) => d.id === this.currentDailySpecial());
      if (specialDish) {
        const base = this.baseDishPrice(specialDish);
        const pct = base > 0 ? Math.round((this.dishPrice(specialDish) / base - 1) * 100) : 0;
        this.log(`今日招牌：${specialDish.name}，售价 +${pct}%`);
      }
      this.log(`今日天气：${this.weather.name}——${this.weather.desc}`);
      // 表演客流与事件在开张时排好；收益不依赖它们
      const minutes = durationMs / 60_000;
      this.patronsTotal = Math.max(
        3,
        Math.round(minutes * GAME.session.patronsPerMinute + getRepLevel(this.reputation)),
      );
      this.patronsSpawned = 0;
      this.repGainedToday = 0;
      this.lastScriptLines = [];
      this.lastScriptCoins = 0;
      this.arrivalTimes = spreadSchedule(this.patronsTotal, durationMs);
      if (this.arrivalTimes.length) {
        this.arrivalTimes[0] = Math.min(this.arrivalTimes[0], GAME.session.firstArrivalMs);
      }
      const eventCount = Math.min(
        MAX_EVENTS_PER_SESSION,
        Math.max(1, Math.floor(minutes / GAME.events.minutesPerEvent)),
      );
      this.eventTimes = spreadSchedule(eventCount, durationMs);
      this.eventsThisSession = 0;
      this.eventScript = this.eventTimes.map((atMs) => this.rollEventScript(atMs));
      // 特殊客人：按声望解锁池子抽取，营业中只演出，打烊时结算
      const guestCount = Math.min(
        GAME.specialGuests.maxPerSession,
        Math.max(1, Math.floor(minutes / GAME.specialGuests.minutesPerGuest)),
      );
      const guestPool = unlockedSpecialGuests(this.reputation);
      this.specialScript =
        guestCount > 0
          ? spreadSchedule(guestCount, durationMs)
              .map((atMs) => {
                const guest = pickSpecialGuest(guestPool, Math.random());
                return guest
                  ? { atMs, guest, ingredientId: guest.ingredients > 0 ? pickRewardIngredient() : null }
                  : null;
              })
              .filter((s): s is ScriptedSpecial => s !== null)
          : [];
      this.specialsThisSession = 0;
      this.lastSpecialLines = [];
      this.lastSpecialCoins = 0;
      this.grantDailyGift();
      this.notifyTask("start_session");
      // 开局先落一次快照：关页期间营业照墙钟继续
      this.save();
      playSfx("open");
      this.log(
        `开张大吉：备 ${estimate.items.reduce((sum, i) => sum + i.portions, 0)} 份，预计营业 ${formatDuration(durationMs)}、收入 ${estimate.total} 灵石`,
      );
      this.showDayBanner();
      if (this.day === 1) this.showHint("营业按现实时间走，关掉页面也在继续；回来时看结算即可");

      this.cameras.main.fadeIn(450, 0, 0, 0);
      this.transitioning = false;
    });
  }

  /** 每道已选菜的份数；受库存上限约束，0 份的菜不进本局菜单。 */
  getMenuPortions(this: TavernScene): MenuPortion[] {
    return this.getMenuDishes()
      .map((d) => ({
        dishId: d.id,
        portions: Math.max(0, Math.min(this.menuPortions.get(d.id) ?? 0, this.maxPortionsFor(d.id))),
      }))
      .filter((m) => m.portions > 0);
  }

  /** 这道菜最多能做几份：配方里最紧缺的那种食材决定上限。 */
  maxPortionsFor(this: TavernScene, dishId: string): number {
    const dish = getDishById(dishId);
    if (!dish || dish.recipe.length === 0) return 0;
    return Math.min(...dish.recipe.map((id) => this.inventory[id] ?? 0));
  }

  /** 开张输入：菜单份数 + 酒楼/灶台/当班掌勺/楼层/当日加成与声望。 */
  currentSessionInput(this: TavernScene, menu: MenuPortion[]): SessionInput {
    const cooks = this.workforce().filter(
      (e) => e.assignment === "business" && !this.isAway(e.id) && e.jobs.some((j) => j.job === "cook" && j.on),
    );
    const cookStars = cooks.reduce((best, e) => Math.max(best, getEffectiveStars(e, "cook")), 0) || 1;
    return {
      menu,
      level: this.level,
      stoveLevel: this.stoveLevel,
      cookStars,
      cooks: Math.max(1, cooks.length),
      floorsBuilt: this.floorsBuilt,
      day: this.day,
      specialDishId: this.currentDailySpecial(),
      regularWishDishIds: this.regulars.map((r) => r.wish),
      reputation: this.reputation,
    };
  }

  /** 开张时按份数与配方一次性扣食材。 */
  consumeSessionStock(this: TavernScene, menu: MenuPortion[]) {
    const next = { ...this.inventory };
    for (const m of menu) {
      const dish = getDishById(m.dishId);
      if (!dish) continue;
      for (const id of dish.recipe) next[id] = Math.max(0, (next[id] ?? 0) - m.portions);
    }
    this.inventory = next;
  }

  /** 预生成一个随机事件：出现时刻、事件本身与涉及的食材在开张时定下。 */
  rollEventScript(this: TavernScene, atMs: number): ScriptedEvent {
    const event = pickRandomEvent(Math.random());
    const ingredientId =
      event.ingredients > 0
        ? pickRewardIngredient()
        : event.ingredients < 0
          ? pickLossIngredient(this.inventory)
          : null;
    return { atMs, event, ingredientId };
  }

  /** 玩家打开已打烊的一局：扣工资/租金、天数 +1、记欠债天数。 */
  settleFinishedSession(this: TavernScene) {
    if (this.session !== "ended" || this.settling) return;
    this.focusTimer?.remove();
    this.focusTimer = undefined;
    this.focusing = false;
    this.focusChar = undefined;
    this.clearFocusCard();
    this.setFocusUiHidden(false);
    this.settling = true;
    this.staffRt.forEach((rt) => {
      rt.task = null;
      rt.char.setCarrying(false);
    });
    this.displayedCoins = this.coins;
    playSfx("close");
    this.log("打烊，今日营业结束");
    this.lastSpecialLines = this.settleSessionSpecials();
    this.lastScriptLines = this.settleSessionScript();
    this.lastWages = this.settleWages();
    this.lastLoanDues = this.settleLoans();
    this.lastRent = getDailyRent(this.level) + getFloorRent(this.floorsBuilt);
    this.coins -= this.lastRent;
    this.day += 1;
    this.meta = updateMeta(this.meta, {
      served: this.sessionServed,
      revenue: this.sessionRevenue,
      realmIndex: this.realmIndex(),
      day: Math.max(1, this.day - 1),
      level: this.level,
    });
    // 余额为负即欠债：不清档，只是不能扩张、常客不来（ADR-0020）
    this.negativeStreak = this.coins < 0 ? this.negativeStreak + 1 : 0;
    // 结算完成后这一局就结束了
    this.session = "idle";
    this.sessionEstimate = null;
    this.sessionCredited = false;
    this.startCelebration();
    this.buildSettlementOverlay();
    this.menuAtOpen = [];
    this.save();
  }

  /** 特殊客人统一入账，返回结算单明细。 */
  settleSessionSpecials(this: TavernScene): string[] {
    const lines: string[] = [];
    let coins = 0;
    let stock = { ...this.inventory };
    for (const s of this.specialScript) {
      coins += s.guest.coins;
      if (s.guest.ingredients !== 0 && s.ingredientId) {
        stock = adjustIngredient(stock, s.ingredientId, s.guest.ingredients);
      }
      const parts: string[] = [];
      if (s.guest.coins !== 0) parts.push(`+${s.guest.coins} 灵石`);
      if (s.guest.ingredients !== 0 && s.ingredientId) {
        parts.push(`${INGREDIENT_BY_ID[s.ingredientId].name} +${s.guest.ingredients}`);
      }
      lines.push(`【贵客】${s.guest.name}：${s.guest.text}${parts.length ? `（${parts.join("，")}）` : ""}`);
    }
    this.coins += coins;
    this.lastSpecialCoins = coins;
    this.inventory = stock;
    this.displayedCoins = this.coins;
    return lines;
  }

  /** 把本局预生成的事件统一入账，返回结算单明细；只在这里改灵石与食材。 */
  settleSessionScript(this: TavernScene): string[] {
    const lines: string[] = [];
    let coins = 0;
    let stock = { ...this.inventory };
    for (const s of this.eventScript) {
      const { event, ingredientId } = s;
      if (event.coins !== 0) coins += event.coins;
      if (event.ingredients !== 0 && ingredientId) {
        stock = adjustIngredient(stock, ingredientId, event.ingredients);
      }
      const parts: string[] = [];
      if (event.coins !== 0) parts.push(`${event.coins > 0 ? "+" : ""}${event.coins} 灵石`);
      if (event.ingredients !== 0 && ingredientId) {
        parts.push(`${INGREDIENT_BY_ID[ingredientId].name} ${event.ingredients > 0 ? "+" : ""}${event.ingredients}`);
      }
      lines.push(`【事件】${event.text}${parts.length ? `（${parts.join("，")}）` : ""}`);
    }
    this.coins += coins;
    this.lastScriptCoins = coins;
    this.inventory = stock;
    this.displayedCoins = this.coins;
    return lines;
  }

  /** 每回合按剩余本息均摊一期。 */
  settleLoans(this: TavernScene): { name: string; due: number }[] {
    const details: { name: string; due: number }[] = [];
    for (const loan of this.activeLoans) {
      if (loan.periodsLeft <= 0) continue;
      const due = getLoanDue(loan.remaining, loan.periodsLeft);
      loan.remaining -= due;
      loan.periodsLeft -= 1;
      this.coins -= due;
      details.push({ name: loan.name, due });
    }
    this.activeLoans = this.activeLoans.filter((l) => l.periodsLeft > 0);
    this.displayedCoins = this.coins;
    return details;
  }

  // ===== 现实天色 =====
  /** 唯一的现实时间读取点；Debug 可以覆盖成白天/夜晚方便验证。 */
  realNow(this: TavernScene): Date {
    if (this.debugClockMinutes === null) return new Date();
    return new Date(
      2000,
      0,
      1,
      Math.floor(this.debugClockMinutes / 60) % 24,
      Math.floor(this.debugClockMinutes % 60),
    );
  }

  /** 状态栏最右的现实时间；古制与数字由设置决定（ADR-0028）。 */
  clockLabel(this: TavernScene): string {
    return formatRealClockLabel(getRealMinutes(this.realNow()), getClockStyle(), getAncientOnly());
  }

  updateSky(this: TavernScene, _time: number) {
    const minutes = getRealMinutes(this.realNow());
    const day = isDaylight(minutes);
    const dayK = getDaylightProgress(minutes);
    const nightK = getNightProgress(minutes);
    const color = realSkyColor(minutes);

    this.skyRect.setFillStyle(color, 1);
    // 营业视图在室内看不到天空：按天色亮度压一层夜色，让「夜晚经营」看得出来
    const lum =
      (0.299 * ((color >> 16) & 0xff) + 0.587 * ((color >> 8) & 0xff) + 0.114 * (color & 0xff)) / 255;
    this.businessNightTint.setAlpha(Phaser.Math.Clamp((0.6 - lum) * 0.7, 0, 0.32));
    this.stars.forEach((star) => star.setVisible(!day));
    // 室内窗户透出的天光与外面同步；夜里窗户只剩余夜色
    if (this.windowViews.length) {
      let winColor = NIGHT_COLOR;
      if (day) {
        const sky = Phaser.Display.Color.IntegerToColor(color);
        const warm = Phaser.Display.Color.IntegerToColor(0x8a6a4a);
        const mixed = Phaser.Display.Color.Interpolate.ColorWithColor(sky, warm, 100, 28);
        winColor = Phaser.Display.Color.GetColor(mixed.r, mixed.g, mixed.b);
      }
      this.windowViews.forEach((w) => w.setFillStyle(winColor, 1));
    }

    // 太阳白天从左弧到右，月亮夜里从左弧到右
    const k = day ? dayK : nightK;
    const x = 80 + (SCREEN_W - 160) * k;
    const y = 250 - Math.sin(Math.PI * k) * 170;
    this.sunMoon.setPosition(x, y);
    this.sunMoon.setFillStyle(day ? 0xffe8a0 : 0xdfe6ff, 1);
    this.sunMoon.setRadius(day ? 34 : 26);
    // 夜里给月亮咬出一弯缺口
    this.moonShadow.setVisible(!day);
    this.moonHalo.setVisible(!day);
    if (!day) {
      this.moonShadow.setPosition(x + 12, y - 8).setRadius(24).setFillStyle(color, 1);
      this.moonHalo.setPosition(x, y);
    }
  }
}
