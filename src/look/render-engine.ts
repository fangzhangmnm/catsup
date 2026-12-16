// src/look/render-engine.ts —— 画风这一摊（stored、devices、choices、themes、environments、palettes、check）要的渲染引擎的名字，只经这一个文件拿。
// created 2026-12-15 by Claude Fable 5.2（验收画风工单第 3 刀之后）：从 check.ts 搬出来的转口，纯搬家。check.ts 只留「文件里一份画风合不合法」。
// 往这里加一个名字 = 画风这一摊真的要它；不在这里写任何逻辑。翻译层的户口在 test/workpiece-view-imports-guard.test.ts。
export { lookGapsOf, ENGINE_PLAIN_LOOK, ENV_RECIPES } from "../minccino/index.ts";
export type { Look, LookCell, LookColor, LookColorAxis, LookEnvironment, LookGlow, LookLight, LookShading, LookLine, LookMarks, LookPalette, LookPanel, LookPixel, LookShell, LookCutout, LookSurface } from "../minccino/index.ts";
// 2026-12-16（画风和 UX 之间的接口工单第 3 刀）：画风的函数（src/look/ux/）翻成引擎现在收的样子时要的名字
export { PALETTE, hexToLinear } from "../minccino/index.ts";
export type { OverlayCtx, OverlayItem, OverlayLines, OverlayMarker, OverlayPoints, OverlayTris, OverlayPlacementEdges, OverlayPlacementFaces, OverlayPlacementPoints } from "../minccino/index.ts";
