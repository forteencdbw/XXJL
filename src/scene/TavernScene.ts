// 主场景：字段（全部场景状态）、create/update 入口；方法按功能拆在 scene/ 其他文件。
import Phaser from "phaser";
import { createBooth } from "../booth";
import { createShopkeeper, DISHES, EMPTY_META, getDailyWeather, localDateKey, STARTING_COINS, STARTING_JADE, startingStock } from "../logic";
import type { Employee, GatherAssignment, IngredientStock, MenuPortion, MetaStats, RevenueEstimate, WeatherDef } from "../logic";
import { newTaskState } from "../tasks";
import type { TaskState } from "../tasks";
import { Character } from "./Character";
import { AUTOSAVE_MS, CAMERA_CLOSED_X, SCREEN_H, USE_VECTOR_TITLE } from "./constants";
import type { BarButton, Booth, BoothVisual, QueuedPatron, RegularGuest, SceneView, ScriptedEvent, ScriptedSpecial, SessionPhase, StaffRuntime, TapText } from "./types";
import { TextureMethods } from "./textures";
import { TitleMethods } from "./title";
import { HomeMethods } from "./home";
import { SaveMethods } from "./save";
import { WorldMethods } from "./world";
import { UiMethods } from "./ui";
import { FloorMethods } from "./floors";
import { HudMethods } from "./hud";
import { SessionMethods } from "./session";
import { ProductionMethods } from "./production";
import { StaffMethods } from "./staff";
import { PatronMethods } from "./patrons";
import { RuleMethods } from "./rules";
import { FxMethods } from "./fx";
import { AmbientMethods } from "./ambient";
import { FocusMethods } from "./focus";
import { MenuOverlayMethods } from "./overlays/menu";
import { BuildOverlayMethods } from "./overlays/build";
import { StaffOverlayMethods } from "./overlays/staff";
import { CultivationOverlayMethods } from "./overlays/cultivation";
import { AssignmentOverlayMethods } from "./overlays/assignment";
import { CultivationMethods } from "./cultivation";
import { AssignmentMethods } from "./assignment";
import { SettingsOverlayMethods } from "./overlays/settings";
import { BankOverlayMethods } from "./overlays/bank";
import { SettlementOverlayMethods } from "./overlays/settlement";
import { InfoOverlayMethods } from "./overlays/info";
import { GatheringOverlayMethods } from "./overlays/gathering";
import { WarehouseOverlayMethods } from "./overlays/warehouse";
import { ArrayOverlayMethods } from "./overlays/array";
import { TaskMethods } from "./tasks";
import { ArrayMethods } from "./array";
import type { ArrayState } from "../array";
import type { StoneText } from "./stoneText";

export class TavernScene extends Phaser.Scene {
  coins = STARTING_COINS;
  /** 看广告攒的仙玉：压缩时间用，飞升保留。 */
  jade = STARTING_JADE;
  /** 广告播放中，防止重复点。 */
  adBusy = false;
  /** 待确认的加速操作："session" 或 "gather:<spotId>"；超时自动失效。 */
  speedupConfirm: string | null = null;
  speedupConfirmAt = 0;
  /** 食材库存：按食材 id 分别计数。 */
  inventory: IngredientStock = startingStock();
  /** 采集点 id → 当前占用（员工、食材、现实时间开始时刻）。 */
  gathering: Record<string, GatherAssignment> = {};
  /** 主线任务：当前任务、目标进度、已完成清单。 */
  taskState: TaskState = newTaskState();
  /** 同一条任务的完成提示只飘一次。 */
  taskToastFor: string | null = null;
  /** 采集页里每个点当前选中的食材（重建页面时保留）。 */
  gatheringSelection: Record<string, string> = {};
  /** 采集页正在看的采集点详情；null 是列表页。 */
  gatheringSpot: string | null = null;
  /** 详情页里点中的伙计；不在空闲名单里时默认选机缘最高的。 */
  gatheringPick: number | null = null;
  /** 当前打开的采集页；用于冷却结束时原地刷新。 */
  gatheringOverlayLayer?: Phaser.GameObjects.Container;
  level = 1;
  /** 0=只有一楼，1=已起二楼，2=已起三楼。 */
  floorsBuilt = 0;
  activeFloor = 0;
  interiorPixelImage!: Phaser.GameObjects.Image;
  /** 未建成楼层的压暗块与「未起」说明（ADR-0027）。 */
  floorLocks: { bg: Phaser.GameObjects.Rectangle; label: StoneText }[] = [];
  stoveLevel = 0;
  signLevel = 0;
  booths: Booth[] = [];
  queue: QueuedPatron[] = [];
  /** 掌柜：玩家在店里的化身，被指派到营业后按分工干活，不能辞退、不领工资。 */
  shopkeeper: Employee = createShopkeeper();
  /** 雇来的伙计（不含掌柜）。 */
  employees: Employee[] = [];
  candidates: Employee[] = [];
  candidatesDay = 0;
  /** 招聘保底计数：连续多少批没出天灵根。 */
  recruitPity = 0;
  /** 招聘页头像的遮罩，重画时销毁。 */
  staffMasks: Phaser.GameObjects.Graphics[] = [];
  nextStaffId = 1;
  staffRt = new Map<number, StaffRuntime>();
  /** 第一次点「辞退」只变成「确认辞退」，防误触。 */
  pendingFireId: number | null = null;
  chronicleLines: string[] = [];
  /** 丹药库存与受掌柜指点的伙计（修炼，见 scene/cultivation.ts）。 */
  pills: Record<string, number> = {};
  mentee: number | null = null;
  /** 修为页：正在看谁的详情（null = 列表）；上次结算修为的时刻。 */
  cultivationFocus: number | null = null;
  /** 聚灵阵：持有的独立形状件与摆放状态；落下即生效并进存档，无草稿态。 */
  arrayState: ArrayState = { pieces: [] };
  /** 聚灵阵页局部刷新用的容器，以及当前拖起/选中、正在指派人的件。 */
  arrayLayer?: Phaser.GameObjects.Container;
  arrayDynamic?: Phaser.GameObjects.Container;
  arrayDragId: string | null = null;
  arrayDragMoved = false;
  arrayRefreshPending = false;
  /** 旧版本存档被拒时给一次明确提示（v9 / LS8. 起）。 */
  oldSaveRejected = false;
  arraySelectedId: string | null = null;
  arraySeatPick: string | null = null;
  cultTickAt = 0;
  cultivationOverlayLayer: Phaser.GameObjects.Container | null = null;
  /** 修为详情页里护法与护脉丹的待选项（发起闭关前）。 */
  cultGuardians: number[] = [];
  cultMeridianPills = 0;
  /** 通用确认弹窗与【指派】页。 */
  confirmLayer: Phaser.GameObjects.Container | null = null;
  assignmentOverlayLayer?: Phaser.GameObjects.Container;
  /** 修仙界对本店的长期印象：每局按收益折算，只影响稀客出现率与客单价（ADR-0026）。 */
  reputation = 0;
  repGainedToday = 0;
  meta: MetaStats = { ...EMPTY_META };
  /** 吃过满意一餐的熟客，隔日还会回来点同一道菜。 */
  regulars: RegularGuest[] = [];
  regularsToday = new Set<string>();
  /** 今天还没见到常客时，保证至少来一位，避免关系层在短局里完全隐身。 */
  regularDueToday = false;

  /** 当前画面：主界面 / 选菜单 / 营业 / 修炼。 */
  view: SceneView = "home";
  /** 本局状态：未开业 / 倒计时中 / 已打烊待结算。营业与画面独立，切走也会继续跑。 */
  session: SessionPhase = "idle";
  /** 时间倍速（Debug 用）：场景时钟、计时器与补间一起加快。 */
  timeSpeed = 1;
  lastRawTime = 0;
  /** 场景时钟相对现实时间的偏移，只由 Debug 倍速产生。 */
  speedOffsetMs = 0;
  /** Debug：覆盖现实时刻（分钟），用于验证白天/夜晚画面；null = 用本机时间。 */
  debugClockMinutes: number | null = null;
  selectedDishIds = new Set<string>();
  /** 开张页里每道菜的份数（只影响收益与时长，不影响表演）。 */
  menuPortions = new Map<string, number>();
  /** 本局开张时锁定的菜单份数，结算单展示用。 */
  menuAtOpen: MenuPortion[] = [];
  /** 本局开张时锁定的预计收益；到打烊按它入账。 */
  sessionEstimate: RevenueEstimate | null = null;
  dishCursor = 0;
  /** 开张的现实时间戳与打烊时刻；营业按墙钟走，关页也继续（ADR-0026）。 */
  sessionStartedAt = 0;
  sessionEndsAt = 0;
  sessionDurationMs = 0;
  /** 表演客流：时长 × 客流密度 + 声望等级。 */
  patronsTotal = 0;
  /** 已经出场的表演食客数。 */
  patronsSpawned = 0;
  sessionServed = 0;
  firstGuestShown = false;
  /** 本局锁定的收益；打烊时才加到灵石上。 */
  sessionRevenue = 0;
  /** 收益与声望是否已入账（离线到点时在读档里补记）。 */
  sessionCredited = false;
  day = 1;
  ascensions = 0;
  suppressSave = false;
  /** 读档恢复了一局被打断的营业，建完 UI 后提示一次。 */
  interruptedSession = false;
  /** 本机日期与当日天气：跨天时在开店前刷新。 */
  todayKey = localDateKey();
  weather: WeatherDef = getDailyWeather(localDateKey());
  lastGiftDate?: string;
  giftStreak = 0;
  lastGift: { streak: number; coins: number; ingredients: number } | null = null;

  // 视觉对象
  skyRect!: Phaser.GameObjects.Rectangle;
  sunMoon!: Phaser.GameObjects.Arc;
  moonShadow!: Phaser.GameObjects.Arc;
  moonHalo!: Phaser.GameObjects.Arc;
  stars: Phaser.GameObjects.Arc[] = [];
  interiorGfx!: Phaser.GameObjects.Graphics;

  playerChar!: Character;
  playerLabel!: Phaser.GameObjects.Text;
  interiorSign?: Phaser.GameObjects.Text;
  hudBar!: Phaser.GameObjects.Rectangle;
  hudLine!: Phaser.GameObjects.Rectangle;
  hudChips!: Phaser.GameObjects.Graphics;
  rightFrame!: Phaser.GameObjects.Container;
  /** 营业视图的现实夜色压暗层；主界面与修炼用天色本身表达昼夜。 */
  businessNightTint!: Phaser.GameObjects.Rectangle;
  closedBackdrop!: Phaser.GameObjects.Image;
  closedFloorText!: Phaser.GameObjects.Text;
  /** 修炼视图里营业仍在后台跑时的说明。 */
  cultivationNote!: Phaser.GameObjects.Text;
  playerGender: "male" | "female" = "male";

  coinsText!: StoneText;
  jadeText!: Phaser.GameObjects.Text;
  levelText!: Phaser.GameObjects.Text;
  goalText!: StoneText;
  queueText!: Phaser.GameObjects.Text;
  sessionText!: StoneText;
  reputationText!: Phaser.GameObjects.Text;
  reputationBarBg!: Phaser.GameObjects.Rectangle;
  reputationBar!: Phaser.GameObjects.Rectangle;
  chronicleText!: StoneText;
  weatherBadge!: Phaser.GameObjects.Text;
  clockText!: Phaser.GameObjects.Text;
  boothVisuals: BoothVisual[] = [];

  /** 当天每位客人 / 每个随机事件的触发时刻（相对开张的现实毫秒，升序）。 */
  arrivalTimes: number[] = [];
  eventTimes: number[] = [];
  /** 开张时预生成的随机事件：时刻、事件与涉及的食材（ADR-0026）。 */
  eventScript: ScriptedEvent[] = [];
  eventsThisSession = 0;
  /** 开张时预生成的特殊客人。 */
  specialScript: ScriptedSpecial[] = [];
  specialsThisSession = 0;
  /** HUD 上显示的灵石数，收益到账时从这里滚动到真实值。 */
  displayedCoins = STARTING_COINS;
  lastWages: { name: string; stars: number; wage: number }[] = [];
  /** 本局随机事件结算后的明细，结算单逐条列出。 */
  lastScriptLines: string[] = [];
  /** 本局随机事件对灵石的净增减，结算单的大数字要算进去。 */
  lastScriptCoins = 0;
  /** 特殊客人的结算明细与灵石净增减。 */
  lastSpecialLines: string[] = [];
  lastSpecialCoins = 0;
  lastLoanDues: { name: string; due: number }[] = [];
  lastRent = 0;
  activeLoans: { name: string; remaining: number; periodsLeft: number }[] = [];
  borrowedIds = new Set<string>();
  negativeStreak = 0;
  settingsButton!: TapText;
  staffButton!: TapText;
  navPanel!: Phaser.GameObjects.Container;
  navTitle!: Phaser.GameObjects.Text;
  navCardObjects: (Phaser.GameObjects.Text | Phaser.GameObjects.Rectangle)[] = [];
  bankButton!: TapText;
  warehouseButton!: TapText;
  upgradeButton!: TapText;
  /** 营业视图底部四格：开张/营业中/结算 · 伙计 · 加速 · 返回。 */
  businessOpenButton!: BarButton;
  businessStaffButton!: BarButton;
  businessHomeButton!: BarButton;
  sessionSpeedupButton!: BarButton;
  /** 修炼视图底部：只读修为页、聚灵阵与回主界面。 */
  cultivationPageButton!: TapText;
  arrayPageButton!: TapText;
  cultivationHomeButton!: TapText;
  /** 主界面的门面与三张入口卡。 */
  homeFacade?: Phaser.GameObjects.Container;
  /** 小木牌上的金钉（不属于容器，单独跟随显隐）。 */
  homeDecor: Phaser.GameObjects.Graphics[] = [];
  homeOpenCard!: Phaser.GameObjects.Rectangle;
  homeOpenTitle!: Phaser.GameObjects.Text;
  homeOpenSub!: Phaser.GameObjects.Text;
  homeCultivationCard!: Phaser.GameObjects.Rectangle;
  homeCultivationTitle!: Phaser.GameObjects.Text;
  homeCultivationSub!: Phaser.GameObjects.Text;
  homeGatherCard!: Phaser.GameObjects.Rectangle;
  homeGatherTitle!: Phaser.GameObjects.Text;
  homeGatherSub!: Phaser.GameObjects.Text;
  /** 主界面右上角的任务小条。 */
  taskTracker?: Phaser.GameObjects.Text;
  taskTrackerBg?: Phaser.GameObjects.Rectangle;
  lastAutosaveAt = 0;

  overlay: Phaser.GameObjects.Container | null = null;
  /** 当前子系统页返回箭头与 ESC 共用的关闭动作；destroyOverlay 时清空。 */
  overlayOnClose?: () => void;
  /** DEV 调试面板的关闭钩子，ESC 分发器优先检查。 */
  debugClose?: () => void;
  /** 结算面板显示中：产线已停，但视图仍停在营业视角，等玩家点「打烊」再过渡。 */
  settling = false;
  /** 视图过渡中，防止重复触发。 */
  transitioning = false;
  focusTimer?: Phaser.Time.TimerEvent;
  /** 两桌同时用膳时的碰杯节流，保证不靠 5.6 秒随机闲聊也能看到。 */
  lastClinkAt = 0;
  /** 庆祝跳跃前的基准 Y，结束时按人还原（三层同屏后不能再统一回到一楼）。 */
  celebrationBaseY = new Map<Character, number>();
  focusChar?: Character;
  focusCaption?: Phaser.GameObjects.Text;
  focusOverlay?: Phaser.GameObjects.Rectangle;
  focusPanel?: Phaser.GameObjects.Graphics;
  focusPortrait?: Character;
  focusProp?: Phaser.GameObjects.Container;
  focusTable?: Phaser.GameObjects.Graphics;
  focusName?: Phaser.GameObjects.Text;
  focusRole?: Phaser.GameObjects.Text;
  eventToast?: Phaser.GameObjects.Text | StoneText;
  hintToast?: Phaser.GameObjects.Text | StoneText;
  focusing = false;
  celebrating = false;
  celebrationTimer?: Phaser.Time.TimerEvent;
  sparkles: Phaser.GameObjects.Arc[] = [];
  fireflyCount = 0;
  lastHintAt = -9999;
  staffNotice = "";
  staffNoticeGood = true;

  constructor() {
    super("tavern");
  }

  create() {
    // 场景时钟：只在 Debug 倍速时偏离现实时间；营业时间不会被任何页面暂停。
    const clock = this.time;
    this.events.off(Phaser.Scenes.Events.UPDATE, clock.update, clock);
    this.events.on(Phaser.Scenes.Events.UPDATE, (t: number, d: number) => {
      const dt = t - this.lastRawTime;
      this.speedOffsetMs -= dt * (this.timeSpeed - 1);
      this.lastRawTime = t;
      clock.update(t - this.speedOffsetMs, d * this.timeSpeed);
    });
    const hadSave = this.loadSave();
    this.ensureGlowTexture();
    this.ensureStoneTexture();
    this.ensurePaperTextures();
    this.ensureDishTexture();
    this.ensureInkTitleTexture();
    this.ensureHubTexture();
    this.ensureHubCloudTexture();
    this.ensureClosedInkTexture();
    this.ensureCutawayTexture();
    this.booths = this.desiredFloors().map((floor) => createBooth(floor));
    if (this.selectedDishIds.size === 0) {
      this.selectedDishIds = new Set(DISHES.filter((d) => d.unlockLevel <= this.level).map((d) => d.id));
    }

    this.buildWorld();
    this.rebuildStaffChars();
    this.buildUi();

    this.cameras.main.centerOn(CAMERA_CLOSED_X, SCREEN_H / 2);
    this.setGender(this.playerGender);
    this.refreshPlayerAura();
    this.bindCameraDrag();
    this.bindEscapeKey();
    this.view = "home";
    // 读档恢复到"已打烊"的一局时不要覆盖成 idle（create 里 session 默认就是 idle）
    this.positionUi(false);
    this.refreshHud();
    if (this.oldSaveRejected) this.showEventToast("旧版本存档已作废，已重新开局", false);
    if (this.interruptedSession) {
      this.interruptedSession = false;
      this.showEventToast(
        this.session === "running" ? "营业仍在继续，按现实时间走" : "上次的营业已结束，进店结算",
        true,
      );
    }
    // 离线修为补算到这里 UI 已建好；离开久了会弹「修行所得」盖住上面那条提示
    this.showAwaySummary();
    this.time.addEvent({ delay: 700, loop: true, callback: () => this.emitCookingSteam() });
    this.time.addEvent({ delay: 1100, loop: true, callback: () => this.emitFirefly() });
    this.time.addEvent({ delay: 5600, loop: true, callback: () => this.ambientBark() });
    this.time.addEvent({ delay: 700, loop: true, callback: () => this.emitWeather() });
    this.time.addEvent({ delay: 900, loop: true, callback: () => this.emitInteriorMote() });
    this.time.addEvent({ delay: 2600, loop: true, callback: () => this.idleTwitch() });
    this.time.addEvent({ delay: 420, loop: true, callback: () => this.emitNightQi() });
    this.events.on("focus-character", (char: Character) => this.focusOnCharacter(char));
    // shortcut: 用 localStorage 存档；接入微信小游戏时换成 wx.setStorageSync / wx.getStorageSync
    addEventListener("beforeunload", () => this.save());
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) this.save();
    });
    if (!hadSave) {
      // 新档要等选定掌柜性别才落盘，否则中途关页面会存下默认性别并就此锁定
      this.suppressSave = true;
      if (USE_VECTOR_TITLE) this.showTitleScreen();
      else this.showInkPixelTitle();
    }

    // Debug 面板只在开发环境引入，生产构建会被整块剔除
    if (import.meta.env.DEV) {
      (window as unknown as { __tavern?: TavernScene }).__tavern = this;
      void import("../debug").then(({ setupDebug }) =>
        setupDebug(this, {
          addCoins: (n) => {
            this.coins += n;
            this.refreshHud();
          },
          addJade: (n) => {
            this.jade += n;
            this.refreshHud();
          },
          skipDay: () => {
            if (this.session !== "running") return this.showHint("只有营业中才能跳到打烊");
            // 把结束时刻拨到此刻：下一次 tick 按满额结算
            this.sessionEndsAt = Date.now();
          },
          toggleClock: () => {
            this.debugClockMinutes = this.debugClockMinutes === null ? 23 * 60 : this.debugClockMinutes === 23 * 60 ? 12 * 60 : null;
            this.showHint(
              this.debugClockMinutes === null
                ? "现实时钟：恢复本机时间"
                : `现实时钟：锁定 ${this.debugClockMinutes === 12 * 60 ? "正午" : "子夜"}`,
            );
            this.updateSky(this.time.now);
            this.refreshHud();
          },
          toggleSpeed: () => {
            this.timeSpeed = this.timeSpeed === 1 ? 10 : 1;
            this.tweens.timeScale = this.timeSpeed;
            this.showHint(`时间倍速 ×${this.timeSpeed}`);
            return this.timeSpeed;
          },
          speed: () => this.timeSpeed,
          skipCultivation: (hours) => {
            const ms = hours * 3_600_000;
            for (const e of this.workforce()) {
              const c = e.cult;
              c.settledAt -= ms;
              if (c.seclusion) c.seclusion.endsAt -= ms;
              if (c.injury) c.injury.until -= ms;
            }
            this.tickCultivation(true);
            this.save();
            this.showHint(`修炼中的人 +${hours} 小时`);
          },
        }),
      );
    }
  }

  /** 窗户（随时间变色），单独保存以便 updateSky 调整。 */
  windowViews: Phaser.GameObjects.Rectangle[] = [];


  update() {
    // 场景时钟（Debug 倍速会加快），不用 update 传进来的现实时间
    const time = this.time.now;
    // 覆盖层始终对齐相机可见区域，避免营业↔打烊镜头平移时错位
    if (this.overlay) this.overlay.setPosition(this.cameras.main.scrollX, this.cameras.main.scrollY);

    this.refreshTodayWeather();
    // 采集冷却走现实时间，与营业、页面都无关
    this.tickGathering();
    // 修为同样走墙钟：每秒结算，闭关到期出关
    this.tickCultivation();
    // 状态类任务（等级/楼层/声望）每帧补账
    this.syncActiveTask();
    // 营业是后台进程：不管玩家在看主界面、修炼还是子系统页，都照常推进
    if (this.session === "running") this.tickRunningSession(time);

    this.updateSky(time);
    this.renderProgress(time);
    this.refreshHud();

    if (time - this.lastAutosaveAt >= AUTOSAVE_MS) {
      this.lastAutosaveAt = time;
      this.save();
    }
  }


  coinRollTween: Phaser.Tweens.Tween | null = null;
}

// 方法按功能分散在各文件（见 src/ARCHITECTURE.md），这里合并进 TavernScene 的类型与原型。
export interface TavernScene extends TextureMethods, TitleMethods, HomeMethods, SaveMethods, WorldMethods, UiMethods, FloorMethods, HudMethods, SessionMethods, ProductionMethods, StaffMethods, PatronMethods, RuleMethods, FxMethods, AmbientMethods, FocusMethods, MenuOverlayMethods, BuildOverlayMethods, StaffOverlayMethods, CultivationOverlayMethods, AssignmentOverlayMethods, SettingsOverlayMethods, BankOverlayMethods, SettlementOverlayMethods, InfoOverlayMethods, GatheringOverlayMethods, WarehouseOverlayMethods, TaskMethods, CultivationMethods, AssignmentMethods, ArrayMethods, ArrayOverlayMethods {}
for (const mixin of [TextureMethods, TitleMethods, HomeMethods, SaveMethods, WorldMethods, UiMethods, FloorMethods, HudMethods, SessionMethods, ProductionMethods, StaffMethods, PatronMethods, RuleMethods, FxMethods, AmbientMethods, FocusMethods, MenuOverlayMethods, BuildOverlayMethods, StaffOverlayMethods, CultivationOverlayMethods, AssignmentOverlayMethods, SettingsOverlayMethods, BankOverlayMethods, SettlementOverlayMethods, InfoOverlayMethods, GatheringOverlayMethods, WarehouseOverlayMethods, TaskMethods, CultivationMethods, AssignmentMethods, ArrayMethods, ArrayOverlayMethods]) {
  for (const name of Object.getOwnPropertyNames(mixin.prototype)) {
    if (name === "constructor") continue;
    // 两个文件定义了同名方法会互相覆盖，启动时直接报错
    if (Object.prototype.hasOwnProperty.call(TavernScene.prototype, name)) throw new Error(`TavernScene 方法重名：${name}`);
    Object.defineProperty(TavernScene.prototype, name, Object.getOwnPropertyDescriptor(mixin.prototype, name)!);
  }
}
