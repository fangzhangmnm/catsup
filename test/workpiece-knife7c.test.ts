// test/workpiece-knife7c.test.ts —— 第七刀之三第二段：一条历史上挂的戳、时刻、会话记号跟着那一条走（施工单 ai-docs/20261121-knife7c-registry-guard-workorder.md 1.2、第二节第 2、3 条）。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，第七刀之三）。行为那条只用公开的面；第 3 条是源码守卫（读源码）。
import { describe, it, eq, assert } from "./runner.mjs";
import { open, type Guid, type HistoryEntry } from "../lib/workpiece/index.ts";
const fs = (await import("node:fs" as string)) as { readdirSync(p: string): string[]; readFileSync(p: string, e: "utf8"): string };

const MANIFEST = new TextEncoder().encode(`{"contract":7,"written_by":"hand","conventions":{"up":"+Z","length":"m","angle":"deg","color":"sRGB"}}`);
const MAT: Guid = "00000000-0000-4000-c000-000000000003";
const show = (e: HistoryEntry) => `${e.etag}|${e.at}|${e.session ?? "-"}|${JSON.stringify(e.commands)}`;

describe("第七刀之三第二段：戳、时刻、记号跟着那一条历史走（第二节第 2 条）", () => {
  it("额度很小、连做 300 步、每步带记号：活着的每一条三样都对，被挤掉的不留；撤销重做几次之后还对", () => {
    let n = 0, t = 0;
    const minted: string[] = [], times: string[] = [];
    const wp = open(new Map([["manifest.json", MANIFEST]]), [], { devChecks: true, quotaBytes: 4096, sources: {
      mintEtag: () => { const e = `e${++n}`; minted.push(e); return e; },
      now: () => { const x = `2026-11-21T00:${String(Math.floor(++t / 60) % 60).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}Z`; times.push(x); return x; },
    } });
    const s0 = wp.begin({ name: "搭" }); s0.addAsset("materials", MAT, { name: "木头" }); s0.commit();
    const expect: string[] = [show(wp.peekUndo()!)];
    for (let i = 0; i < 300; i++) {
      const s = wp.begin({ name: "改" });
      s.setProperty(MAT, "k", i);
      // 每三步有一步不带记号，每五步有一步不带命令
      const cmds = i % 5 === 0 ? undefined : [{ name: "setK", args: { i } }];
      s.commit(cmds, i % 3 === 0 ? undefined : { session: `会话${i % 7}` });
      const top = wp.peekUndo()!;
      eq(top.etag, minted[minted.length - 1], `第 ${i} 步的戳`); eq(top.at, times[times.length - 1], `第 ${i} 步的时刻`);
      eq(top.session, i % 3 === 0 ? undefined : `会话${i % 7}`, `第 ${i} 步的记号`);
      expect.push(show(top));
    }
    const h = wp.history;
    assert(h.length < 301, `额度没挤掉东西（${h.length} 条），这条没测到`);
    eq(h.map(show).join("\n"), expect.slice(expect.length - h.length).join("\n"), "活着的每一条 = 落定时的那一份");
    // 撤销 k 次、重做 j 次（每两轮加起来回到顶上），几轮之后整份历史照旧（重做那一头的也带着自己的戳和记号）
    for (const [k, j] of [[5, 2], [0, 3], [7, 7], [3, 0], [0, 3], [h.length - 1, h.length - 1]] as const) {
      for (let x = 0; x < k; x++) assert(wp.undo() !== null, "撤得动");
      for (let x = 0; x < j; x++) assert(wp.redo() !== null, "重做得动");
      eq(wp.history.map(show).join("\n"), expect.slice(expect.length - h.length).join("\n"), `撤 ${k} 重做 ${j} 之后`);
    }
    // 截掉：撤销 4 条再落定新的一步 = 那 4 条没了，新的那条带自己的三样
    for (let x = 0; x < 4; x++) wp.undo();
    const s = wp.begin({ name: "截" }); s.setProperty(MAT, "k", -1); s.commit([{ name: "cut" }], { session: "新" });
    const after = wp.history;
    eq(after.at(-1)!.session, "新"); eq(after.at(-1)!.etag, minted[minted.length - 1]);
    eq(after.slice(0, -1).map(show).join("\n"), expect.slice(expect.length - h.length, expect.length - 4).slice(-(after.length - 1)).join("\n"), "截掉的那 4 条不留");
  });
});

describe("第七刀之三第二段：工件里没有按历史那一条的编号另记的表（第二节第 3 条，源码守卫）", () => {
  it("lib/workpiece 的非测试文件里没有 new Map<number、类上没有 stamps / sessions 这两个字段（存盘时按 asset GUID 记的局部表不算）", () => {
    const bad: string[] = [];
    for (const f of fs.readdirSync("lib/workpiece")) {
      if (!/\.ts$/.test(f) || /\.test\./.test(f)) continue;
      fs.readFileSync(`lib/workpiece/${f}`, "utf8").split("\n").forEach((l, i) => {
        if (/new Map<number\b/.test(l) || /^\s+(?:readonly\s+)?(stamps|sessions)\s*[=:]/.test(l)) bad.push(`lib/workpiece/${f}:${i + 1}: ${l.trim()}`);
      });
    }
    eq(bad.join("\n"), "", "挂在一条历史上的东西住在那一条上（时间线那一步的 hostAfter），不按它的编号另记（施工单 1.2 第 2 条）");
  });
});
