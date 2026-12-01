// 行号反查只给「当前编辑到哪一层」的那一样东西留着（created 2026-11-28 by Claude Fable 5.2；上岸表第 95 件 2026-11-29 改写，Claude Fable 5.2）。
//   「当前编辑到哪一层」住在工作台的视图里（上岸表第 125 件，2026-12-01；叫的人递 layerPath 进来）：不是命令改的、不跟撤销。
//   它变的时候叫的人叫一次交回来的 align；落定、撤销、重做之后（那一层可能被撤没了、又回来了）这里自己对齐。
//   元婴的行号反查（谁指着这一行）大约和一样东西的真相一样大，被问到就建、建了就留着；元婴不认识「编辑」，哪一样还用得着由壳来说
//   （user 11-29：「由壳来说」，放法选的是「壳每次对齐时放掉别的」）。这里是说这句话的唯一一处：开的时候对齐一次，之后每次落定 / 撤销 / 重做的发布
//   对齐一次——建着反查的东西里，不是当前这一层的都放掉（这一步里新建的、填洞时问过的、被读过的）。放了只是下次问到重建。
//   原来这里叫的进出编辑态（enterEditTime / leaveEditTime）没有了：corner.edge 成了真相，元婴不再有编辑态。
import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import { assetAtPath, readEditorScene } from "../../../lib/editor-scene/index.ts";

export interface EditLayerDoc {
  readonly reader: AssetReader;
  readonly gestureOpen: boolean;
  thingsWithRowReferrers(): Guid[];
  releaseRowReferrers(guid: Guid): void;
  onChanges(fn: (c: { readonly why: string }) => void): () => void;
}

/** 交回 stop（停的是「跟着」这件事；已经建着的反查不动）和 align（现在在哪一层变了时叫）。 */
export function followEditLayer(doc: EditLayerDoc, scene: Guid, layerPath: () => readonly string[]): { stop(): void; align(): void } {
  const align = (): void => {
    if (doc.gestureOpen) return;
    const sc = readEditorScene(doc.reader, scene), cur = sc ? assetAtPath(doc.reader, sc.root, layerPath()) : null;
    for (const t of doc.thingsWithRowReferrers()) if (t !== cur) doc.releaseRowReferrers(t);
  };
  align();
  return { stop: doc.onChanges((c) => { if (c.why === "commit" || c.why === "undo" || c.why === "redo") align(); }), align };
}
