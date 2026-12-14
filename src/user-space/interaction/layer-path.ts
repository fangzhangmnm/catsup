// src/user-space/interaction/layer-path.ts —— 顶栏下面那一行：现在在哪一层的路径（面包屑）。点外面的一段 = 退到那一层。
// created 2026-12-14 by Claude Opus 5.5（user 12-14：「最上面一栏下面要显示一行当前层次的路径」「（退出）这个就是得靠那个路径」）。
// 每样知识的主人：
//   · 现在在哪一层 = 工作台的视图（ACTIVE_PATH）；进 / 退一层 = 写视图（不是命令、不进撤销），和 Esc、右键「退一层」同一个写法。
//   · 一层摆的是哪个定义 = 「选」的 selectionAt；名字和图标 = asset-name.ts（大纲窗、物件设置窗口同一份）。
//   · 这个文件只排成一串给界面、把点了的那一段写回视图。
// 在最外面一层 = 没有这一行（null），和老程序的面包屑一样（只有一段时不出）。
import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import { selectionAt } from "../../systems/select/index.ts";
import { assetIcon, assetLabel, assetName } from "./asset-name.ts";
import { LAYER_PATH_ITEM, type InteractionActionItem } from "./ui-interface.ts";

export interface LayerPathDeps {
  readonly reader: AssetReader;
  readonly scene: Guid;
  layerPath(): readonly string[];
  setLayerPath(p: readonly string[]): void;
  say(text: string): void;
}
export interface LayerPathBar {
  /** 从最外面一层到现在这一层，一段一项；现在这一层 state = "on"。在最外面一层 = null。 */
  display(): readonly InteractionActionItem[] | null;
  /** 点了一段。不是这一行的 = false。 */
  act(id: string): boolean;
}

export function openLayerPath(d: LayerPathDeps): LayerPathBar {
  const ownerAt = (lp: readonly string[]): Guid | null => selectionAt(d.reader, d.scene, lp)?.owner ?? null;
  const labelAt = (lp: readonly string[], a: Guid): string => lp.length ? assetLabel(d.reader, a) : assetName(d.reader, a) ?? "最外面一层";
  return {
    display() {
      const lp = d.layerPath();
      if (!lp.length) return null;
      const out: InteractionActionItem[] = [];
      for (let k = 0; k <= lp.length; k++) {
        const at = lp.slice(0, k), a = ownerAt(at);
        if (!a) break;
        out.push({ id: `${LAYER_PATH_ITEM}${k}`, label: labelAt(at, a), icon: assetIcon(d.reader, a), ...(k === lp.length ? { state: "on" as const } : { tip: "退到这一层" }) });
      }
      return out.length ? out : null;
    },
    act(id) {
      if (!id.startsWith(LAYER_PATH_ITEM)) return false;
      const k = Number(id.slice(LAYER_PATH_ITEM.length)), lp = d.layerPath();
      if (!Number.isInteger(k) || k < 0 || k >= lp.length) return true;   // 点现在这一层 = 不做事
      d.setLayerPath(lp.slice(0, k));
      d.say(k === 0 ? "到了最外面一层" : "退到了这一层");
      return true;
    },
  };
}
