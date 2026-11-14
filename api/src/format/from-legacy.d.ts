import type { CatsupDocument as LegacyCatsupDocument } from "./legacy/document.ts";
import type { CatsupDocument } from "./document.ts";
export type { LegacyCatsupDocument };
/** 冻住的读法读出来的一份文档 → 现行内存形状。 */
export declare function legacyToCurrent(d: LegacyCatsupDocument): CatsupDocument;
/** 用冻住的读法读一份旧文件，换成现行内存形状。 */
export declare const readLegacyCatsup: (bytes: Uint8Array) => CatsupDocument;
