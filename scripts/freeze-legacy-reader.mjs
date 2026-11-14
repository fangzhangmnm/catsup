// freeze-legacy-reader.mjs —— 把「现在读文件的代码」按某个提交冻一份进 src/format/legacy/（筑基第一步刀 0；created 2026-11-14 by Claude Opus 5.5）。
//
//   node scripts/freeze-legacy-reader.mjs <提交>          只做一次：c9c134c3（筑基开工时 main 的提交）
//
// 为什么（施工单 ai-docs/20261113-foundation-1-brep-attributes-workorder.md 第四节刀 0）：筑基要改内存和文件的形状，做完时文件格式升一个大版本、
// 配一个人自己点的转换。转换要能读「以前的文件」——那就把以前读文件的代码原样冻住，以后不再改；改了哈希守卫（test/format-legacy-guard.test.ts）就红。
// 现行的读法照常往前改；src/format/from-legacy.ts 的 legacyToCurrent 永远是「冻住的那份读出来的形状 → 现行内存形状」一步到位。
//
// 拷什么：src/format/read.ts 沿 import 走到的 format 里的文件（相对位置原样，所以它们之间的 import 一个字不用改）。
// 出 format 的东西不跟着现行代码走（现行的会被筑基改掉），换成 legacy/borrowed.ts 里的本地拷贝（手写，同一个提交上的值和形状，也进哈希清单）：
//   类型 BrepSnapshot / Pt3 / PlaneParams / CurveParams / Frame / Xform / BodyKind；值 WORLD_FRAME、UV_Q、空物体的空快照、去掉网格体不认识的标记位。
//   guid.ts 原来只是转出 src/identity/guid.ts，冻的时候换成那份文件本身。
// 每条改写必须正好命中写明的次数（对不上 = 停下、什么都不写）；改完核一遍：legacy 里没有任何 import 走出 legacy/。
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync, existsSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { dirname, join, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "src/format/legacy");
const commit = process.argv[2];
if (!commit) { console.error("usage: node scripts/freeze-legacy-reader.mjs <commit>"); process.exit(2); }
const sha = execFileSync("git", ["rev-parse", `${commit}^{commit}`], { cwd: ROOT, encoding: "utf8" }).trim();
const show = (p) => execFileSync("git", ["show", `${sha}:${p}`], { cwd: ROOT, encoding: "utf8", maxBuffer: 64 << 20 });

/** 冻进来的 format 文件（相对 src/format/）。和 read.ts 沿 import 走到的一致；脚本末尾再走一遍核对，不多不少。 */
const FILES = [
  "read.ts", "document.ts", "brep-codec.ts", "mesh-payload.ts", "texture-table.ts", "uvset-table.ts", "paint-read.ts",
  "binary.ts", "glb.ts", "carry.ts", "final.ts", "color-space.ts", "unit-systems.ts", "guid.ts",
  "migrate/index.ts", "migrate/definitions.ts", "migrate/material.ts", "migrate/mesh.ts", "migrate/gltf/index.ts",
];
/** 改写：[文件, 原文, 换成, 次数]。只动出 format 的 import 和那一处 `new Kernel().toBrep()`。 */
const REWRITES = [
  ["read.ts", 'import type { BodyKind } from "../scene/body-kind.ts";', 'import type { BodyKind } from "./borrowed.ts";', 1],
  ["read.ts", 'import { Kernel } from "../kernel/kernel.ts";', 'import { emptyBrepSnapshot } from "./borrowed.ts";', 1],
  ["read.ts", "new Kernel().toBrep()", "emptyBrepSnapshot()", 1],
  ["read.ts", 'import type { Frame, Xform } from "../scene/xform.ts";', 'import type { Frame, Xform } from "./borrowed.ts";', 1],
  ["read.ts", 'import { WORLD_FRAME } from "../scene/xform.ts";', 'import { WORLD_FRAME } from "./borrowed.ts";', 1],
  ["document.ts", 'import type { BrepSnapshot, Pt3 } from "../kernel/kernel.ts";', 'import type { BrepSnapshot, Pt3 } from "./borrowed.ts";', 1],
  ["document.ts", 'import { type Frame, type Xform, WORLD_FRAME } from "../scene/xform.ts";', 'import { type Frame, type Xform, WORLD_FRAME } from "./borrowed.ts";', 1],
  ["document.ts", 'import type { BodyKind } from "../scene/body-kind.ts";', 'import type { BodyKind } from "./borrowed.ts";', 1],
  ["brep-codec.ts", 'import type { CurveParams } from "../kernel/curves.ts";', 'import type { CurveParams } from "./borrowed.ts";', 1],
  ["brep-codec.ts", 'import type { BrepSnapshot } from "../kernel/kernel.ts";', 'import type { BrepSnapshot } from "./borrowed.ts";', 1],
  ["brep-codec.ts", 'import type { PlaneParams, Pt3 } from "../kernel/geom.ts";', 'import type { PlaneParams, Pt3 } from "./borrowed.ts";', 1],
  ["mesh-payload.ts", 'import { UV_Q } from "../scene/uv.ts";', 'import { UV_Q } from "./borrowed.ts";', 1],
  ["mesh-payload.ts", 'import { dropUnknownMarks } from "../mesh/mesh-doc.ts";', 'import { dropUnknownMarks } from "./borrowed.ts";', 1],
];
const header = (from) => `// 冻结副本，只读（筑基第一步刀 0，2026-11-14 Claude Opus 5.5）：${from} @ ${sha.slice(0, 8)}。改了 = test/format-legacy-guard.test.ts 红；现行的读法在 src/format/，这里不跟着改。\n`;

const out = new Map();
for (const f of FILES) {
  const from = f === "guid.ts" ? "src/identity/guid.ts" : `src/format/${f}`;   // format/guid.ts 当时只是一行转出
  if (f === "guid.ts") { const fwd = show("src/format/guid.ts"); if (!/^export \* from "\.\.\/identity\/guid\.ts";$/m.test(fwd)) throw new Error("format/guid.ts 不再只是转出 identity/guid.ts，冻法要重想"); }
  out.set(f, { from, text: show(from) });
}
for (const [f, a, b, n] of REWRITES) {
  const e = out.get(f), hits = e.text.split(a).length - 1;
  if (hits !== n) throw new Error(`${f}: 「${a}」命中 ${hits} 次，要 ${n} 次`);
  e.text = e.text.split(a).join(b);
}

// 核对：legacy 里的相对 import 都落在 legacy/ 里、落到的文件都在冻的清单里（borrowed.ts 手写）；顺带核 FILES 正好是从 read.ts 走得到的那些
const reach = new Set(), q = ["read.ts"];
while (q.length) {
  const f = q.shift(); if (reach.has(f)) continue; reach.add(f);
  if (f === "borrowed.ts") continue;
  const text = out.get(f)?.text; if (text === undefined) throw new Error(`走到了没冻的文件：${f}`);
  for (const m of text.matchAll(/(?:^|\n)\s*(?:import|export)\b[^;]*?\sfrom\s+"([^"]+)"/g)) {
    if (!m[1].startsWith(".")) throw new Error(`${f}: 非相对 import ${m[1]}`);
    const target = relative(OUT, resolve(OUT, dirname(f), m[1])).split("\\").join("/");
    if (target.startsWith("..")) throw new Error(`${f}: import 走出了 legacy/：${m[1]}`);
    q.push(target);
  }
}
const extra = FILES.filter((f) => !reach.has(f));
if (extra.length) throw new Error(`冻了但 read.ts 走不到：${extra.join(", ")}`);

if (existsSync(OUT)) for (const d of readdirSync(OUT)) if (d !== "borrowed.ts") rmSync(join(OUT, d), { recursive: true });
for (const [f, e] of out) { mkdirSync(dirname(join(OUT, f)), { recursive: true }); writeFileSync(join(OUT, f), header(e.from) + e.text); }
if (!existsSync(join(OUT, "borrowed.ts"))) throw new Error("legacy/borrowed.ts 是手写的（出 format 的类型和值的本地拷贝），先写好再冻");
const hash = (p) => createHash("sha256").update(readFileSync(join(OUT, p))).digest("hex");
const files = Object.fromEntries([...FILES, "borrowed.ts"].sort().map((f) => [f, hash(f)]));
writeFileSync(join(OUT, "FROZEN.json"), JSON.stringify({
  about: "Frozen copy of the CatsUp file reader as of the commit below (foundation step 1, cut 0). Read-only: test/format-legacy-guard.test.ts checks every hash. The current reader lives in src/format/; src/format/from-legacy.ts converts what this copy reads into the current in-memory shape.",
  source: { commit: sha, rewrites: REWRITES.map(([f, a, b]) => ({ file: f, from: a, to: b })) },
  files,
}, null, 2) + "\n");
console.log(`[freeze-legacy-reader] src/format/legacy ← ${FILES.length} 个文件 @ ${sha.slice(0, 8)}（+ borrowed.ts），${REWRITES.length} 处改写`);
