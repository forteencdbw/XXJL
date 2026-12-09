# 代码地图

Phaser 3 + TypeScript 竖屏经营游戏。领域词汇见根目录 `GLOSSARY.md`，设计决策见 `docs/adr/`。

## 分层

| 文件 | 职责 |
|---|---|
| `config.ts` | **所有玩法数值**（`GAME`）与加载校验。调数值只改这里。 |
| `logic.ts` | 纯规则函数，不依赖 Phaser/DOM，`logic.test.ts` 覆盖。读 `config.ts`。 |
| `booth.ts` | **雅座生命周期**（纯逻辑）：领座→等菜→烹饪→待传→传菜→用膳→离店的全部状态切换、清空、选下一桌、桌卡文字。场景不直接改雅座字段，只调这里。`booth.test.ts` 覆盖。 |
| `save.ts` | **存档编解码**（纯逻辑）：`newSave`（新档，所有开局数值）、`parseSave`（读档与导入共用的清洗，版本不符返回 null）、`SAVE_VERSION`。`save.test.ts` 覆盖。 |
| `cultivation.ts` | **修炼**（纯逻辑）：修为按墙钟结算、小层自动升层、瓶颈转根基、突破成功率拆解与成数、闭关掷定与出关、经脉受损与感悟、丹药表、读档清洗。`cultivation.test.ts` 覆盖。 |
| `array.ts` | **聚灵阵**（纯逻辑）：阵格坐标集合、形状件 90° 旋转与摆放合法性、逐件折叠的聚灵总值、蒲垫指派、形状件投放与读档清洗。`array.test.ts` 覆盖。 |
| `tasks.ts` | **主线任务**（纯逻辑）：任务链、动作/状态目标、领取推进、读档清洗。`tasks.test.ts` 覆盖。 |
| `main.ts` | 入口：校验配置后启动 Phaser（`Scale.FIT` + `autoRound`；视口锚边与安全区在 `index.html`）。 |
| `scene/` | 唯一的 Phaser 场景 `TavernScene`，按功能拆成多个文件（见下）。 |
| `ads.ts` | **广告桩**：唯一的广告入口 `showRewardedAd(): Promise<boolean>`；本期模拟等待后返回成功，接真实 SDK 只改这里。 |
| `audio.ts` / `pixel.ts` / `savecode.ts` / `debug.ts` | 音效、像素角色贴图、存档导出码、开发调试面板（按 P）。 |
| `clocksettings.ts` | **状态栏时钟显示偏好**（古制/数字/仅古制），存本机、不进存档（ADR-0028）。 |

`index.html` 的 `#app` 必须保持 BFC（`position:fixed` 或 `overflow:hidden`），页面背景挂在 `html` 上：Phaser 的 `CENTER_BOTH` 会给 canvas 设 `margin-top`，与普通流的 `#app` 发生外边距折叠会让高瘦屏多出 38–80px 可回弹区域；`#app` 改 fixed 后 body 高度为 0，body 的背景不再铺视口。

## scene/ 的组织方式

`TavernScene` 是一个大类，所有场景状态都是它的字段，集中声明在 `scene/TavernScene.ts`。
方法按功能分在各文件里，每个文件导出一个 `XxxMethods` 类，方法首参写 `this: TavernScene`，
因此方法体里照常用 `this.字段` / `this.其他方法()`。`TavernScene.ts` 末尾把这些类合并进
`TavernScene` 的类型和原型（重名会在启动时报错）。

- **加新方法**：放进对应功能文件的 `XxxMethods` 类里，首参 `this: TavernScene`。
- **加新功能文件**：导出 `XxxMethods`，再在 `TavernScene.ts` 的 import、`interface TavernScene extends …` 和 mixin 列表里各加一处。
- **加新状态字段**：只在 `TavernScene.ts` 的类里声明（不要写 `private`，其他文件要访问）。
- **玩法计时一律用 `this.time.now`（场景时钟）或 `this.time` 计时器、`this.tweens` 补间**：打开任何页面都不再暂停营业（`worldPaused` 已移除）。例外：**现实时钟**（天色、状态栏时间）只允许 `SessionMethods.realNow()` 读 `new Date()`，只用于表现；**营业倒计时**（`scene/session.ts`）直接读 `Date.now()`，因为一局几分钟到几小时、关页面也要继续（ADR-0026）；**修为与闭关**（`scene/cultivation.ts`、`src/cultivation.ts`）和**采集冷却**（`scene/overlays/gathering.ts`，以及 `logic.ts` 的 `isGatherReady`、主界面与伙计页的采集倒计时）同样走墙钟，见 ADR-0017。
- **加新子系统页面**：用 `this.openSubsystemPage(标题)` 开页（黑底、标题、左上角返回箭头都在里面，**不暂停**营业），往返回的 layer 里加内容即可。菜单、结算这类非子系统弹窗不走它。
- **键盘返回**：`bindEscapeKey()` 是唯一的 `keydown-ESC` 分发器，按最上层优先关一层，调用该层现有关闭动作（见 `scene/ui.ts`）。
- **聚灵阵的约定**：阵盘坐标、形状件旋转/重叠合法性、蒲垫指派与逐件折叠的聚灵总值都是纯函数；没有草稿态，落下即校验、即时生效并存档；每次生效前按旧总值 `settleAllCultivation()`。口径见 ADR-0031。
  - **局部刷新例外**：只有聚灵阵页用 `refreshArrayOverlay()` 延迟一帧重画动态容器，因为拖拽中的对象不能被整页重建销毁；其它子系统页仍按「交互后整页重建」的约定。

## 想改什么，看哪个文件

| 想改 | 文件 |
|---|---|
| 场景状态字段、`create` 启动顺序、`update` 每帧分派 | `scene/TavernScene.ts` |
| 布局坐标、屏幕尺寸、玩法常量别名 | `scene/constants.ts` |
| 画布缩放、多端/安全区适配 | `index.html`（`#app` 四边锚定 + `env(safe-area-inset-*)`）+ `main.ts`（`Scale.FIT` / `autoRound`）+ `scene/ui.ts`（底栏等贴边控件的安全框） |
| 雅座/排队食客/存档结构等类型 | `scene/types.ts` |
| 小人外观、动画、气泡、走路 | `scene/Character.ts` |
| 营业：开张锁剧本（时长/收益/食材/事件表）、墙钟倒计时、离线续上、打烊入账、延后结算（工资/还贷/租金/欠债天数）、主界面/营业/修炼视图切换、现实天色 | `scene/session.ts`（ADR-0026） |
| 主界面门面图与【营业】【修炼】【采集】小木牌入口（底图在 `scene/textures.ts` 的 `ensureHubTexture`；没人当班时营业牌提示未指派） | `scene/home.ts` |
| 员工（含掌柜）领座、烹饪、传菜的走路与动画（雅座状态切换调 `src/booth.ts`） | `scene/production.ts` |
| 员工派活顺序（只派营业的人）、站位、修炼打坐座位、成长、雇佣/辞退/工资 | `scene/staff.ts` |
| 任务进度记账、任务页、主界面任务小条、领取奖励 | `scene/tasks.ts`（各系统的 `notifyTask` 调用点在对应文件里） |
| 食客生成、进场方式、常客、随机事件 | `scene/patrons.ts` |
| 价格/天气/利是在场景侧的换算，菜单列表 | `scene/rules.ts` |
| 存档在场景侧：打包成存档、赋回场景、读写 localStorage（清洗与默认值在 `src/save.ts`；新增字段靠清洗补默认值，结构不兼容才升版本号，不做迁移） | `scene/save.ts` |
| 副屏按钮与管理入口搭建（含【指派】）、镜头拖拽、二级页面关闭 | `scene/ui.ts` |
| 每帧 HUD 文字、按钮状态、雅座进度条、见闻录/提示 | `scene/hud.ts` |
| 单屏三层剖面、雅座视觉与布局、上下楼时的显隐 | `scene/floors.ts`（ADR-0027）；剖面底图在 `scene/textures.ts` 的 `ensureCutawayTexture` |
| 酒楼内景像素画、窗、灯笼、猫 | `scene/world.ts` |
| 程序生成贴图（水墨标题、夜修法坛、菜品等） | `scene/textures.ts` |
| 标题画面、选性别、开场过场（结束后进主界面） | `scene/title.ts` |
| 浮字、庆祝、碰杯、事件提示 | `scene/fx.ts` |
| 天气粒子、灵气、蒸汽、闲聊等常驻氛围 | `scene/ambient.ts` |
| 点人物弹出的人物卡 | `scene/focus.ts` |
| 选菜单页（配方、缺料提示） | `scene/overlays/menu.ts` |
| 采集页（列表页 + 采集点详情页的动态山水、现实时间冷却、派员工、动作循环、看广告得仙玉、采集加速） | `scene/overlays/gathering.ts`（冷却清理、广告与两处加速方法也在这里；山水静态底图在 `scene/textures.ts`） |
| 去处（营业/空闲/修炼）判定、改派确认、通用确认弹窗 | `scene/assignment.ts`（ADR-0025；`src/logic.ts` 的 `Assignment`） |
| 指派页（逐人设置营业/空闲/修炼；采集、闭关、护法只读并可跳转） | `scene/overlays/assignment.ts` |
| 仓库（目前只有「食材」标签页，按种列库存与介绍） | `scene/overlays/warehouse.ts` |
| 营造页（扩建/起楼/灶台/门幡） | `scene/overlays/build.ts` |
| 伙计名单、个人详情（加点、分工）、招聘页（头像行 + 全身像 + 属性栏） | `scene/overlays/staff.ts` |
| 修炼在场景侧：每秒结算全员修为、出关、发起闭关、指点、疗伤、仙玉跳时、买丹药 | `scene/cultivation.ts` |
| 修为页（掌柜横卡 + 伙计两列、个人详情的成数拆解/五行日历/护法/闭关突破） | `scene/overlays/cultivation.ts` |
| 聚灵阵页（阵盘格子、形状件拖拽/旋转、蒲垫指派、聚灵总值读数、摆阵说明） | `scene/overlays/array.ts` |
| 场景侧的聚灵阵：单一聚灵总值挂进倍率/地利、蒲垫指派同步、落下即时生效 | `scene/array.ts`（ADR-0031） |
| 设置页（音量滑条、状态栏时钟、仅古制开关；玩法、账簿、存档入口） | `scene/overlays/settings.ts`；音量在 `audio.ts`，时钟偏好在 `clocksettings.ts`（ADR-0028） |
| 灵石商行（借贷、丹药） | `scene/overlays/bank.ts` |
| 结算弹窗 | `scene/overlays/settlement.ts` |
| 营业快照的写入与恢复（关页后按墙钟续上或直接待结算；离线到点补记收益） | `scene/save.ts` 的 `sessionSnapshot` / `restoreInterruptedSession` |
| 玩法说明、账簿、存档导入导出 | `scene/overlays/info.ts` |
