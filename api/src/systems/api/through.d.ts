import type { APIRegistry } from "./registry.ts";
declare const THROUGH: readonly ["beginGesture", "appendCommand", "appendCall", "insertMark", "rollbackToMark", "publishFrame", "commitGesture", "cancelGesture", "reopenGesture", "runGesture", "adjustLastGesture", "lastComments", "undo", "redo", "canUndo", "canRedo", "topHistoryStep", "gestureOpen"];
/** 文档上叫命令、看命令的口里 APIRegistry 不给的：经这个对象碰了 = 抛。 */
declare const CLOSED: readonly ["modifyPreviousCommand", "gestureCommands", "commandNames"];
/** 包出来的对象：手势和历史的那几个口是 APIRegistry 的（名字只收表里的、参数照名字取类型），APIRegistry 不给的那几个没有，别的是文档的。 */
export type ThroughApi<D> = Omit<D, (typeof THROUGH)[number] | (typeof CLOSED)[number]> & Pick<APIRegistry, (typeof THROUGH)[number]>;
export declare function commandsThroughApi<D extends object>(document: D, api: APIRegistry): ThroughApi<D>;
export {};
