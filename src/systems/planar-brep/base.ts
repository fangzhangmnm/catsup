// src/systems/planar-brep/base.ts —— planar-brep 这个系统的底座：读表，和写表的原子。
// created 2026-12-25 by Claude Code（BRep 工单第 31 刀）。道理 = ai-docs/20261222-planar-brep-engine-proposal.md 第二节。
// 底座和并点的接口以这个文件夹为准（第 32 刀收成一份，user 2026-12-25：「同意你的建议，可以并」）：同名 .d.ts 从这里引，只留还没做的。
//
// 全仓只有这个文件从开着的一段的把手（OpenTables）上读写 planar-brep 的表（user 2026-12-24 定；守卫 = test/planar-brep-base-guard.test.ts）。
// 结算机和动词开一段、把把手递给 writePlanarBrep，之后只叫这里的方法。要更快 = 在这里加一样，不在外面绕。
// 不做几何判断（距离、平、区域、相交都不看），不懂来历，不认识结构列之外任何一列的意思。
//
// 原子的标准：做完表过得了几何类型的规矩（planar-brep.ts 的 check）和行号列的规矩；只动自己那一样；前提不满足 = 抛，抛之前一格不写。
//   所以一段在哪两个原子之间关都行。都是成批的：一次给一串，先全部查过再写。合不合定义页 D3（距离、平、区域）不查，那是结算机的事。
//   所以每个写的方法分两截：先查、把要写的全部算在内存里；再写。第二截里没有会抛的判断。
// 完备：任何一份合规矩的表都能从空的用「加点、加边、换圈、设值」建出来，照反的顺序拆到空；两份只差一小块时要叫的原子的个数只跟那一小块涨。
// 代价：换圈要把变了的圈整圈交进来，所以干的活跟碰到的圈的长度涨，不只跟改动涨（元婴关段时本来也要把碰过的圈走一遍）。
// 结构列之外的列：加行填 default_value，删行清引用并交回旧值。其余由 carry 最后写。
// 加成批的原子、给复合动作写直接的实现，要带照原子写的定义和对拍，报 user。
//   对拍比的是：做出来是不是同一份几何（定义页 D7，不看行号）、交回的来历一不一样。不是逐格：照原子做会换掉一些行，直接改指的不会。
// 写的先后：先加行（被指着的表先长，指着它的后写），再改旧行，最后删行、清引用。
// 靠元婴的三条（document-model/undo/arrays.ts 文件头）：一步之内行号不变；删过的号不再发，加行从 end 往后连着发；删掉的行的格还读得到。
import type { AssetReader, Guid, OpenTable, OpenTables } from "../../document-model/asset-workpiece/index.ts";
import { ACTIVE_SELECTION_TABLE, activeSelectionOf, geometryTypeName, PLANAR_BREP_GEOMETRY_TYPE, PLANAR_BREP_GRID, type ActiveSelection } from "../../document-model/geometry-type/index.ts";
import type { ColumnSpec, ReadonlyNumbers } from "../../document-model/undo/index.ts";
import { unitEntry } from "../../utilities/units/index.ts";

export type Domain = "point" | "edge" | "corner" | "face" | "hole";
/** 三个整数的格数，绝对值不超过 L。入口查。 */
export type Grid = readonly [number, number, number];
export type Plane = readonly [Grid, Grid, Grid];
export type Segment = readonly [Grid, Grid];
/** 组的绘图轴：三根轴的交点、+X 轴上一点、XY 平面里 +Y 那一侧一点。单位是格，不强制整数。 */
export type Axes = readonly [Grid, Grid, Grid];
export type Corner = { readonly point: number; readonly next: number; readonly edge: number };
/** 一圈的主人：一张面的外圈（hole = −1），或者这张面的一个洞（洞的行）。 */
export type Owner = { readonly face: number; readonly hole: number };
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
  hole(index: number): { readonly face: number; readonly corner: number };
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
  readonly domain: string; readonly column: string; readonly index: number; readonly part: number;
  readonly of: Domain | "group"; readonly was: number;
}
/** 新圈上的一个位置：留着一个现成的角（行不变；它的点就是这个位置的点）；留着这个角的行、改指到点 to（并点用；结构列之外的格不动）；或者在这个点上新加一个角。
 *  留着的、改指的角下一个是谁、沿哪条边可以变，由底座照新圈写。 */
export type CornerSlot = { readonly keep: number } | { readonly move: number; readonly to: number } | { readonly point: number };
/** 一圈：整圈原样留着（给圈上任何一个角；可以是这一批里别的面的洞搬过来），或者照先后给每个位置。相邻两个位置的点之间要已经有边。
 *  留着的角、改指的角、整圈留着的圈，只能来自这一批里的面（faces 和 removeFaces）交出来的圈。 */
export type LoopSpec = { readonly loop: number } | { readonly corners: readonly CornerSlot[] };
/** 一张面做完之后的圈。 */
export interface FaceLoops {
  /** 现有的面；−1 = 新面（要给 outer、plane、frontClockwise）。 */
  readonly face: number;
  /** 外圈。不给 = 不变。 */
  readonly outer?: LoopSpec;
  /** 只交新增、改圈或搬来的洞。−1 新开一行，否则续用指定的旧洞行，换主人或首角也不换行。
   *  旧洞来自这批面，整批只能交一次。搬走的洞原主不用报删。没交也没删的洞原样留在原主。 */
  readonly holes?: readonly { readonly hole: number; readonly loop: LoopSpec }[];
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
  readonly corners: readonly { readonly after: number; readonly corner: number }[];
}
export interface EdgesJoined {
  /** kept = 两条边里行号小的，写着的方向不变。 */
  readonly joined: readonly { readonly kept: number; readonly removed: number; readonly corners: readonly number[] }[];
  readonly cleared: readonly Reference[];
}

/** 段里的一份。删行的原子交回 cleared：结构列之外还活着的行里指着被删的行的格，写成了 −1。
 *  同一下里一起删掉的行自己的格不清、不报（它们的格原样留着，还读得到旧值）。 */
export interface PlanarBrepWrite extends PlanarBrepRead {
  // ---- 点
  /** 加点。positions = 一个点三个格数。交回第一行（连着发）。 */
  addPoints(positions: ArrayLike<number>, group: number): number;
  movePoints(points: ArrayLike<number>, positions: ArrayLike<number>): void;
  /** 删点。还有边连着 = 抛。 */
  removePoints(points: ArrayLike<number>): readonly Reference[];
  setGroup(points: ArrayLike<number>, group: number): void;
  // ---- 边
  /** 加边。两头是同一个点、这对点已经有边（或者这一批里重了）= 抛。交回第一行。 */
  addEdges(pairs: ArrayLike<number>): number;
  /** 删边。还有角用着 = 抛（先用 setLoops 把圈改掉）。 */
  removeEdges(edges: ArrayLike<number>): readonly Reference[];
  /** 切边：一条边 edge =（a，b）照 positions 的先后（从 a 往 b；先后由叫的人定，底座不看几何）切出几个新点（归属跟 a；同一条边两头同属一个归属由结算机保证）。
   *  原来那一行留给挨着 a 的那一段；每个新点 point 带一条新边 edge =（这个新点，下一个新点或者 b）。
   *  用到这条边的每个角：圈上多出在每个新点上的角 corner，after = 切完后圈上的直接前角（可能也是新角）。顺着 a→b 走的角还挂在原来那一行上；
   *  反着 b→a 走的角改挂到挨着 b 的那条新边上，新角倒序接。每次经过分别报，桥的两次不合并。
   *  同一条边一批里只许出现一次。交回照 cuts 和各自 positions 的先后。 */
  splitEdges(cuts: readonly { readonly edge: number; readonly positions: readonly Grid[] }[]): readonly (readonly SplitPoint[])[];
  /** 并边。照输入顺序预查整批，每次看前面并完的样子，全部成立才写。joined 同序。
   *  每个点正好连两条边。去掉这个点，两条边成一条：行号小的那条留着（kept，方向不变，只换掉这一头）、另一条删掉（removed）。
   *  每次经过少一个角，首角被删则改挂到下一个留下的角。
   *  点重复、邻居之间已有边（含批内形成）、哪一圈会剩不到三个角、在这个点上掉头（进出同一条边）都抛。 */
  joinEdges(points: ArrayLike<number>): EdgesJoined;
  // ---- 圈
  /** 换圈：一批面做完之后的圈一次交齐（切开、并、搭桥、拆桥、开洞、补洞、新面、删面都是它）。只写变了的格。
   *  removeFaces = 删面和未续用的角、洞，边留着。整批先定去处再删，各旧面在 faces 和 removeFaces 合计最多一次。
   *  查过才写：每圈至少三个位置；相邻位置之间有边；留着的、改指的角每个只用一次，留着的点对得上，都来自这一批里的面；
   *  同一张面的各圈不共点。没动的圈也占着角和洞行。整圈留用与逐角留用不可重复，每圈正好一个主人。
   *  续用的面、洞行原来的首角还在它的新圈上 = 首角不动；不在了 = 用第一个位置上的角（整圈留着的 = 点名的那个角）。
   *  代价跟交进来的圈的总长涨：改一个角也要把那一圈整圈交进来（留着的写 keep）；没动的洞不用交，也不走。 */
  setLoops(faces: readonly FaceLoops[], removeFaces?: ArrayLike<number>): LoopsWritten;
  // ---- 面上的值
  /** planes = 一张面九个格数。 */
  setPlanes(faces: ArrayLike<number>, planes: ArrayLike<number>): void;
  setFrontClockwise(faces: ArrayLike<number>, values: ArrayLike<number>): void;
  // ---- 组的行（第 43 刀用）
  addGroup(axes?: Axes): number;
  /** 删组。还有点指着它就抛。其余被清掉的行号格照常交回。 */
  removeGroup(group: number): readonly Reference[];
  setAxes(group: number, axes: Axes): void;
  // ---- 结构列之外的列（只有 carry 叫；结算的各轮不叫）
  /** 没有这一列就照声明加上。已经有：存法和意思（种类、宽、of、单位、名字）一样 = 不动它，不一样 = 抛。继承规则和默认值以已经在的为准。 */
  ensureColumn(domain: Domain, spec: ColumnSpec): void;
  /** 只写非结构列。行号须合法，不能取消仍活动的图元的选中（先 setActive(null)）。 */
  write(domain: Domain, column: string, indices: ArrayLike<number>, values: ArrayLike<number>): void;
  /** 接回清过的引用（其他表指回几何的）：ref 那一格还是 −1、那一行还活着、它原来指的行这一步里删掉了、of 一致，to 是这个定义的活行。
   *  不接受结构列、活动项、重复位置。只给 carry 接回这次清过的分量，不能借此写陌生表的其他格。 */
  write(relinks: readonly { readonly ref: Reference; readonly to: number }[]): void;
  /** 非空目标须活着且已选中。 */
  setActive(active: Active): void;
}

const NAME = PLANAR_BREP_GEOMETRY_TYPE.name;
const STRUCTURE: ReadonlySet<string> = new Set(PLANAR_BREP_GEOMETRY_TYPE.truthColumns.map((c) => `${c.domain}.${c.column}`));
const isStructure = (domain: string, column: string): boolean => STRUCTURE.has(`${domain}.${column}`);
const DOMAINS: ReadonlySet<string> = new Set<Domain>(["point", "edge", "corner", "face", "hole"]);
/** 这四张表上结构列之外的列都得写继承规则（几何类型的规矩）；洞的表不归它管。 */
const NEEDS_INHERITANCE: ReadonlySet<string> = new Set<Domain>(["point", "edge", "corner", "face"]);
const { coordinateLimit, metersPerGrid } = PLANAR_BREP_GRID;
const ascending = (a: number, b: number): number => a - b;
const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
const fail = (what: string, why: string): never => { throw new Error(`${NAME}.${what}: ${why}`); };

/** 看一张表的样子：段外的一份和段里的一份照同一个样子交。 */
interface TableView {
  readonly end: number;
  alive(row: number): boolean;
  columns(): readonly ColumnSpec[];
  /** 这一列现在的整列。写了这张表就重新拿。 */
  data(column: string): ReadonlyNumbers;
  /** 这一列里指着 of 表第 row 行的每一格叫一次 each；交回 true = 不用再往下交。先后没有意思，each 里不许写。 */
  pointing(column: string, of: string, row: number, each: (row: number) => boolean | void): void;
}
interface Source {
  readonly asset: Guid;
  readonly reader: AssetReader;
  view(domain: string): TableView | undefined;
  edgeBetween(a: number, b: number): number;
}
const otherEnd = (ends: ReadonlyNumbers, edge: number, point: number): number => (ends[2 * edge] === point ? ends[2 * edge + 1] : ends[2 * edge]);

function outsideView(reader: AssetReader, asset: Guid, domain: string): TableView | undefined {
  const t = reader.table(asset, domain);
  return t && {
    get end() { return t.end; },
    alive: (row) => t.alive(row),
    columns: () => t.columns(),
    data: (column) => t.column(column),
    pointing(column, of, row, each) {
      let done = false;
      reader.referrers(asset, of, row, (d, c, from) => { if (!done && d === domain && c === column) done = each(from) === true; });
    },
  };
}
function outsideSource(reader: AssetReader, asset: Guid): Source {
  const views = new Map<string, TableView>();
  const view = (domain: string): TableView | undefined => {
    let v = views.get(domain);
    if (!v && (v = outsideView(reader, asset, domain))) views.set(domain, v);
    return v;
  };
  return {
    asset, reader, view,
    edgeBetween(a, b) {
      const E = view("edge")!, ends = E.data("point");
      let found = -1;
      E.pointing("point", "point", a, (e) => { if (otherEnd(ends, e, a) === b) { found = e; return true; } });
      return found;
    },
  };
}
function insideView(t: OpenTable): TableView {
  return {
    get end() { return t.end; },
    alive: (row) => t.alive(row),
    columns: () => t.columns(),
    data: (column) => t.column(column).data,
    pointing(column, _of, row, each) {
      const r = t.column(column).referrers!;
      for (let c = r.first(row); c !== 0; c = r.next(c)) if (each(r.row(c)) === true) return;
    },
  };
}
function insideSource(reader: AssetReader, tables: OpenTables, asset: Guid): Source {
  const views = new Map<string, TableView>();
  return {
    asset, reader,
    view(domain) {
      let v = views.get(domain);
      if (!v) { const t = tables.table(asset, domain); if (t) views.set(domain, (v = insideView(t))); }
      return v;
    },
    edgeBetween(a, b) {   // 两头轮流各走一步：先走完的那一头没找到 = 没有
      const col = tables.table(asset, "edge")!.column("point"), ends = col.data, r = col.referrers!;
      for (let x = r.first(a), y = r.first(b); x !== 0 && y !== 0; x = r.next(x), y = r.next(y)) {
        if (otherEnd(ends, r.row(x), a) === b) return r.row(x);
        if (otherEnd(ends, r.row(y), b) === a) return r.row(y);
      }
      return -1;
    },
  };
}
function needPlanarBrep(reader: AssetReader, asset: Guid): void {
  const type = geometryTypeName(reader, asset);
  if (type !== NAME) throw new Error(`${NAME}: the geometry type of ${asset} is ${JSON.stringify(type)}, not ${NAME}`);
}
/** 组的轴那一列里多少算一格（照那一列自己写的单位）。 */
function axisUnitsPerGrid(s: Source): number {
  const spec = s.view("group")!.columns().find((c) => c.name === "axes")!, unit = unitEntry(spec.unit);
  if (unit?.quantity !== "length") throw new Error(`${NAME}: the unit of group.axes ${JSON.stringify(spec.unit)} is not a registered length unit`);
  return unit.perSI * metersPerGrid;
}

function reading(s: Source): PlanarBrepRead {
  const at = (domain: string): TableView => s.view(domain)!;
  const cell = (domain: string, column: string, row: number): number => at(domain).data(column)[row];
  const triple = (d: ReadonlyNumbers, from: number): Grid => [d[from], d[from + 1], d[from + 2]];
  const pointing = (domain: string, column: string, of: string, row: number): number[] => {
    const out: number[] = [];
    at(domain).pointing(column, of, row, (from) => { out.push(from); });
    return out.sort(ascending);
  };
  const one = (domain: string, column: string, of: string, row: number): number => {
    let found = -1;
    at(domain).pointing(column, of, row, (from) => { found = from; return true; });
    return found;
  };
  return {
    asset: s.asset,
    alive(domain, index) { const t = at(domain); return Number.isInteger(index) && index >= 0 && index < t.end && t.alive(index); },
    end: (domain) => at(domain).end,
    position: (point) => triple(at("point").data("position"), 3 * point),
    group: (point) => cell("point", "group", point),
    groupHasPoints: (group) => one("point", "group", "group", group) >= 0,
    ends(edge) { const d = at("edge").data("point"); return [d[2 * edge], d[2 * edge + 1]]; },
    edgeBetween: (a, b) => s.edgeBetween(a, b),
    corner(index) { const t = at("corner"); return { point: t.data("point")[index], next: t.data("next")[index], edge: t.data("edge")[index] }; },
    previous(corner) { const c = one("corner", "next", "corner", corner); return c >= 0 ? c : fail("previous", `no corner has corner ${corner} as its next`); },
    plane(face) { const d = at("face").data("plane"), o = 9 * face; return [triple(d, o), triple(d, o + 3), triple(d, o + 6)]; },
    frontClockwise: (face) => cell("face", "front_clockwise", face) === 1,
    outer: (face) => cell("face", "corner", face),
    holes: (face) => pointing("hole", "face", "face", face),
    hole: (index) => ({ face: cell("hole", "face", index), corner: cell("hole", "corner", index) }),
    owner(corner) {
      const next = at("corner").data("next"), cap = at("corner").end;
      let c = corner;
      for (let i = 0; i < cap; i++) {
        const face = one("face", "corner", "corner", c);
        if (face >= 0) return { face, hole: -1 };
        const hole = one("hole", "corner", "corner", c);
        if (hole >= 0) return { face: cell("hole", "face", hole), hole };
        if ((c = next[c]) === corner) break;
      }
      return fail("owner", `the ring of corner ${corner} has no owner`);
    },
    edgesAt: (point) => pointing("edge", "point", "point", point),
    cornersAt: (point) => pointing("corner", "point", "point", point),
    uses: (edge) => pointing("corner", "edge", "edge", edge),
    axes(group) {
      const d = at("group").data("axes"), k = axisUnitsPerGrid(s), o = 9 * group;
      const grid = (from: number): Grid => [d[from] / k, d[from + 1] / k, d[from + 2] / k];
      return [grid(o), grid(o + 3), grid(o + 6)];
    },
    active: () => activeSelectionOf(s.reader, s.asset),
    columns: (domain) => at(domain).columns(),
    cells(domain, column, indices) {
      const spec = at(domain).columns().find((c) => c.name === column) ?? fail("cells", `${domain} has no column ${column}`);
      const w = spec.tuple_size ?? 1, d = at(domain).data(column), out = new Array<number>(indices.length * w);
      for (let i = 0; i < indices.length; i++) for (let k = 0; k < w; k++) out[i * w + k] = d[indices[i] * w + k];
      return out;
    },
  };
}

/** 段外的一份。开下一段之前有效。 */
export function readPlanarBrep(reader: AssetReader, asset: Guid): PlanarBrepRead {
  needPlanarBrep(reader, asset);
  return reading(outsideSource(reader, asset));
}

const sameColumn = (a: ColumnSpec, b: ColumnSpec): boolean =>
  a.type === b.type && (a.tuple_size ?? 1) === (b.tuple_size ?? 1) && a.store === b.store && a.of === b.of && a.unit === b.unit && JSON.stringify(a.names ?? null) === JSON.stringify(b.names ?? null);

/** 攒着要改的格：一列一批，查完一次写。 */
class Edits {
  readonly #by = new Map<string, { readonly domain: string; readonly column: string; readonly rows: number[]; readonly values: number[] }>();
  put(domain: string, column: string, row: number, ...values: readonly number[]): void {
    const key = `${domain}.${column}`;
    let x = this.#by.get(key);
    if (!x) this.#by.set(key, (x = { domain, column, rows: [], values: [] }));
    x.rows.push(row); x.values.push(...values);
  }
  write(table: (domain: string) => OpenTable): void {
    for (const x of this.#by.values()) table(x.domain).column(x.column).setMany(x.rows, x.values);
  }
}

/** 段里的一份。这一段关了就失效。
 *  reader = 这份文档的读的面：删行要清掉每一张表（含不认识的表）里指着它的格，而把手上问不到「有哪些表」，只有读的面的反查给得出来。 */
export function writePlanarBrep(reader: AssetReader, tables: OpenTables, asset: Guid): PlanarBrepWrite {
  needPlanarBrep(reader, asset);
  const source = insideSource(reader, tables, asset), read = reading(source);
  const table = (domain: string): OpenTable => tables.table(asset, domain)!;
  const data = (domain: Domain, column: string): ReadonlyNumbers => table(domain).column(column).data;

  // ---- 查
  const live = (what: string, domain: Domain | "group", row: number): number =>
    read.alive(domain, row) ? row : fail(what, `${domain} ${row} is not a live row`);
  /** 一批行号：都活着、不重复。 */
  const distinct = (what: string, domain: Domain, rows: ArrayLike<number>): number[] => {
    const out: number[] = [], seen = new Set<number>();
    for (let i = 0; i < rows.length; i++) {
      const row = live(what, domain, rows[i]);
      if (seen.has(row)) fail(what, `${domain} ${row} is given twice`);
      seen.add(row); out.push(row);
    }
    return out;
  };
  const count = (what: string, values: ArrayLike<number>, expected: number): void => {
    if (values.length !== expected) fail(what, `${values.length} numbers, expected ${expected}`);
  };
  const grids = (what: string, values: ArrayLike<number>): number[] => {
    const out = new Array<number>(values.length);
    for (let i = 0; i < values.length; i++) {
      const x = values[i];
      if (!Number.isInteger(x) || Math.abs(x) > coordinateLimit) fail(what, `${x} is not an integer grid coordinate within ±${coordinateLimit}`);
      out[i] = x;
    }
    return out;
  };
  const grid = (what: string, g: Grid): number[] => { count(what, g, 3); return grids(what, g); };
  const nine = (what: string, p: readonly [Grid, Grid, Grid]): number[] => { const flat = p.flat(); count(what, flat, 9); return flat; };
  const owning = (what: string, group: number): number => (group === -1 ? group : live(what, "group", group));
  const axesCells = (what: string, axes: Axes): number[] => {
    const k = axisUnitsPerGrid(source);
    return nine(what, axes).map((x) => (Number.isFinite(x) ? x * k : fail(what, `${x} is not a finite number`)));
  };
  const flag = (what: string, x: unknown): number => (x === true || x === 1 ? 1 : x === false || x === 0 ? 0 : fail(what, `${String(x)} is not a boolean`));

  // ---- 删行，清掉结构列之外指着它们的格（每一张表，含不认识的）。结构列里的指向，叫的人先改好
  const removeRows = (batch: readonly (readonly [Domain | "group", readonly number[]])[]): Reference[] => {
    const leaving = new Map(batch.map(([domain, rows]) => [domain as string, new Set(rows)]));
    const cleared: Reference[] = [];
    for (const [of, rows] of batch) for (const was of rows) {
      reader.referrers(asset, of, was, (domain, column, index, part) => {
        if (!isStructure(domain, column) && !leaving.get(domain)?.has(index)) cleared.push({ domain, column, index, part, of, was });
      });
    }
    cleared.sort((a, b) => byText(a.domain, b.domain) || byText(a.column, b.column) || a.index - b.index || a.part - b.part);
    for (const [domain, rows] of batch) if (rows.length) table(domain).removeRows(rows);
    for (const r of cleared) table(r.domain).column(r.column).set(r.index, -1, r.part);
    return cleared;
  };

  // ---- 点、边
  const atoms: Omit<PlanarBrepWrite, keyof PlanarBrepRead | "write"> = {
    addPoints(positions, group) {
      const cells = grids("addPoints", positions), n = cells.length / 3, to = owning("addPoints", group);
      if (!Number.isInteger(n)) fail("addPoints", `${cells.length} numbers are not groups of three`);
      return table("point").addRows(n, { position: cells, group: new Array<number>(n).fill(to) });
    },
    movePoints(points, positions) {
      const rows = distinct("movePoints", "point", points), cells = grids("movePoints", positions);
      count("movePoints", cells, 3 * rows.length);
      if (rows.length) table("point").column("position").setMany(rows, cells);
    },
    removePoints(points) {
      const rows = distinct("removePoints", "point", points);
      for (const p of rows) if (read.edgesAt(p).length) fail("removePoints", `point ${p} still has edges`);
      return removeRows([["point", rows]]);
    },
    setGroup(points, group) {
      const rows = distinct("setGroup", "point", points), to = owning("setGroup", group);
      if (rows.length) table("point").column("group").setMany(rows, rows.map(() => to));
    },
    addEdges(pairs) {
      const n = pairs.length / 2, cells: number[] = [], seen = new Map<number, Set<number>>();
      if (!Number.isInteger(n)) fail("addEdges", `${pairs.length} numbers are not pairs`);
      for (let i = 0; i < n; i++) {
        const a = live("addEdges", "point", pairs[2 * i]), b = live("addEdges", "point", pairs[2 * i + 1]), low = Math.min(a, b), high = Math.max(a, b);
        if (a === b) fail("addEdges", `an edge from point ${a} to itself`);
        if (seen.get(low)?.has(high) || read.edgeBetween(a, b) >= 0) fail("addEdges", `points ${a} and ${b} already have an edge`);
        if (!seen.has(low)) seen.set(low, new Set());
        seen.get(low)!.add(high);
        cells.push(a, b);
      }
      return table("edge").addRows(n, { point: cells });
    },
    removeEdges(edges) {
      const rows = distinct("removeEdges", "edge", edges);
      for (const e of rows) if (read.uses(e).length) fail("removeEdges", `edge ${e} is still used by corners`);
      return removeRows([["edge", rows]]);
    },

    splitEdges(cuts) {
      const what = "splitEdges", edges = distinct(what, "edge", cuts.map((c) => c.edge)), cells = cuts.map((c) => c.positions.map((g) => grid(what, g)));
      const position: number[] = [], group: number[] = [], ends: number[] = [];
      const cp: number[] = [], cn: number[] = [], ce: number[] = [], edits = new Edits();
      const firstPoint = read.end("point"), firstEdge = read.end("edge"), firstCorner = read.end("corner");
      const out = edges.map((e, i): SplitPoint[] => {
        const k = cells[i].length;
        if (!k) return [];
        const [a, b] = read.ends(e), g = read.group(a), p0 = firstPoint + group.length, e0 = firstEdge + ends.length / 2;
        for (let j = 0; j < k; j++) { position.push(...cells[i][j]); group.push(g); ends.push(p0 + j, j + 1 < k ? p0 + j + 1 : b); }
        edits.put("edge", "point", e, a, p0);
        const corners = Array.from({ length: k }, (): { after: number; corner: number }[] => []);
        for (const c of read.uses(e)) {
          const { point, next } = read.corner(c), c0 = firstCorner + cp.length, along = point === a;
          // 圈上依次多出的 k 个角：顺着走 = p0 … 最后一个，各自沿自己那条新边；反着走 = 最后一个 … p0，各自沿前一段
          for (let j = 0; j < k; j++) {
            const at = along ? j : k - 1 - j;
            cp.push(p0 + at); cn.push(j + 1 < k ? c0 + j + 1 : next); ce.push(along ? e0 + at : at ? e0 + at - 1 : e);
            corners[at].push({ after: j ? c0 + j - 1 : c, corner: c0 + j });
          }
          edits.put("corner", "next", c, c0);
          if (!along) edits.put("corner", "edge", c, e0 + k - 1);
        }
        return corners.map((at, j) => ({ point: p0 + j, edge: e0 + j, corners: at }));
      });
      if (!group.length) return out;
      table("point").addRows(group.length, { position, group });
      table("edge").addRows(ends.length / 2, { point: ends });
      if (cp.length) table("corner").addRows(cp.length, { point: cp, next: cn, edge: ce });
      edits.write(table);
      return out;
    },

    joinEdges(points) {
      const what = "joinEdges", rows = distinct(what, "point", points);
      // 在纸上照先后推演：并掉的边 → 接替它的边；留下的边现在的两头；删掉的角；改过的下一个、上一个
      const heir = new Map<number, number>(), ends = new Map<number, readonly [number, number]>(), made = new Set<string>();
      const gone = new Set<number>(), after = new Map<number, number>(), before = new Map<number, number>();
      const now = (e: number): number => { while (heir.has(e)) e = heir.get(e)!; return e; };
      const endsOf = (e: number): readonly [number, number] => ends.get(e) ?? read.ends(e);
      const nextOf = (c: number): number => after.get(c) ?? read.corner(c).next, previousOf = (c: number): number => before.get(c) ?? read.previous(c);
      const pair = (a: number, b: number): string => (a < b ? `${a}:${b}` : `${b}:${a}`);
      const joined = rows.map((p) => {
        const two = read.edgesAt(p).map(now);
        if (two.length !== 2) fail(what, `point ${p} has ${two.length} edges, expected 2`);
        const [kept, removed] = two.sort(ascending), far = (e: number): number => { const [a, b] = endsOf(e); return a === p ? b : a; };
        const x = far(kept), y = far(removed);
        if (made.has(pair(x, y)) || read.edgeBetween(x, y) >= 0) fail(what, `the neighbours ${x} and ${y} of point ${p} already have an edge`);
        const corners = read.cornersAt(p);
        for (const c of corners) {
          const before1 = previousOf(c), next = nextOf(c), next2 = nextOf(next);
          if (now(read.corner(before1).edge) === now(read.corner(c).edge)) fail(what, `corner ${c} turns back at point ${p}`);
          if (next === before1 || next2 === before1) fail(what, `the ring of corner ${c} would have fewer than 3 corners`);
          gone.add(c); after.set(before1, next); before.set(next, before1);
        }
        const [a, b] = endsOf(kept);
        ends.set(kept, a === p ? [y, b] : [a, y]);
        heir.set(removed, kept); made.add(pair(x, y));
        return { kept, removed, corners };
      });
      if (!rows.length) return { joined, cleared: [] };
      const edits = new Edits();
      for (const [e, [a, b]] of ends) if (!heir.has(e)) edits.put("edge", "point", e, a, b);
      for (const [c, next] of after) if (!gone.has(c)) edits.put("corner", "next", c, next);
      for (const e of heir.keys()) for (const c of read.uses(e)) if (!gone.has(c)) edits.put("corner", "edge", c, now(e));
      for (const c of gone) for (const [domain, owners] of [["face", table("face")], ["hole", table("hole")]] as const) {
        const r = owners.column("corner").referrers!, at = r.first(c);
        if (at === 0) continue;
        let first = nextOf(c);
        while (gone.has(first)) first = nextOf(first);
        edits.put(domain, "corner", r.row(at), first);
      }
      edits.write(table);
      return { joined, cleared: removeRows([["corner", [...gone].sort(ascending)], ["edge", [...heir.keys()].sort(ascending)], ["point", rows]]) };
    },

    // ---- 圈
    setLoops(faces, removeFaces = []) {
      const what = "setLoops", doomed = distinct(what, "face", removeFaces);
      const cp = data("corner", "point"), cn = data("corner", "next"), ce = data("corner", "edge");
      const faceCorner = data("face", "corner"), holeFace = data("hole", "face"), holeCorner = data("hole", "corner");

      // 1. 每张旧面、每个旧洞的去处：整批各一次
      const batch = new Set(doomed);
      const cells = faces.map((f) => {
        if (f.face === -1) { if (!f.outer || !f.plane || f.frontClockwise === undefined) fail(what, "a new face needs outer, plane and frontClockwise"); }
        else if (batch.has(live(what, "face", f.face))) fail(what, `face ${f.face} is given twice`);
        else batch.add(f.face);
        return { plane: f.plane && grids(what, nine(what, f.plane)), front: f.frontClockwise === undefined ? undefined : flag(what, f.frontClockwise) };
      });
      const holeStays = new Map<number, boolean>();
      const hole = (h: number, stays: boolean): void => {
        live(what, "hole", h);
        if (holeStays.has(h)) fail(what, `hole ${h} is given twice`);
        holeStays.set(h, stays);
      };
      for (const f of faces) {
        for (const { hole: h } of f.holes ?? []) if (h !== -1) { hole(h, true); if (!batch.has(holeFace[h])) fail(what, `hole ${h} belongs to face ${holeFace[h]}, which is not in this batch`); }
        for (const h of f.dropHoles ?? []) { hole(h, false); if (holeFace[h] !== f.face) fail(what, `hole ${h} belongs to face ${holeFace[h]}, not ${f.face}`); }
      }
      for (const f of doomed) for (const h of read.holes(f)) if (!holeStays.has(h)) holeStays.set(h, false);

      // 2. 这一批交出来的旧圈：角只能从这里拿。没交也没删的圈照旧占着自己的角
      const rings: number[][] = [], ringOf = new Map<number, number>();
      const release = (first: number): void => {
        const ring: number[] = [];
        let c = first;
        do { ring.push(c); ringOf.set(c, rings.length); c = cn[c]; } while (c !== first);
        rings.push(ring);
      };
      for (const f of doomed) release(faceCorner[f]);
      for (const f of faces) if (f.face !== -1 && f.outer) release(faceCorner[f.face]);
      for (const h of holeStays.keys()) release(holeCorner[h]);

      // 3. 新圈：每个位置的角（−1 = 新加）、点，和到下一个位置的边
      interface Loop { readonly rows: number[]; readonly points: readonly number[]; readonly edges: readonly number[] | null }   // edges = null：整圈原样
      const used = new Set<number>();
      const take = (c: number): number => {
        if (!ringOf.has(c)) fail(what, `corner ${c} is not on a ring this batch gives up`);
        if (used.has(c)) fail(what, `corner ${c} is used twice`);
        used.add(c);
        return c;
      };
      const planned = (spec: LoopSpec): Loop => {
        if ("loop" in spec) {
          const ring = rings[ringOf.get(spec.loop) ?? fail(what, `corner ${spec.loop} is not on a ring this batch gives up`)], k = ring.indexOf(spec.loop);
          const rows = [...ring.slice(k), ...ring.slice(0, k)].map(take);
          return { rows, points: rows.map((c) => cp[c]), edges: null };
        }
        const slots = spec.corners, n = slots.length;
        if (n < 3) fail(what, `a ring of ${n} corners, expected at least 3`);
        const rows = slots.map((s) => ("keep" in s ? take(s.keep) : "move" in s ? take(s.move) : -1));
        const points = slots.map((s, i) => ("keep" in s ? cp[rows[i]] : live(what, "point", "move" in s ? s.to : s.point)));
        const edges = rows.map((c, i) => {
          const j = (i + 1) % n, d = rows[j], p = points[i], q = points[j];
          if (c >= 0 && d >= 0 && cn[c] === d && cp[c] === p && cp[d] === q) return ce[c];   // 这一步没变
          const e = read.edgeBetween(p, q);
          return e >= 0 ? e : fail(what, `points ${p} and ${q} follow each other on a ring but have no edge`);
        });
        return { rows, points, edges };
      };
      const plans = faces.map((f) => ({ outer: f.outer && planned(f.outer), holes: (f.holes ?? []).map((h) => planned(h.loop)) }));

      // 4. 同一张面的各圈不共点：交进来的几圈互相比；这张面还有没动的圈，再看这些点上没交出来的角是谁的
      const faceOfRing = new Map<number, number>();
      const stillOn = (corner: number): number => {
        if (!faceOfRing.has(corner)) { const { face } = read.owner(corner); let c = corner; do { faceOfRing.set(c, face); c = cn[c]; } while (c !== corner); }
        return faceOfRing.get(corner)!;
      };
      faces.forEach((f, i) => {
        const loops = [plans[i].outer, ...plans[i].holes].filter((l) => l !== undefined), loopAt = new Map<number, Loop>();
        const shared = (p: number): never => fail(what, `point ${p} would be on two rings of face ${f.face}`);
        for (const l of loops) for (const p of l.points) { const was = loopAt.get(p); if (was && was !== l) shared(p); loopAt.set(p, l); }
        if (f.face === -1 || !loops.length) return;
        let still = !f.outer;
        if (!still) { const r = table("hole").column("face").referrers!; for (let c = r.first(f.face); c !== 0 && !still; c = r.next(c)) still = !holeStays.has(r.row(c)); }
        if (still) for (const p of loopAt.keys()) for (const c of read.cornersAt(p)) if (!ringOf.has(c) && stillOn(c) === f.face) shared(p);
      });

      // 5. 算好要写的：新行的号照先后往后发，旧行只记变了的格
      const edits = new Edits(), born = { point: [] as number[], next: [] as number[], edge: [] as number[] };
      let cornerEnd = read.end("corner"), faceEnd = read.end("face"), holeEnd = read.end("hole");
      const change = (domain: Domain, column: string, row: number, to: number): void => { if (data(domain, column)[row] !== to) edits.put(domain, column, row, to); };
      const settleLoop = (l: Loop): void => {
        if (!l.edges) return;
        const fresh = l.rows.map((c) => c === -1);
        fresh.forEach((is, i) => { if (is) l.rows[i] = cornerEnd++; });
        l.rows.forEach((c, i) => {
          const next = l.rows[(i + 1) % l.rows.length];
          if (fresh[i]) { born.point.push(l.points[i]); born.next.push(next); born.edge.push(l.edges![i]); }
          else { change("corner", "point", c, l.points[i]); change("corner", "next", c, next); change("corner", "edge", c, l.edges![i]); }
        });
      };
      const newFaces = { corner: [] as number[], plane: [] as number[], front_clockwise: [] as number[] }, newHoles = { face: [] as number[], corner: [] as number[] };
      const firstOf = (l: Loop, was: number): number => (l.rows.includes(was) ? was : l.rows[0]);
      const written = faces.map((f, i) => {
        const { outer, holes } = plans[i], { plane, front } = cells[i];
        for (const l of [outer, ...holes]) if (l) settleLoop(l);
        const face = f.face === -1 ? faceEnd++ : f.face;
        if (f.face === -1) { newFaces.corner.push(outer!.rows[0]); newFaces.plane.push(...plane!); newFaces.front_clockwise.push(front!); }
        else {
          if (outer) change("face", "corner", face, firstOf(outer, faceCorner[face]));
          if (plane && plane.some((x, k) => x !== data("face", "plane")[9 * face + k])) edits.put("face", "plane", face, ...plane);
          if (front !== undefined) change("face", "front_clockwise", face, front);
        }
        const holeRows = holes.map((l, j) => {
          const h = f.holes![j].hole;
          if (h === -1) { newHoles.face.push(face); newHoles.corner.push(l.rows[0]); return holeEnd++; }
          change("hole", "face", h, face); change("hole", "corner", h, firstOf(l, holeCorner[h]));
          return h;
        });
        return { face, holes: holeRows, corners: [outer, ...holes].filter((l) => l?.edges).map((l) => l!.rows) };
      });
      const removedCorners = [...ringOf.keys()].filter((c) => !used.has(c)).sort(ascending);
      const removedHoles = [...holeStays].filter(([, stays]) => !stays).map(([h]) => h).sort(ascending);

      // 6. 写
      if (born.point.length) table("corner").addRows(born.point.length, born);
      if (newFaces.corner.length) table("face").addRows(newFaces.corner.length, newFaces);
      if (newHoles.face.length) table("hole").addRows(newHoles.face.length, newHoles);
      edits.write(table);
      const cleared = removeRows([["corner", removedCorners], ["hole", removedHoles], ["face", doomed]]);
      return { faces: written.map((w) => w.face), corners: written.map((w) => w.corners), holes: written.map((w) => w.holes), removedCorners, removedHoles, cleared };
    },

    // ---- 面上的值
    setPlanes(faces, planes) {
      const rows = distinct("setPlanes", "face", faces), cells = grids("setPlanes", planes);
      count("setPlanes", cells, 9 * rows.length);
      if (rows.length) table("face").column("plane").setMany(rows, cells);
    },
    setFrontClockwise(faces, values) {
      const rows = distinct("setFrontClockwise", "face", faces);
      count("setFrontClockwise", values, rows.length);
      const cells = rows.map((_, i) => flag("setFrontClockwise", values[i]));
      if (rows.length) table("face").column("front_clockwise").setMany(rows, cells);
    },

    // ---- 组
    addGroup(axes) { const cells = axes && axesCells("addGroup", axes); return table("group").addRows(1, cells && { axes: cells }); },
    removeGroup(group) {
      live("removeGroup", "group", group);
      if (table("point").column("group").referrers!.first(group) !== 0) fail("removeGroup", `group ${group} still has points`);
      return removeRows([["group", [group]]]);
    },
    setAxes(group, axes) { live("setAxes", "group", group); table("group").column("axes").setRow(group, axesCells("setAxes", axes)); },

    // ---- 结构列之外的列
    ensureColumn(domain, spec) {
      const what = "ensureColumn", name = `${domain}.${spec.name}`;
      if (!DOMAINS.has(domain)) fail(what, `${domain} is not a table of the geometry`);
      if (isStructure(domain, spec.name)) fail(what, `${name} is a structural column`);
      const there = read.columns(domain).find((c) => c.name === spec.name);
      if (there) { if (!sameColumn(there, spec)) fail(what, `${name} is already there with another declaration`); return; }
      if (NEEDS_INHERITANCE.has(domain) && spec.inheritance === undefined) fail(what, `${name} has no inheritance`);
      if (spec.type === "index" && !tables.table(asset, spec.of!)) fail(what, `${name} is a row-number column of ${spec.of}, which is not a table here`);
      table(domain).addColumn(spec);
    },
    setActive(active) {
      const what = "setActive", kinds = ACTIVE_SELECTION_TABLE.columns, name = ACTIVE_SELECTION_TABLE.domain;
      if (active) {
        const { domain, row } = active;
        if (!kinds.some((c) => c.name === domain)) fail(what, `${domain} cannot be active`);
        live(what, domain, row);
        if (!read.columns(domain).some((c) => c.name === "selected") || data(domain, "selected")[row] !== 1) fail(what, `${domain} ${row} is not selected`);
      }
      let t = tables.table(asset, name), at = -1;
      if (t) for (let row = 0; row < t.end && at < 0; row++) if (t.alive(row)) at = row;
      if (!active && at < 0) return;   // 本来就没有
      t ??= tables.addTable(asset, name, kinds);
      const there = new Set(t.columns().map((c) => c.name));
      for (const spec of kinds) if (active && spec.name === active.domain && !there.has(spec.name)) { t.addColumn(spec); there.add(spec.name); }
      if (at < 0) at = t.addRows(1);
      for (const spec of kinds) if (there.has(spec.name)) t.column(spec.name).set(at, active && spec.name === active.domain ? active.row : -1);
    },
  };

  const writeColumn = (domain: Domain, column: string, indices: ArrayLike<number>, values: ArrayLike<number>): void => {
    const what = "write", name = `${domain}.${column}`;
    if (!DOMAINS.has(domain)) fail(what, `${domain} is not a table of the geometry`);
    if (isStructure(domain, column)) fail(what, `${name} is a structural column`);
    const spec = read.columns(domain).find((c) => c.name === column) ?? fail(what, `${domain} has no column ${column}`);
    const rows = distinct(what, domain, indices);
    count(what, values, rows.length * (spec.tuple_size ?? 1));
    if (spec.type === "index") {
      const to = tables.table(asset, spec.of!);
      for (let i = 0; i < values.length; i++) { const x = values[i]; if (x !== -1 && !(Number.isInteger(x) && x >= 0 && to && x < to.end && to.alive(x))) fail(what, `${name}: ${spec.of} ${x} is not a live row`); }
    }
    const active = column === "selected" ? read.active() : null;
    if (active?.domain === domain) rows.forEach((row, i) => { if (row === active.row && values[i] !== 1) fail(what, `${domain} ${row} is active and has to stay selected`); });
    if (rows.length) table(domain).column(column).setMany(rows, values);   // 数装不装得进这一列由元婴查，先查完再写
  };
  const relink = (links: readonly { readonly ref: Reference; readonly to: number }[]): void => {
    const what = "write", seen = new Set<string>();
    for (const { ref, to } of links) {
      const at = `${ref.domain}.${ref.column} ${ref.index}[${ref.part}]`, t = tables.table(asset, ref.domain), of = tables.table(asset, ref.of);
      if (isStructure(ref.domain, ref.column) || ref.domain === ACTIVE_SELECTION_TABLE.domain) fail(what, `${at} is not a reference to relink`);
      const spec = t?.columns().find((c) => c.name === ref.column);
      if (!t || !spec || spec.type !== "index" || spec.of !== ref.of || !of) return fail(what, `${at} is not a row-number column of ${ref.of}`);
      if (!Number.isInteger(ref.index) || ref.index < 0 || ref.index >= t.end || !t.alive(ref.index)) fail(what, `${at}: the row is not live`);
      const w = spec.tuple_size ?? 1;
      if (!Number.isInteger(ref.part) || ref.part < 0 || ref.part >= w) fail(what, `${at}: no such part`);
      if (t.column(ref.column).data[ref.index * w + ref.part] !== -1) fail(what, `${at} is not cleared`);
      if (!Number.isInteger(ref.was) || ref.was < 0 || ref.was >= of.end || of.alive(ref.was)) fail(what, `${at}: ${ref.of} ${ref.was} was not removed`);
      if (!Number.isInteger(to) || to < 0 || to >= of.end || !of.alive(to)) fail(what, `${at}: ${ref.of} ${to} is not a live row`);
      if (seen.has(at)) fail(what, `${at} is given twice`);
      seen.add(at);
    }
    for (const { ref, to } of links) table(ref.domain).column(ref.column).set(ref.index, to, ref.part);
  };
  function write(domain: Domain, column: string, indices: ArrayLike<number>, values: ArrayLike<number>): void;
  function write(relinks: readonly { readonly ref: Reference; readonly to: number }[]): void;
  function write(a: Domain | readonly { readonly ref: Reference; readonly to: number }[], column?: string, indices?: ArrayLike<number>, values?: ArrayLike<number>): void {
    if (typeof a === "string") writeColumn(a, column!, indices!, values!);
    else relink(a);
  }
  return { ...read, ...atoms, write };
}
