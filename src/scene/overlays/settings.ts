// 二级页面：设置（音量、时钟显示）与玩法、账簿、存档入口。设置跟设备走，不进存档。
import { getAudioSettings, playSfx, setBgmVolume, setSfxVolume } from "../../audio";
import { getAncientOnly, getClockStyle, setAncientOnly, setClockStyle } from "../../clocksettings";
import type { ClockStyle } from "../../logic";
import { XIAN_FONT } from "../constants";
import type { TavernScene } from "../TavernScene";

const TRACK_X = 60;
const TRACK_W = 520;

export class SettingsOverlayMethods {
  buildSettingsOverlay(this: TavernScene) {
    const layer = this.openSubsystemPage("设置");
    const audio = getAudioSettings();
    this.addVolumeSlider(layer, 220, "背景音乐", "暂无背景音乐，音量先存着", audio.bgm, setBgmVolume);
    this.addVolumeSlider(layer, 380, "音效", "", audio.sfx, setSfxVolume);

    // 状态栏时钟：古制 / 数字；另有「仅显示古制时间」全局开关（ADR-0028）
    const style = getClockStyle();
    const ancientOnly = getAncientOnly();
    layer.add(this.add.text(60, 480, "状态栏时钟", { fontSize: "24px", color: "#f5e6c8" }));
    ([
      ["ancient", "古制"],
      ["digital", "数字"],
    ] as const).forEach(([value, label], i) => {
      const x = 270 + i * 140;
      const on = style === value;
      const card = this.add
        .rectangle(x, 512, 120, 54, on ? 0x3a1a14 : 0x14100c)
        .setStrokeStyle(2, on ? 0xd9b45a : 0x4a3a2a)
        .setInteractive({ useHandCursor: true })
        .on("pointerup", () => {
          playSfx("click");
          setClockStyle(value as ClockStyle);
          this.buildSettingsOverlay();
        });
      layer.add([
        card,
        this.add.text(x, 512, label, { fontSize: "22px", color: on ? "#ffe6a8" : "#999999", fontFamily: XIAN_FONT }).setOrigin(0.5),
      ]);
    });
    const boxColor = ancientOnly ? 0xd9b45a : 0x4a3a2a;
    const box = this.add
      .rectangle(60, 604, 30, 30, ancientOnly ? 0x3a1a14 : 0x14100c)
      .setStrokeStyle(2, boxColor)
      .setInteractive({ useHandCursor: true })
      .on("pointerup", () => {
        playSfx("click");
        setAncientOnly(!ancientOnly);
        this.buildSettingsOverlay();
      });
    layer.add([
      box,
      this.add.text(60, 604, ancientOnly ? "✓" : "", { fontSize: "22px", color: "#ffe6a8" }).setOrigin(0.5),
      this.add.text(112, 592, "仅显示古制时间（不附 17:45）", { fontSize: "19px", color: "#c8b8a0" }),
    ]);

    const entries: [string, () => void][] = [
      ["玩法", () => this.showHelp()],
      ["账簿", () => this.buildRecordOverlay()],
      // 存档是 DOM 弹窗：先关掉设置页，弹窗关闭时才能回到场景
      ["存档", () => (this.destroyOverlay(), this.openSaveDialog("export"))],
    ];
    entries.forEach(([label, open], i) => {
      const x = 160 + i * 200;
      const card = this.add
        .rectangle(x, 700, 170, 72, 0x14100c, 0.97)
        .setStrokeStyle(2, 0x8a7a5a, 0.75)
        .setInteractive({ useHandCursor: true })
        .on("pointerup", () => (playSfx("click"), open()));
      const text = this.add.text(x, 700, label, { fontSize: "24px", color: "#dfe8f4", fontFamily: XIAN_FONT }).setOrigin(0.5);
      layer.add([card, text]);
    });
  }

  /** 0–100% 的滑条：点或拖动轨道即生效，松手时响一声试听。 */
  addVolumeSlider(
    this: TavernScene,
    layer: Phaser.GameObjects.Container,
    y: number,
    label: string,
    note: string,
    value: number,
    apply: (v: number) => void,
  ) {
    layer.add(this.add.text(TRACK_X, y, label, { fontSize: "24px", color: "#f5e6c8" }));
    if (note) layer.add(this.add.text(TRACK_X + 120, y + 6, note, { fontSize: "15px", color: "#8a8a8a" }));
    const percent = this.add.text(TRACK_X + TRACK_W + 30, y + 52, "", { fontSize: "22px", color: "#ffd25a" }).setOrigin(0, 0.5);
    const fill = this.add.rectangle(TRACK_X, y + 52, 1, 10, 0xd9b45a).setOrigin(0, 0.5);
    const knob = this.add.circle(TRACK_X, y + 52, 16, 0xffe6a8).setStrokeStyle(3, 0x8a6a3a);
    const show = (v: number) => {
      fill.width = Math.max(1, v * TRACK_W);
      knob.x = TRACK_X + v * TRACK_W;
      percent.setText(`${Math.round(v * 100)}%`);
    };
    // 轨道上下留足可点的余量，手指不必正好按在细线上
    const hit = this.add
      .rectangle(TRACK_X - 20, y + 52, TRACK_W + 40, 64, 0x000000, 0.001)
      .setOrigin(0, 0.5)
      .setInteractive({ useHandCursor: true });
    const set = (p: Phaser.Input.Pointer) => {
      const v = Math.round(Math.min(1, Math.max(0, (p.x - TRACK_X) / TRACK_W)) * 20) / 20;
      apply(v);
      show(v);
    };
    hit.on("pointerdown", set);
    hit.on("pointermove", (p: Phaser.Input.Pointer) => p.isDown && set(p));
    hit.on("pointerup", () => playSfx("click"));
    layer.add([this.add.rectangle(TRACK_X, y + 52, TRACK_W, 10, 0x3a3a46).setOrigin(0, 0.5), fill, knob, percent, hit]);
    show(value);
  }
}
