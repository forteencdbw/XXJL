// 二级页面：指派。逐人设置营业 / 空闲 / 修炼；采集、闭关、护法在这里只显示状态和跳转。
import { ASSIGNMENT_NAMES, SHOPKEEPER_ID, getRootName } from "../../logic";
import type { Assignment } from "../../logic";
import { stageName } from "../../cultivation";
import { XIAN_FONT } from "../constants";
import type { TavernScene } from "../TavernScene";

export class AssignmentOverlayMethods {
  /** 指派页：掌柜排第一，下面每个伙计一行；每 250ms 刷新倒计时。 */
  buildAssignmentOverlay(this: TavernScene) {
    this.staffMasks.forEach((m) => m.destroy());
    this.staffMasks = [];
    const layer = this.openSubsystemPage("指派");
    this.assignmentOverlayLayer = layer;
    layer.add(
      this.add.text(40, 108, "营业 / 空闲 / 修炼在这里定。\n采集、闭关、护法在各自页面发起；改派正在做事的人会先确认中断。", {
        fontSize: "15px",
        color: "#c8b8a0",
        lineSpacing: 4,
      }),
    );
    const refreshers: (() => void)[] = [];
    this.workforce().forEach((e, i) => {
      const y = 158 + i * 112;
      const keeper = e.id === SHOPKEEPER_ID;
      layer.add(
        this.add
          .rectangle(40, y, 640, 100, keeper ? 0x2a2418 : 0x1e2636)
          .setOrigin(0, 0)
          .setStrokeStyle(1, keeper ? 0x8a6a3a : 0x3a4660),
      );
      layer.add(this.add.text(56, y + 10, keeper ? "掌柜" : e.name, { fontSize: "22px", color: keeper ? "#ffe6a8" : "#ffffff" }));
      layer.add(this.add.text(160, y + 14, stageName(e.cult), { fontSize: "17px", color: "#ffe6a8", fontFamily: XIAN_FONT }));
      layer.add(this.add.text(300, y + 14, getRootName(e.root), { fontSize: "15px", color: "#d9b45a" }));
      const status = this.add.text(56, y + 68, "", { fontSize: "16px" });
      layer.add(status);
      const place = this.placeOf(e);
      if (place === "gathering" || place === "seclusion" || place === "guardian") {
        // 外出不可改派，只能跳过去看
        this.addChip(layer, 520, y + 28, "查看 ›", "#2a3a4a", () => {
          if (place === "gathering") this.buildGatheringOverlay();
          else {
            this.cultivationFocus = e.id;
            this.cultGuardians = [];
            this.cultMeridianPills = 0;
            this.buildCultivationOverlay();
          }
        });
        refreshers.push(() => {
          if (this.overlay !== layer) return;
          if (this.placeOf(e) !== place) return this.buildAssignmentOverlay();
          status.setText(`${this.placeLabel(e)} · ${this.placeDetail(e)}`).setColor("#ffd98a");
        });
      } else {
        const chip = (x: number, target: Assignment) => {
          const on = e.assignment === target;
          this.addChip(
            layer,
            x,
            y + 28,
            ASSIGNMENT_NAMES[target],
            on ? "#5a4a1a" : "#2a2a36",
            () => this.setAssignment(e, target),
            on ? "#ffe6a8" : "#c8b8a0",
          );
        };
        chip(400, "business");
        chip(475, "idle");
        chip(550, "cultivating");
        refreshers.push(() => {
          if (this.overlay !== layer) return;
          status
            .setText(`${this.placeLabel(e)} · ${this.placeDetail(e)}`)
            .setColor(place === "cultivating" ? "#a8d8b0" : "#9aa8b8");
        });
      }
    });
    refreshers.forEach((r) => r());
    const timer = this.time.addEvent({
      delay: 250,
      loop: true,
      callback: () => (this.overlay !== layer ? timer.remove() : refreshers.forEach((r) => r())),
    });
  }
}
