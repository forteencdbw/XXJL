// 楼层与雅座：单屏三层剖面、雅座视觉、桌位布局、按楼层增减雅座（ADR-0027）。
import Phaser from "phaser";
import { createBooth } from "../booth";
import { FLOOR_UNLOCKS, MAX_FLOORS, getFloorBoothCount } from "../logic";
import { COLOR_PLAYER, floorBaseY, TABLE_MARKS, TABLE_X_MAX, TABLE_X_MIN, XIAN_FONT } from "./constants";
import { StoneText } from "./stoneText";
import type { BoothVisual } from "./types";
import type { TavernScene } from "./TavernScene";

export class FloorMethods {
  buildFloorTabs(this: TavernScene) {
    // 三层同屏；只给未建成的楼上两层做压暗与「未起」说明
    for (let floor = 1; floor < MAX_FLOORS; floor++) {
      const top = floor === MAX_FLOORS - 1 ? 124 : floorBaseY(floor + 1);
      const bottom = floorBaseY(floor);
      const bg = this.add
        .rectangle(-360, top, 790, bottom - top, 0x0b0906, 0.78)
        .setOrigin(0, 0)
        .setDepth(6.5)
        .setVisible(false);
      const label = new StoneText(
        this,
        35,
        (top + bottom) / 2,
        "",
        {
          fontSize: "22px",
          color: "#8a7a62",
          fontFamily: XIAN_FONT,
          align: "center",
          padding: { x: 14, y: 8 },
          backgroundColor: "rgba(13,10,8,0.9)",
        },
        0.5,
        0.5,
      )
        .setDepth(6.6)
        .setVisible(false);
      this.floorLocks.push({ bg, label });
    }
  }

  buildBoothVisuals(this: TavernScene) {
    this.booths.forEach((_, i) => this.addBoothVisual(i));
  }

  addBoothVisual(this: TavernScene, i: number) {
    const bg = this.add.rectangle(0, 0, 80, 16, 0x6a4a2a).setDepth(6.5).setStrokeStyle(2, 0x8a6a4a);
    const runner = this.add.rectangle(0, 0, 60, 6, 0x8a2a22).setDepth(6.6).setStrokeStyle(1, 0xd9b45a, 0.7);
    const number = this.add
      .text(0, 0, "", {
        fontSize: "15px",
        color: "#e0c9a0",
        stroke: "#1a120a",
        strokeThickness: 3,
        fontFamily: XIAN_FONT,
      })
      .setOrigin(0.5)
      .setDepth(6.8);
    const legs = [
      this.add.rectangle(0, 0, 7, 32, 0x4a3420).setDepth(6.4),
      this.add.rectangle(0, 0, 7, 32, 0x4a3420).setDepth(6.4),
    ];
    const label = this.add
      .text(0, 0, "", {
        fontSize: "19px",
        color: "#ffe6c8",
        stroke: "#1a120a",
        strokeThickness: 3,
        padding: { x: 2, y: 1 },
        align: "center",
        lineSpacing: 1,
        wordWrap: { width: 110 },
        fontFamily: XIAN_FONT,
      })
      .setOrigin(0.5, 1)
      .setDepth(6.8);
    const barBg = this.add.rectangle(0, 0, 80, 8, 0x1a1a1a).setOrigin(0, 0.5).setDepth(6.9);
    const barFill = this.add.rectangle(0, 0, 0, 8, COLOR_PLAYER).setOrigin(0, 0.5).setDepth(6.95);
    // 每桌一支小烛：给人物和桌面一点暖光，而不是只有顶灯
    const candleGlow = this.add
      .image(0, 0, "soft-glow")
      .setTint(0xffa050)
      .setAlpha(0.16)
      .setScale(0.6)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(7);
    const candleBody = this.add.rectangle(0, 0, 7, 13, 0xf0e2c8).setDepth(7.1);
    const candleFlame = this.add.ellipse(0, 0, 7, 11, 0xffd98a).setDepth(7.2);
    this.tweens.add({
      targets: candleGlow,
      alpha: { from: 0.12, to: 0.2 },
      duration: Phaser.Math.Between(900, 1500),
      yoyo: true,
      repeat: -1,
      delay: Phaser.Math.Between(0, 500),
      ease: "Sine.easeInOut",
    });
    this.tweens.add({
      targets: candleFlame,
      alpha: { from: 0.65, to: 1 },
      scaleY: { from: 0.85, to: 1.1 },
      duration: Phaser.Math.Between(700, 1200),
      yoyo: true,
      repeat: -1,
      delay: Phaser.Math.Between(0, 500),
      ease: "Sine.easeInOut",
    });
    // 整张桌子都是「看这位客人」的点击区，别让玩家去点米粒大的人
    const zone = this.add.zone(0, 0, 80, 150).setOrigin(0.5, 0).setDepth(7.3);
    let zx = 0;
    let zy = 0;
    zone
      .setInteractive({ useHandCursor: true })
      .on("pointerdown", (p: Phaser.Input.Pointer) => {
        zx = p.x;
        zy = p.y;
      })
      .on("pointerup", (p: Phaser.Input.Pointer) => {
        if (Math.hypot(p.x - zx, p.y - zy) >= 12) return;
        const patron = this.booths[i]?.patronChar;
        if (patron) this.focusOnCharacter(patron);
      });
    const visible = this.view === "business";
    [bg, runner, number, label, ...legs, barBg, barFill, candleGlow, candleBody, candleFlame].forEach((o) =>
      o.setVisible(visible),
    );
    this.boothVisuals.push({
      floor: this.booths[i]?.floor ?? 0,
      bg,
      runner,
      number,
      label,
      legs,
      barBg,
      barFill,
      zone,
      candleGlow,
      candleBody,
      candleFlame,
    });
    this.relayoutTables();
  }

  /** 每层各自在 500 宽里均分；只有当前楼层的桌子/点击区可见。 */
  /** 三层各占一条横带：每层在自己的地板线上均分桌子，始终同时可见。 */
  relayoutTables(this: TavernScene) {
    const open = this.view === "business";
    for (let floor = 0; floor < MAX_FLOORS; floor++) {
      const visuals = this.boothVisuals.filter((v) => v.floor === floor);
      const total = Math.max(visuals.length, 1);
      const width = Math.min(84, 500 / total);
      const base = floorBaseY(floor);
      const active = open && floor <= this.floorsBuilt;
      visuals.forEach((v, i) => {
        const x =
          total === 1
            ? (TABLE_X_MIN + TABLE_X_MAX) / 2
            : TABLE_X_MIN + (i * (TABLE_X_MAX - TABLE_X_MIN)) / (total - 1);
        v.bg.setPosition(x, base - 30).setSize(width, 16).setVisible(active);
        v.bg.setStrokeStyle(2, this.level >= 2 || floor > 0 ? 0xd9b45a : 0x8a6a4a);
        v.runner
          .setPosition(x, base - 34)
          .setSize(Math.max(30, width - 14), 5)
          .setVisible(active && (this.level >= 2 || floor > 0));
        const cx = x + Math.min(28, width * 0.32);
        v.candleGlow.setPosition(cx, base - 44).setVisible(active);
        v.candleBody.setPosition(cx, base - 36).setVisible(active);
        v.candleFlame.setPosition(cx, base - 44).setVisible(active);
        const stagger = total >= 4 ? (i % 2) * 46 : 0;
        v.number
          .setText(TABLE_MARKS[i] ?? `${i + 1}`)
          .setPosition(x, base - 150 - stagger)
          .setVisible(active);
        v.legs[0].setPosition(x - width / 2 + 10, base - 14).setVisible(active);
        v.legs[1].setPosition(x + width / 2 - 10, base - 14).setVisible(active);
        v.label.setPosition(x, base - 116 - stagger).setVisible(active);
        const zoneWidth = Math.max(36, Math.min(90, 500 / total));
        v.zone.setPosition(x, base - 170).setSize(zoneWidth, 160);
        if (v.zone.input) {
          v.zone.input.hitArea.setSize(zoneWidth, 160);
          v.zone.input.enabled = active;
        }
        const barW = Math.max(36, width - 8);
        v.barBg.setPosition(x - barW / 2, base - 70).setSize(barW, 8).setVisible(active);
        v.barFill.setPosition(x - barW / 2, base - 70).setVisible(active);
      });
    }
  }

  applyFloorLook(this: TavernScene) {
    // 剖面内景自带三层，不再按楼层替换整体色调
  }

  setFloorTabsVisible(this: TavernScene, _visible: boolean) {
    // 无楼层标签
  }

  /** 未建成楼层的压暗与说明；营业视图里每帧按 floorsBuilt 更新。 */
  refreshFloorTabs(this: TavernScene) {
    const open = this.view === "business";
    this.floorLocks.forEach((lock, i) => {
      const floor = i + 1;
      const locked = open && floor > this.floorsBuilt;
      lock.bg.setVisible(locked);
      lock.label.setVisible(locked);
      if (!locked) return;
      const def = FLOOR_UNLOCKS[floor - 1];
      lock.label.setText(
        def
          ? `${floor + 1}F · 未起
到 Lv${def.level} 花 ${def.cost} 灵石起楼`
          : `${floor + 1}F · 未起`,
      );
    });
  }

  refreshBoothVisibility(this: TavernScene) {
    const open = this.view === "business";
    const cultivationView = this.view === "cultivation";
    // 三层同时可见；客人跟着所属楼层显示
    this.booths.forEach((booth) => {
      booth.patronChar?.setVisible(open);
      booth.diningProp?.setVisible(open);
    });
    const queueVisible = open;
    this.queue.forEach((patron) => patron.char.setVisible(queueVisible));
    // 营业视图只显示当班的人；修炼视图只显示在法坛打坐的人
    this.staffRt.forEach((rt, id) => {
      const place = this.employeeById(id)?.assignment;
      const visible =
        !this.isAway(id) && (cultivationView ? place === "cultivating" : open && place === "business");
      rt.char.setVisible(visible);
    });
  }

  switchFloor(this: TavernScene, _floor: number) {
    // 三层同屏，不再切层
  }

  /** 当前楼层优先；返回该桌在本层的横向坐标。 */
  tablePosition(this: TavernScene, index: number): { x: number; y: number } {
    const booth = this.booths[index];
    const floor = booth?.floor ?? 0;
    const visuals = this.boothVisuals.filter((v) => v.floor === floor);
    const local = this.booths.slice(0, index).filter((b) => b.floor === floor).length;
    const total = Math.max(visuals.length, 1);
    const x =
      total === 1
        ? (TABLE_X_MIN + TABLE_X_MAX) / 2
        : TABLE_X_MIN + (local * (TABLE_X_MAX - TABLE_X_MIN)) / (total - 1);
    return { x, y: floorBaseY(floor) - 34 };
  }

  // ===== 状态机 =====

  // ===== 场景与 UI =====
  desiredFloors(this: TavernScene): number[] {
    const floors: number[] = [];
    for (let floor = 0; floor <= this.floorsBuilt; floor++) {
      const count = getFloorBoothCount(this.level, this.floorsBuilt, floor);
      for (let i = 0; i < count; i++) floors.push(floor);
    }
    return floors;
  }

  /** 等级或楼层变化后，让桌位数组与楼层派生数量一致；只增不减。 */
  syncBooths(this: TavernScene) {
    const desired = this.desiredFloors();
    while (this.booths.length < desired.length) {
      this.booths.push(createBooth(desired[this.booths.length]));
    }
    while (this.booths.length > desired.length) {
      const booth = this.booths.pop();
      booth?.patronChar?.destroy();
      booth?.diningProp?.destroy();
      const visual = this.boothVisuals.pop();
      if (visual) this.destroyBoothVisual(visual);
    }
    this.booths.forEach((booth, i) => {
      booth.floor = desired[i] ?? 0;
    });
    while (this.boothVisuals.length < this.booths.length) {
      this.addBoothVisual(this.boothVisuals.length);
    }
    this.relayoutTables();
    this.refreshBoothVisibility();
  }

  destroyBoothVisual(this: TavernScene, v: BoothVisual) {
    [v.bg, v.runner, v.number, v.label, ...v.legs, v.barBg, v.barFill, v.candleGlow, v.candleBody, v.candleFlame, v.zone].forEach(
      (obj) => obj.destroy(),
    );
  }

}
