import type { AssetReader, Guid, OpenTables } from "../../document-model/asset-workpiece/index.ts";
import { type ActiveSelection } from "../../document-model/geometry-type/index.ts";
import type { ColumnSpec } from "../../document-model/undo/index.ts";
export type Domain = "point" | "edge" | "corner" | "face" | "hole";
/** 三个整数的格数，绝对值不超过 L。入口查。 */
export type Grid = readonly [number, number, number];
export type Plane = readonly [Grid, Grid, Grid];
export type Segment = readonly [Grid, Grid];
/** 组的绘图轴：三根轴的交点、+X 轴上一点、XY 平面里 +Y 那一侧一点。单位是格，不强制整数。 */
export type Axes = readonly [Grid, Grid, Grid];
export type Corner = {
    readonly point: number;
    readonly next: number;
    readonly edge: number;
};
/** 一圈的主人：一张面的外圈（hole = −1），或者这张面的一个洞（洞的行）。 */
export type Owner = {
    readonly face: number;
    readonly hole: number;
};
export type Active = ActiveSelection | null;
/** 读。不做几何判断，不懂来历。两份实现同一个样子：段外的一份读元婴的读的面，段里的一份读开着的那一段的把手。
 *  读到的是表现在的样子。index 只在这个定义、这一步之内有效。读不查活不活：这一步里删掉的行的格还读得到（元婴的规矩，arrays.ts 文件头）。
 *  反过来查的几样照行号从小到大交，先后没有别的意思：谁先谁后由结算机照格上的坐标定。 */
export interface PlanarBrepRead {
    readonly asset: Guid;
    alive(domain: Domain | "group", index: number): boolean;
    /** 行号的上界（最大的活行 + 1；这一步里删掉的号还占着）。 */
    end(domain: Domain | "group"): number;
    position(point: number): Grid;
    /** 这个点的归属：组的行号，−1 = 散几何。边看端点，面看外圈第一个角的点。 */
    group(point: number): number;
    /** 删掉组内最后一个点时一起撤组。段里只问反查的第一项。 */
    groupHasPoints(group: number): boolean;
    /** 边的两头，照它自己写的先后。 */
    ends(edge: number): readonly [number, number];
    /** 这对点之间的边；没有 = −1。段里的一份从两头轮流走，活随边少的那一头涨。 */
    edgeBetween(a: number, b: number): number;
    corner(index: number): Corner;
    /** 上一个角（next 指着它的那一个）。 */
    previous(corner: number): number;
    plane(face: number): Plane;
    frontClockwise(face: number): boolean;
    /** 外圈的第一个角。 */
    outer(face: number): number;
    /** 这张面的洞（洞的行）。 */
    holes(face: number): readonly number[];
    hole(index: number): {
        readonly face: number;
        readonly corner: number;
    };
    /** 顺着圈走到主人。代价随这一圈的角数涨；一趟要问很多角时由问的人自己记。 */
    owner(corner: number): Owner;
    edgesAt(point: number): readonly number[];
    cornersAt(point: number): readonly number[];
    /** 用到这条边的角：零个（没挨着面的边）到好几个；桥的两个方向各一个。 */
    uses(edge: number): readonly number[];
    axes(group: number): Axes;
    active(): Active;
    /** 这张表现在挂着的列的声明（真相列也在里面）。 */
    columns(domain: Domain): readonly ColumnSpec[];
    /** 按行读一列：一行 width 个数，照 indices 的先后。列不在 = 抛。 */
    cells(domain: Domain, column: string, indices: ArrayLike<number>): readonly number[];
}
/** 被清掉的一格行号列。domain 可以是不认识的表，of 是那一列声明指向的表。只报还活着的行：和被指的行同一下删掉的行，自己的格不清也不报。 */
export interface Reference {
    readonly domain: string;
    readonly column: string;
    readonly index: number;
    readonly part: number;
    readonly of: Domain | "group";
    readonly was: number;
}
/** 新圈上的一个位置：留着一个现成的角（行不变；它的点就是这个位置的点）；留着这个角的行、改指到点 to（并点用；结构列之外的格不动）；或者在这个点上新加一个角。
 *  留着的、改指的角下一个是谁、沿哪条边可以变，由底座照新圈写。 */
export type CornerSlot = {
    readonly keep: number;
} | {
    readonly move: number;
    readonly to: number;
} | {
    readonly point: number;
};
/** 一圈：整圈原样留着（给圈上任何一个角；可以是这一批里别的面的洞搬过来），或者照先后给每个位置。相邻两个位置的点之间要已经有边。
 *  留着的角、改指的角、整圈留着的圈，只能来自这一批里的面（faces 和 removeFaces）交出来的圈。 */
export type LoopSpec = {
    readonly loop: number;
} | {
    readonly corners: readonly CornerSlot[];
};
/** 一张面做完之后的圈。 */
export interface FaceLoops {
    /** 现有的面；−1 = 新面（要给 outer、plane、frontClockwise）。 */
    readonly face: number;
    /** 外圈。不给 = 不变。 */
    readonly outer?: LoopSpec;
    /** 只交新增、改圈或搬来的洞。−1 新开一行，否则续用指定的旧洞行，换主人或首角也不换行。
     *  旧洞来自这批面，整批只能交一次。搬走的洞原主不用报删。没交也没删的洞原样留在原主。 */
    readonly holes?: readonly {
        readonly hole: number;
        readonly loop: LoopSpec;
    }[];
    /** 本面要删的洞行，与续用的行不交叠。 */
    readonly dropHoles?: readonly number[];
    readonly plane?: Plane;
    readonly frontClockwise?: boolean;
}
export interface LoopsWritten {
    /** 和交进来的一一对上：这张面的行。首角还在新圈上就不动，不在了用给的第一个位置（整圈留着的 = 点名的那个角）。 */
    readonly faces: readonly number[];
    /** 每张面给了 corners 的每一圈（先外圈，再照 holes 的先后）各个位置上的角的行。 */
    readonly corners: readonly (readonly (readonly number[])[])[];
    /** 每张面与传入的 holes 一一对应，含续用的行。 */
    readonly holes: readonly (readonly number[])[];
    /** 这一批的面原来的角、洞里没有被留着的：删了。 */
    readonly removedCorners: readonly number[];
    readonly removedHoles: readonly number[];
    /** 删行本身的意思：结构列之外还指着被删的行的格写成了 −1（行号列的规矩）。 */
    readonly cleared: readonly Reference[];
}
/** 切边切出来的一个新点。edge = 从这个新点往 b 去的那一段；corners = 用到原来那条边的每个角各多出的一个。 */
export interface SplitPoint {
    readonly point: number;
    readonly edge: number;
    readonly corners: readonly {
        readonly after: number;
        readonly corner: number;
    }[];
}
export interface EdgesJoined {
    /** kept = 两条边里行号小的，写着的方向不变。 */
    readonly joined: readonly {
        readonly kept: number;
        readonly removed: number;
        readonly corners: readonly number[];
    }[];
    readonly cleared: readonly Reference[];
}
/** 段里的一份。删行的原子交回 cleared：结构列之外还活着的行里指着被删的行的格，写成了 −1。
 *  同一下里一起删掉的行自己的格不清、不报（它们的格原样留着，还读得到旧值）。 */
export interface PlanarBrepWrite extends PlanarBrepRead {
    /** 加点。positions = 一个点三个格数。交回第一行（连着发）。 */
    addPoints(positions: ArrayLike<number>, group: number): number;
    movePoints(points: ArrayLike<number>, positions: ArrayLike<number>): void;
    /** 删点。还有边连着 = 抛。 */
    removePoints(points: ArrayLike<number>): readonly Reference[];
    setGroup(points: ArrayLike<number>, group: number): void;
    /** 加边。两头是同一个点、这对点已经有边（或者这一批里重了）= 抛。交回第一行。 */
    addEdges(pairs: ArrayLike<number>): number;
    /** 删边。还有角用着 = 抛（先用 setLoops 把圈改掉）。 */
    removeEdges(edges: ArrayLike<number>): readonly Reference[];
    /** 切边：一条边 edge =（a，b）照 positions 的先后（从 a 往 b；先后由叫的人定，底座不看几何）切出几个新点（归属跟 a；同一条边两头同属一个归属由结算机保证）。
     *  原来那一行留给挨着 a 的那一段；每个新点 point 带一条新边 edge =（这个新点，下一个新点或者 b）。
     *  用到这条边的每个角：圈上多出在每个新点上的角 corner，after = 切完后圈上的直接前角（可能也是新角）。顺着 a→b 走的角还挂在原来那一行上；
     *  反着 b→a 走的角改挂到挨着 b 的那条新边上，新角倒序接。每次经过分别报，桥的两次不合并。
     *  同一条边一批里只许出现一次。交回照 cuts 和各自 positions 的先后。 */
    splitEdges(cuts: readonly {
        readonly edge: number;
        readonly positions: readonly Grid[];
    }[]): readonly (readonly SplitPoint[])[];
    /** 并边。照输入顺序预查整批，每次看前面并完的样子，全部成立才写。joined 同序。
     *  每个点正好连两条边。去掉这个点，两条边成一条：行号小的那条留着（kept，方向不变，只换掉这一头）、另一条删掉（removed）。
     *  每次经过少一个角，首角被删则改挂到下一个留下的角。
     *  点重复、邻居之间已有边（含批内形成）、哪一圈会剩不到三个角、在这个点上掉头（进出同一条边）都抛。 */
    joinEdges(points: ArrayLike<number>): EdgesJoined;
    /** 换圈：一批面做完之后的圈一次交齐（切开、并、搭桥、拆桥、开洞、补洞、新面、删面都是它）。只写变了的格。
     *  removeFaces = 删面和未续用的角、洞，边留着。整批先定去处再删，各旧面在 faces 和 removeFaces 合计最多一次。
     *  查过才写：每圈至少三个位置；相邻位置之间有边；留着的、改指的角每个只用一次，留着的点对得上，都来自这一批里的面；
     *  同一张面的各圈不共点。没动的圈也占着角和洞行。整圈留用与逐角留用不可重复，每圈正好一个主人。
     *  续用的面、洞行原来的首角还在它的新圈上 = 首角不动；不在了 = 用第一个位置上的角（整圈留着的 = 点名的那个角）。
     *  代价跟交进来的圈的总长涨：改一个角也要把那一圈整圈交进来（留着的写 keep）；没动的洞不用交，也不走。 */
    setLoops(faces: readonly FaceLoops[], removeFaces?: ArrayLike<number>): LoopsWritten;
    /** planes = 一张面九个格数。 */
    setPlanes(faces: ArrayLike<number>, planes: ArrayLike<number>): void;
    setFrontClockwise(faces: ArrayLike<number>, values: ArrayLike<number>): void;
    addGroup(axes?: Axes): number;
    /** 删组。还有点指着它就抛。其余被清掉的行号格照常交回。 */
    removeGroup(group: number): readonly Reference[];
    setAxes(group: number, axes: Axes): void;
    /** 没有这一列就照声明加上。已经有：存法和意思（种类、宽、of、单位、名字）一样 = 不动它，不一样 = 抛。继承规则和默认值以已经在的为准。 */
    ensureColumn(domain: Domain, spec: ColumnSpec): void;
    /** 只写非结构列。行号须合法，不能取消仍活动的图元的选中（先 setActive(null)）。 */
    write(domain: Domain, column: string, indices: ArrayLike<number>, values: ArrayLike<number>): void;
    /** 接回清过的引用（其他表指回几何的）：ref 那一格还是 −1、那一行还活着、它原来指的行这一步里删掉了、of 一致，to 是这个定义的活行。
     *  不接受结构列、活动项、重复位置。只给 carry 接回这次清过的分量，不能借此写陌生表的其他格。 */
    write(relinks: readonly {
        readonly ref: Reference;
        readonly to: number;
    }[]): void;
    /** 非空目标须活着且已选中。 */
    setActive(active: Active): void;
}
/** 段外的一份。开下一段之前有效。 */
export declare function readPlanarBrep(reader: AssetReader, asset: Guid): PlanarBrepRead;
/** 段里的一份。这一段关了就失效。
 *  reader = 这份文档的读的面：删行要清掉每一张表（含不认识的表）里指着它的格，而把手上问不到「有哪些表」，只有读的面的反查给得出来。 */
export declare function writePlanarBrep(reader: AssetReader, tables: OpenTables, asset: Guid): PlanarBrepWrite;
