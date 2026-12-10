import type { ConfigGroupDecl } from "./config.ts";
/** 吸附那一组：锁钮。新文件关着（user 11-30「吸附有不同语义，还会吸grid。我建议默认关吧」）。 */
export declare const SNAP_GROUP = "snap";
export declare const SNAP_LOCK = "lock";
/** 显示那一组：选中色（视图设置）。 */
export declare const DISPLAY_GROUP = "display";
export declare const SELECTION_COLOR = "selection_color";
/** 选中色这一格的声明（看法面板拼字段时用）：下拉，几档 = ACCENTS。 */
export declare const SELECTION_COLOR_DEF: {
    readonly kind: "enum";
    readonly label: "选中色";
    readonly values: {
        hint?: string | undefined;
        id: string;
        label: string;
    }[];
    readonly def: string;
    readonly scope: "device";
};
export declare const CONFIG_GROUPS: readonly ConfigGroupDecl[];
