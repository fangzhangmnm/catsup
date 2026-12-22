// 视线查询原型：一格一格地量，单线程、最低优先级、一次只跑一格；开跑前和跑完后看别的进程，忙就等、就重跑。Claude Opus 5.6 · 2026-12-21
//   node run.mjs [场景,…] [面数,…]   → results.jsonl
import { execFileSync } from "node:child_process";
import { appendFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const [scenes = "house,house30,louver,chaos,wall,crowd", sizes = "10000,50000,100000"] = process.argv.slice(2), out = new URL("./results.jsonl", import.meta.url), here = fileURLToPath(new URL(".", import.meta.url));
const sleep = (s) => execFileSync("sleep", [String(s)]);
/** 别的进程这一秒用着多少 CPU（一个核 = 100）。 */
const busy = () => { const t = execFileSync("top", ["-b", "-n", "2", "-d", "1"], { encoding: "utf8" }), rows = t.slice(t.lastIndexOf("PID USER")).split("\n").slice(1).map((l) => l.trim().split(/\s+/)); return rows.reduce((s, r) => s + (r.length > 11 && r[11] !== "top" ? Number(r[8]) || 0 : 0), 0); };
writeFileSync(out, ""); let waited = 0, again = 0;
for (const scene of scenes.split(",")) for (const size of sizes.split(",")) for (const kind of ["aabb", "obb", "ends"]) for (let tries = 1; ; tries++) {
  while (busy() > 40) { waited++; sleep(10); }
  const r = JSON.parse(execFileSync("nice", ["-n", "19", process.execPath, here + "bench.ts", scene, size, kind], { encoding: "utf8", maxBuffer: 1 << 26 })), after = busy();
  if (after > 40 && tries < 4) { again++; continue; }
  appendFileSync(out, JSON.stringify({ ...r, busyAfter: after, tries }) + "\n");
  console.log(scene, size, kind, "full", r.full.toFixed(0), Object.entries(r.ways).map(([w, v]) => `${w} ${v.us.toFixed(1)}/${v.worst.toFixed(0)}`).join("  "), after > 40 ? "BUSY" : ""); break;
}
console.log({ waited, again });
