// src/freeform/kernel/edit-mesh.ts —— 几何引擎的接口：算法和工具读、改网格只经这里（大刀第四十六刀「几何引擎收窄·上」，施工单 ai-docs/20261121-big-knife-workorder.md 那一节；user 1.738 / 1.739）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。只有类型。
// 规矩：
//   · 接口不懂 asset：上面没有哪样东西（guid）、表、列、戳、撤销、选区、「点名写某一列」。写选区、写边的标记是登记命令那个文件里的胶水做的
//     （开实现一时另拿到写列的口和这条命令的账），算法拿不到。
//   · 四种图元：点、边、面、角（角 = 某张面上的某个顶点，n 边形面有 n 个）。一个图元 = 它那一种图元里的一个行号；角的身份就是角那张表的行号。长度一律米。
//     （面边、面的一侧——规程里的第五、六类——表里还没有，等有了再进。edited 2026-11-26 by Claude Opus 5.5，大刀第四十八刀）
//   · 两个实现：写在 asset 的表上的（edit-mesh-on-asset.ts，只有它懂 asset）、内存版（edit-mesh-in-memory.ts）。算法（src/freeform/ops/）只对着这里写。
//   · 每一下申报来历（哪一种、从谁来）；别的列填什么不归算法管。这一刀做了的都是「新长」；没做的那几个调了就抛（参数的形状等做的那一刀再定）。
//   · 成批：一次给一串，不一个一个问。

/** 只读的网格。算法和工具读几何只经它。一个图元 = 它那种图元里的一个行号。 */
export interface MeshView {
  pointAlive(p: number): boolean;
  edgeAlive(e: number): boolean;
  faceAlive(f: number): boolean;
  cornerAlive(c: number): boolean;
  /** 所有活着的点，照行号升序（2026-11-28 加，Claude Fable 5.2：按距离合并「并到没给的点上」= Blender 把整个网格的点过一遍，没给的只当目标）。
   *  随整个网格走：只有真要看全部点的操作才问。 */
  allPoints(): number[];
  /** 点在哪（米）。不是活的点 = 抛。 */
  pointAt(p: number): readonly [number, number, number];
  /** 成批：rows 里每个点三个数（米），照先后写进 out（out 至少 3 × rows.length 长）。有一个不是活的点 = 抛，out 一格不写。 */
  pointsAt(rows: ArrayLike<number>, out: Float64Array): void;
  /** 一张面的一圈点（照先后，从这张面的第一个角起）= 这一圈角各自的点。 */
  ringPoints(f: number): number[];
  /** 成批（第六十一刀丙，名字暂定）：一张面的一圈点照先后（从第一个角起）写进 out，交回几个点。不是活的面 = 0。
   *  out 放不下 = 只写放得下的那几格、照样交回个数（比 out 长 = 调的人加长了再问）。不新开数组。 */
  ringPointsInto(f: number, out: Int32Array): number;
  /** 一张面的一圈角（照先后，从这张面的第一个角起）。不是活的面 = 空。 */
  ringCorners(f: number): number[];
  /** 角在哪个点、在哪张面。不是活的角 = 抛。 */
  cornerPoint(c: number): number;
  cornerFace(c: number): number;
  /** 一条边的两个点（照它自己写的先后）。 */
  edgePoints(e: number): readonly [number, number];
  /** 这对点（不分先后）的边的行（活着的）。 */
  edgeRowsOfPair(a: number, b: number): number[];
  /** 走过这对点的面（活着的）。 */
  facesOnPair(a: number, b: number): number[];
  /** 连着这个点的边的行、用到这个点的面（活着的）。 */
  edgesOfPoint(p: number): number[];
  facesOfPoint(p: number): number[];
  /** 用着这个点的角（活着的）。 */
  cornersOfPoint(p: number): number[];
  /** 顺着角走（第六十一刀；设计第六节末）：一张面上的下一个角、上一个角；一个角 = 这张面的一条边的起点。不是活的角 = 抛。 */
  nextCorner(c: number): number;
  prevCorner(c: number): number;
  /** 隔着这个角起头的那条边、别的面上走这条边的角（照行号升序；没有邻面 = 空，非流形 = 好几个）。
   *  「绕着一个点转一圈」= c → nextCorner(cornersAcross(c)[0])。 */
  cornersAcross(c: number): number[];
  /** 这个角起头的那条边在边表里的行（这对点的第一行）；没有 = −1。 */
  cornerEdge(c: number): number;
  /** 还有活着的面或边用着这个点。 */
  pointUsed(p: number): boolean;
}

/** 做成了但有要抱怨的（跳过了几处、被夹住了）。一小块普通数据：代号加几个数。 */
export type MeshComment = { readonly code: string; readonly [k: string]: string | number };

/** 能改的网格。算法改几何只经它。每一下申报来历（哪一种、从谁来）；别的列填什么不归算法管。 */
export interface EditMesh extends MeshView {
  // 第六十一刀：「这条命令开始时的样子」（start）拿掉了——没有一个操作、一个工具读它（统筹搜过）。底座直接读写表，读到的永远是现在的样子。
  // 来历（设计第二节）：写操作的人只有三句话可说——这些点是那些点的拷贝（copyPoints）；这张新面照着那张面（how.from）；这张新面挨着那张面（how.near）。
  //   边和角从来不用说：中层照规则推，别的列照每一列自己声明的继承规则（ColumnSpec.inheritance）算。
  /** 加点（凭空）。meters = x y z 一组一组。交回新行。 */
  addPoints(meters: ArrayLike<number>): number[];
  /** 拷贝点：新点接替老点，一一对上（同一个位置、点上的列照抄）。老点之间的边、老点上的角会跟到新点上（buildFaces / addEdges 照这个推）。
   *  「谁是谁的拷贝」只在这一条命令里有效。只是位置相同、并不接替的点用 addPoints。交回新行。 */
  copyPoints(points: readonly number[]): number[];
  /** 挪点（全部原样）。meters 和 rows 一一对上，三个一组。 */
  movePoints(rows: readonly number[], meters: ArrayLike<number>): void;
  // 第 65 刀（edited 2026-11-27 by Claude Opus 5.5；user 1.920「严格按照blender做」）：「直接给面换一圈」（setRing）从这个接口拿掉了——Blender 最底下没有这一口；
  //   底座的 setRing 留着只给中层自己用（分边、分面、并面、并边、焊点、翻面在里面用它）。
  /** 建面：每一圈点一张面，每张面一圈角，缺的边补上（照环的先后、第一次见到的那一圈的方向）。
   *  how[i]：{ from: 面 } = 照着那张面（面上的列照抄，角照第二节第 3 条）；{ near: 面 } = 挨着那张面（只带「跟旁边」的列，角凭空）；不给 = 凭空。
   *  交回新面、新补的边（照先后）、每张新面的一圈角（照环的先后）。 */
  buildFaces(rings: readonly (readonly number[])[], how?: readonly (FaceHow | undefined)[]): { readonly faces: number[]; readonly edges: number[]; readonly corners: number[][] };
  /** 补边：这对点没有边的行就加一行（新长）；有了不加。交回每一对的那一行、和其中新加的。 */
  addEdges(pairs: readonly (readonly [number, number])[]): { readonly rows: number[]; readonly added: number[] };
  /** 删面：面和它的一圈角（删除）。 */
  deleteFaces(rows: readonly number[]): void;
  /** 删边：边的行（删除）。还有面走这对点 = 抛。 */
  deleteEdges(rows: readonly number[]): void;
  /** 删点（删除）。还有面或边用着它 = 抛。 */
  deletePoints(rows: readonly number[]): void;
  /** 给的这些里，没有面走的边、（这之后）没人用的点才删；交回删了谁。 */
  dropUnused(points: readonly number[], edges: readonly number[]): { readonly points: number[]; readonly edges: number[] };
  /** 翻面：一圈倒过来（第一个角 = 原来的最后一个）；角的行不变、只是先后倒过来，角上的东西跟着它的点走。 */
  flipFaces(rows: readonly number[]): void;
  /** 拆边（第 65 刀；Blender 的 bmesh_kernel_edge_separate）：每一刀 = 新加一行边，两头和 edge 一样、值照它抄（选中也抄）；corner 从 edge 摘下挂到新边上。
   *  edge 上不到两个角、corner 不挂在 edge 上 = 抛（抛之前一格不写）。交回新边，照 cuts 的先后。
   *  做完同一对点两行边：叫它的接着拆点（或别的）让两头不再一样；命令返回时还两行 = 开发时对账红。 */
  separateEdges(cuts: readonly { readonly edge: number; readonly corner: number }[]): number[];
  /** 拆点（第 65 刀；Blender 的 bmesh_kernel_vert_separate）：点上的边分成几把扇子（同一张面在这个点上的角用到的两条边在同一把里，照这个连下去；
   *  没有面的边自己一把）。一把 = 不动；多于一把：最后一把留在原来的点上，别的每把一个新点（位置和值照原来的点抄），那一把的边的那一头、角的点改到新点。
   *  交回每个输入的点一串：原来的点在前、新点跟着。 */
  separatePoints(points: readonly number[]): number[][];
  /** 拷贝边（2026-11-28，区域插入；Blender 的 BM_edge_create(v1, v2, e, BM_CREATE_NOP)）：每条照着它新加一行，两头一样、值照它抄，不查这对点有没有边。
   *  做完同一对点两行边：叫它的接着拆点 / 并点让两头不再一样；命令返回时还两行 = 开发时对账红。交回新边，照先后。 */
  copyEdges(edges: readonly number[]): number[];
  /** 并点（2026-11-28，区域插入；Blender 的 BM_vert_splice）：每一对 from 上的边那一头、角的点都换成 into，然后删掉 from；值留 into 的。
   *  两点之间有边、共一张面、有共同的邻点（并完会成同一对点两行边）= 抛（Blender 断言不共面，重边留给 BM_vert_splice_check_double 查；我们一对点只许一行边，在这里拦）。照先后做；给了不是活的点、自己并自己、同一个 from 两次 = 抛（抛之前一格不写）。 */
  splicePoints(pairs: readonly { readonly from: number; readonly into: number }[]): void;
  /** 拆角（2026-11-28，插入样板；Blender 的 BM_face_loop_separate = bmesh_kernel_unglue_region_make_vert）：把一张面在一个点上的角从邻居身上剥下来——
   *  这个角两边的边还有别的面走 = 先各自拆边（新边照老边抄）；然后这个点上还有别的边 = 新加一个点（位置和值照原来的点抄），只把这两条边和这一个角挪过去。
   *  照先后一个一个做，后一个看前一个做完的样子（同一张面的几个角可以一起给）。给了两遍、不是活的角 = 抛（抛之前一格不写）。
   *  交回每个角现在的点：没挪 = 原来的点（点上本来就只有这两条边），挪了 = 新点。 */
  separateCorners(corners: readonly number[]): number[];
  /** 做成了但有要抱怨的：记在这条命令的账上（胶水读得到）。 */
  comment(c: MeshComment): void;

  // 现成动作（第六十一刀乙；设计第四节「中层」）：成批；前提不满足就抛，抛之前一格不写。上层想「不行的跳过并说一句」先用同名的问法筛。
  // 同一批里一条边 / 一张面 / 一个点只许出现一次（后一下的前提要看前一下做完的样子，先查一遍查不出来）：要连着做就分几次调。
  /** 分边：每条边在 t 处切一刀（t 从这条边写的第一个点那头量，0 < t < 1）。原来那一行留给靠第一个点的那一半；两半都照着原边。
   *  新点「夹在两头之间」；挨着这条边的面各多一个角。交回新点（照先后）。 */
  splitEdges(cuts: readonly { readonly edge: number; readonly t: number }[]): number[];
  /** 分面：环上 a、b 两个点之间连过去（inner = 中间经过的点的位置，x y z 一组一组，从 a 往 b）。原面的行留给从 a 顺着环走到 b 的那一半；
   *  另一半是新面，照着原面；刀口的边凭空。只管拓扑、不查几何。交回新面、新补的边、新点。 */
  splitFaces(cuts: readonly SplitFaceCut[]): { readonly faces: number[]; readonly edges: number[]; readonly points: number[] };
  /** 并面（Blender 的 BM_faces_join_pair）：每条边两边的面并成一张，留行小的那张；面上的列照列属性继承规则并；被并进来的那张的角挂到留下的面上（行不变），
   *  挤在同一个点上的几个角并成一个（照规则并）。两张面共着的边全去掉——共着一串边时整串和中间的点一起去掉（2026-11-28 起；以前拒）。
   *  并成的和别的面同一圈点 = 留本来就在的那张，说一句 { code: "joinFaces.duplicate", face }。交回留下的面。 */
  joinFaces(edges: readonly number[]): number[];
  /** 并一片面（2026-11-28，溶解；Blender 的 BM_faces_join，do_del = true）：每一片（两张以上）并成一张——片的外沿连成的那一圈；
   *  片里面的边、里面的点（连着的边全在片里面）去掉。留行最小的那张，值照规则并（同并面）；圈的方向照头一条外沿边在它那张面上的方向。
   *  一张面只许在一片里。并不了（whyNotJoinFaceRegion 不空）= 抛，抛之前一格不写；几片照先后做，后一片抛了前面的已经并了（先用问法筛）。交回每片留下的面。 */
  joinFaceRegions(regions: readonly (readonly number[])[]): number[];
  /** 并边：每个正好连两条边的点去掉，两条边照规则并成一条（两头的邻居已经连着 = 并进那条现有的边；不然留行小的那条）；面上那个角删掉。
   *  照 Blender 溶解点（BM_vert_collapse_edge，kill_degenerate_faces / kill_duplicate_faces 都开）：只剩两个角的面删掉；改过的面和别的面成了同一圈点，删掉改过的那张；
   *  删了面就记一句抱怨 { code: "joinEdges.facesGone", point, degenerate, duplicate }。交回并成的边。 */
  joinEdges(points: readonly number[]): number[];
  /** 焊点（属性规程第七¾节）：每组焊成排在第一的那个点；to = "first" 落在它的位置、{ weights } 落在加权的位置。
   *  一头换了点的边还是那条边；两头焊到一起的删掉；几条焊成同一对点的并成一条。环上挨着的几个角挤成一个；环上同一个点出现两次在那里剪成几圈；
   *  不够三个角的面、和别的面同一圈点的面删掉，记进 goneFaces。环上两处焊到同一个点、那个点本来不在这张面上 = 做不出这张面，也删掉（Blender remdoubles_createface）。交回每组留下的点。 */
  weldPoints(groups: readonly WeldGroup[]): { readonly points: number[]; readonly goneFaces: readonly GoneFace[] };
  /** 这条边两边的面为什么并不了；并得了交回 ""。 */
  whyNotJoinFaces(edge: number): JoinFacesBlock | "";
  /** 这一片面为什么并不了；并得了交回 ""。 */
  whyNotJoinFaceRegion(faces: readonly number[]): JoinRegionBlock | "";
  /** 这个点的两条边为什么并不了；并得了交回 ""。 */
  whyNotJoinEdges(point: number): JoinEdgesBlock | "";
}

export interface SplitFaceCut { readonly face: number; readonly a: number; readonly b: number; readonly inner?: ArrayLike<number> }
export interface WeldGroup { readonly points: readonly number[]; readonly to: "first" | { readonly weights: readonly number[] } }
/** 焊点时没了的面：face 是它原来的行（一步之内死行的格还读得到）、ring = 焊之前的一圈点、overlaps = 和哪一张重叠。
 *  why：collapsed = 不够三个角；overlaps = 和别的面同一圈点；selfTouch = 环上两处焊到同一个点、那个点本来不在这张面上。 */
export interface GoneFace { readonly face: number; readonly why: "collapsed" | "overlaps" | "selfTouch"; readonly ring: readonly number[]; readonly overlaps?: number }
/** 并面并不了的情况：边上没有面 / 只有一张 / 多于两张 / 两张面的外沿连不成一圈（共着两段分开的边、除了共着的边还碰着别的点）。两张面绕这条边同一个方向 = 先把后一张翻过来再并（Blender BM_faces_join_pair）。 */
export type JoinFacesBlock = "looseEdge" | "borderEdge" | "manyFaces" | "facesTouchElsewhere";
/** 并一片面并不了的情况：片里有条边三张以上的面走它、或者里面的边上还有片外的面（notManifold）/ 外沿连不成正好一圈（片不连着、中间围着洞、只在一个点上碰着；badBoundary）。 */
export type JoinRegionBlock = "notManifold" | "badBoundary";
/** 并边并不了的情况：点上没有边 / 只有一条 / 多于两条 / 两条边通到同一个点 / 有一张面经过它却不走这两条边。 */
export type JoinEdgesBlock = "loosePoint" | "endPoint" | "junction" | "doubleEdge" | "faceOffEdges";

/** 建面时说的来历（设计第二节第 1 条）：照着一张面 / 挨着一张面；不给 = 凭空。 */
export type FaceHow = { readonly from: number; /** 新面不在照着的那张面上（桥接、放样长出来的）：grown 是 default_value 的角上的列照凭空办，不拿老面上的数往外推（2026-12-28 Claude Code）。 */ readonly off?: true } | { readonly near: number };
/** 并出来的一张面里的一块：命令开始时的一张老面（一圈点、那时的位置、角上宽 2 的 linear 的列那时的值）；这条命令里长出来的 = values 是空的。 */
export interface JoinedPiece { readonly points: readonly number[]; readonly positions: readonly number[]; readonly values: Readonly<Record<string, readonly (readonly number[])[]>> }
/** 这条命令里几张面并成的、现在还活着的一张面：现在这一圈角的行和位置（米，三个一组），和它是哪几块并成的（两块以上）。 */
export interface JoinedFace { readonly face: number; readonly corners: readonly number[]; readonly positions: readonly number[]; readonly pieces: readonly JoinedPiece[] }
