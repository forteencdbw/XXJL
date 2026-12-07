// ============================================================
//  玩法数值总表 —— 所有影响 gameplay 的数值都在这里改。
//  改完保存即可，开发服务器会自动刷新页面读取新值。
//  填错（负数、表为空、门槛不递增、引用不存在的菜等）时，
//  页面会弹出红字指出是哪一项，游戏不会启动。
//
//  单位约定：…Ms = 毫秒；倍率 1 = 不变，0.9 = 打九折 / 快 10%；
//  比例 0.5 = 50%。颜色、动画、坐标等纯表现数值不在这里。
// ============================================================

import type { RootElement } from "./logic";

/** 万、亿：境界修为动辄上亿，写成 40 * W 更好读。 */
const W = 10_000;
const Y = 100_000_000;

export const GAME = {
  /** 新档开局 */
  start: {
    /** 开局灵石 */
    coins: 20,
    /** 开局仙玉（看广告得的加速货币） */
    jade: 0,
    /** 开局食材（按 ingredients 的 id 计数，没写的为 0） */
    ingredients: { lingshu: 6 } as Record<string, number>,
  },

  /** 广告：本期只有桩函数，接真实 SDK 后只换 src/ads.ts */
  ads: {
    /** 完整看一次广告得多少仙玉 */
    reward: 1,
    /** 桩函数模拟观看时长（毫秒），真实 SDK 不需要 */
    stubMs: 900,
  },

  /** 加速价格（仙玉）：一次付费，立刻结束对应倒计时 */
  speedup: {
    /** 一个采集点的冷却 */
    gather: 1,
    /** 当前营业倒计时（立刻打烊） */
    session: 1,
    /** 一名员工的闭关（立刻出关见分晓） */
    seclusion: 2,
    /** 修炼跳时：花 jade 仙玉，立得 hours 小时的修为（按当前修炼速度）；卡在瓶颈时转成根基 */
    cultSkip: { jade: 1, hours: 2 },
  },

  /**
   * 主线任务：按数组顺序线性解锁，同一时刻只有一个当前任务。
   * objective.kind 见 src/tasks.ts 的 TaskGoalKind；target 为目标值。
   * reward 可给灵石、仙玉与指定食材。
   */
  tasks: [
    {
      id: "assign_shopkeeper",
      title: "安排去处",
      desc: "掌柜默认空闲。去【指派】页把掌柜派去营业，再开张；营业、空闲、修炼三种去处随时可改。",
      objective: { kind: "assign", text: "把掌柜派去营业", target: 1 },
      reward: { coins: 5 },
    },
    {
      id: "open_shop",
      title: "开张大吉",
      desc: "点【营业】打开今日菜单，选好菜后开张；倒计时归零就会打烊。",
      objective: { kind: "start_session", text: "开张营业", target: 1 },
      reward: { coins: 10 },
    },
    {
      id: "first_order",
      title: "第一单",
      desc: "客人入座后，掌勺做菜、跑堂传菜，吃完结账就算服务一位。",
      objective: { kind: "serve", text: "服务客人", target: 1 },
      reward: { coins: 10, ingredients: { lingshu: 2 }, pills: { yinqi: 1 } },
    },
    {
      id: "yinqi",
      title: "引气入体",
      desc: "掌柜的修为随时间自己涨。去【修炼】→「修为」看掌柜：引气修满后，服引气丹闭关突破，踏入炼气。",
      objective: { kind: "realm", text: "掌柜突破至炼气", target: 1 },
      reward: { coins: 10, pills: { zhuji: 1, humai: 1 } },
    },
    {
      id: "gather_food",
      title: "备菜",
      desc: "食材只能采集：打开【采集】，选一种食材，再点一名空闲伙计。",
      objective: { kind: "gather", text: "派一次采集", target: 1 },
      reward: { coins: 10, ingredients: { lingmi: 2 } },
    },
    {
      id: "warehouse",
      title: "家底",
      desc: "主界面副屏的【仓库】里，食材页能看每种食材的库存与介绍。",
      objective: { kind: "open_warehouse", text: "打开仓库", target: 1 },
      reward: { coins: 5 },
    },
    {
      id: "hire_one",
      title: "添人手",
      desc: "【伙计】页点招聘，雇一位伙计；工资每天结算，别雇太多。",
      objective: { kind: "hire", text: "雇一位伙计", target: 1 },
      reward: { coins: 15 },
    },
    {
      id: "assign_jobs",
      title: "排班",
      desc: "点开一位员工，勾选分工、用 ↑ 调顺序：谁做菜、谁跑堂。",
      objective: { kind: "job_change", text: "调整一次分工", target: 1 },
      reward: { coins: 10 },
    },
    {
      id: "level_two",
      title: "升堂",
      desc: "在【营造】里把酒楼扩建到 Lv2：多一张雅座、解锁新菜。",
      objective: { kind: "level", text: "酒楼升到 Lv2", target: 2 },
      reward: { coins: 20 },
    },
    {
      id: "finish_session",
      title: "收摊",
      desc: "开张后等营业结束（或花仙玉加速），回店里看结算单，收益会自动入账。",
      objective: { kind: "session_done", text: "完成一次营业", target: 1 },
      reward: { coins: 15, ingredients: { zhulu: 1 } },
    },
    {
      id: "floor_two",
      title: "起楼",
      desc: "先把酒楼升到 Lv3，再在【营造】里起二楼，楼上也能坐客。",
      objective: { kind: "floors", text: "建成二楼", target: 1 },
      reward: { coins: 30, jade: 1 },
    },
    {
      id: "loan",
      title: "周转",
      desc: "第 3 天起，可在【灵石商行】借小借，分 12 期还；量力而行。",
      objective: { kind: "loan", text: "借一次款", target: 1 },
      reward: { coins: 20 },
    },
    {
      id: "reputation",
      title: "小有名气",
      desc: "服务客人会积累声望；达到 180 点，称号变成「小有名气」。",
      objective: { kind: "reputation", text: "声望达到 180", target: 180 },
      reward: { coins: 40, jade: 1 },
    },
    {
      id: "long_run",
      title: "长线经营",
      desc: "继续把酒楼升到 Lv6。主线到此暂告一段落，后续版本继续。",
      objective: { kind: "level", text: "酒楼升到 Lv6", target: 6 },
      reward: { coins: 60, jade: 2 },
    },
  ],

  /** 全局装饰时钟：只影响天色与状态栏显示，不影响玩法 */
  clock: {
    /** 现实几点算天亮 */
    dayStartHour: 6,
    /** 现实几点算入夜 */
    dayEndHour: 18,
  },

  /** 营业中的节奏 */
  session: {
    /** 每位客人到店时刻的随机浮动（0.3 = 前后浮动平均间隔的 30%） */
    arrivalJitter: 0.3,
    /** 排队耐心（毫秒），再乘食客类型的耐心系数（纯表演节奏） */
    queuePatienceMs: 8000,
    /** 第 1 天排队耐心倍率（教学缓冲） */
    firstDayPatienceMultiplier: 2.2,
    /** 用膳时长（毫秒），吃完离店 */
    diningMs: 4500,

    // ===== 收益预定模型（ADR-0026）=====
    /** 每局基础营业时长（毫秒），菜单再往上加 */
    baseDurationMs: 10 * 60_000,
    /** 菜单每道菜的烹饪耗时先乘这个倍数，再加进基础时长 */
    dishWorkMultiplier: 30,
    /** 酒楼每升一级，营业时长 ×(1 + 这个比例) */
    durationPerLevel: 0.12,
    /** 每份菜品给营业时长加多少毫秒（份数只做轻微加成） */
    perPortionMs: 20_000,
    /** 营业时长下限（毫秒） */
    minDurationMs: 5 * 60_000,
    /** 营业时长上限（毫秒） */
    maxDurationMs: 4 * 3_600_000,
    /** 表演客流：每分钟平均来几位食客（纯表演，不参与结算） */
    patronsPerMinute: 0.5,
    /** 开张后第一位食客几毫秒内到，避免开场空等 */
    firstArrivalMs: 3000,
  },

  /** 营业收益（ADR-0026）：收益 = Σ 份数 × 单价 × 各系数 */
  revenue: {
    /** 酒楼每升一级，单份收益 +（比例） */
    perLevel: 0.05,
    /** 声望每高一级，稀客带来的整体收益 +（比例） */
    perRepLevel: 0.04,
    /** 每多少灵石收益换 1 点声望 */
    coinsPerRep: 10,
  },

  /** 烹饪耗时（菜品基础耗时再乘掌勺人的神识倍率） */
  timing: {
    /** 酒楼每升一级，烹饪耗时缩短（毫秒）；基础耗时见各菜品 */
    cookShrinkPerLevelMs: 200,
    /** 烹饪耗时最短（毫秒） */
    cookFloorMs: 500,
  },

  /**
   * 食材。rare 决定采集单次产量的稀有度系数与随机奖励的抽取权重；
   * desc 是仓库里给玩家看的俏皮介绍。
   */
  ingredients: [
    { id: "lingshu", name: "灵蔬", rare: false, yieldFactor: 1, desc: "长得歪歪扭扭的青菜，喝灵泉、晒月光，脾气比人还大。" },
    { id: "lingmi", name: "灵米", rare: false, yieldFactor: 1, desc: "一粒能煮半锅——前提是按住它别自己跳出来。" },
    { id: "shanjun", name: "山菌", rare: false, yieldFactor: 1, desc: "雨后探头，见人就说「我不好吃」，然后还是被采了。" },
    { id: "zhulu", name: "竹露", rare: false, yieldFactor: 1, desc: "一年只攒三滴，喝一口，嘴甜三天。" },
    { id: "lingshen", name: "九叶灵参", rare: true, yieldFactor: 0.6, desc: "九片叶子九条命，拔之前它会先跟你谈判。" },
    { id: "xiyu", name: "银鳞溪鱼", rare: true, yieldFactor: 0.6, desc: "鳞片会反光，滑得像一句没说完的谎。" },
    { id: "qindan", name: "赤羽灵禽蛋", rare: true, yieldFactor: 0.6, desc: "蛋壳上烧着暗火，孵出来是鸡是凤全看它心情。" },
    { id: "daoguo", name: "太虚道果", rare: true, yieldFactor: 0.6, desc: "三百年开花、五百年结果，所以它比掌柜更少见。" },
  ],

  /**
   * 采集。冷却走现实时间（Time.now），切后台、关页面都继续走。
   * 单次产量 = (yieldBase + 机缘 × yieldPerStar) × 食材 yieldFactor，至少 1 份。
   */
  gathering: {
    /** 每个采集点的冷却（真实毫秒） */
    cooldownMs: 5 * 60 * 1000,
    yieldBase: 2,
    yieldPerStar: 0.5,
    /** 采集点。ingredients 引用上面的食材 id；开局全开，每点一个槽位。 */
    spots: [
      { id: "herb", name: "后山药圃", desc: "掌柜，这儿的草比我会长。", ingredients: ["lingshu", "lingshen", "daoguo"] },
      { id: "stream", name: "山溪浅滩", desc: "水清得能照见这个月的工钱。", ingredients: ["lingmi", "xiyu"] },
      { id: "bamboo", name: "南坡竹林", desc: "笋长得比谁都快，露水最慢。", ingredients: ["shanjun", "zhulu", "qindan"] },
    ],
    /** 出发时说一句（按概率，和员工干活台词同机制） */
    lines: ["今儿个多采点。", "手气不错。", "掌柜，看这个！", "这处灵气足。", "采满一篓就回。", "这根成精了吧……"],
  },

  /**
   * 菜品。price 售价（灵石），cookMs 基础烹饪耗时（毫秒），unlockLevel 酒楼几级解锁。
   * recipe 是食材 id 列表，每种消耗 1 份。
   * 设计原则：售价越高，每秒收益越低（高价菜靠口味/稀客回本）。
   */
  dishes: [
    { id: "stirfry", name: "清炒灵蔬", price: 6, cookMs: 1500, unlockLevel: 1, recipe: ["lingshu"], desc: "大火快炒，锅气一散就不好吃了。散修们的续命菜。" },
    { id: "porridge", name: "灵米粥", price: 9, cookMs: 2500, unlockLevel: 2, recipe: ["lingmi", "shanjun"], desc: "米熬到开花、菌最后下。下雨天卖得最好。" },
    { id: "jelly", name: "玉露羹", price: 14, cookMs: 4000, unlockLevel: 3, recipe: ["zhulu", "lingmi"], desc: "用竹露吊出来的甜，不放糖。喝过的都说像小时候。" },
    { id: "fish", name: "龙涎鱼脍", price: 22, cookMs: 6500, unlockLevel: 4, recipe: ["xiyu"], desc: "鱼片薄得透光，刀工差一点就成鱼泥。" },
    { id: "ginseng", name: "九转灵参", price: 32, cookMs: 10000, unlockLevel: 6, recipe: ["lingshen", "zhulu"], desc: "九蒸九晒，参自己都嫌麻烦。补得很，也贵得很。" },
    { id: "phoenix", name: "凤凰涅槃羹", price: 46, cookMs: 15000, unlockLevel: 8, recipe: ["qindan", "lingshu"], desc: "名字最唬人，其实就是一锅好汤。掌柜说这叫品牌溢价。" },
    { id: "voidfruit", name: "太虚道果", price: 65, cookMs: 22000, unlockLevel: 10, recipe: ["daoguo", "zhulu"], desc: "端上桌客人先拍照。据说一口顶十年苦修，真假不知道，反正贵。" },
  ],

  /** 口味与招牌 */
  pricing: {
    /** 端上想吃的菜，售价加成（0.5 = +50%） */
    wishBonus: 0.5,
    /** 有想吃的却上错，只付这个比例（0.5 = 半价） */
    wishMissMultiplier: 0.5,
    /** 今日招牌售价加成（0.25 = +25%） */
    dailySpecialBonus: 0.25,
  },

  /**
   * 食客类型。patienceFactor 耐心倍率，priceFactor 客单价倍率，weight 抽取权重，
   * favorites 偏爱的菜（填 dishes 里的 id），names 姓名池。颜色仅影响外观。
   */
  /** 食客类型；walkSpeedFactor 乘在 patronMove.walkSpeed 上（1 = 常速，越小越慢） */
  patronKinds: [
    { id: "rogue", name: "散修", bodyColor: 0x7a8a6a, hairColor: 0x2b2b2b, patienceFactor: 1, favorites: ["stirfry", "ginseng"], weight: 8, priceFactor: 1, walkSpeedFactor: 1, names: ["沈青崖", "陆行舟", "顾长风", "唐不器"] },
    { id: "sword", name: "剑修", bodyColor: 0x5a7a9a, hairColor: 0x1b1b2b, patienceFactor: 0.8, favorites: ["fish", "jelly", "voidfruit"], weight: 8, priceFactor: 1.1, walkSpeedFactor: 1, names: ["白无锋", "叶惊鸿", "江雪照", "谢孤云"] },
    { id: "alchemist", name: "丹修", bodyColor: 0x8a6a9a, hairColor: 0x3b2b3b, patienceFactor: 1.1, favorites: ["porridge", "jelly", "ginseng"], weight: 8, priceFactor: 1.05, walkSpeedFactor: 1, names: ["苏问丹", "柳含烟", "程九炉", "温岐黄"] },
    { id: "demon", name: "妖修", bodyColor: 0x9a5a3a, hairColor: 0x4a2b1b, patienceFactor: 1.2, favorites: ["fish", "stirfry", "phoenix"], weight: 8, priceFactor: 1.2, walkSpeedFactor: 1, names: ["阿椒", "青尾", "胡三娘", "花间狸"] },
    { id: "mortal", name: "凡人", bodyColor: 0xb0a090, hairColor: 0x3b3b3b, patienceFactor: 1.3, favorites: [] as string[], weight: 8, priceFactor: 0.9, walkSpeedFactor: 1, names: ["王二", "李婶", "陈货郎", "赵小满"] },
    { id: "elder", name: "仙门长老", bodyColor: 0xe8e0c8, hairColor: 0xdfe6ff, patienceFactor: 1.5, favorites: ["ginseng", "phoenix", "voidfruit"], weight: 1, priceFactor: 2.5, walkSpeedFactor: 1, names: ["玄阳真人", "清虚长老", "素心仙子", "太微道人"] },
    { id: "demonlord", name: "魔道散人", bodyColor: 0x6a2a3a, hairColor: 0x1a1a1a, patienceFactor: 0.7, favorites: ["fish", "phoenix"], weight: 1, priceFactor: 1.8, walkSpeedFactor: 1, names: ["殷无咎", "屠千山", "夜罗刹", "鬼母"] },
  ],
  /** 食客走路：悠闲为主，耗时按距离算（领座时跟着跑堂走，不用这里的速度） */
  patronMove: {
    /** 走路速度（像素/秒）；伙计 1 星约 170 */
    walkSpeed: 110,
    /** 生气离开（排队等太久、门外排满、食材不足没吃上）时的速度倍率 */
    angryFactor: 1.4,
    /** 御剑、乘云、化烟、裂空等出场动画的时长倍率，越大越慢 */
    entranceSlow: 2.2,
  },
  /** 客单价倍率 ≥ 这个值的食客算「稀客」（★、特殊音效、声望更多、受灵雾/声望放大权重） */
  rarePriceFactor: 1.8,

  /** 常客 */
  regulars: {
    /** 最多记住几位常客 */
    max: 6,
    /** 每位新到客人是常客回访的概率（0.3 = 30%） */
    returnChance: 0.3,
  },

  /** 声望 */
  reputation: {
    /** 服务完一位普通客人 + */
    gainServed: 10,
    /** 服务完一位稀客 + */
    gainRare: 25,
    /** 流失一位客人 −（一批流失最多掉一级） */
    lossPerPatron: 20,
    /** 称号等级：threshold 累计声望门槛（必须递增，首项为 0），patrons 当天来客数 */
    levels: [
      { title: "无名小馆", threshold: 0, patrons: 5 },
      { title: "初露锋芒", threshold: 60, patrons: 6 },
      { title: "小有名气", threshold: 180, patrons: 7 },
      { title: "声名鹊起", threshold: 400, patrons: 9 },
      { title: "名动一方", threshold: 750, patrons: 10 },
      { title: "声名远扬", threshold: 1250, patrons: 12 },
      { title: "名震天下", threshold: 1900, patrons: 13 },
      { title: "名动九霄", threshold: 2700, patrons: 15 },
      { title: "仙凡共仰", threshold: 3700, patrons: 16 },
    ],
  },

  /** 酒楼扩建（雅座）与楼层 */
  tavern: {
    /** 扩建费用 = baseCost × costMultiplier^(等级−1) */
    upgradeBaseCost: 30,
    upgradeCostMultiplier: 1.75,
    /** 一楼基础雅座数 */
    groundFloorBaseBooths: 3,
    /** 每层雅座上限 */
    boothsPerFloorCap: 4,
    /** 楼层建造：level 需要酒楼等级，cost 灵石 */
    floorUnlocks: [
      { floor: 1, level: 3, cost: 120, name: "二楼 · 雅座" },
      { floor: 2, level: 6, cost: 450, name: "三楼 · 仙门包间" },
    ],
    /** 各楼层（1F/2F/3F）售价倍率 */
    floorPriceMultipliers: [1, 1.15, 1.25],
    /** 各楼层（1F/2F/3F）耐心倍率 */
    floorPatienceMultipliers: [1, 1.1, 1.1],
    /** 每建一层，日租 + */
    rentPerFloor: 6,
    /** 酒楼等级超过这一级后，每级全局售价 +postCapPriceStep */
    postCapPriceStartLevel: 8,
    postCapPriceStep: 0.01,
    /** 日租 = rentBase + rentPerLevel × 酒楼等级 */
    rentBase: 8,
    rentPerLevel: 4,
  },

  /** 灶台专精 */
  stove: {
    /** 费用 = baseCost × costMultiplier^专精等级 */
    baseCost: 34,
    costMultiplier: 1.75,
    /** 每级烹饪耗时乘以这个值（0.9 = 快 10%） */
    speedupPerLevel: 0.9,
    /** 最多快到基础耗时的这个比例 */
    speedFloor: 0.5,
  },

  /** 门面招幡（招客效果待重做，目前只是装饰） */
  sign: {
    baseCost: 26,
    costMultiplier: 1.7,
  },

  /** 员工（含掌柜）。每人有灵根和五项属性（1–10 星），其中三项对应工作：
   *   根骨 → 跑堂（领座、传菜）的走路速度；神识 → 烹饪速度与质量；机缘 → 采集产量。
   *   悟性、气感留给修行，暂无经营作用。
   * 谁都能做任何工作，属性低只是慢、做得差。
   */
  staff: {
    /** 掌柜：新档初始五项属性（星）、灵根种数；不能辞退、不领工资、不占雇人名额 */
    shopkeeperStars: 4,
    shopkeeperRootCount: 2,
    /**
     * 灵根按种数分档（第 1 项 = 1 种，第 5 项 = 5 种）：
     *   weight 招聘时的出现权重；jobBonus 对口工作多算几星（火→烹饪、水→跑堂，可超过 maxStars）；
     *   worth 工资与雇佣费的身价倍率；cultRate 修炼速度倍率（修为没有上限，资质只决定要修多久）
     */
    roots: [
      { name: "天灵根", weight: 3, jobBonus: 3, worth: 2, cultRate: 3 },
      { name: "双灵根", weight: 12, jobBonus: 2, worth: 1.4, cultRate: 2 },
      { name: "三灵根", weight: 45, jobBonus: 1, worth: 1, cultRate: 1.4 },
      { name: "四灵根", weight: 25, jobBonus: 0, worth: 0.85, cultRate: 1 },
      { name: "杂灵根", weight: 15, jobBonus: 0, worth: 0.85, cultRate: 0.7 },
    ],
    /** 跑堂走路速度 = walkSpeed ÷ 耗时倍率（像素/秒）；1 星约 170，10 星约 440 */
    walkSpeed: 270,
    /** 可雇人数上限 = capBase + ⌊酒楼等级 / capLevelsPerSlot⌋ */
    capBase: 2,
    capLevelsPerSlot: 2,
    /** 可雇人数硬上限（伙计页一屏放得下的人数） */
    capMax: 7,
    /**
     * 领座/传菜/烹饪开工时有 chance 的概率说一句（头上已有气泡就不说）；
     * 闲聊时员工也从这里取（手上的活，空闲则第一岗位）。
     */
    workLines: {
      chance: 0.25,
      seat: ["客官里边请——", "小心台阶。", "雅座已备好。", "这边请，靠窗灵气足。", "几位？楼上有座。"],
      serve: ["菜来咯，小心烫。", "让一让，热菜！", "客官的灵膳到了。", "趁热吃，灵气不散。", "这道刚出锅。"],
      cook: ["火候到了。", "再添一把柴。", "这锅气，成了。", "灵火莫急。", "这道得慢慢煨。", "盐少许，灵露三滴。"],
    },
    /** 属性上限（星） */
    maxStars: 10,
    /** 招聘时五项属性总星数（每项至少 1 星，其余随机分配） */
    candidateTotalStars: 18,
    /** 每天刷出几名候选人 */
    candidatesPerDay: 3,
    /** 当场再刷新一次候选人的费用（灵石） */
    refreshCost: 5,
    /** 招聘保底：连续这么多批没出天灵根，这一批必出一位（每日批与付费刷新都计数） */
    pityBatches: 15,
    /** 雇佣费用 =（hireCostBase + hireCostPerStar × 总星数）× 灵根身价 */
    hireCostBase: 10,
    hireCostPerStar: 1.33,
    /** 日薪 =（wageBase + wagePerStar × 总星数）× 灵根身价（四舍五入），加点后自动涨薪 */
    wageBase: 5,
    wagePerStar: 0.4,
    /** 耗时倍率 = speedAtOneStar × speedPerStar^(属性 − 1)；烹饪耗时与走路速度都用它（1 星 1.6 倍，10 星约 0.62 倍） */
    speedAtOneStar: 1.6,
    speedPerStar: 0.9,
    /** 烹饪质量（售价倍率）= qualityBase + qualityPerStar × 神识；1 星 ×0.885，10 星 ×1.2 */
    qualityBase: 0.85,
    qualityPerStar: 0.035,
    /** 每件活（领座、传菜、起锅、采集）得 1 点经验；升下一级要 expBase + expPerLevel × (当前等级 − 1) 点 */
    expBase: 10,
    expPerLevel: 5,
    /** 等级上限；每升一级得 1 个属性点，由玩家自己加 */
    maxLevel: 40,
    /** 员工姓名池 */
    names: ["阿福", "小满", "石头", "春桃", "二柱", "秋菱", "长庚", "杏儿", "大勇", "青禾", "铁牛", "莲生", "冬瓜", "小鱼", "阿蛮", "柳芽"],
  },

  /** 特殊客人：随声望等级解锁，营业中只表演，打烊时统一结算（ADR-0026） */
  specialGuests: {
    /** 每局最多来几位 */
    maxPerSession: 2,
    /** 每多少分钟营业时间排一位 */
    minutesPerGuest: 40,
    /** 池子按 minRepLevel（声望等级 1–9）解锁；weight 抽取权重 */
    pool: [
      { id: "wine_sword", name: "醉剑仙", text: "醉剑仙循着酒香而来，留下几块酒钱", coins: 8, ingredients: 0, minRepLevel: 1, weight: 4 },
      { id: "pill_envoy", name: "丹阁执事", text: "丹阁执事尝过招牌，留下两味灵材", coins: 0, ingredients: 2, minRepLevel: 2, weight: 3 },
      { id: "dragon_envoy", name: "龙宫使者", text: "龙宫使者登门，赏了一锭灵石", coins: 18, ingredients: 0, minRepLevel: 4, weight: 2 },
      { id: "cloud_immortal", name: "云游仙人", text: "云游仙人路过小坐，留下一筐灵材", coins: 0, ingredients: 3, minRepLevel: 7, weight: 1 },
    ] as { id: string; name: string; text: string; coins: number; ingredients: number; minRepLevel: number; weight: number }[],
  },

  /** 灯会 */
  festival: {
    /** 每几天一次 */
    interval: 7,
    /** 灯会当天本局收益倍率（ADR-0026） */
    revenueMultiplier: 1.5,
  },

  /** 天气（每天按本机日期轮换一种，纯装饰）。visual 天气粒子：0 晴 1 灵雾 2 落英 3 夜雨。 */
  weathers: [
    { id: "clear", name: "晴", desc: "风和日丽，檐下浮着金尘", visual: 0 },
    { id: "mist", name: "灵雾", desc: "仙雾缭绕，山门若隐若现", visual: 1 },
    { id: "petals", name: "落英", desc: "落英缤纷，花瓣飘进雅座", visual: 2 },
    { id: "rain", name: "夜雨", desc: "夜雨潇潇，檐角滴答作响", visual: 3 },
  ] as { id: string; name: string; desc: string; visual: 0 | 1 | 2 | 3 }[],

  /** 开市利是（本机每天第一次开店） */
  dailyGift: {
    /** 累计开店天数最多算到几天 */
    streakCap: 7,
    /** 灵石 = coinsBase + coinsPerStreakDay × 累计天数 + coinsPerLevel × 等级 */
    coinsBase: 15,
    coinsPerStreakDay: 5,
    coinsPerLevel: 2,
    /** 累计满几天起送食材 */
    ingredientsFromStreak: 3,
    /** 送多少份随机食材 */
    ingredients: 2,
  },

  /**
   * 境界（ADR-0023、ADR-0024）：修为按墙钟时间增长，每名员工（含掌柜）各自修炼。
   *   stageNeeds 每层所需修为（层数 = 项数），同一境界前薄后厚；
   *   rate 该境界的基础修为/分钟（再乘灵根 cultRate、指点、受伤）；
   *   以下为「从上一境界突破进本境界」用：sealMinutes 闭关时长；baseChance 基础成功率；
   *   guardians 最多几名护法；pill 必需的突破丹。引气是起点，这几项不用。
   * 引气是只有掌柜走的序章（约 3 分钟）。节奏按掌柜（双灵根 ×2）拟合：
   *   炼气一层 1 分钟、二层 3 分钟、三层 10 分钟……九层修满约 72 小时；之后每重约 9 到 100 天，渡劫约 1 年。
   */
  realms: [
    { name: "引气", stageNeeds: [360], rate: 60, sealMinutes: 0, baseChance: 0, guardians: 0, pill: { id: "", name: "", price: 0 } },
    {
      name: "炼气",
      stageNeeds: [120, 360, 1200, 3600, 14400, 120000, 122000, 124000, 126000],
      rate: 60,
      sealMinutes: 1,
      baseChance: 1,
      guardians: 0,
      pill: { id: "yinqi", name: "引气丹", price: 10 },
    },
    { name: "筑基", stageNeeds: [40 * W, 80 * W, 120 * W, 160 * W], rate: 150, sealMinutes: 120, baseChance: 0.9, guardians: 1, pill: { id: "zhuji", name: "筑基丹", price: 30 } },
    { name: "金丹", stageNeeds: [200 * W, 400 * W, 600 * W, 800 * W], rate: 400, sealMinutes: 240, baseChance: 0.35, guardians: 1, pill: { id: "jiedan", name: "结金丹", price: 80 } },
    { name: "元婴", stageNeeds: [1000 * W, 2000 * W, 3000 * W, 4000 * W], rate: 1000, sealMinutes: 360, baseChance: 0.3, guardians: 2, pill: { id: "ningying", name: "凝婴丹", price: 200 } },
    { name: "化神", stageNeeds: [3600 * W, 7200 * W, 10800 * W, 14400 * W], rate: 2500, sealMinutes: 480, baseChance: 0.25, guardians: 2, pill: { id: "huashen", name: "化神丹", price: 400 } },
    { name: "炼虚", stageNeeds: [1.2 * Y, 2.4 * Y, 3.6 * Y, 4.8 * Y], rate: 6000, sealMinutes: 720, baseChance: 0.2, guardians: 3, pill: { id: "lianxu", name: "炼虚丹", price: 700 } },
    { name: "合体", stageNeeds: [3.6 * Y, 7.2 * Y, 10.8 * Y, 14.4 * Y], rate: 15000, sealMinutes: 960, baseChance: 0.17, guardians: 3, pill: { id: "heti", name: "合体丹", price: 1000 } },
    { name: "大乘", stageNeeds: [12 * Y, 24 * Y, 36 * Y, 48 * Y], rate: 40000, sealMinutes: 1200, baseChance: 0.14, guardians: 4, pill: { id: "dacheng", name: "大乘丹", price: 1500 } },
    { name: "渡劫", stageNeeds: [30 * Y, 60 * Y, 90 * Y, 120 * Y], rate: 100000, sealMinutes: 1440, baseChance: 0.1, guardians: 5, pill: { id: "dujie", name: "渡劫丹", price: 2000 } },
  ],

  /** 修炼：突破成功率各项、受伤、指点、辅助丹药。比例 0.1 = 一成。 */
  cultivation: {
    /**
     * 根基加成：横轴是根基折合几层的修为（溢出修为 ÷ 本层所需），纵轴是加成；
     * 节点之间线性，越往后越平——压一两层很划算，堆满要压很久。
     */
    foundationCurve: [
      [0, 0],
      [0.5, 0.15],
      [1, 0.22],
      [3, 0.3],
      [10, 0.4],
    ] as [number, number][],
    /** 天时：当日五行是自己的灵根 +same ÷ 灵根种数；生自己的灵根 +same ÷ (2 × 种数)；克自己的灵根 −clash */
    weather: { same: 0.2, clash: 0.05 },
    /** 人和：每位护法 +perGuardian ×（1 + 护法比闭关者高几个境界 × perRealm，夹在 0.5–3 倍），合计不超过 cap */
    guardian: { perGuardian: 0.08, perRealm: 0.5, cap: 0.25 },
    /** 护脉丹：第 1 颗 +first，之后每颗减半；price 灵石 */
    meridianPill: { first: 0.12, price: 15 },
    /** 疗伤丹：立刻治好经脉受损；price 灵石 */
    healPill: { price: 20 },
    /** 感悟：每次突破失败 +perFail，可累加，成功后清零 */
    insightPerFail: 0.1,
    /**
     * 经脉受损（失败时，严重度 = 1 − 当时成功率）：
     *   修炼速度 ×(1 − 严重度 × slow)；突破成功率 −(insightPerFail + 严重度 × chancePenalty)，
     *   所以扣的永远比感悟补的多；持续 闭关时长 ×(1 + 严重度 × durationFactor)。
     */
    injury: { slow: 0.5, chancePenalty: 0.2, durationFactor: 2 },
    /** 指点：被掌柜指点的伙计修炼速度 ×(1 + base + 掌柜比他高几个境界 × perRealm)；伙计境界更高则无效 */
    mentor: { base: 0.2, perRealm: 0.3 },
  },

  /** 聚灵阵：固定位点图、聚灵物与产出曲线（ADR-0029）。坐标等表现值不在这里。 */
  array: {
    /** 聚灵位：顺序决定受益位探测顺序，element 是定性「地脉倾向」；按顺序解锁前缀 */
    sites: [
      { id: "s0", element: "wood" },
      { id: "s1", element: "fire" },
      { id: "s2", element: "earth" },
      { id: "s3", element: "metal" },
      { id: "s4", element: "water" },
      { id: "s5", element: "wood" },
      { id: "s6", element: "fire" },
      { id: "s7", element: "earth" },
      { id: "s8", element: "metal" },
      { id: "s9", element: "water" },
      { id: "s10", element: "wood" },
      { id: "s11", element: "fire" },
    ] as { id: string; element: RootElement }[],
    /** 无向边 / 通灵路径：12 条环边 + 5 条弦，度数 2/3/4 不等 */
    edges: [
      ["s0", "s1"], ["s1", "s2"], ["s2", "s3"], ["s3", "s4"], ["s4", "s5"], ["s5", "s6"],
      ["s6", "s7"], ["s7", "s8"], ["s8", "s9"], ["s9", "s10"], ["s10", "s11"], ["s11", "s0"],
      ["s0", "s4"], ["s0", "s6"], ["s2", "s7"], ["s5", "s9"], ["s8", "s11"],
    ] as [string, string][],
    /** 聚灵物：radius 是图半径（跳数），element 与所在位点地脉相合时加成 */
    items: [
      { id: "zhu", name: "聚灵珠", radius: 1, power: 2, element: "fire" },
      { id: "qi", name: "引灵旗", radius: 2, power: 1, element: "wood" },
      { id: "ding", name: "镇脉鼎", radius: 1, power: 1.4, element: "earth" },
    ] as { id: string; name: string; radius: number; power: number; element: RootElement }[],
    /** 可用聚灵位数：按 sites 顺序解锁前缀，与可摆放上限共用酒楼等级档位 */
    siteThresholds: [
      { level: 1, sites: 3 }, { level: 3, sites: 5 }, { level: 6, sites: 8 }, { level: 10, sites: 12 },
    ] as { level: number; sites: number }[],
    /** 可摆放上限随酒楼等级平坦扩展，不超过同级可用聚灵位数 */
    capThresholds: [
      { level: 1, cap: 2 }, { level: 3, cap: 4 }, { level: 6, cap: 6 }, { level: 10, cap: 8 },
    ] as { level: number; cap: number }[],
    /** 改阵：一次整份摆法提交固定扣的灵石 */
    resetCost: 8,
    /** 每跳衰减；与地脉相合的加成；局部聚灵值上限 */
    decay: 0.5,
    matchBonus: 0.5,
    localCap: 6,
    /** 长线修为倍率曲线：横轴是局部聚灵值，纵轴是加成，末端封顶 rateCap */
    rateCurve: [[0, 0], [1, 0.1], [3, 0.22], [6, 0.3]] as [number, number][],
    rateCap: 0.3,
    /** 地利曲线：只取瓶颈角色受益位的局部值，末端封顶 geoCap */
    geoCurve: [[0, 0], [1, 0.04], [3, 0.09], [6, 0.12]] as [number, number][],
    geoCap: 0.12,
  },

  /** 灵石商行 */
  bank: {
    /** 借款：principal 到手，totalRepay 总共要还，unlockLevel 酒楼等级，minDay 第几天起开放 */
    loans: [
      { id: "small", name: "小借", principal: 200, totalRepay: 240, unlockLevel: 1, minDay: 3 },
      { id: "medium", name: "中借", principal: 500, totalRepay: 650, unlockLevel: 3, minDay: 1 },
      { id: "large", name: "大借", principal: 1200, totalRepay: 1680, unlockLevel: 5, minDay: 1 },
    ],
    /** 分几期还 */
    periods: 12,
  },

  /** 随机事件 */
  events: {
    /** 每多少分钟营业时间触发一次（ADR-0026：开张时预生成） */
    minutesPerEvent: 20,
    /** 每次营业最多几个 */
    maxPerSession: 4,
    /** coins/ingredients 可为负；weight 抽取权重 */
    pool: [
      { id: "rain", text: "灵雨润田，后厨凭空多出一筐食材", kind: "good", coins: 0, ingredients: 3, weight: 2 },
      { id: "immortal", text: "一位过路仙长尝了口小菜，留下几块灵石", kind: "good", coins: 6, ingredients: 0, weight: 2 },
      { id: "tip", text: "食客吃得尽兴，多留了一份赏钱", kind: "good", coins: 5, ingredients: 0, weight: 2 },
      { id: "oldfriend", text: "旧友来访，叙旧之余留下一壶灵酒", kind: "good", coins: 3, ingredients: 0, weight: 1 },
      { id: "crane", text: "仙鹤衔芝落在檐角，赠你一味食材", kind: "good", coins: 0, ingredients: 4, weight: 1 },
      { id: "wind", text: "妖风过境，吹散了后厨晾着的一味食材", kind: "bad", coins: 0, ingredients: -2, weight: 1 },
      { id: "thief", text: "蟊贼光顾，柜上少了几块灵石", kind: "bad", coins: -4, ingredients: 0, weight: 1 },
      { id: "mishap", text: "灶台走了水，赔了些灵石与食材", kind: "bad", coins: -3, ingredients: -1, weight: 1 },
    ] as { id: string; text: string; kind: "good" | "bad"; coins: number; ingredients: number; weight: number }[],
  },
};

export type GameConfig = typeof GAME;

/** 校验配置；返回出错项的中文说明，空数组表示没问题。 */
export function validateConfig(cfg: GameConfig): string[] {
  const errors: string[] = [];
  // 只有随机事件的收益可以为负，其余数值一律不能为负
  const walk = (value: unknown, path: string) => {
    if (typeof value === "number") {
      if (!Number.isFinite(value)) errors.push(`${path} 不是有效数字`);
      else if (value < 0 && !path.startsWith("events.pool")) errors.push(`${path} 不能为负数（现在是 ${value}）`);
    } else if (Array.isArray(value)) {
      if (value.length === 0 && !path.endsWith("favorites")) errors.push(`${path} 不能为空`);
      value.forEach((v, i) => walk(v, `${path}[${i}]`));
    } else if (value && typeof value === "object") {
      for (const [k, v] of Object.entries(value)) walk(v, path ? `${path}.${k}` : k);
    }
  };
  walk(cfg, "");

  const ascending = (rows: { [k: string]: unknown }[], key: string, path: string) => {
    if (rows[0]?.[key] !== 0) errors.push(`${path}[0].${key} 必须为 0`);
    for (let i = 1; i < rows.length; i++) {
      if ((rows[i][key] as number) <= (rows[i - 1][key] as number)) errors.push(`${path}[${i}].${key} 必须大于上一项`);
    }
  };
  ascending(cfg.reputation.levels, "threshold", "reputation.levels");

  if (cfg.staff.workLines.chance > 1) errors.push("staff.workLines.chance 不能大于 1");

  const ingredientIds = new Set(cfg.ingredients.map((i) => i.id));
  if (ingredientIds.size !== cfg.ingredients.length) errors.push("ingredients 里有重复的 id");
  const dishIds = new Set(cfg.dishes.map((d) => d.id));
  if (dishIds.size !== cfg.dishes.length) errors.push("dishes 里有重复的 id");
  cfg.dishes.forEach((dish, i) =>
    dish.recipe.forEach((id) => {
      if (!ingredientIds.has(id)) errors.push(`dishes[${i}] 的配方引用了不存在的食材「${id}」`);
    }),
  );
  const spotIds = new Set(cfg.gathering.spots.map((s) => s.id));
  if (spotIds.size !== cfg.gathering.spots.length) errors.push("gathering.spots 里有重复的 id");
  cfg.gathering.spots.forEach((spot, i) => {
    if (spot.ingredients.length === 0) errors.push(`gathering.spots[${i}] 至少要产出一种食材`);
    spot.ingredients.forEach((id) => {
      if (!ingredientIds.has(id)) errors.push(`gathering.spots[${i}] 引用了不存在的食材「${id}」`);
    });
  });
  if (cfg.gathering.cooldownMs < 1000) errors.push("gathering.cooldownMs 至少 1000 毫秒");
  const goalKinds = new Set([
    "assign", "start_session", "session_done", "serve", "open_gather", "gather", "open_warehouse",
    "hire", "job_change", "loan", "level", "floors", "reputation", "realm",
  ]);
  const taskIds = new Set(cfg.tasks.map((t) => t.id));
  if (taskIds.size !== cfg.tasks.length) errors.push("tasks 里有重复的 id");
  cfg.tasks.forEach((task, i) => {
    if (!task.id) errors.push(`tasks[${i}] 缺少 id`);
    if (!goalKinds.has(task.objective.kind)) errors.push(`tasks[${i}].objective.kind「${task.objective.kind}」不认识`);
    if (!(task.objective.target > 0)) errors.push(`tasks[${i}].objective.target 要大于 0`);
    if (!task.objective.text) errors.push(`tasks[${i}].objective.text 不能为空`);
    for (const id of Object.keys(task.reward.ingredients ?? {})) {
      if (!ingredientIds.has(id)) errors.push(`tasks[${i}].reward 引用了不存在的食材「${id}」`);
    }
    const reward = task.reward as { pills?: Record<string, number> };
    for (const id of Object.keys(reward.pills ?? {})) {
      if (id !== "humai" && id !== "liaoshang" && !cfg.realms.some((r) => r.pill.id === id))
        errors.push(`tasks[${i}].reward 引用了不存在的丹药「${id}」`);
    }
  });
  if (cfg.patronMove.walkSpeed <= 0 || cfg.patronMove.angryFactor <= 0 || cfg.patronMove.entranceSlow <= 0)
    errors.push("patronMove 的速度与倍率都要大于 0");
  cfg.patronKinds.forEach((k, i) => {
    if (k.walkSpeedFactor <= 0) errors.push(`patronKinds[${i}].walkSpeedFactor 要大于 0`);
  });
  cfg.patronKinds.forEach((k, i) =>
    k.favorites.forEach((id) => {
      if (!dishIds.has(id)) errors.push(`patronKinds[${i}].favorites 引用了不存在的菜「${id}」`);
    }),
  );
  const se = cfg.session;
  if (!(se.minDurationMs > 0 && se.minDurationMs < se.maxDurationMs))
    errors.push("session 要满足 0 < minDurationMs < maxDurationMs");
  if (se.baseDurationMs <= 0 || se.dishWorkMultiplier <= 0 || se.durationPerLevel < 0)
    errors.push("session 的时长系数要大于 0");
  if (se.perPortionMs <= 0) errors.push("session.perPortionMs 要大于 0");
  if (cfg.revenue.coinsPerRep < 1) errors.push("revenue.coinsPerRep 至少为 1");
  if (cfg.festival.revenueMultiplier <= 0) errors.push("festival.revenueMultiplier 要大于 0");
  if (cfg.specialGuests.pool.length === 0) errors.push("specialGuests.pool 不能为空");
  if (cfg.specialGuests.maxPerSession < 0) errors.push("specialGuests.maxPerSession 不能为负");
  cfg.specialGuests.pool.forEach((g, i) => {
    if (!(g.weight > 0)) errors.push(`specialGuests.pool[${i}] 的 weight 要大于 0`);
    if (g.minRepLevel < 1 || g.minRepLevel > 9) errors.push(`specialGuests.pool[${i}].minRepLevel 要在 1–9 之间`);
  });
  if (!(cfg.clock.dayStartHour >= 0 && cfg.clock.dayStartHour < cfg.clock.dayEndHour && cfg.clock.dayEndHour <= 24))
    errors.push("clock 要满足 0 ≤ dayStartHour < dayEndHour ≤ 24");
  for (const [path, v] of [
    ["regulars.returnChance", cfg.regulars.returnChance],
    ["session.arrivalJitter", cfg.session.arrivalJitter],
  ] as const) {
    if (v > 1) errors.push(`${path} 是比例，不能大于 1（现在是 ${v}）`);
  }
  const st = cfg.staff;
  if (st.candidateTotalStars < 5 || st.candidateTotalStars > st.maxStars * 5)
    errors.push(`staff.candidateTotalStars 要在 5 到 ${st.maxStars * 5} 之间`);
  if (st.roots.length !== 5) errors.push("staff.roots 要正好 5 档（1 到 5 种灵根）");
  if (!st.roots.some((r) => r.weight > 0)) errors.push("staff.roots 至少一档 weight 大于 0");
  for (const r of st.roots) if (r.cultRate <= 0) errors.push(`staff.roots「${r.name}」的 cultRate 要大于 0`);
  if (cfg.realms.length !== 10) errors.push("realms 要正好 10 重（引气到渡劫）");
  cfg.realms.forEach((r, i) => {
    if (r.stageNeeds.length < 1 || r.stageNeeds.some((n) => n <= 0) || r.rate <= 0) errors.push(`realms[${i}]「${r.name}」的 stageNeeds/rate 要大于 0`);
    if (i > 0 && (r.sealMinutes <= 0 || !r.pill.id)) errors.push(`realms[${i}]「${r.name}」要有闭关时长和突破丹`);
  });
  const cu = cfg.cultivation;
  if (cu.foundationCurve[0]?.[0] !== 0) errors.push("cultivation.foundationCurve 要从 [0, …] 开始");
  for (let i = 1; i < cu.foundationCurve.length; i++)
    if (cu.foundationCurve[i][0] <= cu.foundationCurve[i - 1][0]) errors.push(`cultivation.foundationCurve[${i}] 的横轴要大于上一项`);
  // 设计要求每重都能靠准备堆满十成（不靠失败攒感悟）：按最吃亏的五行杂灵根算
  // 不含地利：不靠聚灵阵也要能堆满十成，把 geoCap 计入只会放松这条保证
  const maxFoundation = cu.foundationCurve[cu.foundationCurve.length - 1][1];
  cfg.realms.slice(1).forEach((r) => {
    const max = r.baseChance + maxFoundation + cu.weather.same / 5 + cu.guardian.cap + cu.meridianPill.first * 2;
    if (max < 1) errors.push(`realms「${r.name}」各项拉满也到不了十成（${max.toFixed(2)}），调高基础或各项上限`);
  });
  if (st.shopkeeperRootCount < 1 || st.shopkeeperRootCount > 5) errors.push("staff.shopkeeperRootCount 要在 1 到 5 之间");
  if (st.capMax < 1 || st.capMax > 7) errors.push("staff.capMax 要在 1 到 7 之间（伙计页一屏最多放 7 人）");
  if (st.expBase < 1) errors.push("staff.expBase 至少为 1");
  if (st.maxLevel < 1) errors.push("staff.maxLevel 至少为 1");
  if (st.candidatesPerDay < 1) errors.push("staff.candidatesPerDay 至少为 1");
  if (st.pityBatches < 1) errors.push("staff.pityBatches 至少为 1");
  if (cfg.tavern.floorPriceMultipliers.length < 3) errors.push("tavern.floorPriceMultipliers 需要 3 项（1F/2F/3F）");
  if (cfg.tavern.floorPatienceMultipliers.length < 3) errors.push("tavern.floorPatienceMultipliers 需要 3 项（1F/2F/3F）");
  const ar = cfg.array;
  const wordTable = new Set(["metal", "wood", "water", "fire", "earth"]);
  const siteIds = new Set(ar.sites.map((s) => s.id));
  if (siteIds.size !== ar.sites.length) errors.push("array.sites 里有重复的 id");
  if (new Set(ar.sites.map((s) => s.element)).size < 2) errors.push("array.sites 至少要有两种地脉倾向");
  ar.sites.forEach((s, i) => {
    if (!wordTable.has(s.element)) errors.push(`array.sites[${i}] 的五行「${s.element}」不认识`);
  });
  const itemIds = new Set(ar.items.map((it) => it.id));
  if (itemIds.size !== ar.items.length) errors.push("array.items 里有重复的 id");
  ar.items.forEach((it, i) => {
    if (!Number.isInteger(it.radius) || it.radius < 1 || it.radius > ar.sites.length)
      errors.push(`array.items[${i}] 的 radius 要在 1 到位点数之间`);
    if (!(it.power > 0)) errors.push(`array.items[${i}] 的 power 要大于 0`);
    if (!wordTable.has(it.element)) errors.push(`array.items[${i}] 的五行「${it.element}」不认识`);
  });
  const edgeKeys = new Set<string>();
  const degrees = new Map<string, number>();
  ar.edges.forEach(([a, b], i) => {
    if (!siteIds.has(a) || !siteIds.has(b)) errors.push(`array.edges[${i}] 引用了不存在的聚灵位`);
    else {
      if (a === b) errors.push(`array.edges[${i}] 不能有自环`);
      const key = a < b ? `${a}|${b}` : `${b}|${a}`;
      if (edgeKeys.has(key)) errors.push(`array.edges[${i}] 是重复的边`);
      edgeKeys.add(key);
      degrees.set(a, (degrees.get(a) ?? 0) + 1);
      degrees.set(b, (degrees.get(b) ?? 0) + 1);
    }
  });
  if (new Set(degrees.values()).size < 2) errors.push("array.edges 的度数不能全等");
  if (!(ar.decay > 0 && ar.decay <= 1)) errors.push("array.decay 要在 0 到 1 之间");
  if (!(ar.localCap > 0)) errors.push("array.localCap 要大于 0");
  if (!(ar.resetCost > 0)) errors.push("array.resetCost 要大于 0");
  const th = ar.capThresholds;
  const sh = ar.siteThresholds;
  if (sh[0]?.level !== 1) errors.push("array.siteThresholds[0].level 必须为 1");
  for (let i = 1; i < sh.length; i++) {
    if (sh[i].level <= sh[i - 1].level || sh[i].sites <= sh[i - 1].sites)
      errors.push(`array.siteThresholds[${i}] 的 level 与 sites 都要大于上一项`);
  }
  if (sh[sh.length - 1]?.sites !== ar.sites.length) errors.push("array.siteThresholds 的末档要开放全部聚灵位");
  if (th[0]?.level !== 1) errors.push("array.capThresholds[0].level 必须为 1");
  for (let i = 1; i < th.length; i++) {
    if (th[i].level <= th[i - 1].level || th[i].cap <= th[i - 1].cap)
      errors.push(`array.capThresholds[${i}] 的 level 与 cap 都要大于上一项`);
  }
  if (th[th.length - 1].cap > ar.sites.length) errors.push("array.capThresholds 的上限不能超过位点数");
  for (const t of th) {
    const opened = sh.reduce((n, s) => (t.level >= s.level ? s.sites : n), 0);
    if (t.cap > opened) errors.push("array.capThresholds 的上限不能超过同级可用聚灵位数");
  }
  const checkCurve = (points: [number, number][], cap: number, path: string) => {
    if (points[0]?.[0] !== 0 || points[0]?.[1] !== 0) errors.push(`${path} 要从 [0, 0] 开始`);
    for (let i = 1; i < points.length; i++) {
      const [x0, y0] = points[i - 1];
      const [x1, y1] = points[i];
      if (x1 <= x0 || y1 < y0) errors.push(`${path}[${i}] 的横轴要递增、纵轴不能下降`);
      else if (i > 1) {
        const [px, py] = points[i - 2];
        if ((y1 - y0) / (x1 - x0) > (y0 - py) / (x0 - px)) errors.push(`${path}[${i}] 的加成要边际递减`);
      }
    }
    if (points[points.length - 1]?.[1] !== cap) errors.push(`${path} 末端要等于对应的 cap`);
  };
  checkCurve(ar.rateCurve, ar.rateCap, "array.rateCurve");
  checkCurve(ar.geoCurve, ar.geoCap, "array.geoCurve");
  if (ar.geoCap > 1) errors.push("array.geoCap 不能大于 1");
  return errors;
}
