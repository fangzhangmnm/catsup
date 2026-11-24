// test/part-changes-batch.test.ts —— 大刀第十五刀第 4 节第 4 条：partChanges 一条 touched 整批判一次之后，规矩照样看得见每一项（施工单 ai-docs/20261121-big-knife-workorder.md）。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十五刀第 3 段）。只经 lib/asset-workpiece、lib/expansion 的出口和测试的工具文件。
// 随机走里一批写好几个部件、原地改部件 asset 里面的 ref 都少见，所以这里直接打：每一种都让「成环」落在批里不是第一个的那一项、或者落在 asset 的里面。
import { describe, it, eq, assert } from "./runner.mjs";
import { partRules, NO_PLACE_LOOP } from "../lib/expansion/index.ts";
import type { AssetWorkpiece } from "../lib/asset-workpiece/index.ts";
import { gid } from "./asset-workpiece-kit.ts";
import { P, wired, compareParts } from "./ref-walk-kit.ts";

const A = gid(1), B = gid(2), X = gid(3), Y = gid(4);
const load = (aw: AssetWorkpiece) => {
  const plain = (parts: unknown[]) => ({ _type: "plain", _etag: null, _timestamp: null, parts }) as never;
  aw.load.asset(A, plain([{ guid: P(1), asset: { ref: X } }, { guid: P(2), asset: { ref: Y } }, { guid: P(3), asset: { ref: X } }]));
  aw.load.asset(B, plain([{ guid: P(9), asset: { ref: A } }]));   // B 摆着 A：A 再摆 B 就成环
  aw.load.asset(X, plain([])); aw.load.asset(Y, plain([]));
};
function refusedBy(f: () => void): string | null {
  try { f(); return null; } catch (e) { if (e instanceof Error && e.name === "RuleRefusedError") return e.message; throw e; }
}

describe("大刀第十五刀第 4 节第 4 条：partChanges 整批判一次，规矩照样看得见每一项", () => {
  it("一批写三项的 asset（成环的是第二项）= 拒；一批写三项的 at（数值，不在 parts 的规矩上）= 不拒", () => {
    const { k } = wired({ rules: (gs) => partRules(() => gs().parts), load });
    const W = k.aw.writer, g = k.aw.gestures;
    const x = g.begin({ label: "批", direct: true });
    W.put(x.pass, A, ["parts"], [P(1), P(2), P(3)], [{ ref: X }, { ref: B }, { ref: Y }], { by: "guid", sub: ["asset"] });
    const why = refusedBy(() => x.commit());
    assert(why !== null && why.includes(NO_PLACE_LOOP), `第二项成环要拒：${why}`);
    x.cancel();
    const x2 = g.begin({ label: "数", direct: true });
    W.put(x2.pass, A, ["parts"], [P(1), P(2), P(3)], [[1, 2, 3], [4, 5, 6], [7, 8, 9]], { by: "guid", sub: ["at"] });
    eq(refusedBy(() => x2.commit()), null, "at 不拒");
  });
  it("原地改 asset 里面的 ref（地址落在第三步以后：parts / 那一项 / asset，键 ref）成环 = 拒", () => {
    const { k } = wired({ rules: (gs) => partRules(() => gs().parts), load });
    const W = k.aw.writer, g = k.aw.gestures;
    const x = g.begin({ label: "原地", direct: true });
    W.put(x.pass, A, ["parts", { by: "guid", is: P(3) }, "asset"], ["ref"], [B]);
    const why = refusedBy(() => x.commit());
    assert(why !== null && why.includes(NO_PLACE_LOOP), `原地改成环要拒：${why}`);
    x.cancel();
  });
  it("一批整项换三项（sub 是空的；成环的是第三项）= 拒（项的 guid 是身份键、写不了，撞名走不到规矩这一层）", () => {
    const { k } = wired({ rules: (gs) => partRules(() => gs().parts), load });
    const W = k.aw.writer, g = k.aw.gestures;
    const x = g.begin({ label: "整项", direct: true });
    W.put(x.pass, A, ["parts"], [P(1), P(2), P(3)], [{ guid: P(1), asset: { ref: Y } }, { guid: P(2), asset: { ref: X } }, { guid: P(3), asset: { ref: B } }], { by: "guid" });
    const why = refusedBy(() => x.commit());
    assert(why !== null && why.includes(NO_PLACE_LOOP), `第三项成环要拒：${why}`);
    x.cancel();
  });
  it("部件图：一批把第二、三项的 asset 写成认不出 / 再写回认得出，落定后 = 从头数（只判第一项就会漏掉后面几项的记号）", () => {
    const { k, parts } = wired({ load });
    const W = k.aw.writer, g = k.aw.gestures, r = k.aw.reader;
    compareParts(parts, r, [], "开始");
    const x = g.begin({ label: "认不出", direct: true });
    W.put(x.pass, A, ["parts"], [P(1), P(2), P(3)], [{ ref: Y }, { ref: 5 }, { ref: X, also: 1 }], { by: "guid", sub: ["asset"] });
    x.commit();
    compareParts(parts, r, [], "第二、三项认不出");
    eq(parts.placeCount(A, X), 0, "A 不再摆 X（第三项认不出、第一项换成了 Y）");
    const x2 = g.begin({ label: "认得出", direct: true });
    W.put(x2.pass, A, ["parts"], [P(1), P(2), P(3)], [{ ref: X }, { ref: X }, { ref: B }], { by: "guid", sub: ["asset"] });
    x2.commit();
    compareParts(parts, r, [], "写回认得出");
    eq(parts.placeCount(A, X), 2, "A 摆两次 X");
  });
});
