import type { InputWatch } from "../../user-space/input-abstraction/index.ts";
/** 装到 host 上（一个空的 div，样式 .key-cast）。交回只看的口（递给输入模块的 attachInput 的 watch；输入模块跟着文档重装，每次递同一个）和拆掉的函数。 */
export declare function mountKeyCast(host: HTMLElement): {
    readonly watch: InputWatch;
    dispose(): void;
};
