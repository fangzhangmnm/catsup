import type { AssetTypeSpec } from "../asset-workpiece/index.ts";
import type { Registration } from "./index.ts";
export declare const STANDARD_REGISTRATIONS: readonly Registration[];
export declare const STANDARD_TYPES: Readonly<Record<string, AssetTypeSpec>>;
/** 新的线自带的「不算改过的地方」（大刀第三十五刀）：选区——不换戳、进撤销、进文件、抄的时候照带。（现在在哪一层 2026-12-01 搬到工作台的视图里，不在工件里了；上岸表第 125 件。）
 *  写入的门不让时放不放行不看这张清单：那是装门的那一层随门交的另一张（上岸表第 116 件，user 2026-11-30：「对，算成两件」）。
 *  definitions：点、边、面三张表各一列 select（bool，宽 1；0 = 没选、1 = 选了；第一次选的时候才加，没有这一列 = 都没选）。
 *  definitions：Active Selection 的三列 active.point / active.edge / active.face（上岸表第 126 件，2026-12-02）：写那一格不换戳。表和那一行在建定义时就建好；定义上没有这张表的，第一次设的时候补建，那一下算改过（加表、加行一律算）。
 *  editor_scenes：整个 view_layer（selected / active）。root 不在里面：换根算改过。
 *  谁开 document 谁把它交给 unstamped（不交 = 这些写都算改过）。 */
export declare const STANDARD_UNSTAMPED: Readonly<{
    definitions: Readonly<{
        columns: readonly string[];
    }>;
    editor_scenes: Readonly<{
        paths: readonly (readonly string[])[];
    }>;
}>;
