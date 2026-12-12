// test/origin-on-separate.test.ts —— 分出去的物体的原点和轴、修改器跟不跟着走；再加一次镜像对不对（从 API 这一层走）。
// created 2026-12-11 by Claude Opus 5.5（user 12-11：「镜像之后分到别的物体，再镜像，会错误，可能是因为原点变了」；讨论 = ai-docs/talks/20261211-origin-on-separate-and-origin-tool.md）。
import { describe, it, eq, assert } from "./runner.mjs";
import { APIRegistry } from "../src/systems/api/index.ts";
import { PRODUCT_API_MODULES, productDocument } from "../scripts/gen-commands.mts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { addModifierCalls } from "../src/controller/modifier-options.ts";
import { areaCalls } from "../src/systems/select/index.ts";
import { readModifiers } from "../src/systems/modifiers/index.ts";
import type { Call } from "../src/document-model/undo/index.ts";

const ROOT = "00000000-0000-4000-8000-0000000000a1", SCENE = "00000000-0000-4000-8000-0000000000a2";
const NEW = "00000000-0000-4000-8000-0000000000a3", PART = "00000000-0000-4000-8000-0000000000a4";
const M1 = "00000000-0000-4000-8000-0000000000b1", M2 = "00000000-0000-4000-8000-0000000000b2";

function fresh() {
  const doc = withGeometryReadings(productDocument()), api = new APIRegistry(doc, PRODUCT_API_MODULES);
  api.runGesture([
    { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
    { name: "document.asset.add", args: { asset: SCENE, type: "editor_scenes", properties: { root: { value: { ref: ROOT } }, view_layer: { selected: [], active: null } } } },
    { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [2, 2, 2] } },
  ] as never);
  const alive = (g: string, d: string): number[] => { const t = doc.reader.table(g, d); const out: number[] = []; if (t) for (let r = 0; r < t.end; r++) if (t.alive(r)) out.push(r); return out; };
  const xs = (g: string): number[] => { const t = doc.reader.table(g, "point")!, c = t.column("position"); return alive(g, "point").map((r) => c[3 * r] / 1e6); };
  const selectAllFaces = (g: string, lp: readonly string[]) => api.runGesture(areaCalls(doc.reader, SCENE, lp, { point: [], edge: [], face: alive(g, "face") }, "replace") as Call[]);
  return { doc, api, alive, xs, selectAllFaces };
}

const A = "00000000-0000-4000-8000-0000000000c1", PA = "00000000-0000-4000-8000-0000000000c2";
const M3 = "00000000-0000-4000-8000-0000000000b3";
const modsOf = (doc: ReturnType<typeof fresh>["doc"], g: string) => { const m = readModifiers((doc.reader.find(g, []) as { modifiers?: never } | undefined)?.modifiers); if (m === "unreadable") throw new Error("unreadable"); return m.map((x) => "item" in x ? x.item : null); };

describe("分出去的物体：原点和修改器（2026-12-11）", () => {
  it("复现：做成组件摆在底面中间、新物体再镜像 = 镜像面落在那块几何中间，存着的又被切掉一半", () => {
    const { api, xs, selectAllFaces } = fresh();
    api.runGesture(addModifierCalls(ROOT, "mirror", M1, { axis: "x" }, "positive") as unknown as Call[]);
    selectAllFaces(ROOT, []);
    api.runGesture([{ name: "selection.create_parent", args: { scene: SCENE, active_path: [], new_asset: NEW, new_part: PART, placement: { position: [0.5, 0, -1] } } }] as never);
    eq(Math.min(...xs(NEW)), -0.5, "新物体的坐标里这一半是 x ∈ [−0.5, 0.5]");
    api.runGesture(addModifierCalls(NEW, "mirror", M2, { axis: "x" }, "positive") as unknown as Call[]);
    eq(Math.min(...xs(NEW)), 0, "切在 x = 0（世界 0.5）：x < 0 的那一半被清掉了");
  });
  it("做成组件（点边面）不给摆放 = 这一层的原点和轴：再镜像不切东西；给了 new_modifiers = 修改器抄过去、guid 换新的", () => {
    const { doc, api, xs, selectAllFaces } = fresh();
    api.runGesture(addModifierCalls(ROOT, "mirror", M1, { axis: "x" }, "positive") as unknown as Call[]);
    selectAllFaces(ROOT, []);
    api.runGesture([{ name: "selection.create_parent", args: { scene: SCENE, active_path: [], new_asset: NEW, new_part: PART, new_modifiers: [M2] } }] as never);
    eq(Math.min(...xs(NEW)), 0, "坐标和原来一样：x ∈ [0, 1]"); eq(Math.max(...xs(NEW)), 1, "x 到 1");
    const m = modsOf(doc, NEW);
    eq(m.length, 1, "抄过去一个"); eq(m[0]!.guid, M2, "新的 guid"); eq(m[0]!.type, "mirror", "是镜像"); eq(m[0]!.params.axis, "x", "参数照抄");
    eq(modsOf(doc, ROOT)[0]!.guid, M1, "原来的还在");
    api.runGesture(addModifierCalls(NEW, "mirror", M3, { axis: "x" }, "positive") as unknown as Call[]);
    eq(Math.min(...xs(NEW)), 0, "再加一次镜像：没切掉东西"); eq(Math.max(...xs(NEW)), 1, "x 还到 1");
  });
  it("new_modifiers 个数不对 = 整条不做；不给 = 不抄", () => {
    const { doc, api, selectAllFaces } = fresh();
    api.runGesture(addModifierCalls(ROOT, "mirror", M1, { axis: "x" }, "positive") as unknown as Call[]);
    selectAllFaces(ROOT, []);
    api.runGesture([{ name: "selection.create_parent", args: { scene: SCENE, active_path: [], new_asset: NEW, new_part: PART, new_modifiers: [M2, M3] } }] as never);
    assert(!doc.reader.has(NEW), "个数不对：没建");
    api.runGesture([{ name: "selection.create_parent", args: { scene: SCENE, active_path: [], new_asset: NEW, new_part: PART } }] as never);
    eq(modsOf(doc, NEW).length, 0, "不给 = 不抄");
  });
  it("分离成同级：新物体的原点、轴、缩放跟原来的物体；修改器抄过去", () => {
    const { doc, api, xs, alive } = fresh();
    const place = { position: [3, 0, 0], rotation: { axis: [0, 0, 1], angle: 90 }, scale: [2, 2, 2] };
    api.runGesture([{ name: "part.add_child", args: { owner: ROOT, geometry_type: "mesh", new_asset: A, new_part: PA, placement: place } }] as never);
    api.runGesture([{ name: "mesh.add_primitive", args: { asset: A, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [2, 2, 2] } }] as never);
    api.runGesture(addModifierCalls(A, "mirror", M1, { axis: "x" }, "positive") as unknown as Call[]);
    api.runGesture(areaCalls(doc.reader, SCENE, [PA], { point: [], edge: [], face: alive(A, "face") }, "replace") as Call[]);
    api.runGesture([{ name: "selection.create_parent", args: { scene: SCENE, active_path: [PA], new_asset: NEW, new_part: PART, dest_path: [], new_modifiers: [M2] } }] as never);
    const ps = (doc.reader.find(ROOT, ["parts", "items"]) as { guid: string; transform?: unknown }[]);
    const mine = ps.find((x) => x.guid === PART), theirs = ps.find((x) => x.guid === PA);
    assert(mine && theirs, "新的那一份在根这一层");
    const tf = (x: unknown) => (x as { override?: { transform?: unknown } }).override?.transform ?? null;
    const round = (v: unknown): unknown => typeof v === "number" ? Math.round(v * 1e6) / 1e6 + 0 : Array.isArray(v) ? v.map(round) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, round(x)])) : v;
    assert(tf(theirs) !== null, "原来那一份有摆放");
    eq(JSON.stringify(round(tf(mine))), JSON.stringify(round(tf(theirs))), "摆放和原来的一样");
    eq(Math.min(...xs(NEW)), 0, "自己的坐标里 x ∈ [0, 1]");
    eq(modsOf(doc, NEW)[0]!.guid, M2, "修改器抄过去了");
  });
});
