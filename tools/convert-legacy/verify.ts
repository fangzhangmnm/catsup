// tools/convert-legacy/verify.ts —— 新文件经新库读回来（ProjectFile.open → 解锁 → 全部装进来），和现行读法 readCatsup 读出来的老文件逐项比。
// 不看 convert.ts 的中间结果：从老文件那一侧按契约第四稿第八节的规矩自己推「应该是什么」，再去新文件里找。
// 比的范围：每个定义（GUID、名字、种类、scene / 自成一块 / 住在哪、几何每一列）、每个部件（在哪个定义里、摆谁、名字、位置、层、锁、藏）、
// 材质、层（默认层不转）、贴图原字节、排法、工作台（设置 / 尺度参考 / 开着哪个场景 / 桌面态 / 参考窗）、缩略图。
// 容差（施工单第十六节第 3 条）：位置差 ≤ 1 µm；旋转和缩放乘回矩阵，每个数和老的差 ≤ 1e-9；自由建模的点 < 1 µm（取整）；别的一位不差。
// 已经点名不带的几类单独数（known），不算失败，并和转换时记的数对一遍。
// created 2026-11-16 by Claude Opus 5.5（统筹 11-16 夜契约稿第十节施工单）
// 第二段丙（2026-11-17，Claude Opus 5.5，Catsup小弟）：整份改写——读回走新库，规矩照第三稿。
// 刀 5 丁（2026-11-18，Claude Opus 5.5，Catsup小弟）：改成第四稿——没有树和最上面的物体；定义转成定义、部件转成部件；没有默认层（第四十一节）。
import type { CatsupDocument, DefinitionDoc, GuidesDoc } from "../../src/format/document.ts";
import { paintLayoutUvSet, isOldPaintRow } from "../../src/format/document.ts";
import { settingsNow } from "../../src/format/migrate/settings.ts";
import { DEFAULT_SCALE_REFS } from "../../src/editor/scale-ref.ts";
import { GEOMETRY_ARRAYS, ProjectFile, THUMBNAIL_PATH, blockId, fillOmitted, guidText, parseOmitted, type BlockId } from "../../lib/file-format/index.ts";
import { memorySource, readSafetensors, type Tensor } from "../../lib/binary-layout/index.ts";
import type { Table } from "../../lib/undo-tables/index.ts";
import { nodeZipCodec } from "./node-zip-codec.ts";
import { BREP_MARKS, DESK_PATH, EXT_OF_MEDIA, MESH_MARKS, REFERENCES_DIR } from "./conventions.ts";
import { OLD_DEFAULT_LAYER, isRealMaterial } from "./builtins.ts";

export interface VerifyResult {
  checks: number; diffs: string[]; known: Record<string, number>;
  maxPointErrorM: number; maxPositionErrorM: number; maxMatrixError: number;
  /** 数据层名单里人的东西（自定义属性块、不认识的条目、清单里不认识的键；第三十七节：转换出来的应该一样都没有）。 */
  custom: readonly string[];
  /** 有不止一个部件的定义：部件的行的先后和老文件里孩子的先后一样的有几个（第四稿没有放先后的列，只是照写）。 */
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

/** 一块（common 或存部件的块）读成好查的样子：实体按 GUID、每种表按实体。 */
class View {
  readonly ent: Table; readonly rowOf = new Map<string, number>(); readonly live: number[] = [];
  private readonly comps = new Map<string, Map<number, number>>();
  readonly f: ProjectFile; readonly id: BlockId;
  constructor(f: ProjectFile, id: BlockId) {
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
  /** 明细（一样东西很多行，施工单第十八节）：实体 e 在那张表里的全部行，照行号。 */
  rowsOf(comp: string, e: number): number[] { const t = this.t(comp), ec = t.col("entity"), out: number[] = []; for (let r = 0; r < t.end; r++) if (t.alive(r) && ec[r] === e) out.push(r); return out; }
  /** 一行里一个 width 列的值。 */
  vec(comp: string, col: string, r: number, w: number): number[] { const d = this.t(comp).col(col); return Array.from({ length: w }, (_, i) => d[r * w + i]); }
}

export async function verify(d: CatsupDocument, bytes: Uint8Array, convertKnown: Record<string, number>): Promise<VerifyResult> {
  const r: VerifyResult = { checks: 0, diffs: [], known: {}, maxPointErrorM: 0, maxPositionErrorM: 0, maxMatrixError: 0, custom: [], siblingGroups: 0, siblingRowOrderKept: 0 };
  const check = (ok: boolean, what: string): void => { r.checks++; if (!ok) r.diffs.push(what); };
  const know = (k: string, n = 1): void => { r.known[k] = (r.known[k] ?? 0) + n; };

  const f = await ProjectFile.open(memorySource(bytes), { codec: nodeZipCodec, savedBy: "verify", devChecks: true });
  check(f.issues().length === 0, `读的时候数据层说有毛病：${f.issues().map((i) => `${i.code} ${i.block} ${i.detail}`).join("；")}`);
  check(f.derivedEntries().length === 0, `有派生数据的条目：${f.derivedEntries().join("、")}`);
  f.unlock();
  await f.loadAll();
  const listing = await f.scanCustom();
  r.custom = listing.items.map((i) => `${i.block ?? "（文件那一层）"} ${i.kind} ${i.name}`);
  check(listing.unread === 0 && listing.unreadable.length === 0, `名单没扫全：还有 ${listing.unread} 块没看，读不懂的块 ${listing.unreadable.join("、") || "没有"}`);
  check(r.custom.length === 0, `有人的东西（转换出来的应该一样都没有）：${r.custom.join("、")}`);
  const fileIssues = f.check();
  check(fileIssues.length === 0, `全部装进来以后查规矩：${fileIssues.map((i) => `${i.code} ${i.block} ${i.detail}`).join("；")}`);
  const C = new View(f, "common");

  // 槽在 common 的明细里（施工单第十八节）：代号 → GUID，由 definitionOf 照这个定义的行填好再比几何
  let slotsNow = { mat: new Map<number, string>(), lay: new Map<number, string>() };
  const slotRows = (comp: "material_slot" | "layout_slot", col: string, e: number, name: string): Map<number, string> => {
    const t = C.t(comp), out = new Map<number, string>();
    for (const r of C.rowsOf(comp, e)) {
      const code = t.col("code")[r], target = t.col(col)[r];
      check(!out.has(code), `「${name}」${comp} 代号 ${code} 写了两行`);
      out.set(code, C.guid(target));
      if (comp === "material_slot" && C.absent(target)) { check(!d.materials.some((m) => m.guid === C.guid(target)), `「${name}」材质槽指着占位的 ${C.guid(target)}，可它在老文件的材质表里`); absentMat.add(C.guid(target)); }
    }
    return out;
  };
  const absentMat = new Set<string>();
  const slotGuidAt = (a: Arrays, i: number): string | null => {
    const has = a.opt("face.material_slot.has", "BOOL"); if (!has || !has[i]) return null;
    const code = a.need("face.material_slot", "I32")[i];
    return slotsNow.mat.get(code) ?? `?${code}`;
  };
  /** 老槽号在新文件里应该指着什么：负数、空槽、内置正面 / 背面材质 = 空（第三十七节）。 */
  const oldSlotGuid = (x: DefinitionDoc, v: number): string | null => (v >= 0 && isRealMaterial(x.materialSlots[v]) ? x.materialSlots[v]! : null);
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
    if (!o.uv) check(!a.names.has("face.layout_slot") && !a.names.has("corner.uv_at"), `「${x.name}」多出来贴图坐标`);
    else {
      const set = a.need("face.layout_slot", "I32"), has = a.need("face.layout_slot.has", "BOOL"), uvAt = a.need("corner.uv_at", "I32");
      check(o.uv.sets.every((g, i) => slotsNow.lay.get(i) === g) && slotsNow.lay.size === o.uv.sets.length, `「${x.name}」排法的槽不一样`);
      let setOk = set.length === nF; for (let ff = 0; ff < nF; ff++) { const s = o.uv.faceSet[ff]; if (s >= 0 ? !has[ff] || set[ff] !== s : !!has[ff] || set[ff] !== 0) setOk = false; }
      check(setOk, `「${x.name}」每张面用哪个排法不一样`);
      check(a.meta["unit.corner.uv_at"] === "0.0009765625 cell" && uvAt.length === o.uv.data.length && Array.from(o.uv.data).every((v, i) => same(uvAt[i] / 1024, v)), `「${x.name}」贴图坐标的数不一样`);
    }
  };
  const compareBrep = (x: DefinitionDoc, a: Arrays): void => {
    const { b, faceBag, edgeBag } = flatOld(x);
    // 包（施工单第十九节）：每张面、每条边属于第几个组；没有组 = 一个包的数组都不写
    const bagNames = ["face.group", "face.group.has", "edge.group", "edge.group.has", "group.name.bytes", "group.name.end", "group.name.has"];
    if (!x.groups.length) check(bagNames.every((n) => !a.names.has(n)), `「${x.name}」没有组却写了包`);
    else {
      const same1 = (n: string, want: number[]): boolean => { const v = a.opt(`${n}`, "I32"), h = a.opt(`${n}.has`, "BOOL"); return !!v && !!h && v.length === want.length && want.every((g, i) => (g < 0 ? !h[i] && v[i] === 0 : !!h[i] && v[i] === g)); };
      check(same1("face.group", faceBag) && a.meta["ref.face.group"] === "group", `「${x.name}」每张面属于哪个包不一样`);
      check(same1("edge.group", edgeBag) && a.meta["ref.edge.group"] === "group", `「${x.name}」每条边属于哪个包不一样`);
      const names = a.names.has("group.name.bytes") ? a.texts("group.name") : [], nh = a.opt("group.name.has", "BOOL");
      check(names.length === x.groups.length && !!nh && x.groups.every((g, i) => (g.name === undefined ? !nh[i] && names[i] === "" : !!nh[i] && names[i] === g.name)), `「${x.name}」包的名字不一样`);
      know("groupAxes", x.groups.length);
    }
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
  /** 参考线、点、圆、球（施工单第十八节）：common 的明细，entity = 这个定义；点的坐标是 1 微米的整数格，老的数取到最近的格。 */
  const compareGuides = (name: string, o: GuidesDoc, e: number): void => {
    const um = (v: number): number => { const q = Math.round(Math.abs(v) * 1e6); return v < 0 ? -q : q; };
    const p3 = (p: { x: number; y: number; z: number }): number[] => [p.x, p.y, p.z];
    const cells = (p: { x: number; y: number; z: number }): number[] => p3(p).map(um);
    const col = (comp: string, c: string, w: number): number[] => C.rowsOf(comp, e).flatMap((r) => C.vec(comp, c, r, w));
    const gridOk = (comp: string, c: string): boolean => { const g = C.t(comp).grid(c); return !!g && g.unit === "1e-6 m" && g.bits === 32; };
    const oc = o.circles ?? [], os = o.spheres ?? [];
    check(sameArr(col("guide_line", "point", 3), o.lines.flatMap((l) => cells(l.p))) && sameArr(col("guide_line", "direction", 3), o.lines.flatMap((l) => p3(l.dir))) && gridOk("guide_line", "point"), `「${name}」参考线不一样`);
    check(sameArr(col("guide_point", "point", 3), o.points.flatMap((l) => cells(l.p))) && gridOk("guide_point", "point"), `「${name}」参考点不一样`);
    check(sameArr(col("guide_circle", "center", 3), oc.flatMap((c) => cells(c.c))) && sameArr(col("guide_circle", "normal", 3), oc.flatMap((c) => p3(c.n))) && sameArr(col("guide_circle", "radius", 1), oc.map((c) => c.r)), `「${name}」参考圆不一样`);
    check(sameArr(col("guide_sphere", "center", 3), os.flatMap((c) => cells(c.c))) && sameArr(col("guide_sphere", "radius", 1), os.map((c) => c.r)), `「${name}」参考球不一样`);
    const off = [...o.lines.map((l) => l.p), ...o.points.map((q) => q.p), ...oc.map((c) => c.c), ...os.map((c) => c.c)].flatMap(p3).filter((v) => Math.abs(um(v) * 1e-6 - v) > 1e-12).length;
    if (off) know("guideOffGrid", off);
    const nonDefault = o.lines.filter((l, i) => l.id !== i + 1).length + o.points.filter((l, i) => l.id !== i + 1).length + oc.filter((l, i) => l.id !== 1000000 + i).length + os.filter((l, i) => l.id !== 2000000 + i).length;
    if (nonDefault) know("guideIdNotDefault", nonDefault);
  };

  const byGuid = new Map(d.definitions.map((x) => [x.guid, x]));
  /** 一个定义那一行和它的几何（第四稿第四节：种类、共面容差、绘图轴在定义那一行；对称、默认平滑挂在定义上；几何的块的 GUID = 定义的）。 */
  const definitionOf = (x: DefinitionDoc, e: number): void => {
    const dt = C.t("definition"), dr = C.get("definition", e)!, kind = kindOf(x), name = x.name || "根";
    check(dt.text("kind", dr) === kind, `「${name}」种类 ${dt.text("kind", dr)} ≠ ${kind}`);
    const wantFrame = x === d.root ? (isIdentityFrame(frame12(d.axes)) ? null : frame12(d.axes)) : x.drawFrame ? frame12(x.drawFrame) : null;
    const hasFrame = !!dt.has("draw_frame")[dr];
    check(wantFrame === null ? !hasFrame : hasFrame && sameArr(C.vec("definition", "draw_frame", dr, 12), wantFrame), `「${name}」绘图轴不一样`);
    const hasTol = !!dt.has("coplanar_tolerance")[dr];
    if (kind === "brep") check(hasTol && same(dt.col("coplanar_tolerance")[dr], x.brep.coplanarTol), `「${name}」共面容差不一样`);
    else check(!hasTol, `「${name}」不是硬表面却带了共面容差`);
    const mi = C.get("mirror", e), sd = C.get("smooth_default", e);
    if (kind === "mesh") {
      const o = x.mesh!;
      check(o.mirror ? mi !== undefined && C.t("mirror").text("mode", mi) === o.mirror.mode && C.t("mirror").text("axis", mi) === "xyz"[o.mirror.axis] : mi === undefined, `「${name}」对称不一样`);
      check(o.smoothDefault ? sd !== undefined && C.t("smooth_default").text("mode", sd) === o.smoothDefault.mode && same(C.t("smooth_default").col("angle")[sd], o.smoothDefault.deg) : sd === undefined, `「${name}」默认平滑不一样`);
    } else check(mi === undefined && sd === undefined, `「${name}」不是网格体却带了对称 / 默认平滑`);
    compareGuides(name, x.guides, e);
    slotsNow = { mat: slotRows("material_slot", "material", e, name), lay: slotRows("layout_slot", "uv_layout", e, name) };
    if (kind !== "mesh") check(slotsNow.lay.size === 0, `「${name}」不是网格体却带了排法槽`);
    if (kind === "empty") check(slotsNow.mat.size === 0, `空的定义「${name}」带了材质槽`);
    const hasFile = !!dt.has("file")[dr];
    if (kind === "empty") { check(!hasFile && !f.blocks().some((b) => b.id === blockId("geometry", x.guid)), `空的定义「${name}」带了几何`); return; }
    const path = hasFile ? dt.text("file", dr) : "", blk = f.blocks().find((b) => b.id === blockId("geometry", x.guid));
    check(hasFile && !!blk && blk.kind === "geometry" && blk.path === path, `「${name}」几何的块不在 file 写的地方（${path || "没写 file"}）`);
    if (!blk) return;
    let arrays: Arrays;
    try { arrays = new Arrays(f.bytesOf(blk.id)); } catch (err) { check(false, `「${name}」几何的块读不了：${(err as Error).message}`); return; }
    if (kind === "mesh") compareMesh(x, arrays); else compareBrep(x, arrays);
    // 几何的块不指着外面（施工单第十八节）：面上的代号不写 ref.（不是本块里的行号）；用到的代号都在槽里，槽也都有人用
    check(!("ref.face.material_slot" in arrays.meta) && !("ref.face.layout_slot" in arrays.meta), `「${name}」面上的代号写了 ref.`);
    for (const [arr, m] of [["face.material_slot", slotsNow.mat], ["face.layout_slot", slotsNow.lay]] as const) {
      const v = arrays.opt(arr, "I32"), h = arrays.opt(`${arr}.has`, "BOOL"), used = new Set<number>();
      if (v) for (let i = 0; i < v.length; i++) if (!h || h[i]) used.add(v[i]);
      check([...used].every((c) => m.has(c)), `「${name}」${arr} 用了槽里没有的代号`);
      if (arr === "face.material_slot") check([...m.keys()].every((c) => used.has(c)), `「${name}」有没人用的材质槽`);
    }
    const allowed = new Set(GEOMETRY_ARRAYS[kind as "mesh" | "brep"]);
    const extra = [...arrays.names].filter((n) => !allowed.has(n));
    check(extra.length === 0, `「${name}」几何的块里有这一种几何不该有的数组：${extra.join("、")}`);
  };
  // ---- 定义（第四稿第八节：定义转成定义，GUID 照旧；根带 scene、自成一块；别的住在根那一块） ----
  const placed = new Map<string, number>();
  for (const x of d.definitions) for (const it of x.instances) placed.set(it.definition, (placed.get(it.definition) ?? 0) + 1);
  const kindOf = (x: DefinitionDoc): string => x.kind ?? "brep";
  const resGuids = (comp: string): string[] => C.live.filter((e) => !C.absent(e) && C.get(comp, e) !== undefined).map((e) => C.guid(e));
  const defsNew = resGuids("definition");
  check(defsNew.length === d.definitions.length && d.definitions.every((x) => defsNew.includes(x.guid)), `定义 ${defsNew.length} 个，老文件 ${d.definitions.length} 个（或者 GUID 不是老定义的）`);
  check(resGuids("scene").join() === d.root.guid, `带 scene 记号的是 ${resGuids("scene").join("、") || "没有"}，应该只有根定义 ${d.root.guid}（一次都没摆的不加，第四十节第 7 条）`);
  check(resGuids("part_block").join() === d.root.guid, `自成一块的定义是 ${resGuids("part_block").join("、") || "没有"}，应该只有根`);
  const RB = blockId("parts", d.root.guid);
  const partBlocks = f.blocks().filter((b) => b.kind === "parts");
  const rootE = C.rowOf.get(d.root.guid), pbr = rootE === undefined ? undefined : C.get("part_block", rootE);
  check(partBlocks.length === 1 && partBlocks[0].id === RB && pbr !== undefined && partBlocks[0].path === C.t("part_block").text("file", pbr), `存部件的块 ${partBlocks.map((b) => b.path).join("、")}，应该只有根那一块、在 part_block 写的地方`);
  for (const x of d.definitions) {
    const e = C.rowOf.get(x.guid);
    if (e === undefined || C.absent(e) || C.get("definition", e) === undefined) { check(false, `定义「${x.name}」（${x.guid}）不在 common 里`); continue; }
    check(C.name(e) === x.name, `定义「${x.name}」的名字是「${C.name(e)}」`);
    if (x !== d.root) check(C.refGuid("lives_in", "block", e) === d.root.guid, `定义「${x.name}」应该住在根那一块，lives_in 是 ${C.refGuid("lives_in", "block", e)}`);
    definitionOf(x, e);
  }
  const geoBlocks = f.blocks().filter((b) => b.kind === "geometry");
  const wantGeo = d.definitions.filter((x) => kindOf(x) !== "empty");
  check(geoBlocks.length === wantGeo.length && wantGeo.every((x) => geoBlocks.some((b) => b.id === blockId("geometry", x.guid))), `几何的块 ${geoBlocks.length} 个，有几何的定义 ${wantGeo.length} 个（几何的块的 GUID 要是定义的）`);

  // ---- 部件（第四稿第八节：部件转成部件，GUID 照旧；都在根那一块） ----
  const layerGuidOfId = new Map(d.layers.map((l) => [l.id, l.guid === OLD_DEFAULT_LAYER || l.id === 0 ? null : l.guid]));
  let nodes = 0, onDefault = 0;
  if (partBlocks.some((b) => b.id === RB)) {
    const P = new View(f, RB), pt = P.t("part");
    const living = P.live.filter((e) => !P.absent(e));
    const nInst = d.definitions.reduce((a, x) => a + x.instances.length, 0);
    check(living.length === nInst && living.every((e) => P.get("part", e) !== undefined), `根那一块住着 ${living.length} 行，老文件摆放 ${nInst} 个（每一行都该是部件）`);
    const inOf = (k: number): string | null => { const pr = P.get("part", k); return pr === undefined ? null : P.guid(pt.col("in")[pr]); };
    for (const x of d.definitions) {
      const mine = living.filter((k) => inOf(k) === x.guid).map((k) => P.guid(k)), want = x.instances.map((it) => it.guid);
      check(mine.length === want.length && want.every((g) => mine.includes(g)), `定义「${x.name}」里 ${mine.length} 个部件，老文件 ${want.length} 个（或者不是同样那几个）`);
      if (want.length > 1) { r.siblingGroups++; if (mine.join() === want.join()) r.siblingRowOrderKept++; }
      for (const it of x.instances) {
        const k = P.rowOf.get(it.guid);
        const Td = byGuid.get(it.definition)!;
        const here = `「${x.name || "根"}」/「${it.name ?? Td.name}」（${it.guid}）`;
        if (k === undefined || P.absent(k) || P.get("part", k) === undefined) { check(false, `${here}：不是根那一块里的部件`); continue; }
        nodes++;
        check(P.refGuid("part", "of", k) === it.definition, `${here}：摆的是 ${P.refGuid("part", "of", k)}，应该是「${Td.name}」（${it.definition}）`);
        check(P.name(k) === (it.name ?? ""), `${here}：名字「${P.name(k)}」，老文件这一份的名字「${it.name ?? ""}」`);
        comparePlacement(P, k, it.xform, here);
        const wantLayer = it.layer === undefined ? null : layerGuidOfId.has(it.layer) ? layerGuidOfId.get(it.layer)! : "?";
        if (it.layer !== undefined && wantLayer === null) onDefault++;
        check(P.refGuid("in_layer", "layer", k) === wantLayer, `${here}：层是 ${P.refGuid("in_layer", "layer", k)}，应该是 ${wantLayer ?? "没写（默认层不转，第四十一节）"}`);
        check((P.get("locked", k) !== undefined) === !!it.locked && (P.get("hidden", k) !== undefined) === !!it.hidden, `${here}：锁 / 藏不一样`);
      }
    }
    for (const e of P.live) if (P.absent(e)) { const k = f.resolve(P.guid(e)); check(k === "definition" || k === "layer", `根那一块里的占位 ${P.guid(e)} 在 common 里是 ${k ?? "找不到"}`); }
  }
  if (onDefault) know("onDefaultLayer", onDefault);

  // ---- 材质 / 层 / 贴图 / 排法 ----
  const mats = resGuids("material");
  check(mats.length === d.materials.length, `材质 ${mats.length} 张，老文件 ${d.materials.length} 张`);
  for (const o of d.materials) {
    const e = C.rowOf.get(o.guid), mr = e === undefined ? undefined : C.get("material", e);
    check(e !== undefined && mr !== undefined && C.name(e) === o.name && sameArr(C.vec("material", "color", mr, 3), o.color) && C.refGuid("material", "color_texture", e) === ((o.channels?.color ?? [])[0] ?? null), `材质「${o.name}」不一样`);
    check(Object.keys(o.channels ?? {}).every((k) => k === "color") && (o.channels?.color ?? []).length <= 1, `材质「${o.name}」有新格式放不下的通道`);
  }
  const layers = resGuids("layer"), userLayers = d.layers.filter((l) => layerGuidOfId.get(l.id) !== null);
  check(!layers.includes(OLD_DEFAULT_LAYER) && !C.rowOf.has(OLD_DEFAULT_LAYER), "默认层那一行转过来了（第四十一节：不转）");
  check(layers.join() === userLayers.map((l) => l.guid).join() && userLayers.every((l) => { const e = C.rowOf.get(l.guid)!; return C.name(e) === l.name && C.t("layer").col("visible")[C.get("layer", e)!] === (l.visible ? 1 : 0); }), "层不一样");
  const colored = userLayers.filter((l) => l.color).length; if (colored) know("layerColor", colored);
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
    check(!!bytesOld && sameBytes(f.bytesOf(blockId("texture", o.guid)), bytesOld), `贴图「${o.name}」的字节不一样`);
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
  check(livingCommon === defsNew.length + mats.length + layers.length + texs.length + lays.length, `common 里住着 ${livingCommon} 个实体，对不上资源的总数`);

  // ---- 工作台 / 缩略图 ----
  const wantEntries = [DESK_PATH, ...d.references.files.map((x) => `${REFERENCES_DIR}${x.path}`), ...(d.thumbnail ? [THUMBNAIL_PATH] : [])].sort();
  check(f.workbenchEntries().slice().sort().join() === wantEntries.join(), `工作台的条目 ${f.workbenchEntries().join("、")}，应该是 ${wantEntries.join("、")}`);
  try {
    const desk = JSON.parse(new TextDecoder().decode(await f.readEntry(DESK_PATH))) as Record<string, unknown>;
    const { scaleRefs, ...settings } = settingsNow(d.settings);
    check(Object.keys(desk).sort().join() === "desk,open_scene,scale_references,settings", `工作台的 desk.json 键是 ${Object.keys(desk).join("、")}`);
    check(desk.open_scene === d.root.guid, `开着的场景 ${String(desk.open_scene)} 不是根定义 ${d.root.guid}`);
    check(deepEqual(desk.settings, settings), "设置和现行读法读出来的不一样");
    check(deepEqual(desk.scale_references, [...(scaleRefs ?? DEFAULT_SCALE_REFS)]), "尺度参考和现行读法读出来的不一样");
    const strip = (v: unknown): unknown => { if (!v || typeof v !== "object" || Array.isArray(v)) return v; const o: Record<string, unknown> = {}; for (const [k, y] of Object.entries(v)) if (k !== "extra" && y !== undefined) o[k] = strip(y); return o; };
    check(deepEqual(desk.desk, strip(d.desk)), "桌面态不一样");
  } catch (err) { check(false, `工作台的 desk.json 读不了：${(err as Error).message}`); }
  for (const x of d.references.files) { const p = `${REFERENCES_DIR}${x.path}`; if (f.workbenchEntries().includes(p)) check(sameBytes(await f.readEntry(p), x.bytes), `参考窗的文件 ${x.path} 不一样`); }
  if (d.thumbnail && f.workbenchEntries().includes(THUMBNAIL_PATH)) check(sameBytes(await f.readEntry(THUMBNAIL_PATH), d.thumbnail.bytes), "缩略图不一样");
  if (d.final || d.finalRev !== undefined) know("final");

  if (absentMat.size) know("absentMaterial", absentMat.size);
  for (const k of new Set([...Object.keys(convertKnown), ...Object.keys(r.known)])) if (["wireOnFace", "curveOnly", "curveUnmarked", "oldPaintDefinition", "final", "absentLayout", "absentTexture", "absentMaterial", "guideOffGrid", "onDefaultLayer", "groupAxes"].includes(k)) check((convertKnown[k] ?? 0) === (r.known[k] ?? 0), `点名的「${k}」转换时数 ${convertKnown[k] ?? 0}、核对时数 ${r.known[k] ?? 0}`);
  r.known.parts = nodes;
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


/** 一个几何的块的数组：写着的照读，省掉的照 omitted.<名字> 铺回来（行数 = 同一张表里写着的数组的行数）。 */
/** 契约用的四种数在内存里的样子（BOOL 和 U8 一样是一个字节一个）。 */
interface DataOf { F64: Float64Array; I32: Int32Array; U8: Uint8Array; BOOL: Uint8Array }
/**
 * 老文件的硬表面连同组，拼成一份（verify 自己拼，不用 convert.ts 的；edited by Claude Opus 5.5 2026-11-18）：根在前，组照先后接在后面，
 * 点、边、平面、面、曲线的边各自挪号；列照「边 / 面 / 面的一侧」拼，哪一份没有就填声明的缺省值。faceBag / edgeBag = 第几个组，-1 = 根上的。
 */
export function flatOld(x: DefinitionDoc): { b: DefinitionDoc["brep"]; faceBag: number[]; edgeBag: number[] } {
  const parts = [x.brep, ...x.groups.map((g) => g.brep)];
  const out = { coplanarTol: x.brep.coplanarTol, vertices: [] as DefinitionDoc["brep"]["vertices"][number][], edges: [] as [number, number][], planes: [] as DefinitionDoc["brep"]["planes"][number][], faces: [] as DefinitionDoc["brep"]["faces"][number][] };
  const curves: NonNullable<DefinitionDoc["brep"]["curves"]>[number][] = [], faceBag: number[] = [], edgeBag: number[] = [];
  const defs = new Map<string, NonNullable<DefinitionDoc["brep"]["columns"]>[number]["def"]>();
  for (const p of parts) for (const c of p.columns ?? []) defs.set(`${c.def.on}.${c.def.id}`, c.def);
  const data = new Map<string, number[]>([...defs.keys()].map((k) => [k, []]));
  parts.forEach((p, i) => {
    const v0 = out.vertices.length, e0 = out.edges.length, p0 = out.planes.length;
    out.vertices.push(...p.vertices);
    out.edges.push(...p.edges.map(([u, v]): [number, number] => [u + v0, v + v0]));
    out.planes.push(...p.planes);
    out.faces.push(...p.faces.map((f) => ({ ...f, plane: f.plane + p0, outer: f.outer.map((q) => q + v0), holes: f.holes.map((h) => h.map((q) => q + v0)) })));
    curves.push(...(p.curves ?? []).map((c) => ({ ...c, edges: c.edges.map((e) => e + e0) })));
    faceBag.push(...p.faces.map(() => i - 1)); edgeBag.push(...p.edges.map(() => i - 1));
    for (const [k, d] of defs) {
      const n = d.on === "edge" ? p.edges.length : d.on === "face" ? p.faces.length : 2 * p.faces.length, c = (p.columns ?? []).find((y) => `${y.def.on}.${y.def.id}` === k);
      for (let j = 0; j < n; j++) data.get(k)!.push(c ? c.data[j] : d.fill);
    }
  });
  const b = { ...x.brep, ...out, columns: [...defs].map(([k, def]) => ({ def, data: data.get(k)! })), ...(curves.length || x.brep.curves ? { curves } : {}) };
  return { b: x.groups.length ? b : x.brep, faceBag, edgeBag };
}

export class Arrays {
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
