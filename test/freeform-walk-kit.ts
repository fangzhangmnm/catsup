// test/freeform-walk-kit.ts —— 大刀第三十刀：十二条 mesh.* 带着随机参数进公共随机走（test/document-walk-kit.ts 的 calls）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第三十刀）。第三十三刀加：偶尔把有几何的东西标成网格体、摆进 gid(1) / gid(2)。只经 document 的口读现在的样子、挑参数；多半挑真有的行，少数乱写（不在的行、小数、负数、样子不对）。
import type { Call } from "../src/document-model/undo/index.ts";
import type { Document } from "../src/document-model/document/index.ts";

const gid = (n: number): string => `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
const KINDS = ["box", "box", "plane", "cylinder", "cone", "sphere", "circle_loop", "square_loop"];
const MARKS = ["sharp", "smooth", "auxiliary", "hidden", "uv_seam"];

/** 一条随机的 mesh.* 命令，照文档现在的样子挑。only = 这一条就出它（挑东西、挑行照常；2026-12-08 膨胀 / 收缩自己那一段乱走用，主名单不动 = 主乱走的随机序列不变）。 */
export function meshCall(d: Document, rnd: () => number, only?: string): Call {
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];
  const r = d.reader;
  const live = (g: string, dom: string): number[] => { const t = r.table(g, dom), out: number[] = []; if (t) for (let i = 0; i < t.end; i++) if (t.alive(i)) out.push(i); return out; };
  const withGeo = [...r.guids()].filter((g) => live(g, "face").length > 0 || live(g, "point").length > 0).sort();
  const g = withGeo.length && rnd() < 0.85 ? pick(withGeo) : rnd() < 0.9 ? gid(1 + Math.floor(rnd() * 4)) : "00000000-0000-4000-8000-0000000000ff";
  const wild = rnd() < 0.1;
  const row = (dom: string): number => { const xs = live(g, dom); return wild || !xs.length ? pick([-1, 1.5, 999, 0]) : pick(xs); };
  const rows = (dom: string, max: number): number[] => Array.from({ length: 1 + Math.floor(rnd() * max) }, () => row(dom));
  const uniq = (xs: number[]) => [...new Set(xs)];
  const v3 = (s: number): number[] => [(rnd() - 0.5) * s, (rnd() - 0.5) * s, (rnd() - 0.5) * s];
  /** 一张面的环上的点（照 face.corner → corner.next 走）。 */
  const ring = (f: number): number[] => {
    const fc = r.table(g, "face"), ct = r.table(g, "corner");
    if (!fc || !ct || !fc.alive(f)) return [];
    const c0 = fc.column("corner")[f], nx = ct.column("next"), cp = ct.column("point"), out: number[] = [];
    for (let c = c0, k = 0; k < 64; k++) { out.push(cp[c]); c = nx[c]; if (c === c0) break; }
    return out;
  };
  // 上岸表第 99 件：不再中途把东西标成网格体（几何类型不能直接改写）；mesh 的定义出生时就是 mesh（test/document-walk-kit.ts 开场的 3、4 和 testkit.newMesh）
  // 第三十三刀：偶尔把有几何的东西摆进 gid(1) / gid(2)（显示对照要走到「一份几何好几个放置」「放置变了几何没变」）
  if (withGeo.includes(g) && rnd() < 0.15) return { name: "document.part.add", args: { owner: gid(1 + Math.floor(rnd() * 2)), entry: { guid: `00000000-0000-4000-a000-${(1 + Math.floor(rnd() * 6)).toString(16).padStart(12, "0")}`, asset: g } } };
  // 2026-12-11：对拍不再从这张名单里抽（改成在对拍名单里轮着来，test/freeform-walk.test.ts 的 CROSS_TURN）；下面注释里几处「多抽一格（掉到对拍要的 3 次以下）」是那之前的理由，权重没动（动了随机序列跟着换）。
  const name = !withGeo.includes(g) || rnd() < 0.08 ? "mesh.add_primitive" : only ?? pick([
    "mesh.add_primitive", "mesh.transform_points", "mesh.transform_points", "mesh.transform", "mesh.transform", "mesh.extrude_region", "mesh.extrude_region", "mesh.knife", "mesh.loop_cut", "mesh.loop_cut",
    "mesh.delete_elements", "mesh.inset_faces", "mesh.bevel_edges", "mesh.bevel_points", "mesh.merge:all", "mesh.make_edge_face", "mesh.set_edge_marks", "mesh.flip_faces",
    "mesh.dissolve", "mesh.dissolve", "mesh.merge:connected", "mesh.merge:by_distance", "mesh.merge:all",   // 2026-11-28（上岸表第 14 件前一半）：溶解拆成自己的命令；合并加塌缩、按距离
    "mesh.dissolve_limited", "mesh.dissolve_limited", "mesh.dissolve_degenerate", "mesh.delete_loose", "mesh.delete_elements", "mesh.delete_elements", "mesh.flip_faces", "mesh.bisect", "mesh.merge:connected", "mesh.dissolve_degenerate",   // 2026-11-28（第 14 件剩下的 + 删除剩下的）：有限溶解、溶解退化的、删松散的
    "mesh.select_loop", "mesh.select_loop", "mesh.select_more", "mesh.select_less", "mesh.move_points",   // 2026-11-28（第 14 件剩下的：选成环、扩选、软选择挪点）
    "mesh.select_linked",   // 2026-11-29：L / Shift+L 选连着的一块
    "mesh.select_shortest_path", "mesh.select_similar", "mesh.select_non_manifold", "mesh.select_nth", "mesh.select_sharp_edges", "mesh.select_random", "mesh.select_mirror",   // 2026-11-30：键表「选」那一节欠的几样
    "mesh.extrude_faces",   // 2026-11-29：挤出各自的面（挤出区域多带的翻法向 / 流形 / 等厚在它自己那一格里派生）
    "mesh.duplicate", "mesh.duplicate", "mesh.duplicate_move", "mesh.duplicate_move", "mesh.make_edge_face",   // 2026-12-02：复制（Blender 的 Duplicate / Add Duplicate），各两格；造面多抽一格（名单变了随机序列跟着变，照「每条至少对拍 3 次」配的）
    "mesh.flatten", "mesh.straighten", "mesh.make_circle", "mesh.to_sphere", "mesh.space_evenly", "mesh.curve", "mesh.relax", "mesh.smooth_points", "mesh.smooth_laplacian", "mesh.randomize", "mesh.move_points", "mesh.merge:by_distance",   // 2026-12-02（UX 表第 47 件）：位置调整十条；软选择挪点、按距离合并各多抽一格（名单变长后掉到对拍要的 3 次以下）
    "mesh.bridge_edge_loops", "mesh.bridge_edge_loops", "mesh.loft", "mesh.loft",   // 2026-12-03：桥接（照 Blender）、放样（NURBS 蒙皮），各两格
    "mesh.transform_all", "mesh.transform_all", "mesh.dissolve_limited",
    "mesh.shrink_fatten", "mesh.shrink_fatten",   // 2026-12-08：膨胀 / 收缩（Blender Shrink / Fatten），两格
    // 2026-12-06（部件引擎工单第 8 刀）：整份几何做一块变换；有限溶解多抽一格（名单变长后掉到对拍要的 3 次以下）
  ]);
  /** 倒角的附加参数：从宽度那一个随机数里派生（不多抽随机数 = 乱走的随机序列和加它之前一样）。 */
  const bevelExtras = (u: number): Record<string, unknown> => {
    let h = Math.floor(u * 2 ** 31) || 1;
    const r = (): number => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 10000) / 10000; };
    const pk = <T>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
    const o: Record<string, unknown> = {};
    if (r() < 0.3) o.segments = pk([2, 3, 4]);
    if (r() < 0.3) o.profile = pk([0, 0.25, 0.5, 0.9, 1]);
    if (r() < 0.2) o.offset_type = pk(["width", "depth", "absolute"]);
    if (r() < 0.3) o.clamp_overlap = true;
    if (r() < 0.2) o.miter_outer = pk(["patch", "arc"]);
    if (r() < 0.2) o.miter_inner = "arc";
    if (r() < 0.2) o.vmesh_method = "cutoff";
    if (r() < 0.1) o.loop_slide = false;
    if (r() < 0.1) o.mark_seam = true;
    if (r() < 0.1) o.mark_sharp = true;
    if (wild && r() < 0.5) o.offset_type = "teapot";
    return o;
  };
  switch (name) {
    case "mesh.add_primitive": {
      const s = 0.2 + rnd() * 2, kind = pick(KINDS);
      return { name, args: { asset: g, kind: wild ? "teapot" : kind, frame: { o: v3(4), x: [1, 0, 0], y: [0, 1, 0], z: wild ? [0, 0, 0] : [0, 0, 1] }, size: [s, s * (0.5 + rnd()), /_loop|plane/.test(kind) ? 0 : s], ...(rnd() < 0.5 ? { segments: pick([3, 4, 6, 8]) } : {}) } };
    }
    case "mesh.transform_points": {
      const all = live(g, "point"), pts = rnd() < 0.3 ? all : uniq(rows("point", 6)), a = rnd() * Math.PI, c = Math.cos(a), s = Math.sin(a), t = v3(1);
      const x = pick([[1, 0, 0, t[0], 0, 1, 0, t[1], 0, 0, 1, t[2]], [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0], [1.5, 0, 0, 0, 0, 1.5, 0, 0, 0, 0, 0.5, 0]]);
      return { name, args: { asset: g, points: pts, matrix: wild ? x.slice(0, 9) : x } };
    }
    case "mesh.transform": {   // 部件引擎工单第 5 刀：点、边、面三样都收；参数是一块变换（挪、转、缩加一个中心）
      const t: Record<string, number[] | { axis: number[]; angle: number }> = {};
      if (rnd() < 0.7) t.translation = v3(1);
      if (rnd() < 0.5) t.rotation = { axis: wild ? [0, 0, 0] : pick([[0, 0, 1], [1, 1, 1], v3(1).map((x) => x + 0.01)]), angle: pick([90, 45, -30, 120, 17.5]) };
      if (rnd() < 0.3) t.scale = pick([[2, 2, 2], [1, 3, 1], [0.5, 2, 1], [1, 1, 0]]);
      return { name, args: { asset: g, ...(rnd() < 0.6 ? { points: uniq(rows("point", 4)) } : {}), ...(rnd() < 0.5 ? { edges: uniq(rows("edge", 3)) } : {}), ...(rnd() < 0.5 ? { faces: uniq(rows("face", 2)) } : {}), transform: t, ...(rnd() < 0.5 ? { pivot: v3(2) } : {}) } };
    }
    case "mesh.transform_all": {   // 部件引擎工单第 8 刀：整份几何；参数和 mesh.transform 一样，只是不点名
      const t: Record<string, number[] | { axis: number[]; angle: number }> = {};
      if (rnd() < 0.8) t.translation = v3(1);
      if (rnd() < 0.3) t.rotation = { axis: wild ? [0, 0, 0] : pick([[0, 0, 1], [1, 1, 1]]), angle: pick([90, 45, -30]) };
      if (rnd() < 0.2) t.scale = pick([[2, 2, 2], [1, 3, 1]]);
      return { name, args: { asset: g, transform: t, ...(rnd() < 0.3 ? { pivot: v3(2) } : {}) } };
    }
    case "mesh.select_loop": {   // 2026-11-28：点 / 边 / 面起头，点和面带一条视线
      const which = pick(["edge", "edge", "point", "face"]);
      return { name, args: { asset: g, [which]: row(which), ...(which !== "edge" ? { ray: wild ? v3(1) : [...v3(4), ...v3(1)] } : {}), ...(rnd() < 0.3 ? { ring: true } : {}), ...(rnd() < 0.4 ? { mode: wild ? "teapot" : "toggle" } : {}) } };
    }
    case "mesh.select_more": case "mesh.select_less": return { name, args: { asset: g, ...(rnd() < 0.3 ? { face_step: false } : {}) } };
    case "mesh.select_linked": { const which = pick(["point", "edge", "face"]); return { name, args: { asset: g, [which]: row(which), ...(rnd() < 0.3 ? { deselect: wild ? "yes" : true } : {}) } }; }
    case "mesh.select_shortest_path": { const k = pick(["point", "edge", "face"]); return { name, args: { asset: g, domain: wild ? "teapot" : k, from: row(k), to: row(k), ...(rnd() < 0.3 ? { face_step: true } : {}), ...(rnd() < 0.3 ? { topology_distance: true } : {}), ...(rnd() < 0.3 ? { fill: true } : {}), ...(rnd() < 0.2 ? { skip: 1, nth: pick([1, 2]), offset: pick([0, 1, -1]) } : {}) } }; }
    case "mesh.select_similar": return { name, args: { asset: g, type: wild ? "teapot" : pick(["point_normal", "point_faces", "point_edges", "edge_length", "edge_direction", "edge_faces", "edge_face_angle", "edge_seam", "edge_sharp", "face_material", "face_area", "face_sides", "face_perimeter", "face_normal", "face_coplanar"]), ...(rnd() < 0.4 ? { compare: pick(["equal", "greater", "less"]) } : {}), ...(rnd() < 0.4 ? { threshold: pick([0, 0.01, 0.1, 0.5]) } : {}) } };
    case "mesh.select_non_manifold": return { name, args: { asset: g, ...(rnd() < 0.4 ? { extend: false } : {}), ...(rnd() < 0.3 ? { points: false } : {}), ...(rnd() < 0.3 ? { boundary: false } : {}) } };
    case "mesh.select_nth": { const k = pick(["point", "edge", "face"]); return { name, args: { asset: g, [k]: row(k), ...(rnd() < 0.4 ? { skip: wild ? 0 : pick([1, 2]), nth: pick([1, 2]), offset: pick([0, 1, 3]) } : {}) } }; }
    case "mesh.select_sharp_edges": return { name, args: { asset: g, ...(rnd() < 0.5 ? { sharpness: wild ? -1 : rnd() * Math.PI } : {}) } };
    case "mesh.select_random": return { name, args: { asset: g, domain: pick(["point", "edge", "face"]), ...(rnd() < 0.5 ? { ratio: wild ? 2 : rnd() } : {}), ...(rnd() < 0.5 ? { seed: Math.floor(rnd() * 100) } : {}), ...(rnd() < 0.3 ? { deselect: true } : {}) } };
    case "mesh.select_mirror": return { name, args: { asset: g, ...(rnd() < 0.5 ? { axes: wild ? "xx" : pick(["x", "y", "z", "xy", "xyz"]) } : {}), ...(rnd() < 0.4 ? { extend: true } : {}) } };
    case "mesh.move_points": {
      const pts = uniq(rows("point", 6)), xyz = pts.flatMap(() => v3(4));
      return { name, args: { asset: g, points: pts, new_positions: wild ? xyz.slice(1) : xyz } };
    }
    case "mesh.extrude_region": {
      const which = pick(["faces", "faces", "edges", "points"]);
      const move: Record<string, number | number[]> = rnd() < 0.25 ? { along: rnd() - 0.3 } : rnd() < 0.1 ? {} : { offset: v3(1) };   // 2026-11-28：沿各自的法向 / 原地 / 平移（上岸表第 12 件）
      // 2026-11-29：翻法向、流形、等厚从挪法那个随机数里派生（不多抽随机数）
      const u = "along" in move ? (move.along as number) + 0.3 : "offset" in move ? Math.abs((move.offset as number[])[0]) % 1 : 0.5;
      const extra = { ...(u < 0.2 ? { normal_flip: true } : {}), ...(u > 0.7 ? { dissolve_ortho: true } : {}), ...("along" in move && u > 0.5 ? { even: true } : {}),
        ...(u > 0.35 && u < 0.45 ? { steps: 2 + Math.floor((u - 0.35) * 30) } : {}) };   // 2026-12-02（UX 表第 44 件）：连挤几节（Extrude Repeat），同样从这个随机数派生
      return { name, args: { asset: g, [which]: uniq(rows(which === "faces" ? "face" : which === "edges" ? "edge" : "point", 2)), ...move, ...extra } };
    }
    case "mesh.duplicate": case "mesh.duplicate_move": {   // 给面、边、点里的一种或者几种一起；duplicateMove 多带挪多少
      const some = (k: "face" | "edge" | "point", n: number, chance: number): number[] | undefined => (rnd() < chance ? uniq(rows(k, n)) : undefined);
      const faces = some("face", 3, 0.6), edges = some("edge", 3, 0.4), points = some("point", 3, 0.4);
      const value: Record<string, number[]> = name === "mesh.duplicate_move" && rnd() < 0.8 ? { value: wild ? [0, Number.NaN, 0] : v3(1) } : {};
      return { name, args: { asset: g, ...(faces ? { faces } : {}), ...(edges ? { edges } : {}), ...(points ? { points } : {}), ...value } };
    }
    case "mesh.shrink_fatten": {   // 2026-12-08：给面、边、点里的一种；等厚从距离派生（不多抽随机数）
      const which = pick(["faces", "faces", "edges", "points"]), distance = wild ? Number.NaN : rnd() - 0.4;
      return { name, args: { asset: g, [which]: uniq(rows(which === "faces" ? "face" : which === "edges" ? "edge" : "point", 3)), distance, ...(distance > 0.3 ? { even: true } : {}) } };
    }
    case "mesh.shrink_fatten": {   // 2026-12-08：给面、边、点里的一种；等厚从距离派生（不多抽随机数）。不在上面的名单里：只在自己那一段乱走里出（only）
      const which = pick(["faces", "faces", "edges", "points"]), distance = wild ? Number.NaN : rnd() - 0.4;
      return { name, args: { asset: g, [which]: uniq(rows(which === "faces" ? "face" : which === "edges" ? "edge" : "point", 3)), distance, ...(distance > 0.3 ? { even: true } : {}) } };
    }
    case "mesh.extrude_faces": {
      const along: number | null = rnd() < 0.8 ? (wild ? Number.NaN : rnd() - 0.3) : null, u = along === null ? 1 : Math.abs(along);
      const args: Record<string, unknown> = { asset: g, faces: uniq(rows("face", 3)) };
      if (along !== null) args.along = along;
      if (u < 0.1) args.steps = 2 + Math.floor(u * 30);
      return { name, args: args as Call["args"] };   // 2026-12-02：连挤几节，从 along 派生（不多抽随机数）
    }
    case "mesh.knife": {   // 2026-11-28（上岸表第 13 件）：老的 mesh.cutFace 换成刀网；随机数抽法和原来一样
      const f = row("face"), pts = ring(f), net = (x: number, y: number) => ({ asset: g, points: [{ point: x }, { point: y }], edges: [{ a: 0, b: 1, face: f }] });
      if (pts.length < 4 || wild) return { name, args: net(pts[0] ?? 0, pts[1] ?? 1) };
      const i = Math.floor(rnd() * pts.length), j = (i + 2 + Math.floor(rnd() * (pts.length - 3))) % pts.length;
      return { name, args: net(pts[i], pts[j]) };
    }
    case "mesh.loop_cut": return { name, args: { asset: g, edge: row("edge"), ...(rnd() < 0.4 ? { cuts: pick([1, 2, 3]) } : {}), ...(rnd() < 0.4 ? { factor: wild ? 2 : rnd() * 2 - 1 } : {}) } };   // 2026-11-28（上岸表第 13 件）：t 换成 Blender 的边滑 factor（随机数抽法和原来一样；平滑度在 test/freeform-loop-cut.test.ts 里测）
    case "mesh.delete_elements": { const which = pick(["faces", "faces", "edges", "points"]); return { name, args: { asset: g, [which]: uniq(rows(which === "faces" ? "face" : which === "edges" ? "edge" : "point", 2)), ...(rnd() < 0.3 ? { only: true } : {}) } }; }   // 2026-11-28：只删不清（给点时带它 = 被拒，也走到）
    case "mesh.dissolve_limited": {
      const o: Record<string, unknown> = {};
      if (rnd() < 0.7) o.angle_limit = wild ? 9 : rnd() * Math.PI;
      if (rnd() < 0.2) o.dissolve_boundaries = true;
      if (rnd() < 0.4) o.delimit = wild ? ["glow"] : pick([[], ["normal"], ["normal", "material"], ["uv_seam", "sharp"], ["normal", "material", "uv_seam", "sharp"]]);
      return { name, args: { asset: g, edges: rnd() < 0.5 ? live(g, "edge") : uniq(rows("edge", 6)), points: rnd() < 0.5 ? live(g, "point") : uniq(rows("point", 6)), ...o } };
    }
    case "mesh.dissolve_degenerate": return { name, args: { asset: g, edges: rnd() < 0.5 ? live(g, "edge") : uniq(rows("edge", 6)), ...(rnd() < 0.7 ? { distance: wild ? 0 : pick([0.0001, 0.05, 0.5, 1.5]) } : {}) } };
    case "mesh.delete_loose": return { name, args: { asset: g, points: live(g, "point"), edges: live(g, "edge"), faces: live(g, "face") } };
    case "mesh.dissolve": {   // 2026-11-28：点 / 边 / 面各一种，Blender 的选项随机带上
      const which = pick(["faces", "edges", "edges", "points", "points"]), o: Record<string, boolean | number> = {};
      if (rnd() < 0.3) o.use_points = rnd() < 0.5;
      if (rnd() < 0.25) o.face_split = true;
      if (rnd() < 0.2) o.boundary_tear = true;
      if (rnd() < 0.2) o.angle_threshold = wild ? 9 : rnd() * Math.PI;
      return { name, args: { asset: g, [which]: uniq(rows(which === "faces" ? "face" : which === "edges" ? "edge" : "point", which === "faces" ? 4 : 2)), ...o } };
    }
    case "mesh.merge:connected": return { name: "mesh.merge", args: { asset: g, group: "connected", edges: uniq(rows("edge", 3)) } };   // 2026-12-11：四条合并并成 mesh.merge，出题的名单里照 group 分三个名字，交出去的都是 mesh.merge
    // 2026-12-03：桥接、放样。多半给整份的边（才找得到好几圈），少数乱给、带面
    case "mesh.bridge_edge_loops": {
      const o: Record<string, unknown> = {};
      if (rnd() < 0.3) o.type = wild ? "spiral" : pick(["single", "closed", "pairs"]);
      if (rnd() < 0.15) { o.merge = true; if (rnd() < 0.5) o.merge_factor = wild ? 2 : rnd(); }
      if (rnd() < 0.2) o.twist = Math.floor(rnd() * 5) - 2;
      if (rnd() < 0.4) { o.cuts = 1 + Math.floor(rnd() * 3); if (rnd() < 0.5) o.interpolation = pick(["linear", "path", "surface"]); if (rnd() < 0.3) o.profile_factor = rnd() * 2 - 1; if (rnd() < 0.3) o.smoothness = rnd() * 2; if (rnd() < 0.2) o.profile_shape = pick(["smooth", "sphere", "root", "inverse_square", "sharp", "linear"]); }
      if (rnd() < 0.5) return { name, args: { asset: g, faces: uniq(rows("face", 2)), ...o } };   // 2026-12-16：分叉的整条不做之后，整份的边多半被拒；两张面才常连得上
      const es = rnd() < 0.6 ? live(g, "edge") : uniq(rows("edge", 8));
      return { name, args: { asset: g, edges: es, ...(rnd() < 0.2 ? { faces: uniq(rows("face", 2)) } : {}), ...o } };
    }
    case "mesh.loft": {
      const o: Record<string, unknown> = {};
      if (rnd() < 0.5) o.cuts = wild ? -1 : Math.floor(rnd() * 4);
      if (rnd() < 0.2) o.closed = true;
      if (rnd() < 0.3) o.degree = 1 + Math.floor(rnd() * 4);
      if (rnd() < 0.2) o.method = "centripetal";
      if (rnd() < 0.2) return { name, args: { asset: g, sections: [uniq(rows("point", 4)), uniq(rows("point", 4)), ...(rnd() < 0.5 ? [uniq(rows("point", 4))] : [])], sections_closed: rnd() < 0.5, ...o } };   // 截面直接给（口子，12-03）
      const es = rnd() < 0.6 ? live(g, "edge") : uniq(rows("edge", 8));
      return { name, args: { asset: g, edges: es, ...(rnd() < 0.2 ? { faces: uniq(rows("face", 2)) } : {}), ...o } };
    }
    case "mesh.merge:by_distance": return { name: "mesh.merge", args: { asset: g, group: "by_distance", points: uniq(rows("point", 6)), ...(rnd() < 0.7 ? { distance: wild ? -1 : rnd() * 1.5 } : {}), ...((u): Record<string, boolean> => (u < 0.1 ? { only_unselected: true } : u < 0.4 ? { unselected: true } : {}))(rnd()) } };   // only_unselected 和 unselected 用同一颗骰子（不多掷）   // 2026-11-28：并到没给的点上
    case "mesh.inset_faces": return { name, args: { asset: g, faces: uniq(rows("face", 3)), distance: wild ? -1 : 0.01 + rnd() * 0.1, ...(rnd() < 0.4 ? { individual: true } : {}), ...(rnd() < 0.3 ? { depth: 0.05 } : {}), ...(rnd() < 0.3 ? { relative: true } : {}), ...(rnd() < 0.2 ? { boundary: false } : {}), ...(rnd() < 0.2 ? { edge_rail: true } : {}), ...(rnd() < 0.15 ? { outset: true } : {}), ...(rnd() < 0.2 ? { select_outer: true } : {}) } };   // 2026-11-28：区域 / 各自都走；2026-11-29 往外插、选外圈
    // 2026-11-28（上岸表第 12 件）；同日第 51 件（倒角全量照 Blender）：Blender 倒角的参数也随机带上
    case "mesh.bevel_points": { const ps = uniq(rows("point", 2)), u = rnd(); return { name, args: { asset: g, points: ps, width: wild ? 0 : 0.01 + u * 0.05, ...bevelExtras(u) } }; }
    case "mesh.bevel_edges": { const es = uniq(rows("edge", 2)), u = rnd(), seg: Record<string, unknown> = rnd() < 0.5 ? { segments: pick([1, 2, 3]) } : {}; return { name, args: { asset: g, edges: es, width: 0.01 + u * 0.05, ...bevelExtras(u), ...seg } }; }
    case "mesh.merge:all": {
      const e = row("edge"), ep = r.table(g, "edge"), two = ep && Number.isInteger(e) && ep.alive(e) && rnd() < 0.7 ? [ep.column("point")[2 * e], ep.column("point")[2 * e + 1]] : uniq(rows("point", 3));
      return { name: "mesh.merge", args: { asset: g, group: "all", points: two, ...((t): Record<string, string | number[]> => (t === "none" ? {} : { target: t }))(pick(["center", "first", "last", v3(2), "middle", "none"])) } };   // none = 不给 target（照默认 center）
    }
    case "mesh.make_edge_face": { const which = pick(["edges", "points", "points"]); return { name, args: { asset: g, [which]: uniq(rows(which === "edges" ? "edge" : "point", 4)) } }; }
    case "mesh.set_edge_marks": return { name, args: { asset: g, edges: uniq(rows("edge", 3)), mark: wild ? "glow" : pick(MARKS), on: rnd() < 0.7 } };
    // 2026-12-02（UX 表第 47 件）：位置调整十条。多半给整份或连着的一片（才成环），少数乱给
    case "mesh.flatten": case "mesh.straighten": {
      const all = live(g, "point"), ps = rnd() < 0.5 ? all : uniq(rows("point", 6)), es = rnd() < 0.6 ? live(g, "edge") : uniq(rows("edge", 4));
      const shape: Record<string, unknown> = name === "mesh.flatten" ? { plane: pick<unknown>(["best_fit", "normal", v3(2), [0, 0, 1]]) } : { line: pick<unknown>(["best_fit", "ends", v3(2), [1, 0, 0]]) };
      return { name, args: { asset: g, points: ps, edges: es, ...shape, ...(rnd() < 0.3 ? { groups: wild ? "all" : "together" } : {}), ...(rnd() < 0.2 ? { origin: v3(2) } : {}), ...(rnd() < 0.3 ? { influence: wild ? 2 : rnd() } : {}) } as never };
    }
    case "mesh.make_circle": {
      const which = pick(["edges", "edges", "faces", "points"]), all = live(g, which === "faces" ? "face" : which === "edges" ? "edge" : "point");
      const sel = rnd() < 0.5 ? all : uniq(rows(which === "faces" ? "face" : which === "edges" ? "edge" : "point", 5));
      return { name, args: { asset: g, [which]: sel, ...(rnd() < 0.3 ? { fit: wild ? "worst" : "inside" } : {}), ...(rnd() < 0.3 ? { radius: wild ? -1 : rnd() * 2 } : {}), ...(rnd() < 0.3 ? { regular: false } : {}), ...(rnd() < 0.3 ? { angle: rnd() * 6 } : {}), ...(rnd() < 0.3 ? { influence: rnd() } : {}) } };
    }
    case "mesh.space_evenly": case "mesh.relax": {
      const es = rnd() < 0.5 ? live(g, "edge") : uniq(rows("edge", 6)), interp: Record<string, unknown> = rnd() < 0.3 ? { interpolation: wild ? "quintic" : "linear" } : {};
      const more: Record<string, unknown> = name === "mesh.relax" ? { ...(rnd() < 0.5 ? { iterations: wild ? 0 : 1 + Math.floor(rnd() * 5) } : {}), ...(rnd() < 0.3 ? { regular: false } : {}) } : rnd() < 0.3 ? { influence: rnd() } : {};
      return { name, args: { asset: g, edges: es, ...interp, ...more } as never };
    }
    case "mesh.curve": return { name, args: { asset: g, points: uniq(rows("point", 4)), ...(rnd() < 0.3 ? { interpolation: "linear" } : {}), ...(rnd() < 0.3 ? { regular: false } : {}), ...(rnd() < 0.3 ? { boundaries: true } : {}), ...(rnd() < 0.3 ? { restriction: wild ? "both" : pick(["extrude", "indent"]) } : {}), ...(rnd() < 0.2 ? { influence: rnd() } : {}) } };
    case "mesh.to_sphere": return { name, args: { asset: g, points: rnd() < 0.5 ? live(g, "point") : uniq(rows("point", 6)), ...(rnd() < 0.4 ? { factor: wild ? 3 : rnd() } : {}), ...(rnd() < 0.2 ? { center: v3(2) } : {}) } };
    case "mesh.smooth_points": return { name, args: { asset: g, points: rnd() < 0.5 ? live(g, "point") : uniq(rows("point", 6)), ...(rnd() < 0.4 ? { factor: rnd() } : {}), ...(rnd() < 0.3 ? { repeat: wild ? 0 : 1 + Math.floor(rnd() * 3) } : {}), ...(rnd() < 0.2 ? { axes: [true, false, rnd() < 0.5] } : {}) } };
    case "mesh.smooth_laplacian": return { name, args: { asset: g, points: rnd() < 0.6 ? live(g, "point") : uniq(rows("point", 6)), ...(rnd() < 0.4 ? { lambda_factor: wild ? 0 : 0.1 + rnd() * 5 } : {}), ...(rnd() < 0.3 ? { repeat: 1 + Math.floor(rnd() * 3) } : {}), ...(rnd() < 0.3 ? { preserve_volume: false } : {}), ...(rnd() < 0.2 ? { axes: [rnd() < 0.5, true, true] } : {}) } };
    case "mesh.randomize": return { name, args: { asset: g, points: rnd() < 0.5 ? live(g, "point") : uniq(rows("point", 6)), ...(rnd() < 0.5 ? { offset: wild ? 99 : rnd() * 0.3 } : {}), ...(rnd() < 0.3 ? { uniform: rnd() } : {}), ...(rnd() < 0.3 ? { normal: rnd() } : {}), ...(rnd() < 0.3 ? { seed: Math.floor(rnd() * 100) } : {}) } };
    case "mesh.bisect": return { name, args: { asset: g, axis: wild ? "w" : pick(["x", "y", "z"]), ...(rnd() < 0.5 ? { clear: rnd() < 0.1 ? "both" : pick(["positive", "negative"]) } : {}) } };
    default: return { name: "mesh.flip_faces", args: { asset: g, faces: uniq(rows("face", 3)) } };
  }
}
