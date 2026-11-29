export type Dtype = "F64" | "I64" | "I32" | "U8" | "BOOL";
/** 头里认得的种类（官方库认的全部）。解得开的只有 Dtype 那几种；别的只能按字节拿（rawAt）。 */
export type AnyDtype = Dtype | "I8" | "I16" | "U16" | "U32" | "U64" | "F16" | "BF16" | "F32" | "F8_E4M3" | "F8_E5M2";
export type TensorData = Float64Array | BigInt64Array | Int32Array | Uint8Array;
export interface Tensor {
    readonly dtype: Dtype;
    readonly shape: readonly number[];
    readonly data: TensorData;
}
/** 原样写的数组：raw = 小端的字节（长度 = 元素数 × 每个几字节）。不解释，BOOL 也不查 0 / 1。 */
export interface RawTensor {
    readonly dtype: AnyDtype;
    readonly shape: readonly number[];
    readonly raw: Uint8Array;
}
/** 头里写的一个数组：数据在数据段里的起止（相对数据段开头）。dtype 照文件里写的（官方的种类都认得，契约只用其中几种）。 */
export interface ArrayInfo {
    readonly name: string;
    readonly dtype: AnyDtype;
    readonly shape: readonly number[];
    readonly begin: number;
    readonly end: number;
}
export interface SafeHeader {
    /** 头一共多少字节（8 + JSON 的长度）= 数据段从哪开始。 */
    readonly headerBytes: number;
    readonly arrays: ReadonlyMap<string, ArrayInfo>;
    readonly meta: Readonly<Record<string, string>>;
}
/** 一个数几个字节（官方库认的种类；不认识 = undefined）。 */
export declare const dtypeSize: (d: string) => number | undefined;
export interface WriteOptions {
    /** 排在最前面的数组（照给的先后；不在 tensors 里的跳过）。别的照官方库的排法接在后面。 */
    readonly first?: readonly string[];
    /** 给了名字：first 那几个之后放一个这个名字的 U8 全零数组，把后面的垫到 8 的倍数（用不着就不放）。 */
    readonly padAfterFirst?: string;
    /** 排在最后面的数组（照给的先后；不在 tensors 里的跳过；和 first 重了算 first 的）。 */
    readonly tail?: readonly string[];
}
export declare function writeSafetensors(tensors: ReadonlyMap<string, Tensor | RawTensor>, meta: Readonly<Record<string, string>>, opts?: WriteOptions): Uint8Array;
/** 头一共多少字节：给开头 8 个字节就够。 */
export declare function headerSize(first8: Uint8Array): number;
/** 读头。bytes 至少要有 headerSize 那么长（后面的数据可以没有）；totalSize = 整个文件多长（核数据段正好用完）。 */
export declare function parseHeader(bytes: Uint8Array, totalSize: number): SafeHeader;
/** 取一个数组（拷一份：对齐、不和整个文件共用底层）。bytes 要有到这个数组结尾那么长。 */
export declare function tensorAt(bytes: Uint8Array, h: SafeHeader, name: string): Tensor;
/** 一个数组的字节：不解、不查、不拷（subarray，和 bytes 共用底层；要留着就自己 slice）。bytes 要有到这个数组结尾那么长。 */
export declare function rawAt(bytes: Uint8Array, h: SafeHeader, name: string): Uint8Array;
/** 整个文件读进来：头 + 每个数组。 */
export declare function readSafetensors(bytes: Uint8Array): {
    readonly header: SafeHeader;
    readonly tensors: ReadonlyMap<string, Tensor>;
};
