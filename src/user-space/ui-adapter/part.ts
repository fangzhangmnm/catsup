// src/user-space/ui-adapter/part.ts —— 适配器里一个零件对同步点的样子。created 2026-12-02 by Claude Fable 5.2（UX 表第 34 件）。
// 每一帧壳的同步点叫一次 sync()：零件在这里取自己那本账（ui.cursor()），只改变了的那一块 DOM。
export interface AdapterPart { sync(): void; close(): void }
