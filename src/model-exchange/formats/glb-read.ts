// src/model-exchange/formats/glb-read.ts —— 读 GLB。模型进出工单第 3 刀。created 2026-12-29 by Claude Code。
import type { ExchangeFile, Parsed } from "../format.ts";
import { MeshBuilder } from "../mesh-builder.ts";
import { type Matrix34, IDENTITY, compose, rotationOfQuaternion } from "../matrix.ts";
import { ExchangeError, type ExchangeImage, type ExchangeMaterial, type ExchangeMesh, type ExchangeNode, Notes } from "../scene.ts";

interface TextureRef { index: number; texCoord?: number; extensions?: Record<string, unknown> }
interface Gltf {
  asset?: { version?: string }; scene?: number; scenes?: { nodes?: number[] }[]; extensionsRequired?: string[];
  nodes?: { name?: string; children?: number[]; mesh?: number; skin?: number; camera?: number; matrix?: number[]; translation?: number[]; rotation?: number[]; scale?: number[]; extensions?: Record<string, unknown> }[];
  meshes?: { name?: string; primitives: { attributes: Record<string, number>; indices?: number; material?: number; mode?: number; targets?: unknown[]; extensions?: Record<string, unknown> }[] }[];
  materials?: { name?: string; alphaMode?: string; pbrMetallicRoughness?: { baseColorFactor?: number[]; baseColorTexture?: TextureRef; metallicRoughnessTexture?: TextureRef }; normalTexture?: TextureRef; occlusionTexture?: TextureRef; emissiveTexture?: TextureRef }[];
  textures?: { source?: number; sampler?: number }[]; samplers?: { magFilter?: number }[]; images?: { name?: string; uri?: string; mimeType?: string; bufferView?: number }[];
  accessors?: { bufferView?: number; byteOffset?: number; componentType: number; normalized?: boolean; count: number; type: string; sparse?: { count: number; indices: { bufferView: number; byteOffset?: number; componentType: number }; values: { bufferView: number; byteOffset?: number } } }[];
  bufferViews?: { buffer: number; byteOffset?: number; byteLength: number; byteStride?: number }[]; animations?: unknown[];
}
/** 必需的扩展里认得的。别的（Draco、meshopt 压过的……）读不了，明说。 */
const KNOWN = new Set(["KHR_mesh_quantization", "KHR_materials_unlit", "KHR_texture_transform", "KHR_lights_punctual"]);
const SIZE: Readonly<Record<number, number>> = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, WIDTH: Readonly<Record<string, number>> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const NORMALIZE: Readonly<Record<number, number>> = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };
const damaged = (why: string): ExchangeError => new ExchangeError("damagedFile", `glb: ${why}`);
const at = <T>(list: readonly T[] | undefined, i: number, what: string): T => { const x = list?.[i]; if (x === undefined) throw damaged(`${what} ${i} does not exist`); return x; };

export async function readGlb(files: readonly ExchangeFile[]): Promise<Omit<Parsed, "convention" | "unitWritten">> {
  const bytes = files[0]!.bytes, dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 20 || dv.getUint32(0, true) !== 0x46546c67) throw damaged("not a GLB");
  if (dv.getUint32(4, true) !== 2) throw new ExchangeError("unsupportedFile", `glb: version ${dv.getUint32(4, true)}`);
  let json: Gltf | null = null, bin = new Uint8Array(0);
  for (let o = 12; o + 8 <= bytes.length;) {
    const n = dv.getUint32(o, true), kind = dv.getUint32(o + 4, true), chunk = bytes.subarray(o + 8, o + 8 + n);
    if (chunk.length !== n) throw damaged("a chunk is cut short");
    if (kind === 0x4e4f534a && !json) { try { json = JSON.parse(new TextDecoder().decode(chunk)) as Gltf; } catch (e) { throw damaged(String(e)); } }
    if (kind === 0x004e4942 && !bin.length) bin = chunk as Uint8Array<ArrayBuffer>;
    o += 8 + n;
  }
  if (!json) throw damaged("no JSON chunk");
  const g = json, notes = new Notes(), unknown = (g.extensionsRequired ?? []).filter((x) => !KNOWN.has(x));
  if (unknown.length) throw new ExchangeError("unsupportedFile", `glb: needs ${unknown.join(", ")}`);

  const viewBytes = (i: number): { data: Uint8Array; stride: number | undefined } => {
    const v = at(g.bufferViews, i, "bufferView"), data = bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength);
    if (v.buffer !== 0 || data.length !== v.byteLength) throw damaged(`bufferView ${i} is not inside the file`);
    return { data, stride: v.byteStride };
  };
  const numbers = (view: number, offset: number, component: number, normalized: boolean, count: number, width: number): Float64Array => {
    const { data, stride } = viewBytes(view), size = SIZE[component], step = stride ?? size! * width, d = new DataView(data.buffer, data.byteOffset, data.byteLength), out = new Float64Array(count * width);
    if (!size || (count && offset + (count - 1) * step + size * width > data.length)) throw damaged(`accessor over bufferView ${view} runs past its end`);
    const read = (o: number): number => (component === 5126 ? d.getFloat32(o, true) : component === 5125 ? d.getUint32(o, true) : component === 5123 ? d.getUint16(o, true) : component === 5122 ? d.getInt16(o, true) : component === 5121 ? d.getUint8(o) : d.getInt8(o));
    const k = normalized ? NORMALIZE[component] : undefined;
    for (let i = 0; i < count; i++) for (let w = 0; w < width; w++) { const x = read(offset + i * step + w * size); out[i * width + w] = k ? Math.max(-1, x / k) : x; }
    return out;
  };
  const accessor = (i: number, width: number): Float64Array => {
    const a = at(g.accessors, i, "accessor");
    if (WIDTH[a.type] !== width) throw damaged(`accessor ${i} is ${a.type}`);
    const out = a.bufferView === undefined ? new Float64Array(a.count * width) : numbers(a.bufferView, a.byteOffset ?? 0, a.componentType, !!a.normalized, a.count, width);
    if (a.sparse) {
      const s = a.sparse, where = numbers(s.indices.bufferView, s.indices.byteOffset ?? 0, s.indices.componentType, false, s.count, 1), values = numbers(s.values.bufferView, s.values.byteOffset ?? 0, a.componentType, !!a.normalized, s.count, width);
      where.forEach((to, k) => { for (let w = 0; w < width; w++) out[to * width + w] = values[k * width + w]!; });
    }
    return out;
  };

  const images: ExchangeImage[] = [], imageAt = new Map<string, number | null>();
  const imageOf = (texture: number): number | null => {
    const t = at(g.textures, texture, "texture");
    if (t.source === undefined) { notes.add("unsupportedImages"); return null; }
    const nearest = t.sampler !== undefined && g.samplers?.[t.sampler]?.magFilter === 9728, key = `${t.source} ${nearest}`, seen = imageAt.get(key);
    if (seen !== undefined) return seen;
    const im = at(g.images, t.source, "image"), data = /^data:([^;,]+);base64,(.*)$/s.exec(im.uri ?? "");
    let n: number | null = null;
    if (im.bufferView !== undefined) n = images.push({ name: im.name ?? "", bytes: viewBytes(im.bufferView).data.slice(), mimeType: im.mimeType ?? "image/png", nearest }) - 1;
    else if (data) n = images.push({ name: im.name ?? "", bytes: Uint8Array.from(atob(data[2]!), (c) => c.charCodeAt(0)), mimeType: data[1]!, nearest }) - 1;
    else notes.add("missingImages", 1, im.uri ?? im.name ?? "");
    imageAt.set(key, n);
    return n;
  };
  const uvSet: number[] = [];
  const materials = (g.materials ?? []).map((m, i): ExchangeMaterial => {
    const pbr = m.pbrMetallicRoughness, base = pbr?.baseColorTexture;
    if (pbr?.baseColorFactor?.some((x) => x !== 1)) notes.add("materialColors");
    if (base?.extensions?.["KHR_texture_transform"]) notes.add("otherTextures");
    notes.add("otherTextures", [m.normalTexture, m.occlusionTexture, m.emissiveTexture, pbr?.metallicRoughnessTexture].filter((x) => x).length);
    uvSet[i] = base?.texCoord ?? 0;
    return { name: m.name ?? `Material ${i + 1}`, image: base ? imageOf(base.index) : null, cutout: m.alphaMode === "MASK" || m.alphaMode === "BLEND" };
  });

  const meshes = (g.meshes ?? []).map((m, i): ExchangeMesh => {
    const b = new MeshBuilder(m.name ?? `Mesh ${i + 1}`, notes), firstPoint = new Map<number, number>();
    for (const prim of m.primitives) {
      const mode = prim.mode ?? 4;
      if (mode < 4) { notes.add("linesAndLoosePoints"); continue; }
      if (prim.targets?.length) notes.add("morphs");
      const pa = prim.attributes["POSITION"];
      if (pa === undefined) { notes.add("badFaces"); continue; }
      const P = accessor(pa, 3), material = prim.material ?? -1, na = prim.attributes["NORMAL"], ua = prim.attributes[`TEXCOORD_${uvSet[material] ?? 0}`];
      const N = na === undefined ? null : accessor(na, 3), U = ua === undefined ? null : accessor(ua, 2);
      if (!firstPoint.has(pa)) { firstPoint.set(pa, b.points); for (let k = 0; k < P.length; k += 3) b.point(P[k]!, P[k + 1]!, P[k + 2]!); }   // 几块共用一份点的，点只进来一次
      const first = firstPoint.get(pa)!, index = prim.indices === undefined ? Float64Array.from({ length: P.length / 3 }, (_, k) => k) : accessor(prim.indices, 1);
      const corner = (v: number) => ({ point: first + v, normal: N ? [N[3 * v]!, N[3 * v + 1]!, N[3 * v + 2]!] as const : null, uv: U ? [U[2 * v]!, U[2 * v + 1]!] as const : null });
      const triangle = (x: number, y: number, z: number): void => { if (Math.max(index[x]!, index[y]!, index[z]!) < P.length / 3) b.face([corner(index[x]!), corner(index[y]!), corner(index[z]!)], material); else notes.add("badFaces"); };
      if (mode === 4) for (let k = 0; k + 2 < index.length; k += 3) triangle(k, k + 1, k + 2);
      else if (mode === 5) for (let k = 0; k + 2 < index.length; k++) { if (k % 2) triangle(k + 1, k, k + 2); else triangle(k, k + 1, k + 2); }
      else for (let k = 1; k + 1 < index.length; k++) triangle(0, k, k + 1);
    }
    const done = b.done();
    if (!done) throw damaged(`mesh ${i} has a position that is not a number`);
    return done;
  });

  const nodes: ExchangeNode[] = [], seen = new Set<number>();
  const visit = (i: number, parent: number): void => {
    if (seen.has(i)) throw damaged(`node ${i} hangs under two parents`);
    seen.add(i);
    const n = at(g.nodes, i, "node");
    if (n.camera !== undefined) notes.add("cameras");
    if (n.extensions?.["KHR_lights_punctual"]) notes.add("lights");
    if (n.skin !== undefined) notes.add("skins");
    if (n.mesh !== undefined) at(meshes, n.mesh, "mesh");
    const m = n.matrix, matrix: Matrix34 = m ? [0, 1, 2].flatMap((r) => [m[r]!, m[4 + r]!, m[8 + r]!, m[12 + r]!]) : n.translation || n.rotation || n.scale ? compose(n.translation ?? [0, 0, 0], rotationOfQuaternion(n.rotation ?? [0, 0, 0, 1]), n.scale ?? [1, 1, 1]) : IDENTITY;
    if (matrix.length !== 12 || !matrix.every(Number.isFinite)) throw damaged(`the matrix of node ${i}`);
    const me = nodes.push({ name: n.name ?? "", parent, matrix, mesh: n.mesh ?? null }) - 1;
    for (const c of n.children ?? []) visit(c, me);
  };
  for (const r of g.scenes ? at(g.scenes, g.scene ?? 0, "scene").nodes ?? [] : (g.nodes ?? []).map((_, i) => i).filter((i) => !(g.nodes ?? []).some((n) => n.children?.includes(i)))) visit(r, -1);
  notes.add("animations", g.animations?.length ?? 0);
  return { scene: { nodes, meshes, materials, images }, notes: notes.list() };
}
