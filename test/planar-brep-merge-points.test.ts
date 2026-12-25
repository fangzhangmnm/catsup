// test/planar-brep-merge-points.test.ts —— 并点：照原子写的复合动作（BRep 工单第 31 刀）。
// created 2026-12-25 by Claude Code（BRep 工单第 31 刀）。规矩和例子 = ai-docs/20261222-planar-brep-engine-proposal.md 第二节「复合动作：并点」。
// 来历不看行号、起笔、正反存：每个角拿它头一次出现时在正面走向上的序号当名字，照 cornerRuns 展开，和另一套算法（projected：只看最初每一步从哪走到哪）对。
import { describe, it, eq, assert } from "./runner.mjs";
import { mergePoints, type Merged, type PlanarBrepRead, type PlanarBrepWrite } from "../src/systems/planar-brep/index.ts";
import { addNotes, bench, build, edgeWords, indexColumn, letters, noteCells, outerWord, refs, refuses, ringOf, rows, same, word, type Bench, type Sample } from "./planar-brep-base-kit.ts";

const merge = (w: PlanarBrepWrite, s: Sample, ...pairs: string[]): readonly Merged[] => mergePoints(w, pairs.map((x) => ({ from: s.p[x[0]], into: s.p[x[1]] })));
const sorted = (x: string): string => x.split(" ").sort().join(" ");
/** 一圈转到字典序最小的写法（只比圈上的先后，不比从哪起）。 */
const cyclic = (x: string): string => [...x].map((_, i) => x.slice(i) + x.slice(0, i)).sort()[0] ?? "";

/** 对照（搬自 experiments/20261225-brep-merge/check.mjs）：只看最初的每一步从哪走到哪，删掉两端同点的步子；每个剩下的出边倒推到上一次入边，正好收到这一段的全部角。 */
function projected(text: string, map: Readonly<Record<string, string>>): { point: string; sources: number[] }[] {
  const to = (i: number): string => map[text[i % text.length]] ?? text[i % text.length], steps = [...text].map((_, i) => i).filter((i) => to(i) !== to(i + 1));
  if (steps.length < 3) return [];
  return steps.map((out, k) => {
    const sources: number[] = [];
    for (let i = out; i !== steps[(k + steps.length - 1) % steps.length]; i = (i + text.length - 1) % text.length) sources.unshift(i);
    return { point: to(out), sources };
  });
}
/** 从含最初第 0 个角的那一个位置起；它被删掉了就从最小的那个起。 */
const fromFirst = <T extends { readonly sources: readonly number[] }>(xs: readonly T[]): T[] => {
  if (!xs.length) return [];
  const low = Math.min(...xs.flatMap((x) => x.sources)), k = xs.findIndex((x) => x.sources.includes(low));
  return [...xs.slice(k), ...xs.slice(0, k)];
};
/** 角 → 它的来源（正面走向上的序号），跟着每一对的报告走。 */
function follow(sources: Map<number, number[]>, steps: readonly Merged[]): void {
  for (const m of steps) {
    const runs = m.cornerRuns.map((r) => [r.kept, r.corners.flatMap((c) => sources.get(c) ?? [])] as const);
    for (const [kept, all] of runs) sources.set(kept, all);
  }
}
/** 建一张圈是 text（正面走向）的面：从第 turn 个位置起笔，clockwise = 反着存。交回：建出来的、每个角的序号。 */
function wordFace(w: PlanarBrepWrite, text: string, turn = 0, clockwise = false): { s: Sample; sources: Map<number, number[]> } {
  const n = text.length, order = Array.from({ length: n }, (_, k) => (clockwise ? (turn - k + 2 * n) % n : (turn + k) % n));
  const s = build(w, [...new Set(text)].sort().join(""), [{ outer: order.map((i) => text[i]).join(""), clockwise }]);
  return { s, sources: new Map(ringOf(w, w.outer(s.faces[0])).map((c, k) => [c, [order[k]]])) };
}
/** 现在这一圈，照正面走向：点的字母、来源。面没了 = 空的。 */
function traced(r: PlanarBrepRead, s: Sample, sources: ReadonlyMap<number, number[]>): { point: string; sources: number[] }[] {
  const f = s.faces[0];
  if (!r.alive("face", f)) return [];
  const name = letters(s), ring = ringOf(r, r.outer(f)).map((c) => ({ point: name(r.corner(c).point), sources: sources.get(c)! }));
  return fromFirst(r.frontClockwise(f) ? ring.reverse() : ring);
}

describe("并点：对照例", () => {
  it("例一：四边形没有对角线，A 并进 B：先加 BD，圈换成 BCD，再删", () => {
    const b = bench();
    b.run((w) => {
      const s = build(w, "ABCD", [{ outer: "ABCD" }]), e = (x: string) => w.edgeBetween(s.p[x[0]], s.p[x[1]]), [ab, da] = [e("AB"), e("DA")], [a, bb] = ringOf(w, w.outer(0));
      const [m] = merge(w, s, "AB");
      same([outerWord(w, s, 0), sorted(edgeWords(w, s))], ["BCD", "BC CD DB"]);
      same(m, { collapsedEdges: [ab], mergedEdges: [], replacedEdges: [{ dead: da, added: e("BD") }], movedCorners: [], cornerRuns: [{ kept: bb, corners: [a, bb] }], removedCorners: [a], removedHoles: [], removedFaces: [], fused: [], cleared: [] });
      eq(w.outer(0), bb, "首角在被缩的那一段里：改指到留下的角");
    });
    eq(b.seen.disagreed.join(), "");
  });
  it("例二：三角形 C 并进 B：剩两个角，删面；例三：B 在别处，角改指", () => {
    const b = bench();
    b.run((w) => {
      const s = build(w, "ABC", [{ outer: "ABC" }]), [m] = merge(w, s, "CB");
      same([m.removedFaces, m.removedCorners, m.movedCorners, m.cornerRuns, m.mergedEdges.length, edgeWords(w, s)], [[0], [0, 1, 2], [], [], 1, "AB"], "整圈被删只报删");
      w.removeEdges(rows(w, "edge"));
    });
    b.run((w) => {
      const s = build(w, "WAXYB", [{ outer: "WAXY" }], ["BY"]), moved = ringOf(w, w.outer(s.faces[0]))[1], [m] = merge(w, s, "AB");
      same([outerWord(w, s, s.faces[0]), m.movedCorners, m.replacedEdges.length, m.removedCorners, w.corner(moved).point], ["WBXY", [moved], 2, [], s.p.B]);
      same(sorted(edgeWords(w, s)), "BX BY WB XY YW");
    });
    eq(b.seen.disagreed.join(), "");
  });
  it("ABCDE：A→C 得 C B C D E、两个 C 各在自己的位置；再 B→C 留原来 C 的角。两种次序、每一种起笔、反着存（正背位一起翻）来历都一样", () => {
    const b = bench(), text = "ABCDE";
    for (const clockwise of [false, true]) for (let turn = 0; turn < 5; turn++) for (const order of [["AC", "BC"], ["BC", "AC"]]) b.trying((segment) => {
      const { s, sources } = segment((w) => wordFace(w, text, turn, clockwise)), c = [...sources].find(([, [i]]) => i === 2)![0], at = `${turn} ${clockwise} ${order}`;
      follow(sources, segment((w) => merge(w, s, order[0])));
      same(traced(b.read(), s, sources), fromFirst(projected(text, { [order[0][0]]: "C" })), at);
      if (order[0] === "AC") same([cyclic(traced(b.read(), s, sources).map((x) => x.point).join("")), [...sources.values()].every((x) => x.length === 1)], ["CBCDE".split("").map((_, i) => "CBCDE".slice(i) + "CBCDE".slice(0, i)).sort()[0], true], "隔着 B，不缩");
      follow(sources, segment((w) => merge(w, s, order[1])));
      same(traced(b.read(), s, sources), [{ point: "C", sources: [0, 1, 2] }, { point: "D", sources: [3] }, { point: "E", sources: [4] }], at);
      assert(b.read().alive("corner", c) && b.read().corner(c).point === s.p.C, "留下的是原来 C 的那个角");
    });
    eq(b.seen.disagreed.join(), "");
  });
  it("B→A：ABAB 全缩掉、ABAD 缩成两个位置，都删面；ABADE 缩成三个位置，留下", () => {
    const b = bench();
    for (const [text, left] of [["ABAB", ""], ["ABAD", ""], ["ABADE", "ADE"]] as const) b.trying((segment) => {
      const { s } = segment((w) => wordFace(w, text)), [m] = segment((w) => merge(w, s, "BA")), r = b.read();
      eq(r.alive("face", 0) ? cyclic(outerWord(r, s, 0)) : "", left, text);
      same([m.removedFaces, m.removedCorners.length], left ? [[], 2] : [[0], text.length], text);
    });
  });
  it("圈经过 from 两次：桥两侧的两次经过各走各的；不挨着的两个点并完圈经过 into 好几次", () => {
    const b = bench();
    b.run((w) => {   // 桥 A–E–F：E 上两个角
      const s = build(w, "ABCDEFX", [{ outer: "ABCDAEFE" }], ["AX"]), two = w.cornersAt(s.p.E);
      const [m] = merge(w, s, "EX");
      same([outerWord(w, s, s.faces[0]), m.movedCorners, m.cornerRuns, w.uses(w.edgeBetween(s.p.A, s.p.X)).length], ["ABCDAXFX", two, [], 2]);
      const [k] = merge(w, s, "FX");   // 桥头收掉：X F X 缩成一个
      same([outerWord(w, s, s.faces[0]), k.cornerRuns.length, k.cornerRuns[0].corners.length], ["ABCDAX", 1, 3]);
      const [z] = merge(w, s, "XA");
      same([cyclic(outerWord(w, s, s.faces[0])), z.cornerRuns[0].corners.length], ["ABCD", 3]);
    });
    eq(b.seen.disagreed.join(), "");
  });
  it("点名：两个不同的活点、前面的 from 已经没了；不合法整批一格没写", () => {
    const b = bench();
    b.run((w) => {
      const s = build(w, "ABCDE", [{ outer: "ABCDE" }]);
      refuses(b, w, /is not a live point here/, (x) => merge(x, s, "AB", "CA"));
      refuses(b, w, /is not a live point here/, (x) => merge(x, s, "AB", "AC"));
      refuses(b, w, /into itself/, (x) => merge(x, s, "AB", "CC"));
      refuses(b, w, /point 99 is not a live point here/, (x) => mergePoints(x, [{ from: 0, into: 1 }, { from: 99, into: 1 }]));
      same(merge(w, s), []);
      const out = merge(w, s, "AB", "BC");
      same([out.length, outerWord(w, s, 0)], [2, "CDE"]);
      // 先加后删的中间行都报：AE 被 BE 接替，BE 又被 CE 接替
      same(out[1].replacedEdges.map((x) => x.dead), [out[0].replacedEdges[0].added]);
    });
  });
});

describe("并点：洞、接圈、引用", () => {
  it("洞的首角被删：旧洞行续用、改挂到留下的角；洞缩光、缩到两个位置：删洞不删面", () => {
    const b = bench();
    b.run((w) => {
      const s = build(w, "ABCDefgh", [{ outer: "ABCD", holes: ["efgh"] }]), [, f] = ringOf(w, w.hole(0).corner), [m] = merge(w, s, "ef");
      same([w.hole(0), word(w, s, w.hole(0).corner), m.removedHoles, m.cornerRuns.length], [{ face: 0, corner: f }, "fgh", [], 1]);
      const [k] = merge(w, s, "gf");
      same([k.removedHoles, k.removedCorners.length, k.removedFaces, w.holes(0), outerWord(w, s, 0)], [[0], 3, [], [], "ABCD"]);
    });
    b.run((w) => { const s = build(w, "KLMNpqr", [{ outer: "KLMN", holes: ["pqpr"] }]), f = s.faces[0], [m] = merge(w, s, "qp"); same([m.removedHoles.length, w.holes(f)], [1, []]); });
    eq(b.seen.disagreed.join(), "");
  });
  it("两洞碰上：接成一圈，留原来经过 into 的那一行；洞贴外圈：接进外圈。两次经过各自保留，角数相加", () => {
    const b = bench();
    b.run((w) => {
      const s = build(w, "ABCDefghij", [{ outer: "ABCD", holes: ["efg", "hij"] }]), [h0, h1] = w.holes(0), e = w.hole(h0).corner, h = w.hole(h1).corner;
      const [m] = merge(w, s, "eh");
      same(m.fused, [{ face: 0, hole: h0, keptHole: h1, at: s.p.h, cuts: [h, e] }]);
      same([w.holes(0), w.hole(h1).corner, cyclic(word(w, s, h)), m.removedHoles, m.removedCorners, m.movedCorners, m.cornerRuns], [[h1], h, cyclic("hijhfg"), [h0], [], [e], []]);
      const [k] = merge(w, s, "iB"), corner = w.outer(0);   // 接好的洞又贴上外圈
      same([k.fused.map((x) => [x.hole, x.keptHole, x.at]), k.removedHoles, w.holes(0), ringOf(w, corner).length], [[[h1, -1, s.p.B]], [h1], [], 10]);
      eq([...outerWord(w, s, 0)].filter((x) => x === "B").length, 2);
    });
    b.run((w) => {   // 外圈上的点并进洞上的点，外圈首角正是接点
      const s = build(w, "KLMNpqr", [{ outer: "KLMN", holes: ["pqr"] }]), f = s.faces[0], first = w.outer(f), [m] = merge(w, s, "Kp");
      same([m.fused[0].keptHole, m.movedCorners, w.outer(f), cyclic(outerWord(w, s, f))], [-1, [first], first, cyclic("pLMNpqr")]);
    });
    eq(b.seen.disagreed.join(), "");
  });
  it("先缩后接：洞缩掉了就不接；外圈缩没了连洞一起删；外圈缩完再接", () => {
    const b = bench();
    b.run((w) => {
      const s = build(w, "ABCDEpqr", [{ outer: "ABCDE", holes: ["pqr"] }]);
      same(merge(w, s, "qp")[0].removedHoles, [0]);
      const t = build(w, "FGHIuvx", [{ outer: "FGHI", holes: ["uvx"] }], ["FH"]), f = t.faces[0];
      merge(w, t, "GF");   // FHI
      const [m] = merge(w, t, "HF");
      same([m.removedFaces, m.removedHoles.length, m.removedCorners.length, m.fused.length], [[f], 1, 6, 0]);
      const u = build(w, "JKLMN0123", [{ outer: "JKLMN", holes: ["012"] }], ["K3"]), g = u.faces[0];
      const [n] = merge(w, u, "J0", "0K");   // 接进外圈之后 K 0 相连，再缩
      same([n.fused.length, cyclic(outerWord(w, u, g)), w.holes(g)], [1, cyclic("K12KLMN"), []]);
    });
    eq(b.seen.disagreed.join(), "");
  });
  it("一次碰到好几张面：各面各处理，别的面不动；共用的边只留一条", () => {
    const b = bench();
    b.run((w) => {
      const s = build(w, "ABCDEFG", [{ outer: "ABCD" }, { outer: "BAEF" }, { outer: "CBG" }]), [m] = merge(w, s, "BG");
      same([outerWord(w, s, 0), outerWord(w, s, 1), w.alive("face", 2), m.removedFaces, m.mergedEdges.length], ["AGCD", "GAEF", false, [2], 1]);
      same(sorted(edgeWords(w, s)), sorted("AG GC CD DA AE EF FG"));
    });
    eq(b.seen.disagreed.join(), "");
  });
  it("引用：角缩掉的那一格清掉、报出来，别的分量不动；照来历只接回清过的那一个", () => {
    const b = bench();
    b.run((w) => { build(w, "ABCDX", [{ outer: "ABCD" }]); w.ensureColumn("edge", indexColumn("mate", "point")); w.write("edge", "mate", [0, 1], [0, 0]); });
    addNotes(b, [[0, 3]], [0]);   // 一格指着两个角 [A, D]
    b.run((w) => {
      const [m] = mergePoints(w, [{ from: 0, into: 1 }]);
      same(noteCells(b, "corners"), [-1, 3]);
      eq(refs(m.cleared), "notes.corners 0[0]→corner 0 | edge.mate 1[0]→point 0", "边 0 自己也删了：它的格留着旧值，不报");
      same(w.cells("edge", "mate", [0, 1]), [0, -1]);
      const { kept } = m.cornerRuns[0];
      w.write([{ ref: m.cleared[0], to: kept }]);
      same(noteCells(b, "corners"), [kept, 3]);
    });
  });
});

describe("并点：短的圈全部走一遍", () => {
  // 三到六个角、四个字母、相邻不同的每一种圈，建在真的表上。先 A→C，再 B→C；倒过来的次序也做。起笔和正反存跟着圈的号换
  const words: string[] = [];
  const visit = (text: string): void => { if (text.length >= 3 && text.at(-1) !== text[0]) words.push(text); if (text.length < 6) for (const p of "ABCD") if (p !== text.at(-1)) visit(text + p); };
  visit("");
  it("圈上的点、每个角的来历，和只看最初每一步的另一套算法一样", () => {
    const b: Bench = bench();
    let dropped = 0, kept = 0;
    words.forEach((text, i) => b.trying((segment) => {
      const order = i % 2 ? ["AC", "BC"] : ["BC", "AC"], names = new Set(text), pairs = order.filter((x) => names.has(x[0]) && names.has("C"));
      if (!pairs.length) return;
      const map: Record<string, string> = {}, { s, sources } = segment((w) => wordFace(w, text, i % text.length, i % 4 >= 2));
      for (const x of pairs) {
        map[x[0]] = "C";
        const alive = b.read().alive("face", 0), [m] = segment((w) => merge(w, s, x)), r = b.read(), want = fromFirst(projected(text, map));
        follow(sources, [m]);
        same(traced(r, s, sources), alive ? want : [], `${text} ${pairs} ${x}`);
        if (alive && !want.length) dropped++; else if (want.length) kept++;
        eq(rows(r, "corner").length, r.alive("face", 0) ? want.length : 0);
      }
    }));
    assert(dropped > 100 && kept > 300, `删面 ${dropped}，留下 ${kept}`);
    eq(b.seen.disagreed.join("\n"), "");
  });
});
