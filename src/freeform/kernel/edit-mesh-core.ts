// src/freeform/kernel/edit-mesh-core.ts —— 中层：共用的规则和几何（第六十一刀甲；设计 ai-docs/20261127-freeform-base-provenance-and-inheritance.md 第二、三、四节）。
// created 2026-11-27 by Claude Opus 5.5（Catsup小弟）。
// edited 2026-11-28 by Claude Fable 5.2（上岸表第 14 件前一半）：加「并一片面」（joinFaceRegions，Blender 的 BM_faces_join）；并两张面改成它的两张面的情形——两张面共着一串边时，整串和中间的点一起去掉（以前拒）。
// 只写一遍，两份底座（base.ts 的 MeshBase：写在表上的、内存里的）共用。上层只认 edit-mesh.ts 那一个接口；这个文件把底座包成那个接口。
// 规矩：
//   · 来历只在这里推：写操作的人只说「拷贝」「照着」「挨着」，边和角的来历由这里照设计第二节推；每一列的值照这一列自己声明的继承规则（ColumnSpec.inheritance）算。
//     这里不认识任何列名（上岸表第 114 件，user 2026-11-30；原来按列名的那张表 provenance.ts 删了，内置列的声明在 lib/mesh/columns.ts）。
//   · 底座只给结构的读写和「反过来查」；老的问法（一对点上的边、一对点上的面、一个点上的面……）在这里从底座的问法拼出来，不另存。
//   · 值先算好，再交给底座写：抛之前一格不写。
//   · 前提各有一个主人（上岸表第 113 件，user 2026-11-30 定；ai-docs/talks/20261130-freeform-preconditions-one-owner-each.md）：
//       这里不查行活不活（外面递进来的命令层查过；读不查）、不查个数（底座留一处）、不查有限数（容器）、不查改完之后的拓扑（每条命令之后的规矩）。
//       这里只留「一次叫里同一样东西处理两遍」（同一条边切两刀、同一张面分两次、同一个点并两次……：重复来自操作自己算出来的清单，边境和规矩都看不到），
//       和各个操作自己的「做不成」（不在这张面上、两点挨着中间没东西、外沿不成一圈……）。
//   · 夹在几个之间（绘制工单第 3 刀，2026-12-09 Claude Fable 5.2）：三处——分边切出来的点和它在挨着的面上的角（两头照 t 分）；换圈、照着建面时既不在老圈上、也不是老圈上的点的拷贝的新角
//       （到老面上按这个点的位置取：权重 = 几何小库的 ringWeights；老圈的点用这条命令开始时的位置）；焊点带权重时的点和挤成一个的角（照组里的权重）。
//       每一列照自己的声明取：interpolation 是 linear = 按权重混，nearest = 取占得最多的那一个（一样多 = 先写的）。这里照旧不认识任何列名。
//   · 从老面的一条边上长出来的面（照着一张面建、每个角都照抄老角、抄来的老角不超过两个：挤出的侧面、内插的那一圈；2026-12-09）：它的角算「挨着老角新长出来的」，照每一列自己声明的 grown 办——neighbour = 抄老角，default_value = 填那一列的 default_value（列的默认值工单第二节第 7 条，2026-12-17；以前只有写了 nan 的列不抄）。
//   · correctFaceAttributes（绘制工单第 12 刀，2026-12-10 Claude Fable 5.2；Blender 的 Correct Face Attributes；讨论 ai-docs/talks/20261210-paint-12-correct-face-attributes-and-remap.md）：
//       开这一份时递的选项。开着 = 命令做完那一下（finish，命令层的 def 叫），每个被挪过的 point 上的 corner 在声明了 linear 的 attribute 上照三句规矩重新取值（finish 的注释）。
//       关着 = 值留在 corner 上（这一刀之前的样子）。操作的代码不知道这个选项；这里照旧不认识任何 attribute 的名字。
//       新记的一样 = 这条命令里新建的 face 照着哪张老 face 建的（bornFrom）。
//       开着时，上一条「从一条 edge 上长出来的 face 填 default_value」判的时刻从建 face 那一下挪到命令做完那一下：有 corner 被按位置重新取了值的 face 不算（它的 corner 不都是照抄的）。
//   · 「谁是谁的拷贝」只在这一份里记（这一条命令开一份）。换过圈的老面原来那一圈角也只记在这里（照着它建面时，第 1、2 条要对着开始时的那一圈，先换圈后建面才和先建面后换圈一样）。
import type { BaseDomain, Cell, Cells, MeshBase, RingSlot } from "./base.ts";
import type { EditMesh, FaceHow, GoneFace, JoinedFace, JoinedPiece, JoinEdgesBlock, JoinFacesBlock, JoinRegionBlock, MeshComment } from "./edit-mesh.ts";
import { ringWeights } from "../../utilities/geometry/index.ts";
import { closestOnRing, type ClosestOnRing } from "./closest-on-ring.ts";

/** 一个角，连同它那一刻指着的点。 */
interface Was { readonly c: number; readonly p: number }
/** 夹在几个之间：从哪几行来、各占多少（不用归一；占 0 的不算）。 */
interface Blend { readonly rows: readonly number[]; readonly weights: readonly number[] }
/** 一新行别的列从哪来：一行的行号 = 照抄；−1 = 凭空；Blend = 夹在几个之间。 */
type Source = number | Blend;
const pk = (a: number, b: number): string => (a < b ? `${a},${b}` : `${b},${a}`);
const asc = (a: number[]): number[] => { a.sort((x, y) => x - y); let w = 0; for (let i = 0; i < a.length; i++) if (i === 0 || a[i] !== a[i - 1]) a[w++] = a[i]; a.length = w; return a; };

/** 开这一份时递的选项。 */
export interface EditMeshOptions {
  /** 命令做完那一下，被挪过的 point 上的 corner 在声明了 linear 的 attribute 上照位置重新取值（Blender 的 Correct Face Attributes）。没给 = 不做。 */
  readonly correctFaceAttributes?: boolean;
}

/** 包一份底座。comments = 这一条命令里算法记下的抱怨。finish = 命令做完那一下叫一次（命令层叫；没开 correctFaceAttributes = 什么都不做）。 */
export function editMeshOver(b: MeshBase, prefix: string, options: EditMeshOptions = {}): { readonly mesh: EditMesh; readonly comments: readonly MeshComment[]; finish(): void; joinedFaces(): readonly JoinedFace[] } {
  const correcting = options.correctFaceAttributes === true;
  const bornFrom = new Map<number, number>();        // 这条命令里新建的 face → 它照着的那张老 face（照着的也是新建的 = 接着往回找；只在 correcting 时记）
  const grownFromEdge = new Set<number>();           // correcting 时：从老 face 的一条 edge 上长出来的 face，填不填 default_value 留到 finish 判
  // 并出来的面（2026-12-28 Claude Code，画跟着并面走）：活着的面 → 它是哪几块并成的。只并过的才有；从并出来的面上分出来的照抄一份。交给命令层（joinedFaces），这里不解释。
  interface Piece { readonly key: number; readonly points: readonly number[]; readonly values: Readonly<Record<string, readonly Cell[]>>; readonly fixed: readonly (readonly [number, number, number])[] | null }
  const piecesOf = new Map<number, readonly Piece[]>();
  const copiedFrom = new Map<number, number>();      // 这条命令里新建的 face → 它照着的那张老 face（和 bornFrom 同一个意思，不分 correcting，只给 piecesOf 用）
  const offFace = new Set<number>();                 // 这条命令里新建的 face 里，在照着的老 face 上没有地方的（从一条 edge 上长出来的、桥接的）
  const copyOf = new Map<number, number>();          // 新点 → 它接替的老点（这一条命令里）
  // 这一条命令里换过圈、翻过、删掉的老面：开始时那一圈——每个角连同它当时指着的点（角后来可能删了、改指了，所以点要当时记下，不回头问）
  const startRing = new Map<number, readonly Was[]>();
  const bornFaces = new Set<number>(), goneFaces = new Set<number>();
  const comments: MeshComment[] = [];
  const err = (what: string): never => { throw new Error(`${prefix}.${what}`); };

  // ---- 读：底座原样 + 从底座拼出来的
  const ringCorners = (f: number): number[] => {
    if (!b.faceAlive(f)) return [];
    const first = b.faceCorner(f), out = [first];
    for (let c = b.cornerNext(first); c !== first; c = b.cornerNext(c)) out.push(c);
    return out;
  };
  const ringPoints = (f: number): number[] => ringCorners(f).map((c) => b.cornerPoint(c));
  const ringWas = (f: number): Was[] => ringCorners(f).map((c) => ({ c, p: b.cornerPoint(c) }));
  /** 老面头一回换圈 / 翻 / 删之前记下开始时那一圈（这一条命令里新长的面不记：照着它就照着现在的样子）。 */
  const noteStart = (f: number, was: readonly Was[]): void => { if (!bornFaces.has(f) && !startRing.has(f)) startRing.set(f, was); };
  const edgeRowsOfPair = (x: number, y: number): number[] => b.edgesOfPoint(x).filter((e) => { const [p, q] = b.edgePoints(e); return (p === x && q === y) || (p === y && q === x); });
  /** 走这对点的角（这一对点是它起头的那条边）：在 x 起头去 y 的、在 y 起头去 x 的。 */
  const cornersOnPair = (x: number, y: number): number[] => {
    const out: number[] = [];
    for (const c of b.cornersOfPoint(x)) if (b.cornerPoint(b.cornerNext(c)) === y) out.push(c);
    for (const c of b.cornersOfPoint(y)) if (b.cornerPoint(b.cornerNext(c)) === x) out.push(c);
    return asc(out);
  };
  const facesOnPair = (x: number, y: number): number[] => asc(cornersOnPair(x, y).map((c) => b.cornerFace(c)));
  const facesOfPoint = (p: number): number[] => asc(b.cornersOfPoint(p).map((c) => b.cornerFace(c)));
  const pointUsed = (p: number): boolean => b.cornersOfPoint(p).length > 0 || b.edgesOfPoint(p).length > 0;
  const prevCorner = (c: number): number => { let x = c; for (let n = b.cornerNext(x); n !== c; n = b.cornerNext(x)) x = n; return x; };

  /** 删面（连它的角）：中层记账（这一条命令里没了的面、开始时那一圈）。重复的、已经不在的跳过。 */
  const deleteFaces = (rows: readonly number[]): void => {
    const fs = asc(rows.filter((f) => b.faceAlive(f)));
    if (!fs.length) return;
    const was = fs.map((f) => ringWas(f));
    b.deleteFaces(fs);
    fs.forEach((f, i) => { goneFaces.add(f); noteStart(f, was[i]); });
  };

  // ---- 值：照列属性继承规则算（底座不解释）
  /** 夹在几个之间，占得最多的那一行（一样多 = 先写的）；都不占 = −1。 */
  const most = (x: Blend): number => { let k = -1; for (let i = 0; i < x.rows.length; i++) if (x.weights[i] > 0 && (k < 0 || x.weights[i] > x.weights[k])) k = i; return k < 0 ? -1 : x.rows[k]; };
  /** 按权重混（占 0 的不读、不算：它是 NaN 也不带进来）。都不占 = null。 */
  const mixed = (x: Blend, cell: (row: number) => Cell, width: number): Cell | null => {
    let total = 0;
    for (const wt of x.weights) if (wt !== 0) total += wt;
    if (!(total !== 0)) return null;
    const out = new Array<number>(width).fill(0);
    x.rows.forEach((r, i) => { const wt = x.weights[i]; if (wt === 0) return; const v = cell(r); for (let k = 0; k < width; k++) out[k] += (wt / total) * v[k]; });
    return out;
  };
  /** 新行的别的列：每一新行一个来处（Source）和「挨着谁」（−1 = 没有）。抄 = 每一列照抄；凭空 = 规则写了「跟旁边」的列抄旁边那一个、别的填那一列的 default_value；
   *  夹在几个之间 = 这一列写了 linear 的按权重混，nearest 的抄占得最多的那一行。 */
  /** fromEdge（可以不给）= 这几个新行是照着一张面、从它的一条边上长出来的面的角（下面 build 里判）：挨着老角新长出来的——grown 是 neighbour 的列抄老角，是 default_value 的列在这几行上照凭空办。 */
  const cellsFor = (d: BaseDomain, from: readonly Source[], near: readonly number[], fromEdge?: ReadonlySet<number>): Cells | undefined => {
    const cols = b.columnsOf(d);
    if (!cols.length || !from.length) return undefined;
    const out: Record<string, Cell[]> = {};
    for (const col of cols) {
      const rule = col.inheritance, linear = rule.interpolation === "linear";
      // 每一新行在这一列上：一行的行号（照抄）/ −1（凭空）/ Blend（要混）
      const src = from.map((s, i): Source => (rule.grown === "default_value" && fromEdge?.has(i) ? -1 : typeof s !== "number" ? (linear ? s : most(s)) : s >= 0 ? s : rule.grown === "neighbour" ? near[i] : -1));
      const want = new Set<number>();
      for (const s of src) { if (typeof s === "number") { if (s >= 0) want.add(s); } else s.rows.forEach((r, i) => { if (s.weights[i] !== 0) want.add(r); }); }
      const rows = [...want], got = new Map<number, Cell>();
      if (rows.length) b.readCells(d, col.name, rows).forEach((v, i) => got.set(rows[i], v));
      const empty = col.default;
      const cells = src.map((s) => (typeof s !== "number" ? mixed(s, (r) => got.get(r) ?? empty, col.width) ?? empty : s >= 0 ? got.get(s) ?? empty : empty));
      if (cells.some((v) => v !== empty)) out[col.name] = cells;
    }
    return out;
  };
  // ---- 到老面上按位置取（设计第二节第 3 条第 3 种、第 6 条）
  let cornerColumns: boolean | null = null;   // 角上有没有六列之外的列：没有 = 下面这一段整个不做（记位置、算权重都省掉）
  const hasCornerColumns = (): boolean => (cornerColumns ??= b.columnsOf("corner").length > 0);
  const startAt = new Map<number, readonly [number, number, number]>();   // 这条命令里挪过的点 → 它开始时的位置（没挪过的不记：现在的位置就是）
  const noteMoved = (rows: readonly number[]): void => {
    if (!hasCornerColumns()) return;
    const fresh = rows.filter((p) => !startAt.has(p));
    if (!fresh.length) return;
    const at = new Float64Array(3 * fresh.length);
    b.pointsAt(fresh, at);
    fresh.forEach((p, i) => startAt.set(p, [at[3 * i], at[3 * i + 1], at[3 * i + 2]]));
  };
  /** 一圈新点里来处是 −1 的那几个（第 1、2 条都不是）：到老圈上按这个点现在的位置取，换成 Blend。老圈的点用开始时的位置。
   *  老圈没有面积（取不出来）= 取离得最近的那个老角，说一句 cornerValuesByNearest。角上没有别的列 = 原样交回。 */
  const byPlace = (face: number, oldRing: readonly Was[], ring: readonly number[], src: readonly number[]): Source[] => {
    if (!src.some((s) => s < 0) || !hasCornerColumns() || oldRing.length < 3) return [...src];
    const m = oldRing.length, P = new Float64Array(3 * m), rows = oldRing.map((w) => w.c);
    oldRing.forEach((w, i) => { const at = startAt.get(w.p) ?? b.pointAt(w.p); P[3 * i] = at[0]; P[3 * i + 1] = at[1]; P[3 * i + 2] = at[2]; });
    let said = false;
    return src.map((s, i): Source => {
      if (s >= 0) return s;
      const at = b.pointAt(ring[i]);
      let weights = ringWeights(P, m, at);
      if (!weights) {
        let k = 0, best = Infinity;
        for (let j = 0; j < m; j++) { const dx = P[3 * j] - at[0], dy = P[3 * j + 1] - at[1], dz = P[3 * j + 2] - at[2], d = dx * dx + dy * dy + dz * dz; if (d < best) { best = d; k = j; } }
        weights = rows.map((_, j) => (j === k ? 1 : 0));
        if (!said) { said = true; comments.push(Object.freeze({ code: "cornerValuesByNearest", face })); }
      }
      return { rows, weights };
    });
  };
  /** 新建的 face 照着哪张老 face 建的：照着的那一张也是这条命令里新建的 = 记它照着的那一张（没有 = 不记）。 */
  const noteBornFrom = (f: number, from: number): void => {
    const root = bornFaces.has(from) ? bornFrom.get(from) : from;
    if (root !== undefined) bornFrom.set(f, root);
  };
  /** 这张 face 是哪几块并成的（没并过 = 它自己一块）。一块 = 命令开始时的一张老 face：开始时那一圈、那时的位置、角上宽 2 的 linear 的列那时的值；
   *  这条命令里凭空长出来的、在老 face 上没有地方的 = 照它现在这一圈，没有值，位置等命令做完再读（长出来之后还会挪）。 */
  const piecesNow = (f: number): readonly Piece[] => {
    const have = piecesOf.get(f);
    if (have) return have;
    const root = !bornFaces.has(f) ? f : offFace.has(f) ? -1 : copiedFrom.get(f) ?? -1;
    if (root < 0) return [{ key: -1 - f, points: ringPoints(f), values: {}, fixed: null }];
    const was = startRing.get(root) ?? ringWas(root), rows = was.map((w) => w.c), values: Record<string, readonly Cell[]> = {};
    for (const col of b.columnsOf("corner")) if (col.width === 2 && col.inheritance.interpolation === "linear") values[col.name] = b.readCells("corner", col.name, rows);
    return [{ key: root, points: was.map((w) => w.p), values, fixed: was.map((w) => { const p = startAt.get(w.p) ?? b.pointAt(w.p); return [p[0], p[1], p[2]] as const; }) }];
  };
  const noteJoined = (keep: number, faces: readonly number[]): void => {
    if (!hasCornerColumns()) return;
    const all = new Map<number, Piece>();
    for (const f of faces) for (const p of piecesNow(f)) all.set(p.key, p);
    if (all.size > 1) piecesOf.set(keep, [...all.values()]);
  };
  const joinedFaces = (): readonly JoinedFace[] => [...piecesOf].filter(([f]) => b.faceAlive(f)).sort(([x], [y]) => x - y).map(([face, pieces]): JoinedFace => {
    const at = (p: number): readonly [number, number, number] => { const q = b.pointAt(p); return [q[0], q[1], q[2]]; };
    return { face, corners: ringCorners(face), positions: ringPoints(face).flatMap((p) => [...at(p)]), pieces: pieces.map((p): JoinedPiece => ({ points: p.points, positions: p.points.flatMap((q, i) => [...(p.fixed ? p.fixed[i] : at(q))]), values: p.values })) };
  });
  /** 边的来历（设计第二节第 4 条）：两头各换回「它是谁的拷贝」；换完不一样、那一对点上有边 = 照着那条边；否则凭空。 */
  const edgeSource = (x: number, y: number): number => {
    const x0 = copyOf.get(x) ?? x, y0 = copyOf.get(y) ?? y;
    if (x0 === x && y0 === y) return -1;
    if (x0 === y0) return -1;
    return edgeRowsOfPair(x0, y0)[0] ?? -1;
  };
  /** 补边（中层自己的）：want 里这对点还没有边的，照先后、照第 4 条的来历加行。 */
  const addMissingEdges = (want: readonly (readonly [number, number])[]): number[] => {
    if (!want.length) return [];
    const src = want.map(([x, y]) => edgeSource(x, y));
    return b.addEdges(want, cellsFor("edge", src, src.map(() => -1)));
  };
  const missingOnRings = (rings: readonly (readonly number[])[]): [number, number][] => {
    const want: [number, number][] = [], keys = new Set<string>();
    for (const ring of rings) for (let i = 0; i < ring.length; i++) {
      const x = ring[i], y = ring[(i + 1) % ring.length], k = pk(x, y);
      if (keys.has(k) || edgeRowsOfPair(x, y).length) continue;
      keys.add(k); want.push([x, y]);
    }
    return want;
  };
  /** 一圈新点上每个点的角从哪个老角抄（设计第二节第 3 条前两种）：先办第 1 条（点本来就在那一圈上），再办第 2 条（是圈上某个点的拷贝，那个点不在新圈里）。
   *  交回每个位置的老角（−1 = 都不是：第 3 条「按位置取值」，叫的人接着交给 byPlace）。
   *  moved[i] = 第 2 条里头一个接走老角的（换圈时那个角的行留着改指，照着建时也只是抄）。 */
  const cornerSources = (oldRing: readonly Was[], ring: readonly number[]): { readonly src: number[]; readonly first2: boolean[] } => {
    const at = new Map<number, number>();
    for (const w of oldRing) at.set(w.p, w.c);
    const inNew = new Set(ring), src = ring.map((p) => at.get(p) ?? -1), first2 = ring.map(() => false), taken = new Set<number>();
    ring.forEach((p, i) => {
      if (src[i] >= 0) return;
      const q = copyOf.get(p);
      if (q === undefined || !at.has(q)) return;
      src[i] = at.get(q)!;
      if (!inNew.has(q) && !taken.has(q)) { taken.add(q); first2[i] = true; }
    });
    return { src, first2 };
  };

  /** 一圈点上每个点起头的那条边（第 65 刀，加二：底座不找，中层找好交进去）。pick = 一对点上指定用哪一行（焊点：同一对点暂时两行时用留下的那行）；没给 = 这对点上的那一行。 */
  const ringEdges = (ring: readonly number[], pick?: (x: number, y: number) => number | undefined): number[] => ring.map((x, i) => {
    const y = ring[(i + 1) % ring.length], e = pick?.(x, y) ?? edgeRowsOfPair(x, y)[0];
    if (e === undefined) err(`ring: points ${x} and ${y} have no edge row`);
    return e!;
  });
  /** 给面换一圈（中层自己的；第 65 刀起上层没有这一口）；交回补的边。缺的边先补上，再把边交给底座。 */
  const reRing = (f: number, ring: readonly number[]): number[] => {
    const was = ringWas(f), old = was.map((w) => w.c), { src, first2 } = cornerSources(was, ring), inOld = new Set(old);
    const slots: RingSlot[] = [], fresh: number[] = [];
    ring.forEach((p, i) => {
      const c = src[i];
      if (c >= 0 && inOld.has(c) && b.cornerPoint(c) === p) slots.push({ keep: c });
      else if (c >= 0 && first2[i]) slots.push({ move: c, to: p });
      else { slots.push({ add: p }); fresh.push(c); }
    });
    const freshAt: number[] = [];
    slots.forEach((t, i) => { if ("add" in t) freshAt.push(ring[i]); });
    const cells = cellsFor("corner", byPlace(f, was, freshAt, fresh), fresh.map(() => -1));
    const want = missingOnRings([ring]);
    const edgeSrc = want.map(([x, y]) => edgeSource(x, y)), edgeCells = cellsFor("edge", edgeSrc, edgeSrc.map(() => -1));   // 值先算完再写
    noteStart(f, was);
    const added = want.length ? b.addEdges(want, edgeCells) : [];
    b.setRing(f, slots, ringEdges(ring), cells);
    return added;
  };
  // oldRings（2026-11-28 Claude Opus 5.5，上岸表第 13 件）：照着的那张面这一条命令里已经换过圈（先分边、再分面），抄角时看换圈之前那一刻的圈；不给 = 看命令开始时的圈。
  const build = (rings: readonly (readonly number[])[], how?: readonly (FaceHow | undefined)[], oldRings?: ReadonlyMap<number, readonly Was[]>): { faces: number[]; edges: number[]; corners: number[][] } => {
    // 一圈少于三个点、经过同一个点两次、点不是活的归每条命令之后的规矩（第 113 件）。照着的、挨着的面可以是这一步里删了的（设计第七节：格还读得到）。
    if (!rings.length) return { faces: [], edges: [], corners: [] };
    const hw = (i: number): FaceHow | undefined => how?.[i];
    const fFrom = rings.map((_, i) => { const h = hw(i); return h && "from" in h ? h.from : -1; });
    const fNear = rings.map((_, i) => { const h = hw(i); return h && "near" in h ? h.near : -1; });
    const faceCells = cellsFor("face", fFrom, fNear);
    const cSrc: Source[] = [], fromEdge = new Set<number>(), deferred: number[] = [], offRings = new Set<number>();
    rings.forEach((ring, i) => {
      if (fFrom[i] < 0) { for (const _ of ring) cSrc.push(-1); return; }
      const f0 = fFrom[i], oldRing = oldRings?.get(f0) ?? startRing.get(f0) ?? ringWas(f0);
      const copied = cornerSources(oldRing, ring).src, h = hw(i)!;
      // 叫的人说了这张面不在照着的那张面上（桥接、放样；FaceHow.off）：同下，不等到命令做完
      if ("off" in h && h.off) { offRings.add(i); for (let k = 0; k < ring.length; k++) fromEdge.add(cSrc.length + k); }
      // 从老面的一条边上长出来的面（挤出的侧面、内插的那一圈；绘制工单第 5 刀之后，2026-12-09 Claude Fable 5.2；user 12-09「甲乙都要」）：
      //   每个角都是照抄老面的角、抄来的老角不超过两个 = 这张面在老面上没有地方（它的角全落在老面的一条边上）。
      //   grown 是 default_value 的列在这张面上照凭空办（UV：填「没有」，不抄出一张没有面积的面）；是 neighbour 的照抄老角。
      //   correcting 时这里先照抄，记下这张 face，填不填 default_value 留到命令做完那一下判（finish）。
      else if (copied.every((c) => c >= 0) && new Set(copied).size <= 2) { offRings.add(i); if (correcting) deferred.push(i); else for (let k = 0; k < ring.length; k++) fromEdge.add(cSrc.length + k); }
      cSrc.push(...byPlace(f0, oldRing, ring, copied));
    });
    const cornerCells = cellsFor("corner", cSrc, cSrc.map(() => -1), fromEdge);
    const want = missingOnRings(rings);
    const edgeSrc = want.map(([x, y]) => edgeSource(x, y)), edgeCells = cellsFor("edge", edgeSrc, edgeSrc.map(() => -1));
    const edges = want.length ? b.addEdges(want, edgeCells) : [];   // 第 65 刀：缺的边先补上，再连边一起建面
    const built = b.addFaces(rings, rings.map((r) => ringEdges(r)), faceCells, cornerCells);
    if (correcting) {
      built.faces.forEach((f, i) => { if (fFrom[i] >= 0) noteBornFrom(f, fFrom[i]); });
      for (const i of deferred) grownFromEdge.add(built.faces[i]);
    }
    if (hasCornerColumns()) built.faces.forEach((f, i) => {
      if (offRings.has(i)) { offFace.add(f); return; }
      if (fFrom[i] < 0) return;
      const root = bornFaces.has(fFrom[i]) ? copiedFrom.get(fFrom[i]) : fFrom[i], pieces = piecesOf.get(fFrom[i]);
      if (root !== undefined) copiedFrom.set(f, root);
      if (pieces) piecesOf.set(f, pieces);
      if (offFace.has(fFrom[i])) offFace.add(f);
    });
    for (const f of built.faces) bornFaces.add(f);
    return { faces: built.faces, edges, corners: built.corners };
  };

  // ---- 现成动作用的（第六十一刀乙；中层自己的，不给上层）
  const sameCell = (x: Cell, y: Cell): boolean => x === y || (x.length === y.length && x.every((v, i) => v === y[i] || (v !== v && y[i] !== y[i])));   // NaN 和 NaN 算一样
  const truthy = (x: Cell): boolean => x.some((v) => v !== 0);
  interface Write { readonly d: BaseDomain; readonly row: number; readonly col: string; readonly cell: Cell }
  /** 几行的值并进一行：rows 照调用的人给的先后（「取第一个」取的就是 rows[0]；并面 = 留下的在前，并边 = 现有的那条在前、别的照行号，焊点 = 行号升序）；
   *  每一列照列属性继承规则「合并时取谁」（都有才算 / 有一个就算 / 取第一个 / 一样才留）。都有才算、不是都有 = 取头一个是 0 的那一格（关 = 0）；一样才留、不一样 = 那一列的默认值。
   *  交回要写的格（只列和 into 现在不一样的）和抱怨（来源不一样、规则说要说的列各一句）；这里一格不写、不记。 */
  const mergeValues = (d: BaseDomain, into: number, rows: readonly number[]): { writes: Write[]; notes: MeshComment[] } => {
    const writes: Write[] = [], notes: MeshComment[] = [];
    for (const col of b.columnsOf(d)) {
      const rule = col.inheritance, cells = b.readCells(d, col.name, rows);
      const differ = cells.some((x) => !sameCell(x, cells[0]));
      const v: Cell = rule.merge === "all" ? (cells.every(truthy) ? cells[0] : cells.find((x) => !truthy(x))!)
        : rule.merge === "any" ? cells.find(truthy) ?? cells[0]
        : rule.merge === "first" ? cells[0]
        : differ ? col.default : cells[0];
      if (differ && rule.differ === "say") notes.push({ code: "mergedValuesDiffer", domain: d, column: col.name, into });
      if (!sameCell(b.readCells(d, col.name, [into])[0], v)) writes.push({ d, row: into, col: col.name, cell: v });
    }
    return { writes, notes };
  };
  /** 几行夹成一行（焊点带权重时的点、挤成一个的角）：每一列照自己的声明——linear = 按权重混，nearest = 抄占得最多的那一行。交回要写进 into 的格（只列和现在不一样的）；这里一格不写。 */
  const blendValues = (d: BaseDomain, into: number, x: Blend): Write[] => {
    const out: Write[] = [], top = most(x);
    if (top < 0) return out;
    for (const col of b.columnsOf(d)) {
      const v = col.inheritance.interpolation === "linear" ? mixed(x, (r) => b.readCells(d, col.name, [r])[0], col.width)! : b.readCells(d, col.name, [top])[0];
      if (!sameCell(b.readCells(d, col.name, [into])[0], v)) out.push({ d, row: into, col: col.name, cell: v });
    }
    return out;
  };
  const apply = (writes: readonly Write[], notes: readonly MeshComment[] = []): void => {
    for (const w of writes) b.writeCells(w.d, w.col, [w.row], [w.cell]);
    for (const n of notes) comments.push(Object.freeze({ ...n }));
  };
  /** 一份 Cells 里取第 i 行（成批算好、一下一下写的时候用）。 */
  const rowOf = (cells: Cells | undefined, i: number): Cells | undefined => {
    if (!cells) return undefined;
    const out: Record<string, Cell[]> = {};
    for (const [k, v] of Object.entries(cells)) out[k] = [v[i]];
    return out;
  };
  /** 从角 start 起顺着环走一圈。 */
  const ringFrom = (start: number): number[] => { const out = [start]; for (let c = b.cornerNext(start); c !== start; c = b.cornerNext(c)) out.push(c); return out; };
  /** 照着一条边补边（分边的后一半用）：pairs[i] 照抄 src[i] 那一行。 */
  const addEdgesLike = (pairs: readonly (readonly [number, number])[], src: readonly number[]): number[] =>
    pairs.length ? b.addEdges(pairs, cellsFor("edge", src, src.map(() => -1))) : [];

  type JoinRegionPlan = { readonly block: JoinRegionBlock } | {
    readonly block: ""; readonly keep: number; readonly order: readonly number[]; readonly ring: readonly number[]; readonly edges: readonly number[];
    readonly crowd: readonly (readonly [number, readonly number[]])[]; readonly inner: readonly number[]; readonly innerPoints: readonly number[];
  };
  /** 并一片面（2026-11-28，溶解；Blender 的 BM_faces_join，do_del = true，bmesh_core.cc 1159）：
   *  片里每张面的每条边数一数片里有几张面走它（bm_loop_systag_count_radial）：一张 = 外沿；两张 = 里面的边（要去掉）；多于两张 = 拒。
   *  外沿要正好连成一圈（BM_face_create_ngon 排不成 = 拒）；圈的方向照头一条外沿边在它那张面上的方向（v1 → v2）。
   *  新圈上每个位置的角 = 走那条外沿边的那张面在这个点上的角（Blender 抄角的值时找的 l2）。里面的点 = 不在圈上、连着的边全是里面的边（bm_vert_is_manifold_flagged）。
   *  和 Blender 不一样的一处：里面的边上还有片外的面，Blender 不删这条边、老面和新面一起留着；我们拒（notManifold）。 */
  const planJoinRegion = (faces: readonly number[]): JoinRegionPlan => {
    const order = asc([...faces]), region = new Set(order);
    const boundary: { readonly c: number; readonly e: number }[] = [], inner = new Set<number>();
    for (const f of order) for (const c of ringCorners(f)) {
      const e = b.cornerEdge(c), on = b.edgeCorners(e), rlen = on.filter((x) => region.has(b.cornerFace(x))).length;
      if (rlen > 2) return { block: "notManifold" };
      if (rlen === 1) boundary.push({ c, e });
      else { if (on.length > 2) return { block: "notManifold" }; inner.add(e); }
    }
    if (boundary.length < 3) return { block: "badBoundary" };
    const at = new Map<number, number[]>();   // 点 → 碰着它的外沿边（boundary 里的第几个）
    boundary.forEach(({ e }, i) => { for (const q of b.edgePoints(e)) { const l = at.get(q); if (l) l.push(i); else at.set(q, [i]); } });
    for (const l of at.values()) if (l.length !== 2) return { block: "badBoundary" };
    const ring: number[] = [], edges: number[] = [], pts: number[] = [];
    let i = 0, from = b.cornerPoint(boundary[0].c);
    do {
      const { c, e } = boundary[i], [u, v] = b.edgePoints(e), to = u === from ? v : u;
      ring.push(b.cornerPoint(c) === from ? c : b.cornerNext(c)); edges.push(e); pts.push(from);
      const l = at.get(to)!;
      i = l[0] === i ? l[1] : l[0]; from = to;
    } while (i !== 0 && ring.length <= boundary.length);
    if (i !== 0 || ring.length !== boundary.length) return { block: "badBoundary" };   // 外沿不止一圈
    const onRing = new Set(pts), crowd: [number, number[]][] = [];
    ring.forEach((kept, k) => { const others = b.cornersOfPoint(pts[k]).filter((c) => c !== kept && region.has(b.cornerFace(c))); if (others.length) crowd.push([kept, others]); });
    const innerPoints = asc(order.flatMap((f) => ringPoints(f)).filter((q) => !onRing.has(q) && b.edgesOfPoint(q).every((e) => inner.has(e))));
    return { block: "", keep: order[0], order, ring, edges, crowd, inner: asc([...inner]), innerPoints };
  };
  type RegionVals = { readonly writes: Write[]; readonly notes: MeshComment[] };
  const regionValues = (p: JoinRegionPlan & { block: "" }): RegionVals => {
    const parts = [mergeValues("face", p.keep, p.order), ...p.crowd.map(([k, o]) => mergeValues("corner", k, [k, ...o]))];
    return { writes: parts.flatMap((x) => x.writes), notes: parts.flatMap((x) => x.notes) };
  };
  /** 照计划并：留行最小的那张面的行，别的面的角挂过来；里面的边、里面的点删掉。并成的和别的面同一圈点 = 留本来就在的那张、并成的删掉（BM_face_find_double），说一句。交回留下的面。 */
  const doJoinRegion = (p: JoinRegionPlan & { block: "" }, vals: RegionVals): number => {
    for (const f of p.order) noteStart(f, ringWas(f));
    noteJoined(p.keep, p.order);
    b.setRing(p.keep, p.ring.map((c) => ({ keep: c })), p.edges, undefined, p.order.slice(1));
    for (const f of p.order.slice(1)) goneFaces.add(f);
    apply(vals.writes, vals.notes);
    if (p.inner.length) b.deleteEdges([...p.inner]);
    if (p.innerPoints.length) b.deletePoints([...p.innerPoints]);
    const pts = ringPoints(p.keep), key = ringKey(pts), twin = facesOfPoint(pts[0]).find((g) => g !== p.keep && ringKey(ringPoints(g)) === key);
    if (twin === undefined) return p.keep;
    deleteFaces([p.keep]);
    comments.push(Object.freeze({ code: "joinFaces.duplicate", face: twin }));
    return twin;
  };
  /** 并两张面 = 这条边两边的那两张当一片并（Blender 的 BM_faces_join_pair：方向不一致先翻后一张，再 BM_faces_join）。 */
  const planJoinFaces = (e: number): { readonly block: JoinFacesBlock } | (JoinRegionPlan & { block: "" }) => {
    const cs = b.edgeCorners(e);
    if (!cs.length) return { block: "looseEdge" };
    if (cs.length === 1) return { block: "borderEdge" };
    if (cs.length > 2) return { block: "manyFaces" };
    const p = planJoinRegion([b.cornerFace(cs[0]), b.cornerFace(cs[1])]);
    return p.block === "" ? p : { block: "facesTouchElsewhere" };
  };
  /** 一圈点的身份（同向、反向算同一个）：两张面这个一样 = 同一圈点（Blender 的 BM_face_find_double / BM_face_exists）。 */
  const ringKey = (ring: readonly number[]): string => {
    const rot = (r: readonly number[]): string => { let m = 0; for (let i = 1; i < r.length; i++) if (r[i] < r[m]) m = i; return r.map((_, i) => r[(m + i) % r.length]).join(","); };
    const f = rot(ring), r = rot([...ring].reverse());
    return f < r ? f : r;
  };
  type JoinEdgesPlan = { readonly block: JoinEdgesBlock } | { readonly block: ""; readonly p: number; readonly e1: number; readonly e2: number; readonly n1: number; readonly n2: number; readonly e3: number; readonly corners: number[] };
  const planJoinEdges = (p: number): JoinEdgesPlan => {
    const es = b.edgesOfPoint(p);
    if (!es.length) return { block: "loosePoint" };
    if (es.length === 1) return { block: "endPoint" };
    if (es.length > 2) return { block: "junction" };
    const other = (e: number): number => { const [u, v] = b.edgePoints(e); return u === p ? v : u; };
    const [e1, e2] = es, n1 = other(e1), n2 = other(e2);
    if (n1 === n2) return { block: "doubleEdge" };
    const corners = b.cornersOfPoint(p);
    for (const c of corners) {
      const before = b.cornerPoint(prevCorner(c)), after = b.cornerPoint(b.cornerNext(c));
      if (!((before === n1 && after === n2) || (before === n2 && after === n1))) return { block: "faceOffEdges" };
    }
    return { block: "", p, e1, e2, n1, n2, e3: edgeRowsOfPair(n1, n2)[0] ?? -1, corners };
  };

  // ---- 命令做完那一下：correctFaceAttributes（绘制工单第 12 刀）
  // 三句规矩（user 2026-12-10 看过）：
  //   1. 每个被挪过的 point 上的 corner，在声明了 linear 的 attribute 上，到命令开始时自己那张 face 上按 point 最后的位置取值。point 不在平面上就沿法向投回去。
  //   2. 新位置不在自己那张 face 里面时：同一个 point 上、值一样的 corner 里，有一张 face 包含新位置，就取那张 face 上的值（Blender 的 Keep Connected）。
  //   3. 一张都不包含时：在这几张 face 里找离新位置最近的那一点，取那一点的值。取不出有限的数，值不动。
  // 读法：
  //   · 被挪过的 point = 这条命令里经 movePoints 挪过、现在活着、最后的位置和头一回被挪之前不一样的（这条命令里新加的 point 的「之前」= 它被加上时的位置）。
  //   · 自己那张 face = corner 现在所在的 face；这张 face 是这条命令里新建的 = 它照着建的那张老 face（bornFrom；没有照着谁 = 这个 corner 不动）。
  //     命令开始时的那张 face = 开始时那一圈 corner（startRing；没换过圈 = 现在这一圈）、圈上的 point 开始时的位置。
  //   · 值一样（第 2 句）= 这一个 attribute 上、重新取值之前的值一样（没有拓扑改动的命令里就是开始时的值；这条命令里新加的 point 没有「开始时」）。
  //   · 权重 = 小库 ringWeights（mean value coordinates：值是位置的线性函数时结果精确）。
  //   · 值先全算好再写：圈上的 corner 自己也可能要重新取值，读到的都是重新取值之前的。
  //   · 从老 face 的一条 edge 上长出来的 face（grownFromEdge）：grown 是 default_value 的 attribute 上，没有一个 corner 被按位置重新取值的 = 整张填 default_value；有的 = 照抄的留着、重新取的写上。
  const finish = (): void => {
    if (!correcting || !hasCornerColumns()) return;
    const cols = b.columnsOf("corner");
    const moved: number[] = [];
    for (const [p, was] of startAt) {
      if (!b.pointAlive(p)) continue;
      const at = b.pointAt(p);
      if (at[0] !== was[0] || at[1] !== was[1] || at[2] !== was[2]) moved.push(p);
    }
    moved.sort((x, y) => x - y);
    // 命令开始时的一张 face：那一圈 corner 的行、圈上的 point 开始时的位置
    interface StartFace { readonly rows: readonly number[]; readonly P: Float64Array; readonly m: number }
    const startFaces = new Map<number, StartFace | null>();
    const startFace = (f: number): StartFace | null => {
      let s = startFaces.get(f);
      if (s !== undefined) return s;
      const ring = startRing.get(f) ?? (b.faceAlive(f) ? ringWas(f) : null);
      if (!ring || ring.length < 3) s = null;
      else {
        const P = new Float64Array(3 * ring.length);
        ring.forEach((w, i) => { const at = startAt.get(w.p) ?? b.pointAt(w.p); P[3 * i] = at[0]; P[3 * i + 1] = at[1]; P[3 * i + 2] = at[2]; });
        s = { rows: ring.map((w) => w.c), P, m: ring.length };
      }
      startFaces.set(f, s);
      return s;
    };
    // 每个被挪过的 point 上的每个 corner：自己那张 face；这个 point 的新位置在每张有关的 face 上最近的那一点
    interface Place { readonly on: StartFace; readonly hit: ClosestOnRing; weights: number[] | null | undefined }
    interface Target { readonly c: number; readonly own: number; readonly peers: readonly number[]; readonly places: ReadonlyMap<number, Place | null> }
    const targets: Target[] = [];
    for (const p of moved) {
      const cs = [...b.cornersOfPoint(p)].sort((x, y) => x - y), at = b.pointAt(p);
      const places = new Map<number, Place | null>();
      const own = cs.map((c) => { const f = b.cornerFace(c); return bornFaces.has(f) ? bornFrom.get(f) ?? -1 : f; });
      for (const f of own) {
        if (f < 0 || places.has(f)) continue;
        const on = startFace(f), hit = on ? closestOnRing(on.P, on.m, at) : null;
        places.set(f, on && hit ? { on, hit, weights: undefined } : null);
      }
      cs.forEach((c, i) => targets.push({ c, own: own[i], peers: cs, places }));
    }
    const ownOf = new Map(targets.map((t) => [t.c, t.own] as const));
    const writes: Write[] = [], corrected = new Map<string, Set<number>>();   // attribute → 被按位置重新取了值的 corner
    for (const col of cols) {
      if (col.inheritance.interpolation !== "linear") continue;
      const got = new Map<number, Cell>();
      const cell = (r: number): Cell => { let v = got.get(r); if (!v) { v = b.readCells("corner", col.name, [r])[0]; got.set(r, v); } return v; };
      const done = new Set<number>();
      corrected.set(col.name, done);
      for (const t of targets) {
        const now = cell(t.c);
        // 候选的 face：自己那张在前，再是同一个 point 上值一样的 corner 的（照 corner 的行号）
        const faces: number[] = [];
        if (t.own >= 0) faces.push(t.own);
        for (const c of t.peers) { const f = ownOf.get(c)!; if (c !== t.c && f >= 0 && !faces.includes(f) && sameCell(cell(c), now)) faces.push(f); }
        let pick: Place | null = null;
        for (const f of faces) { const pl = t.places.get(f); if (pl && pl.hit.inside) { pick = pl; break; } }                                  // 第 1、2 句
        if (!pick) for (const f of faces) { const pl = t.places.get(f); if (pl && (!pick || pl.hit.distance < pick.hit.distance)) pick = pl; }   // 第 3 句
        if (!pick) continue;
        if (pick.weights === undefined) pick.weights = ringWeights(pick.on.P, pick.on.m, pick.hit.point);
        if (!pick.weights) continue;
        const v = mixed({ rows: pick.on.rows, weights: pick.weights }, cell, col.width);
        if (!v || !v.every((x) => Number.isFinite(x))) continue;   // 取不出有限的数，值不动
        done.add(t.c);
        if (!sameCell(now, v)) writes.push({ d: "corner", row: t.c, col: col.name, cell: v });
      }
    }
    // 从老 face 的一条 edge 上长出来的 face：现在判
    for (const col of cols) {
      if (col.inheritance.grown !== "default_value") continue;
      const done = corrected.get(col.name);
      for (const f of grownFromEdge) {
        if (!b.faceAlive(f)) continue;
        const ring = ringCorners(f);
        if (done && ring.some((c) => done.has(c))) continue;
        for (const c of ring) writes.push({ d: "corner", row: c, col: col.name, cell: col.default });
      }
    }
    apply(writes);
  };

  const mesh: EditMesh = {
    pointAlive: (p) => b.pointAlive(p), edgeAlive: (e) => b.edgeAlive(e), faceAlive: (f) => b.faceAlive(f), cornerAlive: (c) => b.cornerAlive(c),
    allPoints: () => b.allPoints(), pointAt: (p) => b.pointAt(p), pointsAt: (rows, out) => b.pointsAt(rows, out),
    ringPoints, ringCorners, ringPointsInto: (f, out) => b.ringPointsInto(f, out),
    cornerPoint: (c) => b.cornerPoint(c), cornerFace: (c) => b.cornerFace(c),
    edgePoints: (e) => b.edgePoints(e), edgeRowsOfPair, facesOnPair,
    edgesOfPoint: (p) => b.edgesOfPoint(p), facesOfPoint, cornersOfPoint: (p) => b.cornersOfPoint(p), pointUsed,
    nextCorner: (c) => b.cornerNext(c), prevCorner,
    cornersAcross(c) {
      return cornersOnPair(b.cornerPoint(c), b.cornerPoint(b.cornerNext(c))).filter((x) => x !== c);
    },
    cornerEdge(c) { return b.cornerEdge(c); },   // 第 65 刀：问底座角真挂在哪（一对点两行边时按点对找会错）
    comment(c) {
      if (!c || typeof c !== "object" || typeof c.code !== "string" || !c.code) err("comment: a comment is { code: string, ...numbers or strings }");
      for (const [k, v] of Object.entries(c)) if (typeof v !== "string" && !(typeof v === "number" && Number.isFinite(v))) err(`comment: ${k} is ${String(v)}, not a string or a finite number`);
      comments.push(Object.freeze({ ...c }));
    },

    addPoints(meters) {   // 不是三个三个一组 = 底座抛（个数只在底座查一处）
      return b.addPoints(meters, cellsFor("point", new Array<number>(Math.floor(meters.length / 3)).fill(-1), []));
    },
    copyPoints(points) {
      const seen = new Set<number>();
      for (const p of points) { if (seen.has(p)) err(`copyPoints: point ${p} is given twice`); seen.add(p); }
      if (!points.length) return [];
      const at = new Float64Array(3 * points.length);
      b.pointsAt(points, at);
      const rows = b.addPoints(at, cellsFor("point", points, []));
      rows.forEach((r, i) => copyOf.set(r, points[i]));   // 拷贝的拷贝：只往回换一层（设计第七节那张表）——记的是直接拷的那一个
      return rows;
    },
    movePoints: (rows, meters) => { noteMoved(rows); b.movePoints(rows, meters); },
    buildFaces: (rings, how) => build(rings, how),
    addEdges(pairs) {   // 自己连自己归 mesh 规矩（第 113 件）
      const want: [number, number][] = [], wantKeys = new Map<string, number>(), at: (number | [number])[] = [];
      for (const [x, y] of pairs) {
        const k = pk(x, y), have = edgeRowsOfPair(x, y);
        if (have.length) { at.push(have[0]); continue; }
        let i = wantKeys.get(k);
        if (i === undefined) { i = want.length; wantKeys.set(k, i); want.push([x, y]); }
        at.push([i]);
      }
      const added = addMissingEdges(want);
      return { rows: at.map((x) => (typeof x === "number" ? x : added[x[0]])), added };
    },
    deleteFaces(rows) { deleteFaces(rows); },
    // 往上连带（设计 ai-docs/20261127-freeform-modeling/20261128-delete-like-blender-design.md 第三节；Blender 的 BM_edge_kill / BM_vert_kill）：
    //   删一样东西，靠它才存在的先删掉，再删它自己；不往下清理。底座仍是「有人指着就拒」，连带只写在这里一份；连带删面走上面的 deleteFaces（要记账）。
    deleteEdges(rows) {
      const es = asc([...rows]);
      deleteFaces(asc(es.flatMap((e) => b.edgeCorners(e).map((c) => b.cornerFace(c)))));   // 按挂在这一行上的角找面，不按点对（一对点暂时两行边时会删错）
      b.deleteEdges(es);
    },
    deletePoints(rows) {
      const ps = asc([...rows]);
      // 点上的面通常都经点上的边找得到；命令当中角可以暂时和它挂的边对不上，所以点上的角的面也一起算上
      deleteFaces(asc(ps.flatMap((p) => [...b.cornersOfPoint(p), ...b.edgesOfPoint(p).flatMap((e) => b.edgeCorners(e))].map((c) => b.cornerFace(c)))));
      b.deleteEdges(asc(ps.flatMap((p) => b.edgesOfPoint(p))));
      b.deletePoints(ps);
    },
    dropUnused(points, edges) {
      const es = asc(edges.filter((e) => { const [x, y] = b.edgePoints(e); return !cornersOnPair(x, y).length; }));
      b.deleteEdges(es);
      const ps = asc(points.filter((p) => !pointUsed(p)));
      b.deletePoints(ps);
      return { points: ps, edges: es };
    },
    separateEdges(cuts) {   // 第 65 刀：先全查一遍（抛之前一格不写），值一次算好，再一刀一刀交给底座
      const used = new Set<number>(), left = new Map<number, number>();
      for (const { edge: e, corner: c } of cuts) {
        if (used.has(c)) err(`separateEdges: corner ${c} is given twice`);
        used.add(c);
        if (b.cornerEdge(c) !== e) err(`separateEdges: corner ${c} is not on edge ${e}`);
        const n = (left.get(e) ?? b.edgeCorners(e).length) - 1;
        if (n < 1) err(`separateEdges: edge ${e} would be left with no corner (it needs at least two to separate one)`);
        left.set(e, n);
      }
      const cells = cellsFor("edge", cuts.map((x) => x.edge), cuts.map(() => -1));   // 照老边抄（拷贝那一类）
      return cuts.map(({ edge, corner }, i) => b.separateEdge(edge, corner, rowOf(cells, i)));
    },
    separatePoints(points) {   // 第 65 刀：扇子照 bmesh_kernel_vert_separate 填（从点上第一条没走过的边起，顺着「这条边上的角 → 同一张面在这个点上的另一条边」一把一把填）
      const seen = new Set<number>();
      for (const p of points) { if (seen.has(p)) err(`separatePoints: point ${p} is given twice`); seen.add(p); }
      return points.map((p) => {
        const es = b.edgesOfPoint(p), fanOf = new Map<number, number>(), fans: number[][] = [];
        for (const seed of es) {
          if (fanOf.has(seed)) continue;
          const k = fans.length, fan: number[] = [], stack = [seed];
          fanOf.set(seed, k);
          while (stack.length) {
            const e = stack.pop()!;
            fan.push(e);
            for (const l of b.edgeCorners(e)) {
              const adj = b.cornerPoint(l) === p ? prevCorner(l) : b.cornerNext(l), ea = b.cornerEdge(adj);
              if (ea >= 0 && !fanOf.has(ea)) { fanOf.set(ea, k); stack.push(ea); }
            }
          }
          fans.push(fan);
        }
        if (fans.length < 2) return [p];
        const cs = b.cornersOfPoint(p), out = [p];
        for (const f of asc(cs.map((c) => b.cornerFace(c)))) noteStart(f, ringWas(f));   // 圈上的点要变：记下开始时那一圈
        const cells = cellsFor("point", fans.slice(0, -1).map(() => p), []);   // 照原来的点抄（拷贝那一类）
        fans.slice(0, -1).forEach((fan, k) => {
          const q = b.separatePoint(p, fan, cs.filter((c) => fanOf.get(b.cornerEdge(c)) === k), rowOf(cells, k));
          copyOf.set(q, p);
          out.push(q);
        });
        return out;
      });
    },
    copyEdges(edges) {   // 2026-11-28（Claude Opus 5.5，区域插入）：BM_edge_create(e->v1, e->v2, e, BM_CREATE_NOP)——不查重复，照这条边抄一行
      const seen = new Set<number>();
      for (const e of edges) { if (seen.has(e)) err(`copyEdges: edge ${e} is given twice`); seen.add(e); }
      if (!edges.length) return [];
      const cells = cellsFor("edge", [...edges], edges.map(() => -1));   // 照老边抄（拷贝那一类）
      return edges.map((e, i) => b.copyEdge(e, rowOf(cells, i)));
    },
    splicePoints(pairs) {   // 2026-11-28（Claude Opus 5.5，区域插入）：BM_vert_splice（bmesh_core.cc 2111）——from 上的边那一头、角的点都换成 into，from 删掉；值留 into 的
      const used = new Set<number>();
      for (const { from, into } of pairs) {
        if (from === into) err(`splicePoints: point ${from} into itself`);
        if (used.has(from)) err(`splicePoints: point ${from} is spliced away twice`);
        used.add(from);
        const nb = (p: number) => new Set(b.edgesOfPoint(p).map((e) => { const [x, y] = b.edgePoints(e); return x === p ? y : x; }));
        const nf = nb(from), ni = nb(into);
        if (nf.has(into)) err(`splicePoints: points ${from} and ${into} have an edge between them`);
        for (const q of nf) if (ni.has(q)) err(`splicePoints: points ${from} and ${into} are both joined to point ${q}; splicing would make two edge rows there (Blender leaves this to BM_vert_splice_check_double)`);
        const ff = new Set(b.cornersOfPoint(from).map((c) => b.cornerFace(c)));
        for (const c of b.cornersOfPoint(into)) if (ff.has(b.cornerFace(c))) err(`splicePoints: points ${from} and ${into} are on the same face ${b.cornerFace(c)} (Blender asserts this never happens)`);
      }
      for (const { from, into } of pairs) {
        for (const f of asc(b.cornersOfPoint(from).map((c) => b.cornerFace(c)))) noteStart(f, ringWas(f));   // 圈上的点要变：记下开始时那一圈
        b.splicePoints(from, into);   // 两点之间有边 = 底座抛
        b.deletePoints([from]);
      }
    },
    separateCorners(corners) {   // 2026-11-28（Claude Opus 5.5，插入样板）：照 bmesh_kernel_unglue_region_make_vert 一句一句搬（bmesh_core.cc 2462–2522）
      const seen = new Set<number>();
      for (const c of corners) { if (seen.has(c)) err(`separateCorners: corner ${c} is given twice`); seen.add(c); }
      return corners.map((c) => {   // 照先后一个一个做：后一个看前一个做完的样子（同一张面的几个角共用边，Blender 那边也是一个一个调）
        const pc = prevCorner(c);
        for (const l of [c, pc]) {   // 两边的边各自从邻面上剥下来（边上只剩这一个角 = 已经是边界，不用剥）
          const e = b.cornerEdge(l);
          if (b.edgeCorners(e).length > 1) b.separateEdge(e, l, rowOf(cellsFor("edge", [e], [-1]), 0));   // 新边照老边抄（BM_edge_create 带 example）
        }
        const p = b.cornerPoint(c), mine = [b.cornerEdge(c), b.cornerEdge(pc)];
        if (b.edgesOfPoint(p).every((e) => mine.includes(e))) return p;   // 点上只有这两条边 = 什么都不用挪，交回原来的点
        const f = b.cornerFace(c);
        noteStart(f, ringWas(f));   // 圈上的点要变：记下开始时那一圈
        const q = b.separatePoint(p, mine, [c], rowOf(cellsFor("point", [p], []), 0));   // 新点照原来的点抄（BM_vert_create 带 example）；只挪这两条边和这一个角
        copyOf.set(q, p);
        return q;
      });
    },
    flipFaces(rows) {
      const seen = new Set<number>();
      for (const f of rows) { if (seen.has(f)) err(`flipFaces: face ${f} is given twice`); seen.add(f); }
      for (const f of rows) {   // 一圈倒过来（第一个角 = 原来的最后一个）；角的行不变，角上的东西跟着它的点走
        const now = ringCorners(f), rev = [...now].reverse();
        noteStart(f, ringWas(f));
        b.setRing(f, rev.map((c) => ({ keep: c })), ringEdges(rev.map((c) => b.cornerPoint(c))));
      }
    },
    splitEdges(cuts) {
      const seen = new Set<number>();
      for (const { edge } of cuts) {   // t 在 0 和 1 之间：外面递进来的命令层查（第 113 件）
        if (seen.has(edge)) err(`splitEdges: edge ${edge} is cut twice in one call; cut it again in another call`);
        seen.add(edge);
      }
      if (!cuts.length) return [];
      // 值先算：新点「夹在两头之间」——第一个点占 1 − t、第二个点占 t；每一列照自己的声明（linear = 按这个比例混；nearest = 取占得多的那一头，t ≤ 0.5 = 第一个点）。
      // 后一半照着原边；挨着的面上新角夹在这张面在这条边两头的两个角之间，同一个比例。
      const plan = cuts.map(({ edge, t }) => {
        const [a, z] = b.edgePoints(edge), pa = b.pointAt(a), pz = b.pointAt(z);
        const ins = cornersOnPair(a, z).map((c) => { const n = b.cornerNext(c), [ca, cz] = b.cornerPoint(c) === a ? [c, n] : [n, c]; return { c, src: { rows: [ca, cz], weights: [1 - t, t] } }; });
        return { edge, a, z, at: [0, 1, 2].map((k) => pa[k] + t * (pz[k] - pa[k])), between: { rows: [a, z], weights: [1 - t, t] }, ins };
      });
      const pointCells = cellsFor("point", plan.map((x) => x.between), []);
      const edgeSrc = plan.map((x) => x.edge);
      const allIns = plan.flatMap((x) => x.ins), cornerCells = cellsFor("corner", allIns.map((x) => x.src), allIns.map(() => -1));
      cellsFor("edge", edgeSrc, edgeSrc.map(() => -1));
      // 写
      const ps = b.addPoints(plan.flatMap((x) => x.at), pointCells);
      let k = 0;
      plan.forEach((x, i) => {   // 第 65 刀：一刀一刀做完（挪边头 → 补后一半 → 挨着的面换圈），换圈时这一对点上的边已经齐了
        b.setEdgeEnd(x.edge, 1, ps[i]);   // 原来那一行留给靠第一个点的那一半
        addEdgesLike([[ps[i], x.z] as const], [edgeSrc[i]]);
        for (const { c } of x.ins) {
          const f = b.cornerFace(c);
          noteStart(f, ringWas(f));
          const slots = ringCorners(f).flatMap((y): RingSlot[] => (y === c ? [{ keep: y }, { add: ps[i] }] : [{ keep: y }]));
          b.setRing(f, slots, ringEdges(slots.map((t) => ("keep" in t ? b.cornerPoint(t.keep) : (t as { add: number }).add))), rowOf(cornerCells, k++));
        }
      });
      return ps;
    },
    splitFaces(cuts) {
      const seen = new Set<number>();
      const plan = cuts.map(({ face: f, a, b: z, inner = [] }) => {
        if (seen.has(f)) err(`splitFaces: face ${f} is split twice in one call; split it again in another call`);
        seen.add(f);
        const ring = ringPoints(f), n = ring.length, ia = ring.indexOf(a), ib = ring.indexOf(z), k = inner.length / 3;
        if (ia < 0 || ib < 0) err(`splitFaces: point ${ia < 0 ? a : z} is not on face ${f}`);
        if (a === z) err(`splitFaces: a and b are the same point ${a}`);
        const half1 = Array.from({ length: ((ib - ia + n) % n) + 1 }, (_, j) => ring[(ia + j) % n]);
        const half2 = Array.from({ length: ((ia - ib + n) % n) + 1 }, (_, j) => ring[(ib + j) % n]);
        if (half1.length + k < 3 || half2.length + k < 3) err(`splitFaces: points ${a} and ${z} are next to each other on face ${f} and nothing passes between them`);
        return { f, inner: Array.from(inner), k, half1, half2 };
      });
      // 不许空着的列：刀口的点、边、角都是凭空的，拿不到值现在就抛
      if (plan.some((x) => x.k)) { cellsFor("point", [-1], []); cellsFor("corner", [-1], [-1]); }
      cellsFor("edge", [-1], [-1]);
      const faces: number[] = [], edges: number[] = [], points: number[] = [];
      for (const x of plan) {
        const q = x.k ? b.addPoints(x.inner, cellsFor("point", new Array<number>(x.k).fill(-1), [])) : [];
        points.push(...q);
        const before = new Map([[x.f, ringWas(x.f)]]);   // 切之前那一刻的圈：同一条命令里先分过边，新点上的角在这一圈里（命令开始时的圈里没有）
        edges.push(...reRing(x.f, [...x.half1, ...[...q].reverse()]));   // 原面的行留给 a → … → b 这一半
        const built = build([[...x.half2, ...q]], [{ from: x.f }], before);   // 另一半照着原面
        faces.push(...built.faces); edges.push(...built.edges);
      }
      return { faces, edges, points };
    },
    joinFaces(edges) {
      const used = new Set<number>();
      const plans = edges.map((e) => {
        const p = planJoinFaces(e);
        if (p.block !== "") throw new Error(`${prefix}.joinFaces: edge ${e}: ${p.block}`);
        for (const f of p.order) { if (used.has(f)) err(`joinFaces: face ${f} is in two of the edges given; join them in separate calls`); used.add(f); }
        return { p, vals: regionValues(p) };
      });
      return plans.map(({ p, vals }) => doJoinRegion(p, vals));
    },
    joinFaceRegions(regions) {
      const used = new Set<number>();
      const plans = regions.map((faces, i) => {
        if (!Array.isArray(faces) || faces.length < 2) err(`joinFaceRegions: region ${i} needs two or more faces`);
        for (const f of faces) { if (used.has(f)) err(`joinFaceRegions: face ${f} is given twice`); used.add(f); }
        const p = planJoinRegion(faces);
        if (p.block !== "") throw new Error(`${prefix}.joinFaceRegions: region ${i}: ${p.block}`);
        return { p, vals: regionValues(p) };
      });
      return plans.map(({ p, vals }) => doJoinRegion(p, vals));
    },
    whyNotJoinFaceRegion(faces) {
      const seen = new Set<number>();
      if (faces.length < 2) err("whyNotJoinFaceRegion: a region needs two or more faces");
      for (const f of faces) { if (seen.has(f)) err(`whyNotJoinFaceRegion: face ${f} is given twice`); seen.add(f); }
      return planJoinRegion(faces).block;
    },
    joinEdges(points) {
      const plans = points.map((p) => planJoinEdges(p)), used = new Set<number>();
      plans.forEach((x, i) => {
        if (x.block !== "") throw new Error(`${prefix}.joinEdges: point ${points[i]}: ${x.block}`);
        for (const e of [x.e1, x.e2, x.e3]) { if (e < 0) continue; if (used.has(e)) err(`joinEdges: edge ${e} is in two of the points given; join them in separate calls`); used.add(e); }
      });
      const vals = plans.map((x) => {
        if (x.block !== "") throw new Error("unreachable");
        const keep = x.e3 >= 0 ? x.e3 : Math.min(x.e1, x.e2);   // 两头的邻居已经连着 = 并进那条现有的边；不然留行小的
        return { keep, ...mergeValues("edge", keep, x.e3 >= 0 ? [x.e3, ...asc([x.e1, x.e2])] : asc([x.e1, x.e2])) };
      });
      plans.forEach((x, i) => {
        if (x.block !== "") return;
        const { keep } = vals[i], drop = keep === x.e1 ? x.e2 : x.e1;
        if (x.e3 < 0) { const to = keep === x.e1 ? x.n2 : x.n1, [u] = b.edgePoints(keep); b.setEdgeEnd(keep, u === x.p ? 0 : 1, to); }   // 第 65 刀：先让两个邻居之间有边，再换圈
        // 面上那个角删掉（角上的值跟着它没了）。只剩两个角的面删掉（Blender 溶解点：BM_vert_collapse_edge 的 kill_degenerate_faces = true）
        const changed: number[] = [], degenerate: number[] = [];
        for (const c of x.corners) {
          const f = b.cornerFace(c), rest = ringCorners(f).filter((y) => y !== c);
          if (rest.length < 3) { degenerate.push(f); continue; }
          noteStart(f, ringWas(f));
          b.setRing(f, rest.map((y) => ({ keep: y })), ringEdges(rest.map((y) => b.cornerPoint(y))));
          changed.push(f);
        }
        deleteFaces(degenerate);
        if (x.e3 >= 0) b.deleteEdges([x.e1, x.e2]);
        else b.deleteEdges([drop]);
        apply(vals[i].writes, vals[i].notes);
        b.deletePoints([x.p]);
        // 改过的面和别的面成了同一圈点 = 删掉改过的这张（kill_duplicate_faces = true；Blender 一张一张查，前一张删了后一张就不再重）
        const duplicate: number[] = [];
        for (const f of changed) {
          if (!b.faceAlive(f)) continue;
          const ring = ringPoints(f), key = ringKey(ring);
          if (facesOfPoint(ring[0]).some((g) => g !== f && ringKey(ringPoints(g)) === key)) { deleteFaces([f]); duplicate.push(f); }
        }
        if (degenerate.length || duplicate.length) comments.push(Object.freeze({ code: "joinEdges.facesGone", point: x.p, degenerate: degenerate.length, duplicate: duplicate.length }));
      });
      return vals.map((v) => v.keep);
    },
    weldPoints(groups) {
      // ---- 查（一格不写）
      const where = new Map<number, { readonly g: number; readonly i: number }>();
      groups.forEach((g, gi) => {
        if (!g || !Array.isArray(g.points) || !g.points.length) err(`weldPoints: group ${gi} has no points`);
        g.points.forEach((p, i) => {
          if (where.has(p)) err(`weldPoints: point ${p} is in two groups (or twice in one)`);
          where.set(p, { g: gi, i });
        });
        if (g.to !== "first") {
          const w = g.to?.weights;
          if (!Array.isArray(w) || w.length !== g.points.length) err(`weldPoints: group ${gi} gives ${w?.length} weights for ${g.points.length} points`);
          if (w.some((x) => !(Number.isFinite(x) && x >= 0)) || !(w.reduce((s, x) => s + x, 0) > 0)) err(`weldPoints: group ${gi} weights are not non-negative numbers with a positive sum`);
        }
      });
      const R = (p: number): number => { const at = where.get(p); return at ? groups[at.g].points[0] : p; };
      const weight = (p: number): number => { const at = where.get(p); if (!at) return 1; const g = groups[at.g]; return g.to === "first" ? (at.i === 0 ? 1 : 0) : g.to.weights[at.i]; };
      const order = (p: number): number => where.get(p)?.i ?? 0;
      /** 挤在一起的几个里取谁：权重大的；一样大取组里靠前的（焊到第一个点 = 第一个点）。挤在一起的总是同一组的点。 */
      const better = (p: number, q: number): boolean => { const wp = weight(p), wq = weight(q); return wp !== wq ? wp > wq : order(p) < order(q); };
      // ---- 点：落在哪；值照谁（并成 = 第一个点自己的；之间 = 每一列照自己的声明，按组里的权重混 / 取权重最大的）
      const targets: number[] = [], pointWrites: Write[] = [];
      for (const g of groups) {
        const at = new Float64Array(3 * g.points.length);
        b.pointsAt(g.points, at);
        if (g.to === "first") targets.push(at[0], at[1], at[2]);
        else { const w = g.to.weights, s = w.reduce((x, y) => x + y, 0); for (let k = 0; k < 3; k++) { let v = 0; w.forEach((wi, i) => { v += wi * at[3 * i + k]; }); targets.push(v / s); } }
        if (g.to !== "first") pointWrites.push(...blendValues("point", g.points[0], { rows: g.points, weights: g.to.weights }));
      }
      // ---- 面：每张碰到的面算新的一圈（角：挨着的挤成一个；同一个点出现两次在那里剪开）
      // 角「一伙角一起走」（属性规程第七¾节第 3 条）：挤成一个的那几个角，点是「之间」（带权重）= 照那几个点的权重夹成一个（mix）；点是「并成」= 取排在最前的那个点的角。
      type Item = { readonly p: number; readonly c: number; readonly pos: number; own: boolean; readonly mix: Blend | null };
      const betweenGroup = (p: number): boolean => { const at = where.get(p); return !!at && groups[at.g].to !== "first"; };
      const touched = asc([...where.keys()].flatMap((p) => facesOfPoint(p)));
      const facePlans = touched.map((f): { f: number; cs: number[]; was: number[]; loops: Item[][]; selfTouch?: true } => {
        const cs = ringCorners(f), was = cs.map((c) => b.cornerPoint(c)), pts = was.map(R), n = cs.length;
        let s0 = 0;
        while (s0 < n && pts[s0] === pts[(s0 - 1 + n) % n]) s0++;
        if (s0 === n) return { f, cs, was, loops: [] as Item[][] };
        const runs: { p: number; cs: number[]; pos: number }[] = [];
        for (let k = 0; k < n; k++) {
          const i = (s0 + k) % n, last = runs[runs.length - 1];
          if (last && last.p === pts[i]) last.cs.push(cs[i]); else runs.push({ p: pts[i], cs: [cs[i]], pos: i });
        }
        const items: Item[] = runs.map((r) => { let c = r.cs[0]; for (const d of r.cs) if (better(b.cornerPoint(d), b.cornerPoint(c))) c = d; return { p: r.p, c, pos: Math.min(...r.cs.map((d) => cs.indexOf(d))), own: r.cs.some((d) => b.cornerPoint(d) === r.p), mix: r.cs.length > 1 && betweenGroup(b.cornerPoint(c)) ? { rows: r.cs, weights: r.cs.map((d) => weight(b.cornerPoint(d))) } : null }; });
        // 环上同一个点出现两次：Blender 只在其中一处本来就是那个点时剪开（remdoubles_splitface：l_tar 是这张面上焊到的那个点的角）；
        // 两处都是焊过来的、那个点本来不在这张面上 = 做不出这张面（remdoubles_createface 的 VERT_IN_FACE），整张删掉。
        const loops: Item[][] = [], cur: Item[] = [], at = new Map<number, number>();
        for (const it of items) {
          const j = at.get(it.p);
          if (j !== undefined) {
            if (!cur[j].own && !it.own) return { f, cs, was, loops: [], selfTouch: true };
            const loop = cur.splice(j); for (const x of loop) at.delete(x.p); loops.push(loop);
            it.own = true;   // 剪开后两半各有一个这个点的角
          }
          at.set(it.p, cur.length); cur.push(it);
        }
        loops.push(cur);
        return { f, cs, was, loops: loops.filter((l) => l.length >= 3) };   // 两个角的那一圈 = 刺：不成面，那条边留着
      });
      const kept = facePlans.map((x) => {
        if (!x.loops.length) return -1;
        let best = 0;
        x.loops.forEach((l, i) => { const L = x.loops[best]; if (l.length > L.length || (l.length === L.length && Math.min(...l.map((y) => y.pos)) < Math.min(...L.map((y) => y.pos)))) best = i; });
        return best;
      });
      const newRings: number[][] = [], newFrom: number[] = [], newCornerSrc: Source[] = [], cornerWrites: Write[] = [];
      facePlans.forEach((x, i) => x.loops.forEach((l, j) => {
        if (j === kept[i]) { for (const y of l) if (y.mix) cornerWrites.push(...blendValues("corner", y.c, y.mix)); return; }   // 留下的那一圈：角的行留着，夹出来的值写回那一行
        newRings.push(l.map((y) => y.p)); newFrom.push(x.f); newCornerSrc.push(...l.map((y): Source => (y.mix && most(y.mix) >= 0 ? y.mix : y.c)));
      }));
      const faceCells = cellsFor("face", newFrom, newFrom.map(() => -1)), newCornerCells = cellsFor("corner", newCornerSrc, newCornerSrc.map(() => -1));
      // ---- 边：两头焊到一起的删；几条焊成同一对点的留行小的、照规则并；一头换了点的换那一头
      const touchedE = asc([...where.keys()].flatMap((p) => b.edgesOfPoint(p)));
      const dropE: number[] = [], byPair = new Map<string, number[]>();
      for (const e of touchedE) {
        const [u, v] = b.edgePoints(e), U = R(u), V = R(v);
        if (U === V) { dropE.push(e); continue; }
        const key = pk(U, V), list = byPair.get(key);
        if (list) list.push(e); else byPair.set(key, [e]);
      }
      const edgeVals: { writes: Write[]; notes: MeshComment[] }[] = [], keepOf = new Map<string, number>(), dupE: { e: number; keep: number }[] = [];
      const collapse = new Set(dropE);   // 两头焊到一起的（塌掉的边）
      for (const [key, list] of byPair) {
        const keep = list[0];
        keepOf.set(key, keep);
        if (list.length > 1) { edgeVals.push(mergeValues("edge", keep, list)); for (const e of list.slice(1)) dupE.push({ e, keep }); }   // list 照行号升序（touchedE 升序），留的 = 第一个
      }
      // ---- 写（第 65 刀，加二：点并进点 + 边并进边拼出来）
      const gone: GoneFace[] = [];
      facePlans.forEach((x, i) => {   // ① 塌掉的面先删
        noteStart(x.f, x.was.map((p, j) => ({ c: x.cs[j], p })));
        if (kept[i] < 0) { b.deleteFaces([x.f]); goneFaces.add(x.f); gone.push({ face: x.f, why: x.selfTouch ? "selfTouch" : "collapsed", ring: x.was }); }
      });
      // ② 边挪到焊后的点上：和焊到的那个点之间没有边 = 点并进点（BM_vert_splice，角跟着过去）；有边（塌掉的那条）= 别的边一条一条换那一头，角等换圈时过去
      for (const p of asc([...where.keys()].filter((q) => R(q) !== q))) {
        const into = R(p), es = b.edgesOfPoint(p);
        if (!es.some((e) => { const [u, v] = b.edgePoints(e); return (u === p ? v : u) === into; })) { b.splicePoints(p, into); continue; }
        for (const e of es) if (!collapse.has(e)) { const [u] = b.edgePoints(e); b.setEdgeEnd(e, u === p ? 0 : 1, into); }
      }
      const pickKeep = (x: number, y: number): number | undefined => keepOf.get(pk(x, y));   // 同一对点暂时两行时，用留下的那行
      facePlans.forEach((x, i) => {   // ③ 留下的面换圈
        if (kept[i] < 0) return;
        const loop = x.loops[kept[i]];
        b.setRing(x.f, loop.map((y): RingSlot => (b.cornerPoint(y.c) === y.p ? { keep: y.c } : { move: y.c, to: y.p })), ringEdges(loop.map((y) => y.p), pickKeep));
      });
      const born = newRings.length ? b.addFaces(newRings, newRings.map((r) => ringEdges(r, pickKeep)), faceCells, newCornerCells).faces : [];
      if (correcting) born.forEach((f, i) => noteBornFrom(f, newFrom[i]));
      for (const f of born) bornFaces.add(f);
      for (const { e, keep } of dupE) b.spliceEdges(e, keep);   // ④ 焊成同一对点的几行并成留下的那行（BM_edge_splice）
      if (collapse.size) b.deleteEdges(asc([...collapse]));   // ⑤ 塌掉的边：换完圈没有角走它了
      for (const v of edgeVals) apply(v.writes, v.notes);
      apply(pointWrites);
      apply(cornerWrites);
      // ---- 和别的面同一圈点（同向或反向）：留行最小的，别的删掉
      const mine = new Set([...touched.filter((_, i) => kept[i] >= 0), ...born]), seenKey = new Map<string, number[]>();
      for (const f of asc([...mine].flatMap((f) => facesOfPoint(ringPoints(f)[0])))) {
        const key = ringKey(ringPoints(f)), list = seenKey.get(key);
        if (list) list.push(f); else seenKey.set(key, [f]);
      }
      const wasOf = new Map(facePlans.map((x) => [x.f, x.was] as const));
      for (const list of seenKey.values()) {
        if (list.length < 2 || !list.some((f) => mine.has(f))) continue;
        const [keep, ...rest] = list;
        for (const f of rest) gone.push({ face: f, why: "overlaps", ring: wasOf.get(f) ?? ringPoints(f), overlaps: keep });
        b.deleteFaces(rest);
        for (const f of rest) goneFaces.add(f);
      }
      // ---- 点：留下的落到位置上，别的删掉
      const survivors = groups.map((g) => g.points[0]);
      b.movePoints(survivors, targets);
      const others = asc(groups.flatMap((g) => g.points.slice(1)));
      if (others.length) b.deletePoints(others);
      return { points: survivors, goneFaces: gone };
    },
    whyNotJoinFaces: (edge) => planJoinFaces(edge).block,
    whyNotJoinEdges: (point) => planJoinEdges(point).block,
  };
  return { mesh, comments, finish, joinedFaces };
}
