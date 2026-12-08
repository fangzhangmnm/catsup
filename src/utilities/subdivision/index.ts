// src/utilities/subdivision/index.ts —— 小库：Catmull–Clark 细分。只认识一份多边形的拓扑（点、边、角、面四组数组），不认识文件格式、列的声明、修改器、元婴。
// created 2026-12-08 by Claude Fable 5.2（修改器工单 ai-docs/20261207-modifier-workorder.md 第 6 刀：「分的算法本身不依赖格式，放小库，修改器只是包一层」）。
//
// 吃进去：点的位置；边的两头；角（它的点、圈上的下一个角、它起头的那条边）；面（圈上的第一个角）；每一组哪些行活着。
// 吐出来：分了 levels 级之后的同一种四组数组，加上每一行的来历——
//   · origin：这一行照着吃进来的哪一行（整行照抄）；−1 = 不照着哪一行。
//   · blend（点、角）：origin 是 −1 的行夹在吃进来的哪几行之间、各占多少（线性的：边的中点 = 两头各一半，面的中心 = 一圈的平均）。
//     位置是平滑过的（Catmull–Clark），在 position 里；别的量要线性分就照 blend（UV 的区域照样一分四、不做平滑，user 11-10）。
//
// 行怎么排（吃进来的行都留着、还是「最像它」的那一样东西；新造的在末尾。所以吃进来的行号在结果里照旧指得准，结果能照行号写回去）：
//   · 点：吃进来的点留在原来的行（位置换成平滑过的）；每条边一个边点、每张面一个面点，排在末尾。
//   · 边：一条边分成两段——挨着它第一头的那一段留在原来的行，另一段在末尾；面里面新长的边（边点到面点）在末尾，不照着哪条边。
//   · 面：k 个角的面分成 k 个四边形——第一个角的那一个留在原来的行，别的在末尾；都照着原来那张面。
//   · 角：每个四边形四个角——老点上的那一个留在原来那个角的行；边点上的两个、面点上的一个在末尾（夹在老角之间，见 blend）。
//
// 规则（照折纸的语义：不要求闭合，不要求流形）：
//   · 面点 = 一圈点的平均。
//   · 边点：恰好被面的圈走过两次的边 = 两头和两个面点的平均；别的（开口上的、三张面共用的、没有面的线）= 两头的中点。
//   · 老点：数它身上「不是恰好两次」的边（下面叫破边）。没有面用它 = 不动；破边三条以上 = 不动；破边恰好两条 = 沿这两条边 (A + 6P + B) / 8；
//     别的 = (Q + ΣA / n + (n − 2) P) / n（Q = 它身上的面点的平均，A = 它的边的另一头，n = 边数；就是课本上的 (Q + 2R + (n − 3) P) / n）。
//   · 一张面的圈把同一条边走两次：面里面只长一条到面点的新边，两处共用。
// 表不满足「角在面的圈上、角起头的边连着这个角和下一个角的点」= 抛。

/** 一份多边形的拓扑。只读。alive = 一行一格，不是 0 = 活着。 */
export interface PolyMesh {
  readonly pointRows: number; readonly pointAlive: Uint8Array; readonly position: ArrayLike<number>;
  readonly edgeRows: number; readonly edgeAlive: Uint8Array; readonly edgePoint: ArrayLike<number>;
  readonly cornerRows: number; readonly cornerAlive: Uint8Array; readonly cornerPoint: ArrayLike<number>; readonly cornerNext: ArrayLike<number>; readonly cornerEdge: ArrayLike<number>;
  readonly faceRows: number; readonly faceAlive: Uint8Array; readonly faceCorner: ArrayLike<number>;
}
/** 第 i 行夹在 row[start[i] .. start[i + 1]) 这几行之间，各占 weight 那么多（加起来是 1）。空 = 没有。 */
export interface Blend { readonly start: Int32Array; readonly row: Int32Array; readonly weight: Float64Array }
export interface Subdivided {
  readonly mesh: PolyMesh;
  readonly origin: { readonly point: Int32Array; readonly edge: Int32Array; readonly corner: Int32Array; readonly face: Int32Array };
  readonly blend: { readonly point: Blend; readonly corner: Blend };
}

class BlendBuilder {
  readonly #start: number[] = [0]; readonly #row: number[] = []; readonly #weight: number[] = [];
  /** 接着排下一行。 */
  next(rows: readonly number[], weight: number): void { for (const r of rows) { this.#row.push(r); this.#weight.push(weight); } this.#start.push(this.#row.length); }
  pairs(rows: readonly number[], weights: readonly number[]): void { for (let i = 0; i < rows.length; i++) { this.#row.push(rows[i]); this.#weight.push(weights[i]); } this.#start.push(this.#row.length); }
  empty(n: number): void { for (let i = 0; i < n; i++) this.#start.push(this.#row.length); }
  done(): Blend { return { start: Int32Array.from(this.#start), row: Int32Array.from(this.#row), weight: Float64Array.from(this.#weight) }; }
}

const bad = (what: string): never => { throw new Error(`subdivision: ${what}`); };

/** 分一级。 */
function once(m: PolyMesh): Subdivided {
  const nP = m.pointRows, nE = m.edgeRows, nC = m.cornerRows, nF = m.faceRows;
  const pos = m.position, ep = m.edgePoint, cPoint = m.cornerPoint, cNext = m.cornerNext, cEdge = m.cornerEdge, fCorner = m.faceCorner;

  // ---- 每张面的一圈角
  const ringStart = new Int32Array(nF + 1), ring: number[] = [];
  for (let f = 0; f < nF; f++) {
    if (m.faceAlive[f]) {
      const first = fCorner[f];
      let c = first, n = 0;
      do {
        if (!(c >= 0 && c < nC) || !m.cornerAlive[c] || ++n > nC) bad(`face ${f}: its ring of corners does not close`);
        const p = cPoint[c], e = cEdge[c];
        if (!(p >= 0 && p < nP) || !m.pointAlive[p]) bad(`corner ${c}: no such point`);
        if (!(e >= 0 && e < nE) || !m.edgeAlive[e]) bad(`corner ${c}: no such edge`);
        ring.push(c); c = cNext[c];
      } while (c !== first);
    }
    ringStart[f + 1] = ring.length;
  }
  const nR = ring.length;

  // ---- 新点的行：边点、面点
  const edgePt = new Int32Array(nE).fill(-1), facePt = new Int32Array(nF).fill(-1);
  let rowsP = nP;
  for (let e = 0; e < nE; e++) if (m.edgeAlive[e]) edgePt[e] = rowsP++;
  for (let f = 0; f < nF; f++) if (m.faceAlive[f]) facePt[f] = rowsP++;
  const position = new Float64Array(3 * rowsP), originP = new Int32Array(rowsP).fill(-1), aliveP = new Uint8Array(rowsP).fill(1);
  for (let p = 0; p < nP; p++) { originP[p] = p; aliveP[p] = m.pointAlive[p] ? 1 : 0; }
  const blendP = new BlendBuilder();
  blendP.empty(nP);

  // ---- 面点；每条边被圈走过几次、走过它的面点加起来；每个点身上的面点加起来
  const uses = new Int32Array(nE), edgeFaceSum = new Float64Array(3 * nE), pointFaces = new Int32Array(nP), pointFaceSum = new Float64Array(3 * nP);
  for (let f = 0; f < nF; f++) {
    const s = ringStart[f], k = ringStart[f + 1] - s;
    if (!k) continue;
    let x = 0, y = 0, z = 0;
    for (let i = 0; i < k; i++) { const p = 3 * cPoint[ring[s + i]]; x += pos[p]; y += pos[p + 1]; z += pos[p + 2]; }
    x /= k; y /= k; z /= k;
    const q = 3 * facePt[f];
    position[q] = x; position[q + 1] = y; position[q + 2] = z;
    for (let i = 0; i < k; i++) {
      const c = ring[s + i], e = cEdge[c], p = cPoint[c];
      uses[e]++; edgeFaceSum[3 * e] += x; edgeFaceSum[3 * e + 1] += y; edgeFaceSum[3 * e + 2] += z;
      pointFaces[p]++; pointFaceSum[3 * p] += x; pointFaceSum[3 * p + 1] += y; pointFaceSum[3 * p + 2] += z;
    }
  }
  // ---- 边点；每个点身上的边（几条、另一头加起来、破边几条、破边的另一头加起来）
  const pointEdges = new Int32Array(nP), otherSum = new Float64Array(3 * nP), broken = new Int32Array(nP), brokenSum = new Float64Array(3 * nP);
  for (let e = 0; e < nE; e++) {
    if (!m.edgeAlive[e]) continue;
    const a = ep[2 * e], b = ep[2 * e + 1];
    if (!(a >= 0 && a < nP) || !(b >= 0 && b < nP) || !m.pointAlive[a] || !m.pointAlive[b]) bad(`edge ${e}: no such point`);
    const A = 3 * a, B = 3 * b, q = 3 * edgePt[e], inner = uses[e] === 2;
    for (let i = 0; i < 3; i++) position[q + i] = inner ? (pos[A + i] + pos[B + i] + edgeFaceSum[3 * e + i]) / 4 : (pos[A + i] + pos[B + i]) / 2;
    pointEdges[a]++; pointEdges[b]++;
    for (let i = 0; i < 3; i++) { otherSum[A + i] += pos[B + i]; otherSum[B + i] += pos[A + i]; }
    if (!inner) { broken[a]++; broken[b]++; for (let i = 0; i < 3; i++) { brokenSum[A + i] += pos[B + i]; brokenSum[B + i] += pos[A + i]; } }
    blendP.next([a, b], 0.5);
  }
  for (let f = 0; f < nF; f++) {
    const s = ringStart[f], k = ringStart[f + 1] - s;
    if (m.faceAlive[f]) blendP.next(ring.slice(s, s + k).map((c) => cPoint[c]), k ? 1 / k : 0);
  }
  // ---- 老点
  for (let p = 0; p < nP; p++) {
    const P = 3 * p;
    if (!m.pointAlive[p] || pointFaces[p] === 0 || broken[p] >= 3) { position[P] = pos[P]; position[P + 1] = pos[P + 1]; position[P + 2] = pos[P + 2]; continue; }
    if (broken[p] === 2) { for (let i = 0; i < 3; i++) position[P + i] = (brokenSum[P + i] + 6 * pos[P + i]) / 8; continue; }
    const n = pointEdges[p], fN = pointFaces[p];
    for (let i = 0; i < 3; i++) position[P + i] = (pointFaceSum[P + i] / fN + otherSum[P + i] / n + (n - 2) * pos[P + i]) / n;
  }

  // ---- 边：两段（第一头那一段留在原来的行），加面里面新长的
  const half = new Int32Array(nE).fill(-1);
  let rowsE = nE;
  for (let e = 0; e < nE; e++) if (m.edgeAlive[e]) half[e] = rowsE++;
  // 面里面的新边：每张面、圈上每条不重复的边一条（边点 → 面点）
  const innerOf = new Int32Array(nR), innerEnds: number[] = [];
  for (let f = 0; f < nF; f++) {
    const s = ringStart[f], k = ringStart[f + 1] - s, seen = new Map<number, number>();
    for (let i = 0; i < k; i++) {
      const e = cEdge[ring[s + i]];
      let row = seen.get(e);
      if (row === undefined) { row = rowsE++; seen.set(e, row); innerEnds.push(edgePt[e], facePt[f]); }
      innerOf[s + i] = row;
    }
  }
  const edgePoint = new Int32Array(2 * rowsE), originE = new Int32Array(rowsE).fill(-1), aliveE = new Uint8Array(rowsE).fill(1);
  for (let e = 0; e < nE; e++) {
    originE[e] = e; aliveE[e] = m.edgeAlive[e] ? 1 : 0;
    if (!m.edgeAlive[e]) { edgePoint[2 * e] = ep[2 * e]; edgePoint[2 * e + 1] = ep[2 * e + 1]; continue; }
    edgePoint[2 * e] = ep[2 * e]; edgePoint[2 * e + 1] = edgePt[e];
    const h = half[e];
    originE[h] = e; edgePoint[2 * h] = edgePt[e]; edgePoint[2 * h + 1] = ep[2 * e + 1];
  }
  const innerFirst = rowsE - (innerEnds.length >> 1);
  for (let i = 0; i < innerEnds.length; i++) edgePoint[2 * innerFirst + i] = innerEnds[i];
  /** 边 e 分出来的两段里挨着点 p 的那一段。 */
  const piece = (e: number, p: number): number => (ep[2 * e] === p ? e : ep[2 * e + 1] === p ? half[e] : bad(`edge ${e} does not touch point ${p}`));

  // ---- 角、面
  const rowsC = nC + 3 * nR, rowsF = nF + nR - countAlive(m.faceAlive, nF, ringStart);
  const cornerPoint = new Int32Array(rowsC), cornerNext = new Int32Array(rowsC), cornerEdge = new Int32Array(rowsC), originC = new Int32Array(rowsC).fill(-1), aliveC = new Uint8Array(rowsC).fill(1);
  for (let c = 0; c < nC; c++) { originC[c] = c; aliveC[c] = m.cornerAlive[c] ? 1 : 0; cornerPoint[c] = cPoint[c]; cornerNext[c] = cNext[c]; cornerEdge[c] = cEdge[c]; }
  const faceCorner = new Int32Array(rowsF), originF = new Int32Array(rowsF).fill(-1), aliveF = new Uint8Array(rowsF).fill(1);
  for (let f = 0; f < nF; f++) { originF[f] = f; aliveF[f] = m.faceAlive[f] ? 1 : 0; faceCorner[f] = fCorner[f]; }
  const blendC = new BlendBuilder();
  blendC.empty(nC);
  let newC = nC, newF = nF;
  for (let f = 0; f < nF; f++) {
    const s = ringStart[f], k = ringStart[f + 1] - s;
    if (!k) continue;
    const all = ring.slice(s, s + k);
    for (let i = 0; i < k; i++) {
      const c = ring[s + i], before = ring[s + ((i - 1 + k) % k)], after = ring[s + ((i + 1) % k)];
      const p = cPoint[c], e = cEdge[c], eBefore = cEdge[before];
      // 这个角的四边形：p → e 的边点 → 面点 → 前一条边的边点
      const onEdge = newC++, onFace = newC++, onBefore = newC++;
      cornerPoint[c] = p; cornerNext[c] = onEdge; cornerEdge[c] = piece(e, p);
      cornerPoint[onEdge] = edgePt[e]; cornerNext[onEdge] = onFace; cornerEdge[onEdge] = innerOf[s + i];
      cornerPoint[onFace] = facePt[f]; cornerNext[onFace] = onBefore; cornerEdge[onFace] = innerOf[s + ((i - 1 + k) % k)];
      cornerPoint[onBefore] = edgePt[eBefore]; cornerNext[onBefore] = c; cornerEdge[onBefore] = piece(eBefore, p);
      blendC.next([c, after], 0.5); blendC.next(all, 1 / k); blendC.next([before, c], 0.5);
      const row = i === 0 ? f : newF++;
      originF[row] = f; faceCorner[row] = c;
    }
  }
  return {
    mesh: { pointRows: rowsP, pointAlive: aliveP, position, edgeRows: rowsE, edgeAlive: aliveE, edgePoint, cornerRows: rowsC, cornerAlive: aliveC, cornerPoint, cornerNext, cornerEdge, faceRows: rowsF, faceAlive: aliveF, faceCorner },
    origin: { point: originP, edge: originE, corner: originC, face: originF },
    blend: { point: blendP.done(), corner: blendC.done() },
  };
}
/** 有圈的面有几张（每张少加一行：第一个四边形留在原来的行）。 */
function countAlive(alive: Uint8Array, n: number, ringStart: Int32Array): number {
  let k = 0;
  for (let f = 0; f < n; f++) if (alive[f] && ringStart[f + 1] > ringStart[f]) k++;
  return k;
}

/** 两级的来历合成一级：inner = 前一级的（指着最开始的行），outer = 这一级的（指着前一级的行）。 */
function composedOrigin(inner: Int32Array, outer: Int32Array): Int32Array {
  const out = new Int32Array(outer.length);
  for (let i = 0; i < outer.length; i++) { const r = outer[i]; out[i] = r >= 0 ? inner[r] : -1; }
  return out;
}
/** 两级的 blend 合成一级。这一级的一行：照着前一级的一行（outerOrigin ≥ 0）= 那一行在前一级是夹出来的就接过它的 blend；
 *  夹在前一级的几行之间 = 每一行换成它在最开始的那一行（或者它自己的 blend），权重乘起来、同一行的加起来。 */
function composedBlend(innerOrigin: Int32Array, inner: Blend, outerOrigin: Int32Array, outer: Blend): Blend {
  const b = new BlendBuilder(), acc = new Map<number, number>();
  const spread = (r: number, w: number): void => {
    if (innerOrigin[r] >= 0) { acc.set(innerOrigin[r], (acc.get(innerOrigin[r]) ?? 0) + w); return; }
    for (let j = inner.start[r]; j < inner.start[r + 1]; j++) acc.set(inner.row[j], (acc.get(inner.row[j]) ?? 0) + w * inner.weight[j]);
  };
  for (let i = 0; i < outerOrigin.length; i++) {
    acc.clear();
    const o = outerOrigin[i];
    if (o >= 0) { if (innerOrigin[o] < 0) spread(o, 1); }
    else for (let j = outer.start[i]; j < outer.start[i + 1]; j++) spread(outer.row[j], outer.weight[j]);
    b.pairs([...acc.keys()], [...acc.values()]);
  }
  return b.done();
}

/** Catmull–Clark 细分 levels 级（levels ≥ 1 的整数）。来历都指着吃进来的这一份的行。 */
export function catmullClark(mesh: PolyMesh, levels: number): Subdivided {
  if (!Number.isInteger(levels) || levels < 1) bad("levels is a whole number, 1 or more");
  let cur = once(mesh);
  for (let l = 1; l < levels; l++) {
    const next = once(cur.mesh);
    cur = {
      mesh: next.mesh,
      origin: { point: composedOrigin(cur.origin.point, next.origin.point), edge: composedOrigin(cur.origin.edge, next.origin.edge), corner: composedOrigin(cur.origin.corner, next.origin.corner), face: composedOrigin(cur.origin.face, next.origin.face) },
      blend: { point: composedBlend(cur.origin.point, cur.blend.point, next.origin.point, next.blend.point), corner: composedBlend(cur.origin.corner, cur.blend.corner, next.origin.corner, next.blend.corner) },
    };
  }
  return cur;
}
