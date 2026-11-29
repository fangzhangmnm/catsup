/** 按范围读的来源。 */
export interface ByteSource {
    /** 一共多少字节。 */
    readonly size: number;
    /** 给回 [offset, offset + length) 这一段：一份新的、正好这么长。越界 = 拒。 */
    read(offset: number, length: number): Promise<Uint8Array>;
}
/** 一段一段写的去处。 */
export interface ByteSink {
    /** 写一段（调的人写完之前不改这一段）。写不进去 = 抛。 */
    write(chunk: Uint8Array): Promise<void>;
}
/** 手上整份字节当来源。reads = 读过的每一段 [offset, length]，照先后。 */
export declare function memorySource(bytes: Uint8Array): ByteSource & {
    readonly reads: readonly (readonly [number, number])[];
};
/** 一个 Blob（浏览器里选的文件、Node 的 Blob）当来源：每次读切一片。 */
export declare function blobSource(blob: Blob): ByteSource;
/** 写进内存。bytes() = 到现在写的全部拼起来；writes = 每次写了多长。 */
export declare function memorySink(): ByteSink & {
    bytes(): Uint8Array;
    readonly writes: readonly number[];
};
