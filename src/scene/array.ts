// 聚灵阵在场景这一侧：单一聚灵总值挂进读数、蒲垫指派同步、拖拽落下的即时生效。
// 纯规则在 src/array.ts；页面在 overlays/array.ts。口径见 ADR-0031。
import { arrayOutput, canPlace, cultMultiplier, geoBonus, seatedEmployees } from "../array";
import type { Cell } from "../array";
import type { Employee } from "../logic";
import type { TavernScene } from "./TavernScene";

export class ArrayMethods {
  /** 整个阵盘只算一个读数；草稿态已删除，落下即生效。 */
  arrayOutputValue(this: TavernScene): number {
    return arrayOutput(this.arrayState);
  }

  /** 只有已摆放蒲垫上的修炼者吃到加成，其余人倍率 1。 */
  arrayRateFor(this: TavernScene, e: Employee): number {
    return this.arraySeated(e.id) ? cultMultiplier(this.arrayOutputValue()) : 1;
  }

  /** 瓶颈角色的地利成数增量；闭关快照仍由 startSeclusion() 保存。 */
  arrayGeoFor(this: TavernScene, e: Employee): number {
    return this.arraySeated(e.id) ? geoBonus(this.arrayOutputValue()) : 0;
  }

  /** 蒲垫指派有效：本人还在【修炼】去处、没有外出或闭关。 */
  arraySeated(this: TavernScene, id: number): boolean {
    const e = this.employeeById(id);
    return !!e && e.assignment === "cultivating" && !this.isAway(id) && !e.cult.seclusion
      && seatedEmployees(this.arrayState).has(id);
  }

  /** 改派、闭关或外出后清掉失效指派；只清映射，不写 Employee.assignment。 */
  syncArraySeats(this: TavernScene) {
    const seats = seatedEmployees(this.arrayState);
    let changed = false;
    for (const [id, pieceId] of seats) {
      if (this.arraySeated(id)) continue;
      const piece = this.arrayState.pieces.find((p) => p.id === pieceId);
      if (piece) piece.employeeId = null;
      changed = true;
    }
    if (changed) this.save();
  }

  arrayEditable(this: TavernScene): boolean {
    return this.session === "idle" && !this.settling;
  }

  /** 松手落下：阶段 / 越界 / 重叠 → 按旧总值结清 → 生效 → 存档 → 局部刷新。 */
  arrayPlace(this: TavernScene, id: string, cell: Cell) {
    if (!this.arrayEditable()) { this.showHint("营业中或结算时不能摆阵"); return; }
    const piece = this.arrayState.pieces.find((p) => p.id === id);
    if (!piece || !canPlace(this.arrayState, id, cell, piece.rotation, this.level)) {
      this.showHint("这里放不下，或压到了别的聚灵物");
      this.refreshArrayOverlay();
      return;
    }
    this.settleAllCultivation();
    piece.cell = cell;
    this.arraySelectedId = id;
    this.save();
    this.refreshArrayOverlay();
  }

  /** 拖出阵外回收；蒲垫回收时一并撤下指派。 */
  arrayPickup(this: TavernScene, id: string) {
    if (!this.arrayEditable()) { this.showHint("营业中或结算时不能摆阵"); return; }
    const piece = this.arrayState.pieces.find((p) => p.id === id);
    if (!piece || !piece.cell) return;
    this.settleAllCultivation();
    piece.cell = null;
    piece.employeeId = null;
    this.arraySelectedId = id;
    this.save();
    this.refreshArrayOverlay();
  }

  /** 90° 四向旋转，作用于当前选中/拖起的件；不合法就保持原样。 */
  arrayRotate(this: TavernScene) {
    if (!this.arrayEditable()) { this.showHint("营业中或结算时不能摆阵"); return; }
    const id = this.arraySelectedId;
    const piece = id && this.arrayState.pieces.find((p) => p.id === id);
    if (!piece) { this.showHint("先选一件聚灵物再旋转"); return; }
    const next = (piece.rotation + 1) % 4;
    if (piece.cell && !canPlace(this.arrayState, piece.id, piece.cell, next, this.level)) {
      this.showHint("旋转后会越界或压到别的聚灵物");
      return;
    }
    this.settleAllCultivation();
    piece.rotation = next;
    this.save();
    this.refreshArrayOverlay();
  }

  /** 点蒲垫指派 / 换人 / 撤下；一人只能占一个蒲垫。 */
  arrayAssignSeat(this: TavernScene, pieceId: string, employeeId: number | null) {
    if (!this.arrayEditable()) { this.showHint("营业中或结算时不能指派"); return; }
    const piece = this.arrayState.pieces.find((p) => p.id === pieceId);
    if (!piece || piece.defId !== "cushion" || !piece.cell) return;
    if (employeeId !== null) {
      if (!this.arraySeatCandidate(employeeId)) { this.showHint("只有正在修炼的人能上蒲垫"); return; }
    }
    this.settleAllCultivation();
    if (employeeId !== null) {
      for (const p of this.arrayState.pieces) if (p.employeeId === employeeId) p.employeeId = null;
    }
    piece.employeeId = employeeId;
    this.arraySeatPick = null;
    this.save();
    this.refreshArrayOverlay();
  }

  /** 候选人：去处为【修炼】、没外出没闭关、且没占着别的蒲垫。 */
  arraySeatCandidates(this: TavernScene): Employee[] {
    const taken = seatedEmployees(this.arrayState);
    return this.workforce().filter((e) => {
      if (taken.has(e.id)) return false;
      return e.assignment === "cultivating" && !this.isAway(e.id) && !e.cult.seclusion;
    });
  }

  arraySeatCandidate(this: TavernScene, id: number): boolean {
    return this.arraySeatCandidates().some((e) => e.id === id);
  }
}
