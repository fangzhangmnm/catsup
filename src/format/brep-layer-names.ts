// format/brep-layer-names.ts —— 硬表面的老写法（边层 / 面层，按老名字）↔ 现行的列（按保留名）。created 2026-11-14 by Claude Opus 5.5（筑基第一步刀 2a）。
// 施工单 ai-docs/20261113-foundation-1-brep-attributes-workorder.md 3.10：内核换成列，文件格式这一刀一个字节不变——brep-codec 照老代码解析 / 编码老形状，经这里换成列；
//   from-legacy.ts（冻住的读法读出来的老快照 → 现行形状）也经这里。两条路同一份对照，不会各说各的。刀 2c 换成 CATSUP_brep 5.0 的列写法后 brep-codec 不再用它，只剩 from-legacy。
// 对照：边 hidden → hide_edge，soft / smooth / curve / fold 同名（每边 0/1）；面 material（+n 侧）+ materialBack（−n 侧）→ material_index（面的一侧），hidden（有值 = 藏着）→ hide_poly。
// 老写法里别的名字（这一版 app 从没写过，老读取器照收照写）：边上的 = 用户布尔列（都有才留）；面上的 = 用户整数列（缺省 −1，有一个就留）。
// 老名字撞了保留名（直接写着 hide_edge 之类）= 抛：换成列再写回去就不是原来那份了。现行的列老写法写不下（整数边列、别的面两侧列、浮点…）= 抛，不悄悄丢。
import type { BrepColumnSnap } from "../kernel/columns.ts";
import { type ColumnDef, sameColumnDef } from "../attr/column-def.ts";
import { isReservedName, mustReserved, reservedColumn } from "../attr/reserved.ts";

/** 老写法的两栏（边层 = 名字 → 有标记的边下标；面层 = 名字 → 每面一个值，−1 = 无）。 */
export interface OldLayers {
  readonly edgeLayers?: Readonly<Record<string, readonly number[]>>;
  readonly faceLayers?: Readonly<Record<string, readonly number[]>>;
}

const userEdgeDef = (id: string): ColumnDef => ({ id, on: "edge", type: "bool", continuous: false, fill: 0, merge: "defaultIfMixed" });
const userFaceDef = (id: string): ColumnDef => ({ id, on: "face", type: "int", continuous: false, fill: -1, merge: "firstNonDefault" });
const fail = (msg: string): never => { throw new Error(`brep layers: ${msg}`); };

/** 老写法 → 列（只有非缺省值的列；先边后面，各按老写法里出现的先后）。 */
export function layersToColumns(L: OldLayers, edgeCount: number, faceCount: number): BrepColumnSnap[] {
  const out: BrepColumnSnap[] = [];
  const add = (def: ColumnDef, data: number[]): void => {
    if (!data.some((v) => v !== def.fill)) return;
    if (out.some((c) => c.def.id === def.id)) fail(`column ${def.id} appears twice`);
    out.push({ def, data });
  };
  for (const [n, idx] of Object.entries(L.edgeLayers ?? {})) {
    const id = n === "hidden" ? "hide_edge" : n;
    if (n !== "hidden" && isReservedName(n) && !reservedColumn("brep", n)) fail(`edge layer ${n} is a reserved name hard-surface bodies do not have`);
    if (n === "hide_edge") fail(`edge layer hide_edge is a reserved name the old format never wrote`);
    const def = reservedColumn("brep", id) ?? userEdgeDef(id);
    if (def.on !== "edge" || def.type !== "bool") fail(`edge layer ${n} maps to ${id}, which is not a bool edge column`);
    const data = new Array<number>(edgeCount).fill(0);
    for (const i of idx) { if (!Number.isInteger(i) || i < 0 || i >= edgeCount) fail(`edge layer ${n} index ${i} out of range`); data[i] = 1; }
    add(def, data);
  }
  const FL = L.faceLayers ?? {}, val = (vals: readonly number[] | undefined, i: number): number => { const v = vals?.[i] ?? -1; return v >= 0 ? v : -1; };
  let sidesDone = false;
  for (const n of Object.keys(FL)) {
    if (n === "material" || n === "materialBack") {
      if (sidesDone) continue;
      sidesDone = true;
      const data: number[] = [];
      for (let i = 0; i < faceCount; i++) data.push(val(FL.material, i), val(FL.materialBack, i));
      add(mustReserved("brep", "material_index"), data);
      continue;
    }
    if (n === "hidden") { add(mustReserved("brep", "hide_poly"), Array.from({ length: faceCount }, (_, i) => (val(FL.hidden, i) >= 0 ? 1 : 0))); continue; }
    if (isReservedName(n)) fail(`face layer ${n} is a reserved name the old format never wrote`);
    add(userFaceDef(n), Array.from({ length: faceCount }, (_, i) => val(FL[n], i)));
  }
  return out;
}

/** 列 → 老写法（列的先后 = 层的先后；material_index 拆成 material / materialBack 两层，各自有值才有）。 */
export function columnsToLayers(columns: readonly BrepColumnSnap[] | undefined): { edgeLayers: Record<string, number[]>; faceLayers: Record<string, number[]> } {
  const edgeLayers: Record<string, number[]> = {}, faceLayers: Record<string, number[]> = {};
  for (const c of columns ?? []) {
    const d = c.def, reserved = reservedColumn("brep", d.id);
    if (!reserved && !sameColumnDef(d, d.on === "edge" ? userEdgeDef(d.id) : userFaceDef(d.id))) fail(`column ${d.id} cannot be written in the old layers (only bool edge columns and int face columns with fill −1)`);
    if (d.on === "edge") {
      if (d.type !== "bool") fail(`column ${d.id}: only bool edge columns fit the old layers`);
      const idx: number[] = [];
      c.data.forEach((v, i) => { if (v) idx.push(i); });
      if (idx.length) edgeLayers[d.id === "hide_edge" ? "hidden" : d.id] = idx;
    } else if (d.on === "faceSide") {
      if (d.id !== "material_index") fail(`column ${d.id}: only material_index sits on face sides in the old layers`);
      const front: number[] = [], back: number[] = [];
      for (let i = 0; i * 2 < c.data.length; i++) { front.push(c.data[i * 2]); back.push(c.data[i * 2 + 1]); }
      for (const v of [...front, ...back]) if (v !== -1 && (!Number.isInteger(v) || v < 0)) fail(`column ${d.id}: value ${v} does not fit the old layers`);
      if (front.some((v) => v >= 0)) faceLayers.material = front;
      if (back.some((v) => v >= 0)) faceLayers.materialBack = back;
    } else if (d.id === "hide_poly") {
      const vals = c.data.map((v) => (v ? 1 : -1));
      if (vals.some((v) => v >= 0)) faceLayers.hidden = vals;
    } else {
      for (const v of c.data) if (v !== -1 && (!Number.isInteger(v) || v < 0)) fail(`column ${d.id}: value ${v} does not fit the old layers`);
      if (c.data.some((v) => v >= 0)) faceLayers[d.id] = [...c.data];
    }
  }
  return { edgeLayers, faceLayers };
}
