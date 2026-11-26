// test/command-replay.test.ts —— 大刀第十八刀测试第 4 条：一串命令能照着放一遍（存出来的字节一样）；命令清单 api/commands.md 不过期。
// 施工单 ai-docs/20261121-big-knife-workorder.md「第十八刀」第 3、4 节。
// created 2026-11-24 by Claude Opus 5.5（Catsup小弟，大刀第十八刀第 3 段）。
// edited 2026-11-24 by Claude Opus 5.5（Catsup小弟，第十八刀第 4 段）：十一条（part.move、part.setOverride 各拆成两条），十二下调用。
// edited 2026-11-24 by Claude Opus 5.5（Catsup小弟，第二十刀第 3 段）：十五条（多了底层四条；asset.remove 搬到 lib/asset-commands），十八下调用。
// edited 2026-11-25 by Claude Opus 5.5（Catsup小弟，第二十一刀第 1 段）：改名、多 asset.copy：十六条，十九下调用。
// edited 2026-11-24 by Claude Opus 5.5（Catsup小弟，第二十刀第 4 段）：清单按级分两段（底层在前），一条命令一节降成 ###。
// edited 2026-11-25 by Claude Opus 5.5（Catsup小弟，第二十一刀第 4 段）：清单第三段「历史（2 条）」不过期，两行对得上 document 的 undo / redo。
// 只经公开的面：lib/command-registry、lib/expansion、lib/dependency、lib/catsup-file、lib/undo 的出口（gestureMeta），夹具 catsup-file-kit.ts，
// 和生成清单的脚本 scripts/gen-commands.mts 的 commandsPage()（清单是那个脚本的生成物，比的就是它）。
import { describe, it, eq, assert } from "./runner.mjs";
import { CommandRegistry } from "../lib/command-registry/index.ts";
import { registerPartCommands } from "../lib/expansion/index.ts";
import { registerDependencyCommands } from "../lib/dependency/index.ts";
import { registerAssetCommands } from "../lib/asset-commands/index.ts";
import type { AssetWriter, Guid } from "../lib/asset-workpiece/index.ts";
import { gestureMeta, type Call, type Json } from "../lib/undo/index.ts";
import type { CatsupFile } from "../lib/catsup-file/index.ts";
import { MANIFEST, gid, mapDiff, openClean, opts, pack } from "./catsup-file-kit.ts";
import { OUT, commandsPage } from "../scripts/gen-commands.mts";
import { HISTORY_ACTIONS, STANDARD_REGISTRATIONS, createDocument } from "../lib/document/index.ts";

const fs = (await import("node:fs" as string)) as { readFileSync(p: string, e: "utf8"): string };
const J = (v: unknown) => JSON.stringify(v);
const P = (n: number): Guid => `00000000-0000-4000-9000-${n.toString(16).padStart(12, "0")}`;
const D = (n: number) => `workpiece/definitions/${gid(n)}/properties.json`;
const SIXTEEN = ["asset.add", "asset.copy", "asset.delete", "asset.deletePropertyValues", "asset.insertPropertyItems", "asset.remapUsers", "asset.setPropertyValues", "asset.shallowCopy", "part.add", "part.delete", "part.makeUnique", "part.reorder", "part.revertProperty", "part.setAsset", "part.setOwner", "part.setProperty"];

/** 起点：1 摆着 2、3（P1、P2）；2 指着 5；3、4 空的；5 被 2 指着；6 没人用（清孤儿那一下删）；7 要删的。 */
function start(): Map<string, Uint8Array> {
  const part = (p: number, asset: number) => ({ guid: P(p), asset: { ref: gid(asset) } });
  return pack({
    "manifest.json": MANIFEST,
    [D(1)]: J({ name: "one", parts: [part(1, 2), part(2, 3)] }),
    [D(2)]: J({ name: "two", mat: { ref: gid(5) } }),
    [D(3)]: J({ name: "three" }), [D(4)]: J({ name: "four" }),
    [D(5)]: J({ name: "five" }), [D(6)]: J({ name: "six" }), [D(7)]: J({ name: "seven" }),
  });
}
/** 同一个起点开一份：自己的登记册，十六条命令都登记。 */
async function open(): Promise<CatsupFile> {
  const reg = new CommandRegistry<AssetWriter>();
  registerPartCommands(reg); registerDependencyCommands(reg); registerAssetCommands(reg);
  return openClean(start(), opts({ commands: reg.table }));
}
async function bytesOf(f: CatsupFile): Promise<ReadonlyMap<string, Uint8Array>> { const s = f.freeze({ full: true }); const m = await s.files(); f.discard(s); return m; }

describe("大刀第十八刀测试第 4 条：一串命令照着放一遍", () => {
  it("一份上用十六条命令做一串（中间撤销、重做；清孤儿是自己起名字的手势里跑 asset.delete）；从历史里取出每一条的调用，在另一份同样起点的上照跑；两份存出来的字节一样", async () => {
    const A = await open(), B = await open(), wa = A.workpiece, h = wa.history;
    const go = (name: string, args: Json) => wa.gestures.do({ name, args });
    go("part.add", { owner: gid(1), part: { guid: P(3), asset: gid(4), override: {} }, before: P(2) });
    go("part.setProperty", { owner: gid(1), parts: [P(1), P(3)], name: "transform", values: [{ position: [1, 0, 0] }, null] });
    h.undo(); h.redo();
    go("part.revertProperty", { owner: gid(1), parts: [P(1)], name: "transform" });
    go("part.setOwner", { owner: gid(1), part: P(2), to: gid(4) });
    go("part.reorder", { owner: gid(1), part: P(3), before: P(1) });
    go("part.setAsset", { owner: gid(1), parts: [P(3)], asset: gid(3) });
    go("asset.shallowCopy", { pairs: [[gid(2), gid(0x12)]] });
    go("part.makeUnique", { owner: gid(1), parts: [P(1)], guid: gid(0x14) });
    go("asset.remapUsers", { map: { [gid(5)]: gid(3) } });
    h.undo(); h.redo();
    go("asset.add", { guid: gid(0x16), type: "definitions", properties: { name: "sixteen", list: [{ id: 1, v: 0 }] } });
    go("asset.setPropertyValues", { guid: gid(0x16), at: [], ids: ["name", "tint"], values: ["16", 3] });
    go("asset.insertPropertyItems", { guid: gid(0x16), at: ["list"], by: "id", items: [{ id: 0 }], before: 1 });
    go("asset.setPropertyValues", { guid: gid(0x16), at: ["list"], ids: [0, 1], by: "id", sub: ["v"], value: 2 });
    h.undo(); h.redo();
    go("asset.copy", { from: gid(0x16), to: gid(0x18) });
    go("asset.deletePropertyValues", { guid: gid(0x16), at: ["list"], ids: [1], by: "id" });
    go("part.setProperty", { owner: gid(1), parts: [P(3)], name: "display", value: { hidden: true } });
    go("part.delete", { owner: gid(4), parts: [P(2)] });
    go("asset.delete", { guids: [gid(7)] });
    const gs = wa.gestures.begin({ label: "clean up unused" }); gs.run({ name: "asset.delete", args: { guids: [gid(6)] } }); gs.commit();
    // 从历史里取调用（撤销栈从底到顶 = 做的先后）
    const calls: Call[] = h.entries().flatMap((e) => gestureMeta(e)?.calls ?? []);
    eq(J([...new Set(calls.map((c) => c.name))].sort()), J(SIXTEEN), "十六条命令都用到了，历史里都记着");
    eq(calls.length, 19, "一下一条（asset.delete、asset.setPropertyValues、part.setProperty 各两下）");
    for (const c of calls) B.workpiece.gestures.do(c);
    const a = await bytesOf(A), b = await bytesOf(B), s0 = await bytesOf(await open());
    eq(mapDiff(a, b), null, "照着放一遍：存出来的字节一样");
    assert(mapDiff(a, s0) !== null, "对照：和起点不一样（这一串真改了东西）");
    eq(J(B.workpiece.history.entries().map((e) => gestureMeta(e)?.calls)), J(h.entries().map((e) => gestureMeta(e)?.calls)), "B 的历史记着同样的调用");
    // 对照：少放一条就不一样
    const C = await open();
    for (const c of calls.slice(0, -1)) C.workpiece.gestures.do(c);
    assert(mapDiff(a, await bytesOf(C)) !== null, "对照：少放最后一条，字节不一样");
  });
});

describe("大刀第十八刀测试第 4 条：命令清单不过期", () => {
  it(`${OUT} = scripts/gen-commands.mts 现在生成的那一页（不一样 = 重跑 node scripts/gen-commands.mts）`, () => {
    const now = commandsPage(), file = fs.readFileSync(OUT, "utf8");
    eq(file === now, true, `${OUT} 过期了：重跑 node scripts/gen-commands.mts`);
    for (const n of SIXTEEN) assert(now.includes(`\n### ${n}\n`), `清单里有 ${n}`);
    assert(now.replace("### part.add", "### part.adds") !== file, "对照：改一个字就点得出来");
    // 第二十刀第 5 节第 5 条：按级分两段，底层在前；底层六条（第二十一刀多 asset.copy）都在底层那一段里，上层十条都在上层那一段里
    const lo = now.search(/\n## 底层命令（\d+ 条）\n/), hi = now.search(/\n## 上层命令（\d+ 条）\n/);   // 第三十刀：条数不写死（mesh.* 十二条进来了）
    assert(lo > 0 && hi > lo, "两段都在，底层在前");
    // 第二十八刀乙：几何和字节十二条也在底层那一段
    const GEOM12: readonly string[] = ["asset.addElements", "asset.deleteElements", "asset.addAttribute", "asset.deleteAttribute", "asset.setAttributeValues", "asset.deleteAttributeValues", "asset.setGeometryNote", "asset.deleteGeometryNote", "asset.setBlob", "asset.deleteBlob", "asset.setBlobRange", "asset.setBlobLength"];
    for (const n of [...SIXTEEN, ...GEOM12]) { const at = now.indexOf(`\n### ${n}\n`); assert(at > 0, `清单里有 ${n}`); const low = at < hi; eq(low, ["asset.add", "asset.copy", "asset.delete", "asset.deletePropertyValues", "asset.insertPropertyItems", "asset.setPropertyValues", ...GEOM12].includes(n), `${n} 在${low ? "底层" : "上层"}那一段`); }
    // 第二十一刀第 3 节：第三段「历史（2 条）」排在最后，两行从 lib/document 的 HISTORY_ACTIONS 来，名字的后一半就是 document 的口
    const hs = now.indexOf("\n## 历史（2 条）\n");
    assert(hs > hi, "第三段在上层那一段后面");
    eq(J(HISTORY_ACTIONS.map((h) => h.name)), J(["history.undo", "history.redo"]), "两个动作");
    let n = 0;
    const doc = createDocument({ sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: STANDARD_REGISTRATIONS }, { conventions: {}, writtenBy: "command-replay.test" });
    for (const h of HISTORY_ACTIONS) {
      assert(now.indexOf(`\n### ${h.name}\n\n${h.doc}\n`) > hs, `${h.name} 在第三段、带它那一句`);
      assert(/Not an edit command/.test(h.doc), `${h.name} 那一句写明不是编辑命令`);
      eq(typeof (doc as unknown as Record<string, unknown>)[h.name.slice("history.".length)], "function", `${h.name} 对得上 document 的口`);
    }
    eq(SIXTEEN.some((n) => n.startsWith("history.")), false, "历史的两个不在命令里");
  });
});
