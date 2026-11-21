// test/workpiece-knife5.test.ts —— 第五刀（数据收口）：施工单 ai-docs/20261121-knife5-data-closeout-workorder.md 第六节，每条写成去攻的测试。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，第五刀）。只用工件的公开面（lib/workpiece/index.ts）和 safetensors 的读写。
import { describe, it, eq, assert } from "./runner.mjs";
import { readSafetensors, writeSafetensors, parseHeader, type Tensor, type RawTensor } from "../lib/binary-layout/index.ts";
import { encode, freeze, inspect, open, type Guid, type Workpiece } from "../lib/workpiece/index.ts";
const fs = (await import("node:fs" as string)) as { readdirSync(p: string): string[]; readFileSync(p: string, e?: string): string | Uint8Array };

const MANIFEST = `{"contract":7,"written_by":"hand","conventions":{"up":"+Z","length":"m","angle":"deg","color":"sRGB"}}`;
const enc = new TextEncoder();
const throws = (fn: () => unknown, re: RegExp): void => {
  let e: unknown = null;
  try { fn(); } catch (x) { e = x; }
  assert(e !== null, `应该抛 ${re}`);
  assert(re.test(String((e as Error).message ?? e)), `抛的是「${String((e as Error).message ?? e)}」，不合 ${re}`);
};
const A = "00000000-0000-4000-a500-000000000001", B = "00000000-0000-4000-a500-000000000002", C = "00000000-0000-4000-a500-000000000003";
let k = 0;
const OPTS = () => ({ sources: { mintEtag: () => `e${++k}`, now: () => "2026-11-21T00:00:00Z" }, devChecks: true });
const blank = (): Workpiece => open(new Map([["manifest.json", enc.encode(MANIFEST)]]), [], OPTS());
/** 一列的前 n 个数（读出来的数组按容量开，比行数长）。 */
const str = (xs: ArrayLike<number> | null, n = 3): string => (xs ? Array.from(xs).slice(0, n).join(",") : "null");
const geoPath = (g: Guid): string => `workpiece/definitions/${g}/geometry.safetensors`;
const sameBytes = (a: ReadonlyMap<string, Uint8Array>, b: ReadonlyMap<string, Uint8Array>): boolean =>
  a.size === b.size && [...a].every(([n, v]) => { const w = b.get(n); return !!w && w.length === v.length && w.every((x, i) => x === v[i]); });

/** 一个定义 A：edge 三行，一列 bool（smooth）、一列可选的 i32（id，带「有没有」）；一个定义 B 是空的。 */
function sample(): Workpiece {
  const wp = blank(), s = wp.begin({ name: "建" });
  s.addAsset("definitions", A, { name: "甲" });
  s.addAsset("definitions", B, { name: "乙" });
  s.addGeometryKind(A, "edge", 3, [
    { info: { name: "smooth", type: "bool" }, data: Uint8Array.from([0, 1, 0]) },
    { info: { name: "id", type: "i32", optional: true }, data: Int32Array.from([7, 0, 9]), has: Uint8Array.from([1, 0, 1]) },
  ]);
  s.commit();
  return wp;
}

/** 改一份文件里的一个几何：拿出全部数组，交给 edit 改，按原来的说明写回。 */
function editGeo(files: ReadonlyMap<string, Uint8Array>, g: Guid, edit: (m: Map<string, Tensor | RawTensor>) => void): Map<string, Uint8Array> {
  const out = new Map(files), { header, tensors } = readSafetensors(files.get(geoPath(g))!);
  const m = new Map<string, Tensor | RawTensor>(tensors);
  edit(m);
  out.set(geoPath(g), writeSafetensors(m, header.meta));
  return out;
}

describe("第五刀第一段：数的四种一张表", () => {
  it("第 1 条：源码守卫——f64 / i32 / u8 / bool 的分叉只在类型表那个文件里", () => {
    const bad: string[] = [];
    // 三选一的样子：数组类的联合、按类型名挑数组的三目、文件 dtype 的字、拿类型名比完再分叉
    const PAT = [/Float64Array\s*\|\s*Int32Array|Int32Array\s*\|\s*Uint8Array/, /(?<!\?)\?(?!\?)\s*new (Float64|Int32|Uint8)Array|(?<!\?)\?(?!\?)\s*(Float64|Int32|Uint8)Array\s*:/, /"(F64|I32|U8|BOOL)"/, /type\s*[!=]==\s*"(f64|i32|u8|bool)"\s*\?|"(f64|i32|u8|bool)"\s*\?/];
    for (const dir of ["lib/undo-tables", "lib/workpiece"]) for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".ts"))) {
      if (dir === "lib/undo-tables" && f === "decl.ts") continue;
      const lines = (fs.readFileSync(`${dir}/${f}`, "utf8") as string).split("\n");
      lines.forEach((l, i) => { if (/^\s*(\/\/|\*|\/\*\*)/.test(l)) return; for (const p of PAT) if (p.test(l)) bad.push(`${dir}/${f}:${i + 1}: ${l.trim().slice(0, 120)}`); });
    }
    eq(bad.join("\n"), "");
    const decl = fs.readFileSync("lib/undo-tables/decl.ts", "utf8") as string;
    for (const [t, a, d] of [["f64", "Float64Array", "F64"], ["i32", "Int32Array", "I32"], ["u8", "Uint8Array", "U8"], ["bool", "Uint8Array", "BOOL"]]) assert(new RegExp(`${t}: Object\\.freeze\\(\\{ array: ${a}, dtype: "${d}"`).test(decl), `表里有 ${t} 那一行`);
  });

  it("第 2 条：bool 列走全程——加种类、读 0/1、改一格、撤销、抄一份、存→开→存逐字节；文件里是 BOOL；宽度只能是 1", async () => {
    const wp = sample(), g = () => wp.asset(A)!.geometry!;
    eq(g().columns("edge").map((c) => `${c.name}:${c.type}:${c.width}`).join(" "), "smooth:bool:1 id:i32:1");
    eq(str(g().column("edge", "smooth")), "0,1,0");
    let s = wp.begin({ name: "改" }); s.setCells(A, "edge", "smooth", [0, 2], [1, 1]); s.commit();
    eq(str(g().column("edge", "smooth")), "1,1,1");
    wp.undo(); eq(str(g().column("edge", "smooth")), "0,1,0");
    wp.redo(); eq(str(g().column("edge", "smooth")), "1,1,1");
    s = wp.begin({ name: "抄" }); s.copyAsset(A, C); s.commit();
    const c = wp.asset(C)!.geometry!;
    eq(c.columns("edge").map((x) => `${x.name}:${x.type}`).join(" "), "smooth:bool id:i32");
    eq(str(c.column("edge", "smooth")), "1,1,1"); eq(str(c.has("edge", "id")), "1,0,1");
    const f1 = await encode(freeze(wp, { writtenBy: "t" }));
    const h = parseHeader(f1.get(geoPath(A))!, f1.get(geoPath(A))!.length);
    eq(h.arrays.get("edge.smooth")!.dtype, "BOOL"); eq(h.arrays.get("edge.id")!.dtype, "I32");
    const wp2 = open(f1, [], OPTS());
    eq(wp2.asset(A)!.geometry!.columns("edge").find((c) => c.name === "smooth")!.type, "bool");   // 文件里的列按名字排，id 在前
    assert(sameBytes(f1, await encode(freeze(wp2, { writtenBy: "t" }))), "存→开→存逐字节一样");
    s = wp.begin({ name: "宽" });
    throws(() => s.addGeometryKind(B, "face", 1, [{ info: { name: "flag", type: "bool", width: 2 }, data: Uint8Array.from([0, 1]) }]), /width/);
    throws(() => s.addGeometryKind(B, "face", 1, [{ info: { name: "flag", type: "bool" }, data: Int32Array.from([0]) as unknown as Uint8Array }]), /Uint8Array/);
    s.cancel();
  });

  it("第 3 条：bool 的一格给 2 = 拒，说出是哪一列；什么都没改", () => {
    const wp = sample(), s = wp.begin({ name: "坏" });
    throws(() => s.setCells(A, "edge", "smooth", [1], [2]), /smooth/);
    s.cancel();
    eq(str(wp.asset(A)!.geometry!.column("edge", "smooth")), "0,1,0");
    const s2 = wp.begin({ name: "坏二" });
    throws(() => s2.addGeometryKind(B, "face", 2, [{ info: { name: "flag", type: "bool" }, data: Uint8Array.from([0, 3]) }]), /flag|0 or 1/);
    s2.cancel();
  });

  it("第 4 条：「有没有」在文件里是 BOOL；手改成 U8 = 那一份几何读不懂、点名，别的照常", async () => {
    const files = await encode(freeze(sample(), { writtenBy: "t" }));
    const h = parseHeader(files.get(geoPath(A))!, files.get(geoPath(A))!.length);
    eq(h.arrays.get("edge.id.has")!.dtype, "BOOL");
    const bad = editGeo(files, A, (m) => { const t = m.get("edge.id.has") as Tensor; m.set("edge.id.has", { dtype: "U8", shape: t.shape, data: t.data }); });
    const r = inspect(bad, OPTS());
    eq(r.droppable.map((p) => p.at).join(" "), `workpiece/definitions/${A}/`);
    assert(/edge\.id\.has/.test(r.droppable[0].reason) && /U8/.test(r.droppable[0].reason) && /BOOL/.test(r.droppable[0].reason), r.droppable[0].reason);
    const wp = open(bad, r.droppable.map((p) => p.at), OPTS());
    assert(!wp.asset(A) && !!wp.asset(B), "只丢那一份");
  });

  it("第 5 条：表外的 dtype（F32、I64）= 那一份几何读不懂，原因里有列名和 dtype；别的 asset 照常", async () => {
    const files = await encode(freeze(sample(), { writtenBy: "t" }));
    for (const [dt, raw] of [["F32", new Uint8Array(12)], ["I64", new Uint8Array(24)]] as const) {
      const bad = editGeo(files, A, (m) => m.set("edge.weight", { dtype: dt, shape: [3], raw }));
      const r = inspect(bad, OPTS());
      eq(r.droppable.map((p) => p.at).join(" "), `workpiece/definitions/${A}/`);
      assert(/edge\.weight/.test(r.droppable[0].reason) && r.droppable[0].reason.includes(dt), r.droppable[0].reason);
      assert(!!open(bad, [`workpiece/definitions/${A}/`], OPTS()).asset(B), "别的 asset 照常");
    }
  });
});
