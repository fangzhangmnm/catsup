// 冻结副本，只读（筑基第一步刀 0，2026-11-14 Claude Opus 5.5）：src/format/migrate/gltf/index.ts @ c9c134c3。改了 = test/format-legacy-guard.test.ts 红；现行的读法在 src/format/，这里不跟着改。
// migrate/gltf —— 跨 glTF 版本的兼容（契约 §7 第 10 款）：2.x 之间的改名 / 废弃在这里承接；写入目标 = three/Blender 已支持的最高版本。
// v1：读任何 asset.version 2.x，无需改写。created 2026-09-20 by Claude Fable 5.1
export const WRITE_GLTF_VERSION = "2.1";
export const MIN_GLTF_VERSION = "2.0";

export function assertReadableGltfVersion(version: unknown): void {
  if (typeof version !== "string" || !/^2\.\d+$/.test(version)) throw new Error(`glTF asset.version ${String(version)} unsupported (need 2.x)`);
}
