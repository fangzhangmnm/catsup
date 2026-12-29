// src/model-exchange/formats/fbx-read.ts —— 读 FBX。模型进出工单第 3 刀。created 2026-12-29 by Claude Code。
// 节点的矩阵照 FBX SDK 文档里那一串：T · Roff · Rp · Rpre · R · Rpost⁻¹ · Rp⁻¹ · Soff · Sp · S · Sp⁻¹；只管这个节点自己那份网格的「几何变换」做进网格里。
import type { Axis, Convention } from "../convention.ts";
import type { ExchangeFile, FormatTools, Parsed } from "../format.ts";
import { MeshBuilder } from "../mesh-builder.ts";
import { type Matrix34, IDENTITY, compose, multiply, rotationOfEuler } from "../matrix.ts";
import { ExchangeError, type ExchangeImage, type ExchangeMaterial, type ExchangeMesh, type ExchangeNode, Notes, bakeMesh } from "../scene.ts";
import { type FbxNode, readFbxNodes } from "./fbx-nodes.ts";
import { companion, imageMimeType, lastPart } from "./obj-read.ts";

const damaged = (why: string): ExchangeError => new ExchangeError("damagedFile", `fbx: ${why}`);
const child = (n: FbxNode | undefined, name: string): FbxNode | undefined => n?.children.find((c) => c.name === name);
const text = (n: FbxNode | undefined, i = 0): string => { const v = n?.values[i]; return v?.t === "S" ? v.v : ""; };
const list = (n: FbxNode | undefined): ArrayLike<number> | null => { const v = n?.values[0]; return v && (v.t === "i" || v.t === "d") ? v.v : null; };
const idOf = (n: FbxNode, i = 0): string => { const v = n.values[i]; return v?.t === "L" || v?.t === "I" ? String(v.v) : ""; };
const nameOf = (n: FbxNode): string => text(n, 1).split("\u0000\u0001")[0]!;
/** Properties70 里一格的数。没写 = undefined。 */
function property(n: FbxNode | undefined, name: string): number[] | undefined {
  const p = child(n, "Properties70")?.children.find((c) => text(c) === name);
  return p?.values.slice(4).flatMap((v) => (v.t === "D" || v.t === "I" ? [v.v] : v.t === "C" ? [v.v ? 1 : 0] : v.t === "L" ? [Number(v.v)] : []));
}
const one = (n: FbxNode | undefined, name: string, otherwise: number): number => property(n, name)?.[0] ?? otherwise;
const ORDER = ["xyz", "xzy", "yzx", "yxz", "zxy", "zyx"] as const;
const move = (v: readonly number[], sign = 1): Matrix34 => [1, 0, 0, sign * v[0]!, 0, 1, 0, sign * v[1]!, 0, 0, 1, sign * v[2]!];
const turn = (r: readonly number[]): Matrix34 => [r[0]!, r[1]!, r[2]!, 0, r[3]!, r[4]!, r[5]!, 0, r[6]!, r[7]!, r[8]!, 0];
const back = (r: readonly number[]): number[] => [r[0]!, r[3]!, r[6]!, r[1]!, r[4]!, r[7]!, r[2]!, r[5]!, r[8]!];

function matrixOf(m: FbxNode): Matrix34 {
  const v = (name: string, d: number): readonly number[] => { const x = property(m, name); return x?.length === 3 && x.every(Number.isFinite) ? x : [d, d, d]; };
  const active = one(m, "RotationActive", 0) !== 0, order = active ? ORDER[one(m, "RotationOrder", 0)] ?? "xyz" : "xyz";   // 没打开 RotationActive 的，前后那两截和次序不算数
  const s = v("Lcl Scaling", 1);
  return [
    move(v("Lcl Translation", 0)), move(v("RotationOffset", 0)), move(v("RotationPivot", 0)), ...(active ? [turn(rotationOfEuler(v("PreRotation", 0)))] : []), turn(rotationOfEuler(v("Lcl Rotation", 0), order)),
    ...(active ? [turn(back(rotationOfEuler(v("PostRotation", 0))))] : []), move(v("RotationPivot", 0), -1), move(v("ScalingOffset", 0)), move(v("ScalingPivot", 0)), [s[0]!, 0, 0, 0, 0, s[1]!, 0, 0, 0, 0, s[2]!, 0], move(v("ScalingPivot", 0), -1),
  ].reduce<Matrix34>(multiply, IDENTITY);
}
function geometricOf(m: FbxNode): Matrix34 | null {
  const t = property(m, "GeometricTranslation") ?? [0, 0, 0], r = property(m, "GeometricRotation") ?? [0, 0, 0], s = property(m, "GeometricScaling") ?? [1, 1, 1];
  return [...t, ...r].every((x) => x === 0) && s.every((x) => x === 1) ? null : compose(t, rotationOfEuler(r), s);
}

function conventionOf(settings: FbxNode | undefined): { convention: Convention; unitWritten: boolean } {
  const axis = (name: string, i: number): Axis => `${one(settings, `${name}Sign`, 1) < 0 ? "-" : "+"}${"xyz"[one(settings, name, i)] ?? "xyz"[i]}` as Axis;
  const up = axis("UpAxis", 1), front = axis("FrontAxis", 2), coord = axis("CoordAxis", 0), unit = property(settings, "UnitScaleFactor")?.[0];
  if (new Set([up[1], front[1], coord[1]]).size !== 3) throw damaged("the axes in GlobalSettings are not three different axes");
  const n = (a: Axis): [number, number] => ["xyz".indexOf(a[1]!), a[0] === "-" ? -1 : 1], [u, us] = n(up), [f, fs] = n(front), [, cs] = n(coord);
  const cross = ((f - u + 3) % 3 === 1 ? 1 : -1) * us * fs;   // 上 × 前 落在第三根轴的正边还是负边
  const good = unit !== undefined && unit > 0 && Number.isFinite(unit);
  return { convention: { up, front, hand: cross === cs ? "right" : "left", metersPerUnit: (good ? unit : 1) / 100, v: "up" }, unitWritten: good };
}

/** 一层挂在角、点、面上的数：交回「第几个角、哪个点、第几张面 → 那几个数从哪开始」。−1 = 没有。 */
function layerOf(layer: FbxNode | undefined, data: string, index: string, width: number): { readonly values: ArrayLike<number>; at(corner: number, point: number, face: number): number } | null {
  const values = list(child(layer, data)), order = text(child(layer, "ReferenceInformationType")) === "Direct" ? null : list(child(layer, index)), by = text(child(layer, "MappingInformationType"));
  if (!values) return null;
  return { values, at(c, p, f) {
    const i = by === "ByPolygonVertex" ? c : by === "ByVertice" || by === "ByVertex" ? p : by === "ByPolygon" ? f : 0, k = order ? order[i] ?? -1 : i;
    return k >= 0 && width * (k + 1) <= values.length ? width * k : -1;
  } };
}

/** slots = 这个节点上挂着的材质，照先后。 */
function meshOf(g: FbxNode, name: string, slots: readonly number[], notes: Notes): ExchangeMesh {
  const P = list(child(g, "Vertices")) ?? [], ring = list(child(g, "PolygonVertexIndex")) ?? [], b = new MeshBuilder(name, notes);
  for (let i = 0; i + 2 < P.length; i += 3) b.point(P[i]!, P[i + 1]!, P[i + 2]!);
  const N = layerOf(child(g, "LayerElementNormal"), "Normals", "NormalsIndex", 3), U = layerOf(child(g, "LayerElementUV"), "UV", "UVIndex", 2);
  const layer = child(g, "LayerElementMaterial"), M = list(child(layer, "Materials")), same = text(child(layer, "MappingInformationType")) !== "ByPolygon";
  let from = 0, f = 0;
  for (let c = 0; c < ring.length; c++) {
    if (ring[c]! >= 0) continue;
    const face = f;
    b.face(Array.from({ length: c + 1 - from }, (_, k) => {
      const at = from + k, point = at === c ? ~ring[at]! : ring[at]!, n = N ? N.at(at, point, face) : -1, u = U ? U.at(at, point, face) : -1;
      return { point, normal: n < 0 ? null : [N!.values[n]!, N!.values[n + 1]!, N!.values[n + 2]!] as const, uv: u < 0 ? null : [U!.values[u]!, U!.values[u + 1]!] as const };
    }), slots[(same ? M?.[0] : M?.[face]) ?? 0] ?? -1);
    from = c + 1; f++;
  }
  const m = b.done();
  if (!m) throw damaged(`geometry "${name}" has a position that is not a number`);
  return m;
}

export async function readFbx(files: readonly ExchangeFile[], tools: FormatTools): Promise<Parsed> {
  const top = await readFbxNodes(files[0]!.bytes, tools.codec), section = (name: string): FbxNode | undefined => top.find((n) => n.name === name), notes = new Notes();
  const objects = new Map<string, FbxNode>((section("Objects")?.children ?? []).map((n) => [idOf(n), n])), below = new Map<string, { id: string; prop: string }[]>();
  for (const c of section("Connections")?.children ?? []) { const to = idOf(c, 2), l = below.get(to) ?? []; l.push({ id: idOf(c, 1), prop: text(c, 3) }); below.set(to, l); }
  const under = (id: string, kind: string): { id: string; prop: string; node: FbxNode }[] => (below.get(id) ?? []).flatMap((x) => { const n = objects.get(x.id); return n?.name === kind ? [{ ...x, node: n }] : []; });
  let curves = false;
  for (const n of objects.values()) {
    const kind = text(n, 2);
    if (n.name === "Deformer" && kind === "Skin") notes.add("skins");
    if (n.name === "Deformer" && kind === "BlendShape") notes.add("morphs");
    if (n.name === "NodeAttribute" && kind === "Camera") notes.add("cameras");
    if (n.name === "NodeAttribute" && kind === "Light") notes.add("lights");
    if (n.name === "Geometry" && kind !== "Mesh" && kind !== "Shape") notes.add("curvesAndPatches");
    if (n.name === "AnimationCurve") curves = true;
  }
  if (curves) notes.add("animations");

  const images: ExchangeImage[] = [], imageAt = new Map<string, number | null>();
  const imageOf = (id: string, texture: FbxNode): number | null => {
    const seen = imageAt.get(id);
    if (seen !== undefined) return seen;
    const video = under(id, "Video")[0]?.node, path = [text(child(texture, "RelativeFilename")), text(child(texture, "FileName")), text(child(video, "RelativeFilename")), text(child(video, "Filename"))].find((x) => x) ?? nameOf(texture);
    const inside = child(video, "Content")?.values[0], bytes = inside?.t === "R" && inside.v.length ? inside.v.slice() : companion(files, path)?.bytes, mimeType = imageMimeType(path);
    let n: number | null = null;
    if (!bytes) notes.add("missingImages", 1, lastPart(path)); else if (!mimeType) notes.add("unsupportedImages", 1, lastPart(path));
    else n = images.push({ name: nameOf(texture) || lastPart(path), bytes, mimeType, nearest: false }) - 1;
    imageAt.set(id, n);
    return n;
  };
  const materials: ExchangeMaterial[] = [], materialAt = new Map<string, number>();
  const materialOf = (id: string, m: FbxNode): number => {
    let i = materialAt.get(id);
    if (i !== undefined) return i;
    const textures = [...under(id, "Texture"), ...under(id, "LayeredTexture").flatMap((l) => under(l.id, "Texture").slice(0, 1).map((t) => ({ ...t, prop: l.prop })))], base = textures.find((t) => t.prop === "DiffuseColor");
    notes.add("otherTextures", textures.filter((t) => t !== base).length);
    if (!base && property(m, "DiffuseColor")?.some((x) => x !== 1)) notes.add("materialColors");
    i = materials.push({ name: nameOf(m), image: base ? imageOf(base.id, base.node) : null, cutout: textures.some((t) => t.prop === "TransparentColor") }) - 1;
    materialAt.set(id, i);
    return i;
  };

  const nodes: ExchangeNode[] = [], meshes: ExchangeMesh[] = [], meshAt = new Map<string, number>(), seen = new Set<string>();
  const visit = (id: string, m: FbxNode, parent: number): void => {
    if (seen.has(id)) return;
    seen.add(id);
    const g = under(id, "Geometry").find((x) => text(x.node, 2) === "Mesh"), geometric = geometricOf(m);
    let mesh: number | null = null;
    if (g) {   // 同一份几何、同样的材质、同样的几何变换 = 同一个网格摆几份
      const slots = under(id, "Material").map((x) => materialOf(x.id, x.node)), key = JSON.stringify([g.id, slots, geometric]);
      if (!meshAt.has(key)) { const made = meshOf(g.node, nameOf(g.node) || nameOf(m), slots, notes); meshAt.set(key, meshes.push(geometric ? bakeMesh(made, geometric) : made) - 1); }
      mesh = meshAt.get(key)!;
    }
    const matrix = matrixOf(m);
    if (!matrix.every(Number.isFinite)) throw damaged(`the matrix of "${nameOf(m)}"`);
    const me = nodes.push({ name: nameOf(m), parent, matrix, mesh }) - 1;
    for (const c of under(id, "Model")) visit(c.id, c.node, me);
  };
  for (const r of under("0", "Model")) visit(r.id, r.node, -1);
  return { scene: { nodes, meshes, materials, images }, ...conventionOf(section("GlobalSettings")), notes: notes.list() };
}
