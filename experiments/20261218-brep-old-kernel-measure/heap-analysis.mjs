// experiments/20261218-brep-old-kernel-measure/heap-analysis.mjs —— 读一份 V8 heap snapshot：按构造函数名汇总、按支配树算每个字段的 retained size。
// created 2026-12-18 by Claude Opus 5.5（BRep 工单第 2 刀的量，D 项用）。
// retained size = 支配树里这个对象底下的 self size 之和（去掉它，GC 能收走的那些）；支配树用 Cooper–Harvey–Kennedy 的迭代算法，弱边不算。
import * as fs from "node:fs";

export function loadSnapshot(file) {
  const snap = JSON.parse(fs.readFileSync(file, "utf8"));
  const meta = snap.snapshot.meta;
  const NF = meta.node_fields, EF = meta.edge_fields;
  const H = {
    nodes: snap.nodes, edges: snap.edges, strings: snap.strings,
    NW: NF.length, EW: EF.length,
    nType: NF.indexOf("type"), nName: NF.indexOf("name"), nSize: NF.indexOf("self_size"), nEdges: NF.indexOf("edge_count"),
    eType: EF.indexOf("type"), eName: EF.indexOf("name_or_index"), eTo: EF.indexOf("to_node"),
    nodeTypes: meta.node_types[0], edgeTypes: meta.edge_types[0],
  };
  H.count = H.nodes.length / H.NW;
  H.firstEdge = new Uint32Array(H.count + 1);
  for (let i = 0, e = 0; i < H.count; i++) { H.firstEdge[i] = e; e += H.nodes[i * H.NW + H.nEdges] * H.EW; H.firstEdge[i + 1] = e; }
  return H;
}
export const typeOf = (H, i) => H.nodeTypes[H.nodes[i * H.NW + H.nType]];
export const nameOf = (H, i) => H.strings[H.nodes[i * H.NW + H.nName]];
export const sizeOf = (H, i) => H.nodes[i * H.NW + H.nSize];
/** 汇总的键：对象 = 构造函数名；别的 = (种类) 名字。 */
export function keyOf(H, i) {
  const type = typeOf(H, i), name = nameOf(H, i);
  if (type === "string" || type === "concatenated string" || type === "sliced string") return "(string)";
  if (type === "number") return "(heap number)";
  if (type === "object") return name;
  if (type === "code") return "(code)";
  if (type === "closure") return "(closure)";
  return `(${type}) ${name.length > 40 ? name.slice(0, 40) + "…" : name}`;
}
export function aggregate(H, pick = () => true) {
  const agg = new Map();
  for (let i = 0; i < H.count; i++) {
    if (!pick(i)) continue;
    const k = keyOf(H, i), a = agg.get(k) ?? { count: 0, size: 0 };
    a.count++; a.size += sizeOf(H, i); agg.set(k, a);
  }
  return agg;
}
/** 节点 i 上名叫 name 的属性边指向谁（没有 = -1）。 */
export function prop(H, i, name) {
  if (i < 0) return -1;
  for (let e = H.firstEdge[i]; e < H.firstEdge[i + 1]; e += H.EW) {
    const t = H.edgeTypes[H.edges[e + H.eType]];
    if ((t === "property" || t === "internal") && H.strings[H.edges[e + H.eName]] === name) return H.edges[e + H.eTo] / H.NW;
  }
  return -1;
}
export function findByName(H, type, name) {
  for (let i = 0; i < H.count; i++) if (typeOf(H, i) === type && nameOf(H, i) === name) return i;
  return -1;
}

/** 支配树：idom[i]（根 = 节点 0；从根走不到的 = -1）、后序号、retained size。 */
export function dominators(H) {
  const N = H.count;
  const weak = H.edgeTypes.indexOf("weak");
  // 后继（跳过弱边）
  const succStart = new Uint32Array(N + 1);
  for (let i = 0; i < N; i++) { let c = 0; for (let e = H.firstEdge[i]; e < H.firstEdge[i + 1]; e += H.EW) if (H.edges[e + H.eType] !== weak) c++; succStart[i + 1] = succStart[i] + c; }
  const succ = new Uint32Array(succStart[N]);
  for (let i = 0, k = 0; i < N; i++) for (let e = H.firstEdge[i]; e < H.firstEdge[i + 1]; e += H.EW) if (H.edges[e + H.eType] !== weak) succ[k++] = H.edges[e + H.eTo] / H.NW;
  // 从根的迭代 DFS → 后序
  const post = new Int32Array(N).fill(-1), order = new Uint32Array(N);
  const visited = new Uint8Array(N), stackNode = new Uint32Array(N), stackPos = new Uint32Array(N);
  let sp = 0, pn = 0;
  stackNode[0] = 0; stackPos[0] = succStart[0]; visited[0] = 1; sp = 1;
  while (sp) {
    const v = stackNode[sp - 1];
    if (stackPos[sp - 1] < succStart[v + 1]) {
      const w = succ[stackPos[sp - 1]++];
      if (!visited[w]) { visited[w] = 1; stackNode[sp] = w; stackPos[sp] = succStart[w]; sp++; }
    } else { post[v] = pn; order[pn++] = v; sp--; }
  }
  // 前驱（只要走得到的）
  const predCount = new Uint32Array(N + 1);
  for (let v = 0; v < N; v++) if (visited[v]) for (let k = succStart[v]; k < succStart[v + 1]; k++) predCount[succ[k] + 1]++;
  for (let i = 0; i < N; i++) predCount[i + 1] += predCount[i];
  const pred = new Uint32Array(predCount[N]), fill = predCount.slice(0, N);
  for (let v = 0; v < N; v++) if (visited[v]) for (let k = succStart[v]; k < succStart[v + 1]; k++) pred[fill[succ[k]]++] = v;
  // CHK：按逆后序迭代
  const idom = new Int32Array(N).fill(-1);
  idom[0] = 0;
  const intersect = (a, b) => { while (a !== b) { while (post[a] < post[b]) a = idom[a]; while (post[b] < post[a]) b = idom[b]; } return a; };
  let changed = true, rounds = 0;
  while (changed) {
    changed = false; rounds++;
    for (let j = pn - 1; j >= 0; j--) {
      const b = order[j];
      if (b === 0) continue;
      let nd = -1;
      for (let k = predCount[b]; k < predCount[b + 1]; k++) { const p = pred[k]; if (idom[p] === -1) continue; nd = nd === -1 ? p : intersect(p, nd); }
      if (nd !== -1 && idom[b] !== nd) { idom[b] = nd; changed = true; }
    }
  }
  const retained = new Float64Array(N);
  for (let j = 0; j < pn; j++) { const v = order[j]; retained[v] += sizeOf(H, v); if (v !== 0) retained[idom[v]] += retained[v]; }
  return { idom, post, order, reached: pn, retained, rounds };
}

/** 每个节点归哪个根（支配树上离它最近的那个被点名的祖先；都不是 = -1）。 */
export function labelByRoots(H, D, roots) {
  const lab = new Int32Array(H.count).fill(-1);
  const rootIdx = new Map(roots.map((r, k) => [r, k]));
  for (let j = D.reached - 1; j >= 0; j--) {
    const v = D.order[j];
    const k = rootIdx.get(v);
    lab[v] = k !== undefined ? k : v === 0 ? -1 : lab[D.idom[v]];
  }
  return lab;
}
