// src/interface/tools/select-extra.ts —— 「选」那一类不靠点在哪的几条命令（选相似、隔几个取消、尖锐边、非流形、镜像、随机）：叫什么、跑哪条命令。
// created 2026-11-30 by Claude Opus 5.5（命令 = select-commands 分支合进来的七条，参数见 api/commands.md；入口 = 选择小窗的「更多」和 Shift+G 等键）。
// 这里只认命令的名字和参数，不 import 自由建模（模块的边，同 select.ts）。名字照 Blender 的菜单，中文是这边先起的说法。
import type { Call } from "../../document-model/undo/index.ts";

type Dom = "point" | "edge" | "face";
/** 选相似：每种图元能比的（type = 命令那一头的名字）。 */
export const SIMILAR_MENU: Readonly<Record<Dom, readonly { readonly type: string; readonly label: string }[]>> = {
  point: [{ type: "pointNormal", label: "法线" }, { type: "pointFaces", label: "挨着的面数" }, { type: "pointEdges", label: "连着的边数" }],
  edge: [{ type: "edgeLength", label: "长度" }, { type: "edgeDirection", label: "方向" }, { type: "edgeFaces", label: "挨着的面数" }, { type: "edgeFaceAngle", label: "两面夹角" }, { type: "edgeSeam", label: "接缝" }, { type: "edgeSharp", label: "棱" }],
  face: [{ type: "faceArea", label: "面积" }, { type: "faceSides", label: "边数" }, { type: "facePerimeter", label: "周长" }, { type: "faceNormal", label: "法线" }, { type: "faceCoplanar", label: "共面" }],
};
export const DOM_LABEL: Readonly<Record<Dom, string>> = { point: "点", edge: "边", face: "面" };
export const similarCall = (guid: string, type: string): Call => ({ name: "mesh.selectSimilar", args: { guid, type } });
/** 不靠点在哪的几条（kind = 随机用哪种图元）。 */
export function extraCalls(guid: string, kind: Dom): readonly { readonly id: string; readonly label: string; readonly hint?: string; calls(): readonly Call[] }[] {
  return [
    { id: "nth", label: "隔一个取消", calls: () => [{ name: "mesh.selectNth", args: { guid, kind } }] },
    { id: "sharp", label: "尖锐边（30°）", calls: () => [{ name: "mesh.selectSharpEdges", args: { guid } }] },
    { id: "nonManifold", label: "非流形", hint: "Ctrl Shift Alt M", calls: () => [{ name: "mesh.selectNonManifold", args: { guid } }] },
    { id: "mirror", label: "镜像（X）", hint: "Ctrl Shift M", calls: () => [{ name: "mesh.selectMirror", args: { guid } }] },
    { id: "random", label: `随机一半的${DOM_LABEL[kind]}`, calls: () => [{ name: "mesh.selectRandom", args: { guid, kind, seed: crypto.getRandomValues(new Uint32Array(1))[0] >>> 1 } }] },   // seed 在点的那一刻定（每点一次换一个；只是取种子，照 random.ts 头注释用 crypto），命令照它重跑得出同样的结果
  ];
}
