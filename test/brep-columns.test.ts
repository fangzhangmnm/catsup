// 硬表面的列（筑基第一步刀 2a）的守卫。created 2026-11-14 by Claude Opus 5.5；施工单 ai-docs/20261113-foundation-1-brep-attributes-workorder.md 3.6 / 3.10 + 第四节刀 2。
// ① 核心那几份（3.6：src/attr/**、kernel/columns.ts、corner-carry.ts、settle.ts、face-lifecycle.ts、delta.ts、topology.ts）的代码里没有保留名的字符串（注释不算）。
//    例外只有 src/attr/reserved.ts —— 它就是那张保留名表本身。白名单之外不许按保留名碰硬表面的列，是刀 4 的守卫，这里先不管。
// ② 全仓不再有 edgeLayers / faceLayers 两个词（刀 2 验收），例外 = 老写法的门口：冻住的读法 src/format/legacy/**、from-legacy.ts、两条路共用的对照 brep-layer-names.ts、
//    还在写老写法的 brep-codec.ts（刀 2c 换成 CATSUP_brep 5.0 列写法时退掉）。kernel/layers.ts 已删。
// ③ 一个身体里各池同名列的声明一样（3.10）：scene/body-columns.ts 报得出来；写的一头 bake 合池时抛；读的一头（老写法写得出：根里边层 foo、组里面层 foo）打开 = 整份拒开。
import { describe, it, eq, assert } from "./runner.mjs";
import { Kernel } from "../src/kernel/kernel.ts";
import { Scene } from "../src/scene/scene.ts";
import { bodyColumnClashes } from "../src/scene/body-columns.ts";
import { documentFromScene, readCatsup, sceneFromDocument, writeCatsup } from "../src/format/index.ts";
import { RESERVED } from "../src/attr/reserved.ts";
import { sceneBox } from "./format-scenes.ts";
import type { ColumnDef } from "../src/attr/column-def.ts";
interface Dirent { name: string; isDirectory(): boolean }
const fs = (await import("node:fs" as string)) as { readdirSync(u: URL, o: { withFileTypes: true }): Dirent[]; readFileSync(u: URL, enc: "utf8"): string; existsSync(u: URL): boolean };

const ROOT = new URL("../", import.meta.url);
function* walk(dir: URL): Generator<string> {
  if (!fs.existsSync(dir)) return;
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    const u = new URL(d.isDirectory() ? `${d.name}/` : d.name, dir);
    if (d.isDirectory()) { if (d.name !== "node_modules" && d.name !== "fixtures") yield* walk(u); } else if (/\.(ts|mts|mjs|js)$/.test(d.name)) yield u.href.slice(ROOT.href.length);
  }
}
/** 去掉注释（块注释、行注释；字符串里的 // 不认，够用：核心文件里没有带 // 的字符串）。 */
const code = (text: string): string => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");

const CORE = ["src/kernel/columns.ts", "src/kernel/corner-carry.ts", "src/kernel/settle.ts", "src/kernel/face-lifecycle.ts", "src/kernel/delta.ts", "src/kernel/topology.ts"];
const OLD_WORDS_DOOR = (f: string): boolean => f.startsWith("src/format/legacy/") || ["src/format/from-legacy.ts", "src/format/brep-layer-names.ts", "src/format/brep-codec.ts", "test/brep-columns.test.ts"].includes(f);

describe("硬表面的列：守卫（筑基第一步刀 2a）", () => {
  it("核心那几份的代码里没有保留名的字符串（注释不算；保留名表本身除外）", () => {
    const names = RESERVED.map((r) => r.id), hits: string[] = [];
    const files = [...[...walk(new URL("src/attr/", ROOT))].filter((f) => f !== "src/attr/reserved.ts"), ...CORE.filter((f) => fs.existsSync(new URL(f, ROOT)))];
    assert(files.length >= 8, `核心文件太少：${files.join("、")}`);
    for (const f of files) {
      const lines = code(fs.readFileSync(new URL(f, ROOT), "utf8")).split("\n");
      lines.forEach((l, i) => { for (const n of names) if (new RegExp(`["'\`]${n}["'\`]`).test(l)) hits.push(`${f}:${i + 1} ${n}`); });
    }
    eq(hits.join("\n"), "", "核心文件按保留名办事了");
  });
  it("全仓不再有 edgeLayers / faceLayers（老写法的门口除外）；kernel/layers.ts 不在了", () => {
    const hits: string[] = [];
    for (const dir of ["src/", "test/", "scripts/"]) for (const f of walk(new URL(dir, ROOT))) {
      if (OLD_WORDS_DOOR(f)) continue;
      fs.readFileSync(new URL(f, ROOT), "utf8").split("\n").forEach((l, i) => { if (/edgeLayers|faceLayers/.test(l)) hits.push(`${f}:${i + 1}`); });
    }
    eq(hits.join("\n"), "", "老写法的两个词跑出门口了");
    assert(!fs.existsSync(new URL("src/kernel/layers.ts", ROOT)), "kernel/layers.ts 还在");
  });
});

describe("一个身体里各池同名列的声明一样（3.10，scene/body-columns.ts）", () => {
  const userEdge: ColumnDef = { id: "foo", on: "edge", type: "bool", continuous: false, fill: 0, merge: "defaultIfMixed" };
  const userFace: ColumnDef = { id: "foo", on: "face", type: "int", continuous: false, fill: -1, merge: "firstNonDefault" };
  const frame = { origin: { x: 0, y: 0, z: 0 }, x: { x: 1, y: 0, z: 0 }, y: { x: 0, y: 1, z: 0 }, z: { x: 0, y: 0, z: 1 } };
  /** 往一个池里加一列、第 0 个图元写一个非缺省值。 */
  const withColumn = (k: Kernel, d: ColumnDef): Kernel => { k.addColumn(d); k.writeColumn(d.id, (d.on === "edge" ? k.edges() : k.faces()).map((_, i) => (i === 0 ? (d.type === "bool" ? 1 : 3) : d.fill))); return k; };
  const twoPools = (rootDef: ColumnDef, groupDef: ColumnDef): Scene => {
    const s = new Scene(withColumn(sceneBox(), rootDef));
    s.mintGroup(s.root, null, withColumn(sceneBox(2, 2), groupDef), frame);
    return s;
  };
  it("同名同声明 = 没事；同名不同声明 = 报出来（说清是哪一列、哪两个池）", () => {
    const same = twoPools(userEdge, userEdge), diff = twoPools(userEdge, userFace);
    eq(bodyColumnClashes(same.brep(same.root)).length, 0);
    const c = bodyColumnClashes(diff.brep(diff.root));
    eq(c.length, 1); assert(/column foo is declared differently in the root pool and group \d+/.test(c[0]), c[0]);
  });
  it("写的一头：bake 合池时同名不同声明就抛（不悄悄合）；读的一头：文件里两个池对不上 = 整份拒开，不修不猜", () => {
    let wmsg = "";
    try { writeCatsup(documentFromScene(twoPools(userEdge, userFace), "clash")); } catch (e) { wmsg = (e as Error).message; }
    assert(/declared differently/.test(wmsg), `写应该拒：${wmsg || "（写出去了）"}`);
    // 读：老写法能写出这种文件（根里边层 foo、组里面层 foo，两栏各管各的名字）；这里直接在文档对象上把组那一池换成面上的 foo
    const doc = documentFromScene(twoPools(userEdge, userEdge), "same"), g = doc.root.groups[0];
    const faceCol = { def: userFace, data: g.brep.faces.map((_, i) => (i === 0 ? 3 : -1)) };
    let rmsg = "";
    const root2 = { ...doc.root, groups: [{ ...g, brep: { ...g.brep, columns: [faceCol] } }] };   // 根的定义在 definitions 里也有一份（同一个对象），两处一起换
    try { sceneFromDocument({ ...doc, root: root2, definitions: doc.definitions.map((d) => (d === doc.root ? root2 : d)) }); } catch (e) { rmsg = (e as Error).message; }
    assert(/declared differently/.test(rmsg), `读应该拒：${rmsg || "（打开了）"}`);
    const ok = sceneFromDocument(readCatsup(writeCatsup(doc)));
    eq(ok.brep(ok.root).kernel.edgeSet("foo").size, 1, "声明一样的照常写、照常打开、值在");
  });
});
