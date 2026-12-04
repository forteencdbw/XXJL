// 二级页面：灵石商行借贷与丹药。
import { playSfx } from "../../audio";
import { HEAL_PILL, MERIDIAN_PILL, PILL_NAMES, PILL_PRICES, breakthroughPill } from "../../cultivation";
import { LOANS, LOAN_PERIODS } from "../../logic";
import type { LoanDef } from "../../logic";
import { StoneText } from "../stoneText";
import type { TavernScene } from "../TavernScene";

export class BankOverlayMethods {
  /** 二级页面：灵石商行，按酒楼等级解锁三档借贷。 */
  buildBankOverlay(this: TavernScene) {
    const layer = this.openSubsystemPage("灵石商行");
    layer.add(
      this.add.text(40, 116, `在贷 ${this.activeLoans.length} 笔${this.coins < 0 ? ` · 欠债 ${this.negativeStreak} 日` : ""}`, {
        fontSize: "15px",
        color: "#bbbbbb",
      }),
    );

    LOANS.forEach((def, i) => {
      const y = 170 + i * 120;
      const borrowed = this.borrowedIds.has(def.id);
      const levelLocked = this.level < def.unlockLevel;
      const dayLocked = this.day < def.minDay;
      const locked = levelLocked || dayLocked;
      layer.add(
        new StoneText(this, 50, y, `${def.name} · 借 ${def.principal} 灵石`, {
          fontSize: "22px",
          color: borrowed ? "#666666" : "#7fe8dd",
        }),
      );
      layer.add(
        this.add.text(50, y + 34, `分 ${LOAN_PERIODS} 期偿还，共 ${def.totalRepay}（利钱 ${def.totalRepay - def.principal}）`, {
          fontSize: "15px",
          color: "#bbbbbb",
        }),
      );

      if (borrowed) {
        layer.add(this.add.text(430, y + 6, "已借", { fontSize: "18px", color: "#666666" }));
      } else if (locked) {
        layer.add(
          this.add.text(400, y + 6, dayLocked ? `需第 ${def.minDay} 日` : `需酒楼 ${def.unlockLevel} 级`, {
            fontSize: "16px",
            color: "#888888",
          }),
        );
      } else {
        const editable = this.canManage();
        const btn = this.add
          .text(400, y + 4, "立据借贷", {
            fontSize: "18px",
            color: editable ? "#ffffff" : "#888888",
            backgroundColor: editable ? "#5a4a2a" : "#3a3a3a",
            padding: { x: 14, y: 8 },
          })
          .setInteractive({ useHandCursor: true })
          .on("pointerup", () => {
            playSfx("click");
            this.takeLoan(def);
            this.buildBankOverlay();
          });
        layer.add(btn);
      }
    });

    // 丹药：掌柜与伙计各自下一境界的突破丹、护脉丹、疗伤丹（shortcut: 丹药暂由商行出售，炼丹/采集系统立项后改为游戏内产出）
    const pills = [
      ...new Set([...this.workforce().flatMap((e) => breakthroughPill(e.cult) ?? []), MERIDIAN_PILL, HEAL_PILL]),
    ];
    const top = 170 + LOANS.length * 120 + 20;
    layer.add(this.add.text(40, top, "丹药", { fontSize: "22px", color: "#ffe6a8" }));
    pills.forEach((id, i) => {
      const y = top + 44 + i * 56;
      layer.add(
        new StoneText(this, 50, y + 6, `${PILL_NAMES[id]} · ${PILL_PRICES[id]} 灵石（有 ${this.pills[id] ?? 0}）`, {
          fontSize: "18px",
          color: "#dddddd",
        }),
      );
      const ok = this.coins >= PILL_PRICES[id];
      layer.add(
        this.add
          .text(520, y, "购买", {
            fontSize: "18px",
            color: ok ? "#ffffff" : "#888888",
            backgroundColor: ok ? "#5a4a2a" : "#3a3a3a",
            padding: { x: 14, y: 8 },
          })
          .setInteractive({ useHandCursor: true })
          .on("pointerup", () => {
            playSfx("click");
            this.buyPill(id);
          }),
      );
    });
  }

  /** 灵石商行借贷：到账即加灵石，之后每回合还一期。 */
  takeLoan(this: TavernScene, def: LoanDef) {
    if (!this.canManage()) {
      this.showHint("营业结束后才能操作");
      return;
    }
    if (this.borrowedIds.has(def.id) || this.level < def.unlockLevel || this.day < def.minDay) return;
    this.borrowedIds.add(def.id);
    this.coins += def.principal;
    this.displayedCoins = this.coins;
    this.activeLoans.push({ name: def.name, remaining: def.totalRepay, periodsLeft: LOAN_PERIODS });
    this.notifyTask("loan");
    this.save();
    playSfx("coin");
    this.log(`向灵石商行${def.name}，得 ${def.principal} 灵石，分 ${LOAN_PERIODS} 期偿还`);
  }
}
