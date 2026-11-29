import type { Json } from "../document-model/undo/index.ts";
import { DerivedData } from "./base.ts";
type Any = DerivedData<any, any>;
/** photos() 的一行：哪一样拍的时候抛了 = error 记下、两张照片给 undefined。 */
export interface DerivedDataPhoto {
    readonly name: string;
    readonly snapshot: Json | undefined;
    readonly scratch: Json | undefined;
    readonly error: unknown | null;
}
export declare class DerivedDataSubscribers {
    #private;
    /** 登记一样派生数据（它建的时候自己叫）。不是 DerivedData = 抛；名字重了 = 抛。交回拿掉这一行的函数：只拿掉自己登记的那一行，叫第二次 = 什么都不做。 */
    add(derived: Any): () => void;
    /** 有哪几样、坏没坏过（照名字排）。 */
    list(): readonly {
        readonly name: string;
        readonly fault: {
            readonly error: unknown;
        } | null;
    }[];
    /** 照名字的先后，每一样拍两张。哪一样抛了，error 记下（抛的是 null / undefined 也换成一个说明的错）、两张照片给 undefined，接着拍下一样。 */
    photos(): readonly DerivedDataPhoto[];
    /** 坏了、全部重来：照名字的先后叫每一样 rebuild()（留着的全部扔掉）；哪一样抛了，记下它的错、接着做下一样。交回每一样的结果（error = null 是成了）。 */
    rebuildAll(): readonly {
        readonly name: string;
        readonly error: unknown | null;
    }[];
}
export {};
