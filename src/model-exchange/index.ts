// src/model-exchange/index.ts —— 模型进出的枢纽，唯一的入口。模型进出工单（ai-docs/workorders/model-exchange.md）第 1 刀。created 2026-12-29 by Claude Code。
//
//   几何类型 1..N → 文档那一侧变成 ExchangeScene ⇄ 格式 1..M
//
// 这个文件夹是另一个星球：不认识文档、几何类型、命令、浏览器；只用小工具库的数学、切三角形、zip（守卫 test/model-exchange-guard.test.ts）。
// 加一种格式 = 在 formats/ 加一个文件、在下面的表里加一行。坐标怎么换只在 convention.ts。
import { looksLikeZip, openArchive } from "./archive.ts";
import { tidyMesh } from "./mesh-builder.ts";
import { memorySink, ZipWriter } from "../utilities/binary-layout/index.ts";
import { type Convention, HUB, convertScene } from "./convention.ts";
import type { ExchangeFile, ExchangeFormat, FormatTools, Parsed } from "./format.ts";
import { FBX } from "./formats/fbx.ts";
import { GLB } from "./formats/glb.ts";
import { OBJ } from "./formats/obj.ts";
import { THREE_MF } from "./formats/three-mf.ts";
import { ExchangeError, type ExchangeNote, type ExchangeScene, Notes, withoutSkew } from "./scene.ts";

export type { ExchangeImage, ExchangeMaterial, ExchangeMesh, ExchangeNode, ExchangeNote, ExchangeNoteCode, ExchangeScene, ExchangeErrorCode, Matrix34 } from "./scene.ts";
export { ExchangeError, IDENTITY, Notes, placedMeshes, trianglesOf, worldMatrices } from "./scene.ts";
export { axisAngleOf, decompose } from "./matrix.ts";
export type { Axis, Convention } from "./convention.ts";
export { AXES, HUB, convertScene } from "./convention.ts";
export { openArchive } from "./archive.ts";
export type { ExchangeFile, ExchangeFormat, FormatTools, Parsed } from "./format.ts";

export const FORMATS = Object.freeze([GLB, FBX, THREE_MF, OBJ] as const satisfies readonly ExchangeFormat[]);
export type FormatId = "glb" | "fbx" | "3mf" | "obj";
export function formatOf(id: FormatId): ExchangeFormat { return FORMATS.find((f) => f.id === id)!; }

export interface WrittenModel { readonly file: ExchangeFile; readonly mimeType: string; readonly notes: readonly ExchangeNote[] }
/** 枢纽的场景 → 一个文件。baseName = 不带扩展名的文件名。这种格式要好几个文件才完整时（OBJ 带贴图）打成一个 zip。 */
export async function writeModel(id: FormatId, scene: ExchangeScene, baseName: string, tools: FormatTools): Promise<WrittenModel> {
  const f = formatOf(id), all = new Notes(), { files, notes: more } = await f.write(convertScene(withoutSkew(scene, all), HUB, f.convention), baseName, tools), notes = [...all.list(), ...more];
  if (files.length === 1) return { file: files[0]!, mimeType: f.mimeType, notes };
  const sink = memorySink(), zip = new ZipWriter(sink, tools.codec);
  for (const x of files) await zip.add(x.name, x.bytes, false);
  await zip.finish();
  return { file: { name: `${baseName}.${f.extension}.zip`, bytes: sink.bytes() }, mimeType: "application/zip", notes };
}

const extensionOf = (name: string): string => /\.([^.\\/]+)$/.exec(name)?.[1]?.toLowerCase() ?? "";
/** 这个文件名是不是认得的模型（zip 要打开才知道里面有没有，也算）。 */
export function isModelFile(name: string): boolean { const e = extensionOf(name); return e === "zip" || FORMATS.some((f) => f.extension === e); }

/** 一起交进来的几个文件（模型，加跟着它的贴图、.mtl；或者一个 zip）→ 文件里写的样子，坐标还是文件自己的。认不出、坏了、里面没有面 = 抛 ExchangeError。 */
export async function readModel(files: readonly ExchangeFile[], tools: FormatTools): Promise<Parsed & { readonly format: FormatId; readonly name: string }> {
  let all = [...files];
  const formatIn = (f: ExchangeFile): ExchangeFormat | undefined => FORMATS.find((x) => x.extension === extensionOf(f.name));
  if (!all.some(formatIn)) {
    const zip = all.find((f) => looksLikeZip(f.bytes));
    if (zip) all = await Promise.all([...openArchive(zip.bytes, tools.codec)].map(async ([name, open]) => ({ name, bytes: await open() })));
  }
  const main = all.find(formatIn), format = main && formatIn(main);
  if (!main || !format) throw new ExchangeError("unknownFormat", files.map((f) => f.name).join(", "));
  const parsed = await format.read([main, ...all.filter((f) => f !== main)], tools);
  if (!parsed.scene.nodes.some((n) => n.mesh !== null && parsed.scene.meshes[n.mesh]!.faceStart.length > 1)) throw new ExchangeError("nothingInside", main.name);
  return { ...parsed, format: format.id as FormatId, name: main.name.replace(/^.*[\\/]/, "").replace(/\.[^.]+$/, "") };
}

/** 读到的样子 → 枢纽的场景。convention = 文件的坐标当成哪一套（缺省 = 读的时候认出来的那一套；文件里写错了的，人换掉它）。
 *  出来的每张面至少三个角、一圈里没有重复的点，每个节点的矩阵拆得成平移、旋转、缩放。 */
export function toHub(parsed: Parsed, options: { readonly convention?: Convention; readonly mergePoints: boolean }): { readonly scene: ExchangeScene; readonly notes: readonly ExchangeNote[] } {
  const notes = new Notes();
  for (const n of parsed.notes) { if (n.names) { notes.add(n.code, n.count - n.names.length); for (const x of n.names) notes.add(n.code, 1, x); } else notes.add(n.code, n.count); }
  const straight = withoutSkew(convertScene(parsed.scene, options.convention ?? parsed.convention, HUB), notes);
  return { scene: { ...straight, meshes: straight.meshes.map((m) => tidyMesh(m, options.mergePoints, notes)) }, notes: notes.list() };
}
