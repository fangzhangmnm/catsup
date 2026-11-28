/** 表的读法里要的这几样（照结构写，不 import）。 */
type Rows<I> = {
    hidden(id: I): boolean;
    missing(id: I): boolean;
    layer(id: I): string | null;
    parent(id: I): I | null;
};
/** 一行为什么不画：藏着（一路传下来）、或者从它往上到根有一行的层眼睛关着 = "hidden"；找不到 = "missing"；画 = null。
 *  眼睛往上一路都看（第五十三刀：以前的走法在层关着的那一行就不往下走，孩子自己换了层也一样不画——照旧）。 */
export declare function whyNotDrawn<I>(t: Rows<I>, id: I, eyeOpen: (layer: string) => boolean): "hidden" | "missing" | null;
/** 一行画不画。t = 实例化物体的表（document.instances(root)）；eyeOpen = 这一层的眼睛开着吗（和显示同一个）。 */
export declare function drawn<I>(t: Rows<I>, id: I, eyeOpen: (layer: string) => boolean): boolean;
export {};
