// 二级页面：营造（雅座扩建、起楼、灶台、门幡）及其购买。
import { playSfx } from "../../audio";
import { boardCells } from "../../array";
import { DISHES, FLOOR_UNLOCKS, INGREDIENT_BY_ID, MAX_FLOORS, adjustIngredient, getSignUpgradeCost, getStoveSpeedFactor, getStoveUpgradeCost, getTotalBoothCount, getUpgradeCost, pickRewardIngredient } from "../../logic";
import { StoneText } from "../stoneText";
import type { TavernScene } from "../TavernScene";

export class BuildOverlayMethods {
  /** 二级页面：营造。雅座扩建、灶台专精、门面招幡三条线各花各的钱。 */
  buildBuildOverlay(this: TavernScene) {
    const layer = this.openSubsystemPage("营造");
    layer.add(this.add.text(40, 108, "灵石有限，先补当前的短板", { fontSize: "18px", color: "#999999" }));
    if (!this.canManage()) {
      layer.add(
        this.add
          .text(680, 108, "营业中只读 · 打烊后操作", { fontSize: "16px", color: "#ff9a8a" })
          .setOrigin(1, 0),
      );
    }
    const nextFloor = this.floorsBuilt + 1;
    if (nextFloor < MAX_FLOORS) {
      const def = FLOOR_UNLOCKS[nextFloor - 1];
      const eligible = this.level >= def.level;
      const affordable = eligible && this.coins >= def.cost;
      layer.add(
        new StoneText(
          this,
          430,
          52,
          eligible ? `起${nextFloor === 1 ? "二楼" : "三楼"} · ${def.cost} 灵石` : `需 Lv${def.level} 起楼`,
          {
            fontSize: "20px",
            color: affordable ? "#ffffff" : "#8a7a62",
            backgroundColor: affordable ? "#8a2a22" : "#2a2018",
            padding: { x: 14, y: 10 },
          },
        )
          .makeInteractive()
          .on("pointerup", () => {
            if (!eligible) {
              this.showHint(`酒楼到 Lv${def.level} 才能起${nextFloor === 1 ? "二楼" : "三楼"}`);
              return;
            }
            if (!affordable) {
              this.showHint(`起楼要 ${def.cost} 灵石`);
              return;
            }
            this.buildFloor();
          }),
      );
    } else {
      layer.add(this.add.text(480, 62, "三层已起", { fontSize: "18px", color: "#8a7a62" }));
    }

    const nextDish = DISHES.find((dish) => dish.unlockLevel > this.level);
    const dishHint = nextDish ? `${nextDish.unlockLevel} 级解锁「${nextDish.name}」` : "已解锁全部菜品";
    const stoveFactor = getStoveSpeedFactor(this.stoveLevel);
    const rows = [
      {
        title: `雅座扩建 · 酒楼 ${this.level} 级`,
        desc: `雅座/排队 ${getTotalBoothCount(this.level, this.floorsBuilt)} · ${dishHint}`,
        cost: getUpgradeCost(this.level),
        action: "扩建",
        run: () => this.upgradeTavern(),
      },
      {
        title: `灶台专精 · Lv${this.stoveLevel}`,
        desc: `烹饪耗时 -${Math.round((1 - stoveFactor) * 100)}% → -${Math.round(
          (1 - getStoveSpeedFactor(this.stoveLevel + 1)) * 100,
        )}%`,
        cost: getStoveUpgradeCost(this.stoveLevel),
        action: "精修",
        run: () => this.upgradeStove(),
      },
      {
        title: `门面招幡 · Lv${this.signLevel}`,
        desc: "招客效果待重做，目前只作门面装饰",
        cost: getSignUpgradeCost(this.signLevel),
        action: "挂幡",
        run: () => this.upgradeSign(),
      },
    ];

    rows.forEach((row, i) => {
      const y = 170 + i * 155;
      const affordable = row.cost <= this.coins;
      layer.add(this.add.rectangle(40, y, 640, 136, 0x2b2b2b).setOrigin(0, 0).setStrokeStyle(2, 0x555555));
      layer.add(this.add.text(56, y + 12, row.title, { fontSize: "24px", color: "#ffffff" }));
      layer.add(
        this.add.text(56, y + 50, row.desc, { fontSize: "17px", color: "#bbbbbb", wordWrap: { width: 460 } }),
      );
      layer.add(
        new StoneText(this, 56, y + 88, `费用 ${row.cost} 灵石`, {
          fontSize: "19px",
          color: affordable ? "#9fe870" : "#ff9a8a",
        }),
      );
      layer.add(
        this.add
          .text(560, y + 50, row.action, {
            fontSize: "22px",
            color: affordable ? "#ffffff" : "#777777",
            backgroundColor: affordable ? "#3f6a3f" : "#3a3a3a",
            padding: { x: 20, y: 14 },
          })
          .setInteractive({ useHandCursor: true })
          .on("pointerup", () => {
            row.run();
            this.buildBuildOverlay();
          }),
      );
    });

  }

  buildFloor(this: TavernScene) {
    if (!this.canManage()) {
      this.showHint("营业结束后才能操作");
      return;
    }
    const next = this.floorsBuilt + 1;
    if (next >= MAX_FLOORS) return;
    const def = FLOOR_UNLOCKS[next - 1];
    if (this.level < def.level) {
      this.showHint(`酒楼到 Lv${def.level} 才能起${next === 1 ? "二楼" : "三楼"}`);
      return;
    }
    if (this.coins < def.cost) {
      this.showHint(`起楼要 ${def.cost} 灵石`);
      return;
    }
    this.coins -= def.cost;
    this.displayedCoins = this.coins;
    this.floorsBuilt = next;
    this.syncBooths();
    this.applyFloorLook();
    this.save();
    this.log(`起${next === 1 ? "二楼" : "三楼"}！新增雅座与新的楼层`);
    this.buildBuildOverlay();
  }

  upgradeTavern(this: TavernScene) {
    if (!this.canManage()) {
      this.showHint("营业结束后才能操作");
      return;
    }
    const cost = getUpgradeCost(this.level);
    if (this.coins < cost) {
      this.log("灵石不足，无法装潢升级");
      return;
    }
    this.coins -= cost;
    this.displayedCoins = this.coins;
    // 解锁会改变受益位与倍率，先按旧倍率结清升级这一刻之前的修为
    this.settleAllCultivation();
    const opened = boardCells(this.level + 1).length - boardCells(this.level).length;
    this.level += 1;
    this.syncBooths();
    this.drawInterior(this.interiorGfx);
    // 多一张桌子就会多吃货，升级附赠一点食材，避免第二天立刻断货
    const bonus: Record<string, number> = {};
    for (let i = 0; i < 3; i++) {
      const id = pickRewardIngredient();
      this.inventory = adjustIngredient(this.inventory, id, 1);
      bonus[id] = (bonus[id] ?? 0) + 1;
    }
    const bonusText = Object.entries(bonus)
      .map(([id, n]) => `${INGREDIENT_BY_ID[id].name}×${n}`)
      .join("、");
    // 升级立刻生效；新解锁的菜自动加入菜单（份数在开张页再定）
    const unlocked = DISHES.find((d) => d.unlockLevel === this.level);
    if (unlocked) this.selectedDishIds.add(unlocked.id);
    this.save();
    playSfx("upgrade");
    this.log(
      unlocked
        ? `酒楼扩建到 ${this.level} 级，解锁新菜品「${unlocked.name}」并加入今日菜单，附赠 ${bonusText}`
        : `酒楼扩建到 ${this.level} 级，附赠 ${bonusText}`,
    );
    this.destroyOverlay();
    this.showEventToast(`营造升至 Lv${this.level}${opened ? ` · 阵盘新开 ${opened} 格` : ""}`, true);
    // handler 随后重建营造页（depth 100），飘字要盖在它上面才看得见
    this.eventToast?.setDepth(150);
  }

  upgradeStove(this: TavernScene) {
    if (!this.canManage()) {
      this.showHint("营业结束后才能操作");
      return;
    }
    const cost = getStoveUpgradeCost(this.stoveLevel);
    if (this.coins < cost) {
      this.log("灵石不足，无法精修灶台");
      return;
    }
    this.coins -= cost;
    this.displayedCoins = this.coins;
    this.stoveLevel += 1;
    this.drawInterior(this.interiorGfx);
    this.save();
    playSfx("upgrade");
    this.log(`灶台精修至 Lv${this.stoveLevel}，烹饪耗时再降一成`);
    this.destroyOverlay();
    this.showEventToast(`灶台升至 Lv${this.stoveLevel}`, true);
  }

  upgradeSign(this: TavernScene) {
    if (!this.canManage()) {
      this.showHint("营业结束后才能操作");
      return;
    }
    const cost = getSignUpgradeCost(this.signLevel);
    if (this.coins < cost) {
      this.log("灵石不足，无法更换门面幡旗");
      return;
    }
    this.coins -= cost;
    this.displayedCoins = this.coins;
    this.signLevel += 1;
    this.save();
    playSfx("upgrade");
    this.log(`门面挂上新幡（招客效果待重做）`);
    this.destroyOverlay();
    this.showEventToast(`门幡升至 Lv${this.signLevel}`, true);
  }
}
