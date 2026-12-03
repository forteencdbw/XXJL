// 产线：员工（含掌柜）领座、烹饪、传菜。
import Phaser from "phaser";
import { playSfx } from "../audio";
import { GAME } from "../config";
import { DISHES, getCookQuality, getEffectiveStars, getStaffDuration, getStoveSpeedFactor, getWalkSpeed, isRarePatron } from "../logic";
import type { Employee, PatronKind } from "../logic";
import { finishCooking, finishSeating, finishServing, nextBoothToCook, nextBoothToServe, seatPatron, startCooking, startServing } from "../booth";
import { ACTOR_Y, COOK_FLOOR_MS, COOK_SPOT, COOK_TAVERN_SHRINK_PER_LEVEL_MS, floorBaseY, STAIR_X } from "./constants";
import type { Booth, StaffRuntime } from "./types";
import type { Character } from "./Character";
import type { TavernScene } from "./TavernScene";

export type WorkLine = "seat" | "serve" | "cook";

/** 领座时跑堂站在客人前面（桌子在门的左边）的距离。 */
const LEAD_GAP = 36;

export class ProductionMethods {
  /** 按跑堂的有效星数换算的走路耗时（毫秒）。 */
  walkMs(this: TavernScene, e: Employee, fromX: number, toX: number): number {
    return (Math.abs(toX - fromX) / getWalkSpeed(getEffectiveStars(e, "seat"))) * 1000;
  }

  /** 员工所在楼层（只影响站位与上下楼动画）。 */
  setStaffFloor(this: TavernScene, rt: StaffRuntime, floor: number) {
    rt.floor = floor;
  }

  /** 上下楼：走到右侧楼梯口，再从目标层同侧出现。 */
  stairChange(this: TavernScene, char: Character, from: number, floor: number, onArrive: () => void) {
    if (from === floor) {
      onArrive();
      return;
    }
    char.walkTo(STAIR_X.right, floorBaseY(from) - 34, 420, () => {
      char.teleportTo(STAIR_X.right, floorBaseY(floor) - 34);
      onArrive();
    });
  }

  /** 做完一件事回到自己的站位；从楼上下来的先走楼梯回一楼。 */
  sendStaffHome(this: TavernScene, e: Employee, rt: StaffRuntime) {
    rt.task = null;
    const finish = () => {
      const home = this.staffHome(e);
      rt.char.walkTo(home.x, home.y, this.walkMs(e, rt.char.x, home.x));
    };
    if (rt.floor !== 0) {
      this.stairChange(rt.char, rt.floor, 0, () => {
        this.setStaffFloor(rt, 0);
        finish();
      });
      return;
    }
    finish();
  }

  /** 干活时从对应台词池随机说一句；force 为 false 时按概率说，头上已有气泡就不说。 */
  workSay(this: TavernScene, e: Employee, kind: WorkLine, force = false) {
    const char = this.staffRt.get(e.id)?.char;
    if (!char?.visible || char.isSpeaking()) return;
    if (!force && Math.random() >= GAME.staff.workLines.chance) return;
    const pool = GAME.staff.workLines[kind];
    char.say(pool[Math.floor(Math.random() * pool.length)]);
  }

  /** 领座：跑堂先走到门口接人，再走在客人前面领到桌边；客人落座后跑堂才离开。返回是否接了这单。 */
  startSeat(this: TavernScene, e: Employee): boolean {
    const rt = this.staffRt.get(e.id);
    if (this.settling || !rt || rt.task || this.isAway(e.id)) return false;
    const first = this.queue[0];
    if (!first?.char.arrived) return false;
    const emptyBooths = this.booths
      .map((booth, index) => ({ booth, index }))
      .filter(({ booth }) => booth.state === "empty");
    if (emptyBooths.length === 0) return false;
    // 稀客往楼上请，寻常客人先坐低层
    const hasEmpty = (floor: number) => emptyBooths.some(({ booth }) => booth.floor === floor);
    const targetFloor = isRarePatron(first.kind)
      ? hasEmpty(2) ? 2 : hasEmpty(1) ? 1 : 0
      : hasEmpty(1) ? 1 : hasEmpty(0) ? 0 : 2;
    let candidates = emptyBooths.filter(({ booth }) => booth.floor === targetFloor);
    if (candidates.length === 0) candidates = emptyBooths;
    // 不总是从最左一张开始，客人分散入座，画面更像一间活着的店
    const { booth, index: boothIndex } = candidates[Math.floor(Math.random() * candidates.length)];

    const patron = this.queue.shift()!;
    patron.char.setPatience(null);
    patron.char.setMood(isRarePatron(patron.kind) ? "cold" : "waiting");
    seatPatron(booth, patron);
    booth.patronChar = patron.char;

    const char = rt.char;
    const meetX = patron.char.x - LEAD_GAP;
    const table = this.tablePosition(boothIndex);
    const toDoor = this.walkMs(e, char.x, meetX);
    const climb = booth.floor > 0 ? 420 : 0;
    const toTable = this.walkMs(e, meetX, table.x - LEAD_GAP) + climb;
    rt.task = { kind: "seat", boothIndex, startedAt: this.time.now, duration: toDoor + toTable };
    char.walkTo(meetX, ACTOR_Y, toDoor, () => {
      if (!patron.char.active || rt.task?.boothIndex !== boothIndex) return;
      const arrive = () => {
        this.setStaffFloor(rt, booth.floor);
        char.walkTo(table.x - LEAD_GAP, table.y, toTable);
        patron.char.walkTo(table.x, table.y, toTable);
        if (isRarePatron(patron.kind)) {
          patron.char.say(patron.kind.id === "elder" ? "此子有慧根。" : "本座只等一炷香。", "cold");
        }
      };
      if (booth.floor === 0) {
        arrive();
        return;
      }
      // 领去楼上：两人一起走到楼梯口，再从目标层的楼梯出现
      let arrived = 0;
      const done = () => {
        if (++arrived === 2) arrive();
      };
      this.stairChange(char, rt.floor, booth.floor, done);
      this.stairChange(patron.char, 0, booth.floor, done);
    });
    this.workSay(e, "seat");
    return true;
  }

  finishSeat(this: TavernScene, e: Employee, rt: StaffRuntime, time: number) {
    const index = rt.task!.boothIndex;
    const booth = this.booths[index];
    if (booth && finishSeating(booth, time)) {
      playSfx("seat");
      booth.patronChar?.setSeated(true);
      this.log(`${e.name}领食客入座雅座`);
      this.staffDidWork(e);
      this.showBoothOrder(index);
    }
    this.sendStaffHome(e, rt);
  }

  /** 客人离桌：收起碗筷、站起来走出门（生气时走快些），走到门口消失。 */
  walkPatronOut(this: TavernScene, booth: Booth, kind: PatronKind | null, angry: boolean) {
    const leaver = booth.patronChar;
    booth.patronChar = undefined;
    booth.diningProp?.destroy();
    booth.diningProp = undefined;
    if (!leaver) return;
    if (this.focusChar === leaver) this.returnFromFocus();
    leaver.setDining(false);
    leaver.setSeated(false);
    // 从所在楼层走楼梯回一楼，再从门口离开
    this.stairChange(leaver, booth.floor, 0, () => {
      this.patronWalk(leaver, kind, 440, angry, () => leaver.destroy());
    });
  }

  /** 入座时在桌上方飘出这一桌的订单，避免玩家只看到队列数字变化。 */
  showBoothOrder(this: TavernScene, index: number) {
    const booth = this.booths[index];
    const table = this.tablePosition(index);
    const wish = DISHES.find((dish) => dish.id === booth.patronWish)?.name;
    const guest = booth.patronKind?.name ?? "食客";
    const cam = this.cameras.main;
    const toastX = Phaser.Math.Clamp(table.x, cam.scrollX + 150, cam.scrollX + 570);
    const toast = this.add
      .text(toastX, table.y - 170, wish ? `${guest}入座：想吃${wish}` : `${guest}入座`, {
        fontSize: "16px",
        color: "#ffe8a0",
        backgroundColor: "#1b2440",
        padding: { x: 8, y: 5 },
      })
      .setOrigin(0.5)
      .setDepth(30);
    this.tweens.add({
      targets: toast,
      y: table.y - 206,
      alpha: 0,
      duration: 1300,
      ease: "Sine.easeOut",
      onComplete: () => toast.destroy(),
    });
  }

  /** 烹饪：先接等得最久的一桌；优先做客人想吃且在菜单上的菜，否则按菜单轮转。返回是否起锅。 */
  startCook(this: TavernScene, e: Employee): boolean {
    const rt = this.staffRt.get(e.id);
    if (this.settling || !rt || rt.task || this.isAway(e.id)) return false;
    const menu = this.getMenuDishes();
    if (menu.length === 0) return false;
    const index = nextBoothToCook(this.booths);
    if (index === -1) return false;
    const booth = this.booths[index];
    // 食材已在开张时按份数扣过，这里只演做菜，不再扣料或拦截（ADR-0026）
    const cookable = menu;

    const wished = cookable.find((dish) => dish.id === booth.patronWish);
    const chosen = wished ?? cookable[this.dishCursor++ % cookable.length];
    const duration = getStaffDuration(
      getEffectiveStars(e, "cook"),
      chosen.cookMs,
      COOK_TAVERN_SHRINK_PER_LEVEL_MS,
      COOK_FLOOR_MS,
      this.level,
      getStoveSpeedFactor(this.stoveLevel),
    );
    // 神识决定这道菜的成色，只用于表演时的售价飘字
    const quality = getCookQuality(getEffectiveStars(e, "cook"));
    startCooking(booth, { dish: chosen, cookId: e.id, quality, now: this.time.now, duration });
    rt.task = { kind: "cook", boothIndex: index, startedAt: this.time.now, duration };
    this.staffDidWork(e);
    rt.char.walkTo(COOK_SPOT.x, COOK_SPOT.y, Math.min(400, duration), () => rt.char.pulse());
    this.log(`${e.name}烹制${chosen.name}（雅座 ${index + 1}）`);
    this.workSay(e, "cook");
    return true;
  }

  /** 菜做好了：放在灶台上等跑堂，掌勺的人可以接下一道。 */
  finishCook(this: TavernScene, index: number, time: number) {
    const booth = this.booths[index];
    if (!finishCooking(booth, time)) return;
    playSfx("cook");
    this.log(`${booth.currentDish?.name ?? "菜"}出锅，等跑堂传菜`);
    const cook = this.employeeById(booth.cookStaffId);
    const rt = cook && this.staffRt.get(cook.id);
    if (cook && rt?.task?.kind === "cook" && rt.task.boothIndex === index) this.sendStaffHome(cook, rt);
  }

  /** 传菜：跑堂走到灶台取菜，再端到客人桌上。返回是否接了这单。 */
  startServe(this: TavernScene, e: Employee): boolean {
    const rt = this.staffRt.get(e.id);
    if (this.settling || !rt || rt.task || this.isAway(e.id)) return false;
    const index = nextBoothToServe(this.booths);
    if (index === -1) return false;
    const booth = this.booths[index];
    startServing(booth);
    const char = rt.char;
    const table = this.tablePosition(index);
    const dropX = table.x + LEAD_GAP;
    const toStove = this.walkMs(e, char.x, COOK_SPOT.x);
    const climb = booth.floor > 0 ? 420 : 0;
    const toTable = this.walkMs(e, COOK_SPOT.x, dropX) + climb;
    rt.task = { kind: "serve", boothIndex: index, startedAt: this.time.now, duration: toStove + toTable };
    char.walkTo(COOK_SPOT.x, ACTOR_Y, toStove, () => {
      if (rt.task?.boothIndex !== index) return;
      char.setCarrying(true);
      this.stairChange(char, rt.floor, booth.floor, () => {
        this.setStaffFloor(rt, booth.floor);
        char.walkTo(dropX, table.y, toTable);
      });
    });
    this.workSay(e, "serve");
    return true;
  }

  /** 菜端上桌，客人开始用膳。 */
  finishServe(this: TavernScene, e: Employee, rt: StaffRuntime, time: number) {
    const index = rt.task!.boothIndex;
    const booth = this.booths[index];
    rt.char.setCarrying(false);
    if (booth && finishServing(booth, time, GAME.session.diningMs)) {
      booth.patronChar?.setDining(true);
      this.showDiningProp(index);
      this.staffDidWork(e);
      this.log(`${e.name}把${booth.currentDish?.name ?? "菜"}端上桌，食客开始用膳`);
      // 另一桌正在用膳时，给一次看得见的碰杯，而不是只等随机闲聊
      const other = this.booths.find((b) => b !== booth && b.state === "dining" && b.patronChar);
      const clinkA = booth.patronChar;
      const clinkB = other?.patronChar;
      if (clinkA && clinkB) {
        this.time.delayedCall(250, () => {
          if (clinkA.active && clinkB.active) this.showClink(clinkA, clinkB);
        });
      }
    }
    this.sendStaffHome(e, rt);
  }

  /** 每帧收尾到期的领座/传菜，烹饪由雅座状态推进。 */
  resolveStaffTasks(this: TavernScene, time: number) {
    for (const e of this.workforce()) {
      const rt = this.staffRt.get(e.id);
      const task = rt?.task;
      if (!rt || !task || task.kind === "cook" || time < task.startedAt + task.duration) continue;
      if (task.kind === "seat") this.finishSeat(e, rt, time);
      else this.finishServe(e, rt, time);
    }
  }
}
