// src/app/model-exchange-words.ts —— 模型进出给人看的话：四种格式叫什么、没带的是什么、为什么读不了。枢纽（src/model-exchange）只交代号，这里照代号说。
// 模型进出工单第 2 刀。created 2026-12-29 by Claude Code。
import { uiText } from "../controller/ui-language.ts";
import { ExchangeError, type ExchangeErrorCode, type ExchangeNote, type ExchangeNoteCode, type FormatId } from "../model-exchange/index.ts";

/** 「导出…」里的四项，先后就是菜单里的先后。 */
export const FORMAT_WORDS: readonly { readonly id: FormatId; readonly label: string; readonly tip: string }[] = [
  { id: "glb", label: uiText("GLB（网页、Blender）", "GLB (web, Blender)"), tip: uiText("模型和贴图在一个文件里", "Model and textures in one file") },
  { id: "fbx", label: uiText("FBX（Unity）", "FBX (Unity)"), tip: uiText("保留四边形和多边形；贴图嵌在文件里", "Keeps quads and polygons, textures embedded") },
  { id: "3mf", label: uiText("3MF（3D 打印）", "3MF (3D printing)"), tip: uiText("单位毫米；只有形状，不带贴图", "In millimeters, shape only, no textures") },
  { id: "obj", label: uiText("OBJ（最通用）", "OBJ (most compatible)"), tip: uiText("有贴图时是一个 zip，里面是 .obj、.mtl 和图", "A zip with .obj, .mtl and images when there are textures") },
];

const LEFT_OUT: Readonly<Record<ExchangeNoteCode, (n: number) => string>> = {
  linesAndLoosePoints: (n) => uiText(`${n} 条不围成面的线、散的点`, `${n} loose edges or points`),
  zeroAreaFaces: (n) => uiText(`${n} 张没有面积的面`, `${n} faces with no area`),
  badFaces: (n) => uiText(`${n} 张不成形的面（不到三个点）`, `${n} broken faces (fewer than three points)`),
  texturesNotCarried: () => uiText("贴图（这种格式不带）", "textures (not in this format)"),
  materialColors: (n) => uiText(`${n} 个材质的颜色`, `colors of ${n} materials`),
  otherTextures: (n) => uiText(`${n} 张颜色以外的贴图（法线、粗糙度……）`, `${n} non-color textures (normal, roughness…)`),
  missingImages: (n) => uiText(`${n} 个没一起给的文件`, `${n} files that were not included`),
  unsupportedImages: (n) => uiText(`${n} 张读不出来的图`, `${n} unreadable images`),
  repeatedTextures: (n) => uiText(`${n} 张面上重复铺的贴图`, `repeating textures on ${n} faces`),
  skins: () => uiText("骨骼绑定", "skinning"),
  morphs: () => uiText("形态键", "shape keys"),
  animations: () => uiText("动画", "animations"),
  cameras: () => uiText("相机", "cameras"),
  lights: () => uiText("灯", "lights"),
  curvesAndPatches: (n) => uiText(`${n} 条曲线、曲面片`, `${n} curves or patches`),
  // 下面两样不是「没带」，单独说
  openEdges: (n) => uiText(`有 ${n} 条边只挨着一张面，不是封闭的实体，切片软件可能补不出来`, `${n} open edges, not a closed solid, slicers may fail`),
  skewBaked: (n) => uiText(`${n} 个斜切过的物体，形状照样，摆放归零了`, `${n} skewed objects were baked, shape unchanged`),
};
const SEPARATE: readonly ExchangeNoteCode[] = ["openEdges", "skewBaked"];
/** notes → 几句话，没有 = 空串。 */
export function notesSaid(notes: readonly ExchangeNote[]): string {
  const say = (x: ExchangeNote): string => { const s = LEFT_OUT[x.code](x.count), names = x.names?.length ? `${x.names.slice(0, 3).join(uiText("、", ", "))}${x.names.length > 3 ? "…" : ""}` : ""; return names ? uiText(`${s}（${names}）`, `${s} (${names})`) : s; };
  const left = notes.filter((x) => !SEPARATE.includes(x.code)).map(say), other = notes.filter((x) => SEPARATE.includes(x.code)).map(say);
  return [...(left.length ? [uiText(`没带：${left.join("、")}`, `Left out: ${left.join(", ")}`)] : []), ...other].join(uiText("。", ". "));
}

const PROBLEM: Readonly<Record<ExchangeErrorCode, string>> = {
  unknownFormat: uiText("认不出这个文件，能读的是 GLB、FBX、3MF、OBJ", "Unknown file, use GLB, FBX, 3MF or OBJ"),
  damagedFile: uiText("文件不完整，读不出来", "The file is damaged"),
  unsupportedFile: uiText("这一种写法读不了（文字版的 FBX、压缩过的 GLB）。用原来的软件重新导出一份二进制的 FBX 或者不压缩的 GLB", "Not supported (text FBX, compressed GLB). Export a binary FBX or an uncompressed GLB instead"),
  nothingInside: uiText("文件里没有面", "No faces in this file"),
};
export const problemSaid = (e: unknown): string => (e instanceof ExchangeError ? PROBLEM[e.code] : uiText("程序出错了，细节在调试日志里", "Something went wrong, see the debug log"));
