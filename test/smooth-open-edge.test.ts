// test/smooth-open-edge.test.ts —— 开放边上标了 smooth = 不画轮廓线（屏幕和画风工单第 72 件；user 12-15：「就用smooth」）。
// created 2026-12-15 by Claude Opus 5.5。开发时用的：没盖子的方块，照交给显示的线的 flag 数；软边橡皮递一个假的 ctx。
import { describe, it, eq } from "./runner.mjs";
import { APIRegistry } from "../src/systems/api/index.ts";
import type { ApiCall } from "../src/systems/api/registry.ts";
import { PRODUCT_API_MODULES, productDocument } from "../scripts/gen-commands.mts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { displayGeometriesOf } from "../src/derived-data/of-document.ts";
import { LINE_FLAG_FACES, LINE_FLAG_SMOOTH } from "../src/derived-data/display-geometry/index.ts";
import { attributeTablesOf } from "../src/utilities/attribute-tables/index.ts";
import { SOFT_ERASE_TOOL } from "../src/freeform/tools/soft-erase.ts";
import { emptyMeshCalls } from "./mesh-def-kit.ts";

const G = "00000000-0000-4000-8000-0000000000a1", SA = "00000000-0000-4000-8000-0000000000c1", SD = "00000000-0000-4000-8000-0000000000c3";
function openBox() {
  const doc = withGeometryReadings(productDocument()), api = new APIRegistry(doc, PRODUCT_API_MODULES);
  api.runGesture([...emptyMeshCalls(G), { name: "mesh.add_primitive", args: { asset: G, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [2, 2, 2] } }, { name: "mesh.delete_elements", args: { asset: G, faces: [0] } }]);
  const lines = () => { const d = displayGeometriesOf(doc).get(G); if (typeof d === "string" || d === null) throw new Error(String(d)); const f = d.lines.attributes.flag.array; return Array.from(d.lines.edge, (edge, i) => ({ edge, faces: f[i] & LINE_FLAG_FACES, smooth: (f[i] & LINE_FLAG_SMOOTH) !== 0 })); };
  const open = () => lines().filter((l) => l.faces === 1);
  const mark = (edges: number[], m: string, on = true): void => { api.runGesture([{ name: "mesh.set_edge_marks", args: { asset: G, edges, mark: m, on } }]); };
  return { doc, api, lines, open, mark };
}

describe("开放边上的 smooth", () => {
  it("不标 = 照画；标 smooth = 不画；标硬、清掉 = 又画；挨着两张面的边不受影响", () => {
    const { api, lines, open, mark } = openBox();
    api.runGesture([{ name: "modifier.add", args: { asset: G, type: "smooth_by_angle", new_modifier: SA } }]);
    eq(open().length, 4, "四条开放边"); eq(open().filter((l) => l.smooth).length, 0, "自动 = 画");
    const inner = JSON.stringify(lines().filter((l) => l.faces === 2)), rim = open().map((l) => l.edge);
    mark(rim, "smooth"); eq(open().filter((l) => l.smooth).length, 4, "smooth = 不画");
    eq(JSON.stringify(lines().filter((l) => l.faces === 2)), inner, "内边不变");
    mark([rim[0]], "sharp"); eq(open().filter((l) => l.smooth).length, 3, "硬 = 画");
    mark([rim[1]], "smooth", false); eq(open().filter((l) => l.smooth).length, 2, "清掉 = 画");
  });
  it("开着细分：粗笼子的线也跟着", () => {
    const { api, open, mark } = openBox(), rim = open().map((l) => l.edge);
    api.runGesture([{ name: "modifier.add", args: { asset: G, type: "subdivision", new_modifier: SD } }, { name: "modifier.add", args: { asset: G, type: "smooth_by_angle", new_modifier: SA } }]);
    eq(open().filter((l) => l.smooth).length, 0);
    mark(rim.slice(0, 2), "smooth"); eq(open().filter((l) => l.smooth).length, 2);
  });
  it("软边橡皮：开放边写 smooth，比最大角度尖的内边不碰；Shift 清掉", () => {
    const { doc, api, lines, open } = openBox(), rim = open()[0].edge, inner = lines().find((l) => l.faces === 2)!.edge;
    const smooth = (): number[] => { const t = attributeTablesOf(doc.reader, G); if (!t.columns("edge").some((c) => c.name === "smooth")) return []; const s = t.column("edge", "smooth"); return Array.from({ length: t.rows("edge") }, (_, e) => e).filter((e) => s[e] === 1); };
    const scrub = (edges: number[], shift: boolean): void => {
      let at = 0;
      const ctx = { layer: G, layerPath: [], reader: doc.reader, config: { options: { action: "soften", maxDeg: 45 } }, hint() {}, pick: () => ({ domain: "edge", row: edges[at], asset: G, path: [] }) };
      const drag = (SOFT_ERASE_TOOL.mode as unknown as { begin(c: unknown, s: unknown): { frame(c: unknown, s: unknown): ApiCall[] | null } }).begin(ctx, { mods: { shift } });
      let calls: ApiCall[] | null = null;
      for (at = 0; at < edges.length; at++) calls = drag.frame(ctx, {});
      if (calls) api.runGesture(calls);
    };
    scrub([inner, rim], false); eq(smooth().join(), String(rim), "只有开放边");
    scrub([rim], true); eq(smooth().length, 0, "清掉");
  });
});
