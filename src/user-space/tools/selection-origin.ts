// src/user-space/tools/selection-origin.ts —— 选区是谁定的：决定有选区时出不出把手、跟着选区的小页。
// created 2026-12-03 by Claude Opus 5.5（user 11-30 手势基座讨论第三轮：「我建议是不管笔还是鼠标，直接拖没有gizmos，如果是工具内选择手势，或者先选好再进工具，就有」；
//   12-03：「如果你是直接拖的是否应该不显示gizmos，只有点的和一开始进去才显示？……这是一个抽象级别的货，不要ad hoc的做」）。
// 规矩：选区是这把工具直接拖出来的（工具自己的手势落定、不是从把手起手的，含键盘起手）= 安静：不出把手、不出小页，直到选区再变一次。
//   人选的（默认选择行为落定、选择的命令、撤销、换了一层……任何让选区变了的）、进工具时已有的 = 照常出。
// 这个模块只记「哪一份选区是直接拖出来的」（选区的指纹），不认识工具、把手、文档；指纹怎么算、什么时候告诉它归底座（base.ts）。
export interface SelectionOrigin {
  /** 工具自己的手势（不是从把手起手的）落定了：落定后的选区 = 直接拖出来的。 */
  madeByDrag(selection: string): void;
  /** 人选了 / 换了工具：照常出。 */
  reset(): void;
  /** 这一份选区要不要安静（不出把手、小页）。选区已经变了 = 不安静，并且忘掉。 */
  quiet(selection: string): boolean;
}
export function openSelectionOrigin(): SelectionOrigin {
  let made: string | null = null;
  return {
    madeByDrag(s) { made = s; },
    reset() { made = null; },
    quiet(s) { if (made === null) return false; if (made !== s) { made = null; return false; } return true; },
  };
}
