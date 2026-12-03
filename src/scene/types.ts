// 场景内共享的类型：雅座、排队食客、进度、存档结构等。
import Phaser from "phaser";
import type { BoothData } from "../booth";
import type { PatronKind, RandomEventDef, SpecialGuestDef } from "../logic";
import { Character } from "./Character";

/** 当前看到的画面：主界面 / 选菜单 / 营业 / 修炼。 */
export type SceneView = "home" | "menu" | "business" | "cultivation";
/** 本局状态：未开业 / 倒计时中 / 已打烊待结算。与画面独立，营业可以在后台跑。 */
export type SessionPhase = "idle" | "running" | "ended";
export type TapText = Phaser.GameObjects.Text & { onTap: () => void };

/** 营业视图底栏的均分按钮：外框固定宽度，文字居中，方便四格对齐。 */
export interface BarButton {
  box: Phaser.GameObjects.Container;
  label: Phaser.GameObjects.Text;
  rect: Phaser.GameObjects.Rectangle;
}

export type { BoothState } from "../booth";

/** 雅座 = 纯数据（状态切换只经 src/booth.ts）+ 场景里的画面对象（顾客小人、碗筷）。 */
export interface Booth extends BoothData {
  patronChar?: Character;
  diningProp?: Phaser.GameObjects.Container;
}
export interface BoothVisual {
  floor: number;
  bg: Phaser.GameObjects.Rectangle;
  runner: Phaser.GameObjects.Rectangle;
  number: Phaser.GameObjects.Text;
  label: Phaser.GameObjects.Text;
  legs: Phaser.GameObjects.Rectangle[];
  barBg: Phaser.GameObjects.Rectangle;
  barFill: Phaser.GameObjects.Rectangle;
  zone: Phaser.GameObjects.Zone;
  candleGlow: Phaser.GameObjects.Image;
  candleBody: Phaser.GameObjects.Rectangle;
  candleFlame: Phaser.GameObjects.Ellipse;
}
export interface QueuedPatron {
  expiresAt: number;
  patienceMs: number;
  char: Character;
  kind: PatronKind;
  wish: string | null;
  name: string;
  regular: boolean;
}

/** 开张时预生成的一个随机事件：到点只播出结果，不再现掷（ADR-0026）。 */
export interface ScriptedEvent {
  /** 相对开张的现实毫秒 */
  atMs: number;
  event: RandomEventDef;
  /** 涉及食材时，开张时已定下是哪一味 */
  ingredientId: string | null;
}

/** 开张时预生成的一位特殊客人：到点只演出，打烊时结算。 */
export interface ScriptedSpecial {
  atMs: number;
  guest: SpecialGuestDef;
  ingredientId: string | null;
}

export interface OpProgress {
  startedAt: number;
  duration: number;
}
/** 员工手上的一件活：领座 / 烹饪 / 传菜。 */
export interface StaffTask extends OpProgress {
  kind: "seat" | "cook" | "serve";
  boothIndex: number;
}
/** 员工在营业中的临时状态，不进存档。 */
export interface StaffRuntime {
  char: Character;
  task: StaffTask | null;
  /** 人在哪层：领座/传菜去楼上时跟着上楼，玩家看哪层才显示哪层的人。 */
  floor: number;
}

export type { RegularGuest, SaveData } from "../save";
