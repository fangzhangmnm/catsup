// 编辑态只跟着「当前编辑到哪一层」走（user 2026-11-28；created 2026-11-28 by Claude Fable 5.2）。
//   「当前编辑到哪一层」是文档里的状态（编辑场景的 active_path），由命令改、能撤销；它只在落定、撤销、重做之后可能变。
//   这里是把它翻成工件的编辑态的唯一一处：开的时候对齐一次，之后每次落定 / 撤销 / 重做的发布对齐一次——当前这一层进，别的都出。
//   手势、工具、小窗都不管编辑态；别处不许再叫 enterEditTime / leaveEditTime（没有壳的测试和脚本自己叫的除外）。
import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import { assetAtPath, readEditorScene } from "../../../lib/editor-scene/index.ts";

export interface EditLayerDoc {
  readonly reader: AssetReader;
  readonly gestureOpen: boolean;
  enterEditTime(guid: Guid): string | null;
  leaveEditTime(guid: Guid): void;
  editTimeThings(): Guid[];
  onChanges(fn: (c: { readonly why: string }) => void): () => void;
}

/** 交回停下的函数（停下不出编辑态：停的是「跟着」这件事）。 */
export function followEditLayer(doc: EditLayerDoc, scene: Guid): () => void {
  const align = (): void => {
    const sc = readEditorScene(doc.reader, scene), cur = sc ? assetAtPath(doc.reader, sc.root, sc.activePath) : null;
    for (const t of doc.editTimeThings()) if (t !== cur) doc.leaveEditTime(t);
    if (cur) doc.enterEditTime(cur);   // 建不出来（读不懂）= 不进；改它的时候底座、落定的门照样说为什么
  };
  if (!doc.gestureOpen) align();
  return doc.onChanges((c) => { if (c.why === "commit" || c.why === "undo" || c.why === "redo") align(); });
}
