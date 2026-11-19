// test/definition-graph-sync.test.ts —— 9.12 第 3 段：增量（收单子、sync() 交回变了的行、compact、一步开着时拉单子）。
// created 2026-11-18 by Claude Opus 5.5（Catsup小弟）
// > as-of 2026-11-18 · foundation-1 9.12 第 3 段
// 施工单 ai-docs/20261118-episode3-definition-graph-workorder.md 第三十三至三十五节；提案 ai-docs/20261118-definition-graph-proposal.md 第九节 9.1 / 9.4。
// 比的三样：① 每次 sync() 之后，按路径和笨办法一样（矩阵逐位、旗子、层），和整份重开的 complete 一样；② sync() 交回的四样 = 上一次 sync() 时每行的样子
// 和现在按行比出来的差（句柄变了 = 删一个加一个）；③ 链（孩子、实例、格）都对得上。
import { describe, it, eq, assert } from "./runner.mjs";
import { type ProjectFile } from "../lib/file-format/index.ts";
import { CommitRefusedError, DuplicateGuidError, WORKBENCH_KIND, type Step, type Table } from "../lib/undo-tables/index.ts";
import { Expansion, FileGraph, OVER_BUDGET, PLACEHOLDER, type DefIndex, type Handle, type SyncResult } from "../lib/definition-graph/index.ts";
import { addEntity, addPart, guidSeq, makeGeometryBlock, openBytes, opts, partsBlock, rowOf, sample, saveBytes } from "./file-format/kit.ts";
import { naiveExpand } from "./definition-graph/naive.ts";
import { HOME, byPath, diff, graph, rowsFor, step } from "./definition-graph/compare.ts";

// ───────────── 按行比 ─────────────

/** 一张单子每一行的样子（句柄、矩阵、旗子、层、摆的定义）；空行的句柄 = -1。 */
interface Snap { readonly n: number; readonly h: number[]; readonly m: Float64Array; readonly f: Uint8Array; readonly l: Int32Array; readonly d: Int32Array }
function snap(x: Expansion): Snap {
  const n = x.rows, h = new Array<number>(n).fill(-1);
  for (let r = 0; r < n; r++) if (x.def[r] >= 0) h[r] = x.handleOf(r) as number;
  return { n, h, m: x.matrix.slice(0, n * 12), f: x.flags.slice(0, n), l: x.layer.slice(0, n), d: x.def.slice(0, n) };
}
const list = (a: ArrayLike<number>): string => Array.from(a).sort((p, q) => p - q).join(",");
/** sync() 一次：交回的四样要 = 按行比出来的差（renumbered 时四样都空）。 */
function synced(x: Expansion, a: Snap, msg: string): { res: SyncResult; snap: Snap } {
  const res = x.sync(), b = snap(x);
  if (res.renumbered) {
    eq(res.added.length + res.removed.length + res.moved.length + res.restyled.length, 0, `${msg}: renumbered = no lists`);
    return { res, snap: b };
  }
  const A: number[] = [], R: number[] = [], M: number[] = [], S: number[] = [];
  for (let r = 0; r < Math.max(a.n, b.n); r++) {
    const ha = r < a.n ? a.h[r] : -1, hb = r < b.n ? b.h[r] : -1;
    if (ha !== hb) { if (ha >= 0) R.push(r); if (hb >= 0) A.push(r); continue; }
    if (ha < 0) continue;
    for (let k = 0; k < 12; k++) if (!Object.is(a.m[r * 12 + k], b.m[r * 12 + k])) { M.push(r); break; }
    if (a.f[r] !== b.f[r] || a.l[r] !== b.l[r] || a.d[r] !== b.d[r]) S.push(r);
  }
  eq(list(res.removed), list(R), `${msg}: removed`);
  eq(list(res.added), list(A), `${msg}: added`);
  eq(list(res.moved), list(M), `${msg}: moved`);
  eq(list(res.restyled), list(S), `${msg}: restyled`);
  eq(res.stats.objectsAdded, A.length, `${msg}: stats.objectsAdded`);
  eq(res.stats.objectsRemoved, R.length, `${msg}: stats.objectsRemoved`);
  return { res, snap: b };
}
/** 孩子链从根走得到每个活着的物体；每个物体在自己定义的实例链上、在自己格的物体链上；个数都对。 */
function chains(g: FileGraph, x: Expansion, msg: string): void {
  let n = 0;
  const st = [x.root];
  while (st.length) {
    const r = st.pop()!;
    n++;
    for (let c = x.firstChild[r]; c >= 0; c = x.nextSibling[c]) { if (x.parent[c] !== r) { eq(x.parent[c], r, `${msg}: parent of ${c}`); return; } st.push(c); }
  }
  eq(n, x.live, `${msg}: reachable from the root`);
  let inst = 0;
  for (let d = 0; d < g.defs.count; d++) for (let r = x.firstOf(d as DefIndex); r >= 0; r = x.nextOf(r)) { if (x.def[r] !== d) { eq(x.def[r], d, `${msg}: instance chain`); return; } inst++; }
  eq(inst, x.live, `${msg}: instance chains`);
  let sl = 0;
  for (let s = 0; s < g.pool.slotEnd; s++) for (let r = x.firstOfSlot(s); r >= 0; r = x.nextOfSlot(r)) { if (x.slot[r] !== s) { eq(x.slot[r], s, `${msg}: slot chain`); return; } sl++; }
  eq(sl, x.live - 1, `${msg}: slot chains`);
}
/** 和笨办法按路径一样、和整份重开的 complete 一样。笨办法撞了自己的上限（绕得太多）= 不比，交回 false。 */
function agree(c: ProjectFile, x: Expansion, root: string, max: number, msg: string): boolean {
  const n = naiveExpand(c, root, 20000);
  if (n.truncated) return false;
  eq(diff(x, n).slice(0, 5).join("\n"), "", msg);
  eq(x.live, n.objects.size, `${msg}: live`);
  const f = new FileGraph(c.doc, HOME), y = f.expand(root, { maxObjects: max });
  eq(x.complete, y.complete, `${msg}: complete vs from scratch`);
  eq(x.live, y.live, `${msg}: live vs from scratch`);
  f.dispose();
  return true;
}

/**
 * 有上限的展开（9.12 第 3 段：加孩子撞上上限 = 那个实例整个收起来标 OVER_BUDGET，截的不一定是最深那一层，所以不和整份重开比）：
 * 摆着的都和笨办法一样（没有多的、没有不一样的）；少了的每一个，往上找到的第一个摆着的祖先标着 OVER_BUDGET；不超上限；少了 = 不完整。
 */
function subset(c: ProjectFile, x: Expansion, root: string, max: number, msg: string): number {
  const n = naiveExpand(c, root, 20000);
  if (n.truncated) return -1;
  eq(diff(x, n).filter((l) => !l.startsWith("missing object at ")).slice(0, 5).join("\n"), "", `${msg}: capped = a part of naive`);
  assert(x.live <= max, `${msg}: live ${x.live} over ${max}`);
  const have = byPath(x);
  let missing = 0;
  for (const p of n.objects.keys()) {
    if (have.has(p)) continue;
    missing++;
    let q = p, r: number | undefined;
    while (r === undefined) { const k = q.lastIndexOf("/"); q = k < 0 ? "" : q.slice(0, k); r = have.get(q); if (q === "") break; }
    assert(r !== undefined && (x.flags[r] & OVER_BUDGET) !== 0, `${msg}: "${p}" is missing but "${q}" is not over budget`);
  }
  if (missing) eq(x.complete, false, `${msg}: missing ${missing} = incomplete`);
  else {
    eq(x.budget.overBudget, 0, `${msg}: nothing missing = nothing over budget`);
    eq(x.complete, ![...n.objects.values()].some((o) => (o.flags & PLACEHOLDER) !== 0), `${msg}: complete = no placeholder`);
  }
  return missing;
}

// ───────────── 随机的写 ─────────────

type BlockId = ReturnType<typeof partsBlock>;
const PROPS = ["position", "rotation", "scale", "hidden", "locked", "in_layer"] as const;
const alive = (t: Table): number[] => { const o: number[] = []; for (let r = 0; r < t.end; r++) if (t.alive(r)) o.push(r); return o; };
interface World { readonly c: ProjectFile; readonly mint: () => string; readonly defs: string[]; readonly layers: string[]; readonly others: readonly string[] }
function partBlocks(c: ProjectFile): BlockId[] { return c.blocks().filter((b) => b.kind === "parts" && b.loaded && c.doc.block(b.id)).map((b) => b.id as BlockId); }
/**
 * 一处随机的写（都在 s 里）。会写出坏的样子（断的引用、绕圈、重了的 GUID）：落定被拒的由调的人取消。
 * 一步当中 GUID 重了时，按 GUID 问的写口（refRow）当场拒（DuplicateGuidError）：这一处就算没写成（之前写了一半的留在步里，照样是要比的样子）。
 */
function edit(W: World, s: Step, rnd: (n: number) => number, only?: number): void {
  try { edit1(W, s, rnd, only); } catch (e) { if (!(e instanceof DuplicateGuidError)) throw e; }
}
/** only = 只做这一种（0 = 加一个部件）。 */
function edit1(W: World, s: Step, rnd: (n: number) => number, only?: number): void {
  const c = W.c, blks = partBlocks(c);
  if (!blks.length) return;
  const blk = blks[rnd(blks.length)], T = (n: string): Table => c.table(blk, n);
  const P = T("part"), E = T("entity"), prow = alive(P), pe = P.col("entity");
  const ents = prow.map((r) => pe[r]).filter((e) => E.alive(e));
  const pick = <V>(a: readonly V[]): V | undefined => (a.length ? a[rnd(a.length)] : undefined);
  const homed = W.defs.filter((d) => { const h = c.homeOf(d); return h !== null && c.isLoaded(partsBlock(h)); });
  const target = (): string => (rnd(8) ? pick(W.defs)! : pick(W.others)!);
  const e = pick(ents);
  switch (only ?? rnd(18)) {
    case 0: case 1: {
      const inDef = pick(homed);
      if (!inDef) return;
      const comps: Record<string, Record<string, number | number[]>> = {};
      if (rnd(3)) comps.position = { xyz: [rnd(2000) - 1000, rnd(2000) - 1000, rnd(500)] };
      if (rnd(3) === 0) comps.rotation = { axis: [rnd(3) - 1, rnd(3) - 1, 1], angle: rnd(360) };
      if (rnd(4) === 0) comps.scale = { xyz: [1 + rnd(3), -1, 0.5] };
      if (rnd(6) === 0) comps.hidden = {};
      if (rnd(6) === 0) comps.locked = {};
      addPart(c, s, inDef, target(), comps, rnd(3) === 0 ? { "in_layer.layer": pick(W.layers)! } : {});
      return;
    }
    case 2: case 3: {
      if (e === undefined) return;
      const t = T("position"), rows = rowsFor(t, e), xyz = [rnd(2000) - 1000, rnd(2000) - 1000, rnd(500)];
      if (rows.length && rnd(4)) t.set(s, "xyz", pick(rows)!, xyz); else t.addRow(s, { entity: e, xyz });
      return;
    }
    case 4: {
      if (e === undefined) return;
      const t = T("rotation"), rows = rowsFor(t, e);
      if (rows.length && rnd(3)) t.set(s, "angle", pick(rows)!, rnd(360)); else t.addRow(s, { entity: e, axis: [rnd(3) - 1, 1, rnd(2)], angle: rnd(360) });
      return;
    }
    case 5: {
      if (e === undefined) return;
      const t = T("scale"), rows = rowsFor(t, e), xyz = [1 + rnd(3), rnd(2) ? -1 : 2, 0.5];
      if (rows.length && rnd(3)) t.set(s, "xyz", pick(rows)!, xyz); else t.addRow(s, { entity: e, xyz });
      return;
    }
    case 6: { const t = T(pick(PROPS)!), r = pick(alive(t)); if (r !== undefined) t.deleteRow(s, r); return; }
    case 7: {
      if (e === undefined) return;
      const inDef = pick(W.defs)!;
      P.addRow(s, { entity: e, in: c.refRow(s, blk, inDef), of: c.refRow(s, blk, target()) });
      return;
    }
    case 8: { const r = pick(prow); if (r !== undefined) P.set(s, "of", r, c.refRow(s, blk, target())); return; }
    case 9: { const r = pick(prow); if (r !== undefined) P.set(s, "in", r, c.refRow(s, blk, pick(W.defs)!)); return; }
    case 10: { const r = pick(prow); if (r !== undefined) P.deleteRow(s, r); return; }
    case 11: {
      // 一行换一个人（指着谁换了）：部件、位置、层……
      const t = T(rnd(3) === 0 ? "part" : pick(PROPS)!), r = pick(alive(t)), e2 = pick(ents);
      if (r !== undefined && e2 !== undefined) t.set(s, "entity", r, e2);
      return;
    }
    case 12: {
      const L = c.table("common", "layer"), r = pick(alive(L));
      if (r !== undefined && rnd(3)) L.set(s, "visible", r, 1 - L.col("visible")[r]);
      else {
        // 这一层在 common 里有就再加一行（重复的行），没有就把它加进 common（先被指着、后来才有：层池的缓存要跟着作废）
        const g = pick(W.layers)!, x = rowOf(c, "common", g);
        if (x >= 0) L.addRow(s, { entity: x, visible: rnd(2) }); else addEntity(c, s, "common", g, { layer: { visible: rnd(2) } });
      }
      return;
    }
    case 13: { if (e !== undefined) T(rnd(2) ? "hidden" : "locked").addRow(s, { entity: e }); return; }
    case 14: {
      const t = T("in_layer"), r = pick(alive(t));
      if (r !== undefined && rnd(2)) t.set(s, "layer", r, c.refRow(s, blk, pick(W.layers)!));
      else if (e !== undefined) t.addRow(s, { entity: e, layer: c.refRow(s, blk, pick(W.layers)!) });
      return;
    }
    case 15: {
      const into = pick(homed.filter((d) => c.homeOf(d) === d));
      const d = rnd(2) ? c.addDefinition(s, { kind: "empty", livesIn: rnd(4) && into ? into : undefined })
        : c.addDefinition(s, { kind: "mesh", geometry: makeGeometryBlock(1, [], rnd(9)), livesIn: into });
      W.defs.push(d);
      return;
    }
    case 16: {
      // 改身份：存部件的块里一个占位行换成别的 GUID；或者 common 里一层、一个定义换 GUID（少见）
      if (rnd(3)) {
        const ph = alive(E).filter((x) => E.col("absent")[x] === 1), x = pick(ph);
        if (x !== undefined) E.set(s, "guid", x, rnd(2) ? target() : W.mint());
      } else {
        const C = c.table("common", "entity"), g = rnd(2) ? pick(W.layers)! : pick(W.defs.slice(2))!, x = g ? rowOf(c, "common", g) : -1;
        if (x >= 0) C.set(s, "guid", x, W.mint());
      }
      return;
    }
    case 17: {
      if (rnd(4) === 0 && blks.length > 2) {
        // 拿掉一块存部件的块（不是两个场景的）
        const b = pick(blks.filter((id) => id !== blks[0] && id !== blks[1]));
        if (b) c.doc.removeBlock(s, b);
        return;
      }
      if (e !== undefined) E.set(s, "absent", e, 1);
      return;
    }
  }
}

describe("定义图 · 增量（9.12 第 3 段）", () => {
  it("随机的步（落定、被拒、取消、退回、撤销、重做、一步开着时写一半就 sync、加块拿块、关层、改身份、重复的行、收起展开、compact、关了再开）：每次 sync = 笨办法 = 整份重开；交回的四样 = 按行比的差", () => {
    let checks = 0, compared = 0, refused = 0, pulls = 0, compacts = 0, rounds = 0;
    for (let seed = 1; seed <= 40; seed++) {
      let st = (seed * 2654435761) >>> 0;
      const rnd = (n: number): number => { st = (Math.imul(st, 1664525) + 1013904223) >>> 0; return st % n; };
      // 开发自检关着：它挂在发布上、落定之后才抛，抛了排在后面的听的人（图）就收不到这一份（报统筹）；图本来就要跟着坏样子走
      const S = sample({ ...opts({ devChecks: false }), mintGuid: guidSeq(seed + 700) });
      const c = S.c;
      const W: World = { c, mint: S.mint, defs: [S.scene, S.scene2, S.geo, S.geo2, S.empty], layers: [S.layer], others: [S.mat, S.mint()] };
      step(c, "setup", (s) => {
        for (let i = 0; i < 2; i++) { const L = S.mint(); addEntity(c, s, "common", L, { layer: { visible: rnd(2) } }); W.layers.push(L); }
        W.layers.push(S.mint());   // 一层先不在 common 里：部件可以指着它，之后才加进 common
        for (let i = 0; i < 3; i++) W.defs.push(c.addDefinition(s, { kind: "empty", livesIn: rnd(2) ? S.scene : S.scene2 }));
      });
      {
        // 先摆一串套着的部件（空的定义里套空的定义：同一个定义在树里有好几个实例），再随便写
        const s = c.doc.begin({ name: "setup parts" });
        for (let i = 0; i < 15; i++) edit(W, s, rnd, 0);
        for (let i = 0; i < 25; i++) edit(W, s, rnd);
        try { s.commit(); } catch (e) { if (!(e instanceof CommitRefusedError)) throw e; s.cancel(); }
      }
      const max = 50000;
      const g = graph(c);
      // 第三个展开有上限（小的、随机的）：加孩子撞上上限的那条路
      const roots = [S.scene2, S.scene, S.scene], caps = [max, max, 4 + rnd(12)];
      const xs = roots.map((r, i) => g.expand(r, { maxObjects: caps[i] }));
      const snaps = xs.map(snap);
      let done = 0;   // 这之后落定了几步（撤销只撤这些）
      const check = (msg: string): void => {
        for (let i = 0; i < xs.length; i++) {
          const m = `${msg} [${i}]`;
          const { res, snap: sn } = synced(xs[i], snaps[i], m);
          snaps[i] = sn;
          if (res.stats.pulledOpen) pulls++;
          chains(g, xs[i], m);
          if (caps[i] === max ? agree(c, xs[i], roots[i], max, m) : subset(c, xs[i], roots[i], caps[i], m) >= 0) compared++;
        }
        checks++;
      };
      const commitOrCancel = (s: Step): void => {
        try { s.commit(); done++; } catch (e) { if (!(e instanceof CommitRefusedError)) throw e; s.cancel(); refused++; }
      };
      check(`seed ${seed} start`);
      for (let k = 0; k < 30; k++) {
        const tag = `seed ${seed} op ${k}`, what = rnd(20);
        if (what < 8) {
          const s = c.doc.begin({ name: "edit" });
          for (let i = 1 + rnd(4); i > 0; i--) edit(W, s, rnd);
          commitOrCancel(s);
          check(`${tag} commit`);
        } else if (what < 10) {
          const s = c.doc.begin({ name: "edit" });
          for (let i = 1 + rnd(4); i > 0; i--) edit(W, s, rnd);
          s.cancel();
          check(`${tag} cancel`);
        } else if (what < 12) {
          if (done > 0 && c.doc.timeline.undo()) done--;
          check(`${tag} undo`);
        } else if (what < 13) {
          if (c.doc.timeline.redo()) done++;
          check(`${tag} redo`);
        } else if (what < 16) {
          // 一步开着：写、读、再写、再读（中间可能退回），最后落定或取消
          const s = c.doc.begin({ name: "open" });
          for (let i = 1 + rnd(3); i > 0; i--) edit(W, s, rnd);
          check(`${tag} open 1`);
          for (let i = rnd(3); i > 0; i--) edit(W, s, rnd);
          check(`${tag} open 2`);
          if (rnd(3) === 0) {
            s.rewind();
            check(`${tag} rewound`);
            for (let i = 1 + rnd(2); i > 0; i--) edit(W, s, rnd);
            check(`${tag} after rewind`);
          }
          if (rnd(3)) commitOrCancel(s); else s.cancel();
          check(`${tag} closed`);
        } else if (what < 17) {
          // compact：行挪到前面；老句柄全不认；下一次 sync 报 renumbered
          const i = rnd(xs.length), x = xs[i], before = snaps[i];
          const map = x.compact();
          compacts++;
          for (let r = 0; r < before.n; r++) {
            if (before.h[r] < 0) continue;
            eq(x.rowOf(before.h[r] as Handle), -1, `${tag}: old handle of row ${r} after compact`);
            assert(map[r] >= 0 && x.def[map[r]] === before.d[r], `${tag}: row ${r} moved to ${map[r]} with its definition`);
          }
          const res = x.sync();
          eq(res.renumbered, true, `${tag}: renumbered`);
          snaps[i] = snap(x);
          check(`${tag} compact`);
        } else if (what < 19) {
          // 收起一个物体再展开（经 sync 交回：这一枝删了又加）
          const x = xs[rnd(xs.length)], rows = [];
          for (let r = 0; r < x.rows; r++) if (x.def[r] >= 0 && x.firstChild[r] >= 0) rows.push(r);
          if (rows.length) { const r = rows[rnd(rows.length)]; x.collapse(r); x.expandChildren(r); }
          check(`${tag} collapse + expand`);
        } else {
          // 关掉一个展开再开：新开的照现在的文件
          const i = rnd(xs.length);
          xs[i].dispose();
          xs[i] = g.expand(roots[i], { maxObjects: caps[i] });
          snaps[i] = snap(xs[i]);
          check(`${tag} reopened`);
        }
        rounds++;
      }
      g.dispose();
    }
    // 下限 = 2026-11-18 量的数往下留一点（5340 次对拍、拒 18、拉 373、compact 39）：写法改了让覆盖掉下去 = 红
    assert(compared >= 5000, `compared ${compared} of ${checks * 3}`);
    assert(refused >= 10 && pulls >= 300 && compacts >= 30, `refused ${refused}, pulls ${pulls}, compacts ${compacts}`);
    void rounds;
  });

  describe("定点", () => {
    /** 场景里平铺 n 个部件（都摆 geo、各有位置）。 */
    function flat(n: number): { S: ReturnType<typeof sample>; rows: number[] } {
      const S = sample(), c = S.c, rows: number[] = [];
      step(S.c, "flat", (s) => { for (let i = 0; i < n; i++) rows.push(addPart(c, s, S.scene, S.geo2, { position: { xyz: [i, 0, 0] } }).row); });
      return { S, rows };
    }
    it("平铺两万个部件加一个：只收一个格、只加一个物体，问索引的次数是常数", () => {
      const { S } = flat(20000), c = S.c, g = graph(c), x = g.expand(S.scene, { maxObjects: 1 << 20 });
      let a = snap(x);
      void x.sync();
      step(c, "add one", (s) => { addPart(c, s, S.scene, S.geo2, { position: { xyz: [7, 7, 7] } }); });
      const { res } = synced(x, a, "add one");
      eq(res.stats.slotsAdded, 1, "one slot");
      eq(res.stats.slotsChanged + res.stats.slotsRemoved, 0, "nothing else");
      eq(res.added.length, 1, "one object");
      eq(res.removed.length + res.moved.length + res.restyled.length, 0, "nothing else moved");
      assert(res.stats.lookups <= 12, `lookups ${res.stats.lookups}`);
      a = snap(x);
      g.dispose();
    });
    it("挪一万个部件（经视图成批写）：交回一万个 moved、句柄不变、不问索引；第二次挪不开新数组", () => {
      const { S, rows } = flat(10000), c = S.c, g = graph(c), x = g.expand(S.scene, { maxObjects: 1 << 20 });
      const blk = partsBlock(S.scene), t = c.table(blk, "position");
      const prow = rows.map((e) => rowsFor(t, e)[0]);
      let a = snap(x);
      for (let round = 1; round <= 2; round++) {
        step(c, `move ${round}`, (s) => {
          const v = t.touch(s, "xyz", prow);
          for (let i = 0; i < prow.length; i++) v.set(prow[i], [i, round * 10, 0]);
        });
        const { res, snap: b } = synced(x, a, `move ${round}`);
        eq(res.moved.length, 10000, "all moved");
        eq(res.added.length + res.removed.length + res.restyled.length, 0, "values only: handles stay");
        eq(res.stats.lookups, 0, "no index questions");
        eq(res.stats.slotsChanged, 10000, "ten thousand slots");
        if (round === 2) eq(res.stats.grown, 0, "second move: no new arrays");
        a = b;
      }
      g.dispose();
    });
    it("一步开着、只写展开不看的十万行（像雕一份几何）：每次 sync 都拉一次单子、拉回来是空的，什么都不变、不问索引", () => {
      const S = sample(), c = S.c;
      step(c, "sculpt block", (s) => {
        const b = c.doc.addBlock(s, "sculpt", WORKBENCH_KIND, [{ name: "point", guid: false, columns: [{ name: "xyz", type: "f64", width: 3 }] }]);
        const P = b.tables.get("point")!;
        for (let i = 0; i < 100000; i++) P.addRow(s, { xyz: [i, 0, 0] });
      });
      const g = graph(c), x = g.expand(S.scene, { maxObjects: 1000 });
      const a = snap(x);
      void x.sync();
      const P = c.doc.block("sculpt")!.tables.get("point")!;
      const rows = alive(P);
      const s = c.doc.begin({ name: "sculpt" });
      const v = P.touch(s, "xyz", rows);
      for (let f = 0; f < 5; f++) {
        for (let i = 0; i < rows.length; i++) v.set(rows[i], [i, f, 0]);
        const { res } = synced(x, a, `frame ${f}`);
        eq(res.stats.pulledOpen, true, "pulled (the view may have written)");
        eq(res.added.length + res.removed.length + res.moved.length + res.restyled.length, 0, "nothing for the expansion");
        eq(res.stats.lookups, 0, "no index questions");
      }
      s.cancel();
      g.dispose();
    });
    it("一步开着：写了没发布的 sync 时拉进来；不写不拉；落定后照常", () => {
      const S = sample(), c = S.c, g = graph(c), x = g.expand(S.scene, { maxObjects: 1000 });
      let a = snap(x);
      void x.sync();
      const s = c.doc.begin({ name: "drag" });
      let r = x.sync();
      eq(r.stats.pulledOpen, false, "nothing written yet");
      const blk = partsBlock(S.scene), t = c.table(blk, "position"), e = rowOf(c, blk, S.parts[0]);
      t.set(s, "xyz", rowsFor(t, e)[0], [1, 2, 3]);
      ({ res: r, snap: a } = synced(x, a, "dragged"));
      eq(r.stats.pulledOpen, true, "pulled");
      eq(r.moved.length, 2, "the tank and what it carries");
      r = x.sync();
      eq(r.stats.pulledOpen, false, "no new write: no pull");
      eq(r.moved.length, 0, "nothing new");
      s.commit();
      ({ res: r, snap: a } = synced(x, a, "committed"));
      eq(r.stats.pulledOpen, false, "a commit is published, not pulled");
      eq(r.moved.length, 0, "the commit changes nothing the open pull did not already show");
      eq(diff(x, naiveExpand(c, S.scene)).join("\n"), "", "same as naive");
      g.dispose();
    });
    it("加孩子撞上上限：那个实例整个收起来、标 OVER_BUDGET（孩子全有或全无），不超上限；拿掉之后再展开就回来", () => {
      const S = sample(), c = S.c, g = graph(c), x = g.expand(S.scene, { maxObjects: 5 });
      eq(x.live, 4, "scene, tank, inner, hidden");
      let a = snap(x);
      void x.sync();
      const added: string[] = [];
      step(c, "two more under geo", (s) => { added.push(addPart(c, s, S.geo, S.geo2).guid, addPart(c, s, S.geo, S.geo2).guid); });
      ({ snap: a } = synced(x, a, "over"));
      assert(x.live <= 5, `live ${x.live}`);
      const tank = byPath(x).get(S.parts[0])!;
      assert((x.flags[tank] & OVER_BUDGET) !== 0, "tank over budget");
      eq(x.firstChild[tank], -1, "tank has none of its children");
      eq(x.complete, false, "incomplete");
      c.doc.timeline.undo();
      ({ snap: a } = synced(x, a, "undone"));
      x.expandChildren(tank);
      synced(x, a, "expanded again");
      eq(diff(x, naiveExpand(c, S.scene)).join("\n"), "", "back to naive");
      g.dispose();
    });
    it("同一个部件两行（一步当中）：两条路都认行号最小的那一行；删小的那一行就换成下一行、加一行更小的不算", () => {
      const S = sample(), c = S.c, g = graph(c), x = g.expand(S.scene, { maxObjects: 100 });
      const blk = partsBlock(S.scene), t = c.table(blk, "position"), e = rowOf(c, blk, S.parts[0]);
      let a = snap(x);
      void x.sync();
      const tank = byPath(x).get(S.parts[0])!, m0 = x.matrix[tank * 12 + 3];
      const s = c.doc.begin({ name: "two rows" });
      t.addRow(s, { entity: e, xyz: [9, 9, 9] });
      ({ snap: a } = synced(x, a, "second row (larger)"));
      eq(x.matrix[tank * 12 + 3], m0, "the larger row does not count");
      t.deleteRow(s, rowsFor(t, e)[0]);
      ({ snap: a } = synced(x, a, "dropped the smallest"));
      eq(diff(x, naiveExpand(c, S.scene)).join("\n"), "", "same as naive");
      assert(x.matrix[tank * 12 + 3] !== m0, "the tank moved to the next row");
      s.cancel();
      ({ snap: a } = synced(x, a, "cancelled"));
      eq(x.matrix[tank * 12 + 3], m0, "back");
      g.dispose();
    });
    it("一步开着：一块里改了又改回去、加了又全删掉（后一次拉的单子里没有这一块了），展开照样跟回来", () => {
      const S = sample(), c = S.c, g = graph(c), x = g.expand(S.scene, { maxObjects: 1000 });
      let a = snap(x);
      void x.sync();
      const blk = partsBlock(S.scene), t = c.table(blk, "position"), e = rowOf(c, blk, S.parts[0]), pr = rowsFor(t, e)[0];
      const xyz = t.col("xyz"), old = [xyz[pr * 3], xyz[pr * 3 + 1], xyz[pr * 3 + 2]];
      const s = c.doc.begin({ name: "there and back" });
      t.set(s, "xyz", pr, [5, 5, 5]);
      let r: SyncResult;
      ({ res: r, snap: a } = synced(x, a, "moved"));
      eq(r.moved.length, 2, "the tank and what it carries");
      t.set(s, "xyz", pr, old);
      eq(c.doc.openChanges()!.tables.size, 0, "the open segment shows nothing now");
      ({ res: r, snap: a } = synced(x, a, "moved back"));
      eq(r.moved.length, 2, "back where they were");
      eq(diff(x, naiveExpand(c, S.scene)).join("\n"), "", "same as naive");
      // 加一个部件，再把它带来的行全删掉
      const b = c.doc.block(blk)!, ends = new Map<Table, number>();
      for (const tb of b.tables.values()) ends.set(tb, tb.end);
      addPart(c, s, S.scene, S.geo2, { position: { xyz: [1, 1, 1] } });
      ({ res: r, snap: a } = synced(x, a, "added"));
      eq(r.added.length, 1, "one more");
      const E = c.table(blk, "entity");
      for (const tb of [...b.tables.values()].filter((q) => q !== E)) for (let row = ends.get(tb)!; row < tb.end; row++) if (tb.alive(row)) tb.deleteRow(s, row);
      for (let row = ends.get(E)!; row < E.end; row++) if (E.alive(row)) E.deleteRow(s, row);
      eq(c.doc.openChanges()!.tables.size, 0, "the open segment shows nothing again");
      ({ res: r, snap: a } = synced(x, a, "deleted again"));
      eq(r.removed.length, 1, "gone again");
      eq(diff(x, naiveExpand(c, S.scene)).join("\n"), "", "same as naive");
      s.cancel();
      synced(x, a, "cancelled");
      eq(diff(x, naiveExpand(c, S.scene)).join("\n"), "", "same as naive after cancel");
      g.dispose();
    });
    it("装了新的块（装载不发布）：下一次 sync 去找，占位换成真的、部件摆出来", async () => {
      const S = sample();
      const c = await openBytes((await saveBytes(S.c)).bytes);
      await c.load("common");
      await c.load(partsBlock(S.scene2));
      const g = graph(c), x = g.expand(S.scene2, { maxObjects: 1000 });
      const a = snap(x);
      void x.sync();
      eq(x.complete, false, "a placeholder for the block not loaded");
      await c.loadAll();
      const { res } = synced(x, a, "loaded");
      assert(res.added.length > 0, "its parts came in");
      eq(x.complete, true, "complete once loaded");
      eq(diff(x, naiveExpand(c, S.scene2)).join("\n"), "", "same as naive");
      g.dispose();
    });
    it("dispose：图关了不再收清单、展开一起关；展开关了的不再收标记", () => {
      const S = sample(), c = S.c, g = graph(c), x = g.expand(S.scene, { maxObjects: 100 }), y = g.expand(S.scene2, { maxObjects: 100 });
      y.dispose();
      step(c, "after y closed", (s) => { addPart(c, s, S.scene, S.geo2); });
      eq(x.sync().added.length, 1, "x still follows");
      g.dispose();
      eq(x.disposed, true, "x closed with the graph");
      const slots = g.pool.live;
      step(c, "after the graph closed", (s) => { addPart(c, s, S.scene, S.geo2); });
      eq(g.pool.live, slots, "the closed graph no longer follows the file");
      let threw = 0;
      try { g.expand(S.scene, { maxObjects: 10 }); } catch { threw++; }
      try { x.sync(); } catch { threw++; }
      eq(threw, 2, "closed graph and expansion throw");
    });
  });
});
