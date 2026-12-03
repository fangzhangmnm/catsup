// src/user-space/tools/gate-refusal.ts —— 一个错是不是元婴写入的门拒出来的（修改锁锁着时改模型）：是 = 门交回的那一句。
// created 2026-12-02 by Claude Fable 5.2（上岸表第 134 件）。工具的底座和交互的动作门共用：命令没跑成时，被门拒的说门的那一句，别的照旧说「做不成」。
// 命令会把里面抛的错包一层再抛（自由建模的 atomic），所以顺着 cause 往里找；认的是元婴抛的 RefusedError（名字 + reason）。
export function gateRefusal(e: unknown): string | null {
  for (let x: unknown = e, n = 0; x !== null && typeof x === "object" && n < 8; x = (x as { cause?: unknown }).cause, n++) {
    const r = x as { name?: unknown; reason?: unknown };
    if (r.name === "RefusedError" && typeof r.reason === "string") return r.reason;
  }
  return null;
}
