// scripts/at-commit.mjs —— 在临时的 git worktree 里检出一个提交，跑一段，用完删掉（中途被打断也删）。created 2026-12-16 by Claude Opus 5.5（画风的数据工单第 103 件）
// 给「改之前、改之后」的比较用：不存基准文件，要比的那一头每次从 git 现拿。用它的 = look-values.mts（比值）、probe-screen-preview.mts --compare（拍图）。
// 放在主目录的 .claude/worktrees/ 底下：不进 git，往上找得到兄弟仓（无头浏览器从那里借，见 shot-kit.mjs）。node_modules、tools/esbuild 指回跑这个脚本的仓。
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, realpathSync, symlinkSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const git = (...args) => execFileSync("git", ["-C", repo, ...args], { encoding: "utf8" }).trim();

/** 要比的提交。没点名 = 上一个提交：src、lib 里有没提交的改动 = HEAD，没有 = HEAD~1。 */
export function pickCommit(rev) {
  const name = rev ?? (git("status", "--porcelain", "--", "src", "lib") ? "HEAD" : "HEAD~1");
  return { sha: git("rev-parse", "--verify", `${name}^{commit}`), says: `${name} = ${git("log", "-1", "--format=%h %s", name).slice(0, 80)}` };
}

/** 检出 sha，跑 fn(目录)，删掉。 */
export async function atCommit(sha, fn) {
  const main = path.dirname(git("rev-parse", "--path-format=absolute", "--git-common-dir"));
  const dir = path.join(main, ".claude", "worktrees", `tmp-compare-${process.pid}`);
  const drop = () => { if (existsSync(dir)) git("worktree", "remove", "--force", dir); };
  const stop = () => { drop(); process.exit(130); };
  process.once("SIGINT", stop); process.once("SIGTERM", stop);
  try {
    git("worktree", "add", "--quiet", "--detach", dir, sha);
    for (const p of ["node_modules", "tools/esbuild"]) {
      mkdirSync(path.dirname(path.join(dir, p)), { recursive: true });
      symlinkSync(realpathSync(path.join(repo, p)), path.join(dir, p));
    }
    return await fn(dir);
  } finally { drop(); process.off("SIGINT", stop); process.off("SIGTERM", stop); }
}

/** 在 dir 里跑 scripts/ 下的一个脚本。先用这边现在的脚本（files = 它和它用到的几个，拷过去）；跑不通（那个提交的源码还是另一个样子）再用那个提交自己的。 */
export function runScriptAt(dir, files, args) {
  const run = () => spawnSync(process.execPath, [path.join(dir, "scripts", files[0]), ...args], { cwd: dir, encoding: "utf8", maxBuffer: 1 << 28 });
  for (const f of files) copyFileSync(path.join(repo, "scripts", f), path.join(dir, "scripts", f));
  const mine = run();
  if (mine.status === 0) return mine.stdout;
  const had = files.filter((f) => spawnSync("git", ["-C", dir, "cat-file", "-e", `HEAD:scripts/${f}`]).status === 0);
  if (had.includes(files[0])) {
    execFileSync("git", ["-C", dir, "checkout", "--quiet", "HEAD", "--", ...had.map((f) => `scripts/${f}`)]);
    const own = run();
    if (own.status === 0) return own.stdout;
  }
  throw new Error(`${files[0]} 在要比的那个提交里跑不通：\n${mine.stdout}\n${mine.stderr}`);
}
