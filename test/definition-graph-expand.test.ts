// test/definition-graph-expand.test.ts —— 9.12 第 2 段：整份展开（层池、单子、上限、层传、句柄、dispose），和笨办法按路径对拍。
// created 2026-11-18 by Claude Opus 5.5（Catsup小弟）
// > as-of 2026-11-18 · foundation-1 9.12 第 2 段
// 施工单 ai-docs/20261118-episode3-definition-graph-workorder.md 第三十二、三十三节；提案 ai-docs/20261118-definition-graph-proposal.md 第九节。
// 笨办法 = test/definition-graph/naive.ts（只经 ProjectFile 的问法读表，递归、不缓存）。比的是：每条路径上有没有这个物体、摆的哪个定义、
// 世界矩阵（逐位一样，式子和 tools/convert-legacy/expand.ts 同一个）、旗子（看得见 / 锁 / 绕圈 / 占位）、传下来的层。
import { describe, it, eq, assert } from "./runner.mjs";
import { type ProjectFile } from "../lib/file-format/index.ts";
import { type Step, type Table } from "../lib/undo-tables/index.ts";
import { COLLAPSED, CYCLE, Expansion, FileGraph, LOCKED, OVER_BUDGET, PLACEHOLDER, VISIBLE, type DefIndex, type Handle, type HomePath } from "../lib/definition-graph/index.ts";
import { addEntity, addPart, guidSeq, makeGeometryBlock, openBytes, opts, partsBlock, rowOf, sample, saveBytes } from "./file-format/kit.ts";
import { naiveExpand, type NaiveOut } from "./definition-graph/naive.ts";

const HOME = "test.catsup" as HomePath;
const BIG = 1 << 22;
function graph(c: ProjectFile, maxUses?: number): FileGraph { return new FileGraph(c.doc, HOME, maxUses === undefined ? {} : { maxUses }); }
function step(c: ProjectFile, name: string, fn: (s: Step) => void): void { const s = c.doc.begin({ name }); fn(s); s.commit(); }
/** 一步开着、fn 写完不落定就读（坏文件、绕圈这些落定会拒的样子），读完取消。 */
function midStep<T>(c: ProjectFile, fn: (s: Step) => void, read: () => T): T {
  const s = c.doc.begin({ name: "mid" });
  try { fn(s); return read(); } finally { s.cancel(); }
}
const pathOf = (x: Expansion, r: number): string => x.path(r).join("/");
/** 路径 → 行。 */
function byPath(x: Expansion): Map<string, number> {
  const m = new Map<string, number>();
  for (let r = 0; r < x.rows; r++) if (x.def[r] >= 0) m.set(pathOf(x, r), r);
  return m;
}
/** 和笨办法按路径对：交回不一样的地方（空 = 一样）。 */
function diff(x: Expansion, n: NaiveOut): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (let r = 0; r < x.rows; r++) {
    if (x.def[r] < 0) continue;
    const p = pathOf(x, r), o = n.objects.get(p);
    if (!o) { out.push(`extra object at "${p}"`); continue; }
    seen.add(p);
    const g = x.definition(x.def[r] as DefIndex).where.guid;
    if (g !== o.def) out.push(`"${p}": def ${g} vs ${o.def}`);
    for (let k = 0; k < 12; k++) if (!Object.is(x.matrix[r * 12 + k], o.world[k])) { out.push(`"${p}": matrix[${k}] ${x.matrix[r * 12 + k]} vs ${o.world[k]}`); break; }
    const f = x.flags[r] & (VISIBLE | LOCKED | CYCLE | PLACEHOLDER);
    if (f !== o.flags) out.push(`"${p}": flags ${f} vs ${o.flags}`);
    if (x.layer[r] !== o.layer) out.push(`"${p}": layer ${x.layer[r]} vs ${o.layer}`);
  }
  for (const p of n.objects.keys()) if (!seen.has(p)) out.push(`missing object at "${p}"`);
  return out;
}
/** max：对拍时给的上限要大过正确答案（不起作用）；绕圈的、随机的给一个兜底的数，算法要是绕不出来就撞上限、和笨办法对不上，不会把内存吃满。 */
function same(c: ProjectFile, root: string, msg: string, g = graph(c), max = BIG): Expansion {
  const x = g.expand(root, { maxObjects: max });
  const n = naiveExpand(c, root);
  assert(!n.truncated, `${msg}: naive truncated`);
  eq(diff(x, n).slice(0, 8).join("\n"), "", msg);
  eq(x.live, n.objects.size, `${msg}: live`);
  return x;
}
/** common 里这一层在 layer 表里行号最小的那一行。 */
function layerRow(c: ProjectFile, guid: string): number {
  const t = c.table("common", "layer"), e = rowOf(c, "common", guid), ent = t.col("entity");
  for (let r = 0; r < t.end; r++) if (t.alive(r) && ent[r] === e) return r;
  return -1;
}
/** 这块这张表里 entity = e 的活着的行（从小到大）。 */
function rowsFor(t: Table, e: number): number[] {
  const out: number[] = [], ent = t.col("entity");
  for (let r = 0; r < t.end; r++) if (t.alive(r) && ent[r] === e) out.push(r);
  return out;
}

describe("定义图 · 整份展开（9.12 第 2 段）", () => {
  it("样本的两个场景和笨办法按路径一样（矩阵逐位、旗子、层）；根没有路径", () => {
    const S = sample();
    const x = same(S.c, S.scene, "scene");
    eq(x.path(x.root).length, 0, "root path");
    eq(x.partAt(x.root), null, "root partAt");
    eq(x.parent[x.root], -1, "root parent");
    eq(x.slot[x.root], -1, "root slot");
    // scene 里：坦克（geo）、空的（empty，藏着）；坦克里 geo2
    eq(x.live, 4, "scene live");
    const m = byPath(x), tank = m.get(S.parts[0])!, hid = m.get(S.parts[2])!, inner = m.get(`${S.parts[0]}/${S.parts[1]}`)!;
    assert(tank >= 0 && hid >= 0 && inner >= 0, "paths");
    eq(x.flags[hid] & VISIBLE, 0, "hidden part is not visible");
    eq(x.layer[tank], S.c.table("common", "entity").rowOf(S.layer), "tank on the layer");
    eq(x.layer[inner], x.layer[tank], "inner inherits the layer");
    eq(x.partAt(tank)!.layer!.guid, S.layer, "partAt layer");
    eq(x.partAt(inner)!.layer, null, "inner wrote no layer");
    eq(x.partAt(hid)!.hidden, true, "partAt hidden");
    eq(x.definition(x.def[tank] as DefIndex).kind, "mesh", "kind");
    assert(x.definition(x.def[tank] as DefIndex).geometry !== null, "mesh has a geometry block");
    eq(x.definition(x.def[hid] as DefIndex).geometry, null, "empty has none");
    assert(x.complete, "complete");
    const y = same(S.c, S.scene2, "scene2");
    // scene2 里摆着 scene（锁着）：锁一路往下
    for (let r = 0; r < y.rows; r++) if (y.def[r] >= 0 && r !== y.root) assert((y.flags[r] & LOCKED) !== 0, `locked under scene2: ${pathOf(y, r)}`);
    eq(y.flags[y.root] & LOCKED, 0, "root not locked");
  });

  it("实例链、格的物体链：摆着同一个定义的、从同一格摆出来的都串上；不扫整张单子", () => {
    const S = sample();
    const g = graph(S.c);
    const x = g.expand(S.scene2, { maxObjects: BIG });
    const geo = g.defs.indexOf(S.geo) as DefIndex;
    let n = 0;
    for (let r = x.firstOf(geo); r >= 0; r = x.nextOf(r)) { eq(x.def[r], geo as number, "instance chain def"); n++; }
    eq(n, 1, "geo placed once under scene2");
    for (let r = 0; r < x.rows; r++) {
      if (x.def[r] < 0 || x.slot[r] < 0) continue;
      let found = false;
      for (let o = x.firstOfSlot(x.slot[r]); o >= 0; o = x.nextOfSlot(o)) if (o === r) found = true;
      assert(found, `row ${r} on its slot chain`);
    }
    // 孩子链：每个孩子的 parent 对得上，个数 = live - 1
    let kids = 0;
    for (let r = 0; r < x.rows; r++) {
      if (x.def[r] < 0) continue;
      for (let c = x.firstChild[r]; c >= 0; c = x.nextSibling[c]) { eq(x.parent[c], r, "parent"); kids++; if (x.nextSibling[c] >= 0) eq(x.prevSibling[x.nextSibling[c]], c, "prev"); }
    }
    eq(kids, x.live - 1, "every object but the root is someone's child");
  });

  describe("层、藏、锁往里传（9.7 的六个场景）", () => {
    function house(): { c: ProjectFile; scene: string; L2: string; LF: string; a: string; b: string; chair: string; wall: string } {
      const S = sample();
      const c = S.c, mint = S.mint;
      let out = { c, scene: S.scene, L2: "", LF: "", a: "", b: "", chair: "", wall: "" };
      step(c, "house", (s) => {
        const L2 = mint(), LF = mint();
        addEntity(c, s, "common", L2, { layer: { visible: 1 }, name: { text: "二楼" } });
        addEntity(c, s, "common", LF, { layer: { visible: 1 }, name: { text: "家具" } });
        const floor = c.addDefinition(s, { kind: "empty", livesIn: S.scene });
        const chairDef = c.addDefinition(s, { kind: "mesh", geometry: makeGeometryBlock(1, [], 3), livesIn: S.scene });
        const wallDef = c.addDefinition(s, { kind: "mesh", geometry: makeGeometryBlock(1, [], 4), livesIn: S.scene });
        const chair = addPart(c, s, floor, chairDef, {}, { "in_layer.layer": LF }).guid;
        const wall = addPart(c, s, floor, wallDef).guid;
        const a = addPart(c, s, S.scene, floor, { position: { xyz: [0, 0, 3000] } }, { "in_layer.layer": L2 }).guid;
        const b = addPart(c, s, S.scene, floor, { position: { xyz: [9000, 0, 3000] } }).guid;
        out = { c, scene: S.scene, L2, LF, a, b, chair, wall };
      });
      return out;
    }
    function setLayer(c: ProjectFile, guid: string, on: boolean): void { step(c, "toggle", (s) => c.table("common", "layer").set(s, "visible", layerRow(c, guid), on ? 1 : 0)); }
    function vis(c: ProjectFile, scene: string, path: string): boolean {
      const x = same(c, scene, `vis ${path}`), r = byPath(x).get(path);
      assert(r !== undefined, `no object at ${path}`);
      return (x.flags[r!] & VISIBLE) !== 0;
    }
    it("① 关「家具」：椅子不见，墙还在", () => {
      const H = house();
      setLayer(H.c, H.LF, false);
      eq(vis(H.c, H.scene, `${H.a}/${H.chair}`), false, "chair");
      eq(vis(H.c, H.scene, `${H.a}/${H.wall}`), true, "wall");
    });
    it("② 关「二楼」：椅子和墙都不见", () => {
      const H = house();
      setLayer(H.c, H.L2, false);
      eq(vis(H.c, H.scene, `${H.a}/${H.chair}`), false, "chair");
      eq(vis(H.c, H.scene, `${H.a}/${H.wall}`), false, "wall");
    });
    it("③ 两个都开：都看得见", () => {
      const H = house();
      eq(vis(H.c, H.scene, `${H.a}/${H.chair}`), true, "chair");
      eq(vis(H.c, H.scene, `${H.a}/${H.wall}`), true, "wall");
    });
    it("④ 墙传下来的层是「二楼」；椅子是「家具」", () => {
      const H = house();
      const x = same(H.c, H.scene, "layers"), m = byPath(x), E = H.c.table("common", "entity");
      eq(x.layer[m.get(`${H.a}/${H.wall}`)!], E.rowOf(H.L2), "wall");
      eq(x.layer[m.get(`${H.a}/${H.chair}`)!], E.rowOf(H.LF), "chair");
      eq(x.partAt(m.get(`${H.a}/${H.wall}`)!)!.layer, null, "wall wrote none");
    });
    it("⑤ 同一个二楼摆两次，一份在「二楼」上、一份没写层：只关「二楼」时只有前一份不见", () => {
      const H = house();
      setLayer(H.c, H.L2, false);
      eq(vis(H.c, H.scene, `${H.a}/${H.wall}`), false, "a wall");
      eq(vis(H.c, H.scene, `${H.b}/${H.wall}`), true, "b wall");
      eq(vis(H.c, H.scene, `${H.b}/${H.chair}`), true, "b chair");
    });
    it("⑥ 开关之后撤销：旗子回到原样（第 2 段没有 sync，撤销后重新展开一次比）", () => {
      const H = house();
      const before = same(H.c, H.scene, "before");
      const flagsOf = (x: Expansion): string => [...byPath(x)].sort((p, q) => (p[0] < q[0] ? -1 : 1)).map(([p, r]) => `${p}:${x.flags[r]}:${x.layer[r]}`).join(" ");
      const b = flagsOf(before);
      setLayer(H.c, H.L2, false);
      assert(flagsOf(same(H.c, H.scene, "off")) !== b, "toggling changes some flags");
      assert(!!H.c.doc.timeline.undo(), "undo");
      eq(flagsOf(same(H.c, H.scene, "after undo")), b, "flags back");
    });
  });

  describe("上限（第三十二节第 4 条；QE-8）", () => {
    /** 十层的文件：G 是一份几何；D1 摆十个 G，Dk 摆十个 D(k-1)；场景摆一个 D10。全展开 = 1 + (10^11 − 1) / 9 个物体。 */
    function tenLevels(): { c: ProjectFile; scene: string; total: number } {
      const S = sample();
      const c = S.c;
      step(c, "ten", (s) => {
        let prev = c.addDefinition(s, { kind: "mesh", geometry: makeGeometryBlock(1, [], 5), livesIn: S.scene });
        for (let k = 1; k <= 10; k++) {
          const d = c.addDefinition(s, { kind: "empty", livesIn: S.scene });
          for (let i = 0; i < 10; i++) addPart(c, s, d, prev, { position: { xyz: [i, k, 0] } });
          prev = d;
        }
        addPart(c, s, S.scene, prev);
      });
      // 样本里 scene 原来就有 3 个物体（根、坦克 + 坦克里一个、空的）
      return { c, scene: S.scene, total: 4 + (10 ** 11 - 1) / 9 };
    }
    it("十层的文件、上限 1000：不崩；标 OVER_BUDGET；live + missing() = 全展开的个数；complete = false；截掉的是最深的那一层", () => {
      const T = tenLevels();
      const g = graph(T.c), x = g.expand(T.scene, { maxObjects: 1000 });
      assert(x.live <= 1000, `live ${x.live}`);
      assert(x.budget.overBudget > 0, "some over budget");
      eq(x.complete, false, "not complete");
      eq(x.budget.max, 1000, "max");
      eq(x.live + x.budget.missing(), T.total, "live + missing = total");
      assert(x.budget.missing() >= 1e10, "missing ≥ 1e10");
      let maxPlaced = 0, minOver = Infinity, over = 0;
      for (let r = 0; r < x.rows; r++) {
        if (x.def[r] < 0) continue;
        const d = x.path(r).length;
        if (x.flags[r] & OVER_BUDGET) { over++; minOver = Math.min(minOver, d); eq(x.firstChild[r], -1, "over-budget object has no children"); }
        else maxPlaced = Math.max(maxPlaced, d);
      }
      eq(over, x.budget.overBudget, "overBudget counts the flagged");
      assert(maxPlaced - minOver <= 1, `cut at the deepest level: placed to ${maxPlaced}, first cut at ${minOver}`);
      // 一个物体要么孩子全摆，要么一个都不摆
      for (let r = 0; r < x.rows; r++) {
        if (x.def[r] < 0 || x.firstChild[r] < 0) continue;
        let n = 0;
        for (let c = x.firstChild[r]; c >= 0; c = x.nextSibling[c]) n++;
        eq(n, g.defs.slotCount[x.def[r]], "all or none");
      }
    });
    it("上限正好够 = complete；上限 1 = 只有根，根标 OVER_BUDGET", () => {
      const S = sample();
      const x = graph(S.c).expand(S.scene, { maxObjects: 4 });
      assert(x.complete, "4 is enough");
      const y = graph(S.c).expand(S.scene, { maxObjects: 1 });
      eq(y.live, 1, "only root");
      assert((y.flags[y.root] & OVER_BUDGET) !== 0, "root over budget");
      eq(y.budget.missing(), 3, "missing 3");
    });
    it("expandChildren 补齐（照上限）、collapse 收起来标 COLLAPSED、不再算 OVER_BUDGET", () => {
      const S = sample();
      const x = graph(S.c).expand(S.scene, { maxObjects: 1 });
      x.collapse(x.root);
      assert((x.flags[x.root] & COLLAPSED) !== 0, "collapsed");
      eq(x.budget.overBudget, 0, "collapsing clears over budget");
      x.expandChildren(x.root);
      assert((x.flags[x.root] & (COLLAPSED | OVER_BUDGET)) === OVER_BUDGET, "still over budget at max 1");
      const g = graph(S.c), y = g.expand(S.scene, { maxObjects: BIG });
      const tank = byPath(y).get(S.parts[0])!;
      y.collapse(tank);
      eq(y.live, 3, "tank's child gone");
      eq(y.complete, true, "collapsed is not incomplete");
      y.expandChildren(tank);
      eq(diff(y, naiveExpand(S.c, S.scene)).join("\n"), "", "back to the full expansion");
    });
    it("maxObjects 不给 / 不是正整数 / 超过 2^28 = 抛", () => {
      const S = sample(), g = graph(S.c);
      for (const m of [0, -1, 1.5, NaN, 2 ** 28 + 1]) {
        let threw = false;
        try { g.expand(S.scene, { maxObjects: m }); } catch { threw = true; }
        assert(threw, `maxObjects ${m}`);
      }
    });
  });

  describe("句柄（QE-5）", () => {
    it("放掉的行句柄作废、再用的行句柄不同；一行用满就退休、不再进空位链", () => {
      const S = sample();
      const x = graph(S.c, 2).expand(S.scene, { maxObjects: BIG });
      const seen = new Set<number>();
      const take = (): Handle[] => { const hs: Handle[] = []; for (let r = 0; r < x.rows; r++) if (x.def[r] >= 0) { const h = x.handleOf(r); assert(!seen.has(h), `handle ${h} reused`); seen.add(h); hs.push(h); } return hs; };
      const h0 = take();
      const rows0 = x.rows;
      x.collapse(x.root);
      for (const h of h0) if (h !== x.handleOf(x.root)) eq(x.rowOf(h), -1, "freed handle is dead");
      seen.delete(x.handleOf(x.root));
      x.expandChildren(x.root);
      take();
      eq(x.rows, rows0, "second round reuses the freed rows");
      // 行被重新用了（摆着新的物体），原来那些句柄照样是死的，不会指到新物体上
      for (const h of h0) if (h !== x.handleOf(x.root)) eq(x.rowOf(h), -1, "old handle stays dead after its row is reused");
      x.collapse(x.root);
      seen.delete(x.handleOf(x.root));
      x.expandChildren(x.root);
      take();
      eq(x.rows, rows0 + 3, "rows used twice are retired; new rows are taken");
      eq(x.rowOf(x.handleOf(x.root)), x.root, "root handle round-trips");
      eq(x.rowOf(-1 as Handle), -1, "bad handle");
      eq(x.rowOf(2 ** 60 as Handle), -1, "unsafe handle");
    });
  });

  describe("同一样东西在同一张表里两行 = 行号最小的那一行算数（第三十三节补 1）", () => {
    it("位置、part、层、层的开关各两行：展开照最小那一行，和笨办法一样", () => {
      const S = sample(), c = S.c;
      const blk = partsBlock(S.scene);
      const tankRow = rowOf(c, blk, S.parts[0]), hidRow = rowOf(c, blk, S.parts[2]);
      midStep(c, (s) => {
        const P = c.table(blk, "position");
        // 坦克原来的位置删掉，再加两行：哪一行行号小哪一行算数
        for (const r of rowsFor(P, tankRow)) P.deleteRow(s, r);
        P.addRow(s, { entity: tankRow, xyz: [7, 8, 9] });
        P.addRow(s, { entity: tankRow, xyz: [70, 80, 90] });
        // 空的那个部件多一行 part（摆 geo2）：原来那一行（摆 empty）行号小
        c.table(blk, "part").addRow(s, { entity: hidRow, in: c.refRow(s, blk, S.scene), of: c.refRow(s, blk, S.geo2) });
        // 坦克多一行 in_layer，指着另一层
        const L = S.mint();
        addEntity(c, s, "common", L, { layer: { visible: 0 } });
        c.table(blk, "in_layer").addRow(s, { entity: tankRow, layer: c.refRow(s, blk, L) });
        // 原来那一层在 common 多一行开关（关着）：原来那一行（开着）行号小
        c.table("common", "layer").addRow(s, { entity: rowOf(c, "common", S.layer), visible: 0 });
      }, () => {
        const x = same(c, S.scene, "duplicates");
        const P = c.table(blk, "position"), rs = rowsFor(P, tankRow), step = P.grid("xyz")!.step;
        eq(rs.length, 2, "two position rows");
        const tank = byPath(x).get(S.parts[0])!;
        eq(x.matrix[tank * 12 + 3], P.col("xyz")[3 * rs[0]] * step, "translation from the smallest row");
        eq(x.definition(x.def[byPath(x).get(S.parts[2])!] as DefIndex).where.guid, S.empty, "part: smallest row's of");
        eq(x.layer[tank], c.table("common", "entity").rowOf(S.layer), "in_layer: smallest row");
        assert((x.flags[tank] & VISIBLE) !== 0, "layer switch: smallest row (on)");
      });
    });
    it("common 里一步当中两行写着同一个 GUID = 整块 common 按 GUID 问不了：所有定义都断了（和 ProjectFile.homeOf 答 null 一样），连根也是占位", () => {
      const S = sample(), c = S.c;
      midStep(c, (s) => { c.table("common", "entity").addRow(s, { guid: S.geo2, absent: 0 }); }, () => {
        const g = graph(c), x = same(c, S.scene, "dup guid", g);
        eq(x.live, 1, "only the root");
        assert((x.flags[x.root] & PLACEHOLDER) !== 0, "root placeholder");
        const ph = x.definition(x.def[x.root] as DefIndex).placeholder!;
        eq(ph.state, "broken", "broken");
        assert(ph.state === "broken" && ph.why.includes(S.geo2), "why names the duplicate");
        eq(x.complete, false, "incomplete");
      });
      // 落定之后（这一步取消了）又全了
      assert(same(c, S.scene, "after cancel").complete, "complete again");
    });
  });

  describe("绕圈（这一段的读法：路径上已经有的定义 = CYCLE）", () => {
    it("geo 里摆 geo2、geo2 里摆 geo；empty 里摆自己：绕回来的那一个标 CYCLE、算一个、不往下；和笨办法一样", () => {
      const S = sample(), c = S.c;
      midStep(c, (s) => { addPart(c, s, S.geo2, S.geo); addPart(c, s, S.empty, S.empty); }, () => {
        const x = same(c, S.scene, "cycles", graph(c), 5000);
        let cyc = 0;
        for (let r = 0; r < x.rows; r++) if (x.def[r] >= 0 && x.flags[r] & CYCLE) { cyc++; eq(x.firstChild[r], -1, "cycle has no children"); }
        eq(cyc, 2, "two cycle objects");
        eq(x.complete, true, "a cycle is not a placeholder");
        same(c, S.scene2, "cycles from scene2", graph(c), 5000);
        const y = graph(c).expand(S.scene, { maxObjects: 2 });
        assert(Number.isFinite(y.budget.missing()), "missing() terminates on a cyclic graph");
      });
    });
  });

  describe("部件住在哪说不清 = 断了（rules.ts homeAt 的三条，和 ProjectFile.homeOf 对拍）", () => {
    it("自己带 part_block 又写了 lives_in：它和住在它那一块的全断了", () => {
      const S = sample(), c = S.c;
      midStep(c, (s) => {
        c.table("common", "lives_in").addRow(s, { entity: rowOf(c, "common", S.scene), block: rowOf(c, "common", S.scene2) });
      }, () => {
        const g = graph(c), x = same(c, S.scene2, "both", g);
        const r = byPath(x).get(S.parts[3])!;
        eq(x.definition(x.def[r] as DefIndex).placeholder!.state, "broken", "scene broken");
        for (const d of [S.geo, S.geo2, S.empty]) eq(g.defs.state[g.defs.indexOf(d)], 3, `${d} lives in a broken home`);
      });
    });
    it("两样都没有；lives_in 指着一个不自成一块的定义：这两个断了，别的照常", () => {
      const S = sample(), c = S.c;
      midStep(c, (s) => {
        const LI = c.table("common", "lives_in");
        for (const r of rowsFor(LI, rowOf(c, "common", S.geo2))) LI.deleteRow(s, r);
        for (const r of rowsFor(LI, rowOf(c, "common", S.empty))) LI.deleteRow(s, r);
        LI.addRow(s, { entity: rowOf(c, "common", S.empty), block: rowOf(c, "common", S.geo) });
      }, () => {
        const g = graph(c), x = same(c, S.scene, "neither / bad target", g);
        const m = byPath(x);
        eq(x.definition(x.def[m.get(`${S.parts[0]}/${S.parts[1]}`)!] as DefIndex).placeholder!.state, "broken", "geo2");
        eq(x.definition(x.def[m.get(S.parts[2])!] as DefIndex).placeholder!.state, "broken", "empty");
        eq(x.definition(x.def[m.get(S.parts[0])!] as DefIndex).placeholder, null, "geo still fine");
      });
    });
  });

  describe("占位：从别处来的、没装、断了", () => {
    it("摆一个材质、一个文件里没有的 GUID = 断了；摆一个链接进来的定义 = 从别处来的；都不往下展、complete = false", () => {
      const S = sample(), c = S.c;
      let ghost = "", alien = "";
      midStep(c, (s) => {
        ghost = S.mint(); alien = S.mint();
        addPart(c, s, S.scene, S.mat);
        addPart(c, s, S.scene, ghost);
        const e = c.table("common", "entity").addRow(s, { guid: alien, absent: 1 });
        c.table("common", "imports").addRow(s, { entity: e, remote_guid: S.mint(), how: "link", as: "definition" });
        addPart(c, s, S.scene, alien);
      }, () => {
        const g = graph(c), x = same(c, S.scene, "placeholders", g);
        eq(x.complete, false, "incomplete");
        const st = (guid: string): string => x.definition(g.defs.indexOf(guid) as DefIndex).placeholder?.state ?? "ok";
        eq(st(S.mat), "broken", "material");
        eq(st(ghost), "broken", "ghost");
        eq(st(alien), "alien", "alien");
        eq(x.definition(g.defs.indexOf(alien) as DefIndex).kind, null, "alien kind unknown");
      });
    });
    it("部件那一块没装 = 没装（占位）；装上之后重新展开就全了", async () => {
      const S = sample();
      const bytes = (await saveBytes(S.c)).bytes;
      const c = await openBytes(bytes);
      await c.load("common");
      await c.load(partsBlock(S.scene2));
      const g = graph(c), x = same(c, S.scene2, "unloaded", g);
      eq(x.live, 2, "scene2 + one placeholder");
      const r = byPath(x).get(S.parts[3])!;
      const info = x.definition(x.def[r] as DefIndex);
      eq(info.placeholder!.state, "unloaded", "unloaded");
      eq(x.complete, false, "incomplete");
      await c.loadAll();
      const y = same(c, S.scene2, "loaded");
      assert(y.complete, "complete once loaded");
    });
  });

  it("dispose：之后调什么都抛；图上开着的少一个", () => {
    const S = sample(), g = graph(S.c);
    const x = g.expand(S.scene, { maxObjects: BIG });
    eq(g.openExpansions, 1, "one open");
    x.dispose();
    eq(x.disposed, true, "disposed");
    eq(g.openExpansions, 0, "none open");
    let threw = 0;
    for (const f of [() => x.live, () => x.matrix, () => x.handleOf(0), () => x.path(0), () => x.budget]) { try { f(); } catch { threw++; } }
    eq(threw, 5, "everything throws");
    x.dispose();
  });

  it("随机的文件（含重复的行、绕圈、断的引用、关着的层、藏、锁）：和笨办法按路径一样", () => {
    let cases = 0, objects = 0;
    for (let seed = 1; seed <= 60; seed++) {
      let st = seed * 2654435761 >>> 0;
      const rnd = (n: number): number => { st = (Math.imul(st, 1664525) + 1013904223) >>> 0; return st % n; };
      const S = sample({ ...opts(), mintGuid: guidSeq(seed) });
      const c = S.c, blk = partsBlock(S.scene);
      midStep(c, (s) => {
        const layers = [S.layer];
        for (let i = 0; i < 3; i++) { const L = S.mint(); addEntity(c, s, "common", L, { layer: { visible: rnd(2) } }); layers.push(L); }
        const defs = [S.scene, S.geo, S.geo2, S.empty];
        for (let i = 0; i < 4 + rnd(4); i++) defs.push(rnd(2) ? c.addDefinition(s, { kind: "empty", livesIn: S.scene }) : c.addDefinition(s, { kind: "mesh", geometry: makeGeometryBlock(1, [], i), livesIn: S.scene }));
        const targets = [...defs, S.mat, S.mint()];
        for (let i = 0; i < 10 + rnd(10); i++) {
          const comps: Record<string, Record<string, number | number[]>> = {};
          if (rnd(3)) comps.position = { xyz: [rnd(2000) - 1000, rnd(2000) - 1000, rnd(500)] };
          if (rnd(3) === 0) comps.rotation = { axis: [rnd(3) - 1, rnd(3) - 1, 1], angle: rnd(360) };
          if (rnd(4) === 0) comps.scale = { xyz: [1 + rnd(3), -1, 0.5] };
          if (rnd(6) === 0) comps.hidden = {};
          if (rnd(6) === 0) comps.locked = {};
          const refs: Record<string, string> = rnd(3) === 0 ? { "in_layer.layer": layers[rnd(layers.length)] } : {};
          const inDef = defs[rnd(defs.length)], ofDef = targets[rnd(targets.length)];
          const p = addPart(c, s, inDef, ofDef, comps, refs);
          // 重复的行
          if (rnd(5) === 0) c.table(blk, "position").addRow(s, { entity: p.row, xyz: [rnd(100), rnd(100), rnd(100)] });
          if (rnd(8) === 0) c.table(blk, "part").addRow(s, { entity: p.row, in: c.refRow(s, blk, defs[rnd(defs.length)]), of: c.refRow(s, blk, targets[rnd(targets.length)]) });
          if (rnd(8) === 0) c.table(blk, "in_layer").addRow(s, { entity: p.row, layer: c.refRow(s, blk, layers[rnd(layers.length)]) });
        }
        if (rnd(2)) c.table("common", "layer").addRow(s, { entity: rowOf(c, "common", layers[rnd(layers.length)]), visible: rnd(2) });
      }, () => {
        const g = graph(c);
        for (const root of [S.scene, S.scene2]) {
          const n = naiveExpand(c, root, 20000);
          if (n.truncated) continue;
          const x = g.expand(root, { maxObjects: 50000 });   // 笨办法最多 2 万个，上限不起作用
          eq(diff(x, n).slice(0, 5).join("\n"), "", `seed ${seed} root ${root}`);
          cases++; objects += n.objects.size;
          x.dispose();
        }
      });
    }
    assert(cases >= 100, `cases ${cases}`);
    assert(objects > 1000, `objects ${objects}`);
  });
});
