// test/column-sums-walk.test.ts —— 大刀第二十三刀第 5 节第 4 条：跟着表和字节走的假表 TestColumnSums 进公共随机走。
// created 2026-11-25 by Claude Opus 5.5（Catsup小弟，大刀第二十三刀第 3 段）。只经 document 的口（+ 两个测试工具箱）。
// 容器的账故意漏一种（回到记号不记、视图失效后不报、swap 不记……）要改 src/document-model/undo，常驻测试里做不了：那几处用弄坏去跑，红几处记在施工记录。
// 这里的对照 = 假表自己写错（只报到几列时不重算 / 字节报到了不重算），底座照样红、错里点得出 TestColumnSums。
import { covered, walkSeeds } from "./walk-share.ts";
import { describe, it, eq, assert } from "./runner.mjs";
import { createDocument as createBareDocument, STANDARD_REGISTRATIONS, STANDARD_TYPES, type Document, type Registration } from "../src/document-model/document/index.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
/** 建文档，建好就递「几何类型 → 读法」（产品里是总接线递的；修改器工单第 1 刀）。 */
const createDocument: typeof createBareDocument = (opts, contents) => withGeometryReadings(createBareDocument(opts, contents));
import { FREEFORM } from "../src/freeform/index.ts";   // 命令归它的注册单（显示、吸附读的派生数据不经它：上岸表第 96 件）
import { walkDocument } from "./document-walk-kit.ts";
import { COLUMN_SUMS_ACTIONS, columnSums, lockLeaks, lowCall, type ColumnSumsBug } from "./column-sums-kit.ts";

const J = (v: unknown) => JSON.stringify(v);
function maker(extra: readonly Registration[]): Document {
  let n = 0;
  return createDocument({ types: STANDARD_TYPES, sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: [...STANDARD_REGISTRATIONS, ...extra, FREEFORM.registration] });
}
const run = (seeds: number[], bug?: ColumnSumsBug) =>
  walkDocument({ make: (x) => maker([...x, columnSums(bug ? { bug } : {})]), seeds, steps: 150, actions: COLUMN_SUMS_ACTIONS, calls: lowCall });

describe("第二十三刀测试第 4 条：TestColumnSums 进公共随机走", () => {
  it("10 组 × 150 下全绿；测试命令真的做过、也真的抛过", () => {
    const r = run(walkSeeds([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 3));
    eq(r.steps, walkSeeds([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 3).length * 150, "每组 150 下都走完");
    covered((r.done.testCols ?? 0) > 210, `测试命令做得够（第三十刀掺进锁着的动作后约 280；上岸表第 99 件之后随机的先后变了，约 235）：${J(r.done)}`);
    // 红线（第三十刀之前搬上来）：修改锁的门锁着时，随机的命令一条都写不进去
    covered((r.done.writeLocked ?? 0) > 20, `锁着试过够多次：${J(r.done)}`);
    eq(lockLeaks.join("\n"), "", "锁着没有写进去的");
  });
  it("假表在落定的文档上有东西：表和字节都进过照片", () => {
    let d: Document | null = null;
    walkDocument({ make: (x) => (d = maker([...x, columnSums()])), seeds: [3], steps: 150, actions: COLUMN_SUMS_ACTIONS, calls: lowCall });
    const p = d!.derived.photos().find((x) => x.name === "TestColumnSums");
    assert(p !== undefined && p.error === null, "名单上有它");
    const rows = (p!.snapshot as { all: [string, [string, number, unknown][], unknown][] }).all;   // 派生数据的照片：一个键一格，这张表只有一份（键 all）
    assert(rows.some((x) => x[1].length > 0), `有表：${J(rows).slice(0, 200)}`);
    assert(rows.some((x) => x[2] !== null), `有字节：${J(rows).slice(0, 200)}`);
  });
  for (const bug of ["columns", "blob"] as const) {
    it(`对照：假表写错（${bug === "columns" ? "只报到几列时不重算" : "字节报到了不重算"}）= 底座红，错里有 TestColumnSums`, () => {
      let msg = "";
      try { run([1, 2, 3], bug); } catch (e) { msg = String((e as Error).message); }
      assert(/table TestColumnSums: its snapshot differs from a recount from scratch/.test(msg), `红、点得出表：${msg.slice(0, 300)}`);
    });
  }
});
