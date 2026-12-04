// 二级页面：伙计名单（勾选/排序/辞退）与招聘。
import Phaser from "phaser";
import { playSfx } from "../../audio";
import { GAME } from "../../config";
import { getEffectiveStars, getExpToNext, getHireCost, getRootBonus, getRootName, getStaffCap, getStaffWage, getTotalStars, JOB_ELEMENT, JOB_NAMES, JOB_STAT, JOBS, ELEMENT_NAMES, formatCountdown, moveJobUp, rollCandidateBatch, SHOPKEEPER_ID, spendStatPoint, STAT_NAMES, STATS, GATHER_COOLDOWN_MS } from "../../logic";
import type { Employee, Stat } from "../../logic";
import { Character } from "../Character";
import { SCREEN_W } from "../constants";
import { hasCoinToken, StoneText } from "../stoneText";

/** 头像下的小字：灵根档位。 */
const ROOT_TIER = ["", "天灵根", "双灵根", "三灵根", "四灵根", "五行杂灵根"];
import type { TavernScene } from "../TavernScene";

export class StaffOverlayMethods {
  /** 星条：10 格，亮格数 = 星数，后跟数字。 */
  addStarBar(this: TavernScene, layer: Phaser.GameObjects.Container, x: number, y: number, stat: Stat, stars: number) {
    layer.add(this.add.text(x, y, STAT_NAMES[stat], { fontSize: "15px", color: "#d8c8a0" }));
    for (let k = 0; k < GAME.staff.maxStars; k++) {
      layer.add(
        this.add.rectangle(x + 40 + k * 12, y + 3, 10, 12, k < stars ? 0xffd25a : 0x3a3a46).setOrigin(0, 0),
      );
    }
    layer.add(this.add.text(x + 40 + GAME.staff.maxStars * 12 + 4, y, `${stars}`, { fontSize: "15px", color: "#ffffff" }));
  }

  addChip(
    this: TavernScene,
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    label: string,
    bg: string,
    onTap: () => void,
    color = "#ffffff",
  ) {
    const onTapHandler = () => {
      playSfx("click");
      onTap();
    };
    if (hasCoinToken(label)) {
      layer.add(
        new StoneText(this, x, y, label, {
          fontSize: "18px",
          color,
          backgroundColor: bg,
          padding: { x: 10, y: 6 },
        })
          .makeInteractive()
          .on("pointerup", onTapHandler),
      );
      return;
    }
    layer.add(
      this.add
        .text(x, y, label, { fontSize: "18px", color, backgroundColor: bg, padding: { x: 10, y: 6 } })
        .setInteractive({ useHandCursor: true })
        .on("pointerup", onTapHandler),
    );
  }

  staffOverlayLayer(this: TavernScene, title: string): Phaser.GameObjects.Container {
    const layer = this.openSubsystemPage(title);
    if (this.staffNotice) {
      const style: Phaser.Types.GameObjects.Text.TextStyle = {
        fontSize: "16px",
        color: this.staffNoticeGood ? "#9fe870" : "#ff9a8a",
      };
      layer.add(
        hasCoinToken(this.staffNotice)
          ? new StoneText(this, 40, 154, this.staffNotice, style)
          : this.add.text(40, 154, this.staffNotice, style),
      );
    }
    if (!this.canManage()) {
      layer.add(
        this.add
          .text(360, 1124, "营业中只读 · 打烊结算后才能改动", {
            fontSize: "16px",
            color: "#ff9a8a",
          })
          .setOrigin(0.5),
      );
    }
    return layer;
  }

  /** 二级页面：员工名单。每人一行精简信息，点进去看详情、加点、调分工。 */
  buildStaffOverlay(this: TavernScene) {
    const layer = this.staffOverlayLayer("伙计");
    const cap = getStaffCap(this.level);
    layer.add(
      this.add.text(40, 108, `${this.staffSummaryHint()}\n点人物：看详情、加属性点、调分工`, {
        fontSize: "15px",
        color: "#e0c060",
        wordWrap: { width: 640 },
      }),
    );
    this.addChip(layer, 330, 62, "去【指派】", "#3a4a5a", () => this.buildAssignmentOverlay());
    this.addChip(layer, 470, 62, `招聘（已雇 ${this.employees.length}/${cap}）`, "#3a5a3a", () => {
      this.staffNotice = "";
      this.buildRecruitOverlay();
    });

    this.workforce().forEach((e, i) => {
      const y = 184 + i * 118;
      const keeper = e.id === SHOPKEEPER_ID;
      layer.add(
        this.add
          .rectangle(40, y, 640, 112, keeper ? 0x2a2418 : 0x1e2636)
          .setOrigin(0, 0)
          .setStrokeStyle(1, keeper ? 0x8a6a3a : 0x3a4660)
          .setInteractive({ useHandCursor: true })
          .on("pointerup", () => {
            playSfx("click");
            this.staffNotice = "";
            this.pendingFireId = null;
            this.buildStaffDetail(e);
          }),
      );
      layer.add(this.add.text(56, y + 10, e.name, { fontSize: "22px", color: keeper ? "#ffe6a8" : "#ffffff" }));
      layer.add(this.add.text(160, y + 14, `${e.level} 级 · ${getRootName(e.root)}`, { fontSize: "17px", color: "#d9b45a" }));
      const order = e.jobs.filter((slot) => slot.on).map((slot, k) => `${k + 1}.${JOB_NAMES[slot.job]}`);
      const place = this.placeOf(e);
      const away = place === "gathering" || place === "seclusion" || place === "guardian";
      const line = away
        ? `${this.placeLabel(e)} · ${this.placeDetail(e)}`
        : e.assignment === "business"
          ? order.length
            ? `营业 · ${order.join("  ")}`
            : "营业 · 没有分工"
          : `${this.placeLabel(e)} · 不干活`;
      layer.add(
        this.add.text(56, y + 46, line, {
          fontSize: "17px",
          color: away ? "#ffd98a" : e.assignment === "business" ? (order.length ? "#b8d8c8" : "#ff9a8a") : "#9aa8b8",
        }),
      );
      layer.add(
        new StoneText(this, 56, y + 78, keeper ? "不领工资 · 不能辞退" : `日薪 ${getStaffWage(e)} 灵石`, {
          fontSize: "15px",
          color: "#bbbbbb",
        }),
      );
      if (e.statPoints > 0) {
        layer.add(
          this.add
            .text(664, y + 14, `可加点 ${e.statPoints}`, { fontSize: "16px", color: "#1a120c", backgroundColor: "#ffd25a", padding: { x: 8, y: 4 } })
            .setOrigin(1, 0),
        );
      }
      layer.add(this.add.text(664, y + 72, "详情 ›", { fontSize: "16px", color: "#8a9aac" }).setOrigin(1, 0));
    });

  }

  /** 二级页面：一个人的详情。灵根、经验、五项属性与加点、工作勾选与顺序、辞退。 */
  buildStaffDetail(this: TavernScene, e: Employee) {
    const layer = this.staffOverlayLayer(e.name);
    const keeper = e.id === SHOPKEEPER_ID;
    const away = Object.values(this.gathering).find((g) => g.employeeId === e.id);
    const editable = this.canManage() && !away;
    this.addChip(layer, 560, 62, "返回名单", "#33405a", () => {
      this.pendingFireId = null;
      this.staffNotice = "";
      this.buildStaffOverlay();
    });
    layer.add(
      new StoneText(this, 40, 108, `${getRootName(e.root)} · ${keeper ? "不领工资 · 不能辞退" : `日薪 ${getStaffWage(e)} 灵石`}`, {
        fontSize: "18px",
        color: "#d9b45a",
      }),
    );
    const maxed = e.level >= GAME.staff.maxLevel;
    const need = getExpToNext(e.level);
    layer.add(
      this.add.text(40, 136, `${e.level} 级 · ${maxed ? "已满级" : `经验 ${e.exp}/${need}`}${e.statPoints > 0 ? ` · 可加点 ${e.statPoints}` : ""}`, {
        fontSize: "17px",
        color: e.statPoints > 0 ? "#ffd25a" : "#c8b8a0",
      }),
    );
    if (away) {
      layer.add(
        this.add.text(40, 160, `采集中 · 剩 ${formatCountdown(Math.max(0, away.startedAt + GATHER_COOLDOWN_MS - Date.now()))} 归队，期间不能调分工或辞退`, {
          fontSize: "15px",
          color: "#ffd98a",
        }),
      );
    }

    STATS.forEach((stat, i) => {
      const y = 186 + i * 92;
      layer.add(this.add.rectangle(40, y, 640, 84, 0x1e2636).setOrigin(0, 0).setStrokeStyle(1, 0x3a4660));
      this.addStarBar(layer, 56, y + 14, stat, e.stars[stat]);
      const job = JOBS.find((j) => JOB_STAT[j] === stat);
      const bonus = job ? getRootBonus(e, job) : 0;
      const effect =
        stat === "jiyuan"
          ? "管采集产量（机缘越高，每次采得越多）"
          : !job
            ? "留给修行，暂无经营作用"
            : `管${JOB_NAMES[job]}${bonus > 0 ? ` · ${ELEMENT_NAMES[JOB_ELEMENT[job]]}灵根 +${bonus}，按 ${getEffectiveStars(e, job)} 星算` : ""}`;
      layer.add(this.add.text(56, y + 48, effect, { fontSize: "15px", color: bonus > 0 ? "#9fe870" : "#a8b8c8" }));
      if (editable && e.statPoints > 0 && e.stars[stat] < GAME.staff.maxStars) {
        this.addChip(layer, 616, y + 22, "+", "#7a5a1a", () => {
          if (spendStatPoint(e, stat)) this.onRosterChanged(e);
        });
      }
    });

    layer.add(this.add.text(40, 660, "工作顺序（点勾选做不做，↑ 调先后）", { fontSize: "17px", color: "#e0c060" }));
    if (editable) {
      e.jobs.forEach((slot, k) => {
        const x = 40 + k * 215;
        this.addChip(
          layer,
          x,
          696,
          `${slot.on ? "✓" : "　"} ${k + 1}.${JOB_NAMES[slot.job]}`,
          slot.on ? "#3f6a3f" : "#3a3a3a",
          () => {
            slot.on = !slot.on;
            this.onRosterChanged(e);
          },
          slot.on ? "#ffffff" : "#888888",
        );
        if (k > 0) {
          this.addChip(layer, x + 128, 696, "↑", "#33405a", () => {
            moveJobUp(e, k);
            this.onRosterChanged(e);
          });
        }
      });
    } else {
      const order = e.jobs.filter((slot) => slot.on).map((slot, k) => `${k + 1}.${JOB_NAMES[slot.job]}`);
      layer.add(
        this.add.text(40, 696, order.length ? order.join("  ") : "没有分工", {
          fontSize: "18px",
          color: order.length ? "#b8d8c8" : "#ff9a8a",
        }),
      );
    }

    if (!keeper && editable) {
      const confirming = this.pendingFireId === e.id;
      this.addChip(layer, 40, 770, confirming ? "确认辞退" : "辞退", confirming ? "#8a2a2a" : "#4a2a2a", () => {
        if (confirming) {
          this.fireStaff(e);
          this.buildStaffOverlay();
        } else {
          this.pendingFireId = e.id;
          this.buildStaffDetail(e);
        }
      });
    }

  }

  /** 改了分工或加了点：重排站位并存档，留在详情页。 */
  onRosterChanged(this: TavernScene, e: Employee) {
    if (!this.canManage()) {
      this.showHint("营业结束后才能调整分工");
      return;
    }
    this.pendingFireId = null;
    this.rebuildStaffChars();
    this.notifyTask("job_change");
    this.save();
    this.buildStaffDetail(e);
  }

  /** 候选人按天刷新；同一天读档后还是同一批。营业中只读，不刷新。 */
  ensureCandidates(this: TavernScene, force = false) {
    if (!this.canManage()) return;
    if (!force && this.candidatesDay === this.day) return;
    this.candidatesDay = this.day;
    const used = new Set(this.employees.map((e) => e.name));
    const batch = rollCandidateBatch(this.nextStaffId, GAME.staff.candidatesPerDay, this.recruitPity, Math.random);
    this.nextStaffId += batch.candidates.length;
    this.recruitPity = batch.pity;
    this.candidates = batch.candidates.map((c) => {
      // 同名会让见闻录分不清是谁，撞名就换一个还没用过的
      if (used.has(c.name)) c.name = GAME.staff.names.find((n) => !used.has(n)) ?? c.name;
      used.add(c.name);
      return c;
    });
    this.save();
  }

  /** 头像：放大后只露头肩，用几何遮罩裁成方框；选中描金边。 */
  addHeadshot(
    this: TavernScene,
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    size: number,
    e: Employee,
    selected: boolean,
    onTap: () => void,
  ) {
    layer.add(
      this.add
        .rectangle(x, y, size, size, 0x1a2230)
        .setStrokeStyle(selected ? 3 : 1, selected ? 0xffe6a8 : 0x3a4660)
        .setInteractive({ useHandCursor: true })
        .on("pointerup", onTap),
    );
    // 头直径约 22（含发髻约 40），缩放后把头顶到下巴放进框里
    const scale = size / 46;
    const char = new Character(this, x, y + 21 * scale, e.look.body, e.look.hair, e.look.longHair, "server");
    char.usePixelArt(false);
    char.setScale(scale).disableInteractive();
    // 遮罩不能挂在 layer 里（invisible 的 Graphics 不参与遮罩渲染），单独记着，重画时销毁
    const maskG = this.add.graphics().setVisible(false);
    maskG.fillStyle(0xffffff, 1).fillRect(layer.x + x - size / 2, layer.y + y - size / 2, size, size);
    char.setMask(maskG.createGeometryMask());
    this.staffMasks.push(maskG);
    layer.add(char);
    layer.add(
      this.add
        .text(x, y + size / 2 + 8, ROOT_TIER[e.root.length], { fontSize: "14px", color: selected ? "#ffe6a8" : "#9aa8b8" })
        .setOrigin(0.5, 0),
    );
  }

  /** 二级页面：招聘。上面一排头像选人，下面是选中者的全身像与属性。 */
  buildRecruitOverlay(this: TavernScene, index = 0) {
    this.staffMasks.forEach((m) => m.destroy());
    this.staffMasks = [];
    this.ensureCandidates();
    const layer = this.staffOverlayLayer("招聘");
    const cap = getStaffCap(this.level);
    const full = this.employees.length >= cap;
    const editable = this.canManage();
    const picked = Math.min(Math.max(0, index), Math.max(0, this.candidates.length - 1));

    layer.add(
      this.add.text(
        40,
        100,
        full ? `人手已满（${this.employees.length}/${cap}），先辞退一位或扩建酒楼` : `已雇 ${this.employees.length}/${cap} · 每天来一批新面孔`,
        { fontSize: "16px", color: full ? "#ff9a8a" : "#e0c060" },
      ),
    );
    layer.add(
      this.add.text(40, 126, `再刷 ${Math.max(0, GAME.staff.pityBatches - this.recruitPity)} 批内必出天灵根`, {
        fontSize: "14px",
        color: "#8a9aac",
      }),
    );

    if (this.candidates.length === 0) {
      layer.add(this.add.text(360, 480, "今天的候选人都雇走了", { fontSize: "20px", color: "#888888" }).setOrigin(0.5));
    } else {
      const count = this.candidates.length;
      const size = 96;
      const gap = 24;
      const totalW = count * size + (count - 1) * gap;
      this.candidates.forEach((c, i) => {
        const x = (SCREEN_W - totalW) / 2 + size / 2 + i * (size + gap);
        this.addHeadshot(layer, x, 230, size, c, i === picked, () => {
          playSfx("click");
          this.buildRecruitOverlay(i);
        });
      });
    }

    const c = this.candidates[picked];
    if (c) {
      // 左：全身像（含左右切换箭头）
      layer.add(this.add.rectangle(40, 320, 260, 480, 0x141a24).setOrigin(0, 0).setStrokeStyle(1, 0x3a4660));
      const body = new Character(this, 170, 600, c.look.body, c.look.hair, c.look.longHair, "server");
      body.usePixelArt(false);
      body.setScale(3.6).disableInteractive();
      layer.add(body);
      if (this.candidates.length > 1) {
        const arrow = (x: number, label: string, step: number) =>
          layer.add(
            this.add
              .text(x, 560, label, { fontSize: "40px", color: "#c8b8a0" })
              .setOrigin(0.5)
              .setInteractive({ useHandCursor: true })
              .on("pointerup", () => {
                playSfx("click");
                const n = this.candidates.length;
                this.buildRecruitOverlay((picked + step + n) % n);
              }),
          );
        arrow(64, "‹", -1);
        arrow(276, "›", 1);
      }

      // 右：姓名、灵根、五行属性、对口加成、雇佣
      layer.add(this.add.rectangle(320, 320, 360, 44, 0x1e2636).setOrigin(0, 0).setStrokeStyle(1, 0x3a4660));
      layer.add(this.add.text(336, 330, `${c.name} · ${getRootName(c.root)}`, { fontSize: "20px", color: "#ffffff" }));
      STATS.forEach((stat, k) => this.addStarBar(layer, 340, 386 + k * 46, stat, c.stars[stat]));
      const affinity = JOBS.filter((job) => getRootBonus(c, job) > 0).map(
        (job) => `${JOB_NAMES[job]} +${getRootBonus(c, job)} 星`,
      );
      layer.add(
        this.add.text(340, 620, affinity.length ? `灵根对口：${affinity.join(" / ")}` : "灵根不对口任何工作", {
          fontSize: "15px",
          color: affinity.length ? "#9fe870" : "#8a9aac",
        }),
      );
      const cost = getHireCost(c);
      layer.add(this.add.rectangle(320, 650, 360, 150, 0x1e2636).setOrigin(0, 0).setStrokeStyle(1, 0x3a4660));
      layer.add(
        new StoneText(
          this,
          340,
          664,
          `总 ${getTotalStars(c)} 星 · 日薪 ${getStaffWage(c)} 灵石
雇佣费 ${cost} 灵石`,
          {
            fontSize: "16px",
            color: "#bbbbbb",
            lineSpacing: 6,
          },
        ),
      );
      this.addChip(layer, 340, 740, full || this.coins < cost || !editable ? "雇佣" : `雇佣 ${cost} 灵石`, full || this.coins < cost || !editable ? "#3a3a3a" : "#3a5a3a", () => {
        this.hireStaff(c);
        // 雇走的人从列表消失，停在同一个位置上继续看下一位
        this.buildRecruitOverlay(picked);
      });
    }

    const refreshCost = GAME.staff.refreshCost;
    this.addChip(layer, 40, 850, `换一批（${refreshCost} 灵石）`, editable ? "#33405a" : "#3a3a3a", () => {
      if (!this.canManage()) {
        this.staffNotice = "营业结束后才能换一批";
        this.staffNoticeGood = false;
      } else if (this.coins < refreshCost) {
        this.staffNotice = `灵石不足，换一批需 ${refreshCost} 灵石`;
        this.staffNoticeGood = false;
      } else {
        this.coins -= refreshCost;
        this.displayedCoins = this.coins;
        this.ensureCandidates(true);
        this.staffNotice = "";
      }
      this.buildRecruitOverlay();
    });
    this.addChip(layer, 520, 850, "返回伙计", "#33405a", () => {
      this.staffNotice = "";
      this.buildStaffOverlay();
    });
  }
}
