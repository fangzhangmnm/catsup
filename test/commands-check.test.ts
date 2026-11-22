// test/commands-check.test.ts —— 第七刀第五段：命令的体检、随机三百步（施工单第四节第 30、31 条、3.8）；第六段：对着假引擎、两个例子（第 32、33 条）。created 2026-11-21 by Claude Opus 5.5（Catsup小弟，第七刀）
import { describe, it, eq, assert } from "./runner.mjs";
import { CommandMisuseError, Gestures, HELD, HOVER, MICRO, PANEL, checkCommand, type Call, type Gesture } from "../lib/commands/index.ts";
import { encode, freeze, type Guid, type Workpiece } from "../lib/workpiece/index.ts";
import { G, MAT, MESH, P, ROOT, bench, bytes, examples, freshWp, hist, posOf } from "./commands-examples.ts";
import { WorkpieceSceneSource } from "../src/workpiece-view/scene-source.ts";
import { SourceMirror } from "../src/workpiece-view/mirror.ts";
import type { PoolGeometry } from "../src/minccino/contract/scene-source.ts";

const make = () => ({ wp: freshWp(), table: examples() });
const OTHER: Call = { name: "moveTo", args: { guid: P(1), to: [5, 5, 5] } };
/** 十二条例子命令各一个调法（加、删 asset 是两条）。 */
const CASES: Call[] = [
  { name: "place", args: { guid: P(2), x: 1 } },
  { name: "moveTo", args: { guid: P(1), to: [1, 2, 3] } },
  { name: "moveBy", args: { guid: P(1), d: [1, 0, 0] } },
  { name: "brush", args: { guids: [P(3), P(4), P(5)] } },
  { name: "setProp", args: { guid: MAT, name: "k", value: { a: [1, 2] } } },
  { name: "addRows", args: { count: 10000 } },
  { name: "moveRows", args: { rows: [0, 1, 2], x: 5 } },
  { name: "addRemoveRows", args: { add: 3, remove: [1] } },
  { name: "addAsset", args: { guid: G(9), name: "新" } },
  { name: "removeAsset", args: { guid: MAT } },
  { name: "select", args: { rows: [1, 2] } },
  { name: "throwHalf" },
  { name: "stroke", args: { n: 1 } },
];

describe("第七刀第五段：体检（第 30 条）", () => {
  for (const c of CASES) it(`${c.name} 过体检`, async () => { await checkCommand(make, c, OTHER); });
  it("体检抓得到：读命令外面的状态的、不认识的名字", async () => {
    let n = 0;
    const bad = (def: Parameters<ReturnType<typeof examples>["define"]>[1]) => () => { const m = make(); m.table.define("bad", def); return m; };
    const red = async (mk: () => ReturnType<typeof make>, call: Call, other?: Call): Promise<string> => { try { await checkCommand(mk, call, other); return "green"; } catch (e) { return String((e as Error).message); } };
    // 两遍不一样：每次 make 都新建命令表、但命令读一个外面的计数
    eq(/check 1/.test(await red(bad({ run: (_wp, s) => { s.setProperty(MAT, "n", ++n); } }), { name: "bad" })), true, "读外面的计数 = 第 1 条红");
    eq(/check 1/.test(await red(bad({ run: (_wp, s) => { s.setWorkbench("n", ++n); } }), { name: "bad" })), true, "只写工作台的也比 = 第 1 条红");
    // 不认识的名字
    eq(/unknown command/.test(await red(make, { name: "nope" })), true);
  });
});

// —— 第 31 条：随机三百步 ——

function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const dec = new TextDecoder();
async function noStamps(wp: Workpiece): Promise<string> {
  const m = await encode(freeze(wp, { writtenBy: "test" }));
  return [...m.keys()].sort().map((k) => { const v = m.get(k)!; return `${k}:${k.endsWith(".json") ? dec.decode(v).replace(/"_etag":\s*"[^"]*"/g, "").replace(/"_timestamp":\s*"[^"]*"/g, "") : Array.from(v).join(",")}`; }).join("|") + "#" + bench(wp);
}
/** 撤销那一头（不含搭起来的那条），从老到新。 */
function applied(wp: Workpiece): (readonly Call[])[] {
  const out: (readonly Call[])[] = [];
  for (let i = 0; wp.peekUndo(i); i++) out.push(wp.peekUndo(i)!.commands);
  out.pop();
  return out.reverse();
}

async function walk(seed: number, steps: number, after?: (wp: Workpiece, i: number, act: string) => void): Promise<{ checks: number; kinds: Record<string, number> }> {
  const r = rng(seed), pick = <T,>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
  const wp = freshWp(), g = new Gestures(wp, examples());
  let c = 0; const placed: Guid[] = [P(1)], added: Guid[] = [];
  const randCall = (): Call => {
    const k = pick(["place", "moveTo", "moveBy", "setProp", "addRows", "moveRows", "addRemoveRows", "addAsset", "removeAsset", "select", "throwHalf"]);
    const x = Math.floor(r() * 9) - 4;
    switch (k) {
      case "place": { const id = P(100 + ++c); placed.push(id); return { name: k, args: { guid: id, x } }; }
      case "moveTo": return { name: k, args: { guid: pick(placed), to: [x, x * 2, 1] } };
      case "moveBy": return { name: k, args: { guid: pick(placed), d: [1, x, 0] } };
      case "setProp": return { name: k, args: { guid: MAT, name: pick(["a", "b"]), value: x } };
      case "addRows": return { name: k, args: { count: 2 } };
      case "moveRows": return { name: k, args: { rows: [0, 1], x } };
      case "addRemoveRows": return { name: k, args: { add: 2, remove: [0] } };
      case "addAsset": { const id = G(100 + ++c); added.push(id); return { name: k, args: { guid: id, name: `m${c}` } }; }
      case "removeAsset": return { name: k, args: { guid: added.length ? pick(added) : G(99) } };
      case "select": return { name: k, args: { rows: [Math.abs(x)] } };
      default: return { name: "throwHalf" };
    }
  };
  let x: Gesture | null = null, checks = 0;
  const kinds: Record<string, number> = {};
  for (let i = 0; i < steps; i++) {
    if (x?.closed) x = null;
    const open = x !== null;
    const act = open ? pick(["run", "run", "mark", "backTo", "preview", "preview", "commit", "cancel", "undoKey", "redoKey"]) : pick(["do", "do", "begin", "begin", "reopen", "undoKey", "redoKey"]);
    kinds[act] = (kinds[act] ?? 0) + 1;
    try {
      switch (act) {
        case "do": g.do(randCall(), r() < 0.3 ? { session: pick(["s1", "s2"]) } : undefined); break;
        case "begin": x = g.begin({ label: "随机", policy: pick([HELD, HOVER, PANEL, MICRO]), ...(r() < 0.3 ? { session: pick(["s1", "s2"]) } : {}) }); break;
        case "reopen": x = g.reopen(pick([HELD, PANEL])); break;   // 第七刀之二：只开一条
        case "run": x!.run(randCall()); break;
        case "mark": x!.mark(); break;
        case "backTo": x!.backTo(Math.floor(r() * (x!.marks + 1))); break;
        case "preview": x!.preview(randCall()); break;
        case "commit": x!.commit(); break;
        case "cancel": x!.cancel(); break;
        case "undoKey": if (wp.peekUndo(2)) g.undo(); break;   // 搭起来的那条不撤（重放的起点就是它）；HOVER 会多撤一条，所以留两条
        case "redoKey": g.redo(); break;
      }
    } catch (e) { if (e instanceof CommandMisuseError) throw new Error(`seed ${seed} step ${i} ${act}: ${e.message}`); }
    if (x?.closed) x = null;
    after?.(wp, i, act);
    if (g.open) continue;
    const B = freshWp(), gb = new Gestures(B, examples());
    gb.replay(applied(wp));
    const [a, b] = [await noStamps(wp), await noStamps(B)];
    if (a !== b) throw new Error(`seed ${seed} step ${i} (${act}): replaying the history differs`);
    if (JSON.stringify(applied(B)) !== JSON.stringify(applied(wp))) throw new Error(`seed ${seed} step ${i} (${act}): the replayed history entries differ`);
    checks++;
  }
  return { checks, kinds };
}

describe("第七刀第五段：随机三百步（第 31 条）", () => {
  for (const seed of [7, 2026, 1121]) it(`种子 ${seed}`, async () => {
    const { checks, kinds } = await walk(seed, 300);
    assert(checks >= 100, `只比了 ${checks} 次`);
    for (const k of ["do", "begin", "reopen", "run", "mark", "backTo", "preview", "commit", "cancel", "undoKey", "redoKey"]) assert((kinds[k] ?? 0) > 0, `${k} 一次都没走到`);
  });
});

// —— 第六段：对着假引擎（第 32 条）、两个例子（第 33 条）——

const bytesOf = (a: ArrayBufferView): string => Array.from(new Uint8Array(a.buffer, a.byteOffset, a.byteLength)).join(".");
function geoKey(g: PoolGeometry | null): string {
  if (!g) return "null";
  const part = (x: PoolGeometry["tris"]) => `${x.count}|` + Object.keys(x.attributes).sort().map((k) => `${k}:${x.attributes[k].size}:${bytesOf(x.attributes[k].array)}`).join("|");
  return `${part(g.tris)}#${g.groups.map((x) => `${x.slot},${x.start},${x.count}`).join(";")}#${part(g.lines)}`;
}
function dump(m: SourceMirror): string {
  const keys = [...new Set([...m.geometry.keys(), ...m.placements.keys()])].sort();
  return keys.map((k) => `${k} ${m.geometry.has(k) ? geoKey(m.geometry.get(k)!) : "-"} ${m.placements.has(k) ? bytesOf(m.placements.get(k)!) : "-"}`).join("\n");
}

describe("第七刀第六段：对着假引擎（第 32 条）", () => {
  for (const seed of [7, 2026, 1121]) it(`种子 ${seed}：每个动作之后跟上的那份 = 丢了重拿的那份`, async () => {
    let src: WorkpieceSceneSource | null = null, A: SourceMirror | null = null, n = 0, moved = 0;
    let last = "";
    await walk(seed, 300, (wp, i, act) => {
      if (!src) { src = new WorkpieceSceneSource(wp, ROOT); A = new SourceMirror(); }
      A!.sync(src!);
      const B = new SourceMirror(); B.sync(src!);
      const a = dump(A!), b = dump(B);
      if (a !== b) throw new Error(`seed ${seed} step ${i} (${act}): the mirror that kept up differs from a fresh pull`);
      if (a !== last) moved++;
      last = a; n++;
    });
    assert(n === 300, `比了 ${n} 次`); assert(moved >= 20, `假引擎只变了 ${moved} 次`);
  });
});

describe("第七刀第六段：两个例子照着走一遍（第 33 条）", () => {
  const table = () => {
    const t = examples();
    t.define("grow", { run: (_wp, s, a) => Array.from(s.addRows(MESH, "point", (a as { count: number }).count)) });
    t.define("lift", { run: (_wp, s, a) => { const x = a as { rows: number[]; z: number }; s.setCells(MESH, "point", "position", x.rows, x.rows.flatMap((r) => [r, 1, x.z])); } });
    return t;
  };
  it("挤出再拉高：点一下 = 历史一条、两条命令；中途右键 = 退回第一个保存点再落定 = 一条命令；Esc = 什么都没有", async () => {
    for (const how of ["click", "right", "esc"] as const) {
      const wp = freshWp(), g = new Gestures(wp, table()), h0 = wp.history.length, b0 = await noStamps(wp);
      const x = g.begin({ label: "挤出" });
      const rows = x.run({ name: "grow", args: { count: 4 } }) as number[]; x.mark();
      for (const z of [0.1, 0.5, 0.25, 0.7]) x.preview({ name: "lift", args: { rows, z } });
      if (how === "click") { eq(x.commit(), "committed"); eq(wp.history.length, h0 + 1); eq(JSON.stringify(wp.peekUndo()!.commands.map((c) => c.name)), `["grow","lift"]`); }
      else if (how === "right") { x.backTo(1); eq(x.commit(), "committed"); eq(wp.history.length, h0 + 1); eq(JSON.stringify(wp.peekUndo()!.commands.map((c) => c.name)), `["grow"]`); }
      else { x.cancel(); eq(wp.history.length, h0); eq(await noStamps(wp), b0); }
      if (how !== "esc") {
        // 和直接做一次比
        const B = freshWp(), gb = new Gestures(B, table());
        gb.replay([wp.peekUndo()!.commands]);
        eq(await noStamps(wp), await noStamps(B), how);
      }
    }
  });
  const knifeOn = (g: Gestures) => (k: number, xs: number[], down: boolean) => {
    const x = g.begin({ label: `刀 ${k}`, policy: HOVER, session: "knife" });
    for (const v of xs) x.preview({ name: "place", args: { guid: P(20 + k), x: v } });
    if (down) eq(x.commit(), "committed");
    return x;
  };
  it("刀连切三刀：悬着 = HOVER 每帧预演，下点 = 落定带同一个记号；第三刀悬着时按撤销 = 悬着的取消、再退一刀", async () => {
    const wp = freshWp(), g = new Gestures(wp, table()), knife = knifeOn(g);
    knife(1, [1, 2, 3], true); knife(2, [4, 5], true);
    const h = knife(3, [6, 7], false);
    eq(JSON.stringify(g.undo()), `{"closed":"cancel","undone":true}`); assert(h.closed);
    eq(JSON.stringify(g.topSession()), `{"session":"knife","count":1}`, "只剩第一刀");
    eq(wp.parts.rowOf(ROOT, P(22)), undefined, "第二刀退掉了"); eq(wp.parts.rowOf(ROOT, P(23)), undefined, "第三刀没留下");
    knife(2, [5], true); knife(3, [7], true);
    eq(JSON.stringify(g.topSession()), `{"session":"knife","count":3}`);
  });
  it("第七刀之二第 4 条：调上一刀 = 悬着的作废、重新打开第二刀改落点、再照现在的落点悬第三刀；落定之后三次撤销一刀一刀退回最开始", async () => {
    const wp = freshWp(), g = new Gestures(wp, table()), knife = knifeOn(g);
    const b0 = await bytes(wp), n0 = wp.history.length;
    knife(1, [1], true); knife(2, [4], true);
    const hover = knife(3, [6, 7], false);
    // 调第二刀
    hover.cancel();
    const y = g.reopen()!; eq(y.session, "knife"); eq(JSON.stringify(y.reopened), JSON.stringify([{ name: "place", args: { guid: P(22), x: 4 } }]));
    y.backTo(0); y.run({ name: "place", args: { guid: P(22), x: 9 } }); eq(y.commit(), "committed");
    const again = knife(3, [7], false);
    eq(wp.history.length, n0 + 2, "历史还是两刀"); eq(JSON.stringify(g.topSession()), `{"session":"knife","count":2}`, "记号还在");
    eq(posOf(wp, P(22)).join(","), "9,0,0", "第二刀是新落点");
    // 另一份：从头切第一刀、切第二刀（新落点）、悬第三刀
    const B = freshWp(), gb = new Gestures(B, table()), kb = knifeOn(gb);
    kb(1, [1], true); kb(2, [9], true); const bh = kb(3, [7], false);
    // 悬着时一步开着，freeze 不了：先比读得到的（三刀的位置、工作台、历史），落定第三刀之后再比字节
    for (const k of [1, 2, 3]) eq(posOf(wp, P(20 + k)).join(","), posOf(B, P(20 + k)).join(","), `第 ${k} 刀`);
    eq(bench(wp), bench(B), "工作台");
    eq(JSON.stringify(wp.history.map((e) => [e.commands, e.session ?? null])), JSON.stringify(B.history.map((e) => [e.commands, e.session ?? null])));
    eq(again.commit(), "committed"); eq(bh.commit(), "committed");
    eq(await noStamps(wp), await noStamps(B), "落定第三刀之后字节一样");
    // 三次撤销键：一刀一刀退
    for (const left of [2, 1]) { g.undo(); eq(JSON.stringify(g.topSession()), `{"session":"knife","count":${left}}`); }
    g.undo(); eq(g.topSession(), null);
    for (const k of [1, 2, 3]) eq(wp.parts.rowOf(ROOT, P(20 + k)), undefined, `第 ${k} 刀退掉了`);
    eq(await bytes(wp), b0, "退完和最开始一样（字节连戳）");
    void hist;
  });
});
