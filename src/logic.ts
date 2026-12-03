// 纯数值逻辑：不依赖 Phaser / DOM，便于单元测试。数值本身都在 config.ts。
import { GAME } from "./config";
import { newCultivation, sanitizeCultivation } from "./cultivation";
import type { Cultivation } from "./cultivation";

/** 员工可勾选的两项工作：跑堂（领座与传菜）/ 烹饪。 */
export type Job = "seat" | "cook";
export const JOBS: Job[] = ["seat", "cook"];
/** 「seat」是跑堂：领座与传菜两件事。 */
export const JOB_NAMES: Record<Job, string> = { seat: "跑堂", cook: "烹饪" };

/** 五项属性：根骨、神识、机缘各管一件事，悟性、气感留给修行。 */
export type Stat = "gengu" | "wuxing" | "shenshi" | "jiyuan" | "qigan";
export const STATS: Stat[] = ["gengu", "wuxing", "shenshi", "jiyuan", "qigan"];
export const STAT_NAMES: Record<Stat, string> = { gengu: "根骨", wuxing: "悟性", shenshi: "神识", jiyuan: "机缘", qigan: "气感" };
export const JOB_STAT: Record<Job, Stat> = { seat: "gengu", cook: "shenshi" };

/** 五行灵根；火、水各对口一项工作，金、木、土留给功法。 */
export type RootElement = "metal" | "wood" | "water" | "fire" | "earth";
export const ELEMENTS: RootElement[] = ["metal", "wood", "water", "fire", "earth"];
export const ELEMENT_NAMES: Record<RootElement, string> = { metal: "金", wood: "木", water: "水", fire: "火", earth: "土" };
export const JOB_ELEMENT: Record<Job, RootElement> = { seat: "water", cook: "fire" };

const C = GAME;
export const TABLE_COUNT_BASE = C.tavern.groundFloorBaseBooths;
export const STARTING_COINS = C.start.coins;
export const STARTING_JADE = C.start.jade;
export const UPGRADE_BASE_COST = C.tavern.upgradeBaseCost;
export const UPGRADE_COST_MULTIPLIER = C.tavern.upgradeCostMultiplier;
export const LOAN_PERIODS = C.bank.periods;
export const NIGHT_COLOR = 0x1b2440;

// ===== 食材与采集 =====
export interface IngredientDef {
  id: string;
  name: string;
  rare: boolean;
  /** 采集产量系数：稀有食材更低 */
  yieldFactor: number;
  desc: string;
}

export const INGREDIENTS: IngredientDef[] = C.ingredients;
export const INGREDIENT_BY_ID: Record<string, IngredientDef> = Object.fromEntries(
  INGREDIENTS.map((i) => [i.id, i]),
);
export type IngredientStock = Record<string, number>;

/** 开局食材：config 里写的份数，其余食材补 0。 */
export function startingStock(): IngredientStock {
  return Object.fromEntries(INGREDIENTS.map((i) => [i.id, Math.max(0, Math.floor(C.start.ingredients[i.id] ?? 0))]));
}

/** 所有食材的份数之和。 */
export function totalIngredients(stock: IngredientStock): number {
  return INGREDIENTS.reduce((sum, i) => sum + Math.max(0, stock[i.id] ?? 0), 0);
}

/** 这道菜的配方是否齐备。 */
export function hasRecipe(stock: IngredientStock, recipe: string[]): boolean {
  return recipe.every((id) => (stock[id] ?? 0) > 0);
}

/** 缺哪些食材（id）；空数组表示齐了。 */
export function missingIngredients(stock: IngredientStock, recipe: string[]): string[] {
  return recipe.filter((id) => (stock[id] ?? 0) <= 0);
}

/** 起锅扣料：每种食材各扣 1 份，返回新库存。 */
export function consumeRecipe(stock: IngredientStock, recipe: string[]): IngredientStock {
  const next = { ...stock };
  for (const id of recipe) next[id] = Math.max(0, (next[id] ?? 0) - 1);
  return next;
}

/** 加/减某一味食材；扣不会低于 0。 */
export function adjustIngredient(stock: IngredientStock, id: string, amount: number): IngredientStock {
  return { ...stock, [id]: Math.max(0, (stock[id] ?? 0) + amount) };
}

/** 随机事件/利是送食材：稀有食材权重更低；rand 返回 [0,1)。 */
export function pickRewardIngredient(rand: () => number = Math.random): string {
  const total = INGREDIENTS.reduce((sum, i) => sum + i.yieldFactor, 0);
  let cursor = Math.min(0.999999, Math.max(0, rand())) * total;
  for (const i of INGREDIENTS) {
    cursor -= i.yieldFactor;
    if (cursor < 0) return i.id;
  }
  return INGREDIENTS[INGREDIENTS.length - 1].id;
}

/** 坏事扣食材：只在有存货的食材里随机扣，避免凭空扣出负数。 */
export function pickLossIngredient(stock: IngredientStock, rand: () => number = Math.random): string | null {
  const stocked = INGREDIENTS.filter((i) => (stock[i.id] ?? 0) > 0);
  if (stocked.length === 0) return null;
  return stocked[Math.floor(Math.min(0.999999, Math.max(0, rand())) * stocked.length)].id;
}

/** 一次采集的产量：基础量 + 机缘系数，再乘食材稀有度，四舍五入至少 1 份。 */
export function getGatherYield(jiyuanStars: number, ingredientId: string): number {
  const factor = INGREDIENT_BY_ID[ingredientId]?.yieldFactor ?? 1;
  return Math.max(1, Math.round((C.gathering.yieldBase + C.gathering.yieldPerStar * Math.max(0, jiyuanStars)) * factor));
}

/** 采集冷却是否结束（startedAt 是现实时间毫秒）；now 便于测试。 */
export function isGatherReady(startedAt: number, now: number = Date.now()): boolean {
  return now - startedAt >= C.gathering.cooldownMs;
}

export interface GatheringSpotDef {
  id: string;
  name: string;
  desc: string;
  ingredients: string[];
}

export const GATHERING_SPOTS: GatheringSpotDef[] = C.gathering.spots;
export const GATHER_COOLDOWN_MS = C.gathering.cooldownMs;

/** 某个采集点当前的占用：谁、采什么、现实时间几点开始。 */
export interface GatherAssignment {
  employeeId: number;
  ingredientId: string;
  startedAt: number;
}

export interface Dish {
  id: string;
  name: string;
  price: number;
  cookMs: number;
  unlockLevel: number;
  /** 起锅要消耗的食材 id，每种 1 份 */
  recipe: string[];
  desc: string;
}

// 价格越高、单位时间收益越低：高价菜靠口味/稀客加成才值得，走量菜靠翻台。
// price / cookMs（每秒收益）从 4.0 逐级降到 2.95，避免“只挂最贵一道菜”成为唯一解。
export const DISHES: Dish[] = C.dishes;

export interface LoanDef {
  id: string;
  name: string;
  principal: number;
  totalRepay: number;
  unlockLevel: number;
  /** 最早可借的第几天：小借要求先经营两天。 */
  minDay: number;
}

export const LOANS: LoanDef[] = C.bank.loans;

export const SKY_STOPS = [
  { t: 0, color: 0xa8d8ff },
  { t: 0.28, color: 0x74bdf7 },
  { t: 0.68, color: 0xf0a05a },
  { t: 1, color: 0x1b2440 },
] as const;

export function getBoothCount(level: number): number {
  return TABLE_COUNT_BASE + (level - 1);
}

// ===== 楼层：一层散座 / 二层雅座 / 三层仙门包间 =====
export const MAX_FLOORS = 3;
export const FLOOR_CAP = C.tavern.boothsPerFloorCap;
export const FLOOR_UNLOCKS = C.tavern.floorUnlocks;

export type FloorIndex = 0 | 1 | 2;

/** floor 0/1/2 = 1F/2F/3F；未建成的楼层返回 0。 */
export function getFloorBoothCount(level: number, floorsBuilt: number, floor: number): number {
  if (floor < 0 || floor >= MAX_FLOORS || floor > floorsBuilt) return 0;
  const lvl = Math.max(1, level);
  if (floor === 0) return Math.min(FLOOR_CAP, TABLE_COUNT_BASE + Math.min(1, lvl - 1));
  // 楼上每层建成时 2 桌，之后酒楼每升一级 +1
  return Math.min(FLOOR_CAP, 2 + Math.max(0, lvl - FLOOR_UNLOCKS[floor - 1].level));
}

export function getTotalBoothCount(level: number, floorsBuilt: number): number {
  let total = 0;
  for (let floor = 0; floor < MAX_FLOORS; floor++) total += getFloorBoothCount(level, floorsBuilt, floor);
  return total;
}

export function getFloorPriceMultiplier(floor: number): number {
  return C.tavern.floorPriceMultipliers[Math.min(2, Math.max(0, floor))];
}

export function getFloorPatienceMultiplier(floor: number): number {
  return C.tavern.floorPatienceMultipliers[Math.min(2, Math.max(0, floor))];
}

/** 每多一层，日租 + rentPerFloor。 */
export function getFloorRent(floorsBuilt: number): number {
  return Math.max(0, floorsBuilt) * C.tavern.rentPerFloor;
}

/** 12 桌后的等级只给很小的全局售价成长。 */
export function getPostCapPriceBonus(level: number): number {
  return 1 + Math.max(0, level - C.tavern.postCapPriceStartLevel) * C.tavern.postCapPriceStep;
}

export function getUpgradeCost(level: number): number {
  return Math.round(UPGRADE_BASE_COST * Math.pow(UPGRADE_COST_MULTIPLIER, level - 1));
}

// ===== 营造：除雅座扩建外的两条专精线 =====
export const STOVE_BASE_COST = C.stove.baseCost;
export const STOVE_COST_MULTIPLIER = C.stove.costMultiplier;
export const STOVE_SPEEDUP = C.stove.speedupPerLevel;
export const STOVE_SPEED_FLOOR = C.stove.speedFloor;

export function getStoveUpgradeCost(level: number): number {
  return Math.round(STOVE_BASE_COST * Math.pow(STOVE_COST_MULTIPLIER, Math.max(0, level)));
}

/** 每级灶台专精让烹饪快 10%，乘算，最低到基础耗时的 50%。 */
export function getStoveSpeedFactor(level: number): number {
  return Math.max(STOVE_SPEED_FLOOR, Math.pow(STOVE_SPEEDUP, Math.max(0, level)));
}

export const SIGN_BASE_COST = C.sign.baseCost;
export const SIGN_COST_MULTIPLIER = C.sign.costMultiplier;

export function getSignUpgradeCost(level: number): number {
  return Math.round(SIGN_BASE_COST * Math.pow(SIGN_COST_MULTIPLIER, Math.max(0, level)));
}

/** 员工耗时：对口属性越高越快；stars 是这项工作对应的属性星数。 */
export function getStaffDuration(
  stars: number,
  base: number,
  shrinkPerLevel: number,
  floor: number,
  tavernLevel: number,
  speedFactor = 1,
): number {
  const raw = base * getStarSpeedFactor(stars) * speedFactor - (tavernLevel - 1) * shrinkPerLevel;
  return Math.max(floor, raw);
}

/** 跑堂走路速度（像素/秒）：根骨越高走得越快。 */
export function getWalkSpeed(stars: number): number {
  return C.staff.walkSpeed / getStarSpeedFactor(stars);
}

// ===== 营业倒计时 =====
/** 一刻 = 15 分钟；本局倒计时按刻推进。 */
export const MINUTES_PER_QUARTER = 15;

function hourToMs(hours: number): number {
  return (hours * 60 / MINUTES_PER_QUARTER) * C.session.msPerQuarter;
}

/** 从开门到打烊的现实毫秒数，也就是一局的固定倒计时。 */
export function getSessionDurationMs(): number {
  return hourToMs(C.session.closeHour - C.session.openHour);
}

/** 剩余毫秒 → mm:ss。 */
export function formatCountdown(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** 营业已过现实毫秒 → 本局时间线（分钟数）；只用于到店/事件排期，不显示给玩家。 */
export function getClockMinutes(elapsedMs: number): number {
  const quarters = Math.floor(Math.max(0, elapsedMs) / C.session.msPerQuarter);
  return Math.min(C.session.closeHour * 60, C.session.openHour * 60 + quarters * MINUTES_PER_QUARTER);
}

// ===== 营业：时长与收益（ADR-0026）=====
/** 开张时每道菜的份数。份数只影响收益与时长，不影响表演。 */
export interface MenuPortion {
  dishId: string;
  portions: number;
}

/** 开张前的全部输入：菜单份数、酒楼与灶台等级、当班掌勺、楼层、当日加成与声望。 */
export interface SessionInput {
  menu: MenuPortion[];
  level: number;
  stoveLevel: number;
  /** 当班厨子里最高的烹饪有效星数；没有厨子时按 1 星 */
  cookStars: number;
  /** 当班厨子人数（至少 1） */
  cooks: number;
  floorsBuilt: number;
  day: number;
  specialDishId: string | null;
  /** 今天会来的常客点名的菜 */
  regularWishDishIds: string[];
  reputation: number;
}

export function getDishById(id: string): Dish | undefined {
  return DISHES.find((d) => d.id === id);
}

function clampNumber(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

/**
 * 一局营业多长（毫秒）：菜单种类决定主要区间，掌勺神识与灶台缩短，
 * 酒楼等级拉长，份数只做轻微加成（ADR-0026）。
 */
export function estimateSessionDurationMs(input: SessionInput): number {
  const s = C.session;
  const dishWork = input.menu.reduce((sum, m) => sum + (getDishById(m.dishId)?.cookMs ?? 0), 0);
  const portions = input.menu.reduce((sum, m) => sum + Math.max(0, m.portions), 0);
  const speed = getStarSpeedFactor(input.cookStars) * getStoveSpeedFactor(input.stoveLevel);
  const levelMul = 1 + Math.max(0, input.level - 1) * s.durationPerLevel;
  const cooks = Math.max(1, input.cooks);
  const raw =
    ((s.baseDurationMs + dishWork * s.dishWorkMultiplier) * levelMul * speed) / cooks +
    portions * s.perPortionMs;
  return Math.round(clampNumber(raw, s.minDurationMs, s.maxDurationMs));
}

/** 单道菜的预估值。 */
export interface RevenueItem {
  dishId: string;
  portions: number;
  coins: number;
}

/** 一局营业的预估收益。结算按开张时锁定的这份值入账。 */
export interface RevenueEstimate {
  total: number;
  items: RevenueItem[];
}

/**
 * 收益 = Σ 份数 × 单价 × 质量 × 等级 × 楼层 × 灯会 × 稀客 × 招牌 × 常客。
 * 在开张时算一次并锁定，营业中不再变化（ADR-0026）。
 */
export function estimateSessionRevenue(input: SessionInput): RevenueEstimate {
  const quality = getCookQuality(input.cookStars);
  const levelMul =
    getPostCapPriceBonus(input.level) * (1 + Math.max(0, input.level - 1) * C.revenue.perLevel);
  const floorMul = getFloorPriceMultiplier(Math.max(0, input.floorsBuilt));
  const festiveMul = isFestivalDay(input.day) ? C.festival.revenueMultiplier : 1;
  const rareMul = 1 + Math.max(0, getRepLevel(input.reputation) - 1) * C.revenue.perRepLevel;
  const regular = new Set(input.regularWishDishIds);
  const items = input.menu.map((m) => {
    const dish = getDishById(m.dishId);
    const portions = Math.max(0, Math.floor(m.portions));
    if (!dish || portions <= 0) return { dishId: m.dishId, portions: 0, coins: 0 };
    const mods =
      quality *
      levelMul *
      floorMul *
      festiveMul *
      rareMul *
      (dish.id === input.specialDishId ? 1 + DAILY_SPECIAL_BONUS : 1) *
      (regular.has(dish.id) ? 1 + WISH_PRICE_BONUS : 1);
    return { dishId: dish.id, portions, coins: Math.round(dish.price * portions * mods) };
  });
  return { total: items.reduce((sum, i) => sum + i.coins, 0), items };
}

/** 本局收益折算的声望（ADR-0026）；上限由 gainReputation 负责。 */
export function reputationFromRevenue(revenue: number): number {
  return Math.max(0, Math.round(Math.max(0, revenue) / C.revenue.coinsPerRep));
}

// ===== 现实时钟：只决定天色与状态栏，不影响玩法 =====
// shortcut: 信任本机时钟，改系统时间就能改天色与昼夜；接入服务端后再换权威时间
/** 本机时间 → 当天分钟数（含秒的小数）。 */
export function getRealMinutes(date: Date): number {
  return date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60;
}

function normalizeMinutes(minutes: number): number {
  return ((minutes % 1440) + 1440) % 1440;
}

/** 06:00–18:00 算白天，其余算夜晚。 */
export function isDaylight(minutes: number): boolean {
  const m = normalizeMinutes(minutes);
  return m >= C.clock.dayStartHour * 60 && m < C.clock.dayEndHour * 60;
}

/** 白天在 0..1 里的位置（用于太阳轨迹）；夜里返回 0。 */
export function getDaylightProgress(minutes: number): number {
  const start = C.clock.dayStartHour * 60;
  const span = (C.clock.dayEndHour - C.clock.dayStartHour) * 60;
  return Math.min(1, Math.max(0, (normalizeMinutes(minutes) - start) / span));
}

/** 夜晚在 0..1 里的位置（用于月亮轨迹）；白天返回 0。 */
export function getNightProgress(minutes: number): number {
  const start = C.clock.dayEndHour * 60;
  const span = 1440 - (C.clock.dayEndHour - C.clock.dayStartHour) * 60;
  const m = normalizeMinutes(minutes);
  const elapsed = m >= start ? m - start : m + 1440 - start;
  return Math.min(1, Math.max(0, elapsed / span));
}

/** 状态栏的现实时辰：如「子初三刻 · 夜 23:45」。 */
export function getRealClockLabel(minutes: number): string {
  const total = Math.floor(normalizeMinutes(minutes));
  const hh = String(Math.floor(total / 60)).padStart(2, "0");
  const mm = String(total % 60).padStart(2, "0");
  return `${formatClock(total)} · ${isDaylight(total) ? "昼" : "夜"} ${hh}:${mm}`;
}

function mixColor(a: number, b: number, k: number): number {
  const ar = (a >> 16) & 0xff;
  const ag = (a >> 8) & 0xff;
  const ab = a & 0xff;
  const br = (b >> 16) & 0xff;
  const bg = (b >> 8) & 0xff;
  const bb = b & 0xff;
  return (
    (Math.round(ar + (br - ar) * k) << 16) |
    (Math.round(ag + (bg - ag) * k) << 8) |
    Math.round(ab + (bb - ab) * k)
  );
}

/** 白天从晨光到暮色的色带；夜里固定 NIGHT_COLOR。 */
const REAL_SKY_STOPS = [
  { m: 6 * 60, color: 0xa8d8ff },
  { m: 9 * 60, color: 0x74bdf7 },
  { m: 12 * 60, color: 0x8ecbff },
  { m: 16 * 60, color: 0x9fc8e8 },
  { m: 17 * 60 + 30, color: 0xf0a05a },
  { m: 18 * 60, color: NIGHT_COLOR },
] as const;

/** 现实时刻 → 天色；只用于三个视图的背景。 */
export function realSkyColor(minutes: number): number {
  const m = normalizeMinutes(minutes);
  if (m < REAL_SKY_STOPS[0].m || m >= REAL_SKY_STOPS[REAL_SKY_STOPS.length - 1].m) return NIGHT_COLOR;
  for (let i = 0; i < REAL_SKY_STOPS.length - 1; i++) {
    const a = REAL_SKY_STOPS[i];
    const b = REAL_SKY_STOPS[i + 1];
    if (m >= a.m && m <= b.m) return mixColor(a.color, b.color, (m - a.m) / (b.m - a.m || 1));
  }
  return NIGHT_COLOR;
}

const BRANCHES = "子丑寅卯辰巳午未申酉戌亥";
const QUARTER_NAMES = ["", "一刻", "二刻", "三刻"];

/** 一个时辰两小时，分「初」「正」：23:00 子初、0:00 子正、8:00 辰正、9:00 巳初。 */
export function getShichen(minutes: number): string {
  const total = ((Math.floor(minutes) % 1440) + 1440) % 1440;
  const hour = Math.floor(total / 60);
  return BRANCHES[Math.floor(((hour + 1) % 24) / 2)];
}

/** 时辰 + 初/正 + 刻，如「辰正一刻」「巳初」。 */
export function formatClock(minutes: number): string {
  const total = ((Math.floor(minutes) % 1440) + 1440) % 1440;
  const hour = Math.floor(total / 60);
  const quarter = Math.floor((total % 60) / MINUTES_PER_QUARTER);
  return `${getShichen(total)}${hour % 2 === 1 ? "初" : "正"}${QUARTER_NAMES[quarter]}`;
}

/**
 * 当天每位客人的到店时刻（相对开门的现实毫秒，升序）：第一位开门即到，
 * 其余在开门到 lastArrivalHour 之间均匀铺开，各自随机前后浮动。rand 返回 [0,1)。
 */
export function getArrivalSchedule(count: number, rand: () => number): number[] {
  if (count <= 0) return [];
  const window = hourToMs(C.session.lastArrivalHour - C.session.openHour);
  const step = window / count;
  const times = [Math.min(C.session.firstArrivalMs, step)];
  for (let i = 1; i < count; i++) {
    const jitter = (rand() * 2 - 1) * C.session.arrivalJitter * step;
    times.push(Math.min(window, Math.max(0, step * i + jitter)));
  }
  return times.sort((a, b) => a - b);
}

/** 当天随机事件的触发时刻（相对开门的现实毫秒，升序），落在开门到 events.lastHour 之间。 */
export function getEventSchedule(count: number, rand: () => number): number[] {
  const window = hourToMs(C.events.lastHour - C.session.openHour);
  return Array.from({ length: Math.max(0, count) }, () => rand() * window).sort((a, b) => a - b);
}

// ===== 食客类型与口味 =====
/** 不同来客的耐心与口味不同；偏爱菜在今日菜单里时才会提出想吃。 */
export interface PatronKind {
  id: string;
  name: string;
  bodyColor: number;
  hairColor: number;
  patienceFactor: number;
  favorites: string[];
  /** 抽取权重：常规食客高，仙门长老/魔道散人这类稀客很低。 */
  weight: number;
  /** 客单价倍率：身份越特殊越舍得掏灵石。 */
  priceFactor: number;
  /** 走路速度倍率，乘在 patronMove.walkSpeed 上。 */
  walkSpeedFactor: number;
  /** 每个来客都有名字，坐进店里才像个人。 */
  names: string[];
}

export const PATRON_KINDS: PatronKind[] = C.patronKinds;

/** 稀客：★ 标记、特殊音效、更多声望，受灵雾与声望放大权重。 */
export function isRarePatron(kind: PatronKind): boolean {
  return kind.priceFactor >= C.rarePriceFactor;
}

/** roll 取 [0,1)，同一类食客也有不同姓名。 */
export function pickPatronName(kind: PatronKind, roll: number): string {
  return kind.names[Math.floor(Math.min(0.999999, Math.max(0, roll)) * kind.names.length)];
}

/**
 * 按权重抽食客类型；roll 取 [0,1) 方便测试。
 * rareWeightFactor 只放大稀客的权重，供声望等级使用。
 */
export function pickPatronKind(roll: number, rareWeightFactor = 1): PatronKind {
  const factor = Math.max(0, rareWeightFactor);
  const weightOf = (kind: PatronKind) => kind.weight * (isRarePatron(kind) ? factor : 1);
  const total = PATRON_KINDS.reduce((sum, kind) => sum + weightOf(kind), 0);
  let cursor = Math.min(0.999999, Math.max(0, roll)) * total;
  for (const kind of PATRON_KINDS) {
    cursor -= weightOf(kind);
    if (cursor < 0) return kind;
  }
  return PATRON_KINDS[PATRON_KINDS.length - 1];
}

/**
 * 从「当前已解锁的菜」里挑一道本类食客偏爱的菜。
 * 注意不是从今日菜单里挑：菜单没上的菜也会被点名，端不上就只付半价——这样“只挂一道最贵菜”会被口味需求惩罚。
 * roll 取 [0,1)。
 */
export function pickPatronWish(kind: PatronKind, availableDishIds: string[], roll: number): string | null {
  const options = kind.favorites.filter((id) => availableDishIds.includes(id));
  if (options.length === 0) return null;
  return options[Math.floor(roll * options.length) % options.length];
}

/** 菜单页提示：哪些食客类型会偏爱这道菜。 */
export function getDishFans(dishId: string): string[] {
  return PATRON_KINDS.filter((kind) => kind.favorites.includes(dishId)).map((kind) => kind.name);
}

// ===== 声望 =====
/**
 * 声望是修仙界对这家酒楼的长期印象：服务客人累积，客人流失回退。
 * 等级决定当天到店人数与稀客比例，是长线成长的主轴。
 */
export const REP_GAIN_SERVED = C.reputation.gainServed;
export const REP_GAIN_RARE = C.reputation.gainRare;
export const REP_LOSS = C.reputation.lossPerPatron;

export interface RepLevelDef {
  title: string;
  /** 达到本级所需的累计声望。 */
  threshold: number;
  /** 本级当天到店客人数。 */
  patrons: number;
}

export const REP_LEVELS: RepLevelDef[] = C.reputation.levels;

/** 当前声望所在等级下标（0 = 无名小馆）。 */
export function getRepTier(reputation: number): number {
  let tier = 0;
  for (let i = 0; i < REP_LEVELS.length; i++) {
    if (reputation >= REP_LEVELS[i].threshold) tier = i;
  }
  return tier;
}

/** 声望等级 1–9，同时用作稀客权重倍率。 */
export function getRepLevel(reputation: number): number {
  return getRepTier(reputation) + 1;
}

export function getRepLevelInfo(reputation: number): RepLevelDef {
  return REP_LEVELS[getRepTier(reputation)];
}

/** 下一级门槛；满级返回 null。 */
export function getNextRepThreshold(reputation: number): number | null {
  return REP_LEVELS[getRepTier(reputation) + 1]?.threshold ?? null;
}

/** 服务完一位客人：稀客登门，名声传得更远。 */
export function getRepGain(kind: PatronKind): number {
  return isRarePatron(kind) ? REP_GAIN_RARE : REP_GAIN_SERVED;
}

/** 声望封顶在最高一级门槛，避免无限累积后掉级失去意义。 */
export function gainReputation(reputation: number, amount: number): number {
  const cap = REP_LEVELS[REP_LEVELS.length - 1].threshold;
  return Math.min(cap, Math.max(0, reputation + Math.max(0, amount)));
}

/**
 * 一批流失最多掉一级：即使一次走了很多人（比如缺料连锁），
 * 也只回退到上一级门槛，防止一次失误清空一周进度。
 */
export function loseReputation(reputation: number, lostCount: number): number {
  if (lostCount <= 0) return reputation;
  const tier = getRepTier(reputation);
  const raw = Math.max(0, reputation - lostCount * REP_LOSS);
  if (tier === 0) return raw;
  return Math.max(REP_LEVELS[tier - 1].threshold, raw);
}

export const WISH_PRICE_BONUS = C.pricing.wishBonus;
export const WISH_MISS_MULTIPLIER = C.pricing.wishMissMultiplier;
export const DAILY_SPECIAL_BONUS = C.pricing.dailySpecialBonus;

/**
 * 今日招牌：从已解锁菜品里按天轮换一道，售价 +25%。
 * 只有一道菜时不设招牌，避免新手日凭空多一条规则；roll 由天数和等级确定，读档一致。
 */
export function getDailySpecial(day: number, level: number, availableDishIds: string[]): string | null {
  if (availableDishIds.length < 2) return null;
  const index =
    ((Math.max(1, day) * 7 + Math.max(1, level) * 3) % availableDishIds.length + availableDishIds.length) %
    availableDishIds.length;
  return availableDishIds[index] ?? null;
}

export function getSpecialPrice(base: number, isSpecial: boolean): number {
  return isSpecial ? Math.round(base * (1 + DAILY_SPECIAL_BONUS)) : base;
}

/** 端上想吃的菜加价；有想吃的却上错，食客只付半价。 */
export function getWishPrice(base: number, matched: boolean, hasWish = false): number {
  if (matched) return Math.round(base * (1 + WISH_PRICE_BONUS));
  if (hasWish) return Math.round(base * WISH_MISS_MULTIPLIER);
  return base;
}

// ===== 随机事件 =====
export interface RandomEventDef {
  id: string;
  text: string;
  kind: "good" | "bad";
  coins: number;
  ingredients: number;
  weight: number;
}

/** 事件池整体期望为正，单次损失有硬上限（灵石 -4、食材 -2）。 */
export const RANDOM_EVENTS: RandomEventDef[] = C.events.pool;

/** 按权重抽一个事件；roll 取 [0,1) 方便测试。 */
export function pickRandomEvent(roll: number): RandomEventDef {
  const total = RANDOM_EVENTS.reduce((sum, event) => sum + event.weight, 0);
  let cursor = Math.min(0.999999, Math.max(0, roll)) * total;
  for (const event of RANDOM_EVENTS) {
    cursor -= event.weight;
    if (cursor < 0) return event;
  }
  return RANDOM_EVENTS[RANDOM_EVENTS.length - 1];
}

export interface EventState {
  coins: number;
  stock: IngredientStock;
}

/**
 * 结算事件：食材按份数加到/扣自调用方选好的那一味，扣到 0 为止；
 * ingredientId 为 null（没有存货可扣）时食材不变。灵石按事件允许扣成欠款。
 */
export function applyEvent(event: RandomEventDef, state: EventState, ingredientId: string | null): EventState {
  return {
    coins: state.coins + event.coins,
    stock:
      event.ingredients === 0 || ingredientId === null
        ? { ...state.stock }
        : adjustIngredient(state.stock, ingredientId, event.ingredients),
  };
}

// ===== 每日目标 =====
export type DailyGoalKind = "revenue" | "wish";

export interface DailyGoal {
  kind: DailyGoalKind;
  label: string;
  target: number;
  rewardCoins: number;
}

export interface SessionStats {
  served: number;
  revenue: number;
  wishes: number;
}

/** 每日目标按天轮换，难度随酒楼等级成长；奖励跟着等级走。 */
export function getDailyGoal(day: number, level: number): DailyGoal {
  return getDailyGoalOptions(day, level)[(Math.max(1, day) - 1) % 2];
}

export function getGoalProgress(goal: DailyGoal, stats: SessionStats): number {
  const value = goal.kind === "revenue" ? stats.revenue : stats.wishes;
  return Math.min(goal.target, Math.max(0, value));
}

export function isGoalMet(goal: DailyGoal, stats: SessionStats): boolean {
  return getGoalProgress(goal, stats) >= goal.target;
}

export interface GoalPayout {
  met: boolean;
  partial: boolean;
  progress: number;
  coins: number;
}

/** 每天二选一的目标：收入/口味，奖励略有差异，让玩家按今日菜单做选择。 */
export function getDailyGoalOptions(_day: number, level: number): DailyGoal[] {
  const G = C.dailyGoal;
  const rewardCoins = G.rewardCoinsBase + level * G.rewardCoinsPerLevel;
  const revenueTarget = G.revenueBase + level * G.revenuePerLevel;
  const wishTarget = G.wishBase + Math.floor(level / G.wishLevelsPerStep);
  return [
    {
      kind: "revenue",
      label: `本日收入 ${revenueTarget} 灵石`,
      target: revenueTarget,
      rewardCoins: rewardCoins + G.revenueGoalExtraCoins,
    },
    {
      kind: "wish",
      label: `满足 ${wishTarget} 位食客的口味`,
      target: wishTarget,
      rewardCoins: rewardCoins,
    },
  ];
}

/** 每天的店面租金，按等级缓慢上涨；结算时扣除。 */
export function getDailyRent(level: number): number {
  return C.tavern.rentBase + Math.max(1, level) * C.tavern.rentPerLevel;
}

/** 每七天一次灯会：客流更旺、目标赏更高，给长局一个周节奏。 */
export const FESTIVAL_INTERVAL = C.festival.interval;

export function isFestivalDay(day: number): boolean {
  return Math.max(1, day) % FESTIVAL_INTERVAL === 0;
}

/** 灯会日目标赏金倍率。 */
export function getFestivalGoalMultiplier(day: number): number {
  return isFestivalDay(day) ? C.festival.goalCoinMultiplier : 1;
}

/** 连续三天达成（或拿到半赏）目标的三日之约奖励。 */
export const GOAL_STREAK_TARGET = C.dailyGoal.streakDays;

export function getStreakBonus(level: number): { coins: number } {
  return { coins: C.dailyGoal.streakCoinsBase + Math.max(1, level) * C.dailyGoal.streakCoinsPerLevel };
}

/** 差一点也算数：达成给全赏，达到目标 60% 给半赏，避免 6/7、61/64 这类一整天空手。 */
export function getGoalPayout(goal: DailyGoal, stats: SessionStats): GoalPayout {
  const progress = getGoalProgress(goal, stats);
  const met = progress >= goal.target;
  const partial = !met && progress >= Math.ceil(goal.target * C.dailyGoal.partialThreshold);
  const fullCoins = getGoalCoinReward(goal, stats.revenue);
  return {
    met,
    partial,
    progress,
    coins: met ? fullCoins : partial ? Math.max(1, Math.round(fullCoins * C.dailyGoal.partialRewardRatio)) : 0,
  };
}

/** 目标奖励 = 基础灵石 + 当日菜品收入的 15%，让高流水的一天也值得为目标调整打法。 */
export const GOAL_REVENUE_BONUS = C.dailyGoal.revenueBonusRatio;

export function getGoalCoinReward(goal: DailyGoal, revenue: number): number {
  return goal.rewardCoins + Math.round(Math.max(0, revenue) * GOAL_REVENUE_BONUS);
}

// ===== 天气：按本机日期轮换，纯装饰 =====
export interface WeatherDef {
  id: string;
  name: string;
  /** 开场题头与见闻录用的一句氛围描述。 */
  desc: string;
  /** 天气粒子：0=晴（金尘）1=灵雾 2=落英 3=夜雨。 */
  visual: 0 | 1 | 2 | 3;
}

export const WEATHERS: WeatherDef[] = C.weathers;

/** 本机公历日期键，YYYY-MM-DD。 */
// shortcut: 天气与开市利是信任本机时钟，改系统日期可刷；接入服务端或需要防作弊时换成服务器日期
export function localDateKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** 同一天永远是同一种天气；用日期字符串做稳定散列，读档/重开一致。 */
export function getDailyWeather(dateKey: string): WeatherDef {
  let hash = 0;
  for (let i = 0; i < dateKey.length; i++) hash = (hash * 31 + dateKey.charCodeAt(i)) >>> 0;
  return WEATHERS[hash % WEATHERS.length];
}

// ===== 开市利是：本机每天第一次开店的一次性奖励 =====
export const GIFT_STREAK_CAP = C.dailyGift.streakCap;

/** 累计开店天数：同一天保持，换一天就 +1，断签不重置（ADR-0020 不惩罚离开）。 */
export function getGiftStreak(
  lastDate: string | null | undefined,
  today: string,
  streak: number,
): number {
  return lastDate === today ? Math.max(1, streak) : Math.max(0, streak) + 1;
}

/** 累计越久赏越多，封顶 7 天；按酒楼等级小幅增长，不让它变成主要收入。 */
export function getDailyGift(
  streak: number,
  level: number,
): { coins: number; ingredients: number } {
  const s = Math.min(GIFT_STREAK_CAP, Math.max(1, Math.floor(streak)));
  return {
    coins: C.dailyGift.coinsBase + s * C.dailyGift.coinsPerStreakDay + Math.max(1, level) * C.dailyGift.coinsPerLevel,
    ingredients: s >= C.dailyGift.ingredientsFromStreak ? C.dailyGift.ingredients : 0,
  };
}

// ===== 跨周目账簿与成就 =====
export interface MetaDayRecord {
  day: number;
  level: number;
  served: number;
  revenue: number;
}

/** 状态栏的排队一行：营业中提示满员、下一位多久到、或客人已到齐；nextInMs 为 null 表示名单已走完。 */
export function getQueueStatus(s: { queued: number; cap: number; open: boolean; nextInMs: number | null }): {
  text: string;
  tone: "full" | "next" | "done" | "idle";
} {
  const count = `${s.queued}/${s.cap}`;
  if (!s.open) return { text: `排队：${count}`, tone: "idle" };
  if (s.queued >= s.cap) return { text: `排队 ${count} · 已满`, tone: "full" };
  if (s.nextInMs !== null) return { text: `排队 ${count} · 下位 ${Math.max(0, Math.ceil(s.nextInMs / 1000))}s`, tone: "next" };
  return { text: `排队 ${count} · 客人已到齐`, tone: "done" };
}

/** 状态栏的今日目标一行：达成后显示 ✓。 */
export function getGoalStatus(goal: DailyGoal, progress: number): { text: string; reached: boolean } {
  const reached = progress >= goal.target;
  const [prefix, unit] = goal.kind === "revenue" ? ["收入", " 灵石"] : ["口味", " 位"];
  return { text: reached ? "今日目标 ✓" : `${prefix} ${progress}/${goal.target}${unit}`, reached };
}

export interface MetaStats {
  days: number;
  served: number;
  revenue: number;
  bestRevenue: number;
  bestServed: number;
  goalsMet: number;
  /** 掌柜到过的最高境界下标。 */
  peakRealm: number;
  /** 本机单日收入前 5，按收入降序。 */
  topDays: MetaDayRecord[];
}

export const EMPTY_META: MetaStats = {
  days: 0,
  served: 0,
  revenue: 0,
  bestRevenue: 0,
  bestServed: 0,
  goalsMet: 0,
  peakRealm: 0,
  topDays: [],
};

export function updateMeta(
  meta: MetaStats,
  session: { served: number; revenue: number; goalMet: boolean; realmIndex: number; day: number; level: number },
): MetaStats {
  const topDays = [
    ...meta.topDays,
    {
      day: Math.max(1, session.day),
      level: Math.max(1, session.level),
      served: Math.max(0, session.served),
      revenue: Math.max(0, session.revenue),
    },
  ]
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 5);
  return {
    days: meta.days + 1,
    served: meta.served + Math.max(0, session.served),
    revenue: meta.revenue + Math.max(0, session.revenue),
    bestRevenue: Math.max(meta.bestRevenue, session.revenue),
    bestServed: Math.max(meta.bestServed, session.served),
    goalsMet: meta.goalsMet + (session.goalMet ? 1 : 0),
    peakRealm: Math.max(meta.peakRealm, session.realmIndex),
    topDays,
  };
}

export interface AchievementView {
  id: string;
  name: string;
  desc: string;
  unlocked: boolean;
}

interface AchievementDef {
  id: string;
  name: string;
  desc: string;
  test: (meta: MetaStats, ascensions: number) => boolean;
}

const ACHIEVEMENT_DEFS: AchievementDef[] = [
  { id: "first", name: "初出茅庐", desc: "累计接待 1 位食客", test: (m) => m.served >= 1 },
  { id: "crowd", name: "门庭若市", desc: "累计接待 100 位食客", test: (m) => m.served >= 100 },
  { id: "full", name: "高朋满座", desc: "单日接待 15 位食客", test: (m) => m.bestServed >= 15 },
  { id: "richday", name: "日进斗金", desc: "单日收入 200 灵石", test: (m) => m.bestRevenue >= 200 },
  { id: "goldcore", name: "金丹大道", desc: "达到金丹境", test: (m) => m.peakRealm >= 2 },
  { id: "nascent", name: "元婴出窍", desc: "达到元婴境", test: (m) => m.peakRealm >= 3 },
  { id: "great", name: "大乘圆满", desc: "达到大乘境", test: (m) => m.peakRealm >= 7 },
  { id: "ascend", name: "飞升上界", desc: "完成一次飞升", test: (_m, a) => a >= 1 },
  { id: "tycoon", name: "富甲一方", desc: "累计收入 5000 灵石", test: (m) => m.revenue >= 5000 },
  { id: "veteran", name: "百日光阴", desc: "累计营业 100 日", test: (m) => m.days >= 100 },
];

export function getAchievements(meta: MetaStats, ascensions: number): AchievementView[] {
  return ACHIEVEMENT_DEFS.map(({ test, ...view }) => ({ ...view, unlocked: test(meta, ascensions) }));
}

// ===== 员工 =====
/** 员工的基础去处；采集、闭关、护法是临时覆盖，结束后回到这里（ADR-0025）。 */
export type Assignment = "idle" | "business" | "cultivating";
export const ASSIGNMENT_NAMES: Record<Assignment, string> = {
  idle: "空闲",
  business: "营业",
  cultivating: "修炼",
};

export interface Employee {
  id: number;
  name: string;
  /** 外貌：衣服色、发色、是否长发。招聘时定下，之后不变；店里与招聘页都按它画。 */
  look: EmployeeLook;
  /** 灵根：生成时定下，之后不变。 */
  root: RootElement[];
  /** 五项属性（星）。 */
  stars: Record<Stat, number>;
  level: number;
  /** 当前等级已攒的经验。 */
  exp: number;
  /** 升级得到、还没加的属性点。 */
  statPoints: number;
  /** 工作优先级：从上往下，空闲时取第一件能做的；on=false 表示不做这项。 */
  jobs: { job: Job; on: boolean }[];
  /** 修为与境界（每人一条修炼线，ADR-0023）。 */
  cult: Cultivation;
  /** 当前去处：营业 / 空闲 / 修炼；掌柜和新伙计都从空闲开始。 */
  assignment: Assignment;
}

const S = C.staff;

/** 掌柜的员工 id；雇来的伙计从 1 开始。 */
export const SHOPKEEPER_ID = 0;

const uniformStars = (n: number) => Object.fromEntries(STATS.map((stat) => [stat, n])) as Record<Stat, number>;

/** 从五行里随机抽 count 种，按金木水火土排好。 */
function pickElements(count: number, rand: () => number): RootElement[] {
  const pool = [...ELEMENTS];
  const picked: RootElement[] = [];
  while (picked.length < count) picked.push(pool.splice(Math.floor(rand() * pool.length) % pool.length, 1)[0]);
  return ELEMENTS.filter((el) => picked.includes(el));
}

/** 按 staff.roots 的权重抽灵根种数，再抽具体五行。 */
export function rollRoot(rand: () => number): RootElement[] {
  let left = rand() * S.roots.reduce((sum, tier) => sum + tier.weight, 0);
  let count = S.roots.findIndex((tier) => (left -= tier.weight) < 0) + 1;
  if (count === 0) count = S.roots.length;
  return pickElements(count, rand);
}

/** 灵根的显示名：火天灵根、木火双灵根、五行杂灵根。 */
export function getRootName(root: RootElement[]): string {
  const tier = S.roots[root.length - 1];
  return `${root.length === ELEMENTS.length ? "五行" : root.map((el) => ELEMENT_NAMES[el]).join("")}${tier.name}`;
}

/** 这项工作的有效星数：对口属性 + 灵根加成（可超过属性上限）。 */
export function getRootBonus(e: Pick<Employee, "root">, job: Job): number {
  return e.root.includes(JOB_ELEMENT[job]) ? S.roots[e.root.length - 1].jobBonus : 0;
}

export function getEffectiveStars(e: Pick<Employee, "root" | "stars">, job: Job): number {
  return e.stars[JOB_STAT[job]] + getRootBonus(e, job);
}

/** 新档掌柜：五项同星、随机灵根，默认依次勾选烹饪、跑堂。 */
export function createShopkeeper(rand: () => number = Math.random): Employee {
  return {
    id: SHOPKEEPER_ID,
    name: "掌柜",
    look: rollLook(rand),
    root: pickElements(S.shopkeeperRootCount, rand),
    stars: uniformStars(S.shopkeeperStars),
    level: 1,
    exp: 0,
    statPoints: 0,
    jobs: (["cook", "seat"] as Job[]).map((job) => ({ job, on: true })),
    cult: newCultivation(Date.now()),
    assignment: "idle",
  };
}

export function getStaffCap(tavernLevel: number): number {
  return Math.min(S.capMax, S.capBase + Math.floor(Math.max(1, tavernLevel) / S.capLevelsPerSlot));
}

export function getTotalStars(e: Pick<Employee, "stars">): number {
  return STATS.reduce((sum, stat) => sum + e.stars[stat], 0);
}

/** 灵根身价：种数越少越贵。 */
const rootWorth = (e: Pick<Employee, "root">) => S.roots[e.root.length - 1].worth;

export function getStaffWage(e: Pick<Employee, "stars" | "root">): number {
  return Math.round((S.wageBase + S.wagePerStar * getTotalStars(e)) * rootWorth(e));
}

export function getHireCost(e: Pick<Employee, "stars" | "root">): number {
  return Math.round((S.hireCostBase + S.hireCostPerStar * getTotalStars(e)) * rootWorth(e));
}

/** 耗时倍率：1 星 1.6 倍玩家耗时，每多 1 星 ×0.9。 */
export function getStarSpeedFactor(stars: number): number {
  return S.speedAtOneStar * Math.pow(S.speedPerStar, Math.max(1, stars) - 1);
}

/** 烹饪质量 = 售价倍率，神识越高售价越高。 */
export function getCookQuality(stars: number): number {
  return S.qualityBase + S.qualityPerStar * Math.max(1, stars);
}

/** 新员工默认勾选全部工作，按有效星数从高到低排序（同分按 跑堂/烹饪）。 */
export function defaultJobs(e: Pick<Employee, "root" | "stars">): Employee["jobs"] {
  return [...JOBS].sort((a, b) => getEffectiveStars(e, b) - getEffectiveStars(e, a)).map((job) => ({ job, on: true }));
}

/** 随机生成候选人：每项至少 1 星，其余星数逐颗随机分配；rand 返回 [0,1)。 */
export interface EmployeeLook {
  body: number;
  hair: number;
  longHair: boolean;
}

/** 伙计外貌的色板（纯表现，不进 config）。 */
export const LOOK_PALETTE = {
  bodies: [0x3a7a5a, 0x4a7ab8, 0x7a4a3a, 0x8a6a3a, 0x5a4a7a, 0x3a6a7a, 0x7a3a5a, 0x4a6a3a],
  hairs: [0x2b2b2b, 0x4a2b1a, 0x1a1a22, 0x5a3a2a, 0x8a8a92],
};

/** 随机一个外貌。 */
export function rollLook(rand: () => number): EmployeeLook {
  const pick = (arr: number[]) => arr[Math.floor(rand() * arr.length) % arr.length];
  return { body: pick(LOOK_PALETTE.bodies), hair: pick(LOOK_PALETTE.hairs), longHair: rand() < 0.5 };
}

export function rollCandidate(id: number, rand: () => number): Employee {
  const stars = uniformStars(1);
  for (let left = S.candidateTotalStars - STATS.length; left > 0; left--) {
    const open = STATS.filter((stat) => stars[stat] < S.maxStars);
    if (open.length === 0) break;
    stars[open[Math.floor(rand() * open.length) % open.length]] += 1;
  }
  const name = S.names[Math.floor(rand() * S.names.length) % S.names.length];
  const root = rollRoot(rand);
  return {
    id,
    name,
    look: rollLook(rand),
    root,
    stars,
    level: 1,
    exp: 0,
    statPoints: 0,
    jobs: defaultJobs({ root, stars }),
    cult: newCultivation(Date.now(), HIRED_REALM),
    assignment: "idle",
  };
}

/**
 * 刷一批候选人并推进招聘保底：出了天灵根计数归零，否则 +1；
 * 这一批是连续第 pityBatches 批时，最后一位强制改成天灵根（ADR-0020：稀有资质必须有时间保底）。
 */
export function rollCandidateBatch(
  firstId: number,
  count: number,
  pity: number,
  rand: () => number,
): { candidates: Employee[]; pity: number } {
  const candidates = Array.from({ length: count }, (_, i) => rollCandidate(firstId + i, rand));
  const hasTop = (c: Employee) => c.root.length === 1;
  if (!candidates.some(hasTop) && pity + 1 >= S.pityBatches) {
    const last = candidates[candidates.length - 1];
    last.root = pickElements(1, rand);
    last.jobs = defaultJobs(last);
  }
  return { candidates, pity: candidates.some(hasTop) ? 0 : pity + 1 };
}

/** 从当前等级升下一级要多少经验。 */
export function getExpToNext(level: number): number {
  return S.expBase + S.expPerLevel * (level - 1);
}

/** 干完一件活得 1 点经验；攒够就升级、得属性点。返回是否升级。满级后不再攒。 */
export function gainExp(e: Employee): boolean {
  if (e.level >= S.maxLevel) return false;
  e.exp += 1;
  if (e.exp < getExpToNext(e.level)) return false;
  e.exp = 0;
  e.level += 1;
  e.statPoints += 1;
  return true;
}

/** 花 1 个属性点给某项 +1 星；没点数或已满星时返回 false。 */
export function spendStatPoint(e: Employee, stat: Stat): boolean {
  if (e.statPoints <= 0 || e.stars[stat] >= S.maxStars) return false;
  e.statPoints -= 1;
  e.stars[stat] += 1;
  return true;
}

/** 列表里上移一项工作。 */
export function moveJobUp(e: Employee, index: number): void {
  if (index <= 0 || index >= e.jobs.length) return;
  [e.jobs[index - 1], e.jobs[index]] = [e.jobs[index], e.jobs[index - 1]];
}

/** 招来的伙计是散修，从炼气（境界下标 1）开始；只有掌柜走引气序章。 */
const HIRED_REALM = 1;

/** 读档清洗：丢掉字段缺失的，数值夹到合法范围。defaultRealm 是缺修炼数据时从哪一重开始。 */
export function sanitizeEmployees(raw: unknown, defaultRealm = HIRED_REALM): Employee[] {
  if (!Array.isArray(raw)) return [];
  const clampStar = (v: unknown) => Math.min(S.maxStars, Math.max(1, Math.floor(Number(v) || 1)));
  const count = (v: unknown) => Math.max(0, Math.floor(Number(v) || 0));
  const now = Date.now();
  return raw
    .filter((e) => e && typeof e.name === "string" && e.stars && Array.isArray(e.jobs) && Array.isArray(e.root))
    .filter((e) => ELEMENTS.some((el) => e.root.includes(el)))
    .map((e, i) => {
      const seen = new Set<Job>();
      const jobs = (e.jobs as { job: Job; on: unknown }[])
        .filter((j) => j && JOBS.includes(j.job) && !seen.has(j.job) && seen.add(j.job))
        .map((j) => ({ job: j.job, on: j.on !== false }));
      for (const job of JOBS) if (!seen.has(job)) jobs.push({ job, on: false });
      return {
        id: Number.isFinite(e.id) ? Math.floor(e.id) : i + 1,
        name: e.name,
        look: sanitizeLook(e.look, i + 1),
        root: ELEMENTS.filter((el) => e.root.includes(el)),
        stars: Object.fromEntries(STATS.map((stat) => [stat, clampStar(e.stars[stat])])) as Record<Stat, number>,
        level: Math.min(S.maxLevel, Math.max(1, count(e.level))),
        exp: count(e.exp),
        statPoints: count(e.statPoints),
        jobs,
        // 旧档没有 cult：从头开始（旧修为作废）
        cult: sanitizeCultivation(e.cult, now, defaultRealm),
        // 旧档没有去处：一律空闲，等玩家在【指派】里安排
        assignment: e.assignment === "business" || e.assignment === "cultivating" ? e.assignment : "idle",
      };
    });
}

/** 旧档没有外貌：按 id 确定性地补一个，读档结果稳定。 */
function sanitizeLook(raw: unknown, seed: number): EmployeeLook {
  const l = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : null;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const body = l ? num(l.body) : null;
  const hair = l ? num(l.hair) : null;
  if (body !== null && hair !== null) return { body, hair, longHair: l!.longHair === true };
  return {
    body: LOOK_PALETTE.bodies[seed % LOOK_PALETTE.bodies.length],
    hair: LOOK_PALETTE.hairs[seed % LOOK_PALETTE.hairs.length],
    longHair: seed % 2 === 1,
  };
}

/** 每期应还金额：剩余本息按剩余期数均摊并向上取整，末期自然补齐。 */
export function getLoanDue(remaining: number, periodsLeft: number): number {
  if (periodsLeft <= 0) return 0;
  return Math.ceil(remaining / periodsLeft);
}

/** 昼夜色带插值。t: 0=清晨 1=夜晚。纯 RGB 通道线性插值。 */
export function skyColorAt(t: number): number {
  const clamped = Math.min(1, Math.max(0, t));
  for (let i = 0; i < SKY_STOPS.length - 1; i++) {
    const a = SKY_STOPS[i];
    const b = SKY_STOPS[i + 1];
    if (clamped >= a.t && clamped <= b.t) {
      const k = (clamped - a.t) / (b.t - a.t || 1);
      const ar = (a.color >> 16) & 0xff;
      const ag = (a.color >> 8) & 0xff;
      const ab = a.color & 0xff;
      const br = (b.color >> 16) & 0xff;
      const bg = (b.color >> 8) & 0xff;
      const bb = b.color & 0xff;
      const r = Math.round(ar + (br - ar) * k);
      const g = Math.round(ag + (bg - ag) * k);
      const bl = Math.round(ab + (bb - ab) * k);
      return (r << 16) | (g << 8) | bl;
    }
  }
  return SKY_STOPS[SKY_STOPS.length - 1].color;
}
