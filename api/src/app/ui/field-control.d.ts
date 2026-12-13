import type { FieldDef as ParamFieldDef, OptionValue as ParamValue } from "../../controller/tool-options.ts";
/** 这一片里有字段正在打字（宿主重画前问一下：重画会把输入框换掉、打到一半的字就没了）。 */
export declare const fieldEditing: (root: HTMLElement) => boolean;
/** 返回一个 `<label class="strip-field">`：标签 + 控件；值变了调 onChange（受控：宿主改完值重画）。
 *  opts.zero = 数值那格在 + 后面多一颗「0」= 一键归零（马后炮用；2026-12-03 user「马后炮除了+-之外还有一个一键归零按钮」）；0 不在这一格的范围里 = 不出。
 *  opts.pickColor = 颜色那格的色块被点了（绘制工单第 24 刀，2026-12-12）：这一格自己不改值，宿主去开取色面板、让它指着这一格；没给 = 色块点不动。 */
export declare function fieldControl(def: ParamFieldDef, value: ParamValue, onChange: (v: ParamValue) => void, opts?: {
    readonly zero?: boolean;
    readonly pickColor?: () => void;
}): HTMLElement;
