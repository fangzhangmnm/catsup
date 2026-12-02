import type { PickHit } from "../../systems/pick/index.ts";
import type { PointerSample, ToolCtx } from "./tool.ts";
/** 光标下拾取到的、没锁选择的那一样；没有 = null。 */
export declare function preselectHit(ctx: ToolCtx, at: PointerSample): PickHit | null;
