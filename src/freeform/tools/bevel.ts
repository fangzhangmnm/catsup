// src/freeform/tools/bevel.ts —— 新页面的「倒角」（左柱「插入/倒角」那一格里：选了边 / 点再拖；Ctrl+B 倒边、Ctrl+Shift+B 倒点 键盘起手）。交出去的命令 = mesh.bevelEdges / mesh.bevelPoints，一步撤销。
// created 2026-11-28 by Claude Opus 5.5（上岸表第 12 件）。手感照老页面的 src/editor/tools/mesh-inset.ts 倒角那一半：
//   · 倒什么：Ctrl+B = 选中的边 + 选中的面的边；Ctrl+Shift+B = 选中的点；拖的时候（插入那一格里，选区里没有面）= 选中的边，没有边 = 选中的点。
//   · 量法：离这些点的中心（屏幕）远了多少 × 中心那里每像素多少米；往外拖 = 倒得宽，往里拖不会变负。起点离中心太近 = 起点后面 40 px 立一个虚中心（同插入）。
//   · 打数 = 宽度（长度）。段数在落定后的小窗里改（同老的）；倒点没有段数。
//   · 落定后的提示：命令说的话照实说（跳过了几条 / 宽度被夹到多少 / 一样都没倒成）。
import type { Call, CommandComment } from "../../../lib/undo/index.ts";
import { meshViewOf } from "../kernel/edit-mesh-on-asset.ts";
import { MICRO, type M34, applyM, layerGeom, pointsOf } from "./layer-points.ts";
import { type Pt3, add3, len3, scale3, sub3 } from "../../../lib/exact-math/vec3.ts";
import { worldPerPx } from "../../view/camera.ts";
import { fmtLen, parseQuantity } from "../../controller/units.ts";
import type { OptionDef } from "../../controller/tool-config.ts";
import type { Afterthought, PointerSample, ToolCtx, ToolGesture } from "../../tools/tool.ts";

const REF_PX = 40;
export type BevelKind = "edges" | "points";

/** 倒角的手势。keyboard = 键盘起手（不拾取）。倒不了（没选中该选的）= null，提示行说为什么。 */
export function startBevel(ctx: ToolCtx, at: PointerSample, kind: BevelKind, withFaceEdges: boolean): ToolGesture | null {
  const G = layerGeom(ctx), view = G ? meshViewOf(ctx.reader, G.layer) : null;
  if (!G || !view) { ctx.hint("这一层不是自由建模的几何"); return null; }
  const { layer, M } = G, sel = ctx.selection;
  let rows: number[];
  if (kind === "edges") {
    const es = new Set(sel.edge);
    if (withFaceEdges) for (const f of sel.face) if (view.faceAlive(f)) for (const c of view.ringCorners(f)) es.add(view.cornerEdge(c));
    rows = [...es].sort((a, b) => a - b);
    if (!rows.length) { ctx.hint("倒角：先选要倒的边（或面）"); return null; }
  } else {
    rows = [...sel.point];
    if (!rows.length) { ctx.hint("倒点：先选要倒的点"); return null; }
  }
  const pts = kind === "edges" ? pointsOf(ctx, layer, { point: [], edge: rows, face: [] }) : rows;
  const P = ctx.reader.table(layer, "point")!.column("position");
  const local = (p: number): Pt3 => ({ x: P[3 * p] / MICRO, y: P[3 * p + 1] / MICRO, z: P[3 * p + 2] / MICRO });
  let c0: Pt3 = { x: 0, y: 0, z: 0 };
  for (const p of pts) c0 = add3(c0, applyM(M, local(p)));
  const center = scale3(c0, 1 / Math.max(1, pts.length));
  // 「本地一米是世界多少米」：沿第一条边 / 连着第一个点的第一条边量（老的一样）
  const [ea, eb] = kind === "edges" ? view.edgePoints(rows[0]) : (() => { const e = view.edgesOfPoint(rows[0])[0]; return e === undefined ? [rows[0], rows[0]] : view.edgePoints(e); })();
  const d = sub3(local(eb), local(ea)), lin: M34 = [M[0], M[1], M[2], 0, M[4], M[5], M[6], 0, M[8], M[9], M[10], 0];
  const scale = len3(d) > 1e-12 ? len3(applyM(lin, d)) / len3(d) : 1;

  /** 从 at 拖到 s：离中心远了多少米（世界；往外 = 正）。 */
  const outward = (s: PointerSample): number => {
    const cs = s.pf.project?.(center, s.vp), wpp = worldPerPx(s.pf, s.vp, center);
    if (!cs || !wpp) return 0;
    let d0 = { x: at.x - cs.x, y: at.y - cs.y };
    const L0 = Math.hypot(d0.x, d0.y);
    if (L0 < REF_PX) d0 = L0 > 1e-6 ? { x: d0.x / L0 * REF_PX, y: d0.y / L0 * REF_PX } : { x: REF_PX, y: 0 };
    const o = { x: at.x - d0.x, y: at.y - d0.y };
    return (Math.hypot(s.x - o.x, s.y - o.y) - Math.hypot(d0.x, d0.y)) * wpp;
  };
  const what = kind === "edges" ? `${rows.length} 条边` : `${rows.length} 个点`, verb = kind === "edges" ? "倒角" : "倒点";
  let width = 0, typed: number | null = null, last = at, segments = 1, done: number | null = null;
  const callsFor = (wd: number, seg: number): readonly Call[] => [kind === "edges"
    ? { name: "mesh.bevelEdges", args: { guid: layer, edges: rows, width: wd / scale, ...(seg > 1 ? { segments: seg } : {}) } }
    : { name: "mesh.bevelPoints", args: { guid: layer, points: rows, width: wd / scale } }];
  const run = (c: ToolCtx, s: PointerSample): readonly Call[] | null => {
    last = s;
    width = typed ?? Math.max(0, outward(s));
    c.hint(`${verb} ${what} ${fmtLen(width)}：往外拖 = 倒得宽，点一下 / 松手落定${kind === "edges" ? "（段数在落定后的小窗里改）" : ""}`);
    done = width;
    return width > 0 ? callsFor(width, segments) : null;
  };
  return {
    label: verb,
    frame: (c, s) => run(c, s),
    typed(c, text) {
      const v = parseQuantity(text, { q: "length" });
      if (typeof v !== "number") { c.hint(`打的数读不懂：${v.error}`); return run(c, last); }
      typed = Math.max(0, v);
      return run(c, last);
    },
    settled(_c, comments: readonly CommandComment[]) {
      const say: string[] = [];
      for (const k of comments) {
        const x = k as unknown as Record<string, unknown>;
        if (x.code === "bevel.nothing") return `${verb}：选中的${kind === "edges" ? "边" : "点"}一样都没倒成（要两边都是面、四周围满一圈面；网格边上的不行）`;
        if (x.code === "bevel.skipped") say.push(`${x.count} ${kind === "edges" ? "条边" : "个点"}没倒（网格边上 / 四周没围满面）`);
        if (x.code === "bevel.clamped") say.push(`宽度被限到 ${fmtLen(Number(x.width) * scale)}（再宽会穿过别的边）`);
      }
      return `${verb}了 ${what}${say.length ? `——${say.join("；")}` : ""}`;
    },
    afterthought(): Afterthought | null {
      if (done === null || !(done > 0)) return null;
      const wDef: OptionDef = { kind: "number", label: "宽", def: done, min: 0.0001, max: 10000, step: 0.001, quantity: { q: "length" }, scope: "session" };
      const sDef: OptionDef = { kind: "number", label: "段数", def: 1, min: 1, max: 64, step: 1, scope: "session" };
      return {
        title: verb,
        fields: kind === "edges" ? [{ key: "width", def: wDef }, { key: "segments", def: sDef }] : [{ key: "width", def: wDef }],
        values: kind === "edges" ? { width: done, segments } : { width: done },
        changed(v) {
          const wd = Number(v.width), seg = kind === "edges" ? Math.round(Number(v.segments)) : 1;
          if (!(wd > 0) || !(seg >= 1 && seg <= 64)) return null;
          return callsFor(wd, seg);
        },
      };
    },
  };
}
