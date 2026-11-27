// src/tools/adaptive-step.ts —— 壳里照自适应的规则办事的那一小段（第五十九刀；只有这一份）。
// created 2026-11-27 by Claude Opus 5.5（Catsup小弟）。
// 在说好的时刻问 src/adaptive 一句，把交回来的命令用「接在最上面那一条后面」的手势跑掉（撤一次连人的那一步一起退）。
// 不做决定、不认识任何一条规则、不记门槛。被拒（站在历史中间 / 历史空着）= 算了，不补、不再问。
// 作品锁着（文档的写锁不让）：填洞写表会被门拒，runGesture 已经取消干净、什么都没改 → 也当被拒（refused = "locked"）。
//   这是过渡：「锁着时根本不问」要能问文档锁没锁，文档上还没有这个口（统筹定：元婴加口，还是由上锁的人告诉壳）。
import type { AssetReader, Guid } from "../../lib/asset-workpiece/index.ts";
import { RefusedError, type Call } from "../../lib/undo/index.ts";
import { ordersFor, type AdaptiveConfig, type Moment, type Order } from "../adaptive/index.ts";

/** 用到文档的那两样（结构类型，同 ToolDoc 的写法）。 */
export interface AdaptiveDoc {
  readonly reader: AssetReader;
  runGesture(commands: readonly Call[], opts: { readonly label?: string; readonly joinTopHistoryStep: true }): unknown[] | { readonly refused: "notAtHistoryTop" | "historyEmpty" };
}

/** 问一句、照办。交回跑了的那几条（被拒 = 空，refused 说为什么）。 */
export function followAdaptive(doc: AdaptiveDoc, moment: Moment, things: readonly Guid[], opts: { readonly config?: AdaptiveConfig; readonly tell?: (say: string) => void } = {}): { readonly ran: readonly Order[]; readonly refused?: string } {
  const orders = ordersFor(moment, doc.reader, things, opts.config);
  if (!orders.length) return { ran: [] };
  let r: unknown[] | { readonly refused: string };
  try { r = doc.runGesture(orders.map((o) => o.call), { label: "填洞", joinTopHistoryStep: true }); }
  catch (e) { if (e instanceof RefusedError) return { ran: [], refused: "locked" }; throw e; }
  if (!Array.isArray(r)) return { ran: [], refused: r.refused };
  for (const o of orders) opts.tell?.(o.say);
  return { ran: orders };
}
