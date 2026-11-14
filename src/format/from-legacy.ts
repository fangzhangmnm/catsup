// from-legacy.ts —— 旧文件 → 现行内存形状（筑基第一步刀 0；created 2026-11-14 by Claude Opus 5.5）。
// 施工单 ai-docs/20261113-foundation-1-brep-attributes-workorder.md 第四节：筑基每一刀改了内存或文件的形状，同一个提交改这里的 legacyToCurrent；
// 它永远是「冻住的读法读出来的形状 → 现行内存形状」一步到位，不串中间版本。冻住的读法 = src/format/legacy/（c9c134c3 那一刻的读文件代码，只读）。
// 刀 0 两边形状一样，原样交出去；刀 2a（2026-11-14，Claude Opus 5.5）起硬表面快照的边层 / 面层换成列（format/brep-layer-names.ts，和 brep-codec 读老写法同一份对照）。
// 注意类型检查守不住可选字段：老形状多出来的可选栏照样能赋给现行形状（刀 2a 就是这样漏过一次），所以每一刀改了形状都要在这里明着换，测试里拿老样本过一遍。
// 谁调：测试和探针读冻结样本、手造的老形状都从 readLegacyCatsup 进来。app 不调（守卫 test/format-legacy-guard.test.ts）：
//   筑基收口时文件格式升大版本、配一个人自己点的转换（家规硬规则 #9：要转换就弹框说明白），那时由那个对话框来调。
import { readCatsup as readFrozen } from "./legacy/read.ts";
import type { CatsupDocument as LegacyCatsupDocument } from "./legacy/document.ts";
import type { CatsupDocument, DefinitionDoc } from "./document.ts";
import type { BrepSnapshot } from "../kernel/kernel.ts";
import { layersToColumns } from "./brep-layer-names.ts";

type LegacyBrep = LegacyCatsupDocument["definitions"][number]["brep"];
/** 老快照 → 现行快照：边层 / 面层两栏换成列，别的原样。 */
function brepToCurrent(b: LegacyBrep): BrepSnapshot {
  const { edgeLayers, faceLayers, ...rest } = b;
  const columns = layersToColumns({ edgeLayers, faceLayers }, b.edges.length, b.faces.length);
  return { ...rest, ...(columns.length ? { columns } : {}) };
}

export type { LegacyCatsupDocument };

/** 冻住的读法读出来的一份文档 → 现行内存形状。 */
export function legacyToCurrent(d: LegacyCatsupDocument): CatsupDocument {
  const definitions: DefinitionDoc[] = d.definitions.map((def) => ({ ...def, brep: brepToCurrent(def.brep), groups: def.groups.map((g) => ({ ...g, brep: brepToCurrent(g.brep) })) }));
  return { ...d, definitions, root: definitions[d.rootIndex] };   // root = definitions[rootIndex]（同一个对象）
}

/** 用冻住的读法读一份旧文件，换成现行内存形状。 */
export const readLegacyCatsup = (bytes: Uint8Array): CatsupDocument => legacyToCurrent(readFrozen(bytes));
