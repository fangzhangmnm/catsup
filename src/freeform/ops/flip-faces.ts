// src/freeform/ops/flip-faces.ts —— 翻面（mesh.flip_faces 的几何那一段）。算法只对着接口（../kernel/edit-mesh.ts）写。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第四十六刀「几何引擎收窄·上」）：原来命令里就是一句「翻面」原子；一个操作一个文件，内存版的对照也叫它。
import type { EditMesh } from "../kernel/edit-mesh.ts";

/** 一圈倒过来（第一个角 = 原来的最后一个）；角上的东西跟着它的点走。 */
export function flipFaces(m: EditMesh, faces: readonly number[]): void { m.flipFaces(faces); }
