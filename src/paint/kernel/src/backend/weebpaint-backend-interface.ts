// weebpaint-backend-interface —— 纯接口文件（类 .h）：契约与实现分离（提案 §3，pin 住；
// 形状变了要回写 20260808-c-headless-proposal.md）。实现体 = ./weebpaint-backend.ts。
//
// 【硬纪律】本文件全部方法只收/吐 标量 | JSON-able 对象 | TypedArray/bytes——它同时是
// 进程内 api、postMessage 协议、MCP tool schema、multiplayer 序列化面（同一把刀）。
// ViewLeaf/LayerPixels 等引擎对象**不得**出现在签名里。
//
// 事务模型（提案 §6.1，C4 普查定形）：同时最多一个 open transaction（workpiece 单令牌墙的
// 接口化身）；第二个 begin、开着期间的 undo/redo、冲突 verb → 响亮拒绝（throw）。
// dispose 时开着 → cancel 后释放（interrupt=cancel 家规）。
//
// C7 第一棒收编范围：生命周期 + 字节面 + 读面 + 层结构 verbs（LayersFace 穿接口衣）+ undo。
// C8 档口接通：**stroke 档 + filter 档均已接真实现**——stroke = StrokeSession 进程内升格（栅格域
// = inject.gl，笔 = inject.brush；两样都没有缺省，没递就抛，无头的那一份 = headless-inject.ts）；filter = adjust surrogate 的 headless
// 升格（kernel 清单 = backend/filters/index.ts，未注册 id 响亮 throw；begin 冻结源、setParams
// 从冻结源纯函数重算、commit 逐 tile diff 落层一步、cancel 无痕）。
// verbs 全清单（选区/浮层/fill/doc 几何）随后棒逐条过（§6.3 留白纪律：不提前固化）。

// ---- 读面投影（JSON-able；引擎树的标量镜像）----
export interface BackendLayerNode {
  /** id = 内存里的句柄（别的口都用它）；guid = 文件里的身份（存了再开不变；id 可以变）。 */
  id: number; guid: string; name: string; visible: boolean; opacity: number; mode: string;
  clippingMask: boolean;
  lockAlpha?: boolean;                    // 叶才有
  children?: BackendLayerNode[];          // 组才有
}
/** 读不了的节点（ORA 4 工单第 2 刀）：图层栈里占着一个位置、这一版读不了的东西。不在 layerTree() 里、不参与合成、不能画、不能改；能删（unreadableRemove）。
 *  parentId / index = 它在整个图层栈里的位置（index 从下往上数，连别的读不了的节点在内；layerTree() 的先后里没有它们）。 */
export interface BackendUnreadableNode {
  id: number; guid: string; parentId: number | null; index: number;
  why: "layer-source-not-png" | "unknown-element";
  tag: string; name: string;
  /** 它指着的文件一共多少字节（不认识的元素 = 0：这一版不知道它指着什么）。 */
  fileBytes: number;
}
export interface BackendDocInfo {
  // 2026-08-10 删过 backgroundColor（doc 无纸色）；2026-12-15 背景回来了、形状不一样：background() 另一个读口（一个颜色、一个眼睛，ORA 4 工单第 4 刀）。
  width: number; height: number;
  activeId: number | null; referenceLayerId: number | null;
  layerCount: number;                     // 叶计数（maxLayers 预算对照）
}
export interface BackendChangeEvent {
  canUndo: boolean; canRedo: boolean; isDirty: boolean;
}

// ---- 指令面返回形（标量版 OpStatus/AddLayerResult）----
export type BackendOpResult = { ok: true } | { ok: false; msg?: string };
export type BackendAddResult = { ok: true; id: number } | { ok: false; msg?: string };
/** 拆图层时一份的像素：data = 占 rect 那个矩形的整块；tiles = 一块一块的（各写各的位置，没写到的地方是空白，这时 rect 不看），大画不用为每一份摊开整个矩形。 */
export type BackendExplodePart = { name: string; data: Uint8ClampedArray } | { name: string; tiles: readonly { x: number; y: number; w: number; h: number; data: Uint8ClampedArray }[] };
export type BackendExplodeResult = { ok: true; ids: number[] } | { ok: false; msg?: string };
/** 画布上一个矩形里的像素：sRGB、不预乘、照行排。 */
export interface BackendPixels { bytes: Uint8ClampedArray; rect: { x: number; y: number; w: number; h: number } }
/** 一个图层为什么不能向下合并：bottom = 下面没有图层；merge-into-group = 正下方是组、或者读不了的节点；clipping-under = 下面那个开着剪贴蒙版而这个没开；empty-active = 这个图层是空的。 */
export type BackendMergeDownRefusal = "bottom" | "merge-into-group" | "clipping-under" | "empty-active";

// ---- 多步事务句柄（≈ WriteToken 的远程化身）----
export type StrokeId = number;
export type FilterSessionId = number;

/** ResolvedBrush 快照（begin 冻结一笔；画一半动笔=下一笔生效）。C8 钉细：**扁平 ResolvedBrush
 *  字段**（common/resolved-brush.ts，全标量）+ 可选 `mode: "brush" | "erase"`（缺省 brush）；
 *  缺字段一律 DEFAULT_CONFIG 兜底（common/current-brush-config.ts——MCP 只传 {size,color} 也出
 *  完整可画的笔）。平滑推导在 backend 内（streamline/stabilization × SMOOTH_DEFAULTS 常数，
 *  deadzone 单位 doc px）——同一快照+同一 (x,y,p,t) 序列 → 同一输出（ADR-0009 决定论）。 */
export type ResolvedBrushSnapshot = Record<string, unknown>;

export interface WeebPaintBackendInterface {
  // ── 生命周期：born-loaded，无空态无 load 方法（liminal space 结构性不存在）——
  //    换画 = 弃旧建新；load/new 的舒服语义住壳层 tab 管理器。
  dispose(): void;                        // 显式释放（undo 栈/tileset/观察者退租；幂等）
  readonly disposed: boolean;

  // ── 字节面：吐包好的 binary（加密等外包装壳再开一次包）──
  encodeOra(opts?: {
    /** 壳 sidecar（不透明携带，backend 不解释）：desk struct → .weebpaint/editor-state.json；字节 = 原样写回。 */
    editorSidecar?: object | Uint8Array;
    /** 参考目录（format 3）：`.weebpaint/references/` 下的文件原样写入（manifest.json + 字节；契约归
     *  @internal/reference-window，backend 不解释）。 */
    referenceFiles?: { path: string; bytes: Uint8Array }[];
    /** 录像两件（.weebpaint/timelapse.json + .mp4）原样写入。 */
    timelapse?: { json: string; mp4: Uint8Array } | null;
    /** zip 里没人认领的 entry（open 的 sidecar.extraEntries；不管在哪个目录），原路径原样写回。 */
    extraEntries?: { path: string; bytes: Uint8Array }[];
  }): Promise<Uint8Array>;
  exportImage(fmt: "png" | "jpg"): Promise<Uint8Array>;   // 合成→字节；jpg 经注入编码器；GL 缺席响亮失败

  // ── 读面（JSON-able 投影）──
  docInfo(): BackendDocInfo;
  layerTree(): BackendLayerNode[];        // bottom-first（与 stack.xml/decode 同序）；只有这一版读得了的图层和组
  unreadableNodes(): BackendUnreadableNode[];   // 读不了的节点（没有 = 空）
  /** 按 GUID 找节点（图层、图层组、读不了的节点都算），交回它的 id；这幅画里没有 = null。 */
  nodeIdByGuid(guid: string): number | null;
  /** 这幅画的背景：一个颜色（"#rrggbb"，可以没有）、一个眼睛。显示而且有颜色 = encodeOra 的合成图和缩略图、exportImage 最底下垫这个颜色，结果不透明。
   *  unreadColor / unreadVisibility = 文件里这一版读不了的值的原文（原样写回；合成时当没有颜色 / 不显示）。 */
  background(): { color?: string; visible: boolean; unreadColor?: string; unreadVisibility?: string };
  isDirty(): boolean;
  markSaved(): void;

  // ── 指令面：只收终值 verb；交互/手柄/多步输入 backend 绝不碰 ──
  // 层结构（LayersFace 现有面 api 化第一批；返回即入栈一步，no-op 不占步）
  layerAdd(name?: string, at?: "top"): BackendAddResult;   // 缺省 = 现在的那个节点的同一级、正上面；"top" = 整个图层栈的最上面
  /** 新建一个图层，像素照给的：rect 是画布坐标里的矩形，bytes 是矩形里逐行的 RGBA；矩形外面是空白。插在哪同 layerAdd；一步。
   *  收的是解好码的位图，不收 PNG、JPEG（解码归叫的人）。矩形不是整数、负的、伸出画布 = msg "bad-rect"；字节数不是 4 × w × h = msg "bad-bytes"
   *  （不占步、什么都不写，不替人裁）；图层满了 = msg "maxLayers"。 */
  layerAddWithPixels(pixels: BackendPixels, name?: string, at?: "top"): BackendAddResult;
  layerDuplicate(id: number): BackendAddResult;
  layerRemove(id: number): BackendOpResult;
  unreadableRemove(id: number): BackendOpResult;          // 删掉一个读不了的节点（一步撤销）
  layerMove(id: number, delta: number): BackendOpResult;
  layerMergeDown(id: number): BackendOpResult;            // 需合成注入（GL/软合成）；缺席响亮失败
  layerMergeDownRefusal(id: number): BackendMergeDownRefusal | null;   // 只问不做：能向下合并 = null；不查合成面在不在
  /** 合并全部为新层：新图层放在最上面，原来看得见的根级节点都藏起来；一步。背景不合进去；全是空白 = 空的图层。
   *  合成用注入的 compositorBytes；不在 = msg "no-gl"。图层满了 = msg "maxLayers"。 */
  layerStampAll(name: string): BackendAddResult;
  /** 一个节点（图层、组）放到某一级的第几个：parentId = 组的 id，null = 最外面一级；index = 放好之后从下往上数第几个（连读不了的节点在内）。
   *  本来就在那里 = ok，不占步；组进自己的后代、读不了的节点、出了范围 = msg "cannot move"。 */
  layerMoveTo(id: number, parentId: number | null, index: number): BackendOpResult;
  // 图层组。改组的名字、眼睛、不透明度、混合模式、剪贴蒙版 = layerSetProp；复制、同级上下移 = layerDuplicate、layerMove（图层和组都收）
  groupAdd(name?: string): BackendAddResult;                          // 空的组，放在现在的那个节点的同一级、正上面
  groupUngroup(id: number): BackendOpResult;                          // 组里的东西提到组原来的位置，组没了
  groupRemove(id: number): BackendOpResult;                           // 连里面的一起删；一个图层都不剩 = 补一个空的
  groupMoveInto(id: number, groupId: number): BackendOpResult;        // 原来在组下面的进去在最下，在上面的在最上
  groupMoveOut(id: number): BackendOpResult;                          // 组里最下面的出来在组下面，别的在组上面
  groupCollapse(id: number): BackendAddResult;                        // 把组合成一层，原地、名字和设置照组的；交回新图层的 id；合成面不在 = msg "no-gl"
  /** 把一个图层原地换成几个（按颜色拆；parts 的先后 = 从下往上，一份的像素是 rect 那个矩形里整块的，或者一块一块的 tiles）；设置照抄原来的，一步。超过图层数的上限 = msg "maxLayers"。 */
  layerExplode(id: number, parts: readonly BackendExplodePart[], rect: BackendPixels["rect"]): BackendExplodeResult;
  layerSetProp(id: number, prop: "name" | "visible" | "opacity" | "mode" | "clippingMask" | "lockAlpha", value: string | number | boolean): BackendOpResult;
  layerSetActive(id: number): boolean;
  layerClear(id: number): BackendOpResult;
  setReferenceLayer(id: number | null): BackendOpResult;
  // 背景（各一步撤销；没变 = { ok: false, msg: "unchanged" }，不占步）
  backgroundSetColor(color: string): BackendOpResult;      // "#rrggbb"；别的写法 = { ok: false, msg: "bad-color" }
  backgroundSetVisible(visible: boolean): BackendOpResult;

  // ── doc 几何（C8 MCP 验收点名 crop；其余 doc 几何 verbs 随后棒逐条过——§6.3 留白纪律）──
  // 允许负向扩张（x/y<0、w/h>doc——doc-ops v127 语义）；尺寸 1..8192（嵌入的宿主可以递别的上限）；选区随裁剪映射、persp VP 平移。
  crop(x: number, y: number, w: number, h: number): BackendOpResult;

  // ── undo（open transaction 期间 throw——令牌墙语义）──
  undo(): boolean;
  redo(): boolean;
  canUndo(): boolean;
  canRedo(): boolean;

  // ── 多步事务档口（契约 pin；进程内实现 C8 接通栅格域后落地，现在响亮 throw）──
  // stroke 档（累积真改；全部笔类共用——差异在 ResolvedBrush 快照/engineKey 内部）
  strokeBegin(leafId: number, brush: ResolvedBrushSnapshot): StrokeId;
  strokeAppend(id: StrokeId, points: Float32Array): void;   // (x,y,p,t)×N，stride=4，版本化留扩展位
  strokeEnd(id: StrokeId): boolean;                         // 平滑+栅格+bake+记账全在 backend；false=no-op
  strokeCancel(id: StrokeId): void;
  // filter 档（参数重算；原型 = filters-adjust surrogate 逐字升格）
  // wire 裁定（C7，补 §6.3 留白的两条）：①互斥归属 = **per-backend**——每 backend 自持 workpiece
  //   单令牌墙，租户即独立 doc，跨租户互斥结构上不存在（多 tab 各锁各的）。②session 超时：进程内壳
  //   无超时（收口权在 UI，挂任意长人类时间 = adjust 现语义）；远程面（MCP/Worker）断联 = cancel
  //   （interrupt=cancel 家规）——具体心跳/超时值随 C8 transport 一起定，此处只 pin 语义不 pin 数值。
  // 调色这几种（kernel.perPixel）不碰 alpha 是 0 的像素；马赛克、网点、彩色玻璃照整块算。空的图层 = throw。
  filterBegin(leafId: number, filterId: string): FilterSessionId;
  filterSetParams(id: FilterSessionId, params: Record<string, unknown>): void;
  filterCommit(id: FilterSessionId): boolean;               // false = no-op
  filterCancel(id: FilterSessionId): void;

  // ── 事件（壳/embedding 消费；返回 disposer）──
  onChange(cb: (ev: BackendChangeEvent) => void): () => void;
}
