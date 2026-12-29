// test/model-exchange-from-document.test.ts —— 文档 → 枢纽的场景：摆放、藏着的、平滑、画、有洞的面、两种几何类型同一条路。模型进出工单第 2 刀。created 2026-12-29 by Claude Code。
import "../src/paint/kernel/test/kernel-shim.mjs";
import { installDomParserShim } from "../src/paint/kernel/test/xml-shim.mjs";
import { describe, it, eq, assert } from "./runner.mjs";
import { APIRegistry } from "../src/systems/api/registry.ts";
import type { ApiCall } from "../src/systems/api/index.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { PRODUCT_API_MODULES, productDocument } from "../scripts/gen-commands.mts";
import { decodePngToBytes } from "../src/paint/kernel/src/backend/png-codec.ts";
import { openFromBitmap } from "../src/image-import/index.ts";
import { imageImportStep } from "../src/user-space/interaction/image-import-step.ts";
import { assetLabel } from "../src/user-space/interaction/asset-name.ts";
import { sceneFromDocument } from "../src/systems/model-exchange/index.ts";
import { readModel, toHub, trianglesOf, worldMatrices, writeModel } from "../src/model-exchange/index.ts";
import { TOOLS } from "./model-exchange-kit.ts";
import { nodeZipCodec } from "./node-zip-codec.ts";
import { gid } from "./document-walk-kit.ts";
import { softPaintingGraphics } from "./painting-kit.ts";
import { G, bench } from "./planar-brep-base-kit.ts";
import { SAMPLES } from "./planar-brep-samples.ts";
import { writeBrep } from "./planar-brep-shape.ts";
installDomParserShim();

const ROOT = gid(1), GRAPHICS = softPaintingGraphics();
let n = 0;
const mint = (): string => gid(3000 + ++n);
function open() {
  const d = withGeometryReadings(productDocument([], () => GRAPHICS)), api = new APIRegistry(d, PRODUCT_API_MODULES);
  const run = (...calls: readonly ApiCall[]): void => { api.runGesture([...calls]); };
  run({ name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } });
  const add = (name: string, owner = ROOT, placement?: object): { asset: string; part: string } => {
    const asset = mint(), part = mint();
    run({ name: "part.add_child", args: { owner, geometry_type: "mesh", new_asset: asset, new_part: part, name, ...(placement ? { placement } : {}) } });
    return { asset, part };
  };
  const box = (asset: string, size: readonly [number, number, number]): void => run({ name: "mesh.add_primitive", args: { asset, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size } });
  return { d, run, add, box, scene: (hidden = false) => sceneFromDocument(d, ROOT, { hidden, codec: nodeZipCodec, nameOf: (a) => assetLabel(d.reader, a) }) };
}

describe("模型进出：文档 → 枢纽", () => {
  it("上下级、摆放、同一个定义摆两份、藏着的", async () => {
    const s = open(), a = s.add("甲", ROOT, { position: [1, 2, 3], rotation: { axis: [0, 0, 1], angle: 90 }, scale: [2, 1, 1] }), b = s.add("乙", a.asset, { position: [1, 0, 0] });
    s.box(a.asset, [1, 1, 1]); s.box(b.asset, [1, 2, 3]);
    s.run({ name: "document.part.add", args: { owner: ROOT, entry: { guid: gid(77), asset: b.asset } } });
    let { scene, notes } = await s.scene();
    eq(notes.length, 0); eq(scene.nodes.map((x) => `${x.name}${x.parent}`).join(" "), "甲-1 乙0 乙-1"); eq(scene.meshes.length, 2, "同一个定义 = 同一个网格"); eq(scene.nodes[1]!.mesh, scene.nodes[2]!.mesh);
    const w = worldMatrices(scene.nodes)[1]!;
    assert(Math.abs(w[3]! - 1) < 1e-9 && Math.abs(w[7]! - 4) < 1e-9 && Math.abs(w[11]! - 3) < 1e-9, `乙在世界里：${w.join(",")}`);
    eq(scene.meshes[0]!.faceStart.length - 1, 6, "多边形原样"); eq(scene.meshes[0]!.position.length / 3, 8);
    s.run({ name: "document.part.set_property", args: { owner: ROOT, parts: [a.part], property: "hidden", value: { value: true } } });
    const less = await s.scene(); eq(less.scene.nodes.length, 1, "藏着的连同下面的不带"); eq(less.hidden, 1, "没带的数得出来"); eq((await s.scene(true)).scene.nodes.length, 3, "要带就都带");
  });
  it("画：图是合成好的那一张，UV 换成 0–1，左上角在左上", async () => {
    const s = open(), data = Uint8ClampedArray.of(255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 0, 0, 0, 0);
    s.run(...imageImportStep({ imp: openFromBitmap({ width: 2, height: 2, data }, "图.png"), owner: ROOT, mint }).place({ at: [0, 0, 0], facing: "-y" }, 2));
    const { scene, notes } = await s.scene(), m = scene.meshes[0]!;
    eq(notes.length, 0); eq(scene.images.length, 1); eq(m.faceMaterial.join(), "0"); eq([...m.uv!].sort().join(), "0,0,0,0,1,1,1,1"); assert(!scene.materials[0]!.cutout, "背景开着 = 没有洞");
    const topLeft = [0, 1, 2, 3].find((k) => m.uv![2 * k] === 0 && m.uv![2 * k + 1] === 0)!, at = (k: number, i: number): number => m.position[3 * m.cornerPoint[k]! + i]!;
    assert([0, 1, 2, 3].every((k) => at(k, 0) >= at(topLeft, 0) && at(k, 2) <= at(topLeft, 2)), "从正面看，图的左上角在左上");
    const png = await decodePngToBytes(scene.images[0]!.bytes);
    eq(Array.from(png.data).join(), "255,0,0,255,0,255,0,255,0,0,255,255,255,255,255,255", "透的那一格露出白背景");
    s.run({ name: "paint.set_background", args: { asset: scene.meshes.length ? partAsset(s) : "", visible: false } });
    const cut = (await s.scene()).scene, holes = await decodePngToBytes(cut.images[0]!.bytes);
    assert(cut.materials[0]!.cutout, "背景关掉 = 有洞"); eq(holes.data[15], 0); assert(holes.data[12]! + holes.data[13]! + holes.data[14]! > 0, "洞那一格填了旁边的颜色");
    const back = toHub(await readModel([(await writeModel("glb", cut, "a", TOOLS)).file], TOOLS), { mergePoints: true }).scene;
    assert(back.materials[0]!.cutout && back.images[0]!.nearest, "走一圈 glb");
  });
  it("硬表面同一条路：有洞的面切成三角形，面积对", async () => {
    const b = bench();
    b.run((w) => writeBrep(w, SAMPLES["窗，洞里另有一张面"]!));
    const { scene, notes } = await sceneFromDocument(b.d, G, { hidden: false, codec: nodeZipCodec, nameOf: () => "硬" }), m = scene.meshes[0]!, t = trianglesOf(m);
    eq(notes.length, 0); eq(m.faceStart.length - 1, 8 + 1, "四个角加四个角的洞 = 八个三角形；洞里那张没有洞的面原样"); eq(t.skipped, 0);
    const at = (k: number, i: number): number => m.position[3 * m.cornerPoint[k]! + i]!;
    let sum = 0, along = 0;
    for (let f = 0; f + 1 < m.faceStart.length; f++) { let a = 0; for (let x = m.faceStart[f]!; x < m.faceStart[f + 1]!; x++) { const y = x + 1 < m.faceStart[f + 1]! ? x + 1 : m.faceStart[f]!; a += (at(x, 0) * at(y, 1) - at(y, 0) * at(x, 1)) / 2; } sum += Math.abs(a); if (a * m.normal![3 * m.faceStart[f]! + 2]! > 0) along++; }
    assert(Math.abs(sum - 0.01 * 0.01) < 1e-12, `面积合起来 = 整块：${sum}`); eq(along, 9, "转向和法向一边");
  });
});
function partAsset(s: ReturnType<typeof open>): string { return (s.d.reader.find(ROOT, ["parts", "items"]) as unknown as Record<string, { asset: { ref: string } }>)[Object.keys(s.d.reader.find(ROOT, ["parts", "items"]) as object)[0]!]!.asset.ref; }
