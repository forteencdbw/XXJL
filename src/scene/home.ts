// 主界面：程序生成的东方韵味底图（门面、后山法坛、竹林药圃），小木牌入口贴在景里。
import Phaser from "phaser";
import { playSfx } from "../audio";
import { stageName } from "../cultivation";
import { formatCountdown, GATHER_COOLDOWN_MS, getSessionDurationMs } from "../logic";
import { XIAN_FONT } from "./constants";
import type { TavernScene } from "./TavernScene";

export class HomeMethods {
  buildHomeView(this: TavernScene) {
    const layer = this.add.container(0, 0).setScrollFactor(0).setDepth(0.3);

    // 两层云海：先于底图加入，压在远山与楼顶之间的天际线上
    const cloud = (y: number, alpha: number, speed: number, scale: number) => {
      const band = this.add
        .tileSprite(360, y, 760, 88, "hub-cloud")
        .setTileScale(scale, scale)
        .setAlpha(alpha);
      this.tweens.add({ targets: band, tilePositionX: 360, duration: speed, repeat: -1 });
      layer.add(band);
    };
    cloud(460, 0.22, 130_000, 1.2);
    cloud(596, 0.45, 70_000, 2);
    cloud(688, 0.32, 110_000, 1.5);

    layer.add(this.add.image(360, 640, "ink-hub").setScale(2));

    // 门前灯笼的光晕在呼吸
    for (const lx of [200, 524]) {
      const glow = this.add
        .image(lx, 900, "soft-glow")
        .setTint(0xff7a4a)
        .setAlpha(0.12)
        .setScale(0.5)
        .setBlendMode(Phaser.BlendModes.ADD);
      layer.add(glow);
      this.tweens.add({ targets: glow, alpha: 0.26, duration: 1600, yoyo: true, repeat: -1, ease: "Sine.easeInOut", delay: lx });
    }
    // 窗内火光
    for (const wx of [260, 460]) {
      const glow = this.add
        .image(wx, 936, "soft-glow")
        .setTint(0xffb060)
        .setAlpha(0.08)
        .setScale(0.7)
        .setBlendMode(Phaser.BlendModes.ADD);
      layer.add(glow);
      this.tweens.add({ targets: glow, alpha: 0.16, duration: 2400, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
    }

    // 后山法坛的灵环缓慢旋转
    const ring = this.add.container(138, 758);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ring.add(this.add.circle(Math.cos(a) * 18, Math.sin(a) * 8, i % 2 ? 1 : 2, 0x9ff4ea, i % 2 ? 0.4 : 0.8));
    }
    this.tweens.add({ targets: ring, angle: 360, duration: 16_000, repeat: -1 });
    layer.add(ring);

    // 法坛与药圃的灵光（常驻的点，呼吸明灭）
    for (const [x, y, col] of [
      [126, 748, 0x9ff4ea],
      [150, 762, 0xc8e8ff],
      [138, 744, 0xffffff],
      [596, 1012, 0x9fe870],
      [636, 1020, 0xb8ff9a],
      [566, 1026, 0x8ad870],
    ] as const) {
      const dot = this.add.circle(x, y, Phaser.Math.Between(1, 2), col, 0.8);
      layer.add(dot);
      this.tweens.add({
        targets: dot,
        y: y - Phaser.Math.Between(8, 18),
        alpha: 0.15,
        duration: Phaser.Math.Between(1800, 3200),
        yoyo: true,
        repeat: -1,
        delay: Phaser.Math.Between(0, 1200),
        ease: "Sine.easeInOut",
      });
    }

    // 匾额与题字：文字留在场景里保证清晰，底图只画木框
    layer.add(
      this.add
        .text(360, 780, "灵膳楼", {
          fontSize: "22px",
          color: "#ffe6a8",
          stroke: "#241506",
          strokeThickness: 3,
          fontFamily: XIAN_FONT,
        })
        .setOrigin(0.5)
        .setLetterSpacing(3),
    );
    layer.add(
      this.add
        .text(360, 1042, "一炉烟火 · 半盏仙途", {
          fontSize: "14px",
          color: "#8a7a62",
          fontFamily: XIAN_FONT,
        })
        .setOrigin(0.5)
        .setLetterSpacing(2),
    );
    this.homeFacade = layer;

    // 小木牌单独建：容器 + scrollFactor(0) 会让命中区按世界坐标偏移
    const makePlaque = (x: number, y: number, title: string, subY: number, onClick: () => void) => {
      const card = this.add
        .rectangle(x, y, 116, 50, 0x0d0a08, 0.9)
        .setStrokeStyle(2, 0xb8422a, 0.9)
        .setScrollFactor(0)
        .setDepth(31)
        .setInteractive({ useHandCursor: true })
        .on("pointerup", () => {
          playSfx("click");
          onClick();
        });
      // 四角金钉
      const studs = this.add.graphics().setScrollFactor(0).setDepth(31.5);
      studs.fillStyle(0xd9b45a, 0.9);
      for (const [dx, dy] of [[-50, -18], [50, -18], [-50, 18], [50, 18]] as const)
        studs.fillRect(x + dx - 1, y + dy - 1, 3, 3);
      const titleText = this.add
        .text(x, y, title, { fontSize: "22px", color: "#ffe6a8", fontFamily: XIAN_FONT })
        .setOrigin(0.5)
        .setScrollFactor(0)
        .setDepth(32);
      const sub = this.add
        .text(x, subY, "", {
          fontSize: "14px",
          color: "#ffffff",
          fontFamily: XIAN_FONT,
          align: "center",
          stroke: "#0a1017",
          strokeThickness: 3,
        })
        .setOrigin(0.5, 0)
        .setScrollFactor(0)
        .setDepth(32);
      return { card, titleText, sub, studs };
    };

    const open = makePlaque(364, 902, "营业", 934, () => this.onHomeOpen());
    this.homeOpenCard = open.card;
    this.homeOpenTitle = open.titleText;
    this.homeOpenSub = open.sub;

    const cultivation = makePlaque(84, 872, "修炼", 904, () => this.enterCultivationView());
    this.homeCultivationCard = cultivation.card;
    this.homeCultivationTitle = cultivation.titleText;
    this.homeCultivationSub = cultivation.sub;

    const gather = makePlaque(
      650,
      942,
      "采集",
      974,
      () => {
        this.notifyTask("open_gather");
        this.gatheringSpot = null;
        this.buildGatheringOverlay();
      },
    );
    this.homeGatherCard = gather.card;
    this.homeGatherTitle = gather.titleText;
    this.homeGatherSub = gather.sub;
    this.homeDecor = [open.studs, cultivation.studs, gather.studs];

    // 右上角任务小条：一行指路，点开全屏任务页。
    // 底框固定大小可点，文字只负责显示——Text 每次换文案会留下旧的命中区。
    this.taskTrackerBg = this.add
      .rectangle(696, 176, 360, 36, 0x0d0a08, 0.82)
      .setOrigin(1, 0)
      .setStrokeStyle(1, 0x8a6a3a, 0.5)
      .setScrollFactor(0)
      .setDepth(30.8)
      .setInteractive({ useHandCursor: true })
      .on("pointerup", () => {
        playSfx("click");
        this.buildTaskOverlay();
      });
    this.taskTracker = this.add
      .text(686, 182, "", {
        fontSize: "16px",
        color: "#c8b8a0",
        fontFamily: XIAN_FONT,
      })
      .setOrigin(1, 0)
      .setScrollFactor(0)
      .setDepth(31);
  }

  /** 主界面【营业】卡：未开业进菜单，营业中回到店内，已打烊进结算。 */
  onHomeOpen(this: TavernScene) {
    if (this.session === "idle") {
      if (this.businessCount() === 0) {
        this.showHint("还没有人当班，先去【指派】安排");
        this.buildAssignmentOverlay();
        return;
      }
      this.openMenu();
      return;
    }
    this.enterBusinessView();
  }

  /** 卡片上的状态文字每帧刷新。 */
  refreshHomeCards(this: TavernScene) {
    if (this.session === "running") {
      const remaining = Math.max(0, getSessionDurationMs() - (this.time.now - this.sessionStartedAt));
      this.homeOpenSub.setText(`营业中 · 剩 ${formatCountdown(remaining)}`);
      this.homeOpenSub.setColor("#a8d8b0");
    } else if (this.session === "ended") {
      this.homeOpenSub.setText("已打烊 · 点击结算");
      this.homeOpenSub.setColor("#ffd98a");
    } else {
      const none = this.businessCount() === 0;
      this.homeOpenSub.setText(none ? "未指派 · 去安排" : `第 ${this.day} 日 · 开业`);
      this.homeOpenSub.setColor(none ? "#ff9a8a" : "#c8b8a0");
    }
    this.homeCultivationSub.setText(`掌柜 ${stageName(this.shopkeeper.cult)}`);
    // 采集牌：有几人在外、最近一位多久归队
    const active = Object.values(this.gathering);
    if (active.length === 0) {
      this.homeGatherSub.setText("派伙计采药");
      this.homeGatherSub.setColor("#c8b8a0");
    } else {
      const soonest = Math.min(...active.map((g) => g.startedAt + GATHER_COOLDOWN_MS - Date.now()));
      this.homeGatherSub.setText(`在外 ${active.length}/3 · ${formatCountdown(Math.max(0, soonest))}`);
      this.homeGatherSub.setColor("#a8d8b0");
    }
  }

  setHomeVisible(this: TavernScene, visible: boolean) {
    this.homeFacade?.setVisible(visible);
    for (const obj of [
      this.homeOpenCard,
      this.homeOpenTitle,
      this.homeOpenSub,
      this.homeCultivationCard,
      this.homeCultivationTitle,
      this.homeCultivationSub,
      this.homeGatherCard,
      this.homeGatherTitle,
      this.homeGatherSub,
      ...this.homeDecor,
    ]) {
      obj.setVisible(visible);
      if (obj.input) obj.input.enabled = visible;
    }
  }
}
