// 灵石图标文本：Phaser 的 Text 不能内嵌图片，这里把「灵石」切成文字段 + 图标横向排。
// shortcut: 只排单行/手动换行，不做自动折行；长文（玩法说明）仍用普通 Text。
import Phaser from "phaser";

export const STONE_ICON_KEY = "stone-icon";
const TOKEN_SPLIT = /(灵石(?!商行|不足|有限))/;
const HAS_TOKEN_RE = /灵石(?!商行|不足|有限)/;

/** 「灵石不足 / 灵石有限」整句保留文字；其余含「灵石」的短句才换图标。 */
export function hasCoinToken(text: string): boolean {
  return !/灵石不足|灵石有限/.test(text) && HAS_TOKEN_RE.test(text);
}

type Part = Phaser.GameObjects.Text | Phaser.GameObjects.Image;

function cssColor(value: string): { color: number; alpha: number } {
  const hex = value.match(/^#([0-9a-f]{6})([0-9a-f]{2})?$/i);
  if (hex) return { color: parseInt(hex[1], 16), alpha: hex[2] ? parseInt(hex[2], 16) / 255 : 1 };
  const rgba = value.match(/rgba?\(([^)]+)\)/i);
  if (rgba) {
    const [r, g, b, a] = rgba[1].split(",").map(Number);
    return { color: (r << 16) | (g << 8) | b, alpha: a === undefined ? 1 : a };
  }
  return { color: 0x000000, alpha: 1 };
}

/**
 * 把模板里的「灵石」渲染成「数字 + 灵石图标」。其余样式与 Text 一致；
 * 支持 backgroundColor/padding（图标按钮、toast）与 origin。
 */
export class StoneText extends Phaser.GameObjects.Container {
  private style: Phaser.Types.GameObjects.Text.TextStyle;
  private ox: number;
  private oy: number;
  private lastRaw: string | null = null;
  private color: string;
  private parts: Part[] = [];
  private bgColor?: number;
  private bgAlpha = 1;
  private padX = 0;
  private padY = 0;
  private totalW = 0;
  private totalH = 0;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    raw: string,
    style: Phaser.Types.GameObjects.Text.TextStyle = {},
    originX = 0,
    originY = 0,
  ) {
    super(scene, x, y);
    this.style = style;
    this.ox = originX;
    this.oy = originY;
    this.color = typeof style.color === "string" ? style.color : "#ffffff";
    if (typeof style.backgroundColor === "string") {
      const c = cssColor(style.backgroundColor);
      this.bgColor = c.color;
      this.bgAlpha = c.alpha;
    }
    this.padX = style.padding?.x ?? 0;
    this.padY = style.padding?.y ?? 0;
    this.setText(raw);
    scene.add.existing(this);
  }

  setText(raw: string): this {
    if (raw === this.lastRaw) return this;
    this.lastRaw = raw;
    this.removeAll(true);
    this.parts = [];
    // 背景与内边距由容器自己画，文字段只留字体样式
    const { backgroundColor: _bg, padding: _pad, wordWrap: _wrap, align: _align, ...textStyle } = this.style;
    const fontSize = parseFloat(String(this.style.fontSize ?? "16px")) || 16;
    const iconSize = Math.max(8, Math.round(fontSize * 0.95));
    const gap = Math.max(2, Math.round(fontSize * 0.12));
    const lineSpacing = this.style.lineSpacing ?? 0;
    let y = 0;
    let maxW = 0;
    for (const line of raw.split("\n")) {
      // 捕获组保留分隔符，奇数位就是「灵石」，偶数位是文字段
      const pieces = line.split(TOKEN_SPLIT);
      const row: Part[] = [];
      pieces.forEach((piece, i) => {
        if (i % 2 === 1) {
          row.push(
            new Phaser.GameObjects.Image(this.scene, 0, 0, STONE_ICON_KEY)
              .setOrigin(0, 0)
              .setDisplaySize(iconSize, iconSize),
          );
        } else {
          const text = pieces.length > 1 ? piece.trim() : piece;
          if (!text) return;
          const label = new Phaser.GameObjects.Text(this.scene, 0, 0, text, {
            ...textStyle,
            color: this.color,
          }).setOrigin(0, 0);
          label.updateText();
          row.push(label);
        }
      });
      let lineH = 0;
      row.forEach((part) => {
        if (part instanceof Phaser.GameObjects.Text) lineH = Math.max(lineH, part.height);
      });
      if (lineH === 0) lineH = fontSize;
      let x = 0;
      row.forEach((part, i) => {
        if (part instanceof Phaser.GameObjects.Image) {
          if (x > 0) x += gap;
          part.setPosition(x, y + (lineH - iconSize) / 2);
          x += iconSize;
          if (i < row.length - 1) x += gap;
        } else {
          part.setPosition(x, y);
          x += part.width;
        }
        this.add(part);
        this.parts.push(part);
      });
      maxW = Math.max(maxW, x);
      y += lineH + lineSpacing;
    }
    this.totalW = maxW;
    this.totalH = Math.max(0, y - (raw ? lineSpacing : 0));
    this.layoutOffset();
    this.setSize(this.totalW + this.padX * 2, this.totalH + this.padY * 2);
    return this;
  }

  setColor(color: string): this {
    this.color = color;
    this.parts.forEach((part) => {
      if (part instanceof Phaser.GameObjects.Text) part.setColor(color);
    });
    return this;
  }

  /** 让整块（含背景内边距）可点：容器自身的命中区不稳，用一块透明矩形代收事件。 */
  makeInteractive(): this {
    const w = this.totalW + this.padX * 2;
    const h = this.totalH + this.padY * 2;
    const hit = new Phaser.GameObjects.Rectangle(this.scene, -this.ox * w, -this.oy * h, w, h, 0x000000, 0)
      .setOrigin(0, 0)
      .setInteractive({ useHandCursor: true });
    hit.on("pointerup", (...args: unknown[]) => this.emit("pointerup", ...args));
    hit.on("pointerdown", (...args: unknown[]) => this.emit("pointerdown", ...args));
    this.add(hit);
    return this;
  }

  private layoutOffset() {
    const dx = this.padX - this.ox * (this.totalW + this.padX * 2);
    const dy = this.padY - this.oy * (this.totalH + this.padY * 2);
    this.parts.forEach((part) => {
      part.x += dx;
      part.y += dy;
    });
    if (this.bgColor !== undefined) {
      const w = this.totalW + this.padX * 2;
      const h = this.totalH + this.padY * 2;
      this.addAt(
        new Phaser.GameObjects.Rectangle(this.scene, -this.ox * w, -this.oy * h, w, h, this.bgColor, this.bgAlpha).setOrigin(0, 0),
        0,
      );
    }
  }
}
