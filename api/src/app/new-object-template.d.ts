import type { Guid } from "../document-model/asset-workpiece/index.ts";
import type { ApiCall } from "../systems/api/index.ts";
/** 新物体上「按角度平滑」的角度（度）。user 12-14 定 30。 */
export declare const NEW_OBJECT_SMOOTH_ANGLE_DEG = 30;
/** 一份新的定义生来带着的几条调用（接在建它的那一条后面、同一步）：mesh = 一条 smooth_by_angle 30°；别的几何类型 = 没有。修改器条目的 GUID 这里铸。 */
export declare function newObjectSeed(geometryType: string, asset: Guid): readonly ApiCall[];
