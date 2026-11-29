// test/node-zip-codec.ts —— 递给 src/utilities/binary-layout 的压缩和解压：node 自带的 zlib（测试用）。created 2026-11-17 by Claude Opus 5.5（Catsup小弟，第 2 集刀 3）
// 施工单第十九节第 4 条：解压不在库里手写，由调用的人递进来；app 用哪个到接整线的那一集定。
// · 压：等级 9（和转换工具一直用的一样），同样的输入给同样的字节。
// · 只解开头：inflateRawPartial = 喂多少解多少（finishFlush = Z_SYNC_FLUSH：数据没完也不报错）；喂多少、读多少由 ZipReader 那一层管、那一层数。
//   第二段乙后一半（edited by Claude Opus 5.5 2026-11-17）：同步的 ZipFile 删了，它用的 inflateRawPrefix 一起删。
// 大刀第零刀（edited 2026-11-21 by Claude Opus 5.5）：从 tools/convert-legacy/ 搬来，转换工具删了；字节库的两个测试和读冻数据的都用它。不叫 .test.ts（测试文件之间不互相 import）。
import type { ZipCodec } from "../src/utilities/binary-layout/index.ts";

// 仓里不装 node 的类型包：照测试的老办法动态 import，只写用到的那几样（类型检查不跟进 node:zlib）
type NodeBuf = Uint8Array;
interface Zlib {
  deflateRawSync(d: Uint8Array, o: { level: number }): NodeBuf;
  inflateRawSync(d: Uint8Array, o: { maxOutputLength?: number; finishFlush?: number }): NodeBuf;
  readonly constants: { readonly Z_SYNC_FLUSH: number };
}
const zlib = (await import("node:zlib" as string)) as Zlib;

const u8 = (b: NodeBuf): Uint8Array => new Uint8Array(b.buffer, b.byteOffset, b.byteLength);

export const nodeZipCodec: ZipCodec = {
  deflateRaw: (data) => u8(zlib.deflateRawSync(data, { level: 9 })),
  inflateRaw: (src, size) => u8(zlib.inflateRawSync(src, { maxOutputLength: Math.max(1, size + 1) })),
  inflateRawPartial: (src) => u8(zlib.inflateRawSync(src, { finishFlush: zlib.constants.Z_SYNC_FLUSH })),
};
