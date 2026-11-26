// src/app/ui-sync.ts —— 界面的同步点（大刀第三十九刀；user 1.709 / 1.710：界面不「拿东西」，在算好的数据下游，开 cursor、在同步点取，只更新变了的、看得见的）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。施工单 ai-docs/20261121-big-knife-workorder.md「第三十九刀」。
// 每一帧（requestAnimationFrame）：先叫每个界面零件的 sync()（零件在这里取自己的 cursor、改自己那块 DOM），再叫一次 draw()（画不画由 draw 自己看有没有变）。
// 零件只吃递进来的东西，不 import document。某个零件抛了：照样抛出去（进全局错误），下一帧照常排上，别的零件这一帧照常同步。
export interface UiPart { sync(): void; close(): void }

export function startUiLoop(parts: readonly UiPart[], draw: () => void): { stop(): void } {
  let on = true, raf = 0;
  const tick = (): void => {
    if (!on) return;
    raf = requestAnimationFrame(tick);   // 先排下一帧：这一帧哪里抛了，循环也不停
    const errs: unknown[] = [];
    for (const p of parts) { try { p.sync(); } catch (e) { errs.push(e); } }
    try { draw(); } catch (e) { errs.push(e); }
    if (errs.length === 1) throw errs[0];
    if (errs.length) throw new AggregateError(errs, "ui sync: several parts threw");
  };
  raf = requestAnimationFrame(tick);
  return {
    stop() {
      if (!on) return;
      on = false; cancelAnimationFrame(raf);
      for (const p of parts) p.close();
    },
  };
}
