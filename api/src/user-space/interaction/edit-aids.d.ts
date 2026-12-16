import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { UxTier, UxTierGroup, UxWord } from "../../look/ux/words.ts";
import type { Workbench } from "../workbench/index.ts";
import { type EditMode, type GridCoplanar } from "../workbench/keys.ts";
/** 族。前五族是词表里的词；后两族不经词表，是渲染引擎一帧输入上的两格（网格和三色轴、内容自己的线）。 */
export type EditAidFamily = "edit_overlay" | "element_selection" | "part_selection" | "outside" | "interaction_marks" | "grid_and_axes" | "look_lines";
/** 这一刻几个开关的样子。 */
export interface EditAidSwitches {
    readonly mode: EditMode;
    readonly overlays: boolean;
    readonly xray: boolean;
    /** 把手、点线面照哪一档画；网格和坐标轴与面一样深时谁在前。不给 = auto、面在前。 */
    readonly gizmo_tier?: UxTier | "auto";
    readonly element_tier?: UxTier | "auto";
    readonly grid_coplanar?: GridCoplanar;
}
/** 合成的结果。同一组开关交回同一个对象。 */
export interface EditAids {
    /** 这个词这一刻画不画。 */
    readonly draws: (word: UxWord) => boolean;
    /** 网格和三色轴画不画。 */
    readonly grid: boolean;
    /** 网格和三色轴与面一样深时画在面前面。 */
    readonly grid_in_front: boolean;
    /** 这个词跟哪一组换档（null = 不分档）；每一组照哪一档画。 */
    readonly tier_group: (word: UxWord) => UxTierGroup | null;
    readonly tiers: Readonly<Record<UxTierGroup, UxTier | "auto">>;
    /** 哪些词的线被挡住的那一段也画（怎么淡归画风的函数）。 */
    readonly reveals_occluded: readonly UxWord[];
    /** 内容自己的线被挡住的那一段画不画。 */
    readonly occluded_look_lines: boolean;
    /** 被挡住的拾不拾得到。 */
    readonly picks_occluded: boolean;
}
/** 几个开关 → 编辑辅助。 */
export declare function editAids(s: EditAidSwitches): EditAids;
/** 工作台这一刻的编辑辅助（按编辑器场景）。叠加层、X 光两格只在这里读成「管什么」；别处读它们只为了拨开关、显示开没开（view-settings.ts）。 */
export declare const readEditAids: (wb: Workbench, scene: Guid) => EditAids;
