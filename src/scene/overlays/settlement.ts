// 结算弹窗：本局收益在开张时已锁定，这里只列账与明日预告（ADR-0026）。
import { DISHES, getDailySpecial, getRepLevelInfo, getUpgradeCost, isFestivalDay } from "../../logic";
import { CARD_W, SCREEN_H, SCREEN_W, STATUS_BAR_H, XIAN_FONT } from "../constants";
import { StoneText } from "../stoneText";
import type { TavernScene } from "../TavernScene";

export class SettlementOverlayMethods {
  /** 结算弹窗外壳：只遮主屏的 30% 遮罩 + 上半屏卡片 + 入场动画。 */
  buildPopupCard(this: TavernScene, cardHeight: number, depth: number) {
    this.destroyOverlay();
    const cam = this.cameras.main;
    const layer = this.add.container(cam.scrollX, cam.scrollY).setDepth(depth);
    // 遮罩只盖主屏并吞掉主屏内的点击；状态栏与副屏保持原样
    layer.add(
      this.add.rectangle(0, 0, SCREEN_W, SCREEN_H, 0x000000, 0.58).setOrigin(0, 0).setInteractive(),
    );
    const panel = this.add.container(SCREEN_W / 2, STATUS_BAR_H + 16);
    panel.add(
      this.add
        .rectangle(0, 0, CARD_W, cardHeight, 0x0d0a08, 1)
        .setOrigin(0.5, 0)
        .setStrokeStyle(2, 0x9a3a2a),
    );
    for (const [cx, cy] of [
      [-CARD_W / 2 + 8, 8],
      [CARD_W / 2 - 8, 8],
      [-CARD_W / 2 + 8, cardHeight - 8],
      [CARD_W / 2 - 8, cardHeight - 8],
    ] as const) {
      panel.add(this.add.rectangle(cx, cy, 10, 10, 0xd9b45a).setAngle(45));
    }
    panel.setAlpha(0).setScale(0.92);
    this.tweens.add({ targets: panel, alpha: 1, scale: 1, duration: 200, ease: "Sine.easeOut" });
    layer.add(panel);
    this.overlay = layer;
    return { panel, left: -CARD_W / 2 + 28 };
  }

  buildSettlementOverlay(this: TavernScene) {
    const totalWage = this.lastWages.reduce((sum, w) => sum + w.wage, 0);
    const totalLoan = this.lastLoanDues.reduce((sum, d) => sum + d.due, 0);
    const totalRent = this.lastRent;
    const scriptCoins = this.lastScriptCoins + this.lastSpecialCoins;
    const netIncome = this.sessionRevenue + scriptCoins - totalWage - totalLoan - totalRent;
    const menuLines = this.menuAtOpen
      .map((m) => {
        const dish = DISHES.find((d) => d.id === m.dishId);
        return dish ? `${dish.name} × ${m.portions} 份` : null;
      })
      .filter((line): line is string => !!line);
    const summary = [
      ...(this.lastGift ? [`开市利是：累计 ${this.lastGift.streak} 天 · +${this.lastGift.coins} 灵石`] : []),
      `声望：${getRepLevelInfo(this.reputation).title} · +${this.repGainedToday} → ${this.reputation}`,
      `工资合计：${totalWage} 灵石`,
      `店面租金：${totalRent} 灵石`,
      `商行还账：${totalLoan} 灵石`,
      `余下：${this.coins} 灵石${this.coins < 0 ? `（欠债 ${this.negativeStreak} 日：不能扩建雇人，常客不来）` : ""}`,
    ];
    const nextSpecial = DISHES.find(
      (d) => d.id === getDailySpecial(this.day, this.level, this.unlockedDishIds()),
    );
    summary.push(
      isFestivalDay(this.day)
        ? "明日：灯会 · 本局收益 ×1.5（别错过）"
        : `明日：${nextSpecial ? `招牌 ${nextSpecial.name}` : "暂无招牌"}`,
    );
    summary.push(`下一阶：${getUpgradeCost(this.level)} 灵石 → Lv${this.level + 1}，店内会添新陈设`);
    // 卡片高度按明细行数算，保证内容不溢出
    const cardHeight =
      212 +
      (this.lastSpecialLines.length > 0 ? 30 + this.lastSpecialLines.length * 26 + 10 : 0) +
      (this.lastScriptLines.length > 0 ? 30 + this.lastScriptLines.length * 26 + 10 : 0) +
      (this.lastWages.length > 0 ? 30 + this.lastWages.length * 28 + 10 : 0) +
      (this.lastLoanDues.length > 0 ? 30 + this.lastLoanDues.length * 28 + 10 : 0) +
      (menuLines.length > 0 ? 30 + menuLines.length * 26 + 10 : 0) +
      summary.length * 34 +
      100;
    const { panel, left } = this.buildPopupCard(cardHeight, 100);

    panel.add(this.add.text(left, 20, "今日营业结束", { fontSize: "34px", color: "#ffe6a8", fontFamily: XIAN_FONT }));
    panel.add(this.add.text(left, 76, "今日净收益", { fontSize: "17px", color: "#a89472" }));
    panel.add(
      new StoneText(this, left, 94, `${netIncome >= 0 ? "+" : ""}${netIncome} 灵石`, {
        fontSize: "54px",
        color: netIncome >= 0 ? "#9fe870" : "#ff9a8a",
        fontFamily: XIAN_FONT,
      }),
    );
    panel.add(
      this.add.text(
        left,
        158,
        `演出 ${this.sessionServed} 位 · 本局收入 ${this.sessionRevenue} · 贵客/事件 ${scriptCoins >= 0 ? "+" : ""}${scriptCoins} · 支出 ${totalWage + totalLoan + totalRent}`,
        { fontSize: "17px", color: "#c8b8a0" },
      ),
    );
    let y = 212;

    if (this.lastSpecialLines.length > 0) {
      panel.add(this.add.text(left, y, "贵客结算", { fontSize: "18px", color: "#aaaaaa" }));
      y += 30;
      for (const line of this.lastSpecialLines) {
        panel.add(new StoneText(this, left + 16, y, line, { fontSize: "17px", color: "#e8e0c8" }));
        y += 26;
      }
      y += 10;
    }

    if (this.lastScriptLines.length > 0) {
      panel.add(this.add.text(left, y, "事件结算", { fontSize: "18px", color: "#aaaaaa" }));
      y += 30;
      for (const line of this.lastScriptLines) {
        panel.add(
          new StoneText(this, left + 16, y, line, {
            fontSize: "17px",
            color: line.includes("【事件】") && line.includes("-") ? "#ff9a8a" : "#e8e8e8",
          }),
        );
        y += 26;
      }
      y += 10;
    }

    if (menuLines.length > 0) {
      panel.add(this.add.text(left, y, "本局菜单", { fontSize: "18px", color: "#aaaaaa" }));
      y += 30;
      for (const line of menuLines) {
        panel.add(this.add.text(left + 16, y, line, { fontSize: "19px", color: "#e8e8e8" }));
        y += 26;
      }
      y += 10;
    }

    if (this.lastWages.length > 0) {
      panel.add(this.add.text(left, y, "伙计工钱", { fontSize: "18px", color: "#aaaaaa" }));
      y += 30;
      for (const w of this.lastWages) {
        panel.add(
          new StoneText(this, left + 16, y, `${w.name} · ${w.stars} 星 · 日薪 ${w.wage} 灵石`, {
            fontSize: "19px",
            color: "#e8e8e8",
          }),
        );
        y += 28;
      }
      y += 10;
    }

    if (this.lastLoanDues.length > 0) {
      panel.add(this.add.text(left, y, "商行还账", { fontSize: "18px", color: "#aaaaaa" }));
      y += 30;
      for (const d of this.lastLoanDues) {
        panel.add(
          new StoneText(this, left + 16, y, `${d.name} · 本期还 ${d.due} 灵石`, { fontSize: "19px", color: "#e8e8e8" }),
        );
        y += 28;
      }
      y += 10;
    }

    summary.forEach((line) => {
      panel.add(new StoneText(this, left, y, line, { fontSize: "21px", color: "#e8e8e8" }));
      y += 34;
    });

    const closeY = y + 16;
    panel.add(
      this.add
        .rectangle(left + 272, closeY + 32, 544, 64, 0x8a2a22)
        .setStrokeStyle(2, 0xd9b45a, 0.75)
        .setInteractive({ useHandCursor: true })
        .on("pointerdown", () => {
          this.stopCelebration();
          this.enterHome();
        }),
    );
    panel.add(
      this.add
        .text(left + 272, closeY + 32, "打烊 · 回主界面", {
          fontSize: "25px",
          color: "#f5e6c8",
          fontFamily: XIAN_FONT,
        })
        .setOrigin(0.5),
    );
  }
}
