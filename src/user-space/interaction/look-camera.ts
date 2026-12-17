// src/user-space/interaction/look-camera.ts —— 人动了画风，相机的视场角换成画风推荐的（user 2026-12-16：「推荐fov属于画风，相机跟着动」）。
// created 2026-12-16 by Claude Opus 5.5（屏幕和画风工单第 100 件）
// 推荐归画风，真相归相机（user 2026-12-17：「画风是视场角推荐，相机是真相」）：推荐 = src/look/stored.ts 的 lookFovYRecommendation（画风自己写的 → 屏幕推荐的）；真相 = 视图的 editor_camera.fov_y。
// 相机换成推荐的只在人动了画风的那一刻：只有写画风之后一处叫它（view-settings.ts 的 setLook）。打开文件时不叫，相机照文件里存的（2026-12-17 之前打开时也盖一次）。
//   眼距由 half_h 和视场角推出（src/view/camera.ts），所以看着的那一点大小不变，只有透视的强弱变。
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Workbench } from "../workbench/index.ts";
import { EDITOR_CAMERA, LOOK } from "../workbench/keys.ts";
import { lookFovYRecommendation } from "../../look/stored.ts";

export function cameraFollowsLook(wb: Workbench, scene: Guid): void {
  const cam = wb.view.get(EDITOR_CAMERA, scene), fov_y = lookFovYRecommendation(wb.view.get(LOOK, scene));
  if (cam.fov_y !== fov_y) wb.view.set(EDITOR_CAMERA, { ...cam, fov_y }, scene);
}
