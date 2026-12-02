// src/user-space/tools/preselect.ts —— 预选的共用规矩（preselect；名字 user 11-30 定）：各把工具的 hover 都问这一处。
// created 2026-12-02 by Claude Fable 5.2（UX 表第 38 件：从「选」的文件里搬出来，工具不再 import 选的文件）。函数本身 2026-11-30 Claude Opus 5.5 写的
//   （user 11-30「鼠标移动到东西上面应该高亮」）。
import type { PickHit } from "../../systems/pick/index.ts";
import type { PointerSample, ToolCtx } from "./tool.ts";

/** 光标下拾取到的、没锁选择的那一样；没有 = null。 */
export function preselectHit(ctx: ToolCtx, at: PointerSample): PickHit | null {
  const hit = ctx.scene ? ctx.pick(at) : null;
  return hit && !hit.selectLocked ? hit : null;
}
