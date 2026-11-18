// tools/convert-legacy/verify.ts —— 新文件经新库读回来（ProjectFile.open → 解锁 → 全部装进来），和现行读法 readCatsup 读出来的老文件逐项比。
// 不看 convert.ts 的中间结果：从老文件那一侧按契约第三稿第六节的规矩自己推「应该是什么」（身份的算法照 conventions.ts），再去新文件里找。
// 比的范围：树的形状（每棵树 = 一个场景 + 一个最上面的物体、身份怎么分）、每个摆放、每份几何每一列、材质、层、贴图原字节、排法、工作台（设置 / 尺度参考 / 开着哪棵树 / 桌面态 / 参考窗）、缩略图。
// 容差（施工单第十六节第 3 条）：位置差 ≤ 1 µm；旋转和缩放乘回矩阵，每个数和老的差 ≤ 1e-9；自由建模的点 < 1 µm（取整）；别的一位不差。
// 已经点名不带的几类单独数（known），不算失败，并和转换时记的数对一遍。
// created 2026-11-16 by Claude Opus 5.5（统筹 11-16 夜契约稿第十节施工单）
// 第二段丙（2026-11-17，Claude Opus 5.5，Catsup小弟）：整份改写——读回走新库，规矩照第三稿。
import type { CatsupDocument, DefinitionDoc, GuidesDoc } from "../../src/format/document.ts";
import { paintLayoutUvSet, isOldPaintRow } from "../../src/format/document.ts";
import { settingsNow } from "../../src/format/migrate/settings.ts";
import { DEFAULT_SCALE_REFS } from "../../src/editor/scale-ref.ts";
import { ProjectFile, THUMBNAIL_PATH, fillOmitted, guidText, parseOmitted } from "../../lib/file-format/index.ts";
import { memorySource, readSafetensors, type Tensor } from "../../lib/binary-layout/index.ts";
import type { Table } from "../../lib/undo-tables/index.ts";
import { nodeZipCodec } from "./node-zip-codec.ts";
import { BREP_MARKS, DESK_PATH, EXT_OF_MEDIA, MESH_MARKS, REFERENCES_DIR, ident } from "./conventions.ts";
import { newGuidOf } from "./builtins.ts";

export interface VerifyResult {
  checks: number; diffs: string[]; known: Record<string, number>;
  maxPointErrorM: number; maxPositionErrorM: number; maxMatrixError: number;
  /** 读的时候数据层说的不认识的东西（应该是空的）。 */
  ignored: readonly string[];
  /** 有不止一个孩子的地方：行的先后和老文件里孩子的先后一样的有几处（第三稿没有放先后的列，只是照写）。 */
  siblingGroups: number; siblingRowOrderKept: number;
}

/** 一位不差（-0 和 0 也分开：存进去的就是这个数）。 */
const same = (a: number, b: number): boolean => Object.is(a, b);
const sameArr = (a: ArrayLike<number>, b: ArrayLike<number>): boolean => a.length === b.length && Array.from(a).every((x, i) => same(x, b[i]));
const sameBytes = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((x, i) => x === b[i]);
function deepEqual(a: unknown, b: unknown): boolean {
  if (typeof a === "number" && typeof b === "number") return same(a, b);
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a).filter((k) => (a as Record<string, unknown>)[k] !== undefined).sort(), kb = Object.keys(b).filter((k) => (b as Record<string, unknown>)[k] !== undefined).sort();
  return ka.join() === kb.join() && ka.every((k) => deepEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}
const frame12 = (f: { origin: { x: number; y: number; z: number }; x: { x: number; y: number; z: number }; y: { x: number; y: number; z: number }; z: { x: number; y: number; z: number } }): number[] => [f.origin, f.x, f.y, f.z].flatMap((p) => [p.x, p.y, p.z]);
const isIdentityFrame = (a: readonly number[]): boolean => a.every((v, i) => v === [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1][i] && !Object.is(v, -0));

/** 一块（common 或一棵树）读成好查的样子：实体按 GUID、每种组件按实体。 */
class View {
  readonly ent: Table; readonly rowOf = new Map<string, number>(); readonly live: number[] = [];
  private readonly comps = new Map<string, Map<number, number>>();
  readonly f: ProjectFile; readonly id: string;
  constructor(f: ProjectFile, id: string) {
    this.f = f; this.id = id;
    this.ent = f.table(id, "entity");
    for (let r = 0; r < this.ent.end; r++) if (this.ent.alive(r)) { this.live.push(r); this.rowOf.set(this.ent.guid(r), r); }
  }
  absent(r: number): boolean { return this.ent.col("absent")[r] === 1; }
  guid(r: number): string { return this.ent.guid(r); }
  t(comp: string): Table { return this.f.table(this.id, comp); }
  /** 实体 e 的某种组件在那张表里的行；没有 = undefined。同一个实体带两行 = 抛（数据层本来就该拦）。 */
  get(comp: string, e: number): number | undefined {
    let m = this.comps.get(comp);
    if (!m) {
      m = new Map(); const t = this.t(comp), ec = t.col("entity");
      for (let r = 0; r < t.end; r++) if (t.alive(r)) { if (m.has(ec[r])) throw new Error(`${this.id}: entity ${this.guid(ec[r])} has two ${comp} rows`); m.set(ec[r], r); }
      this.comps.set(comp, m);
    }
    return m.get(e);
  }
  /** 引用列指着的实体的 GUID。 */
  refGuid(comp: string, col: string, e: number): string | null {
    const r = this.get(comp, e); if (r === undefined) return null;
    const t = this.t(comp);
    if (t.columns.find((c) => c.name === col)?.optional && !t.has(col)[r]) return null;
    return this.guid(t.col(col)[r]);
  }
  name(e: number): string { const r = this.get("name", e); return r === undefined ? "" : this.t("name").text("text", r); }
  /** 一行里一个 width 列的值。 */
  vec(comp: string, col: string, r: number, w: number): number[] { const d = this.t(comp).col(col); return Array.from({ length: w }, (_, i) => d[r * w + i]); }
}

export async function verify(d: CatsupDocument, bytes: Uint8Array, convertKnown: Record<string, number>): Promise<VerifyResult> {
  const r: VerifyResult = { checks: 0, diffs: [], known: {}, maxPointErrorM: 0, maxPositionErrorM: 0, maxMatrixError: 0, ignored: [], siblingGroups: 0, siblingRowOrderKept: 0 };
  const check = (ok: boolean, what: string): void => { r.checks++; if (!ok) r.diffs.push(what); };
  const know = (k: string, n = 1): void => { r.known[k] = (r.known[k] ?? 0) + n; };

  const f = await ProjectFile.open(memorySource(bytes), { codec: nodeZipCodec, savedBy: "verify", devChecks: true });
  r.ignored = f.ignored();
  check(f.issues().length === 0, `读的时候数据层说有毛病：${f.issues().map((i) => `${i.code} ${i.block} ${i.detail}`).join("；")}`);
  check(r.ignored.length === 0, `读的时候有不认识的东西：${r.ignored.join("、")}`);
  check(f.derivedEntries().length === 0, `有派生数据的条目：${f.derivedEntries().join("、")}`);
  f.unlock();
  await f.loadAll();
  const fileIssues = f.check();
  check(fileIssues.length === 0, `全部装进来以后查规矩：${fileIssues.map((i) => `${i.code} ${i.block} ${i.detail}`).join("；")}`);
  const C = new View(f, "common");

  // ---- 身份怎么分（第三稿第六节） ----
  const placed = new Map<string, number>();
  for (const x of d.definitions) for (const it of x.instances) placed.set(it.definition, (placed.get(it.definition) ?? 0) + 1);
  const times = (x: DefinitionDoc): number => placed.get(x.guid) ?? 0;
  const isTree = (x: DefinitionDoc): boolean => x === d.root || times(x) !== 1;
  const kindOf = (x: DefinitionDoc): string => x.kind ?? "brep";
  const geometryGuidOf = (x: DefinitionDoc): string | null => (kindOf(x) === "empty" ? null : isTree(x) ? ident.treeGeometry(x.guid) : x.guid);
  const byGuid = new Map(d.definitions.map((x) => [x.guid, x]));
  const treeDefs = d.definitions.filter(isTree);
  const resGuids = (comp: string): string[] => C.live.filter((e) => !C.absent(e) && C.get(comp, e) !== undefined).map((e) => C.guid(e));
  const scenes = resGuids("scene");
  check(scenes.length === treeDefs.length && treeDefs.every((x) => scenes.includes(x.guid)), `场景 ${scenes.length} 个，应该是 ${treeDefs.length} 个（根、摆了多次的、没摆的定义各一个，GUID 用定义的）`);
  const treeBlocks = f.blocks().filter((b) => b.kind === "tree").map((b) => b.id);
  check(treeBlocks.length === treeDefs.length && treeDefs.every((x) => treeBlocks.includes(x.guid)), `树的块 ${treeBlocks.length} 个，对不上场景`);
  for (const x of treeDefs) { const e = C.rowOf.get(x.guid); if (e !== undefined) check(C.name(e) === x.name, `场景「${x.name}」的名字是「${C.name(e)}」`); }
  for (const x of d.definitions) if (!isTree(x)) check(!scenes.includes(x.guid), `只摆一次的定义「${x.name}」不该成场景`);

  // ---- 几何 ----
  const geoChecked = new Set<string>();
  const geometryOf = (x: DefinitionDoc, g: string | null, where: string): void => {
    const want = geometryGuidOf(x);
    check(g === want, `${where} 的几何是 ${g}，应该是 ${want}`);
    if (g === null || g !== want || geoChecked.has(g)) return;
    geoChecked.add(g);
    const e = C.rowOf.get(g);
    if (e === undefined || C.absent(e) || C.get("geometry", e) === undefined) { check(false, `几何 ${g}（「${x.name}」）不在 common 里`); return; }
    const gr = C.get("geometry", e)!, gt = C.t("geometry"), kind = kindOf(x);
    check(gt.text("kind", gr) === kind, `「${x.name}」种类 ${gt.text("kind", gr)} ≠ ${kind}`);
    check(C.get("name", e) === undefined, `「${x.name}」的几何带了名字（名字在物体 / 场景上）`);
    const wantFrame = x === d.root ? (isIdentityFrame(frame12(d.axes)) ? null : frame12(d.axes)) : x.drawFrame ? frame12(x.drawFrame) : null;
    const hasFrame = !!gt.has("draw_frame")[gr];
    check(wantFrame === null ? !hasFrame : hasFrame && sameArr(C.vec("geometry", "draw_frame", gr, 12), wantFrame), `「${x.name}」绘图轴不一样`);
    const hasTol = !!gt.has("coplanar_tolerance")[gr];
    if (kind === "brep") check(hasTol && same(gt.col("coplanar_tolerance")[gr], x.brep.coplanarTol), `「${x.name}」共面容差不一样`);
    else check(!hasTol, `「${x.name}」网格体带了共面容差`);
    const mi = C.get("mirror", e), sd = C.get("smooth_default", e);
    if (kind === "mesh") {
      const o = x.mesh!;
      check(o.mirror ? mi !== undefined && C.t("mirror").text("mode", mi) === o.mirror.mode && C.t("mirror").text("axis", mi) === "xyz"[o.mirror.axis] : mi === undefined, `「${x.name}」对称不一样`);
      check(o.smoothDefault ? sd !== undefined && C.t("smooth_default").text("mode", sd) === o.smoothDefault.mode && same(C.t("smooth_default").col("angle")[sd], o.smoothDefault.deg) : sd === undefined, `「${x.name}」默认平滑不一样`);
    } else check(mi === undefined && sd === undefined, `「${x.name}」硬表面带了对称 / 默认平滑`);
    const path = gt.text("file", gr), blk = f.blocks().find((b) => b.id === g);
    check(!!blk && blk.kind === "geometry" && blk.path === path, `「${x.name}」几何的块不在 file 写的地方（${path}）`);
    let arrays: Arrays;
    try { arrays = new Arrays(f.bytesOf(g)); } catch (err) { check(false, `「${x.name}」几何的块读不了：${(err as Error).message}`); return; }
    if (kind === "mesh") compareMesh(x, arrays); else compareBrep(x, arrays);
    compareGuides(x.name, x.guides, arrays);
    const allowed = new Set([...(kind === "mesh" ? MESH_ARRAYS : BREP_ARRAYS), ...GUIDE_ARRAYS]);
    const extra = [...arrays.names].filter((n) => !allowed.has(n));
    check(extra.length === 0, `「${x.name}」几何的块里有这一种几何不该有的数组：${extra.join("、")}`);
  };
  const slotGuidAt = (a: Arrays, i: number): string | null => {
    const has = a.opt("face.material_index.has", "BOOL"); if (!has || !has[i]) return null;
    const idx = a.need("face.material_index", "I32")[i], slots = a.guids("material_slot.guid");
    return slots[idx] ?? `?${idx}`;
  };
  const oldSlotGuid = (x: DefinitionDoc, v: number): string | null => (v >= 0 && x.materialSlots[v] ? newGuidOf(x.materialSlots[v]!) : null);
  const compareMesh = (x: DefinitionDoc, a: Arrays): void => {
    const o = x.mesh!;
    check(a.meta["unit.point.position"] === "1e-6 m", `「${x.name}」点的单位 ${a.meta["unit.point.position"]}`);
    const p = a.need("point.position", "I32");
    check(p.length === o.positions.length, `「${x.name}」点数不一样`);
    let maxErr = 0;
    for (let i = 0; i < o.positions.length; i++) maxErr = Math.max(maxErr, Math.abs(p[i] * 1e-6 - o.positions[i]));
    r.maxPointErrorM = Math.max(r.maxPointErrorM, maxErr);
    check(maxErr < 1e-6, `「${x.name}」点的取整差 ${maxErr} m，超过 1 µm`);
    const nF = o.faceLen.length, ends = a.need("face.corner_end", "I32"), cp = a.need("corner.point", "I32");
    check(ends.length === nF, `「${x.name}」面数不一样`);
    let at = 0, facesOk = ends.length === nF;
    for (let ff = 0; ff < nF && facesOk; ff++) { const s = o.faceStart[ff], n = o.faceLen[ff]; for (let k = 0; k < n; k++) if (cp[at + k] !== o.loopVert[s + k]) facesOk = false; at += n; if (ends[ff] !== at) facesOk = false; }
    check(facesOk && at === cp.length, `「${x.name}」面的角不一样`);
    const hide = a.opt("face.hide_poly", "BOOL");
    let matOk = true, hideOk = true;
    for (let ff = 0; ff < nF; ff++) {
      if (slotGuidAt(a, ff) !== oldSlotGuid(x, o.faceMat[ff])) matOk = false;
      if ((o.faceFlags[ff] & ~1) !== 0) hideOk = false;
      if (!!(o.faceFlags[ff] & 1) !== !!hide?.[ff]) hideOk = false;
    }
    check(matOk, `「${x.name}」面的材质不一样`); check(hideOk, `「${x.name}」面藏着没藏着不一样（或者老文件有别的面标记位）`);
    const key = (u: number, v: number): string => (u < v ? `${u},${v}` : `${v},${u}`);
    const oldFlags = new Map<string, number>(), onFace = new Set<string>();
    for (let j = 0; j < o.edgeFlags.length; j++) { const k = key(o.edgePairs[2 * j], o.edgePairs[2 * j + 1]); oldFlags.set(k, (oldFlags.get(k) ?? 0) | o.edgeFlags[j]); }
    for (let ff = 0; ff < nF; ff++) for (let i = 0; i < o.faceLen[ff]; i++) onFace.add(key(o.loopVert[o.faceStart[ff] + i], o.loopVert[o.faceStart[ff] + ((i + 1) % o.faceLen[ff])]));
    const ep = a.need("edge.point", "I32"), nE = ep.length / 2, newKeys = new Map<string, number>();
    for (let e = 0; e < nE; e++) newKeys.set(key(ep[2 * e], ep[2 * e + 1]), e);
    check(newKeys.size === nE, `「${x.name}」边表里有重复的边`);
    const allKeys = new Set([...oldFlags.keys(), ...onFace]);
    check(allKeys.size === nE && [...allKeys].every((k) => newKeys.has(k)), `「${x.name}」边的集合不一样（老 ${allKeys.size}、新 ${nE}）`);
    const BIT = { soft: 1, smooth: 2, uv_seam: 4, hide_edge: 8, sharp_edge: 32 } as const;
    const markCols = Object.fromEntries(MESH_MARKS.map((m) => [m, a.opt(`edge.${m}`, "BOOL")]));
    let marksOk = true, unknownBits = 0, wireOnFace = 0, looseNoWire = 0;
    for (const k of allKeys) {
      const fl = oldFlags.get(k) ?? 0, e = newKeys.get(k)!;
      for (const [name, bit] of Object.entries(BIT)) if (!!(fl & bit) !== !!markCols[name]?.[e]) marksOk = false;
      if (fl & ~(1 | 2 | 4 | 8 | 16 | 32)) unknownBits++;
      if (fl & 16 && onFace.has(k)) wireOnFace++;
      if (!(fl & 16) && !onFace.has(k)) looseNoWire++;
    }
    check(marksOk, `「${x.name}」边的标记不一样`); check(unknownBits === 0, `「${x.name}」${unknownBits} 条边带着不认识的标记位`);
    if (wireOnFace) know("wireOnFace", wireOnFace);
    check(looseNoWire === 0, `「${x.name}」${looseNoWire} 条不在面上的边老文件里没标裸线：新格式会把它算成线`);
    if (!o.uv) check(!a.names.has("face.uv_set") && !a.names.has("corner.uv_at"), `「${x.name}」多出来贴图坐标`);
    else {
      const slots = a.guids("layout_slot.guid"), set = a.need("face.uv_set", "I32"), has = a.need("face.uv_set.has", "BOOL"), uvAt = a.need("corner.uv_at", "I32");
      check(slots.join() === o.uv.sets.join(), `「${x.name}」排法的槽不一样`);
      let setOk = set.length === nF; for (let ff = 0; ff < nF; ff++) { const s = o.uv.faceSet[ff]; if (s >= 0 ? !has[ff] || set[ff] !== s : !!has[ff] || set[ff] !== 0) setOk = false; }
      check(setOk, `「${x.name}」每张面用哪个排法不一样`);
      check(a.meta["unit.corner.uv_at"] === "0.0009765625 cell" && uvAt.length === o.uv.data.length && Array.from(o.uv.data).every((v, i) => same(uvAt[i] / 1024, v)), `「${x.name}」贴图坐标的数不一样`);
    }
  };
  const compareBrep = (x: DefinitionDoc, a: Arrays): void => {
    const b = x.brep;
    const p = a.need("point.position", "I32");
    check(a.meta["unit.point.position"] === "1e-6 m" && sameArr(Array.from(p, (q) => q * 1e-6), b.vertices.flatMap((v) => [v.x, v.y, v.z])), `「${x.name}」点不一样`);
    check(sameArr(a.need("edge.point", "I32"), b.edges.flat()), `「${x.name}」边不一样`);
    check(sameArr(a.need("plane.normal", "F64"), b.planes.flatMap((q) => [q.n.x, q.n.y, q.n.z])) && sameArr(a.need("plane.offset", "F64"), b.planes.map((q) => q.d)), `「${x.name}」平面不一样`);
    const fp = a.need("face.plane", "I32"), fl = a.need("face.loop_end", "I32"), lc = a.need("loop.corner_end", "I32"), cp = a.need("corner.point", "I32");
    const loops: number[][][] = []; let li = 0, ci = 0;
    for (let ff = 0; ff < fp.length; ff++) { const ls: number[][] = []; for (; li < fl[ff]; li++) { ls.push(Array.from(cp.subarray(ci, lc[li]))); ci = lc[li]; } loops.push(ls); }
    check(fp.length === b.faces.length && b.faces.every((ff, i) => fp[i] === ff.plane && deepEqual(loops[i], [ff.outer, ...ff.holes].map((y) => [...y]))), `「${x.name}」面不一样`);
    const col = (on: string, id: string): readonly number[] | undefined => b.columns?.find((c) => c.def.on === on && c.def.id === id)?.data;
    let marksOk = true;
    for (const name of BREP_MARKS) { const o = col("edge", name), n = a.opt(`edge.${name}`, "BOOL"); for (let e = 0; e < b.edges.length; e++) if (!!o?.[e] !== !!n?.[e]) marksOk = false; }
    check(marksOk, `「${x.name}」边的标记不一样`);
    const hp = col("face", "hide_poly"), nh = a.opt("face.hide_poly", "BOOL");
    check(b.faces.every((_, ff) => !!hp?.[ff] === !!nh?.[ff]), `「${x.name}」面藏着没藏着不一样`);
    const mi = col("faceSide", "material_index");
    check(b.faces.every((_, ff) => [0, 1].every((s) => slotGuidAt(a, 2 * ff + s) === oldSlotGuid(x, mi ? mi[2 * ff + s] : -1))), `「${x.name}」面两侧的材质不一样`);
    const cv = b.curves ?? [];
    const kinds = a.names.has("curve.kind.bytes") ? a.texts("curve.kind") : [];
    check(kinds.length === cv.length, `「${x.name}」曲线条数不一样`);
    let curvesOk = kinds.length === cv.length;
    if (cv.length && curvesOk) {
      const closed = a.need("curve.closed", "BOOL"), ee = a.need("curve.edge_end", "I32"), ce = a.need("curve_edge.edge", "I32");
      const has = a.need("curve.center.has", "BOOL"), ctr = a.need("curve.center", "F64"), rad = a.need("curve.radius", "F64"), nor = a.need("curve.normal", "F64"), xa = a.need("curve.xaxis", "F64"), seg = a.need("curve.segments", "I32");
      let at = 0;
      cv.forEach((c, i) => {
        if (!curvesOk) return;
        const edges = Array.from(ce.subarray(at, ee[i])); at = ee[i];
        if (kinds[i] !== c.kind || !!closed[i] !== c.closed || !sameArr(edges, c.edges) || !!has[i] !== !!c.params) curvesOk = false;
        else if (c.params) { const q = c.params; if (!sameArr(ctr.subarray(3 * i, 3 * i + 3), [q.center.x, q.center.y, q.center.z]) || !same(rad[i], q.radius) || !sameArr(nor.subarray(3 * i, 3 * i + 3), [q.normal.x, q.normal.y, q.normal.z]) || !sameArr(xa.subarray(3 * i, 3 * i + 3), [q.xaxis.x, q.xaxis.y, q.xaxis.z]) || seg[i] !== q.segments) curvesOk = false; }
      });
    }
    check(curvesOk, `「${x.name}」曲线不一样`);
    const flagged = col("edge", "curve"), inCurve = new Set(cv.flatMap((c) => c.edges));
    let only = 0, unmarked = 0;
    for (let e = 0; e < b.edges.length; e++) { if (flagged?.[e] && !inCurve.has(e)) only++; if (!flagged?.[e] && inCurve.has(e)) unmarked++; }
    if (only) know("curveOnly", only);
    if (unmarked) know("curveUnmarked", unmarked);
    const unknownCols = (b.columns ?? []).filter((c) => !((c.def.on === "edge" && ([...BREP_MARKS, "curve"] as string[]).includes(c.def.id)) || (c.def.on === "face" && c.def.id === "hide_poly") || (c.def.on === "faceSide" && c.def.id === "material_index")));
    check(unknownCols.length === 0, `「${x.name}」有不认识的列 ${unknownCols.map((c) => `${c.def.on}.${c.def.id}`).join(", ")}`);
  };
  const compareGuides = (name: string, o: GuidesDoc, a: Arrays): void => {
    const p3 = (p: { x: number; y: number; z: number }): number[] => [p.x, p.y, p.z];
    const flat = (arr: string): Float64Array => a.opt(arr, "F64") as Float64Array ?? new Float64Array(0);
    const oc = o.circles ?? [], os = o.spheres ?? [];
    check(sameArr(flat("guide_line.point"), o.lines.flatMap((l) => p3(l.p))) && sameArr(flat("guide_line.direction"), o.lines.flatMap((l) => p3(l.dir))), `「${name}」参考线不一样`);
    check(sameArr(flat("guide_point.point"), o.points.flatMap((l) => p3(l.p))), `「${name}」参考点不一样`);
    check(sameArr(flat("guide_circle.center"), oc.flatMap((c) => p3(c.c))) && sameArr(flat("guide_circle.normal"), oc.flatMap((c) => p3(c.n))) && sameArr(flat("guide_circle.radius"), oc.map((c) => c.r)), `「${name}」参考圆不一样`);
    check(sameArr(flat("guide_sphere.center"), os.flatMap((c) => p3(c.c))) && sameArr(flat("guide_sphere.radius"), os.map((c) => c.r)), `「${name}」参考球不一样`);
    const nonDefault = o.lines.filter((l, i) => l.id !== i + 1).length + o.points.filter((l, i) => l.id !== i + 1).length + oc.filter((l, i) => l.id !== 1000000 + i).length + os.filter((l, i) => l.id !== 2000000 + i).length;
    if (nonDefault) know("guideIdNotDefault", nonDefault);
  };

  // ---- 树：每棵 = 一个场景 + 一个最上面的物体；从老定义往下展开逐个对 ----
  const layerGuidOfId = new Map(d.layers.map((l) => [l.id, newGuidOf(l.guid)]));
  let nodes = 0;
  for (const x of treeDefs) {
    if (!treeBlocks.includes(x.guid)) continue;
    const T = new View(f, x.guid);
    const sceneRow = T.rowOf.get(x.guid);
    check(sceneRow !== undefined && T.absent(sceneRow), `树「${x.name}」里没有指着自己场景的那一行`);
    const childrenOf = (row: number): number[] => T.live.filter((e) => !T.absent(e) && T.get("parent", e) !== undefined && T.t("parent").col("parent")[T.get("parent", e)!] === row);
    const tops = sceneRow === undefined ? [] : childrenOf(sceneRow);
    check(tops.length === 1, `树「${x.name}」最上面的物体 ${tops.length} 个，应该 1 个`);
    const reached = new Set<number>();
    if (tops.length === 1) {
      const top = tops[0]; reached.add(top);
      check(T.guid(top) === ident.topObject(x.guid), `树「${x.name}」最上面的物体 GUID ${T.guid(top)} 不是算出来的那个`);
      const extra = ["position", "rotation", "scale", "name", "in_layer", "locked", "hidden", "place_tree"].filter((c) => T.get(c, top) !== undefined);
      check(extra.length === 0, `树「${x.name}」最上面的物体带着 ${extra.join("、")}（它没有位置、旋转、缩放，第三稿 1.63）`);
      geometryOf(x, T.refGuid("use_geometry", "geometry", top), `树「${x.name}」最上面的物体`);
      const walk = (def: DefinitionDoc, row: number, path: string, depth: number): void => {
        if (depth > 64) { check(false, `${path} 摆得太深`); return; }
        const kids = childrenOf(row);
        const kidGuids = kids.map((k) => T.guid(k)), want = def.instances.map((it) => it.guid);
        check(kidGuids.length === want.length && want.every((g) => kidGuids.includes(g)), `${path} 下面 ${kids.length} 个，老文件 ${want.length} 个（或者不是同样那几个）`);
        if (want.length > 1) { r.siblingGroups++; if (kidGuids.join() === want.join()) r.siblingRowOrderKept++; }
        for (const it of def.instances) {
          const k = T.rowOf.get(it.guid);
          if (k === undefined || T.absent(k) || !kids.includes(k)) continue;
          reached.add(k); nodes++;
          const Td = byGuid.get(it.definition)!;
          const here = `${path} / ${it.name ?? Td.name}`;
          const wantName = times(Td) === 1 ? it.name ?? Td.name : it.name ?? "";
          check(T.name(k) === wantName, `${here}：名字「${T.name(k)}」`);
          comparePlacement(T, k, it.xform, here);
          check(T.refGuid("in_layer", "layer", k) === (it.layer === undefined ? null : layerGuidOfId.get(it.layer) ?? "?"), `${here}：层不一样`);
          check((T.get("locked", k) !== undefined) === !!it.locked && (T.get("hidden", k) !== undefined) === !!it.hidden, `${here}：锁 / 藏不一样`);
          if (times(Td) === 1) {
            check(T.get("place_tree", k) === undefined, `${here}：只摆一次的不该摆树`);
            geometryOf(Td, T.refGuid("use_geometry", "geometry", k), here);
            walk(Td, k, here, depth + 1);
          } else {
            check(T.get("use_geometry", k) === undefined, `${here}：摆树的物体不该自己带几何`);
            const tg = T.refGuid("place_tree", "tree", k);
            check(tg === Td.guid && f.resolve(Td.guid) === "scene", `${here}：应该摆树「${Td.name}」（${Td.guid}），摆的是 ${tg}`);
            check(T.get("parent", k) !== undefined && childrenOf(k).length === 0, `${here}：摆树的物体下面不该有孩子（内容在那棵树里）`);
          }
        }
      };
      walk(x, top, x === d.root ? (x.name || "根") : `树「${x.name}」`, 0);
    }
    const living = T.live.filter((e) => !T.absent(e));
    check(reached.size === living.length, `树「${x.name}」里 ${living.length - reached.size} 个物体哪里都挂不上`);
    for (const e of T.live) if (T.absent(e)) check(f.resolve(T.guid(e)) !== null, `树「${x.name}」里的占位 ${T.guid(e)} 在 common 里找不到`);
  }
  const geoInCommon = resGuids("geometry");
  check(geoChecked.size === geoInCommon.length, `common 里几何 ${geoInCommon.length} 份，树里走到 ${geoChecked.size} 份`);

  // ---- 材质 / 层 / 贴图 / 排法 ----
  const mats = resGuids("material");
  check(mats.length === d.materials.length, `材质 ${mats.length} 张，老文件 ${d.materials.length} 张`);
  for (const o of d.materials) {
    const e = C.rowOf.get(newGuidOf(o.guid)), mr = e === undefined ? undefined : C.get("material", e);
    check(e !== undefined && mr !== undefined && C.name(e) === o.name && sameArr(C.vec("material", "color", mr, 3), o.color) && C.refGuid("material", "color_texture", e) === ((o.channels?.color ?? [])[0] ?? null), `材质「${o.name}」不一样`);
    check(Object.keys(o.channels ?? {}).every((k) => k === "color") && (o.channels?.color ?? []).length <= 1, `材质「${o.name}」有新格式放不下的通道`);
  }
  const layers = resGuids("layer");
  check(layers.join() === d.layers.map((l) => newGuidOf(l.guid)).join() && d.layers.every((l) => { const e = C.rowOf.get(newGuidOf(l.guid))!; return C.name(e) === l.name && C.t("layer").col("visible")[C.get("layer", e)!] === (l.visible ? 1 : 0); }), "层不一样");
  const colored = d.layers.filter((l) => l.color).length; if (colored) know("layerColor", colored);
  const texs = resGuids("texture");
  check(texs.length === d.textures.length, `贴图 ${texs.length} 张，老文件 ${d.textures.length} 张`);
  const tt = C.t("texture");
  for (const o of d.textures) {
    const e = C.rowOf.get(o.guid), tr = e === undefined ? undefined : C.get("texture", e);
    if (e === undefined || tr === undefined) { check(false, `贴图「${o.name}」丢了`); continue; }
    const bytesOld = o.content.kind === "image" ? o.content.bytes : o.content.kind === "layered" ? o.content.ora : null;
    const mt = o.content.kind === "image" ? o.content.mimeType : "image/openraster";
    check(C.name(e) === o.name && deepEqual(o.value, { kind: tt.text("value", tr) }) && tt.text("content", tr) === o.content.kind && tt.text("media_type", tr) === mt, `贴图「${o.name}」的名字 / 意思 / 种类不一样`);
    check(tt.text("file", tr).endsWith(`.${EXT_OF_MEDIA[mt]}`), `贴图「${o.name}」的块后缀不对（${tt.text("file", tr)}）`);
    check(!!bytesOld && sameBytes(f.bytesOf(o.guid), bytesOld), `贴图「${o.name}」的字节不一样`);
    const hasSize = !!tt.has("size")[tr];
    check(o.sizeM ? hasSize && sameArr(C.vec("texture", "size", tr, 2), o.sizeM) : !hasSize, `贴图「${o.name}」的尺寸不一样`);
    const want = o.layout === undefined ? null : paintLayoutUvSet(o.layout) ?? (isOldPaintRow(o) ? (o.layout as { uvSet: string }).uvSet : "?");
    check(C.refGuid("texture", "uv_layout", e) === want, `贴图「${o.name}」的排法不一样`);
    if (isOldPaintRow(o)) know("oldPaintDefinition");
  }
  const lays = resGuids("uv_layout"), lt = C.t("uv_layout");
  check(lays.length === d.uvSets.length && d.uvSets.every((u) => { const e = C.rowOf.get(u.guid); const lr = e === undefined ? undefined : C.get("uv_layout", e); return lr !== undefined && C.name(e!) === u.name && lt.col("width")[lr] === u.width && lt.col("height")[lr] === u.height && same(lt.col("cells_per_meter")[lr], u.pxPerM) && lt.text("fit", lr) === u.fit && sameArr(lt.ints("freed", lr), u.freed ?? []); }), "排法不一样");
  // common 里占位的行：只许是断了的排法 / 贴图引用（老文件里就不在的）
  for (const e of C.live) if (C.absent(e)) {
    const g = C.guid(e);
    const byTex = d.textures.some((t) => t.layout !== undefined && (paintLayoutUvSet(t.layout) ?? (isOldPaintRow(t) ? (t.layout as { uvSet: string }).uvSet : null)) === g);
    const byMat = d.materials.some((m) => (m.channels?.color ?? [])[0] === g);
    check((byTex && !d.uvSets.some((u) => u.guid === g)) || (byMat && !d.textures.some((t) => t.guid === g)), `common 里有一行说不清来历的占位 ${g}`);
    if (byTex) know("absentLayout"); else if (byMat) know("absentTexture");
  }
  const livingCommon = C.live.filter((e) => !C.absent(e)).length;
  check(livingCommon === scenes.length + geoInCommon.length + mats.length + layers.length + texs.length + lays.length, `common 里住着 ${livingCommon} 个实体，对不上资源的总数`);

  // ---- 工作台 / 缩略图 ----
  const wantEntries = [DESK_PATH, ...d.references.files.map((x) => `${REFERENCES_DIR}${x.path}`), ...(d.thumbnail ? [THUMBNAIL_PATH] : [])].sort();
  check(f.workbenchEntries().slice().sort().join() === wantEntries.join(), `工作台的条目 ${f.workbenchEntries().join("、")}，应该是 ${wantEntries.join("、")}`);
  try {
    const desk = JSON.parse(new TextDecoder().decode(await f.readEntry(DESK_PATH))) as Record<string, unknown>;
    const { scaleRefs, ...settings } = settingsNow(d.settings);
    check(Object.keys(desk).sort().join() === "desk,open_scene,scale_references,settings", `工作台的 desk.json 键是 ${Object.keys(desk).join("、")}`);
    check(desk.open_scene === d.root.guid, `开着的树 ${String(desk.open_scene)} 不是根定义 ${d.root.guid}`);
    check(deepEqual(desk.settings, settings), "设置和现行读法读出来的不一样");
    check(deepEqual(desk.scale_references, [...(scaleRefs ?? DEFAULT_SCALE_REFS)]), "尺度参考和现行读法读出来的不一样");
    const strip = (v: unknown): unknown => { if (!v || typeof v !== "object" || Array.isArray(v)) return v; const o: Record<string, unknown> = {}; for (const [k, y] of Object.entries(v)) if (k !== "extra" && y !== undefined) o[k] = strip(y); return o; };
    check(deepEqual(desk.desk, strip(d.desk)), "桌面态不一样");
  } catch (err) { check(false, `工作台的 desk.json 读不了：${(err as Error).message}`); }
  for (const x of d.references.files) { const p = `${REFERENCES_DIR}${x.path}`; if (f.workbenchEntries().includes(p)) check(sameBytes(await f.readEntry(p), x.bytes), `参考窗的文件 ${x.path} 不一样`); }
  if (d.thumbnail && f.workbenchEntries().includes(THUMBNAIL_PATH)) check(sameBytes(await f.readEntry(THUMBNAIL_PATH), d.thumbnail.bytes), "缩略图不一样");
  if (d.final || d.finalRev !== undefined) know("final");

  for (const k of new Set([...Object.keys(convertKnown), ...Object.keys(r.known)])) if (["wireOnFace", "curveOnly", "curveUnmarked", "oldPaintDefinition", "final", "absentLayout", "absentTexture"].includes(k)) check((convertKnown[k] ?? 0) === (r.known[k] ?? 0), `点名的「${k}」转换时数 ${convertKnown[k] ?? 0}、核对时数 ${r.known[k] ?? 0}`);
  r.known.treeNodes = nodes;
  return r;

  /** 摆放：位置 / 旋转 / 缩放各自合不合约定，乘回去和老矩阵比。 */
  function comparePlacement(T: View, k: number, m: readonly number[], here: string): void {
    const pr = T.get("position", k), rr = T.get("rotation", k), sr = T.get("scale", k);
    let t = [0, 0, 0];
    if (pr !== undefined) {
      const g = T.t("position").grid("xyz");
      check(g?.unit === "1e-6 m", `${here}：位置的格子 ${g?.unit}`);
      const q = T.vec("position", "xyz", pr, 3);
      check(q.every(Number.isInteger) && !q.every((v) => v === 0), `${here}：位置不是整数格，或者在原点却写了一行`);
      t = q.map((v) => v * (g?.step ?? NaN));
    }
    let R = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    if (rr !== undefined) {
      const ax = T.vec("rotation", "axis", rr, 3), ang = T.t("rotation").col("angle")[rr];
      const big = Math.max(...ax.map(Math.abs));
      check(big === 1 && ax.some((v) => Math.abs(v) === 1), `${here}：旋转轴里绝对值最大的不是 1（${ax.join(", ")}）`);
      check(ang > 0 && ang <= 180, `${here}：旋转角 ${ang} 不在 (0, 180]`);
      if (ang === 180) check(ax.find((v) => v !== 0)! > 0, `${here}：转 180 度时轴的第一个不为零的分量是负的`);
      const n = Math.hypot(ax[0], ax[1], ax[2]), u = ax.map((v) => v / n), th = (ang * Math.PI) / 180, c = Math.cos(th), s = Math.sin(th), C1 = 1 - c;
      R = [
        [c + u[0] * u[0] * C1, u[0] * u[1] * C1 - u[2] * s, u[0] * u[2] * C1 + u[1] * s],
        [u[1] * u[0] * C1 + u[2] * s, c + u[1] * u[1] * C1, u[1] * u[2] * C1 - u[0] * s],
        [u[2] * u[0] * C1 - u[1] * s, u[2] * u[1] * C1 + u[0] * s, c + u[2] * u[2] * C1],
      ];
    }
    let S = [1, 1, 1];
    if (sr !== undefined) {
      S = T.vec("scale", "xyz", sr, 3);
      check(S.every((v) => v !== 0) && S[1] > 0 && S[2] > 0, `${here}：缩放 ${S.join(", ")} 不合约定（不为零、只有第一个可以是负的）`);
    }
    let maxM = 0, maxT = 0;
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) maxM = Math.max(maxM, Math.abs(R[i][j] * S[j] - m[4 * i + j]));
      maxT = Math.max(maxT, Math.abs(t[i] - m[4 * i + 3]));
    }
    r.maxMatrixError = Math.max(r.maxMatrixError, maxM); r.maxPositionErrorM = Math.max(r.maxPositionErrorM, maxT);
    check(maxM <= 1e-9, `${here}：旋转和缩放乘回去和老矩阵差 ${maxM.toExponential(2)}（> 1e-9）`);
    check(maxT <= 1e-6, `${here}：位置差 ${maxT.toExponential(2)} m（> 1 µm）`);
  }
}

const GUIDE_ARRAYS = ["guide_line.point", "guide_line.direction", "guide_point.point", "guide_circle.center", "guide_circle.normal", "guide_circle.radius", "guide_sphere.center", "guide_sphere.radius"];
const SLOT_ARRAYS = ["face.material_index", "face.material_index.has", "material_slot.guid", "face.hide_poly", "point.position", "edge.point", "corner.point"];
const MESH_ARRAYS = [...SLOT_ARRAYS, ...MESH_MARKS.map((m) => `edge.${m}`), "face.corner_end", "face.uv_set", "face.uv_set.has", "layout_slot.guid", "corner.uv_at"];
const BREP_ARRAYS = [...SLOT_ARRAYS, ...BREP_MARKS.map((m) => `edge.${m}`), "plane.normal", "plane.offset", "face.plane", "face.loop_end", "loop.corner_end",
  "curve.kind.bytes", "curve.kind.end", "curve.closed", "curve.edge_end", "curve_edge.edge", ...["center", "radius", "normal", "xaxis", "segments"].flatMap((n) => [`curve.${n}`, `curve.${n}.has`])];

/** 一个几何的块的数组：写着的照读，省掉的照 omitted.<名字> 铺回来（行数 = 同一张表里写着的数组的行数）。 */
/** 契约用的四种数在内存里的样子（BOOL 和 U8 一样是一个字节一个）。 */
interface DataOf { F64: Float64Array; I32: Int32Array; U8: Uint8Array; BOOL: Uint8Array }
class Arrays {
  readonly tensors: ReadonlyMap<string, Tensor>; readonly meta: Readonly<Record<string, string>>; readonly names: Set<string>;
  constructor(bytes: Uint8Array) {
    const { header, tensors } = readSafetensors(bytes);
    this.meta = header.meta; this.tensors = tensors;
    this.names = new Set([...tensors.keys()].filter((n) => n !== "padding"));
    for (const k of Object.keys(this.meta)) if (k.startsWith("omitted.")) this.names.add(k.slice(8));
  }
  private get(name: string): Tensor | undefined {
    const t = this.tensors.get(name);
    if (t) return t;
    const o = this.meta[`omitted.${name}`];
    if (o === undefined) return undefined;
    const table = name.slice(0, name.indexOf("."));
    const sib = [...this.tensors].find(([n, x]) => n.startsWith(`${table}.`) && !n.endsWith(".bytes") && !n.endsWith(".data") && x.shape.length >= 1);
    if (!sib) throw new Error(`${name} is omitted and no array of table ${table} is written`);
    return fillOmitted(parseOmitted(o, name), sib[1].shape[0]);
  }
  need<D extends keyof DataOf>(name: string, dtype: D): DataOf[D] {
    const t = this.opt(name, dtype);
    if (!t) throw new Error(`array ${name} missing`);
    return t;
  }
  opt<D extends keyof DataOf>(name: string, dtype: D): DataOf[D] | undefined {
    const t = this.get(name);
    if (!t) return undefined;
    if (t.dtype !== dtype) throw new Error(`${name} is ${t.dtype}, expected ${dtype}`);
    return t.data as DataOf[D];
  }
  guids(name: string): string[] { const d = this.opt(name, "U8"); if (!d) return []; return Array.from({ length: d.length / 16 }, (_, i) => guidText(d.subarray(i * 16, i * 16 + 16))); }
  texts(name: string): string[] {
    const b = this.need(`${name}.bytes`, "U8"), e = this.need(`${name}.end`, "I32"), out: string[] = []; let at = 0;
    for (const x of e) { out.push(new TextDecoder("utf-8", { fatal: true }).decode(b.subarray(at, x))); at = x; }
    return out;
  }
}
