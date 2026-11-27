// test/freeform-walk.test.ts —— 大刀第三十刀：十二条 mesh.* 带着随机参数进公共随机走（常驻，公共乱走那一样）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第三十刀）。edited 同日（大刀第三十六刀）：查吸附那一道真问过几次。只经 document 的口。底座每一下查的三样照旧（照片、规矩、撤到头再重做），
// 这里多查一样（规矩 ⑥）：没有手势开着时，每样有几何的东西 lib/mesh 都认得出。
import { describe, it, eq, assert } from "./runner.mjs";
import { createDocument, STANDARD_REGISTRATIONS, STANDARD_UNSTAMPED, type Document, type Registration } from "../lib/document/index.ts";
import { meshTablesOf, readMesh } from "../lib/mesh/index.ts";
import { FREEFORM_REGISTRATION } from "../src/freeform/commands.ts";
import { walkDocument, type WalkAction } from "./document-walk-kit.ts";
import { meshCall } from "./freeform-walk-kit.ts";
import { SNAP_SEEN } from "./snap-check.ts";

const J = (v: unknown) => JSON.stringify(v);
// 大刀第四十六刀开头（edited 2026-11-26 by Claude Opus 5.5）：文档开着开发检查（devChecks）——每次发布做完把名单比一遍，引擎手里的那一份（Engine1Held / Engine2Held）也在里面。
function maker(extra: readonly Registration[]): Document {
  let n = 0;
  return createDocument({ sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: [...STANDARD_REGISTRATIONS, ...extra, FREEFORM_REGISTRATION], unstamped: STANDARD_UNSTAMPED, devChecks: true }, { conventions: {}, writtenBy: "freeform-walk.test" });
}
const unreadable: string[] = [];
let faces = 0;
const READABLE: WalkAction = Object.freeze({ name: "meshReadable", run: (d: Document) => {
  if (d.gestureOpen) return;
  for (const g of d.reader.guids()) {
    if (!d.reader.table(g, "point")) continue;
    const m = readMesh(meshTablesOf(d.reader, g));
    if (m.kind === "unreadable") unreadable.push(`${g}: ${m.detail}`);
    faces = Math.max(faces, d.reader.table(g, "face")?.end ?? 0);
  }
} });

describe("第三十刀：mesh.* 进公共随机走", () => {
  it("8 组 × 150 下全绿；没有手势开着时有几何的东西都认得出；真长出过面", () => {
    const r = walkDocument({ make: maker, seeds: [1, 2, 3, 4, 5, 6, 7, 8], steps: 150, actions: new Array<WalkAction>(6).fill(READABLE), calls: meshCall });
    eq(r.steps, 1200, "8 × 150");
    eq(unreadable.join("\n"), "", "认不出的");
    assert(faces > 0, `长出过面：${J(r.done)}`);
    // 大刀第三十六刀：吸附那一道（test/snap-check.ts）每一下之后两套各问两下；挑不出能问的就跳过，所以要查真问过几次（全跳过 = 假绿）
    for (const k of Object.keys(SNAP_SEEN) as (keyof typeof SNAP_SEEN)[]) assert(SNAP_SEEN[k] >= 20, `吸附那一道真问过：${J(SNAP_SEEN)}`);
  });
});

// 红线（第三十刀收尾，原 test/kernel-bridge.test.ts 的两条改成走命令）：人自己加的列不被老内核悄悄弄丢。
// 改环 / 加行的命令碰上老内核接不住的列 = 拒、一格没写；不碰的命令照做、那一列原样留着。
describe("第三十刀红线：人自己加的列，mesh.* 不悄悄弄丢", () => {
  const G = "00000000-0000-4000-8000-000000000001";
  const BOX = { kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] };
  function boxDoc(): Document {
    const d = maker([]);
    d.runGesture([{ name: "asset.add", args: { guid: G, type: "definitions", properties: { name: "box" } } as never }]);
    d.runGesture([{ name: "mesh.addPrimitive", args: { guid: G, ...BOX } as never }]);
    return d;
  }
  const cols = (d: Document) => J(["point", "corner", "face", "edge"].map((k) => { const t = d.reader.table(G, k)!; return [k, t.end, t.columns().map((c) => [c.name, Array.from(t.column(c.name)), t.has(c.name) && Array.from(t.has(c.name)!)])]; }));
  const refuses = (d: Document, name: string, args: Record<string, unknown>, re: RegExp) => {
    const before = cols(d); let e: unknown = null;
    try { d.runGesture([{ name, args: { guid: G, ...args } as never }]); } catch (x) { e = x; }
    assert(e !== null && re.test(String(e)), `${name} 该拒：${String(e)}`);
    eq(cols(d), before, `${name} 拒了：一格没写`);
  };
  it("角上有 uv：环切 / 挤出（环变了）拒；标边、挪点（环没变）照做，uv 原样", () => {
    const d = boxDoc(), n = d.reader.table(G, "corner")!.end;
    d.runGesture([{ name: "asset.addAttribute", args: { guid: G, domain: "corner", spec: { name: "uv", type: "f64", width: 2, optional: true }, values: Array.from({ length: 2 * n }, (_, i) => i / 10) } as never }]);
    const uv = () => J(Array.from(d.reader.table(G, "corner")!.column("uv")));
    const u0 = uv();
    refuses(d, "mesh.cutLoop", { edge: 0 }, /corners changed, but corners also carry uv/);
    refuses(d, "mesh.extrudeRegion", { faces: [0], offset: [0, 0, 0.5] }, /uv/);
    d.runGesture([{ name: "mesh.setEdgeMarks", args: { guid: G, edges: [0], mark: "sharp", on: true } as never }]);
    d.runGesture([{ name: "mesh.transformPoints", args: { guid: G, points: [0], xform: [1, 0, 0, 0.5, 0, 1, 0, 0, 0, 0, 1, 0] } as never }]);
    eq(uv(), u0, "uv 原样留着");
  });
  it("面上有不认识、又不可以空着的 weight：要加面的（挤出）拒；不加行的（标边、翻面）照做，weight 原样", () => {
    const d = boxDoc(), n = d.reader.table(G, "face")!.end;
    d.runGesture([{ name: "asset.addAttribute", args: { guid: G, domain: "face", spec: { name: "weight", type: "f64" }, values: new Array(n).fill(1) } as never }]);
    refuses(d, "mesh.extrudeRegion", { faces: [0], offset: [0, 0, 0.5] }, /face\.weight cannot be empty/);
    d.runGesture([{ name: "mesh.setEdgeMarks", args: { guid: G, edges: [1], mark: "seam", on: true } as never }]);
    eq(J(Array.from(d.reader.table(G, "face")!.column("weight"))), J(new Array(n).fill(1)), "weight 原样留着");
  });
});
