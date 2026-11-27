// src/freeform/kernel/reverse-lookup.ts —— 反过来查的那一份：点上的角、点上的边（第六十一刀甲；设计第六节「表答不了的只有反过来查」）。
// created 2026-11-27 by Claude Opus 5.5（Catsup小弟）。
// 两份底座都用它（同一个函数出）。开的时候数两趟就建好，不用对照表：第一趟数每个点有几个、第二趟照前缀和填进一条长数组（CSR）。
// 一条命令里结构改了怎么保持对（施工的定，统筹允许）：不重建、不拍快照——
//   · 开的时候那一份只当「候选」：问的时候拿现在的表核一遍（角还活着、还指着这个点；边还活着、一头还是这个点），不对的不交。删行、改指走了都靠这一步。
//   · 这一条命令里新指到某个点的（新角、改指过来的角、新边、换了一头过来的边）记在一张小的追加单上，问的时候并进来、同样核一遍。
//   · 交回照行号升序、不重复（追加单空着时开的时候那一份本来就有序，不用排）。
// 第六十一刀丙（edited 2026-11-27 by Claude Opus 5.5；设计 ai-docs/20261127-freeform-read-side-design.md 第四节）：拆成两半——
//   · buildReverseIndex = 数两趟建的那一份（普通数据：四条 Int32Array），能照戳留着、读写两侧共用（名单上的 MeshRead 留的就是它）；
//   · lookupOver(index) = 一条命令自己的那一层：追加单住在这一层里，留着的那一份一格不改。

const EMPTY = new Int32Array(0);

export interface ReverseLookup {
  /** 指着 p 的角里，isNow(c) 说还对的（照行号升序）。 */
  corners(p: number, isNow: (c: number) => boolean): number[];
  /** 一头是 p 的边里，isNow(e) 说还对的（照行号升序）。 */
  edges(p: number, isNow: (e: number) => boolean): number[];
  /** 这一条命令里角 c 指到了点 p（新长或改指）。 */
  noteCorner(p: number, c: number): void;
  /** 这一条命令里边 e 的一头成了点 p（新长或换头）。 */
  noteEdge(p: number, e: number): void;
}

/** 数两趟建的那一份：第 p 个点的角 = cList[cStart[p] .. cStart[p + 1])，边同理（一条边两头是同一个点只记一次）。普通数据，建好不改。 */
export interface ReverseIndex { readonly points: number; readonly cStart: Int32Array; readonly cList: Int32Array; readonly eStart: Int32Array; readonly eList: Int32Array }

/** 数两趟建一份。cornerPoint(c) / edgeEnds(e) 交 −1 / null = 这一行不算（死的、空着的）。points = 点表的末尾。 */
export function buildReverseIndex(points: number, corners: number, cornerPoint: (c: number) => number, edges: number, edgeEnds: (e: number) => readonly [number, number] | null): ReverseIndex {
  const cStart = new Int32Array(points + 1), eStart = new Int32Array(points + 1);
  for (let c = 0; c < corners; c++) { const p = cornerPoint(c); if (p >= 0 && p < points) cStart[p + 1]++; }
  for (let e = 0; e < edges; e++) { const q = edgeEnds(e); if (!q) continue; if (q[0] >= 0 && q[0] < points) eStart[q[0] + 1]++; if (q[1] !== q[0] && q[1] >= 0 && q[1] < points) eStart[q[1] + 1]++; }
  for (let p = 0; p < points; p++) { cStart[p + 1] += cStart[p]; eStart[p + 1] += eStart[p]; }
  const cList = new Int32Array(cStart[points]), eList = new Int32Array(eStart[points]);
  const cFill = cStart.slice(0, points), eFill = eStart.slice(0, points);
  for (let c = 0; c < corners; c++) { const p = cornerPoint(c); if (p >= 0 && p < points) cList[cFill[p]++] = c; }
  for (let e = 0; e < edges; e++) { const q = edgeEnds(e); if (!q) continue; if (q[0] >= 0 && q[0] < points) eList[eFill[q[0]]++] = e; if (q[1] !== q[0] && q[1] >= 0 && q[1] < points) eList[eFill[q[1]]++] = e; }
  return { points, cStart, cList, eStart, eList };
}

/** 一条命令自己的一层：问的时候拿 isNow 核，这一条命令里记的追加单并进来。index 一格不改。 */
export function lookupOver(index: ReverseIndex): ReverseLookup {
  const { points, cStart, cList, eStart, eList } = index;
  const cMore = new Map<number, number[]>(), eMore = new Map<number, number[]>();
  const slice = (start: Int32Array, list: Int32Array, p: number): Int32Array => (Number.isInteger(p) && p >= 0 && p < points ? list.subarray(start[p], start[p + 1]) : EMPTY);
  const ask = (base: Int32Array, more: number[] | undefined, isNow: (x: number) => boolean): number[] => {
    const out: number[] = [];
    for (let i = 0; i < base.length; i++) if (isNow(base[i])) out.push(base[i]);
    if (!more) return out;
    for (const x of more) if (isNow(x)) out.push(x);
    out.sort((x, y) => x - y);
    let w = 0; for (let i = 0; i < out.length; i++) if (i === 0 || out[i] !== out[i - 1]) out[w++] = out[i];
    out.length = w;
    return out;
  };
  const note = (m: Map<number, number[]>, p: number, x: number): void => { const a = m.get(p); if (a) a.push(x); else m.set(p, [x]); };
  return {
    corners: (p, isNow) => ask(slice(cStart, cList, p), cMore.get(p), isNow),
    edges: (p, isNow) => ask(slice(eStart, eList, p), eMore.get(p), isNow),
    noteCorner: (p, c) => note(cMore, p, c),
    noteEdge: (p, e) => note(eMore, p, e),
  };
}

/** 数两趟建一份、再套一层自己的追加单（写的一侧每条命令开一次用这个；第六十一刀丙之前就是这样）。 */
export function buildReverseLookup(points: number, corners: number, cornerPoint: (c: number) => number, edges: number, edgeEnds: (e: number) => readonly [number, number] | null): ReverseLookup {
  return lookupOver(buildReverseIndex(points, corners, cornerPoint, edges, edgeEnds));
}
