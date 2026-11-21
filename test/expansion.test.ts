// test/expansion.test.ts —— 第四刀第三段：走法（lib/expansion）。施工单 ai-docs/20261120-knife4-run-through-workorder.md 第七节第 3、5–11、15 条。
// created 2026-11-20 by Claude Opus 5.5（Catsup小弟，第四刀第三段）
// 只用公开的面：lib/expansion 的出口、lib/workpiece 的出口。例子照第二刀施工单第七节那一份（从 workpiece-knife2.test.ts 抄来，测试文件之间不互相 import）。
import { describe, it, eq, assert } from "./runner.mjs";
import { writeSafetensors, type Tensor } from "../lib/binary-layout/index.ts";
import { RuleRefusedError, encode, freeze, open, type Step, type Workpiece } from "../lib/workpiece/index.ts";
import { effectiveProperty, walk, walkAll, type Answer } from "../lib/expansion/index.ts";
import { toWorkpiece } from "../tools/convert-legacy/to-workpiece.ts";
import type { CatsupDocument } from "../src/format/document.ts";
import type { ProjectFile } from "../lib/file-format/index.ts";
import type { Sources } from "../lib/workpiece/index.ts";
// run-workpiece.ts 经 read-legacy.ts 用到 node:crypto，类型检查不认（tools/ 不在 tsconfig 里）：照 node:fs 的样子按字符串 import，类型写在这里。
type Legacy = { convertSources(): Sources; legacyToProject(b: Uint8Array): Promise<{ doc: CatsupDocument; f: ProjectFile }>; sameFiles(a: ReadonlyMap<string, Uint8Array>, b: ReadonlyMap<string, Uint8Array>): string | null };
const { convertSources, legacyToProject } = (await import("../tools/convert-legacy/run-workpiece.ts" as string)) as Legacy;
const { expandOld } = (await import("../tools/convert-legacy/expand.ts" as string)) as { expandOld(d: CatsupDocument): { objects: { path: string; world: readonly number[]; def: string }[] } };

const fs = (await import("node:fs" as string)) as { readdirSync(p: string): string[]; readFileSync(p: string, e?: string): Uint8Array & string };
const enc = new TextEncoder();
const W = "workpiece/";
const G = {
  房子: "00000000-0000-4000-8000-000000000001", 椅子: "00000000-0000-4000-8000-000000000002", 木头: "00000000-0000-4000-8000-000000000003",
  木纹: "00000000-0000-4000-8000-000000000004", 画甲: "00000000-0000-4000-8000-000000000005", 画乙: "00000000-0000-4000-8000-000000000006",
  红漆: "00000000-0000-4000-8000-000000000007", 柜子: "00000000-0000-4000-8000-000000000008", 不存在: "00000000-0000-4000-8000-0000000000ff",
  左: "00000000-0000-4000-9000-000000000001", 右: "00000000-0000-4000-9000-000000000002", 丢: "00000000-0000-4000-9000-000000000003", 怪: "00000000-0000-4000-9000-000000000004",
} as const;
const sub = (s: string): string => s.replace(/<([^<>]+)>/g, (_, n: string) => (G as Record<string, string>)[n] ?? `<${n}>`);
const RAW: [string, string][] = [
  ["manifest.json", `{"contract":7,"written_by":"hand","conventions":{"up":"+Z","length":"m","angle":"deg","color":"sRGB"}}`],
  ["workpiece/definitions/<房子>/properties.json", `{ "_etag": "h1", "_timestamp": "2026-11-19T21:30:05Z", "name": "房子", "scene": {},
  "parts": [
    { "guid": "<左>", "of": { "ref": "<椅子>" }, "override": { "transform": { "position": [1.2, 0, 0] }, "name": "主人的椅子" } },
    { "guid": "<右>", "of": { "ref": "<椅子>" }, "override": { "material_slots": [ { "code": 0, "material": { "ref": "<红漆>" } } ], "transform": { "rotation": { "axis": [0, 0, 1], "angle": 90 }, "position": [-1.2, 0, 0] } } },
    { "guid": "<丢>", "of": { "ref": "<不存在>" } },
    { "note": "这一项里有不认识的键", "guid": "<怪>", "of": { "ref": "<椅子>" }, "override": { "transform": { "position": [0, 2, 0], "pivot": [0, 0, 1] } } }
  ] }`],
  ["workpiece/definitions/<椅子>/properties.json", `{"_etag":"c1","_timestamp":"2026-11-12T08:00:00Z", "name":"椅子", "material_slots":[{"code":0,"material":{"ref":"<木头>"}}]}`],
  ["workpiece/definitions/<柜子>/properties.json", `{ "_etag": "k1", "_timestamp": "2026-11-12T08:00:00Z", "name": "柜子", "parts": [ { "guid": "<左>", "of": "<椅子>" } ] }`],
  ["workpiece/materials/<木头>/material.json", `{ "_etag": "w1", "_timestamp": "2026-11-12T08:00:00Z", "name": "木头", "color": [0.6, 0.4, 0.2] }`],
  ["workpiece/materials/<红漆>/material.json", `{ "_etag": "r1", "_timestamp": "2026-11-12T08:00:00Z", "name": "红漆", "color": [0.8, 0.1, 0.1] }`],
];
const f64 = (shape: number[], xs: number[]): Tensor => ({ dtype: "F64", shape, data: Float64Array.from(xs) });
const i32 = (shape: number[], xs: number[]): Tensor => ({ dtype: "I32", shape, data: Int32Array.from(xs) });
const chairGeometry = (): Uint8Array => writeSafetensors(new Map<string, Tensor>([
  ["point.position", f64([4, 3], [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0])], ["corner.point", i32([4], [0, 1, 2, 3])], ["face.corner_end", i32([1], [4])],
]), { kind: "freeform", "corner.point": JSON.stringify({ index_of: "point" }) });
function sources() { let n = 0, t = 0; return { mintEtag: () => `e${++n}`, now: () => `2026-11-20T00:00:${String(++t).padStart(2, "0")}Z` }; }
function example(): Workpiece {
  const m = new Map<string, Uint8Array>();
  for (const [k, v] of RAW) m.set(sub(k), enc.encode(sub(v)));
  m.set(sub(W + "definitions/<椅子>/geometry.safetensors"), chairGeometry());
  return open(m, [], { sources: sources(), devChecks: true });
}
const N = (i: number): string => `00000000-0000-4000-b000-${i.toString(16).padStart(12, "0")}`;
const edit = (wp: Workpiece, f: (s: Step) => void): void => { const s = wp.begin({ name: "t" }); f(s); s.commit(); };
const byPath = (xs: ReturnType<typeof walkAll>) => new Map(xs.map((x) => [x.path.join("/"), x]));
const near = (a: readonly number[], b: readonly number[], e: number): boolean => a.every((v, i) => Math.abs(v - b[i]) <= e);

describe("第四刀 · 走法（第七节第 3、5–11、15 条）", () => {
  it("3 物体对得上：转过来的每一份老样本，walkAll 和 expandOld 的路径、摆的谁、世界矩阵（位置每层 1 µm，转动缩放每层 1e-9）、藏没藏对上", async () => {
    let files = 0, objects = 0;
    for (const dir of ["v1", "v3.5.0-4.2.0-8.0.0-2.0.0-1.3.0-1.6.0-1.0.0-3.0.0-1.0.0-1.3.0-1.0.0"]) {
      for (const name of fs.readdirSync(`test/fixtures/format/${dir}`).filter((x) => /\.glb$/.test(x)).sort()) {
        let doc, r;
        try { const x = await legacyToProject(fs.readFileSync(`test/fixtures/format/${dir}/${name}`)); doc = x.doc; r = await toWorkpiece(x.f, { sources: convertSources(), writtenBy: "t" }); } catch { continue; }   // 跳过的：第七节第 2 条点名
        files++;
        const got = byPath(walkAll(r.wp, r.scenes[0]));
        const old = expandOld(doc).objects;
        // 老的藏：一路传下来
        const oldHidden = new Map<string, boolean>();
        const byGuid = new Map(doc.definitions.map((x) => [x.guid, x]));
        const hide = (d: typeof doc.root, path: string[], h: boolean): void => { oldHidden.set(path.join("/"), h); for (const it of d.instances) hide(byGuid.get(it.definition)!, [...path, it.guid], h || it.hidden === true); };
        hide(doc.root, [], false);
        eq(got.size, old.length, `${name}: object count`);
        for (const o of old) {
          const g = got.get(o.path);
          assert(g, `${name}: ${o.path} missing`);
          eq(g!.of, o.def, `${name}: ${o.path} of`);
          const depth = o.path ? o.path.split("/").length : 0, rs = [0, 1, 2, 4, 5, 6, 8, 9, 10], ts = [3, 7, 11];
          assert(near(rs.map((i) => g!.matrix[i]), rs.map((i) => o.world[i]), 1e-9 * Math.max(1, depth)), `${name}: ${o.path} rotation/scale`);
          assert(near(ts.map((i) => g!.matrix[i]), ts.map((i) => o.world[i]), 1e-6 * Math.max(1, depth)), `${name}: ${o.path} position`);
          eq(g!.hidden, oldHidden.get(o.path), `${name}: ${o.path} hidden`);
          objects++;
        }
      }
    }
    assert(files >= 10 && objects >= files, `compared ${files} files ${objects} objects`);
  });

  it("5 三种回答：跳过那一枝一个都不来；全停后面一个都不来；一路往下是深度优先、孩子照部件的先后", () => {
    const wp = example();
    edit(wp, (s) => { s.addAsset("definitions", N(1), {}); s.addPart(N(1), { guid: N(11), of: G.房子 }); s.addPart(N(1), { guid: N(12), of: G.椅子 }); });
    const seen = (f: (path: string) => Answer): string[] => { const out: string[] = []; walk(wp, N(1), (o) => { const p = o.path().join("/"); out.push(p); return f(p); }); return out; };
    const all = seen(() => "descend");
    eq(JSON.stringify(all), JSON.stringify(["", N(11), `${N(11)}/${G.左}`, `${N(11)}/${G.右}`, `${N(11)}/${G.丢}`, `${N(11)}/${G.怪}`, N(12)]), "depth first, parts order");
    eq(JSON.stringify(seen((p) => (p === N(11) ? "skip" : "descend"))), JSON.stringify(["", N(11), N(12)]), "skip a branch");
    eq(JSON.stringify(seen((p) => (p === `${N(11)}/${G.右}` ? "stop" : "descend"))), JSON.stringify(["", N(11), `${N(11)}/${G.左}`, `${N(11)}/${G.右}`]), "stop");
    eq(JSON.stringify(seen(() => "stop")), JSON.stringify([""]), "stop at root");
  });

  it("6 一步开着时走：成批改一个部件摆在哪、不落定，走出来它下面那一枝的矩阵是新的；取消之后是原来的", () => {
    const wp = example();
    edit(wp, (s) => { s.addAsset("definitions", N(1), {}); s.addPart(N(1), { guid: N(11), of: G.房子, transform: { position: [10, 0, 0] } }); });
    const before = byPath(walkAll(wp, N(1)));
    const s = wp.begin({ name: "move" });
    const row = wp.parts.rowOf(N(1), N(11))!;
    s.setPartCells("position", [row], [20, 0, 0]);
    const mid = byPath(walkAll(wp, N(1)));
    eq(mid.get(`${N(11)}/${G.左}`)!.matrix[3], 21.2, "left chair x while the step is open");
    eq(mid.get(N(11))!.matrix[3], 20, "the moved part");
    s.cancel();
    const after = byPath(walkAll(wp, N(1)));
    eq(JSON.stringify([...after]), JSON.stringify([...before]), "cancel = as before");
  });

  it("7 一步开着时有圈：椅子摆着房子、不落定；walkAll 交得回来、绕回来的 looped 是真且下面没有；自己往下三层再全停；落定被规矩拒", () => {
    const wp = example();
    const s = wp.begin({ name: "loop" });
    s.addPart(G.椅子, { guid: N(21), of: G.房子 });
    const xs = walkAll(wp, G.房子);
    const loop = xs.filter((x) => x.looped);
    assert(loop.length > 0 && loop.every((x) => x.of === G.房子), "looped objects are the house");
    for (const l of loop) eq(xs.filter((x) => x.path.length > l.path.length && x.path.slice(0, l.path.length).join("/") === l.path.join("/")).length, 0, "nothing under a looped one");
    // 自己写一个来的人：绕回来之后再往下三层，然后全停
    let after = -1, deepest = 0, count = 0;
    walk(wp, G.房子, (o) => {
      count++;
      if (o.looped && after < 0) after = o.depth;
      deepest = Math.max(deepest, o.depth);
      if (after >= 0 && o.depth >= after + 3) return "stop";
      return "descend";
    });
    eq(deepest, after + 3, "went three more levels past the loop");
    assert(count < 100, "stopped");
    let refused = false;
    try { s.commit(); } catch (e) { refused = e instanceof RuleRefusedError; }
    assert(refused, "commit refused by the rules");
  });

  it("8 找不到：部件摆着一个不在的 GUID = 一个物体，missing 是真，答往下也没有孩子", () => {
    const wp = example();
    const xs = walkAll(wp, G.房子);
    const lost = xs.filter((x) => x.path.join("/") === G.丢);
    eq(lost.length, 1, "one object"); eq(lost[0].missing, true, "missing"); eq(lost[0].of, G.不存在, "of");
    eq(xs.filter((x) => x.path[0] === G.丢).length, 1, "no children");
    eq(xs.filter((x) => x.missing).length, 1, "only it");
  });

  it("9 没盖用它自己的：transform / display / edit 自己写的；部件只盖 position 不补转动缩放；部件盖 {hidden:true} 没写层 = 层跟上一级；根用自己写的", () => {
    const wp = example();
    const L1 = N(31), L2 = N(32);
    edit(wp, (s) => {
      s.addAsset("layers", L1, { name: "一" }); s.addAsset("layers", L2, { name: "二" });
      s.addAsset("definitions", N(2), { transform: { position: [0, 0, 5], rotation: { axis: [1, 0, 0], angle: 90 }, scale: [2, 2, 2] }, display: { hidden: true, layer: { ref: L2 } }, edit: { locked: true } });
      s.addAsset("definitions", N(1), { transform: { position: [100, 0, 0] }, display: { layer: { ref: L1 } } });
      s.addPart(N(1), { guid: N(41), of: N(2) });                                                         // 没盖：用 N(2) 自己的
      s.addPart(N(1), { guid: N(42), of: N(2), transform: { position: [1, 0, 0] }, override: { display: { hidden: true } } });   // 盖了只有 position、盖了 display 没写层
    });
    const m = byPath(walkAll(wp, N(1)));
    const root = m.get("")!, own = m.get(N(41))!, cov = m.get(N(42))!;
    eq(root.matrix[3], 100, "root uses its own transform"); eq(root.layer, L1, "root's own layer"); eq(root.hidden, false, "root not hidden");
    eq(own.hidden, true, "own display hidden"); eq(own.layer, L2, "own layer"); eq(own.locked, true, "own edit locked");
    eq(own.matrix[11], 5, "own z"); assert(Math.abs(own.matrix[0] - 2) < 1e-12 && Math.abs(own.matrix[6] + 2) < 1e-12 && Math.abs(own.matrix[9] - 2) < 1e-12, `own rotation+scale ${own.matrix}`);
    eq(JSON.stringify(cov.matrix), JSON.stringify([1, 0, 0, 101, 0, 1, 0, 0, 0, 0, 1, 0]), "position only: no rotation, scale 1");
    eq(cov.hidden, true, "covered hidden"); eq(cov.layer, L1, "no layer written: follows the parent, not the asset's own display");
    eq(cov.locked, true, "edit not covered: the asset's own");
    eq(JSON.stringify(effectiveProperty(wp, wp.parts.rowOf(N(1), N(42))!, N(2), "transform")), JSON.stringify({ position: [1, 0, 0] }), "effectiveProperty transform from cells");
    eq(JSON.stringify(effectiveProperty(wp, wp.parts.rowOf(N(1), N(41))!, N(2), "edit")), JSON.stringify({ locked: true }), "effectiveProperty falls to the asset");
    eq(JSON.stringify(effectiveProperty(wp, -1, N(1), "display")), JSON.stringify({ layer: { ref: L1 } }), "root");
  });

  it("10 往下传：藏一个部件，下面整枝 hidden 都是真；锁同理；层自己有用自己的，没有跟上一级", () => {
    const wp = example();
    const L1 = N(51), L2 = N(52);
    edit(wp, (s) => {
      s.addAsset("layers", L1, {}); s.addAsset("layers", L2, {});
      s.addAsset("definitions", N(1), {});
      s.addPart(N(1), { guid: N(61), of: G.房子, override: { display: { hidden: true, layer: { ref: L1 } }, edit: { locked: true } } });
      s.addPart(N(1), { guid: N(62), of: G.房子 });
      s.addAsset("definitions", N(3), { display: { layer: { ref: L2 } } });
      s.addPart(G.椅子, { guid: N(63), of: N(3) });
    });
    const xs = walkAll(wp, N(1));
    const under = (g: string) => xs.filter((x) => x.path[0] === g);
    assert(under(N(61)).length > 3 && under(N(61)).every((x) => x.hidden && x.locked), "whole branch hidden and locked");
    assert(under(N(62)).every((x) => !x.hidden && !x.locked), "the other branch is not");
    for (const x of under(N(61))) eq(x.layer, x.of === N(3) ? L2 : L1, `layer ${x.path.join("/")}`);
    for (const x of under(N(62))) eq(x.layer, x.of === N(3) ? L2 : null, `layer ${x.path.join("/")}`);
  });

  it("11 认不出的：transform 认不出当没写；display 不是对象、hidden 不是 true 当没写；parts 认不出的 asset 没有孩子", () => {
    const wp = example();
    edit(wp, (s) => {
      s.addAsset("definitions", N(4), { transform: { position: [1, 2] }, display: "hidden", edit: { locked: "yes" } });
      s.addAsset("definitions", N(1), {});
      s.addPart(N(1), { guid: N(71), of: N(4) });
      s.addPart(N(1), { guid: N(72), of: N(4), override: { display: { hidden: 1 } } });
      s.addPart(N(1), { guid: N(73), of: G.柜子 });
      s.addAsset("definitions", N(5), { transform: { position: [7, 0, 0] } });
      s.addPart(N(1), { guid: N(74), of: N(5), override: { transform: { position: [1, 1, 1], pivot: [0, 0, 1] } } });   // 部件盖了、认不出 = 不动（不去用 N(5) 自己的）
      s.addPart(N(1), { guid: N(75), of: N(5) });                                                                          // 没盖 = N(5) 自己的
      s.addPart(N(1), { guid: N(76), of: N(5), transform: { scale: [3, 3, 3] } });                                         // 只盖缩放：位置是零
    });
    const I = JSON.stringify([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]);
    const m = byPath(walkAll(wp, N(1)));
    eq(JSON.stringify(m.get(N(71))!.matrix), JSON.stringify([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]), "unreadable transform = identity");
    eq(m.get(N(71))!.hidden, false, "display not an object"); eq(m.get(N(71))!.locked, false, "locked not true");
    eq(m.get(N(72))!.hidden, false, "hidden not true");
    eq([...m.keys()].filter((k) => k.startsWith(N(73) + "/")).length, 0, "unreadable parts: no children");
    eq(JSON.stringify(m.get(N(74))!.matrix), I, "part's unreadable transform covers: identity, not the asset's own");
    eq(m.get(N(75))!.matrix[3], 7, "not covered: the asset's own");
    eq(JSON.stringify(m.get(N(76))!.matrix), JSON.stringify([3, 0, 0, 0, 0, 3, 0, 0, 0, 0, 3, 0]), "scale only: position zero");
    // 例子里的「怪」：部件的 transform 认不出（多一个 pivot）= 不动（不去用椅子自己的）
    const g = byPath(walkAll(wp, G.房子)).get(G.怪)!;
    eq(JSON.stringify(g.matrix), JSON.stringify([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]), "part's unreadable transform = identity");
  });

  it("15 lib/expansion 的 import 只有 lib/workpiece 的出口（和自己文件夹里的）", () => {
    for (const f of fs.readdirSync("lib/expansion")) {
      const src = String(fs.readFileSync(`lib/expansion/${f}`, "utf8"));
      for (const m of src.matchAll(/(?:import|export)[^"']*from\s+["']([^"']+)["']/g)) assert(m[1] === "../workpiece/index.ts" || /^\.\/[^/]+\.ts$/.test(m[1]), `${f} imports ${m[1]}`);
      assert(!/import\(/.test(src), `${f} has a dynamic import`);
    }
  });
});
void encode; void freeze;
