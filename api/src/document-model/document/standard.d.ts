import type { Registration } from "./index.ts";
export declare const STANDARD_REGISTRATIONS: readonly Registration[];
/** 新的线自带的 asset 类型（上岸表第 116 件，user 2026-11-30：「有哪些 asset 类型」的名单归元婴，不归文件库 对）。只是名字的清单。
 *  每种类型在包里怎么放是文件库的另一张表（src/catsup-file/types.ts）；两张表由 app 壳在建文档时对一遍（src/app/document-file.ts）。 */
export declare const STANDARD_TYPES: readonly string[];
/** 新的线自带的「不算改过的地方」（大刀第三十五刀）：选区和现在在哪一层——不换戳、进撤销、进文件、抄的时候照带。
 *  写入的门不让时放不放行不看这张清单：那是装门的那一层随门交的另一张（上岸表第 116 件，user 2026-11-30：「对，算成两件」）。
 *  definitions：点、边、面三张表各一列 select（bool，宽 1，可以空着；空着 = 没选、1 = 选了；第一次选的时候才加）。
 *  editor_scenes：整个 view_layer（active_path / selected / active）。root 不在里面：换根算改过。
 *  谁开 document 谁把它交给 unstamped（不交 = 这些写都算改过）。 */
export declare const STANDARD_UNSTAMPED: Readonly<{
    definitions: Readonly<{
        columns: readonly string[];
    }>;
    editor_scenes: Readonly<{
        paths: readonly (readonly string[])[];
    }>;
}>;
