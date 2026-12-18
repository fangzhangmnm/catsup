// test/command-replay.test.ts —— 大刀第十八刀测试第 4 条：命令清单 api/commands.md 不过期。
// edited 2026-11-26 by Claude Opus 5.5（Catsup小弟，第三十一刀丁）：「一串命令照着放一遍」那一半删了（它靠手势层的 do，do 删了；照放这件事 document 的测试里有），只留清单不过期。
// 施工单 ai-docs/20261121-big-knife-workorder.md「第十八刀」第 3、4 节。
// created 2026-11-24 by Claude Opus 5.5（Catsup小弟，大刀第十八刀第 3 段）。
// edited 2026-11-24 by Claude Opus 5.5（Catsup小弟，第十八刀第 4 段）：十一条（part.move、part.setOverride 各拆成两条），十二下调用。
// edited 2026-11-24 by Claude Opus 5.5（Catsup小弟，第二十刀第 3 段）：十五条（多了底层四条；asset.remove 搬到 src/document-model/asset-commands），十八下调用。
// edited 2026-11-25 by Claude Opus 5.5（Catsup小弟，第二十一刀第 1 段）：改名、多 document.asset.copy：十六条，十九下调用。
// edited 2026-11-24 by Claude Opus 5.5（Catsup小弟，第二十刀第 4 段）：清单按级分两段（底层在前），一条命令一节降成 ###。
// edited 2026-11-25 by Claude Opus 5.5（Catsup小弟，第二十一刀第 4 段）：清单第三段「历史（2 条）」不过期，两行对得上 document 的 undo / redo。
// 只经公开的面：src/document-model/document 的出口，
// 和生成清单的脚本 scripts/gen-commands.mts 的 commandsPage()（清单是那个脚本的生成物，比的就是它）。
import { describe, it, eq, assert } from "./runner.mjs";
import { OUT, commandsPage } from "../scripts/gen-commands.mts";
import { STANDARD_REGISTRATIONS, STANDARD_TYPES, createDocument } from "../src/document-model/document/index.ts";
import { DOCUMENT_MODEL_API } from "../src/systems/api/index.ts";
const HISTORY_ACTIONS = DOCUMENT_MODEL_API.flatMap((m) => m.actions ?? []);   // 部件引擎工单第 2 刀：两个动作的说明住 API 那边

const fs = (await import("node:fs" as string)) as { readFileSync(p: string, e: "utf8"): string };
const J = (v: unknown) => JSON.stringify(v);
const SIXTEEN = ["document.asset.add", "document.asset.copy", "document.asset.delete", "document.asset.delete_property_values", "document.asset.insert_property_items", "document.asset.remap_users", "document.asset.set_property_values", "document.asset.shallow_copy", "document.part.add", "document.part.delete", "document.part.reorder", "document.part.revert_property_override", "document.part.set_asset", "document.part.set_owner", "document.part.set_property"];

describe("大刀第十八刀测试第 4 条：命令清单不过期", () => {
  it(`${OUT} = scripts/gen-commands.mts 现在生成的那一页（不一样 = 重跑 node scripts/gen-commands.mts）`, () => {
    const now = commandsPage(), file = fs.readFileSync(OUT, "utf8");
    eq(file === now, true, `${OUT} 过期了：重跑 node scripts/gen-commands.mts`);
    for (const n of SIXTEEN) assert(now.includes(`\n### ${n}\n`), `清单里有 ${n}`);
    assert(now.replace("### document.part.add", "### part.adds") !== file, "对照：改一个字就点得出来");
    // 第二十刀第 5 节第 5 条：按级分两段，底层在前；底层六条（第二十一刀多 document.asset.copy）都在底层那一段里，上层十条都在上层那一段里
    const lo = now.search(/\n## 文件模型 API（\d+ 条）\n/), hi = now.search(/\n## 系统层（\d+ 条）\n/);   // 第三十刀：条数不写死；元婴返工工单第 6 刀起 mesh.* 在系统层那一段（adapter 那一段没有了）
    assert(lo > 0 && hi > lo, "两段都在，文件模型 API 在前");
    // 第二十八刀乙：几何和字节十二条也在底层那一段
    const GEOM12: readonly string[] = ["document.asset.add_elements", "document.asset.delete_elements", "document.asset.add_attribute", "document.asset.delete_attribute", "document.asset.set_attribute_values", "document.asset.set_geometry_metadata", "document.asset.delete_geometry_metadata", "document.asset.set_blob", "document.asset.delete_blob", "document.asset.set_blob_range", "document.asset.set_blob_length"];
    for (const n of [...SIXTEEN, ...GEOM12]) { const at = now.indexOf(`\n### ${n}\n`); assert(at > lo && at < hi, `${n} 在文件模型 API 那一段`); }   // 部件引擎工单第 2 刀：按程序在哪一层分段
    // 部件引擎工单第 3 刀（2026-12-05）：部件引擎的四条在「系统层」那一段（part.make_unique 从文件模型 API 那一段搬过来）
    const sys = now.search(/\n## 系统层（\d+ 条）\n/), hist = now.indexOf("\n## 历史（2 条）\n");
    for (const n of ["part.transform", "part.duplicate", "part.create_parent", "part.make_unique"]) { const at = now.indexOf(`\n### ${n}\n`); assert(sys >= hi && at > sys && at < hist, `${n} 在系统层那一段`); }
    // 第二十一刀第 3 节：第三段「历史（2 条）」排在最后，两行从 src/document-model/document 的 HISTORY_ACTIONS 来，名字的后一半就是 document 的口
    const hs = now.indexOf("\n## 历史（2 条）\n");
    assert(hs > hi, "第三段在上层那一段后面");
    eq(J(HISTORY_ACTIONS.map((h) => h.name)), J(["history.undo", "history.redo"]), "两个动作");
    let n = 0;
    const doc = createDocument({ types: STANDARD_TYPES, sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: STANDARD_REGISTRATIONS });
    for (const h of HISTORY_ACTIONS) {
      assert(now.indexOf(`\n### ${h.name}\n\n${h.doc}\n`) > hs, `${h.name} 在第三段、带它那一句`);
      assert(/Not an edit command/.test(h.doc), `${h.name} 那一句写明不是编辑命令`);
      eq(typeof (doc as unknown as Record<string, unknown>)[h.name.slice("history.".length)], "function", `${h.name} 对得上 document 的口`);
    }
    eq(SIXTEEN.some((n) => n.startsWith("history.")), false, "历史的两个不在命令里");
  });
});
