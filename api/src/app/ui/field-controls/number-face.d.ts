import type { NumberOption } from "../../../controller/tool-options.ts";
/** 往上 / 往下一格。 */
export declare const nudged: (d: NumberOption, num: number, dir: 1 | -1) => number;
/** 读数（取整过的前面带「~」，照 SketchUp；2026-12-02 user「无理数就用~，不要一堆小数点」）。 */
export declare const readout: (d: NumberOption, num: number) => string;
export interface NumberFace {
    readonly el: HTMLElement; /** 照现在的声明和值重写钮面（正在打字 = 框不动，定了之后钮面是新的）。 */
    render(): void;
}
/** 读数那颗钮：钮面 = 读数；点了 = 就地打字（回车 / 点别处 = 定；Esc = 不改），什么单位都接，看不懂 = 提示一句、留着让人改。 */
export declare function numberFace(o: {
    def(): NumberOption;
    value(): number;
    commit(v: number): void;
}): NumberFace;
/** 归零钮（2026-12-03 user「马后炮除了+-之外还有一个一键归零按钮」）：容器要了、0 在这一格的范围里才在 box 里。 */
export declare function zeroButton(box: HTMLElement, commit: (v: number) => void): {
    set(d: NumberOption, num: number, wanted: boolean): void;
};
/** 标签 + 一格控件的壳（.strip-field）。 */
export declare function labeledField(tag: "span" | "label", cls?: string): {
    readonly wrap: HTMLElement;
    readonly label: HTMLElement;
};
