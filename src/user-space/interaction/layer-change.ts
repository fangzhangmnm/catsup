// src/user-space/interaction/layer-change.ts —— 换层：人进到一个部件里、退出来、跳到别的一层的唯一入口。
// created 2026-12-07 by Claude Fable 5.2（user 12-07：「只能选本层时，别的层的选区：建议进出都清，连图元一起。 做，但是这个应该是ux层还是元婴层。也许元婴支持多选保留，然后ux变化大」）。
// 规矩 = 只有现在这一层有 Selection（照 SketchUp）：换层的那一下，离开的和到的那一层的图元选区、所有选着的部件清掉；退出来 = 选上刚出来的那一个。
// 谁知道什么：
//   · 元婴和文件：照旧存得下任何一层的选区，不知道现在在哪一层，不守这条规矩。
//   · 「选」（src/systems/select 的 layerChangeCalls）：清哪些、选上谁 → 要跑的命令。
//   · 这里：什么时候算「人换了一层」、那一串命令怎么进撤销、写工作台的视图。交互里改「现在在哪一层」的都走这一个入口
//     （双击部件 / 空处、Esc、右键「进到这个部件里」「退一层」、层级窗口双击一行、新建子物体之后进去）。
//     不是人换层的两处直接写视图：开文件时照文件里记的那一层（src/app/boot.ts）；现在这一层换了路径（它上面有一层换了主人，层级窗口）。
// 撤销：现在在哪一层住视图，不进撤销；选区进撤销。换层带的这一串命令接在历史最上面那一步后面（joinTopHistoryStep：不多出一步，撤销一次连它一起退）；
//   接不上（历史空着，或者刚撤销过、上面还有能重做的）= 自己成一步。这一串没跑成 = 层照换（说在控制台）：留在别的层的选区不画、命令也不读。
//   撤销之后数据里可能又有别的层的选区：同样不画、不起作用，下一次换层清掉。
import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Call } from "../../document-model/undo/index.ts";
import { readEditorScene } from "../../../lib/editor-scene/index.ts";
import { DRAWN, SELECTABLE, placementsOf } from "../../derived-data/placements/index.ts";
import { layerChangeCalls } from "../../systems/select/index.ts";

/** 文档上用到的口（结构类型；document 只由 app 壳装配）。 */
export type LayerChangeDoc = Parameters<typeof placementsOf>[0] & {
  readonly reader: AssetReader;
  runGesture(commands: readonly Call[], opts: { readonly label?: string; readonly joinTopHistoryStep: true }): unknown[] | { readonly refused: "notAtHistoryTop" | "historyEmpty" };
  runGesture(commands: readonly Call[], opts: { readonly label: string }): unknown;
};
export interface LayerChangeDeps {
  readonly doc: LayerChangeDoc;
  readonly scene: Guid;
  /** 现在在哪一层（工作台的视图）：读。 */
  layerPath(): readonly string[];
  /** 写工作台的视图。 */
  writeLayerPath(path: readonly string[]): void;
}

const LABEL = "换层";
const same = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((x, i) => x === b[i]);

/** 交回「人换到这一层」：已经在 = 什么都不做。 */
export function openLayerChange(d: LayerChangeDeps): (to: readonly string[]) => void {
  const { doc, scene } = d;
  /** 刚出来的那一个选不选得中：画着并且能选（和全选同一条，照摆放表）。 */
  const canSelect = (path: readonly string[]): boolean => {
    const sc = readEditorScene(doc.reader, scene);
    if (!sc) return false;
    const pl = placementsOf(doc, sc.root), sp = pl.scene(), key = path.join("/");
    let ok = false;
    sp.rows.forEach((id, k) => { if (!ok && (sp.mask[k] & (DRAWN | SELECTABLE)) === (DRAWN | SELECTABLE) && pl.table.path(id).join("/") === key) ok = true; });
    return ok;
  };
  return (to) => {
    const from = d.layerPath();
    if (same(from, to)) return;
    try {
      const calls = layerChangeCalls(doc.reader, scene, from, to, canSelect);
      if (calls.length) {
        const r = doc.runGesture(calls, { label: LABEL, joinTopHistoryStep: true });
        if (!Array.isArray(r)) doc.runGesture(calls, { label: LABEL });
      }
    } catch (err) { console.warn("layer change: the selection was not cleared:", err); }
    d.writeLayerPath(to);
  };
}
