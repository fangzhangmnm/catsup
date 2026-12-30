// test/model-exchange-to-document.test.ts —— 枢纽的场景 → 文档，经「一次导入模型」那一步：形状、上下级、贴图、棱、改一格。模型进出工单第 4 刀。created 2026-12-29 by Claude Code。
import "../src/paint/kernel/test/kernel-shim.mjs";
import { installDomParserShim } from "../src/paint/kernel/test/xml-shim.mjs";
import { describe, it, eq, assert } from "./runner.mjs";
import { APIRegistry } from "../src/systems/api/registry.ts";
import type { ApiCall } from "../src/systems/api/index.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { PRODUCT_API_MODULES, productDocument } from "../scripts/gen-commands.mts";
import { attributeTablesOf } from "../src/utilities/attribute-tables/index.ts";
import { decodePngToBytes } from "../src/paint/kernel/src/backend/png-codec.ts";
import { type ImageImport, openFromBitmap } from "../src/image-import/index.ts";
import { modelImportStep } from "../src/user-space/interaction/model-import-step.ts";
import { assetLabel } from "../src/user-space/interaction/asset-name.ts";
import { sceneFromDocument } from "../src/systems/model-exchange/index.ts";
import { type ExchangeMesh, type ExchangeNode, type ExchangeNote, type ExchangeScene, HUB, IDENTITY, type Parsed, placedMeshes, readModel, trianglesOf, writeModel } from "../src/model-exchange/index.ts";
import { TOOLS, box, figure } from "./model-exchange-kit.ts";
import { nodeZipCodec } from "./node-zip-codec.ts";
import { gid } from "./document-walk-kit.ts";
import { softPaintingGraphics } from "./painting-kit.ts";
installDomParserShim();

const ROOT = gid(1), GRAPHICS = softPaintingGraphics();
let n = 0;
type Model = Parsed & { readonly format: "glb" | "fbx" | "3mf" | "obj"; readonly name: string };
async function imported(model: Model) {
  const d = withGeometryReadings(productDocument([], () => GRAPHICS)), api = new APIRegistry(d, PRODUCT_API_MODULES), images = new Map<number, ImageImport>();
  const run = (calls: readonly ApiCall[]): void => { api.runGesture([...calls]); };
  run([{ name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } }]);
  for (const [i, x] of model.scene.images.entries()) { const p = await decodePngToBytes(x.bytes); images.set(i, openFromBitmap({ width: p.w, height: p.h, data: new Uint8ClampedArray(p.data) }, x.name)); }
  const said: ExchangeNote[] = [], smoothed: string[] = [];
  const step = modelImportStep({ model: { parsed: model, images, smoothByAngle: (a) => { smoothed.push(a); return []; }, landed: (x) => { said.push(...x); } }, owner: ROOT, mint: () => gid(5000 + ++n) });
  run(step.first());
  return { d, run, step, smoothed, back: () => sceneFromDocument(d, ROOT, { hidden: false, codec: nodeZipCodec, nameOf: (a) => assetLabel(d.reader, a) }), change(v: object) { d.undo(); run(step.changed(step.follow!({ ...step.values, ...v }, Object.keys(v)[0]!))!); } };
}
const cube = (): ExchangeMesh => ({ ...box("盒", [0, 0, 0], [1, 2, 3]), uv: null, faceMaterial: new Int32Array(6).fill(-1) });
const parsedOf = (scene: ExchangeScene): Model => ({ scene, convention: HUB, unitWritten: true, notes: [], format: "glb", name: "测试" });
const sorted = (scene: ExchangeScene): string[] => placedMeshes(scene).flatMap((m) => Array.from(m.cornerPoint, (p, k) => [0, 1, 2].map((i) => m.position[3 * p + i]!.toFixed(4)).concat(m.uv && !Number.isNaN(m.uv[2 * k]!) ? [m.uv[2 * k]!.toFixed(3), m.uv[2 * k + 1]!.toFixed(3)] : ["-"]).join(","))).map((x) => x.replace(/-0\.0000/g, "0.0000")).sort();
const once = (xs: string[]): string[] => [...new Set(xs)].sort();
/** 体积：面都朝外才是正的。 */
const volumeOf = (scene: ExchangeScene): number => { let v = 0; for (const x of placedMeshes(scene)) { const t = trianglesOf(x); for (let i = 0; i < t.corner.length; i += 3) { const [a, b, c] = [0, 1, 2].map((k) => { const p = 3 * x.cornerPoint[t.corner[i + k]!]!; return Array.from(x.position.slice(p, p + 3)); }) as [number[], number[], number[]]; v += (a[0]! * (b[1]! * c[2]! - b[2]! * c[1]!) + a[1]! * (b[2]! * c[0]! - b[0]! * c[2]!) + a[2]! * (b[0]! * c[1]! - b[1]! * c[0]!)) / 6; } } return v; };
const same = (a: string[], b: string[], what: string): void => { const i = a.findIndex((x, k) => x !== b[k]); assert(a.length === b.length && i < 0, `${what}：${a.length} 对 ${b.length}，头一处 ${a[i]} 对 ${b[i]}`); };
const node = (name: string, mesh: number | null, parent = -1, at: readonly number[] = [0, 0, 0]): ExchangeNode => ({ name, parent, mesh, matrix: IDENTITY.map((x, k) => (k % 4 === 3 ? at[(k - 3) / 4]! : x)) });
/** 几张排成一条的四边形，每张自己的 UV 和材质。 */
const strip = (uvs: readonly (readonly number[])[], materials: readonly number[]): ExchangeMesh => ({
  name: "条", normal: null, position: Float64Array.from(uvs.flatMap((_, i) => [i, 0, 0, i + 1, 0, 0, i + 1, 0, 1, i, 0, 1])), faceStart: Uint32Array.from({ length: uvs.length + 1 }, (_, i) => 4 * i),
  cornerPoint: Uint32Array.from({ length: 4 * uvs.length }, (_, i) => i), uv: Float64Array.from(uvs.flat()), faceMaterial: Int32Array.from(materials),
});

describe("模型进出：枢纽 → 文档", () => {
  it("四种格式各走一圈：写出去、读进来、建进文档、再拿出来，形状、上下级、摆放、贴图都在", async () => {
    const want = sorted(figure());   // GLB 只有三角形：角比「哪些」，不比「几个」
    for (const f of ["glb", "fbx", "obj", "3mf"] as const) {
      const m = await imported(await readModel([(await writeModel(f, figure(), "人", TOOLS)).file], TOOLS)), { scene } = await m.back();
      const strip3mf = (xs: string[]): string[] => (f === "3mf" ? xs.map((x) => x.split(",").slice(0, 3).join(",")).sort() : xs);
      same(once(strip3mf(sorted(scene))), once(strip3mf(want)), f); assert(Math.abs(volumeOf(scene) - volumeOf(figure())) < 1e-4, `${f} 的面都朝外`);
      eq(f === "3mf" || scene.images.length > 0, true, `${f} 的贴图`);
    }
  });
  it("一样东西：摆放做进点里，名字是文件名；几样：外面套一层空的；同一个网格摆两份是一个定义", async () => {
    const one = await imported(parsedOf({ nodes: [node("盒", 0, -1, [5, 0, 0])], meshes: [cube()], materials: [], images: [] }));
    const a = (await one.back()).scene;
    eq(a.nodes.map((x) => x.name).join(), "测试"); assert(a.nodes[0]!.matrix.every((x, k) => x === IDENTITY[k]), "没有摆放"); same(sorted(a), sorted({ nodes: [node("", 0, -1, [5, 0, 0])], meshes: [cube()], materials: [], images: [] }), "挪过的盒子");
    one.change({ origin_h: "center" });
    const b = placedMeshes((await one.back()).scene)[0]!, xs = Array.from(b.position).filter((_, i) => i % 3 === 0);
    assert(Math.abs(Math.min(...xs) + Math.max(...xs)) < 1e-6, "原点改成居中");
    const scene = { nodes: [node("甲", 0), node("乙", 0, -1, [3, 0, 0]), node("丙", null, -1, [0, 3, 0]), node("丁", 0, 2)], meshes: [cube()], materials: [], images: [] }, many = await imported(parsedOf(scene)), c = (await many.back()).scene;
    eq(c.meshes.length, 1, "一个定义"); eq(c.nodes.length, 5, "套的一层、甲、乙、丙、丁"); same(sorted(c), sorted(scene), "三个盒子");
  });
  it("棱：带法向的照法向标 sharp_edge，不带的加按角度平滑", async () => {
    const flat = { nodes: [node("盒", 0)], meshes: [cube()], materials: [], images: [] }, faceNormals = placedMeshes(flat)[0]!;
    const withNormals = await imported(parsedOf({ ...flat, meshes: [{ ...faceNormals, normal: cornerNormals(faceNormals, false) }] })), marks = (m: typeof withNormals): string => { const t = attributeTablesOf(m.d.reader, [...m.d.reader.guids()].find((g) => g !== ROOT && m.d.reader.domains(g).includes("edge"))!); return Array.from(t.column("edge", "sharp_edge")).join(""); };
    eq(marks(withNormals), "1".repeat(12)); eq(withNormals.smoothed.length, 0);
    const round = await imported(parsedOf({ ...flat, meshes: [{ ...faceNormals, normal: cornerNormals(faceNormals, true) }] }));
    eq(marks(round), "0".repeat(12), "角上的法向一样 = 平滑");
    const none = await imported(parsedOf({ ...flat, meshes: [{ ...faceNormals, normal: null }] }));
    eq(marks(none), "0".repeat(12)); eq(none.smoothed.length, 1);
  });
  it("几张图并排放在一张画布上；挪整块的 UV 收回来；重复铺的说没带；没贴图的面没有位置", async () => {
    const png = figure().images[0]!, unit = [0, 1, 1, 1, 1, 0, 0, 0], moved = unit.map((x) => x + 3), tiled = unit.map((x) => 4 * x);
    const scene: ExchangeScene = { nodes: [node("条", 0)], meshes: [strip([unit, moved, tiled, unit], [0, 1, 0, 2])], images: [{ ...png, name: "一" }, { ...png, name: "二" }], materials: [{ name: "a", image: 0, cutout: false }, { name: "b", image: 1, cutout: false }, { name: "c", image: null, cutout: false }] };
    const m = await imported(parsedOf(scene)), { scene: out } = await m.back(), mesh = out.meshes[0]!, pic = await decodePngToBytes(out.images[0]!.bytes), src = await decodePngToBytes(png.bytes);
    eq(m.step.notes.map((x) => `${x.code} ${x.count}`).join(), "repeatedTextures 1");
    eq(`${pic.w} ${pic.h}`, `${2 * src.w} ${src.h}`); eq(Array.from(mesh.faceMaterial).join(), "0,0,-1,-1");
    eq(Array.from(mesh.uv!.slice(0, 16)).join(), "0,1,0.5,1,0.5,0,0,0,0.5,1,1,1,1,0,0.5,0");
    eq(Array.from(pic.data.slice(0, 4)).join(), Array.from(pic.data.slice(4 * src.w, 4 * src.w + 4)).join(), "两张图一样");
    m.change({ textures: false }); eq((await m.back()).scene.images.length, 0, "不带贴图");
  });
  it("单位、轴、左右手改得动；朝上撞上正面时正面跟着转；放手之后再改 = 抛", async () => {
    const m = await imported(parsedOf({ nodes: [node("盒", 0)], meshes: [cube()], materials: [], images: [] })), before = m.step.size, volume = async (): Promise<number> => volumeOf((await m.back()).scene);
    const v0 = await volume(); assert(v0 > 0, "面朝外");
    m.change({ unit: "cm" }); assert(m.step.size.every((x, i) => Math.abs(x - before[i]! / 100) < 1e-9), "厘米");
    m.change({ unit: "m" }); m.change({ up: "+y" }); eq(m.step.values.front, "+z", "正面跟着转"); assert(Math.abs(await volume() - v0) < 1e-6, "转了还朝外"); eq(m.step.size[2], before[1], "原来的 Y 朝上了");
    m.change({ hand: "left" }); assert(Math.abs(await volume() - v0) < 1e-6, "镜像了还朝外");
    m.step.release!(); let threw = false; try { m.step.changed(m.step.values); } catch { threw = true; } assert(threw, "放手之后");
  });
});
/** round = 从中心往外（每个点一个法向）；否则 = 面自己的。 */
function cornerNormals(m: ExchangeMesh, round: boolean): Float32Array {
  const out = new Float32Array(3 * m.cornerPoint.length), at = (c: number): number[] => [0, 1, 2].map((i) => m.position[3 * m.cornerPoint[c]! + i]!), mid = [0, 1, 2].map((i) => { let s = 0; for (let p = i; p < m.position.length; p += 3) s += m.position[p]!; return s / (m.position.length / 3); });
  for (let f = 0; f + 1 < m.faceStart.length; f++) for (let c = m.faceStart[f]!; c < m.faceStart[f + 1]!; c++) {
    const [a, b, d] = [0, 1, 2].map((k) => at(m.faceStart[f]! + k)) as [number[], number[], number[]], u = b.map((x, i) => x - a[i]!), v = d.map((x, i) => x - a[i]!), n = round ? at(c).map((x, i) => x - mid[i]!) : [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!], l = Math.sqrt(n.reduce((s, x) => s + x * x, 0));
    n.forEach((x, i) => { out[3 * c + i] = x / l; });
  }
  return out;
}
