// Claude Fable 5.2 · Claude Code · 2026-12-22 · 据本地 main 1cf735d52
// BRep 第 8 刀验收用的探针。问的是：关一段（runOpen 返回）时元婴拒不拒「几何上还不合法」的中间样子；段内读不读得到表和绑定反查；段间取不取得到带行号的账。
// 在 CatsUp 根目录用 node experiments/20261222-brep-segment-rules/probe.mjs 运行。文档的造法照 experiments/20261222-brep-command-boundary/check.mjs。
// 结论（Node 24）：相交的边、重合的点关得上（元婴只查表的规矩：整数、边两头、同一对点一行边、圈和主人）；同一对点两行边照旧被拒。
import assert from "node:assert/strict";
import { createDocument, STANDARD_TYPES, STANDARD_REGISTRATIONS } from "../../src/document-model/document/index.ts";
import { APIRegistry, defineCommand, DOCUMENT_MODEL_API } from "../../src/systems/api/index.ts";
import { version } from "../../src/backward-compatibility/index.ts";

let n = 0;
const doc = createDocument({ types: STANDARD_TYPES, registrations: STANDARD_REGISTRATIONS, sources: { mintEtag: () => "e" + ++n, now: () => "now" } });
const asset = "00000000-0000-4000-8000-000000000001";
doc.runGesture([{ name: "document.asset.add", args: { asset, type: "definitions", properties: { geometry_type: { value: "planar_brep" } } } }]);
const liveCount = (domain) => { const t = doc.reader.table(asset, domain); let k = 0; for (let i = 0; i < t.end; i++) if (t.alive(i)) k++; return k; };

const log = [];
const command = defineCommand({
  name: "probe.run", doc: "Probe what a closing open command checks.", params: {},
  run(ctx) {
    const sub = ctx.derivedData.subscribeChanges({ tables: true, rows: true });
    try {
      // 第一段：两条在内部相交的边（定义页 D3 第 2 条不成立）；另有一对重合的点各带一条边（点和点距离 0）。
      ctx.openCommand([asset], (tables) => {
        const P = tables.table(asset, "point"), E = tables.table(asset, "edge");
        P.addRows(8, { position: [0, 0, 0, 1000, 0, 0, 500, -500, 0, 500, 500, 0, 0, 2000, 0, 0, 2000, 0, 300, 2000, 0, 0, 2300, 0] });
        E.addRows(4, { point: [0, 1, 2, 3, 4, 6, 5, 7] });
        const rv = E.column("point").referrers, at0 = [];
        for (let c = rv.first(0); c !== 0; c = rv.next(c)) at0.push(rv.row(c));
        assert.deepEqual(at0, [0]);                                  // 段内：绑定反查读得到
        assert.equal(P.column("position").data[3], 1000);            // 段内：表的数读得到
      });
      log.push("第一段关上了：相交的边、重合的点在表里，元婴没有拒。");
      const touched = sub.take()?.get(asset)?.tables.get("point");
      assert.ok(touched?.rowsTouched);                                // 段间：带行号的账取得到
      log.push("段间取到了带行号的账。");
      // 第二段：照这一轮查到的收拾。交点 (500,0,0) 切开两条边；重合的点 5 并到点 4。
      ctx.openCommand([asset], (tables) => {
        const P = tables.table(asset, "point"), E = tables.table(asset, "edge");
        const x = P.addRows(1, { position: [500, 0, 0] });
        const ep = E.column("point");
        ep.setRow(0, [0, x]); ep.setRow(1, [2, x]);
        E.addRows(2, { point: [x, 1, x, 3] });
        ep.setRow(3, [4, 7]);
        P.removeRows([5]);
      });
      log.push("第二段关上了：切好、并好。");
      // 对照：表的规矩不过的照旧被拒。
      assert.throws(() => ctx.openCommand([asset], (tables) => { tables.table(asset, "edge").addRows(1, { point: [1, 8] }); }), /two edge rows/);
      log.push("对照：同一对点两行边照旧被拒。");
    } finally { sub.close(); }
  },
});
const api = new APIRegistry(doc, [...DOCUMENT_MODEL_API, { prefix: "probe", version: version(1, 0, 0), layer: "system", commands: [command] }]);
api.runGesture([{ name: "probe.run", args: {} }]);
assert.equal(liveCount("point"), 8);
assert.equal(liveCount("edge"), 6);
log.push("命令做完：活点 8，活边 6。");
console.log(log.join("\n"));
