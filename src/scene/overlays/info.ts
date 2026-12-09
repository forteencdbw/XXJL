// 二级页面：玩法说明、账簿成就、存档导入导出。
import { getAchievements } from "../../logic";
import { REALMS } from "../../cultivation";
import { parseSave } from "../../save";
import { CODE_PREFIX, decodeSaveCode, encodeSaveCode } from "../../savecode";
import { SAVE_KEY } from "../constants";
import { StoneText } from "../stoneText";
import type { TavernScene } from "../TavernScene";

export class InfoOverlayMethods {
  /** 玩法说明：新档第一次进门自动弹出，也可随时从「玩法」按钮打开。 */
  showHelp(this: TavernScene) {
    const layer = this.openSubsystemPage("灵膳楼 · 掌柜须知");
    layer.add(
      this.add.text(40, 142, "你是被逐出师门的散修，带着一口旧锅，在青云镇外支起「灵膳楼」。", {
        fontSize: "17px",
        color: "#c8b8a0",
        fontStyle: "italic",
        wordWrap: { width: 640 },
      }),
    );
    layer.add(
      this.add.text(40, 176, "白天营生，夜里修行；主界面各有入口，随时切换。", {
        fontSize: "17px",
        color: "#c8b8a0",
        fontStyle: "italic",
      }),
    );
    layer.add(this.add.rectangle(40, 218, 640, 2, 0x8a6a3a).setOrigin(0, 0));
    const lines = [
      "营业前：去【指派】安排谁营业、谁修炼、谁空闲；派人采集食材、雇伙计、营造升级、选菜单，然后「开始营业」。",
      "食材只能靠采集：主界面【采集】里选采集点、选一种食材、再点一名空闲伙计，立刻到手；该点冷却 5 分钟（现实时间），伙计冷却结束自动归队。",
      "营业中：门口排队 → 跑堂领座 → 掌勺做菜 → 跑堂传菜 → 用膳结账。每道菜起锅时扣它配方里的食材。",
      "被指派到营业的掌柜和伙计，按「伙计」页的勾选与顺序自动干活；你负责排人、选菜单和派人采集。",
      "每人有灵根和五项属性：根骨管跑堂、神识管烹饪、机缘管采集产量；火、水灵根分别让烹饪、跑堂多算几星。",
      "员工采集、闭关、护法期间不能干活、不能改派或辞退；营业中派走一个人就是实打实少一个人手。改派正在做事的人会先弹确认，采集、闭关、护法本身不能中途打断。",
      "【仓库】的「食材」页能看每种食材的库存与介绍；状态栏不再显示库存。",
      "干活攒经验，升级得属性点，准备阶段到「伙计」页点人物加点。",
      "营业中可左右拖动画面，查看门外排队与空地。",
      "开张后进入固定倒计时，可以切回主界面或去修炼，店里由伙计照常运转；倒计时归零即打烊，未结账的客人不计收入。",
      "打开任何页面都不会暂停营业；打烊后到结算前管理只读，点开【营业】结算才领奖励、天数 +1。",
      "天色与天气按现实时间变化，只做氛围，不影响玩法。",
      "客人想吃的菜在今日菜单上才端得对：端对 +50%，端错只付半价。",
      "只有被指派到【修炼】或正在闭关的人，修为才随现实时间增长，关掉游戏也照涨；营业、空闲、采集、护法期间不涨。大境界要在「修为」页闭关突破，成数越高越稳，失败不掉修为但会经脉受损。",
      "【聚灵阵】在修炼视图副屏：把聚灵物拖进阵盘格子，可 90° 旋转、不可重叠；蒲垫拖进阵中并指派一名修炼者后形成受益位。整个阵盘只算一个聚灵总值，由每个聚灵物各自的聚灵效果逐件叠加，折成全员共享的修炼加成与突破地利。摆放即时生效、不收灵石，营业中只读。",
      "每天一个目标，达成有额外灵石；欠债期间不能扩建雇人，常客也不来。",
      "「账簿」看成绩、「存档」备份；缺灵石可去灵石商行借小借。",
    ];
    // 中文没有空格，要开 useAdvancedWrap 才会折行；折行后按实际高度往下排
    let y = 250;
    for (const line of lines) {
      const text = this.add.text(40, y, line, {
        fontSize: "17px",
        color: "#dddddd",
        wordWrap: { width: 640, useAdvancedWrap: true },
        lineSpacing: 6,
      });
      layer.add(text);
      y += text.height + 16;
    }
  }

  /** 二级页面：账簿。跨周目累计数据、本机最高记录与成就。 */
  buildRecordOverlay(this: TavernScene) {
    const layer = this.openSubsystemPage("账簿");
    const meta = this.meta;
    const realmName = REALMS[Math.min(Math.max(0, meta.peakRealm), REALMS.length - 1)].name;
    const stats = [
      `累计营业 ${meta.days} 日`,
      `累计食客 ${meta.served} 位`,
      `累计收益 ${meta.revenue} 灵石`,
      `单日最高 ${meta.bestRevenue} 灵石`,
      `单日最多 ${meta.bestServed} 位食客`,
      `累计服务 ${meta.served} 位食客`,
      `掌柜最高境界 ${realmName}`,
    ];
    stats.forEach((line, i) => {
      layer.add(new StoneText(this, 40, 126 + i * 30, line, { fontSize: "18px", color: "#dddddd" }));
    });
    layer.add(this.add.text(400, 126, "本机单日榜", { fontSize: "18px", color: "#ffd98a" }));
    if (this.meta.topDays.length === 0) {
      layer.add(this.add.text(400, 160, "尚无记录", { fontSize: "14px", color: "#777777" }));
    } else {
      this.meta.topDays.forEach((record, i) => {
        layer.add(
          new StoneText(this, 400, 158 + i * 26, `${i + 1}. 第${record.day}日 · Lv${record.level} · ${record.revenue} 灵石`, {
            fontSize: "14px",
            color: i === 0 ? "#ffd98a" : "#bbbbbb",
          }),
        );
      });
    }

    const achievements = getAchievements(meta, this.ascensions);
    const unlocked = achievements.filter((item) => item.unlocked).length;
    layer.add(
      this.add.text(40, 352, `成就 ${unlocked}/${achievements.length}`, { fontSize: "20px", color: "#ffd98a" }),
    );
    achievements.forEach((item, i) => {
      const y = 392 + i * 32;
      layer.add(
        this.add.text(48, y, `${item.unlocked ? "✓" : "○"} ${item.name}`, {
          fontSize: "16px",
          color: item.unlocked ? "#9fdf6a" : "#777777",
        }),
      );
      layer.add(
        new StoneText(this, 236, y + 1, item.desc, {
          fontSize: "14px",
          color: item.unlocked ? "#bbbbbb" : "#666666",
        }),
      );
    });

  }

  /** 存档弹窗的关闭动作：「关闭」按钮、点遮罩与 ESC 共用。 */
  closeSaveDialog(this: TavernScene) {
    document.getElementById("save-dialog")?.remove();
  }

  /** 导出/导入存档。用浏览器原生输入框承载长文本（Phaser 没有文本输入控件）。 */
  openSaveDialog(this: TavernScene, mode: "export" | "import") {
    this.closeSaveDialog();
    const overlay = document.createElement("div");
    const close = () => this.closeSaveDialog();
    overlay.id = "save-dialog";
    overlay.style.cssText =
      "position:fixed;inset:0;z-index:1000;background:rgba(0,0,0,.82);display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;font-family:system-ui,sans-serif;";
    const panel = document.createElement("div");
    panel.style.cssText =
      "width:min(92vw,560px);background:#1b2440;border:2px solid #3f5a7a;border-radius:10px;padding:18px;color:#fff;box-sizing:border-box;";
    const title = document.createElement("div");
    title.textContent = mode === "export" ? "导出存档" : "导入存档";
    title.style.cssText = "font-size:22px;color:#ffd98a;margin-bottom:8px;";
    const hint = document.createElement("div");
    hint.textContent =
      mode === "export"
        ? "复制整段导出码保存。换设备或清空浏览器后，在这里选「导入存档」恢复。"
        : `粘贴 ${CODE_PREFIX} 开头的导出码。导入会覆盖本机当前进度。`;
    hint.style.cssText = "font-size:14px;color:#bbbbbb;line-height:1.5;margin-bottom:10px;";
    const textarea = document.createElement("textarea");
    textarea.value = mode === "export" ? encodeSaveCode(this.buildSaveData()) : "";
    textarea.readOnly = mode === "export";
    textarea.placeholder = mode === "import" ? "在这里粘贴导出码" : "";
    textarea.style.cssText =
      "width:100%;height:170px;box-sizing:border-box;background:#0e1524;color:#cfe2ff;border:1px solid #3f5a7a;border-radius:6px;padding:10px;font-family:monospace;font-size:12px;resize:none;";
    const status = document.createElement("div");
    status.style.cssText = "min-height:20px;font-size:13px;color:#ff9a8a;margin:6px 0;";
    const row = document.createElement("div");
    row.style.cssText = "display:flex;gap:10px;flex-wrap:wrap;";

    const button = (label: string, primary: boolean, onClick: () => void, disabled = false) => {
      const btn = document.createElement("button");
      btn.textContent = label;
      btn.disabled = disabled;
      btn.style.cssText = `flex:1;min-width:110px;padding:12px;border-radius:6px;border:0;font-size:16px;cursor:pointer;background:${
        primary ? "#3f6a3f" : "#3a3a3a"
      };color:#fff;${disabled ? "opacity:.45;cursor:default;" : ""}`;
      btn.addEventListener("click", onClick);
      row.appendChild(btn);
    };

    if (mode === "export") {
      button("复制导出码", true, () => {
        textarea.focus();
        textarea.select();
        const done = () => {
          status.style.color = "#9fe870";
          status.textContent = "已复制到剪贴板";
        };
        const fallback = () => {
          try {
            document.execCommand("copy");
            done();
          } catch {
            status.style.color = "#ff9a8a";
            status.textContent = "复制失败，请手动全选复制";
          }
        };
        if (navigator.clipboard?.writeText) navigator.clipboard.writeText(textarea.value).then(done, fallback);
        else fallback();
      });
    } else {
      button("确认导入", true, () => {
        // 与读档同一套校验：坏数据、旧版本都在这里挡住
        const data = parseSave(decodeSaveCode(textarea.value));
        if (!data) {
          status.textContent = "导出码无效或版本不匹配（只认 LS8. 开头的码，旧码已作废）";
          return;
        }
        try {
          localStorage.setItem(SAVE_KEY, JSON.stringify(data));
          // 禁止 beforeunload 用当前内存状态覆盖刚导入的存档
          this.suppressSave = true;
          location.reload();
        } catch {
          status.textContent = "无法写入本地存档（浏览器存储不可用）";
        }
      });
    }
    // 导入会刷新页面，营业中或待结算时导入会丢掉本局进度
    const lockImport = mode === "export" && this.session !== "idle";
    button(
      lockImport ? "打烊后再导入" : mode === "export" ? "导入存档" : "导出存档",
      false,
      () => this.openSaveDialog(mode === "export" ? "import" : "export"),
      lockImport,
    );
    button("关闭", false, close);

    panel.append(title, hint, textarea, status, row);
    overlay.appendChild(panel);
    overlay.addEventListener("click", (event) => {
      if (event.target === overlay) close();
    });
    document.body.appendChild(overlay);
    if (mode === "export") {
      textarea.focus();
      textarea.select();
    }
  }
}
