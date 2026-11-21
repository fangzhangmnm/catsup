// tools/convert-legacy/to-workpiece.ts —— 转换工具的最后一段：契约 5 号的 ProjectFile → 第六稿的工件（第四刀施工单第三节）。
// created 2026-11-20 by Claude Opus 5.5（Catsup小弟，第四刀第二段）
// 走工件的动作：开一步，addAsset / addPart / addGeometryKind / setNote / setBlob 把整个模型加进去，落定，再 freeze + encode。不拼文件的字节。
// 读表那一半从 to-assets.ts 搬过来（它删了）；对照表照它，改了这几处（施工单第三节第 4 条）：
//   部件上的位置、转动、缩放 → addPart 的 transform；藏、层 → override.display（{ hidden: true, layer: { ref } }，都没有就不写）；锁 → override.edit（{ locked: true }）；名字 → override.name。
//   定义上的默认平滑、对称、绘图轴、共面容差、材质槽、scene：定义自己的 property，名字照 to-assets.ts。
//   定义自己身上的藏、层、锁（老文件里有的话）照部件同一条改成 display / edit（施工单没写到定义上的，读法见施工记录）。
//   默认层不转、内置材质的槽是空的、GUID 用老文件里的：前半段（convert.ts）已经做了，这里照搬。
// 戳和时刻由调的人递进来（Sources），同一份老文件转两次字节一样。
// 第五刀第四段（edited 2026-11-21 by Claude Opus 5.5，Catsup小弟）：列的类型照类型表认（BOOL → bool，不改数）；定义的种类写成定义的 property definition_type（mesh / brep / empty）；
//   硬表面 [行, 2] 的 face.material_slot 拆成 face.material_slot（正面）和 face.material_slot_back（背面），各自按行的「有没有」；别的列的「有没有」是逐格的 = 整份跳过、点名那一列；
//   列改了名，`<前缀>.<种类>.<列>` 的说明键跟着改。
import { ProjectFile, blockId, type BlockId } from "../../lib/file-format/index.ts";
import { readSafetensors, type Tensor } from "../../lib/binary-layout/index.ts";
import { CONTRACT, encode, freeze, open, type Json, type NewColumn, type Sources, type Step, type Transform, type Workpiece } from "../../lib/workpiece/index.ts";
import { typeOfDtype } from "../../lib/undo-tables/index.ts";

type JsonObject = { [k: string]: Json };
/** 部件身上的表 → override 里的 property。 */
const PART_TABLES = new Set(["position", "rotation", "scale", "in_layer", "locked", "hidden", "name"]);
/** 第八节说没有了的，或者只是记位置的。 */
const GONE = new Set(["entity", "part", "part_block", "lives_in", "uv_set", "uv_slot", "carry"]);
/** 没定 / 归口岸那一刀：有行就停。 */
const NOT_NOW = new Set(["imports", "external_file", "embed_block", "shelf_folder", "shelf_item"]);
/** 参考几何：定义说是 geometry 里的图元。 */
const GUIDES = new Set(["guide_line", "guide_point", "guide_circle", "guide_sphere"]);
/** 列改了名（老 → 新，`<种类>.<列>`）：数组、它的「有没有」、`<前缀>.<种类>.<列>` 这样的说明键一起改（第五刀第四段第 4 条）。 */
const RENAMED: readonly (readonly [string, string])[] = [["corner.uv_at", "corner.uv"]];
/** 正反面两格拆成两列（第五刀第四段第 2 条）：第 0 格留在原名，第 1 格进这一列。 */
const SPLIT: readonly (readonly [string, string])[] = [["face.material_slot", "face.material_slot_back"]];

interface Row { readonly table: string; readonly value: JsonObject }

export interface WorkpieceOut {
  /** encode 出来的包（路径 → 字节）。 */
  readonly files: ReadonlyMap<string, Uint8Array>;
  /** 工件本身（落定过；给对数用）。 */
  readonly wp: Workpiece;
  readonly notes: string[];
  /** 带 scene 记号的定义。 */
  readonly scenes: string[];
}

const enc = new TextEncoder();
const MANIFEST = (): Uint8Array => enc.encode(JSON.stringify({ contract: CONTRACT, written_by: "CatsUp convert", conventions: { up: "+Z", length: "m", angle: "deg", color: "sRGB" } }));

/** 藏、层、锁 → display / edit（施工单第一节那张表的样子；都没有就不写）。o 是 props() 读出来的那一份，就地改。 */
function controls(o: JsonObject): void {
  const display: JsonObject = {};
  if (o.hidden === true) display.hidden = true;
  if (o.layer && typeof o.layer === "object") display.layer = o.layer;
  delete o.hidden; delete o.layer;
  if (Object.keys(display).length) o.display = display;
  if (o.locked === true) o.edit = { locked: true };
  delete o.locked;
}

/** f 要整份装好、解锁过。sources = 铸戳和时刻（确定的）。writtenBy 写进 manifest。 */
export async function toWorkpiece(f: ProjectFile, opts: { sources: Sources; writtenBy: string; devChecks?: boolean }): Promise<WorkpieceOut> {
  const notes: string[] = [];
  const rowsOf = new Map<string, Row[]>();
  const partsIn = new Map<string, { guid: string; of: string }[]>();
  /** 定义 → 参考几何的列（列名 → 每个图元几个数、平铺的值）。 */
  const guidesOf = new Map<string, Map<string, { width: number; values: number[] }>>();
  const live = (t: { end: number; alive(r: number): boolean }): number[] => { const o: number[] = []; for (let r = 0; r < t.end; r++) if (t.alive(r)) o.push(r); return o; };
  // —— 读表（从 to-assets.ts 搬来，没改）——
  for (const b of f.blocks()) {
    if (b.kind !== "common" && b.kind !== "parts") continue;
    const id = b.id as BlockId, E = f.table(id, "entity");
    const tables = (f as unknown as { doc: { block(id: string): { tables: ReadonlyMap<string, unknown> } | null } }).doc.block(id)!.tables;
    for (const name of tables.keys()) {
      const t = f.table(id, name);
      const rows = live(t);
      if (!rows.length || GONE.has(name)) continue;
      if (NOT_NOW.has(name)) throw new Error(`table ${name} has ${rows.length} row(s): imports / shelf are not in this cut`);
      if (GUIDES.has(name)) {
        for (const r of rows) {
          const owner = E.guid(t.col("entity")[r]);
          if (!guidesOf.has(owner)) guidesOf.set(owner, new Map());
          const kind = guidesOf.get(owner)!;
          for (const c of t.columns) {
            if (c.name === "entity") continue;
            const key = `${name}.${c.name}`, w = c.width ?? 1, data = t.col(c.name);
            if (!kind.has(key)) kind.set(key, { width: w, values: [] });
            for (let k = 0; k < w; k++) kind.get(key)!.values.push(data[w * r + k]);
          }
        }
        continue;
      }
      const cols = t.columns.filter((c) => c.name !== "entity" && c.name !== "file" && !(name === "definition" && c.name === "kind"));
      for (const r of rows) {
        const owner = E.guid(t.col("entity")[r]);
        const v: JsonObject = {};
        for (const c of cols) {
          if (c.type === "text") v[c.name] = t.text(c.name, r);
          else if (c.type === "guid") v[c.name] = t.guidAt(c.name, r);
          else if (c.type === "ints") v[c.name] = [...t.ints(c.name, r)];
          else if (c.type === "bytes") { notes.push(`${name}.${c.name}: bytes 列没转`); continue; }
          else {
            const w = c.width ?? 1, data = t.col(c.name), step = t.grid(c.name)?.step ?? 1;
            const xs = Array.from({ length: w }, (_, k) => data[w * r + k] * step);
            if (c.ref) { const g = Number(xs[0]) < 0 ? null : E.guid(Number(xs[0])); v[c.name] = g === null ? null : { ref: g }; }
            else if (c.type === "bool") v[c.name] = xs[0] === 1;
            else v[c.name] = w === 1 ? xs[0] : xs;
          }
        }
        if (!rowsOf.has(owner)) rowsOf.set(owner, []);
        rowsOf.get(owner)!.push({ table: name, value: v });
      }
    }
    const pt = f.table(id, "part");
    for (const r of live(pt)) {
      const inG = E.guid(pt.col("in")[r]);
      if (!partsIn.has(inG)) partsIn.set(inG, []);
      partsIn.get(inG)!.push({ guid: E.guid(pt.col("entity")[r]), of: E.guid(pt.col("of")[r]) });
    }
  }
  const C = f.table("common", "definition"), CE = f.table("common", "entity");
  const defs = live(C).map((r) => ({ guid: CE.guid(C.col("entity")[r]), kind: C.text("kind", r) }));
  const scenes: string[] = [];
  const props = (g: string, skip: ReadonlySet<string>): JsonObject => {
    const o: JsonObject = {};
    for (const x of rowsOf.get(g) ?? []) {
      if (skip.has(x.table)) continue;
      if (x.table === "name") o.name = x.value.text;
      else if (x.table === "scene") o.scene = {};
      else if (x.table === "locked" || x.table === "hidden") o[x.table] = true;
      else if (x.table === "in_layer") o.layer = x.value.layer;
      else if (Object.prototype.hasOwnProperty.call(o, x.table)) {
        const cur = o[x.table];
        o[x.table] = Array.isArray(cur) ? [...cur, x.value] : [cur, x.value];
      } else o[x.table] = x.value;
    }
    return o;
  };

  // —— 写：一个空工件，一步加进去 ——
  const wp = open(new Map([["manifest.json", MANIFEST()]]), [], { sources: opts.sources, devChecks: opts.devChecks ?? false });
  const s = wp.begin({ name: "convert" });
  try {
    // 材质、贴图、层先进（定义、部件指着它们）
    for (const [table, type] of [["material", "materials"], ["texture", "textures"], ["layer", "layers"]] as const) {
      const T = f.table("common", table);
      for (const r of live(T)) {
        const g = CE.guid(T.col("entity")[r]);
        const p = props(g, new Set());
        const body = (p[table] as JsonObject | undefined) ?? {};
        delete p[table];
        let blob: { format: string; bytes: Uint8Array } | null = null;
        if (table === "texture") {
          delete body.uv_set;
          const media = String(body.media_type ?? "");
          const format = media === "image/png" ? "png" : media === "image/jpeg" ? "jpg" : media === "image/openraster" ? "ora" : "bin";
          blob = { format, bytes: f.bytesOf(blockId("texture", g)) };
          body.uv = "corner.uv";
        }
        s.addAsset(type, g, { ...p, ...body });
        if (blob) s.setBlob(g, blob);
      }
    }
    for (const d of defs) {
      const p = props(d.guid, new Set(["material_slot"]));
      controls(p);
      if (Object.prototype.hasOwnProperty.call(p, "scene")) scenes.push(d.guid);
      p.definition_type = d.kind;
      const slots = (rowsOf.get(d.guid) ?? []).filter((x) => x.table === "material_slot").map((x) => ({ code: x.value.code, material: x.value.material }));
      if (slots.length) p.material_slots = slots as Json;
      s.addAsset("definitions", d.guid, p);
      addGeometry(s, d.guid, d.kind !== "empty" ? f.bytesOf(blockId("geometry", d.guid)) : null, guidesOf.get(d.guid));
    }
    for (const d of defs) {
      for (const x of partsIn.get(d.guid) ?? []) {
        const ov = props(x.guid, new Set());
        const transform: Transform = {};
        if (ov.position !== undefined) transform.position = (ov.position as JsonObject).xyz as [number, number, number];
        if (ov.rotation !== undefined) transform.rotation = ov.rotation as unknown as Transform["rotation"];
        if (ov.scale !== undefined) transform.scale = (ov.scale as JsonObject).xyz as [number, number, number];
        delete ov.position; delete ov.rotation; delete ov.scale;
        for (const k of Object.keys(ov)) if (!PART_TABLES.has(k) && k !== "layer") notes.push(`部件 ${x.guid} 上有 ${k}（照盖的 property 带着）`);
        controls(ov);
        s.addPart(d.guid, { guid: x.guid, of: x.of, ...(Object.keys(transform).length ? { transform } : {}), ...(Object.keys(ov).length ? { override: ov } : {}) });
      }
    }
    s.commit();
  } catch (e) {
    try { s.cancel(); } catch { /* 已经结束 */ }
    throw e;
  }
  const files = await encode(freeze(wp, { writtenBy: opts.writtenBy }));
  return { files, wp, notes, scenes };
}

/** 几何块的数组照样带进去：按 `种类.列` 分组，一种图元一次 addGeometryKind；`.has` 是那一列的有没有；头里是列名的进那一列的说明，别的进整份几何的说明。
 *  贴图坐标 corner.uv_at 改叫 corner.uv；参考几何各成一种图元。不烤、不改数。 */
function addGeometry(s: Step, guid: string, bytes: Uint8Array | null, guides: Map<string, { width: number; values: number[] }> | undefined): void {
  if (!bytes && !guides) return;
  const st = bytes ? readSafetensors(bytes) : null;
  const tensors = new Map<string, Tensor>(st ? st.tensors : []), meta: Record<string, string> = { ...(st ? st.header.meta : {}) };
  /** 说明键跟着列名改：key 是那一列本身，或者以「.那一列」结尾。 */
  const renameKey = (k: string, from: string, to: string): string | null => (k === from ? to : k.endsWith(`.${from}`) ? k.slice(0, -from.length) + to : null);
  for (const [from, to] of RENAMED) {
    const t = tensors.get(from);
    if (!t) continue;
    tensors.delete(from); tensors.set(to, t);
    const h = tensors.get(`${from}.has`); if (h) { tensors.delete(`${from}.has`); tensors.set(`${to}.has`, h); }
    for (const k of Object.keys(meta)) { const n = renameKey(k, from, to); if (n !== null) { meta[n] = meta[k]; delete meta[k]; } }
  }
  for (const [front, back] of SPLIT) {
    const t = tensors.get(front);
    if (!t || t.shape.length !== 2) continue;                       // 自由建模的一行一格：不动
    if (t.shape[1] !== 2) throw new Error(`${guid}: column ${front} is [rows, ${t.shape[1]}]; only [rows, 2] (front, back) splits`);
    type Nums = Float64Array | Int32Array | Uint8Array;
    const src = t.data as Nums, n = t.shape[0], Ctor = src.constructor as new (n: number) => Nums, f0 = new Ctor(n), f1 = new Ctor(n);
    for (let r = 0; r < n; r++) { f0[r] = src[2 * r]; f1[r] = src[2 * r + 1]; }
    tensors.set(front, { dtype: t.dtype, shape: [n], data: f0 }); tensors.set(back, { dtype: t.dtype, shape: [n], data: f1 });
    const h = tensors.get(`${front}.has`);
    if (h) {
      const h0 = new Uint8Array(n), h1 = new Uint8Array(n), cells = h.shape.length === 2 ? h.shape[1] : 1;
      const hd = h.data as Uint8Array;
      for (let r = 0; r < n; r++) { h0[r] = hd[cells * r]; h1[r] = hd[cells * r + cells - 1]; }
      tensors.set(`${front}.has`, { dtype: h.dtype, shape: [n], data: h0 }); tensors.set(`${back}.has`, { dtype: h.dtype, shape: [n], data: h1 });
    }
    // 说明两列各抄一份：那一列自己的说明（值里名字带着列名的键跟着改），和 `<前缀>.<种类>.<列>` 的说明键
    const col = front.slice(front.indexOf(".") + 1), colBack = back.slice(back.indexOf(".") + 1);
    for (const k of Object.keys(meta)) {
      const nk = renameKey(k, front, back);
      if (nk === null) continue;
      let v = meta[k];
      if (k === front) { const o = JSON.parse(v) as Json; if (o && typeof o === "object" && !Array.isArray(o)) v = JSON.stringify(Object.fromEntries(Object.entries(o).map(([kk, vv]) => [kk.split(col).join(colBack), vv]))); }
      meta[nk] = v;
    }
  }
  for (const [key, c] of guides ?? []) { const n = c.values.length / c.width; tensors.set(key, { dtype: "F64", shape: c.width === 1 ? [n] : [n, c.width], data: Float64Array.from(c.values) }); }
  const kinds = new Map<string, { name: string; t: Tensor; has: Tensor | null }[]>();
  for (const [n, t] of tensors) {
    // 文字列（`<种类>.<列>.bytes` + `.end`）：工件的列只有四种数，这一份整份跳过、点名那一列（施工单没写到，读法见施工记录）
    if (n.endsWith(".bytes") && tensors.has(`${n.slice(0, -6)}.end`)) throw new Error(`${guid}: column ${n.slice(0, -6)} is text (.bytes + .end); the workpiece has only F64 / I32 / U8 / BOOL columns, this file is skipped`);
    if (n.endsWith(".has") && tensors.has(n.slice(0, -4))) {
      if (t.shape.length === 2 && t.shape[1] !== 1) throw new Error(`${guid}: column ${n.slice(0, -4)} has a per-cell has (${t.shape.join("x")}); the workpiece keeps one has per row, this file is skipped`);
      continue;
    }
    const dot = n.indexOf(".");
    if (dot <= 0) throw new Error(`${guid}: column ${n} has no <kind>.<column> name`);
    const kind = n.slice(0, dot);
    if (!kinds.has(kind)) kinds.set(kind, []);
    kinds.get(kind)!.push({ name: n.slice(dot + 1), t, has: tensors.get(n + ".has") ?? null });
  }
  const note: Record<string, string> = {};
  for (const [k, v] of Object.entries(meta)) if (!tensors.has(k)) note[k] = v;
  for (const [kind, cols] of kinds) {
    const rows = cols.length ? cols[0].t.shape[0] : 0;
    s.addGeometryKind(guid, kind, rows, cols.map((c) => {
      const type = typeOfDtype(c.t.dtype);
      if (!type) throw new Error(`${guid}: column ${kind}.${c.name} is ${c.t.dtype}`);
      const w = c.t.shape.length === 2 ? c.t.shape[1] : 1, colNote = meta[`${kind}.${c.name}`];
      const info: NewColumn = { name: c.name, type, ...(w !== 1 ? { width: w } : {}), ...(c.has ? { optional: true } : {}), ...(colNote !== undefined ? { note: JSON.parse(colNote) as Json } : {}) };
      return { info, data: c.t.data as Float64Array | Int32Array | Uint8Array, ...(c.has ? { has: c.has.data as Uint8Array } : {}) };
    }));
  }
  if (kinds.size && Object.keys(note).length) s.setNote(guid, "geometry", note);
}
