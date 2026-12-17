// src/systems/api/index.ts —— API 这一家对外的全部。
// created 2026-12-05 by Claude Fable 5.2（部件引擎工单第 2 刀）。
export { APIRegistry, CommandCanceled, defineCommand, isCanceledComment } from "./registry.ts";
export type { ApiActionSpec, ApiCall, ApiCommandMap, CommandMapOf, ApiCommandInfo, ApiCommandSpec, ApiDocument, ApiGesture, ApiModule, ApiModuleInfo, CallResult, CommandContext, CommandLayer, StepParticipant, CommandNamesOf, GeometryCommandFor, GeometryCommandName, GeometryCommands, GeometryElements, GeometryInstruction, GeometryInstructionArgsMap, FacesArrivedArgs, FacesArrivedCommandFor, FacesArrivedCommandName, JoinRefused, ModulesMatchCommandMap } from "./registry.ts";
export { compileParams } from "./parameter-schema.ts";
export type { Args, InferArgs, InferSchema, Param, Params, ParameterSchema } from "./parameter-schema.ts";
export { ARRIVAL_OPTIONS, announceFacesArrived, checkArrivalOptions } from "./faces-arrived.ts";
export { API_VERSION } from "./version.ts";
export { DOCUMENT_MODEL_API } from "./document-model-api.ts";
export { commandsThroughApi } from "./through.ts";
export { ROUTE_SCHEMA, TRANSFORM_SCHEMA, VEC3_SCHEMA } from "./transform-schema.ts";
export type { PlacementArg, RouteArg, TransformArg, Vec3Arg } from "./transform-schema.ts";
export { OutsideDocumentRegistry, type ApiOutsideCommandMap, type ApiOutsideInfo, type ApiOutsideModule, type ApiOutsideSpec, type ApiOutsideSurface, type OutsideModulesMatchCommandMap } from "./outside-document.ts";
