// src/interface/workbench/keys.ts —— 工作台登记的键（大刀第三十九刀登记了三个；施工单「第三十九刀」先做的第 2 条）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。都是 home = file、按编辑器场景分开记（scope = 编辑器场景的 GUID；user 1.717）。
// 第四个 tool_options = 小刀「改工具选项的那一条界面」（统筹 11-26 定的键；user 没回它归哪一家，先照「本文件」，和 tool 一样；edited 2026-11-26 by Claude Opus 5.5）。
// 加键要先报统筹（施工单「停下来问」那一条）。
import type { WorkbenchKey } from "./index.ts";
import { isToolOptionValues, type ToolOptionValues } from "../../controller/tool-config.ts";
import { asin, atan2, hypot, tan } from "../../utilities/exact-math/index.ts";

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
  initial: Object.freeze({ target: Object.freeze([0, 0, 0]) as readonly [number, number, number], yaw: atan2(DIR.y, DIR.x), pitch: asin(DIR.z / hypot(DIR.x, DIR.y, DIR.z)), halfH: tan(FOV / 2) * 4, projection: "persp", fovY: FOV }),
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
/** 工具的选项：工具 → 选项 → 值（选项和合法的值都照配置表 src/controller/tool-config.ts）。没写的 = 表里的默认；读和写只经那张表旁边的纯函数。 */
export const TOOL_OPTIONS_KEY: WorkbenchKey<ToolOptionValues> = Object.freeze({   // 名字带 _KEY：配置表那一头已经有一个 TOOL_OPTIONS（表本身）
  name: "tool_options", home: "file", initial: Object.freeze({}) as ToolOptionValues,
  check: isToolOptionValues,
});
/** 右上角的吸附锁钮（旧页面的那颗，管的是旧文档设置里的 grid.on：硬表面的格点吸附 + 自由建模笔 / 手指的吸附的底；规矩在 controller/stance.ts snapsNow）。
 *  跟文件走（旧设计存在文档设置里）、新文件开着（旧程序 NEW_DOC_GRID.on）。2026-11-28 Claude Opus 5.5（上岸表第 15 件；user 11-28「新加的只有锁钮那一个键」「ux上面已经有一个钮了，应该就是那个」）。 */
export const SNAP_LOCK: WorkbenchKey<boolean> = Object.freeze({
  name: "snap_lock", home: "file", initial: false,   // 2026-11-30 改成新文件关着（user 11-30「吸附有不同语义，还会吸grid。我建议默认关吧」；原来照旧程序 NEW_DOC_GRID.on 开着）
  check: (v: unknown): v is boolean => typeof v === "boolean",
});
export const WORKBENCH_KEYS = [EDITOR_CAMERA, TOOL, MODE, TOOL_OPTIONS_KEY, SNAP_LOCK] as const;
