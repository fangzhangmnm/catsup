// test/workpiece-convert.test.ts —— 第四刀第七节第 2 条：老样本转成工件（tools/convert-legacy/to-workpiece.ts）。
// created 2026-11-20 by Claude Opus 5.5（Catsup小弟，第四刀第二段）
// 老样本 = test/fixtures/format/ 里最老的 v1 和最新的那个文件夹。每一份转出来：inspect 没有问题、open 得开、encode → open → encode 字节不变、同一份转两次字节一样。
// 转不过来的照施工单第三节第 6 条点名跳过；跳过的名单写死在这里，名单变了就红（多转过来一份也红：去看是不是该更新名单）。
import { describe, it, eq, assert } from "./runner.mjs";
import { encode, freeze, inspect, open } from "../lib/workpiece/index.ts";
import { toWorkpiece } from "../tools/convert-legacy/to-workpiece.ts";
import type { CatsupDocument } from "../src/format/document.ts";
import type { ProjectFile } from "../lib/file-format/index.ts";
import type { Sources } from "../lib/workpiece/index.ts";
// run-workpiece.ts 经 read-legacy.ts 用到 node:crypto，类型检查不认（tools/ 不在 tsconfig 里）：照 node:fs 的样子按字符串 import，类型写在这里。
type Legacy = { convertSources(): Sources; legacyToProject(b: Uint8Array): Promise<{ doc: CatsupDocument; f: ProjectFile }>; sameFiles(a: ReadonlyMap<string, Uint8Array>, b: ReadonlyMap<string, Uint8Array>): string | null };
const { convertSources, legacyToProject, sameFiles } = (await import("../tools/convert-legacy/run-workpiece.ts" as string)) as Legacy;

const fs = (await import("node:fs" as string)) as { readdirSync(p: string): string[]; readFileSync(p: string): Uint8Array };
const ROOT = "test/fixtures/format";
const NEWEST = "v3.5.0-4.2.0-8.0.0-2.0.0-1.3.0-1.6.0-1.0.0-3.0.0-1.0.0-1.3.0-1.0.0";
/** 跳过的：契约 5 号的真假列是 BOOL、有没有的掩码逐格（工件只收 F64 / I32 / U8、掩码逐行）；前半段转不了的（参考几何挂在组上、引用文件后缀）。 */
const SKIPPED: Record<string, string[]> = {
  v1: [],
  [NEWEST]: ["compassed.glb", "cylinder.glb", "drawFramed.glb", "folded.glb", "grouped.glb", "guided.glb", "hidden.glb", "meshed.glb", "painted.glb", "referenced.glb", "sharedTextures.glb", "sided.glb", "tiledPaint.glb", "twoSided.glb"],
};

describe("第四刀 · 老样本转成工件（第七节第 2 条）", () => {
  for (const dir of Object.keys(SKIPPED)) {
    it(`${dir}：转出来的 inspect 干净、open 得开、encode→open→encode 不变、转两次一样；跳过的名单不变`, async () => {
      const names = fs.readdirSync(`${ROOT}/${dir}`).filter((x) => /\.(glb|catsup)$/.test(x)).sort();
      const skipped: string[] = [];
      let done = 0;
      for (const name of names) {
        const bytes = fs.readFileSync(`${ROOT}/${dir}/${name}`);
        let r;
        try { r = await toWorkpiece((await legacyToProject(bytes)).f, { sources: convertSources(), writtenBy: "test", devChecks: true }); }
        catch { skipped.push(name); continue; }
        const ins = inspect(r.files, { sources: convertSources() });
        eq(ins.ambiguous.length + ins.droppable.length, 0, `${name}: inspect ${JSON.stringify([...ins.ambiguous, ...ins.droppable].slice(0, 2))}`);
        const back = open(r.files, [], { sources: convertSources(), devChecks: true });
        const again = await encode(freeze(back, { writtenBy: "test" }));
        eq(sameFiles(again, r.files), null, `${name}: encode → open → encode`);
        const r2 = await toWorkpiece((await legacyToProject(bytes)).f, { sources: convertSources(), writtenBy: "test" });
        eq(sameFiles(r2.files, r.files), null, `${name}: converted twice`);
        eq(r.scenes.length, 1, `${name}: one scene`);
        done++;
      }
      eq(JSON.stringify(skipped), JSON.stringify(SKIPPED[dir]), `${dir}: skipped`);
      assert(done > 0, "something converted");
    });
  }
});
