// src/backward-compatibility/out-the-door.ts —— 出过门的名字：发出去的文件里可能有的名字的登记，和对着登记查的几个函数。
// created 2026-12-04 by Claude Fable 5.2（文件协议收尾工单第 3 刀；文件协议大局图第三组「名字」）。
// 意图：一个出过门的名字不会被悄悄删掉、悄悄拿去装别的意思。靠检查变红，不靠人记得。
//
// 登记（names-out-the-door.json，生成的数据，只增不减）两栏：
//   clients    是谁 → 这个客户声明过的字段、租客和成员的名字。从最外面的客户往下走一遍客户的树数出来的（declaredNames）。
//              同名的客户记在一起（照「是谁」找，和改名和退役的表一样）。用户的列名、没有定义的 property 名不是客户声明的，不在里面。
//   by_major   跟着 major 走的声明：一个名目（叫的人定，比如一种几何类型的真相列）→ major → 那个 major 下面的每一条。
//              同一个 major 里，登记过的条目不许变、不许少；新加的条目只许是「可以没有」的（老文件里没有也读得了）。别的改法 = 升 major。
// 谁往里写：升补丁号的脚本（scripts/names-out-the-door.mts，bump.sh 叫它）每次追加。运行时不读这份登记、不叫这个文件里的函数。
// 守卫（test/name-changes.test.ts）= 下面三个查的函数都交回空：
//   namesWithoutDestination  登记里的每个名字，要么还声明着，要么在改名和退役的表里有去向。
//   namesUsedAgain           表里的老名字、退役的名字没有再被声明（不许装别的意思）。
//   frozenProblems           by_major 那一栏照上面的规矩。
// 这个文件不认识任何一个真的客户：客户的树、名目和条目都是叫的人递进来的。

import type { AnyClient } from "./client.ts";
import type { NameChanges } from "./name-changes.ts";

/** 一棵客户的树声明的名字：是谁 → 字段、租客（都排过序）。 */
export type DeclaredNames = Readonly<Record<string, { readonly fields: readonly string[]; readonly tenants: readonly string[] }>>;

/** 跟着 major 走的一份声明：名目、现在的 major、每一条（optional = 可以没有：老文件里没有也读得了）。 */
export interface FrozenDeclaration { readonly key: string; readonly major: number; readonly items: readonly { readonly text: string; readonly optional: boolean }[] }

/** 登记的样子。 */
export interface NamesOutTheDoor {
  readonly clients: DeclaredNames;
  readonly by_major: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>;
}

const sorted = (xs: Iterable<string>): string[] => [...new Set(xs)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

/** 走一遍客户的树，数出声明的名字。 */
export function declaredNames(root: AnyClient): DeclaredNames {
  const fields = new Map<string, Set<string>>(), tenants = new Map<string, Set<string>>(), seen = new Set<AnyClient>();
  const walk = (c: AnyClient): void => {
    if (seen.has(c)) return;
    seen.add(c);
    if (!fields.has(c.who)) { fields.set(c.who, new Set()); tenants.set(c.who, new Set()); }
    for (const f of c.fields) fields.get(c.who)!.add(f);
    for (const t of c.tenants) { tenants.get(c.who)!.add(t.who); walk(t); }
  };
  walk(root);
  return Object.fromEntries(sorted(fields.keys()).map((who) => [who, { fields: sorted(fields.get(who)!), tenants: sorted(tenants.get(who)!) }]));
}

/** 往登记里追加现在声明的名字。只增不减：登记里有、现在没声明的留着。交回新的登记和这一次加了什么（一样一句）。
 *  by_major：一个名目的这个 major 头一次见 = 整份记下；见过 = 只追加「可以没有」的新条目（别的新条目留给守卫红）。 */
export function recordNames(recorded: NamesOutTheDoor, declared: DeclaredNames, frozen: readonly FrozenDeclaration[]): { readonly next: NamesOutTheDoor; readonly added: readonly string[] } {
  const added: string[] = [], clients: Record<string, { fields: string[]; tenants: string[] }> = {};
  for (const who of sorted([...Object.keys(recorded.clients), ...Object.keys(declared)])) {
    const was = recorded.clients[who], now = declared[who];
    if (was === undefined) added.push(`client ${who}`);
    for (const kind of ["fields", "tenants"] as const) for (const n of now?.[kind] ?? []) if (!(was?.[kind] ?? []).includes(n)) added.push(`${who}: ${kind === "fields" ? "field" : "tenant"} ${n}`);
    clients[who] = { fields: sorted([...(was?.fields ?? []), ...(now?.fields ?? [])]), tenants: sorted([...(was?.tenants ?? []), ...(now?.tenants ?? [])]) };
  }
  const byMajor: Record<string, Record<string, readonly string[]>> = {};
  for (const [key, majors] of Object.entries(recorded.by_major)) byMajor[key] = { ...majors };
  for (const d of frozen) {
    const majors = (byMajor[d.key] ??= {}), was = majors[String(d.major)];
    if (was === undefined) { majors[String(d.major)] = sorted(d.items.map((i) => i.text)); added.push(`${d.key}: major ${d.major}`); continue; }
    const more = d.items.filter((i) => i.optional && !was.includes(i.text)).map((i) => i.text);
    if (more.length) { majors[String(d.major)] = sorted([...was, ...more]); for (const m of more) added.push(`${d.key} (major ${d.major}): ${m}`); }
  }
  return { next: { clients, by_major: Object.fromEntries(sorted(Object.keys(byMajor)).map((k) => [k, byMajor[k]])) }, added };
}

/** 登记里现在没声明、表里又没有去向的名字（一样一句）。空 = 都有着落。 */
export function namesWithoutDestination(recorded: NamesOutTheDoor, declared: DeclaredNames, changes: NameChanges): string[] {
  const bad: string[] = [];
  const isTenantSomewhere = new Set(Object.values(recorded.clients).flatMap((c) => c.tenants));
  for (const [who, was] of Object.entries(recorded.clients)) {
    const now = declared[who], rows = changes[who] ?? [];
    for (const t of was.tenants) {
      if (now?.tenants.includes(t)) continue;
      if (rows.some((r) => (r.kind === "tenant" && r.from === t) || (r.kind === "retired" && r.what === "tenant" && r.name === t))) continue;
      // 这个客户自己整个不在了：它的租客跟着它走，查它在它的房东那里有没有去向就够了
      if (now === undefined && isTenantSomewhere.has(who)) continue;
      bad.push(`${who}: tenant ${t}`);
    }
    if (now === undefined) { if (!isTenantSomewhere.has(who)) bad.push(`client ${who}`); continue; }
    for (const f of was.fields) {
      if (now.fields.includes(f)) continue;
      if (rows.some((r) => (r.kind === "retired" && r.what === "field" && r.name === f) || (r.kind === "field" && r.from.length === 1 && r.from[0] === f))) continue;
      if (Object.values(changes).some((rs) => rs.some((r) => r.kind === "field" && r.from.length >= 2 && r.from[r.from.length - 2] === who && r.from[r.from.length - 1] === f))) continue;
      bad.push(`${who}: field ${f}`);
    }
  }
  return bad;
}

/** 表里的老名字、退役的名字里，现在又被声明了的（一样一句）。空 = 没有名字被拿去装别的意思。 */
export function namesUsedAgain(declared: DeclaredNames, changes: NameChanges): string[] {
  const bad: string[] = [];
  for (const [owner, rows] of Object.entries(changes)) for (const r of rows) {
    if (r.kind === "tenant") { if (declared[owner]?.tenants.includes(r.from)) bad.push(`${owner}: tenant ${r.from} was renamed to ${r.to} and is declared again`); continue; }
    if (r.kind === "retired") { if (declared[owner]?.[r.what === "field" ? "fields" : "tenants"].includes(r.name)) bad.push(`${owner}: ${r.what} ${r.name} is retired and is declared again`); continue; }
    const who = r.from.length === 1 ? owner : r.from[r.from.length - 2], name = r.from[r.from.length - 1];
    if (r.from.join("\u0000") !== r.to.join("\u0000") && declared[who]?.fields.includes(name)) bad.push(`${who}: field ${name} was moved to ${r.to.join(" / ")} and is declared again`);
  }
  return bad;
}

/** 跟着 major 走的声明里不对的地方（一样一句）：登记过的条目变了、少了；新加了不是「可以没有」的条目。major 没登记过的不查。 */
export function frozenProblems(recorded: NamesOutTheDoor, frozen: readonly FrozenDeclaration[]): string[] {
  const bad: string[] = [];
  for (const d of frozen) {
    const was = recorded.by_major[d.key]?.[String(d.major)];
    if (was === undefined) continue;
    const now = d.items.map((i) => i.text);
    for (const w of was) if (!now.includes(w)) bad.push(`${d.key} (major ${d.major}): "${w}" went out the door and is no longer declared the same way`);
    for (const i of d.items) if (!i.optional && !was.includes(i.text)) bad.push(`${d.key} (major ${d.major}): "${i.text}" is new and old files do not have it`);
  }
  return bad;
}
