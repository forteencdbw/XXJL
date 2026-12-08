// 存档在场景这一侧：把场景状态打包成存档、把存档赋回场景、读写 localStorage。
// 新档默认值与读档清洗在 src/save.ts（纯逻辑，有单测）。
import { newSave, parseSave, SAVE_VERSION } from "../save";
import { startingArrayState } from "../array";
import type { SaveData, SessionSnapshot } from "../save";
import { GAME } from "../config";
import { spreadSchedule } from "../logic";
import { SAVE_KEY } from "./constants";
import type { TavernScene } from "./TavernScene";

export class SaveMethods {
  /** 只存经营进度与选择；营业中与待结算都存快照，关页不丢这一局（ADR-0026）。 */
  buildSaveData(this: TavernScene): SaveData {
    return {
      v: SAVE_VERSION,
      coins: this.coins,
      jade: this.jade,
      ingredients: this.inventory,
      gathering: this.gathering,
      tasks: this.taskState,
      level: this.level,
      stoveLevel: this.stoveLevel,
      signLevel: this.signLevel,
      reputation: this.reputation,
      shopkeeper: this.shopkeeper,
      employees: this.employees,
      candidates: this.candidates,
      candidatesDay: this.candidatesDay,
      recruitPity: this.recruitPity,
      nextStaffId: this.nextStaffId,
      borrowedIds: [...this.borrowedIds],
      activeLoans: this.activeLoans,
      negativeStreak: this.negativeStreak,
      pills: this.pills,
      mentee: this.mentee,
      day: this.day,
      ascensions: this.ascensions,
      selectedDishIds: [...this.selectedDishIds],
      playerGender: this.playerGender,
      meta: this.meta,
      regulars: this.regulars,
      lastGiftDate: this.lastGiftDate,
      giftStreak: this.giftStreak,
      floorsBuilt: this.floorsBuilt,
      array: { pieces: this.arrayState.pieces.map((p) => ({ ...p, cell: p.cell ? { ...p.cell } : null })) },
      // 营业中与待结算都落盘：关页不能丢掉这一局（ADR-0026）
      session: this.session === "idle" ? undefined : this.sessionSnapshot(),
    };
  }

  /** 营业中的存档快照：开张时锁定的剧本与结束时刻。 */
  sessionSnapshot(this: TavernScene): SessionSnapshot {
    return {
      day: this.day,
      startedAt: this.sessionStartedAt,
      endsAt: this.sessionEndsAt,
      revenue: this.sessionEstimate?.total ?? 0,
      menu: this.menuAtOpen,
      events: this.eventScript.map((s) => ({
        atMs: s.atMs,
        event: { ...s.event, weight: 1 },
        ingredientId: s.ingredientId,
      })),
      eventsDone: this.eventsThisSession,
      specials: this.specialScript.map((s) => ({
        atMs: s.atMs,
        guest: { id: s.guest.id, name: s.guest.name, text: s.guest.text, coins: s.guest.coins, ingredients: s.guest.ingredients },
        ingredientId: s.ingredientId,
      })),
      specialsDone: this.specialsThisSession,
      served: this.sessionServed,
      credited: this.sessionCredited,
    };
  }

  /** 把一份（已清洗的）存档赋回场景。 */
  applySave(this: TavernScene, data: SaveData) {
    this.coins = data.coins;
    this.displayedCoins = data.coins;
    this.jade = data.jade;
    this.inventory = { ...data.ingredients };
    this.gathering = { ...data.gathering };
    this.taskState = { ...data.tasks, completed: [...data.tasks.completed] };
    this.level = data.level;
    this.stoveLevel = data.stoveLevel;
    this.signLevel = data.signLevel;
    this.reputation = data.reputation;
    this.shopkeeper = data.shopkeeper;
    this.employees = data.employees;
    this.candidates = data.candidates;
    this.candidatesDay = data.candidatesDay;
    this.recruitPity = data.recruitPity;
    this.nextStaffId = data.nextStaffId;
    this.borrowedIds = new Set(data.borrowedIds);
    this.activeLoans = data.activeLoans;
    this.negativeStreak = data.negativeStreak;
    this.pills = { ...data.pills };
    this.mentee = data.mentee;
    this.day = data.day;
    this.ascensions = data.ascensions;
    this.selectedDishIds = new Set(data.selectedDishIds);
    this.playerGender = data.playerGender;
    this.meta = data.meta;
    this.regulars = data.regulars;
    this.lastGiftDate = data.lastGiftDate;
    this.giftStreak = data.giftStreak;
    this.floorsBuilt = data.floorsBuilt;
    this.arrayState = data.array ?? startingArrayState();
    this.restoreInterruptedSession(data.session);
  }

  /** 上次关页时还在营业：按墙钟续上；已经过了打烊时刻就直接进入待结算（ADR-0026）。 */
  restoreInterruptedSession(this: TavernScene, s: SessionSnapshot | undefined) {
    if (!s || s.day !== this.day) return;
    this.sessionStartedAt = s.startedAt;
    this.sessionEndsAt = s.endsAt;
    this.sessionDurationMs = Math.max(0, s.endsAt - s.startedAt);
    this.sessionRevenue = s.revenue;
    this.sessionEstimate = { total: s.revenue, items: [] };
    this.menuAtOpen = s.menu;
    this.sessionServed = s.served;
    this.sessionCredited = s.credited;
    this.eventTimes = s.events.map((e) => e.atMs);
    this.eventScript = s.events;
    this.eventsThisSession = s.eventsDone;
    this.specialScript = s.specials.map((sp) => ({ atMs: sp.atMs, guest: { ...sp.guest, minRepLevel: 1, weight: 1 }, ingredientId: sp.ingredientId }));
    this.specialsThisSession = s.specialsDone;
    this.session = Date.now() >= s.endsAt ? "ended" : "running";
    this.interruptedSession = true;
    // 离线期间到了打烊时刻：收益与声望在这里补记一次
    if (this.session === "ended" && !this.sessionCredited) {
      this.creditSessionRevenue();
    }
    if (this.session === "running") {
      // 表演重新排期，从回来这一刻接着演
      const remaining = Math.max(0, s.endsAt - Date.now());
      this.patronsTotal = Math.max(3, Math.round((remaining / 60_000) * GAME.session.patronsPerMinute));
      this.patronsSpawned = 0;
      this.arrivalTimes = spreadSchedule(this.patronsTotal, remaining);
    }
  }

  /** 准备阶段、营业中与待结算都落盘；待结算也存快照，关页不丢收益。 */
  save(this: TavernScene) {
    if (this.suppressSave) return;
    this.writeSave(this.buildSaveData());
  }

  writeSave(this: TavernScene, data: SaveData) {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    } catch {
      // 隐私模式或存储已满：放弃本次存档，不影响当前对局
    }
  }

  /** 读档并赋回场景；没有存档、损坏或版本不符时按新档开局。返回是否读到了有效存档。 */
  loadSave(this: TavernScene): boolean {
    let data: SaveData | null = null;
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(SAVE_KEY);
      data = raw ? parseSave(JSON.parse(raw)) : null;
    } catch {
      data = null;
    }
    // v8 及更早的存档结构不兼容，明确提示而不是静默丢进度
    this.oldSaveRejected = !!raw && data === null;
    this.applySave(data ?? newSave());
    return data !== null;
  }
}
