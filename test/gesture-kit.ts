// test/gesture-kit.ts —— 测试用的两个小帮手：手势这一层的口只留 document 实际用到的（大刀第三十一刀丁删了 do、preview），测试要的便利放在这里。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第三十一刀丁；统筹定：一份，几个测试共用）。
import type { Call, Gesture, Gestures } from "../src/document-model/undo/index.ts";

/** 开一个手势（label = 命令的名字）、跑这一条、落定，交回命令的返回值；抛了 = 取消（还开着的话）再原样抛。原来 Gestures.do 的样子。 */
export function doCall<W>(g: Gestures<W>, call: Call): unknown {
  const o = g.begin({ label: call.name });
  try { const out = o.run(call); o.commit(); return out; }
  catch (e) { if (!o.closed) o.cancel(); throw e; }
}

/** 预演一帧：回到开手势后立的那个记号 k，再跑这一条（document 的 modifyPreviousCommand 同一个做法）。
 *  这一帧抛了 = 留在记号 k 的样子（原来的 preview 是放回上一帧）。 */
export function previewFrame(o: Gesture, k: number, call: Call): unknown {
  o.backTo(k);
  return o.run(call);
}
