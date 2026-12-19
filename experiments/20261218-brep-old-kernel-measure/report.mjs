// experiments/20261218-brep-old-kernel-measure/report.mjs —— 把 results.json 排成 markdown 表（原始数字）。
// created 2026-12-18 by Claude Opus 5.5。跑法：node experiments/20261218-brep-old-kernel-measure/report.mjs > 表.md
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const all = JSON.parse(fs.readFileSync(path.join(HERE, "results.json"), "utf8"));
const out = [];
const p = (s = "") => out.push(s);
const MB = (b) => (b / 1048576).toFixed(2);
const f3 = (x) => (x === null || x === undefined ? "—" : x < 10 ? x.toFixed(3) : x < 1000 ? x.toFixed(1) : x.toFixed(0));
const groupOfOp = (op) => { const b = op.split(".")[0]; return b === "B1" || b === "B4" ? "B1B4" : b; };
const statOf = (xs) => { const s = [...xs].sort((a, b) => a - b); const m = s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; return `中位 ${f3(m)}（${f3(s[0])}–${f3(s[s.length - 1])}）`; };
/** 一个 spec 的全部事件（换过进程的几段合起来）。 */
const eventsOf = (rec) => rec.runs.flatMap((r) => r.events);
const find = (pred) => all.filter((r) => pred(r.spec));
const resultOf = (rec, op) => eventsOf(rec).find((e) => e.ev === "result" && e.op === op);
const problemOf = (rec, op) => {
  const evs = eventsOf(rec);
  const to = evs.find((e) => e.ev === "timeout" && (e.op === op || op === undefined));
  if (to) return `超过 60 秒没量完（${to.op} 的一次调用 62 s 还没回来，杀掉了${to.spentMs ? `；之前做完的几次累计 ${(to.spentMs / 1000).toFixed(1)} s` : ""}）`;
  const cr = evs.find((e) => e.ev === "crash");
  if (cr) return `子进程退出（${cr.code ?? cr.signal}）：${cr.stderr.split("\n").filter(Boolean).slice(-2).join(" / ").slice(0, 200)}`;
  const er = evs.find((e) => e.ev === "error" && (e.op === op || op === undefined));
  if (er) return `抛了：${er.message}`;
  const fa = evs.find((e) => e.ev === "fatal");
  if (fa) return `抛了：${fa.message}`;
  const sk = rec.skipped.find((s) => s.op === op || op === undefined);
  if (sk) return `没量（N=${sk.deadAt} 已超过 60 秒）`;
  return null;
};

// ---------------- A ----------------
p("### A 整批建模（一次调用吃进全部）");
p();
p("Δheap / Δexternal / ΔarrayBuffers = 做之前、之后各 gc 两次后 process.memoryUsage() 的差；字节/面 = Δheap ÷ 面数。量之前先在 60 张面的小模型上跑一次同一种调用（热身）。");
p("A1ref、A2ref 是参照：同一个模型走 Kernel.fromBrep（开文件那条路）装进来，不经结算机。");
p();
p("| 项 | N（目标） | 输入的面 | 时间 ms | Δheap MB | Δexternal MB | ΔarrayBuffers MB | 字节/面 | 点 | 边 | 面 | 平面 | 面事件 | 改动日志号 | 备注 |");
p("|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|");
const stageRows = [];
for (const item of ["A1", "A2", "A3", "A1ref", "A2ref"]) for (const rec of find((s) => s.job === "A" && s.item === item)) {
  const r = resultOf(rec, item);
  if (r) {
    p(`| ${item} | ${rec.spec.N} | ${r.inputFaces} | ${f3(r.ms)} | ${MB(r.mem.heapUsed)} | ${MB(r.mem.external)} | ${MB(r.mem.arrayBuffers)} | ${r.bytesPerFace.toFixed(0)} | ${r.stats.verts} | ${r.stats.edges} | ${r.stats.faces} | ${r.stats.planes} | ${r.stats.events} | ${r.stats.changeSeq} | |`);
    if (Object.keys(r.stages).length) stageRows.push({ item, N: rec.spec.N, ms: r.ms, stages: r.stages });
  } else p(`| ${item} | ${rec.spec.N} | | | | | | | | | | | | | ${problemOf(rec) ?? "没有结果"} |`);
}
p();
if (stageRows.length) {
  const keys = [...new Set(stageRows.flatMap((s) => Object.keys(s.stages)))];
  const COUNT_KEYS = new Set(["regions.planes", "regions.edges"]);
  p("A 的结算机分段（`src/editor/perf-stats.ts` 的 perf.last：每段最近一次的 ms，整批建模只结算一次，所以就是这一次的）：");
  p();
  p(`| 项 | N | 总 ms | ${keys.map((k) => (COUNT_KEYS.has(k) ? `${k}（个数，不是 ms）` : k)).join(" | ")} |`);
  p(`|---|---|---|${keys.map(() => "---").join("|")}|`);
  for (const s of stageRows) p(`| ${s.item} | ${s.N} | ${f3(s.ms)} | ${keys.map((k) => (COUNT_KEYS.has(k) ? String(s.stages[k]) : f3(s.stages[k]))).join(" | ")} |`);
  p();
}

// ---------------- B ----------------
p("### B 大模型上平常的一步（每种操作 20 次、位置各不相同，取中位数）");
p();
p("模型 = A1（立方体格阵）、A2（方格平面）的同一个模型，走 Kernel.fromBrep 装（点、边、面、平面的个数和 absorb 建出来的一样，见 A 表）。时间 ms：中位（最小–最大），括号里是做了几次。");
p();
for (const model of ["cubes", "grid"]) {
  p(`#### ${model === "cubes" ? "A1 立方体格阵" : "A2 方格平面"}`);
  p();
  const recs = find((s) => s.job === "B" && s.model === model);
  const Ns = [...new Set(recs.map((r) => r.spec.N))];
  const cols = [];
  for (const mode of ["local", "global"]) for (const op of ["B1", "B2", "B3", "B4"]) cols.push({ mode, op, label: `${op} ${mode}` });
  cols.push({ mode: "local", op: "B5", label: "B5 hitTest" });
  p(`| 操作 | ${Ns.map((N) => `N=${N}`).join(" | ")} |`);
  p(`|---|${Ns.map(() => "---").join("|")}|`);
  for (const c of cols) {
    const cells = Ns.map((N) => {
      const rec = recs.find((r) => r.spec.N === N && r.spec.mode === c.mode);
      if (!rec) return "—";
      const opName = c.op === "B5" ? "B5" : `${c.op}.${c.mode}`;
      const r = resultOf(rec, opName);
      const group = c.op === "B1" || c.op === "B4" ? "B1B4" : c.op;
      if (!r) {
        const sk = rec.skipped.find((s) => s.op === group);
        if (sk) return `没量（N=${sk.deadAt} 已超过 60 秒）`;
        const to = eventsOf(rec).find((e) => e.ev === "timeout" && groupOfOp(e.op) === group);
        if (to) {
          const done = to.doneCalls?.[opName] ?? [];
          const killedHere = to.op === opName;
          const part = done.length ? `做完 ${done.length} 次：${statOf(done)}；` : "";
          if (killedHere) return `超过 60 秒没量完：${part}第 ${done.length + 1} 次在累计 62 s 时还没回来，杀掉了`;
          return `${part}${to.op} 超过 60 秒被杀，这一项跟着停了${c.op === "B4" ? "（B4 擦的是 B1 刚加的边）" : ""}`;
        }
        return problemOf(rec, opName) ?? "没有结果";
      }
      const extra = [r.overBudget ? "累计超过 60 秒停了" : "", r.errors.length ? `抛了 ${r.errors.length} 次` : "", r.notes.length ? r.notes.join("；") : ""].filter(Boolean).join("，");
      return `${f3(r.median)}（${f3(r.min)}–${f3(r.max)}）×${r.reps}${extra ? " " + extra : ""}`;
    });
    p(`| ${c.label} | ${cells.join(" | ")} |`);
  }
  p();
  p("建模型（fromBrep）的时间和第一次操作的样子：");
  p();
  for (const rec of recs) {
    const evs = eventsOf(rec);
    const ready = evs.find((e) => e.ev === "ready");
    const firsts = evs.filter((e) => e.ev === "result" && e.first).map((e) => `${e.op}：${e.first}`);
    p(ready ? `- N=${rec.spec.N} ${rec.spec.mode}：建模型 ${f3(ready.buildMs)} ms；${firsts.join("；")}` : `- N=${rec.spec.N} ${rec.spec.mode}：没跑（几项在更小的 N 上已超过 60 秒）`);
  }
  p();
}

// ---------------- C ----------------
p("### C 整份的操作（各一次，模型同 B，local）");
p();
p("| 模型 | N | 面 | clone ms | clone 之后多出来的堆 MB | toBrep ms | transformAll(平移 1 m) ms | transformAll 的事件 |");
p("|---|---|---|---|---|---|---|---|");
for (const model of ["cubes", "grid"]) for (const rec of find((s) => s.job === "C" && s.model === model)) {
  const evs = eventsOf(rec);
  const ready = evs.find((e) => e.ev === "ready");
  const c = resultOf(rec, "clone"), t = resultOf(rec, "toBrep"), x = resultOf(rec, "transformAll");
  const cell = (r, op) => (r ? f3(r.median) + (r.errors.length ? ` 抛了：${r.errors[0].message}` : "") : problemOf(rec, op) ?? "没有结果");
  p(`| ${model === "cubes" ? "A1" : "A2"} | ${rec.spec.N} | ${ready?.stats.faces ?? "—"} | ${cell(c, "clone")} | ${c ? MB(c.cloneHeap) : "—"} | ${cell(t, "toBrep")} | ${cell(x, "transformAll")} | ${x?.events ?? ""} |`);
}
p();

// ---------------- 倍数：N 涨 10 倍，时间涨几倍 ----------------
p("### N 涨 10 倍时时间涨几倍（由上面几张表算的：后一格 ÷ 前一格；括号里是面数实际涨了几倍）");
p();
p("| 项 | 1 千 → 1 万 | 1 万 → 10 万 |");
p("|---|---|---|");
const ratioRow = (label, pts) => {
  // pts = [{ N, faces, t }]（t = null = 没量到）
  const cell = (a, b) => (a && b && a.t != null && b.t != null ? `×${(b.t / a.t).toFixed(1)}（面 ×${(b.faces / a.faces).toFixed(2)}）` : "—");
  const by = (N) => pts.find((x) => x.N === N);
  p(`| ${label} | ${cell(by(1000), by(10000))} | ${cell(by(10000), by(100000))} |`);
};
for (const item of ["A1", "A2", "A3", "A1ref", "A2ref"]) ratioRow(`${item}（整批建模）`, find((s) => s.job === "A" && s.item === item).map((rec) => { const r = resultOf(rec, item); return { N: rec.spec.N, faces: r?.stats.faces ?? null, t: r?.ms ?? null }; }));
for (const model of ["cubes", "grid"]) for (const mode of ["local", "global"]) for (const op of ["B1", "B2", "B3", "B4", ...(mode === "local" ? ["B5"] : [])]) {
  const opName = op === "B5" ? "B5" : `${op}.${mode}`;
  ratioRow(`${model === "cubes" ? "A1" : "A2"} 上 ${op === "B5" ? "B5 hitTest" : `${op} ${mode}`}（中位）`, find((s) => s.job === "B" && s.model === model && s.mode === mode).map((rec) => {
    const r = resultOf(rec, opName), ready = eventsOf(rec).find((e) => e.ev === "ready");
    return { N: rec.spec.N, faces: ready?.stats.faces ?? null, t: r?.median ?? null };
  }));
}
for (const model of ["cubes", "grid"]) for (const op of ["clone", "toBrep", "transformAll"]) ratioRow(`${model === "cubes" ? "A1" : "A2"} 上 ${op}`, find((s) => s.job === "C" && s.model === model).map((rec) => {
  const r = resultOf(rec, op), ready = eventsOf(rec).find((e) => e.ev === "ready");
  return { N: rec.spec.N, faces: ready?.stats.faces ?? null, t: r?.median ?? null };
}));
p();
p("grid 1 万的 global 那几项只做完了 14–15 次（累计到 60 秒停了），倍数用的是做完那几次的中位：");
p();
for (const op of ["B1", "B3", "B4"]) {
  const rec = find((s) => s.job === "B" && s.model === "grid" && s.N === 10000 && s.mode === "global")[0];
  const small = find((s) => s.job === "B" && s.model === "grid" && s.N === 1000 && s.mode === "global")[0];
  const to = rec && eventsOf(rec).filter((e) => e.ev === "timeout").map((e) => e.doneCalls?.[`${op}.global`]).find((x) => x?.length);
  const base = small && resultOf(small, `${op}.global`);
  if (to && base) { const srt = [...to].sort((a, b) => a - b); const m = srt.length % 2 ? srt[(srt.length - 1) / 2] : (srt[srt.length / 2 - 1] + srt[srt.length / 2]) / 2; p(`- A2 上 ${op} global：1 千 → 1 万 ×${(m / base.median).toFixed(1)}（面 ×${(10000 / 1024).toFixed(2)}；1 万做完 ${to.length} 次）`); }
}
p();

// ---------------- D ----------------
const d = find((s) => s.job === "D")[0];
const dr = d && resultOf(d, "D");
if (dr) {
  p(`### D 内存的去向（A2 方格平面，N = ${dr.N}，经 absorb 建，${dr.faces} 张面）`);
  p();
  p(`absorb ${f3(dr.absorbMs)} ms；Δheap ${MB(dr.heapDelta)} MB，Δexternal ${MB(dr.externalDelta)} MB；两份 heap snapshot 相减的 self size 合计 ${MB(dr.snapshotDiffTotal)} MB；建之后那一份 snapshot 文件 ${MB(dr.snapshotBytes)} MB。`);
  p();
  p("① 两份 heap snapshot（建之前、建之后）按构造函数名 / 种类相减，前 30 行：");
  p();
  p("| 构造函数名 / 种类 | 多出的个数 | 多出的 self size MB | 占合计 |");
  p("|---|---|---|---|");
  for (const t of dr.top) p(`| ${t.key.replace(/\|/g, "\\|")} | ${t.count} | ${MB(t.size)} | ${(100 * t.size / dr.snapshotDiffTotal).toFixed(1)}% |`);
  p();
  p(`② 支配树（heap snapshot 里从 GC 根出发、弱边不算；Cooper–Harvey–Kennedy 迭代 ${dr.dominatorRounds} 轮，${dr.snapshotNodes} 个节点）：每个字段的 retained size = 去掉它 GC 能收走的；「自己的」= 支配树上最近的被点名的祖先是它的那些节点（嵌套的字段不重复算）。Kernel 整个 retained ${MB(dr.kernelRetained)} MB（Δheap ${MB(dr.heapDelta)} MB，差的是内核以外的：编译出来的代码等）。`);
  p();
  p("| 字段 | retained MB | 自己的 MB | 每张面 字节（自己的） | 自己的节点数 | 自己的里面最大的几种（构造函数名 / 种类：个数，KB） |");
  p("|---|---|---|---|---|---|");
  let own = 0;
  for (const r of dr.perRoot) { own += r.ownBytes; p(`| ${r.label} | ${r.retained === null ? "没找到" : MB(r.retained)} | ${MB(r.ownBytes)} | ${(r.ownBytes / dr.faces).toFixed(0)} | ${r.ownNodes} | ${r.comp.slice(0, 5).map((c) => `${c.key.replace(/\|/g, "\\|")}：${c.count}，${(c.size / 1024).toFixed(0)}`).join("；")} |`); }
  p(`| 合计（自己的） | | ${MB(own)} | ${(own / dr.faces).toFixed(0)} | | |`);
  p();
  p("③ 字段上数出来的个数：");
  p();
  p("```json");
  p(JSON.stringify(dr.fields, null, 1));
  p("```");
  p();
  p("④ 每种记录的样子（第一条的键）：");
  p();
  p("```json");
  p(JSON.stringify(dr.shapes, null, 1));
  p("```");
} else if (d) p(`### D 内存的去向：${problemOf(d) ?? "没有结果"}`);

process.stdout.write(out.join("\n") + "\n");
