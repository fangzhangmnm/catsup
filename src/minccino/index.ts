// minccino/index.ts —— 引擎的门牌（边界标准：外面只从这里 import；three 关在 providers/three/（画的供货商；「后端」= 无头的小栗鼠本体，T109））。created 2026-10-29 by Claude Fable 5.1
export type { Vec3, Xform12, Mat4, Frame3 } from "./contract/geometry.ts";
export { IDENTITY_XFORM, WORLD_FRAME3 } from "./contract/geometry.ts";
export type { PoolId, SceneSource, SceneCursor, SceneDelta, PoolGeometry, PoolPlacements, AttrArray } from "./contract/scene-source.ts";
export type { View, ViewCamera, RenderTarget, ViewBudget, QualityTier, BackgroundBudget, ViewportSize, CameraSource } from "./contract/view.ts";
export { DEFAULT_VIEW_BUDGET } from "./contract/view.ts";
export { GRID_FINEST_PX, ladderLevelAt, ladderWindow } from "./grid-ladder.ts";
export type { Measurement, CostTable, DegradeStep, ProviderCaps } from "./contract/cost.ts";
export type { PassDecl, FramePlan } from "./graph/frame-graph.ts";
export { planFrame } from "./graph/frame-graph.ts";
export type { RenderProvider, MarkAccent, FrameInput, Mark, FaceSlot, LineSlot, LineStyle, XRFacade, XRHand, XRRigPose, XRRay } from "./contract/render-provider.ts";
export type { OverlayItem, OverlayLines, OverlayPoints, OverlayMarker, OverlayTris, OverlayPlacementEdges, OverlayPlacementPoints, OverlayOfPlacement, PlacementRef, OverlayCtx, DepthMode, MarkerGeom, AuxStage, AuxResolution } from "./overlay/index.ts";
export { hexToLinear } from "./overlay/index.ts";
export { PALETTE } from "./palette.ts";
export { NOOP_PERF, type PerfSink } from "./perf.ts";
export type { Look, LookColor, LookLight, LookShading, LookSurface, LookSurfaceLayer, LookEnvironment, LookSky, LookOcclusion, LookColorAxis, LookMarks, LookLine, LookEdges, LookEdgeStyle, LookPixelOutline, LookGlowLine, LookPixel, LookScreen, LookPanel, LookCell, LookShell, LookCutout, LookGlow } from "./contract/look.ts";
export { ENGINE_PLAIN_LOOK, lookGapsOf, isDarkPaper, type MarkColors } from "./recipe/index.ts";   // 引擎的旋钮（Recipe）不出门牌：外面只给轴的值
export { ENV_RECIPES, SURFACE_RECIPES, type EnvRecipe, type SurfaceRecipe, type EnvRecipeId, type SurfaceRecipeId } from "./paintshop/index.ts";
export { checkBudget, type BudgetReport, type BudgetAxis } from "./budget.ts";
export { initPowerSensing, powerState, onPowerChange, setBatteryAware, type PowerState } from "./device.ts";
export { MaterialRegistry, createMaterialRegistry, BASE_SLOTS, GRADE_SCHOOL_READS, type SemanticMaterial, type ChannelDef, type ChannelValue, type CraftTag, type SlotDef, type SlotValue, type SlotValues, type Translation, type PipelineReads } from "./material/index.ts";
