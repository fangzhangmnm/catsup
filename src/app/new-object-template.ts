// src/app/new-object-template.ts —— 人新建的一个物体生来带着什么（平滑工单第 4 刀，2026-12-15，Claude Opus 5.5）。
//
// user 12-14：「新建的物体在修改器清单里明写一条『按角度平滑 30°』」→「同意，虽然我一般开60或者120」。
//   所以一份新的 mesh 定义建出来那一步里，修改器清单里写着一条 smooth_by_angle，角度明写 30（度）：文件里看得见、能拿掉、能改；
//   没有这条修改器的物体 = 没标 sharp 的边都平滑（sharp 这一列自己的意思，平滑工单第 3 刀），不是藏起来的默认。
//
// 谁用：总接线 src/app/boot.ts 的两处——建新文档时根定义上的方块（seedNewDocument），右键「新建子物体 › 网格」（递给交互的 newChildTypes 那一格的 seed）。
// 不在这里的（照旧）：分离成同级、做成组件 = 抄原来那个定义的修改器（selection.create_parent 的 arrival_options.modifier）；
//   部件引擎、selection-broadcasting 里为装几何新建的子物体（复制进别的几何类型的一层、炸开进 empty 的主人）不带，见平滑工单第 4 刀那一行。
// 部件引擎（part.add_child）和自由建模不认识修改器：生来带什么是产品的决定，住总接线这一侧。

import type { Guid } from "../document-model/asset-workpiece/index.ts";
import type { ApiCall } from "../systems/api/index.ts";

/** 新物体上「按角度平滑」的角度（度）。user 12-14 定 30。 */
export const NEW_OBJECT_SMOOTH_ANGLE_DEG = 30;

/** 一份新的定义生来带着的几条调用（接在建它的那一条后面、同一步）：mesh = 一条 smooth_by_angle 30°；别的几何类型 = 没有。修改器条目的 GUID 这里铸。 */
export function newObjectSeed(geometryType: string, asset: Guid): readonly ApiCall[] {
  if (geometryType !== "mesh") return [];
  return [{ name: "modifier.add", args: { asset, type: "smooth_by_angle", new_modifier: crypto.randomUUID(), params: { angle: NEW_OBJECT_SMOOTH_ANGLE_DEG } } }];
}
