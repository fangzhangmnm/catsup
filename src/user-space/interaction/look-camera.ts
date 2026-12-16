// src/user-space/interaction/look-camera.ts —— 相机的视场角跟着画风走（user 2026-12-16：「推荐fov属于画风，相机跟着动」）。
// created 2026-12-16 by Claude Opus 5.5（屏幕和画风工单第 100 件）
// 真相在画风（src/look/stored.ts 的 lookFovY：画风自己写的 → 屏幕推荐的）；视图的 editor_camera.fov_y 是照它写的。只在两处叫：写画风之后（view-settings.ts 的 setLook）、打开一份文件之后（总接线）——
//   设备表改了推荐值，跟着屏幕走的老文件打开时相机也跟着变。别处不写 fov_y。眼距由 half_h 和视场角推出（src/view/camera.ts），所以看着的那一点大小不变，只有透视的强弱变。
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Workbench } from "../workbench/index.ts";
import { EDITOR_CAMERA, LOOK } from "../workbench/keys.ts";
import { lookFovY } from "../../look/stored.ts";

export function cameraFollowsLook(wb: Workbench, scene: Guid): void {
  const cam = wb.view.get(EDITOR_CAMERA, scene), fov_y = lookFovY(wb.view.get(LOOK, scene));
  if (cam.fov_y !== fov_y) wb.view.set(EDITOR_CAMERA, { ...cam, fov_y }, scene);
}
