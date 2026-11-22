// test/workpiece-knife7b.test.ts —— 第七刀之二第二段：复制、改指、做成唯一变成一步上的动作（施工单 ai-docs/20261121-knife7b-reopen-one-workorder.md 1.3、第二节第 6、8 条）。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，第七刀之二）。只用公开的面。
import { describe, it, eq, assert } from "./runner.mjs";
import { Gestures, type Call } from "../lib/commands/index.ts";
import * as W from "../lib/workpiece/index.ts";
import { G, MESH, P, ROOT, bytes, examples, freshWp } from "./commands-examples.ts";

type Pairs = [string, string][];
/** 例子命令再加三条：在 run 里调一步上的三个动作。 */
function table() {
  const t = examples();
  t.define("dup", { run: (_wp, s, a) => { s.duplicate(new Map((a as { pairs: Pairs }).pairs)); } });
  t.define("rep", { run: (_wp, s, a) => { const x = a as { to: string }; s.copyAsset(MESH, x.to); s.repoint(new Map([[MESH, x.to]]), [ROOT]); } });
  t.define("uniq", { run: (_wp, s, a) => { s.makeUnique(ROOT, [P(1)], (a as { to: string }).to); } });
  return t;
}
const ofP1 = (wp: W.Workpiece, owner = ROOT) => { const r = wp.parts.rowOf(owner, P(1)); return r === undefined ? null : wp.parts.of(r); };

describe("第七刀之二第二段：三个动作在命令里调得了（第二节第 6 条 = 1.3 第 3 条）", () => {
  const CASES: [string, Call, (wp: W.Workpiece) => void, string[]][] = [
    ["duplicate", { name: "dup", args: { pairs: [[ROOT, G(10)], [MESH, G(11)]] } },
      (wp) => { eq(ofP1(wp, G(10)), G(11), "抄出来的根里那个部件指着抄出来的网格"); eq(ofP1(wp), MESH, "原来的根不动"); }, [G(10), G(11)]],
    ["repoint", { name: "rep", args: { to: G(12) } },
      (wp) => { eq(ofP1(wp), G(12), "根里的部件改指新的"); }, [G(12)]],
    ["makeUnique", { name: "uniq", args: { to: G(13) } },
      (wp) => { eq(ofP1(wp), G(13), "那个部件改指抄出来的"); assert(!!wp.asset(MESH), "原来的还在"); }, [G(13)]],
  ];
  for (const [name, call, check, made] of CASES) it(`${name}：Gestures.do 跑通；预演两次再落定 = 直接 do 一次；撤销之后抄出来的没了`, async () => {
    const A = freshWp(), ga = new Gestures(A, table()), B = freshWp(), gb = new Gestures(B, table());
    const b0 = await bytes(A);
    const x = ga.begin({ label: name });
    x.preview(call); x.preview(call);
    eq(x.commit(), "committed");
    gb.do(call);
    check(A); check(B);
    eq(await bytes(A), await bytes(B), "字节一样");
    eq(JSON.stringify(A.peekUndo()!.commands), JSON.stringify([call]), "历史记的就是这一条");
    A.undo();
    for (const g of made) eq(A.asset(g), undefined, `撤销之后 ${g} 没了`);
    eq(await bytes(A), b0, "撤销之后和之前一样");
  });
});

describe("第七刀之二第二段：一步上的动作（1.3 第 2 条、第二节第 8 条）", () => {
  it("三个动作做成了 openSeq 至少加一；抛了 = openSeq 不变、什么都没动；关了的一步调 = 抛", async () => {
    const wp = freshWp(), b0 = await bytes(wp);
    const s = wp.begin({ name: "三个动作" });
    let q = wp.openSeq; s.duplicate(new Map([[MESH, G(20)]])); assert(wp.openSeq > q, "duplicate");
    q = wp.openSeq; s.repoint(new Map([[MESH, G(20)]]), [ROOT]); assert(wp.openSeq > q, "repoint");
    q = wp.openSeq; s.makeUnique(ROOT, [P(1)], G(21)); assert(wp.openSeq > q, "makeUnique");
    eq(ofP1(wp), G(21));
    s.cancel(); eq(await bytes(wp), b0, "取消之后和之前一样");
    const t = wp.begin({ name: "抛" });
    q = wp.openSeq;
    for (const f of [() => t.makeUnique(ROOT, [], G(22)), () => t.makeUnique(ROOT, [P(9)], G(22)), () => t.repoint(new Map([["not-a-guid", MESH]]))]) {
      let e: unknown = null; try { f(); } catch (y) { e = y; }
      assert(e instanceof Error, String(f)); eq(wp.openSeq, q, `${f}：openSeq 不变`);
    }
    eq(wp.asset(G(22)), undefined); t.cancel(); eq(await bytes(wp), b0);
    for (const f of [() => t.duplicate(new Map([[MESH, G(23)]])), () => t.repoint(new Map([[MESH, G(23)]])), () => t.makeUnique(ROOT, [P(1)], G(23))]) {
      let e: unknown = null; try { f(); } catch (y) { e = y; }
      assert(e instanceof Error && /step is over/.test(String(e)), String(e));
    }
  });
  it("出口上没有那三个函数了；一步上有", () => {
    for (const k of ["repoint", "duplicate", "makeUnique"]) assert(!(k in W), `出口上还有 ${k}`);
    const wp = freshWp(), s = wp.begin({ name: "看" });
    for (const k of ["repoint", "duplicate", "makeUnique"]) eq(typeof (s as unknown as Record<string, unknown>)[k], "function", k);
    s.cancel();
  });
});
