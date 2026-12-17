// src/systems/select/index.ts —— 一下点击 → 要跑的命令（大刀第三十五刀，施工单 ai-docs/20261121-big-knife-workorder.md「第三十五刀」第 3 条）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第三十五刀）。
// 纯函数：只读 reader，交回一串调用；不开手势、不写。调的人把这一串放进一步里跑（一下点击 = 一步，进撤销）。
// 只用现成的三条底层命令：document.asset.add_attribute（第一次选的时候给那张表加 selected 列：不给值 = 都是 0）、document.asset.set_attribute_values（选中 = 写 1，取消 = 写 0）、
//   document.asset.set_property_values（写编辑器场景的 view_layer）。不加命令。
// selected 列：普通的布尔，0 = 没选，1 = 选了（上岸表第 127 件，2026-12-02：每一格永远有值，清空一格的命令 asset.deleteAttributeValues 退役）。
// 现在在哪一层（active_path）住在工作台的视图里（上岸表第 125 件，2026-12-01）：这里每个函数由叫的人递进来（layerPath），进一层 / 退一层不是命令、不在这里。
// 点中的是什么（对着现在在哪一层 = active_path）：
//   路径 == active_path → 这一层自己的图元：写那份几何的 selected 列；
//   路径比 active_path 长、以它开头 → 这一层的一个直接部件：写 view_layer.selected，路径 = active_path + 一段，active 跟着；
//   别的（不在这一层下面）或者没点中 → 空处。
// Active Selection（上岸表第 126 件，2026-12-02；住处 = 那份几何的内置的表 active，声明问几何类型）：照 Blender 4.5（editmesh_select.cc 的 EDBM_select_pick、
//   bmesh_marking.cc 的 BM_mesh_elem_hflag_disable_test / BM_select_history_validate）——
//   点选（替换）、加选一个：选中的那一个成为 Active Selection；把 Active Selection 那一个点掉、全不选、反选、框选（替换）、框掉它：清空；全选、框选（加）：不动。
//   规矩每条命令之后查「Active Selection 指着的行是选中的」，所以这一串的先后是：先清那一格 → 取消选中 → 选中 → 再设。
// replace：先清这一层的（那份几何三张表里选着的行、selected 里这一层的直接部件），再选点中的；空处 = 只清。
// toggle：翻点中的那一个；空处 = 什么都不做。别的层的选区一律不碰。
import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { ApiCall } from "../api/index.ts";
import { assetAtPath, readEditorScene, selectedElements, type EditorScene } from "../../../lib/editor-scene/index.ts";
import { HIDDEN, SELECT_LOCKED, partsOf } from "../../document-model/expansion/index.ts";
import { activeSelectionOf, builtinColumnOf, builtinTableOf, standardGeometryTypes, type ActiveSelection } from "../../document-model/geometry-type/index.ts";
import type { PickHit } from "../pick/index.ts";
type Vec3 = PickHit["at"];

export type SelectMode = "replace" | "toggle";
const DOMAINS = ["point", "edge", "face"] as const;

const same = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((x, i) => x === b[i]);
const startsWith = (p: readonly string[], head: readonly string[]): boolean => p.length >= head.length && head.every((x, i) => x === p[i]);
/** 这一层的直接部件：比 active_path 多一段、以它开头。 */
const directPart = (p: readonly string[], layer: readonly string[]): boolean => p.length === layer.length + 1 && startsWith(p, layer);

function need(reader: AssetReader, scene: Guid, layerPath: readonly string[], who: string): { sc: EditorScene; layer: Guid } {
  const sc = readEditorScene(reader, scene);
  if (!sc) throw new Error(`${who}: ${scene} is not an editor scene this program can read`);
  const layer = assetAtPath(reader, sc.root, layerPath);
  if (layer === null) throw new Error(`${who}: the active path ${JSON.stringify(layerPath)} does not lead anywhere from the root ${sc.root}`);
  return { sc, layer };
}
const viewCall = (scene: Guid, selected: readonly (readonly string[])[], active: readonly string[] | null): ApiCall =>
  ({ name: "document.asset.set_property_values", args: { asset: scene, at: ["view_layer"], ids: ["selected", "active"], values: [selected.map((p) => p.slice()), active ? active.slice() : null] } });
const setSelect = (asset: Guid, domain: string, rows: readonly number[], on: boolean): ApiCall =>
  ({ name: "document.asset.set_attribute_values", args: { asset: asset, domain, attribute: "selected", indices: rows.slice(), values: rows.map(() => (on ? 1 : 0)) } });
const GEOMETRY_TYPES = standardGeometryTypes();
/** 那张表还没有 selected 列 = 先加一列（不给值 = 都是 0 = 都没选）。声明问这份几何的几何类型（上岸表第 114 件）；那种类型没有内置的选中列 = 抛。 */
function ensureColumn(reader: AssetReader, asset: Guid, domain: string, out: ApiCall[]): void {
  const t = reader.table(asset, domain)!;
  if (t.columns().some((c) => c.name === "selected")) return;
  const type = GEOMETRY_TYPES.of(reader, asset), spec = type && type !== "unknown" ? builtinColumnOf(type, domain, "selected") : null;
  if (!spec) throw new Error(`select: ${asset} ${domain} has no built-in select column in its geometry type`);
  out.push({ name: "document.asset.add_attribute", args: { asset: asset, domain, spec: { ...spec, inheritance: { ...spec.inheritance! } } } });   // 声明照 lib/mesh/columns.ts（上岸表第 114 件）
}
const ACTIVE = "active";
/** 清 Active Selection 那一格（有才清；清 = 写 −1）。排在取消选中的前面。 */
function clearActive(reader: AssetReader, asset: Guid, out: ApiCall[]): void {
  const now = activeSelectionOf(reader, asset), t = reader.table(asset, ACTIVE);
  if (!now || !t) return;
  let row = 0;
  while (row < t.end && !t.alive(row)) row++;
  out.push({ name: "document.asset.set_attribute_values", args: { asset: asset, domain: ACTIVE, attribute: now.domain, indices: [row], values: [-1] } });
}
/** 设 Active Selection（排在选中的后面）。cleared = 这一串里前面已经清过那一格。这种几何类型没有 active 这张内置的表 = 不设。
 *  表和那一行在建定义时就有；定义上没有的（别处来的文件）这里补建（声明问几何类型）。 */
function setActive(reader: AssetReader, asset: Guid, to: ActiveSelection, cleared: boolean, out: ApiCall[]): void {
  const type = GEOMETRY_TYPES.of(reader, asset), decl = type && type !== "unknown" ? builtinTableOf(type, ACTIVE) : null;
  if (!decl) return;
  const now = cleared ? null : activeSelectionOf(reader, asset), t = reader.table(asset, ACTIVE);
  if (now && now.domain === to.domain && now.row === to.row) return;
  if (now && now.domain !== to.domain) clearActive(reader, asset, out);
  for (const spec of decl.columns) if (!t || !t.columns().some((c) => c.name === spec.name)) out.push({ name: "document.asset.add_attribute", args: { asset: asset, domain: ACTIVE, spec: { name: spec.name, type: spec.type, of: spec.of! } } });
  let row = 0;
  if (t) while (row < t.end && !t.alive(row)) row++;
  if (!t || row >= t.end) { row = t ? t.end : 0; out.push({ name: "document.asset.add_elements", args: { asset: asset, domain: ACTIVE, count: 1 } }); }
  out.push({ name: "document.asset.set_attribute_values", args: { asset: asset, domain: ACTIVE, attribute: to.domain, indices: [row], values: [to.row] } });
}
const isActive = (reader: AssetReader, asset: Guid, domain: string, row: number): boolean => { const a = activeSelectionOf(reader, asset); return !!a && a.domain === domain && a.row === row; };

/** 这一行选着没有：有 selected 列、这一格是 1。 */
function selectedAt(reader: AssetReader, asset: Guid, domain: string, row: number): boolean {
  const t = reader.table(asset, domain)!;
  if (!t.columns().some((c) => c.name === "selected")) return false;
  return t.column("selected")[row] === 1;
}

/** 画的时候要的选区（交给 src/workpiece-view selectionMarks）：读不出这个编辑器场景 = null。
 *  parts = selected 里这一层的直接部件。别的层的选区留在数据里、不标，回到那一层照原样：画着的和命令动的是同一批
 *  （2026-12-07 Claude Fable 5.2；user：「不清，只是不看。保留，回来的时候还是一样」。原来别的层选着的部件也标，命令却不管它们）。
 *  换层不写选区：每一层各记各的（部件的在 view_layer.selected，图元的在那个定义的 selected 列）。
 *  这一层走不通（active_path 断了）= 图元的行都是空的。 */
export function selectionView(reader: AssetReader, scene: Guid, layerPath: readonly string[]): { parts: readonly (readonly string[])[]; layerPath: readonly string[]; face: number[]; edge: number[]; point: number[]; active: ActiveSelection | null } | null {
  const sc = readEditorScene(reader, scene);
  if (!sc) return null;
  const ap = layerPath, layer = assetAtPath(reader, sc.root, ap);
  const rows = (d: (typeof DOMAINS)[number]) => (layer === null ? [] : selectedElements(reader, layer, d));
  return { parts: sc.selected.filter((p) => directPart(p, ap)), layerPath: ap, face: rows("face"), edge: rows("edge"), point: rows("point"), active: layer === null ? null : activeSelectionOf(reader, layer) };
}

export function clickCalls(reader: AssetReader, scene: Guid, layerPath: readonly string[], hit: PickHit | null, mode: SelectMode): readonly ApiCall[] {
  const C = "clickCalls";
  if (mode !== "replace" && mode !== "toggle") throw new Error(`${C}: mode is "replace" or "toggle"`);
  const { sc, layer } = need(reader, scene, layerPath, C), lp = layerPath;
  // 锁定了选择的（物体或者层的 select_locked；上岸表第 79 件，user 11-29「点不中的在算法上也是拾取，只不过最后把选择拒了」）：拾取照常点中它、它照样挡后面的，
  //   这里是「最后」那一步——它不进选区，这一下和点在一样选不了的东西上一样（交互还没设计，见愿望单）。
  const ok = hit !== null && !hit.selectLocked;
  const own = ok && same(hit.path, lp) && hit.asset === layer && reader.table(layer, hit.domain) !== undefined;
  const part = ok && !own && hit.path.length > lp.length && startsWith(hit.path, lp) ? hit.path.slice(0, lp.length + 1) : null;
  const out: ApiCall[] = [];
  if (mode === "toggle") {
    if (own) {
      const was = selectedAt(reader, layer, hit.domain, hit.row);
      if (was && isActive(reader, layer, hit.domain, hit.row)) clearActive(reader, layer, out);   // 把 Active Selection 那一个点掉 = 清空
      ensureColumn(reader, layer, hit.domain, out);
      out.push(setSelect(layer, hit.domain, [hit.row], !was));
      if (!was) setActive(reader, layer, { domain: hit.domain, row: hit.row }, false, out);         // 加选的那一个成为 Active Selection
    } else if (part) {
      const on = sc.selected.some((p) => same(p, part));
      const selected = on ? sc.selected.filter((p) => !same(p, part)) : [...sc.selected, part];
      const active = on ? (sc.active && same(sc.active, part) ? null : sc.active) : part;
      out.push(viewCall(scene, selected, active));
    }
    return out;
  }
  // replace：先清这一层的
  const keepActive = own && isActive(reader, layer, hit.domain, hit.row);   // 点中的就是 Active Selection = 那一格不用动
  if (!keepActive) clearActive(reader, layer, out);
  for (const d of DOMAINS) {
    const rows = selectedElements(reader, layer, d).filter((r) => !(own && d === hit!.domain && r === hit!.row));
    if (rows.length) out.push(setSelect(layer, d, rows, false));
  }
  if (own) {
    const was = selectedAt(reader, layer, hit.domain, hit.row);
    ensureColumn(reader, layer, hit.domain, out);
    if (!was) out.push(setSelect(layer, hit.domain, [hit.row], true));
    if (!keepActive) setActive(reader, layer, { domain: hit.domain as ActiveSelection["domain"], row: hit.row }, true, out);   // 点选的那一个成为 Active Selection
  }
  const kept = sc.selected.filter((p) => !directPart(p, lp));
  const selected = part ? [...kept, part] : kept;
  const active = part ? part : (sc.active && directPart(sc.active, lp) ? null : sc.active);
  const changed = selected.length !== sc.selected.length || selected.some((p, i) => !same(p, sc.selected[i])) || (active === null ? sc.active !== null : sc.active === null || !same(active, sc.active));
  if (changed) out.push(viewCall(scene, selected, active));
  return out;
}

/** 点在已经选着的这一层自己的图元上、不按修饰键 → 要跑的命令：选区不变，点中的那一个成为 Active Selection（上岸表第 126 件，user 2026-12-02「同意」；
 *  Blender 的 EDBM_select_pick 里点中已经选着的也成为 Active）。点中这一层已经选着的直接部件 = 它成为 view_layer.active（UX 表第 42 件）。已经是它、没选着 = 空。 */
export function activeCalls(reader: AssetReader, scene: Guid, layerPath: readonly string[], hit: PickHit): readonly ApiCall[] {
  const { sc, layer } = need(reader, scene, layerPath, "activeCalls"), out: ApiCall[] = [];
  // 点中的是这一层的直接部件（或它里面的东西）：那个部件已经选着 = 选区不变、它成为 view_layer.active（UX 表第 42 件，2026-12-02 Claude Opus 5.5：左键、右键同一条规矩，右键菜单「进到这个部件里」进的就是它）
  if (!hit.selectLocked && hit.path.length > layerPath.length && startsWith(hit.path, layerPath)) {
    const part = hit.path.slice(0, layerPath.length + 1);
    if (sc.selected.some((p) => same(p, part)) && !(sc.active && same(sc.active, part))) out.push(viewCall(scene, sc.selected, part));
    return out;
  }
  if (hit.selectLocked || !same(hit.path, layerPath) || hit.asset !== layer || !reader.table(layer, hit.domain) || !selectedAt(reader, layer, hit.domain, hit.row)) return out;
  setActive(reader, layer, { domain: hit.domain, row: hit.row }, false, out);
  return out;
}

/** 全选 / 全不选 / 反选 → 要跑的命令（2026-11-29 Claude Opus 5.5；键表 select.all / select.none / select.invert：Ctrl+A、Alt+A、Ctrl+I，自由建模里 A）。
 *  范围 = 这一层：这一层自己的点 / 边 / 面三张表里活着的行，加上这一层的直接部件（view_layer.selected）；别的层的选区一律不碰。
 *  canSelect(路径) = 那一个摆放选不选得中（调的人照摆放表 src/derived-data/placements 答：画着并且能选）；这一层自己选不中 = 它的图元不选，选不中的直接部件不选。
 *  全不选、反选清掉选着的不看 canSelect（清不受锁的拦）。 */
export function wholeLayerCalls(reader: AssetReader, scene: Guid, layerPath: readonly string[], op: "all" | "none" | "invert", canSelect: (path: readonly string[]) => boolean): readonly ApiCall[] {
  const C = "wholeLayerCalls";
  if (op !== "all" && op !== "none" && op !== "invert") throw new Error(`${C}: op is "all", "none" or "invert"`);
  const { sc, layer } = need(reader, scene, layerPath, C), lp = layerPath, out: ApiCall[] = [];
  const rowsOk = op !== "none" && canSelect(lp);
  if (op !== "all") clearActive(reader, layer, out);   // 全不选、反选：Active Selection 指着的那一行要被取消选中，先清；全选不动它
  for (const d of DOMAINS) {
    const t = reader.table(layer, d);
    if (!t) continue;
    const have = selectedElements(reader, layer, d), had = new Set(have);
    if (op !== "all" && have.length) out.push(setSelect(layer, d, have, false));
    if (!rowsOk) continue;
    const on: number[] = [];
    for (let r = 0; r < t.end; r++) if (t.alive(r) && !had.has(r)) on.push(r);   // 全选 = 补上没选的；反选 = 上面清掉了选着的，这里选上原来没选的
    if (on.length) { ensureColumn(reader, layer, d, out); out.push(setSelect(layer, d, on, true)); }
  }
  // 这一层的直接部件
  const kept = sc.selected.filter((p) => !directPart(p, lp)), was = sc.selected.filter((p) => directPart(p, lp));
  const ps = op === "none" ? [] : partsOf(reader, layer);
  const mine = ps === "unreadable" ? [] : ps.map((p) => [...lp, p.guid]).filter((p) => canSelect(p));
  const parts = op === "all" ? mine : mine.filter((p) => !was.some((w) => same(w, p)));
  const selected = [...kept, ...parts];
  const active = parts.length ? parts[parts.length - 1] : (sc.active && directPart(sc.active, lp) ? null : sc.active);
  const changed = selected.length !== sc.selected.length || selected.some((p, i) => !same(p, sc.selected[i])) || (active === null ? sc.active !== null : sc.active === null || !same(active, sc.active));
  if (changed) out.push(viewCall(scene, selected, active));
  return out;
}

/** 选当前层级下所有同一定义（这一层里和 part 摆同一个定义的直接部件）→ 要跑的命令（UX 表第 69 件；名字 user 12-06 定；user 2026-12-02「对parts，双击是选同一个定义的本编辑层的全部parts」；2026-12-06 Claude Opus 5.5）。
 *  范围 = 这一层的直接部件，别的层的选区、这一层的图元一律不碰。canSelect(路径) = 那一个部件选不选得中（叫的人照吸附的世界或者摆放表答；藏着的、锁定了选择的不选）。
 *  mode：replace = 这一层选着的直接部件换成这几个；add = 加上；remove = 去掉。active：replace / add = part（选得中才是），remove = 原来的 active 被去掉就清空。
 *  part 不是这一层的直接部件、这一层的清单读不出 = 空（什么都不变）。 */
export function sameAssetCalls(reader: AssetReader, scene: Guid, layerPath: readonly string[], part: string, mode: "replace" | "add" | "remove", canSelect: (path: readonly string[]) => boolean): readonly ApiCall[] {
  const C = "sameAssetCalls";
  if (mode !== "replace" && mode !== "add" && mode !== "remove") throw new Error(`${C}: mode is "replace", "add" or "remove"`);
  const { sc, layer } = need(reader, scene, layerPath, C), lp = layerPath;
  const ps = partsOf(reader, layer);
  if (ps === "unreadable") return [];
  const me = ps.find((p) => p.guid === part);
  if (!me) return [];
  const twins = ps.filter((p) => p.asset.ref === me.asset.ref).map((p) => [...lp, p.guid]).filter((p) => canSelect(p));
  const isIn = (p: readonly string[], list: readonly (readonly string[])[]) => list.some((q) => same(p, q));
  const kept = mode === "replace" ? sc.selected.filter((p) => !directPart(p, lp)) : mode === "remove" ? sc.selected.filter((p) => !isIn(p, twins)) : sc.selected;
  const selected = mode === "remove" ? kept : [...kept, ...twins.filter((p) => !isIn(p, kept))];
  const mine = [...lp, part];
  const active = mode === "remove" ? (sc.active && isIn(sc.active, twins) ? null : sc.active) : isIn(mine, twins) ? mine : (sc.active && directPart(sc.active, lp) && !isIn(sc.active, selected) ? null : sc.active);
  const changed = selected.length !== sc.selected.length || selected.some((p, i) => !same(p, sc.selected[i])) || (active === null ? sc.active !== null : sc.active === null || !same(active, sc.active));
  return changed ? [viewCall(scene, selected, active)] : [];
}

/** 框选 / 套索 → 要跑的命令（2026-11-28 Claude Opus 5.5，上岸表第 15 件）。rows = 框进来的这一层自己的点 / 边 / 面（行号）。
 *  replace：先清这一层的（三张表里选着的、selected 里这一层的直接部件），再选框进来的；add：框进来的加上；subtract：框进来的去掉。别的层的选区一律不碰。 */
export function areaCalls(reader: AssetReader, scene: Guid, layerPath: readonly string[], rows: { readonly point: readonly number[]; readonly edge: readonly number[]; readonly face: readonly number[] }, mode: "replace" | "add" | "subtract" | "xor"): readonly ApiCall[] {
  const C = "areaCalls";
  const { sc, layer } = need(reader, scene, layerPath, C), lp = layerPath, out: ApiCall[] = [];
  // 框选（替换）：清空（Blender 先全不选，选择清单跟着清）；框掉 Active Selection 那一个：清空；框选（加）：不动
  const act = activeSelectionOf(reader, layer);
  if (act && (mode === "replace" || ((mode === "subtract" || mode === "xor") && rows[act.domain].includes(act.row) && selectedElements(reader, layer, act.domain).includes(act.row)))) clearActive(reader, layer, out);
  for (const d of DOMAINS) {
    if (!reader.table(layer, d)) continue;
    const want = new Set(rows[d]), have = selectedElements(reader, layer, d);
    if (mode === "subtract") { const off = have.filter((r) => want.has(r)); if (off.length) out.push(setSelect(layer, d, off, false)); continue; }
    if (mode === "xor") {   // 切换（2026-12-02，Blender 的 Difference）：框到的里面，选着的去掉、没选的加上
      const had = new Set(have), off = [...want].filter((r) => had.has(r)), on = [...want].filter((r) => !had.has(r));
      if (off.length) out.push(setSelect(layer, d, off, false));
      if (on.length) { ensureColumn(reader, layer, d, out); out.push(setSelect(layer, d, on, true)); }
      continue;
    }
    if (mode === "replace") { const off = have.filter((r) => !want.has(r)); if (off.length) out.push(setSelect(layer, d, off, false)); }
    const had = new Set(have), on = [...want].filter((r) => !had.has(r));
    if (on.length) { ensureColumn(reader, layer, d, out); out.push(setSelect(layer, d, on, true)); }
  }
  if (mode === "replace") {
    const kept = sc.selected.filter((p) => !directPart(p, lp));
    if (kept.length !== sc.selected.length) out.push(viewCall(scene, kept, sc.active && directPart(sc.active, lp) ? null : sc.active));
  }
  return out;
}

// ---- 给下指令的人用的读法和两个改法（部件引擎工单第 5 刀，2026-12-05 Claude Fable 5.2；提案 ai-docs/20261205-selection-broadcasting-interface-proposal.md）----
// Selection 住在哪、怎么读、怎么写只有这个文件知道：selection-broadcasting 和交互的动作门都来这里问，不自己读 view_layer、不自己拼那条写 selected 的调用。

/** 这一层的 Selection：这一层摆的那个定义、选着的直接部件（guid，照主人的部件清单的先后）、选着的点 / 边 / 面的行号（照 selected 列原样，不换维度）。 */
export interface LayerSelection {
  readonly owner: Guid;
  readonly parts: readonly string[];
  readonly point: readonly number[]; readonly edge: readonly number[]; readonly face: readonly number[];
  /** view_layer.active 是这一层选着的直接部件 = 它的 guid；不是 = null。 */
  readonly activePart: string | null;
}
/** 读不出这个编辑器场景、这一层走不通 = null。 */
export function selectionAt(reader: AssetReader, scene: Guid, layerPath: readonly string[]): LayerSelection | null {
  const sc = readEditorScene(reader, scene);
  if (!sc) return null;
  const owner = assetAtPath(reader, sc.root, layerPath);
  if (owner === null) return null;
  const picked = new Set(sc.selected.filter((p) => directPart(p, layerPath)).map((p) => p[p.length - 1]));
  const list = partsOf(reader, owner);
  const parts = list === "unreadable" ? [...picked] : list.map((p) => p.guid).filter((g) => picked.has(g));
  const rows = (d: (typeof DOMAINS)[number]) => selectedElements(reader, owner, d);
  const a = sc.active && directPart(sc.active, layerPath) ? sc.active[sc.active.length - 1] : null;
  return { owner, parts, point: rows("point"), edge: rows("edge"), face: rows("face"), activePart: a !== null && picked.has(a) ? a : null };
}

/** 这个编辑器场景的根（层的路径从它数起）。读不出这个编辑器场景 = 抛（叫之前先用 selectionAt 确认过）。 */
export function rootOf(reader: AssetReader, scene: Guid): Guid {
  const sc = readEditorScene(reader, scene);
  if (!sc) throw new Error(`rootOf: ${scene} is not an editor scene this program can read`);
  return sc.root;
}

/** 从 Selection 里拿掉这一层的这几个直接部件 → 要跑的命令（没有一个选着 = 空）。active 是其中一个 = 清空。 */
export function dropPartsCalls(reader: AssetReader, scene: Guid, layerPath: readonly string[], guids: readonly string[]): readonly ApiCall[] {
  return dropGroupsCalls(reader, scene, [{ layerPath, guids }]);
}
/** 同上，几层的一起拿掉：写 Selection 只写一次（一层一条的话，后一条是照没拿掉之前的选区算的，会把前一条拿掉的放回去）。 */
function dropGroupsCalls(reader: AssetReader, scene: Guid, groups: readonly { readonly layerPath: readonly string[]; readonly guids: readonly string[] }[]): readonly ApiCall[] {
  const sc = readEditorScene(reader, scene);
  if (!sc) throw new Error(`dropPartsCalls: ${scene} is not an editor scene this program can read`);
  const gone = (p: readonly string[]) => groups.some((g) => directPart(p, g.layerPath) && g.guids.includes(p[p.length - 1]));
  const kept = sc.selected.filter((p) => !gone(p));
  return kept.length === sc.selected.length ? [] : [viewCall(scene, kept, sc.active && gone(sc.active) ? null : sc.active)];
}

/** 给 layerPath 那一层的这几个直接部件写藏起、锁、锁定选择里的一格（写这几份自己的覆盖；owner = 那一层的定义）→ 要跑的命令。
 *  写成藏起、锁定选择 = 它们选不中了，先从 Selection 里拿掉（锁只是不能改，选着照旧）。
 *  这一件事只有这一份（2026-12-07 Claude Opus 5.5，UX 表第 102 件）：层级窗口行尾的眼睛和两格锁、H / Shift+H / Alt+H、selection.hide、以后的物件设置窗口都叫它，不各写一遍。
 *  flag = 那个 property 的名字（文件模型交出来的常量）。 */
export function partFlagCalls(reader: AssetReader, scene: Guid, layerPath: readonly string[], owner: Guid, guids: readonly string[], flag: string, on: boolean): readonly ApiCall[] {
  return partGroupsFlagCalls(reader, scene, [{ layerPath, owner, guids }], flag, on);
}
/** 同上，几层的部件一起写（大纲窗里按住划过几行）：从 Selection 拿掉只写一次。groups = 一层一格，同一层的不许分成两格。 */
export function partGroupsFlagCalls(reader: AssetReader, scene: Guid, groups: readonly { readonly layerPath: readonly string[]; readonly owner: Guid; readonly guids: readonly string[] }[], flag: string, on: boolean): readonly ApiCall[] {
  const drops = on && (flag === HIDDEN || flag === SELECT_LOCKED) ? dropGroupsCalls(reader, scene, groups) : [];
  return [...drops, ...groups.map((g): ApiCall => ({ name: "document.part.set_property", args: { owner: g.owner, parts: [...g.guids], property: flag, value: { value: on } } }))];
}

/** 把这一层选着的直接部件换成另外几个 → 要跑的命令。别的层的选区不碰。active：给了 guid = 它（要在 guids 里）；null = 原来的 active 是这一层的直接部件就清空，不是就不动。 */
export function replacePartsCalls(reader: AssetReader, scene: Guid, layerPath: readonly string[], guids: readonly string[], active: string | null): readonly ApiCall[] {
  const sc = readEditorScene(reader, scene);
  if (!sc) throw new Error(`replacePartsCalls: ${scene} is not an editor scene this program can read`);
  if (active !== null && !guids.includes(active)) throw new Error(`replacePartsCalls: active ${active} is not one of the parts`);
  const selected = [...sc.selected.filter((p) => !directPart(p, layerPath)), ...guids.map((g) => [...layerPath, g])];
  const act = active !== null ? [...layerPath, active] : sc.active && directPart(sc.active, layerPath) ? null : sc.active;
  return [viewCall(scene, selected, act)];
}

/** 一个部件换了地方（路径从 from 变成 to：换了主人，或者上面哪一层换了主人）→ 要跑的命令：Selection 里从 from 开头的路径都换成从 to 开头（它自己和它里面选着的），
 *  active 同样。没有一条要换 = 空。（层级窗口里拖一行换主人，2026-12-06 Claude Fable 5.2。）在换主人之前、之后跑都行：这里只换路径，不问路径走不走得通。 */
export function movedPartCalls(reader: AssetReader, scene: Guid, from: readonly string[], to: readonly string[]): readonly ApiCall[] {
  const sc = readEditorScene(reader, scene);
  if (!sc) throw new Error(`movedPartCalls: ${scene} is not an editor scene this program can read`);
  const under = (p: readonly string[]) => p.length >= from.length && startsWith(p, from);
  const re = (p: readonly string[]) => (under(p) ? [...to, ...p.slice(from.length)] : p);
  if (!sc.selected.some(under) && !(sc.active && under(sc.active))) return [];
  return [viewCall(scene, sc.selected.map(re), sc.active ? re(sc.active) : null)];
}

/** 顶替父物体（2026-12-17 Claude Opus 5.5；顶替父物体工单第 1 刀）→ Selection 要跑的命令：layerPath 这一层的直接部件 part 和它的父物体换了位置之后，选着的、Active 的还指着原来的东西。
 *  父物体是 layerPath 最后那一份部件：[…, 父, part, 余] → […, part, 余]，[…, 父, 余] → […, part, 父, 余]。只换这一条路上的；没有一条要换 = 空。在换之前算。 */
export function replacedParentCalls(reader: AssetReader, scene: Guid, layerPath: readonly string[], part: string): readonly ApiCall[] {
  const sc = readEditorScene(reader, scene);
  if (!sc || !layerPath.length) throw new Error("replacedParentCalls: a scene this program can read, and a layer that is not the root");
  const n = layerPath.length, up = layerPath.slice(0, -1), under = (p: readonly string[]) => p.length >= n && startsWith(p, layerPath);
  const re = (p: readonly string[]) => (!under(p) ? p : p[n] === part ? [...up, ...p.slice(n)] : [...up, part, ...p.slice(n - 1)]);
  if (!sc.selected.some(under) && !(sc.active && under(sc.active))) return [];
  return [viewCall(scene, sc.selected.map(re), sc.active ? re(sc.active) : null)];
}
/** 换根 → 要跑的命令：编辑器场景的 root 改指到 root，Selection 里的路照 rewrite 重写（交回空的路 = 指着新的根自己，不是部件，拿掉）。在换之前算：rewrite 只换路径，不问走不走得通。
 *  写编辑器场景的 root 只有这一处（顶替父物体工单）。 */
export function changeRootCalls(reader: AssetReader, scene: Guid, root: Guid, rewrite: (path: readonly string[]) => readonly string[]): readonly ApiCall[] {
  const sc = readEditorScene(reader, scene);
  if (!sc) throw new Error(`changeRootCalls: ${scene} is not an editor scene this program can read`);
  const active = sc.active ? rewrite(sc.active) : null;
  return [{ name: "document.asset.set_property_values", args: { asset: scene, at: ["root"], ids: ["value"], values: [{ ref: root }] } },
    viewCall(scene, sc.selected.map(rewrite).filter((p) => p.length), active?.length ? active : null)];
}

/** 点了这一层的一个直接部件（不经拾取：层级窗口里点一行）→ 要跑的命令。和画布上点中这个部件是同一条规矩（clickCalls 里「点中的是这一层的直接部件」那一支）。
 *  能不能选（锁定了选择）由叫的人先问过。（2026-12-06 Claude Fable 5.2。） */
export function partClickCalls(reader: AssetReader, scene: Guid, layerPath: readonly string[], part: string, mode: SelectMode, where: { readonly at: Vec3; readonly asset: Guid }): readonly ApiCall[] {
  return clickCalls(reader, scene, layerPath, partHit([...layerPath, part], where, { locked: false, selectLocked: false }), mode);
}
/** 「点中的是 path 那一份部件」（不是画布上拾取来的：清单里点、右键一行）。2026-12-07 从 partClickCalls 里提出来，清单的右键也用（UX 表第 102 件）。
 *  where = 那一份部件的原点在世界里的位置、它摆的定义（叫的人从 occurrence 的表读）：没在画布上点，就当点在它的原点上——右键菜单里要「点下去的那一点」的项
 *  （修改器「加对称」留哪一半、新建子物体放哪）拿到的是真的点。domain、row 是占位（不对着哪一个图元；路径比这一层长 = 不是这一层自己的图元，用到它们的地方先看 path）。
 *  2026-12-14（Claude Opus 5.5）：以前 at 写 null、asset 写空字符串再强转成 PickHit，修改器那几项用了 at，大纲窗里右键一行就抛（user 报的 reading 'x'）。 */
export function partHit(path: readonly string[], where: { readonly at: Vec3; readonly asset: Guid }, locks: { readonly locked: boolean; readonly selectLocked: boolean }): PickHit {
  return { path: [...path], asset: where.asset, domain: "face", row: -1, at: where.at, ...locks };
}
