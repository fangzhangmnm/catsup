// src/user-space/interaction/periphery/paint-ahead.ts —— 交互外围：在绘制模式里，告诉绘制系统「接下来要画这张图」。
// created 2026-12-16 by Claude Opus 5.5（绘制返工工单 ai-docs/20261216-paint-rework-workorder.md 第 15 刀；user 12-17：「对进出绘制模式敏感，比如进来的时候就开始做准备了」）。
// 只说是哪个定义、照哪一列 UV、哪一张图；先开好什么、开多大归绘制系统（prepareToPaint），什么时候放掉归财政部（没做，上岸表第 183 件）。没有规则，什么都不写。
// 什么时候说：换了模式、paint target、现在在哪一层，或者文档变了（画布可能换了大小）；图还没摊开 = 等它摊开再说；手势开着时不说。
import type { Guid } from "../../../document-model/asset-workpiece/index.ts";
import { assetAtPath, readEditorScene } from "../../../../lib/editor-scene/index.ts";
import { paintTargetState, prepareToPaint } from "../../../systems/paint/index.ts";
import type { DerivedDataSource } from "../../../systems/api/registry.ts";
import type { Workbench } from "../../workbench/index.ts";
import { MODE, PAINT_TARGET } from "../../workbench/keys.ts";

/** 界面循环的一段：每次同步叫 sync。 */
export interface PaintAhead { sync(): void; close(): void }

export function openPaintAhead(deps: { readonly doc: DerivedDataSource & { readonly gestureOpen: boolean; subscribeChanges(want: { readonly json?: boolean; readonly tables?: boolean; readonly blob?: boolean }): { take(): unknown; close(): void } }; readonly wb: Workbench; readonly scene: Guid; readonly layerPath: () => readonly string[] }): PaintAhead {
  const { doc, wb, scene } = deps, ac = wb.appState.cursor(), vc = wb.view.cursor(), dc = doc.subscribeChanges({ json: true, tables: true, blob: true });   // blob：画布多大住在图的内容里
  let pending = true;
  return {
    sync() {
      const a = ac.take(), v = vc.take(), d = dc.take();
      if (a || v || d) pending = true;
      if (!pending || doc.gestureOpen) return;
      pending = false;
      if (wb.appState.get(MODE, scene) !== "paint") return;
      const sc = readEditorScene(doc.reader, scene), asset = sc && assetAtPath(doc.reader, sc.root, deps.layerPath());
      if (!asset) return;
      const state = paintTargetState(doc.reader, asset, wb.view.get(PAINT_TARGET, scene));
      if (state.kind === "ready") prepareToPaint(doc, { asset, uv: state.uv, image: state.image });
      else if (state.kind === "folded") pending = true;
    },
    close() { ac.close(); vc.close(); dc.close(); },
  };
}
