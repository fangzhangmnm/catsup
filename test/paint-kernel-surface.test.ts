// 三维能碰画画内核的哪些口：机器查的白名单（贴图主线 1-4b，统筹 11-11：「把『三维能碰画画内核的哪些口』做成机器查的白名单……表外的 = 红……以后只许我点头才加」）。
// src/ 里（src/paint/kernel 以外）从内核 import 的每一个模块和名字都要在下面的表里。表就是「画画内核对宿主的口」那张清单的机器版；每一项写一句用途，带到期条件的写上到期条件。
// 测试不受这张表限制（统筹 11-11 审 1-4b 时定的：守卫只管 src）；测试里用到的内核名字列在最下面 TEST_ONLY，只是说明，不查。
// 依赖只有一个方向：三维用内核，内核不知道三维（内核那边的守卫 = paint-kernel-guard.test.ts 拦手改、画画仓 kernel-boundary.test.mjs 拦内核往外 import）。
// PENDING = 现在 src 里用着、统筹还没裁定的：照样放行，但每次跑都点名。
// 不进表的（统筹 11-11）：内核 0-5 公开的「上色那一遍」——三维不用了，画画仓不用为此再改，边界以这张表为准。
// created 2026-11-11 by Claude Opus 5.5 · edited by Claude Opus 5.5 2026-11-11（统筹审 1-4b 的裁定）
// edited 2026-12-10 by Claude Fable 5.2（绘制工单第 11 刀；user 12-10：新的线不继承老的白名单、守卫分两张表「白名单和词典可以」）：两张表。
//   · 老的那一张（ALLOWED）冻住，只管老目录 src/paint/（老程序自己写的画画那一层，不进新程序的包）：不再往里加名字。
//   · 新的线一张（NEW_LINE）：老目录之外碰画画内核只许经画的包装 src/paint-blob/painting.ts 一个文件；它用到的每个模块和名字列在这张表里。
//     从 12-10 现在用着的和 user 批过的起（接口提案第 6.3 节那张表 12-09「白名单可以」；第 7 刀回来多的 PaintingView、DocNode、StrokeSessionDeps，少的 stampFalloff，12-10「可以」）。
//     2026-12-17 起（绘制返工工单第 19 刀，user 批）：一张画只拿画画的一个装配根，往这张表里只许为装配根加名字，不为画画的零件加；零件的名字后面几刀一样一样拿掉。
//     往这张表里加名字 = 先问 user。老目录之外别的文件 import 内核 = 红（不管 import 的是什么）。
import { describe, it, eq } from "./runner.mjs";
const fs = (await import("node:fs" as string)) as { readFileSync(p: string, enc: string): string; readdirSync(p: string): string[]; statSync(p: string): { isDirectory(): boolean } };
const path = (await import("node:path" as string)) as { join(...p: string[]): string; dirname(p: string): string; resolve(...p: string[]): string; relative(a: string, b: string): string; sep: string };

const KERNEL = "src/paint/kernel/";
/** 统筹点过头的口：模块（相对 src/paint/kernel/）→ 名字。每一项后面一句用途。 */
const ALLOWED: Readonly<Record<string, readonly string[]>> = {
  // 一笔的手感（0-6）
  "src/backend/stroke-core.ts": ["StrokeCore", "PathPlacer", "StrokePath"],   // 1-4a 的走步、平滑、间距、渐细（和二维同一套）；PathPlacer = 三维把路落到表面上的那个口
  "src/common/resolved-brush.ts": ["ResolvedBrush", "resolveBrush"],   // 笔的设置（和二维同一套）
  "src/backend/brush.ts": ["BrushEngine"],   // 二维笔（施工单二十一第 1 刀，统筹 11-12 点头）：画布上那一笔 = 内核自己的二维笔，和画画软件同一个引擎（走步、平滑、压感、笔尖单子）；画板 openBrushStroke 里建一个、交给档口（overlay 方式）
  "src/common/smooth-defaults.ts": ["resolveSmooth"],   // 笔的跟手 / 防抖 → 平滑器参数（施工单二十 1b，内核 v0.14.86，统筹 11-12 定「平滑只有一个内核函数」）；三维传 scale 1，只在跟手或防抖不是 0 时才调（只拿函数，不拿出厂表 SMOOTH_DEFAULTS）
  // 档口和薄层的输入（0-5）
  "src/backend/stroke-session.ts": ["StrokeSession", "StrokeSessionDeps", "HostLayerInput"],   // 档口：预览、落层（一步撤销）、取消；三维把薄层交给它
  "src/backend/gl/gl-room.ts": ["HostOverlayInput", "poolCapacityForBudget"],   // HostOverlayInput = 合成时垫在那一层上的薄层；poolCapacityForBudget = 额度的口（三维只说字节数，不直接说内核的片数）
  // 只合成（0-5）
  "src/shell/gl-board.ts": ["GLBoard"],   // 只合成、不上屏
  // 几块画板合用一个图块池（施工单十九第 2 刀，内核 v0.14.85，统筹 11-12 批的形状：宿主只拿到报数和退租，池的内部不露）
  "src/backend/gl/shared-tile-pool.ts": ["createSharedTilePool", "SharedTilePool"],   // 一份文件一个合用的池（第 3 刀 boards.ts 建、换文件退租）；只用它的报数和退租
  // 只合成改到的那些格（1-4d 第 6 条，内核 v0.14.79，统筹 11-11 点头）
  "src/common/tile-geometry.ts": ["TILE_SIZE"],   // 图块边长：显卡内存清单（open-memory.ts）按它算图块池和索引小图多大（施工单十九第 1 刀）。不改读合用池的 stats.tileSize（统筹 11-12 同意留着）：开始画的面板在还没有任何画板时就要估算，那时池还不存在，为读一个常数去建池要当场占 16 MB
  "src/common/dirty-rects.ts": ["DirtyCells", "DirtyRect"],   // 脏格子位图：薄层直接标格、画板的变化史存它、渲染器拷显示图和缩小图逐级 half；外来薄层的 markChanged 报它的行段
  "src/backend/gl/gl-doc-bridge.ts": ["DocNode"],   // 合成的输入
  // 画板 = 内核的一份作品（1-3c）
  "src/backend/workpiece/painting-workpiece.ts": ["PaintingWorkpiece", "PaintingData"],   // 一张贴图的画 = 内核的一份作品；PaintingData = 灌进 / 读出的形状
  "src/backend/workpiece/layer-tree.ts": ["isGroupNode", "TreeNode"],   // 图层树的只读视图（以后图层面板要用）；「合成输入由内核自己出」记成以后动内核时顺手减的一项
  "src/backend/workpiece/painting-view.ts": ["PaintingView"],   // 档口要的那一层（档口的叶从它拿）
  "src/backend/tiles/tile-layer.ts": ["LayerPixels"],   // 落层回调的参数类型，只当类型用
  // 撤销步（0-2）
  "src/backend/workpiece/undo-stack.ts": ["StepSink", "UndoStep"],   // 步的去处（画板交给作品的那个口）；UndoStack 在 1-8a 换成 HostedSteps 时删了（测试里照用，测试不受这张表限制）
  "src/backend/workpiece/hosted-steps.ts": ["HostedSteps", "StepHost", "StepOrderError"],   // 宿主管撤销：内核封好的每一步交给三维的撤销栈（1-8a）
  // 大刀第二刀（施工单 ai-docs/20261121-big-knife-workorder.md 第二刀，统筹批 src/paint-blob/painting.ts import 内核；edited 2026-11-22 by Claude Opus 5.5）：
  //   UndoStep = 画收到的每一步的类型；StepOrderError = 翻步顺序不对（不当内核坏了）；WriteToken = 画的 begin 交回的令牌
  "src/backend/workpiece/workpiece.ts": ["WriteToken"],
  // 建在别人的画面上 / 交出贴图句柄 / 外面的图进内核的门（0-4、v0.14.75）
  "src/shell/browser-gl2-port.ts": ["BrowserGl2Port"],   // 内核的显卡接口建在渲染器的画面上
  "src/common/gl2-port.ts": ["Gl2Port", "PooledFBO", "ExternalImage", "ExternalTexture"],   // 内核显卡接口的类型；ExternalImage / ExternalTexture = wrapExternal 交薄层
  // 图块池（额度、压缩的接线）（0-3a，统筹 11-11）
  "src/backend/tiles/app-tile-pool.ts": ["appTilePool", "setTilePoolCodec", "setTilePoolLeakReporter"],   // appTilePool = 图块池（额度、压缩的接线）：开机设一次额度（池上的 setRawQuotaBytes）、空闲时压最老的、切后台全压；另两个 = 图块池的接线（编码器、泄漏上报；照画画仓 tile-jobs.ts）
  "src/backend/tiles/cpu-tile-compression.ts": ["deflateTileCodec"],   // 图块池的接线：压缩用的编码器（和画画软件同一个）
  // 画存进文件 / 读回来（1-8b，统筹 11-11 批的细则）
  "src/backend/ora.ts": ["encodeDocToOra", "paintingDataToEncodeDoc", "decodeOraToPainting"],   // 分层字节的编码（存盘）和解开（变热）：和画画软件同一份 .ora 编解码
  "src/backend/png-codec.ts": ["encodePngFromBytes"],   // 合成图编成 PNG（存盘）；冷的画显示时走浏览器自己的解码，不经内核
  // 公式的文本（笔尖边缘的曲线：GLSL 片段和同一算式的 JavaScript）
  "src/backend/gl/stamp-falloff.ts": ["stampFalloff", "STAMP_FALLOFF_GLSL"],   // 标准答案和薄层着色器用的边缘曲线（和二维同一条）
};
/** 老目录：这底下的文件照老的那一张表查；别处照新的线的那一张。 */
const OLD_DIR = "src/paint/";
/** 新的线的那一张：文件 → 模块（相对 src/paint/kernel/）→ 名字。不在这张表里的文件不许 import 内核。 */
const NEW_LINE: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> = {
  "src/paint-blob/painting.ts": {
    "src/backend/weebpaint-backend.ts": ["WeebPaintBackend"],   // 一张画只拿这一个：画画给无头、MCP、嵌入用的装配根（绘制返工工单第 19 刀，user 2026-12-17 批）
    "src/backend/workpiece/painting-workpiece.ts": ["PaintingWorkpiece", "PaintingData"],   // 两个都只当类型用（第 19 刀起真相由装配根建）：画画的真相；建一张画、拷一份出来的数据
    "src/backend/plugins/hosted-substeps.ts": ["HostedSubsteps"],   // 宿主管撤销，一步里能退回子步，落定时并成一份（绘制返工工单第 8 刀，user 2026-12-16 批；替掉直接用 HostedSteps）
    "src/backend/workpiece/undo-stack.ts": ["UndoStep"],   // 画收到的每一步的类型
    "src/backend/workpiece/painting-view.ts": ["PaintingView"],   // 只当类型用（第 19 刀起由装配根建）：哪些节点是图层、档口要的那一层
    "src/common/gl2-port.ts": ["Gl2Port", "ExternalTexture"],   // 内核的显卡接口的类型；ExternalTexture = 包进来的薄层
    "src/backend/plugins/fill-by-regions.ts": ["fillByRegions"],   // 照区号图填色（绘制返工工单第 26 刀，2026-12-17；user 批）
    "src/backend/plugins/flood-across-pieces.ts": ["floodAcrossPieces", "FLOOD_MAX_EXPAND", "FLOOD_MAX_GAP", "FloodPieces"],   // 漫延，另外挨着谁由绘制系统答（绘制工单第 72 刀，2026-12-17；user 批）
    "src/backend/plugins/warp-by-regions.ts": ["warpByRegions", "REGION_WARP_FILTERS", "REGION_WARP_KIND", "RegionWarpFilter", "RegionWarpLayer"],   // 照区号图搬 texel（绘制返工工单第 16 刀，2026-12-17；替掉照表搬的 warpByTable，user 12-17 定的方向）
    "src/common/region-map.ts": ["RegionRect"],   // 只当类型用：区号图的一个矩形（同一刀）
    "src/backend/filters/index.ts": ["getFilterKernel"],   // 调色的算法（绘制工单第 63 刀，user 2026-12-15 批）：色相 / 饱和度 / 亮度 / 对比、色彩平衡，和画画软件同一份
    "src/common/blend-modes.ts": ["BLEND_MODES"],   // 混合模式的名单（绘制工单第 88 刀，user 2026-12-16 听过之后照加）：图层的抽屉里几选一、命令查词；不手抄一份
    "src/backend/algorithms/color-cluster.ts": ["clusterColors", "partitionByNearest"],   // 按颜色拆图层（绘制工单第 64 刀，user 2026-12-15 批）：挑几种代表色、每个 texel 归最近的一种，和画画软件同一份
    "src/backend/algorithms/defringe.ts": ["defringeAlphaZero"],   // 填色的那一份（2026-12-30 导出模型的 edge padding；user 同日批）：给别的程序的图，chart 外面的格填成最近的 chart 里的格
    "src/backend/gl/stamp-falloff.ts": ["STAMP_FALLOFF_GLSL"],   // 笔尖边缘的曲线的 GLSL（绘制返工工单第 4 刀，user 2026-12-17 批）：在显卡上算笔迹缓冲用，和画画软件的笔同一条
    "src/shell/browser-gl2-port.ts": ["BrowserGl2Port"],   // 浏览器里的显卡接口：建在 app 壳递进来的画面上（系统层以下的白名单里那一样浏览器的东西，user 12-09 批）
    // 绘制工单第 23 刀（2026-12-12）：一笔的手感经画的包装过手（文件末尾的 openKernelStrokeFeel）。三个名字 user 12-12 批了（「想拿就拿」；老目录那张表上本来就有）
    "src/backend/stroke-core.ts": ["StrokeCore"],   // 一笔的手感：平滑、间距、压感、起笔收笔的渐细（和画画软件同一套）
    "src/common/resolved-brush.ts": ["resolveBrush"],   // 笔的预设 → 一笔用的设置
    "src/common/smooth-defaults.ts": ["resolveSmooth"],   // 跟手、防抖 → 平滑器的参数
    // 图块池：整页一份，不属于哪一张画，所以不在装配根上。一个接线口替掉原来的四个零件（绘制返工工单第 24 刀，2026-12-17；34.11 定的，user 批了）
    "src/backend/plugins/host-tile-pool.ts": ["openHostTilePool"],   // 装压缩、定没压的上限、报漏了的；交回压一点、占了多少
  },
};
/** 画的底座拿内核的东西只许这五种（绘制返工工单第 30 刀，2026-12-17）。加一个模块 = 说得出它是哪一种；说不出 = 画画的零件，去叫装配根，装配根上没有就在画画仓 catsup-version 补。
 *  root = 装配根；plugin = 给嵌入的宿主写的插件（src/backend/plugins/）；type = 只当类型用（守卫查写的是 import type）；algorithm = 算法和常数，不拿着画、不写画的真相；graphics = 浏览器里的显卡接口。 */
const NEW_LINE_KIND: Readonly<Record<string, "root" | "plugin" | "type" | "algorithm" | "graphics">> = {
  "src/backend/weebpaint-backend.ts": "root",
  "src/backend/plugins/hosted-substeps.ts": "plugin", "src/backend/plugins/fill-by-regions.ts": "plugin", "src/backend/plugins/flood-across-pieces.ts": "plugin", "src/backend/plugins/warp-by-regions.ts": "plugin", "src/backend/plugins/host-tile-pool.ts": "plugin",
  "src/backend/workpiece/painting-workpiece.ts": "type", "src/backend/workpiece/undo-stack.ts": "type", "src/backend/workpiece/painting-view.ts": "type", "src/common/gl2-port.ts": "type", "src/common/region-map.ts": "type",
  "src/backend/filters/index.ts": "algorithm", "src/common/blend-modes.ts": "algorithm", "src/backend/algorithms/color-cluster.ts": "algorithm", "src/backend/algorithms/defringe.ts": "algorithm", "src/backend/gl/stamp-falloff.ts": "algorithm",
  "src/backend/stroke-core.ts": "algorithm", "src/common/resolved-brush.ts": "algorithm", "src/common/smooth-defaults.ts": "algorithm",
  "src/shell/browser-gl2-port.ts": "graphics",
};
/** 待定：src 里现在用着、统筹还没裁定的（照样放行，跑的时候点名）。11-11 起清空：以后再出现表外的名字，照规矩先红、去问统筹。 */
const PENDING: Readonly<Record<string, readonly string[]>> = {};
/** 只是说明（不查）：测试里用到、src 里不用的内核名字。 */
export const TEST_ONLY: Readonly<Record<string, readonly string[]>> = {
  "src/backend/soft-gl2-port.ts": ["SoftGl2Port"],   // 不带浏览器时交薄层、走预览 / 落层 / 撤销（space-stroke-kernel、paint-board、space-vs-kernel2d）
  "src/backend/workpiece/undo-stack.ts": ["UndoStack"],   // 内核自带的栈（1-8a 起 src 不用了；space-stroke-kernel 这类老测试还用它）
  "src/backend/gl/gl-stamp.ts": ["GLStampRasterizer"],   // 对拍：三维的薄层 vs 内核二维的笔尖（space-vs-kernel2d）
};

const walk = (dir: string): string[] => fs.readdirSync(dir).flatMap((n) => { const p = path.join(dir, n); return fs.statSync(p).isDirectory() ? (p.replace(/\\/g, "/").startsWith(KERNEL.slice(0, -1)) || n === "node_modules" || n === "vendor" ? [] : walk(p)) : /\.(ts|mts|mjs)$/.test(n) ? [p] : []; });
const strip = (s: string): string => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");

/** 每一处从内核 import 的：文件、模块（相对 src/paint/kernel/）、名字。 */
function kernelImports(): { file: string; mod: string; names: string[]; typeOnly?: boolean }[] {
  const out: { file: string; mod: string; names: string[]; typeOnly?: boolean }[] = [];
  for (const f of walk("src")) {   // 只管 src（测试不受限，见头注释）
    const src = strip(fs.readFileSync(f, "utf8"));
    for (const m of src.matchAll(/import\(\s*["']([^"']+)["']\s*\)/g)) { const abs = path.relative(".", path.resolve(path.dirname(f), m[1])).replace(/\\/g, "/"); if (abs.startsWith(KERNEL)) out.push({ file: f.replace(/\\/g, "/"), mod: abs.slice(KERNEL.length), names: ["import(…)"] }); }   // 写在类型里的 import("…") 也算：表里没有「import(…)」这个名字 = 红
    for (const m of src.matchAll(/import\s+(type\s+)?(\{[^}]*\}|\*\s+as\s+\w+|\w+)?\s*(?:,\s*(\{[^}]*\}))?\s*from\s*["']([^"']+)["']/g)) {
      const spec = m[4];
      if (!spec.startsWith(".")) continue;
      const abs = path.relative(".", path.resolve(path.dirname(f), spec)).replace(/\\/g, "/");
      if (!abs.startsWith(KERNEL)) continue;
      const names = [m[2], m[3]].filter(Boolean).flatMap((g) => (g!.startsWith("{") ? g!.slice(1, -1).split(",").map((x) => x.trim().replace(/^type\s+/, "").split(/\s+as\s+/)[0]).filter(Boolean) : [g!.trim()]));
      out.push({ file: f.replace(/\\/g, "/"), mod: abs.slice(KERNEL.length), names, typeOnly: !!m[1] });
    }
  }
  return out;
}

describe("三维能碰画画内核的哪些口（白名单）", () => {
  it("src/ 里（src/paint/kernel 以外）从内核 import 的每个模块和名字都在表里（表外的 = 红）", () => {
    const bad: string[] = [], pending = new Set<string>();
    for (const { file, mod, names } of kernelImports()) for (const n of names) {
      const old = file.startsWith(OLD_DIR), table = old ? ALLOWED : NEW_LINE[file];
      if (table?.[mod]?.includes(n)) continue;
      if (old && PENDING[mod]?.includes(n)) { pending.add(`${mod} ${n}`); continue; }
      bad.push(`${file}: ${mod} → ${n}${old ? "" : table ? "（新的线的表里没有这个名字：加之前先问 user）" : "（老目录之外只有画的包装可以 import 内核）"}`);
    }
    if (pending.size) console.log(`  待定（在用、等统筹定）：${[...pending].sort().join("；")}`);
    eq(bad.join("\n"), "", "表外的口");
  });
  it("表里的模块都存在、名字都真的从那个模块导出（表不许烂）", () => {
    const missing: string[] = [];
    for (const [mod, names] of [...Object.entries({ ...PENDING, ...ALLOWED }), ...Object.values(NEW_LINE).flatMap((t) => Object.entries(t))]) {
      let src = "";
      try { src = fs.readFileSync(KERNEL + mod, "utf8"); } catch { missing.push(`${mod}（文件没了）`); continue; }
      for (const n of names) if (!new RegExp(`export\\s+(?:declare\\s+)?(?:abstract\\s+)?(?:async\\s+)?(?:class|function|const|let|interface|type|enum)\\s+${n}\\b|export\\s*\\{[^}]*\\b${n}\\b`).test(src)) missing.push(`${mod} ${n}`);
    }
    for (const [mod, names] of Object.entries(PENDING)) if (ALLOWED[mod]) for (const n of names) if (ALLOWED[mod].includes(n)) missing.push(`${mod} ${n}（两张表都有）`);
    eq(missing.join("；"), "");
  });
  it("画的底座拿的每个模块说得出是哪一种：装配根只有一个、插件住 plugins、类型只 import type；画画的零件不许有（第 30 刀）", () => {
    const bad: string[] = [], mods = new Set(Object.values(NEW_LINE).flatMap((t) => Object.keys(t)));
    for (const { file, mod, typeOnly } of kernelImports()) {
      if (file.startsWith(OLD_DIR)) continue;
      const kind = NEW_LINE_KIND[mod];
      if (!kind) bad.push(`${file}: ${mod} 没写是哪一种`);
      else if (kind === "type" && !typeOnly) bad.push(`${file}: ${mod} 只许 import type`);
      else if ((kind === "plugin") !== mod.startsWith("src/backend/plugins/")) bad.push(`${file}: ${mod} 写的是 ${kind}`);
    }
    for (const mod of Object.keys(NEW_LINE_KIND)) if (!mods.has(mod)) bad.push(`${mod}：白名单里没有了，从这张表里也拿掉`);
    eq(bad.join("\n"), ""); eq(Object.values(NEW_LINE_KIND).filter((k) => k === "root").length, 1);
  });
  it("新的线的那一张表里的每个名字都还用着（不用了的拿掉：表不许比代码宽）", () => {
    const used = new Set(kernelImports().filter((x) => !x.file.startsWith(OLD_DIR)).flatMap((x) => x.names.map((n) => `${x.file} ${x.mod} ${n}`))), idle: string[] = [];
    for (const [file, t] of Object.entries(NEW_LINE)) for (const [mod, names] of Object.entries(t)) for (const n of names) if (!used.has(`${file} ${mod} ${n}`)) idle.push(`${file}: ${mod} → ${n}`);
    eq(idle.join("；"), "");
  });
});
