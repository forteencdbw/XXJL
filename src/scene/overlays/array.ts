// 二级页面：聚灵阵。格子阵盘 + 形状件拖拽/旋转 + 蒲垫指派；落下即生效，页内局部刷新。
import Phaser from "phaser";
import { pieceDefs, boardCells, rotatedCells, seatedEmployees, cultMultiplier, geoBonus } from "../../array";
import type { ArrayPiece } from "../../array";
import { ARRAY_CELL, ARRAY_GRID_X, ARRAY_GRID_Y, ARRAY_SIDE_X, XIAN_FONT } from "../constants";
import type { TavernScene } from "../TavernScene";

const THUMB_SCALE = 0.4;
const PIECE_COLORS: Record<string, number> = {
  cushion: 0x24424a, zhu: 0x5a3a1a, qi: 0x2a4a2a, ding: 0x3a3a46, yun: 0x2a3a5a, shu: 0x4a2a4a, pan: 0x5a4a2a,
};

export class ArrayOverlayMethods {
  buildArrayOverlay(this: TavernScene) {
    this.arrayDragId = null;
    this.arraySeatPick = null;
    this.arrayRefreshPending = false;
    const layer = this.openSubsystemPage("聚灵阵");
    this.arrayLayer = layer;
    this.arrayDynamic = this.add.container(0, 0);
    layer.add(this.arrayDynamic);
    layer.add(this.add.text(40, 108, "拖动聚灵物入阵；蒲垫上可指派一名修炼者。", { fontSize: "16px", color: "#c8b8a0" }));
    this.addChip(layer, 560, 100, "摆阵说明 ›", "#2a3a4a", () => this.showArrayInfo(), "#ffe6a8");
    this.addChip(layer, ARRAY_SIDE_X, 940, "旋转 90°", "#2a3a4a", () => this.arrayRotate(), "#ffe6a8");
    this.refreshArrayOverlay();
  }

  /** 局部刷新：只重画动态容器；延迟一帧，避免在被拖对象的事件回调里销毁它。 */
  refreshArrayOverlay(this: TavernScene) {
    if (this.overlay !== this.arrayLayer || !this.arrayDynamic || this.arrayRefreshPending) return;
    this.arrayRefreshPending = true;
    this.time.delayedCall(0, () => {
      this.arrayRefreshPending = false;
      const d = this.arrayDynamic;
      if (this.overlay !== this.arrayLayer || !d) return;
      d.removeAll(true);
      this.drawArrayGrid(d);
      this.drawArrayPieces(d);
      this.drawArraySidebar(d);
      this.drawArrayReadings(d);
      if (this.arraySeatPick) this.drawArraySeatPanel(d);
    });
  }

  drawArrayGrid(this: TavernScene, d: Phaser.GameObjects.Container) {
    for (const c of boardCells(this.level)) {
      d.add(
        this.add
          .rectangle(ARRAY_GRID_X + c.x * ARRAY_CELL, ARRAY_GRID_Y + c.y * ARRAY_CELL, ARRAY_CELL, ARRAY_CELL, 0x14100c, 0.6)
          .setOrigin(0, 0)
          .setStrokeStyle(1, 0x8a6a3a, 0.55),
      );
    }
  }

  /** 一件形状件的可拖容器：子物件按 60px 格心排，缩放只影响右侧栏缩略图。 */
  makePieceContainer(this: TavernScene, piece: ArrayPiece): Phaser.GameObjects.Container {
    const def = pieceDefs.find((p) => p.id === piece.defId)!;
    const cells = rotatedCells(def.cells, piece.rotation);
    const w = Math.max(...cells.map((c) => c.x)) + 1;
    const h = Math.max(...cells.map((c) => c.y)) + 1;
    const c = this.add.container(0, 0);
    for (const cell of cells) {
      c.add(
        this.add
          .rectangle(cell.x * ARRAY_CELL + 3, cell.y * ARRAY_CELL + 3, ARRAY_CELL - 6, ARRAY_CELL - 6, PIECE_COLORS[def.id] ?? 0x2a2a36, 0.95)
          .setOrigin(0, 0)
          .setStrokeStyle(2, def.id === "cushion" ? 0x7fe8dd : 0xd9b45a),
      );
    }
    c.add(this.add.text(w * ARRAY_CELL / 2, h * ARRAY_CELL / 2, def.name, { fontSize: "15px", color: "#ffe6a8" }).setOrigin(0.5));
    c.setInteractive(
      new Phaser.Geom.Rectangle(0, 0, w * ARRAY_CELL, h * ARRAY_CELL),
      Phaser.Geom.Rectangle.Contains,
    );
    this.input.setDraggable(c);
    return c;
  }

  bindPieceDrag(this: TavernScene, c: Phaser.GameObjects.Container, d: Phaser.GameObjects.Container, piece: ArrayPiece) {
    let startX = 0;
    let startY = 0;
    c.on("pointerdown", () => {
      this.arraySelectedId = piece.id;
      this.arrayDragMoved = false;
    });
    c.on("dragstart", () => {
      startX = c.x;
      startY = c.y;
      this.arrayDragId = piece.id;
      this.arraySelectedId = piece.id;
      this.arrayDragMoved = false;
      c.setScale(1).setAlpha(0.88);
      d.bringToTop(c);
    });
    c.on("drag", (_p: Phaser.Input.Pointer, dragX: number, dragY: number) => {
      c.setPosition(dragX, dragY);
      if (Math.abs(dragX - startX) > 8 || Math.abs(dragY - startY) > 8) this.arrayDragMoved = true;
    });
    c.on("dragend", () => {
      this.arrayDragId = null;
      const gx = Math.round((c.x - ARRAY_GRID_X) / ARRAY_CELL);
      const gy = Math.round((c.y - ARRAY_GRID_Y) / ARRAY_CELL);
      this.time.delayedCall(0, () => {
        if (gx < 0 || gy < 0 || gx >= 8 || gy >= 7) this.arrayPickup(piece.id);
        else this.arrayPlace(piece.id, { x: gx, y: gy });
      });
    });
    if (piece.defId === "cushion" && piece.cell) {
      c.on("pointerup", () => {
        if (this.arrayDragMoved) return;
        this.arraySeatPick = piece.id;
        this.refreshArrayOverlay();
      });
    }
  }

  drawArrayPieces(this: TavernScene, d: Phaser.GameObjects.Container) {
    for (const piece of this.arrayState.pieces) {
      if (!piece.cell) continue;
      const c = this.makePieceContainer(piece);
      c.setPosition(ARRAY_GRID_X + piece.cell.x * ARRAY_CELL, ARRAY_GRID_Y + piece.cell.y * ARRAY_CELL);
      if (piece.defId === "cushion" && typeof piece.employeeId === "number") {
        const name = this.employeeById(piece.employeeId)?.name ?? "";
        c.add(this.add.text(ARRAY_CELL / 2, 46, name, { fontSize: "12px", color: "#7fe8dd" }).setOrigin(0.5));
      }
      this.bindPieceDrag(c, d, piece);
      d.add(c);
    }
  }

  drawArraySidebar(this: TavernScene, d: Phaser.GameObjects.Container) {
    d.add(this.add.text(ARRAY_SIDE_X, 160, "未摆放", { fontSize: "18px", color: "#c8b8a0" }));
    const unplaced = this.arrayState.pieces.filter((p) => !p.cell);
    unplaced.forEach((piece, i) => {
      const c = this.makePieceContainer(piece);
      c.setScale(THUMB_SCALE);
      c.setPosition(ARRAY_SIDE_X, 196 + i * 96);
      const def = pieceDefs.find((p) => p.id === piece.defId)!;
      d.add(this.add.text(ARRAY_SIDE_X + 110, 200 + i * 96, def.name, { fontSize: "15px", color: "#dddddd" }));
      this.bindPieceDrag(c, d, piece);
      d.add(c);
    });
    if (!unplaced.length) d.add(this.add.text(ARRAY_SIDE_X, 200, "全部已入阵", { fontSize: "15px", color: "#8a7a62" }));
  }

  drawArrayReadings(this: TavernScene, d: Phaser.GameObjects.Container) {
    const output = this.arrayOutputValue();
    const cells = boardCells(this.level);
    const cols = Math.max(0, ...cells.map((c) => c.x + 1));
    const rows = Math.max(0, ...cells.map((c) => c.y + 1));
    const seats = seatedEmployees(this.arrayState).size;
    const unplaced = this.arrayState.pieces.filter((p) => !p.cell).length;
    d.add(this.add.text(40, 1000, `聚灵总值 ${output.toFixed(1)} · 修炼 +${Math.round((cultMultiplier(output) - 1) * 100)}% · 地利 +${(geoBonus(output) * 10).toFixed(1)} 成`, { fontSize: "18px", color: "#9fe8dd" }));
    d.add(this.add.text(40, 1032, `阵盘 ${cols}×${rows} · 受益位 ${seats} 人 · 持有 ${this.arrayState.pieces.length} 件（未摆放 ${unplaced}）`, { fontSize: "16px", color: "#c8b8a0" }));
    if (!this.arrayEditable()) {
      d.add(this.add.text(40, 1064, "营业中、待结算或结算弹窗期间只读；打烊结算后可摆阵", { fontSize: "16px", color: "#ff9a8a" }));
    }
  }

  /** 点蒲垫后的候选人面板：只列正在修炼、没外出没闭关、未占别的蒲垫的人。 */
  drawArraySeatPanel(this: TavernScene, d: Phaser.GameObjects.Container) {
    const pieceId = this.arraySeatPick!;
    const piece = this.arrayState.pieces.find((p) => p.id === pieceId);
    if (!piece || !piece.cell) { this.arraySeatPick = null; return; }
    d.add(this.add.rectangle(0, 0, 720, 1280, 0x000000, 0.5).setOrigin(0, 0).setInteractive());
    d.add(this.add.rectangle(140, 600, 440, 280, 0x14100c, 0.98).setOrigin(0, 0).setStrokeStyle(2, 0xd9b45a));
    d.add(this.add.text(160, 616, "指派蒲垫", { fontSize: "24px", color: "#ffe6a8", fontFamily: XIAN_FONT }));
    const candidates = this.arraySeatCandidates();
    if (!candidates.length) d.add(this.add.text(160, 670, "暂无可指派的人（先在【指派】页派人修炼）", { fontSize: "16px", color: "#c8b8a0" }));
    candidates.slice(0, 6).forEach((e, i) => {
      this.addChip(d, 160, 668 + i * 42, e.name, "#2a3a4a", () => this.arrayAssignSeat(pieceId, e.id), "#f5e6c8");
    });
    if (typeof piece.employeeId === "number") {
      this.addChip(d, 160, 830, "撤下", "#3a2a2a", () => this.arrayAssignSeat(pieceId, null), "#ff9a8a");
    }
    this.addChip(d, 420, 830, "关闭", "#2a2a36", () => { this.arraySeatPick = null; this.refreshArrayOverlay(); }, "#dddddd");
  }

  /** 静态摆阵说明：单按钮模态卡片，不切走当前页。 */
  showArrayInfo(this: TavernScene) {
    this.dismissConfirm();
    const cam = this.cameras.main;
    const holder = this.add.container(cam.scrollX, cam.scrollY).setDepth(200);
    this.confirmLayer = holder;
    holder.add(this.add.rectangle(0, 0, 760, 1280, 0x000000, 0.64).setOrigin(0, 0).setInteractive());
    holder.add(this.add.rectangle(380, 620, 620, 520, 0x14100c, 0.98).setOrigin(0.5).setStrokeStyle(2, 0xd9b45a));
    holder.add(this.add.text(380, 390, "摆阵说明", { fontSize: "28px", color: "#ffe6a8", fontFamily: XIAN_FONT }).setOrigin(0.5));
    const lines = [
      "把右侧的聚灵物拖进左侧阵盘的阵格，形状件各占若干格，不可重叠、不可越界；选中一件后点「旋转 90°」可四向旋转。",
      "酒楼升级会开更大的阵盘。形状件从主线任务等途径获得，每件独立、数量有限，怎样摆才能充分利用空间由你决定。",
      "圆形的是蒲垫：拖进阵中后点它可指派一名正在修炼的人，形成受益位；没有蒲垫就没人吃到聚灵阵加成，但【指派】页照样能派人修炼。",
      "整个阵盘只算一个「聚灵总值」：从一个基础值出发，逐件叠加每个聚灵物自己的聚灵效果；贴边、相合五行、塞满格子都是某些件的特效。总值再折成全员共享的修炼速度加成与突破地利。",
      "摆放即时生效、不收灵石；营业中、待结算或结算弹窗期间只读。",
    ];
    // 中文没有空格，要开 useAdvancedWrap 才会折行；折行后按实际高度往下排
    let y = 440;
    for (const line of lines) {
      const text = this.add.text(80, y, line, {
        fontSize: "17px", color: "#dddddd", wordWrap: { width: 560, useAdvancedWrap: true }, lineSpacing: 6,
      });
      holder.add(text);
      y += text.height + 12;
    }
    holder.add(
      this.add
        .text(380, 830, "知道了", { fontSize: "22px", color: "#f5e6c8", backgroundColor: "#3a3a4a", padding: { x: 26, y: 12 } })
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true })
        .on("pointerup", () => this.dismissConfirm()),
    );
  }
}
