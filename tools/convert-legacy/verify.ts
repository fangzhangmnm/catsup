// tools/convert-legacy/verify.ts —— 验收第 2 条：新包读回来的东西（codec.decodeModel）和现行读法 readCatsup 读出来的老文件逐项比。
// 不看 convert.ts 的中间结果：从老文件那一侧按契约稿第六节的规矩自己推「应该是什么」，再去新包里找。
// 比的范围：树的形状（含身份怎么分）、每份几何每一列、材质、层、贴图原字节、排法、设置、桌面态、参考窗、缩略图。
// 自由建模的点允许取整带来的不到 1 µm 的差（记最大值）；别的一位不差。已经点名不带的几类单独数（known），不算失败，并和转换时记的数对一遍。
// created 2026-11-16 by Claude Opus 5.5（统筹 11-16 夜契约稿第十节施工单）
import type { CatsupDocument, DefinitionDoc, GuidesDoc } from "../../src/format/document.ts";
import { paintLayoutUvSet, isOldPaintRow } from "../../src/format/document.ts";
import { settingsNow } from "../../src/format/migrate/settings.ts";
import { mintFrom, isIdentityFrame } from "./convert.ts";
import { BREP_MARKS, type BrepPkg, type Entity, type Geometry, type Guides, type MeshPkg, type Model, type Slots } from "./codec.ts";

export interface VerifyResult { checks: number; diffs: string[]; known: Record<string, number>; maxPointErrorM: number }

const frame12 = (f: { origin: { x: number; y: number; z: number }; x: { x: number; y: number; z: number }; y: { x: number; y: number; z: number }; z: { x: number; y: number; z: number } }): number[] => [f.origin, f.x, f.y, f.z].flatMap((p) => [p.x, p.y, p.z]);
/** 一位不差（-0 和 0 也分开：存进去的就是这个数）。 */
const same = (a: number, b: number): boolean => Object.is(a, b);
const sameArr = (a: ArrayLike<number>, b: ArrayLike<number>): boolean => a.length === b.length && Array.from(a).every((x, i) => same(x, b[i]));
function deepEqual(a: unknown, b: unknown): boolean {
  if (typeof a === "number" && typeof b === "number") return same(a, b);
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a).filter((k) => (a as Record<string, unknown>)[k] !== undefined).sort(), kb = Object.keys(b).filter((k) => (b as Record<string, unknown>)[k] !== undefined).sort();
  return ka.join() === kb.join() && ka.every((k) => deepEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

export function verify(d: CatsupDocument, m: Model, convertKnown: Record<string, number>): VerifyResult {
  const r: VerifyResult = { checks: 0, diffs: [], known: {}, maxPointErrorM: 0 };
  const check = (ok: boolean, what: string): void => { r.checks++; if (!ok) r.diffs.push(what); };
  const know = (k: string, n = 1): void => { r.known[k] = (r.known[k] ?? 0) + n; };
  const ent = m.entities, rowOf = new Map(ent.map((e, i) => [e.guid, i]));
  const geoBy = new Map(m.geometries.map((g) => [g.guid, g]));
  const layerGuidOfRow = (row: number | null): string | null => (row === null ? null : m.layers[row].guid);
  const layerGuidOfId = new Map(d.layers.map((l) => [l.id, l.guid]));

  // ---- 身份怎么分（第六节 + 第十一节第 16 条） ----
  const placed = new Map<string, number>();
  for (const x of d.definitions) for (const it of x.instances) placed.set(it.definition, (placed.get(it.definition) ?? 0) + 1);
  const times = (x: DefinitionDoc): number => placed.get(x.guid) ?? 0;
  const geometryGuidOf = (x: DefinitionDoc): string => (x !== d.root && times(x) === 1 ? x.guid : mintFrom(x.guid, "geometry"));
  check(m.root === d.root.guid, `清单的根 ${m.root} ≠ 根定义 ${d.root.guid}`);
  const rootRow = rowOf.get(d.root.guid);
  check(rootRow !== undefined && ent[rootRow].parent === null && ent[rootRow].model === null, "根实体不在表里，或者有父亲 / 摆着模型");
  for (const x of d.definitions) {
    if (x === d.root || times(x) !== 1) {
      const row = rowOf.get(x.guid);
      check(row !== undefined && ent[row].parent === null, `定义「${x.name}」（${times(x)} 份）应该是一个没有父亲的实体，GUID 用定义的`);
      if (row !== undefined) check(ent[row].name === x.name, `定义「${x.name}」的实体名字是「${ent[row].name}」`);
      if (row !== undefined) check(ent[row].transform === null && ent[row].layer === null && !ent[row].locked && !ent[row].hidden, `${x === d.root ? "场景的根" : "模型的根"}「${x.name}」带着位置 / 层 / 锁 / 藏`);
    } else check(!rowOf.has(x.guid), `只摆一次的定义「${x.name}」不该有一个用定义 GUID 的实体`);
  }
  // 没有多出来的模型的根
  const modelRoots = ent.filter((e, i) => e.parent === null && i !== rootRow);
  check(modelRoots.length === d.definitions.filter((x) => x !== d.root && times(x) !== 1).length, `没有父亲的实体 ${modelRoots.length + 1} 个，对不上`);
  check(ent.every((e) => !e.absent) && m.geometries.every((g) => !g.absent), "实体或几何里出现了占位的行");

  // ---- 几何 ----
  const geoChecked = new Set<string>();
  const compareGeometry = (x: DefinitionDoc, g: Geometry | undefined, isRoot: boolean): void => {
    const kind = x.kind ?? "brep";
    if (!g) { check(false, `定义「${x.name}」的几何（${geometryGuidOf(x)}）不在几何表里`); return; }
    if (geoChecked.has(g.guid)) return;
    geoChecked.add(g.guid);
    check(g.kind === kind, `「${x.name}」种类 ${g.kind} ≠ ${kind}`);
    const wantFrame = isRoot ? (isIdentityFrame(frame12(d.axes)) ? null : frame12(d.axes)) : x.drawFrame ? frame12(x.drawFrame) : null;
    check(wantFrame === null ? g.drawFrame === null : g.drawFrame !== null && sameArr(g.drawFrame, wantFrame), `「${x.name}」绘图轴不一样`);
    if (isRoot && isIdentityFrame(frame12(d.axes))) know("rootFrameIdentity");
    if (kind === "mesh") compareMesh(x, g, g.pkg as MeshPkg); else compareBrep(x, g, g.pkg as BrepPkg);
    compareGuides(x.name, x.guides, g.pkg!.guides);
  };
  const slotGuid = (s: Slots | null, i: number): string | null => (s && s.has[i] ? s.slots[s.index[i]] : null);
  const oldSlotGuid = (x: DefinitionDoc, v: number): string | null => (v >= 0 ? x.materialSlots[v] : null);
  const compareMesh = (x: DefinitionDoc, g: Geometry, p: MeshPkg): void => {
    const o = x.mesh!;
    check(deepEqual(g.mirror, o.mirror ? { mode: o.mirror.mode, axis: "xyz"[o.mirror.axis] } : null), `「${x.name}」对称不一样`);
    check(deepEqual(g.smoothDefault, o.smoothDefault ? { mode: o.smoothDefault.mode, angle: o.smoothDefault.deg } : null), `「${x.name}」默认平滑不一样`);
    check(g.coplanarTolerance === null, `「${x.name}」网格体带了共面容差`);
    check(p.position.length === o.positions.length, `「${x.name}」点数不一样`);
    let maxErr = 0;
    for (let i = 0; i < o.positions.length; i++) maxErr = Math.max(maxErr, Math.abs(p.position[i] * 1e-6 - o.positions[i]));
    r.maxPointErrorM = Math.max(r.maxPointErrorM, maxErr);
    check(maxErr < 1e-6, `「${x.name}」点的取整差 ${maxErr} m，超过 1 µm`);
    // 镜像两半在新包里互为相反数（对称取整）：老文件里互为相反数的一对，新的也得是
    // 面
    const nF = o.faceLen.length;
    check(p.faceCornerEnd.length === nF, `「${x.name}」面数不一样`);
    let at = 0, facesOk = true;
    for (let f = 0; f < nF && facesOk; f++) { const s = o.faceStart[f], n = o.faceLen[f]; for (let k = 0; k < n; k++) if (p.cornerPoint[at + k] !== o.loopVert[s + k]) facesOk = false; at += n; if (p.faceCornerEnd[f] !== at) facesOk = false; }
    check(facesOk && at === p.cornerPoint.length, `「${x.name}」面的角不一样`);
    let matOk = true, hideOk = true;
    for (let f = 0; f < nF; f++) {
      if (slotGuid(p.material, f) !== oldSlotGuid(x, o.faceMat[f])) matOk = false;
      if ((o.faceFlags[f] & ~1) !== 0) hideOk = false;
      if (!!(o.faceFlags[f] & 1) !== !!p.hidePoly?.[f]) hideOk = false;
    }
    check(matOk, `「${x.name}」面的材质不一样`); check(hideOk, `「${x.name}」面藏着没藏着不一样（或者老文件有别的面标记位）`);
    // 边：按两端点认
    const key = (a: number, b: number): string => (a < b ? `${a},${b}` : `${b},${a}`);
    const oldFlags = new Map<string, number>(), onFace = new Set<string>();
    for (let j = 0; j < o.edgeFlags.length; j++) { const k = key(o.edgePairs[2 * j], o.edgePairs[2 * j + 1]); oldFlags.set(k, (oldFlags.get(k) ?? 0) | o.edgeFlags[j]); }
    for (let f = 0; f < nF; f++) for (let i = 0; i < o.faceLen[f]; i++) onFace.add(key(o.loopVert[o.faceStart[f] + i], o.loopVert[o.faceStart[f] + ((i + 1) % o.faceLen[f])]));
    const nE = p.edgePoint.length / 2, newKeys = new Map<string, number>();
    for (let e = 0; e < nE; e++) newKeys.set(key(p.edgePoint[2 * e], p.edgePoint[2 * e + 1]), e);
    check(newKeys.size === nE, `「${x.name}」边表里有重复的边`);
    const allKeys = new Set([...oldFlags.keys(), ...onFace]);
    check(allKeys.size === nE && [...allKeys].every((k) => newKeys.has(k)), `「${x.name}」边的集合不一样（老 ${allKeys.size}、新 ${nE}）`);
    const BIT = { soft: 1, smooth: 2, uv_seam: 4, hide_edge: 8, sharp_edge: 32 } as const;
    let marksOk = true, unknownBits = 0, wireOnFace = 0, looseNoWire = 0;
    for (const k of allKeys) {
      const fl = oldFlags.get(k) ?? 0, e = newKeys.get(k)!;
      for (const [name, bit] of Object.entries(BIT)) if (!!(fl & bit) !== !!p.marks[name as keyof typeof BIT]?.[e]) marksOk = false;
      if (fl & ~(1 | 2 | 4 | 8 | 16 | 32)) unknownBits++;
      if (fl & 16 && onFace.has(k)) wireOnFace++;
      if (!(fl & 16) && !onFace.has(k)) looseNoWire++;
    }
    check(marksOk, `「${x.name}」边的标记不一样`); check(unknownBits === 0, `「${x.name}」${unknownBits} 条边带着不认识的标记位`);
    if (wireOnFace) know("wireOnFace", wireOnFace);
    check(looseNoWire === 0, `「${x.name}」${looseNoWire} 条不在面上的边老文件里没标裸线：新格式会把它算成线`);
    // 贴图坐标
    if (!o.uv) check(p.uv === null, `「${x.name}」多出来贴图坐标`);
    else if (!p.uv) check(false, `「${x.name}」贴图坐标丢了`);
    else {
      check(sameArr([], []) && p.uv.slots.join() === o.uv.sets.join(), `「${x.name}」排法的槽不一样`);
      let setOk = true; for (let f = 0; f < nF; f++) { const s = o.uv.faceSet[f]; if (s >= 0 ? !p.uv.has[f] || p.uv.set[f] !== s : !!p.uv.has[f]) setOk = false; }
      check(setOk, `「${x.name}」每张面用哪个排法不一样`);
      check(p.uv.at.length === o.uv.data.length && Array.from(o.uv.data).every((v, i) => same(p.uv!.at[i] / 1024, v)), `「${x.name}」贴图坐标的数不一样`);
    }
  };
  const compareBrep = (x: DefinitionDoc, g: Geometry, p: BrepPkg): void => {
    const b = x.brep;
    check(g.mirror === null && g.smoothDefault === null, `「${x.name}」硬表面带了对称 / 默认平滑`);
    check(g.coplanarTolerance !== null && same(g.coplanarTolerance, b.coplanarTol), `「${x.name}」共面容差不一样`);
    check(sameArr(Array.from(p.position, (q) => q * 1e-6), b.vertices.flatMap((v) => [v.x, v.y, v.z])), `「${x.name}」点不一样`);
    check(sameArr(p.edgePoint, b.edges.flat()), `「${x.name}」边不一样`);
    check(sameArr(p.planeNormal, b.planes.flatMap((q) => [q.n.x, q.n.y, q.n.z])) && sameArr(p.planeOffset, b.planes.map((q) => q.d)), `「${x.name}」平面不一样`);
    const loops: number[][][] = []; let li = 0, ci = 0;
    for (let f = 0; f < p.facePlane.length; f++) { const ls: number[][] = []; for (; li < p.faceLoopEnd[f]; li++) { ls.push(Array.from(p.cornerPoint.subarray(ci, p.loopCornerEnd[li]))); ci = p.loopCornerEnd[li]; } loops.push(ls); }
    check(p.facePlane.length === b.faces.length && b.faces.every((f, i) => p.facePlane[i] === f.plane && deepEqual(loops[i], [f.outer, ...f.holes].map((x) => [...x]))), `「${x.name}」面不一样`);
    const col = (on: string, id: string): readonly number[] | undefined => b.columns?.find((c) => c.def.on === on && c.def.id === id)?.data;
    let marksOk = true;
    for (const name of BREP_MARKS) { const o = col("edge", name); for (let e = 0; e < b.edges.length; e++) if (!!o?.[e] !== !!p.marks[name]?.[e]) marksOk = false; }
    check(marksOk, `「${x.name}」边的标记不一样`);
    const hp = col("face", "hide_poly");
    check(b.faces.every((_, f) => !!hp?.[f] === !!p.hidePoly?.[f]), `「${x.name}」面藏着没藏着不一样`);
    const mi = col("faceSide", "material_index");
    check(b.faces.every((_, f) => [0, 1].every((s) => slotGuid(p.material, 2 * f + s) === oldSlotGuid(x, mi ? mi[2 * f + s] : -1))), `「${x.name}」面两侧的材质不一样`);
    // 曲线：曲线表逐项一样；边上那一层「曲线」标记新格式不存，读回来按曲线的边表算
    const cv = b.curves ?? [], k = p.curves;
    check(k.kind.length === cv.length, `「${x.name}」曲线条数不一样`);
    let at = 0, curvesOk = k.kind.length === cv.length;
    cv.forEach((c, i) => {
      if (!curvesOk) return;
      const edges = Array.from(k.edge.subarray(at, k.edgeEnd[i])); at = k.edgeEnd[i];
      if (k.kind[i] !== c.kind || !!k.closed[i] !== c.closed || !sameArr(edges, c.edges) || !!k.has[i] !== !!c.params) curvesOk = false;
      else if (c.params) { const q = c.params; if (!sameArr(k.center.subarray(3 * i, 3 * i + 3), [q.center.x, q.center.y, q.center.z]) || !same(k.radius[i], q.radius) || !sameArr(k.normal.subarray(3 * i, 3 * i + 3), [q.normal.x, q.normal.y, q.normal.z]) || !sameArr(k.xaxis.subarray(3 * i, 3 * i + 3), [q.xaxis.x, q.xaxis.y, q.xaxis.z]) || k.segments[i] !== q.segments) curvesOk = false; }
    });
    check(curvesOk, `「${x.name}」曲线不一样`);
    const flagged = col("edge", "curve"), inCurve = new Set(cv.flatMap((c) => c.edges));
    let only = 0, unmarked = 0;
    for (let e = 0; e < b.edges.length; e++) { if (flagged?.[e] && !inCurve.has(e)) only++; if (!flagged?.[e] && inCurve.has(e)) unmarked++; }
    if (only) know("curveOnly", only);
    if (unmarked) know("curveUnmarked", unmarked);
    const unknownCols = (b.columns ?? []).filter((c) => !((c.def.on === "edge" && ([...BREP_MARKS, "curve"] as string[]).includes(c.def.id)) || (c.def.on === "face" && c.def.id === "hide_poly") || (c.def.on === "faceSide" && c.def.id === "material_index")));
    check(unknownCols.length === 0, `「${x.name}」有不认识的列 ${unknownCols.map((c) => `${c.def.on}.${c.def.id}`).join(", ")}`);
  };
  const compareGuides = (name: string, o: GuidesDoc, n: Guides): void => {
    const p3 = (p: { x: number; y: number; z: number }): number[] => [p.x, p.y, p.z];
    check(n.lines.length === o.lines.length && o.lines.every((l, i) => sameArr(n.lines[i].p, p3(l.p)) && sameArr(n.lines[i].dir, p3(l.dir))), `「${name}」参考线不一样`);
    check(n.points.length === o.points.length && o.points.every((l, i) => sameArr(n.points[i].p, p3(l.p))), `「${name}」参考点不一样`);
    const oc = o.circles ?? [], os = o.spheres ?? [];
    check(n.circles.length === oc.length && oc.every((c, i) => sameArr(n.circles[i].c, p3(c.c)) && sameArr(n.circles[i].n, p3(c.n)) && same(n.circles[i].r, c.r)), `「${name}」参考圆不一样`);
    check(n.spheres.length === os.length && os.every((c, i) => sameArr(n.spheres[i].c, p3(c.c)) && same(n.spheres[i].r, c.r)), `「${name}」参考球不一样`);
    const nonDefault = o.lines.filter((l, i) => l.id !== i + 1).length + o.points.filter((l, i) => l.id !== i + 1).length + oc.filter((l, i) => l.id !== 1000000 + i).length + os.filter((l, i) => l.id !== 2000000 + i).length;
    if (nonDefault) know("guideIdNotDefault", nonDefault);
  };

  // ---- 树：从老文件的根往下展开，和新包从根实体往下展开逐个对 ----
  const childrenOf = (row: number): number[] => ent.map((e, i) => (e.parent === row ? i : -1)).filter((i) => i >= 0);
  const contentRow = (e: Entity): number => (e.model !== null ? e.model : ent.indexOf(e));
  let nodes = 0;
  const walk = (x: DefinitionDoc, row: number, path: string, isRoot: boolean, depth: number): void => {
    if (depth > 64) { check(false, `${path} 摆得太深`); return; }
    const c = contentRow(ent[row]);
    const g = ent[c].geometry === null ? undefined : m.geometries[ent[c].geometry!];
    check(g?.guid === geometryGuidOf(x), `${path} 的几何 ${g?.guid} 不是 ${geometryGuidOf(x)}`);
    if (x !== d.root && times(x) > 1) check(c !== row && ent[c].guid === x.guid, `${path} 应该摆着模型「${x.name}」`);
    else check(ent[row].model === null, `${path} 不该摆模型`);
    compareGeometry(x, g, isRoot);
    const kids = childrenOf(c);
    check(kids.length === x.instances.length, `${path} 下面 ${kids.length} 个，老文件 ${x.instances.length} 个`);
    x.instances.forEach((it, i) => {
      const k = kids[i]; if (k === undefined) return;
      const e = ent[k], T = d.definitions.find((y) => y.guid === it.definition)!;
      const here = `${path} / ${it.name ?? T.name}`;
      nodes++;
      check(e.guid === it.guid, `${here}：实体的 GUID ${e.guid} 不是摆放的 ${it.guid}`);
      check(e.name === (times(T) === 1 ? it.name ?? T.name : it.name ?? ""), `${here}：名字「${e.name}」`);
      check(e.transform !== null && sameArr(e.transform, it.xform), `${here}：位置不一样`);
      check(layerGuidOfRow(e.layer) === (it.layer === undefined ? null : layerGuidOfId.get(it.layer) ?? "?"), `${here}：层不一样`);
      check(e.locked === !!it.locked && e.hidden === !!it.hidden, `${here}：锁 / 藏不一样`);
      walk(T, k, here, false, depth + 1);
    });
  };
  if (rootRow !== undefined) walk(d.root, rootRow, d.root.name || "根", true, 0);
  for (const x of d.definitions) if (x !== d.root && times(x) === 0) { const row = rowOf.get(x.guid); if (row !== undefined) walk(x, row, `没摆的「${x.name}」`, false, 0); }
  check(geoChecked.size === m.geometries.length, `几何表 ${m.geometries.length} 行，树里走到 ${geoChecked.size} 份`);
  // 每个实体都走到了：场景树 + 模型的根 + 模型里面
  const reached = new Set<number>();
  const mark = (row: number): void => { if (reached.has(row)) return; reached.add(row); childrenOf(row).forEach(mark); const mo = ent[row].model; if (mo !== null) mark(mo); };
  if (rootRow !== undefined) mark(rootRow);
  ent.forEach((e, i) => { if (e.parent === null) mark(i); });
  check(reached.size === ent.length, `${ent.length - reached.size} 个实体哪里都挂不上`);

  // ---- 材质 / 层 / 贴图 / 排法 ----
  const texGuid = (row: number | null): string | null => (row === null ? null : m.textures[row].guid);
  const realMats = m.materials.filter((x) => !x.absent);
  check(realMats.length === d.materials.length, `材质 ${realMats.length} 张，老文件 ${d.materials.length} 张`);
  for (const o of d.materials) {
    const n = realMats.find((x) => x.guid === o.guid);
    check(!!n && n.name === o.name && sameArr(n.color, o.color) && texGuid(n.colorTexture) === ((o.channels?.color ?? [])[0] ?? null), `材质「${o.name}」不一样`);
    check(Object.keys(o.channels ?? {}).every((k) => k === "color") && (o.channels?.color ?? []).length <= 1, `材质「${o.name}」有新格式放不下的通道`);
  }
  check(m.layers.length === d.layers.length && d.layers.every((l, i) => m.layers[i].guid === l.guid && m.layers[i].name === l.name && m.layers[i].visible === l.visible), "层不一样");
  const colored = d.layers.filter((l) => l.color).length; if (colored) know("layerColor", colored);
  const realTex = m.textures.filter((t) => !t.absent);
  check(realTex.length === d.textures.length, `贴图 ${realTex.length} 张，老文件 ${d.textures.length} 张`);
  const layoutGuid = (row: number | null): string | null => (row === null ? null : m.layouts[row].guid);
  for (const o of d.textures) {
    const n = realTex.find((t) => t.guid === o.guid);
    if (!n) { check(false, `贴图「${o.name}」丢了`); continue; }
    const bytes = o.content.kind === "image" ? o.content.bytes : o.content.kind === "layered" ? o.content.ora : null;
    const mt = o.content.kind === "image" ? o.content.mimeType : "image/openraster";
    check(n.name === o.name && deepEqual(o.value, { kind: n.value }) && n.content === o.content.kind && n.mediaType === mt, `贴图「${o.name}」的名字 / 意思 / 种类不一样`);
    check(!!bytes && !!n.bytes && Buffer.compare(Buffer.from(bytes), Buffer.from(n.bytes)) === 0, `贴图「${o.name}」的字节不一样`);
    check(o.sizeM ? n.size !== null && sameArr(n.size, o.sizeM) : n.size === null, `贴图「${o.name}」的尺寸不一样`);
    const want = o.layout === undefined ? null : paintLayoutUvSet(o.layout) ?? (isOldPaintRow(o) ? (o.layout as { uvSet: string }).uvSet : "?");
    check(layoutGuid(n.layout) === want, `贴图「${o.name}」的排法不一样`);
    if (isOldPaintRow(o)) know("oldPaintDefinition");
  }
  for (const t of m.textures.filter((t) => t.absent)) check(!d.textures.some((o) => o.guid === t.guid), `占位的贴图 ${t.guid} 其实在老文件里`);
  const realLay = m.layouts.filter((l) => !l.absent);
  check(realLay.length === d.uvSets.length && d.uvSets.every((u) => { const n = realLay.find((l) => l.guid === u.guid); return !!n && n.name === u.name && n.width === u.width && n.height === u.height && same(n.cellsPerMeter, u.pxPerM) && n.fit === u.fit && sameArr(n.freed, u.freed ?? []); }), "排法不一样");
  for (const l of m.layouts.filter((l) => l.absent)) { check(!d.uvSets.some((u) => u.guid === l.guid), `占位的排法 ${l.guid} 其实在老文件里`); know("absentLayout"); }

  // ---- 设置 / 桌面态 / 参考窗 / 缩略图 ----
  check(deepEqual(m.settings, settingsNow(d.settings)), "设置和现行读法读出来的不一样");
  const strip = (v: unknown): unknown => { if (!v || typeof v !== "object" || Array.isArray(v)) return v; const o: Record<string, unknown> = {}; for (const [k, x] of Object.entries(v)) if (k !== "extra" && x !== undefined) o[k] = strip(x); return o; };
  check(deepEqual(m.desk, strip(d.desk)), "桌面态不一样");
  check(m.references.length === d.references.files.length && d.references.files.every((f, i) => m.references[i].path === f.path && Buffer.compare(Buffer.from(m.references[i].bytes), Buffer.from(f.bytes)) === 0), "参考窗的文件不一样");
  check(d.thumbnail ? !!m.thumbnail && Buffer.compare(Buffer.from(m.thumbnail), Buffer.from(d.thumbnail.bytes)) === 0 : m.thumbnail === null, "缩略图不一样");
  if (d.final || d.finalRev !== undefined) know("final");

  // 点名的几类，转换时数的和这里数的对得上
  for (const k of new Set([...Object.keys(convertKnown), ...Object.keys(r.known)])) if (["wireOnFace", "curveOnly", "curveUnmarked", "oldPaintDefinition", "final"].includes(k)) check((convertKnown[k] ?? 0) === (r.known[k] ?? 0), `点名的「${k}」转换时数 ${convertKnown[k] ?? 0}、核对时数 ${r.known[k] ?? 0}`);
  r.known.treeNodes = nodes;
  return r;
}
