// src/workpiece-view/scene-source.ts —— 第六刀第三段：上游的那一头（工件 → 引擎来拉的接口）。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，第六刀）。规矩照 ai-docs/20261121-knife6-display-rewrite-workorder.md 第四节。
// 只 import 工件、展开的导出、接口文件和第二段的显示几何。不留每个物体的任何东西、不留顶点、不留矩阵：
// 留着的只有三样——①看到工件的第几号（changeSeq、openSeq），连同开着的那一步上次被问时碰过谁；②最近的号各变了哪些（按字节预算留，弥补刀第四段）；③层的眼睛的号（眼睛变一次 = 一个号，记在 ②里）。
import type { Changes, Guid, Workpiece } from "../../lib/workpiece/index.ts";
import { walk, type Answer, type ExpandedObject } from "../../lib/expansion/index.ts";
import type { PoolGeometry, PoolId, PoolPlacements, SceneDelta, SceneSource } from "../minccino/contract/scene-source.ts";
import { displayGeometry } from "./display-geometry.ts";

/** changedSince 能答多远：留着的号按字节预算（弥补刀第四段，缺省 1 兆【统筹定】）。估法 = 每个 GUID 64 字节，每个号本身另算 64（空的号也占地方）。最新的一个号总留着。再早 = null（引擎全部重拿）。 */
const LOG_BYTES = 1024 * 1024;
const entryBytes = (geometry: Set<Guid>, placements: Set<Guid>): number => 64 * (1 + geometry.size + placements.size);

interface Entry { readonly rev: number; readonly geometry: Set<Guid>; readonly placements: Set<Guid>; readonly all: boolean; readonly unknown: boolean }
interface Touch { readonly geometry: Set<Guid>; readonly placements: Set<Guid> }

export class WorkpieceSceneSource implements SceneSource {
  readonly #wp: Workpiece;
  readonly #root: Guid;
  readonly #eye: (layer: Guid | null) => boolean;
  #seq: number; #oseq: number;
  #lastOpen: Touch = { geometry: new Set(), placements: new Set() };
  #rev = 1;
  #log: Entry[] = [];
  #logSize: number[] = [];
  #logTotal = 0;
  readonly #logBytes: number;
  #skipped = { missing: 0, notMesh: 0, unreadable: 0 };

  /** eye = 这一层开着吗；null = 物体没有层。不给 = 都开着。logBytes = 留着的号的字节预算（缺省 1 兆）。 */
  constructor(wp: Workpiece, root: Guid, eye?: (layer: Guid | null) => boolean, opts?: { logBytes?: number }) {
    const lb = opts?.logBytes ?? LOG_BYTES;
    if (!(lb > 0)) throw new Error(`WorkpieceSceneSource: logBytes must be > 0, got ${lb}`);
    this.#logBytes = lb;
    this.#wp = wp; this.#root = root; this.#eye = eye ?? (() => true);
    this.#seq = wp.changeSeq; this.#oseq = wp.openSeq;
    if (this.#oseq) this.#lastOpen = this.#touch(wp.openChanges());
  }
  /** 上一次全部走一遍时没画的，各几个物体。 */
  get skipped(): { readonly missing: number; readonly notMesh: number; readonly unreadable: number } { return { ...this.#skipped }; }

  /** 层的眼睛变了：管眼睛的人叫一声。 */
  eyesChanged(): void { this.#sync(); this.#push(new Set(), new Set(), true, false); }

  get revision(): number { this.#sync(); return this.#rev; }

  changedSince(since: number): SceneDelta | null {
    this.#sync();
    if (since === this.#rev) return { geometry: [], placements: [] };
    if (since <= 0 || since > this.#rev) return null;
    const first = this.#log.length ? this.#log[0].rev : this.#rev + 1;
    if (since + 1 < first) return null;   // 隔太久：那一段已经不留了
    const g = new Set<Guid>(), p = new Set<Guid>();
    let all = false;
    for (const e of this.#log) {
      if (e.rev <= since) continue;
      if (e.unknown) return null;
      all ||= e.all;
      for (const x of e.geometry) g.add(x);
      for (const x of e.placements) p.add(x);
    }
    if (all) for (const x of this.#meshReachable()) p.add(x);
    return { geometry: [...g], placements: [...p] };
  }

  pools(): readonly PoolId[] {
    const out = new Set<PoolId>(), readable = new Map<Guid, boolean>();
    const sk = { missing: 0, notMesh: 0, unreadable: 0 };
    walk(this.#wp, this.#root, (o) => {
      const v = this.#visible(o);
      if (v !== "draw") { if (v === "missing") sk.missing++; return "skip"; }
      if (this.#isMesh(o.of)) {
        let ok = readable.get(o.of);
        if (ok === undefined) readable.set(o.of, (ok = this.geometry(o.of) !== null));   // 只为数「读不懂」：每个 asset 这一趟算一次，不留
        if (!ok) sk.unreadable++;
        out.add(o.of);
      } else sk.notMesh++;
      return o.looped ? "skip" : "descend";
    });
    this.#skipped = sk;
    return [...out];
  }

  geometry(pool: PoolId): PoolGeometry | null {
    const a = this.#wp.asset(pool);
    if (!a || a.property("definition_type") !== "mesh" || !a.geometry) return null;
    const r = displayGeometry(a.geometry, a.property("smooth_default"));
    return r.kind === "drawn" ? r.geometry : null;
  }

  placements(pool: PoolId): PoolPlacements {
    let m = new Float64Array(12 * 4), n = 0;
    this.#walkTo(pool, (o) => {
      if (12 * (n + 1) > m.length) { const g = new Float64Array(m.length * 2); g.set(m); m = g; }
      m.set(o.matrix, 12 * n); n++;
      return true;
    });
    return { count: n, matrices: m.slice(0, 12 * n) };
  }

  pathOf(pool: PoolId, i: number): string[] {
    let k = 0, out: string[] = [];
    this.#walkTo(pool, (o) => { if (k++ === i) { out = o.path(); return false; } return true; });
    return out;
  }

  // ───── 走法

  /** 这个物体画不画：藏着、层关着 = hidden；找不到 = missing；绕回来的照样算到（不往下由调用的人管）。 */
  #visible(o: ExpandedObject): "draw" | "hidden" | "missing" {
    if (o.hidden || !this.#eye(o.layer)) return "hidden";
    if (o.missing) return "missing";
    return "draw";
  }
  #isMesh(g: Guid): boolean { return this.#wp.asset(g)?.property("definition_type") === "mesh"; }

  /** 只走通到 pool 的那几枝，每摆到一次 pool（且它是网格体）叫一次 hit；hit 交回 false = 停。 */
  #walkTo(pool: Guid, hit: (o: ExpandedObject) => boolean): void {
    if (!this.#isMesh(pool)) return;
    const up = this.#ancestors(pool);
    if (this.#root !== pool && !up.has(this.#root)) return;
    walk(this.#wp, this.#root, (o): Answer => {
      if (this.#visible(o) !== "draw") return "skip";
      if (o.of === pool && !hit(o)) return "stop";
      return !o.looped && up.has(o.of) ? "descend" : "skip";
    });
  }
  /** 从依赖图往上问：哪些 asset 摆着（一层一层）pool。跟着通到它的路走，不看整个场景。 */
  #ancestors(pool: Guid): Set<Guid> {
    const out = new Set<Guid>(), todo = [pool], refs = this.#wp.refs;
    while (todo.length) {
      const g = todo.pop()!;
      for (const e of refs.to(g)) if (e.kind === "place" && !out.has(e.from)) { out.add(e.from); todo.push(e.from); }
    }
    return out;
  }
  /** 它下面（摆着的，一层一层）走得到的网格体，不含它自己。 */
  #below(g: Guid, into: Set<Guid>): void {
    const todo = [g], seen = new Set<Guid>([g]), refs = this.#wp.refs;
    while (todo.length) {
      const x = todo.pop()!;
      for (const e of refs.from(x)) if (e.kind === "place" && !seen.has(e.to)) { seen.add(e.to); todo.push(e.to); if (this.#isMesh(e.to)) into.add(e.to); }
    }
  }
  /** 眼睛变了要答的：从根往下不看藏不藏、眼睛开不开，走得到的网格体全部（多答不算错；关掉的要让引擎拿回零个）。 */
  #meshReachable(): Set<Guid> {
    const out = new Set<Guid>();
    if (this.#isMesh(this.#root)) out.add(this.#root);
    this.#below(this.#root, out);
    return out;
  }

  // ───── 号和变动

  #push(geometry: Set<Guid>, placements: Set<Guid>, all: boolean, unknown: boolean): void {
    this.#rev++;
    this.#log.push({ rev: this.#rev, geometry, placements, all, unknown });
    const b = entryBytes(geometry, placements);
    this.#logSize.push(b); this.#logTotal += b;
    while (this.#logTotal > this.#logBytes && this.#log.length > 1) { this.#log.shift(); this.#logTotal -= this.#logSize.shift()!; }
  }
  /** 工件的号变了没有；变了 = 算出这一号变了哪些，记一号。 */
  #sync(): void {
    const wp = this.#wp, cs = wp.changeSeq, os = wp.openSeq;
    if (cs === this.#seq && os === this.#oseq) return;
    const g = new Set<Guid>(), p = new Set<Guid>();
    let unknown = false;
    if (cs !== this.#seq) {
      const list = wp.changesSince(this.#seq);
      if (!list) unknown = true;
      else for (const c of list) this.#add(c, g, p);
    }
    // 开着那一步上次被问时碰过的：这一号一律再答一次（退回、落定、取消之后，它们可能已经回到原样）
    for (const x of this.#lastOpen.geometry) g.add(x);
    for (const x of this.#lastOpen.placements) p.add(x);
    this.#lastOpen = os ? this.#touch(wp.openChanges()) : { geometry: new Set(), placements: new Set() };
    for (const x of this.#lastOpen.geometry) g.add(x);
    for (const x of this.#lastOpen.placements) p.add(x);
    this.#seq = cs; this.#oseq = os;
    this.#push(g, p, false, unknown);
  }
  #touch(c: Changes | null): Touch {
    const t: Touch = { geometry: new Set(), placements: new Set() };
    if (c) this.#add(c, t.geometry, t.placements);
    return t;
  }
  /** 一份工件的清单 → 要重拿的几何和放置（第四节第 6 条那张表）。 */
  #add(c: Changes, g: Set<Guid>, p: Set<Guid>): void {
    const self = (x: Guid): void => { p.add(x); this.#below(x, p); };
    for (const x of c.added) { g.add(x); self(x); }
    for (const x of c.removed) { g.add(x); self(x); }
    for (const [x, a] of c.changed) {
      if (a.geometry) g.add(x);
      for (const name of a.properties) {
        if (name === "smooth_default") g.add(x);
        else if (name === "definition_type") { g.add(x); self(x); }
        else if (name === "transform" || name === "display" || name === "edit") self(x);
      }
      if (a.partsOrder) this.#below(x, p);   // 孩子的名单变了（先后、多了少了）：放置的先后是走法的先后。只挪了格子的不在这里答（弥补刀第四段）：c.parts 那一段只答它摆的那一份
    }
    if (c.parts) {
      const P = this.#wp.parts;
      for (const list of [c.parts.rows, c.parts.added]) for (let i = 0; i < list.length; i++) { const r = list[i]; if (P.alive(r)) self(P.of(r)); }
    }
    for (const d of c.refs) if (d.kind === "place") self(d.to);   // 「摆」多了少了一次：只答放置（弥补刀第四段）；引擎手上没有顶点的自己拿
  }
}
