export interface Phonology {
    /** 笔的轻按：「press」= 碰到就算点选（默认，轻重并成一个）；「hover」= 轻按是悬停、重按才算点选（刀、环切、面……）。 */
    readonly penLight: "press" | "hover";
}
/** 默认音系。 */
export declare const DEFAULT_PHONOLOGY: Phonology;
