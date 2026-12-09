// src/systems/api/index.ts —— API 这一家对外的全部。
// created 2026-12-05 by Claude Fable 5.2（部件引擎工单第 2 刀）。
export { APIRegistry, CommandCanceled, isCanceledComment } from "./registry.ts";
export type { ApiActionSpec, ApiCommandInfo, ApiCommandSpec, ApiDocument, ApiModule, ApiModuleInfo, CallResult, CommandContext, CommandLayer, GeometryCommands, GeometryInstruction, JoinRefused } from "./registry.ts";
export { compileParams } from "./shape.ts";
export type { Args, Param, Shape } from "./shape.ts";
export { API_VERSION } from "./version.ts";
export { DOCUMENT_MODEL_API } from "./document-model-api.ts";
export { commandsThroughApi } from "./through.ts";
export { ROUTE_SHAPE, TRANSFORM_SHAPE, VEC3_SHAPE } from "./transform-shape.ts";
export type { PlacementArg, RouteArg, TransformArg, Vec3Arg } from "./transform-shape.ts";
export { OutsideDocumentRegistry, type ApiOutsideInfo, type ApiOutsideModule, type ApiOutsideSpec, type ApiOutsideSurface } from "./outside-document.ts";
