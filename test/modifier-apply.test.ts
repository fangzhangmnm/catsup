// test/modifier-apply.test.ts —— 应用修改器（modifier.apply），从 API 这一层走（照产品的登记）。
// created 2026-12-08 by Claude Opus 5.5（修改器工单第 5 刀）。开发时用的。
// 核的不变量：应用前看到的（derived attributes 的最后那一份）= 应用后存着的，一格一格对；清单里只少了算过的那几个；是一步，撤销一次回去。
import { describe, it, eq, assert } from "./runner.mjs";
import { APIRegistry } from "../src/systems/api/index.ts";
import { PRODUCT_API_MODULES, productDocument } from "../scripts/gen-commands.mts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { derivedAttributesOf } from "../src/derived-data/of-document.ts";
import { attributeTablesOf, type AttributeTables } from "../src/utilities/attribute-tables/index.ts";
import { addModifierCalls } from "../src/controller/modifier-options.ts";
import { MODIFIERS, MODIFIER_ITEMS } from "../src/systems/modifiers/index.ts";
import { emptyMeshCalls } from "./mesh-def-kit.ts";
import type { Call } from "../src/document-model/undo/index.ts";

const G = "00000000-0000-4000-8000-0000000000a1", MX = "00000000-0000-4000-8000-0000000000b1", MY = "00000000-0000-4000-8000-0000000000b2";

/** 一份表拍成「活着的行 → 每一列的数」，死的行不算（应用前后都没有洞）。 */
function photo(t: AttributeTables): string {
  const out: Record<string, unknown> = {};
  for (const d of [...t.domains()].sort()) {
    const rows: unknown[] = [];
    for (let r = 0; r < t.rows(d); r++) {
      if (!t.alive(d, r)) continue;
      const row: Record<string, number[]> = {};
      for (const c of [...t.columns(d)].sort((a, b) => (a.name < b.name ? -1 : 1))) { const v = t.column(d, c.name), a: number[] = []; for (let k = 0; k < c.tuple_size; k++) a.push(v[r * c.tuple_size + k]); row[c.name] = a; }
      rows.push([r, row]);
    }
    out[d] = rows;
  }
  return JSON.stringify(out);
}

function fresh() {
  const doc = withGeometryReadings(productDocument()), api = new APIRegistry(doc, PRODUCT_API_MODULES);
  api.runGesture([...emptyMeshCalls(G), { name: "mesh.add_primitive", args: { asset: G, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [2, 2, 2] } }] as Call[]);
  const shown = () => { const a = derivedAttributesOf(doc).get(G); if (typeof a === "string") throw new Error(a); return photo(a.final); };
  const stored = () => photo(attributeTablesOf(doc.reader, G));
  const items = () => (((doc.reader.find(G, []) as Record<string, { [k: string]: { guid: string }[] }>)[MODIFIERS]?.[MODIFIER_ITEMS]) ?? []).map((x) => x.guid);
  const faces = () => { const t = doc.reader.table(G, "face")!; let n = 0; for (let r = 0; r < t.end; r++) if (t.alive(r)) n++; return n; };
  return { doc, api, shown, stored, items, faces };
}

describe("应用修改器", () => {
  it("应用对称：看到的那一份成了存着的那一份，一格不差；清单空了；一步，撤销回到半个", () => {
    const { api, shown, stored, items, faces } = fresh();
    api.runGesture(addModifierCalls(G, "mirror", MX, { axis: "x" }, "positive") as unknown as Call[]);
    eq(faces(), 5, "存着的半个");
    const before = shown();
    api.runGesture([{ name: "modifier.apply", args: { asset: G, modifier: MX } }] as Call[]);
    eq(faces(), 10, "存着的成了整个：十张面");
    eq(items().length, 0, "清单空了");
    eq(stored(), before, "存着的 = 应用前看到的");
    eq(shown(), before, "看到的没变");
    api.undo();
    eq(faces(), 5, "撤销一次回到半个"); eq(items().join(), MX, "修改器回来了"); eq(shown(), before, "看到的还是一样");
    api.redo();
    eq(stored(), before, "重做");
  });
  it("两个对称：应用第一个只拿掉第一个，第二个照算", () => {
    const { api, shown, stored, items } = fresh();
    api.runGesture(addModifierCalls(G, "mirror", MX, { axis: "x" }, "positive") as unknown as Call[]);
    api.runGesture(addModifierCalls(G, "mirror", MY, { axis: "y" }, "positive") as unknown as Call[]);
    const all = shown();
    api.runGesture([{ name: "modifier.apply", args: { asset: G, modifier: MX } }] as Call[]);
    eq(items().join(), MY, "只剩第二个"); eq(shown(), all, "看到的没变");
    api.runGesture([{ name: "modifier.apply", args: { asset: G, modifier: MY } }] as Call[]);
    eq(items().length, 0, "都应用了"); eq(stored(), shown(), "存着的就是看到的");
  });
  it("应用第二个 = 从头到它为止都应用；前面关着的留在清单里", () => {
    const { api, shown, items } = fresh();
    api.runGesture(addModifierCalls(G, "mirror", MX, { axis: "x" }, "positive") as unknown as Call[]);
    api.runGesture(addModifierCalls(G, "mirror", MY, { axis: "y" }, "positive") as unknown as Call[]);
    api.runGesture([{ name: "modifier.set", args: { asset: G, modifier: MX, enabled: false } }] as Call[]);
    const seen = shown();
    api.runGesture([{ name: "modifier.apply", args: { asset: G, modifier: MY } }] as Call[]);
    eq(items().join(), MX, "关着的那个留着"); eq(shown(), seen, "看到的没变");
  });
  it("关着的不能应用：没做，什么都没变", () => {
    const { api, stored, items } = fresh();
    api.runGesture(addModifierCalls(G, "mirror", MX, { axis: "x" }, "positive") as unknown as Call[]);
    api.runGesture([{ name: "modifier.set", args: { asset: G, modifier: MX, enabled: false } }] as Call[]);
    const was = stored();
    api.runGesture([{ name: "modifier.apply", args: { asset: G, modifier: MX } }] as Call[]);
    assert(api.lastComments().some((c) => c.code === "modifierOff"), `说了关着：${api.lastComments().map((c) => c.code).join()}`);
    eq(stored(), was, "存着的没动"); eq(items().join(), MX, "清单没动");
  });
  it("应用之后接着编辑：存着的两半都是真的，挪点不再夹", () => {
    const { doc, api } = fresh();
    api.runGesture(addModifierCalls(G, "mirror", MX, { axis: "x" }, "positive") as unknown as Call[]);
    api.runGesture([{ name: "modifier.apply", args: { asset: G, modifier: MX } }] as Call[]);
    const t = doc.reader.table(G, "point")!, c = t.column("position"), right: number[] = [];
    for (let r = 0; r < t.end; r++) if (t.alive(r) && c[3 * r] > 0) right.push(r);
    api.runGesture([{ name: "mesh.transform_points", args: { asset: G, points: right, matrix: [1, 0, 0, -3, 0, 1, 0, 0, 0, 0, 1, 0] } }] as Call[]);
    const after = doc.reader.table(G, "point")!.column("position");
    assert(right.every((r) => after[3 * r] < 0), "穿过了原来的镜像面");
  });
});
