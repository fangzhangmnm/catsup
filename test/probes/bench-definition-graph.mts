// test/probes/bench-definition-graph.mts —— 量定义图（lib/definition-graph）的规模：提案 ai-docs/20261118-definition-graph-proposal.md 9.11 那张表 + 第三十八节收尾那几样。
// created 2026-11-18 by Claude Opus 5.5（Catsup小弟；施工单第三十九节第 2 条：量数的脚本留在仓里，不再跑完就删）。
// 造法和量法是 9.12 第 4 段、第三十八节那两份一次性脚本合起来重写的（那两份当时放在仓外、跑完删了）。
//
// 用法：
//   node test/probes/bench-definition-graph.mts                      整张表：一组一个子进程，量这份工作区的代码
//   node test/probes/bench-definition-graph.mts ten-10 blocks-1000    只跑点名的组（组名见下面 GROUPS）
//   node test/probes/bench-definition-graph.mts --against=<提交> [--rounds=3] [组…]
//        把那个提交的 package.json + lib + test + tools + src 解到临时目录（lib 里有引 src/paint/kernel 的，kit 引 tools），两份代码一组一组交替跑（这份、那份、那份、这份……），
//        最后列两边每一轮的中位、每一轮的倍数。临时目录跑完删掉。
//   node test/probes/bench-definition-graph.mts --code=<目录> [组…]  量别的目录里的代码（目录里要有 lib、test、tools、src）
//   加 --gc-each-step = 每一步（落定、撤销、开着的 sync）之前也 gc()，第三十八节量的就是这样；量法见下，默认不这样量。
// 整跑脚本（scripts/probe-sweep.mjs --tier=perf）会在第一个参数塞一个网址，这里不用，跳过。
//
// 量法：
// - 绝对的数 = 9 次取中位。整份展开（建图 + 展开，大块分配）每次之前 gc()；一步一步的（落定、撤销、sync）不 gc：
//   gc() 完紧接着的那一步缓存是冷的，Doc 自己写格都慢好几倍（城里改一个部件：Doc 写 15 µs → 110 µs，展开这一侧 42 → 100 µs），量到的是「GC 之后的第一步」。
// - 量伸缩的线（两档相除的倍数）= 每档 9 次取最小值，再相除（施工单第三十九节：「每档至少跑 5 次取最小值，再相除」）。
// - 「展开这一侧」= 收单子（图挂在 doc 上的那个监听：落定 / 退回 / 撤销时跑）+ sync()；Doc 自己写格、落定、退回的时间另报。
//   收单子的时间 = 建图前后各挂一个 doc 监听，两个时刻相减（只用公开的接口，改前改后的代码都量得了）。
// - 正确性（按路径和笨办法对、撤销回到原样、上限、missing() 的闭式）对不上 = 退出码 1；时间超线只在行尾标「超线」，不算红（机器忙的时候会晃）。
// 不写任何文件：文件都在内存里造。不进 npm test（探针底账 role perf）。
import { spawnSync, execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const proc = process;
const SELF = fileURLToPath(import.meta.url);
const HERE_ROOT = path.resolve(path.dirname(SELF), "../..");
const GROUPS = ["city-A", "city-B", "village", "flat-20000", "flat-200000", "arrays", "sculpt", "ten-10", "ten-1", "blocks-1000", "blocks-10000", "blocks-30000", "blocks-30000-every3", "chain-1000"];
/** 量伸缩的线：分子、分母（同一份代码、同一轮里两组的最小值）、说的是什么。 */
const RATIOS: [string, string, string][] = [
  ["blocks-10000.step", "blocks-1000.step", "一步里每块挪一个部件（落定的一步）：一万块 ÷ 一千块"],
  // 第三档是三万块不是十万块（施工单第四十节第 3 条的退路）：十万块造到第 29 秒子进程 8 GiB 的堆就满了（一块部件块约 145–175 KB 堆：不管用到几张，都建全套 30 张表），造一次也超过一分钟。
  // 所以最大两档只差三倍：线看单价（每块多少微秒）三档比，不看这一个倍数（edited by Claude Opus 5.5 2026-11-18）
  ["blocks-30000.step", "blocks-10000.step", "一步里每块挪一个部件（落定的一步）：三万块 ÷ 一万块（只差三倍，看单价）"],
  ["blocks-10000.open", "blocks-1000.open", "一步开着、每帧 sync() 拉单子：一万块 ÷ 一千块"],
  ["blocks-30000.open", "blocks-10000.open", "一步开着、每帧 sync() 拉单子：三万块 ÷ 一万块（只差三倍，看单价）"],
  ["flat-200000.add", "flat-20000.add", "平铺一步加一个：二十万 ÷ 两万"],
  ["flat-200000.del", "flat-20000.del", "平铺一步删一个：二十万 ÷ 两万"],
  ["flat-200000.move10000", "flat-20000.move10000", "平铺一步挪一万个：二十万 ÷ 两万"],
  ["city-A.move", "village.move", "改一个只摆一次的定义里一个部件：城 ÷ 村"],
  ["chain-1000.expand", "chain-1000.flat", "一千层的链 ÷ 同样多的物体摆成一层（整份展开）"],
];

const args = proc.argv.slice(2);
const opt = (k: string): string | undefined => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const child = opt("child");
const GC_EACH_STEP = args.includes("--gc-each-step");
if (child) await runChild(child, path.resolve(opt("code") ?? HERE_ROOT));
else runDriver();

// ═════════════ 驱动：一组一个子进程 ═════════════

interface Rec { med: number; min: number; n: number }
function runDriver(): void {
  const picked = args.filter((a) => !a.startsWith("--") && !/^https?:/.test(a));
  const bad = picked.filter((g) => !GROUPS.includes(g));
  if (bad.length) { console.error(`不认识的组：${bad.join("、")}（有 ${GROUPS.join("、")}）`); proc.exit(2); }
  const groups = picked.length ? picked : GROUPS;
  const against = opt("against");
  const rounds = Number(opt("rounds") ?? (against ? 3 : 1));
  const mem = (() => { try { const m = /MemAvailable:\s+(\d+)/.exec(readFileSync("/proc/meminfo", "utf8")); return m ? `${(Number(m[1]) / 1048576).toFixed(1)} GiB` : "?"; } catch { return "?"; } })();
  const here = path.resolve(opt("code") ?? HERE_ROOT);
  const rev = (dir: string): string => { try { const h = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: dir, encoding: "utf8" }).trim(); const dirty = execFileSync("git", ["status", "--porcelain", "--", "lib", "test", "tools"], { cwd: dir, encoding: "utf8" }).trim(); return dirty ? `${h} + 没提交的改动` : h; } catch { return "（不是 git 目录）"; } };
  const roots: { label: string; dir: string }[] = [{ label: `这份（${rev(here)}）`, dir: here }];
  let tmp = "";
  if (against) {
    const sha = execFileSync("git", ["rev-parse", "--short", against], { cwd: HERE_ROOT, encoding: "utf8" }).trim();
    tmp = mkdtempSync(path.join(tmpdir(), "bench-definition-graph-"));
    execFileSync("bash", ["-c", 'git archive --format=tar "$1" package.json lib test tools src | tar -x -C "$2"', "_", against, tmp], { cwd: HERE_ROOT });
    if (existsSync(path.join(HERE_ROOT, "node_modules"))) symlinkSync(path.join(HERE_ROOT, "node_modules"), path.join(tmp, "node_modules"));
    roots.push({ label: `${against}（${sha}）`, dir: tmp });
  }
  console.log(`定义图规模对照：${groups.length} 组 × ${roots.length} 份代码 × ${rounds} 轮${GC_EACH_STEP ? "（每一步之前 gc）" : ""}；空闲内存 ${mem}；Node ${proc.version}`);
  for (const r of roots) console.log(`  ${r.label} = ${r.dir}`);
  const recs = new Map<string, Rec[][]>();   // 代码 → 键 → 每轮一个
  const got = (root: number, round: number, key: string): Rec | undefined => recs.get(`${root} ${key}`)?.[round]?.[0];
  let failed = 0;
  try {
    for (let round = 0; round < rounds; round++) {
      for (const g of groups) {
        const order = roots.map((_, i) => i);
        if (round % 2 === 1) order.reverse();   // 交替：这份、那份 / 那份、这份……
        for (const i of order) {
          const r = roots[i];
          const t0 = performance.now();
          const p = spawnSync("node", ["--expose-gc", "--max-old-space-size=8192", SELF, `--child=${g}`, `--code=${r.dir}`, ...(GC_EACH_STEP ? ["--gc-each-step"] : [])], { encoding: "utf8", maxBuffer: 1 << 26, stdio: ["ignore", "pipe", "inherit"] });
          const secs = ((performance.now() - t0) / 1000).toFixed(1);
          const lines = (p.stdout ?? "").split("\n");
          for (const l of lines) {
            const m = /^@@ (\S+) (\S+) (\S+) (\d+)$/.exec(l);
            if (!m) continue;
            const k = `${i} ${m[1]}`;
            if (!recs.has(k)) recs.set(k, []);
            (recs.get(k)![round] ??= []).push({ med: Number(m[2]), min: Number(m[3]), n: Number(m[4]) });
          }
          if (p.status !== 0) failed++;
          if (round === 0 || p.status !== 0) {
            console.log(`\n── ${g} · ${r.label}${rounds > 1 ? ` · 第 ${round + 1} 轮` : ""}（${secs} 秒${p.status !== 0 ? `，退出码 ${p.status}` : ""}）`);
            for (const l of lines) if (l && !l.startsWith("@@ ")) console.log(l);
          }
        }
      }
    }
  } finally {
    if (tmp) rmSync(tmp, { recursive: true, force: true });
  }
  const ms = (t: number): string => (t < 0.1 ? `${(t * 1000).toFixed(1)} µs` : t < 10 ? `${t.toFixed(2)} ms` : `${t.toFixed(1)} ms`);
  console.log(`\n══ 量伸缩的线（每档 9 次取最小值再相除）`);
  for (const [num, den, what] of RATIOS) {
    const cells: string[] = [];
    roots.forEach((r, i) => {
      const per: string[] = [];
      for (let round = 0; round < rounds; round++) { const a = got(i, round, num), b = got(i, round, den); if (a && b) per.push(`${(a.min / b.min).toFixed(1)}（${ms(a.min)} / ${ms(b.min)}）`); }
      if (per.length) cells.push(`${roots.length > 1 ? `${r.label}：` : ""}${per.join("、")}`);
    });
    if (cells.length) console.log(`  ${what}：${cells.join("；")}`);
  }
  if (roots.length > 1 || rounds > 1) {
    console.log(`\n══ 每一轮的中位${roots.length > 1 ? `（左 = ${roots[0].label}，右 = ${roots[1].label}）` : ""}`);
    const keys = [...new Set([...recs.keys()].map((k) => k.slice(k.indexOf(" ") + 1)))].sort();
    for (const k of keys) {
      const side = (i: number): string => Array.from({ length: rounds }, (_, round) => { const v = got(i, round, k); return v ? ms(v.med) : "—"; }).join(" / ");
      console.log(`  ${k}：${roots.map((_, i) => side(i)).join("  ‖  ")}`);
    }
  }
  if (failed) { console.log(`\n${failed} 个子进程退出码不是 0（正确性对不上或者崩了，见上面）`); proc.exit(1); }
}

// ═════════════ 子进程：量一组 ═════════════

async function runChild(group: string, R: string): Promise<void> {
  const imp = (rel: string): Promise<any> => import(pathToFileURL(path.join(R, rel)).href);
  // 数组计数只在 arrays 这一组装（代理会拖慢别的计时），要在引库之前装上
  let counting: "" | "absorb" | "sync" = "";
  const made = new Map<string, number>();
  if (group === "arrays") {
    for (const name of ["Int8Array", "Uint8Array", "Int16Array", "Uint16Array", "Int32Array", "Uint32Array", "Float32Array", "Float64Array", "ArrayBuffer"]) {
      const Orig = (globalThis as any)[name];
      (globalThis as any)[name] = new Proxy(Orig, {
        construct(t, a, nt) {
          if (counting) { const at = (new Error().stack ?? "").split("\n")[2]?.trim().replace(/^at /, "").replace(/\(.*\/(lib\/[^)]*)\)/, "($1)") ?? "?"; const k = `${counting} ${name} ← ${at}`; made.set(k, (made.get(k) ?? 0) + 1); }
          return Reflect.construct(t, a, nt);
        },
      });
    }
  }
  const { ProjectFile } = await imp("lib/file-format/index.ts");
  const { WORKBENCH_KIND } = await imp("lib/undo-tables/index.ts");
  const { FileGraph, OVER_BUDGET } = await imp("lib/definition-graph/index.ts");
  const kit = await imp("test/file-format/kit.ts");
  const { naiveExpand } = await imp("test/definition-graph/naive.ts");
  const cmp = await imp("test/definition-graph/compare.ts");
  const { addMesh, guidSeq, opts, partsBlock } = kit;

  const HOME = "bench.catsup" as any;
  const gc = (globalThis as any).gc as (() => void) | undefined;
  if (!gc) throw new Error("要用 node --expose-gc 跑（驱动会带上；直接跑子进程时自己加）");
  const now = (): number => performance.now();
  const med = (xs: number[]): number => { const s = xs.slice().sort((a, b) => a - b); return s[s.length >> 1]; };
  const min = (xs: number[]): number => Math.min(...xs);
  const f = (t: number): string => (t < 0.1 ? `${(t * 1000).toFixed(1)} µs` : t < 10 ? `${t.toFixed(2)} ms` : `${t.toFixed(1)} ms`);
  const MB = (b: number): string => `${(b / 1048576).toFixed(2)} MiB`;
  const REPS = 9;
  const out = (s: string): void => console.log(s);
  let wrong = 0;
  /** 正确性：对不上 = 记一笔，最后退出码 1。 */
  const check = (ok: boolean, what: string): string => { if (!ok) { wrong++; out(`  ✗ ${what}`); } return ok ? "✓" : "✗"; };
  /** 时间的线：超了只标出来。 */
  const line = (t: number, limit: number): string => (t <= limit ? `（线 ≤ ${f(limit)} ✓）` : `（线 ≤ ${f(limit)}，超线）`);
  /** 给驱动的一行：键、中位、最小、几次（毫秒）。 */
  const rec = (key: string, xs: number[]): void => out(`@@ ${group}.${key} ${med(xs)} ${min(xs)} ${xs.length}`);

  // ───────────── 造文件 ─────────────
  interface Built { c: any; scene: string; geos: string[]; groups: string[]; parts: string[]; layer?: string; mint: () => string }
  const fresh = (): { c: any; mint: () => string } => { const mint = guidSeq(7); return { c: ProjectFile.create(opts({ devChecks: false, mintGuid: mint })), mint }; };
  /** 部件直接写进 scene 那一块（组也住 scene）。 */
  function writer(c: any, s: any, scene: string, mint: () => string) {
    const PB = partsBlock(scene), te = c.table(PB, "entity"), rows = new Map<string, number>();
    const ref = (g: string): number => { let r = rows.get(g); if (r === undefined) { r = te.addRow(s, { guid: g, absent: 1 }); rows.set(g, r); } return r; };
    const partT = c.table(PB, "part"), posT = c.table(PB, "position"), rotT = c.table(PB, "rotation"), layT = c.table(PB, "in_layer");
    let k = 0;
    return (inDef: string, ofDef: string, rot = false, layer?: string): string => {
      const g = mint();
      const e = te.addRow(s, { guid: g, absent: 0 });
      partT.addRow(s, { entity: e, in: ref(inDef), of: ref(ofDef) });
      posT.addRow(s, { entity: e, xyz: [k % 1000, (k * 7) % 1000, 0] });
      if (rot) rotT.addRow(s, { entity: e, axis: [0, 0, 1], angle: (k * 13) % 360 });
      if (layer) layT.addRow(s, { entity: e, layer: ref(layer) });
      k++;
      return g;
    };
  }
  function base(c: any, s: any, mint: () => string, nGeo: number, nGroup: number): { scene: string; geos: string[]; groups: string[] } {
    const ent = c.table("common", "entity"), mats: string[] = [];
    for (let i = 0; i < 40; i++) { const e = ent.addRow(s, { guid: mint(), absent: 0 }); c.table("common", "material").addRow(s, { entity: e, color: [0.5, 0.5, 0.5], color_texture: null }); mats.push(ent.guid(e)); }
    const scene = c.addScene(s);
    const geos: string[] = [];
    for (let i = 0; i < nGeo; i++) geos.push(addMesh(c, s, 30, [mats[i % 40]], { seed: i + 1, livesIn: scene }));
    const groups: string[] = [];
    for (let i = 0; i < nGroup; i++) groups.push(c.addDefinition(s, { kind: "empty", livesIn: scene }));
    return { scene, geos, groups };
  }
  /** 单件多：nGeo 份几何、nGroup 个组各摆一次、nObj 个部件（五分之四在组里），三分之一带转角。物体 = 1 + nGroup + nObj。 */
  function cityA(nGeo = 3000, nGroup = 200, nObj = 19800): Built {
    const { c, mint } = fresh();
    let s = c.doc.begin({ name: "city" });
    const { scene, geos, groups } = base(c, s, mint, nGeo, nGroup);
    s.commit();
    s = c.doc.begin({ name: "parts" });
    const add = writer(c, s, scene, mint), parts: string[] = [];
    for (const g of groups) parts.push(add(scene, g));
    for (let i = 0; i < nObj; i++) parts.push(add(i % 5 !== 0 ? groups[(i * 31) % groups.length] : scene, geos[(i * 7) % geos.length], i % 3 === 0));
    s.commit();
    return { c, scene, geos, groups, parts, mint };
  }
  /** 重复多：定义 H 里只摆一份几何，场景里把 H 摆一万次，每次带转角，那一万个都在一层里。 */
  function cityB(): Built {
    const { c, mint } = fresh();
    let s = c.doc.begin({ name: "city" });
    const { scene, geos, groups } = base(c, s, mint, 300, 1);
    const ent = c.table("common", "entity"), e = ent.addRow(s, { guid: mint(), absent: 0 });
    c.table("common", "layer").addRow(s, { entity: e, visible: 1 });
    const layer = ent.guid(e);
    s.commit();
    s = c.doc.begin({ name: "parts" });
    const add = writer(c, s, scene, mint), parts: string[] = [];
    parts.push(add(groups[0], geos[0]));
    for (let i = 0; i < 10000; i++) parts.push(add(scene, groups[0], true, layer));
    s.commit();
    return { c, scene, geos, groups, parts, layer, mint };
  }
  /** 平铺：根定义里直接摆 n 个部件，每个摆一份几何（一百份几何轮着摆）。 */
  function flat(n: number): Built {
    const { c, mint } = fresh();
    let s = c.doc.begin({ name: "flat" });
    const { scene, geos, groups } = base(c, s, mint, 100, 0);
    s.commit();
    s = c.doc.begin({ name: "parts" });
    const add = writer(c, s, scene, mint), parts: string[] = [];
    for (let i = 0; i < n; i++) parts.push(add(scene, geos[i % geos.length]));
    s.commit();
    return { c, scene, geos, groups, parts, mint };
  }

  // ───────────── 量的工具 ─────────────
  /** 图挂在 doc 上的监听前后各插一个：收单子的时间 = 两个时刻之差。 */
  function attach(c: any): { g: any; absorb: () => number } {
    let a = 0, b = 0;
    c.doc.onChanges(() => { a = now(); if (group === "arrays") counting = "absorb"; });
    const g = new FileGraph(c.doc, HOME, {});
    c.doc.onChanges(() => { b = now(); if (group === "arrays") counting = ""; });
    return { g, absorb: () => b - a };
  }
  const timedSync = (x: any): { t: number; res: any } => { const t0 = now(); const res = x.sync(); return { t: now() - t0, res }; };
  const liveRows = (t: { end: number; alive(r: number): boolean }): number[] => { const o: number[] = []; for (let r = 0; r < t.end; r++) if (t.alive(r)) o.push(r); return o; };
  const entRow = (c: any, block: string, guid: string): number => { const E = c.table(block, "entity"); for (let r = 0; r < E.end; r++) if (E.alive(r) && E.guid(r) === guid) return r; return -1; };
  /** 一块里某个 GUID 的 entity 行 → 某张表算数的那一行。 */
  function propRow(c: any, block: string, guid: string, table: string): number {
    const e = entRow(c, block, guid), t = c.table(block, table), col = t.col("entity");
    for (let r = 0; r < t.end; r++) if (t.alive(r) && col[r] === e) return r;
    return -1;
  }
  type Timed = { write?: number; commit?: number; absorb: number; sync: number; res: any };
  /** 一步：fn 写，落定；交回 Doc 的写 + 落定（不含收单子）、收单子、sync。默认不 gc（见头注释）。 */
  function stepTimed(c: any, att: { absorb: () => number }, x: any, fn: (s: any) => void): Timed {
    if (GC_EACH_STEP) gc!();
    const t0 = now();
    const s = c.doc.begin({ name: "m" });
    fn(s);
    const t1 = now();
    s.commit();
    const t2 = now();
    const ab = att.absorb();
    const { t, res } = timedSync(x);
    return { write: t1 - t0, commit: t2 - t1 - ab, absorb: ab, sync: t, res };
  }
  function undoTimed(c: any, att: { absorb: () => number }, x: any): Timed {
    if (GC_EACH_STEP) gc!();
    if (!c.doc.timeline.undo()) throw new Error("nothing to undo");
    const ab = att.absorb();
    const { t, res } = timedSync(x);
    return { absorb: ab, sync: t, res };
  }
  const side = (r: Timed): number => r.absorb + r.sync;
  function report(label: string, rs: Timed[], extra = ""): number {
    const st = rs[rs.length - 1].res.stats, m = med(rs.map(side));
    out(`  ${label}：展开这一侧 ${f(m)}（收单子 ${f(med(rs.map((r) => r.absorb)))} + sync ${f(med(rs.map((r) => r.sync)))}）${rs[0].commit !== undefined ? `；Doc 写 ${f(med(rs.map((r) => r.write!)))}、落定 ${f(med(rs.map((r) => r.commit!)))}` : ""}；stats 加 ${st.objectsAdded} 删 ${st.objectsRemoved} 挪 ${st.objectsMoved} 改样子 ${st.objectsRestyled}，lookups ${st.lookups}，grown ${st.grown}${extra}`);
    return m;
  }
  // 笨办法（第二十二节：当成一棵树走一遍；照 tools/convert-legacy/expand.ts 的 expandNew，去掉读几何）
  function local(o: Float64Array, t: ArrayLike<number> | null, ti: number, ax: ArrayLike<number> | null, ang: number, sc: ArrayLike<number> | null, si: number, step: number): void {
    let r0 = 1, r1 = 0, r2 = 0, r3 = 0, r4 = 1, r5 = 0, r6 = 0, r7 = 0, r8 = 1;
    if (ax) {
      const x = ax[0], y = ax[1], z = ax[2], n = Math.hypot(x, y, z), ux = x / n, uy = y / n, uz = z / n;
      const th = (ang * Math.PI) / 180, cc = Math.cos(th), ss = Math.sin(th), q = 1 - cc;
      r0 = cc + ux * ux * q; r1 = ux * uy * q - uz * ss; r2 = ux * uz * q + uy * ss;
      r3 = uy * ux * q + uz * ss; r4 = cc + uy * uy * q; r5 = uy * uz * q - ux * ss;
      r6 = uz * ux * q - uy * ss; r7 = uz * uy * q + ux * ss; r8 = cc + uz * uz * q;
    }
    const sx = sc ? sc[si] : 1, sy = sc ? sc[si + 1] : 1, sz = sc ? sc[si + 2] : 1;
    o[0] = r0 * sx; o[1] = r1 * sy; o[2] = r2 * sz; o[3] = t ? t[ti] * step : 0;
    o[4] = r3 * sx; o[5] = r4 * sy; o[6] = r5 * sz; o[7] = t ? t[ti + 1] * step : 0;
    o[8] = r6 * sx; o[9] = r7 * sy; o[10] = r8 * sz; o[11] = t ? t[ti + 2] * step : 0;
  }
  function mul(o: Float64Array, a: Float64Array, b: Float64Array): void {
    for (let i = 0; i < 3; i++) {
      const a0 = a[4 * i], a1 = a[4 * i + 1], a2 = a[4 * i + 2], a3 = a[4 * i + 3];
      o[4 * i] = a0 * b[0] + a1 * b[4] + a2 * b[8];
      o[4 * i + 1] = a0 * b[1] + a1 * b[5] + a2 * b[9];
      o[4 * i + 2] = a0 * b[2] + a1 * b[6] + a2 * b[10];
      o[4 * i + 3] = a0 * b[3] + a1 * b[7] + a2 * b[11] + a3;
    }
  }
  function naive(c: any): number {
    const C = c.table("common", "entity"), dt = c.table("common", "definition"), sceneT = c.table("common", "scene");
    const isDef = new Set<string>();
    for (const r of liveRows(dt)) isDef.add(C.guid(dt.col("entity")[r]));
    const scenes = liveRows(sceneT).map((r) => C.guid(sceneT.col("entity")[r]));
    const childrenOf = new Map<string, { of: string; m: number[] }[]>();
    for (const b of c.blocks()) {
      if (b.kind !== "parts") continue;
      const E = c.table(b.id, "entity"), pt = c.table(b.id, "part");
      const rowOf = (comp: string): Map<number, number> => { const t = c.table(b.id, comp), m = new Map<number, number>(); for (const r of liveRows(t)) m.set(t.col("entity")[r], r); return m; };
      const pos = rowOf("position"), rot = rowOf("rotation"), scl = rowOf("scale");
      const P = c.table(b.id, "position"), Ro = c.table(b.id, "rotation"), S = c.table(b.id, "scale"), step = P.grid("xyz")?.step ?? NaN;
      const tmp = new Float64Array(12);
      for (const r of liveRows(pt)) {
        const e = pt.col("entity")[r], at = pos.get(e), ro = rot.get(e), sc = scl.get(e);
        local(tmp, at === undefined ? null : P.col("xyz"), 3 * (at ?? 0), ro === undefined ? null : Ro.col("axis").subarray(3 * ro, 3 * ro + 3), ro === undefined ? 0 : Ro.col("angle")[ro], sc === undefined ? null : S.col("xyz"), 3 * (sc ?? 0), step);
        const inG = E.guid(pt.col("in")[r]);
        if (!childrenOf.has(inG)) childrenOf.set(inG, []);
        childrenOf.get(inG)!.push({ of: E.guid(pt.col("of")[r]), m: Array.from(tmp) });
      }
    }
    let n = 0;
    const walk = (def: string, world: Float64Array, depth: number): void => {
      if (depth > 64) throw new Error("deep");
      if (!isDef.has(def)) throw new Error("not a def");
      n++;
      for (const ch of childrenOf.get(def) ?? []) { const w = new Float64Array(12); mul(w, world, Float64Array.from(ch.m)); walk(ch.of, w, depth + 1); }
    };
    const I = Float64Array.from([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]);
    for (const sc of scenes) walk(sc, I, 0);
    return n;
  }
  /** 内存：每一栏的字节（容量），和放掉之后 arrayBuffers 少了多少。栏名对不上（别的版本的代码）就只报单子。 */
  function memory(c: any, label: string, root: string): void {
    gc!(); gc!();
    const ab0 = proc.memoryUsage().arrayBuffers;
    const g = new FileGraph(c.doc, HOME, {}), x = g.expand(root, { maxObjects: 1 << 22 });
    gc!(); gc!();
    const ab1 = proc.memoryUsage().arrayBuffers;
    out(`  ${label} 内存：物体 ${x.live}（单子容量 ${x.def.length} 行）；单子 bytes() ${MB(x.bytes())} = ${(x.bytes() / x.live).toFixed(1)} B / 物体（按容量 ${(x.bytes() / x.def.length).toFixed(1)} B / 行）`);
    try {
      const P = g.pool, D = g.defs;
      let revB = 0;
      for (const b of P.blocks) revB += b.entSlot.byteLength + b.partSlot.byteLength + b.entDef.byteLength + b.entCommon.byteLength + b.inRefs.byteLength;
      const defBytes = D.kind.byteLength + D.state.byteLength + D.home.byteLength + D.slotHead.byteLength + D.slotCount.byteLength;
      out(`    层池 bytes() ${MB(P.bytes())}（格 ${P.live}、容量 ${P.ent.length}；其中反查 ${MB(revB)}）= ${(P.bytes() / P.live).toFixed(1)} B / 格；定义 ${D.count} 个，定义表的数组 ${defBytes} B（另有 GUID 串和 Map）`);
      out(`    合计 ${MB(x.bytes() + P.bytes() + defBytes)}；装上之后 arrayBuffers 多了 ${MB(ab1 - ab0)}`);
    } catch (e) { out(`    层池 / 定义表的栏名和这份脚本对不上（${(e as Error).message}），只报单子；装上之后 arrayBuffers 多了 ${MB(ab1 - ab0)}`); }
    g.dispose();
    gc!(); gc!();
    out(`    放掉之后 arrayBuffers 少了 ${MB(ab1 - proc.memoryUsage().arrayBuffers)}`);
  }
  /** 按路径记下每个物体（矩阵、旗子、层、定义），给「撤销之后和做之前比」用。 */
  function snapshot(x: any) {
    const m = new Map<string, number>();
    for (let r = 0; r < x.rows; r++) if (x.def[r] >= 0) m.set(x.path(r).join("/"), r);
    return { m, def: x.def.slice(), flags: x.flags.slice(), layer: x.layer.slice(), mat: x.matrix.slice() };
  }
  function pathDiff(x: any, b: ReturnType<typeof snapshot>): { missing: number; extra: number; changed: number } {
    let extra = 0, changed = 0, seen = 0;
    for (let r = 0; r < x.rows; r++) {
      if (x.def[r] < 0) continue;
      const o = b.m.get(x.path(r).join("/"));
      if (o === undefined) { extra++; continue; }
      seen++;
      let d = x.def[r] !== b.def[o] || x.flags[r] !== b.flags[o] || x.layer[r] !== b.layer[o];
      for (let j = 0; j < 12 && !d; j++) if (!Object.is(x.matrix[r * 12 + j], b.mat[o * 12 + j])) d = true;
      if (d) changed++;
    }
    return { missing: b.m.size - seen, extra, changed };
  }
  const overCount = (x: any): number => { let n = 0; for (let r = 0; r < x.rows; r++) if (x.def[r] >= 0 && x.flags[r] & OVER_BUDGET) n++; return n; };

  // ───────────── 各组 ─────────────
  if (group === "city-A" || group === "city-B" || group === "village") {
    const isB = group === "city-B";
    const tb = now();
    const B: Built = group === "village" ? cityA(300, 20, 1980) : isB ? cityB() : cityA();
    out(`${group === "village" ? "村（单件多的十分之一）" : isB ? "重复多的城" : "单件多的城"}：造 ${f(now() - tb)}`);
    const { c, scene } = B;
    const tn: number[] = [], tg: number[] = [], tx: number[] = [], tt: number[] = [];
    let nn = 0, live = 0;
    for (let i = 0; i < REPS; i++) {
      gc!();
      let a = now(); nn = naive(c); tn.push(now() - a);
      gc!();
      a = now(); const g = new FileGraph(c.doc, HOME, {}); tg.push(now() - a);
      a = now(); const x = g.expand(scene, { maxObjects: 1 << 22 }); tx.push(now() - a);
      tt.push(tg[i] + tx[i]);
      live = x.live; g.dispose();
    }
    rec("full", tt); rec("naive", tn);
    const lim = isB ? 10 : 20;
    out(`  整份展开：建图 ${f(med(tg))}、展开 ${f(med(tx))}，合起来 ${f(med(tt))}（每次相加再取中）${group === "village" ? "" : line(med(tt), lim)}（${live} 个物体）；笨办法 ${f(med(tn))}（${nn} 个）；快 ${(med(tn) / med(tt)).toFixed(1)} 倍${group === "village" ? "" : `（线：笨办法的三分之一以下 ${med(tt) * 3 <= med(tn) ? "✓" : "超线"}）`}`);
    check(nn === live, `笨办法数出 ${nn} 个、展开 ${live} 个`);
    {
      const g = new FileGraph(c.doc, HOME, {}), x = g.expand(scene, { maxObjects: 1 << 22 });
      const n = naiveExpand(c, scene, 400000), d = cmp.diff(x, n);
      out(`  和笨办法按路径对：差 ${d.length} 处（矩阵逐位、旗子、层）${check(d.length === 0, `按路径差 ${d.length} 处`)}`);
      const ty: number[] = [];
      for (let i = 0; i < REPS; i++) { gc!(); const a = now(); g.expand(scene, { maxObjects: 1 << 22 }); ty.push(now() - a); }
      rec("again", ty);
      out(`  整份重来（同一张图上再开一个展开）：${f(med(ty))}`);
      g.dispose();
    }
    if (group !== "village") memory(c, isB ? "重复多" : "单件多", scene);
    // 增量
    const PB = partsBlock(scene);
    const att = attach(c), x = att.g.expand(scene, { maxObjects: 1 << 22 });
    x.sync();
    const posT = c.table(PB, "position");
    const tgt = isB ? B.parts[0] /* H 里那一个 */ : B.parts[B.groups.length + 1] /* 第一个在组里的部件 */;
    const pr = propRow(c, PB, tgt, "position");
    const rs: Timed[] = [];
    for (let i = 0; i < REPS; i++) rs.push(stepTimed(c, att, x, (s) => posT.set(s, "xyz", pr, [i + 1, 2, 3])));
    const mv = report(isB ? "改摆了一万次的 H 里一个部件的位置" : "改一个只摆一次的定义里一个部件的位置", rs, line(med(rs.map(side)), isB ? 2 : 0.1));
    void mv;
    rec("move", rs.map(side));
    const us: Timed[] = [];
    for (let i = 0; i < REPS; i++) us.push(undoTimed(c, att, x));
    report("  撤销（连撤 9 步）", us);
    rec("moveUndo", us.map(side));
    if (isB) {
      // 往摆了一万次的 H 里加一个部件（一万个新物体）；再撤销
      const adds: Timed[] = [], undos: Timed[] = [];
      for (let i = 0; i < REPS; i++) {
        adds.push(stepTimed(c, att, x, (s) => {
          const te = c.table(PB, "entity"), e = te.addRow(s, { guid: B.mint(), absent: 0 });
          const geo = entRow(c, PB, B.geos[1]);
          c.table(PB, "part").addRow(s, { entity: e, in: entRow(c, PB, B.groups[0]), of: geo < 0 ? te.addRow(s, { guid: B.geos[1], absent: 1 }) : geo });
          posT.addRow(s, { entity: e, xyz: [5, 5, 5] });
        }));
        undos.push(undoTimed(c, att, x));
      }
      report("往摆了一万次的 H 里加一个部件", adds, line(med(adds.map(side)), 5));
      report("  撤销（一万个物体放掉）", undos);
      rec("addH", adds.map(side)); rec("addHUndo", undos.map(side));
      // 开关一层（那一万个都在这一层；往下传，两万个物体改样子）
      const lt = c.table("common", "layer"), lr = propRow(c, "common", B.layer!, "layer");
      const ls: Timed[] = [], lu: Timed[] = [];
      for (let i = 0; i < REPS; i++) { ls.push(stepTimed(c, att, x, (s) => lt.set(s, "visible", lr, 0))); lu.push(undoTimed(c, att, x)); }
      report("关一层（一万个部件在这一层）", ls);
      report("  撤销（开回来）", lu);
      rec("layer", ls.map(side)); rec("layerUndo", lu.map(side));
    }
    if (group !== "village") {
      // 预演每帧：退回 + 写 + sync()；最后落定
      const s = c.doc.begin({ name: "drag" });
      const frames: Timed[] = [], rewindDoc: number[] = [];
      for (let i = 0; i < 61; i++) {
        const a = now(); s.rewind(); const ra = att.absorb(); const rb = now() - a - ra;
        const w0 = now(); posT.set(s, "xyz", pr, [100 + i, 0, 0]); const w = now() - w0;
        const { t, res } = timedSync(x);
        frames.push({ absorb: ra, sync: t, write: w, res }); rewindDoc.push(rb);
      }
      const last = frames.slice(1);
      report(isB ? "预演每帧：拖 H 里那一个部件（60 帧取中）" : "预演每帧：拖一个只摆一次的部件（退回 + 写 + sync，60 帧取中）", last, `；Doc 退回 ${f(med(rewindDoc.slice(1)))}、写 ${f(med(last.map((r) => r.write!)))}${line(med(last.map(side)), isB ? 2 : 0.1)}`);
      rec("preview", last.map(side));
      const lastSide = side(frames[frames.length - 1]);
      const a = now(); s.commit(); const ab = att.absorb(); const cm = now() - a - ab;
      const { t, res } = timedSync(x);
      out(`  落定（预演最后一帧之后）：收单子 ${f(ab)} + sync ${f(t)} = ${f(ab + t)}；最后一帧展开这一侧 ${f(lastSide)}；落定多花 ${f(ab + t - lastSide)}（Doc 落定 ${f(cm)}；sync 交回挪 ${res.stats.objectsMoved}）`);
    }
    att.g.dispose();
  }

  if (group.startsWith("flat-")) {
    const N = Number(group.slice(5));
    const tb = now();
    const B = flat(N), { c, scene } = B, PB = partsBlock(scene);
    out(`平铺 ${N} 个部件：造 ${f(now() - tb)}`);
    const att = attach(c);
    const a0 = now(); const x = att.g.expand(scene, { maxObjects: 1 << 22 }); out(`  建图 + 展开 ${f(now() - a0)}，live ${x.live}`);
    x.sync();
    const adds: Timed[] = [], dels: Timed[] = [];
    for (let i = 0; i < REPS; i++) {
      let g = "";
      adds.push(stepTimed(c, att, x, (s) => {
        g = B.mint();
        const te = c.table(PB, "entity"), e = te.addRow(s, { guid: g, absent: 0 });
        c.table(PB, "part").addRow(s, { entity: e, in: entRow(c, PB, scene), of: entRow(c, PB, B.geos[0]) });
        c.table(PB, "position").addRow(s, { entity: e, xyz: [i, i, 0] });
      }));
      const e = entRow(c, PB, g);
      dels.push(stepTimed(c, att, x, (s) => c.deleteEntity(s, PB, e)));
    }
    report("一步加一个部件", adds, line(med(adds.map(side)), 0.1));
    report("一步删一个部件", dels, line(med(dels.map(side)), 0.1));
    rec("add", adds.map(side)); rec("del", dels.map(side));
    const posT = c.table(PB, "position");
    for (const M of N >= 200000 ? [10000, 100000] : [10000]) {
      const rows = Int32Array.from(liveRows(posT).slice(0, M)), vals = new Float64Array(M * 3);
      const mv: Timed[] = [];
      for (let i = 0; i < REPS; i++) {
        for (let k = 0; k < M; k++) { vals[3 * k] = i + 7; vals[3 * k + 1] = k % 1000; vals[3 * k + 2] = 0; }
        mv.push(stepTimed(c, att, x, (s) => posT.setMany(s, "xyz", rows, vals)));
      }
      report(`一步挪 ${M} 个各不相同的部件`, mv, `；每个部件 ${((med(mv.map(side)) * 1000) / M).toFixed(3)} µs${M === 10000 ? line(med(mv.map(side)), 5) : ""}`);
      rec(`move${M}`, mv.map(side));
      const us: Timed[] = [];
      for (let i = 0; i < 3; i++) us.push(undoTimed(c, att, x));
      report("  撤销（连撤 3 步）", us);
      rec(`move${M}Undo`, us.map(side));
    }
    {
      const pt = c.table(PB, "part");
      const ents = liveRows(pt).map((r) => pt.col("entity")[r]).filter((_, i) => i % 2 === 0);
      const r = stepTimed(c, att, x, (s) => { for (const e of ents) c.deleteEntity(s, PB, e); });
      report(`一步删 ${ents.length} 个部件`, [r]);
      const a = now(); x.compact(); const tc = now() - a;
      const { t, res } = timedSync(x);
      out(`  compact() ${f(tc)}（live ${x.live}、行 ${x.rows}）；下一次 sync ${f(t)}、renumbered ${res.renumbered}`);
    }
    att.g.dispose();
  }

  if (group === "arrays") {
    // 平铺两万：一步挪一万个，连做三次；数收单子、sync 里新开的数组
    const B = flat(20000), { c, scene } = B, PB = partsBlock(scene);
    const att = attach(c), x = att.g.expand(scene, { maxObjects: 1 << 22 });
    x.sync();
    const posT = c.table(PB, "position"), M = 10000;
    const rows = Int32Array.from(liveRows(posT).slice(0, M)), vals = new Float64Array(M * 3);
    for (let round = 0; round < 3; round++) {
      for (let k = 0; k < M; k++) { vals[3 * k] = round + 1; vals[3 * k + 1] = k; vals[3 * k + 2] = 0; }
      made.clear();
      const s = c.doc.begin({ name: "move" });
      posT.setMany(s, "xyz", rows, vals);
      s.commit();
      counting = "sync";
      const res = x.sync();
      counting = "";
      let nA = 0, nS = 0;
      for (const [k, n] of made) { if (k.startsWith("absorb")) nA += n; else nS += n; }
      out(`第 ${round + 1} 次挪一万个：挪 ${res.stats.objectsMoved}、lookups ${res.stats.lookups}、grown ${res.stats.grown}；收单子里新开 ${nA} 个、sync 里新开 ${nS} 个`);
      for (const [k, n] of [...made].sort()) out(`    ${n} × ${k}`);
      if (round > 0) check(nA + nS === 0, `第 ${round + 1} 次挪还新开了 ${nA + nS} 个数组`);
    }
    att.g.dispose();
  }

  if (group === "sculpt") {
    // 单件多的城 + 一块工作台上的十万个点；一步开着、只写这十万个点，每帧 sync()
    const B = cityA(), { c, scene } = B;
    const s0 = c.doc.begin({ name: "sculpt block" });
    const blk = c.doc.addBlock(s0, "sculpt", WORKBENCH_KIND, [{ name: "point", guid: false, columns: [{ name: "xyz", type: "f64", width: 3 }] }]);
    const P = blk.tables.get("point");
    for (let i = 0; i < 100000; i++) P.addRow(s0, { xyz: [i, 0, 0] });
    s0.commit();
    const att = attach(c), x = att.g.expand(scene, { maxObjects: 1 << 22 });
    x.sync();
    const rows = liveRows(P);
    for (const how of ["touch", "setMany"] as const) {
      for (const k of [1, 1000, 100000]) {
        const s = c.doc.begin({ name: "sculpt" });
        const v = how === "touch" ? P.touch(s, "xyz", rows) : null;
        const sub = Int32Array.from(rows.slice(0, k)), vals = new Float64Array(k * 3);
        const ts: number[] = [], tw: number[] = [];
        let pulled = 0, other = 0, look = 0, tables = 0;
        for (let fr = 0; fr < 201; fr++) {
          const w0 = now();
          if (v) for (let i = 0; i < k; i++) v.set(rows[i], [i, fr, 0]);
          else { for (let i = 0; i < k; i++) { vals[3 * i] = i; vals[3 * i + 1] = fr; } P.setMany(s, "xyz", sub, vals); }
          tw.push(now() - w0);
          const { t, res } = timedSync(x);
          if (fr > 0) { ts.push(t); if (res.stats.pulledOpen) pulled++; other += res.added.length + res.removed.length + res.moved.length + res.restyled.length; look += res.stats.lookups; tables += res.stats.pulledTables ?? 0; }
        }
        s.cancel();
        att.absorb();
        const sorted = ts.slice().sort((a, b) => a - b);
        out(`  一步开着，每帧${how === "touch" ? "经视图" : "经 setMany"}写 ${k} 个点，sync() 200 帧：中位 ${f(med(ts))}${line(med(ts), 0.01)}、99% 分位 ${f(sorted[Math.floor(sorted.length * 0.99)])}、最慢 ${f(sorted[sorted.length - 1])}、超 10 µs 的 ${ts.filter((t) => t > 0.01).length} 帧（拉了单子 ${pulled} 帧、拉的表 ${tables}、交回的行 ${other}、lookups ${look}；Doc 写 ${f(med(tw))}）`);
        rec(`${how}${k}`, ts);
        check(other === 0 && look === 0, `只写工作台的点，交回了 ${other} 行、lookups ${look}`);
      }
    }
    {
      const s = c.doc.begin({ name: "idle" });
      const ts: number[] = [];
      for (let fr = 0; fr < 201; fr++) { const { t } = timedSync(x); if (fr) ts.push(t); }
      s.cancel();
      out(`  对照：一步开着、什么都没写，sync() 中位 ${f(med(ts))}`);
      rec("idle", ts);
    }
    att.g.dispose();
  }

  if (group.startsWith("ten-")) {
    // 十层：第 1 层摆 g 份几何；第 k 层把第 k−1 层摆十次（k = 2…10）；场景摆第 10 层
    const G = Number(group.slice(4));
    const { c, mint } = fresh();
    let s = c.doc.begin({ name: "ten" });
    const { scene, geos } = base(c, s, mint, 1, 0);
    const L: string[] = [];
    for (let k = 1; k <= 10; k++) L.push(c.addDefinition(s, { kind: "empty", livesIn: scene }));
    s.commit();
    s = c.doc.begin({ name: "parts" });
    const add = writer(c, s, scene, mint);
    for (let i = 0; i < G; i++) add(L[0], geos[0]);
    for (let k = 1; k < 10; k++) for (let i = 0; i < 10; i++) add(L[k], L[k - 1]);
    add(scene, L[9]);
    s.commit();
    const full = 1 + (10 ** 10 - 1) / 9 + G * 10 ** 9;   // 场景 + 十层的实例（1 + 10 + … + 10^9）+ 几何
    const ts: number[] = [];
    let x: any = null, g: any = null;
    for (let i = 0; i < REPS; i++) {
      if (g) g.dispose();
      x = null; gc!();
      const a = now(); g = new FileGraph(c.doc, HOME, {}); x = g.expand(scene, { maxObjects: 1000000 }); ts.push(now() - a);
    }
    rec("expand", ts);
    const b = x.budget, a2 = now(), miss = b.missing(), tm = now() - a2;
    out(`十层的文件，第 1 层摆 ${G} 份几何（定义 ${g.defs.count}、格 ${g.pool.live}），maxObjects = 一百万：整份展开 ${f(med(ts))}${line(med(ts), 300)}（建图 + 展开，${REPS} 次取中）；live ${x.live}、complete ${x.complete}、overBudget ${b.overBudget}、missing() ${miss.toExponential(4)}（算 ${f(tm)}；全展开 ${full.toExponential(4)}）；单子 ${MB(x.bytes())}`);
    check(x.live <= 1000000 && !x.complete && b.overBudget > 0, `live ${x.live}、complete ${x.complete}、overBudget ${b.overBudget}`);
    check(miss === full - x.live, `missing() ${miss} ≠ 全展开 − live = ${full - x.live}`);
    if (G === 10) check(miss > 2 ** 32, `missing() ${miss} 没过 2^32`);
    g.dispose(); g = null; x = null;
    const att = attach(c), y = att.g.expand(scene, { maxObjects: 1000000 });
    y.sync();
    const PB = partsBlock(scene);
    for (const k of [5, 1]) {
      const live0 = y.live, over0 = y.budget.overBudget;
      const before = k === 5 ? snapshot(y) : null;
      const adds: Timed[] = [], undos: Timed[] = [];
      let first = "";
      for (let i = 0; i < REPS; i++) {
        const r = stepTimed(c, att, y, (st) => {
          const te = c.table(PB, "entity"), e = te.addRow(st, { guid: mint(), absent: 0 });
          c.table(PB, "part").addRow(st, { entity: e, in: entRow(c, PB, L[k - 1]), of: entRow(c, PB, geos[0]) });
          c.table(PB, "position").addRow(st, { entity: e, xyz: [9, 9, 9] });
        });
        adds.push(r);
        const liveAdd = y.live, overAdd = y.budget.overBudget, flagged = overCount(y);
        check(liveAdd <= 1000000 && flagged === overAdd, `加了之后 live ${liveAdd}、标着 ${flagged}、budget 报 ${overAdd}`);
        const u = undoTimed(c, att, y);
        undos.push(u);
        if (i === 0) {
          first = `加：live ${liveAdd}、标着 ${overAdd}（加 ${r.res.added.length}、放掉 ${r.res.removed.length}、改样子 ${r.res.restyled.length}）；撤销：live ${y.live}、标着 ${y.budget.overBudget}（加 ${u.res.added.length}、放掉 ${u.res.removed.length}、改样子 ${u.res.restyled.length}）`;
          if (before) { const d = pathDiff(y, before); first += `；按路径和做之前比：缺 ${d.missing}、多 ${d.extra}、不同 ${d.changed}`; check(d.missing + d.extra + d.changed === 0, `第一轮撤销之后按路径差 ${d.missing + d.extra + d.changed} 处`); }
        }
      }
      out(`  往第 ${k} 层加一个部件（之前 live ${live0}、标着 ${over0}）：${first}`);
      report(`  往第 ${k} 层加一个部件`, adds, k === 1 ? line(med(adds.map(side)), 50) : "");
      report(`    撤销`, undos, `；连做 9 次之后 live ${y.live}、标着 ${overCount(y)}`);
      rec(`addL${k}`, adds.map(side)); rec(`undoL${k}`, undos.map(side));
      check(y.live === live0 && y.budget.overBudget === over0, `连做 9 次之后 live ${y.live}（之前 ${live0}）、标着 ${y.budget.overBudget}（之前 ${over0}）`);
      if (before) { const d = pathDiff(y, before); out(`    连做 9 次之后按路径和做之前比：缺 ${d.missing}、多 ${d.extra}、不同 ${d.changed}`); check(d.missing + d.extra + d.changed === 0, `连做 9 次之后按路径差 ${d.missing + d.extra + d.changed} 处`); }
    }
    att.g.dispose();
  }

  if (group.startsWith("blocks-")) {
    // 每个小场景住自己的块（摆一份几何），都摆在一个场景里；一步里每块挪一个部件
    // blocks-N-everyK = 世界照样 N 块，一步里只挪每第 K 块（施工单第四十节：分开「跟世界多大涨」和「跟一步挪多少涨」；edited by Claude Opus 5.5 2026-11-18）
    const gm = /^blocks-(\d+)(?:-every(\d+))?$/.exec(group);
    if (!gm) throw new Error(`group ${group}: expected blocks-N or blocks-N-everyK`);
    const N = Number(gm[1]), EVERY = gm[2] ? Number(gm[2]) : 1;
    const S = kit.sample(opts({ devChecks: false })), c = S.c;
    let scene = "";
    const pos: { t: any; r: number }[] = [];
    const tb = now();
    cmp.step(c, "blocks", (s: any) => {
      scene = c.addScene(s, { name: "many" });
      for (let i = 0; i < N; i++) {
        const d = c.addScene(s, { name: `piece ${i}` });
        const p = kit.addPart(c, s, d, S.geo2, { position: { xyz: [0, 0, 0] } });
        const t = c.table(p.block, "position");
        pos.push({ t, r: cmp.rowsFor(t, kit.rowOf(c, p.block, p.guid))[0] });
        kit.addPart(c, s, scene, d, { position: { xyz: [i, 0, 0] } });
      }
    });
    out(`${N} 个小场景各住一块、都摆在一个场景里：造 ${f(now() - tb)}`);
    const att = attach(c), x = att.g.expand(scene, { maxObjects: 1 << 20 });
    x.sync();
    const moved = pos.filter((_, i) => i % EVERY === 0), M = moved.length;
    const moveAll = (s: any, z: number): void => { for (const { t, r } of moved) t.set(s, "xyz", r, [0, 0, z]); };
    const com: Timed[] = [], open: number[] = [];
    let pulled = "";
    for (let k = 0; k < REPS; k++) {
      com.push(stepTimed(c, att, x, (s) => moveAll(s, k + 1)));
      if (GC_EACH_STEP) gc!();
      const s = c.doc.begin({ name: "drag" }); moveAll(s, 100 + k);
      const { t, res } = timedSync(x); open.push(t);
      pulled = `拉了单子 ${res.stats.pulledOpen}、拉的表 ${res.stats.pulledTables ?? "（这份代码不报）"}、挪 ${res.moved.length}`;
      s.cancel(); att.absorb(); x.sync();
    }
    report("一步里每块挪一个部件（落定的一步）", com, `；最小 ${f(min(com.map(side)))}`);
    out(`  一步开着、每帧 sync() 拉单子：中位 ${f(med(open))}、最小 ${f(min(open))}（${pulled}）`);
    // 单价（施工单第四十节第 4 条：报每档每块多少微秒，拿三档的单价说多出来的是台阶还是跟着数量翻；edited by Claude Opus 5.5 2026-11-18）
    out(`  每块（最小值 ÷ 挪的 ${M} 块；世界 ${N} 块）：落定的一步 ${(min(com.map(side)) * 1000 / M).toFixed(2)} µs、一步开着拉单子 ${(min(open) * 1000 / M).toFixed(2)} µs`);
    rec("step", com.map(side)); rec("open", open);
    // 每块占多少堆（量完时间之后才 gc，不影响上面的数；第四十节：十万块造不出来的原因要说得出数）
    const heap = (): number => { gc!(); return process.memoryUsage().heapUsed; };
    const withX = heap(); att.g.dispose(); const dataOnly = heap();
    out(`  堆（量完之后 gc）：数据层 + 展开 ${(withX / N / 1024).toFixed(1)} KB / 块，只剩数据层（含造的那一步的撤销记录）${(dataOnly / N / 1024).toFixed(1)} KB / 块`);
  }

  if (group.startsWith("chain-")) {
    // n 层的链：C0 摆 C1 …… C(n−1) 摆一份几何；场景摆 C0。对照 = 同样多的物体摆成一层
    const n = Number(group.slice(6));
    const { c, mint } = fresh();
    let s = c.doc.begin({ name: "chain" });
    const { scene, geos } = base(c, s, mint, 1, 0);
    const C: string[] = [];
    for (let k = 0; k < n; k++) C.push(c.addDefinition(s, { kind: "empty", livesIn: scene }));
    const F = c.addDefinition(s, { kind: "empty", livesIn: scene });
    s.commit();
    s = c.doc.begin({ name: "parts" });
    const add = writer(c, s, scene, mint);
    for (let k = 0; k + 1 < n; k++) add(C[k], C[k + 1]);
    add(C[n - 1], geos[0]);
    add(scene, C[0]);
    for (let k = 0; k < n; k++) add(F, geos[0]);
    s.commit();
    const tc: number[] = [], tf: number[] = [];
    let lc = 0, lf = 0;
    for (let i = 0; i < REPS; i++) {
      gc!();
      let g = new FileGraph(c.doc, HOME, {}); let a = now(); const x = g.expand(scene, { maxObjects: 1 << 22 }); tc.push(now() - a); lc = x.live; g.dispose();
      gc!();
      g = new FileGraph(c.doc, HOME, {}); a = now(); const y = g.expand(F, { maxObjects: 1 << 22 }); tf.push(now() - a); lf = y.live; g.dispose();
    }
    out(`${n} 层的链：展开 ${f(med(tc))}（${lc} 个物体，每个物体往上走自己的路，共约 ${((n * (n + 1)) / 2).toLocaleString()} 步）；对照 = ${lf} 个物体摆成一层：${f(med(tf))}`);
    rec("expand", tc); rec("flat", tf);
    const PB = partsBlock(scene);
    const att = attach(c), x = att.g.expand(scene, { maxObjects: 1 << 22 });
    x.sync();
    const mk = (inDef: string, ofDef: string) => (st: any): void => {
      const te = c.table(PB, "entity"), e = te.addRow(st, { guid: mint(), absent: 0 });
      c.table(PB, "part").addRow(st, { entity: e, in: entRow(c, PB, inDef), of: entRow(c, PB, ofDef) });
    };
    const r1: Timed[] = [], r2: Timed[] = [];
    for (let i = 0; i < REPS; i++) {
      r1.push(stepTimed(c, att, x, mk(C[n - 1], geos[0]))); undoTimed(c, att, x);
      r2.push(stepTimed(c, att, x, mk(C[n - 1], C[0]))); undoTimed(c, att, x);
    }
    report(`  最深一层加一个摆几何的部件（新物体往上走 ${n} 步）`, r1);
    report(`  最深一层加一个摆 C0 的部件（绕回来：标 CYCLE）`, r2, `；live ${x.live}`);
    rec("deep", r1.map(side)); rec("cycle", r2.map(side));
    att.g.dispose();
  }

  if (wrong) { out(`${wrong} 处对不上`); proc.exit(1); }
}
