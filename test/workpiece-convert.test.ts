// test/workpiece-convert.test.ts —— 第四刀第七节第 2 条：老样本转成工件（tools/convert-legacy/to-workpiece.ts）。
// created 2026-11-20 by Claude Opus 5.5（Catsup小弟，第四刀第二段）
// 老样本 = test/fixtures/format/ 里最老的 v1 和最新的那个文件夹。每一份转出来：inspect 没有问题、open 得开、encode → open → encode 字节不变、同一份转两次字节一样。
// 转不过来的照施工单第三节第 6 条点名跳过；跳过的名单写死在这里，名单变了就红（多转过来一份也红：去看是不是该更新名单）。
import { describe, it, eq, assert } from "./runner.mjs";
import { encode, freeze, inspect, open, type Workpiece } from "../lib/workpiece/index.ts";
import { readSafetensors } from "../lib/binary-layout/index.ts";
import { blockId } from "../lib/file-format/index.ts";
import { toWorkpiece } from "../tools/convert-legacy/to-workpiece.ts";
import type { CatsupDocument } from "../src/format/document.ts";
import type { ProjectFile } from "../lib/file-format/index.ts";
import type { Sources } from "../lib/workpiece/index.ts";
// run-workpiece.ts 经 read-legacy.ts 用到 node:crypto，类型检查不认（tools/ 不在 tsconfig 里）：照 node:fs 的样子按字符串 import，类型写在这里。
type Legacy = { convertSources(): Sources; legacyToProject(b: Uint8Array): Promise<{ doc: CatsupDocument; f: ProjectFile }>; sameFiles(a: ReadonlyMap<string, Uint8Array>, b: ReadonlyMap<string, Uint8Array>): string | null; compareObjects(doc: CatsupDocument, wp: Workpiece, root: string): { objects: number; diffs: string[] } };
const { convertSources, legacyToProject, sameFiles, compareObjects } = (await import("../tools/convert-legacy/run-workpiece.ts" as string)) as Legacy;

const fs = (await import("node:fs" as string)) as { readdirSync(p: string): string[]; readFileSync(p: string): Uint8Array };
const ROOT = "test/fixtures/format";
const NEWEST = "v3.5.0-4.2.0-8.0.0-2.0.0-1.3.0-1.6.0-1.0.0-3.0.0-1.0.0-1.3.0-1.0.0";
/** 跳过的（第五刀第四段更新；BOOL 和正反面两格那几份现在转得过来，拿掉了）：
 *  · cylinder / grouped：几何里有文字列 curve.kind；drawFramed / hidden：文字列 group.name（工件的列只有四种数）；
 *  · compassed / guided：参考几何挂在组上（前半段没定放哪）；referenced：引用文件的后缀说不出它是 text/plain。 */
const SKIPPED: Record<string, string[]> = {
  v1: [],
  [NEWEST]: ["compassed.glb", "cylinder.glb", "drawFramed.glb", "grouped.glb", "guided.glb", "hidden.glb", "referenced.glb"],
};
/** 几何的说明键 `<前缀>.<种类>.<列>`（至少三段）指着的列都在（第六节第 14 条）。range / ref 的值是种类名，不是列，不查值。 */
function noteProblems(wp: Workpiece): string[] {
  const out: string[] = [];
  for (const a of wp.assets()) {
    const g = a.geometry, note = g?.note;
    if (!g || !note || typeof note !== "object" || Array.isArray(note)) continue;
    for (const k of Object.keys(note)) {
      const seg = k.split(".");
      if (seg.length < 3) continue;
      const kind = seg[seg.length - 2], col = seg[seg.length - 1];
      if (!g.kinds().includes(kind) || !g.columns(kind).some((c) => c.name === col)) out.push(`${a.guid} note ${k}: no column ${kind}.${col}`);
    }
  }
  return out;
}

describe("第四刀 · 老样本转成工件（第七节第 2 条）", () => {
  for (const dir of Object.keys(SKIPPED)) {
    it(`${dir}：转出来的 inspect 干净、open 得开、encode→open→encode 不变、转两次一样；跳过的名单不变`, async () => {
      const names = fs.readdirSync(`${ROOT}/${dir}`).filter((x) => /\.(glb|catsup)$/.test(x)).sort();
      const skipped: string[] = [];
      let done = 0, slotsChecked = 0;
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
        // 第五刀第六节第 13 条：每个定义的 definition_type = 老的种类；硬表面的 face.material_slot_back = 老的第 1 格（值和有没有逐行）
        const { doc, f } = await legacyToProject(bytes);
        for (const d of doc.definitions) {
          eq(r.wp.asset(d.guid)!.property("definition_type"), d.kind ?? "brep", `${name} ${d.guid}: definition_type`);
          if ((d.kind ?? "brep") !== "brep") continue;
          const t = readSafetensors(f.bytesOf(blockId("geometry", d.guid))).tensors, ms = t.get("face.material_slot"), mh = t.get("face.material_slot.has");
          const g = r.wp.asset(d.guid)!.geometry!;
          if (!ms) { assert(!g.kinds().includes("face") || !g.columns("face").some((c) => c.name === "material_slot_back"), `${name}: no back column without an old one`); continue; }
          const n = ms.shape[0], back = g.column("face", "material_slot_back"), bh = g.has("face", "material_slot_back"), front = g.column("face", "material_slot"), fh = g.has("face", "material_slot");
          for (let i = 0; i < n; i++) {
            eq(back[i], Number(ms.data[2 * i + 1]), `${name} face ${i} back value`); eq(front[i], Number(ms.data[2 * i]), `${name} face ${i} front value`);
            if (mh) { eq(bh![i], Number(mh.data[2 * i + 1]), `${name} face ${i} back has`); eq(fh![i], Number(mh.data[2 * i]), `${name} face ${i} front has`); }
          }
          slotsChecked++;
        }
        // 第 14 条：说明键指着的列都在；物体对老的展开（H16）
        eq(noteProblems(r.wp).join("\n"), "", `${name}: note keys`);
        eq(compareObjects(doc, r.wp, r.scenes[0]).diffs.join("\n"), "", `${name}: objects vs expandOld`);
        done++;
      }
      eq(JSON.stringify(skipped), JSON.stringify(SKIPPED[dir]), `${dir}: skipped`);
      assert(done > 0, "something converted");
      if (dir === NEWEST) assert(slotsChecked >= 3, `checked ${slotsChecked} hard-surface definitions with front / back slots`);
    });
  }
});
