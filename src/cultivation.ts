// 修炼（纯逻辑，不依赖 Phaser）：修为按墙钟时间增长、小层自动突破、瓶颈期转根基、
// 大境界闭关突破的成功率拆解与判定、经脉受损与感悟。规则见 GLOSSARY「修行与成长」与 ADR-0023。
import { GAME } from "./config";
import type { RootElement } from "./logic";

const C = GAME.cultivation;
export const REALMS = GAME.realms;
const MINUTE = 60_000;

export interface Seclusion {
  endsAt: number;
  guardians: number[];
  /** 发起时就掷好的结果：刷新、读档都改不了（防反复读档刷成功率）。 */
  success: boolean;
  /** 发起时的成功率，失败时决定伤势轻重。 */
  chance: number;
}

export interface Cultivation {
  /** 境界下标（0 引气、1 炼气 … 9 渡劫）与层下标。 */
  realm: number;
  stage: number;
  /** 本层已有修为。 */
  xp: number;
  /** 瓶颈期溢出的修为，原值。 */
  foundation: number;
  /** 失败攒下的感悟次数，成功后清零。 */
  insight: number;
  injury: { until: number; severity: number } | null;
  /** 上次结算修为的 Date.now()。 */
  settledAt: number;
  seclusion: Seclusion | null;
}

/** 新的修炼线：掌柜从引气序章开始，招来的伙计（散修）从炼气一层开始。 */
export function newCultivation(now: number, realm = 0): Cultivation {
  return { realm, stage: 0, xp: 0, foundation: 0, insight: 0, injury: null, settledAt: now, seclusion: null };
}

const STAGE_NAMES = ["初期", "中期", "后期", "圆满"];
const NUMERALS = ["一", "二", "三", "四", "五", "六", "七", "八", "九"];

export function stageCount(realm: number): number {
  return REALMS[realm].stageNeeds.length;
}

/** 「引气」「炼气三层」「筑基中期」。 */
export function stageName(c: Pick<Cultivation, "realm" | "stage">): string {
  const r = REALMS[c.realm];
  const n = stageCount(c.realm);
  if (n === 1) return r.name;
  return n === 4 ? `${r.name}${STAGE_NAMES[c.stage]}` : `${r.name}${NUMERALS[c.stage] ?? c.stage + 1}层`;
}

/** 当前这一层所需修为（同一境界前薄后厚）。 */
export function stageNeed(c: Pick<Cultivation, "realm" | "stage">): number {
  return REALMS[c.realm].stageNeeds[c.stage];
}

/** 本境界最后一层也满了：修为不再进修为条，转成根基，等闭关突破。 */
export function isBottleneck(c: Cultivation): boolean {
  return c.stage === stageCount(c.realm) - 1 && c.xp >= stageNeed(c);
}

export function isFinalRealm(c: Pick<Cultivation, "realm">): boolean {
  return c.realm >= REALMS.length - 1;
}

/** 加修为：小层满了自动升层；卡在瓶颈时全部转成根基。 */
export function addXp(c: Cultivation, amount: number): void {
  let left = Math.max(0, amount);
  while (left > 0) {
    if (isBottleneck(c)) {
      c.foundation += left;
      return;
    }
    const room = stageNeed(c) - c.xp;
    if (left < room) {
      c.xp += left;
      return;
    }
    left -= room;
    if (c.stage < stageCount(c.realm) - 1) {
      c.stage += 1;
      c.xp = 0;
    } else c.xp = stageNeed(c);
  }
}

/** 指点倍率：mentorRealm 为掌柜境界（不在被指点就传 null）。 */
export function mentorFactor(realm: number, mentorRealm: number | null): number {
  if (mentorRealm === null || mentorRealm < realm) return 1;
  return 1 + C.mentor.base + (mentorRealm - realm) * C.mentor.perRealm;
}

/** 不算伤势的修炼速度（修为/分钟）；arrayRate 是该受益位的聚灵阵倍率。 */
export function baseRate(c: Pick<Cultivation, "realm">, root: RootElement[], mentorRealm: number | null, arrayRate = 1): number {
  return REALMS[c.realm].rate * GAME.staff.roots[root.length - 1].cultRate * mentorFactor(c.realm, mentorRealm) * arrayRate;
}

/** 当前修炼速度（修为/分钟），含经脉受损的降速。 */
export function ratePerMinute(c: Cultivation, root: RootElement[], mentorRealm: number | null, now: number, arrayRate = 1): number {
  const injured = c.injury && c.injury.until > now ? c.injury.severity * C.injury.slow : 0;
  return baseRate(c, root, mentorRealm, arrayRate) * (1 - injured);
}

/** 把修为从 settledAt 结算到 now；伤势中途到期就分两段算。离线多久都全额给。
 *  gain=false 时不加修为，但仍推进 settledAt、清掉到期的伤势——营业/空闲/采集期间时间照走，只是不算修炼。 */
export function settle(c: Cultivation, root: RootElement[], mentorRealm: number | null, now: number, gain = true, arrayRate = 1): void {
  if (now <= c.settledAt) return;
  const rate = baseRate(c, root, mentorRealm, arrayRate);
  const totalMs = now - c.settledAt;
  let hurtMs = 0;
  let severity = 0;
  if (c.injury) {
    hurtMs = Math.max(0, Math.min(now, c.injury.until) - c.settledAt);
    severity = c.injury.severity;
    if (c.injury.until <= now) c.injury = null;
  }
  if (gain) addXp(c, (rate * (1 - severity * C.injury.slow) * hurtMs + rate * (totalMs - hurtMs)) / MINUTE);
  c.settledAt = now;
}

/** 根基折合几层修为：按本境界最后一层（最厚那层）的所需折算，前期薄层不会因为分母小显得夸张。 */
export function foundationLayers(c: Cultivation): number {
  const needs = REALMS[c.realm].stageNeeds;
  return c.foundation / needs[needs.length - 1];
}

function curve(points: [number, number][], x: number): number {
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return points[points.length - 1][1];
}

// ===== 天时：当日五行 =====
const ORDER: RootElement[] = ["metal", "wood", "water", "fire", "earth"];
/** 相生：木生火、火生土、土生金、金生水、水生木。 */
const GENERATES: Record<RootElement, RootElement> = { wood: "fire", fire: "earth", earth: "metal", metal: "water", water: "wood" };
/** 相克：木克土、土克水、水克火、火克金、金克木。 */
const OVERCOMES: Record<RootElement, RootElement> = { wood: "earth", earth: "water", water: "fire", fire: "metal", metal: "wood" };

/** 同一天永远是同一种五行；加盐散列，和天气错开。 */
export function dailyElement(dateKey: string): RootElement {
  let hash = 7;
  const key = `wuxing:${dateKey}`;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  return ORDER[hash % ORDER.length];
}

export type WeatherFit = "same" | "generate" | "clash" | "none";

export function weatherFit(root: RootElement[], el: RootElement): WeatherFit {
  if (root.includes(el)) return "same";
  if (root.includes(GENERATES[el])) return "generate";
  if (root.includes(OVERCOMES[el])) return "clash";
  return "none";
}

export function weatherBonus(root: RootElement[], el: RootElement): number {
  const fit = weatherFit(root, el);
  if (fit === "same") return C.weather.same / root.length;
  if (fit === "generate") return C.weather.same / (2 * root.length);
  return fit === "clash" ? -C.weather.clash : 0;
}

// ===== 突破成功率 =====
export interface ChancePart {
  label: string;
  value: number;
  note?: string;
}

export interface ChanceInput {
  c: Cultivation;
  root: RootElement[];
  /** 当日五行。 */
  element: RootElement;
  /** 各位护法的境界下标。 */
  guardianRealms: number[];
  /** 服几颗护脉丹。 */
  meridianPills: number;
  now: number;
  /** 聚灵阵给的地利成数增量，缺省 0（无覆盖）。 */
  geo?: number;
}

/** 突破成功率逐项拆解（突破进下一境界）。 */
export function chanceParts({ c, root, element, guardianRealms, meridianPills, now, geo = 0 }: ChanceInput): ChancePart[] {
  const target = REALMS[Math.min(c.realm + 1, REALMS.length - 1)];
  const guardian = Math.min(
    C.guardian.cap,
    guardianRealms.reduce(
      (sum, r) => sum + C.guardian.perGuardian * Math.min(3, Math.max(0.5, 1 + (r - c.realm) * C.guardian.perRealm)),
      0,
    ),
  );
  const parts: ChancePart[] = [
    { label: "基础", value: target.baseChance },
    { label: "根基", value: curve(C.foundationCurve, foundationLayers(c)) },
    { label: "天时", value: weatherBonus(root, element) },
    { label: "地利", value: geo },
    { label: "人和", value: guardian },
    { label: "护脉丹", value: C.meridianPill.first * 2 * (1 - Math.pow(0.5, Math.max(0, meridianPills))) },
  ];
  if (c.insight > 0) parts.push({ label: "感悟", value: c.insight * C.insightPerFail });
  if (c.injury && c.injury.until > now)
    parts.push({ label: "经脉受损", value: -(C.insightPerFail + c.injury.severity * C.injury.chancePenalty) });
  return parts;
}

/** 合计成功率，夹在 0–1；四舍五入到万分位，免得浮点把正好十成算成 0.9999。 */
export function chanceTotal(parts: ChancePart[]): number {
  const sum = parts.reduce((s, p) => s + p.value, 0);
  return Math.min(1, Math.max(0, Math.round(sum * 1e4) / 1e4));
}

/** 成数：向下取整，只有真正 100% 才是十成——十成必成。 */
export function toCheng(p: number): number {
  return p >= 1 ? 10 : Math.floor(p * 10);
}

const CHENG = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十"];
export function chengLabel(p: number): string {
  return `${CHENG[toCheng(p)]}成`;
}

/** 发起闭关：当场掷骰，结果存进存档。 */
export function startSeclusion(c: Cultivation, chance: number, guardians: number[], now: number, rand: () => number): void {
  c.seclusion = {
    endsAt: now + REALMS[c.realm + 1].sealMinutes * MINUTE,
    guardians: [...guardians],
    success: rand() < chance,
    chance,
  };
}

/** 出关：成功进下一境界初期；失败不扣修为，得感悟、经脉受损（成功率越低伤得越重）。 */
export function resolveSeclusion(c: Cultivation, now: number): boolean {
  const s = c.seclusion;
  if (!s) return false;
  c.seclusion = null;
  if (s.success) {
    c.realm += 1;
    c.stage = 0;
    c.xp = 0;
    c.foundation = 0;
    c.insight = 0;
    c.injury = null;
    return true;
  }
  const severity = 1 - s.chance;
  c.insight += 1;
  c.injury = { until: now + REALMS[c.realm + 1].sealMinutes * MINUTE * (1 + severity * C.injury.durationFactor), severity };
  return false;
}

// ===== 丹药 =====
export const MERIDIAN_PILL = "humai";
export const HEAL_PILL = "liaoshang";
export const PILL_NAMES: Record<string, string> = {
  ...Object.fromEntries(REALMS.slice(1).map((r) => [r.pill.id, r.pill.name])),
  [MERIDIAN_PILL]: "护脉丹",
  [HEAL_PILL]: "疗伤丹",
};
export const PILL_PRICES: Record<string, number> = {
  ...Object.fromEntries(REALMS.slice(1).map((r) => [r.pill.id, r.pill.price])),
  [MERIDIAN_PILL]: C.meridianPill.price,
  [HEAL_PILL]: C.healPill.price,
};

/** 突破进下一境界要的突破丹 id（已是最后一重返回 null）。 */
export function breakthroughPill(c: Pick<Cultivation, "realm">): string | null {
  return REALMS[c.realm + 1]?.pill.id ?? null;
}

/** 从引气起累计的总修为（各层之和 + 本层 + 根基），离线弹窗用来算涨了多少。 */
export function cultTotal(c: Pick<Cultivation, "realm" | "stage" | "xp" | "foundation">): number {
  let sum = c.xp + c.foundation;
  for (let r = 0; r <= c.realm; r++) {
    const needs = REALMS[r].stageNeeds;
    sum += (r < c.realm ? needs : needs.slice(0, c.stage)).reduce((a, b) => a + b, 0);
  }
  return sum;
}

/** 修为数字的显示：整数，过万用「万」、过亿用「亿」（保留一位小数）。 */
export function formatXp(n: number): string {
  const v = Math.floor(Math.max(0, n));
  if (v >= 1e8) return `${(Math.floor(v / 1e7) / 10).toFixed(1)}亿`;
  if (v >= 1e4) return `${(Math.floor(v / 1e3) / 10).toFixed(1)}万`;
  return String(v);
}

/** 修炼速度显示：每分钟多少修为，取整（不足 1 显示一位小数）。 */
export function formatRate(perMinute: number): string {
  return perMinute >= 1e4 ? `${formatXp(perMinute)} / 分` : `${perMinute >= 1 ? Math.floor(perMinute) : perMinute.toFixed(1)} / 分`;
}

// ===== 读档清洗 =====
export function sanitizeCultivation(raw: unknown, now: number, defaultRealm = 0): Cultivation {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : null;
  if (!r) return newCultivation(now, defaultRealm);
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
  const realm = Math.min(REALMS.length - 1, Math.max(0, Math.floor(num(r.realm))));
  const stage = Math.min(stageCount(realm) - 1, Math.max(0, Math.floor(num(r.stage))));
  const injury = r.injury && typeof r.injury === "object" ? (r.injury as Record<string, unknown>) : null;
  const sec = r.seclusion && typeof r.seclusion === "object" ? (r.seclusion as Record<string, unknown>) : null;
  const settledAt = num(r.settledAt);
  return {
    realm,
    stage,
    xp: Math.min(REALMS[realm].stageNeeds[stage], Math.max(0, num(r.xp))),
    foundation: Math.max(0, num(r.foundation)),
    insight: Math.max(0, Math.floor(num(r.insight))),
    injury: injury ? { until: num(injury.until), severity: Math.min(1, Math.max(0, num(injury.severity))) } : null,
    // 存档里的时间晚于本机现在（改过时钟）就从现在算，不倒扣
    settledAt: settledAt > 0 && settledAt <= now ? settledAt : now,
    seclusion:
      sec && realm < REALMS.length - 1
        ? {
            endsAt: num(sec.endsAt),
            guardians: Array.isArray(sec.guardians) ? sec.guardians.filter((g): g is number => Number.isInteger(g)) : [],
            success: sec.success === true,
            chance: Math.min(1, Math.max(0, num(sec.chance))),
          }
        : null,
  };
}
