// from-legacy.ts —— 旧文件 → 现行内存形状（筑基第一步刀 0；created 2026-11-14 by Claude Opus 5.5）。
// 施工单 ai-docs/20261113-foundation-1-brep-attributes-workorder.md 第四节：筑基每一刀改了内存或文件的形状，同一个提交改这里的 legacyToCurrent；
// 它永远是「冻住的读法读出来的形状 → 现行内存形状」一步到位，不串中间版本。冻住的读法 = src/format/legacy/（c9c134c3 那一刻的读文件代码，只读）。
// 现在（刀 0）两边形状一样，legacyToCurrent 原样交出去；靠类型检查守着：现行的形状一变，这里就编译不过，逼着把转换写出来。
// 谁调：测试和探针读冻结样本、手造的老形状都从 readLegacyCatsup 进来。app 不调（守卫 test/format-legacy-guard.test.ts）：
//   筑基收口时文件格式升大版本、配一个人自己点的转换（家规硬规则 #9：要转换就弹框说明白），那时由那个对话框来调。
import { readCatsup as readFrozen } from "./legacy/read.ts";
import type { CatsupDocument as LegacyCatsupDocument } from "./legacy/document.ts";
import type { CatsupDocument } from "./document.ts";

export type { LegacyCatsupDocument };

/** 冻住的读法读出来的一份文档 → 现行内存形状。 */
export function legacyToCurrent(d: LegacyCatsupDocument): CatsupDocument {
  return d;
}

/** 用冻住的读法读一份旧文件，换成现行内存形状。 */
export const readLegacyCatsup = (bytes: Uint8Array): CatsupDocument => legacyToCurrent(readFrozen(bytes));
