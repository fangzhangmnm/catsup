// planar-brep 引擎的入口。系统的底座、并点、点边和区域结算。
// created 2026-12-25 by Claude Code（BRep 工单第 31 刀）。底座和并点的接口以这里为准，还没做的 = ai-docs/20261222-planar-brep-engine-proposal.d.ts。
export {
  readPlanarBrep, writePlanarBrep,
  type Active, type Axes, type Corner, type CornerSlot, type Domain, type EdgesJoined, type FaceLoops, type Grid, type LoopSpec, type LoopsWritten,
  type Owner, type PlanarBrepRead, type PlanarBrepWrite, type Plane, type Reference, type Segment, type SplitPoint,
} from "./base.ts";
export { mergePoints, type Merged } from "./merge-points.ts";
export type { Candidates, Change, EdgeChange, Edits, FaceChange, FaceImage, Fraction, ImageCorner, Losses, Origin, RationalPoint, SettleContext, Source, Target, Trace } from "./settle-types.ts";
export { settle } from "./settle.ts";
