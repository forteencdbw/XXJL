// 去处（ADR-0025）：营业 / 空闲 / 修炼三个基础去处，采集/闭关/护法是临时覆盖。
// 改派时如果人正在做别的事，弹窗确认中断；采集、闭关、护法的具体发起仍在各自页面。
import { ASSIGNMENT_NAMES, GATHER_COOLDOWN_MS, SHOPKEEPER_ID, formatCountdown } from "../logic";
import type { Assignment, Employee } from "../logic";
import type { TavernScene } from "./TavernScene";

export type Place = Assignment | "gathering" | "seclusion" | "guardian";

const PLACE_NAMES: Record<Place, string> = {
  idle: "空闲",
  business: "营业",
  cultivating: "修炼",
  gathering: "采集中",
  seclusion: "闭关中",
  guardian: "护法中",
};

function formatLong(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export class AssignmentMethods {
  /** 当前真正的去处：采集、闭关、护法优先于基础去处。 */
  placeOf(this: TavernScene, e: Employee): Place {
    if (this.isGathering(e.id)) return "gathering";
    if (e.cult.seclusion) return "seclusion";
    if (this.isSecluded(e.id)) return "guardian";
    return e.assignment;
  }

  placeLabel(this: TavernScene, e: Employee): string {
    return PLACE_NAMES[this.placeOf(e)];
  }

  /** 状态后面那半句：倒计时或一句说明。 */
  placeDetail(this: TavernScene, e: Employee): string {
    const now = Date.now();
    switch (this.placeOf(e)) {
      case "gathering": {
        const g = Object.values(this.gathering).find((x) => x.employeeId === e.id);
        return g ? `剩 ${formatCountdown(Math.max(0, g.startedAt + GATHER_COOLDOWN_MS - now))}` : "";
      }
      case "seclusion":
        return `出关还需 ${formatLong(e.cult.seclusion!.endsAt - now)}`;
      case "guardian": {
        const leader = this.workforce().find((o) => o.cult.seclusion?.guardians.includes(e.id));
        return leader ? `为${leader.name}护法 · ${formatLong(leader.cult.seclusion!.endsAt - now)}` : "";
      }
      case "business":
        return "在店里干活";
      case "cultivating":
        return "在法坛修炼";
      default:
        return "未安排";
    }
  }

  /** 只有修炼（含闭关）的人才涨修为；营业、空闲、采集、护法都不涨。 */
  gainsCultivation(this: TavernScene, e: Employee): boolean {
    if (e.cult.seclusion) return true;
    if (this.isGathering(e.id) || this.isSecluded(e.id)) return false;
    return e.assignment === "cultivating";
  }

  /** 当前真正能干活的人数（营业且没外出）。 */
  businessCount(this: TavernScene): number {
    return this.workforce().filter((e) => e.assignment === "business" && !this.isAway(e.id)).length;
  }

  /** 改基础去处。目标不是空闲、且人也不是空闲时，先确认中断。 */
  setAssignment(this: TavernScene, e: Employee, target: Assignment) {
    if (this.isAway(e.id)) {
      this.showHint(`${e.name}正在${this.placeLabel(e)}，回来后才能改派`);
      return;
    }
    if (e.assignment === target) return;
    const run = () => {
      this.settleAllCultivation();
      e.assignment = target;
      this.syncArraySeats();
      const rt = this.staffRt.get(e.id);
      if (rt) {
        rt.task = null;
        rt.floor = 0;
        rt.char.setCarrying(false);
        rt.char.setMeditating(false);
        const home = this.staffHome(e);
        rt.char.teleportTo(home.x, home.y);
      }
      if (e.id === SHOPKEEPER_ID && target === "business") this.notifyTask("assign");
      this.save();
      if (this.view === "cultivation") this.seatForNight();
      this.refreshBoothVisibility();
      if (this.overlay && this.overlay === this.assignmentOverlayLayer) this.buildAssignmentOverlay();
    };
    if (target === "idle" || e.assignment === "idle") {
      run();
      return;
    }
    this.showConfirm(`${e.name}正在${this.placeLabel(e)}，改派为${ASSIGNMENT_NAMES[target]}会中断当前的事。`, run);
  }

  /** 通用确认弹窗：确认后执行，取消/关页都不执行。 */
  showConfirm(this: TavernScene, text: string, onConfirm: () => void) {
    this.dismissConfirm();
    const cam = this.cameras.main;
    const holder = this.add.container(cam.scrollX, cam.scrollY).setDepth(200);
    this.confirmLayer = holder;
    holder.add(this.add.rectangle(0, 0, 760, 1280, 0x000000, 0.64).setOrigin(0, 0).setInteractive());
    holder.add(this.add.rectangle(380, 640, 620, 300, 0x14100c, 0.98).setOrigin(0.5).setStrokeStyle(2, 0xd9b45a));
    holder.add(
      this.add
        .text(380, 580, text, {
          fontSize: "20px",
          color: "#f5e6c8",
          align: "center",
          wordWrap: { width: 530, useAdvancedWrap: true },
        })
        .setOrigin(0.5),
    );
    const button = (x: number, label: string, bg: string, cb: () => void) => {
      holder.add(
        this.add
          .text(x, 716, label, { fontSize: "22px", color: "#f5e6c8", backgroundColor: bg, padding: { x: 26, y: 12 } })
          .setOrigin(0.5)
          .setInteractive({ useHandCursor: true })
          .on("pointerup", cb),
      );
    };
    button(270, "取消", "#3a3a4a", () => this.dismissConfirm());
    button(490, "确认中断", "#7a3a2a", () => {
      this.dismissConfirm();
      onConfirm();
    });
  }

  dismissConfirm(this: TavernScene) {
    this.confirmLayer?.destroy();
    this.confirmLayer = null;
  }
}
