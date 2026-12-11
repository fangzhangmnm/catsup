// lib/editor-scene/index.ts —— 编辑器场景的读法（大刀第三十五刀，施工单 ai-docs/20261121-big-knife-workorder.md「第三十五刀」第 2 条）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第三十五刀）。
// 只读：不登记命令、不建表、不留东西。写全走现成的底层命令（asset.setPropertyValues、asset.addAttribute、asset.setAttributeValues）。
// 编辑器场景 = 一样类型 editor_scenes 的东西：
//   { "root": { "value": { "ref": <根的 GUID> } },            换根算改过（只有一个值的 property = { value }；user 2026-12-04：property 的值是字典）
//     "view_layer": {                                          整个 view_layer 不算改过（STANDARD_UNSTAMPED）
//       "selected": [[部件 GUID, …], …],                       选了哪些部件，每一个都是从根下来的路径
//       "active": [部件 GUID, …] | null } }                    最后选的那一个
// 现在在哪一层（active_path）不在这里：2026-12-01 起住在工作台的视图里（上岸表第 125 件）；要读它的函数由叫的人递进来。
// 路径和 walk、PickHit.path、SceneSource.pathOf 交的是同一种：从根下来一层一层的部件 GUID（普通的字符串，不是引用）。
// 图元的选区不在这里：在那份几何自己的 point / edge / face 表上一列 select（u8，0 / 1；没有这一列 = 那张表里没有选中的）。
// 认不出 = null（照 partsOf：不修、不补）。路径断了 = 当作没选中，不清、不修。
import { valueIn, type AssetDoc, type AssetReader, type Guid } from "../../src/document-model/asset-workpiece/index.ts";
import type { Json } from "../../src/document-model/undo/index.ts";
import { partsOf } from "../../src/document-model/expansion/index.ts";
import { version } from "../../src/backward-compatibility/index.ts";

/** 编辑器场景这一家定义的 property：名字 → 现在的号（root、view_layer）。总接线把这张登记单递给文档的口。 */
export const EDITOR_SCENE_REGISTRATION = Object.freeze({ name: "editor-scene", properties: Object.freeze({ root: version(1, 0, 0), view_layer: version(1, 0, 0) }) });

export interface EditorScene {
  readonly root: Guid;
  readonly selected: readonly (readonly string[])[];
  readonly active: readonly string[] | null;
}

const isObj = (v: unknown): v is { readonly [k: string]: unknown } => !!v && typeof v === "object" && !Array.isArray(v);
const isPath = (v: unknown): v is readonly string[] => Array.isArray(v) && v.every((x) => typeof x === "string" && x !== "");

/** 不在、类型不对、样子认不出 = null。 */
export function readEditorScene(reader: AssetReader, scene: Guid): EditorScene | null {
  const d = reader.find(scene, []) as AssetDoc | undefined;
  if (!d || d._type !== "editor_scenes") return null;
  const root = valueIn((d as { readonly root?: Json }).root), v = (d as { readonly view_layer?: unknown }).view_layer;
  if (!isObj(root) || Object.keys(root).length !== 1 || typeof root.ref !== "string" || root.ref === "") return null;
  if (!isObj(v)) return null;
  const sel = v.selected, act = v.active;
  if (!Array.isArray(sel) || !sel.every(isPath) || !(act === null || isPath(act))) return null;
  return Object.freeze({
    root: root.ref,
    selected: Object.freeze(sel.map((p) => Object.freeze((p as readonly string[]).slice()))),
    active: act === null ? null : Object.freeze((act as readonly string[]).slice()),
  });
}

/** 从 root 顺着路径一层一层往下（只问 partsOf）：走到的那样东西。[] = root 自己；哪一层认不出、没有那个部件 = null。 */
export function assetAtPath(reader: AssetReader, root: Guid, path: readonly string[]): Guid | null {
  let at: Guid = root;
  if (!reader.has(at)) return null;
  for (const seg of path) {
    const ps = partsOf(reader, at);
    if (ps === "unreadable") return null;
    const p = ps.find((x) => x.guid === seg);
    if (!p || !reader.has(p.asset.ref)) return null;
    at = p.asset.ref;
  }
  return at;
}

/** 那张表里选着的活着的行（按行号）：select 这一格有值并且是 1；空着 = 没选。没有这张表、没有这一列 = []。 */
export function selectedElements(reader: AssetReader, asset: Guid, domain: "point" | "edge" | "face"): number[] {
  const t = reader.table(asset, domain);
  if (!t || !t.columns().some((c) => c.name === "selected")) return [];
  const col = t.column("selected"), out: number[] = [];
  for (let i = 0; i < t.end; i++) if (t.alive(i) && col[i] === 1) out.push(i);
  return out;
}
