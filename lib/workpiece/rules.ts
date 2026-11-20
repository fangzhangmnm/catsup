// lib/workpiece/rules.ts —— 落定前查的规矩，收在一处登记（定义第五稿第三节）；打开文件时查一个 asset 就看得出的那几条也用这一份。created 2026-11-19 by Claude Opus 5.5（Catsup小弟，刀一）· edited by Claude Opus 5.5 2026-11-20（刀一之二：规矩只看对上层的只读面；三条）
// 这一刀挂三条：几何；replica 不许写；哪种类型能带哪种内容。知道 parts / scene 的那三条下一刀挂。
// 第二刀（edited 2026-11-20 by Claude Opus 5.5）：挂两条——不许摆自己（问依赖图）、带 scene 的定义没有几何；「一张孩子列表里部件 GUID 不重」在动作那一下已经当场拒，落定时不再查。进门时三条都在 workpiece.ts scan 里（有歧义：不开）。一条规矩 = 名字 + check。不守 = 拒这一步，什么都不写。
import type { Geometry, Guid, Json } from "./types.ts";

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

/** 规矩看到的一行（就是对上层的只读面那几样）。 */
export interface RuleAsset {
  readonly guid: Guid; readonly type: string;
  readonly geometry: Geometry | null;
  readonly blob: { readonly format: string } | null;
  readonly embedded: { readonly format: string } | null;
  property(name: string): Json | undefined;
}
export interface RuleCtx {
  asset(guid: Guid): RuleAsset | undefined;
  /** 这一步改了的（加进来的也在里面）。 */
  readonly touched: ReadonlySet<Guid>;
  readonly added: ReadonlySet<Guid>;
  /** 它沿着 place 走（直接或者绕着圈）走得回它自己。经过找不到的东西走不下去。 */
  placesItself(guid: Guid): boolean;
}
export interface RuleProblem { readonly rule: string; readonly guid: Guid; readonly detail: string }
export interface Rule { readonly name: string; check(ctx: RuleCtx): RuleProblem[] }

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

const geometry: Rule = {
  name: "geometry",
  check({ asset, touched }) {
    const out: RuleProblem[] = [];
    for (const g of touched) { const a = asset(g); if (a?.geometry) for (const d of geometryProblems(a.geometry)) out.push({ rule: "geometry", guid: g, detail: d }); }
    return out;
  },
};

/** replica 不许写：imports 里已经在的不在这里改。带进来、整个删掉不归这条管。 */
const replicaReadOnly: Rule = {
  name: "replica-read-only",
  check({ asset, touched, added }) {
    const out: RuleProblem[] = [];
    for (const g of touched) if (!added.has(g) && asset(g)?.type === "imports") out.push({ rule: "replica-read-only", guid: g, detail: `${g} is a replica; make it your own before changing it` });
    return out;
  },
};

/** 哪种类型能带哪种内容：几何只给定义；一段字节或者一份嵌着的工件只给贴图、音频、文本，而且至多一样。 */
const typeContent: Rule = {
  name: "type-content",
  check({ asset, touched }) {
    const out: RuleProblem[] = [];
    for (const g of touched) {
      const a = asset(g); if (!a) continue;
      const t = TYPES[a.type];
      if (a.geometry && !t.geometry) out.push({ rule: "type-content", guid: g, detail: `${a.type} cannot carry geometry` });
      if ((a.blob || a.embedded) && !t.content) out.push({ rule: "type-content", guid: g, detail: `${a.type} cannot carry a blob or an embedded workpiece` });
      if (a.blob && a.embedded) out.push({ rule: "type-content", guid: g, detail: `${g} carries both a blob and an embedded workpiece` });
    }
    return out;
  },
};

/** 第二刀 5.1：一个 asset 不许直接或者绕着圈摆自己（只看 place）。 */
const noPlaceLoop: Rule = {
  name: "place-loop",
  check({ touched, placesItself }) {
    const out: RuleProblem[] = [];
    for (const g of touched) if (placesItself(g)) out.push({ rule: "place-loop", guid: g, detail: `${g} places itself, directly or around a loop` });
    return out;
  },
};
/** 第二刀 5.1：带 scene 这个 property 的定义没有几何。 */
const sceneNoGeometry: Rule = {
  name: "scene-no-geometry",
  check({ asset, touched }) {
    const out: RuleProblem[] = [];
    for (const g of touched) { const a = asset(g); if (a && a.property("scene") !== undefined && a.geometry) out.push({ rule: "scene-no-geometry", guid: g, detail: `${g} has a scene and geometry` }); }
    return out;
  },
};

/** 登记处：落定前按这个顺序查。 */
export const RULES: readonly Rule[] = Object.freeze([geometry, replicaReadOnly, typeContent, noPlaceLoop, sceneNoGeometry]);
