// 员工（含掌柜）：角色生成与站位、按工作顺序派活、成长、雇佣/辞退/工资。
import { playSfx } from "../audio";
import { JOBS, JOB_NAMES, SHOPKEEPER_ID, gainExp, getEffectiveStars, getHireCost, getStaffCap, getStaffWage, getTotalStars } from "../logic";
import type { Employee, Job } from "../logic";
import { Character } from "./Character";
import { COOK_HOME, NIGHT_SEAT, NIGHT_STAFF_SEATS, SERVER_HOME } from "./constants";
import type { TavernScene } from "./TavernScene";

export class StaffMethods {
  /** 店里干活的全部人手：掌柜排第一，后面是雇来的伙计。 */
  workforce(this: TavernScene): Employee[] {
    return [this.shopkeeper, ...this.employees];
  }

  firstJob(this: TavernScene, e: Employee): Job | null {
    return e.jobs.find((j) => j.on)?.job ?? null;
  }

  /** 这个人是否正在采集点（冷却结束前不能派活、改分工或辞退）。 */
  isGathering(this: TavernScene, id: number): boolean {
    return Object.values(this.gathering).some((g) => g.employeeId === id);
  }

  /** 这个人是否在闭关或给人护法（墙钟时间到了才回店）。 */
  isSecluded(this: TavernScene, id: number): boolean {
    return this.workforce().some((e) => e.cult.seclusion && (e.id === id || e.cult.seclusion.guardians.includes(id)));
  }

  /** 不在店里：采集、闭关或护法。不能派活、辞退，也不在店里露面。 */
  isAway(this: TavernScene, id: number): boolean {
    return this.isGathering(id) || this.isSecluded(id);
  }

  /** 空闲站位：第一优先工作的区域，同区多人依次错开。 */
  staffHome(this: TavernScene, e: Employee): { x: number; y: number } {
    const job = this.firstJob(e);
    const base = job === "seat" ? SERVER_HOME : COOK_HOME;
    const sameArea = this.workforce().filter((o) => this.firstJob(o) === job);
    return { x: base.x + Math.max(0, sameArea.indexOf(e)) * 26, y: base.y };
  }

  /** 按当前名单重建伙计角色（掌柜用玩家角色）；只在打烊时调用（营业中名单锁定）。 */
  rebuildStaffChars(this: TavernScene) {
    this.staffRt.forEach((rt, id) => {
      if (id !== SHOPKEEPER_ID) rt.char.destroy();
    });
    this.staffRt.clear();
    this.staffRt.set(SHOPKEEPER_ID, { char: this.playerChar, task: null, floor: 0 });
    for (const e of this.employees) {
      const look = this.firstJob(e) === "seat" ? "server" : "cook";
      const home = this.staffHome(e);
      // 外貌（衣服/发色/发长）按这个人自己，身份道具仍按第一项分工
      const char = new Character(this, home.x, home.y, e.look.body, e.look.hair, e.look.longHair, look);
      char.displayName = e.name;
      char.setVisible(false);
      this.staffRt.set(e.id, { char, task: null, floor: 0 });
    }
    const home = this.staffHome(this.shopkeeper);
    this.playerChar.teleportTo(home.x, home.y);
    // 在外采集、闭关的人不站在店里
    for (const e of this.workforce()) if (this.isAway(e.id)) this.staffRt.get(e.id)?.char.setVisible(false);
    // 修炼视图里只有修炼的人坐在法坛
    if (this.view === "cultivation") this.seatForNight();
  }

  /** 法坛打坐：只有去处在修炼的人才坐上去，其余人隐藏。 */
  seatForNight(this: TavernScene) {
    const cultivators = this.workforce().filter((e) => !this.isAway(e.id) && e.assignment === "cultivating");
    this.workforce().forEach((e) => {
      const rt = this.staffRt.get(e.id);
      if (!rt) return;
      const i = cultivators.indexOf(e);
      const seat = i === 0 ? { dx: 0, dy: 0 } : NIGHT_STAFF_SEATS[i - 1];
      if (i < 0 || !seat) {
        rt.char.setVisible(false);
        rt.char.setMeditating(false);
        return;
      }
      rt.task = null;
      rt.floor = 0;
      rt.char.setCarrying(false);
      rt.char.teleportTo(NIGHT_SEAT.x + seat.dx, NIGHT_SEAT.y + seat.dy);
      rt.char.setScale(seat.dx > 0 ? -1 : 1, 1);
      rt.char.setMeditating(true);
      rt.char.setVisible(true);
      // 越靠后越低一层，前排压住后排
      rt.char.setDepth(20 + seat.dy / 100);
    });
  }

  /** 雇来的伙计的角色（不含掌柜）。 */
  staffChars(this: TavernScene): Character[] {
    return this.employees.flatMap((e) => this.staffRt.get(e.id)?.char ?? []);
  }

  employeeById(this: TavernScene, id: number | null): Employee | undefined {
    return id === null ? undefined : this.workforce().find((e) => e.id === id);
  }

  /** 干完一件活得经验，升级时写进见闻录。 */
  staffDidWork(this: TavernScene, e: Employee) {
    if (gainExp(e)) this.log(`${e.name}升到 ${e.level} 级，营业结束后可去伙计页加点`);
  }

  /** 空闲的人按自己的工作顺序，从上往下取第一件能做的事。跑堂先传菜再领座。 */
  assignStaffWork(this: TavernScene) {
    const team = this.workforce().filter((e) => e.assignment === "business" && !this.isAway(e.id));
    // 没人勾跑堂时人人兜底，避免客人卡在门口、菜凉在灶台上
    const noRunner = !team.some((e) => e.jobs.some((j) => j.job === "seat" && j.on));
    const jobsOf = (e: Employee) => {
      const jobs = e.jobs.filter((j) => j.on).map((j) => j.job);
      if (noRunner) jobs.push("seat");
      return jobs;
    };
    // 按顺位一轮轮派：先让把这项排第一的人接，同一顺位里属性高的先接——专门的厨子不会被掌柜抢走活
    for (let rank = 0; rank < JOBS.length + 1; rank++) {
      const idle = team
        .filter((e) => !this.staffRt.get(e.id)?.task && jobsOf(e)[rank] !== undefined)
        .sort((a, b) => getEffectiveStars(b, jobsOf(b)[rank]) - getEffectiveStars(a, jobsOf(a)[rank]));
      for (const e of idle) {
        if (this.staffRt.get(e.id)?.task) continue;
        const job = jobsOf(e)[rank];
        if (job === "seat") this.startServe(e) || this.startSeat(e);
        else if (job === "cook") this.startCook(e);
      }
    }
  }

  /** 一句话说明当前分工：每项工作有几人在做，没人做菜时提醒营业会卡住。 */
  staffSummaryHint(this: TavernScene): string {
    const team = this.workforce().filter((e) => e.assignment === "business" && !this.isAway(e.id));
    if (team.length === 0) return "还没有人当班 · 去【指派】安排";
    const count = (job: Job) => team.filter((e) => e.jobs.some((j) => j.job === job && j.on)).length;
    const parts = JOBS.map((job) => `${JOB_NAMES[job]} ${count(job)} 人`).join(" · ");
    if (count("cook") === 0) return `${parts}（没人做菜，客人会一直等）`;
    if (count("seat") === 0) return `${parts}（没人跑堂，由所有人兜底）`;
    return parts;
  }

  hireStaff(this: TavernScene, c: Employee) {
    if (!this.canManage()) {
      this.staffNotice = "营业结束后才能雇人";
      this.staffNoticeGood = false;
      return;
    }
    const cap = getStaffCap(this.level);
    const cost = getHireCost(c);
    if (this.employees.length >= cap) {
      this.staffNotice = `人手已满（${cap} 人），扩建酒楼可多雇`;
      this.staffNoticeGood = false;
      return;
    }
    // 负余额下不能雇人，必须现金充足
    if (this.coins < cost) {
      this.staffNotice = `灵石不足，雇${c.name}需 ${cost} 灵石`;
      this.staffNoticeGood = false;
      return;
    }
    this.coins -= cost;
    this.displayedCoins = this.coins;
    this.candidates = this.candidates.filter((o) => o !== c);
    // 候选人在招聘页挂着的时间不算修炼，入职才开始
    c.cult.settledAt = Date.now();
    this.employees.push(c);
    this.rebuildStaffChars();
    this.notifyTask("hire");
    this.save();
    this.staffNotice = `已雇${c.name}（${cost} 灵石）· 去【指派】安排去处`;
    this.staffNoticeGood = true;
    playSfx("upgrade");
    this.log(`雇到${c.name}，去【指派】安排去处`);
  }

  /** 准备阶段辞退：当天不付工资，也不给遣散费。掌柜不能辞退。 */
  fireStaff(this: TavernScene, e: Employee) {
    if (!this.canManage()) {
      this.staffNotice = "营业结束后才能辞退";
      this.staffNoticeGood = false;
      return;
    }
    if (e.id === SHOPKEEPER_ID) return;
    if (this.isAway(e.id)) {
      this.staffNotice = `${e.name}${this.isGathering(e.id) ? "正在采集" : "正在闭关或护法"}，回店后才能辞退`;
      this.staffNoticeGood = false;
      return;
    }
    this.employees = this.employees.filter((o) => o !== e);
    if (this.mentee === e.id) this.mentee = null;
    this.pendingFireId = null;
    this.rebuildStaffChars();
    this.save();
    this.staffNotice = `${e.name}已离店`;
    this.staffNoticeGood = true;
    this.log(`辞退了${e.name}`);
  }

  /** 按当前属性结算伙计当日工资（掌柜不领）；可以扣成负数，负数表示欠款。 */
  settleWages(this: TavernScene): { name: string; stars: number; wage: number }[] {
    const details = this.employees.map((e) => ({ name: e.name, stars: getTotalStars(e), wage: getStaffWage(e) }));
    const total = details.reduce((sum, d) => sum + d.wage, 0);
    this.coins -= total;
    this.displayedCoins = this.coins;
    return details;
  }
}
