// test/painting-buffers-guard.test.ts —— 往画上交一批 texel = 交一张图（或者几个矩形的图）加每个区一行，不交带坐标的、一个 texel 一行的表。
// created 2026-12-17 by Claude Opus 5.5（绘制返工工单第 16 刀）。user 2026-12-17：「那个一格一行绝对要拿掉，要防，要守卫，让你以后不要写」。
// 为什么：同一块里每个 texel 写的都是同一个变换；4K 上重排一次，那样的表是几百 MB（工单 34.14、34.15）。
// 三层：① 收的那一头只认 PAINTING_BUFFERS 登记的名字（运行时抛），这里钉住名单和各是哪一种；② 扫源码：往 buffers 交的名字都登记过；③ 一次交得很大 = 往诊断日志记一句。
// 另有一种合法的交法不过这道门：只读的操作可以在进程里递函数（工单 35.1，油漆桶照画的边缘漫延会用）。
import "../src/paint/kernel/test/kernel-shim.mjs";
import { describe, it, eq, assert } from "./runner.mjs";
import { PAINTING_BUFFERS, PAINTING_WARP_KIND, paintingRegistration } from "../src/paint-blob/painting.ts";
import { coverRects, type Rect } from "../src/systems/paint/region-rects.ts";
import { APIRegistry } from "../src/systems/api/registry.ts";
import { createDocument } from "../src/document-model/document/index.ts";
import { PRODUCT_API_MODULES, productDocumentOptions, scriptPaintingOpts } from "../scripts/gen-commands.mts";
import { gid } from "./document-walk-kit.ts";
const fs = (await import("node:fs" as string)) as { readdirSync(u: URL, o: { recursive: true }): string[]; readFileSync(u: URL, enc: string): string };
const strip = (s: string): string => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
const sources = ["../src/systems/paint/", "../src/paint-blob/"].flatMap((dir) => { const at = new URL(dir, import.meta.url); return fs.readdirSync(at, { recursive: true }).filter((f) => f.endsWith(".ts")).map((f) => ({ f: dir.slice(7) + f, src: strip(fs.readFileSync(new URL(f, at), "utf8")) })); });

describe("往画上交的 buffers：只有图，和每个区一行", () => {
  it("登记的名单。加一个名字 = 想清楚它是一张图还是每个区一行，写进 PAINTING_BUFFERS 和这里；一个 texel 一行的不许加", () => {
    eq(JSON.stringify(PAINTING_BUFFERS), JSON.stringify({ to: "map", readable: "map", kind: "row per region", read: "row per region", by: "row per region", regions: "row per region" }));
  });
  it("绘制系统、画的底座往 buffers 写的名字都登记过；收的那一头只有一处", () => {
    const names = new Set(Object.keys(PAINTING_BUFFERS)), bad: string[] = [];
    let seen = 0;
    for (const { f, src } of sources) for (const m of src.matchAll(/\bbuffers:\s*\{([^}]*)\}/g)) for (const part of m[1].split(",").map((x) => x.trim()).filter(Boolean)) {
      seen++;
      if (part === "...rowBuffers(rows)" || part === "...rows") continue;   // rowBuffers：每个区一行的那三样
      const name = part.match(/^(\w+)/)?.[1];
      if (!name || !names.has(name)) bad.push(`${f}: ${part}`);
    }
    eq(bad.join("\n"), ""); assert(seen >= 4, "扫到了东西");
    const rows = sources.find((x) => x.f.endsWith("paint/remap.ts"))!.src.match(/const rowBuffers = [^\n]*=> \(\{([^\n]*)\}\);/)![1];
    eq([...rows.matchAll(/(\w+): \w+\.from\(rows/g)].map((m) => m[1]).join(" "), "kind read by", "rowBuffers 交的三样，各从「每个区一行」来");
    eq([...new Set(sources.filter(({ src }) => /\bbuffersOf\(/.test(src)).map(({ f }) => f))].join(" "), "paint-blob/painting.ts", "buffersOf 只在这个文件里叫");
  });
  it("一次交得超过 1 MB = 记一句（哪种改法、多大、画布多大）；小的不记", () => {
    const notes: string[] = [], options = productDocumentOptions();
    const d = createDocument({ ...options, registrations: options.registrations!.map((r) => (r.name === "painting" ? (paintingRegistration({ ...scriptPaintingOpts(), note: (m) => { notes.push(m); } }) as typeof r) : r)) });
    const api = new APIRegistry(d, PRODUCT_API_MODULES), asset = gid(1), side = 600;
    const clear = (n: number) => ({ name: "document.asset.edit_blob" as const, args: { asset, edit: { op: "warp", filter: "nearest", to: [{ x: 0, y: 0, w: n, h: n, offset: 0, stride: side }], readable: [] }, buffers: { to: new Int32Array(side * side), kind: new Uint8Array([PAINTING_WARP_KIND.clear]), read: new Int32Array([-1]), by: new Float64Array(6), readable: new Int32Array(0) } } });
    api.runGesture([{ name: "document.asset.add", args: { asset, type: "images", properties: { name: { value: "i" } } } }, { name: "document.asset.create_blob", args: { asset, format: "ora", spec: { width: side, height: side } } }, clear(20)]);
    eq(notes.length, 0, "只数矩形指着的那一截，不数递来的整张");
    api.runGesture([clear(side)]);
    eq(notes.join("|"), "warp 1.4 MB, 1 regions, canvas 600 x 600");
  });
});

describe("一批块用一个还是两个矩形框住（coverRects）", () => {
  let seed = 5; const rnd = (n: number): number => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return Math.floor((seed / 0x7fffffff) * n); };
  const area = (rs: readonly Rect[]): number => rs.reduce((s, r) => s + r.w * r.h, 0), overlap = (a: Rect, b: Rect): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  it("挤在一起 = 一个；散在两头 = 两个；空的 = 没有", () => {
    eq(JSON.stringify(coverRects([])), "[]");
    eq(JSON.stringify(coverRects([{ x: 3, y: 3, w: 0, h: 5 }])), "[]");
    eq(coverRects([{ x: 0, y: 0, w: 10, h: 10 }, { x: 11, y: 0, w: 10, h: 10 }]).length, 1);
    eq(JSON.stringify(coverRects([{ x: 0, y: 0, w: 10, h: 10 }, { x: 3000, y: 7, w: 10, h: 10 }])), JSON.stringify([{ x: 0, y: 0, w: 10, h: 10 }, { x: 3000, y: 7, w: 10, h: 10 }]));
    eq(JSON.stringify(coverRects([{ x: 0, y: 3000, w: 10, h: 10 }, { x: 5, y: 0, w: 10, h: 10 }])), JSON.stringify([{ x: 5, y: 0, w: 10, h: 10 }, { x: 0, y: 3000, w: 10, h: 10 }]));
  });
  it("随机的块：每一格都盖到、两个不互相叠、不比一个大；用两个时和笨办法（每一刀都试）一样省", () => {
    let two = 0;
    for (let round = 0; round < 400; round++) {
      const blocks: Rect[] = Array.from({ length: 1 + rnd(6) }, () => ({ x: rnd(60), y: rnd(60), w: 1 + rnd(12), h: 1 + rnd(12) })), rs = coverRects(blocks);
      const x0 = Math.min(...blocks.map((b) => b.x)), y0 = Math.min(...blocks.map((b) => b.y)), one = { x: x0, y: y0, w: Math.max(...blocks.map((b) => b.x + b.w)) - x0, h: Math.max(...blocks.map((b) => b.y + b.h)) - y0 };
      for (const b of blocks) for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) if (!rs.some((r) => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h)) throw new Error(`第 ${round} 轮：(${x}, ${y}) 没盖到`);
      assert(rs.length <= 2 && area(rs) <= area([one]));
      if (rs.length === 2) {
        two++; assert(!overlap(rs[0], rs[1]), "叠了");
        let best = Infinity;
        for (const [a, w, p, h] of [["x", "w", "y", "h"], ["y", "h", "x", "w"]] as const) for (let c = 1; c < 80; c++) {
          const side = (lo: number, hi: number): number => { const s = blocks.filter((b) => b[a] < hi && b[a] + b[w] > lo); return s.length ? (Math.min(hi, Math.max(...s.map((b) => b[a] + b[w]))) - Math.max(lo, Math.min(...s.map((b) => b[a])))) * (Math.max(...s.map((b) => b[p] + b[h])) - Math.min(...s.map((b) => b[p]))) : 0; };
          best = Math.min(best, side(-Infinity, c) + side(c, Infinity));
        }
        eq(area(rs), best);
      } else assert(2 * area(blocks) >= area([one]) || area(rs) === area([one]));
    }
    assert(two > 100, `用到两个的：${two}`);
  });
});
