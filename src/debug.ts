import Phaser from "phaser";
import { StoneText } from "./scene/stoneText";
import type { TavernScene } from "./scene/TavernScene";

/** 只在开发环境挂载的调试面板。生产构建通过动态 import 整块剔除。 */
export interface DebugActions {
  addCoins: (n: number) => void;
  addJade: (n: number) => void;
  /** 营业中把倒计时拨到 0。 */
  skipDay: () => void;
  /** 在本机时间 / 正午 / 子夜之间切换装饰时钟。 */
  toggleClock: () => void;
  /** 在 ×1 与 ×10 之间切换时间倍速，返回新倍速。 */
  toggleSpeed: () => number;
  speed: () => number;
  /** 全员修为往前推 hours 小时（闭关、伤势倒计时一并推进）。 */
  skipCultivation: (hours: number) => void;
}

export function setupDebug(scene: TavernScene, actions: DebugActions) {
  let panel: Phaser.GameObjects.Container | null = null;

  const build = () => {
    const cam = scene.cameras.main;
    const layer = scene.add.container(cam.scrollX, cam.scrollY).setDepth(200);
    layer.add(scene.add.rectangle(0, 0, 720, 1280, 0x000000, 0.85).setOrigin(0, 0));
    layer.add(scene.add.text(40, 60, "DEBUG 面板 · 按 P 关闭", { fontSize: "24px", color: "#ff6666" }));

    // 跳过与倍速点完就收起面板，直接看结果
    const items: { label: string; run: () => void }[] = [
      { label: "+1000 灵石", run: () => actions.addCoins(1000) },
      { label: "+100 仙玉", run: () => actions.addJade(100) },
      { label: "修炼中的人 +24 小时", run: () => (actions.skipCultivation(24), close()) },
      { label: "跳到打烊（营业中）", run: () => (actions.skipDay(), close()) },
      { label: "切换现实时刻（本机/正午/子夜）", run: () => (actions.toggleClock(), close()) },
      { label: `时间倍速 ×${actions.speed() === 1 ? 10 : 1}`, run: () => (actions.toggleSpeed(), close()) },
    ];

    items.forEach((item, i) => {
      const btn = new StoneText(scene, 60, 160 + i * 70, item.label, {
        fontSize: "20px",
        color: "#ffffff",
        backgroundColor: "#3a3a3a",
        padding: { x: 16, y: 10 },
      })
        .makeInteractive()
        .on("pointerdown", item.run);
      layer.add(btn);
    });

    return layer;
  };

  const close = () => {
    panel?.destroy(true);
    panel = null;
    scene.debugClose = undefined;
  };

  scene.input.keyboard?.on("keydown-P", () => {
    if (panel) close();
    else {
      panel = build();
      scene.debugClose = close;
    }
  });
}
