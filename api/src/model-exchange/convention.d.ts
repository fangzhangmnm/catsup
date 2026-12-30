import { type ExchangeScene } from "./scene.ts";
export type Axis = "+x" | "-x" | "+y" | "-y" | "+z" | "-z";
export declare const AXES: readonly Axis[];
export interface Convention {
    /** 哪根轴朝上。 */
    readonly up: Axis;
    /** 模型的正面朝哪根轴（人站着，脸朝的那一边）。不许和 up 同一根。 */
    readonly front: Axis;
    readonly hand: "right" | "left";
    /** 坐标里的 1 = 几米。 */
    readonly metersPerUnit: number;
    /** V 从图的上边往下数，还是从下边往上数。 */
    readonly v: "down" | "up";
}
/** 枢纽自己的约定，和三维的一样：右手、+Z 朝上、正面朝 −Y、米、V 往下。 */
export declare const HUB: Convention;
export declare function conventionProblem(c: Convention): string | null;
/** 从一个约定换到另一个。同一个物体、同一个朝向，只是坐标的写法变了；左右手不同时面的走法倒过来，外面仍是外面。 */
export declare function convertScene(scene: ExchangeScene, from: Convention, to: Convention): ExchangeScene;
