import type { Modifier, ModifierParamValues } from "./modifier.ts";
import type { ModifierSlot } from "./property.ts";
/** 清单里的一格这一刻怎么办：run = 算；off = 人关着的；别的 = 带着、不算、说一句（why 是代号，said 是给开发的人看的一句英文）。 */
export type ModifierStanding = {
    readonly kind: "run";
    readonly modifier: Modifier;
    readonly params: ModifierParamValues;
} | {
    readonly kind: "off";
} | {
    readonly kind: "skipped";
    readonly why: "unreadable" | "typeNotKnown" | "versionNotRead" | "scopeNotThisProgram" | "geometryTypeNotEaten" | "paramsNotRight";
    readonly said: string;
};
export declare class ModifierRegistry {
    #private;
    constructor(modifiers: readonly Modifier[]);
    /** 有哪几种，照名字排。 */
    types(): readonly string[];
    get(type: string): Modifier | undefined;
    /** 一份参数对这一种修改器对不对：对 = null，不对 = 一句话。没有这一种 = 抛。 */
    paramsProblem(type: string, params: unknown): string | null;
    /** 清单里的一格，在一样几何类型是 geometryType 的东西上，这一刻怎么办。 */
    standing(slot: ModifierSlot, geometryType: string | null): ModifierStanding;
}
