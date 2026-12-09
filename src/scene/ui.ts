// 屏幕固定层 UI：搭建底栏/导航卡/按钮、镜头拖拽、性别与音效开关、二级页面关闭。
import Phaser from "phaser";
import { loadAudioSettings, playSfx } from "../audio";
import { NIGHT_COLOR } from "../logic";
import { NIGHT_PANEL_Y, NIGHT_STRIP_Y, SCREEN_H, SCREEN_W, STATUS_BAR_H, XIAN_FONT } from "./constants";
import { StoneText } from "./stoneText";
import type { BarButton, TapText } from "./types";
import type { TavernScene } from "./TavernScene";

export class UiMethods {
  // ===== 屏幕固定层（天空/地面/日月/UI）=====
  buildUi(this: TavernScene) {
    this.skyRect = this.add
.rectangle(0, 0, SCREEN_W, SCREEN_H, NIGHT_COLOR)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(-20);

    // 远景：三层水墨山、山门、漂云。固定在屏幕上，给窗口外留出纵深。
    const backdrop = this.add.graphics().setScrollFactor(0).setDepth(-18);
    backdrop.fillStyle(0x1a2a40, 0.5);
    for (const [x1, px, x2] of [
      [-100, 720, 160],
      [80, 780, 340],
      [260, 690, 520],
      [440, 750, 700],
      [600, 700, 860],
    ] as const) {
      backdrop.fillTriangle(x1, 1040, px, 690, x2, 1040);
    }
    backdrop.fillStyle(0x121d2a, 0.8);
    for (const [x1, px, x2] of [
      [-140, 880, 200],
      [120, 930, 430],
      [360, 860, 660],
      [560, 920, 860],
    ] as const) {
      backdrop.fillTriangle(x1, 1100, px, 850, x2, 1100);
    }
    // 远山山门
    backdrop.fillStyle(0x0d1620, 0.95);
    backdrop.fillRect(174, 900, 52, 10);
    backdrop.fillTriangle(160, 900, 240, 900, 200, 872);
    backdrop.fillRect(188, 910, 24, 16);
    backdrop.fillStyle(0xffd98a, 0.55);
    backdrop.fillRect(197, 914, 5, 8);
    for (const [x, y, w, a] of [
      [150, 300, 300, 0.035],
      [480, 420, 380, 0.03],
      [280, 540, 260, 0.025],
    ] as const) {
      const cloud = this.add
        .ellipse(x, y, w, 26, 0xdfe9f5, a)
        .setScrollFactor(0)
        .setDepth(-17);
      this.tweens.add({
        targets: cloud,
        x: x + 70,
        duration: Phaser.Math.Between(22000, 34000),
        yoyo: true,
        repeat: -1,
        ease: "Sine.easeInOut",
      });
    }

    this.sunMoon = this.add.circle(0, 0, 34, 0xffe8a0).setScrollFactor(0).setDepth(-15);
    this.moonHalo = this.add.circle(0, 0, 82, 0xffe8b0, 0.07).setScrollFactor(0).setDepth(-16);
    this.moonShadow = this.add.circle(0, 0, 30, NIGHT_COLOR).setScrollFactor(0).setDepth(-14);
    this.buildStars();
    this.buildWindows();
    this.buildWindowFrames();
    this.buildWindowLight();
    this.buildSceneGrade();
    // 营业镜头右缘的立柱/帘：遮住墙外的天空色条，同时像一道前景画框
    this.rightFrame = this.add.container(0, 0).setScrollFactor(0).setDepth(22).setVisible(false);
    this.rightFrame.add(this.add.rectangle(710, 640, 20, 1280, 0x1a120c, 1));
    this.rightFrame.add(this.add.rectangle(700, 640, 3, 1280, 0x8a2a22, 0.85));
    this.rightFrame.add(this.add.rectangle(704, 640, 1.5, 1280, 0xd9b45a, 0.35));
    this.businessNightTint = this.add
      .rectangle(0, 0, SCREEN_W, SCREEN_H, 0x0b1424, 0)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(27.5)
      .setVisible(false);
    this.closedBackdrop = this.add
      .image(360, 640, "ink-closed")
      .setDisplaySize(SCREEN_W, SCREEN_H)
      .setScrollFactor(0)
      .setDepth(0.2)
      .setVisible(false);
    this.closedFloorText = this.add
      .text(360, 690, "", {
        fontSize: "20px",
        color: "#e0c9a0",
        fontFamily: XIAN_FONT,
        backgroundColor: "rgba(13,10,8,0.9)",
        padding: { x: 14, y: 6 },
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(31)
      .setVisible(false);
    this.cultivationNote = this.add
      .text(360, 760, "店内仍在营业 · 掌柜与伙计留在店里", {
        fontSize: "18px",
        color: "#c8b8a0",
        fontFamily: XIAN_FONT,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(31)
      .setVisible(false);
    this.interiorPixelImage = this.add
      .image(-360, 124, "ink-cutaway")
      .setOrigin(0, 0)
      .setDisplaySize(790, 1026)
      .setDepth(6);

    // 顶部 HUD 悬浮条
    this.hudBar = this.add
      .rectangle(0, 0, SCREEN_W, STATUS_BAR_H, 0x000000, 0.82)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(30);
    this.hudBar.setVisible(true);
    this.hudLine = this.add
      .rectangle(0, STATUS_BAR_H - 2, SCREEN_W, 2, 0xd9b45a, 0.35)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(30.5);
    // 四块很淡的底，把资源 / 境界 / 排队 / 进度分组，不再像一排调试数字
    this.hudChips = this.add.graphics().setScrollFactor(0).setDepth(30.2);
    this.hudChips.fillStyle(0x0a0704, 0.42);
    this.hudChips.fillRoundedRect(12, 2, 362, 34, 8);
    this.hudChips.fillRoundedRect(542, 2, 166, 34, 8);
    this.hudChips.fillRoundedRect(12, 36, 254, 30, 7);
    this.hudChips.fillRoundedRect(270, 36, 434, 30, 7);
    this.hudChips.lineStyle(1, 0x8a6a3a, 0.28);
    this.hudChips.strokeRoundedRect(12, 2, 362, 34, 8);
    this.hudChips.strokeRoundedRect(542, 2, 166, 34, 8);
    this.hudChips.strokeRoundedRect(12, 36, 254, 30, 7);
    this.hudChips.strokeRoundedRect(270, 36, 434, 30, 7);

    this.coinsText = this.addStoneText(24, 6, "", "26px", "#ffe6a8", true);
    this.jadeText = this.addUiText(190, 6, "", "26px", "#9fd8ff");
    this.levelText = this.addUiText(400, 6, "", "18px", "#87ceeb");
    this.queueText = this.addUiText(24, 40, "", "24px", "#d8c8a8");
    // 状态栏最右：营业时钟的时辰
    this.clockText = this.addUiText(696, 9, "", "21px", "#ffd98a").setOrigin(1, 0);
    this.clockText.setStyle({ fontStyle: "bold" });
    this.goalText = this.addStoneText(440, 40, "", "25px", "#e0c060", true);
    this.sessionText = this.addStoneText(24, 70, "", "21px", "#a8b8c8");
    // 声望常驻在进度行右侧：称号 + 当前/下一级 + 细进度条
    this.reputationText = this.addUiText(696, 70, "", "20px", "#d9b45a").setOrigin(1, 0);
    this.reputationBarBg = this.add
      .rectangle(546, 95, 150, 4, 0x3a3a3a)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(30.6);
    this.reputationBar = this.add
      .rectangle(546, 95, 150, 4, 0xd9b45a)
      .setOrigin(0, 0)
      .setScale(0, 1)
      .setScrollFactor(0)
      .setDepth(30.7);
    this.chronicleText = this.addStoneText(24, 96, "", "17px", "#b8b0a0");
    this.weatherBadge = this.addUiText(24, 176, "", "17px", "#e0c9a0").setVisible(false);
    [this.jadeText, this.queueText].forEach((text) => text.setStyle({ fontStyle: "bold" }));
    this.levelText.setVisible(false);

    // 左下角最底部的版本号：压在所有层之上，标题页、营业、夜修都看得到
    this.add
      .text(8, SCREEN_H - 4, __APP_VERSION__, { fontSize: "12px", color: "#c8b8a0" })
      .setOrigin(0, 1)
      .setAlpha(0.45)
      .setScrollFactor(0)
      .setDepth(1000);

    loadAudioSettings();
    // 设置入口：状态栏右侧，三个视图都在
    this.settingsButton = this.addUiButton(630, 94, () => this.buildSettingsOverlay(), { x: 14, y: 4 }, 8, "18px");
    this.settingsButton.setText("设置");

    // 营业视图底部四格均分：开张/营业中/结算 · 伙计 · 加速 · 返回
    // 左右外边距与格间都留 32 设计 px，最外侧按钮不再贴画布边
    const gap = 32;
    const barW = (SCREEN_W - gap * 5) / 4;
    const slot = (i: number) => gap + barW / 2 + i * (barW + gap);
    this.businessOpenButton = this.addBarButton(
      slot(0),
      1186,
      barW,
      72,
      "开张",
      () => this.onBusinessAction(),
    );
    this.businessStaffButton = this.addBarButton(slot(1), 1186, barW, 72, "伙计", () => {
      this.staffNotice = "";
      this.buildStaffOverlay();
    });
    this.sessionSpeedupButton = this.addBarButton(slot(2), 1186, barW, 72, "加速", () =>
      this.requestSessionSpeedup(),
    );
    this.businessHomeButton = this.addBarButton(slot(3), 1186, barW, 72, "返回", () => this.enterHome());
    this.sessionSpeedupButton.rect.setFillStyle(0x3a2e4a);
    this.cultivationPageButton = this.addUiButton(170, 1186, () => this.buildCultivationOverlay(), { x: 30, y: 28 }, 6, "22px");
    this.cultivationPageButton.setBackgroundColor("#3a2e4a");
    this.cultivationPageButton.setText("修为");
    this.arrayPageButton = this.addUiButton(350, 1186, () => this.buildArrayOverlay(), { x: 20, y: 28 }, 6, "22px");
    this.arrayPageButton.setBackgroundColor("#2a3a4a");
    this.arrayPageButton.setText("聚灵阵");
    this.cultivationHomeButton = this.addUiButton(530, 1186, () => this.enterHome(), { x: 24, y: 28 }, 6, "22px");
    this.cultivationHomeButton.setBackgroundColor("#2a2418");
    this.cultivationHomeButton.setText("返回主界面");

    // 主界面：门面 + 【营业】【修炼】两张入口卡
    this.buildHomeView();

    // 主界面的副屏：顶部写日期/天气，下面一行管理入口；玩法、账簿、存档也可从设置进
    this.navPanel = this.add.container(0, 0).setScrollFactor(0).setDepth(30);
    this.navPanel.add(
      this.add
        .rectangle(0, NIGHT_PANEL_Y, SCREEN_W, SCREEN_H - NIGHT_PANEL_Y, 0x0d0a08, 0.97)
        .setOrigin(0, 0)
        .setStrokeStyle(2, 0x9a3a2a, 0.55),
    );
    this.navTitle = this.add
      .text(360, NIGHT_STRIP_Y, "", { fontSize: "21px", color: "#c8b8e0", fontFamily: XIAN_FONT })
      .setOrigin(0.5)
      .setLetterSpacing(3);
    this.navPanel.add(this.navTitle);
    // 七张管理卡均分在安全框内：原来 50+i*105、宽 90，最后一张右缘到 725，会出画布
    const navGap = 10;
    const navW = 84;
    const navLeft = (SCREEN_W - (navW * 7 + navGap * 6)) / 2;
    const col = (i: number) => navLeft + navW / 2 + i * (navW + navGap);
    const row = NIGHT_PANEL_Y + 130;
    this.addNavCard(col(0), row, "指派", () => this.buildAssignmentOverlay(), navW, 17);
    this.staffButton = this.addNavCard(col(1), row, "伙计", () => {
      this.staffNotice = "";
      this.buildStaffOverlay();
    }, navW, 17);
    this.upgradeButton = this.addNavCard(col(2), row, "营造 Lv1", () => this.buildBuildOverlay(), navW, 17);
    this.bankButton = this.addNavCard(col(3), row, "灵石商行", () => this.buildBankOverlay(), navW, 17);
    this.warehouseButton = this.addNavCard(col(4), row, "仓库", () => this.buildWarehouseOverlay(), navW, 17);
    this.addNavCard(col(5), row, "账簿", () => this.buildRecordOverlay(), navW, 17);
    this.addNavCard(col(6), row, "存档", () => this.openSaveDialog("export"), navW, 17);

    this.buildFloorTabs();
    this.buildBoothVisuals();
    this.positionUi(false);
  }

  addUiText(this: TavernScene, x: number, y: number, text: string, fontSize: string, color: string): Phaser.GameObjects.Text {
    const t = this.add.text(x, y, text, { fontSize, color }).setDepth(31).setScrollFactor(0);
    return t;
  }

  /** HUD 用的灵石文本：数字后跟灵石图标。 */
  addStoneText(this: TavernScene, x: number, y: number, text: string, fontSize: string, color: string, bold = false): StoneText {
    const style: Phaser.Types.GameObjects.Text.TextStyle = { fontSize, color };
    if (bold) style.fontStyle = "bold";
    return new StoneText(this, x, y, text, style).setDepth(31).setScrollFactor(0);
  }

  /** 给手写的文本按钮加一圈可点余量，避免只点中文字本身。 */
  expandHitArea(this: TavernScene, t: Phaser.GameObjects.Text, expand = 10) {
    // 已经 setInteractive 过的文本再传新的形状不会替换旧命中区，直接改 input.hitArea。
    if (t.input) {
      t.input.hitArea.setTo(-expand, -expand, t.width + expand * 2, t.height + expand * 2);
      t.input.cursor = "pointer";
      return;
    }
    t.setInteractive(
      new Phaser.Geom.Rectangle(-expand, -expand, t.width + expand * 2, t.height + expand * 2),
      Phaser.Geom.Rectangle.Contains,
    );
  }

  /** 子系统页左上角的返回箭头：热区比字形大，方便手指点。 */
  addOverlayClose(this: TavernScene, layer: Phaser.GameObjects.Container) {
    const arrow = this.add
      .text(40, 58, "←", { fontSize: "36px", color: "#ffe6a8", fontFamily: XIAN_FONT })
      .setInteractive({ useHandCursor: true });
    this.expandHitArea(arrow, 14);
    layer.add(arrow.on("pointerup", () => this.overlayOnClose?.()));
  }

  /** 定宽底栏按钮：外框固定、文字居中，四格刚好占满一屏。 */
  addBarButton(
    this: TavernScene,
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    onClick: () => void,
    fontSize = "20px",
  ): BarButton {
    const rect = this.add.rectangle(0, 0, w, h, 0x2a2418, 1).setStrokeStyle(2, 0x6a5a3a, 0.85);
    const text = this.add
      .text(0, 0, label, { fontSize, color: "#f5e6c8", fontFamily: XIAN_FONT, align: "center", lineSpacing: 2 })
      .setOrigin(0.5);
    const box = this.add.container(x, y, [rect, text]).setDepth(31).setScrollFactor(0);
    // 容器自己吃点击：孩子的位置会随容器变换，直接用显式命中区最稳
    // 用 pointerup 不用 pointerdown：按下就开面板时，同一指针松开会被新面板的关闭控件吃掉
    box
      .setInteractive(new Phaser.Geom.Rectangle(-w / 2, -h / 2, w, h), Phaser.Geom.Rectangle.Contains)
      .on("pointerup", () => {
        playSfx("click");
        onClick();
      });
    return { box, label: text, rect };
  }

  addUiButton(
    this: TavernScene,
    x: number,
    y: number,
    onClick: () => void,
    padding: { x: number; y: number } = { x: 10, y: 8 },
    expand = 6,
    fontSize = "15px",
  ): TapText {
    let sx = 0;
    let sy = 0;
    const t = this.add
      .text(x, y, "", {
        fontSize,
        color: "#f5e6c8",
        backgroundColor: "#2e2119",
        padding,
      })
      .setDepth(31)
      .setScrollFactor(0) as TapText;
    // 关键：创建时文字还是空的，必须在每次 setText 后重算可点区域；
    // 否则视觉背景很大、实际只能点中最初那几个像素。
    const syncHit = () => {
      if (!t.input) return;
      t.input.hitArea.setTo(-expand, -expand, t.width + expand * 2, t.height + expand * 2);
    };
    t.setInteractive(new Phaser.Geom.Rectangle(-expand, -expand, 1, 1), Phaser.Geom.Rectangle.Contains);
    if (t.input) t.input.cursor = "pointer";
    const setText = t.setText.bind(t);
    t.setText = ((value: string | string[]) => {
      setText(value);
      syncHit();
      return t;
    }) as typeof t.setText;
    const setVisible = t.setVisible.bind(t);
    t.setVisible = ((visible: boolean) => {
      setVisible(visible);
      if (t.input) t.input.enabled = visible;
      return t;
    }) as typeof t.setVisible;
    t.on("pointerdown", (p: Phaser.Input.Pointer) => {
      sx = p.x;
      sy = p.y;
    }).on("pointerup", (p: Phaser.Input.Pointer) => {
      if (Math.hypot(p.x - sx, p.y - sy) < 12) {
        playSfx("click");
        t.onTap();
      }
    });
    t.onTap = onClick;
    syncHit();
    return t;
  }

  /** 副屏的事务卡：整卡可点，字号比旧文字按钮大，避免手机上挤成一列小字。 */
  addNavCard(
    this: TavernScene,
    x: number,
    y: number,
    label: string,
    onClick: () => void,
    width = 130,
    fontSize = 21,
  ): TapText {
    const tap = () => {
      playSfx("click");
      onClick();
    };
    // 卡片不进 navPanel：容器 + scrollFactor(0) 会让命中区按世界坐标偏移。
    const card = this.add
      .rectangle(x, y, width, 64, 0x14100c, 0.97)
      .setStrokeStyle(2, 0x9a3a2a, 0.75)
      .setScrollFactor(0)
      .setDepth(31)
      .setInteractive({ useHandCursor: true })
      .on("pointerup", tap);
    const title = this.add
      .text(x, y, label, {
        fontSize: `${fontSize}px`,
        color: "#f5e6c8",
        fontFamily: XIAN_FONT,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(32)
      .setInteractive({ useHandCursor: true })
      .on("pointerup", tap) as TapText;
    title.onTap = onClick;
    this.navCardObjects.push(card, title);
    return title;
  }

  setNavCardsVisible(this: TavernScene, visible: boolean) {
    for (const obj of this.navCardObjects) {
      obj.setVisible(visible);
      if (obj.input) obj.input.enabled = visible;
    }
  }

  setClosedNavVisible(this: TavernScene, visible: boolean) {
    this.navPanel.setVisible(visible);
    this.setNavCardsVisible(visible);
    for (const button of [
      this.staffButton,
      this.bankButton,
      this.upgradeButton,
    ]) {
      button?.setVisible(visible);
    }
  }

  /** 切换营业 / 主界面 / 修炼视角时重排场景；按钮与背景的显隐每帧由 refreshHud 决定，这里不设。 */
  positionUi(this: TavernScene, isOpen: boolean) {
    this.relayoutTables();
    this.setFloorTabsVisible(isOpen);
    this.applyFloorLook();

    // 掌柜与伙计的显隐按各自所在楼层，统一在 refreshBoothVisibility 里处理
    this.refreshBoothVisibility();
    this.windowViews.forEach((w) => w.setVisible(isOpen));
  }

  /** 营业视角：玩家可水平拖拽镜头，从厨房左缘一直拖到空地尽头。 */
  bindCameraDrag(this: TavernScene) {
    const cam = this.cameras.main;
    let startX = 0;
    let startScroll = 0;
    let active = false;

    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => {
      if (this.view !== "business" || this.transitioning || this.settling) return;
      startX = p.x;
      startScroll = cam.scrollX;
      active = true;
    });
    this.input.on("pointermove", (p: Phaser.Input.Pointer) => {
      if (!active || !p.isDown) return;
      const dx = p.x - startX;
      if (Math.abs(dx) < 8) return;
      // 右侧要能一直拉到队尾：12 个排队位最远到 x≈1190
      cam.scrollX = Phaser.Math.Clamp(startScroll - dx, -360, 900);
    });
    this.input.on("pointerup", () => {
      active = false;
    });
  }

  setGender(this: TavernScene, gender: "male" | "female") {
    this.playerGender = gender;
    this.playerChar.setBodyColor(gender === "male" ? 0x4a7ab8 : 0xc86a9e);
    this.playerChar.setHairColor(gender === "male" ? 0x2b2b2b : 0x4a2b1a);
    this.playerChar.setLongHair(gender === "female");
  }

  destroyOverlay(this: TavernScene) {
    this.dismissConfirm();
    this.assignmentOverlayLayer = undefined;
    this.overlay?.destroy(true);
    this.overlay = null;
    this.overlayOnClose = undefined;
  }

  /** ESC 只关最上面的一层：按现有状态字段判断，复用各层自己的关闭动作。 */
  bindEscapeKey(this: TavernScene) {
    this.input.keyboard?.on("keydown-ESC", (event: KeyboardEvent) => {
      if (event.repeat) return;
      if (document.getElementById("save-dialog")) {
        this.closeSaveDialog();
        return;
      }
      if (this.debugClose) {
        this.debugClose();
        return;
      }
      // shortcut: confirmLayer 是单槽，弹窗不能叠弹窗；要支持多层模态时再引入页面栈
      if (this.confirmLayer) {
        this.dismissConfirm();
        return;
      }
      if (this.arraySeatPick) {
        this.arraySeatPick = null;
        this.refreshArrayOverlay();
        return;
      }
      if (this.focusing) {
        this.returnFromFocus();
        return;
      }
      if (this.settling) {
        this.stopCelebration();
        this.enterHome();
        return;
      }
      if (this.view === "menu") {
        playSfx("click");
        this.enterBusinessView();
        return;
      }
      this.overlayOnClose?.();
    });
  }

  /**
   * 打开一个子系统页面：清掉旧页，铺黑底、写标题、左上角放返回箭头。
   * 子系统页面**不暂停**营业——倒计时与店内模拟照常推进。
   */
  openSubsystemPage(this: TavernScene, title: string, onClose?: () => void): Phaser.GameObjects.Container {
    this.destroyOverlay();
    const cam = this.cameras.main;
    const layer = this.add.container(cam.scrollX, cam.scrollY).setDepth(100);
    layer.add(this.add.rectangle(0, 0, SCREEN_W, SCREEN_H, 0x000000, 0.97).setOrigin(0, 0).setInteractive());
    layer.add(this.add.text(110, 58, title, { fontSize: "36px", color: "#ffe6a8", fontFamily: XIAN_FONT }));
    this.overlayOnClose = onClose ?? (() => this.destroyOverlay());
    this.addOverlayClose(layer);
    this.overlay = layer;
    return layer;
  }
}
