import { type ZipCodec } from "../utilities/binary-layout/index.ts";
export declare function looksLikeZip(b: Uint8Array): boolean;
/** 名字 → 要的时候才解开。名字里的反斜杠当斜杠，开头的斜杠去掉。 */
export declare function openArchive(b: Uint8Array, codec: ZipCodec): ReadonlyMap<string, () => Promise<Uint8Array>>;
