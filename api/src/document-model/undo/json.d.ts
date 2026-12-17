import type { WorkpieceComponent, Workpiece, WritePass } from "./core.ts";
export type Json = null | boolean | number | string | readonly Json[] | {
    readonly [k: string]: Json;
};
type Val = Json | undefined;
type MDict = Record<string, Json>;
type MList = Json[];
/** 目标的名字：字典里 = 键（字符串）；带身份的清单里 = 那一项的身份的值。 */
export type JsonId = string | number;
/** 地址里的一步：字典的键；或者清单里「by 这个字段等于 is」的那一项。没有「第几项」。 */
export type JsonStep = string | {
    readonly by: string;
    readonly is: JsonId;
};
export type JsonPath = readonly JsonStep[];
export interface JsonTouched {
    /** 从这个名字的值的根起的一条路。 */
    readonly at: JsonPath;
    /** null = 写的就是 at 这一处（at 是空的 = 整份值）。
     *  不是 null = at 是容器，写的是它的这些孩子（去过重）里 sub 这一处；by = 清单的身份字段，字典 = null。 */
    readonly children: {
        readonly by: string | null;
        readonly ids: readonly JsonId[];
        readonly sub: JsonPath;
    } | null;
}
export interface JsonChange {
    readonly key: string;
    readonly touched: readonly JsonTouched[];
}
export interface JsonChanges {
    readonly changed: readonly JsonChange[];
}
/** 一本账（大刀第十六刀第 1.2 节）：从开账（或者上一次 take）到现在，哪些名字的哪里被写过。 */
export interface JsonCursor {
    /** 交出来并清账。每个名字一串 JsonTouched（整个加、拿掉、换 = at 空的那一条）。没写过 = null。
     *  可以多报（写了又倒回去的也在），不许漏：放、插、删、回到记号、落定时倒回没变的名字、撤销、重做都记到；load 记一笔整个加（第十七刀）。 */
    take(): ReadonlyMap<string, readonly JsonTouched[]> | null;
    /** 不再记；之后 take 一律交 null（之前记下没交的也不交；三本账一样，第二十四刀第 0 节）。 */
    close(): void;
}
/** 写之前交给核心的 where（第八刀第 2 节）：这一条指令的地址。at 从大字典起（空 = ids 就是名字；不空 = 第一步是名字），是查过样子的那一份；
 *  by / sub 同指令；ids 同指令（insert 给空数组：那一步是「这张清单里的某一项」，身份用不上）。一条指令一个。 */
export interface JsonWriteSite {
    readonly at: JsonPath;
    readonly by: string | undefined;
    readonly ids: readonly JsonId[];
    readonly sub: JsonPath;
}
/** 两份一样不一样：同一个对象，或者逐样比都一样（键的先后也算）。 */
export declare function sameJson(a: Val, b: Val): boolean;
/** 查是不是 JSON，交回深冻住的一份新的：原来那份不动、不冻（调的人之后改它不影响这一份）。不是 = 抛。
 *  手势记命令的参数用（大刀第三刀第 3 节「进门」）；要留一份不变的读出来的值也用它。它冻过的值原样交回，不再抄。 */
export declare function copyJson(v: unknown, where: string): Json;
/** 命令参数里可以夹的数的数组有哪几种：8、16、32 位的整数各有符号、无符号两种，像素用的 Uint8ClampedArray，32、64 位的小数（绘制返工工单第 22 刀，2026-12-17；user 12-17 批）。
 *  没有 64 位整数的两种（BigInt64Array、BigUint64Array）：里面的不是普通的数。API 照这一份；元婴的命令文件只许 import 类型，自己另写了一遍，测试对着两份查。 */
export declare const NUMBERS_KINDS: readonly [Float64ArrayConstructor, Float32ArrayConstructor, Int8ArrayConstructor, Uint8ArrayConstructor, Uint8ClampedArrayConstructor, Int16ArrayConstructor, Uint16ArrayConstructor, Int32ArrayConstructor, Uint32ArrayConstructor];
/** 数的数组（NUMBERS_KINDS 里的一种）。 */
export type Numbers = InstanceType<(typeof NUMBERS_KINDS)[number]>;
/** 「a Float64Array, …, or Uint32Array」：不是名单里的 = 报错时说的。 */
export declare const NUMBERS_SAY: string;
/** 命令的参数 = JSON，再加上任何一层可以是数的数组。组件里面照旧只放 JSON。 */
export type Arg = null | boolean | number | string | Numbers | readonly Arg[] | {
    readonly [k: string]: Arg;
};
/** 是不是名单里的数的数组（64 位整数的两种、DataView 都不算）。 */
export declare function isNumbers(v: unknown): v is Numbers;
/** 手势记命令参数用：JSON 的部分同 copyJson（查、深冻）；数的数组抄一份同类型的（冻不住，不冻）。命令要拿它当存储就再抄一份。 */
export declare function copyArgs(v: unknown, where: string): Arg;
/** 两份参数一不一样：JSON 同 sameJson；数的数组要类型、长度、每个数都相等。 */
export declare function sameArgs(a: Arg | undefined, b: Arg | undefined): boolean;
/** 第十六刀测试第 1 条：到现在一共给几张清单整张编过身份表（全局，只增）。 */
export declare function jsonIdentityBuilds(): number;
/** 一行账。t：0 = 大字典里的一个名字；1 = 一个字典里的一个键（op：换 / 加 / 删；同一格的换在一本账里只记第一次，加和删每一下都记。
 *  pos：加 = 放在哪一位（LAST = 加在最后），删 = 它删之前在 Object.keys 里排第几（照着「加在最后」倒回来的删 = LAST）；换不用）；
 *  2 = 带身份的清单里换掉的一项（pos = 当时的位置）；3 = 清单里插（ins）或者删的几项（pos = 升序；插 = 插完之后的位置，删 = 删之前的位置）。
 *  old = 写之前的值（undefined = 没有）。账里不带一个字典全部的键：删一个键只多一个位置。 */
type Entry = {
    readonly t: 0;
    readonly name: string;
    readonly old: Val;
} | {
    readonly t: 1;
    readonly name: string;
    readonly node: MDict;
    readonly key: string;
    readonly old: Val;
    readonly op: KeyOp;
    readonly pos: number;
} | {
    readonly t: 2;
    readonly name: string;
    readonly node: MList;
    readonly by: string;
    readonly id: JsonId;
    readonly pos: number;
    readonly old: Json;
} | {
    readonly t: 3;
    readonly name: string;
    readonly node: MList;
    readonly by: string;
    readonly pos: readonly number[];
    readonly items: readonly Json[];
    readonly ins: boolean;
};
/** 字典里一个键的三种写；LAST = 「最后那一位」（加在最后；把它倒回去的删）。 */
type KeyOp = 0 | 1 | 2;
interface Rec {
    readonly log: readonly Entry[];
    readonly dirty: ReadonlyMap<string, ReadonlySet<object>>;
    readonly touched: ReadonlyMap<string, readonly JsonTouched[]>;
}
export declare class JsonStore implements WorkpieceComponent<Rec> {
    readonly name: string;
    private readonly _wp;
    private readonly _cur;
    /** 这一步的几段：第 i 段 = 第 i 个记号到第 i + 1 个之间（第 0 段从这一步开头起）。 */
    private _segs;
    /** 上一次发布到现在。 */
    private _pub;
    /** 写过哪几处：这一步开头到现在；上一次发布到现在。 */
    private _tStep;
    private _tPub;
    /** 开着的账（第十六刀第 1.2 节）。 */
    private readonly _cursors;
    /** devChecks 开着才有：壳、壳上面是谁、拿出这个组件的那几块。 */
    private readonly _dev;
    /** 一次倒着放里，键的先后先不排：字典 → 它的键应该是什么先后（第一次碰到时取一次 Object.keys，之后只动这一串）。不在倒着放 = null。 */
    private _order;
    /** devChecks：见文件头。 */
    constructor(wp: Workpiece, name: string, opts?: {
        devChecks?: boolean;
    });
    private _makeDev;
    /** 一个真的对象的壳（一个对象一个），顺手记下它上面是谁（null = 一个名字的整份）。 */
    private _shell;
    /** 出口：开着 devChecks 包一层壳，原始值直接交。 */
    private _out;
    /** 五种原始的写里：left 离开树、came 回到树上（只在 devChecks 开着时记）。 */
    private _moved;
    get(key: string): Json | undefined;
    has(key: string): boolean;
    keys(): IterableIterator<string>;
    /** 照地址找。走不通（键不在、不是字典、不是带身份的清单、没有那一项）= undefined，不抛。空的路 = 抛。 */
    find(path: JsonPath): Json | undefined;
    /** 打开文件时放进去（抄一份）：不是一步，不进历史，不发布；每本开着的账记一笔「整个加」。有一步开着、或者这个名字已经有了 = 抛。 */
    load(key: string, value: Json): void;
    /** 放：at 指着容器；没给 by = 字典（ids 是键），给了 by = 对着 by 的带身份的清单（ids 是身份的值）。
     *  每个目标是容器的一个孩子，动作落在孩子里 sub 指的那一处（sub 空 = 孩子自己）。同一个 id 几次 = 后面的盖前面的。
     *  字典、sub 空：键在 = 原位换，不在 = 加在最后。别的情况那一处的上面都得在。 */
    put(pass: WritePass, at: JsonPath, ids: readonly JsonId[], values: readonly Json[], opts?: {
        readonly by?: string;
        readonly sub?: JsonPath;
    }): void;
    /** 插：容器得是对着 by 的带身份的清单（at = [] 不行）。新的身份之间、和已有的都不许重（重了 = 抛）。
     *  before 给了 = 得是已有的一项，新的几项照先后连着插在它前面；没给 = 加在最后。 */
    insert(pass: WritePass, at: JsonPath, items: readonly Json[], opts: {
        readonly by: string;
        readonly before?: JsonId;
    }): void;
    /** 删：sub 空 = 拿掉这些孩子；不空 = 拿掉每个孩子里 sub 指的那一处。每个都得在。同一个 id 两次 = 抛。 */
    delete(pass: WritePass, at: JsonPath, ids: readonly JsonId[], opts?: {
        readonly by?: string;
        readonly sub?: JsonPath;
    }): void;
    /** 查过地址的样子之后、动手之前：交核心通行证和 where（这一条指令的地址，一条指令一个对象）。 */
    private _before;
    private _seg;
    /** 第十六刀第 1.2 节：「上一次发布以来写过哪里」和每本开着的账一起记一笔（往 _tPub 记的每一处都走这里：放、插、删、倒着放、对调）。 */
    private _noteT;
    /** 第十六刀第 1.2 节：开一本「写过哪里」的账。没有账开着 = 一点不多花。 */
    openCursor(): JsonCursor;
    private _shape;
    /** 找容器。at = [] = 那本大字典（null）；不然交回一路上的节点（从根到容器）、容器、它守着的身份、清单的身份 → 位置。 */
    private _container;
    /** 被写过的地方的路上的节点记进账（只用来比的时候少走）。 */
    private _marks;
    /** 大字典里换一个名字（undefined = 拿掉）。交回换下来的。 */
    private _big;
    /** 字典里换一个键（undefined = 拿掉；不在 = 加）。at：加 = 放在哪一位（LAST = 最后）；删 = 它现在排第几（叫的人给，这里不扫；
     *  照着「加在最后」倒回来的删给 LAST）。交回换下来的。 */
    private _key;
    /** 带身份的清单里换掉 pos 那一项（身份不变）。交回换下来的。 */
    private _item;
    /** 清单里把这几项放到 pos（升序，放完之后的位置）。 */
    private _ins;
    /** 清单里拿掉 pos（升序）那几项。交回拿掉的。 */
    private _del;
    /** 一次倒着放（回到记号、落定时倒回没变的名字、撤销、重做）：中间键的先后先不排，做完（抛了也做）每个记了清单的字典排一次——
     *  和现在的 Object.keys 从头比，从第一处不一样的位置起连值拿下来、照清单放回去；没有不一样 = 不动。 */
    private _play;
    /** 把一行账倒回去（记进 books）；交回反过来的那一行（对调时造反过来的记录用）。 */
    /** 把一行倒回去。want = 要不要交回反过来的那一行（只有对调要；回到记号、落定倒回没变的名字不要，不造）。 */
    private _undo;
    /** 几本账里真变了的名字（排好）和没变的名字。 */
    private _named;
    /** 把几段（照先后）里这些名字的写倒着放回去；倒着放的写记进发布的那本。 */
    private _rewindNames;
    markRefusal(): string | null;
    mark(): void;
    rewindTo(k: number): void;
    seal(): {
        readonly rec: Rec;
    } | null;
    swap(rec: Rec): Rec;
    bytes(rec: Rec): number;
    dispose(_rec: Rec): void;
    changes(since: "step" | "publish" | "mark"): JsonChanges | null;
}
export {};
