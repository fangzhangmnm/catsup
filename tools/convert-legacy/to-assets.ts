// tools/convert-legacy/to-assets.ts —— 转换工具写出去的那一半：契约 5 号的 ProjectFile → 定义第三稿的包（每个 asset 一个 GUID 文件夹）。
// created 2026-11-19 by Claude Opus 5.5（Catsup小弟，筑基第一刀第 6 步）
// 照定义第八节那张表：公共块里挂在定义上的表 → 定义的 properties.json 里的键；part 表加位置、旋转、缩放、层、锁、藏、名字 → parts 里的一项（都是盖的）；
// material_slot → 定义的 materials；材质、贴图、层 → 各一个 asset；scene → 定义的一个 property；几何块的数组不变（字节原样拷成 geometry.safetensors）。
// 没有了的（照第八节）：uv_set / uv_slot、记位置的表（part_block / lives_in / definition.file / texture.file）、身份表。没定的（货架）和口岸那几张：有行就停下报，不转。
// 参考线这些 = 它所在定义的 geometry 里各一种图元（`guide_line.point` …，一行一个图元）；贴图坐标那一列 corner.uv_at 改叫 corner.uv，贴图的 JSON 写 uv: "corner.uv"（补刀第 4 条，edited by Claude Opus 5.5 2026-11-19）。
// 定义上放材质槽的 property 叫 material_slots（补刀第 3 条）。
import { ProjectFile, blockId, type BlockId } from "../../lib/file-format/index.ts";
import type { Json, JsonObject } from "../../lib/asset-pack/index.ts";
import { readSafetensors, writeSafetensors, type Tensor } from "../../lib/binary-layout/index.ts";

const enc = new TextEncoder();
const J = (v: Json): Uint8Array => enc.encode(JSON.stringify(v, null, 2) + "\n");
/** 部件身上的表 → override 里的 property。 */
const PART_TABLES = new Set(["position", "rotation", "scale", "in_layer", "locked", "hidden", "name"]);
/** 第八节说没有了的，或者只是记位置的。 */
const GONE = new Set(["entity", "part", "part_block", "lives_in", "uv_set", "uv_slot", "carry"]);
/** 没定 / 归口岸那一刀：有行就停。 */
const NOT_NOW = new Set(["imports", "external_file", "embed_block", "shelf_folder", "shelf_item"]);
/** 参考几何：定义说是 geometry 里的图元，这一刀没转。 */
const GUIDES = new Set(["guide_line", "guide_point", "guide_circle", "guide_sphere"]);

interface Row { readonly table: string; readonly value: JsonObject }

export interface AssetsOut { readonly files: Map<string, Uint8Array>; readonly notes: string[]; readonly scenes: string[] }

/** f 要整份装好、解锁过。etag = 给每个 asset 一个戳（转换工具用确定的，同一份转两次一样）。 */
export async function toAssets(f: ProjectFile, writtenBy: string, etag: (guid: string) => string): Promise<AssetsOut> {
  const notes: string[] = [];
  const files = new Map<string, Uint8Array>();
  const rowsOf = new Map<string, Row[]>();
  const partsIn = new Map<string, { guid: string; of: string }[]>();
  /** 定义 → 参考几何的列（列名 → 每个图元几个数、平铺的值）。 */
  const guidesOf = new Map<string, Map<string, { width: number; values: number[] }>>();
  const live = (t: { end: number; alive(r: number): boolean }): number[] => { const o: number[] = []; for (let r = 0; r < t.end; r++) if (t.alive(r)) o.push(r); return o; };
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
    // part 表不当 property：另外读成 parts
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
  const W = "workpiece/";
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
  for (const d of defs) {
    const p = props(d.guid, new Set(["material_slot"]));
    if (Object.prototype.hasOwnProperty.call(p, "scene")) scenes.push(d.guid);
    const slots = (rowsOf.get(d.guid) ?? []).filter((x) => x.table === "material_slot").map((x) => ({ code: x.value.code, material: x.value.material }));
    if (slots.length) p.material_slots = slots as Json;
    const parts = (partsIn.get(d.guid) ?? []).map((x) => {
      const ov = props(x.guid, new Set());
      const transform: JsonObject = {};
      for (const k of ["position", "rotation", "scale"] as const) if (ov[k] !== undefined) { transform[k] = k === "rotation" ? ov[k] : (ov[k] as JsonObject).xyz; delete ov[k]; }
      if (Object.keys(transform).length) ov.transform = transform;
      for (const k of Object.keys(ov)) if (!PART_TABLES.has(k) && k !== "transform" && k !== "layer") notes.push(`部件 ${x.guid} 上有 ${k}（照盖的 property 带着）`);
      return { guid: x.guid, of: { ref: x.of }, override: ov } as JsonObject;
    });
    if (parts.length) p.parts = parts;
    files.set(`${W}definitions/${d.guid}/properties.json`, J({ version: 1, etag: etag(d.guid), ...p }));
    let geo: Uint8Array | null = d.kind !== "empty" ? f.bytesOf(blockId("geometry", d.guid)) : null;
    const guides = guidesOf.get(d.guid);
    if (guides || (geo && readSafetensors(geo).tensors.has("corner.uv_at"))) {
      const st = geo ? readSafetensors(geo) : null;
      const cols = new Map<string, Tensor>(st ? st.tensors : []), meta: Record<string, string> = { ...(st ? st.header.meta : {}) };
      const uv = cols.get("corner.uv_at");
      if (uv) { cols.delete("corner.uv_at"); cols.set("corner.uv", uv); if (meta["corner.uv_at"] !== undefined) { meta["corner.uv"] = meta["corner.uv_at"]; delete meta["corner.uv_at"]; } }
      for (const [key, c] of guides ?? []) { const n = c.values.length / c.width; cols.set(key, { dtype: "F64", shape: c.width === 1 ? [n] : [n, c.width], data: Float64Array.from(c.values) }); }
      geo = writeSafetensors(cols, meta);
    }
    if (geo) files.set(`${W}definitions/${d.guid}/geometry.safetensors`, geo);
  }
  const res = async (table: string, folder: string, file: string): Promise<void> => {
    const T = f.table("common", table);
    for (const r of live(T)) {
      const g = CE.guid(T.col("entity")[r]);
      const p = props(g, new Set());
      if (table === "texture") {
        const t = p.texture as JsonObject;
        delete t.uv_set;
        const media = String(t.media_type ?? "");
        const ext = media === "image/png" ? "png" : media === "image/jpeg" ? "jpg" : media === "image/openraster" ? "ora" : "bin";
        files.set(`${W}${folder}/${g}/image.${ext}`, f.bytesOf(blockId("texture", g)));
        t.uv = "corner.uv";
      }
      const body = p[table] as JsonObject | undefined;
      delete p[table];
      files.set(`${W}${folder}/${g}/${file}`, J({ version: 1, etag: etag(g), ...p, ...(body ?? {}) }));
    }
  };
  await res("material", "materials", "material.json");
  await res("texture", "textures", "texture.json");
  await res("layer", "layers", "layer.json");
  files.set("manifest.json", J({ contract: 6, written_by: writtenBy, conventions: { up: "+Z", length: "m", angle: "deg", color: "sRGB" } }));
  return { files, notes, scenes };
}
