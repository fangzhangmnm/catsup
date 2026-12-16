// src/systems/api/through.ts —— 把一份文档包成「叫命令经 APIRegistry、别的照旧问文档」的样子。
// created 2026-12-05 by Claude Fable 5.2（部件引擎工单第 2 刀）。
// 用户态的零件（工具的底座、交互内核、马后炮模块）收的是一个结构类型的文档：读、听变动、手势的口都在一个对象上。
// 总接线把文档递给它们之前过这一下：手势和历史的那几个口换成 APIRegistry 上同名的；文档上别的叫命令的口（APIRegistry 上没有的）碰了就抛，
// 所以拿到这个对象的人叫命令只有 APIRegistry 这一个门。读的面、听变动、检查点、修改门原样是文档的。
import type { APIRegistry } from "./registry.ts";

const THROUGH = ["beginGesture", "appendCommand", "appendCall", "insertMark", "rollbackToMark", "publishFrame", "commitGesture", "cancelGesture", "reopenGesture", "runGesture", "adjustLastGesture", "lastComments", "undo", "redo", "canUndo", "canRedo", "topHistoryStep", "gestureOpen"] as const;
/** 文档上叫命令、看命令的口里 APIRegistry 不给的：经这个对象碰了 = 抛。 */
const CLOSED = ["commandNames", "registerStepParticipant", "markGesture"] as const;   // 后两样（绘制返工工单第 1 刀）：登记参与者只经命令的上下文；立记号是 APIRegistry 自己的事

/** 包出来的对象：手势和历史的那几个口是 APIRegistry 的（名字只收表里的、参数照名字取类型），APIRegistry 不给的那几个没有，别的是文档的。 */
export type ThroughApi<D> = Omit<D, (typeof THROUGH)[number] | (typeof CLOSED)[number]> & Pick<APIRegistry, (typeof THROUGH)[number]>;
export function commandsThroughApi<D extends object>(document: D, api: APIRegistry): ThroughApi<D> {
  const through = new Set<string>(THROUGH), closed = new Set<string>(CLOSED);
  return new Proxy(document, {
    get(target, key) {
      if (typeof key === "string") {
        if (through.has(key)) { const v = (api as unknown as Record<string, unknown>)[key]; return typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(api) : v; }
        if (closed.has(key)) throw new Error(`${key}: commands go through the APIRegistry, which has no ${key}`);
      }
      const v = Reflect.get(target, key, target) as unknown;
      return typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(target) : v;
    },
  }) as unknown as ThroughApi<D>;   // 这个 Proxy 做的就是上面那个类型说的换法（THROUGH 里的名字交 APIRegistry 的，CLOSED 里的抛）
}
