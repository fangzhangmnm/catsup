// test/part-asset-word.test.ts —— 大刀第十九刀：部件里那一格 of 改叫 asset（user 1.568）。施工单 ai-docs/20261121-big-knife-workorder.md「第十九刀」的测试和守卫。
// created 2026-11-24 by Claude Opus 5.5（Catsup小弟，大刀第十九刀）。
// 只经 lib/expansion/index.ts、lib/asset-workpiece/index.ts（夹具 asset-workpiece-kit.ts、ref-walk-kit.ts）。样本全是这里手写的新写法，不拿老文件。
// 一、存着旧字 of 的一项 = 认不出，和别的认不出的项（asset 里多一个键）同一个待遇：读清单、走法、部件图、命令四处一样；不悄悄当成 asset 读。
// 二、守卫：lib/expansion、lib/dependency、lib/command-registry、src/workpiece-view 里没有部件那个意思的 of 写法（注释也算），带对照。
import { describe, it, eq, assert } from "./runner.mjs";
import type { AssetDoc, Guid } from "../lib/asset-workpiece/index.ts";
import type { Json } from "../lib/undo/index.ts";
import { partRules, partsOf, registerPartCommands, walkAll } from "../lib/expansion/index.ts";
import { fresh, gid } from "./asset-workpiece-kit.ts";
import { graphs } from "./ref-walk-kit.ts";

const fs = (await import("node:fs" as string)) as { readdirSync(p: string, o: { withFileTypes: true }): { name: string; isDirectory(): boolean }[]; readFileSync(p: string, e: "utf8"): string };
const J = (v: unknown) => JSON.stringify(v);
const P = (n: number): Guid => `00000000-0000-4000-9000-${n.toString(16).padStart(12, "0")}`;
type Doc = { [k: string]: Json };
const LEAF = gid(9), OTHER = gid(8);

/** 四个主人，都摆着 LEAF：
 *  1 = 新写法（对照，认得出）；2 = 一项新写法 + 一项旧字 of；3 = 一项新写法 + 一项 asset 里多一个键（原来就有的那种认不出）；
 *  4 = 一项同时写着 asset（指 LEAF）和 of（指 OTHER）：照 asset 读，of 只是一个别的键。 */
function sample() {
  const gs = graphs();
  const k = fresh({ rules: partRules(() => gs.parts) });
  registerPartCommands(k.reg);
  const L = (n: number, d: Doc) => k.aw.load.asset(gid(n), { _type: "plain", _etag: null, _timestamp: null, ...d } as never);
  L(1, { parts: [{ guid: P(1), asset: { ref: LEAF } }] });
  L(2, { parts: [{ guid: P(2), asset: { ref: LEAF } }, { guid: P(3), of: { ref: LEAF } }] });
  L(3, { parts: [{ guid: P(4), asset: { ref: LEAF } }, { guid: P(5), asset: { ref: LEAF, extra: 1 } }] });
  L(4, { parts: [{ guid: P(6), asset: { ref: LEAF }, of: { ref: OTHER } }] });
  L(8, { name: "other" }); L(9, { name: "leaf" });
  gs.attach(k.aw);
  return { k, parts: () => gs.parts, r: k.aw.reader };
}
/** 跑一条命令：成了 = "ok"，抛了 = 那句话。 */
function tryRun(k: ReturnType<typeof fresh>, name: string, args: Json): string {
  try { k.aw.gestures.do({ name, args }); return "ok"; } catch (e) { return String((e as Error).message ?? e); }
}

describe("第十九刀：存着旧字 of 的一项 = 认不出，和别的认不出的项同一个待遇", () => {
  it("读清单：旧字 = unreadable，和 asset 多一个键的一样；对照：新写法认得出", () => {
    const { r } = sample();
    eq(partsOf(r, gid(2)), "unreadable", "旧字 of");
    eq(partsOf(r, gid(3)), "unreadable", "对照：asset 多一个键");
    const ok = partsOf(r, gid(1));
    assert(ok !== "unreadable" && ok.length === 1 && J(ok[0].asset) === J({ ref: LEAF }), "对照：新写法认得出");
  });
  it("走法：整张清单都不往下走（连同前面那一项新写法），和 asset 多一个键的一样；对照：新写法走到 LEAF", () => {
    const { r } = sample();
    const seen = (root: Guid) => J(walkAll(r, root).map((o) => [o.path.length, o.asset]));
    eq(seen(gid(2)), J([[0, gid(2)]]), "旧字 of：只有根");
    eq(seen(gid(3)), seen(gid(2)).replace(gid(2), gid(3)), "和 asset 多一个键的同一个样子");
    eq(seen(gid(1)), J([[0, gid(1)], [1, LEAF]]), "对照：新写法");
  });
  it("部件图：旧字那个主人什么都不摆（包括前面那一项新写法），和 asset 多一个键的一样；对照：1 摆 LEAF 一次", () => {
    const { parts } = sample();
    eq(parts().placeCount(gid(2), LEAF), 0, "旧字 of");
    eq(parts().placeCount(gid(3), LEAF), 0, "对照：asset 多一个键");
    eq(parts().placeCount(gid(1), LEAF), 1, "对照：新写法");
    eq(J(parts().placedBy(LEAF)), J([gid(1), gid(4)]), "摆 LEAF 的只有 1、4");
  });
  it("命令：改旧字那一项 = 抛「can't be read」、什么都没写；旁边那一项照改（命令只查要改的那一项，第十刀定的）——两样都和 asset 多一个键的一样", () => {
    const { k, r } = sample();
    const before = J((r.find(gid(2), []) as AssetDoc | undefined));
    const m2 = tryRun(k, "part.setAsset", { owner: gid(2), parts: [P(3)], asset: OTHER });
    const m3 = tryRun(k, "part.setAsset", { owner: gid(3), parts: [P(5)], asset: OTHER });
    assert(/can't be read/.test(m2), m2);
    eq(m2.replace(gid(2), "X").replace(P(3), "Y"), m3.replace(gid(3), "X").replace(P(5), "Y"), "两句话除了主人、部件一样");
    eq(J((r.find(gid(2), []) as AssetDoc | undefined)), before, "什么都没写");
    eq(tryRun(k, "part.setAsset", { owner: gid(2), parts: [P(2)], asset: OTHER }), "ok", "旁边那一项照改");
    eq(tryRun(k, "part.setAsset", { owner: gid(3), parts: [P(4)], asset: OTHER }), "ok", "对照：asset 多一个键的主人里也一样");
    eq(J(((r.find(gid(2), []) as AssetDoc | undefined)!.parts as Doc[])[1]), J({ guid: P(3), of: { ref: LEAF } }), "旧字那一项原样留着，没被改写、没被丢");
  });
  it("同时写着 asset 和 of：照 asset 读（摆 LEAF），of 不算（不摆 OTHER）——不悄悄把 of 当成 asset", () => {
    const { r, parts } = sample();
    const p = partsOf(r, gid(4));
    assert(p !== "unreadable" && p.length === 1, "认得出（of 只是别的键）");
    eq(J(walkAll(r, gid(4)).map((o) => o.asset)), J([gid(4), LEAF]), "走到的是 LEAF");
    eq(parts().placeCount(gid(4), LEAF), 1, "摆 LEAF");
    eq(parts().placeCount(gid(4), OTHER), 0, "不摆 OTHER");
  });
  it("命令的参数：part.add 的 part 里写 of、part.setAsset 写 of = 登记册拒（多出来的键 / 少了 asset），什么都没写", () => {
    const { k, r } = sample();
    const before = J((r.find(gid(1), []) as AssetDoc | undefined));
    assert(/part has an unknown key "of"|part is missing asset/.test(tryRun(k, "part.add", { owner: gid(1), part: { guid: P(7), of: LEAF } })), "part.add 写 of");
    assert(/unknown arg "of"|missing arg asset/.test(tryRun(k, "part.setAsset", { owner: gid(1), parts: [P(1)], of: LEAF })), "part.setAsset 写 of");
    eq(J((r.find(gid(1), []) as AssetDoc | undefined)), before, "什么都没写");
    eq(tryRun(k, "part.add", { owner: gid(1), part: { guid: P(7), asset: LEAF } }), "ok", "对照：写 asset 照加");
  });
});

// ---- 二、守卫 ----
const DIRS = ["lib/expansion", "lib/dependency", "lib/command-registry", "src/workpiece-view"];
function* walkDir(dir: string): Generator<string> {
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = `${dir}/${d.name}`;
    if (d.isDirectory()) yield* walkDir(p);
    else if (/\.(ts|mts|mjs|js)$/.test(d.name) && !d.name.endsWith(".test.ts")) yield p;
  }
}
/** 部件那个意思的 of：读 .of.ref、写 of: { ref …、写的路 sub: ["of" …] / […, "of"]。登记册里样子的 of（of: { kind …）、英文的 of 不算。 */
const OLD: readonly (readonly [RegExp, string])[] = [[/\.of\.ref\b/, ".of.ref"], [/\bof\s*:\s*\{\s*ref\b/, "of: { ref"], [/\bsub\s*:\s*\[\s*"of"/, 'sub: ["of"'], [/,\s*"of"\s*\]/, ', "of"]']];
const oldIn = (src: string) => OLD.filter(([re]) => re.test(src)).map(([, w]) => w);

describe("第十九刀守卫：四个文件夹里没有部件那个意思的 of 写法（注释也算）", () => {
  it("lib/expansion、lib/dependency、lib/command-registry、src/workpiece-view", () => {
    const files = DIRS.flatMap((d) => [...walkDir(d)]);
    for (const f of ["lib/expansion/parts-read.ts", "lib/expansion/part-commands.ts", "lib/command-registry/index.ts", "src/workpiece-view/scene-source.ts"]) assert(files.includes(f), `扫到了 ${f}`);
    for (const f of files) eq(J(oldIn(fs.readFileSync(f, "utf8"))), "[]", f);
    eq(J(oldIn("const t = it.of.ref;")), J([".of.ref"]), "对照：读");
    eq(J(oldIn("// [{ guid, of: { ref }, override? }]")), J(["of: { ref"]), "对照：注释里的写法");
    eq(J(oldIn('w.put(p, o, ["parts"], ids, vs, { by: "guid", sub: ["of"] });')), J(['sub: ["of"']), "对照：写的路");
    eq(J(oldIn('if (P[2] === "x") at = ["parts", s, "of"];')), J([', "of"]']), "对照：路的最后一步");
    eq(J(oldIn('{ kind: "list", of: { kind: "guid" } }; Uint8Array.of(1); "one of the two"; it.asset.ref')), "[]", "对照：样子的 of、英文、新写法都不算");
  });
});
