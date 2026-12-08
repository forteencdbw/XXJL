// 存档编解码（纯逻辑，不依赖 Phaser）：新档长什么样、读进来的数据怎么清洗，都只在这里。
// 未上线前不做迁移：新增字段靠清洗补默认值；结构不兼容时才升 SAVE_VERSION，旧存档与旧导出码直接作废。
import {
  DISHES,
  EMPTY_META,
  FLOOR_UNLOCKS,
  GATHERING_SPOTS,
  INGREDIENTS,
  SHOPKEEPER_ID,
  STARTING_COINS,
  STARTING_JADE,
  createShopkeeper,
  sanitizeEmployees,
  startingStock,
} from "./logic";
import type { Employee, GatherAssignment, IngredientStock, MenuPortion, MetaStats, RootElement } from "./logic";
import { PILL_NAMES } from "./cultivation";
import { sanitizeArrayState, startingArrayState } from "./array";
import type { ArrayState } from "./array";
import { newTaskState, sanitizeTaskState } from "./tasks";
import type { TaskState } from "./tasks";

export const SAVE_VERSION = 9;

function sanitizeSession(raw: unknown): SessionSnapshot | undefined {
  const s = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : null;
  if (!s) return undefined;
  const n = (v: unknown) => Math.max(0, Math.floor(Number.isFinite(v) ? Number(v) : 0));
  const startedAt = n(s.startedAt);
  const endsAt = n(s.endsAt);
  if (endsAt <= startedAt) return undefined;
  const menu: MenuPortion[] = (Array.isArray(s.menu) ? s.menu : [])
    .map((m) => (m && typeof m === "object" ? (m as Record<string, unknown>) : null))
    .filter((m): m is Record<string, unknown> => !!m && typeof m.dishId === "string" && Number.isFinite(m.portions))
    .map((m) => ({ dishId: m.dishId as string, portions: n(m.portions) }));
  const events: ScriptedEventSnapshot[] = (Array.isArray(s.events) ? s.events : [])
    .map((e) => (e && typeof e === "object" ? (e as Record<string, unknown>) : null))
    .filter((e): e is Record<string, unknown> => !!e && Number.isFinite(e.atMs) && !!e.event && typeof e.event === "object")
    .map((e) => {
      const ev = e.event as Record<string, unknown>;
      return {
        atMs: n(e.atMs),
        event: {
          id: typeof ev.id === "string" ? ev.id : "",
          text: typeof ev.text === "string" ? ev.text : "",
          kind: ev.kind === "bad" ? ("bad" as const) : ("good" as const),
          coins: Math.trunc(Number(ev.coins) || 0),
          ingredients: Math.trunc(Number(ev.ingredients) || 0),
          weight: 1,
        },
        ingredientId: typeof e.ingredientId === "string" ? e.ingredientId : null,
      };
    });
  const specials = (Array.isArray(s.specials) ? s.specials : [])
    .map((e) => (e && typeof e === "object" ? (e as Record<string, unknown>) : null))
    .filter((e): e is Record<string, unknown> => !!e && Number.isFinite(e.atMs) && !!e.guest && typeof e.guest === "object")
    .map((e) => {
      const g = e.guest as Record<string, unknown>;
      return {
        atMs: n(e.atMs),
        guest: {
          id: typeof g.id === "string" ? g.id : "",
          name: typeof g.name === "string" ? g.name : "贵客",
          text: typeof g.text === "string" ? g.text : "",
          coins: Math.trunc(Number(g.coins) || 0),
          ingredients: Math.trunc(Number(g.ingredients) || 0),
        },
        ingredientId: typeof e.ingredientId === "string" ? e.ingredientId : null,
      };
    });
  return {
    day: Math.max(1, n(s.day)),
    startedAt,
    endsAt,
    revenue: n(s.revenue),
    menu,
    events,
    eventsDone: n(s.eventsDone),
    specials,
    specialsDone: n(s.specialsDone),
    served: n(s.served),
    credited: s.credited === true,
  };
}

export interface RegularGuest {
  name: string;
  kindId: string;
  wish: string;
  visits: number;
}

/** 开张时预生成的一位特殊客人（存档里的最小形状）。 */
export interface SpecialGuestSnapshot {
  id: string;
  name: string;
  text: string;
  coins: number;
  ingredients: number;
}

/** 开张时预生成的一个随机事件（存档里的最小形状）。 */
export interface ScriptedEventSnapshot {
  atMs: number;
  event: { id: string; text: string; kind: "good" | "bad"; coins: number; ingredients: number; weight: number };
  ingredientId: string | null;
}

/** 营业中的进行时：开张时锁定的剧本（ADR-0026），恢复后按墙钟续上或直接结算。 */
export interface SessionSnapshot {
  day: number;
  /** 开张与打烊的现实时间戳（毫秒） */
  startedAt: number;
  endsAt: number;
  /** 开张时锁定的预计收益 */
  revenue: number;
  menu: MenuPortion[];
  /** 预生成的事件与已播出的数量，避免读档后重复结算 */
  events: ScriptedEventSnapshot[];
  eventsDone: number;
  /** 预生成的贵客与已演出的数量 */
  specials: { atMs: number; guest: SpecialGuestSnapshot; ingredientId: string | null }[];
  specialsDone: number;
  /** 已演完的食客数，账簿与成就用 */
  served: number;
  /** 收益与声望是否已入账，避免读档后重复给 */
  credited: boolean;
}

export interface SaveData {
  v: typeof SAVE_VERSION;
  coins: number;
  /** 看广告攒的加速货币；飞升保留 */
  jade: number;
  /** 按食材 id 分别计数 */
  ingredients: IngredientStock;
  /** 采集点 id → 当前占用；冷却按 startedAt 的现实时间差恢复 */
  gathering: Record<string, GatherAssignment>;
  /** 主线任务：当前任务、目标进度、已完成清单 */
  tasks: TaskState;
  level: number;
  stoveLevel: number;
  signLevel: number;
  /** 修仙界对本店的累计印象，决定每天到店人数与稀客比例。 */
  reputation: number;
  /** 掌柜（也是员工，不能辞退、不领工资）。 */
  shopkeeper: Employee;
  employees: Employee[];
  /** 今日招聘候选人与生成它们的天数。 */
  candidates: Employee[];
  candidatesDay: number;
  /** 招聘保底：连续多少批没出天灵根。 */
  recruitPity: number;
  nextStaffId: number;
  borrowedIds: string[];
  activeLoans: { name: string; remaining: number; periodsLeft: number }[];
  negativeStreak: number;
  /** 丹药库存：丹药 id → 数量（突破丹、护脉丹、疗伤丹）。 */
  pills: Record<string, number>;
  /** 正在受掌柜指点的伙计 id。 */
  mentee: number | null;
  day: number;
  ascensions: number;
  selectedDishIds: string[];
  playerGender: "male" | "female";
  meta: MetaStats;
  regulars: RegularGuest[];
  /** 营业中的快照：开张时锁定的剧本与结束时刻。只在营业中或待结算时写入。 */
  session?: SessionSnapshot;
  /** 最近一次领开市利是的本机日期（YYYY-MM-DD）与连续天数。 */
  lastGiftDate?: string;
  giftStreak: number;
  floorsBuilt: number;
  /** 聚灵阵：持有的独立形状件、摆放坐标/旋转与蒲垫指派；缺字段按开局赠件清洗。 */
  array?: ArrayState;
}

/** 新档要从上一份继承的东西：荒废旧档重开时保留仙缘、掌柜本人、账簿与利是记录；全新存档都不传。 */
export interface SaveCarry {
  ascensions?: number;
  playerGender?: "male" | "female";
  shopkeeperRoot?: RootElement[];
  meta?: MetaStats;
  lastGiftDate?: string;
  giftStreak?: number;
  jade?: number;
  tasks?: TaskState;
}

/** 新档：第 1 日从主界面开始。所有开局数值只在这里。 */
export function newSave(carry: SaveCarry = {}): SaveData {
  const shopkeeper = createShopkeeper();
  return {
    v: SAVE_VERSION,
    coins: STARTING_COINS,
    jade: carry.jade ?? STARTING_JADE,
    ingredients: startingStock(),
    gathering: {},
    tasks: carry.tasks ? sanitizeTaskState(carry.tasks) : newTaskState(),
    level: 1,
    stoveLevel: 0,
    signLevel: 0,
    reputation: 0,
    shopkeeper: carry.shopkeeperRoot ? { ...shopkeeper, root: carry.shopkeeperRoot } : shopkeeper,
    employees: [],
    candidates: [],
    candidatesDay: 0,
    recruitPity: 0,
    nextStaffId: 1,
    borrowedIds: [],
    activeLoans: [],
    negativeStreak: 0,
    pills: {},
    mentee: null,
    day: 1,
    ascensions: carry.ascensions ?? 0,
    selectedDishIds: DISHES.filter((d) => d.unlockLevel <= 1).map((d) => d.id),
    playerGender: carry.playerGender ?? "male",
    meta: carry.meta ?? { ...EMPTY_META, topDays: [] },
    regulars: [],
    lastGiftDate: carry.lastGiftDate,
    giftStreak: carry.giftStreak ?? 0,
    floorsBuilt: 0,
    array: startingArrayState(),
  };
}

/** 这个酒楼等级最多能起几层楼（按 config 的解锁等级）。 */
export function getMaxFloorsBuilt(level: number): number {
  return FLOOR_UNLOCKS.filter((unlock) => level >= unlock.level).length;
}

/**
 * 读档与导入导出码共用：版本不对或不是对象时返回 null；
 * 其余字段逐项清洗，缺失或坏掉的按新档默认值补上，不会把坏数据带进游戏。
 */
export function parseSave(raw: unknown): SaveData | null {
  if (!raw || typeof raw !== "object") return null;
  const data = raw as Partial<Record<keyof SaveData, unknown>> & Record<string, unknown>;
  if (data.v !== SAVE_VERSION) return null;
  const base = newSave();
  const num = (value: unknown, fallback: number) =>
    typeof value === "number" && Number.isFinite(value) ? value : fallback;
  const count = (value: unknown, fallback = 0) => Math.max(0, Math.floor(num(value, fallback)));
  const arr = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
  const strings = (value: unknown) => arr(value).filter((v): v is string => typeof v === "string");
  const rec = (value: unknown) => (value && typeof value === "object" ? (value as Record<string, unknown>) : null);

  const level = Math.max(1, Math.floor(num(data.level, 1)));
  // 身份字段以代码为准，防止导出码把掌柜改成可辞退的伙计
  const keeper = sanitizeEmployees([data.shopkeeper], 0)[0] ?? base.shopkeeper;
  const employees = sanitizeEmployees(data.employees);
  const candidates = sanitizeEmployees(data.candidates);
  const maxId = Math.max(0, ...[...employees, ...candidates].map((e) => e.id));
  // 食材按 config 的清单逐项取数，未知食材丢弃、缺失补 0
  const stockRec = rec(data.ingredients);
  const ingredients = Object.fromEntries(
    INGREDIENTS.map((i) => [i.id, count(stockRec?.[i.id])]),
  ) as IngredientStock;
  // 采集占用：员工必须存在、食材必须属于该采集点；同一个员工只认第一处
  const staffIds = new Set([SHOPKEEPER_ID, ...employees.map((e) => e.id)]);
  const gatheringRaw = rec(data.gathering);
  const gathering: Record<string, GatherAssignment> = {};
  if (gatheringRaw) {
    const seen = new Set<number>();
    for (const spot of GATHERING_SPOTS) {
      const g = rec(gatheringRaw[spot.id]);
      if (!g) continue;
      const employeeId = Math.floor(num(g.employeeId, -1));
      if (
        !staffIds.has(employeeId) ||
        seen.has(employeeId) ||
        typeof g.ingredientId !== "string" ||
        !spot.ingredients.includes(g.ingredientId) ||
        !Number.isFinite(g.startedAt)
      ) {
        continue;
      }
      seen.add(employeeId);
      gathering[spot.id] = {
        employeeId,
        ingredientId: g.ingredientId,
        startedAt: num(g.startedAt, 0),
      };
    }
  }
  const session = sanitizeSession(data.session);
  const meta = rec(data.meta);
  const metaStats: MetaStats = meta
    ? {
        days: count(meta.days),
        served: count(meta.served),
        revenue: count(meta.revenue),
        bestRevenue: count(meta.bestRevenue),
        bestServed: count(meta.bestServed),
        peakRealm: count(meta.peakRealm),
        topDays: arr(meta.topDays)
          .map(rec)
          .filter(
            (r): r is Record<string, number> =>
              !!r && [r.day, r.level, r.served, r.revenue].every((v) => typeof v === "number" && Number.isFinite(v)),
          )
          .map((r) => ({
            day: Math.max(1, Math.floor(r.day)),
            level: Math.max(1, Math.floor(r.level)),
            served: count(r.served),
            revenue: count(r.revenue),
          }))
          .sort((a, b) => b.revenue - a.revenue)
          .slice(0, 5),
      }
    : base.meta;

  return {
    v: SAVE_VERSION,
    coins: num(data.coins, base.coins),
    jade: count(data.jade),
    ingredients,
    gathering,
    tasks: sanitizeTaskState(data.tasks),
    level,
    stoveLevel: count(data.stoveLevel),
    signLevel: count(data.signLevel),
    reputation: count(data.reputation),
    shopkeeper: { ...keeper, id: SHOPKEEPER_ID, name: "掌柜" },
    employees,
    candidates,
    candidatesDay: count(data.candidatesDay),
    recruitPity: count(data.recruitPity),
    nextStaffId: Math.max(maxId + 1, count(data.nextStaffId)),
    borrowedIds: strings(data.borrowedIds),
    activeLoans: arr(data.activeLoans)
      .map(rec)
      .filter(
        (l): l is Record<string, number> & { name: string } =>
          !!l && typeof l.name === "string" && Number.isFinite(l.remaining) && Number.isFinite(l.periodsLeft),
      )
      .map((l) => ({ name: l.name, remaining: Math.max(0, l.remaining), periodsLeft: count(l.periodsLeft) })),
    negativeStreak: count(data.negativeStreak),
    pills: Object.fromEntries(
      Object.keys(PILL_NAMES)
        .map((id) => [id, count(rec(data.pills)?.[id])] as const)
        .filter(([, n]) => n > 0),
    ),
    mentee: employees.some((e) => e.id === data.mentee) ? (data.mentee as number) : null,
    day: Math.max(1, Math.floor(num(data.day, 1))),
    ascensions: count(data.ascensions),
    selectedDishIds: strings(data.selectedDishIds),
    playerGender: data.playerGender === "female" ? "female" : "male",
    meta: metaStats,
    regulars: arr(data.regulars)
      .map(rec)
      .filter(
        (r): r is Record<string, string> =>
          !!r && typeof r.name === "string" && typeof r.kindId === "string" && typeof r.wish === "string",
      )
      .slice(0, 6)
      .map((r) => ({ name: r.name, kindId: r.kindId, wish: r.wish, visits: Math.max(1, count(r.visits)) })),
    session,
    lastGiftDate:
      typeof data.lastGiftDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(data.lastGiftDate)
        ? data.lastGiftDate
        : undefined,
    giftStreak: count(data.giftStreak),
    floorsBuilt: Math.min(getMaxFloorsBuilt(level), count(data.floorsBuilt)),
    array: sanitizeArrayState(data.array, level, staffIds),
  };
}
