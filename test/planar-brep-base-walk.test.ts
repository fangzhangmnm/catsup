// test/planar-brep-base-walk.test.ts —— 随机叫 planar-brep 底座的原子和并点（BRep 工单第 31 刀）。
// created 2026-12-25 by Claude Code（BRep 工单第 31 刀）。
// 每一下一段：先从表上扫出一份样子（Shape，不经底座），照每一样的定义算出该成还是该拒、做完该是什么样，再叫底座，拿做完的表对。
//   · 该拒的抛、抛了每一格没变；该成的不许拒。
//   · 每一段关的时候，几何类型的规矩「只查碰过的行」和「整份查」各跑一遍，结论要一样。
//   · 别的列：清掉的引用照 cleared.was 填回去 = 这一下之前的样子（死行的格也算；结算机的 carry 就靠这一条）。
//   · 面包围盒（第 34 刀）每一段之后补一次：和从头算的一样，随机问一块和全扫一样。
//   · 撤销、重做、取消之后每一格和当时的照片一样；最后拆到空；几份存了再开。
import { covered, walkSeeds } from "./walk-share.ts";
import { describe, it, eq, assert } from "./runner.mjs";
import { inspectDocument, savedFiles } from "./document-file-kit.ts";
import { memoryFiles } from "../src/catsup-file/index.ts";
import { STANDARD_REGISTRATIONS } from "../src/document-model/document/index.ts";
import { PLANAR_BREP_GEOMETRY_TYPE } from "../src/document-model/geometry-type/index.ts";
import { seededRandom } from "../src/utilities/exact-math/random.ts";
import { mergePoints, readPlanarBrep, type CornerSlot, type FaceLoops, type Grid, type LoopSpec, type PlanarBrepWrite, type Reference } from "../src/systems/planar-brep/index.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { faceBoxesOf } from "../src/derived-data/of-document.ts";
import { askFaces, facesAgree, someBox } from "./face-boxes-kit.ts";
import { addNotes, bench, DOMAINS, G, indexColumn, J, marks, photo, PLANE, rows, same, samePhoto, sameReads, up, type Bench } from "./planar-brep-base-kit.ts";

// ---- 从表上扫出来的样子
interface Step { readonly corner: number; readonly point: number; readonly edge: number }
interface FaceShape { outer: Step[]; readonly holes: Map<number, Step[]> }
interface Shape { readonly points: Set<number>; readonly edges: Map<number, readonly [number, number]>; readonly faces: Map<number, FaceShape> }
function scan(b: Bench): Shape {
  const table = (d: string) => b.d.reader.table(G, d)!, live = (d: string) => { const t = table(d); return Array.from({ length: t.end }, (_, i) => i).filter((i) => t.alive(i)); };
  const ends = table("edge").column("point"), cp = table("corner").column("point"), cn = table("corner").column("next"), ce = table("corner").column("edge");
  const ring = (first: number): Step[] => { const out: Step[] = []; let c = first; do { out.push({ corner: c, point: cp[c], edge: ce[c] }); c = cn[c]; } while (c !== first && out.length < 9999); return out; };
  const faces = new Map(live("face").map((f): [number, FaceShape] => [f, { outer: ring(table("face").column("corner")[f]), holes: new Map() }]));
  for (const h of live("hole")) faces.get(table("hole").column("face")[h])!.holes.set(h, ring(table("hole").column("corner")[h]));
  return { points: new Set(live("point")), edges: new Map(live("edge").map((e) => [e, [ends[2 * e], ends[2 * e + 1]]])), faces };
}
const ringsOf = (f: FaceShape): Step[][] => [f.outer, ...f.holes.values()];
const between = (s: Shape, a: number, b: number): number => { for (const [e, [x, y]] of s.edges) if ((x === a && y === b) || (x === b && y === a)) return e; return -1; };
/** 圈写成一句：每个位置的角、点、边，从最小的角起。没写角的行（新角）= 只比点和边，由叫的人把行填上。 */
const ringText = (r: readonly Step[]): string => { const k = r.reduce((m, x, i) => (x.corner < r[m].corner ? i : m), 0); return [...r.slice(k), ...r.slice(0, k)].map((x) => `${x.corner}@${x.point}/${x.edge}`).join(" "); };
const shapeText = (s: Shape): string => [
  `points ${up(s.points)}`, `edges ${[...s.edges].sort(([a], [b]) => a - b).map(([e, x]) => `${e}:${x}`).join(" ")}`,
  ...[...s.faces].sort(([a], [b]) => a - b).map(([f, x]) => `face ${f} (${ringText(x.outer)}) ${[...x.holes].sort(([a], [b]) => a - b).map(([h, r]) => `hole ${h} (${ringText(r)})`).join(" ")}`),
].join("\n");
const copy = (s: Shape): Shape => ({ points: new Set(s.points), edges: new Map(s.edges), faces: new Map([...s.faces].map(([f, x]) => [f, { outer: [...x.outer], holes: new Map([...x.holes].map(([h, r]) => [h, [...r]])) }])) });

// ---- 照定义算：该拒 = 交回一句话，该成 = 把 s 改成做完的样子
function joinOn(s: Shape, points: readonly number[]): string | null {
  if (new Set(points).size !== points.length) return "twice";
  for (const p of points) {
    if (!s.points.has(p)) return "dead";
    const two = [...s.edges].filter(([, x]) => x.includes(p)).sort(([a], [b]) => a - b);
    if (two.length !== 2) return "degree";
    const [[kept, k], [removed, r]] = two, x = k[0] === p ? k[1] : k[0], y = r[0] === p ? r[1] : r[0];
    if (between(s, x, y) >= 0) return "edge";
    for (const f of s.faces.values()) for (const ring of ringsOf(f)) {
      const turning = ring.some((c, i) => c.point === p && c.edge === ring[(i + ring.length - 1) % ring.length].edge), left = ring.filter((c) => c.point !== p);
      if (turning) return "turn";
      if (left.length < 3) return "short";
      ring.splice(0, ring.length, ...left.map((c) => (c.edge === removed ? { ...c, edge: kept } : c)));
    }
    s.edges.set(kept, k[0] === p ? [y, k[1]] : [k[0], y]); s.edges.delete(removed); s.points.delete(p);
  }
  return null;
}
/** 换圈。新角、新洞、新面先拿 −1、−2… 当行号，成了之后由叫的人换成交回来的行。 */
function loopsOn(s: Shape, faces: readonly FaceLoops[], removeFaces: readonly number[]): string | null {
  let fresh = -1;
  const old = new Map<number, Step>(), ringAt = new Map<number, Step[]>(), named = [...faces.map((f) => f.face).filter((f) => f !== -1), ...removeFaces];
  for (const f of s.faces.values()) for (const r of ringsOf(f)) for (const c of r) { old.set(c.corner, c); ringAt.set(c.corner, r); }
  if (new Set(named).size !== named.length || named.some((f) => !s.faces.has(f))) return "faces";
  const holeOwner = new Map([...s.faces].flatMap(([f, x]) => [...x.holes.keys()].map((h) => [h, f] as const)));
  const holes = faces.flatMap((f) => [...(f.holes ?? []).map((h) => h.hole).filter((h) => h !== -1), ...(f.dropHoles ?? [])]);
  if (new Set(holes).size !== holes.length || holes.some((h) => !named.includes(holeOwner.get(h) ?? -9))) return "holes";
  if (faces.some((f) => (f.dropHoles ?? []).some((h) => holeOwner.get(h) !== f.face))) return "holes";
  const loop = (spec: LoopSpec): Step[] | null => {
    if ("loop" in spec) { const r = ringAt.get(spec.loop); return r ? [...r] : null; }
    const at = spec.corners.map((x) => ("keep" in x ? { corner: x.keep, point: old.get(x.keep)?.point ?? -9 } : "move" in x ? { corner: x.move, point: x.to } : { corner: fresh--, point: x.point }));
    const ring = at.map((x, i) => ({ ...x, edge: between(s, x.point, at[(i + 1) % at.length].point) }));
    return ring.length >= 3 && ring.every((x) => x.edge >= 0 && s.points.has(x.point) && (x.corner < 0 || old.has(x.corner))) ? ring : null;
  };
  const made = faces.map((f) => ({ f, outer: f.outer && loop(f.outer), holes: (f.holes ?? []).map((h) => loop(h.loop)) }));
  if (made.some((m) => m.outer === null || m.holes.includes(null))) return "ring";
  for (const h of holes) s.faces.get(holeOwner.get(h)!)!.holes.delete(h);
  for (const f of removeFaces) s.faces.delete(f);
  let newFace = -1, newHole = -1;
  for (const { f, outer, holes: rings } of made) {
    const x: FaceShape = f.face === -1 ? { outer: [], holes: new Map() } : s.faces.get(f.face)!;
    if (f.face === -1) s.faces.set(newFace--, x);
    if (outer) x.outer = outer;
    rings.forEach((r, i) => { const h = f.holes![i].hole; x.holes.set(h === -1 ? newHole-- : h, r!); });
  }
  const used = [...s.faces.values()].flatMap(ringsOf).flat().map((c) => c.corner);
  if (new Set(used).size !== used.length) return "corner twice";
  for (const f of s.faces.values()) { const seen = new Map<number, Step[]>(); for (const r of ringsOf(f)) for (const c of r) { if (seen.has(c.point) && seen.get(c.point) !== r) return "shared"; seen.set(c.point, r); } }
  return null;
}
/** 并点只比带方向的边：一圈 = 它每一步从哪走到哪（可以重复）。两圈接起来的接法不影响它，再并也不影响。 */
type Steps = readonly (readonly [number, number])[];
interface Flat { readonly points: Set<number>; readonly pairs: Set<string>; readonly faces: Map<number, { outer: Steps; holes: Map<number, Steps> }> }
const pair = (a: number, b: number): string => (a < b ? `${a}-${b}` : `${b}-${a}`);
const steps = (r: readonly Step[]): Steps => r.map((c, i) => [c.point, r[(i + 1) % r.length].point] as const);
const flat = (s: Shape): Flat => ({ points: new Set(s.points), pairs: new Set([...s.edges.values()].map(([a, b]) => pair(a, b))), faces: new Map([...s.faces].map(([f, x]) => [f, { outer: steps(x.outer), holes: new Map([...x.holes].map(([h, r]) => [h, steps(r)])) }])) });
const flatText = (s: Flat): string => { const t = (r: Steps) => r.map((x) => x.join(">")).sort().join(" "); return [up(s.points), [...s.pairs].sort(), ...[...s.faces].sort(([a], [b]) => a - b).map(([f, x]) => `face ${f} (${t(x.outer)}) ${[...x.holes].sort(([a], [b]) => a - b).map(([h, r]) => `hole ${h} (${t(r)})`)}`)].join("\n"); };
function mergeOn(s: Flat, from: number, into: number): void {
  const to = (p: number): number => (p === from ? into : p), squeeze = (r: Steps): Steps => r.map(([a, b]) => [to(a), to(b)] as const).filter(([a, b]) => a !== b), passes = (r: Steps, p: number): boolean => r.some(([a]) => a === p);
  for (const [f, x] of [...s.faces]) {
    const wasAtInto = [...x.holes].find(([, r]) => passes(r, into))?.[0];
    x.outer = squeeze(x.outer);
    if (x.outer.length < 3) { s.faces.delete(f); continue; }
    for (const [h, r] of [...x.holes]) { const left = squeeze(r); if (left.length < 3) x.holes.delete(h); else x.holes.set(h, left); }
    const meet = [...x.holes].filter(([, r]) => passes(r, into));
    if (passes(x.outer, into)) for (const [h, r] of meet) { x.outer = [...x.outer, ...r]; x.holes.delete(h); }
    else if (meet.length === 2) { x.holes.set(wasAtInto!, meet.flatMap(([, r]) => [...r])); x.holes.delete(meet.find(([h]) => h !== wasAtInto)![0]); }
  }
  s.points.delete(from);
  const pairs = [...s.pairs].map((x) => x.split("-").map(Number)).filter(([a, b]) => to(a) !== to(b)).map(([a, b]) => pair(to(a), to(b)));
  s.pairs.clear(); for (const x of pairs) s.pairs.add(x);
}

// ---- 结构列之外的列：现在每一格（死行也在内）
const STRUCTURE = new Set(PLANAR_BREP_GEOMETRY_TYPE.truthColumns.map((c) => `${c.domain}.${c.column}`));
function otherCells(b: Bench): Map<string, number[]> {
  const out = new Map<string, number[]>();
  for (const d of b.d.reader.domains(G)) { const t = b.d.reader.table(G, d)!; for (const c of t.columns()) if (!STRUCTURE.has(`${d}.${c.name}`)) out.set(`${d}.${c.name}`, Array.from(t.column(c.name))); }
  return out;
}
/** 清过的格照 was 填回去，原来有的行每一格都和之前一样。 */
function restores(b: Bench, before: Map<string, number[]>, cleared: readonly Reference[], at: string): void {
  const now = otherCells(b);
  for (const r of cleared) {
    const width = b.d.reader.table(G, r.domain)!.columns().find((c) => c.name === r.column)!.tuple_size ?? 1, cells = now.get(`${r.domain}.${r.column}`)!, i = r.index * width + r.part;
    eq(cells[i], -1, `${at}：清过的格是 −1`); eq(b.d.reader.table(G, r.of)!.alive(r.was), false, `${at}：原来指的行没了`);
    cells[i] = r.was;
  }
  for (const [name, old] of before) eq(J(now.get(name)!.slice(0, old.length)), J(old), `${at}：${name} 填回去和之前不一样`);
}

const count: Record<string, number> = {};
const tally = (what: string): void => { count[what] = (count[what] ?? 0) + 1; };

function walk(b: Bench, seed: number, length: number): void {
  const rnd = seededRandom(seed), int = (n: number): number => Math.floor(rnd() * n), some = <T>(xs: readonly T[]): T => xs[int(xs.length)], maybe = (p: number): boolean => rnd() < p;
  const grid = (): Grid => [int(4000), int(4000), int(9)];
  b.run((w) => {
    for (const [d, of] of [["point", "face"], ["edge", "corner"], ["corner", "edge"], ["face", "hole"], ["hole", "point"], ["corner", "corner"]] as const) w.ensureColumn(d, indexColumn(`to_${of}`, of, 2));
    for (const d of ["point", "edge", "face"] as const) w.ensureColumn(d, marks("selected"));
  });
  addNotes(b, [[-1, -1], [-1, -1], [-1, -1]], [-1, -1, -1]);

  let cleared: readonly Reference[] = [];
  /** 一下：expect = 该拒的话；action 交回清掉的引用（列的值由它自己写的 = null）；after = 做完的样子对不对。 */
  const attempt = (w: PlanarBrepWrite, at: string, kind: string, refused: string | null, action: () => readonly Reference[] | null): void => {
    const old = photo(b.d), before = otherCells(b);
    let error: unknown = null, out: readonly Reference[] | null = null;
    try { out = action(); } catch (e) { error = e; }
    if (refused !== null) { assert(error instanceof Error && error.message.startsWith("planar_brep."), `${at} ${kind} 该拒（${refused}），得到 ${String(error)}`); samePhoto(photo(b.d), old, `${at} ${kind} 拒了之后，照片`); tally(`${kind} 拒`); return; }
    if (error) throw new Error(`${at} ${kind} 该成，抛了 ${String((error as Error).stack)}`);
    tally(`${kind} 成`);
    if (out) { restores(b, before, out, `${at} ${kind}`); cleared = out; }
  };
  const matches = (want: Shape, at: string): void => { const got = shapeText(scan(b)), text = shapeText(want); if (got !== text) throw new Error(`${at}：做完的样子不对\n期望\n${text}\n实得\n${got}`); };

  const op = (w: PlanarBrepWrite, at: string): void => {
    const s = scan(b), points = [...s.points], edges = [...s.edges.keys()], faces = [...s.faces.keys()], x = rnd(), few = points.length < 12;
    const holes = [...s.faces.values()].flatMap((f) => [...f.holes.keys()]), corners = [...s.faces.values()].flatMap(ringsOf).flat().map((c) => c.corner);
    /** 缺的边顺手加上（不算这一下）。 */
    const joinUp = (ring: readonly number[]): void => { ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]; if (p !== q && w.edgeBetween(p, q) < 0) { const e = w.addEdges([p, q]); s.edges.set(e, [p, q]); } }); };
    const loops = (kind: string, spec: readonly FaceLoops[], remove: readonly number[] = []): void => {
      const want = copy(s), refused = loopsOn(want, spec, remove);
      attempt(w, at, kind, refused, () => {
        const out = w.setLoops(spec, remove);
        // 把 −1、−2… 换成交回来的行：新面、新洞、新角各照先后
        const faceRow = new Map<number, number>(), holeRow = new Map<number, number>(), cornerRow = new Map<number, number>();
        spec.forEach((f, i) => {
          if (f.face === -1) faceRow.set(-1 - faceRow.size, out.faces[i]); else eq(out.faces[i], f.face);
          (f.holes ?? []).forEach((h, j) => { if (h.hole === -1) holeRow.set(-1 - holeRow.size, out.holes[i][j]); else eq(out.holes[i][j], h.hole); });
          const given = [f.outer, ...(f.holes ?? []).map((h) => h.loop)].filter((l) => l !== undefined && "corners" in l) as { corners: readonly CornerSlot[] }[];
          eq(out.corners[i].length, given.length, at);
          given.forEach((l, j) => l.corners.forEach((c, k) => { const row = out.corners[i][j][k]; if ("point" in c) cornerRow.set(-1 - cornerRow.size, row); else eq(row, "keep" in c ? c.keep : c.move); }));
        });
        const real = (r: Step[]): Step[] => r.map((c) => ({ ...c, corner: c.corner < 0 ? cornerRow.get(c.corner)! : c.corner }));
        const shape: Shape = { ...want, faces: new Map([...want.faces].map(([f, y]) => [f < 0 ? faceRow.get(f)! : f, { outer: real(y.outer), holes: new Map([...y.holes].map(([h, r]) => [h < 0 ? holeRow.get(h)! : h, real(r)])) }])) };
        matches(shape, at);
        const left = new Set([...shape.faces.values()].flatMap(ringsOf).flat().map((c) => c.corner)), leftHoles = new Set([...shape.faces.values()].flatMap((f) => [...f.holes.keys()]));
        same(out.removedCorners, up(corners.filter((c) => !left.has(c))), at); same(out.removedHoles, up(holes.filter((h) => !leftHoles.has(h))), at);
        spec.forEach((f, i) => { if (f.outer && f.face !== -1) assert(!left.has(first.get(f.face)!) || !shape.faces.get(out.faces[i])!.outer.some((c) => c.corner === first.get(f.face)) || w.outer(out.faces[i]) === first.get(f.face), `${at}：首角还在就不动`); });
        return out.cleared;
      });
    };
    const first = new Map(faces.map((f) => [f, w.outer(f)]));
    const keep = (r: readonly Step[]): CornerSlot[] => r.map((c) => ({ keep: c.corner }));

    /** 铺一片：几个新点围一张面，带几个洞。 */
    const patch = (): void => {
      const sizes = [3 + int(4), ...Array.from({ length: int(4) }, () => 3 + int(3))], rings = sizes.map((n) => { const p = w.addPoints(Array.from({ length: n }, grid).flat(), -1), ring = Array.from({ length: n }, (_, i) => p + i); for (const q of ring) s.points.add(q); joinUp(ring); return ring; });
      const spec = (ring: readonly number[]): LoopSpec => ({ corners: ring.map((point) => ({ point })) });
      loops("铺一片", [{ face: -1, outer: spec(rings[0]), holes: rings.slice(1).map((ring) => ({ hole: -1, loop: spec(ring) })), plane: PLANE, frontClockwise: false }]);
    };
    if (few || (x < 0.05 && points.length < 40)) patch();
    else if (x < 0.07) { attempt(w, at, "加点", null, () => { const n = 1 + int(5), xs = Array.from({ length: n }, grid), p = w.addPoints(xs.flat(), -1); s.points.add(p); for (let i = 1; i < n; i++) s.points.add(p + i); matches(s, at); xs.forEach((g, i) => same(w.position(p + i), g)); return []; }); }
    else if (x < 0.1) { const p = some(points), bad = maybe(0.2), g = grid(); attempt(w, at, "挪点", bad ? "grid" : null, () => { w.movePoints([p], bad ? [0, 0, 0.25] : g); same(w.position(p), g); matches(s, at); return []; }); }
    else if (x < 0.14) { const loose = points.filter((p) => ![...s.edges.values()].some((e) => e.includes(p))), ps = [...new Set([some(points), ...loose.slice(0, 3)].filter((_, i) => i > 0 || !loose.length || maybe(0.3)))]; attempt(w, at, "删点", ps.some((p) => [...s.edges.values()].some((e) => e.includes(p))) ? "edges" : null, () => { const out = w.removePoints(ps); for (const p of ps) s.points.delete(p); matches(s, at); return out; }); }
    else if (x < 0.19) { const p = some(points), q = some(points); attempt(w, at, "加边", p === q || between(s, p, q) >= 0 ? "pair" : null, () => { s.edges.set(w.addEdges([p, q]), [p, q]); matches(s, at); return []; }); }
    else if (x < 0.23 && edges.length) { const es = [...new Set([some(edges), some(edges)])]; attempt(w, at, "删边", es.some((e) => [...s.faces.values()].flatMap(ringsOf).flat().some((c) => c.edge === e)) ? "used" : null, () => { const out = w.removeEdges(es); for (const e of es) s.edges.delete(e); matches(s, at); return out; }); }
    else if (x < 0.31 && edges.length) {
      const cut = [...new Set(Array.from({ length: 1 + int(3) }, () => some(edges)))].map((edge) => ({ edge, positions: Array.from({ length: int(4) }, grid) }));
      attempt(w, at, "切边", null, () => {
        const out = w.splitEdges(cut);
        cut.forEach(({ edge }, i) => {
          const [a, z] = s.edges.get(edge)!, made = out[i];
          eq(made.length, cut[i].positions.length);
          made.forEach(({ point, edge: e }, j) => { s.points.add(point); s.edges.set(e, [point, made[j + 1]?.point ?? z]); same([w.position(point), w.group(point)], [cut[i].positions[j], w.group(a)]); });
          if (made.length) s.edges.set(edge, [a, made[0].point]);
          for (const f of s.faces.values()) for (const r of ringsOf(f)) {
            const next: Step[] = [];
            for (const c of r) {
              if (c.edge !== edge || !made.length) { next.push(c); continue; }
              // 从这个角的点起，一段一段走到头
              const stops = c.point === a ? [a, ...made.map((m) => m.point)] : [z, ...made.map((m) => m.point).reverse()], ways = c.point === a ? [edge, ...made.map((m) => m.edge)] : [...made.map((m) => m.edge).reverse(), edge];
              stops.forEach((point, k) => {
                const corner = k === 0 ? c.corner : made.find((m) => m.point === point)!.corners.find((y) => y.after === next[next.length - 1].corner)?.corner ?? -9;
                next.push({ corner, point, edge: ways[k] });
              });
            }
            r.splice(0, r.length, ...next);
          }
        });
        matches(s, at);
        return [];
      });
    }
    else if (x < 0.39) {
      const two = points.filter((p) => [...s.edges.values()].filter((e) => e.includes(p)).length === 2), ps = Array.from({ length: 1 + int(3) }, () => some(maybe(0.9) && two.length ? two : points)), want = copy(s), refused = joinOn(want, ps);
      attempt(w, at, "并边", refused, () => {
        const out = w.joinEdges(ps);
        matches(want, at);
        out.joined.forEach((j, i) => { same(j.corners, up([...s.faces.values()].flatMap(ringsOf).flat().filter((c) => c.point === ps[i]).map((c) => c.corner)), at); });
        return out.cleared;
      });
    }
    else if (x < 0.47) {   // 新面，或者给一张面开洞：几个随便的点
      const face = faces.length ? some(faces) : -1, onFace = new Set(face < 0 ? [] : ringsOf(s.faces.get(face)!).flat().map((c) => c.point)), hole = face >= 0 && maybe(0.6), free = points.filter((p) => !onFace.has(p));
      const ring = [...new Set(Array.from({ length: 3 + int(3) }, () => some(hole && free.length && maybe(0.95) ? free : points)))];
      if (maybe(0.25) && ring.length > 3) ring.push(ring[1]);   // 经过同一个点两次
      if (ring.length >= 3) joinUp(ring);
      const loop = { corners: ring.map((point) => ({ point })) };
      if (hole) loops("开洞", [{ face, holes: [{ hole: -1, loop }] }]); else loops("新面", [{ face: -1, outer: loop, plane: PLANE, frontClockwise: maybe(0.5) }]);
    }
    else if (x < 0.65 && faces.length) {
      const holed = faces.filter((g) => s.faces.get(g)!.holes.size), face = some(holed.length && maybe(0.5) ? holed : faces), f = s.faces.get(face)!, r = f.outer, i = int(r.length), j = int(r.length), [lo, hi] = i < j ? [i, j] : [j, i];
      const own = [...f.holes.keys()];
      if (maybe(0.35)) {   // 切成两张，洞随便归哪张
        const p = r[lo].point, q = r[hi].point;
        if (p !== q) joinUp([p, q]);
        const moved = own.filter(() => maybe(0.5));
        loops("切面", [
          { face, outer: { corners: [...keep(r.slice(hi)), ...keep(r.slice(0, lo + 1))] } },
          { face: -1, outer: { corners: [{ point: p }, ...keep(r.slice(lo + 1, hi)), { point: q }] }, holes: moved.map((hole) => ({ hole, loop: maybe(0.5) ? { loop: some(f.holes.get(hole)!).corner } : { corners: keep(f.holes.get(hole)!) } })), plane: PLANE, frontClockwise: false },
        ]);
      } else if (own.length && maybe(0.7)) {   // 搭桥，或者把洞倒过来写、删掉、换一个洞行
        const h = some(own), ring = f.holes.get(h)!, k = int(ring.length), y = rnd();
        if (y < 0.5) { joinUp([r[lo].point, ring[k].point]); loops("搭桥", [{ face, outer: { corners: [...keep(r.slice(0, lo + 1)), ...keep([...ring.slice(k), ...ring.slice(0, k)]), { point: ring[k].point }, { point: r[lo].point }, ...keep(r.slice(lo + 1))] }, dropHoles: [h] }]); }
        else if (y < 0.7) loops("倒圈", [{ face, holes: [{ hole: h, loop: { corners: keep([...ring].reverse()) } }] }]);
        else loops("换洞", [{ face, dropHoles: [h], ...(maybe(0.5) ? { holes: [{ hole: -1, loop: { loop: ring[k].corner } }] } : {}) }]);
      } else if (lo !== hi && r[lo].point === r[hi].point) loops("拆圈", [{ face, outer: { corners: [...keep(r.slice(0, lo)), ...keep(r.slice(hi))] }, holes: [{ hole: -1, loop: { corners: keep(r.slice(lo, hi)) } }] }]);   // 圈在同一个点上断成两圈：和外圈共点，该拒
      else {   // 随手改一个位置
        const other = some(points), corner = some(corners), slots = keep(r), y = rnd();
        if (y < 0.4) { joinUp([r[lo].point, other]); joinUp([other, r[(lo + 1) % r.length].point]); slots.splice(lo + 1, 0, { point: other }); }
        else if (y < 0.7) { joinUp([r[(lo + r.length - 1) % r.length].point, other]); joinUp([other, r[(lo + 1) % r.length].point]); slots[lo] = { move: r[lo].corner, to: other }; }
        else slots[lo] = { keep: corner };
        loops("改圈", [{ face, outer: { corners: slots } }]);
      }
    }
    else if (x < 0.73 && faces.length) {   // 并面：b 的角搬进 a，沿一条走法相反的共用边接
      const mates = faces.flatMap((g) => s.faces.get(g)!.outer.flatMap((c, k) => { const o = faces.find((h) => h !== g && s.faces.get(h)!.outer.some((y) => y.edge === c.edge && y.point !== c.point)); return o === undefined ? [] : [[g, k, o] as const]; }));
      const [face, k, other] = mates.length && maybe(0.8) ? some(mates) : [some(faces), 0, undefined], f = s.faces.get(face)!, r = f.outer, e = r[k].edge;
      if (other === undefined) loops("删面", [], [face]);
      else {
        const o = s.faces.get(other)!, m = o.outer.findIndex((c) => c.edge === e && c.point !== r[k].point), turned = [...o.outer.slice(m), ...o.outer.slice(0, m)];   // 从 e 起
        loops("并面", [{ face, outer: { corners: [...keep(r.slice(0, k)), ...keep([turned[1]]), ...keep(turned.slice(2)), ...keep([turned[0]]), ...keep(r.slice(k + 1)).slice(1)] }, holes: [...o.holes].map(([hole, ring]) => ({ hole, loop: { loop: ring[0].corner } })) }], [other]);
      }
    }
    else if (x < 0.85) {
      const near = (p: number): number => { const e = [...s.edges.values()].filter((y) => y.includes(p)); return e.length && maybe(0.5) ? some(e).find((y) => y !== p)! : some(points); };
      const holed = faces.filter((g) => s.faces.get(g)!.holes.size);
      const one = (): { from: number; into: number } => {
        if (holed.length && maybe(0.4)) { const on = some(ringsOf(s.faces.get(some(holed))!)), g = ringsOf(s.faces.get(holed.find((h) => ringsOf(s.faces.get(h)!).includes(on))!)!); return { from: some(on).point, into: some(some(g)).point }; }   // 同一张面上的两圈
        const from = some(points); return { from, into: near(from) };
      };
      const pairs = Array.from({ length: 1 + (maybe(0.3) ? int(3) : 0) }, one), dead = new Set<number>();
      let refused: string | null = null;
      for (const { from, into } of pairs) { if (from === into || dead.has(from) || dead.has(into)) refused = "name"; dead.add(from); }
      const want = flat(s);
      attempt(w, at, "并点", refused, () => {
        if (refused) { mergePoints(w, pairs); return []; }
        let last = s;
        const all: Reference[] = [], reports = mergePoints(w, pairs);
        for (const { from, into } of pairs) mergeOn(want, from, into);
        const now = scan(b), text = flatText(want), got = flatText(flat(now));
        if (got !== text) throw new Error(`${at} 并点 ${J(pairs)}：做完的样子不对\n期望\n${text}\n实得\n${got}`);
        for (const m of reports) all.push(...m.cleared);
        // 报告合起来对得上前后两份样子
        const rowsOf = (y: Shape) => ({ edges: new Set(y.edges.keys()), corners: new Map([...y.faces.values()].flatMap(ringsOf).flat().map((c) => [c.corner, c.point])), faces: new Set(y.faces.keys()), holes: new Set([...y.faces.values()].flatMap((f) => [...f.holes.keys()])) });
        const was = rowsOf(last), is = rowsOf(now), minus = (p: Iterable<number>, q: { has(x: number): boolean }): number[] => up([...p].filter((y) => !q.has(y)));
        same(up(reports.flatMap((m) => m.removedFaces)), minus(was.faces, is.faces), at); same(up(reports.flatMap((m) => m.removedHoles)), minus(was.holes, is.holes), at); same(up(reports.flatMap((m) => m.removedCorners)), minus(was.corners.keys(), is.corners), at);
        const dies = reports.flatMap((m) => [...m.collapsedEdges, ...m.mergedEdges.map((y) => y.dead), ...m.replacedEdges.map((y) => y.dead)]), born = reports.flatMap((m) => m.replacedEdges.map((y) => y.added));
        same(up(dies), up([...minus(was.edges, is.edges), ...born.filter((e) => !is.edges.has(e))]), at); same(minus(is.edges, was.edges), up(born.filter((e) => is.edges.has(e))), at);
        if (pairs.length === 1) {
          const [m] = reports, [{ from, into }] = pairs;
          same(up(m.movedCorners), up([...is.corners].filter(([c, p]) => p === into && was.corners.get(c) === from).map(([c]) => c)), at);
          for (const run of m.cornerRuns) { assert(run.corners.includes(run.kept) && is.corners.get(run.kept) === into && run.corners.every((c) => c === run.kept || !is.corners.has(c)), at); }
          for (const y of m.fused) { assert(y.cuts.every((c) => is.corners.get(c) === into) && !is.holes.has(y.hole) && (y.keptHole < 0 || is.holes.has(y.keptHole)), at); tally(y.keptHole < 0 ? "接进外圈" : "两洞接成一圈"); }
          if (m.removedFaces.length) tally("并点删面"); if (m.removedHoles.length > m.fused.length && !m.removedFaces.length) tally("并点删洞");
          if (m.cornerRuns.some((run) => run.corners.length > 2)) tally("三个以上缩成一个");
        }
        last = now;
        return all;
      });
    }
    else if (x < 0.9) {   // 别的列：随便指、随便选；活动项
      const domain = some(DOMAINS), t = w.columns(domain).filter((c) => /^to_/.test(c.name)), ds = rows(w, domain);
      if (t.length && ds.length) { const c = some(t), to = rows(w, c.of as never), rs = up(new Set([some(ds), some(ds), some(ds)])); attempt(w, at, "写列", null, () => { w.write(domain, c.name, rs, rs.flatMap(() => [0, 1].map(() => (to.length ? some(to) : -1)))); return null; }); }
      const kind = some(["point", "edge", "face"] as const), ks = rows(w, kind);
      if (ks.length) {
        const active0 = w.active(), row = active0?.domain === kind && maybe(0.4) ? active0.row : some(ks), on = w.cells(kind, "selected", [row])[0] === 1, active = w.active(), mine = active?.domain === kind && active.row === row;
        attempt(w, at, "取消选中", on && mine ? "active" : null, () => { w.write(kind, "selected", [row], [on ? 0 : 1]); return null; });
        attempt(w, at, "设活动项", w.cells(kind, "selected", [row])[0] === 1 ? null : "not selected", () => { w.setActive({ domain: kind, row }); same(w.active(), { domain: kind, row }); return null; });
      }
    }
    else if (cleared.length && (x < 0.93 || maybe(0.4))) {   // 接回这一步里清过的一格（那一行还活着才接得了）
      const ref = some(cleared), to = rows(w, ref.of), t = b.d.reader.table(G, ref.domain)!, width = t.columns().find((c) => c.name === ref.column)!.tuple_size ?? 1;
      if (ref.domain !== "active" && to.length && t.alive(ref.index)) { const free = t.column(ref.column)[ref.index * width + ref.part] === -1, target = some(to), old = otherCells(b); attempt(w, at, "接回引用", free ? null : "taken", () => { w.write([{ ref, to: target }]); old.get(`${ref.domain}.${ref.column}`)![ref.index * width + ref.part] = target; same([...otherCells(b)], [...old]); return null; }); }
    }
    else {   // 组、平面、正背：样子不动
      const groups = rows(w, "group"), y = rnd();
      if (!groups.length || y < 0.2) w.addGroup();
      else if (y < 0.5) w.setGroup([some(points)], maybe(0.3) ? -1 : some(groups));
      else if (y < 0.7) { const g = some(groups); attempt(w, at, "删组", points.some((p) => w.group(p) === g) ? "used" : null, () => w.removeGroup(g)); }
      else if (faces.length) { const f = some(faces); w.setPlanes([f], [0, 0, y > 0.8 ? 1 : 2, 1, 0, 2, 0, 1, 2]); w.setFrontClockwise([f], [maybe(0.5) ? 1 : 0]); }
      matches(s, at);
    }
  };

  // 面包围盒：自己一串随机数，不动上面那一串
  withGeometryReadings(b.d);
  const ask = seededRandom(1000 + seed), faceBoxes = (name: string): void => { faceBoxesOf(b.d).get(G); facesAgree(b.d, name); if (askFaces(b.d, G, someBox(b.d, G, ask), name)) tally("问到面"); };
  faceBoxes("开头");
  const shots: string[] = [photo(b.d)];
  let at = 0;
  for (let step = 0; step < length;) {
    if (maybe(0.12) && at > 0) { b.d.undo(); at--; samePhoto(photo(b.d), shots[at], `种子 ${seed} 第 ${step} 下撤销，照片`); faceBoxes(`种子 ${seed} 第 ${step} 下撤销`); step++; continue; }
    if (maybe(0.12) && at + 1 < shots.length) { b.d.redo(); at++; samePhoto(photo(b.d), shots[at], `种子 ${seed} 第 ${step} 下重做，照片`); faceBoxes(`种子 ${seed} 第 ${step} 下重做`); step++; continue; }
    const g = b.d.beginGesture("walk"), n = 1 + int(8);
    cleared = [];
    for (let i = 0; i < n; i++, step++) {
      const name = `种子 ${seed} 第 ${step} 下`;
      g.runOpen([G], (tables) => {
        const w = b.writing(tables);
        op(w, name);
        if (maybe(0.1)) op(w, `${name}（同一段里又一下）`);
        if (maybe(0.15)) sameReads(readPlanarBrep(b.d.reader, G), w);
      });
      eq(b.seen.disagreed.join("\n"), "", name);
      if (ask() < 0.7) faceBoxes(name);   // 有时候隔几段才补一次：账攒着
    }
    if (maybe(0.12)) { g.cancel(); samePhoto(photo(b.d), shots[at], `种子 ${seed} 第 ${step} 下取消，照片`); }
    else if (g.commit() === "committed") { shots.length = ++at; shots.push(photo(b.d)); }
    faceBoxes(`种子 ${seed} 第 ${step} 下收尾`);
  }
  eq(b.d.checkRules().length, 0);
}

describe("planar-brep 的底座：随机叫原子和并点", () => {
  it("该成的成、该拒的拒且一格没写，做完的样子、报告、引用都对；撤销、重做、取消逐格一样；最后拆到空", async () => {
    let done = 0;
    for (const seed of walkSeeds(Array.from({ length: 60 }, (_, i) => i + 1), 8)) {
      const b = bench();
      walk(b, seed, 160);
      if (seed <= 3) {
        let n = 0;
        const one = await savedFiles(b.d), door = await inspectDocument(memoryFiles(one), { registrations: STANDARD_REGISTRATIONS, sources: { mintEtag: () => `r${++n}`, now: () => "now" } });
        eq(door.blocking.length + door.droppable.length, 0);
        samePhoto(photo(door.open()), photo(b.d), `种子 ${seed} 存了再开，照片`);
      }
      b.run((w) => { w.setActive(null); w.setLoops([], rows(w, "face")); w.removeEdges(rows(w, "edge")); w.removePoints(rows(w, "point")); for (const g of rows(w, "group")) w.removeGroup(g); });
      for (const d of [...DOMAINS, "group"]) eq(b.d.reader.table(G, d)!.count, 0, d);
      done += b.seen.compared;
    }
    assert(done > 500, `规矩两种查法比过 ${done} 次`);
    for (const what of ["加点 成", "挪点 成", "挪点 拒", "删点 成", "删点 拒", "加边 成", "加边 拒", "删边 成", "删边 拒", "切边 成", "并边 成", "并边 拒", "铺一片 成", "新面 成", "开洞 成", "开洞 拒", "切面 成", "切面 拒", "搭桥 成", "倒圈 成", "换洞 成", "拆圈 拒", "改圈 成", "改圈 拒", "并面 成", "删面 成", "并点 成", "并点 拒", "写列 成", "取消选中 拒", "设活动项 成", "接回引用 成", "删组 成", "删组 拒", "接进外圈", "两洞接成一圈", "并点删面", "并点删洞", "问到面"]) covered((count[what] ?? 0) >= 5, `${what} ${count[what] ?? 0} 次`);
  });
});
