// 二级页面：开张准备——选菜、定份数，并显示预计时长与收益（ADR-0026）。
import { playSfx } from "../../audio";
import {
  DISHES,
  INGREDIENT_BY_ID,
  estimateSessionDurationMs,
  estimateSessionRevenue,
  formatDuration,
  getDailyRent,
  getDishFans,
  getFloorRent,
  isFestivalDay,
  totalIngredients,
} from "../../logic";
import { SCREEN_H, SCREEN_W, XIAN_FONT } from "../constants";
import { StoneText } from "../stoneText";
import type { TavernScene } from "../TavernScene";

export class MenuOverlayMethods {
  buildMenuOverlay(this: TavernScene) {
    this.destroyOverlay();
    const cam = this.cameras.main;
    const layer = this.add.container(cam.scrollX, cam.scrollY).setDepth(100);
    layer.add(this.add.rectangle(0, 0, SCREEN_W, SCREEN_H, 0x060a12, 0.985).setOrigin(0, 0).setInteractive());
    // 菜单右下的淡墨山与月：填住空黑，又不会抢菜名
    const decor = this.add.graphics();
    decor.fillStyle(0xffe6b0, 0.05);
    decor.fillCircle(584, 368, 78);
    decor.fillStyle(0x8aa0b8, 0.06);
    decor.fillTriangle(300, 1040, 470, 760, 640, 1040);
    decor.fillStyle(0x8a2a22, 0.1);
    decor.fillRect(600, 640, 44, 44);
    layer.add(decor);

    layer.add(this.add.text(40, 58, "开张准备", { fontSize: "36px", color: "#ffe6a8", fontFamily: XIAN_FONT }));
    layer.add(
      this.add
        .text(690, 60, `天气 · ${this.weather.name}`, { fontSize: "21px", color: "#e0c9a0", fontFamily: XIAN_FONT })
        .setOrigin(1, 0),
    );

    const unlocked = this.unlockedDishIds();
    const booking = this.regulars.find((r) => unlocked.includes(r.wish));
    const bookingDish = booking ? DISHES.find((d) => d.id === booking.wish)?.name : undefined;
    layer.add(
      new StoneText(
        this,
        40,
        108,
        booking && bookingDish
          ? `常客 ${booking.name} 已在路上 · 想吃 ${bookingDish}（上菜单 +50%）`
          : `食材 ${totalIngredients(this.inventory)} 份 · 日租 ${getDailyRent(this.level) + getFloorRent(this.floorsBuilt)} 灵石${
              isFestivalDay(this.day) ? " · 灯会收益 ×1.5" : ""
            }`,
        { fontSize: "18px", color: booking && bookingDish ? "#e0c060" : "#999999" },
      ),
    );

    const special = DISHES.find((d) => d.id === this.currentDailySpecial());
    layer.add(
      this.add.text(40, 142, special ? `今日招牌：${special.name}（+25%，◆ 标记）` : "今日招牌：再解锁一道菜后开启", {
        fontSize: "17px",
        color: special ? "#ffd98a" : "#8a7a62",
      }),
    );

    // 已上菜单的份数默认 10 份（不超过库存）；之后完全由玩家加减
    this.ensureMenuPortions();

    const available = DISHES.filter((d) => d.unlockLevel <= this.level);
    available.forEach((dish, i) => {
      const y = 184 + i * 118;
      const selected = this.selectedDishIds.has(dish.id);
      const max = this.maxPortionsFor(dish.id);
      const portions = this.menuPortions.get(dish.id) ?? 0;
      const row = this.add
        .rectangle(40, y, 640, 112, selected ? 0x3a1a14 : 0x14100c)
        .setOrigin(0, 0)
        .setStrokeStyle(2, selected ? 0xd9b45a : 0x4a3a2a)
        .setInteractive({ useHandCursor: true })
        .on("pointerdown", () => {
          if (selected) {
            this.selectedDishIds.delete(dish.id);
            this.menuPortions.delete(dish.id);
          } else {
            this.selectedDishIds.add(dish.id);
            this.menuPortions.set(dish.id, Math.min(10, max));
          }
          playSfx("click");
          this.buildMenuOverlay();
        });
      layer.add(row);
      layer.add(
        this.add.text(60, y + 8, `${selected ? "☑" : "☐"} ${dish.id === special?.id ? "◆" : ""}${dish.name}`, {
          fontSize: "24px",
          color: "#ffffff",
        }),
      );
      const fans = getDishFans(dish.id);
      const recipeText = dish.recipe.map((id) => `${INGREDIENT_BY_ID[id].name} ${this.inventory[id] ?? 0}`).join(" / ");
      layer.add(
        new StoneText(this, 60, y + 46, `${this.dishPrice(dish)} 灵石 · ${(dish.cookMs / 1000).toFixed(1)}s · 需 ${recipeText}`, {
          fontSize: "16px",
          color: max > 0 ? "#cccccc" : "#ff9a8a",
        }),
      );
      layer.add(
        this.add.text(60, y + 76, `${fans.length ? `${fans.join("/")}爱吃 · ` : ""}${dish.desc}`, {
          fontSize: "12px",
          color: "#8a8a8a",
          wordWrap: { width: 380 },
        }),
      );

      // 份数只在选中的菜上出现：− N +，上限由库存决定
      if (selected) {
        const minus = this.add
          .text(470, y + 34, "−", { fontSize: "34px", color: max > 0 ? "#ffe6a8" : "#555555", padding: { x: 14, y: 4 } })
          .setInteractive({ useHandCursor: max > 0 });
        const value = this.add
          .text(520, y + 38, `${portions}`, { fontSize: "28px", color: "#ffffff" })
          .setOrigin(0.5, 0);
        const plus = this.add
          .text(570, y + 34, "+", { fontSize: "34px", color: "#ffe6a8", padding: { x: 14, y: 4 } })
          .setInteractive({ useHandCursor: true });
        minus.on("pointerdown", () => {
          this.menuPortions.set(dish.id, Math.max(0, portions - 1));
          this.buildMenuOverlay();
        });
        plus.on("pointerdown", () => {
          this.menuPortions.set(dish.id, Math.min(max, portions + 1));
          this.buildMenuOverlay();
        });
        layer.add(minus);
        layer.add(value);
        layer.add(plus);
        layer.add(
          this.add.text(520, y + 76, `现有 ${max} 份`, { fontSize: "14px", color: "#8a7a62" }).setOrigin(0.5, 0),
        );
        this.expandHitArea(minus);
        this.expandHitArea(plus);
      }
    });

    // 底部：只给总时长与总收益，不写公式
    const menu = this.getMenuPortions();
    const input = this.currentSessionInput(menu);
    const duration = estimateSessionDurationMs(input);
    const revenue = estimateSessionRevenue(input);
    const portions = menu.reduce((sum, m) => sum + m.portions, 0);
    const canStart = menu.length > 0;
    layer.add(
      new StoneText(
        this,
        40,
        1030,
        canStart
          ? `预计营业 ${formatDuration(duration)} · 预计收入 ${revenue.total} 灵石（${menu.length} 道 · ${portions} 份）`
          : "至少给一道菜定一份，才能开张",
        { fontSize: "20px", color: canStart ? "#ffe6a8" : "#ff9a8a" },
      ),
    );

    const startLabel = canStart ? "开张大吉" : "还没有可上的菜";
    const start = this.add.text(40, 1110, startLabel, {
      fontSize: "24px",
      color: canStart ? "#ffffff" : "#777777",
      backgroundColor: canStart ? "#8a2a22" : "#333333",
      padding: { x: 20, y: 12 },
    });
    if (canStart) {
      start.setInteractive({ useHandCursor: true }).on("pointerdown", () => {
        playSfx("click");
        this.startSession();
      });
      this.expandHitArea(start);
    }
    layer.add(start);

    const cancel = this.add
      .text(430, 1110, "返回", {
        fontSize: "20px",
        color: "#cccccc",
        backgroundColor: "#333333",
        padding: { x: 16, y: 10 },
      })
      .setInteractive({ useHandCursor: true })
      .on("pointerdown", () => {
        playSfx("click");
        this.enterBusinessView();
      });
    layer.add(cancel);
    this.expandHitArea(cancel);

    this.overlay = layer;
  }

  /** 已选但还没定份数的菜：默认 10 份，不超过库存。 */
  ensureMenuPortions(this: TavernScene) {
    for (const id of this.selectedDishIds) {
      if (!this.menuPortions.has(id)) this.menuPortions.set(id, Math.min(10, this.maxPortionsFor(id)));
    }
  }
}
