// look/tree.ts —— 画风的入口树：大类 → 子分类 → 子子分类 → 叶子；叶子 = 一组七条轴的值（程序里带的数据，不进文件）。
// created 2026-12-10 by Claude Opus 5.5（画风工单第 2 刀；设计 = ai-docs/20261209-look-axes-design.md 第四、五节）
//
// user 12-09：「数据上不存大类，只存几条轴；大类是界面上的起点」「轴全，我要砍的是入口」「retro sculpt都有自己的子分类和子子分类」「先文字列表吧」。
// 文件里只存轴的值（视图的 `look`），所以这棵树以后改名、重新分组都不碰存了的文件；树上的 id 只在程序里用。
// 第一版只放引擎画得出来的叶子。七片叶子的值逐项照 2026-12-10 以前渲染引擎里那张画风表（minccino/preset/index.ts，git 历史里）抄的，出处那一列也照抄；
// 改了的只有一处：Tron 的地面（以前是「和背景同色、不画」的一块地面，10-29 退了 Tron 的地格之后它只剩背景色），这里写成没有地面。
// 「我存的」（视图的 `look_presets`）不在这棵树里：它是文件里的数据，界面把它接在树的末尾。
import { ENGINE_PLAIN_LOOK, type Look, type LookMarks } from "../minccino/index.ts";

export type LookEntry =
  | { readonly kind: "group"; readonly id: string; readonly name: string; readonly children: readonly LookEntry[] }
  /** note = 选了之后的一句说明（画面上会怎样）；source = 出处（Shader 实验室哪个插件 · 哪个预设；视觉归 user 调，改值要说清改了什么）。 */
  | { readonly kind: "leaf"; readonly id: string; readonly name: string; readonly note: string; readonly source: string; readonly look: Look };

/** 选中的两路（user 10-29「纸 线稿是蓝 写实和铜和像素是红」「像素描边蓝色还是配色受不了」）：蓝 = 线稿 / 剪纸（将删红）；红 = 写实 / 铸铜 / 像素描边（将删让成橙）。 */
const BLUE: LookMarks = ENGINE_PLAIN_LOOK.marks;
const RED: LookMarks = { faceSelected: "#eda3a6", faceActive: "#e67a7f", faceHover: "#f3c2c4", edgeSelected: "#d8323a", edgeActive: "#ea8e93", pointSelected: "#d8323a", pointActive: "#ea8e93", warn: "#f08a00", keep: false, faces: "fill" };
/** 1-bit：选中 = 墨（边和别的边一样、面 = 网点：灰被抖成两色）；视图的「选中色」不换。 */
const ONEBIT_SELECTION: LookMarks = { faceSelected: "#949494", faceActive: "#646464", faceHover: "#b8b8b8", edgeSelected: "#111111", edgeActive: "#7c7c7c", pointSelected: "#111111", pointActive: "#7c7c7c", warn: "#111111", keep: true, faces: "fill" };
/** Tron：Clu 橙选中、红将删（橙是 Opus 选的，待 user 调）；视图的「选中色」不换；选中的面不涂、亮它的边（faces: edges，2026-12-10 user「边变色同意」）。 */
const TRON_SELECTION: LookMarks = { faceSelected: "#ffd2a1", faceActive: "#ffbd77", faceHover: "#ffe1c0", edgeSelected: "#ff9a2e", edgeActive: "#ffc78c", pointSelected: "#ff9a2e", pointActive: "#ffc78c", warn: "#ff4d6d", keep: true, faces: "edges" };

const P = ENGINE_PLAIN_LOOK;
/** 没上色的面照引擎的灰、不是金属、粗糙 0.6（CatsUp 的材质还没有粗糙度 / 金属度这两项）。 */
const MODEL_SURFACE = P.surface;
const NO_SCREEN = P.screen, NO_COLOR_LIMIT = { palette: null, bitsPerChannel: null, dither: "none" } as const;

/** 线稿：跟着相机的平光 + 线稿（建模时的默认看法）= 渲染引擎自己的那一份。 */
export const SKETCH_LOOK: Look = ENGINE_PLAIN_LOOK;

const PIXEL_OUTLINE: Look = {
  lighting: { kind: "unlit" }, surface: MODEL_SURFACE,
  environment: { kind: "override", background: "#fde6bd", sky: null, ground: null, occlusion: null },
  color: NO_COLOR_LIMIT, marks: RED,
  line: { sketch: true, outline: { side: "inside", color: "#1b1b1b", followBase: 1, shade: 0.25, darkSide: true, inner: true, widthPx: 1 }, glow: null },   // inside：线稿画着，描边和它合成一条
  pixel: { mode: "fill", sizePx: 3 }, screen: NO_SCREEN,
};
const ONEBIT: Look = {
  lighting: { kind: "bands", bands: 2, soft: 0, ramp: 1, contrast: 0, shadowTint: "#ffffff", azimuthDeg: 0, elevationDeg: 90 },   // 没有明暗 = 面是平涂的纸
  surface: { ...MODEL_SURFACE, kind: "override", base: "#f4f1e8" },
  environment: { kind: "override", background: "#f4f1e8", sky: null, ground: null, occlusion: null },
  color: { palette: ["#111111", "#f4f1e8"], bitsPerChannel: null, dither: "ordered-4x4" }, marks: ONEBIT_SELECTION,
  line: { sketch: true, outline: { side: "inside", color: "#111111", followBase: 0, shade: 1, darkSide: false, inner: true, widthPx: 1 }, glow: null },
  pixel: { mode: "fill", sizePx: 3 }, screen: NO_SCREEN,
};
const PAPERCUT: Look = {
  lighting: { kind: "bands", bands: 2, soft: 0.12, ramp: 1, contrast: 0.4, shadowTint: "#a7859c", azimuthDeg: -30, elevationDeg: 60 },
  surface: { ...MODEL_SURFACE, kind: "part", base: "#f2efe8" },
  environment: { kind: "override", background: "#f7efe0", sky: null, ground: "#efe4cf", occlusion: { amount: 0.8, radius: 0.8, groundRadius: 2, soft: 0 } },
  color: NO_COLOR_LIMIT, marks: BLUE,
  line: { sketch: false, outline: null, glow: null },
  pixel: { mode: "fill", sizePx: 1 }, screen: NO_SCREEN,
};
const TRON: Look = {
  // 2026-12-10（user：「tron不应该显示面啊，但是不开x光也不会透视」「完全看不见试一下，模拟矢量显示器」）：面和背面都涂成背景色、不分明暗、没有轮廓光 = 面看不见，
  //   只剩发光的线；面照旧写深度，挡住后面的线（X 光没开就不透）。以前是深蓝黑的面（#06141e / 背面 #1c0b10）+ 明暗 0.55 + 轮廓光 0.25。
  lighting: { kind: "rim", shade: 0, rim: 0, rimPower: 3, rimColor: "#3fe6ff" },
  surface: { ...MODEL_SURFACE, kind: "override", base: "#010307", back: "#010307" },
  environment: { kind: "override", background: "#010307", sky: null, ground: null, occlusion: null },
  color: NO_COLOR_LIMIT, marks: TRON_SELECTION,
  line: { sketch: false, outline: null, glow: { color: "#3fe6ff", core: 0.45, widthPx: 1, profile: 1.3, hidden: 0.12 } },
  pixel: { mode: "fill", sizePx: 3 },   // T85 user「tron的分辨率能不能别那么拉跨。先试下像素描边的分辨率」：240 行太糊 → 像素描边那档（×3）+ CRT 外观
  screen: { glow: { amount: 1.8, radius: 1.2, cap: 1.8 }, vignette: 0.55, kind: "crt-tv" },   // 辉光 1 / 0.7 → 1.8 / 1.2（2026-12-10 Opus；user「tron为什么辉光感觉不出来」：面看不见之后辉光里只剩 1 像素的线，实验室那份还有面的轮廓光和扫光带一起发光；2.4 / 1.6 的模糊开始出竖条，取这一档，待 user 调）
};
const SKY = { recipe: "sky-sea", amount: 1, exposure: 0.9, sunAzimuthDeg: 35, sunElevationDeg: 45 } as const;
const REALISTIC: Look = {
  lighting: { kind: "full" }, surface: MODEL_SURFACE,
  environment: { kind: "override", background: "#f2f0ea", sky: SKY, ground: "#9a9a96", occlusion: { amount: 1, radius: 0.5, groundRadius: 0.25, soft: 1 } },
  color: NO_COLOR_LIMIT, marks: RED,
  line: { sketch: false, outline: null, glow: null },
  pixel: { mode: "fill", sizePx: 1 }, screen: NO_SCREEN,
};
const BRONZE: Look = {
  lighting: { kind: "full" },
  surface: { kind: "override", base: "#b3804e", back: null, metal: 1, rough: 0.38, coat: 0.25, coatRough: 0.22, spec: 1, layers: [{ recipe: "sand-cast", amount: 0.5, color: "#000000" }, { recipe: "patina", amount: 0.75, color: "#3b4632" }] },   // 写实 + 涂装车间：砂铸 → 铜绿
  environment: { kind: "override", background: "#f2f0ea", sky: { ...SKY, amount: 1.1, exposure: 0.95 }, ground: "#9a9a96", occlusion: { amount: 1, radius: 0.5, groundRadius: 0.25, soft: 1 } },
  color: NO_COLOR_LIMIT, marks: RED,
  line: { sketch: false, outline: null, glow: null },
  pixel: { mode: "fill", sizePx: 1 }, screen: NO_SCREEN,
};

const leaf = (id: string, name: string, look: Look, note: string, source: string): LookEntry => ({ kind: "leaf", id, name, note, source, look });
const group = (id: string, name: string, children: readonly LookEntry[]): LookEntry => ({ kind: "group", id, name, children });

/** 入口树（第一版）。「全量」（default 的默认）、掌机、家用机等以后的叶子不在这里；全量现在落到「写实」。 */
export const LOOK_TREE: readonly LookEntry[] = [
  group("default", "default", [
    leaf("realistic", "写实", REALISTIC, "照模型上色：材质色和贴图都进底色，光是程序海天 + 太阳投影 + 世界空间遮蔽（改完模型停手约 0.25 秒后跟上）；背景是那片海天、地面浅灰；模型自己的线稿不画",
      "实验室 表面 material.js ·「写实」（colMode full、rough 0.6、spec 1、envAmt 1、envBg、aoMode 世界空间 × 1、exposure 0.9、ground #9a9a96；BASE 的 sunAz 35 / sunEl 45、metal 0）"),
    leaf("sketch", "线稿", SKETCH_LOOK, "跟着相机的平光 + 线稿（建模时的默认看法）", "CatsUp 现状（≈ 实验室「最省 · 白模」）"),
  ]),
  group("retro", "retro", [
    group("pixel", "像素", [
      leaf("pixel-outline", "像素描边", PIXEL_OUTLINE, "按 1/3 分辨率画、最近邻放大，模型外轮廓和前后错开处描一格黑线；不打光",
        "实验室 平涂 flat.js ·「像素描边」（contrast 0、pixelate 3、pixOutline、outlineTint 1、outlineShade 0.25、outlineDark；BASE 的 pixInner true、outline #1b1b1b、background #fde6bd）"),
      leaf("one-bit", "1-bit 线稿", ONEBIT, "线稿的两色版：按 1/3 分辨率画，面是纸、线和描边是墨；网格和选中的面是网点",
        "CatsUp 自己的（Opus 2026-10-29）：线稿 + 平涂纸面 + 描边那遍最后两色量化（中间调用 4×4 Bayer 网点）"),
    ]),
    group("neon", "霓虹", [
      leaf("crt-tron", "CRT Tron", TRON, "像矢量显示器：面看不见（和背景一个颜色，照样挡住后面的线），只有青色发光的边（轮廓加粗、线芯发白）；按 1/3 分辨率画、放大进 CRT 电视（扫描线、荫罩、色度横糊、四角暗）；选中的面不涂，它的边亮成 Clu 橙",
        "实验室 硬边线 tron.js ·「青 Tron · 复古」（lineColor #3fe6ff、lineWidth 1、profile 1.3、lineCore 0.45、hiddenLines 0.12、faceColor #06141e、backColor #1c0b10、shade 0.55、bloom 1.0、bloomRadius 0.7、rim 0.25、rimPower 3、background #010307、vignette 0.55、glowCap 1.8、screen crt-tv；Clu 橙 #ff9a2e 是 Opus 选的，待 user 调）"),
    ]),
  ]),
  group("sculpt", "sculpt", [
    group("paper", "纸", [
      leaf("papercut", "剪纸 · 色纸", PAPERCUT, "一件一色的色纸：每个材质一张纸、没上色的是纸白，贴图印不上去；面按朝向分明暗（光跟着相机），零件之间、贴地处叠出一层层硬边的影子；地面是纸色；模型自己的线稿不画",
        "实验室 平涂 flat.js ·「剪纸 · 色纸」（colMode part、shadowTint #a7859c、contrast 0.4、ramp 1、bands 2、soft 0.12、ao 0.8、aoSoft 0、aoRadius 0.8、aoGround 2、light −30° / 60°、background #f7efe0、ground #efe4cf；BASE 的 base #f2efe8）"),
    ]),
    group("metal", "金属", [
      leaf("bronze", "铸铜", BRONZE, "不借模型颜色的青铜：金属高光映出程序海天、太阳打出投影，缝里和凹处积着铜绿，表面有砂铸的坑洼和一层蜡；背景是那片海天、地面浅灰；模型自己的线稿不画",
        "实验室 表面 material.js ·「铸铜」（base #b3804e、metal 1、rough 0.38、pattern 9 砂铸 × 0.5、patina 0.75 #3b4632、coat 0.25 / 0.22、spec 1、envSource 程序海天 × 1.1、sunAz 35 / sunEl 45、exposure 0.95、aoMode 世界空间 × 1、ground #9a9a96）"),
    ]),
  ]),
];

/** 树上的全部叶子（深度优先，按树里的顺序）。 */
export function lookLeaves(tree: readonly LookEntry[] = LOOK_TREE): Extract<LookEntry, { kind: "leaf" }>[] {
  return tree.flatMap((e) => (e.kind === "leaf" ? [e] : lookLeaves(e.children)));
}
