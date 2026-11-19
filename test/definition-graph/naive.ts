// test/definition-graph/naive.ts —— 对拍用的笨办法：按路径递归往下走，什么都不缓存（9.12 第 2 段）。
// created 2026-11-18 by Claude Opus 5.5（Catsup小弟）
// > as-of 2026-11-18 · foundation-1 9.12 第 2 段
// 只经 ProjectFile 的问法读表（homeOf、isLoaded、blocks、table），不碰 lib/definition-graph 的任何一行。规矩照提案第九节：
// · 同一样东西在同一张表里几行 = 行号最小的那一行算数（第三十三节补 1）；
// · 路径上（含上一级）已经出现过的定义 = CYCLE，算一个、不往下展（这一段定的读法）；
// · 自己的定义：部件住的那一块照 homeOf，没装 = 占位；从别处来的（common 里有来历行、当定义用）= 占位；别的 = 占位（断了）；
// · 世界矩阵照 tools/convert-legacy/expand.ts 的式子；层、藏、锁照 9.7。
import { DuplicateGuidError, type Table } from "../../lib/undo-tables/index.ts";
import { blockId, type ProjectFile } from "../../lib/file-format/index.ts";

export const N_VISIBLE = 1, N_LOCKED = 2, N_CYCLE = 4, N_PLACEHOLDER = 8;
export interface NaiveObj { readonly path: string; readonly def: string; readonly world: readonly number[]; readonly flags: number; readonly layer: number; readonly depth: number }
export interface NaiveOut { readonly objects: Map<string, NaiveObj>; readonly truncated: boolean }

const I34 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
function mul(a: readonly number[], b: readonly number[]): number[] {
  const o = new Array<number>(12);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) o[4 * i + j] = a[4 * i] * b[j] + a[4 * i + 1] * b[4 + j] + a[4 * i + 2] * b[8 + j] + (j === 3 ? a[4 * i + 3] : 0);
  return o;
}
/** 这张表里 entity = e 的、行号最小的活着的那一行；没有 = -1。 */
function first(t: Table | undefined, e: number): number {
  if (!t) return -1;
  const ent = t.col("entity");
  for (let r = 0; r < t.end; r++) if (t.alive(r) && ent[r] === e) return r;
  return -1;
}

/** 从 root 往下全部展开（不设上限；超过 cap 个物体就停下、truncated = true）。c 要装好要看的块。 */
export function naiveExpand(c: ProjectFile, root: string, cap = 200000): NaiveOut {
  const common = c.doc.block("common")!;
  const C = common.tables.get("entity")!;
  const T = (n: string): Table | undefined => common.tables.get(n);
  const commonRow = (g: string): number => { try { return C.rowOf(g); } catch (e) { if (e instanceof DuplicateGuidError) return -2; throw e; } };
  // 定义能不能往下展
  const okCache = new Map<string, boolean>();
  const ok = (g: string): boolean => {
    let v = okCache.get(g);
    if (v !== undefined) return v;
    v = false;
    const r = commonRow(g);
    if (r >= 0 && C.col("absent")[r] === 0) {
      const dr = first(T("definition"), r);
      if (dr >= 0 && ["empty", "mesh", "brep"].includes(T("definition")!.text("kind", dr))) {
        const h = c.homeOf(g);
        v = h !== null && c.isLoaded(blockId("parts", h));
      }
    }
    okCache.set(g, v);
    return v;
  };
  // 孩子：装着的每一块存部件的块里，in 写着这个定义的部件（同一个部件几行 part = 最小那一行）
  interface Kid { guid: string; of: string; m: number[]; layer: number; hidden: boolean; locked: boolean }
  const kids = new Map<string, Kid[]>();
  for (const b of c.blocks()) {
    if (b.kind !== "parts" || !b.loaded) continue;
    const blk = c.doc.block(b.id)!, E = blk.tables.get("entity")!, P = blk.tables.get("part");
    if (!P) continue;
    const t = (n: string): Table | undefined => blk.tables.get(n);
    for (let e = 0; e < E.end; e++) {
      if (!E.alive(e) || E.col("absent")[e] !== 0) continue;
      const pr = first(P, e);
      if (pr < 0) continue;
      const pos = first(t("position"), e), rot = first(t("rotation"), e), scl = first(t("scale"), e);
      const step = t("position")?.grid("xyz")?.step ?? NaN;
      const tr = pos < 0 ? [0, 0, 0] : [0, 1, 2].map((k) => t("position")!.col("xyz")[3 * pos + k] * step);
      let rm = [1, 0, 0, 0, 1, 0, 0, 0, 1];
      if (rot >= 0) {
        const R = t("rotation")!, ax = [0, 1, 2].map((k) => R.col("axis")[3 * rot + k]), n = Math.hypot(ax[0], ax[1], ax[2]), u = ax.map((v) => v / n);
        const th = (R.col("angle")[rot] * Math.PI) / 180, co = Math.cos(th), s = Math.sin(th), q = 1 - co;
        rm = [co + u[0] * u[0] * q, u[0] * u[1] * q - u[2] * s, u[0] * u[2] * q + u[1] * s, u[1] * u[0] * q + u[2] * s, co + u[1] * u[1] * q, u[1] * u[2] * q - u[0] * s, u[2] * u[0] * q - u[1] * s, u[2] * u[1] * q + u[0] * s, co + u[2] * u[2] * q];
      }
      const sv = scl < 0 ? [1, 1, 1] : [0, 1, 2].map((k) => t("scale")!.col("xyz")[3 * scl + k]);
      const m = [0, 1, 2].flatMap((i) => [rm[3 * i] * sv[0], rm[3 * i + 1] * sv[1], rm[3 * i + 2] * sv[2], tr[i]]);
      const lr = first(t("in_layer"), e);
      let layer = -1;
      if (lr >= 0) { const r = commonRow(E.guid(t("in_layer")!.col("layer")[lr])); layer = r >= 0 ? r : -1; }
      const inG = E.guid(P.col("in")[pr]);
      if (!kids.has(inG)) kids.set(inG, []);
      kids.get(inG)!.push({ guid: E.guid(e), of: E.guid(P.col("of")[pr]), m, layer, hidden: first(t("hidden"), e) >= 0, locked: first(t("locked"), e) >= 0 });
    }
  }
  const on = (L: number): boolean => { const r = first(T("layer"), L); return r < 0 || T("layer")!.col("visible")[r] !== 0; };
  const objects = new Map<string, NaiveObj>();
  let truncated = false;
  const walk = (def: string, path: string[], world: number[], up: readonly string[], flags: number, layer: number): void => {
    if (objects.size >= cap) { truncated = true; return; }
    const key = path.join("/");
    if (objects.has(key)) throw new Error(`two objects on path ${key}`);
    objects.set(key, { path: key, def, world, flags, layer, depth: path.length });
    if (flags & (N_CYCLE | N_PLACEHOLDER)) return;
    for (const k of kids.get(def) ?? []) {
      const L = k.layer >= 0 ? k.layer : layer;
      let f = 0;
      if (flags & N_VISIBLE && !k.hidden && (L < 0 || on(L))) f |= N_VISIBLE;
      if (flags & N_LOCKED || k.locked) f |= N_LOCKED;
      if (!ok(k.of)) f |= N_PLACEHOLDER;
      else if (k.of === def || up.includes(k.of)) f |= N_CYCLE;
      walk(k.of, [...path, k.guid], mul(world, k.m), [...up, def], f, L);
    }
  };
  walk(root, [], I34, [], N_VISIBLE | (ok(root) ? 0 : N_PLACEHOLDER), -1);
  return { objects, truncated };
}
