// test/workpiece-savepoint.test.ts —— 工件一步里的保存点（第六刀之三第二段）。created 2026-11-21 by Claude Opus 5.5（Catsup小弟）
// 施工单 ai-docs/20261121-knife6c-savepoint-workorder.md 第四节第 9–16、18 条。只用工件公开的面。
import { describe, it, eq, assert } from "./runner.mjs";
import { encode, freeze, open, type Changes, type EmbeddedKind, type Guid, type Step, type Workpiece } from "../lib/workpiece/index.ts";
import { PaintingWorkpiece, type PaintingData } from "../src/paint/kernel/src/backend/workpiece/painting-workpiece.ts";

const enc = new TextEncoder(), dec = new TextDecoder();
// 嵌着的画：照 test/workpiece.test.ts 那一份（编码 = 确定的 JSON）
function encodePainting(d: PaintingData): Uint8Array {
  const walk = (ns: PaintingData["nodes"]): unknown[] => ns.map((n) => ("children" in n ? { ...n, children: walk(n.children) } : { ...n, pixels: n.pixels ? { rect: n.pixels.rect, bytes: Array.from(n.pixels.bytes) } : null }));
  return enc.encode(JSON.stringify({ width: d.width, height: d.height, activeId: d.activeId ?? null, referenceLayerId: d.referenceLayerId ?? null, nodes: walk(d.nodes) }));
}
function decodePainting(b: Uint8Array): PaintingData {
  const d = JSON.parse(dec.decode(b));
  const walk = (ns: any[]): any[] => ns.map((n) => ("children" in n ? { ...n, children: walk(n.children) } : { ...n, pixels: n.pixels ? { rect: n.pixels.rect, bytes: Uint8ClampedArray.from(n.pixels.bytes) } : null }));
  return { ...d, nodes: walk(d.nodes) };
}
const ORA: EmbeddedKind = {
  format: "ora",
  async unfold(bytes, undo) { const d = decodePainting(bytes); const p = new PaintingWorkpiece({ undo, tree: { width: d.width, height: d.height }, onTokenLeak: () => {} }); p.load(d); return p; },
  fold(inner) { return Promise.resolve(encodePainting((inner as PaintingWorkpiece).exportData())); },
  close() {},
};
const EMPTY_ORA = encodePainting(new PaintingWorkpiece({ tree: { width: 8, height: 8 }, onTokenLeak: () => {} }).exportData());
const MANIFEST = enc.encode(`{"contract":7,"written_by":"hand","conventions":{"up":"+Z","length":"m","angle":"deg","color":"sRGB"}}`);
const G = (i: number): Guid => `00000000-0000-4000-c000-${i.toString(16).padStart(12, "0")}`;
const P = (i: number): Guid => `00000000-0000-4000-e000-${i.toString(16).padStart(12, "0")}`;
const ROOT = G(1), MESH = G(2), MAT = G(3), PNG = G(4), PAINT = G(5);

function sources() { let n = 0, t = 0; return { mintEtag: () => `e${++n}`, now: () => `2026-11-21T00:00:${String(++t % 60).padStart(2, "0")}Z` }; }
async function fresh(): Promise<Workpiece> {
  const files = new Map<string, Uint8Array>([["manifest.json", MANIFEST], [`workpiece/textures/${PAINT}/texture.json`, enc.encode(`{"_etag":"p1","_timestamp":"2026-11-12T08:00:00Z","name":"画"}`)], [`workpiece/textures/${PAINT}/image.ora`, EMPTY_ORA.slice()]]);
  const wp = open(files, [], { sources: sources(), embedded: [ORA], devChecks: true });
  const s = wp.begin({ name: "搭" });
  s.addAsset("definitions", ROOT, { name: "根", scene: {} });
  s.addAsset("definitions", MESH, { name: "块", definition_type: "mesh" });
  s.addGeometryKind(MESH, "point", 4, [{ info: { name: "position", type: "f64", width: 3 }, data: Float64Array.from([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]) }]);
  s.addAsset("materials", MAT, { name: "木头", color: [0.6, 0.4, 0.2] });
  s.addAsset("textures", PNG, { name: "图" });
  s.setBlob(PNG, { format: "png", bytes: Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]) });
  for (let i = 0; i < 4; i++) s.addPart(ROOT, { guid: P(i + 1), of: MESH, transform: { position: [i, 0, 0] } });
  s.commit();
  wp.need([PAINT]);
  for (let i = 0; i < 200 && wp.embeddedState(PAINT) !== "unfolded"; i++) await new Promise((r) => setTimeout(r, 0));
  eq(wp.embeddedState(PAINT), "unfolded", "painting unfolded");
  return wp;
}
async function save(wp: Workpiece): Promise<Map<string, Uint8Array>> { return new Map(await encode(freeze(wp, { writtenBy: "test" }))); }
function sameFiles(a: ReadonlyMap<string, Uint8Array>, b: ReadonlyMap<string, Uint8Array>): string | null {
  const ka = [...a.keys()].sort().join("|"), kb = [...b.keys()].sort().join("|");
  if (ka !== kb) return `files differ:\n  ${ka}\n  ${kb}`;
  for (const [k, v] of a) {
    const w = b.get(k)!;
    if (k.endsWith(".ora")) { if (oraShape(v) !== oraShape(w)) return `painting differs at ${k}: ${oraShape(v)} vs ${oraShape(w)}`; continue; }
    if (v.length !== w.length || v.some((x, i) => x !== w[i])) return `bytes differ at ${k}`;
  }
  return null;
}
/** 画比内容不比图层编号：取消里面的一步之后画画内核发号的计数不往回退（取消 / 退到开头本来就这样；施工记录第 8 项），编号会不一样。 */
function oraShape(b: Uint8Array): string {
  const d = JSON.parse(dec.decode(b));
  const ids: unknown[] = [];
  const walk = (ns: any[]): unknown[] => ns.map((n) => { ids.push(n.id); const { id: _id, ...rest } = n; return "children" in n ? { ...rest, children: walk(n.children) } : rest; });
  const nodes = walk(d.nodes);
  return JSON.stringify({ ...d, nodes, activeId: ids.indexOf(d.activeId), referenceLayerId: ids.indexOf(d.referenceLayerId) });
}
/** 开着的一步里看得到的样子（不开里面的令牌）：每个认得的 GUID 的 property、几何、blob、部件。 */
function look(wp: Workpiece, guids: readonly Guid[]): string {
  const out: string[] = [];
  for (const g of guids) {
    const a = wp.asset(g);
    if (!a) { out.push(`${g} -`); continue; }
    out.push(`${g} ${a.type} ${a.propertyNames().map((n) => `${n}=${JSON.stringify(a.property(n))}`).join(" ")}`);
    const geo = a.geometry;
    if (geo) for (const k of geo.kinds()) {
      const alive: number[] = []; for (let r = 0; r < geo.rows(k); r++) if (geo.alive(k, r)) alive.push(r);
      out.push(`  ${k} rows=${alive}`);
      for (const c of geo.columns(k)) { const col = geo.column(k, c.name), w = c.width ?? 1; out.push(`  ${k}.${c.name} ${alive.map((r) => Array.from({ length: w }, (_, j) => col[r * w + j]).join(",")).join(";")}`); }
    }
    if (a.blob) out.push(`  blob ${a.blob.format} ${Array.from(a.blob.bytes)}`);
    if (a.parts !== "unreadable") out.push(`  parts ${Array.from(a.parts).map((r) => `${r}:${wp.parts.guid(r)}>${wp.parts.of(r)}`).join(" ")}`);
  }
  return out.join("\n");
}
function canon(c: Changes | null): string {
  const rep = (_k: string, v: unknown): unknown => {
    if (v instanceof Map) return [...v.entries()].map(([k, x]) => [String(k), x]).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    if (v instanceof Set) return [...v].map(String).sort();
    if (ArrayBuffer.isView(v)) return Array.from(v as unknown as ArrayLike<number>).sort((a, b) => a - b);
    if (Array.isArray(v)) return v.map((x) => JSON.stringify(x, rep)).sort();
    return v;
  };
  return JSON.stringify(c, rep);
}
/** 退之前 / 之后每个 GUID 看得到的几样（核 rewind(k) 交回的清单正好是真变了的：property、blob、孩子先后两个方向都核，几何核不少报）。 */
interface Block { readonly props: Map<string, string>; readonly geo: string; readonly blob: string; readonly seq: string }
function blocks(wp: Workpiece, guids: readonly Guid[]): Map<Guid, Block | null> {
  const out = new Map<Guid, Block | null>();
  for (const g of guids) {
    const a = wp.asset(g);
    if (!a) { out.set(g, null); continue; }
    const props = new Map(a.propertyNames().map((n, i) => [n, `${i}:${JSON.stringify(a.property(n))}`] as [string, string]));   // 位置也算（Properties 的规矩：值变了或者在表里的位置变了）
    const geo = look(wp, [g]).split("\n").filter((l) => /^  \S+ rows=|^  \S+\.\S+ /.test(l)).join("\n");
    const blob = a.blob ? `${a.blob.format} ${Array.from(a.blob.bytes)}` : "";
    const seq = a.parts === "unreadable" ? "" : Array.from(a.parts).map((r) => wp.parts.guid(r)).join(",");
    out.set(g, { props, geo, blob, seq });
  }
  return out;
}
function reportProblems(ch: Changes, before: Map<Guid, Block | null>, after: Map<Guid, Block | null>): string[] {
  const bad: string[] = [], added = new Set(ch.added), removed = new Set(ch.removed);
  for (const [g, b] of before) {
    const n = after.get(g)!;
    if (!b || !n) { if (!b && n && !added.has(g)) bad.push(`${g} came back but not in added`); if (b && !n && !removed.has(g)) bad.push(`${g} gone but not in removed`); continue; }
    const a = ch.changed.get(g);
    const names = new Set([...b.props.keys(), ...n.props.keys()]);
    const diff = [...names].filter((x) => b.props.get(x) !== n.props.get(x)).sort();
    const told = [...(a?.properties ?? [])].sort();
    if (diff.join() !== told.join()) bad.push(`${g} properties: changed [${diff}] reported [${told}]`);
    if ((b.blob !== n.blob) !== (a?.blob ?? false)) bad.push(`${g} blob: changed ${b.blob !== n.blob} reported ${a?.blob ?? false}`);
    if ((b.seq !== n.seq) !== (a?.partsOrder ?? false)) bad.push(`${g} partsOrder: changed ${b.seq !== n.seq} reported ${a?.partsOrder ?? false}`);
    if (b.geo !== n.geo && !a?.geometry) bad.push(`${g} geometry changed but not reported`);
  }
  return bad;
}
function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
type Op = (s: Step) => void;
const throwsMsg = (f: () => unknown): string => { try { f(); } catch (e) { return (e as Error).message; } return ""; };

describe("工件的保存点（第六刀之三第二段）", () => {
  it("9 随机：六样数据一起写、立、退；退到第 k 个 = 它刚立好时；落定后在新工件上不立保存点重做留下来的写：存盘字节、清单、历史条数、撤销重做后的字节都一样（三个种子各 1000 步）", async () => {
    let sps = 0, rws = 0, refused = 0, cases = 0;
    for (const seed of [7, 2026, 31337]) {
      const rnd = mulberry(seed);
      let steps = 0;
      while (steps < 1000) {
        cases++;
        const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];
        const wp = await fresh();
        let newN = 100, partN = 100;
        const known = (): Guid[] => [ROOT, MESH, MAT, PNG, PAINT, ...Array.from({ length: newN - 100 }, (_, i) => G(100 + i))];
        const s = wp.begin({ name: "随机" });
        const kept: Op[] = [], marks: number[] = [], snaps: string[] = [], opens: string[] = [], lists: Guid[][] = [];
        const n = 20 + Math.floor(rnd() * 40);
        for (let i = 0; i < n; i++, steps++) {
          const x = rnd();
          if (x < 0.2) {
            const seq0 = wp.openSeq;
            const why = throwsMsg(() => s.savepoint());
            if (why) { assert(/inner step open/.test(why), `savepoint refused for: ${why}`); eq(s.savepoints, marks.length, "refused savepoint left the count"); refused++; continue; }
            eq(wp.openSeq, seq0, "savepoint is not a change");
            sps++; marks.push(kept.length); lists.push(known()); snaps.push(look(wp, lists[lists.length - 1])); opens.push(canon(wp.openChanges()));
            eq(s.savepoints, marks.length, "count");
            continue;
          }
          if (x < 0.3 && marks.length) {
            const k = 1 + Math.floor(rnd() * marks.length), seq0 = wp.openSeq, cs0 = wp.changeSeq;
            const all = [...new Set([...known(), ...lists[k - 1]])], bb = blocks(wp, all);
            const rch = s.rewind(k); rws++;
            eq(reportProblems(rch, bb, blocks(wp, all)).join("\n"), "", `seed ${seed} case ${cases} op ${i}: rewind(${k}) reports exactly what changed`);
            assert(wp.openSeq > seq0, "rewind(k) bumps openSeq"); eq(wp.changeSeq, cs0, "rewind(k) leaves changeSeq");
            kept.length = marks[k - 1]; marks.length = k; snaps.length = k; opens.length = k; lists.length = k;
            for (const g of known()) if (!lists[k - 1].includes(g)) eq(wp.asset(g), undefined, `${g} born after savepoint ${k} is gone`);
            { const now = look(wp, lists[k - 1]).split("\n"), was = snaps[k - 1].split("\n"); const d = now.map((l, j) => (l === was[j] ? null : `  now ${l}\n  was ${was[j]}`)).filter(Boolean); eq(d.join("\n"), "", `seed ${seed} case ${cases} op ${i}: rewind(${k}) = the moment savepoint ${k} was set (${now.length} vs ${was.length} lines)`); }
            eq(canon(wp.openChanges()), opens[k - 1], `seed ${seed} case ${cases} op ${i}: openChanges after rewind(${k})`);
            continue;
          }
          const rows = Array.from(wp.parts.rowsOf(ROOT));
          const ops: (() => Op | null)[] = [
            () => { const v = pick(["甲", "乙", undefined]); return (st) => st.setProperty(MAT, "name", v); },
            () => { const g = G(newN++); return (st) => { st.addAsset("materials", g, { name: "新" }); }; },
            () => { const gs = known().slice(5).filter((g) => wp.asset(g)); if (!gs.length) return null; const g = pick(gs); return (st) => st.removeAsset(g); },
            () => { const r = Math.floor(rnd() * 4), v = [rnd(), rnd(), 0]; return (st) => st.setCells(MESH, "point", "position", [r], v); },
            () => { const b = Uint8Array.from([0x89, 0x50, Math.floor(rnd() * 255)]); return (st) => st.setBlob(PNG, { format: "png", bytes: b }); },
            () => (st) => { (st.inner(PAINT) as PaintingWorkpiece).layerTree!.addLayer("x"); },
            () => { const g = P(partN++), of = pick([MESH, MAT]), x = rnd(); return (st) => { st.addPart(ROOT, { guid: g, of, transform: { position: [x, 0, 0] } }); }; },
            () => { if (!rows.length) return null; const g = wp.parts.guid(pick(rows)); return (st) => st.removePart(ROOT, g); },
            () => { if (!rows.length) return null; const r = pick(rows), v = [rnd(), rnd(), rnd()]; return (st) => st.setPartCells("position", [r], v); },
            () => { if (rows.length < 2) return null; const a = wp.parts.guid(rows[rows.length - 1]), b = wp.parts.guid(rows[0]); return (st) => st.movePart(ROOT, a, ROOT, b); },
          ];
          const op = pick(ops)();
          if (!op) continue;
          const before = look(wp, known());
          try { op(s); kept.push(op); }
          catch { eq(look(wp, known()), before, "a refused write left everything"); }
        }
        const end = rnd() < 0.8 ? "commit" : "cancel";
        let ch = "";
        if (end === "commit") ch = canon(s.commit()); else s.cancel();
        const b = await fresh();
        const t = b.begin({ name: "随机" });
        for (const op of kept) op(t);
        const ch2 = end === "commit" ? canon(t.commit()) : (t.cancel(), "");
        const where = `seed ${seed} case ${cases} (${end}, ${kept.length} writes kept)`;
        eq(ch, ch2, `${where}: change list`);
        eq(wp.history.length, b.history.length, `${where}: history count`);
        { const sa = await save(wp), sb = await save(b), bad = sameFiles(sa, sb); eq(bad, null, `${where}: saved bytes`); }
        if (end === "commit") {
          wp.undo(); b.undo();
          eq(sameFiles(await save(wp), await save(b)), null, `${where}: after undo`);
          wp.redo(); b.redo();
          eq(sameFiles(await save(wp), await save(b)), null, `${where}: after redo`);
        }
      }
    }
    console.log(`    [9] ${cases} cases, ${sps} savepoints, ${rws} rewinds, ${refused} savepoints refused (inner step open)`);
    assert(sps > 150 && rws > 80, `coverage: ${cases} cases, ${sps} savepoints, ${rws} rewinds, ${refused} refused (inner open)`);
  });

  it("10 写一格、立、写回原值、落定：不进历史、etag 不变、没改过", async () => {
    const wp = await fresh();
    const h = wp.history.length, etag = wp.asset(MAT)!.etag, dirty = wp.isDirty();
    const s = wp.begin({ name: "来回" });
    s.setProperty(MAT, "name", "铁"); s.savepoint(); s.setProperty(MAT, "name", "木头"); s.commit();
    eq(wp.history.length, h, "no history entry"); eq(wp.asset(MAT)!.etag, etag, "etag kept"); eq(wp.isDirty(), dirty, "dirty unchanged");
  });

  it("11 行号：保存点之前加的部件之后删、退回 = 行还在、行号一样；之后加的退回就没了，再加拿到一样的行号", async () => {
    const wp = await fresh();
    const s = wp.begin({ name: "行" });
    const r1 = s.addPart(ROOT, { guid: P(50), of: MESH });
    s.savepoint();
    s.removePart(ROOT, P(50));
    s.rewind(1);
    eq(wp.parts.rowOf(ROOT, P(50)), r1, "row back with the same id");
    const r2 = s.addPart(ROOT, { guid: P(51), of: MESH });
    s.rewind(1);
    eq(wp.parts.rowOf(ROOT, P(51)), undefined, "added after = gone");
    const r3 = s.addPart(ROOT, { guid: P(52), of: MESH });
    eq(r3, r2, "same row id again");
    s.savepoint();
    s.addPart(ROOT, { guid: P(53), of: MESH }); s.removePart(ROOT, P(53));
    const ch = s.rewind(2);
    eq(ch.changed.get(ROOT)?.partsOrder ?? false, false, "added and removed after the savepoint: the order of ROOT did not change");
    s.commit();
  });

  it("12 加一个 asset、立、再加部件 / 几何 / property、退：asset 在、别的没了、依赖图里没有它的引用", async () => {
    const wp = await fresh();
    const N = G(60), s = wp.begin({ name: "新" });
    s.addAsset("definitions", N, { name: "新块", definition_type: "mesh" });
    s.savepoint();
    const at = look(wp, [N, ROOT]);
    s.addPart(N, { guid: P(60), of: MESH });
    s.addPart(ROOT, { guid: P(61), of: N });
    s.addGeometryKind(N, "point", 1, [{ info: { name: "position", type: "f64", width: 3 }, data: Float64Array.from([1, 2, 3]) }]);
    s.setProperty(N, "smooth_default", { mode: "hard" });
    s.rewind(1);
    eq(look(wp, [N, ROOT]), at, "as at the savepoint");
    eq([...wp.refs.from(N)].length, 0, "nothing from it"); eq([...wp.refs.to(N)].length, 0, "nothing to it");
    s.commit();
    assert(wp.asset(N), "asset committed");
  });

  it("13 推拉的样子：一万行，立一次，然后「改三格、退」一千遍；退完的内容和立的时候一样，落定后撤销重做字节一样", async () => {
    const wp = await fresh();
    const s0 = wp.begin({ name: "大" });
    s0.addRows(MESH, "point", 10000 - 4);
    s0.commit();
    const a = await save(wp);
    const s = wp.begin({ name: "拖" });
    s.savepoint();
    const at = look(wp, [MESH]);
    const t0 = performance.now();
    for (let i = 0; i < 1000; i++) { s.setCells(MESH, "point", "position", [i, i + 1, i + 2], [i, 1, 2, 3, 4, 5, 6, 7, 8]); s.rewind(1); }
    const ms = performance.now() - t0;
    eq(look(wp, [MESH]), at, "back to the savepoint");
    s.setCells(MESH, "point", "position", [5], [9, 9, 9]);
    s.commit();
    const b = await save(wp);
    wp.undo(); eq(sameFiles(await save(wp), a), null, "undo");
    wp.redo(); eq(sameFiles(await save(wp), b), null, "redo");
    console.log(`    [13] 1000 × (3 cells + rewind(1)) on 10k rows: ${ms.toFixed(1)} ms`);
  });

  it("14 同一格在十个保存点之间改：落定后和只改一次一样（历史条数、撤销 / 重做后的字节）", async () => {
    const a = await fresh(), b = await fresh();
    const s = a.begin({ name: "改" });
    for (let i = 0; i < 10; i++) { s.setProperty(MAT, "name", `第${i}`); s.savepoint(); }
    s.setProperty(MAT, "name", "最后"); s.commit();
    const t = b.begin({ name: "改" }); t.setProperty(MAT, "name", "最后"); t.commit();
    eq(a.history.length, b.history.length, "history count");
    eq(sameFiles(await save(a), await save(b)), null, "saved");
    a.undo(); b.undo(); eq(sameFiles(await save(a), await save(b)), null, "undo");
    a.redo(); b.redo(); eq(sameFiles(await save(a), await save(b)), null, "redo");
  });

  it("15 里面的画开着一步：立 = 抛，什么都没动", async () => {
    const wp = await fresh();
    const s = wp.begin({ name: "画" });
    (s.inner(PAINT) as PaintingWorkpiece).layerTree!.addLayer("x");
    const seq = wp.openSeq, oc = canon(wp.openChanges());
    const msg = throwsMsg(() => s.savepoint());
    assert(/inner step open/.test(msg), `throws: ${msg}`);
    eq(s.savepoints, 0, "none set"); eq(wp.openSeq, seq, "openSeq"); eq(canon(wp.openChanges()), oc, "open changes");
    s.cancel();
  });

  it("15b 画里的一步收尾了之后再退：画回到立的时候，落定后和什么都没做一样", async () => {
    const wp = await fresh(), plain = await fresh();
    const s = wp.begin({ name: "画" });
    s.setProperty(MAT, "name", "甲");
    s.savepoint();
    (s.inner(PAINT) as PaintingWorkpiece).layerTree!.addLayer("x");
    const oc = canon(wp.openChanges());
    s.rewind(1);
    eq(canon(wp.openChanges()), oc, "open changes: an open inner step is not in them, before or after");
    eq(s.savepoint(), 2, "inner step gone: savepoint allowed again (savepoint 1 is kept, so this is 2)");
    s.cancel();
    eq(sameFiles(await save(wp), await save(plain)), null, "painting as before");
    const t = wp.begin({ name: "画" });
    t.savepoint();
    (t.inner(PAINT) as PaintingWorkpiece).layerTree!.addLayer("y");
    t.rewind(1); t.commit();
    eq(wp.history.length, plain.history.length, "nothing committed");
    eq(sameFiles(await save(wp), await save(plain)), null, "after commit: painting as before");
  });

  it("16 号：立不加 openSeq / changeSeq；退到 k 加 openSeq 不加 changeSeq；两个保存点退到 5 = 抛；落定之后立 = 抛", async () => {
    const wp = await fresh();
    const s = wp.begin({ name: "号" });
    s.setProperty(MAT, "name", "甲");
    const os = wp.openSeq, cs = wp.changeSeq;
    eq(s.savepoint(), 1, "first = 1"); eq(s.savepoint(), 2, "second = 2");
    eq(wp.openSeq, os, "savepoint leaves openSeq"); eq(wp.changeSeq, cs, "savepoint leaves changeSeq");
    const before = look(wp, [MAT]);
    assert(/no savepoint 5/.test(throwsMsg(() => s.rewind(5))), "rewind(5) throws");
    eq(s.savepoints, 2, "untouched count"); eq(wp.openSeq, os, "untouched openSeq"); eq(look(wp, [MAT]), before, "untouched");
    s.setProperty(MAT, "name", "乙");
    const os2 = wp.openSeq;
    const ch = s.rewind(1);
    assert(wp.openSeq > os2, "rewind(1) bumps openSeq"); eq(wp.changeSeq, cs, "not changeSeq");
    eq(ch.changed.has(MAT), true, "rewind(1) reports MAT (乙 → 甲)");
    eq(wp.asset(MAT)!.property("name"), "甲", "value at savepoint 1");
    s.commit();
    assert(throwsMsg(() => s.savepoint()) !== "", "savepoint after commit throws");
  });

  it("18 这一步里新生的 asset 和几何，立了之后改、退：是立的时候的值", async () => {
    const wp = await fresh();
    const N = G(70), s = wp.begin({ name: "新生" });
    s.addAsset("definitions", N, { name: "新", definition_type: "mesh" });
    s.addGeometryKind(N, "point", 2, [{ info: { name: "position", type: "f64", width: 3 }, data: Float64Array.from([1, 1, 1, 2, 2, 2]) }]);
    s.savepoint();
    const at = look(wp, [N]);
    s.setCells(N, "point", "position", [0], [9, 9, 9]); s.setProperty(N, "name", "改了"); s.addRows(N, "point", 3);
    s.rewind(1);
    eq(look(wp, [N]), at, "values at the savepoint");
    s.commit();
  });
});
