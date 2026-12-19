// experiments/20261218-brep-old-kernel-measure/run.mjs —— 老硬表面内核（src/kernel/kernel.ts）随模型大小 N 怎么涨：一个一个子进程地量。
// created 2026-12-18 by Claude Opus 5.5（BRep 工单第 2 刀的量）。不进常驻测试。
// 跑法（在仓根）：nice -n 19 node experiments/20261218-brep-old-kernel-measure/run.mjs [A] [B] [C] [D]（不写 = 全部）[--model=cubes|grid] [--N=…] [--mode=local|global] [--item=A1…]
//   结果追加进同一个文件夹的 results.json（每个子进程一条），表 = node experiments/20261218-brep-old-kernel-measure/report.mjs
// 规矩：一次只跑一个子进程（nice 19、--max-old-space-size=8192）；一项（op）累计超过 60 s 就停：
//   子进程自己在两次调用之间查；一次调用本身拖过去的由这里杀掉，记「超过 60 秒没量完」，剩下的项换一个新进程接着量。
//   某个 N 上超过 60 s 的项，更大的 N 不再量。
import { spawn } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const JOB = path.join(HERE, "job.mts");
const OUT = path.join(HERE, "results.json");
const BUDGET = 60_000, SLACK = 2_000, BUILD_LIMIT = 600_000;
const NS = [1000, 10000, 100000];
const want = new Set(process.argv.slice(2).filter((a) => !a.startsWith("--")));
// 只量其中几格：--model=grid --N=10000 --mode=global --item=A1（可以不写）
const flag = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1];
const only = (name, v) => flag(name) === undefined || flag(name) === String(v);
const on = (k) => !want.size || want.has(k);
const SNAP_DIR = process.env.SNAP_DIR ?? path.join(process.env.TMPDIR ?? "/tmp", "brep-old-kernel-heap");

const all = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, "utf8")) : [];
const save = () => fs.writeFileSync(OUT, JSON.stringify(all, null, 1));
const dead = new Map();   // 键 → 在哪个 N 上超过了 60 s

/** 跑一个子进程；返回它交的事件。超时 = 杀掉，记一条 timeout。 */
function runChild(spec) {
  return new Promise((resolve) => {
    const child = spawn("nice", ["-n", "19", process.execPath, "--expose-gc", "--max-old-space-size=8192", JOB, JSON.stringify(spec)], { stdio: ["ignore", "pipe", "pipe"] });
    const events = [];
    const spent = new Map();   // op → 累计 ms（子进程报的）
    const calls = new Map();   // op → 每一次的 ms（被杀的时候子进程来不及交结果，这里留着做完的那几次）
    let current = null, timer = null, buf = "", err = "", killedFor = null;
    const arm = (ms, why) => { clearTimeout(timer); timer = setTimeout(() => { killedFor = why; child.kill("SIGKILL"); }, ms); };
    arm(BUILD_LIMIT, { op: "(建模型)" });
    child.stdout.on("data", (d) => {
      buf += d;
      let i;
      while ((i = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1);
        if (!line.startsWith("@@")) { if (line.trim()) process.stdout.write(`    | ${line}\n`); continue; }
        const ev = JSON.parse(line.slice(2));
        if (ev.ev === "call") { current = ev.op; arm(Math.max(1000, BUDGET + SLACK - (spent.get(ev.op) ?? 0)), { op: ev.op }); continue; }
        if (ev.ev === "called") { spent.set(ev.op, (spent.get(ev.op) ?? 0) + ev.ms); (calls.get(ev.op) ?? calls.set(ev.op, []).get(ev.op)).push(ev.ms); current = null; arm(BUILD_LIMIT, { op: "(两次调用之间)" }); continue; }
        events.push(ev);
        if (ev.ev === "result") process.stdout.write(`    ${ev.op}: ${fmtResult(ev)}\n`);
        else if (ev.ev === "ready") process.stdout.write(`    ready ${ev.buildMs !== undefined ? `建模型 ${ev.buildMs.toFixed(0)} ms ` : ""}${ev.stats ? JSON.stringify(ev.stats) : ""}\n`);
        else process.stdout.write(`    ${JSON.stringify(ev).slice(0, 400)}\n`);
      }
    });
    child.stderr.on("data", (d) => { err += d; if (err.length > 20000) err = err.slice(-20000); });
    child.on("close", (code, signal) => {
      clearTimeout(timer);
      if (killedFor) events.push({ ev: "timeout", op: killedFor.op, spentMs: spent.get(killedFor.op) ?? 0, doneCalls: Object.fromEntries(calls) });
      else if (code !== 0) events.push({ ev: "crash", code, signal, stderr: err.slice(-3000) });
      resolve({ events, spent, killedFor });
    });
  });
}
const fmtResult = (ev) => ev.median !== undefined
  ? `中位 ${ev.median?.toFixed(3)} ms（${ev.reps} 次，${ev.min?.toFixed(3)}–${ev.max?.toFixed(3)}）${ev.overBudget ? " 超过 60 s 停了" : ""}${ev.errors?.length ? ` 抛了 ${ev.errors.length} 次：${ev.errors[0].message}` : ""}`
  : ev.ms !== undefined ? `${ev.ms.toFixed(0)} ms，Δheap ${(ev.mem.heapUsed / 1048576).toFixed(1)} MB，${ev.bytesPerFace.toFixed(0)} B/面 ${JSON.stringify(ev.stats)}` : JSON.stringify(ev).slice(0, 300);

async function job(spec, opsKey) {
  // opsKey(op) = 记「超过 60 s」的键；spec.ops 可以没有（A、D 一项）
  let ops = spec.ops ? [...spec.ops] : null;
  const skipped = [];
  if (ops) {
    ops = ops.filter((op) => { const k = opsKey(op); if (dead.has(k)) { skipped.push({ op, deadAt: dead.get(k) }); return false; } return true; });
  } else if (dead.has(opsKey(spec.item ?? spec.job))) { skipped.push({ op: spec.item ?? spec.job, deadAt: dead.get(opsKey(spec.item ?? spec.job)) }); }
  const rec = { spec, at: new Date().toISOString(), runs: [], skipped };
  all.push(rec); save();
  if (skipped.length) process.stdout.write(`  跳过 ${skipped.map((s) => `${s.op}（N=${s.deadAt} 已超过 60 s）`).join("、")}\n`);
  if (ops && !ops.length) return rec;
  if (!ops && skipped.length) return rec;
  let remaining = ops;
  for (;;) {
    const s = remaining ? { ...spec, ops: remaining } : spec;
    process.stdout.write(`  > ${JSON.stringify(s)}\n`);
    const r = await runChild(s);
    rec.runs.push({ spec: s, events: r.events }); save();
    for (const ev of r.events) if (ev.ev === "result" && ev.overBudget) dead.set(opsKey(groupOf(ev.op)), spec.N);
    const to = r.events.find((e) => e.ev === "timeout");
    if (to) { process.stdout.write(`    !! ${to.op} 超过 60 s 没量完（已花 ${(to.spentMs / 1000).toFixed(1)} s）\n`); dead.set(opsKey(groupOf(to.op)), spec.N); }
    const crash = r.events.find((e) => e.ev === "crash");
    if (crash) process.stdout.write(`    !! 子进程退出 ${crash.code ?? crash.signal}：${crash.stderr.split("\n").slice(-6).join(" / ")}\n`);
    if (!remaining || !to) break;
    // 被杀的那一项（B1、B4 是一组）丢掉，剩下的换新进程接着量
    const doneOps = new Set(r.events.filter((e) => e.ev === "result").map((e) => groupOf(e.op)));
    remaining = remaining.filter((op) => op !== groupOf(to.op) && !doneOps.has(op));
    if (!remaining.length) break;
  }
  return rec;
}
/** 子进程报的项名 → spec 里的项名（B1.local / B4.local → B1B4；B2.local → B2）。 */
function groupOf(op) {
  const base = op.split(".")[0];
  return base === "B1" || base === "B4" ? "B1B4" : base;
}

if (on("A")) {
  process.stdout.write("== A 整批建模\n");
  for (const item of ["A1", "A2", "A3", "A1ref", "A2ref"]) for (const N of NS) {
    if (!only("item", item) || !only("N", N)) continue;
    process.stdout.write(`- ${item} N=${N}\n`);
    await job({ job: "A", item, N }, (op) => `A:${op}`);
  }
}
if (on("D")) {
  process.stdout.write("== D 内存的去向（A2，N = 1 万）\n");
  await job({ job: "D", N: 10000, snapDir: SNAP_DIR }, (op) => `D:${op}`);
}
if (on("B")) {
  process.stdout.write("== B 大模型上平常的一步\n");
  for (const model of ["cubes", "grid"]) for (const N of NS) for (const mode of ["local", "global"]) {
    if (!only("model", model) || !only("N", N) || !only("mode", mode)) continue;
    process.stdout.write(`- ${model} N=${N} ${mode}\n`);
    await job({ job: "B", model, N, mode, ops: mode === "local" ? ["B1B4", "B2", "B3", "B5"] : ["B1B4", "B2", "B3"] }, (op) => `B:${model}:${mode}:${op}`);
  }
}
if (on("C")) {
  process.stdout.write("== C 整份的操作\n");
  for (const model of ["cubes", "grid"]) for (const N of NS) {
    if (!only("model", model) || !only("N", N)) continue;
    process.stdout.write(`- ${model} N=${N}\n`);
    await job({ job: "C", model, N, ops: ["clone", "toBrep", "transformAll"] }, (op) => `C:${model}:${op}`);
  }
}
process.stdout.write("done\n");
