// 聚灵阵在场景这一侧：受益位落点、按受益位的读数，以及一次整份摆法提交。
// 纯规则在 src/array.ts；页面在 overlays/array.ts。口径见 ADR-0029、ADR-0030。
import { GAME } from "../config";
import { arrayCap, arraySubmitCheck, beneficiarySites, cultMultiplier, geoBonus, localValue } from "../array";
import type { Employee } from "../logic";
import type { TavernScene } from "./TavernScene";

export class ArrayMethods {
  /** 受益位集合由 gainsCultivation() 决定；不缓存，免得成新的状态变化源。 */
  arrayBeneficiaries(this: TavernScene): Record<number, string> {
    return beneficiarySites(this.workforce().filter((e) => this.gainsCultivation(e)).map((e) => e.id), this.level);
  }

  arraySiteFor(this: TavernScene, id: number): string | null {
    return this.arrayBeneficiaries()[id] ?? null;
  }

  /** 该受益位的长线修为倍率；只有已生效布局进读数，草稿不算。 */
  arrayRateFor(this: TavernScene, e: Employee): number {
    const site = this.arraySiteFor(e.id);
    return site === null ? 1 : cultMultiplier(localValue(this.arrayLayout, site, this.level));
  }

  /** 瓶颈角色受益位的地利成数增量；闭关快照仍由 startSeclusion() 保存。 */
  arrayGeoFor(this: TavernScene, e: Employee): number {
    const site = this.arraySiteFor(e.id);
    return site === null ? 0 : geoBonus(localValue(this.arrayLayout, site, this.level));
  }

  /** 改阵：阶段 / 合法性 / 余额 / 差异 → 一次扣费 → 生效 → 存档；无免费例外、不退款。 */
  submitArray(this: TavernScene) {
    const reason = arraySubmitCheck({
      session: this.session,
      settling: this.settling,
      coins: this.coins,
      cost: GAME.array.resetCost,
      cap: arrayCap(this.level),
      level: this.level,
      layout: this.arrayDraft,
      current: this.arrayLayout,
    });
    if (reason) {
      this.showHint({
        phase: "营业中或结算时不能改阵",
        legal: "摆法不合法或超出可摆放上限",
        balance: "欠债或灵石不足，不能改阵",
        same: "摆法没有变化，不收灵石",
      }[reason]);
      return;
    }
    // 旧布局与旧受益位的倍率只管过去，新倍率从提交这一刻起生效
    this.settleAllCultivation();
    this.coins -= GAME.array.resetCost;
    this.displayedCoins = this.coins;
    this.arrayLayout = { ...this.arrayDraft };
    this.arrayDraft = { ...this.arrayLayout };
    this.log(`改阵一次，付 ${GAME.array.resetCost} 灵石`);
    this.save();
    this.buildArrayOverlay();
  }
}
