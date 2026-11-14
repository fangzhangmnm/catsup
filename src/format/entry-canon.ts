// format/entry-canon.ts —— 组件定义的规范形：「同一个条目两边分叉了没有」靠它比（设计书 ai-docs/20261104-identity-layer-design.md §7）。身份还是 GUID，这里不当身份、不去重（10-30 否决的是内容哈希当身份）。created 2026-11-04 by Claude Opus 5.5（ID-4b）
// 构造：从整份文件形状出发，**只**规范化已知「存盘重开会乱序」或「只是代号」的部分，其余字段原样：
//   硬表面快照走写盘那一份规范序（brep-codec canonicalize：点 / 边 / 环 / 洞）+ 写盘的量化（坐标按 µm）；
//   槽号换成材质 GUID（槽表只是代号对照表，不单独比）；层代号换成层 GUID（各文件的层表各编各的）；组按 GUID 排（列表顺序没有语义）。
// 不比的只有两种派生量，都由点决定，且写盘后读回会被归一化挪一点（挪 2^-30 量级，比了就是假的「不一样」）：面的平面（点在面上、环的方向是数据）；圆弧的法向 / x 轴。
// 不加坐标公差：写盘怎么量化就怎么比。实例顺序是数据（同级先后），不排。extras 运行时不持有，比不了，不进比较。
// 没见过的字段走 ...rest 进比较：漏了 = 判不一样 = 多问一次（user 拍「弹窗」的那条线），不会静默吞改动。
import { canonicalize, toUm } from "./brep-codec.ts";
import { linearToSrgb, srgbToLinear } from "./color-space.ts";
import type { BrepSnapshot, Pt3 } from "../kernel/kernel.ts";
import type { Guid } from "../identity/guid.ts";
import type { CarriedJson, DefinitionDoc, MaterialDoc, MeshDoc, TextureDoc } from "./document.ts";

const byKey = <T>(xs: readonly T[], key: (x: T) => string): T[] => { const keyed = xs.map((x) => [key(x), x] as const); keyed.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)); return keyed.map((k) => k[1]); };
const um = (p: Pt3): readonly [number, number, number] => [toUm(p.x), toUm(p.y), toUm(p.z)];

function canonBrep(snap: BrepSnapshot, slotGuid: (slot: number) => Guid | null): unknown {
  const { vertices: _v, edges: _e, planes: _p, faces: _f, columns: _cols, curves: _c, ...rest } = snap;   // rest = 将来加的字段
  // 列（筑基第一步刀 2a）：canonicalize 已按写盘的边序 / 面序排好、去掉整列缺省的；声明一起比（同名不同声明 = 不一样）。material_index 的槽号换成材质 GUID。
  const c = canonicalize(snap), cols = byKey([...(c.columns ?? [])], (x) => x.def.id);
  const out = (id: string, v: number): unknown => (id === "material_index" ? slotGuid(v) : v);
  const faces = c.faces.map((f, i) => {
    const on: Record<string, unknown> = {};
    for (const col of cols) {
      const { id, on: dom, fill } = col.def;
      if (dom === "face") { const v = col.data[i]; if (v !== fill) on[id] = out(id, v); }
      else if (dom === "faceSide") for (const side of [0, 1]) { const v = col.data[i * 2 + side]; if (v !== fill) on[`${id}:${side}`] = out(id, v); }
    }
    return { outer: f.outer, holes: f.holes, layers: on };
  });
  const edgeColumns: Record<string, unknown> = {};
  for (const col of cols) if (col.def.on === "edge") { const at: [number, number][] = []; col.data.forEach((v, i) => { if (v !== col.def.fill) at.push([i, v]); }); edgeColumns[col.def.id] = at; }
  const curves = (c.curves ?? []).map((cv) => { if (!cv.params) return cv; const { center, radius, normal: _n, xaxis: _x, ...more } = cv.params; return { ...cv, params: { ...more, center: um(center), radius: toUm(radius) } }; });
  return { ...rest, vertices: c.vertices.map(um), edges: c.edges, faces: byKey(faces, (f) => f.outer.join()), columnDefs: cols.map((x) => x.def), edgeColumns, curves };
}

/** 网格体：点的下标原样（可能有重合的点，按坐标认会把「焊了」和「没焊」判成一样）；面从最小下标起转、面和边标记排序（存盘重开只会换这两样的序）；角上的列跟着面转（1-2½；施工单十八：列 = columns）。 */
function canonMesh(m: MeshDoc, slotGuid: (slot: number) => Guid | null): unknown {
  const { faceStart, faceLen, loopVert, faceMat, faceFlags, edgePairs, edgeFlags, columns, uv, ...rest } = m;
  // 比内容时每套排法看成一列（施工单十八第 1½ 刀：内存和文件里是「每面一个代号 + 每角坐标」，这里展开成和以前一样的「每套一列、这张面在这一套上有没有值」，
  //   所以速查表的先后、代号的号不影响比较）。别的列照旧。
  type Col = { guid: string; kind: string; arity: number; extra?: { json: unknown }; at(i: number): Float32Array | null };
  const uvCols: Col[] = [...new Set(uv?.sets ?? [])].map((g) => ({ guid: g, kind: "uv", arity: 2, at: (i: number): Float32Array | null => (uv!.sets[uv!.faceSet[i]] === g ? uv!.data.subarray(2 * faceStart[i], 2 * (faceStart[i] + faceLen[i])) : null) }));
  const fileCols: Col[] = (columns ?? []).map((c) => ({ guid: c.guid, kind: c.kind, arity: c.arity, extra: c.extra, at: (i: number): Float32Array | null => { const v = c.values.subarray(c.arity * faceStart[i], c.arity * (faceStart[i] + faceLen[i])); return Number.isNaN(v[0]) ? null : v; } }));
  const cols = byKey([...fileCols, ...uvCols], (c) => c.guid);   // 列表顺序没有语义：按身份号排，每张面上的键也按这个序
  // 每张面从最小下标起转；角上的列跟着同一张面、同样转（存盘重开只会换面的序和环的起点，角上的数跟着角走）。这一列上没有值 = null。
  const faces = Array.from(faceStart, (start, i) => {
    const n = faceLen[i], ring = Array.from(loopVert.subarray(start, start + n));
    let at = 0; for (let k = 1; k < n; k++) if (ring[k] < ring[at]) at = k;
    const turn = <T>(xs: readonly T[], w: number): T[] => [...xs.slice(at * w), ...xs.slice(0, at * w)];
    const col: Record<string, number[] | null> = {};
    for (const c of cols) { const v = c.at(i); col[c.guid] = v ? turn(Array.from(v), c.arity) : null; }
    return { ring: turn(ring, 1), mat: faceMat[i] >= 0 ? slotGuid(faceMat[i]) : null, flags: faceFlags[i], ...(cols.length ? { col } : {}) };
  });
  const edges = Array.from(edgeFlags, (flags, i) => { const a = edgePairs[2 * i], b = edgePairs[2 * i + 1]; return { a: Math.min(a, b), b: Math.max(a, b), flags }; });
  const meta = cols.map((c) => ({ guid: c.guid, kind: c.kind, arity: c.arity, ...(c.extra ? { extra: c.extra.json } : {}) }));   // 列的样子（不含值）；排法那一行在场景层，比内容时不归网格体
  return { ...rest, ...(cols.length ? { columns: meta } : {}), faces: byKey(faces, (f) => f.ring.join(",")), edges: byKey(edges, (e) => `${e.a},${e.b}`) };
}

export function canonDefinition(d: DefinitionDoc, layerGuid: (code: number) => Guid | undefined): unknown {
  const { materialSlots, extras: _extras, kind, mesh, brep, groups, guides, instances, ...rest } = d;
  void _extras;
  const slotGuid = (slot: number): Guid | null => materialSlots[slot] ?? null;
  const placed = instances.map((i) => { const { layer, ...r } = i; return layer === undefined ? r : { ...r, layer: layerGuid(layer) ?? null }; });
  if (kind === "mesh" && mesh) return { ...rest, kind, mesh: canonMesh(mesh, slotGuid), instances: placed };   // 网格体的 brep / groups / guides 是空占位
  return { ...rest, kind: kind ?? "brep", brep: canonBrep(brep, slotGuid), guides, instances: placed, groups: byKey(groups.map((g) => { const { brep: b, ...gr } = g; return { ...gr, brep: canonBrep(b, slotGuid) }; }), (g) => g.guid) };
}

/** 材质：整条逐字比（名字 / 贴图字节 ……），颜色先走一遍写盘那道色彩空间换算（来回有 1e-16 的浮点噪声，存过一次之后不再变；不走 = 一边存过一边没存就判不一样）。 */
export const canonMaterial = (m: MaterialDoc): unknown => ({ ...m, color: m.color.map((c) => linearToSrgb(srgbToLinear(c))), extra: m.extra ? canonCarried(m.extra) : undefined });   // 不认识的键：文件里的号换成字节再比

/** 自带字节的 JSON 的规范形：每个 `{ bufferView: N }` 换成那段字节本身（N 只是读进来那份文件里的号，两份文件各编各的；views 是 Map，按键比不出东西）。 */
function canonCarried(c: CarriedJson): unknown {
  const walk = (x: unknown): unknown => {
    if (Array.isArray(x)) return x.map(walk);
    if (typeof x !== "object" || x === null) return x;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(x as Record<string, unknown>)) out[k] = k === "bufferView" && typeof v === "number" ? (c.views.get(v) ?? v) : walk(v);
    return out;
  };
  return walk(c.json);
}
/** 贴图：整条逐字比（名字 / value / 尺寸 / 字节……）；不认识的内容和行里不认识的键先把文件里的号换成字节。2026-11-10 Claude Opus 5.5（贴图主线 1-0½）。 */
export const canonTexture = (t: TextureDoc): unknown => ({ ...t, content: t.content.kind === "other" ? { kind: "other", raw: canonCarried(t.content.raw) } : t.content, extra: t.extra ? canonCarried(t.extra) : undefined });
