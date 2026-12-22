// GPT-6（小版本、变体未知）· Codex · 2026-12-22
// BRep 第 7 刀。只在内存里造一份文档，探同一条系统命令里两个 runOpen 之间的读法。
// 在 CatsUp 用 node experiments/20261222-brep-command-boundary/check.mjs 运行。
// 模块登记参照 test/open-command-document.test.ts，空定义参照 test/planar-brep-geometry-type.test.ts。
import assert from "node:assert/strict";
import { createDocument, STANDARD_TYPES, STANDARD_REGISTRATIONS } from "../../src/document-model/document/index.ts";
import { APIRegistry, defineCommand, CommandCanceled, DOCUMENT_MODEL_API } from "../../src/systems/api/index.ts";
import { version } from "../../src/backward-compatibility/index.ts";
import { DerivedData } from "../../src/derived-data/base.ts";

let n = 0;
const doc = createDocument({
  types: STANDARD_TYPES, registrations: STANDARD_REGISTRATIONS,
  sources: { mintEtag: () => "e" + ++n, now: () => "now" },
});
const asset = "00000000-0000-4000-8000-000000000001";
doc.runGesture([{ name: "document.asset.add", args: {
  asset, type: "definitions", properties: { geometry_type: { value: "planar_brep" } },
} }]);

// 和将来 near 的使用者走同一条取账路径。只求第一个点的 x，空表交 null。
class FirstX extends DerivedData {
  constructor(source) {
    super("FirstX", source.derived);
    this.reader = source.reader;
    this.listen({ subscribe: () => source.subscribeChanges({ tables: true }) }, (changes, mark) => {
      for (const [key, change] of changes) {
        if (!source.reader.has(key)) mark(key, "gone");
        else if (change.tables.has("point")) mark(key, "rebuild");
      }
    });
  }
  compute(key) {
    const points = this.reader.table(key, "point");
    return points?.end && points.alive(0) ? points.column("position")[0] : null;
  }
  photo(value) { return value; }
}

let sample;
const command = defineCommand({
  name: "probe.run", doc: "Probe between open commands.", params: {},
  run(ctx) {
    sample = new FirstX(ctx.derivedData);
    const sub = ctx.derivedData.subscribeChanges({ tables: true });
    const take = () => sub.take()?.get(asset)?.tables.get("point");
    try {
      assert.equal(sample.get(asset), null);
      ctx.openCommand([asset], tables => {
        tables.table(asset, "point").addRows(2, { position: [0, 0, 0, 1000, 0, 0] });
        tables.table(asset, "edge").addRows(1, { point: [0, 1] });
        assert.throws(() => sample.get(asset), /derived data cannot be read/);
      });
      assert.equal(take()?.rows, true);
      assert.equal(sample.get(asset), 0);
      for (const x of [10, 20]) {
        ctx.openCommand([asset], tables => {
          const position = tables.table(asset, "point").column("position");
          if (x === 10) position.set(0, x);
          else position.writable()[0] = x;
        });
        assert.ok(take()?.columns.includes("position"));
        assert.equal(take(), undefined);
        assert.equal(sample.get(asset), x);
      }
      // 有意在此接住拒绝，以区分单段退回和外层命令退回。
      assert.throws(() => ctx.openCommand([asset], tables => {
        tables.table(asset, "point").column("position").set(0, 30);
        tables.table(asset, "edge").addRows(1, { point: [1, 0] });
      }), /two edge rows/);
      assert.equal(ctx.reader.table(asset, "edge").end, 1);
      assert.equal(sample.get(asset), 20);
      throw new CommandCanceled({ code: "probe", why: "Test rollback" });
    } finally {
      sub.close();
    }
  },
});
const api = new APIRegistry(doc, [...DOCUMENT_MODEL_API, {
  prefix: "probe", version: version(1, 0, 0), layer: "system", commands: [command],
}]);
try {
  api.runGesture([{ name: "probe.run", args: {} }]);
  assert.equal(api.lastComments()[0]?.outcome, "canceled");
  assert.equal(doc.reader.table(asset, "point").end, 0);
  assert.equal(doc.reader.table(asset, "edge").end, 0);
  assert.equal(sample.get(asset), null);
  assert.equal(sample.fault, null);
  console.log("段内禁读，段间读到 0 → 10 → 20，重边被拒后仍是 20，外层取消后回到空表。");
} finally {
  sample?.close();
}
