// src/workbench/keys.ts —— 这一刀登记的三个键（大刀第三十九刀；施工单「第三十九刀」先做的第 2 条）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。三个都是 home = file、按编辑器场景分开记（scope = 编辑器场景的 GUID；user 1.717）。
// 加键要先报统筹（施工单「停下来问」那一条）。
import type { WorkbenchKey } from "./index.ts";

/** 编辑器相机（user 1.699：是工作台的东西、按编辑器场景各记一份）。长度单位米、角度弧度；target = 看着的那一点，halfH = 那个深度上视野的半高。 */
export interface EditorCamera {
  readonly target: readonly [number, number, number];
  readonly yaw: number;
  readonly pitch: number;
  readonly halfH: number;
  readonly projection: "persp" | "ortho";
  readonly fovY: number;
}
const finite = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const isCamera = (v: unknown): v is EditorCamera => {
  if (v === null || typeof v !== "object" || Array.isArray(v)) return false;
  const c = v as Record<string, unknown>, t = c.target;
  return Array.isArray(t) && t.length === 3 && t.every(finite) && finite(c.yaw) && finite(c.pitch) && finite(c.halfH) && (c.halfH as number) > 0
    && (c.projection === "persp" || c.projection === "ortho") && finite(c.fovY) && (c.fovY as number) > 0 && (c.fovY as number) < Math.PI;
};
/** 一开始的相机：从 (+x, −y, +z) 那一侧斜看原点（方向、视场角同开发页 scripts/engine-view/main.ts）；Z 朝上。 */
const DIR = { x: 0.9, y: -1.4, z: 1.0 }, FOV = (45 * Math.PI) / 180;
export const EDITOR_CAMERA: WorkbenchKey<EditorCamera> = Object.freeze({
  name: "editor_camera", home: "file",
  initial: Object.freeze({ target: Object.freeze([0, 0, 0]) as readonly [number, number, number], yaw: Math.atan2(DIR.y, DIR.x), pitch: Math.asin(DIR.z / Math.hypot(DIR.x, DIR.y, DIR.z)), halfH: Math.tan(FOV / 2) * 4, projection: "persp", fovY: FOV }),
  check: isCamera,
});
/** 当前工具（工具的 id；认不认识归底座：底座不认识的 id，装配的那一处不递过去）。 */
export const TOOL: WorkbenchKey<string> = Object.freeze({
  name: "tool", home: "file", initial: "select",
  check: (v: unknown): v is string => typeof v === "string" && v.length > 0,
});
/** 编辑模式：这一刀只有 freeform 一个值，工具栏照它挑格子。 */
export type EditMode = "freeform";
export const MODE: WorkbenchKey<EditMode> = Object.freeze({
  name: "mode", home: "file", initial: "freeform",
  check: (v: unknown): v is EditMode => v === "freeform",
});
export const WORKBENCH_KEYS = [EDITOR_CAMERA, TOOL, MODE] as const;
