import { type InteractionUiInterface, type InteractionSection } from "../interaction/ui-interface.ts";
import type { AdapterPart } from "./part.ts";
/** 现在接着的那一份适配器：点、改一格交给谁；现在开着哪一页。 */
interface Current {
    page: string;
    act(id: string): void;
    set(group: string, key: string, value: string | number | boolean): void;
}
/** 画几节时点、改一格交给谁。 */
export type SectionsHost = Pick<Current, "act" | "set">;
/** 把几节平铺着画进 pane（视图设置那扇窗、弹窗共用这一份画法；绘制工单第 20 刀交出去的）。 */
export declare function drawSections(pane: HTMLElement, sections: readonly InteractionSection[], cur: SectionsHost): void;
/** beside = 第一次打开时窗摆在谁的左边（右上角那一列）。 */
export declare function viewSettingsPart(d: {
    readonly ui: InteractionUiInterface;
    readonly beside: HTMLElement;
}): AdapterPart;
export {};
