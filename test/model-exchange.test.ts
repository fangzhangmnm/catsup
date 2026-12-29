// test/model-exchange.test.ts —— 模型进出的枢纽：坐标约定、四种格式写出去再读回来、收拾网格、坏文件。模型进出工单第 1、3 刀。created 2026-12-29 by Claude Code。
// 写出来的对不对，施工时另拿 three 的四个读取器和 gltf-validator 核过（不进仓）；这里守的是写和读合得上，和外面认得的几处写法。
import { describe, it, eq, assert } from "./runner.mjs";
import { type Convention, ExchangeError, type ExchangeScene, type FormatId, FORMATS, HUB, Notes, convertScene, readModel, toHub, trianglesOf, worldMatrices, writeModel } from "../src/model-exchange/index.ts";
import { placedMeshes, withoutSkew } from "../src/model-exchange/scene.ts";
import { tidyMesh } from "../src/model-exchange/mesh-builder.ts";
import { eulerXyzOf, quaternionOf, rotationOfEuler, rotationOfQuaternion } from "../src/model-exchange/matrix.ts";
import { TOOLS, box, figure } from "./model-exchange-kit.ts";

const near = (a: number, b: number, e = 1e-6): boolean => Math.abs(a - b) <= e;
/** 每一份摆出来的：名字、包围盒、体积（外面朝外 = 正）、正面那张贴图的四个角在哪。 */
function measure(scene: ExchangeScene): { name: string; lo: number[]; hi: number[]; volume: number; badNormals: number; picture: string[] }[] {
  return placedMeshes(scene).map((m) => {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], P = m.position, t = trianglesOf(m), picture = new Set<string>();
    P.forEach((x, i) => { lo[i % 3] = Math.min(lo[i % 3]!, x); hi[i % 3] = Math.max(hi[i % 3]!, x); });
    let volume = 0, badNormals = 0;
    for (let k = 0; k < t.corner.length; k += 3) {
      const [a, b, c] = [0, 1, 2].map((j) => Array.from(P.slice(3 * m.cornerPoint[t.corner[k + j]!]!, 3 * m.cornerPoint[t.corner[k + j]!]! + 3))) as [number[], number[], number[]];
      volume += (a[0]! * (b[1]! * c[2]! - b[2]! * c[1]!) + a[1]! * (b[2]! * c[0]! - b[0]! * c[2]!) + a[2]! * (b[0]! * c[1]! - b[1]! * c[0]!)) / 6;
      const u = b.map((x, d) => x - a[d]!), v = c.map((x, d) => x - a[d]!), n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
      if (m.normal && n.reduce((s, x, d) => s + x * m.normal![3 * t.corner[k]! + d]!, 0) <= 0) badNormals++;
    }
    for (let f = 0; f + 1 < m.faceStart.length; f++) if (m.uv && m.faceMaterial[f]! >= 0 && scene.materials[m.faceMaterial[f]!]!.image !== null) for (let c = m.faceStart[f]!; c < m.faceStart[f + 1]!; c++) picture.add([...P.slice(3 * m.cornerPoint[c]!, 3 * m.cornerPoint[c]! + 3), m.uv[2 * c]!, m.uv[2 * c + 1]!].map((x) => (Math.round(x * 1e4) / 1e4 + 0).toFixed(4)).join(" "));
    return { name: m.name, lo, hi, volume, badNormals, picture: [...picture].sort() };
  });
}
function sameFigure(got: ExchangeScene, withPicture: boolean): void {
  const want = measure(figure()), have = measure(got);
  eq(have.length, want.length, "几份");
  want.forEach((w, i) => {
    const h = have[i]!;
    eq(h.name, w.name, "名字");
    assert(w.lo.every((x, d) => near(x, h.lo[d]!)) && w.hi.every((x, d) => near(x, h.hi[d]!)), `${w.name} 的位置：${JSON.stringify([h.lo, h.hi])} 该是 ${JSON.stringify([w.lo, w.hi])}`);
    assert(near(w.volume, h.volume, 1e-5) && w.volume > 0, `${w.name} 的体积 ${h.volume}，该是 ${w.volume}`);
    eq(h.badNormals, 0, `${w.name} 的法向和面朝同一边`);
    if (withPicture) eq(JSON.stringify(h.picture), JSON.stringify(w.picture), `${w.name} 正面的图贴在哪`);
  });
}

describe("模型进出：坐标约定", () => {
  const point = (c: Convention, p: readonly number[]): number[] => {
    const s = convertScene({ ...figure(), nodes: [], meshes: [{ ...box("p", p, p), position: Float64Array.from(p) }] }, HUB, c);
    return Array.from(s.meshes[0]!.position, (x) => x + 0);
  };
  it("右手、上在哪、正面在哪、单位", () => {
    eq(point({ up: "+y", front: "+z", hand: "right", metersPerUnit: 1, v: "down" }, [1, 2, 3]).join(" "), "1 3 -2", "Y 朝上、正面 +Z");
    eq(point({ up: "+y", front: "+z", hand: "left", metersPerUnit: 1, v: "down" }, [1, 2, 3]).join(" "), "-1 3 -2", "Unity 那种左手");
    eq(point({ up: "+z", front: "-y", hand: "right", metersPerUnit: 0.001, v: "down" }, [1, 2, 3]).join(" "), "1000 2000 3000", "毫米");
  });
  it("换过去再换回来是原来的样子；左右手不同时外面仍是外面", () => {
    for (const up of ["+y", "-x", "+z"] as const) for (const hand of ["right", "left"] as const) {
      const c: Convention = { up, front: up === "+z" ? "+x" : "-z", hand, metersPerUnit: 0.01, v: "up" }, there = convertScene(figure(), HUB, c);
      sameFigure(convertScene(there, c, HUB), true);
      assert(measure(there)[0]!.volume > 0, "在哪一套坐标里照坐标算，面都朝外");
    }
  });
  it("旋转拆成四元数、三个角都拼得回来", () => {
    for (const e of [[10, 20, 30], [-100, 45, 170], [0, 90, 0], [33, -90, 0], [180, 0, 0]]) {
      const r = rotationOfEuler(e), a = rotationOfQuaternion(quaternionOf(r)), b = rotationOfEuler(eulerXyzOf(r));
      assert(r.every((x, i) => near(x, a[i]!, 1e-9) && near(x, b[i]!, 1e-9)), JSON.stringify(e));
    }
  });
});

describe("模型进出：四种格式写出去再读回来", () => {
  const trip = async (id: FormatId) => { const w = await writeModel(id, figure(), "小人 1", TOOLS), r = await readModel([w.file], TOOLS); return { w, r, hub: toHub(r, { mergePoints: true }) }; };
  for (const { id } of FORMATS) it(`${id}：位置、外面、法向、名字、贴图`, async () => {
    const { r, hub } = await trip(id as FormatId);
    eq(r.format, id); eq(hub.notes.length, 0, `读自己写的不该有话说：${JSON.stringify(hub.notes)}`);
    sameFigure({ ...hub.scene, nodes: hub.scene.nodes, }, id !== "3mf");
    eq(hub.scene.images.length, id === "3mf" ? 0 : 1);
    if (id !== "3mf") eq(hub.scene.images[0]!.bytes.length, figure().images[0]!.bytes.length, "图的字节原样");
    eq(placedMeshes(hub.scene)[0]!.position.length / 3, 8, "点并回八个");
    eq(hub.scene.meshes[0]!.faceStart.length - 1, id === "fbx" || id === "obj" ? 6 : 12, "多边形留不留");
  });
  it("上下级、同一个网格摆几份：glb 和 fbx 留着", async () => {
    for (const id of ["glb", "fbx"] as const) {
      const { hub } = await trip(id);
      eq(JSON.stringify(hub.scene.nodes.map((n) => n.parent)), "[-1,0,0]"); eq(hub.scene.meshes.length, 2); eq(hub.scene.nodes[1]!.mesh, hub.scene.nodes[2]!.mesh);
      const a = worldMatrices(figure().nodes), b = worldMatrices(hub.scene.nodes);
      assert(a.every((m, i) => m.every((x, k) => near(x, b[i]![k]!))), `${id} 的矩阵`);
    }
  });
  it("单位：3mf、fbx、glb 写着，obj 没地方写", async () => {
    const got = await Promise.all((["glb", "fbx", "3mf", "obj"] as const).map(async (id) => { const { r } = await trip(id); return `${r.unitWritten} ${r.convention.metersPerUnit}`; }));
    eq(got.join("; "), "true 1; true 1; true 0.001; false 1");
  });
  it("写出去时说得出没带的：3mf 的贴图、开口", async () => {
    const s = figure(), open = { ...s, meshes: [{ ...s.meshes[0]!, faceStart: s.meshes[0]!.faceStart.slice(0, 6), cornerPoint: s.meshes[0]!.cornerPoint.slice(0, 20) }, s.meshes[1]!] };
    const { notes } = await writeModel("3mf", open, "a", TOOLS);
    eq(JSON.stringify(notes), '[{"code":"openEdges","count":4},{"code":"texturesNotCarried","count":1}]');
  });
  it("人换掉约定 = 重新当一遍，不重读文件", async () => {
    const { r } = await trip("obj"), hub = toHub(r, { convention: { ...r.convention, up: "+z", front: "-y", metersPerUnit: 0.01 }, mergePoints: true });
    const m = measure(hub.scene)[0]!;
    assert(near(m.hi[1]!, 0.03) && near(m.hi[0]!, 0.11), JSON.stringify(m));
  });
});

describe("模型进出：收拾网格", () => {
  it("并点、挨着的重复、切开一圈里重复的点", () => {
    const notes = new Notes(), P = [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, -0, 0, 0];
    const mesh = (ring: number[]) => ({ name: "m", position: Float64Array.from(P), faceStart: Uint32Array.from([0, ring.length]), cornerPoint: Uint32Array.from(ring), normal: null, uv: null, faceMaterial: Int32Array.of(-1) });
    eq(tidyMesh(mesh([0, 1, 2, 3, 4]), true, notes).cornerPoint.join(" "), "0 1 2 3", "头尾是同一个点");
    eq(tidyMesh(mesh([0, 1, 2, 3, 4]), false, notes).cornerPoint.length, 5, "不并就不动");
    eq(notes.list().length, 0);
    eq(tidyMesh(mesh([0, 1, 4]), true, notes).cornerPoint.length, 0); eq(notes.list()[0]!.code, "badFaces");
  });
  it("斜切做进网格，下一级跟着，位置不变", () => {
    const s: ExchangeScene = { ...figure(), nodes: [{ name: "a", parent: -1, matrix: [1, 0.5, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0], mesh: 0 }, { name: "b", parent: 0, matrix: [0, -1, 0, 1, 1, 0, 0, 0, 0, 0, 1, 2], mesh: 1 }] };
    const notes = new Notes(), a = measure(s), b = measure(withoutSkew(s, notes));
    assert(a.every((m, i) => m.lo.every((x, d) => near(x, b[i]!.lo[d]!)) && near(m.volume, b[i]!.volume)), JSON.stringify(b)); eq(notes.list()[0]!.code, "skewBaked");
  });
});

describe("模型进出：读不了的明说", () => {
  const code = async (name: string, bytes: Uint8Array): Promise<string> => { try { await readModel([{ name, bytes }], TOOLS); return "读成了"; } catch (e) { return e instanceof ExchangeError ? e.code : `别的错：${String(e)}`; } };
  const text = (s: string): Uint8Array => new TextEncoder().encode(s);
  it("不认识、坏了、空的、文字版 FBX", async () => {
    eq(await code("a.blend", text("BLENDER")), "unknownFormat"); eq(await code("a.glb", text("glTF")), "damagedFile"); eq(await code("a.obj", text("v 0 0 0\n")), "nothingInside");
    eq(await code("a.fbx", text("; FBX 7.4.0 project file\n")), "unsupportedFile"); eq(await code("a.3mf", text("PK")), "damagedFile"); eq(await code("a.obj", text("v 0 0 0\nv 1 x 0\nv 0 1 0\nf 1 2 3\n")), "damagedFile");
  });
  it("截短的文件都落在 ExchangeError 上", async () => {
    for (const { id } of FORMATS) {
      if (id === "obj") continue;
      const { bytes } = (await writeModel(id as FormatId, figure(), "a", TOOLS)).file;
      for (const k of [0.1, 0.5, 0.9]) { const c = await code(`a.${id}`, bytes.slice(0, Math.floor(bytes.length * k))); assert(["damagedFile", "nothingInside"].includes(c), `${id} 截到 ${k}：${c}`); }
    }
  });
});
