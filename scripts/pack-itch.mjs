// scripts/pack-itch.mjs —— itch 版：整站 + index.html 里烤 <meta name="deployment" content="itch">。只打包、自检，不联网、不推（推 itch 要 user 一句话）。
// created 2026-12-02 by Claude Fable 5.2（上岸表第 136 件）。共用的那一段 = scripts/pack-site.mjs。
// 用法：node scripts/pack-itch.mjs [输出目录，默认 .itch-build/site] [--fresh]     → 目录 + 同名 .zip（index.html 在 zip 的根上）
//   --fresh = 主程序从 src 现打一份（验还没构建的改动）；不带 = index.html 指着的那个包。
import { join, resolve } from "node:path";
import { ROOT, copySite, bakeMarker, selfCheck, writeFile, zipDir } from "./pack-site.mjs";

const args = process.argv.slice(2), fresh = args.includes("--fresh");
const out = resolve(args.find((a) => !a.startsWith("--")) ?? join(ROOT, ".itch-build/site"));
const { html } = copySite(out, { fresh });
writeFile(join(out, "index.html"), bakeMarker(html, "itch"));
selfCheck(out, "itch 版");
zipDir(out, ".", `${out}.zip`);
console.log(`[pack] ✓ ${out}\n[pack] ✓ ${out}.zip`);
