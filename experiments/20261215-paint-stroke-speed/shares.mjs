// experiments/20261215-paint-stroke-speed/shares.mjs —— 读 node --cpu-prof 的结果，列出叫命令（appendCall）那一段里每个函数自己花了百分之几。用法 = README.md。
// created 2026-12-15 by Claude Opus 5.5。
import { readFileSync } from "node:fs";
const p = JSON.parse(readFileSync(process.argv[2], "utf8")), node = new Map(p.nodes.map((n) => [n.id, n])), parent = new Map();
for (const n of p.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
const self = new Map();
let total = 0, gc = 0;
p.samples.forEach((id, i) => {
  const ms = p.timeDeltas[i] / 1000, name = node.get(id).callFrame.functionName;
  if (name === "(garbage collector)") { gc += ms; return; }
  let x = id;
  while (x && node.get(x).callFrame.functionName !== "appendCall") x = parent.get(x);
  if (!x) return;
  const f = node.get(id).callFrame, key = `${f.functionName || "(匿名)"}  ${f.url.split("/").slice(-2).join("/")}:${f.lineNumber + 1}`;
  total += ms; self.set(key, (self.get(key) ?? 0) + ms);
});
console.log(`appendCall 里一共 ${total.toFixed(0)} ms；整个进程的垃圾回收 ${gc.toFixed(0)} ms（分不出是谁的，不在下面的百分比里）`);
for (const [k, v] of [...self].sort((a, b) => b[1] - a[1]).slice(0, 15)) console.log(`${((100 * v) / total).toFixed(1).padStart(5)}%  ${k}`);
