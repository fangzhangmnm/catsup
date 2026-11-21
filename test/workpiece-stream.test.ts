// test/workpiece-stream.test.ts —— 第四刀第五段：喂渲染的那一头（src/workpiece-view/stream.ts）。施工单 ai-docs/20261120-knife4-run-through-workorder.md 第七节第 13、14 条。
// created 2026-11-20 by Claude Opus 5.5（Catsup小弟，第四刀第五段）
// 第 13 条：同一份老样本，老的 EditorStreamProvider（老文档 → sceneFromDocument → WorldView）和新的各 pull 一次：
// 自由建模的放置（哪个定义、矩阵）当成一袋比；每份几何的三角形（位置）当成一袋比（块的分组键两边各起各的名字，不比）。
// 第 14 条：开发时的检查开着跑完上面全部，工件 encode 出来的字节和跑之前一样。
import { describe, it, eq, assert } from "./runner.mjs";
import { encode, freeze, open, type Guid, type Workpiece } from "../lib/workpiece/index.ts";
import { WorkpieceStreamProvider } from "../src/workpiece-view/stream.ts";
import { EditorStreamProvider } from "../src/editor/stream-provider.ts";
import { WorldView, slotKey } from "../src/scene/world-view.ts";
import { ROOT_CONTEXT } from "../src/scene/scene.ts";
import { sceneFromDocument } from "../src/format/index.ts";
import type { Chunk, StreamFrame, StreamQuery } from "../src/minccino/index.ts";
import type { CatsupDocument } from "../src/format/document.ts";
import type { ProjectFile } from "../lib/file-format/index.ts";
import type { Sources } from "../lib/workpiece/index.ts";
type Legacy = { convertSources(): Sources; legacyToProject(b: Uint8Array): Promise<{ doc: CatsupDocument; f: ProjectFile }> };
const { convertSources, legacyToProject } = (await import("../tools/convert-legacy/run-workpiece.ts" as string)) as Legacy;
const { toWorkpiece } = (await import("../tools/convert-legacy/to-workpiece.ts" as string)) as { toWorkpiece(f: ProjectFile, o: { sources: Sources; writtenBy: string; devChecks?: boolean }): Promise<{ wp: Workpiece }> };
const fs = (await import("node:fs" as string)) as { readdirSync(p: string): string[]; readFileSync(p: string): Uint8Array };

const Q: StreamQuery = { view: "t", bands: [{ near: 0.01, far: 1000 }], budget: {} };
const DIRS = ["v1", "v3.5.0-4.2.0-8.0.0-2.0.0-1.3.0-1.6.0-1.0.0-3.0.0-1.0.0-1.3.0-1.0.0"];
const SAMPLES: { name: string; doc: CatsupDocument; wp: Workpiece; before: ReadonlyMap<string, Uint8Array> }[] = [];
for (const dir of DIRS) for (const name of fs.readdirSync(`test/fixtures/format/${dir}`).filter((x) => /\.glb$/.test(x)).sort()) {
  try {
    const x = await legacyToProject(fs.readFileSync(`test/fixtures/format/${dir}/${name}`));
    const wp = (await toWorkpiece(x.f, { sources: convertSources(), writtenBy: "t", devChecks: true })).wp;
    SAMPLES.push({ name: `${dir}/${name}`, doc: x.doc, wp, before: await encode(freeze(wp, { writtenBy: "t" })) });
  } catch { /* 转换时跳过的：第七节第 2 条点过名 */ }
}

/** 一块三角形 → 每个三角形九个数连成的字符串（位置是单精度，逐位）。 */
function tris(c: Chunk): string[] {
  const p = c.attributes.position.array as Float32Array, out: string[] = [];
  for (let t = 0; t + 3 <= c.count; t += 3) out.push(Array.from(p.subarray(3 * t, 3 * t + 9)).join(","));
  return out;
}
const bag = (xs: string[]): string => xs.sort().join("\n");
const mat = (x: readonly number[]): string => Array.from(x, (v) => (Math.abs(v) < 1e-12 ? 0 : v).toFixed(9)).join(",");

describe("第五段：喂渲染的那一头（第七节第 13、14 条）", () => {
  it("第 13 条：老的 EditorStreamProvider 和新的各 pull 一次，自由建模的放置（定义 + 矩阵）和每份几何的三角形一样", () => {
    let compared = 0, placed = 0, triangles = 0;
    const bad: string[] = [];
    for (const s of SAMPLES) {
      const scene = sceneFromDocument(s.doc), wv = new WorldView(scene, ROOT_CONTEXT);
      const oldP = new EditorStreamProvider(() => false);
      oldP.setWorld(wv);
      const of: StreamFrame = oldP.pull(Q);
      const defOfSlot = new Map(wv.slots.map((sl) => [slotKey(sl), sl.pool.def]));
      const oldPl = of.placements.filter((p) => scene.kindOf(defOfSlot.get(p.slot)!) === "mesh");
      const guidOfPool = new Map(oldPl.map((p) => [p.pool, scene.def(defOfSlot.get(p.slot)!).guid]));
      const root = s.doc.definitions[s.doc.rootIndex].guid;
      const nf = new WorkpieceStreamProvider(s.wp, root).pull(Q);
      const oldBag = bag(oldPl.map((p) => `${guidOfPool.get(p.pool)} ${mat(p.xform)}`)), newBag = bag(nf.placements.map((p) => `${p.pool} ${mat(p.xform)}`));
      if (oldBag !== newBag) bad.push(`${s.name}: placements\n  old ${oldBag}\n  new ${newBag}`);
      placed += nf.placements.length;
      for (const [pool, g] of guidOfPool) {
        const o = bag(of.chunks.filter((c) => c.pool === pool && c.kind === "tris").flatMap(tris)), n = bag(nf.chunks.filter((c) => c.pool === g && c.kind === "tris").flatMap(tris));
        if (o !== n) bad.push(`${s.name} ${g}: triangles differ`);
        triangles += o ? o.split("\n").length : 0; compared++;
      }
    }
    eq(bad.join("\n"), "");
    assert(compared >= 3 && placed >= 3 && triangles > 0, `比了 ${compared} 份几何、${placed} 个放置、${triangles} 个三角形`);
  });

  it("第 14 条：开发时的检查开着跑完走法、显示网格、pull、bounds、contentKey，工件 encode 出来的字节和跑之前一样", async () => {
    let n = 0;
    for (const s of SAMPLES) {
      const p = new WorkpieceStreamProvider(s.wp, s.doc.definitions[s.doc.rootIndex].guid);
      p.contentKey(); p.pull(Q); p.bounds(); p.contentKey();
      const after = await encode(freeze(s.wp, { writtenBy: "t" }));
      eq(after.size, s.before.size);
      for (const [k, v] of s.before) { const w = after.get(k); assert(!!w && w.length === v.length && w.every((x, i) => x === v[i]), `${s.name} ${k} changed`); }
      n++;
    }
    assert(n >= 10, `只跑了 ${n} 份`);
  });

  it("藏着的、层关着的答跳过；找不到的记数；contentKey 落定一次变、一步开着时每次都变、层的眼睛变了也变", () => {
    const R = "00000000-0000-4000-d000-000000000001", B = "00000000-0000-4000-d000-000000000002", L = "00000000-0000-4000-d000-000000000003", GONE = "00000000-0000-4000-d000-0000000000ff";
    const P = (i: number): Guid => `00000000-0000-4000-e000-${i.toString(16).padStart(12, "0")}`;
    let k = 0;
    const wp = open(new Map([["manifest.json", new TextEncoder().encode(`{"contract":7,"written_by":"hand","conventions":{"up":"+Z","length":"m","angle":"deg","color":"sRGB"}}`)]]), [], { sources: { mintEtag: () => `e${++k}`, now: () => "2026-11-20T00:00:00Z" }, devChecks: true });
    const s = wp.begin({ name: "t" });
    s.addAsset("definitions", R, { name: "根", scene: {} });
    s.addAsset("definitions", B, { name: "块" });
    s.addAsset("layers", L, { name: "层" });
    s.addGeometryKind(B, "point", 3, [{ info: { name: "position", type: "i32", width: 3 }, data: Int32Array.from([0, 0, 0, 1e6, 0, 0, 0, 1e6, 0]) }]);
    s.addGeometryKind(B, "corner", 3, [{ info: { name: "point", type: "i32" }, data: Int32Array.from([0, 1, 2]) }]);
    s.addGeometryKind(B, "face", 1, [{ info: { name: "corner_end", type: "i32" }, data: Int32Array.from([3]) }]);
    s.addGeometryKind(B, "edge", 3, [{ info: { name: "point", type: "i32", width: 2 }, data: Int32Array.from([0, 1, 1, 2, 2, 0]) }]);
    s.setNote(B, "geometry", { "unit.point.position": "1e-6 m" });
    s.addPart(R, { guid: P(1), of: B, transform: { position: [1, 0, 0] } });
    s.addPart(R, { guid: P(2), of: B, transform: { position: [2, 0, 0] }, override: { display: { hidden: true } } });
    s.addPart(R, { guid: P(3), of: B, transform: { position: [3, 0, 0] }, override: { display: { layer: { ref: L } } } });
    s.addPart(R, { guid: P(4), of: GONE });
    s.commit();
    let layerOn = false;
    const p = new WorkpieceStreamProvider(wp, R, (l) => l === null || (l === L ? layerOn : true));
    const f1 = p.pull(Q);
    eq(f1.placements.map((x) => x.xform[3]).join(","), "1");
    eq(f1.placements[0].slot, P(1)); eq(f1.placements[0].index, 0); eq(f1.placements[0].tier, 0); eq(p.missing, 1);
    eq(f1.chunks.filter((c) => c.kind === "tris").length, 1);
    const k1 = p.contentKey();
    eq(p.contentKey(), k1, "没变就不变");
    layerOn = true;
    const k2 = p.contentKey();
    assert(k2 !== k1, "层的眼睛变了要变");
    eq(p.pull(Q).placements.map((x) => x.xform[3]).join(","), "1,3");
    const st = wp.begin({ name: "挪" });
    st.setPartCells("position", [wp.parts.rowOf(R, P(1))!], [5, 0, 0]);
    const o1 = p.contentKey(), o2 = p.contentKey();
    assert(o1 !== o2 && o1 !== k2, "一步开着时每次都不一样");
    eq(p.pull(Q).placements.map((x) => x.xform[3]).join(","), "5,3", "开着的一步照样画那一刻的样子");
    st.commit();
    const k3 = p.contentKey();
    assert(k3 !== k2 && p.contentKey() === k3, "落定一次变一次，之后不变");
    const b = p.bounds()!;
    assert(Math.abs(b.c.x - 4.5) < 1e-9 && Math.abs(b.c.y - 0.5) < 1e-9 && Math.abs(b.r - Math.hypot(3, 1) / 2) < 1e-9, `包围球 ${JSON.stringify(b)}`);
  });
});
