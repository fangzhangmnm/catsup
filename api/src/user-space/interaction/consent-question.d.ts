import type { ApiCall } from "../../systems/api/index.ts";
import type { LastStepEdit, YesNoQuestion } from "../tools/tool.ts";
/** 命令说的话里有没有可以问人的；没有 = null。 */
export declare function consentQuestion(title: string, comments: readonly {
    readonly code: string;
}[]): YesNoQuestion | null;
/** 人答应了：同一串调用，带上「照做」的参数。 */
export declare const consented: (calls: readonly ApiCall[]) => readonly ApiCall[];
/** 人答应了的那一步的马后炮：之后改参数不再问同一句。 */
export declare const consentedEdit: (e: LastStepEdit) => LastStepEdit;
