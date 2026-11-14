// 物体窗口「元素」页的显示名（app/attribute-names.ts；属性地基轮 3½，统筹 11-13 深夜）+ 内核核值快路和造边同一个规矩。created 2026-11-13 by Claude Opus 5.5
// 筑基第一步刀 2a（2026-11-14，Claude Opus 5.5）：硬表面也换成按保留名的列 → 两种身体一张显示名表，这份测试照一张表改。
// 钉：① 保留名表（attr/reserved.ts，两个种类）里每个名字、贴图坐标那两列都有显示名，带原名；② 几个列名共用一个显示名只许是 SAME_LABEL 登记过的那几组；
//    ③ 类型、大小的说法；④ MeshKernel.edgeDisagrees 的快路（一份 / 一块 / 新长）和 columns.ts edgeColumnValues 逐列结论一样（随机旧样子）。
import { describe, it, eq, assert } from "./runner.mjs";
import { ATTR_NAMES, SAME_LABEL, attrName, bytesSay, typeSay } from "../src/app/attribute-names.ts";
import { RESERVED } from "../src/attr/reserved.ts";
import { UV_AT_COL, UV_SET_COL } from "../src/scene/uv.ts";
import { MeshKernel, type EdgeColumn, type EdgeOrigin } from "../src/mesh/mesh-kernel.ts";
import { edgeColumnValues } from "../src/mesh/columns.ts";
import type { ColumnDef } from "../src/attr/column-def.ts";
import { addBox } from "../src/mesh/ops/index.ts";

describe("元素页的显示名（app/attribute-names.ts）", () => {
  it("保留名表里每个名字（两个种类）、贴图坐标两列都有显示名，带原名；不认识的原样显示", () => {
    for (const id of [...RESERVED.map((r) => r.id), UV_SET_COL.id, UV_AT_COL.id]) { assert(!!ATTR_NAMES[id], `${id} 没有显示名`); eq(attrName(id).code, id); }
    eq(JSON.stringify(attrName("my_weight")), JSON.stringify({ label: "my_weight", code: null }), "文件里带来的不认识的列 = 原样的名字");
    eq(attrName("material_index").label, "材质"); eq(attrName("hide_edge").label, "隐藏"); eq(attrName("hide_poly").label, "隐藏");
  });
  it("同一个意思同一个名字：同一个显示名底下的列名正好是 SAME_LABEL 登记的那一组；没登记的显示名只许对一个列名", () => {
    const byLabel = new Map<string, string[]>();
    for (const [id, l] of Object.entries(ATTR_NAMES)) byLabel.set(l, [...(byLabel.get(l) ?? []), id]);
    for (const [label, ids] of byLabel) {
      const syn = SAME_LABEL.find((x) => x.label === label);
      if (!syn) { eq(ids.length, 1, `「${label}」对了好几个名字（${ids.join("、")}）却没登记成同义`); continue; }
      eq([...ids].sort().join(), [...syn.ids].sort().join(), `「${label}」底下的名字和登记的不一样`);
    }
    for (const syn of SAME_LABEL) assert(byLabel.has(syn.label), `登记的「${syn.label}」表里没用`);
  });
  it("类型、大小的说法", () => {
    eq(typeSay("bool"), "是 / 否"); eq(typeSay("int"), "整数"); eq(typeSay("floats:2"), "2 个小数");
    eq(bytesSay(12), "12 B"); eq(bytesSay(1536), "1.5 KB"); eq(bytesSay(200 * 1024), "200 KB"); eq(bytesSay(3 * 1024 * 1024), "3.0 MB");
  });
});

describe("按环造边核值：内核的快路和造边同一个规矩（MeshKernel.edgeDisagrees ↔ columns.ts edgeColumnValues）", () => {
  it("随机的旧样子（有的列缺着、有的值不一样）上，一份 / 一块 / 新长：快路说一样 ⟺ edgeColumnValues 算出来的值逐列等于边身上的；说不一样时报的就是第一列对不上的", () => {
    let seed = 3; const rnd = (): number => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    const defs: ColumnDef[] = [
      { id: "a", on: "edge", type: "bool", continuous: false, fill: 0, merge: "defaultIfMixed" },
      { id: "b", on: "edge", type: "int", continuous: false, fill: -1, merge: "first" },
      { id: "c", on: "edge", type: "bool", continuous: false, fill: 1, merge: "firstNonDefault" },
    ];
    const k = new MeshKernel(); addBox(k, { x: 0, y: 0, z: 0 }, { x: 1, y: 1, z: 1 }); for (const d of defs) k.addColumn(d);
    const cols = defs.map((d) => k.column(d.id) as EdgeColumn), es = k.edges();
    let agree = 0, disagree = 0;
    for (let i = 0; i < 3000; i++) {
      const e = es[Math.floor(rnd() * es.length)];
      k.setEdgeValue(e, "a", rnd() < 0.5 ? 1 : 0); k.setEdgeValue(e, "b", Math.floor(rnd() * 3) - 1); k.setEdgeValue(e, "c", rnd() < 0.5 ? 1 : 0);
      const kind = (["piece", "copy", "grown"] as const)[Math.floor(rnd() * 3)];
      const values = rnd() < 0.15 ? null : new Map(defs.filter(() => rnd() < 0.8).map((d) => [d.id, d.type === "int" ? Math.floor(rnd() * 3) - 1 : rnd() < 0.5 ? 1 : 0] as const));
      const origin: EdgeOrigin = kind === "grown" ? { kind } : { kind, of: { a: 0, b: 1, values } };
      const want = edgeColumnValues(cols, origin).values, have = defs.map((d) => k.edgeValue(e, d.id)!);
      const firstBad = want.findIndex((w, j) => w !== have[j]), got = k.edgeDisagrees(e, origin);
      if (firstBad < 0) { eq(got, null, `第 ${i} 次：值一样，快路却说不一样`); agree++; }
      else { eq(JSON.stringify(got), JSON.stringify({ id: defs[firstBad].id, have: have[firstBad], want: want[firstBad] }), `第 ${i} 次`); disagree++; }
    }
    assert(agree > 200 && disagree > 200, `两种都要碰到：一样 ${agree}、不一样 ${disagree}`);
  });
});
