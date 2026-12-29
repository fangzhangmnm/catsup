import type { FieldDef } from "./tool-options.ts";
import type { ApiCall } from "../systems/api/index.ts";
export interface ModifierFace {
    readonly label: string;
    readonly icon: string;
    /** 参数的名字 → 那一格的声明。 */
    readonly fields: {
        readonly [param: string]: FieldDef;
    };
}
export declare const MODIFIER_FACES: {
    readonly [type: string]: ModifierFace;
};
/** 右键「着色 ›」三档（平滑工单第 5 刀；user 12-14「入口两处、同一个条目」）：每档 = 按角度平滑的角度。 */
export declare const SHADING_CHOICES: readonly [{
    readonly id: "flat";
    readonly label: "平直";
    readonly icon: "shade-flat";
    readonly angle: 0;
}, {
    readonly id: "smooth";
    readonly label: string;
    readonly icon: "shade-smooth";
    readonly angle: 180;
}, {
    readonly id: "byAngle";
    readonly label: "按角度";
    readonly icon: "shade-auto-smooth";
    readonly angle: 30;
}];
/** 细分估计的面数过了这个数，界面先问再做（三维仓的规矩「慢的事先问、不为性能静默不做」）。估计由修改器自己交（modifierOutputRows 的 face 那一格）；命令不看它。 */
export declare const SUBDIVISION_ASK_FACES = 200000;
/** 「加对称」时留哪一半（user 11-14：「开：问一次留哪一半，在要留的那一半上点一下；沿面切开，另一半照它重做」）：马后炮里的那一格。 */
export declare const MIRROR_KEEP: FieldDef;
/** 「加对称」的马后炮里「清掉另一半」那一格（2026-12-09，修改器收尾，试行）：默认开着；关了 = 只切开、不清，存着的另一半留着（镜出来会叠着）。 */
export declare const MIRROR_CLEAR: FieldDef;
/** 「加上一个修改器」这一下交哪几条命令（右键「加对称」、物件设置窗口的「加修改器」都用这一份；2026-12-08）。
 *  mirror（考古 ai-docs/talks/20261207-mirror-cut-weld-archaeology.md 第五节第 1 条）：先把存着的几何沿镜像面切开、清掉不留的那一半（mesh.bisect），再加修改器；两条是一步。
 *  keep = 留哪一半，写进条目的参数（2026-12-09）；clear = false 只切不清（马后炮里「清掉另一半」关掉）。别的种类只有 modifier.add。 */
export declare function addModifierCalls(asset: string, type: string, guid: string, params: {
    readonly [k: string]: string | number | boolean;
} | undefined, keep?: "positive" | "negative", clear?: boolean): ApiCall[];
/** 改一个已经在清单里的修改器（物件设置窗口的一格）交哪几条命令（2026-12-09，修改器收尾，试行）。
 *  mirror 改了轴、改了留哪一半、从关着打开（这之后它算着）= 同一步里沿新的镜像面再切一次、清掉不留的那一半，和「加对称」一样；
 *  存着的几何没有跨着面 = 切开那一条什么都不做（说一句「没有要切的」）。别的 = 只有 modifier.set。
 *  now = 条目现在的参数和开没开；change = 这一下改的。 */
export declare function setModifierCalls(asset: string, type: string, guid: string, now: {
    readonly params: {
        readonly [k: string]: unknown;
    };
    readonly enabled: boolean;
}, change: {
    readonly params?: {
        readonly [k: string]: string | number | boolean;
    };
    readonly enabled?: boolean;
}): ApiCall[];
/** 作用域在界面上的样子（user 12-07：「你需要报告是哪种，也有图标展示」）。 */
export declare const MODIFIER_SCOPE_FACES: {
    readonly [scope: string]: {
        readonly icon: string;
        readonly hint: string;
    };
};
