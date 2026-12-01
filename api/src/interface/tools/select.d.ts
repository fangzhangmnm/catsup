import type { PickHit } from "../../systems/pick/index.ts";
import type { KeyHint, Tool, ToolCtx, ToolGesture, ToolKeys, PointerSample } from "./tool.ts";
/** 点那一格后面插上双击（双击按图元分：点 / 边 / 面各一样）。 */
export declare const withDouble: (does: string, el?: readonly KeyHint[]) => KeyHint[];
export declare const SELECT_KEYS: ToolKeys;
export declare const SELECT_TOOL: Tool;
/** 预选的共用规矩（「选」和对图元做事的那几把工具的 hover 都问这一处）：光标下拾取到的、没锁选择的那一样；没有 = null。
 *  2026-11-30 Claude Opus 5.5（user 11-30「鼠标移动到东西上面应该高亮」：原来只有「选」亮，移动 / 旋转 / 缩放 / 推拉 / 插入 / 删除悬停什么都不亮）。 */
export declare function preselectHit(ctx: ToolCtx, at: PointerSample): PickHit | null;
/** 会选的工具按下的那一刻先问（立场表 selectsFirst，键鼠「先选、再快捷键、再拖」）：该交给「选」= 交回「选」的这一下（标 selecting，底座不按手柄那一套解释点一下）；
 *  「选」起不了 = null；不归「选」= undefined（工具照自己的做）。notGrabbable = 按下处没有这把工具抓得到的东西。 */
export declare function selectFirstGesture(ctx: ToolCtx, at: PointerSample, notGrabbable: boolean): ToolGesture | null | undefined;
