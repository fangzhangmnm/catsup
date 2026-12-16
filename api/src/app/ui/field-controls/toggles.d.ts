import type { FieldControl } from "./contract.ts";
/** 一颗钮：字 = 选项名、亮 = 开（以前「标签 + 开 / 关钮」两格；user 10-30「空间利用率有问题」）。 */
export declare const toggle: FieldControl<"bool">;
/** 勾选框：一个小方块，勾着 = 实心带勾。名字由容器写在旁边。 */
export declare const checkbox: FieldControl<"bool">;
/** 图标开关：声明带图标的开关在字段条上的样子（拾取 点 / 边 / 面，user 10-28 夜「最好换成icon」）；名字进提示。 */
export declare const iconToggle: FieldControl<"bool">;
