// src/model-exchange/formats/glb.ts —— GLB（glTF 2.0，一个文件）。模型进出工单第 1 刀。created 2026-12-29 by Claude Code。
// 照 Khronos 的 glTF 2.0 规范写。上下级、同一个网格摆几份都留着；面切成三角形（glTF 只有三角形）。
import type { ExchangeFormat, Written } from "../format.ts";
import { utf8 } from "../format.ts";
import { readGlb } from "./glb-read.ts";
import { type ExchangeMesh, type ExchangeScene, Notes, trianglesOf } from "../scene.ts";
import { decompose, quaternionOf } from "../matrix.ts";

const FLOAT = 5126, UINT = 5125, NEAREST = 9728, LINEAR = 9729, CLAMP = 33071, ARRAY = 34962, ELEMENTS = 34963;

/** 一组角（点、法向、UV 都一样的并成一个）做成顶点。glTF 的一个顶点只有一份法向和 UV。 */
function verticesOf(mesh: ExchangeMesh, corners: ArrayLike<number>, withUv: boolean): { position: Float32Array; normal: Float32Array | null; uv: Float32Array | null; index: Uint32Array } {
  const head = new Int32Array(mesh.position.length / 3).fill(-1), next: number[] = [], first: number[] = [], index = new Uint32Array(corners.length);
  const N = mesh.normal, U = withUv && mesh.uv ? mesh.uv.map((x) => (Number.isNaN(x) ? 0 : x)) : null;   // glTF 不许 NaN：没有位置的角落在 0 0
  const same = (a: number, b: number): boolean => {
    if (N) for (let d = 0; d < 3; d++) if (N[3 * a + d] !== N[3 * b + d]) return false;
    return !U || (U[2 * a] === U[2 * b] && U[2 * a + 1] === U[2 * b + 1]);
  };
  for (let i = 0; i < corners.length; i++) {
    const c = corners[i]!, p = mesh.cornerPoint[c]!;
    let v = head[p]!;
    while (v >= 0 && !same(first[v]!, c)) v = next[v]!;
    if (v < 0) { v = first.length; first.push(c); next.push(head[p]!); head[p] = v; }
    index[i] = v;
  }
  const position = new Float32Array(3 * first.length), normal = N && new Float32Array(3 * first.length), uv = U && new Float32Array(2 * first.length);
  first.forEach((c, v) => {
    for (let d = 0; d < 3; d++) { position[3 * v + d] = mesh.position[3 * mesh.cornerPoint[c]! + d]!; if (normal) normal[3 * v + d] = N![3 * c + d]!; }
    if (uv) { uv[2 * v] = U![2 * c]!; uv[2 * v + 1] = U![2 * c + 1]!; }
  });
  return { position, normal, uv, index };
}

async function write(scene: ExchangeScene, baseName: string, tools: { readonly writtenBy: string }): Promise<Written> {
  const notes = new Notes(), parts: Uint8Array[] = [];
  let length = 0;
  const bufferViews: object[] = [], accessors: object[] = [];
  const view = (bytes: Uint8Array, target?: number): number => {
    bufferViews.push({ buffer: 0, byteOffset: length, byteLength: bytes.length, ...(target ? { target } : {}) });
    const pad = (4 - (bytes.length % 4)) % 4;
    parts.push(bytes); if (pad) parts.push(new Uint8Array(pad));
    length += bytes.length + pad;
    return bufferViews.length - 1;
  };
  const accessor = (data: Float32Array | Uint32Array, width: 1 | 2 | 3, target: number, range = false): number => {
    const extra: { min?: number[]; max?: number[] } = {};
    if (range) {
      extra.min = new Array<number>(width).fill(Infinity); extra.max = new Array<number>(width).fill(-Infinity);
      for (let i = 0; i < data.length; i++) { const d = i % width; if (data[i]! < extra.min[d]!) extra.min[d] = data[i]!; if (data[i]! > extra.max[d]!) extra.max[d] = data[i]!; }
    }
    accessors.push({ bufferView: view(new Uint8Array(data.buffer, data.byteOffset, data.byteLength), target), componentType: data instanceof Float32Array ? FLOAT : UINT, count: data.length / width, type: width === 1 ? "SCALAR" : `VEC${width}`, ...extra });
    return accessors.length - 1;
  };

  // 没有材质的面也给一个明写的白材质：glTF 不写材质 = 金属度 1，看上去是黑的
  const plain = { baseColorFactor: [1, 1, 1, 1], metallicFactor: 0, roughnessFactor: 1 };
  const materials: object[] = scene.materials.map((m) => ({
    name: m.name, pbrMetallicRoughness: { ...plain, ...(m.image === null ? {} : { baseColorTexture: { index: m.image } }) },
    ...(m.cutout ? { alphaMode: "MASK", alphaCutoff: 0.5 } : {}),
  }));
  let blank = -1;
  const materialAt = (i: number): number => { if (i >= 0) return i; if (blank < 0) { blank = materials.length; materials.push({ name: "Blank", pbrMetallicRoughness: plain }); } return blank; };

  const meshAt = scene.meshes.map((mesh) => {   // 一个三角形都没有的网格不写
    const t = trianglesOf(mesh); notes.add("zeroAreaFaces", t.skipped);
    const groups = new Map<number, number[]>();
    t.face.forEach((f, i) => { const m = mesh.faceMaterial[f]!, g = groups.get(m) ?? []; g.push(t.corner[3 * i]!, t.corner[3 * i + 1]!, t.corner[3 * i + 2]!); groups.set(m, g); });
    return { name: mesh.name, primitives: [...groups].map(([m, corners]) => {
      const v = verticesOf(mesh, corners, m >= 0 && scene.materials[m]!.image !== null);
      return { attributes: { POSITION: accessor(v.position, 3, ARRAY, true), ...(v.normal ? { NORMAL: accessor(v.normal, 3, ARRAY) } : {}), ...(v.uv ? { TEXCOORD_0: accessor(v.uv, 2, ARRAY) } : {}) }, indices: accessor(v.index, 1, ELEMENTS), material: materialAt(m), mode: 4 };
    }) };
  });
  const meshes: object[] = [], number = meshAt.map((m) => (m.primitives.length ? meshes.push(m) - 1 : null));

  const children = scene.nodes.map((): number[] => []), roots: number[] = [];
  scene.nodes.forEach((n, i) => (n.parent < 0 ? roots : children[n.parent]!).push(i));
  const nodes = scene.nodes.map((n, i) => {
    const t = decompose(n.matrix);
    if (!t) throw new Error(`glb: the matrix of node ${i} has skew`);
    const q = quaternionOf(t.rotation), mesh = n.mesh === null ? null : number[n.mesh]!;
    return {
      name: n.name, ...(mesh === null ? {} : { mesh }), ...(children[i]!.length ? { children: children[i] } : {}),
      ...(t.translation.some((x) => x !== 0) ? { translation: t.translation } : {}), ...(q[3] !== 1 ? { rotation: q } : {}), ...(t.scale.some((x) => x !== 1) ? { scale: t.scale } : {}),
    };
  });
  const samplers: object[] = [], samplerOf = new Map<boolean, number>();
  const images = scene.images.map((im) => ({ name: im.name, mimeType: im.mimeType, bufferView: view(im.bytes) }));
  const textures = scene.images.map((im, source) => {
    if (!samplerOf.has(im.nearest)) samplerOf.set(im.nearest, samplers.push({ magFilter: im.nearest ? NEAREST : LINEAR, minFilter: im.nearest ? NEAREST : LINEAR, wrapS: CLAMP, wrapT: CLAMP }) - 1);
    return { source, sampler: samplerOf.get(im.nearest) };
  });
  const some = (name: string, list: readonly object[]): object => (list.length ? { [name]: list } : {});   // glTF 不许空的清单
  const json = utf8(JSON.stringify({
    asset: { version: "2.0", generator: tools.writtenBy }, scene: 0, scenes: [{ name: baseName, ...(roots.length ? { nodes: roots } : {}) }],
    ...some("nodes", nodes), ...some("meshes", meshes), ...some("materials", materials), ...some("textures", textures), ...some("images", images), ...some("samplers", samplers),
    ...some("accessors", accessors), ...some("bufferViews", bufferViews), ...(length ? { buffers: [{ byteLength: length }] } : {}),
  }));
  const jsonLength = (json.length + 3) & ~3, total = 12 + 8 + jsonLength + (length ? 8 + length : 0), out = new Uint8Array(total), dv = new DataView(out.buffer);
  [0x46546c67, 2, total, jsonLength, 0x4e4f534a].forEach((x, i) => dv.setUint32(4 * i, x, true));
  out.fill(0x20, 20, 20 + jsonLength); out.set(json, 20);
  if (length) {
    let at = 20 + jsonLength;
    dv.setUint32(at, length, true); dv.setUint32(at + 4, 0x004e4942, true); at += 8;
    for (const p of parts) { out.set(p, at); at += p.length; }
  }
  return { files: [{ name: `${baseName}.glb`, bytes: out }], notes: notes.list() };
}

export const GLB: ExchangeFormat = Object.freeze<ExchangeFormat>({
  id: "glb", extension: "glb", mimeType: "model/gltf-binary",
  convention: Object.freeze({ up: "+y", front: "+z", hand: "right", metersPerUnit: 1, v: "down" } as const),
  write,
  read: async (files) => ({ ...await readGlb(files), convention: GLB.convention, unitWritten: true }),   // 规范写死了是米
});
