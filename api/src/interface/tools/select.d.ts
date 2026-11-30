import type { Tool, ToolCtx, ToolGesture, PointerSample } from "./tool.ts";
export declare const SELECT_TOOL: Tool;
/** 会选的工具按下的那一刻先问（立场表 selectsFirst，键鼠「先选、再快捷键、再拖」）：该交给「选」= 交回「选」的这一下（标 selecting，底座不按手柄那一套解释点一下）；
 *  「选」起不了 = null；不归「选」= undefined（工具照自己的做）。notGrabbable = 按下处没有这把工具抓得到的东西。 */
export declare function selectFirstGesture(ctx: ToolCtx, at: PointerSample, notGrabbable: boolean): ToolGesture | null | undefined;
