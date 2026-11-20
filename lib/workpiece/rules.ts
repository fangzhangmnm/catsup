// lib/workpiece/rules.ts —— 落定前查的规矩，收在一处登记（定义第五稿第三节）；打开文件时查一个 asset 就看得出的那几条也用这一份。created 2026-11-19 by Claude Opus 5.5（Catsup小弟，刀一）· edited by Claude Opus 5.5 2026-11-20（刀一之二：规矩只看对上层的只读面；三条）
// 这一刀挂三条：几何；replica 不许写；哪种类型能带哪种内容。知道 parts / scene 的那三条下一刀挂。
// 第三刀：「带 scene 的定义没有几何」拿出去了（这一层不认得场景，上层经 WorkpieceOptions.rules 递进来）；进门那一道另写的查法全拿掉，只调 checkRules。
// 第二刀（edited 2026-11-20 by Claude Opus 5.5）：挂两条——不许摆自己（问依赖图）、带 scene 的定义没有几何；「一张孩子列表里部件 GUID 不重」在动作那一下已经当场拒，落定时不再查。进门时三条都在 workpiece.ts scan 里（有歧义：不开）。一条规矩 = 名字 + check。不守 = 拒这一步，什么都不写。
import type { Changes, Geometry, Guid, Json, PartsView } from "./types.ts";
import type { RefsView } from "./refs.ts";
import type { Asset } from "./workpiece.ts";

/** 类型 = 放它的文件夹。main = 它自己那份 JSON；geometry = 能不能带几何；content = 带一段字节或者一份嵌着的工件时文件名的前半（`image.png`）。 */
export const TYPES: Readonly<Record<string, { readonly main: string; readonly geometry: boolean; readonly content: string | null }>> = Object.freeze({
  definitions: { main: "properties.json", geometry: true, content: null },
  materials: { main: "material.json", geometry: false, content: null },
  textures: { main: "texture.json", geometry: false, content: "image" },
  audio: { main: "audio.json", geometry: false, content: "audio" },
  texts: { main: "text.json", geometry: false, content: "text" },
  layers: { main: "layer.json", geometry: false, content: null },
  imports: { main: "import.json", geometry: false, content: null },
  origins: { main: "origin.json", geometry: false, content: null },
});

/** 第三刀（edited 2026-11-20 by Claude Opus 5.5，第三节）：检查的统一入口。进门和落定都只调 checkRules；哪一档由入口定。 */
/** 规矩看到的工件，只读。 */
export interface RuleView {
  asset(guid: Guid): Asset | undefined;
  readonly parts: PartsView;
  /** 依赖图；一步开着时也是准的。 */
  readonly refs: RefsView;
}
export interface RuleScope {
  /** 要从头查的：打开文件时是全部；落定时是这一步新来的整样东西（devChecks 开着时加上这一步碰过的）。 */
  readonly fresh: Iterable<Guid>;
  /** 落定时：这一步的变动清单。打开文件时没有这一步，给 null。 */
  readonly edited: Changes | null;
}
export interface RuleProblem {
  readonly rule: string; readonly guid: Guid; readonly detail: string;
  /** one = 丢掉这一个 asset 就好了；many = 说不清是谁的错。 */
  readonly reach: "one" | "many";
}
export interface Rule {
  readonly name: string;
  /** 每步都查 / 只在边境查。 */
  readonly level: "edit" | "border";
  check(view: RuleView, scope: RuleScope): RuleProblem[];
}

/** 标着 border 的只拿到 fresh（edited 给 null），fresh 是空的就不叫它；edit 的拿到整个 scope。 */
export function checkRules(rules: readonly Rule[], view: RuleView, scope: RuleScope): RuleProblem[] {
  const fresh = [...scope.fresh];
  const out: RuleProblem[] = [];
  for (const r of rules) {
    if (r.level === "border") { if (fresh.length) out.push(...r.check(view, { fresh, edited: null })); continue; }
    out.push(...r.check(view, { fresh, edited: scope.edited }));
  }
  return out;
}

/** 这一次要看的 asset：fresh，加上这一步加进来的、改了的。 */
export function scoped(scope: RuleScope): Set<Guid> {
  const s = new Set<Guid>(scope.fresh);
  if (scope.edited) { for (const g of scope.edited.added) s.add(g); for (const g of scope.edited.changed.keys()) s.add(g); }
  return s;
}

/** 几何自己的一致：说明里写着 index_of 的列，每一格指着那种图元里活着的一行。 */
export function geometryProblems(g: Geometry): string[] {
  const out: string[] = [];
  const kinds = new Set(g.kinds());
  for (const k of kinds) for (const c of g.columns(k)) {
    const to = c.note && typeof c.note === "object" && !Array.isArray(c.note) ? (c.note as { [k: string]: Json }).index_of : undefined;
    if (to === undefined) continue;
    if (typeof to !== "string" || !kinds.has(to)) { out.push(`${k}.${c.name} points into ${String(to)}, which this geometry does not have`); continue; }
    const xs = g.column(k, c.name), has = g.has(k, c.name), n = g.rows(to), w = c.width;
    for (let r = 0; r < g.rows(k); r++) {
      if (!g.alive(k, r) || (has && has[r] !== 1)) continue;
      let bad = -1;
      for (let j = 0; j < w; j++) { const v = xs[r * w + j]; if (!Number.isInteger(v) || v < 0 || v >= n || !g.alive(to, v)) { bad = v; break; } }
      if (bad !== -1) { out.push(`${k}.${c.name} row ${r} points at ${to} ${bad}, which does not exist`); break; }
    }
  }
  return out;
}

/** 几何里号指着存在的行：落定时只查这一步几何动过的（和新来的）。 */
const geometry: Rule = {
  name: "geometry", level: "edit",
  check(view, scope) {
    const gs = new Set<Guid>(scope.fresh);
    if (scope.edited) { for (const g of scope.edited.added) gs.add(g); for (const [g, c] of scope.edited.changed) if (c.geometry) gs.add(g); }
    const out: RuleProblem[] = [];
    for (const g of gs) { const a = view.asset(g); if (a?.geometry) for (const d of geometryProblems(a.geometry)) out.push({ rule: "geometry", guid: g, detail: d, reach: "one" }); }
    return out;
  },
};

/** replica 不许写：imports 里已经在的不在这里改（只看 edited）。带进来、整个删掉不归这条管。 */
const replicaReadOnly: Rule = {
  name: "replica-read-only", level: "edit",
  check(view, { edited }) {
    const out: RuleProblem[] = [];
    if (edited) for (const g of edited.changed.keys()) if (view.asset(g)?.type === "imports") out.push({ rule: "replica-read-only", guid: g, detail: `${g} is a replica; make it your own before changing it`, reach: "one" });
    return out;
  },
};

/** 哪种类型能带哪种内容：几何只给定义；一段字节或者一份嵌着的工件只给贴图、音频、文本，而且至多一样。 */
const typeContent: Rule = {
  name: "type-content", level: "edit",
  check(view, scope) {
    const out: RuleProblem[] = [];
    for (const g of scoped(scope)) {
      const a = view.asset(g); if (!a) continue;
      const t = TYPES[a.type];
      if (a.geometry && !t.geometry) out.push({ rule: "type-content", guid: g, detail: `${a.type} cannot carry geometry`, reach: "one" });
      if ((a.blob || a.embedded) && !t.content) out.push({ rule: "type-content", guid: g, detail: `${a.type} cannot carry a blob or an embedded workpiece`, reach: "one" });
      if (a.blob && a.embedded) out.push({ rule: "type-content", guid: g, detail: `${g} carries both a blob and an embedded workpiece`, reach: "one" });
    }
    return out;
  },
};

/** 一个 asset 不许直接或者绕着圈摆自己（只看 place）。落定：只从这一步新加的「摆」出发（新的圈一定带一条新加的边）；打开：整张图走一遍。 */
const noPlaceLoop: Rule = {
  name: "place-loop", level: "edit",
  check(view, scope) {
    const out: RuleProblem[] = [];
    const places = (g: Guid): Guid[] => view.refs.from(g).filter((e) => e.kind === "place").map((e) => e.to);
    const bad = (g: Guid) => out.push({ rule: "place-loop", guid: g, detail: `${g} places itself, directly or around a loop`, reach: "many" });
    if (scope.edited) {
      // 第三刀之二第二节第 4 条：只看 place、delta 大于零、而且是新出现的（现在的次数 = delta，这一步之前一次都没有）；按出发点分
      const fresh = new Map<Guid, Guid[]>();
      for (const e of scope.edited.refs) {
        if (e.kind !== "place" || e.delta <= 0) continue;
        let l = fresh.get(e.from); if (!l) fresh.set(e.from, (l = []));
        l.push(e.to);
      }
      for (const [from, tos] of fresh) {
        const now = new Map<Guid, number>();
        for (const x of view.refs.from(from)) if (x.kind === "place") now.set(x.to, x.count);
        const delta = new Map<Guid, number>();
        for (const e of scope.edited.refs) if (e.from === from && e.kind === "place" && e.delta > 0) delta.set(e.to, e.delta);
        // 一个出发点的全部新边一起走一遍，共用走过的；走得回出发点 = 圈，只报一次
        const todo = tos.filter((t) => now.get(t) === delta.get(t)), seen = new Set<Guid>();
        while (todo.length) {
          const x = todo.pop()!;
          if (x === from) { bad(from); break; }
          if (seen.has(x)) continue;
          seen.add(x); todo.push(...places(x));
        }
      }
      return out;
    }
    // 整张图走一遍：白 → 灰（在走的这条路上）→ 黑（走完了）；碰到灰的 = 圈
    const color = new Map<Guid, 1 | 2>();
    for (const root of scope.fresh) {
      if (color.has(root)) continue;
      const stack: [Guid, Guid[], number][] = [[root, places(root), 0]];
      color.set(root, 1);
      while (stack.length) {
        const top = stack[stack.length - 1];
        if (top[2] >= top[1].length) { color.set(top[0], 2); stack.pop(); continue; }
        const x = top[1][top[2]++];
        const c = color.get(x);
        if (c === 1) { bad(x); continue; }
        if (c === 2) continue;
        color.set(x, 1); stack.push([x, places(x), 0]);
      }
    }
    return out;
  },
};

/** 一张部件列表里 GUID 不重（只在边境查；动作那一下本来就当场拒）。 */
const partGuidUnique: Rule = {
  name: "part-guid-unique", level: "border",
  check(view, { fresh }) {
    const out: RuleProblem[] = [];
    for (const g of fresh) {
      const seen = new Set<Guid>(), rows = view.parts.rowsOf(g);
      for (let i = 0; i < rows.length; i++) { const p = view.parts.guid(rows[i]); if (seen.has(p)) out.push({ rule: "part-guid-unique", guid: g, detail: `parts has the part ${p} twice`, reach: "many" }); seen.add(p); }
    }
    return out;
  },
};

/** 这一层自带的规矩，按这个顺序查；上层递进来的（WorkpieceOptions.rules）跟在后面一起查。 */
export const RULES: readonly Rule[] = Object.freeze([noPlaceLoop, replicaReadOnly, typeContent, geometry, partGuidUnique]);
