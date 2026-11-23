// test/workpiece-knife5.test.ts —— 第五刀（数据收口）：施工单 ai-docs/20261121-knife5-data-closeout-workorder.md 第六节，每条写成去攻的测试。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，第五刀）。只用工件的公开面（lib/workpiece/index.ts）和 safetensors 的读写。
import { describe, it, eq, assert } from "./runner.mjs";
import { readSafetensors, writeSafetensors, parseHeader, type Tensor, type RawTensor } from "../lib/binary-layout/index.ts";
import { encode, follow, freeze, inspect, open, type Changes, type Guid, type Listener, type Workpiece } from "../lib/workpiece/index.ts";
import { walk } from "../src/workpiece-view/previous-walk.ts";   // 大刀第十刀：上一代的走法（显示用的那份）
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
const OPTS = (more: { logBytes?: number } = {}) => ({ ...more, sources: { mintEtag: () => `e${++k}`, now: () => "2026-11-21T00:00:00Z" }, devChecks: true });
const blank = (more: { logBytes?: number } = {}): Workpiece => open(new Map([["manifest.json", enc.encode(MANIFEST)]]), [], OPTS(more));
/** 一列的前 n 个数（读出来的数组按容量开，比行数长）。 */
const str = (xs: ArrayLike<number> | null, n = 3): string => (xs ? Array.from(xs).slice(0, n).join(",") : "null");
const geoPath = (g: Guid): string => `workpiece/definitions/${g}/geometry.safetensors`;
const sameBytes = (a: ReadonlyMap<string, Uint8Array>, b: ReadonlyMap<string, Uint8Array>): boolean =>
  a.size === b.size && [...a].every(([n, v]) => { const w = b.get(n); return !!w && w.length === v.length && w.every((x, i) => x === v[i]); });

/** 一个定义 A：edge 三行，一列 bool（smooth）、一列可选的 i32（id，带「有没有」）；一个定义 B 是空的。 */
function sample(more: { logBytes?: number } = {}): Workpiece {
  const wp = blank(more), s = wp.begin({ name: "建" });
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

/** 跟 A 的 id 列之和：收到清单只标旧，补的时候才重算；从头算的笨办法另算一份。标漏了 = 跟出来的和从头算的不一样。 */
function idSum(wp: Workpiece): Listener<number> {
  const calc = (): number => { const g = wp.asset(A)?.geometry; if (!g || !g.kinds().includes("edge")) return -1; const v = g.column("edge", "id"), h = g.has("edge", "id"); let t = 0; for (let r = 0; r < g.rows("edge"); r++) if (g.alive("edge", r) && (!h || h[r])) t += v[r]; return t; };
  let stale = true, have = 0;
  return {
    mark(c: Changes) { if (c.changed.has(A) || c.added.includes(A) || c.removed.includes(A)) stale = true; },
    sync() { if (stale) { have = calc(); stale = false; } },
    state: () => have,
    rebuilt: calc,
    reset() { have = calc(); stale = false; },   // 弥补刀第一段第 6 条
  };
}
/** 一个小随机数（种子定死）。 */
const rng = (seed: number) => () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 2 ** 32);

describe("第五刀第二段：变动的日志", () => {
  it("第 6 条：号——打开 0；落定、取消、撤销、重做各加一（弥补刀第一段第 3 条：退回不加、不进那一串）；问当前号 = 空；交回的就是当时发的那份", () => {
    const wp = sample(), at = wp.changeSeq;
    eq(blank().changeSeq, 0, "打开时 0");
    eq(at, 1, "sample 落定过一次");
    eq(wp.changesSince(at)!.length, 0);
    const got: Changes[] = [];
    let s = wp.begin({ name: "一" }); s.setCells(A, "edge", "id", [0], [1]); got.push(s.commit());
    s = wp.begin({ name: "二" }); s.setCells(A, "edge", "id", [0], [2]); got.push(s.cancel());
    s = wp.begin({ name: "三" }); s.setCells(A, "edge", "id", [0], [3]); const rw = s.rewind(); got.push(s.commit());
    eq(rw.why, "rewind", "退回照旧交回它那份清单");
    got.push(wp.undo()!); got.push(wp.redo()!);
    eq(wp.changeSeq, at + 5);
    const cs = wp.changesSince(at)!;
    eq(cs.length, 5);
    cs.forEach((c, i) => assert(c === got[i], `第 ${i} 份是当时交回的那个对象`));
    assert(!cs.includes(rw), "退回那份不在那一串里");
    eq(wp.changesSince(wp.changeSeq)!.length, 0);
    eq(wp.changesSince(at + 3)!.length, 2);
    eq(wp.changesSince(wp.changeSeq + 1), null, "比现在还新 = null");
    eq(wp.changesSince(-1), null); eq(wp.changesSince(1.5), null);
    assert(wp.undo() !== null && wp.changeSeq === at + 6, "撤成了加一");
    const e = blank(); eq(e.undo(), null); eq(e.changeSeq, 0, "没东西可撤 = 没发清单、不加");
  });

  it("第 7 条（弥补刀第一段第 4 条改口径：按字节的预算留，不按 32 份）：缺省预算下四十步都问得到；预算设小，留的不够答 null、留着的是最近那一段", () => {
    const wp = sample();
    for (let i = 0; i < 40; i++) { const s = wp.begin({ name: `步${i}` }); s.setCells(A, "edge", "id", [0], [i]); s.commit(); }
    eq(wp.changeSeq, 41);
    eq(wp.changesSince(0)!.length, 41, "4 兆的预算装得下");
    const small = sample({ logBytes: 2000 });
    for (let i = 0; i < 40; i++) { const s = small.begin({ name: `步${i}` }); s.setCells(A, "edge", "id", [0], [i]); s.commit(); }
    eq(small.changesSince(0), null);
    let k = 0; while (small.changesSince(small.changeSeq - k - 1) !== null) k++;
    assert(k >= 1 && k < 41, `留了最近 ${k} 份`);
  });

  it("第 8 条：开着的一步——没开 0 / null；三个动作 = 3；同一个号两次是同一个对象；退回之后变了；落定之后 0", () => {
    const wp = sample();
    eq(wp.openSeq, 0); eq(wp.openChanges(), null);
    const s = wp.begin({ name: "开" });
    eq(wp.openSeq, 0, "开了还没动");
    s.setCells(A, "edge", "id", [0], [5]); s.setCells(A, "edge", "smooth", [1], [0]); s.setProperty(B, "name", "丙");
    eq(wp.openSeq, 3);
    const o1 = wp.openChanges(), o2 = wp.openChanges();
    assert(o1 !== null && o1 === o2, "同一个号只收一次");
    assert(o1!.changed.has(A) && o1!.changed.has(B), "收到的是开着的这一段");
    throws(() => s.setCells(A, "edge", "smooth", [1], [2]), /smooth/);
    eq(wp.openSeq, 3, "抛了的动作不算");
    s.rewind();
    assert(wp.openSeq !== 3, "退回之后变了");
    const o3 = wp.openChanges();
    assert(o3 !== o1, "换了号就重收");
    s.commit();
    eq(wp.openSeq, 0); eq(wp.openChanges(), null);
    const s2 = wp.begin({ name: "取消" }); s2.setCells(A, "edge", "id", [0], [6]); s2.cancel();
    eq(wp.openSeq, 0, "取消之后 0");
  });

  it("第 9 条：随机 100 步，三个跟着的隔 1 / 5 / 40 步来拉一次，每次 check 都过（隔 40 的拿到 null 从头算）", () => {
    const wp = sample({ logBytes: 4000 }), r = rng(9), fs3 = [1, 5, 40].map((every) => ({ every, f: follow(wp, idSum(wp), (a, b) => a === b) }));   // 弥补刀：预算设小，隔 40 的才会跟丢
    let lost = false;
    for (let i = 1; i <= 100; i++) {
      const x = r();
      if (x < 0.15) wp.undo();
      else if (x < 0.25) wp.redo();
      else {
        const s = wp.begin({ name: `随${i}` }), n = 1 + Math.floor(r() * 3);
        for (let j = 0; j < n; j++) s.setCells(A, "edge", "id", [Math.floor(r() * 3)], [Math.floor(r() * 100)]);
        if (r() < 0.3) for (const { f } of fs3) f.check();   // 一步开着时来拉
        const y = r();
        if (y < 0.15) s.cancel(); else { if (y < 0.3) s.rewind(); s.commit(); }
      }
      for (const { every, f } of fs3) if (i % every === 0) f.check();
      if (wp.changesSince(wp.changeSeq - 33) === null) lost = true;
    }
    for (const { f } of fs3) f.check();
    assert(lost && wp.changeSeq > 40, `走够了：${wp.changeSeq} 份`);
  });

  it("第 10 条：onChanges 不在工件公开的面上（类型和运行时都没有）", () => {
    const wp = sample();
    // @ts-expect-error 第五刀第二段：公开的面上没有 onChanges
    void wp.onChanges;
    assert(!("onChanges" in wp), "运行时也没有");
    eq(typeof (wp as unknown as Record<string, unknown>).changesSince, "function");
  });
});

describe("第五刀第三段：读法只留一份", () => {
  it("第 11 条：源码守卫——读法只留一份（大刀第十刀改：新的线上只在 lib/expansion/placement.ts；上一代的走法用 lib/workpiece 出口那一份）", () => {
    const bad: string[] = [];
    const PAT = [/[!=]==\s*"(position|rotation|scale)"/, /\bvec3\b/, /Number\.isFinite/, /typeof [^;]*\b(angle|axis)\b/, /Object\.(keys|entries)\([^)]*\)[^;]*(position|rotation|scale)/];
    for (const f of fs.readdirSync("lib/expansion").filter((x) => x.endsWith(".ts") && x !== "placement.ts")) {
      (fs.readFileSync(`lib/expansion/${f}`, "utf8") as string).split("\n").forEach((l, i) => { if (/^\s*(\/\/|\*|\/\*\*)/.test(l)) return; for (const p of PAT) if (p.test(l)) bad.push(`lib/expansion/${f}:${i + 1}: ${l.trim().slice(0, 120)}`); });
    }
    const prev = fs.readFileSync("src/workpiece-view/previous-walk.ts", "utf8") as string;
    prev.split("\n").forEach((l, i) => { if (/^\s*(\/\/|\*|\/\*\*)/.test(l)) return; for (const p of PAT) if (p.test(l)) bad.push(`src/workpiece-view/previous-walk.ts:${i + 1}: ${l.trim().slice(0, 120)}`); });
    eq(bad.join("\n"), "");
    assert(/export function parseTransform\(/.test(fs.readFileSync("lib/expansion/placement.ts", "utf8") as string), "新的线的那一份在 placement.ts");
    assert(/import \{ parseTransform \} from "\.\.\/\.\.\/lib\/workpiece\/index\.ts"/.test(prev), "上一代的走法用的是 lib/workpiece 出口的那一份");
  });

  it("第 12 条：部件盖了一个认不出的 display = 算盖了：不藏、层跟上一级（不回落到 asset 自己写的）", () => {
    const L0 = "00000000-0000-4000-a500-0000000000a0", L1 = "00000000-0000-4000-a500-0000000000a1", D = "00000000-0000-4000-a500-0000000000d0";
    const P = (i: number): Guid => `00000000-0000-4000-a500-0000000001${i.toString(16).padStart(2, "0")}`;
    const wp = blank(), s = wp.begin({ name: "建" });
    s.addAsset("layers", L0, { name: "上一级的层" });
    s.addAsset("layers", L1, { name: "它自己的层" });
    s.addAsset("definitions", A, { name: "根", scene: {}, display: { layer: { ref: L0 } } });
    s.addAsset("definitions", D, { name: "件", display: { hidden: true, layer: { ref: L1 } } });
    s.addPart(A, { guid: P(1), of: D, override: { display: 5 } });
    s.addPart(A, { guid: P(2), of: D, override: { display: { hidden: "yes" } } });
    s.addPart(A, { guid: P(3), of: D });
    s.commit();
    const seen: string[] = [];
    walk(wp, A, (o) => { seen.push(`${o.depth}:${o.hidden}:${o.layer}`); return "descend"; });
    eq(seen.join(" "), `0:false:${L0} 1:false:${L0} 1:false:${L0} 1:true:${L1}`, "盖了认不出 = 默认（不藏、层跟上一级）；没盖 = asset 自己的");
  });
});
