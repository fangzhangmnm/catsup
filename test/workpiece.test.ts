// test/workpiece.test.ts —— 刀一之二（工件收干净，连同 embedded workpieces）：施工单 ai-docs/20261120-workpiece-knife1b-workorder.md 第六节七条，每条写成故意去攻的测试。
// created 2026-11-19 by Claude Opus 5.5（Catsup小弟，刀一）· 第二刀 2026-11-20（Claude Opus 5.5）：GUID 换成标准写法、读不抄那两句拿掉、开着撤销库的检查· 刀一之二 2026-11-20 整份重写（Claude Opus 5.5）：依据 = 定义第五稿；只用签名（接口文档第八节）里的面，不伸手进工件里面。
// 例子文件和九份坏文件照抄施工单第五节（椅子那个 JSON 的怪写法原样，第二、三行开头是 TAB）。
import { describe, it, eq as eq0, assert } from "./runner.mjs";
const eq = (a: unknown, b: unknown, m?: string): void => eq0(JSON.stringify(a), JSON.stringify(b), m);
const fs = (await import("node:fs" as string)) as { readFileSync(p: string, e: string): string; readdirSync(p: string): string[] };
const { readFileSync, readdirSync } = fs;
import { writeSafetensors, readSafetensors, type Tensor } from "../lib/binary-layout/index.ts";
import { LockedError, RuleRefusedError, Workpiece, encode, freeze, inspect, open, type EmbeddedKind, type Step } from "../lib/workpiece/index.ts";
import { PaintingWorkpiece, type PaintingData } from "../src/paint/kernel/src/backend/workpiece/painting-workpiece.ts";
import { Selection } from "../src/paint/kernel/src/backend/selection.ts";

const enc = new TextEncoder(), dec = new TextDecoder();
const W = "workpiece/";

// ───────────── 测试用的嵌着的工件：.ora 的画（真的画画内核；编码 = 确定的 JSON，不是真的 ora，只够这一刀的攻法） ─────────────
const folds = { n: 0 };
function encodePainting(d: PaintingData): Uint8Array {
  const walk = (ns: PaintingData["nodes"]): unknown[] => ns.map((n) => ("children" in n
    ? { ...n, children: walk(n.children) }
    : { ...n, pixels: n.pixels ? { rect: n.pixels.rect, bytes: Array.from(n.pixels.bytes) } : null }));
  return enc.encode(JSON.stringify({ width: d.width, height: d.height, activeId: d.activeId ?? null, referenceLayerId: d.referenceLayerId ?? null, nodes: walk(d.nodes) }));
}
function decodePainting(b: Uint8Array): PaintingData {
  const d = JSON.parse(dec.decode(b));
  const walk = (ns: any[]): any[] => ns.map((n) => ("children" in n ? { ...n, children: walk(n.children) } : { ...n, pixels: n.pixels ? { rect: n.pixels.rect, bytes: Uint8ClampedArray.from(n.pixels.bytes) } : null }));
  return { ...d, nodes: walk(d.nodes) };
}
const ORA: EmbeddedKind = {
  format: "ora",
  async unfold(bytes, undo) {
    const d = decodePainting(bytes);
    const p = new PaintingWorkpiece({ undo, tree: { width: d.width, height: d.height }, onTokenLeak: () => {} });
    p.load(d);
    return p;
  },
  fold(inner) { folds.n++; const b = encodePainting((inner as PaintingWorkpiece).exportData()); return Promise.resolve(b); },
  close() {},
  viewOnly(inner, step) { return step.entries.every((e) => e.c === (inner as PaintingWorkpiece).selection); },
};
const EMPTY_ORA = (() => encodePainting(new PaintingWorkpiece({ tree: { width: 8, height: 8 }, onTokenLeak: () => {} }).exportData()))();

// ───────────── 例子（施工单第五节，照抄） ─────────────
const EXAMPLE_JSON: Record<string, string> = {
  "manifest.json": "{\"contract\":7,\"written_by\":\"hand\",\"conventions\":{\"up\":\"+Z\",\"length\":\"m\",\"angle\":\"deg\",\"color\":\"sRGB\"}}",
  "workpiece/definitions/00000000-0000-4000-8000-000000000001/properties.json": "{\n  \"_etag\": \"h1\",\n  \"_timestamp\": \"2026-11-19T21:30:05Z\",\n  \"name\": \"房子\",\n  \"scene\": {},\n  \"parts\": [\n    { \"guid\": \"00000000-0000-4000-9000-000000000001\", \"of\": { \"ref\": \"00000000-0000-4000-8000-000000000002\" }, \"override\": { \"transform\": { \"position\": [1.2, 0, 0] } } },\n    { \"guid\": \"00000000-0000-4000-9000-000000000002\", \"of\": { \"ref\": \"00000000-0000-4000-8000-000000000002\" }, \"override\": { \"transform\": { \"position\": [-1.2, 0, 0] } } },\n    { \"guid\": \"00000000-0000-4000-9000-000000000003\", \"of\": { \"ref\": \"00000000-0000-4000-8000-0000000000ff\" } }\n  ]\n}",
  "workpiece/definitions/00000000-0000-4000-8000-000000000002/properties.json": "{\"_etag\":\"c1\",\"_timestamp\":\"2026-11-12T08:00:00Z\",\n\t\"价格\":{\"元\":1.990e2},   \"name\":\"椅子\",\n\t\"material_slots\":[{\"code\":0,\"material\":{\"ref\":\"00000000-0000-4000-8000-000000000003\"}}]}",
  "workpiece/materials/00000000-0000-4000-8000-000000000003/material.json": "{ \"_etag\": \"w1\", \"_timestamp\": \"2026-11-12T08:00:00Z\", \"name\": \"木头\", \"color\": [0.6, 0.4, 0.2], \"color_texture\": { \"ref\": \"00000000-0000-4000-8000-000000000004\" } }",
  "workpiece/textures/00000000-0000-4000-8000-000000000004/texture.json": "{ \"_etag\": \"g1\", \"_timestamp\": \"2026-11-12T08:00:00Z\", \"name\": \"木纹\", \"uv\": \"corner.uv\" }",
  "workpiece/textures/00000000-0000-4000-8000-000000000005/texture.json": "{ \"_etag\": \"pa1\", \"_timestamp\": \"2026-11-12T08:00:00Z\", \"name\": \"椅面的画\" }",
  "workpiece/textures/00000000-0000-4000-8000-000000000006/texture.json": "{ \"_etag\": \"pb1\", \"_timestamp\": \"2026-11-12T08:00:00Z\", \"name\": \"椅背的画\" }",
};
const f64 = (shape: number[], xs: number[]): Tensor => ({ dtype: "F64", shape, data: Float64Array.from(xs) });
const i32 = (shape: number[], xs: number[]): Tensor => ({ dtype: "I32", shape, data: Int32Array.from(xs) });
function chairGeometry(cornerPoint = [0, 1, 2, 3]): Uint8Array {
  return writeSafetensors(new Map<string, Tensor>([
    ["point.position", f64([4, 3], [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0])],
    ["corner.point", i32([4], cornerPoint)],
    ["corner.uv", f64([4, 2], [0, 0, 1, 0, 1, 1, 0, 1])],
    ["face.corner_end", i32([1], [4])],
    ["face.material_slot", i32([1], [0])],
    ["face.material_slot.has", { dtype: "BOOL", shape: [1], data: Uint8Array.from([1]) }],
  ]), { kind: "freeform", "corner.point": JSON.stringify({ index_of: "point" }) });
}
function example(): Map<string, Uint8Array> {
  const m = new Map<string, Uint8Array>();
  for (const [k, v] of Object.entries(EXAMPLE_JSON)) m.set(k, enc.encode(v));
  m.set(W + "definitions/00000000-0000-4000-8000-000000000002/geometry.safetensors", chairGeometry());
  m.set(W + "textures/00000000-0000-4000-8000-000000000004/image.png", Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x01, 0x02, 0x03, 0x04, 0x05]));
  m.set(W + "textures/00000000-0000-4000-8000-000000000005/image.ora", EMPTY_ORA.slice());
  m.set(W + "textures/00000000-0000-4000-8000-000000000006/image.ora", EMPTY_ORA.slice());
  return m;
}
const CHAIR_JSON = W + "definitions/00000000-0000-4000-8000-000000000002/properties.json";

// 时钟和随机数：测试交进去的假的
function sources() { let n = 0, t = 0; return { mintEtag: () => `e${++n}`, now: () => `2026-11-20T00:00:${String(++t).padStart(2, "0")}Z` }; }
const openEx = (files = example(), drop: string[] = [], o: { cap?: number; quotaBytes?: number } = {}): Workpiece => open(files, drop, { sources: sources(), embedded: [ORA], devChecks: true, ...o });
async function save(wp: Workpiece): Promise<Map<string, Uint8Array>> { return new Map(await encode(freeze(wp))); }
const same = (a: Uint8Array | undefined, b: Uint8Array | undefined): boolean => !!a && !!b && a.length === b.length && a.every((x, i) => x === b[i]);
function sameFiles(a: ReadonlyMap<string, Uint8Array>, b: ReadonlyMap<string, Uint8Array>): string | null {
  const ka = [...a.keys()].join("|"), kb = [...b.keys()].join("|");
  if (ka !== kb) return `files differ: ${ka} vs ${kb}`;
  for (const [k, v] of a) if (!same(v, b.get(k))) return `bytes differ at ${k}`;
  return null;
}
function edit(wp: Workpiece, name: string, fn: (s: Step) => void): void { const s = wp.begin({ name }); try { fn(s); s.commit(); } catch (e) { try { s.cancel(); } catch { /* 已经结束 */ } throw e; } }
async function unfolded(wp: Workpiece, ...gs: string[]): Promise<void> {
  wp.need(gs);
  for (let i = 0; i < 200 && gs.some((g) => wp.embeddedState(g) !== "unfolded"); i++) await new Promise((r) => setTimeout(r, 0));
  for (const g of gs) eq(wp.embeddedState(g), "unfolded", `${g} unfolded`);
}
const layers = (wp: Workpiece, g: string): number => { const s = wp.begin({ name: "look" }); const n = (s.inner(g) as PaintingWorkpiece).exportData().nodes.length; s.cancel(); return n; };
const addLayer = (s: Step, g: string): void => { (s.inner(g) as PaintingWorkpiece).layerTree!.addLayer("x"); };
const throws = (fn: () => unknown, re?: RegExp | (new (...a: any[]) => Error), msg = ""): void => {
  let err: unknown = null;
  try { fn(); } catch (e) { err = e; }
  assert(err, `expected a throw ${msg}`);
  if (re instanceof RegExp) assert(re.test(String((err as Error).message)), `${msg}: ${(err as Error).message}`);
  else if (re) assert(err instanceof re, `${msg}: wrong error ${(err as Error).name}: ${(err as Error).message}`);
};

describe("刀一之二 工件", () => {
  it("1 凭证：没有一步，十一个动作都报错、什么都没改；读出来的 property 改不动；工件上没有绕过一步去写的公开的东西", async () => {
    const wp = openEx();
    const before = await save(wp);
    const s = wp.begin({ name: "done" });
    s.cancel();
    const calls: [string, () => unknown][] = [
      ["addAsset", () => s.addAsset("materials", "00000000-0000-4000-8000-0000000000aa")],
      ["removeAsset", () => s.removeAsset("00000000-0000-4000-8000-000000000003")],
      ["setProperty", () => s.setProperty("00000000-0000-4000-8000-000000000003", "name", "x")],
      ["addColumn", () => s.addColumn("00000000-0000-4000-8000-000000000002", "point", { name: "w", type: "f64" })],
      ["removeColumn", () => s.removeColumn("00000000-0000-4000-8000-000000000002", "corner", "uv")],
      ["setNote", () => s.setNote("00000000-0000-4000-8000-000000000002", "geometry", { kind: "x" })],
      ["addRows", () => s.addRows("00000000-0000-4000-8000-000000000002", "point", 1)],
      ["removeRows", () => s.removeRows("00000000-0000-4000-8000-000000000002", "face", [0])],
      ["setCells", () => s.setCells("00000000-0000-4000-8000-000000000002", "point", "position", [0], [9, 9, 9])],
      ["touchCells", () => s.touchCells("00000000-0000-4000-8000-000000000002", "point", "position", [0])],
      ["setBlob", () => s.setBlob("00000000-0000-4000-8000-000000000004", null)],
      ["inner", () => s.inner("00000000-0000-4000-8000-000000000005")],
    ];
    for (const [n, f] of calls) throws(f, /step is over/, n);
    eq(sameFiles(await save(wp), before), null, "nothing changed");
    // 公开的面就是签名那几样
    const pub = Object.getOwnPropertyNames(Workpiece.prototype).filter((k) => k !== "constructor").sort();
    eq(pub.join(","), "asset,assets,begin,changeSeq,changesSince,embeddedState,history,historySeq,isDirty,locked,need,openChanges,openSeq,parts,peekUndo,redo,refs,setLocked,undo,workbench,workbenchNames", "Workpiece surface（弥补刀第一段：加了 peekUndo）");
    throws(() => new Workpiece({}), /only comes from open/);
    const price = wp.asset("00000000-0000-4000-8000-000000000002")!.property("价格") as { 元: number };
    throws(() => { (price as { 元: number }).元 = 1; }, TypeError, "frozen property");
    // 第二刀 2.5 第 1 条：「读出来是复制的」那两句拿掉（读出来是真的那一条、类型上只读）
    // 锁着：动作拒，什么都没改
    wp.setLocked(true);
    throws(() => edit(wp, "locked", (t) => t.setProperty("00000000-0000-4000-8000-000000000003", "name", "x")), LockedError, "locked");
    wp.setLocked(false);
    eq(sameFiles(await save(wp), before), null, "nothing changed after the locked try");
  });

  it("2 戳：只换碰到的那一个；撤销一起回去，重做回到铸的那一对；history 带着铸的戳和时刻", () => {
    const wp = openEx();
    edit(wp, "rename", (s) => s.setProperty("00000000-0000-4000-8000-000000000003", "name", "橡木"));
    const w = wp.asset("00000000-0000-4000-8000-000000000003")!;
    eq([w.etag, w.timestamp], ["e1", "2026-11-20T00:00:01Z"]);
    for (const [g, e] of [["00000000-0000-4000-8000-000000000002", "c1"], ["00000000-0000-4000-8000-000000000001", "h1"], ["00000000-0000-4000-8000-000000000004", "g1"], ["00000000-0000-4000-8000-000000000005", "pa1"]]) eq(wp.asset(g)!.etag, e, `${g} untouched`);
    const h = wp.history.at(-1)!;
    eq([h.commands[0].name, h.etag, h.at], ["rename", "e1", "2026-11-20T00:00:01Z"]);
    wp.undo();
    eq([wp.asset("00000000-0000-4000-8000-000000000003")!.etag, wp.asset("00000000-0000-4000-8000-000000000003")!.timestamp, wp.asset("00000000-0000-4000-8000-000000000003")!.property("name")], ["w1", "2026-11-12T08:00:00Z", "木头"]);
    wp.redo();
    eq([wp.asset("00000000-0000-4000-8000-000000000003")!.etag, wp.asset("00000000-0000-4000-8000-000000000003")!.timestamp, wp.asset("00000000-0000-4000-8000-000000000003")!.property("name")], ["e1", "2026-11-20T00:00:01Z", "橡木"]);
    // 一步碰两个：两个都是这一步铸的那一对
    edit(wp, "two", (s) => { s.setProperty("00000000-0000-4000-8000-000000000003", "k", 1); s.setProperty("00000000-0000-4000-8000-000000000004", "k", 1); });
    eq([wp.asset("00000000-0000-4000-8000-000000000003")!.etag, wp.asset("00000000-0000-4000-8000-000000000004")!.etag, wp.asset("00000000-0000-4000-8000-000000000002")!.etag], ["e2", "e2", "c1"]);
    // 改了又改回原样 = 没碰
    edit(wp, "noop", (s) => { s.setProperty("00000000-0000-4000-8000-000000000003", "k", 2); s.setProperty("00000000-0000-4000-8000-000000000003", "k", 1); });
    eq(wp.asset("00000000-0000-4000-8000-000000000003")!.etag, "e2", "a change undone inside the step is no change");
  });

  it("3 三处耦合：只改椅子的 attribute 也换戳；删椅子四个管内容的都没了、撤销全回来；四个管内容的文件互不 import、也不 import 元", async () => {
    const wp = openEx();
    const first = await save(wp);
    edit(wp, "move a point", (s) => s.setCells("00000000-0000-4000-8000-000000000002", "point", "position", [1], [2, 0, 0]));
    eq(wp.asset("00000000-0000-4000-8000-000000000002")!.etag, "e1", "attribute change stamps");
    edit(wp, "touch", (s) => { const v = s.touchCells("00000000-0000-4000-8000-000000000002", "point", "position", [2]); v.data[2 * 3] = 5; });
    eq(wp.asset("00000000-0000-4000-8000-000000000002")!.etag, "e2", "touchCells stamps");
    wp.undo(); wp.undo();
    eq(sameFiles(await save(wp), first), null, "undo restores the attribute");
    edit(wp, "delete chair", (s) => s.removeAsset("00000000-0000-4000-8000-000000000002"));
    eq(wp.asset("00000000-0000-4000-8000-000000000002"), undefined);
    const gone = await save(wp);
    assert(![...gone.keys()].some((k) => k.includes("/00000000-0000-4000-8000-000000000002/")), "no 00000000-0000-4000-8000-000000000002 files");
    edit(wp, "delete a painting", (s) => { s.removeAsset("00000000-0000-4000-8000-000000000005"); s.removeAsset("00000000-0000-4000-8000-000000000004"); });
    eq([wp.asset("00000000-0000-4000-8000-000000000005"), wp.embeddedState("00000000-0000-4000-8000-000000000005"), wp.asset("00000000-0000-4000-8000-000000000004")], [undefined, undefined, undefined]);
    wp.undo(); wp.undo();
    eq(sameFiles(await save(wp), first), null, "undo brings every component back");
    // 守卫
    const content = ["properties.ts", "attributes.ts", "blobs.ts", "embedded.ts"];
    for (const f of content) {
      const imports = [...readFileSync(`lib/workpiece/${f}`, "utf8").matchAll(/from\s+"\.\/([^"]+)"/g)].map((m) => m[1]);
      for (const i of imports) assert(!content.includes(i) && i !== "meta.ts" && i !== "workpiece.ts", `${f} imports ${i}`);
    }
  });

  it("4 存盘：同一份内存写两次一样；例子来回除了椅子 JSON 逐字节一样；改-存-撤销-存 = 第一次；先钉再编抓住钉的那一刻", async () => {
    for (const f of readdirSync("lib/workpiece")) {
      const src = readFileSync(`lib/workpiece/${f}`, "utf8").replace(/\/\/.*$/gm, "");
      assert(!/\bDate\b|\bperformance\b|Math\.random/.test(src), `${f} uses the clock or randomness`);
    }
    const files = example();
    assert(inspect(files, { sources: sources() }).ambiguous.length === 0 && inspect(files, { sources: sources() }).droppable.length === 0, "the example (00000000-0000-4000-8000-000000000001 → 00000000-0000-4000-8000-0000000000ff) opens with no problems");
    const wp = openEx(files);
    const a = await save(wp), b = await save(wp);
    eq(sameFiles(a, b), null, "same memory twice = same bytes");
    for (const [k, v] of files) if (k !== CHAIR_JSON && !(k.endsWith(".json") && EXAMPLE_JSON[k] !== undefined && EXAMPLE_JSON[k].split("\n").some((l) => l.length > 120))) assert(same(v, a.get(k)), `byte-identical: ${k}`);   // 第二刀：GUID 换长了，手写的行放不进 160 的那几份写法跟着变（值不变；第二刀测试 2 管来回）
    eq([...a.keys()].sort().join("|"), [...files.keys()].sort().join("|"), "same file list");
    const chair = dec.decode(a.get(CHAIR_JSON)!);
    assert(chair !== EXAMPLE_JSON[CHAIR_JSON], "00000000-0000-4000-8000-000000000002 JSON is rewritten in the fixed format");
    eq(Object.keys(JSON.parse(chair)), ["_etag", "_timestamp", "价格", "name", "material_slots"], "order kept");
    eq(JSON.parse(chair).价格.元, 199);
    eq(sameFiles(await save(openEx(a)), a), null, "read and write again: byte-identical");
    // 改、存、撤销、存
    edit(wp, "rename", (s) => s.setProperty("00000000-0000-4000-8000-000000000002", "name", "凳子"));
    assert(sameFiles(await save(wp), a) !== null, "the change shows");
    wp.undo();
    eq(sameFiles(await save(wp), a), null, "undo then save = first save");
    edit(wp, "drop grain", (s) => s.removeAsset("00000000-0000-4000-8000-000000000004"));
    assert(!(await save(wp)).has(W + "textures/00000000-0000-4000-8000-000000000004/image.png"));
    wp.undo();
    eq(sameFiles(await save(wp), a), null, "delete 00000000-0000-4000-8000-000000000004, undo = first save");
    // 先钉再编
    await unfolded(wp, "00000000-0000-4000-8000-000000000005");
    edit(wp, "paint", (s) => addLayer(s, "00000000-0000-4000-8000-000000000005"));
    const fr = freeze(wp);
    edit(wp, "later", (s) => { s.setProperty("00000000-0000-4000-8000-000000000003", "name", "后来"); addLayer(s, "00000000-0000-4000-8000-000000000005"); });
    const got = new Map(await encode(fr));
    const wood = JSON.parse(dec.decode(got.get(W + "materials/00000000-0000-4000-8000-000000000003/material.json")!));
    eq(wood.name, "木头", "frozen before the later step");
    eq(decodePainting(got.get(W + "textures/00000000-0000-4000-8000-000000000005/image.ora")!).nodes.length, 2, "painting as it was at freeze (1 + 1 layer)");
    throws(() => { const s = wp.begin({ name: "open" }); try { freeze(wp); } finally { s.cancel(); } }, /step is open/, "no freeze with a step open");
  });

  it("5 打开：九份坏文件照表；坏一丢掉之后 00000000-0000-4000-8000-000000000003 没了、椅子的槽还指着 00000000-0000-4000-8000-000000000003", () => {
    const at = (ps: { at: string }[]) => ps.map((p) => p.at);
    const bad = (fn: (m: Map<string, Uint8Array>) => void) => { const m = example(); fn(m); return m; };
    const wood = W + "materials/00000000-0000-4000-8000-000000000003/material.json";
    const b1 = bad((m) => m.set(wood, enc.encode("{ not json")));
    const b2 = bad((m) => { m.set(W + "definitions/00000000-0000-4000-8000-000000000003/material.json", m.get(wood)!); m.delete(wood); });
    const b3 = bad((m) => m.set(W + "definitions/00000000-0000-4000-8000-000000000002/geometry.safetensors", chairGeometry([0, 1, 2, 9])));
    const b4 = bad((m) => m.set(W + "definitions/00000000-0000-4000-8000-000000000002/notes.txt", enc.encode("hi")));
    const b5 = bad((m) => m.set(W + "gizmos/X/thing.bin", Uint8Array.of(1)));
    const b6 = bad((m) => m.set(W + "textures/00000000-0000-4000-8000-000000000003/texture.json", enc.encode("{}")));
    const b7 = bad((m) => m.set("manifest.json", enc.encode(EXAMPLE_JSON["manifest.json"].replace('"contract":7', '"contract":8'))));
    const b8 = bad((m) => m.delete("manifest.json"));
    const b9 = bad((m) => { m.set(wood, enc.encode("{ not json")); m.set(W + "definitions/00000000-0000-4000-8000-000000000002/notes.txt", enc.encode("hi")); });
    const droppable: [Map<string, Uint8Array>, string[]][] = [
      [b1, [W + "materials/00000000-0000-4000-8000-000000000003/"]], [b2, [W + "definitions/00000000-0000-4000-8000-000000000003/"]], [b3, [W + "definitions/00000000-0000-4000-8000-000000000002/"]],
      [b4, [W + "definitions/00000000-0000-4000-8000-000000000002/notes.txt"]], [b5, [W + "gizmos/X/thing.bin"]], [b9, [W + "definitions/00000000-0000-4000-8000-000000000002/notes.txt", W + "materials/00000000-0000-4000-8000-000000000003/"]],
    ];
    for (const [m, want] of droppable) {
      const r = inspect(m, { sources: sources() });
      eq(r.ambiguous, [], "not ambiguous");
      eq(at(r.droppable).sort(), want.sort());
      for (const p of r.droppable) assert(p.reason.length > 0, "a reason");
      throws(() => openEx(m), /dropped first/, "open without the drop refuses");
      const wp = openEx(m, at(r.droppable));
      assert(wp.asset("00000000-0000-4000-8000-000000000001"), "opens with the drop");
    }
    for (const m of [b6, b7, b8]) {
      const r = inspect(m, { sources: sources() });
      assert(r.ambiguous.length === 1 && r.ambiguous[0].reason.length > 0, `ambiguous: ${JSON.stringify(r)}`);
      throws(() => openEx(m, at(r.droppable)), /cannot open/);
    }
    eq(inspect(b6, { sources: sources() }).ambiguous[0].at.includes("00000000-0000-4000-8000-000000000003"), true);
    const wp = openEx(b1, [W + "materials/00000000-0000-4000-8000-000000000003/"]);
    eq(wp.asset("00000000-0000-4000-8000-000000000003"), undefined);
    eq(JSON.stringify(wp.asset("00000000-0000-4000-8000-000000000002")!.property("material_slots")), '[{"code":0,"material":{"ref":"00000000-0000-4000-8000-000000000003"}}]', "the slot still points at 00000000-0000-4000-8000-000000000003");
    eq((wp.asset("00000000-0000-4000-8000-000000000001")!.parts as ArrayLike<number>).length, 3, "00000000-0000-4000-8000-000000000001 → 00000000-0000-4000-8000-0000000000ff opens normally");
  });

  it("6 随机 100 步：十个动作 + 在嵌着的工件里改，每样至少一次；撤销、重做、存盘重开都对得上；压紧后 corner.point 对得上", async () => {
    let seed = 20261120;
    const rnd = () => { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 2 ** 32; };
    const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];
    const wp = openEx(example(), [], { cap: 8 });
    await unfolded(wp, "00000000-0000-4000-8000-000000000005", "00000000-0000-4000-8000-000000000006");
    const count = new Map<string, number>();
    const snaps: Map<string, Uint8Array>[] = [await save(wp)];
    const added: string[] = [];
    let colN = 0, extraCols: string[] = [];
    const extraPoints = (): number[] => { const g = wp.asset("00000000-0000-4000-8000-000000000002")!.geometry!; const out: number[] = []; for (let r = 4; r < g.rows("point"); r++) if (g.alive("point", r)) out.push(r); return out; };
    const kinds = ["addAsset", "removeAsset", "setProperty", "addColumn", "removeColumn", "setNote", "addRows", "removeRows", "setCells", "setBlob", "inner"];
    for (let i = 0; i < 100; i++) {
      // 前 11 步每样一次，之后随机
      const k = i < kinds.length ? kinds[i] : pick(kinds);
      const s = wp.begin({ name: k, args: { i } });
      let did = true;
      switch (k) {
        case "addAsset": { const g = `00000000-0000-4000-a000-${String(i).padStart(12, "0")}`; s.addAsset("materials", g, { name: g }); added.push(g); break; }
        case "removeAsset": if (added.length) { const g = added.splice(Math.floor(rnd() * added.length), 1)[0]; s.removeAsset(g); } else did = false; break;
        case "setProperty": s.setProperty(pick(["00000000-0000-4000-8000-000000000003", "00000000-0000-4000-8000-000000000002", "00000000-0000-4000-8000-000000000004", ...added]), pick(["name", "k", "price"]), rnd() < 0.2 ? undefined : Math.floor(rnd() * 100)); break;
        case "addColumn": { const n = `w${colN++}`; s.addColumn("00000000-0000-4000-8000-000000000002", "point", { name: n, type: "f64" }); extraCols.push(n); break; }
        case "removeColumn": if (extraCols.length) { const n = extraCols.splice(Math.floor(rnd() * extraCols.length), 1)[0]; s.removeColumn("00000000-0000-4000-8000-000000000002", "point", n); } else did = false; break;
        case "setNote": s.setNote("00000000-0000-4000-8000-000000000002", "geometry", { kind: "freeform", i: String(i) }); break;
        case "addRows": { const rs = s.addRows("00000000-0000-4000-8000-000000000002", "point", 1 + Math.floor(rnd() * 2)); s.setCells("00000000-0000-4000-8000-000000000002", "point", "position", rs, rs.flatMap(() => [rnd(), rnd(), rnd()])); break; }
        case "removeRows": { const xs = extraPoints(); if (xs.length) s.removeRows("00000000-0000-4000-8000-000000000002", "point", [pick(xs)]); else did = false; break; }
        case "setCells": {
          const r = pick([0, 1, 2, 3, ...extraPoints()]);
          if (rnd() < 0.5) s.setCells("00000000-0000-4000-8000-000000000002", "point", "position", [r], [rnd(), rnd(), rnd()]);
          else { const v = s.touchCells("00000000-0000-4000-8000-000000000002", "point", "position", [r]); v.data[r * 3 + 2] = rnd(); }
          break;
        }
        case "setBlob": s.setBlob("00000000-0000-4000-8000-000000000004", { format: "png", bytes: Uint8Array.of(0x89, i & 255) }); break;
        case "inner": addLayer(s, pick(["00000000-0000-4000-8000-000000000005", "00000000-0000-4000-8000-000000000006"])); if (rnd() < 0.3) addLayer(s, "00000000-0000-4000-8000-000000000005"); break;
      }
      if (!did) { s.cancel(); continue; }
      count.set(k, (count.get(k) ?? 0) + 1);
      if (rnd() < 0.1) { s.cancel(); count.set(k, count.get(k)! - 1); if (k === "addAsset") added.pop(); if (k === "addColumn") extraCols.pop(); continue; }
      const h0 = wp.history.length;
      s.commit();
      if (wp.history.length > h0) snaps.push(await save(wp));
      else eq(sameFiles(await save(wp), snaps.at(-1)!), null, `step ${i} (${k}) changed nothing and left no history entry`);
    }
    for (const k of kinds) assert((count.get(k) ?? 0) > 0, `${k} drawn ${count.get(k) ?? 0} times`);
    const depth = wp.history.length;
    eq(depth, snaps.length - 1, "one history entry per committed step");
    for (let i = snaps.length - 2; i >= 0; i--) { assert(wp.undo(), "undo"); const e = sameFiles(await save(wp), snaps[i]); eq(e, null, `undo to ${i}`); }
    for (let i = 1; i < snaps.length; i++) { assert(wp.redo(), "redo"); const e = sameFiles(await save(wp), snaps[i]); eq(e, null, `redo to ${i}`); }
    const last = snaps.at(-1)!;
    const re = openEx(last);
    eq(sameFiles(await save(re), last), null, "save, reopen, save");
    // 压紧之后：每个 corner 指着的点的位置，和内存里一样
    const mem = wp.asset("00000000-0000-4000-8000-000000000002")!.geometry!, disk = re.asset("00000000-0000-4000-8000-000000000002")!.geometry!;
    const cp = mem.column("corner", "point"), pos = mem.column("point", "position");
    const dcp = disk.column("corner", "point"), dpos = disk.column("point", "position");
    for (let c = 0; c < 4; c++) for (let j = 0; j < 3; j++) eq(dpos[dcp[c] * 3 + j], pos[cp[c] * 3 + j], `corner ${c}`);
    let live = 0; for (let r = 0; r < mem.rows("point"); r++) if (mem.alive("point", r)) live++;
    eq(disk.rows("point"), live, "only live rows written");
    const tensors = readSafetensors(last.get(W + "definitions/00000000-0000-4000-8000-000000000002/geometry.safetensors")!).tensors;
    eq(tensors.get("point.position")!.shape[0], live);
  });

  it("7 嵌着的工件：一步改两份一次撤销；取消不留痕、退回到步开头；锁着不能改；没摊开报错；只改看法不换戳；need list 和上限；折回；存盘只编摊开着的、戳没变不再编", async () => {
    const wp = openEx(example(), [], { cap: 8 });
    const s0 = wp.begin({ name: "not yet" });
    throws(() => s0.inner("00000000-0000-4000-8000-000000000005"), /unfold it first/, "not unfolded");
    s0.cancel();
    await unfolded(wp, "00000000-0000-4000-8000-000000000005", "00000000-0000-4000-8000-000000000006");
    // 一步改两份
    edit(wp, "both", (s) => { addLayer(s, "00000000-0000-4000-8000-000000000005"); addLayer(s, "00000000-0000-4000-8000-000000000006"); });
    eq([wp.asset("00000000-0000-4000-8000-000000000005")!.etag, wp.asset("00000000-0000-4000-8000-000000000006")!.etag, layers(wp, "00000000-0000-4000-8000-000000000005"), layers(wp, "00000000-0000-4000-8000-000000000006")], ["e1", "e1", 2, 2]);
    wp.undo();
    eq([wp.asset("00000000-0000-4000-8000-000000000005")!.etag, wp.asset("00000000-0000-4000-8000-000000000006")!.etag, layers(wp, "00000000-0000-4000-8000-000000000005"), layers(wp, "00000000-0000-4000-8000-000000000006")], ["pa1", "pb1", 1, 1], "one undo reverts both");
    wp.redo();
    eq([wp.asset("00000000-0000-4000-8000-000000000005")!.etag, layers(wp, "00000000-0000-4000-8000-000000000005"), layers(wp, "00000000-0000-4000-8000-000000000006")], ["e1", 2, 2], "redo");
    // 取消：不留痕
    const depth = wp.history.length;
    const sc = wp.begin({ name: "cancel me" }); addLayer(sc, "00000000-0000-4000-8000-000000000005"); sc.setProperty("00000000-0000-4000-8000-000000000003", "name", "x"); sc.cancel();
    eq([layers(wp, "00000000-0000-4000-8000-000000000005"), wp.asset("00000000-0000-4000-8000-000000000005")!.etag, wp.asset("00000000-0000-4000-8000-000000000003")!.property("name"), wp.history.length], [2, "e1", "木头", depth], "cancel leaves no trace");
    // 退回：回到这一步开头，还能接着做
    const sr = wp.begin({ name: "rewind" }); addLayer(sr, "00000000-0000-4000-8000-000000000005"); sr.rewind();
    eq((sr.inner("00000000-0000-4000-8000-000000000005") as PaintingWorkpiece).exportData().nodes.length, 2, "rewind restores the step start");
    addLayer(sr, "00000000-0000-4000-8000-000000000006"); sr.commit();
    eq([layers(wp, "00000000-0000-4000-8000-000000000005"), layers(wp, "00000000-0000-4000-8000-000000000006"), wp.asset("00000000-0000-4000-8000-000000000005")!.etag, wp.asset("00000000-0000-4000-8000-000000000006")!.etag], [2, 3, "e1", "e2"], "after rewind only the later change counts");
    // 锁着
    wp.setLocked(true);
    throws(() => { const s = wp.begin({ name: "locked" }); try { s.inner("00000000-0000-4000-8000-000000000005"); } finally { s.cancel(); } }, LockedError, "locked");
    wp.setLocked(false);
    // 只改看法
    const g = new Uint8Array(4).fill(255);
    edit(wp, "select", (s) => { (s.inner("00000000-0000-4000-8000-000000000005") as PaintingWorkpiece).selection.set(Selection.fromGray8Region(0, 0, 2, 2, g)); });
    eq(wp.asset("00000000-0000-4000-8000-000000000005")!.etag, "e1", "view-only inner step keeps the etag");
    // 存盘：只编摊开着的；戳没变不再编
    let n = folds.n;
    const a = await save(wp);
    eq(folds.n - n, 2, "both unfolded and changed → encoded once each");
    eq(decodePainting(a.get(W + "textures/00000000-0000-4000-8000-000000000006/image.ora")!).nodes.length, 3);
    n = folds.n;
    await save(wp);
    eq(folds.n - n, 0, "etag unchanged → no re-encode");
    // 规矩拒了：这一步还开着
    const sb = wp.begin({ name: "bad rows" });
    sb.setCells("00000000-0000-4000-8000-000000000002", "corner", "point", [3], [99]);
    throws(() => sb.commit(), RuleRefusedError, "rule refuses");
    sb.setCells("00000000-0000-4000-8000-000000000002", "corner", "point", [3], [3]);
    sb.commit();
  });

  it("7′ need list、上限、折回：history 还用着不折；挤掉之后折；没改过折回 = 原字节；改过的重编、再摊开 = 折之前的样子", async () => {
    const wp = openEx(example(), [], { cap: 1 });
    await unfolded(wp, "00000000-0000-4000-8000-000000000005", "00000000-0000-4000-8000-000000000006");
    let n = folds.n;
    wp.need([]);
    eq([wp.embeddedState("00000000-0000-4000-8000-000000000005"), wp.embeddedState("00000000-0000-4000-8000-000000000006")], ["folded", "folded"], "unused, unchanged → folded");
    eq(folds.n - n, 0, "unchanged fold-back = original bytes, no encode");
    const a0 = await save(wp);
    assert(same(a0.get(W + "textures/00000000-0000-4000-8000-000000000005/image.ora"), EMPTY_ORA), "original bytes");
    await unfolded(wp, "00000000-0000-4000-8000-000000000005", "00000000-0000-4000-8000-000000000006");
    edit(wp, "a", (s) => addLayer(s, "00000000-0000-4000-8000-000000000005"));
    edit(wp, "b", (s) => addLayer(s, "00000000-0000-4000-8000-000000000006"));
    const depth = wp.history.length;
    n = folds.n;
    wp.need([]);
    // 上限 1：A 是最久没用的 → 挤掉最老的步直到 A 不再被用 → 折回（改过 = 重编）；B 还被 history 用着 → 不折
    eq([wp.embeddedState("00000000-0000-4000-8000-000000000005"), wp.embeddedState("00000000-0000-4000-8000-000000000006")], ["folded", "unfolded"]);
    assert(wp.history.length < depth, "history squeezed");
    eq(folds.n - n, 1, "changed fold-back re-encodes");
    await unfolded(wp, "00000000-0000-4000-8000-000000000005");
    eq(layers(wp, "00000000-0000-4000-8000-000000000005"), 2, "unfold again = the state before the fold");
    const b = await save(wp);
    eq(decodePainting(b.get(W + "textures/00000000-0000-4000-8000-000000000005/image.ora")!).nodes.length, 2);
    eq(decodePainting(b.get(W + "textures/00000000-0000-4000-8000-000000000006/image.ora")!).nodes.length, 2);
  });

  // 第二刀（施工单 ai-docs/20261120-knife2-workorder.md 第八节第 8 条末句；放在这里是因为解开画的帮手在这一页）。edited 2026-11-20 by Claude Opus 5.5
  it("第二刀 8：画解开着、改过之后 copyAsset 被拒；收着的、解开了没改过的照抄字节", async () => {
    const PA = "00000000-0000-4000-8000-000000000005", N1 = "00000000-0000-4000-8000-0000000001a1", N2 = "00000000-0000-4000-8000-0000000001a2";
    const wp = openEx();
    const orig = (await (async () => new Map(await encode(freeze(wp))))());
    const key = (g: string) => [...orig.keys()].find((k) => k.includes(PA) && !k.endsWith(".json"))!.replace(PA, g);
    edit(wp, "copy folded", (s) => s.copyAsset(PA, N1));
    await unfolded(wp, PA);
    edit(wp, "copy unfolded clean", (s) => s.copyAsset(PA, N2));
    const saved = new Map(await encode(freeze(wp)));
    eq(same(saved.get(key(N1)), orig.get(key(PA))), true, "folded copy = same bytes");
    eq(same(saved.get(key(N2)), orig.get(key(PA))), true, "clean unfolded copy = same bytes");
    edit(wp, "change", (s) => addLayer(s, PA));
    { const s = wp.begin({ name: "copy changed" }); throws(() => s.copyAsset(PA, "00000000-0000-4000-8000-0000000001a3"), /unfolded and changed/); s.cancel(); }
    { const s = wp.begin({ name: "change and copy" }); addLayer(s, PA); throws(() => s.copyAsset(PA, "00000000-0000-4000-8000-0000000001a4"), /unfolded and changed/); s.cancel(); }
  });

  it("第三刀 8 setBlob 分流：登记了内核的格式是 embedded、没登记的是 blob；给 null 拿掉；换过之后只剩一样；存出来再读进来一样", async () => {
    const T4 = "00000000-0000-4000-8000-000000000004", T5 = "00000000-0000-4000-8000-000000000005";
    const wp = openEx();
    assert(wp.asset(T4)!.blob && !wp.asset(T4)!.embedded, "T4 starts as a blob");
    edit(wp, "to ora", (s) => s.setBlob(T4, { format: "ora", bytes: EMPTY_ORA.slice() }));
    assert(wp.asset(T4)!.embedded && !wp.asset(T4)!.blob, "blob → embedded: only one left");
    edit(wp, "to png", (s) => s.setBlob(T5, { format: "png", bytes: Uint8Array.of(1, 2) }));
    assert(wp.asset(T5)!.blob && !wp.asset(T5)!.embedded, "embedded → blob");
    const saved = await save(wp);
    assert(saved.has(W + `textures/${T4}/image.ora`) && !saved.has(W + `textures/${T4}/image.png`), "T4 saved as ora");
    const w2 = openEx(saved);
    assert(w2.asset(T4)!.embedded && !w2.asset(T4)!.blob && w2.asset(T5)!.blob && !w2.asset(T5)!.embedded, "reloaded the same");
    eq(sameFiles(await save(w2), saved), null, "same files");
    edit(wp, "none", (s) => { s.setBlob(T4, null); s.setBlob(T5, null); });
    assert(!wp.asset(T4)!.embedded && !wp.asset(T4)!.blob && !wp.asset(T5)!.blob, "null removes");
    wp.undo(); wp.undo(); wp.undo();
    assert(wp.asset(T4)!.blob && !wp.asset(T4)!.embedded && wp.asset(T5)!.embedded, "undone");
  });

  // 第三刀之二第七节第 8 条（Claude Opus 5.5，2026-11-20）：五个口在六样数据上——抄一份、删一个、撤销。
  // 房子（properties + parts）、椅子（几何 + 指着材质）、材质（指着贴图）、木纹（blob）、画甲（收着的画），连元一共六样都碰到。
  it("第三刀之二 8 五个口：六样数据都抄过去、都删干净、撤销回来", async () => {
    const SRC = ["01", "02", "03", "04", "05"].map((x) => `00000000-0000-4000-8000-0000000000${x}`);
    const DST = SRC.map((_, i) => `00000000-0000-4000-8000-0000000002a${i}`);
    const wp = openEx();
    const before = await save(wp);
    edit(wp, "copy all", (s) => SRC.forEach((g, i) => s.copyAsset(g, DST[i])));
    const copied = await save(wp);
    const strip = (b: Uint8Array): unknown => { const o = JSON.parse(dec.decode(b)); delete o._etag; delete o._timestamp; return o; };
    let n = 0;
    for (const [k, v] of before) {
      const i = SRC.findIndex((g) => k.includes(g)); if (i < 0) continue;
      const k2 = k.replace(SRC[i], DST[i]); n++;
      assert(copied.has(k2), `copied ${k2}`);
      if (k.endsWith(".json")) eq(strip(copied.get(k2)!), strip(v), k2); else eq(same(copied.get(k2), v), true, `same bytes ${k2}`);
    }
    eq(n, 8, "files of the five assets: 房子 1 · 椅子 2 · 材质 1 · 木纹 2 · 画甲 2");
    for (let i = 0; i < SRC.length; i++) {
      const a = wp.asset(SRC[i])!, b = wp.asset(DST[i])!;
      eq([b.type, !!b.blob, !!b.embedded], [a.type, !!a.blob, !!a.embedded], `meta ${i}`);
      assert(b.etag !== a.etag, `new stamp ${i}`);
    }
    eq(wp.refs.from(DST[1]).map((e) => e.to), wp.refs.from(SRC[1]).map((e) => e.to), "the copied chair points where the old one does");
    edit(wp, "remove copies", (s) => DST.forEach((g) => s.removeAsset(g)));
    for (const g of DST) assert(!wp.asset(g) && wp.refs.from(g).length === 0 && wp.refs.to(g).length === 0, `${g} gone`);
    eq(sameFiles(await save(wp), before), null, "all six kinds gone: same files as before the copy");
    wp.undo();
    eq(sameFiles(await save(wp), copied), null, "undo the remove: copies back");
    wp.undo();
    eq(sameFiles(await save(wp), before), null, "undo the copy");
  });
  // 第三刀之二第七节第 11 条（Claude Opus 5.5，2026-11-20）：setBlob 放进来的 .ora 再抄一份；两份字节一样；改一份另一份不变。
  it("第三刀之二 11 放进来的 .ora 再抄：存出来两份一样；解开一份画一笔，另一份不变", async () => {
    const T4 = "00000000-0000-4000-8000-000000000004", N = "00000000-0000-4000-8000-0000000002b1";
    const wp = openEx();
    edit(wp, "to ora", (s) => s.setBlob(T4, { format: "ora", bytes: EMPTY_ORA.slice() }));
    edit(wp, "copy", (s) => s.copyAsset(T4, N));
    const a = await save(wp), k = (g: string) => W + `textures/${g}/image.ora`;
    assert(a.has(k(T4)) && a.has(k(N)), "both saved as ora");
    eq(same(a.get(k(N)), a.get(k(T4))), true, "same bytes");
    await unfolded(wp, N);
    edit(wp, "draw on the copy", (s) => addLayer(s, N));
    const b = await save(wp);
    eq(same(b.get(k(T4)), a.get(k(T4))), true, "the other one is unchanged");
    eq(same(b.get(k(N)), a.get(k(N))), false, "the copy changed");
    await unfolded(wp, T4);
    eq(layers(wp, N), layers(wp, T4) + 1, "one more layer on the copy only");
  });
});
