export interface Phonology {
    /** 笔的轻按：「press」= 碰到就算点选（默认，轻重并成一个）；「hover」= 轻按是悬停、重按才算点选（刀、环切、面……）。 */
    readonly penLight: "press" | "hover";
    /** 笔、手指长按：「rightClick」= 认成右键，这一下余下的都归它（只在选择工具里）；「none」= 不认（别的工具里停住是在瞄准）。 */
    readonly longPress: "rightClick" | "none";
}
/** 默认音系。 */
export declare const DEFAULT_PHONOLOGY: Phonology;
