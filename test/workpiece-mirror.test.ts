// test/workpiece-mirror.test.ts —— 第六刀第四段：对账用的假引擎（src/workpiece-view/mirror.ts）。施工单 ai-docs/20261121-knife6-display-rewrite-workorder.md 第七节第 11、13 条。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，第六刀）
import { describe, it, eq, assert } from "./runner.mjs";
import { open, type Guid, type Workpiece } from "../lib/workpiece/index.ts";
import { WorkpieceSceneSource } from "../src/workpiece-view/scene-source.ts";
import { SourceMirror } from "../src/workpiece-view/mirror.ts";
import type { PoolGeometry } from "../src/minccino/contract/scene-source.ts";
import type { CatsupDocument } from "../src/format/document.ts";
import type { ProjectFile } from "../lib/file-format/index.ts";
import type { Sources } from "../lib/workpiece/index.ts";
type Legacy = { convertSources(): Sources; legacyToProject(b: Uint8Array): Promise<{ doc: CatsupDocument; f: ProjectFile }> };
const { convertSources, legacyToProject } = (await import("../tools/convert-legacy/run-workpiece.ts" as string)) as Legacy;
const { toWorkpiece } = (await import("../tools/convert-legacy/to-workpiece.ts" as string)) as { toWorkpiece(f: ProjectFile, o: { sources: Sources; writtenBy: string; devChecks?: boolean }): Promise<{ wp: Workpiece }> };
const fs = (await import("node:fs" as string)) as { readdirSync(p: string): string[]; readFileSync(p: string): Uint8Array };

const MANIFEST = new TextEncoder().encode(`{"contract":7,"written_by":"hand","conventions":{"up":"+Z","length":"m","angle":"deg","color":"sRGB"}}`);
let etags = 0;
const SRC = { mintEtag: () => `e${++etags}`, now: () => "2026-11-21T00:00:00Z" };
const G = (i: number): Guid => `00000000-0000-4000-c000-${i.toString(16).padStart(12, "0")}`;
const P = (i: number): Guid => `00000000-0000-4000-e000-${i.toString(16).padStart(12, "0")}`;
type Step = ReturnType<Workpiece["begin"]>;
function tri(s: Step, g: Guid, z = 0): void {
  s.addGeometryKind(g, "point", 3, [{ info: { name: "position", type: "i32", width: 3 }, data: Int32Array.from([0, 0, z, 1e6, 0, z, 0, 1e6, z]) }]);
  s.addGeometryKind(g, "corner", 3, [{ info: { name: "point", type: "i32" }, data: Int32Array.from([0, 1, 2]) }]);
  s.addGeometryKind(g, "face", 1, [{ info: { name: "corner_end", type: "i32" }, data: Int32Array.from([3]) }]);
  s.addGeometryKind(g, "edge", 3, [{ info: { name: "point", type: "i32", width: 2 }, data: Int32Array.from([0, 1, 1, 2, 2, 0]) }]);
  s.setNote(g, "geometry", { "unit.point.position": "1e-6 m" });
}

/** 两份照抄逐位比：每份几何的每个数组的字节、分组、放置矩阵的字节。 */
const bytes = (a: ArrayBufferView): string => Array.from(new Uint8Array(a.buffer, a.byteOffset, a.byteLength)).join(".");
function geoKey(g: PoolGeometry | null): string {
  if (!g) return "null";
  const part = (x: PoolGeometry["tris"]) => `${x.count}|` + Object.keys(x.attributes).sort().map((k) => `${k}:${x.attributes[k].size}:${x.attributes[k].normalized ? 1 : 0}:${bytes(x.attributes[k].array)}`).join("|");
  return `${part(g.tris)}#${g.groups.map((x) => `${x.slot},${x.start},${x.count}`).join(";")}#${part(g.lines)}`;
}
function dump(m: SourceMirror): string {
  const keys = [...new Set([...m.geometry.keys(), ...m.placements.keys()])].sort();
  return keys.map((k) => `${k}\n  ${m.geometry.has(k) ? geoKey(m.geometry.get(k)!) : "-"}\n  ${m.placements.has(k) ? bytes(m.placements.get(k)!) : "-"}`).join("\n");
}

function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const R = G(1), K1 = G(2), K2 = G(3), H = G(4), L = G(5);
const MESH = [G(10), G(11), G(12)];

describe("第六刀第四段：对账用的假引擎（第七节第 11、13 条）", () => {
  it("第 11 条：随机一百步 × 三个种子：A 每步跟上、B 每步丢了重拿、逐位一样；C 每七步跟一次和 B 比", () => {
    const stats: string[] = [];
    for (const seed of [11, 2026, 90210]) {
      const rnd = mulberry(seed);
      function pick<T>(xs: readonly T[]): T { return xs[Math.floor(rnd() * xs.length)]; }
      const wp = open(new Map([["manifest.json", MANIFEST]]), [], { sources: SRC, devChecks: true });
      let s = wp.begin({ name: "搭" });
      s.addAsset("definitions", R, { name: "根", scene: {} });
      s.addAsset("definitions", K1, { name: "容器一", definition_type: "empty" });
      s.addAsset("definitions", K2, { name: "容器二", definition_type: "empty" });
      s.addAsset("definitions", H, { name: "硬", definition_type: "brep" });
      s.addAsset("layers", L, { name: "层" });
      MESH.forEach((g, i) => { s.addAsset("definitions", g, { name: `块${i}`, definition_type: "mesh" }); tri(s, g, i * 1e5); });
      let partN = 1;
      const owners = [R, K1, K2, H];
      s.addPart(R, { guid: P(partN++), of: K1 }); s.addPart(R, { guid: P(partN++), of: K2, transform: { position: [5, 0, 0] } }); s.addPart(R, { guid: P(partN++), of: H });
      for (let i = 0; i < 8; i++) s.addPart(pick(owners), { guid: P(partN++), of: pick(MESH), transform: { position: [i, rnd(), 0] } });
      s.commit();
      let eyeOn = true, assetN = 100;
      const src = new WorkpieceSceneSource(wp, R, (l) => l === null || (l === L ? eyeOn : true));
      const A = new SourceMirror(), B = new SourceMirror(), C = new SourceMirror();
      const meshes = (): Guid[] => [...MESH, ...Array.from({ length: assetN - 100 }, (_, i) => G(100 + i)).filter((g) => wp.asset(g))];
      const rows = (): number[] => { const out: number[] = [], Pv = wp.parts; for (let r = 0; r < Pv.rows(); r++) if (Pv.alive(r)) out.push(r); return out; };
      const syncAll = (): void => { A.sync(src); B.lose(); B.sync(src); eq(dump(A), dump(B), `seed ${seed}`); };
      const kinds: Record<string, number> = {};
      const one = (f: (s: Step) => void): void => { const st = wp.begin({ name: "步" }); f(st); st.commit(); };
      const actions: [string, () => void][] = [
        ["挪部件", () => { const r = pick(rows()); one((st) => st.setPartCells("position", [r], [rnd() * 9, rnd() * 9, 0])); }],
        ["藏", () => { const r = pick(rows()); one((st) => st.setPartOverride(wp.parts.owner(r), wp.parts.guid(r), "display", rnd() < 0.5 ? { hidden: true } : undefined)); }],
        ["换层", () => { const r = pick(rows()); one((st) => st.setPartOverride(wp.parts.owner(r), wp.parts.guid(r), "display", rnd() < 0.5 ? { layer: { ref: L } } : undefined)); }],
        ["加部件（已有的）", () => one((st) => st.addPart(pick(owners), { guid: P(partN++), of: pick(meshes()), transform: { position: [rnd() * 9, 0, 0] } }))],
        ["加部件（新的）", () => { const g = G(assetN++); one((st) => { st.addAsset("definitions", g, { name: "新", definition_type: "mesh" }); tri(st, g, rnd() * 1e6); st.addPart(pick(owners), { guid: P(partN++), of: g }); }); }],
        ["删部件", () => { const r = pick(rows()); if (wp.parts.of(r) === K1 || wp.parts.of(r) === K2 || wp.parts.of(r) === H) return; one((st) => st.removePart(wp.parts.owner(r), wp.parts.guid(r))); }],
        ["改点", () => { const g = pick(meshes()); one((st) => st.setCells(g, "point", "position", [1], [Math.round(rnd() * 2e6), 0, 0])); }],
        ["改默认平滑", () => { const g = pick(meshes()); one((st) => st.setProperty(g, "smooth_default", { mode: pick(["hard", "smooth", "angle"]), angle: 30 })); }],
        ["换种类", () => { const g = pick(meshes()); one((st) => st.setProperty(g, "definition_type", wp.asset(g)!.property("definition_type") === "mesh" ? "brep" : "mesh")); }],
        ["撤销", () => { wp.undo(); }],
        ["重做", () => { wp.redo(); }],
        ["开着的一步退回再来", () => {
          const st = wp.begin({ name: "拖" }), r = pick(rows());
          st.setPartCells("position", [r], [rnd() * 9, 1, 0]); syncAll();
          st.rewind(); syncAll();
          st.setPartCells("position", [r], [rnd() * 9, 2, 0]); syncAll();
          st.commit();
        }],
        ["取消", () => { const st = wp.begin({ name: "拖" }); st.setPartCells("position", [pick(rows())], [rnd() * 9, 3, 0]); syncAll(); st.cancel(); }],
        ["眼睛", () => { eyeOn = !eyeOn; src.eyesChanged(); }],
        ["一步里改了又改回", () => {
          const r = pick(rows()), col = wp.parts.column("position"), was = [col[3 * r], col[3 * r + 1], col[3 * r + 2]];
          const st = wp.begin({ name: "来回" }); st.setPartCells("position", [r], [9, 9, 9]); syncAll(); st.setPartCells("position", [r], was); syncAll(); st.commit();
        }],
        ["孩子换先后", () => { const o = pick(owners), rs = wp.parts.rowsOf(o); if (rs.length < 2) return; one((st) => st.movePart(o, wp.parts.guid(rs[rs.length - 1]), o, wp.parts.guid(rs[0]))); }],
        ["先摆不在的再加上", () => { const g = G(assetN++); one((st) => st.addPart(pick(owners), { guid: P(partN++), of: g })); syncAll(); one((st) => { st.addAsset("definitions", g, { name: "后来的", definition_type: "mesh" }); tri(st, g); }); }],
        ["规矩拒收的一步", () => {
          const st = wp.begin({ name: "绕" });
          st.setPartCells("position", [pick(rows())], [7, 7, 7]);
          st.addPart(K1, { guid: P(partN++), of: R });   // 绕回根 = 规矩拒
          let refused = false;
          try { st.commit(); } catch { refused = true; }
          assert(refused, "该被拒");
          syncAll();
          if (wp.openSeq) st.cancel();
        }],
      ];
      syncAll(); C.sync(src);
      for (let i = 1; i <= 100; i++) {
        const [name, f] = actions[i <= actions.length ? i - 1 : Math.floor(rnd() * actions.length)];   // 先每样走一遍，再随机
        f(); kinds[name] = (kinds[name] ?? 0) + 1;
        syncAll();
        if (i % 7 === 0) { C.sync(src); eq(dump(C), dump(B), `seed ${seed} step ${i} C`); }
      }
      stats.push(`种子 ${seed}：${[...A.placements.values()].reduce((n, m) => n + m.length / 12, 0)} 个放置、${A.geometry.size} 份几何`);
      assert(Object.keys(kinds).length === actions.length, "每样都走到");
    }
    console.log(`    [第 11 条] ${stats.join("；")}`);
  });

  it("第 13 条：lose 之后 sync = 和之前一样（样本 + 手搭）", async () => {
    let n = 0;
    for (const dir of ["v1", "v3.5.0-4.2.0-8.0.0-2.0.0-1.3.0-1.6.0-1.0.0-3.0.0-1.0.0-1.3.0-1.0.0"]) for (const name of fs.readdirSync(`test/fixtures/format/${dir}`).filter((x) => /\.glb$/.test(x)).sort()) {
      let x: { doc: CatsupDocument; f: ProjectFile };
      try { x = await legacyToProject(fs.readFileSync(`test/fixtures/format/${dir}/${name}`)); } catch { continue; }
      let wp: Workpiece;
      try { wp = (await toWorkpiece(x.f, { sources: convertSources(), writtenBy: "t", devChecks: true })).wp; } catch { continue; }
      const src = new WorkpieceSceneSource(wp, x.doc.definitions[x.doc.rootIndex].guid), m = new SourceMirror();
      m.sync(src);
      const before = dump(m);
      m.lose(); eq(m.geometry.size + m.placements.size, 0);
      const r = m.sync(src);
      eq(r.all, true); eq(dump(m), before, name);
      eq(JSON.stringify(m.sync(src)), JSON.stringify({ geometry: [], placements: [], all: false }), "没变 = 什么都不拿");
      n++;
    }
    assert(n >= 10, `${n}`);
  });
});
