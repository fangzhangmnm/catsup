// tools/convert-legacy/node-zip-codec.ts —— 递给 lib/binary-layout 的压缩和解压：node 自带的 zlib（测试和工具用）。created 2026-11-17 by Claude Opus 5.5（Catsup小弟，第 2 集刀 3）
// 施工单第十九节第 4 条：解压不在库里手写，由调用的人递进来；app 用哪个到接整线的那一集定。
// · 压：等级 9（和转换工具一直用的一样），同样的输入给同样的字节。
// · 只解开头：node 的同步接口没有「解到够了就停」，这里的做法是只喂压过的数据的开头一段、让它把能解的解出来
//   （finishFlush = Z_SYNC_FLUSH：数据没完也不报错）；不够就把喂的那一段加倍再来。read = 最后喂了多少。
//   从 1 KB 起加倍（第二段甲：原来从「要的解开字节数的一半」起，那是解开的量、拿来当压过的量用，
//   名单排最前之后量出来一棵树要解开六到八成）。代价：最后一次解出来的最多是要的两倍左右；
//   前面几次白解的加起来和最后一次差不多（报数只记最后一次——浏览器那边的解压能「解到够了就停」，这里只是替身）。
//   第二段乙（edited by Claude Opus 5.5 2026-11-17）：加 inflateRawPartial（按范围读的 ZipReader 用：喂多少解多少，读多少归 zip 那一层数）。
//   inflateRawPrefix 只剩同步的 ZipFile（zip-legacy.ts）在用，后一半跟它一起删。
import type { SyncZipCodec, ZipCodec } from "../../lib/binary-layout/index.ts";

// 仓里不装 node 的类型包：照测试的老办法动态 import，只写用到的那几样（类型检查不跟进 node:zlib）
type NodeBuf = Uint8Array;
interface Zlib {
  deflateRawSync(d: Uint8Array, o: { level: number }): NodeBuf;
  inflateRawSync(d: Uint8Array, o: { maxOutputLength?: number; finishFlush?: number }): NodeBuf;
  readonly constants: { readonly Z_SYNC_FLUSH: number };
}
const zlib = (await import("node:zlib" as string)) as Zlib;

const u8 = (b: NodeBuf): Uint8Array => new Uint8Array(b.buffer, b.byteOffset, b.byteLength);

export const nodeZipCodec: ZipCodec & SyncZipCodec = {
  deflateRaw: (data) => u8(zlib.deflateRawSync(data, { level: 9 })),
  inflateRaw: (src, size) => u8(zlib.inflateRawSync(src, { maxOutputLength: Math.max(1, size + 1) })),
  inflateRawPartial: (src) => u8(zlib.inflateRawSync(src, { finishFlush: zlib.constants.Z_SYNC_FLUSH })),
  inflateRawPrefix(src, want) {
    let k = Math.min(src.length, 1024);
    for (;;) {
      const out = u8(zlib.inflateRawSync(src.subarray(0, k), { finishFlush: zlib.constants.Z_SYNC_FLUSH }));
      if (out.length >= want || k >= src.length) return { data: out, read: k };
      k = Math.min(src.length, k * 2);
    }
  },
};
