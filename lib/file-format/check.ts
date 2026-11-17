// lib/file-format/check.ts —— 契约的自检：一块（common 或一棵树）里的角色、摆放、父亲链、路径（第 2 集刀 3）。
// created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 契约第三稿第二节（摆放只有一种写法）、第三节（树的块）、第七节（角色不许混）；施工单第十六节「契约的自检」、攻击清单第 42、55、57、60、61 条。
// 同一份检查跑在两种东西上（不写两份）：读进来还没装的数组（读的时候拒）、已经装好的表（开发和测试每一步之后、check()）。
// 两边都做成 BlockView：只读、按行号、只给活着的行。
// 块和块之间的事（引用的 GUID 在 common 里是什么、树摆树绕不绕圈）由调的人给 resolve / 另算（cartridge.ts）。
// 本文件只 import lib/undo-tables（类型）和本目录。

import type { LoadTable, Numbers, Block } from "../undo-tables/index.ts";
import { COMPONENT_TABLES, GEOMETRY_KINDS, ON_GEOMETRY_ONLY, REF_TARGETS, RESOURCE_COMPONENTS, TREE_COMPONENTS, COMMON_PATH, MANIFEST_PATH, THUMBNAIL_PATH, WORKBENCH_DIR } from "./decls.ts";

// ───────────── 看一块 ─────────────

export interface BlockView {
  /** 这张表的行号上限（行号 < size）。 */
  size(table: string): number;
  /** 活着的行，按行号。 */
  rows(table: string): readonly number[];
  num(table: string, col: string): ArrayLike<number>;
  has(table: string, col: string): ArrayLike<number>;
  text(table: string, col: string, row: number): string;
  guid(entityRow: number): string;
  absent(entityRow: number): boolean;
}

export function blockView(p: Block): BlockView {
  const t = (n: string) => { const x = p.tables.get(n); if (!x) throw new Error(`block ${p.id} has no table ${n}`); return x; };
  const rowsCache = new Map<string, number[]>();
  return {
    size: (n) => t(n).end,
    rows: (n) => { let r = rowsCache.get(n); if (!r) { r = []; const x = t(n); for (let i = 0; i < x.end; i++) if (x.alive(i)) r.push(i); rowsCache.set(n, r); } return r; },
    num: (n, c) => t(n).col(c) as Numbers,
    has: (n, c) => t(n).has(c) as Numbers,
    text: (n, c, r) => t(n).text(c, r),
    guid: (r) => t("entity").guid(r),
    absent: (r) => t("entity").col("absent")[r] === 1,
  };
}

export function decodedView(tables: ReadonlyMap<string, LoadTable>): BlockView {
  const t = (n: string) => { const x = tables.get(n); if (!x) throw new Error(`decoded block has no table ${n}`); return x; };
  const c = (n: string, col: string) => { const x = t(n).columns.get(col); if (!x) throw new Error(`decoded table ${n} has no column ${col}`); return x; };
  const rowsCache = new Map<string, number[]>();
  return {
    size: (n) => t(n).rows,
    rows: (n) => { let r = rowsCache.get(n); if (!r) { r = Array.from({ length: t(n).rows }, (_, i) => i); rowsCache.set(n, r); } return r; },
    num: (n, col) => c(n, col).num!,
    has: (n, col) => c(n, col).has!,
    text: (n, col, r) => c(n, col).vals![r] as string,
    guid: (r) => c("entity", "guid").vals![r] as string,
    absent: (r) => c("entity", "absent").num![r] === 1,
  };
}

// ───────────── 问题 ─────────────

export interface ContractIssue {
  readonly code:
    | "absent-with-components" | "duplicate-component" | "two-resources" | "resource-outside-common" | "resource-with-placement"
    | "tree-component-in-common" | "geometry-and-tree" | "target-kind" | "on-geometry-only" | "no-parent" | "parent-target"
    | "parent-cycle" | "tree-cycle" | "rotation-angle" | "rotation-axis" | "rotation-180-sign" | "scale-zero" | "scale-negative"
    | "position-not-integer" | "geometry-kind" | "file-path" | "block-missing" | "block-without-resource" | "duplicate-guid"
    | "geometry-structure" | "loaded-mismatch";
  /** 哪一块（common 或者块的 GUID）。 */
  readonly block: string;
  /** 说的是哪个实体（GUID）；整块的事没有。 */
  readonly entity?: string;
  readonly detail: string;
}

/** 一个 GUID 在 common 里是什么：带哪种资源类的组件；"other" = 住在 common、不带资源类组件（素材架这类）；null = 找不到（断的引用）。 */
export type ResolveKind = (guid: string) => string | null;

export interface BlockCheckContext {
  readonly block: string;
  readonly kind: "common" | "tree";
  /** 树：这一块所属的场景的 GUID。 */
  readonly sceneGuid?: string;
  /** 本块的占位行（absent）指着谁：按 GUID 到 common 里查。 */
  readonly resolve: ResolveKind;
}

const RESOURCE_SET = new Set<string>(RESOURCE_COMPONENTS);
const PLACEMENT_SET = new Set(["parent", "position", "rotation", "scale", "use_geometry", "place_tree"]);
const COMP_NAMES = COMPONENT_TABLES.map((t) => t.name);
/** 每张组件表里除了 entity 以外的引用列：`<表>.<列>`。 */
const REF_COLS: readonly { table: string; col: string; optional: boolean }[] = COMPONENT_TABLES.flatMap((t) =>
  t.columns.filter((c) => c.ref !== undefined && c.name !== "entity").map((c) => ({ table: t.name, col: c.name, optional: !!c.optional })));

/** 每个实体带了哪些组件（组件名 → 组件表里的行）。 */
export interface ComponentIndex {
  /** comp → 实体行 → 组件行（-1 = 没有）。 */
  readonly first: ReadonlyMap<string, Int32Array>;
  readonly dupes: readonly { comp: string; entity: number }[];
}

export function componentIndex(v: BlockView): ComponentIndex {
  const n = v.size("entity");
  const first = new Map<string, Int32Array>(), dupes: { comp: string; entity: number }[] = [];
  for (const comp of COMP_NAMES) {
    const m = new Int32Array(n).fill(-1);
    const ent = v.num(comp, "entity");
    for (const r of v.rows(comp)) {
      const e = ent[r];
      if (e < 0 || e >= n) continue;   // 行号出界归 lib/undo-tables 的自检（dangling-ref）
      if (m[e] >= 0) dupes.push({ comp, entity: e });
      else m[e] = r;
    }
    first.set(comp, m);
  }
  return { first, dupes };
}

const hasComp = (ix: ComponentIndex, comp: string, e: number): boolean => ix.first.get(comp)![e] >= 0;

/**
 * 查一块。common：角色、目标、路径；树：再加父亲链（每个住在本块的实体都有父亲，顺着走到这一块的场景）。
 * 断的引用（占位行在 common 里找不到）不是问题（第 57 条）。
 */
export function checkBlock(v: BlockView, ctx: BlockCheckContext): ContractIssue[] {
  const out: ContractIssue[] = [];
  const B = ctx.block;
  const push = (code: ContractIssue["code"], e: number | undefined, detail: string) => out.push({ code, block: B, entity: e === undefined ? undefined : v.guid(e), detail });
  const ix = componentIndex(v);
  for (const d of ix.dupes) push("duplicate-component", d.entity, `${d.comp} appears twice on this entity`);
  const ents = v.rows("entity");
  // 每个实体的角色
  for (const e of ents) {
    const comps = COMP_NAMES.filter((c) => hasComp(ix, c, e));
    if (v.absent(e)) { if (comps.length) push("absent-with-components", e, `an absent row carries ${comps.join(", ")}; it only holds a GUID`); continue; }
    const res = comps.filter((c) => RESOURCE_SET.has(c));
    if (res.length > 1) push("two-resources", e, `carries ${res.join(" and ")}; an entity is at most one kind of resource`);
    if (res.length && ctx.kind !== "common") push("resource-outside-common", e, `${res.join(", ")} only lives in ${COMMON_PATH}`);
    if (res.length) { const bad = comps.filter((c) => PLACEMENT_SET.has(c)); if (bad.length) push("resource-with-placement", e, `a ${res[0]} carries ${bad.join(", ")}; resources are not placed`); }
    if (ctx.kind === "common") { const bad = comps.filter((c) => (TREE_COMPONENTS as readonly string[]).includes(c)); if (bad.length && !res.length) push("tree-component-in-common", e, `carries ${bad.join(", ")} in ${COMMON_PATH}; objects live in a tree`); }
    if (hasComp(ix, "use_geometry", e) && hasComp(ix, "place_tree", e)) push("geometry-and-tree", e, `uses a geometry and places a tree; an object has at most one content`);
    for (const c of ON_GEOMETRY_ONLY) if (hasComp(ix, c, e) && !hasComp(ix, "geometry", e)) push("on-geometry-only", e, `${c} only goes on an entity with geometry`);
  }
  // 引用指着的东西要对（第七节第 4 条）
  const kindOfRow = (e: number): string | null => {
    if (v.absent(e)) return ctx.resolve(v.guid(e));
    const r = RESOURCE_COMPONENTS.find((c) => hasComp(ix, c, e));
    return r ?? "object";
  };
  for (const rc of REF_COLS) {
    const want = REF_TARGETS[`${rc.table}.${rc.col}`];
    if (!want) continue;
    const vals = v.num(rc.table, rc.col), has = rc.optional ? v.has(rc.table, rc.col) : null, ent = v.num(rc.table, "entity");
    for (const r of v.rows(rc.table)) {
      if (has && has[r] === 0) continue;
      const k = kindOfRow(vals[r]);
      if (k === null) continue;   // 断的引用：不是问题
      // 住在本块的：直接看它带不带该带的那种组件（文件夹、架子不是资源，不能按「哪种资源」对）；占位的：经 common 查到的种类
      const ok = v.absent(vals[r]) ? k === want : hasComp(ix, want, vals[r]);
      if (!ok) push("target-kind", ent[r], `${rc.table}.${rc.col} points at ${v.guid(vals[r])}, which is ${k === "other" || k === "object" ? "not a resource" : `a ${k}`}; it should be a ${want}`);
    }
  }
  // 摆放只有一种写法（第二节）
  placementChecks(v, push);
  if (ctx.kind === "common") commonChecks(v, ix, push);
  else treeChecks(v, ix, ctx, push);
  return out;
}

function placementChecks(v: BlockView, push: (code: ContractIssue["code"], e: number | undefined, detail: string) => void): void {
  {
    const ax = v.num("rotation", "axis"), an = v.num("rotation", "angle"), ent = v.num("rotation", "entity");
    for (const r of v.rows("rotation")) {
      const a = an[r], x = [ax[r * 3], ax[r * 3 + 1], ax[r * 3 + 2]], e = ent[r];
      if (!(a > 0 && a <= 180)) push("rotation-angle", e, `angle ${a}; it must be > 0 and <= 180 (no rotation = no rotation row)`);
      const m = Math.max(Math.abs(x[0]), Math.abs(x[1]), Math.abs(x[2]));
      if (m !== 1) push("rotation-axis", e, `axis (${x.join(", ")}): the component with the largest magnitude must be 1 or -1`);
      if (a === 180) { const f = x.find((y) => y !== 0); if (f !== undefined && f < 0) push("rotation-180-sign", e, `at 180 degrees the first non-zero axis component must be positive, axis (${x.join(", ")})`); }
    }
  }
  {
    const s = v.num("scale", "xyz"), ent = v.num("scale", "entity");
    for (const r of v.rows("scale")) {
      const x = [s[r * 3], s[r * 3 + 1], s[r * 3 + 2]], e = ent[r];
      if (x.some((y) => y === 0)) push("scale-zero", e, `scale (${x.join(", ")}) has a zero`);
      if (x[1] < 0 || x[2] < 0) push("scale-negative", e, `scale (${x.join(", ")}): only the first may be negative`);
    }
  }
  {
    const p = v.num("position", "xyz"), ent = v.num("position", "entity");
    for (const r of v.rows("position")) {
      for (let j = 0; j < 3; j++) {
        const x = p[r * 3 + j];
        if (!Number.isInteger(x) || x < -2147483648 || x > 2147483647) { push("position-not-integer", ent[r], `position ${x} is not a whole number of 1e-6 m cells within 32 bits`); break; }
      }
    }
  }
}

const RESERVED = new Set([MANIFEST_PATH, COMMON_PATH, THUMBNAIL_PATH]);
/** 工程文件里条目的路径（我定的写法，报统筹）：不空、不以 / 开头、没有 . 和 .. 段、没有反斜杠、不是清单 / common / 缩略图、不在 workbench/ 下。 */
export function pathProblem(p: string): string | null {
  if (!p) return "empty";
  if (p.startsWith("/") || p.includes("\\")) return "must be relative with forward slashes";
  if (p.split("/").some((s) => s === "" || s === "." || s === "..")) return "has an empty, . or .. segment";
  if (RESERVED.has(p)) return "is a reserved name";
  if (p.startsWith(WORKBENCH_DIR)) return `is under ${WORKBENCH_DIR}`;
  return null;
}

function commonChecks(v: BlockView, ix: ComponentIndex, push: (code: ContractIssue["code"], e: number | undefined, detail: string) => void): void {
  const kinds = v.num("geometry", "entity");
  for (const r of v.rows("geometry")) {
    const k = v.text("geometry", "kind", r);
    if (!(GEOMETRY_KINDS as readonly string[]).includes(k)) push("geometry-kind", kinds[r], `geometry kind "${k}" is not one of ${GEOMETRY_KINDS.join(", ")}`);
  }
  const seen = new Map<string, number>();
  for (const comp of ["scene", "geometry", "texture"]) {
    const ent = v.num(comp, "entity");
    for (const r of v.rows(comp)) {
      const p = v.text(comp, "file", r), e = ent[r];
      const bad = pathProblem(p);
      if (bad) push("file-path", e, `${comp}.file "${p}" ${bad}`);
      const was = seen.get(p);
      if (was !== undefined && !bad) push("file-path", e, `${comp}.file "${p}" is also the file of ${v.guid(was)}`);
      else seen.set(p, e);
    }
  }
  void ix;
}

function treeChecks(v: BlockView, ix: ComponentIndex, ctx: BlockCheckContext, push: (code: ContractIssue["code"], e: number | undefined, detail: string) => void): void {
  const scene = ctx.sceneGuid!;
  const n = v.size("entity");
  const parentOf = new Int32Array(n).fill(-1);
  const pv = v.num("parent", "parent"), pe = v.num("parent", "entity");
  for (const r of v.rows("parent")) { const e = pe[r]; if (e >= 0 && e < n && parentOf[e] < 0) parentOf[e] = pv[r]; }
  // 0 = 没走过，1 = 正在走，2 = 走得到场景，3 = 走不到（已经报过）
  const state = new Uint8Array(n);
  for (const e0 of v.rows("entity")) {
    if (v.absent(e0) || state[e0]) continue;
    const path: number[] = [];
    let e = e0, result = 0, why = "";
    for (;;) {
      if (state[e] === 2 || state[e] === 3) { result = state[e]; break; }
      if (state[e] === 1) { result = 3; why = "parent-cycle"; break; }
      state[e] = 1; path.push(e);
      const p = parentOf[e];
      if (p < 0) { result = 3; why = "no-parent"; break; }
      if (v.absent(p)) {
        if (v.guid(p) === scene) { result = 2; break; }
        result = 3; why = `parent-target:${v.guid(p)}`; break;
      }
      if (RESOURCE_COMPONENTS.some((c) => hasComp(ix, c, p))) { result = 3; why = `parent-target:${v.guid(p)}`; break; }
      e = p;
    }
    for (const x of path) state[x] = result;
    if (result === 3 && why) {
      const at = path[path.length - 1];
      if (why === "no-parent") push("no-parent", at, `lives in this tree but has no parent; every object's parents lead to the scene ${scene}`);
      else if (why === "parent-cycle") push("parent-cycle", at, `its parents go round in a circle and never reach the scene ${scene}`);
      else push("parent-target", at, `its parents lead to ${why.slice(14)}, not to this tree's scene ${scene} (a parent is an object of this tree or the scene itself)`);
    }
  }
  // 摆自己 = 最短的圈
  const pt = v.num("place_tree", "tree"), ptE = v.num("place_tree", "entity");
  for (const r of v.rows("place_tree")) if (v.absent(pt[r]) && v.guid(pt[r]) === scene) push("tree-cycle", ptE[r], `places its own tree ${scene}`);
}

// ───────────── 块和块之间：一块用到了外面的谁 ─────────────

export interface BlockLinks {
  /** 本块的占位行里有人指着的那些 GUID（不含这一块自己所属的场景）。 */
  readonly outgoing: ReadonlySet<string>;
  /** 树：摆了哪些场景（place_tree 指着的占位行的 GUID）。 */
  readonly places: ReadonlySet<string>;
}

/** 从一块的表里数出它用到了外面的谁。common 里的引用也算（材质用贴图、架上的条目）：指着本块不住在别处的行也算「用」。 */
export function blockLinks(v: BlockView, kind: "common" | "tree", self: string | null): BlockLinks {
  const outgoing = new Set<string>(), places = new Set<string>();
  for (const rc of REF_COLS) {
    const vals = v.num(rc.table, rc.col), has = rc.optional ? v.has(rc.table, rc.col) : null;
    for (const r of v.rows(rc.table)) {
      if (has && has[r] === 0) continue;
      const e = vals[r];
      if (kind === "tree" && !v.absent(e)) continue;
      const g = v.guid(e);
      if (g === self) continue;
      outgoing.add(g);
      if (rc.table === "place_tree") places.add(g);
    }
  }
  return { outgoing, places };
}
