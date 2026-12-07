// 场景布局与玩法别名常量；玩法数值本身在 config.ts。
import { GAME } from "../config";

// 玩法数值都在 config.ts，这里只取别名
export const QUEUE_PATIENCE_MS = GAME.session.queuePatienceMs;
export const DINING_MS = GAME.session.diningMs;
/** 顾客进场动画整体放慢，体现悠闲。 */
export const ENTRANCE_SLOW = GAME.patronMove.entranceSlow;
export const CHRONICLE_MAX_LINES = 1;
export const SAVE_KEY = "tavern_save_v2";
export const AUTOSAVE_MS = 2000;
/** 随机事件上限；实际次数按当天客人数缩放（约每 5 位 1 次）。 */
export const MAX_EVENTS_PER_SESSION = GAME.events.maxPerSession;

export const COOK_TAVERN_SHRINK_PER_LEVEL_MS = GAME.timing.cookShrinkPerLevelMs;
export const COOK_FLOOR_MS = GAME.timing.cookFloorMs;

export const COLOR_PLAYER = 0xffa94d;
export const COLOR_STAFF = 0x4da6ff;

// ===== 视觉/布局 =====
export const SCREEN_W = 720;
export const SCREEN_H = 1280;
/** 界面分区（见 GLOSSARY）：状态栏 / 主屏 / 副屏。 */
export const STATUS_BAR_H = 124;
export const XIAN_FONT = '"KaiTi","STKaiti","Kaiti SC","Noto Serif SC",serif';
/** 旧的平滑标题页保留作回退；当前用 ink-title 像素底。 */
export const USE_VECTOR_TITLE = false;
export const CARD_W = 600;

/** 聚灵阵页里 12 个聚灵位的椭圆环坐标；只是表现，位点图与五行在 config.ts。 */
export const ARRAY_SITE_POS: Record<string, { x: number; y: number }> = Object.fromEntries(
  GAME.array.sites.map((s, i) => {
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / GAME.array.sites.length;
    return [s.id, { x: 360 + 250 * Math.cos(angle), y: 470 + 220 * Math.sin(angle) }];
  }),
);

export const CAMERA_OPEN_X = 60;
export const CAMERA_CLOSED_X = -2000;
/** 夜修时副屏的上沿，以及顶部那一条（距天明 / 开始营业）的中线。 */
export const NIGHT_PANEL_Y = 1080;
export const NIGHT_STRIP_Y = NIGHT_PANEL_Y + 40;
/** 夜修时掌柜在法坛正中打坐的位置（角色锚点，脚底再往下约 54px）。 */
export const NIGHT_SEAT = { x: CAMERA_CLOSED_X, y: 806 };
/** 伙计在掌柜身后的座位：相对掌柜的偏移，前排四个、后排三个。 */
export const NIGHT_STAFF_SEATS = [
  { dx: -110, dy: -58 },
  { dx: 110, dy: -58 },
  { dx: -230, dy: -58 },
  { dx: 230, dy: -58 },
  { dx: -170, dy: -110 },
  { dx: 170, dy: -110 },
  { dx: 0, dy: -110 },
];

/** 单屏三层剖面：每层的「地面线」世界 Y（1F / 2F / 3F）。 */
export const FLOOR_BASE_Y = [1090, 760, 430];
export const floorBaseY = (floor: number) => FLOOR_BASE_Y[Math.max(0, Math.min(2, floor))];
/** 两侧楼梯的横向位置：角色走到这里换层。 */
export const STAIR_X = { left: -280, right: 280 };
export const FLOOR_Y = FLOOR_BASE_Y[0];
export const ACTOR_Y = FLOOR_Y - 34;
export const TABLE_X_MIN = -250;
export const TABLE_X_MAX = 250;
export const QUEUE_X = 300;
export const QUEUE_GAP = 84;
export const TABLE_MARKS = ["①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧"];
export const PLAYER_HOME = { x: 240, y: ACTOR_Y };
export const SERVER_HOME = { x: 120, y: ACTOR_Y };
export const COOK_HOME = { x: -290, y: ACTOR_Y };
export const COOK_SPOT = { x: -230, y: ACTOR_Y };
export const DOOR_X = 320;
