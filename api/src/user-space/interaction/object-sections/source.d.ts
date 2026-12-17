import type { AssetReader, Guid } from "../../../document-model/asset-workpiece/index.ts";
import type { ApiCall } from "../../../systems/api/index.ts";
import type { DepReads } from "../../../document-model/dependency/index.ts";
import type { OptionValue } from "../../../controller/tool-options.ts";
import type { LastStepEdit, YesNoQuestion } from "../../tools/tool.ts";
import type { InteractionSection } from "../ui-interface.ts";
/** 这一刻盯着的那一个：path = 从根下来的部件 GUID（[] = 根）；owner、part = 它是谁的哪一项部件（根 = null）；asset = 它摆的定义；layer = 指针是「现在在的这一层」。 */
export interface ObjectSubject {
    readonly path: readonly string[];
    readonly asset: Guid;
    readonly owner: Guid | null;
    readonly part: string | null;
    readonly layer: boolean;
}
/** 一家节的来源拿到的：读的入口、跑一步、说话。 */
export interface ObjectSectionDeps {
    readonly doc: {
        readonly reader: AssetReader;
        readonly dependency: DepReads;
    };
    readonly scene: Guid;
    /** 跑一串调用 = 一步；交回跑没跑（被拒 = false）。done = 做成了说的那一句。 */
    step(calls: readonly ApiCall[], label: string, o?: {
        readonly done?: string;
    }): boolean;
    /** 开一扇弹窗：先填参数、画面跟着变（../dialog.ts）。 */
    openDialog(edit: LastStepEdit): void;
    /** 做之前问一句 yes / no；答应了 = 叫 run。一格正拖着时不弹：只说一句，松手那一下再问。 */
    ask(q: YesNoQuestion, run: () => void): void;
    say(text: string): void;
    refuse(text: string): void;
    /** 要一个新的 GUID；不给 = crypto.randomUUID。 */
    newGuid?(): Guid;
}
export interface ObjectSectionSource {
    /** 这一家的节出在哪一页（OBJECT_PAGES 里的 id）。 */
    readonly page: string;
    /** 对着盯着的那一个，这一刻交哪几节（照先后）。 */
    sections(s: ObjectSubject): readonly InteractionSection[];
    /** 改了一格。这一格不是这一家的 = false。 */
    set(s: ObjectSubject, key: string, value: OptionValue): boolean;
    /** 点了一个钮。这个钮不是这一家的 = false。 */
    act(s: ObjectSubject, id: string): boolean;
}
export type ObjectSectionSourceOf = (d: ObjectSectionDeps) => ObjectSectionSource;
