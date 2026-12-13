// src/user-space/interaction/mode-bar.ts —— 顶栏地址树里的两格：模式下拉、paint target（绘制工单第 22 刀）。
// created 2026-12-12 by Claude Opus 5.5。设计 = ai-docs/20261209-paint-workorder.md 第四节「第 22 刀」：
//   顶栏 = 地址树（层级 → 物体 → 模式 → paint target → 右键；user 12-12）。模式住工作台的 AppState（mode），paint target 住工作台的视图（paint_target，按编辑器场景各一份）。
//   换模式、换 paint target 都是写工作台，不是命令、不进撤销、不算改过文档。
// 每样知识的主人：
//   · 有哪几个模式、存着的样子 = 工作台的键（../workbench/keys.ts 的 MODE、EDIT_MODES、PAINT_TARGET）。
//   · image_mapping 怎么读 = 绘制系统（readImageMapping）；uv_policy 的一个条目怎么读 = UV 系统（readUvPolicyEntry）。
//   · 这个文件只把它们排成两格给界面、把点了的那一项写回工作台。
// 自动 / 手动 UV 披露在 paint target 那一格（tentative，user 12-12）：per_face = 自动；manual、没有指派 = 手动（user 12-10：没有条目的列当成手动）。
import type { AssetDoc, AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Workbench } from "../workbench/index.ts";
import { EDIT_MODES, MODE, PAINT_TARGET, type EditMode } from "../workbench/keys.ts";
import { IMAGE_MAPPING, readImageMapping } from "../../systems/paint/index.ts";
import { UNWRAP_METHOD, UV_POLICY, readUvPolicyEntry } from "../../systems/auto-uv/index.ts";
import { MODE_ITEM, PAINT_TARGET_ITEM, type InteractionActionItem, type ModeDisplay, type PaintTargetDisplay } from "./ui-interface.ts";

/** 每个模式给人看的名字和图标。 */
/** tool = 进这个模式拿哪一把（user 12-13「每个模式进去是选默认（鼠标，画笔），而不是记上次工具」）。 */
export const MODE_FACES: { readonly [m in EditMode]: { readonly label: string; readonly icon: string; readonly tip: string; readonly tool: string } } = {
  freeform: { label: "自由建模", icon: "kind-mesh", tip: "点、边、面", tool: "select" },
  paint: { label: "绘制", icon: "pencil", tip: "在模型上画：画笔写进 paint target 那一项", tool: "paint_pen" },
};

export interface ModeBarDeps {
  readonly reader: AssetReader;
  readonly wb: Workbench;
  readonly scene: Guid;
  /** 现在在的这一层摆的定义；走不通 = null。 */
  layerAsset(): Guid | null;
  say(text: string): void;
  /** 拿起一把模式工具（和左栏点的同一个口）。 */
  pickTool(id: string): void;
}
export interface ModeBar {
  mode(): ModeDisplay;
  paintTarget(): PaintTargetDisplay | null;
  /** 点了一项。不是这两格的 = false。 */
  act(id: string): boolean;
}

export function openModeBar(d: ModeBarDeps): ModeBar {
  const { reader, wb, scene } = d;
  const modeNow = (): EditMode => wb.appState.get(MODE, scene);
  const targetNow = (): string => wb.view.get(PAINT_TARGET, scene);
  const propsOf = (asset: Guid): AssetDoc | undefined => reader.find(asset, []) as AssetDoc | undefined;

  function paintTarget(): PaintTargetDisplay | null {
    if (modeNow() !== "paint") return null;
    const target = targetNow(), asset = d.layerAsset();
    const props = asset === null ? undefined : propsOf(asset);
    const rows = readImageMapping(props?.[IMAGE_MAPPING]);
    const names = [...new Set([...rows.map((r) => r.name), target])].sort();
    const items: InteractionActionItem[] = names.map((n) => {
      const r = rows.find((x) => x.name === n);
      return { id: PAINT_TARGET_ITEM + n, label: n, icon: "image", ...(n === target ? { state: "on" as const } : {}),
        ...(r ? { hint: r.uv } : { disabled: "这一层的定义里没有这一项" }) };
    });
    const row = rows.find((r) => r.name === target);
    if (asset === null) return { label: target, uv: null, note: "现在这一层走不通", items };
    if (!row) return { label: target, uv: null, note: `这一层的定义里没有「${target}」这一项（image_mapping 里没写，或者读不懂）`, items };
    const canvas = row.image === null ? "没有自己的画布（图由材质带来）" : "有画布";
    const entry = readUvPolicyEntry(props?.[UV_POLICY], row.uv);
    if (entry === "unreadable") return { label: target, uv: null, note: `照 UV map「${row.uv}」· ${canvas} · uv_policy 读不懂`, items };
    const method = entry.entry?.method;
    if (method === UNWRAP_METHOD.perFace) return { label: target, uv: "auto", note: `照 UV map「${row.uv}」· ${canvas} · 自动 UV（每张 face 一块）：笔碰到没有位置的面当场铺`, items };
    const why = entry.entry === null ? "没有指派" : method === UNWRAP_METHOD.manual ? "写着手动" : `方法「${method ?? "没写"}」这个程序不认识`;
    return { label: target, uv: "manual", note: `照 UV map「${row.uv}」· ${canvas} · 手动 UV（${why}）：笔碰到没有位置的面画不上，要人先铺`, items };
  }

  return {
    mode: () => {
      const now = modeNow(), f = MODE_FACES[now];
      return { label: f.label, icon: f.icon, items: EDIT_MODES.map((m) => ({ id: MODE_ITEM + m, label: MODE_FACES[m].label, icon: MODE_FACES[m].icon, tip: MODE_FACES[m].tip, ...(m === now ? { state: "on" as const } : {}) })) };
    },
    paintTarget,
    act(id) {
      if (id.startsWith(MODE_ITEM)) {
        const m = id.slice(MODE_ITEM.length) as EditMode;
        if (!EDIT_MODES.includes(m)) return false;
        if (m !== modeNow()) { wb.appState.set(MODE, m, scene); d.pickTool(MODE_FACES[m].tool); d.say(`进了${MODE_FACES[m].label}模式`); }
        return true;
      }
      if (id.startsWith(PAINT_TARGET_ITEM)) {
        const n = id.slice(PAINT_TARGET_ITEM.length);
        if (n === "") return false;
        if (n !== targetNow()) { wb.view.set(PAINT_TARGET, n, scene); d.say(`画笔以后写进「${n}」这一项`); }
        return true;
      }
      return false;
    },
  };
}
