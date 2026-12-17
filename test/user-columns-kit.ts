// test/user-columns-kit.ts —— 公共的随机乱走里的「用户挂的列」（文件协议收尾工单第 1 刀，2026-12-04）。不叫 .test.ts。
// created 2026-12-04 by Claude Fable 5.2。
// user 12-04：「你有不认识的列的时候，一定是必须得通过的」。改几何的每一种操作碰到用户挂的列，值照这一列的继承规则走，表不坏。
// 做法：乱走里的 mesh 在点、边、面、角四张表上各带五列用户挂的列——
//   没写继承规则的（小数一列、布尔一列；进门时照默认的继承规则表补）、不认识的种类的（照 f64 存、一行两个数的一列；照 i32 存的一列）、声明里带着不认识的键的（一列）。
// 对照是算出来的：同一组种子再走一遍「孪生」的——同名的列，种类换成认识的普通种类、继承规则明写、不带任何带着的东西；
//   走完两边的每一张表逐格一样（userLook）。孪生那一边的继承规则是照默认的继承规则表的定义手写的，不问程序里那张表。
import { handOf } from "./step-hand.ts";
import { defineChecked, type CheckedSpec } from "./checked-command-kit.ts";
import type { Call } from "../src/document-model/undo/index.ts";
import type { ColumnSpec } from "../src/document-model/undo/index.ts";
import type { AssetWriter, Guid } from "../src/document-model/asset-workpiece/index.ts";
import type { CommandRegistry } from "../src/document-model/command-registry/index.ts";
import type { Document, Registration } from "../src/document-model/document/index.ts";
import type { WalkAction } from "./document-walk-kit.ts";
import { newMeshInto } from "./mesh-def-kit.ts";

export const USER_DOMAINS = ["point", "edge", "face", "corner"] as const;
type Inherit = NonNullable<ColumnSpec["inheritance"]>;
interface UserColumn { readonly name: string; readonly given: (domain: string) => ColumnSpec; readonly twin: (domain: string) => ColumnSpec; readonly value: (rnd: () => number) => number }
/** 默认的继承规则表照定义手写：并成一行，布尔 = 有一个就算、别的 = 取第一个；凭空挨着长出来，面上、角上跟旁边（不认识的种类除外）、别的填默认值；值不一样说一声；夹在几个之间，存小数的按各占多少混、别的取占得最多的。 */
const byDefault = (domain: string, kind: "bool" | "number" | "unknown"): Inherit => ({ merge: kind === "bool" ? "any" : "first", grown: (domain === "face" || domain === "corner") && kind !== "unknown" ? "neighbour" : "default_value", differ: "say", interpolation: kind === "number" ? "linear" : "nearest" });
const keysInherit = (domain: string): Inherit => ({ merge: "same", grown: domain === "corner" ? "neighbour" : "default_value", differ: "quiet", interpolation: "nearest" });
const quarter = (rnd: () => number) => Math.floor(rnd() * 9) / 4, small = (rnd: () => number) => Math.floor(rnd() * 4);
const COLUMNS: readonly UserColumn[] = [
  { name: "u_plain", given: () => ({ name: "u_plain", type: "generic_float" }), twin: (d) => ({ name: "u_plain", type: "generic_float", inheritance: byDefault(d, "number") }), value: quarter },
  { name: "u_flag", given: () => ({ name: "u_flag", type: "bool" }), twin: (d) => ({ name: "u_flag", type: "bool", inheritance: byDefault(d, "bool") }), value: (r) => (r() < 0.5 ? 1 : 0) },
  { name: "u_vec", given: () => ({ name: "u_vec", type: "unknown", store: "f64", tuple_size: 2, unknown_fields: { type: "vec2ish" } }), twin: (d) => ({ name: "u_vec", type: "generic_float", tuple_size: 2, inheritance: byDefault(d, "unknown") }), value: quarter },
  { name: "u_tag", given: () => ({ name: "u_tag", type: "unknown", store: "i32", unknown_fields: { type: "tag", plugin: "somebody" } }), twin: (d) => ({ name: "u_tag", type: "generic_int", inheritance: byDefault(d, "unknown") }), value: small },
  { name: "u_keys", given: (d) => ({ name: "u_keys", type: "generic_int", inheritance: keysInherit(d), unknown_fields: { plugin_version: "2.1", ui: { widget: "slider" } } }), twin: (d) => ({ name: "u_keys", type: "generic_int", inheritance: keysInherit(d) }), value: small },
];
export const USER_COLUMN_NAMES: readonly string[] = COLUMNS.map((c) => c.name);

/** 给一个已经在的 mesh 挂上这五列（四张表各五列），走产品的命令 document.asset.add_attribute：没写继承规则的由程序照默认的继承规则表补。 */
export function userColumnCalls(guid: string, twin: boolean): Call[] {
  return USER_DOMAINS.flatMap((domain) => COLUMNS.map((c): Call => ({ name: "document.asset.add_attribute", args: { asset: guid, domain, spec: (twin ? c.twin(domain) : c.given(domain)) as never } })));
}
/** 顶替乱走底座的 testkit.newMesh：建 mesh 的定义时就带着这五列。经写的面直接加（不过「进门时补」那一道），所以没写继承规则的在这里明写。 */
export function newMeshWithUserColumns(twin: boolean): Registration {
  return Object.freeze({
    name: "testkit-new-mesh-with-user-columns",
    commands(reg: CommandRegistry<AssetWriter>): void {
      defineChecked(reg, {
        name: "testkit.new_mesh", tier: "high", doc: "Test only: adds a mesh definition that carries user columns on its four tables.",
        params: { guid: { schema: { kind: "guid" }, doc: "the new definition" } },
        run(w, p, a) {
          const g = a.guid as Guid;
          if (!newMeshInto(w, p, g)) return null;
          for (const domain of USER_DOMAINS) for (const c of COLUMNS) {
            const given = c.given(domain), spec = twin ? c.twin(domain) : { ...given, inheritance: given.inheritance ?? c.twin(domain).inheritance };
            w.table(g, domain)!.addColumn(p, spec as never);
          }
          return null;
        },
      });
    },
  }) as Registration;
}

/** 写过几次：表名.列名 → 写了不是 0 的值的次数（查「真走到了」用；走完时那样东西可能已经删了，所以数写的次数，不数走完剩下的）。 */
export const USER_WRITES: Record<string, number> = {};
/** 乱走的动作：挑一个带着用户挂的列的 mesh 的一张有行的表，往五列的几行里各写随机的值（没有手势开着 = 一笔；开着 = 追加进去）。 */
export const USER_VALUES: WalkAction = Object.freeze({ name: "userColumnValues", run: (d: Document, rnd: () => number) => {
  const cands: [string, string][] = [];
  for (const g of [...d.reader.guids()].sort()) for (const domain of USER_DOMAINS) { const t = d.reader.table(g, domain); if (t && t.end > 0 && COLUMNS.every((u) => t.columns().some((c) => c.name === u.name))) cands.push([g, domain]); }
  if (!cands.length) return;
  const [g, domain] = cands[Math.floor(rnd() * cands.length)], t = d.reader.table(g, domain)!;
  const rows: number[] = [];
  for (let i = 0; i < t.end; i++) if (t.alive(i) && rnd() < 0.5) rows.push(i);
  if (!rows.length) return;
  const calls = COLUMNS.map((col): Call => ({ name: "document.asset.set_attribute_values", args: { asset: g, domain, attribute: col.name, indices: rows, values: Array.from({ length: rows.length * (t.columns().find((c) => c.name === col.name)!.tuple_size ?? 1) }, () => col.value(rnd)) } }));
  if (d.gestureOpen) for (const c of calls) handOf(d).appendCommand(c.name, c.args); else d.runGesture(calls);
  for (const c of calls) if ((c.args as { values: number[] }).values.some((v) => v !== 0)) { const k = `${domain}.${(c.args as { attribute: string }).attribute}`; USER_WRITES[k] = (USER_WRITES[k] ?? 0) + 1; }
} });

/** 每样东西每张表的样子，只留两边该一样的：行数、死活、每一列的名字、一行几个数、继承规则、数（列照名字排）。种类、存法、带着的键不在里面（两边本来就不一样）。 */
export function userLook(d: Document): string {
  const out: unknown[] = [];
  for (const g of [...d.reader.guids()].sort()) for (const domain of [...d.reader.domains(g)].sort()) {
    const t = d.reader.table(g, domain)!, alive: number[] = [];
    for (let i = 0; i < t.end; i++) alive.push(t.alive(i) ? 1 : 0);
    out.push([g, domain, t.end, alive.join(""), [...t.columns()].sort((a, b) => (a.name < b.name ? -1 : 1)).map((c) => [c.name, c.tuple_size ?? 1, c.inheritance ?? null, Array.from(t.column(c.name), String).join()])]);
  }
  return JSON.stringify(out);
}
