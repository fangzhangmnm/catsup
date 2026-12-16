export type PoolId = string;
export type TextureId = string;
/** 一张贴图的像素：RGBA 各 8 位、sRGB、不预乘、行从上到下。rgba 是整张的；它可以是上游自己留着的那一份（下一次 texture(同一个 id) 之前有效，引擎不许改）。
 *  changed（可以不给；绘制工单第 11 刀，2026-12-10；user 12-09：「有range的话是不是能更高效一点」）：和上一次 texture(同一个 id) 交出去的那一份比，
 *  只有这个矩形里的像素不一样（w、h 是 0 = 一个都没变）。引擎手上还留着上一次那一张、大小没变 = 可以只重传这一块；不给 = 整张都当变了。 */
export interface TexturePixels {
    readonly width: number;
    readonly height: number;
    readonly rgba: Uint8Array;
    readonly changed?: {
        readonly x: number;
        readonly y: number;
        readonly w: number;
        readonly h: number;
    };
}
/** 一张已经在显卡上的贴图（绘制工单第 14 刀）：上游在引擎交出来的那块显卡画面（RenderProvider.sharedGraphics()）上自己画好的，引擎直接取样，不上传、不留第二份。
 *  onGraphics = 那块画面上的贴图对象（three 那一家 = WebGLTexture；引擎之外没有人解释它）。内容的约定和 TexturePixels 一样：RGBA 各 8 位、sRGB、不预乘、
 *  贴图的第 0 行 = 图最上面一行、和 width × height 一样大。
 *  这张贴图归上游：引擎只取样，不删、不改它的取样设置（引擎自己取每一格的正中，放大缩小都是最近的那一格）。
 *  有效到下一次 texture(同一个 id)：上游换了一张、或者同一张里的内容变了，都记进账（SceneDelta.textures），引擎再问一次。
 *  显卡画面丢了又恢复 = 引擎全部重拿，上游那时交新的。上游可以在 texture() 里用那块画面（合成）：引擎问完之后自己把记着的显卡状态作废。 */
export interface TextureOnGraphics {
    readonly width: number;
    readonly height: number;
    readonly onGraphics: unknown;
}
/** 上游给引擎的全部内容。引擎来拉；变了上游只记在开着的账上，不通知谁。 */
export interface SceneSource {
    /** 开一本账：从开账起哪几份几何、哪几份放置要重拿，记在这本账上。可以开好几本，各记各的；不用了 close。 */
    cursor(): SceneCursor;
    /** 现在要画的几何 = 放置不是零个的那些。全部重拿时用。 */
    pools(): readonly PoolId[];
    /** 一份几何的顶点数据。现算；交出去之后上游不留、不再碰。这个 asset 现在画不了 = null。 */
    geometry(pool: PoolId): PoolGeometry | null;
    /** 一份几何的全部放置。零个 = 这份几何不画了，引擎可以放掉。 */
    placements(pool: PoolId): PoolPlacements;
    /** 反查：这条路径（从根下来的部件 GUID）现在是哪一份几何的第几个放置。不在、不画 = null。 */
    placementOf(path: readonly string[]): {
        readonly pool: PoolId;
        readonly id: number;
    } | null;
    /** 一张贴图现在的像素。现在拿不到（还没准备好、读不了、不在了）= null：用到它的面照没有贴图画；准备好了上游把它记进账（SceneDelta.textures）。 */
    texture(id: TextureId): TexturePixels | TextureOnGraphics | null;
}
export interface SceneCursor {
    /** 上一次 take（或开账）到现在要重拿的。什么都没变 = 两个空的。null = 全部重拿（开账后的第一次；上游从头重算过）。
     *  放置从零个变成有、引擎手上没有这份顶点的，引擎自己拿；上游不为这个答 geometry。 */
    take(): SceneDelta | null;
    /** 不再记。之后 take 会抛。 */
    close(): void;
}
export interface SceneDelta {
    /** 顶点数据要重拿的。一样东西只出现一次。 */
    readonly geometry: readonly PoolId[];
    /** 放置要重拿的。不再画的也在这里面：重拿回来是零个。 */
    readonly placements: readonly PoolId[];
    /** 像素要重拿的贴图。引擎只管它用着的那几张。 */
    readonly textures: readonly TextureId[];
}
export interface AttrArray {
    readonly array: Float64Array | Float32Array | Int8Array | Int16Array | Uint8Array | Uint16Array;
    readonly size: number;
    readonly normalized?: boolean;
}
/** 线的 flag（按位）：低两位 = 这条边挨着几张面（3 = 三张以上）；SMOOTH = 平滑：着色上跨过它是连着的，它不是结构线（线稿里只在转成轮廓时画）；只挨着一张面的边带着它 = 不画轮廓线。
 *  不进文件，只在显示几何和引擎之间传：每一版可以变，和 src/derived-data/display-geometry/index.ts 的 LINE_FLAG_* 同值、同一个提交里改
 *  （两份值不一样 = 显示 src/workpiece-view/scene-source.ts 里那句类型上的相等编译不过）。 */
export declare const LINE_FLAG: Readonly<{
    readonly FACES: 3;
    readonly SMOOTH: 4;
}>;
export interface PoolGeometry {
    /** 三角形，每个三个顶点，不共用顶点。属性按名字带，每顶点一格。这一刀有 position（3，米，这份几何自己的坐标，双精度）和 normal（3，单精度）。位置过这道接口一律双精度；怎么变成显卡要的单精度是引擎里面的事。
     *  这份几何里面互相指的用它自己的下标（line、polygon）；face、edge、point 的行号只是对外的身份（标记、拾取），同一个行号可以出现几次，不拿它做里面的连接。 */
    readonly tris: {
        readonly count: number;
        readonly attributes: Readonly<Record<string, AttrArray>>;
        /** 每个三角形来自这份几何的哪张面（面那张表的行号）；count ÷ 3 个。 */
        readonly face: Int32Array;
        /** 每个顶点一格：从这个顶点到三角形里下一个顶点的那条边落在哪段线上 = 2 × 第几段线 + 哪一侧（0 = 那段线的 w1 那一侧，1 = w2 那一侧）；不是面的边 = −1。
         *  第几段线：小于 lines.count = lines 里的那一段；不然 = hiddenLines 里的第（它 − lines.count）段。挨着三张以上面的边上「哪一侧」不作数。不给 = 这份几何说不出来（不倒角）。 */
        readonly line?: Int32Array;
        /** 每个三角形一格：这个三角形是这份几何里第几张面（从 0 起连着数）。和 line 一起给。 */
        readonly polygon?: Int32Array;
    };
    /** 三角形按面上的材质槽号分的段（没有槽 = -1）。start、count 的单位是顶点。段按槽号从小到大。 */
    readonly groups: readonly {
        readonly slot: number;
        readonly start: number;
        readonly count: number;
    }[];
    /** 线段，一条边一段。属性按名字带，每段一格。有 a、b（各 3，双精度）、w1、w2（各 3：两侧的面里、垂直于这条边往面里的方向）、flag（1，按位，LINE_FLAG）、seam（1）。 */
    readonly lines: {
        readonly count: number;
        readonly attributes: Readonly<Record<string, AttrArray>>;
        /** 每段线来自这份几何的哪条边（边那张表的行号）；count 个。 */
        readonly edge: Int32Array;
    };
    /** 不画的线段（藏起来的边），样子和 lines 一样。引擎不画、不给标记用；只在要拓扑的时候读（三角形的 line 指得到它：倒角）。不给 = 没有。 */
    readonly hiddenLines?: {
        readonly count: number;
        readonly attributes: Readonly<Record<string, AttrArray>>;
        readonly edge: Int32Array;
    };
    /** 每张面由哪几条边围成（画风工单第 3 刀之后，2026-12-10）：面 f 的边 = edge[start[f]] 到 edge[start[f + 1] − 1]（边那张表的行号，照面上一圈的先后）；start 有「面数 + 1」格。
     *  引擎拿它画几张面围着的边（辅助几何 OverlayPlacementEdges 的 aroundFaces）。不给 = 这份几何说不出来，这样的项不画。 */
    readonly faceEdges?: {
        readonly start: Int32Array;
        readonly edge: Int32Array;
    };
    /** 点（上岸表第 102 件）：一个点一格。属性按名字带；有 position（3，米，这份几何自己的坐标，双精度）。不给 = 这份几何没有点可画。 */
    readonly points?: {
        readonly count: number;
        readonly attributes: Readonly<Record<string, AttrArray>>;
        /** 每个点是这份几何的哪一个点（点那张表的行号）；count 个。点的标记（Mark 的 rows）指的就是这个行号。 */
        readonly point: Int32Array;
    };
    /** 这份几何带着的每一行（照名字；先后不作数）：语义的名字、贴图（可以没有）、用 tris.attributes 里的哪一个 UV 属性。不给 = 没有。
     *  UV 属性（"uv:" + 列名，2，单精度）：这一行带贴图时 = 那张贴图的像素坐标（原点左上、u 往右、v 往下、整数在像素的角上）；NaN = 这个顶点的角没有位置（这张面照没有贴图画）。
     *  texels 属性（"texels:" + 列名，4，单精度存着的整数）：这个顶点的三角形在那张贴图上占着哪些像素 X0、Y0、X1、Y1，含两头，三个顶点一样。
     *    三角形里一点画哪个像素 = floor(uv) 夹在这个范围里；范围由上游照双精度的坐标算好，引擎不自己算（2026-12-16，texel 的映射第 1 刀）。
     *  哪一行画成什么是引擎的事：现在没有材质，名字是 "color" 的那一行画成面的颜色，别的行带着不画。 */
    readonly imageMapping?: readonly {
        readonly name: string;
        readonly texture?: TextureId;
        readonly uv: string;
        readonly texels: string;
    }[];
}
export interface PoolPlacements {
    readonly count: number;
    /** 每个放置是上游哪一行（上游的实例 id，只在内存里、不进文件；第五十三刀）。count 个；先后稳定：一行活着的时候，它相对别的行的先后不变（第五十四刀；新来的行可能排在任何位置）。先后 = 矩阵的先后。 */
    readonly ids: Float64Array;
    /** 世界矩阵，每个 12 个双精度（3×4 行优先）。先后 = ids 的先后。每次交回新开的数组。 */
    readonly matrices: Float64Array;
}
/** 摘要是普通的 JSON。 */
export type HeldJson = null | number | string | readonly HeldJson[] | {
    readonly [k: string]: HeldJson;
};
/** 引擎手里的全部：每份形状一行 [哪一份, 几何的摘要（拿不到 = null）, 位置表的摘要]，按哪一份排好。 */
export type Held = readonly (readonly [PoolId, HeldJson, HeldJson])[];
/** 引擎上给名单用的三样：真引擎、测试里的假引擎都有。 */
export interface HeldSource {
    /** 把账上的拿完（就是每帧开头那一下）。 */
    takeSource(): void;
    /** 全部重拿：下一次取账整个重来。 */
    refetchSource(): void;
    /** 只读：我手里每份形状的摘要（收到那份数据时顺手算好的，不留数组）。 */
    held(): Held;
}
/** 一个数组的摘要：长度 + 散列（FNV-1a，按字节）。 */
export declare function arrayDigest(a: {
    readonly length: number;
    readonly buffer: ArrayBufferLike;
    readonly byteOffset: number;
    readonly byteLength: number;
}): HeldJson;
/** 一份几何的摘要：每批各自的个数、每个属性（按名字排）的格数 / 归一化 / 摘要、行号对照的摘要、分段原样。拿不到 = null。没有点 = 不写 points 这一格。 */
export declare function geometryDigest(g: PoolGeometry | null): HeldJson;
/** 一份位置表的摘要：个数 + 矩阵的摘要。 */
export declare function placementsDigest(p: PoolPlacements): HeldJson;
