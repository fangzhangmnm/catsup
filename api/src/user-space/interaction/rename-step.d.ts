import type { ApiCall } from "../../systems/api/index.ts";
/** now = 现在起的名字（没起 = null）；calls = 改成这个名字要跑什么。 */
export declare function renameStep(to: string, now: string | null, calls: (name: string) => readonly ApiCall[], d: {
    step(calls: readonly ApiCall[], label: string, o?: {
        readonly done?: string;
    }): boolean;
    refuse(text: string): void;
}): void;
