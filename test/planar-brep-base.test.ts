// test/planar-brep-base.test.ts —— planar-brep 系统的底座：读、每一个原子、每一种拒绝（BRep 工单第 31 刀）。
// created 2026-12-25 by Claude Code（BRep 工单第 31 刀）。接口 = ai-docs/20261222-planar-brep-engine-proposal.d.ts。
// 拒绝的每一条都核「抛了一格没写」（refuses 拍整份表的前后）。并点 = ./planar-brep-merge-points.test.ts，随机乱走 = ./planar-brep-base-walk.test.ts。
import { describe, it, eq, assert } from "./runner.mjs";
import { savedFiles, inspectDocument } from "./document-file-kit.ts";
import { memoryFiles } from "../src/catsup-file/index.ts";
import { activeSelectionOf, builtinColumnOf, PLANAR_BREP_GEOMETRY_TYPE, PLANAR_BREP_GRID } from "../src/document-model/geometry-type/index.ts";
import { STANDARD_REGISTRATIONS } from "../src/document-model/document/index.ts";
import { readPlanarBrep, type PlanarBrepWrite, type Plane } from "../src/systems/planar-brep/index.ts";
import { addNotes, bench, build, edgeWords, G, indexColumn, marks, noteCells, numbers, outerWord, photo, PLANE, refs, refuses, ringOf, rows, same, samePhoto, sameReads, up, word } from "./planar-brep-base-kit.ts";

const L = PLANAR_BREP_GRID.coordinateLimit;

describe("planar-brep 的底座：点、边、组", () => {
  it("加、挪、设归属、删；拒绝不落格的、出界的、死的、重复的、还连着边的", () => {
    const b = bench();
    b.run((w) => {
      const group = w.addGroup(), p = w.addPoints([1, 2, 3, L, -L, 0], group);
      same([w.position(p), w.position(p + 1), w.group(p + 1)], [[1, 2, 3], [L, -L, 0], group]);
      w.movePoints([p + 1], [4, 5, 6]); w.setGroup([p], -1);
      same([w.position(p + 1), w.group(p), w.group(p + 1)], [[4, 5, 6], -1, group]);
      const e = w.addEdges([p, p + 1]), lone = w.addPoints([7, 7, 7], -1);
      same([w.ends(e), w.edgeBetween(p + 1, p), w.edgeBetween(p, lone), w.edgeBetween(p, p)], [[p, p + 1], e, -1, -1]);
      refuses(b, w, /not an integer grid coordinate/, (x) => x.addPoints([0, 0, 0.5], -1));
      refuses(b, w, /not an integer grid coordinate/, (x) => x.addPoints([0, 0, L + 1], -1));
      refuses(b, w, /not groups of three/, (x) => x.addPoints([0, 0], -1));
      refuses(b, w, /group 5 is not a live row/, (x) => x.addPoints([0, 0, 0], 5));
      refuses(b, w, /not an integer grid coordinate/, (x) => x.movePoints([p, lone], [0, 0, 0, NaN, 0, 0]));
      refuses(b, w, /3 numbers, expected 6/, (x) => x.movePoints([p, lone], [0, 0, 0]));
      refuses(b, w, /point 0 is given twice/, (x) => x.movePoints([p, p], [0, 0, 0, 1, 1, 1]));
      refuses(b, w, /point 99 is not a live row/, (x) => x.setGroup([p, 99], -1));
      refuses(b, w, /group 9 is not a live row/, (x) => x.setGroup([p], 9));
      refuses(b, w, /point 0 still has edges/, (x) => x.removePoints([lone, p]));
      refuses(b, w, /from point 0 to itself/, (x) => x.addEdges([p, lone, p, p]));
      refuses(b, w, /already have an edge/, (x) => x.addEdges([p + 1, p]));
      refuses(b, w, /already have an edge/, (x) => x.addEdges([p, lone, lone, p]));
      refuses(b, w, /not pairs/, (x) => x.addEdges([p]));
      refuses(b, w, /point 77 is not a live row/, (x) => x.addEdges([p, 77]));
      refuses(b, w, /still has points/, (x) => x.removeGroup(group));
      w.removeEdges([e]); w.removePoints([p, lone]);
      refuses(b, w, /point 0 is not a live row/, (x) => x.addEdges([p, p + 1]));
      refuses(b, w, /edge 0 is not a live row/, (x) => x.removeEdges([e]));
      same([w.position(p), w.ends(e), w.alive("point", p), w.end("point")], [[1, 2, 3], [p, p + 1], false, 3], "这一步里删掉的行还读得到、号还占着");
      eq(w.addPoints([0, 0, 0], -1), 3, "删过的号不再发");
      w.setGroup([p + 1], -1); w.removeGroup(group);
      refuses(b, w, /group 0 is not a live row/, (x) => x.setAxes(group, PLANE));
    });
    eq(b.read().end("point"), 2);
  });
  it("组的轴以格为单位读写，换算照那一列自己写的单位；不强制整数", () => {
    const b = bench(), axes: Plane = [[1500, 0, 0], [1500 + Math.SQRT1_2, Math.SQRT1_2, 0], [1500 - Math.SQRT1_2, Math.SQRT1_2, 0]];
    b.run((w) => {
      const a = w.addGroup(), c = w.addGroup(axes);
      same(w.axes(a), [[0, 0, 0], [1, 0, 0], [0, 1, 0]], "默认 = 定义坐标轴，一格长");
      same(w.axes(c), axes);
      w.setAxes(a, axes); same(w.axes(a), axes);
      refuses(b, w, /not a finite number/, (x) => x.setAxes(a, [[0, 0, 0], [Infinity, 0, 0], [0, 1, 0]]));
      refuses(b, w, /not a finite number/, (x) => x.addGroup([[0, 0, 0], [NaN, 0, 0], [0, 1, 0]]));
    });
    const spec = b.d.reader.table(G, "group")!.columns()[0];
    eq(spec.unit, "1e-6 m");   // 现在登记着的长度单位只有这一个，正好一格
    same(b.read().axes(0), axes);
  });
  it("不是 planar_brep 的定义 = 抛", () => {
    const b = bench(), other = "00000000-0000-4000-8000-0000000000b2";
    b.d.runGesture([{ name: "document.asset.add", args: { asset: other, type: "definitions", properties: { geometry_type: { value: "mesh" } } } }]);
    let said = "";
    try { readPlanarBrep(b.d.reader, other); } catch (e) { said = String(e); }
    assert(/"mesh", not planar_brep/.test(said), said);
  });
});

describe("planar-brep 的底座：切边", () => {
  it("两张面共用的边切两刀：顺着走的、反着走的各接各的，after 是切完后的直接前角；两张面、悬着的边一批做", () => {
    const b = bench();
    b.run((w) => {
      const s = build(w, "ABCDEFX", [{ outer: "ABCD" }, { outer: "BAEF" }], ["CX"]), { A, B, C, X } = s.p;
      const ab = w.edgeBetween(A, B), cx = w.edgeBetween(C, X), [along, against] = w.uses(ab), g = w.addGroup();
      w.setGroup([A], g);
      const [cut, lone] = w.splitEdges([{ edge: ab, positions: [[1, 0, 0], [2, 0, 0]] }, { edge: cx, positions: [[9, 9, 9]] }]);
      const [P, Q] = cut.map((x) => x.point);
      same([w.ends(ab), w.ends(cut[0].edge), w.ends(cut[1].edge)], [[A, P], [P, Q], [Q, B]], "原来那一行留给挨着 a 的那一段");
      same([w.position(P), w.position(Q), w.group(P), w.group(Q), w.group(lone[0].point)], [[1, 0, 0], [2, 0, 0], g, g, -1]);
      same(ringOf(w, w.outer(s.faces[0])).map((c) => w.corner(c).point), [A, P, Q, B, C, s.p.D]);
      same(ringOf(w, w.outer(s.faces[1])).map((c) => w.corner(c).point), [B, Q, P, A, s.p.E, s.p.F]);
      eq(w.corner(along).edge, ab); eq(w.corner(against).edge, cut[1].edge, "反着走的角改挂到挨着 b 的那条新边");
      for (const x of cut) { eq(x.corners.length, 2); for (const { after, corner } of x.corners) { eq(w.previous(corner), after); eq(w.corner(corner).point, x.point); } }
      same(cut[0].corners.map((x) => x.after), [along, cut[1].corners[1].corner], "反着走的倒序接：P 的前一个是 Q 上的新角");
      same([lone[0].corners, w.ends(cx), w.ends(lone[0].edge)], [[], [C, lone[0].point], [lone[0].point, X]]);
      same(w.splitEdges([{ edge: cx, positions: [] }]), [[]]);
      refuses(b, w, /edge 0 is given twice/, (x) => x.splitEdges([{ edge: 0, positions: [[0, 0, 0]] }, { edge: 0, positions: [[1, 1, 1]] }]));
      refuses(b, w, /not an integer grid coordinate/, (x) => x.splitEdges([{ edge: 0, positions: [[0, 0, 0]] }, { edge: 1, positions: [[0.5, 0, 0]] }]));
      refuses(b, w, /edge 99 is not a live row/, (x) => x.splitEdges([{ edge: 99, positions: [[0, 0, 0]] }]));
    });
    eq(b.seen.disagreed.join(), "");
  });
  it("桥上来回两次经过分别报，各自接在自己那一侧；连着掉头的地方也对", () => {
    const b = bench();
    b.run((w) => {
      // ABCD 从 A 搭一座桥到 E 再回来：圈在 E 掉头
      const s = build(w, "ABCDE", [{ outer: "ABCDAE" }]), { A, E } = s.p, ae = w.edgeBetween(A, E);
      const [[P, Q]] = w.splitEdges([{ edge: ae, positions: [[1, 1, 0], [2, 2, 0]] }]);
      same(ringOf(w, w.outer(s.faces[0])).map((c) => w.corner(c).point), [A, s.p.B, s.p.C, s.p.D, A, P.point, Q.point, E, Q.point, P.point]);
      for (const x of [P, Q]) { eq(x.corners.length, 2); for (const { after, corner } of x.corners) eq(w.previous(corner), after); }
      eq(new Set([...P.corners, ...Q.corners].map((x) => x.corner)).size, 4);
    });
    eq(b.read().uses(0).length > 0, true);
  });
});

describe("planar-brep 的底座：并边", () => {
  it("两张面中间的点去掉：小行号的边留着、方向不变，首角被删就改挂到下一个留下的角", () => {
    const b = bench();
    b.run((w) => {
      const s = build(w, "PABCDEF", [{ outer: "PBCDA" }, { outer: "BPAEF" }]), { P, A, B } = s.p;   // P 在 A–B 当中，是第一张面的首角
      const pb = w.edgeBetween(P, B), ap = w.edgeBetween(A, P), corners = [...w.cornersAt(P)], next = w.corner(w.outer(s.faces[0])).next;
      const { joined, cleared } = w.joinEdges([P]);
      same(joined, [{ kept: Math.min(pb, ap), removed: Math.max(pb, ap), corners }]);
      same([w.ends(pb), w.alive("edge", ap), w.alive("point", P), cleared], [[A, B], false, false, []]);
      eq(w.outer(s.faces[0]), next);
      same([outerWord(w, s, s.faces[0]), outerWord(w, s, s.faces[1])], ["BCDA", "BAEF"]);
    });
  });
  it("空的一批：什么都不做", () => { const b = bench(); b.run((w) => { build(w, "ABC", [{ outer: "ABC" }]); const was = photo(b.d); same(w.joinEdges([]), { joined: [], cleared: [] }); samePhoto(photo(b.d), was); }); });
  it("整批照先后看前面并完的样子：单做都行、合起来撞边的整批拒绝；批内形成同一条边也拒", () => {
    const b = bench();
    b.run((w) => {
      const s = build(w, "ABCDXY", [], ["AB", "BC", "CD", "DA", "AX", "DY"]), { B, C } = s.p;
      refuses(b, w, /already have an edge/, (x) => x.joinEdges([B, C]));
      const alone = photo(b.d);
      w.joinEdges([B]);
      eq(w.edgeBetween(s.p.A, C) >= 0, true);
      assert(photo(b.d) !== alone);
    });
    b.run((w) => { const s = build(w, "KLMN", [], ["KL", "LM", "MN", "NK"]); refuses(b, w, /already have an edge/, (x) => x.joinEdges([s.p.L, s.p.N])); });
  });
  it("一圈合计会剩不到三个角、在这个点上掉头、不是正好两条边、点重复：都拒", () => {
    const b = bench();
    b.run((w) => {
      const s = build(w, "ABCDE", [{ outer: "ABCDE" }]), { A, C, D } = s.p;
      w.joinEdges([A, C]);
      eq(ringOf(w, w.outer(s.faces[0])).length, 3);
      refuses(b, w, /fewer than 3 corners|already have an edge/, (x) => x.joinEdges([D]));
      refuses(b, w, /point 3 is given twice/, (x) => x.joinEdges([D, D]));
      refuses(b, w, /point 0 is not a live row/, (x) => x.joinEdges([A]));
    });
    b.run((w) => {
      const s = build(w, "PQRSTU", [{ outer: "PQRPST" }], ["TU"]);   // P 上四条边；T 上三条
      refuses(b, w, /has 4 edges, expected 2/, (x) => x.joinEdges([s.p.P]));
      refuses(b, w, /has 3 edges, expected 2/, (x) => x.joinEdges([s.p.T]));
      refuses(b, w, /has 1 edges, expected 2/, (x) => x.joinEdges([s.p.U]));
    });
  });
  it("缝和桥：来回两次经过各少一个角；只有一来一回的圈会缩光就拒；掉头的点拒", () => {
    const b = bench();
    b.run((w) => {
      const s = build(w, "ABCDEF", [{ outer: "ABCDAEFE" }]), { A, E, F } = s.p;   // 桥 A–E–F，在 F 掉头
      const corners = w.cornersAt(E);
      eq(corners.length, 2);
      const { joined } = w.joinEdges([E]);
      same(joined[0].corners, corners);
      same([outerWord(w, s, s.faces[0]), w.edgeBetween(A, F) >= 0], ["ABCDAF", true]);
    });
    b.run((w) => {
      const s = build(w, "KLMX", [{ outer: "KLML" }], ["KX", "XM"]);   // 圈 K L M L：L 上有两条边、两次经过，去掉就剩 K M 两个角；X 不在圈上
      refuses(b, w, /fewer than 3 corners/, (x) => x.joinEdges([s.p.L]));
      const t = build(w, "QRST", [{ outer: "QRSTSR" }]);   // 两头掉头的一条线
      refuses(b, w, /expected 2/, (x) => x.joinEdges([t.p.Q]));
      w.joinEdges([t.p.R]);
      eq(outerWord(w, t, t.faces[0]), "QSTS");
      refuses(b, w, /fewer than 3 corners/, (x) => x.joinEdges([t.p.S]));
    });
    b.run((w) => {
      // 点 P 有两条边 PA、PB，圈却从 A 来、又回 A（在 P 掉头），另一条边 PB 没有角用
      const s = build(w, "ABCP", [{ outer: "ABCAP" }], ["PB"]);
      refuses(b, w, /already have an edge/, (x) => x.joinEdges([s.p.P]));
    });
    b.run((w) => {
      const s = build(w, "ABCPD", [{ outer: "ABCAP" }], ["PD"]);
      refuses(b, w, /turns back at point/, (x) => x.joinEdges([s.p.P]));
    });
  });
  it("一批并掉一串点 = 一个一个并；首角和它后面的一起没了也一样", () => {
    for (const outer of ["ABCDEF", "BCDEFA", "CDEFAB"]) for (const order of ["BCD", "DCB", "CBD", "BDC"]) {
      const b = bench();
      const shape = (w: PlanarBrepWrite) => build(w, "ABCDEFG", [{ outer }, { outer: "EDCBAG" }]);
      const batch = b.trying((segment) => segment((w) => { const s = shape(w); w.joinEdges([...order].map((c) => s.p[c])); return photo(b.d, false); }));
      const single = b.trying((segment) => { const s = segment(shape); for (const c of order) segment((w) => w.joinEdges([s.p[c]])); return photo(b.d, false); });
      samePhoto(batch, single, `${outer} ${order}`);
    }
  });
});

describe("planar-brep 的底座：换圈", () => {
  it("空的定义建出一张开窗的面，再照反的顺序拆到空", () => {
    const b = bench();
    b.run((w) => { const s = build(w, "ABCDefgh", [{ outer: "ABCD", holes: ["ehgf"] }]); same([outerWord(w, s, 0), word(w, s, w.hole(0).corner), w.holes(0), w.frontClockwise(0), w.plane(0)], ["ABCD", "ehgf", [0], false, PLANE]); });
    sameReads(b.read(), b.read());
    b.run((w) => {
      const { removedCorners, removedHoles, faces } = w.setLoops([], [0]);
      same([removedCorners, removedHoles, faces], [[0, 1, 2, 3, 4, 5, 6, 7], [0], []]);
      w.removeEdges(rows(w, "edge")); w.removePoints(rows(w, "point"));
    });
    for (const d of ["point", "edge", "corner", "face", "hole"] as const) eq(b.read().end(d), 0);
  });
  it("切开一张面：留着的角行不变，只写变了的格，洞可以换主人而不换行", () => {
    const b = bench();
    b.run((w) => {
      const s = build(w, "ABCDefg", [{ outer: "ABCD", holes: ["efg"] }]), { B, D } = s.p, [a, c1, c2, c3] = ringOf(w, 0);
      const bd = w.addEdges([B, D]);
      const out = w.setLoops([
        { face: 0, outer: { corners: [{ keep: a }, { keep: c1 }, { keep: c3 }] } },
        { face: -1, outer: { corners: [{ point: B }, { keep: c2 }, { point: D }] }, holes: [{ hole: 0, loop: { loop: w.hole(0).corner } }], plane: PLANE, frontClockwise: true },
      ]);
      same([outerWord(w, s, 0), outerWord(w, s, out.faces[1])], ["ABD", "BCD"]);
      same([w.corner(c1).edge, w.outer(0), w.frontClockwise(1)], [bd, a, true]);
      same([out.holes, w.hole(0).face, w.holes(0), out.removedCorners, out.removedHoles], [[[], [0]], 1, [], [], []]);
      same(out.corners, [[[a, c1, c3]], [[7, c2, 8]]], "整圈留着的洞不在 corners 里");
      // 并回去：第二张面删掉，它的角续用，它的洞交还
      const back = w.setLoops([{ face: 0, outer: { corners: [{ keep: a }, { keep: c1 }, { keep: c2 }, { keep: c3 }] }, holes: [{ hole: 0, loop: { loop: w.hole(0).corner } }] }], [1]);
      same([outerWord(w, s, 0), back.removedCorners, back.removedHoles, w.holes(0), w.alive("face", 1)], ["ABCD", [7, 8], [], [0], false]);
      w.removeEdges([bd]);
    });
    eq(b.seen.disagreed.join(), "");
  });
  it("首角：还在新圈上就不动，不在了用第一个位置；整圈搬来的用点名的角；旧洞行留着就续用", () => {
    const b = bench();
    b.run((w) => {
      const s = build(w, "ABCDefgh", [{ outer: "ABCD", holes: ["efgh"] }]), [a, c1, c2, c3] = ringOf(w, 0), [e, f, g, h] = ringOf(w, w.hole(0).corner);
      w.addEdges([s.p.e, s.p.g, s.p.A, s.p.C]);
      w.setLoops([{ face: 0, outer: { corners: [{ keep: c2 }, { keep: c3 }, { keep: a }] }, holes: [{ hole: 0, loop: { corners: [{ keep: g }, { keep: h }, { keep: e }] } }] }]);
      same([w.outer(0), w.hole(0)], [a, { face: 0, corner: e }], "圈从别处写起，首角还是原来那个");
      const out = w.setLoops([{ face: 0, holes: [{ hole: 0, loop: { corners: [{ keep: g }, { point: s.p.h }, { point: s.p.e }] } }] }]);
      same([w.hole(0).corner, word(w, s, w.hole(0).corner), out.removedCorners, out.removedHoles, w.alive("corner", c1), w.alive("corner", f)], [g, "ghe", up([e, h]), [], false, false], "首角没了，用第一个位置上的角，洞的行不变");
      const second = out.corners[0][0][1], moved = w.setLoops([{ face: 0, holes: [{ hole: 0, loop: { loop: second } }] }]);
      same([moved.corners, moved.removedCorners, w.hole(0).corner], [[[]], [], g], "整圈留着、首角还在 = 什么都没动");
      // 洞的行删掉，它那一圈给一个新的洞行：首角 = 点名的那个
      const fresh = w.setLoops([{ face: 0, holes: [{ hole: -1, loop: { loop: second } }], dropHoles: [0] }]);
      same([fresh.holes, fresh.removedHoles, fresh.removedCorners, w.hole(1).corner], [[[1]], [0], [], second]);
    });
  });
  it("圈倒过来写、桥、拆桥、圈经过同一个点两次", () => {
    const b = bench();
    b.run((w) => {
      const s = build(w, "ABCDefgh", [{ outer: "ABCD", holes: ["ehgf"] }]), o = ringOf(w, 0), h = ringOf(w, w.hole(0).corner), ae = w.addEdges([s.p.A, s.p.e]);
      const bridged = w.setLoops([{ face: 0, outer: { corners: [...o.map((keep) => ({ keep })), { point: s.p.A }, ...h.map((keep) => ({ keep })), { point: s.p.e }] }, dropHoles: [0] }]);
      same([outerWord(w, s, 0), w.uses(ae).length, bridged.removedCorners, bridged.removedHoles], ["ABCDAehgfe", 2, [], [0]]);
      const back = w.setLoops([{ face: 0, outer: { corners: o.map((keep) => ({ keep })) }, holes: [{ hole: -1, loop: { corners: h.map((keep) => ({ keep })) } }] }]);
      same([outerWord(w, s, 0), word(w, s, w.hole(back.holes[0][0]).corner), back.removedCorners.length], ["ABCD", "ehgf", 2]);
      const flipped = w.setLoops([{ face: 0, outer: { corners: [...o].reverse().map((keep) => ({ keep })) }, frontClockwise: true, plane: [PLANE[0], PLANE[2], PLANE[1]] }]);
      same([word(w, s, o[0]), flipped.removedCorners, w.frontClockwise(0), w.plane(0)[1]], ["ADCB", [], true, PLANE[2]]);
      w.removeEdges([ae]);
    });
    eq(b.seen.disagreed.join(), "");
  });
  it("每一种前提不满足都抛，一格没写", () => {
    const b = bench();
    b.run((w) => {
      // 面 0 开两扇窗，面 1 在旁边、共用边 BC；X 是散着的点
      const s = build(w, "ABCDefgijkQRX", [{ outer: "ABCD", holes: ["efg", "ijk"] }, { outer: "CBQR" }], ["AX", "XB", "Ae", "eB"]), { p } = s;
      const [a, b1, c, d] = ringOf(w, 0), h = ringOf(w, w.hole(0).corner), k = ringOf(w, w.hole(1).corner), other = ringOf(w, w.outer(1));
      const keep = (...xs: number[]) => ({ corners: xs.map((x) => ({ keep: x })) }), say = (reason: RegExp, action: (x: PlanarBrepWrite) => unknown): void => refuses(b, w, reason, action);
      const outer = keep(a, b1, c, d);
      say(/a ring of 2 corners/, (x) => x.setLoops([{ face: 0, outer: keep(a, b1) }]));
      say(/points 0 and 2 follow each other on a ring but have no edge/, (x) => x.setLoops([{ face: 0, outer: keep(a, c, d) }]));
      say(/follow each other on a ring but have no edge/, (x) => x.setLoops([{ face: 0, outer: { corners: [{ keep: a }, { point: p.A }, { keep: b1 }, { keep: c }, { keep: d }] } }]));
      say(/point 88 is not a live row/, (x) => x.setLoops([{ face: 0, outer: { corners: [{ keep: a }, { point: 88 }, { keep: c }] } }]));
      say(/point 88 is not a live row/, (x) => x.setLoops([{ face: 0, outer: { corners: [{ keep: a }, { move: b1, to: 88 }, { keep: c }] } }]));
      say(/corner \d+ is used twice/, (x) => x.setLoops([{ face: 0, outer: keep(a, b1, c, d, a, b1, c, d) }]));
      say(/corner \d+ is not on a ring this batch gives up/, (x) => x.setLoops([{ face: 0, outer: { corners: [{ keep: other[1] }, { keep: other[0] }, { keep: d }, { keep: a }] } }]));   // 面 1 不在这一批
      say(/corner \d+ is not on a ring this batch gives up/, (x) => x.setLoops([{ face: 0, holes: [{ hole: 0, loop: keep(k[0], k[1], k[2]) }] }]));   // 没动的洞占着自己的角
      say(/corner \d+ is not on a ring this batch gives up/, (x) => x.setLoops([{ face: 0, holes: [{ hole: -1, loop: { loop: h[0] } }] }]));
      say(/corner \d+ is used twice/, (x) => x.setLoops([{ face: 0, holes: [{ hole: 0, loop: { loop: h[0] } }, { hole: -1, loop: { loop: h[1] } }] }]));   // 整圈留用两次
      say(/corner \d+ is used twice/, (x) => x.setLoops([{ face: 0, holes: [{ hole: 0, loop: { loop: h[0] } }, { hole: 1, loop: keep(h[0], k[0], k[1]) }] }]));   // 整圈留用又逐角留用
      say(/hole 0 is given twice/, (x) => x.setLoops([{ face: 0, holes: [{ hole: 0, loop: { loop: h[0] } }], dropHoles: [0] }]));
      say(/hole 0 is given twice/, (x) => x.setLoops([{ face: 0, dropHoles: [0, 0] }]));
      say(/hole 0 belongs to face 0, not 1/, (x) => x.setLoops([{ face: 1, dropHoles: [0] }]));
      say(/hole 0 belongs to face 0, which is not in this batch/, (x) => x.setLoops([{ face: 1, holes: [{ hole: 0, loop: { loop: h[0] } }] }]));
      say(/hole 7 is not a live row/, (x) => x.setLoops([{ face: 0, dropHoles: [7] }]));
      say(/face 0 is given twice/, (x) => x.setLoops([{ face: 0, outer }, { face: 0, outer }]));
      say(/face 0 is given twice/, (x) => x.setLoops([{ face: 0, outer }], [0]));
      say(/face 1 is given twice/, (x) => x.setLoops([], [1, 1]));
      say(/face 5 is not a live row/, (x) => x.setLoops([], [5]));
      say(/a new face needs outer, plane and frontClockwise/, (x) => x.setLoops([{ face: -1, outer: { corners: [p.A, p.X, p.B].map((point) => ({ point })) }, plane: PLANE }]));
      say(/not an integer grid coordinate/, (x) => x.setLoops([{ face: 0, plane: [[0, 0, 0], [0.5, 0, 0], [0, 1, 0]] }]));
      // 同一张面的各圈不共点：新的外圈撞上没动的洞；新开的洞撞上没动的外圈；交进来的两圈互相撞
      say(/point \d+ would be on two rings of face 0/, (x) => x.setLoops([{ face: 0, outer: { corners: [{ keep: a }, { point: p.e }, { keep: b1 }, { keep: c }, { keep: d }] } }]));
      say(/point \d+ would be on two rings of face 0/, (x) => x.setLoops([{ face: 0, holes: [{ hole: -1, loop: { corners: [p.A, p.X, p.B].map((point) => ({ point })) } }] }]));
      say(/point \d+ would be on two rings of face 0/, (x) => x.setLoops([{ face: 0, holes: [{ hole: -1, loop: { corners: [p.e, p.f, p.g].map((point) => ({ point })) } }] }]));
      say(/point \d+ would be on two rings of face 0/, (x) => x.setLoops([{ face: 0, outer: { corners: [{ keep: a }, { point: p.e }, { keep: b1 }, { keep: c }, { keep: d }] }, holes: [{ hole: 0, loop: { loop: h[0] } }] }]));
      say(/point \d+ would be on two rings of face -1/, (x) => x.setLoops([{ face: -1, outer: { corners: [p.A, p.X, p.B].map((point) => ({ point })) }, holes: [{ hole: -1, loop: { corners: [p.A, p.B, p.C, p.D].map((point) => ({ point })) } }], plane: PLANE, frontClockwise: false }]));
      // 对照：同样的外圈，把那扇窗一起交出来删掉就收
      w.setLoops([{ face: 0, outer: { corners: [{ keep: a }, { point: p.e }, { keep: b1 }, { keep: c }, { keep: d }] }, dropHoles: [0] }]);
      same([outerWord(w, s, 0), w.holes(0)], ["AeBCD", [1]]);
      // 平面、正背单设
      w.setPlanes([1], [0, 0, 5, 1, 0, 5, 0, 1, 5]); w.setFrontClockwise([1], [1]);
      same([w.plane(1), w.frontClockwise(1)], [[[0, 0, 5], [1, 0, 5], [0, 1, 5]], true]);
      say(/9 numbers|expected 9/, (x) => x.setPlanes([1], [0, 0, 5]));
      say(/not an integer grid coordinate/, (x) => x.setPlanes([1], [0, 0, 5, 1, 0, 5, 0, 1, L * 2]));
      say(/is not a boolean/, (x) => x.setFrontClockwise([1], [2]));
      say(/expected 1/, (x) => x.setFrontClockwise([1], []));
      say(/still used by corners/, (x) => x.removeEdges([w.edgeBetween(p.C, p.D)]));
    });
    eq(b.seen.disagreed.join(), "");
  });
});

describe("planar-brep 的底座：结构列之外的列、引用、活动项", () => {
  const selected = (domain: "face" | "point" | "edge") => builtinColumnOf(PLANAR_BREP_GEOMETRY_TYPE, domain, "selected")!;
  it("加列、写值；结构列、缺继承规则、声明不一样、指着死行：都拒", () => {
    const b = bench();
    b.run((w) => {
      build(w, "ABCD", [{ outer: "ABCD" }]);
      w.ensureColumn("corner", numbers("uv")); w.ensureColumn("point", indexColumn("friend", "face", 2)); w.ensureColumn("hole", { name: "tag", type: "generic_int" });
      w.ensureColumn("corner", { ...numbers("uv"), inheritance: undefined });   // 已经在：以已经在的为准
      w.write("corner", "uv", [2, 0], [0.5, 0.25]); w.write("point", "friend", [1], [0, -1]);
      same([w.cells("corner", "uv", [0, 1, 2]), w.cells("point", "friend", [1, 0])], [[0.25, 0, 0.5], [0, -1, -1, -1]]);
      refuses(b, w, /corner.next is a structural column/, (x) => x.write("corner", "next", [0], [0]));
      refuses(b, w, /hole.face is a structural column/, (x) => x.ensureColumn("hole", indexColumn("face", "face")));
      refuses(b, w, /notes is not a table of the geometry/, (x) => x.ensureColumn("notes" as never, numbers("w")));
      refuses(b, w, /already there with another declaration/, (x) => x.ensureColumn("corner", marks("uv")));
      refuses(b, w, /already there with another declaration/, (x) => x.ensureColumn("point", indexColumn("friend", "face", 3)));
      refuses(b, w, /has no inheritance/, (x) => x.ensureColumn("face", { name: "w", type: "generic_float" }));
      refuses(b, w, /row-number column of nowhere/, (x) => x.ensureColumn("face", indexColumn("w", "nowhere")));
      refuses(b, w, /notes is not a table of the geometry/, (x) => x.write("notes" as never, "w", [0], [0]));
      refuses(b, w, /no column zzz/, (x) => x.write("face", "zzz", [0], [0]));
      refuses(b, w, /face 3 is not a live row/, (x) => x.write("point", "friend", [0, 1], [0, 0, 3, -1]));
      refuses(b, w, /point 1 is given twice/, (x) => x.write("point", "friend", [1, 1], [0, 0, 0, 0]));
      refuses(b, w, /expected 2/, (x) => x.write("point", "friend", [1], [0]));
      refuses(b, w, /does not go into a/, (x) => x.write("corner", "uv", [0, 1], [1, Infinity]));
      let said = ""; try { w.cells("face", "zzz", [0]); } catch (e) { said = String(e); }
      assert(/no column zzz/.test(said));
    });
    eq(b.seen.disagreed.join(), "");
  });
  it("活动项：指着的得是选中的；取消仍活动的选中先拒；删掉它指着的行，那一格也清了、报了", () => {
    const b = bench();
    b.run((w) => {
      build(w, "ABCDX", [{ outer: "ABCD" }]);
      eq(w.active(), null);
      refuses(b, w, /face 0 is not selected/, (x) => x.setActive({ domain: "face", row: 0 }));
      w.ensureColumn("face", selected("face")); w.ensureColumn("point", selected("point"));
      refuses(b, w, /face 0 is not selected/, (x) => x.setActive({ domain: "face", row: 0 }));
      w.write("face", "selected", [0], [1]); w.setActive({ domain: "face", row: 0 });
      same(w.active(), { domain: "face", row: 0 });
      refuses(b, w, /face 0 is active and has to stay selected/, (x) => x.write("face", "selected", [0], [0]));
      refuses(b, w, /point 9 is not a live row/, (x) => x.setActive({ domain: "point", row: 9 }));
      refuses(b, w, /corner cannot be active/, (x) => x.setActive({ domain: "corner" as never, row: 0 }));
      w.setActive(null); w.write("face", "selected", [0], [0]); eq(w.active(), null);
      w.write("point", "selected", [4], [1]); w.setActive({ domain: "point", row: 4 });
    });
    same(activeSelectionOf(b.d.reader, G), { domain: "point", row: 4 });
    b.run((w) => { eq(refs(w.removePoints([4])), "active.point 0[0]→point 4"); eq(w.active(), null); });
    eq(b.seen.disagreed.join(), "");
  });
  it("活动项的表没有、或者缺一列：补上", () => {
    const b = bench();
    b.run((w) => { build(w, "ABCD", [{ outer: "ABCD" }]); w.ensureColumn("edge", selected("edge")); w.write("edge", "selected", [1], [1]); });
    b.d.runGesture([{ name: "test.remove_table", args: { domain: "active" } }]);
    b.run((w) => { w.setActive(null); eq(b.d.reader.table(G, "active"), undefined, "本来就没有，清空什么都不做"); w.setActive({ domain: "edge", row: 1 }); });
    same(activeSelectionOf(b.d.reader, G), { domain: "edge", row: 1 });
    b.run((w) => w.setActive(null));
    b.d.runGesture([{ name: "document.asset.delete_attribute", args: { asset: G, domain: "active", attribute: "edge" } }]);
    b.run((w) => w.setActive({ domain: "edge", row: 1 }));
    same(activeSelectionOf(b.d.reader, G), { domain: "edge", row: 1 }, "缺的那一列补上，行还是原来那一行");
    eq(b.d.reader.table(G, "active")!.count, 1);
  });
  it("删行清掉别处指着它的格（几何自己的列、不认识的表），只接回清过的那一个分量", () => {
    const b = bench();
    b.run((w) => { build(w, "ABCDEF", [{ outer: "ABCD" }, { outer: "ABEF" }]); w.ensureColumn("point", indexColumn("home", "face")); w.write("point", "home", [0, 3], [0, 1]); });
    addNotes(b, [[0, 3], [5, 0]], [0, -1]);
    b.run((w) => {
      const { cleared } = w.setLoops([], [0]);
      eq(refs(cleared), "notes.corners 0[0]→corner 0 | notes.corners 0[1]→corner 3 | notes.corners 1[1]→corner 0 | notes.face 0[0]→face 0 | point.home 0[0]→face 0");
      same([noteCells(b, "corners"), noteCells(b, "face"), w.cells("point", "home", [0, 3])], [[-1, -1, 5, -1], [-1, -1], [-1, 1]]);
      for (const ask of [() => w.previous(0), () => w.owner(0)]) { let said = ""; try { ask(); } catch (e) { said = String(e); } assert(/planar_brep\.(previous|owner): .*corner 0/.test(said), "没了的角：没有上一个、没有主人，说出来，不编一个"); }
      const [first, , third, , home] = cleared, to = 6;
      refuses(b, w, /corner 1 is not a live row/, (x) => x.write([{ ref: first, to: 1 }]));
      refuses(b, w, /is given twice/, (x) => x.write([{ ref: first, to }, { ref: first, to: 7 }]));
      refuses(b, w, /is not cleared/, (x) => x.write([{ ref: first, to }, { ref: { ...third, part: 0 }, to }]));
      refuses(b, w, /no such part/, (x) => x.write([{ ref: { ...first, part: 2 }, to }]));
      refuses(b, w, /the row is not live/, (x) => x.write([{ ref: { ...first, index: 2 }, to }]));
      refuses(b, w, /corner 5 was not removed/, (x) => x.write([{ ref: { ...first, was: 5 }, to }]));
      refuses(b, w, /is not a row-number column of face/, (x) => x.write([{ ref: { ...first, of: "face" }, to }]));
      refuses(b, w, /is not a reference to relink/, (x) => x.write([{ ref: { ...first, domain: "corner", column: "next" }, to }]));
      refuses(b, w, /is not a reference to relink/, (x) => x.write([{ ref: { ...first, domain: "active", column: "point", of: "point" }, to }]));
      w.write([{ ref: first, to }, { ref: home, to: 1 }]);
      same([noteCells(b, "corners"), w.cells("point", "home", [0])], [[to, -1, 5, -1], [1]], "只动点名的那一个分量");
    });
    eq(b.seen.disagreed.join(), "");
  });
  it("一起删掉的行自己的格不清、不报，还读得到旧值；切边、并边也照样清别处的引用", () => {
    const b = bench();
    b.run((w) => { build(w, "ABCD", [{ outer: "ABCD" }]); w.ensureColumn("corner", indexColumn("twin", "corner")); w.write("corner", "twin", [0, 1, 2], [1, 2, 0]); w.ensureColumn("edge", indexColumn("from", "point")); w.write("edge", "from", [0, 2], [1, 1]); });
    b.run((w) => {
      eq(refs(w.joinEdges([1]).cleared), "corner.twin 0[0]→corner 1 | edge.from 0[0]→point 1 | edge.from 2[0]→point 1");
      same([w.cells("corner", "twin", [0, 1, 2]), w.cells("edge", "from", [0])], [[-1, 2, 0], [-1]]);
      eq(refs(w.setLoops([], [0]).cleared), "");
      same(w.cells("corner", "twin", [2]), [0]);
    });
  });
});

describe("planar-brep 的底座：撤销、重做、存开", () => {
  it("一串原子撤销、重做之后每一格一样；存了再开每一格一样", async () => {
    const b = bench();
    b.run((w) => { build(w, "ABCDefgh", [{ outer: "ABCD", holes: ["ehgf"], clockwise: true }]); w.ensureColumn("corner", numbers("uv")); w.write("corner", "uv", [0, 5], [0.5, 0.25]); });
    addNotes(b, [[0, 5]], [0]);
    const before = photo(b.d);
    b.run((w) => {
      const [[P]] = w.splitEdges([{ edge: 0, positions: [[7, 7, 0]] }]), g = w.addGroup();
      w.setGroup(rows(w, "point"), g); w.movePoints([P.point], [8, 8, 0]); w.setLoops([{ face: 0, dropHoles: [0] }]); w.joinEdges([5]);
    });
    const after = photo(b.d);
    assert(before !== after);
    b.d.undo(); samePhoto(photo(b.d), before); b.d.redo(); samePhoto(photo(b.d), after);
    sameReads(b.read(), b.read());
    let n = 0;
    const one = await savedFiles(b.d);
    const door = await inspectDocument(memoryFiles(one), { registrations: STANDARD_REGISTRATIONS, sources: { mintEtag: () => `r${++n}`, now: () => "now" } });
    eq(door.blocking.length + door.droppable.length, 0);
    const again = door.open();
    samePhoto(photo(again), after, "存了再开，照片");
    const two = await savedFiles(again), path = `workpiece/definitions/${G}/geometry.safetensors`;
    eq(one.get(path)!.join(), two.get(path)!.join(), "再存字节一致");
  });
});
