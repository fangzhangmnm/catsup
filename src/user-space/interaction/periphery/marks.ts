// src/user-space/interaction/periphery/marks.ts —— 交互外围：画面上的标记的翻译（UX 表第 37 件，画面的口）。
// created 2026-12-02 by Claude Fable 5.2。user 12-02：「可以加一个翻译的小模块归交互」「交互内核应该只管规则的干净表达。各种功能能踢外围就外围」。
// 做一件事：把底座交出来的画面上的标记那五栏（base.marks：吸附点、引导线、预选、手柄、框选的圈）翻成辅助几何（src/look/aux.ts 的 AuxItem）。
//   这里没有规则：不改任何状态、不发命令、不判断能不能做。交互内核（kernel.ts、actions.ts）不 import 这个文件，这个文件也不 import 交互内核。
// 分工（user 12-02 定）：
//   · 这里说「这是什么」：位置、角色名、颜色类型。「吸附的种类 → 颜色类型」「锁的是哪根轴 → 颜色类型」两张表，和交互用到哪几种颜色类型（MarkColor），归这里。
//   · 每种颜色类型具体什么颜色、线多粗、吸附小球多少像素、框选的圈虚线怎么画，归画风（src/look/aux.ts）。这里不出现颜色值和像素数。
//   · 手柄的大小跟相机走，所以翻的时候要读这一刻的相机和视口（只读）。
// 手柄和高亮各自怎么翻成辅助几何在 src/view/handle-aux.ts、highlight-aux.ts（没搬），这里只是叫它们。
// 选中的部件的外框不在这里：它来自派生数据「选中的标记」，不是交互交出来的（画法在 src/look/selection-box.ts）。
import type { Guid } from "../../../document-model/asset-workpiece/index.ts";
import { readEditorScene } from "../../../../lib/editor-scene/index.ts";
import type { openSnapCache } from "../../../systems/snap/cache.ts";
import type { AuxColor, AuxItem } from "../../../look/aux.ts";
import { handleAux } from "../../../view/handle-aux.ts";
import { highlightAux } from "../../../view/highlight-aux.ts";
import type { OrbitCamera, Viewport } from "../../../view/camera.ts";
import { MARK_FIELDS, type ToolBase, type ToolDoc } from "../../tools/base.ts";
import { handleDraw } from "../../tools/handles.ts";

/** 交互用到的颜色类型（有哪几种归交互；每一种什么颜色归画风的色板，画风的色板里没有这个名字 = 这个文件编译不过）。手柄的那几种在 src/view/handle-aux.ts。 */
export type MarkColor = "axisX" | "axisY" | "axisZ" | "snapGuide" | "snapEndpoint" | "snapEdge" | "snapFace" | "snapInfer" | "areaSelect";
/** 引导线锁的是哪根轴 → 颜色类型（不沿哪根轴的 = snapGuide）。 */
const AXIS_COLOR: Readonly<Record<"x" | "y" | "z", MarkColor>> = { x: "axisX", y: "axisY", z: "axisZ" };
/** 吸附的种类 → 颜色类型（没列的种类 = 在面上的那一种）。 */
const SNAP_COLOR: Readonly<Record<string, MarkColor>> = { endpoint: "snapEndpoint", "on-edge": "snapEdge", "on-face": "snapFace", "on-mirror-plane": "snapFace", origin: "snapInfer" };   // 镜像面用面的颜色（2026-12-09，不另加颜色）
const color = (c: MarkColor): AuxColor => c;
/** 吸附的种类 → 拾到的那一样画成哪种高亮（没列的 = 拾取高亮）：刀这一下会落刀的那一样 = 会被切开的（和橡皮的预选同一种；2026-12-03）。 */
const SNAP_HIGHLIGHT: Readonly<Record<string, "pick" | "remove">> = { knife: "remove" };

export interface InteractionMarks {
  /** 这一刻画面上的标记，辅助几何的清单。每画一帧叫一次（手柄的大小跟相机走）。 */
  items(): AuxItem[];
  /** 开一本账：take() = 从上一次取到现在标记变没变（相机动了不算在里面，画的人自己听相机）。 */
  cursor(): { take(): boolean; close(): void };
}

export function openInteractionMarks(deps: { readonly base: ToolBase; readonly doc: ToolDoc; readonly scene: Guid; readonly layerPath: () => readonly string[]; readonly snap: ReturnType<typeof openSnapCache>; readonly camera: () => OrbitCamera; readonly vp: Viewport }): InteractionMarks {
  const { base, doc, scene, snap } = deps;
  return {
    items() {
      const m = base.marks, out: AuxItem[] = [];
      for (const [i, g] of m.guides.entries()) {
        out.push({ kind: "lines", role: "lock", id: `guide-${i}`, key: `${g.a.x},${g.a.y},${g.a.z},${g.b.x},${g.b.y},${g.b.z}`, positions: [g.a.x, g.a.y, g.a.z, g.b.x, g.b.y, g.b.z], color: color(g.axis ? AXIS_COLOR[g.axis] : "snapGuide") });
      }
      if (m.preselect || m.snap?.on) {   // 预选 + 拾取高亮（这一下吸到 / 拾到的，只会是这一层自己的）
        const sc = readEditorScene(doc.reader, scene), ap = deps.layerPath();
        if (sc) {
          const w = snap.world(sc.root, ap);
          if (m.preselect) out.push(...highlightAux(w, m.preselect, ap, m.preselect.does === "remove" ? "remove" : "preselect"));
          // 吸附交的 on 原样递过去（它带着吸到的是那一行的哪一次出现；这里不读）
          if (m.snap?.on) out.push(...highlightAux(w, { path: ap, ...m.snap.on }, ap, SNAP_HIGHLIGHT[m.snap.kind] ?? "pick"));
        }
      }
      if (m.snap) out.push({ kind: "marker", role: "snap", id: "snap", at: m.snap.at, color: color(SNAP_COLOR[m.snap.kind] ?? "snapFace") });
      if (m.handles) out.push(...handleAux(handleDraw(m.handles, deps.camera(), deps.vp)));
      if (m.area && m.area.length > 1) out.push({ kind: "screenPath", role: "areaSelect", id: "area", points: m.area, closed: true, color: color("areaSelect") });
      return out;
    },
    cursor() {
      const c = base.cursor();
      return {
        take() { const f = c.take(); return f === null || MARK_FIELDS.some((k) => f.has(k)); },
        close() { c.close(); },
      };
    },
  };
}
