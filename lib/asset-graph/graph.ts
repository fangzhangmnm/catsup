// lib/asset-graph/graph.ts —— 一份文件之内的定义图：部件、覆盖、展开、文件内的动作和洗白（定义第三稿第一节第 5、6 条，第三节第 7 条，第四节，例子三）。created 2026-11-19 by Claude Opus 5.5（Catsup小弟，筑基第一刀）
// 这一层认识的 property 名字只有：parts（每一项 guid / of / override）、name、scene。别的 property 不解释，原样带着。
// 存储在 lib/asset-pack（只 import 它的 index）。口岸、跨文件不在这一刀。
import type { AssetStore, AssetType, Json, JsonObject } from "../asset-pack/index.ts";

/** 小表里定义图要的那一格（打开时由 AssetStore 调）。 */
export interface Summary { readonly name: string | null; readonly scene: boolean; readonly children: readonly string[] }
const isObj = (v: unknown): v is JsonObject => !!v && typeof v === "object" && !Array.isArray(v);
const refOf = (v: Json | undefined): string | null => (isObj(v) && typeof v.ref === "string" && Object.keys(v).length === 1 ? v.ref : null);

export function summarize(_type: AssetType, props: JsonObject): Summary {
  const parts = Array.isArray(props.parts) ? props.parts : [];
  const children = parts.map((p) => (isObj(p) ? refOf(p.of) : null)).filter((g): g is string => g !== null);
  return { name: typeof props.name === "string" ? props.name : null, scene: Object.prototype.hasOwnProperty.call(props, "scene"), children };
}

/** 一个部件（parts 里的一项）。index = 在列表里第几项（只给动作用，不是身份）。 */
export interface Part { readonly guid: string; readonly of: string | null; readonly override: JsonObject; readonly index: number }
/** 读一个定义的 parts。形状不对的项不解释、不算部件（problems 里说）。 */
export function partsOf(store: AssetStore, def: string): { readonly parts: readonly Part[]; readonly problems: readonly string[] } {
  const v = store.property(def, "parts");
  const parts: Part[] = [], problems: string[] = [];
  if (v === undefined) return { parts, problems };
  if (!Array.isArray(v)) return { parts, problems: ["parts is not a list: carried as it is"] };
  v.forEach((p, i) => {
    if (!isObj(p) || typeof p.guid !== "string") { problems.push(`parts[${i}] is not a part (no guid): carried as it is`); return; }
    parts.push({ guid: p.guid, of: refOf(p.of), override: isObj(p.override) ? p.override : {}, index: i });
  });
  return { parts, problems };
}

export type ObjectStatus = "ok" | "not-found" | "unreadable" | "wrong-type" | "loops-back" | "duplicate-part";
/** 展开出来的一个物体。path = 从根一路下来的部件 GUID；of = 摆的定义。 */
export interface WorldObject { readonly path: readonly string[]; readonly parent: number; readonly of: string | null; readonly status: ObjectStatus }

/** 从一个定义展开（第三节第 7 条；例子三：走到正在展开的那个定义就停）。用到的定义都会读进来。 */
export async function expand(store: AssetStore, root: string): Promise<{ readonly objects: readonly WorldObject[]; readonly problems: readonly string[] }> {
  const objects: WorldObject[] = [], problems: string[] = [];
  const statusOf = async (g: string | null, stack: readonly string[]): Promise<ObjectStatus> => {
    if (g === null) return "not-found";
    const a = store.asset(g);
    if (!a) return "not-found";
    if (a.bad) return "unreadable";
    if (a.type !== "definitions") return "wrong-type";
    if (stack.includes(g)) return "loops-back";
    const r = await store.load(g);
    return r.ok ? "ok" : "unreadable";
  };
  const walk = async (def: string, path: readonly string[], at: number, stack: readonly string[]): Promise<void> => {
    const { parts, problems: p } = partsOf(store, def);
    problems.push(...p.map((x) => `${def}: ${x}`));
    const count = new Map<string, number>();
    for (const x of parts) count.set(x.guid, (count.get(x.guid) ?? 0) + 1);
    for (const x of parts) {
      if (count.get(x.guid)! > 1) {
        objects.push({ path: [...path, x.guid], parent: at, of: x.of, status: "duplicate-part" });
        problems.push(`${def}: part ${x.guid} appears more than once in parts: quarantined`);
        continue;
      }
      const st = await statusOf(x.of, stack);
      objects.push({ path: [...path, x.guid], parent: at, of: x.of, status: st });
      if (st === "ok") await walk(x.of!, [...path, x.guid], objects.length - 1, [...stack, x.of!]);
    }
  };
  const st = await statusOf(root, []);
  objects.push({ path: [], parent: -1, of: root, status: st });
  if (st === "ok") await walk(root, [], 0, [root]);
  return { objects, problems };
}

/** 一个物体的 property：它的部件盖了用盖的，没盖用定义的（第一节第 6 条；只看这一层直接摆着的那一份）。parts 不许盖。 */
export function objectProperty(store: AssetStore, inDef: string | null, partGuid: string | null, name: string): Json | undefined {
  if (inDef === null || partGuid === null) throw new Error("objectProperty needs the definition the part is in and the part");
  const p = partsOf(store, inDef).parts.find((x) => x.guid === partGuid);
  if (!p) return undefined;
  if (name !== "parts" && Object.prototype.hasOwnProperty.call(p.override, name)) return structuredClone(p.override[name]);
  if (p.of === null || !store.isLoaded(p.of)) return undefined;
  return store.property(p.of, name);
}

/** 落定时拒：同一份文件里定义摆着自己（直接或者绕一圈）。用小表里的孩子算，没读进来的也算得到。 */
export function placesItself(store: AssetStore, touched: ReadonlySet<string>): string | null {
  const kids = (g: string): readonly string[] => ((store.asset(g)?.summary as Summary | undefined)?.children ?? []);
  for (const start of touched) {
    const seen = new Set<string>(), todo = [...kids(start)];
    while (todo.length) {
      const g = todo.pop()!;
      if (g === start) return `definition ${start} would place itself`;
      if (seen.has(g)) continue;
      seen.add(g);
      todo.push(...kids(g));
    }
  }
  return null;
}

export type Done<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly why: string };

/** 第四节那张表的动作。每个都是一步、能撤销；拒了什么都没写。 */
export class FileActions {
  private readonly store: AssetStore;
  constructor(store: AssetStore) { this.store = store; store.addCommitCheck((t) => placesItself(store, t)); }

  private async need(...defs: string[]): Promise<string | null> {
    for (const d of defs) {
      const a = this.store.asset(d);
      if (!a) return `${d} is not found`;
      if (a.type !== "definitions") return `${d} is not a definition`;
      const r = await this.store.load(d);
      if (!r.ok) return `${d} is ${r.why}`;
    }
    return null;
  }

  /** 复制粘贴一个部件：parts 多一项，摆的还是同一个定义，盖的 property 一起抄；部件是新的 GUID，定义不抄。 */
  async copyPart(fromDef: string, partGuid: string, toDef: string): Promise<Done<string>> {
    const why = await this.need(fromDef, toDef); if (why) return { ok: false, why };
    const list = this.store.property(fromDef, "parts");
    const p = partsOf(this.store, fromDef).parts.find((x) => x.guid === partGuid);
    if (!p || !Array.isArray(list)) return { ok: false, why: `part ${partGuid} is not in ${fromDef}` };
    return this.store.edit("copy part", (e) => {
      const g = this.mintPart(toDef);
      const item = { ...(list[p.index] as JsonObject), guid: g };
      const to = this.store.property(toDef, "parts");
      e.insertItem(toDef, "parts", Array.isArray(to) ? to.length : 0, item);
      return g;
    });
  }

  /** 剪切粘贴一个部件：挪到另一个定义的 parts 里，GUID 不换。那边已有同一个 GUID = 拒。 */
  async cutPart(fromDef: string, partGuid: string, toDef: string): Promise<Done<true>> {
    const why = await this.need(fromDef, toDef); if (why) return { ok: false, why };
    const list = this.store.property(fromDef, "parts");
    const p = partsOf(this.store, fromDef).parts.find((x) => x.guid === partGuid);
    if (!p || !Array.isArray(list)) return { ok: false, why: `part ${partGuid} is not in ${fromDef}` };
    if (fromDef !== toDef && partsOf(this.store, toDef).parts.some((x) => x.guid === partGuid)) return { ok: false, why: `${toDef} already has a part ${partGuid}` };
    return this.store.edit("cut part", (e) => {
      const item = list[p.index];
      e.setItem(fromDef, "parts", p.index, undefined);
      const to = this.store.property(toDef, "parts");
      e.insertItem(toDef, "parts", Array.isArray(to) ? to.length : 0, item);
      return true as const;
    });
  }

  /** 洗白（做成唯一）：抄一份它摆的定义（新 GUID，版本从头算，只抄一层），选中的这些部件改指新的；没选中的不动。不记从谁洗来的。 */
  async makeUnique(inDef: string, partGuids: readonly string[]): Promise<Done<string>> {
    const why = await this.need(inDef); if (why) return { ok: false, why };
    const ps = partsOf(this.store, inDef).parts.filter((x) => partGuids.includes(x.guid));
    if (ps.length !== new Set(partGuids).size) return { ok: false, why: "some of the parts are not in this definition" };
    const of = ps[0]?.of;
    if (!of || ps.some((x) => x.of !== of)) return { ok: false, why: "the parts do not all place the same definition" };
    const why2 = await this.need(of); if (why2) return { ok: false, why: why2 };
    const g = await this.store.loadGeometry(of);
    if (!g.ok) return { ok: false, why: `the geometry of ${of} is ${g.why}` };
    return this.store.edit("make unique", (e) => {
      const props: JsonObject = {};
      for (const k of this.store.propertyNames(of)) props[k] = this.store.property(of, k)!;
      const fresh = e.create("definitions", props);
      for (const k of this.store.kinds(of)) for (const c of this.store.columnsOf(of, k)) e.setColumn(fresh, c, this.store.column(of, c)!, this.store.columnMeta(of, c));
      for (const [k, v] of Object.entries(this.store.geometryMeta(of))) if (this.store.column(of, k) === undefined) e.setGeometryMeta(fresh, k, v);
      for (const p of ps) {
        const item = (this.store.property(inDef, "parts") as Json[])[p.index] as JsonObject;
        e.setItem(inDef, "parts", p.index, { ...item, of: { ref: fresh } });
      }
      return fresh;
    });
  }

  /** 部件的 GUID 只要求在它那一张孩子列表里不重（第七之二节）。 */
  private mintPart(def: string): string {
    const taken = new Set(partsOf(this.store, def).parts.map((x) => x.guid));
    for (;;) { const g = this.store.mint(); if (!taken.has(g)) return g; }
  }
}
