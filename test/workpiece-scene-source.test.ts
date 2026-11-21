// test/workpiece-scene-source.test.ts —— 第六刀第三段：上游的那一头（src/workpiece-view/scene-source.ts）。施工单 ai-docs/20261121-knife6-display-rewrite-workorder.md 第七节第 6–10、12、14–16、20、21 条。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，第六刀）
import { describe, it, eq, assert } from "./runner.mjs";
import { encode, freeze, open, type Guid, type Workpiece } from "../lib/workpiece/index.ts";
import { walkAll } from "../lib/expansion/index.ts";
import { WorkpieceSceneSource } from "../src/workpiece-view/scene-source.ts";
import type { SceneDelta } from "../src/minccino/contract/scene-source.ts";
import { EditorStreamProvider } from "../src/editor/stream-provider.ts";
import { WorldView, slotKey } from "../src/scene/world-view.ts";
import { ROOT_CONTEXT } from "../src/scene/scene.ts";
import { sceneFromDocument } from "../src/format/index.ts";
import type { StreamQuery } from "../src/minccino/index.ts";
import type { CatsupDocument } from "../src/format/document.ts";
import type { ProjectFile } from "../lib/file-format/index.ts";
import type { Sources } from "../lib/workpiece/index.ts";
type Legacy = { convertSources(): Sources; legacyToProject(b: Uint8Array): Promise<{ doc: CatsupDocument; f: ProjectFile }> };
const { convertSources, legacyToProject } = (await import("../tools/convert-legacy/run-workpiece.ts" as string)) as Legacy;
const { toWorkpiece } = (await import("../tools/convert-legacy/to-workpiece.ts" as string)) as { toWorkpiece(f: ProjectFile, o: { sources: Sources; writtenBy: string; devChecks?: boolean }): Promise<{ wp: Workpiece }> };
const fs = (await import("node:fs" as string)) as { readdirSync(p: string): string[]; readFileSync(p: string): Uint8Array };

const DIRS = ["v1", "v3.5.0-4.2.0-8.0.0-2.0.0-1.3.0-1.6.0-1.0.0-3.0.0-1.0.0-1.3.0-1.0.0"];
const SAMPLES: { name: string; doc: CatsupDocument; wp: Workpiece; root: Guid }[] = [];
for (const dir of DIRS) for (const name of fs.readdirSync(`test/fixtures/format/${dir}`).filter((x) => /\.glb$/.test(x)).sort()) {
  try {
    const x = await legacyToProject(fs.readFileSync(`test/fixtures/format/${dir}/${name}`));
    SAMPLES.push({ name: `${dir}/${name}`, doc: x.doc, wp: (await toWorkpiece(x.f, { sources: convertSources(), writtenBy: "t", devChecks: true })).wp, root: x.doc.definitions[x.doc.rootIndex].guid });
  } catch { /* 转换工具跳过的 */ }
}

const MANIFEST = new TextEncoder().encode(`{"contract":7,"written_by":"hand","conventions":{"up":"+Z","length":"m","angle":"deg","color":"sRGB"}}`);
let etags = 0;
const SRC = { mintEtag: () => `e${++etags}`, now: () => "2026-11-21T00:00:00Z" };
const blank = (): Workpiece => open(new Map([["manifest.json", MANIFEST]]), [], { sources: SRC, devChecks: true });
const G = (i: number): Guid => `00000000-0000-4000-c000-${i.toString(16).padStart(12, "0")}`;
const R = G(1), B = G(2), C = G(3), K = G(4), H = G(5), L = G(6), GONE = G(0xff);
const P = (i: number): Guid => `00000000-0000-4000-e000-${i.toString(16).padStart(12, "0")}`;
type Step = ReturnType<Workpiece["begin"]>;
/** 一个三角形的自由建模几何。 */
function tri(s: Step, g: Guid, z = 0): void {
  s.addGeometryKind(g, "point", 3, [{ info: { name: "position", type: "i32", width: 3 }, data: Int32Array.from([0, 0, z, 1e6, 0, z, 0, 1e6, z]) }]);
  s.addGeometryKind(g, "corner", 3, [{ info: { name: "point", type: "i32" }, data: Int32Array.from([0, 1, 2]) }]);
  s.addGeometryKind(g, "face", 1, [{ info: { name: "corner_end", type: "i32" }, data: Int32Array.from([3]) }]);
  s.addGeometryKind(g, "edge", 3, [{ info: { name: "point", type: "i32", width: 2 }, data: Int32Array.from([0, 1, 1, 2, 2, 0]) }]);
  s.setNote(g, "geometry", { "unit.point.position": "1e-6 m" });
}
/** 手搭的场景：根 R 摆 B（x=1）、容器 K（x=10）、硬表面 H；K 里摆 B（y=1）和椅子 C；H 里摆 C；还有一个指着不存在的 GUID 的部件、一个在层 L 上的 B。 */
function scene(): Workpiece {
  const wp = blank(), s = wp.begin({ name: "搭" });
  s.addAsset("definitions", R, { name: "根", scene: {} });
  s.addAsset("definitions", B, { name: "块", definition_type: "mesh" }); tri(s, B);
  s.addAsset("definitions", C, { name: "椅子", definition_type: "mesh" }); tri(s, C, 1e6);
  s.addAsset("definitions", K, { name: "容器", definition_type: "empty" });
  s.addAsset("definitions", H, { name: "硬", definition_type: "brep" });
  s.addAsset("layers", L, { name: "层" });
  s.addPart(R, { guid: P(1), of: B, transform: { position: [1, 0, 0] } });
  s.addPart(R, { guid: P(2), of: K, transform: { position: [10, 0, 0] } });
  s.addPart(K, { guid: P(3), of: B, transform: { position: [0, 1, 0] } });
  s.addPart(K, { guid: P(4), of: C });
  s.addPart(R, { guid: P(5), of: H });
  s.addPart(H, { guid: P(6), of: C, transform: { position: [0, 0, 7] } });
  s.addPart(R, { guid: P(7), of: GONE });
  s.addPart(R, { guid: P(8), of: B, transform: { position: [3, 0, 0] }, override: { display: { layer: { ref: L } } } });
  s.commit();
  return wp;
}
const mat = (x: ArrayLike<number>, o = 0): string => Array.from({ length: 12 }, (_, i) => (Math.abs(x[o + i]) < 1e-12 ? 0 : x[o + i]).toFixed(9)).join(",");
/** 全部拉一遍：每份几何的放置（矩阵连成串）。 */
function pullAll(src: WorkpieceSceneSource): Map<string, string> {
  const out = new Map<string, string>();
  for (const p of src.pools()) { const pl = src.placements(p); out.set(p, Array.from({ length: pl.count }, (_, i) => mat(pl.matrices, 12 * i)).join(";")); }
  return out;
}
const has = (d: SceneDelta | null, key: "geometry" | "placements", ...gs: Guid[]): boolean => !!d && gs.every((g) => d[key].includes(g));
function ask(src: WorkpieceSceneSource, f: () => void): SceneDelta | null { const r0 = src.revision; f(); return src.changedSince(r0); }
const step = (wp: Workpiece, f: (s: Step) => void): void => { const s = wp.begin({ name: "改" }); f(s); s.commit(); };

describe("第六刀第三段：上游的那一头（第七节第 6–10、12、14–16、20、21 条）", () => {
  it("第 6 条：硬表面、空的、没写种类的不出放置、记数、照样往下走；找不到的记数；层关着的、藏着的不出", () => {
    let on = false;
    const wp = scene(), src = new WorkpieceSceneSource(wp, R, (l) => l === null || (l === L ? on : true));
    eq([...src.pools()].sort().join(","), [B, C].sort().join(","));
    eq(JSON.stringify(src.skipped), JSON.stringify({ missing: 1, notMesh: 3, unreadable: 0 }));   // 根（没写）、K（empty）、H（brep）
    eq(src.placements(B).count, 2); eq(src.placements(C).count, 2);   // H 里的椅子照样出
    on = true; src.eyesChanged();
    eq(src.placements(B).count, 3);
    eq(src.geometry(H), null); eq(src.placements(H).count, 0);
  });

  it("第 7 条：每份几何的放置 = 全部走一遍里摆它的那些（先后一样）；pathOf 第 i 个 = 走法里第 i 个的路径（样本 + 手搭）", () => {
    let pools = 0, placed = 0;
    const cases = [...SAMPLES.map((s) => ({ name: s.name, wp: s.wp, root: s.root })), { name: "hand", wp: scene(), root: R }];
    const bad: string[] = [];
    for (const c of cases) {
      const src = new WorkpieceSceneSource(c.wp, c.root), all = walkAll(c.wp, c.root);
      for (const p of src.pools()) {
        // 照规矩自己算：藏着 / 层（都开着）/ 找不到 / 绕回来的那一枝下面的都不算
        const want = all.filter((o) => o.of === p && !o.hidden && !o.missing && !all.some((a) => (a.hidden || a.missing || a.looped) && a.path.length < o.path.length && a.path.every((g, i) => g === o.path[i])));
        const got = src.placements(p);
        if (got.count !== want.length) { bad.push(`${c.name} ${p}: ${got.count} vs ${want.length}`); continue; }
        want.forEach((o, i) => { if (mat(got.matrices, 12 * i) !== mat(o.matrix)) bad.push(`${c.name} ${p} #${i} matrix`); if (src.pathOf(p, i).join("/") !== o.path.join("/")) bad.push(`${c.name} ${p} #${i} path`); });
        pools++; placed += got.count;
      }
    }
    eq(bad.slice(0, 8).join("\n"), "");
    assert(pools >= 5 && placed >= 5, `${pools} 份几何 ${placed} 个放置`);
  });

  it("第 8 条：和老的提供者比放置（定义 + 矩阵当一袋）", () => {
    const Q: StreamQuery = { view: "t", bands: [{ near: 0.01, far: 1000 }], budget: {} };
    const bad: string[] = [];
    let placed = 0;
    for (const s of SAMPLES) {
      const sc = sceneFromDocument(s.doc), wv = new WorldView(sc, ROOT_CONTEXT), oldP = new EditorStreamProvider(() => false);
      oldP.setWorld(wv);
      const of = oldP.pull(Q), defOf = new Map(wv.slots.map((sl) => [slotKey(sl), sl.pool.def]));
      const oldBag = of.placements.filter((p) => sc.kindOf(defOf.get(p.slot)!) === "mesh").map((p) => `${sc.def(defOf.get(p.slot)!).guid} ${mat(p.xform)}`).sort().join("\n");
      const src = new WorkpieceSceneSource(s.wp, s.root), nb: string[] = [];
      for (const p of src.pools()) { const pl = src.placements(p); for (let i = 0; i < pl.count; i++) nb.push(`${p} ${mat(pl.matrices, 12 * i)}`); }
      if (oldBag !== nb.sort().join("\n")) bad.push(s.name);
      placed += nb.length;
    }
    eq(bad.join("\n"), "");
    assert(placed >= 3, `${placed}`);
  });

  it("第 9 条：只走通到它的那几枝——容器里 1000 个别的部件 + 1 把椅子，拿椅子的放置问了几次 asset()", () => {
    const wp = blank(), s = wp.begin({ name: "千" });
    s.addAsset("definitions", R, { name: "根", scene: {} });
    s.addAsset("definitions", B, { name: "块", definition_type: "mesh" }); tri(s, B);
    s.addAsset("definitions", C, { name: "椅子", definition_type: "mesh" }); tri(s, C);
    s.addAsset("definitions", K, { name: "容器", definition_type: "empty" });
    s.addPart(R, { guid: P(1), of: K });
    for (let i = 0; i < 1000; i++) s.addPart(K, { guid: P(100 + i), of: B, transform: { position: [i, 0, 0] } });
    s.addPart(R, { guid: P(2), of: C });
    for (let i = 0; i < 1000; i++) s.addPart(R, { guid: P(5000 + i), of: B, transform: { position: [0, i, 0] } });   // 和椅子平级的 1000 个
    s.commit();
    let n = 0;
    const counting = { get parts() { return wp.parts; }, get refs() { return wp.refs; }, get changeSeq() { return wp.changeSeq; }, get openSeq() { return wp.openSeq; }, changesSince: (x: number) => wp.changesSince(x), openChanges: () => wp.openChanges(), asset: (g: Guid) => { n++; return wp.asset(g); } } as unknown as Workpiece;
    const src = new WorkpieceSceneSource(counting, R);
    n = 0; eq(src.placements(C).count, 1); const chair = n;
    n = 0; eq(src.placements(B).count, 2000); const blocks = n;
    console.log(`    [第 9 条] 拿椅子的放置问了 asset() ${chair} 次，拿块的 ${blocks} 次（走法每到一个物体读 3 次：它自己 + display + edit；和椅子平级的 1000 个都被走到了，容器里那 1000 个没进去）`);
    assert(chair < 3 * 1010 + 20 && blocks > 3 * 2000, `${chair} / ${blocks}`);   // 容器那一枝没走：只有平级的那 1000 个
  });

  it("第 10 条：第四节第 6 条那张表，一行一条；点名的两格不许多答", () => {
    let on = true;
    const wp = scene(), src = new WorkpieceSceneSource(wp, R, (l) => l === null || (l === L ? on : true));
    src.pools();
    const rowOf = (owner: Guid, part: Guid) => [wp.parts.rowOf(owner, part)!];
    // 几何
    let d = ask(src, () => step(wp, (s) => s.setCells(B, "point", "position", [1], [2e6, 0, 0])));
    eq(has(d, "geometry", B), true); eq(d!.placements.length, 0, "改一个点：placements 必须是空的");
    d = ask(src, () => step(wp, (s) => s.setProperty(B, "smooth_default", { mode: "smooth", angle: 30 })));
    eq(has(d, "geometry", B), true);
    d = ask(src, () => step(wp, (s) => s.setProperty(C, "definition_type", "brep")));
    eq(has(d, "geometry", C) && has(d, "placements", C), true);
    step(wp, (s) => s.setProperty(C, "definition_type", "mesh"));
    // asset 自己的 transform / display / edit：它和下面走得到的
    for (const name of ["transform", "display", "edit"]) {
      d = ask(src, () => step(wp, (s) => s.setProperty(K, name, name === "transform" ? { position: [0, 0, 5] } : name === "display" ? { hidden: false } : { locked: true })));
      eq(has(d, "placements", B, C), true, name);
    }
    // 部件摆在哪 / 它盖的 display、edit
    d = ask(src, () => step(wp, (s) => s.setPartCells("position", rowOf(R, P(1)), [9, 0, 0])));
    eq(has(d, "placements", B), true); eq(d!.geometry.length, 0, "改一个部件摆在哪：geometry 必须是空的");
    d = ask(src, () => step(wp, (s) => s.setPartOverride(R, P(2), "display", { hidden: true })));
    eq(has(d, "placements", B, C), true);
    eq(d!.geometry.length, 0);
    step(wp, (s) => s.setPartOverride(R, P(2), "display", undefined));
    // 摆多了一次
    d = ask(src, () => step(wp, (s) => s.addPart(K, { guid: P(20), of: C, transform: { position: [0, 0, 3] } })));
    eq(has(d, "placements", C), true);
    // 孩子的先后
    d = ask(src, () => step(wp, (s) => s.movePart(K, P(4), K, P(3))));
    eq(has(d, "placements", B, C), true);
    // 加进来一个 asset；原来找不到、现在找到了
    const D = G(7);
    d = ask(src, () => step(wp, (s) => { s.addAsset("definitions", D, { name: "新", definition_type: "mesh" }); tri(s, D); s.addPart(R, { guid: P(30), of: D }); }));
    eq(has(d, "geometry", D) && has(d, "placements", D), true);
    d = ask(src, () => step(wp, (s) => { s.addAsset("definitions", GONE, { name: "找到了", definition_type: "mesh" }); tri(s, GONE); }));
    eq(has(d, "geometry", GONE) && has(d, "placements", GONE), true);
    // 层的眼睛：全部
    d = ask(src, () => { on = false; src.eyesChanged(); });
    eq(has(d, "placements", B, C, D, GONE), true);
    // 别的：名字、材质槽
    d = ask(src, () => step(wp, (s) => { s.setProperty(B, "name", "块二"); s.setProperty(B, "material_slots", []); }));
    eq(JSON.stringify(d), JSON.stringify({ geometry: [], placements: [] }));
  });

  it("第 12 条：隔太久 = null；changedSince(0) = null；没变 = 两个空的", () => {
    const wp = scene(), src = new WorkpieceSceneSource(wp, R, undefined, { logBytes: 4000 });   // 弥补刀第四段：留着的号按字节预算（原来靠固定 256 个）；预算设小才「隔太久」
    eq(src.changedSince(0), null);
    const r0 = src.revision;
    eq(JSON.stringify(src.changedSince(r0)), JSON.stringify({ geometry: [], placements: [] }));
    for (let i = 0; i < 300; i++) { step(wp, (s) => s.setPartCells("position", [wp.parts.rowOf(R, P(1))!], [i, 0, 0])); void src.revision; }   // 引擎每帧问一次号（号是被问时才记的）
    eq(src.changedSince(r0), null);
    assert(src.changedSince(src.revision - 10) !== null, "近的答得出");
  });

  it("第 14 条：上游留的东西不跟着放置的个数涨——椅子摆 100 次和 10000 次，各走 10 步，答的一样大", () => {
    const sizes = (count: number): string => {
      const wp = blank(), s = wp.begin({ name: "摆" });
      s.addAsset("definitions", R, { name: "根", scene: {} });
      s.addAsset("definitions", C, { name: "椅子", definition_type: "mesh" }); tri(s, C);
      for (let i = 0; i < count; i++) s.addPart(R, { guid: P(100 + i), of: C, transform: { position: [i, 0, 0] } });
      s.commit();
      const src = new WorkpieceSceneSource(wp, R);
      src.pools();
      const r0 = src.revision;
      for (let k = 0; k < 10; k++) { step(wp, (st) => st.setPartCells("position", [wp.parts.rowOf(R, P(100 + k))!], [k, 1, 0])); void src.revision; }
      const per = Array.from({ length: 10 }, (_, k) => { const d = src.changedSince(r0 + k)!; return `${d.geometry.length}/${d.placements.length}`; });
      return `${src.revision - r0} ${per.join(",")}`;
    };
    eq(sizes(100), sizes(10000));
  });

  it("第 15 条：一步开着：挪一个部件不落定 → 号变了、答的里有它；退回 → 再问照样有它，矩阵回到原样", () => {
    const wp = scene(), src = new WorkpieceSceneSource(wp, R);
    const before = src.placements(B), r0 = src.revision;
    const s = wp.begin({ name: "拖" });
    s.setPartCells("position", [wp.parts.rowOf(R, P(1))!], [50, 0, 0]);
    const r1 = src.revision;
    assert(r1 > r0, "号要变");
    eq(has(src.changedSince(r0), "placements", B), true);
    assert(mat(src.placements(B).matrices) !== mat(before.matrices), "开着时拿到的是那一刻");
    s.rewind();
    const r2 = src.revision;
    assert(r2 > r1, "退回也要变号");
    eq(has(src.changedSince(r1), "placements", B), true, "上一次碰过、这一次回到原样的也要答");
    eq(mat(src.placements(B).matrices), mat(before.matrices));
    s.setPartCells("position", [wp.parts.rowOf(R, P(1))!], [60, 0, 0]);
    const r3 = src.revision;
    s.cancel();
    eq(has(src.changedSince(r3), "placements", B), true, "取消之后那一次也要答");
    eq(mat(src.placements(B).matrices), mat(before.matrices));
  });

  it("第 16 条：开发时的检查开着跑完全部问法，工件 encode 出来的字节和跑之前一样", async () => {
    let n = 0;
    for (const s of SAMPLES) {
      const before = await encode(freeze(s.wp, { writtenBy: "t" }));
      const src = new WorkpieceSceneSource(s.wp, s.root);
      for (const p of src.pools()) { src.geometry(p); const pl = src.placements(p); if (pl.count) src.pathOf(p, pl.count - 1); }
      src.changedSince(src.revision); src.changedSince(0);
      const after = await encode(freeze(s.wp, { writtenBy: "t" }));
      eq(after.size, before.size);
      for (const [k, v] of before) { const w = after.get(k); assert(!!w && w.length === v.length && w.every((x, i) => x === v[i]), `${s.name} ${k}`); }
      n++;
    }
    assert(n >= 10, `${n}`);
  });

  it("第 20 条：分两批拿，中间工件变了：记开始前的号，下一次 changedSince 补拿之后和整个重拿一样", () => {
    const wp = scene(), src = new WorkpieceSceneSource(wp, R);
    const r0 = src.revision, pools = src.pools(), got = new Map<string, string>();
    const take = (p: string) => { const pl = src.placements(p); got.set(p, Array.from({ length: pl.count }, (_, i) => mat(pl.matrices, 12 * i)).join(";")); };
    take(pools[0]);
    step(wp, (s) => { s.setPartCells("position", [wp.parts.rowOf(R, P(1))!], [70, 0, 0]); s.setPartCells("position", [wp.parts.rowOf(K, P(3))!], [0, 9, 0]); });
    for (const p of pools.slice(1)) take(p);
    const d = src.changedSince(r0)!;
    for (const p of d.placements) take(p);
    for (const [p, v] of pullAll(src)) eq(got.get(p), v, p);
  });

  it("第 21 条：存盘（freeze + encode）不变号、changedSince 是空的；重新打开成新工件 + 新的上游，全部拿一遍和之前一样", async () => {
    const wp = scene(), src = new WorkpieceSceneSource(wp, R);
    const before = pullAll(src), r0 = src.revision;
    const files = await encode(freeze(wp, { writtenBy: "t" }));
    eq(src.revision, r0);
    eq(JSON.stringify(src.changedSince(r0)), JSON.stringify({ geometry: [], placements: [] }));
    const wp2 = open(files, [], { sources: SRC, devChecks: true });
    eq(JSON.stringify([...pullAll(new WorkpieceSceneSource(wp2, R))].sort()), JSON.stringify([...before].sort()));
  });
});
