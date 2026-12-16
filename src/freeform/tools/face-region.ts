// src/freeform/tools/face-region.ts —— 自由建模交给油漆桶的那一半：从一张面出发的一片面（接口 = src/user-space/tools/face-region.ts）。
// created 2026-12-15 by Claude Opus 5.5（绘制工单第 65 刀）。走法不另写：停在某些边上的一片 = mesh.select_around 的那一个（../ops/select-around.ts），连着的全部 = 选连着的（../ops/select-linked.ts）。
import type { FaceRegion } from "../../user-space/tools/face-region.ts";
import { meshViewOf } from "../kernel/edit-mesh-on-asset.ts";
import { selectAround } from "../ops/select-around.ts";
import { selectLinked } from "../ops/select-linked.ts";

export const freeformFaceRegion: FaceRegion = (reader, asset, face, stopsAt) => {
  const m = meshViewOf(reader, asset);
  if (!m || !m.faceAlive(face)) return null;
  return stopsAt ? selectAround(m, { face }, stopsAt).face : selectLinked(m, { face }).rows;
};
