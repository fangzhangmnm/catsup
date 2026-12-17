// src/backward-compatibility/tree.ts —— 照着客户的声明，把一份内容读进来（open）、写出去（save）；带着的东西和它的单子。
// created 2026-12-03 by Claude Fable 5.2（上岸表第 164 件；文件协议大局图第一组、第二组）。
// rewritten 2026-12-04 by Claude Fable 5.2（上岸表第 171 件；user 12-04 定的）：
//   · 号归客户自己管：号在自己内容里的客户自己读（numberOf）、自己写（join 的 needs）；没有号的概念的客户不判断；
//     成员（没有自己的头）的号由装着它的客户从自己的表里取出来放在 Lease.version 上。房东不看租客的号。
//   · 没读的一格由谁拿着：默认是读这一份的人（Carried）；客户说自己拿着的（keeps）原样交给客户、写的时候客户原样交回。
//   · 「封着」改名：这一格没读 = not-read（【版本不对拒读的东西】）；最外面的客户没读 = cannot-open（整份不开）。
//   · 坏了的和版本不对的分开（user 12-04 让重新想的）：看号。号读不出来、号这个程序不认识 = 不知道的事 = 拒读，原样带着。
//     号读得出来、是这个程序认识的，内容却不是这一版写得出来的样子 = 坏了（damaged）= 知道的事：不带着、不读，交出一张单子（Opened.damaged），
//     怎么办由叫的人定（作品里的问人丢不丢，别的说一句、存的时候换成这一版的）。坏了的不进 Carried，存的时候不放回去。
//
// open：从最外面的客户往里走。每一格先照 judge.ts 判断，再决定读、读并提示一句、走「读旧 major」的代码、拒读。
//   · 不认识的租客、不认识的字段原样带着；拒读的原样带着，一个字节不动。
//   · 离不了的租客拒读 → 这个客户的这一份也拒读 → 一路传到最外面 = 整份不开。
//   · 「读旧 major」要人同意：一次打开里要转的合成一张单子交出去（needs-consent），叫的人问过一次再来。
//   · 号都读不出来（numberOf 抛 Unreadable、没有号的概念的客户读不懂）= 拒读，提示一句。
//   · 号对得上、内容读不懂（part / read 抛 Unreadable）= 坏了：记进 damaged；离不了的租客坏了 = 这个客户也坏了；最外面的客户坏了 = 整份不开。
// save：客户写认识的；带着的原样放回原来的格子，号不动。一格里带着东西、客户又往这一格写 = 带着的留下，客户写的不进文件，记进 skipped
//   （拒读的一个字节不动）。
// 带着的东西（Carried）跟着这一份开着的内容走：open 交出来，save 时原样递回来。
// edited 2026-12-04 by Claude Fable 5.2（文件协议收尾工单第 4 刀）：读进来时照改名和退役的表换名字（name-changes.ts）；写出去不用管，客户只写现在的名字。

import type { AnyClient, Client, KeptLease, Lease, NotReadWhy } from "./client.ts";
import { Unreadable, sizeOf } from "./client.ts";
import { judge, needsIsWritable } from "./judge.ts";
import { NAME_CHANGES, tenantNames, type NameChange, type NameChanges } from "./name-changes.ts";
import { OLD_MAJOR_READERS, type OldMajorReader } from "./old-major-readers.ts";
import { formatVersion, type Version } from "./version.ts";

// ── 带着的东西 ──────────────────────────────────────────────────────────────

/** 带着的一样为什么没读：没读的一格（NotReadWhy），或者不认识的字段。 */
export type CarriedWhy = NotReadWhy | "unknown-field";

export interface CarriedLease extends Lease {
  readonly why: NotReadWhy;
  readonly bytes: number;
}

export interface CarriedField {
  readonly name: string;
  readonly value: unknown;
  readonly bytes: number;
}

/** 一个客户的一份内容里带着没读的东西。 */
export interface Carried {
  /** 不认识的字段。 */
  readonly fields: readonly CarriedField[];
  /** 整格带着的租客：拒读的、不认识的（客户自己拿着的不在这里）。 */
  readonly leases: readonly CarriedLease[];
  /** 读了的租客里面带着的：占哪里 → 它带着的。 */
  readonly tenants: ReadonlyMap<string, Carried>;
}

export const NOTHING_CARRIED: Carried = { fields: [], leases: [], tenants: new Map() };

const carriesNothing = (c: Carried) => c.fields.length === 0 && c.leases.length === 0 && c.tenants.size === 0;

/** 单子上的一行：是什么、多大。 */
export interface CarriedEntry {
  /** 在哪：从最外面的客户一路进来经过的每一格的名字；最后一段之前是它的房东。 */
  readonly where: readonly string[];
  readonly kind: "tenant" | "field";
  /** 这一格 / 这个字段的名字。 */
  readonly name: string;
  /** 是谁（字段 = null）。 */
  readonly who: string | null;
  /** 文件里写的号（字段、不认识的租客、读不出号的 = null）。 */
  readonly version: Version | null;
  readonly why: CarriedWhy;
  readonly bytes: number;
}

/** 带着的东西的单子：拒读的客户、不认识的客户、不认识的字段，一样一行。 */
export function listCarried(carried: Carried, where: readonly string[] = []): CarriedEntry[] {
  const out: CarriedEntry[] = [];
  for (const f of carried.fields) out.push({ where, kind: "field", name: f.name, who: null, version: null, why: "unknown-field", bytes: f.bytes });
  for (const l of carried.leases) out.push({ where, kind: "tenant", name: l.place, who: l.who, version: l.version ?? null, why: l.why, bytes: l.bytes });
  for (const [place, sub] of carried.tenants) out.push(...listCarried(sub, [...where, place]));
  return out;
}

/** 单子上的一行指的是哪一样：在哪、是字段还是一格、叫什么。 */
export type CarriedPick = Pick<CarriedEntry, "where" | "kind" | "name">;

/** 从带着的东西里拿掉几样（人点了清理的；文件协议收尾工单第 5 刀，2026-12-04）：交回新的一份，原来那一份不动。
 *  单子上没有的 = 不管。拿掉之后存的时候不再写回：那一格 / 那个字段从文件里没了（那一格这一版会写的话，这一版写的进文件）。 */
export function withoutCarried(carried: Carried, picks: readonly CarriedPick[]): Carried {
  if (picks.length === 0) return carried;
  const here = picks.filter((p) => p.where.length === 0), deeper = new Map<string, CarriedPick[]>();
  for (const p of picks) if (p.where.length > 0) { const l = deeper.get(p.where[0]) ?? []; l.push({ ...p, where: p.where.slice(1) }); deeper.set(p.where[0], l); }
  const gone = (kind: CarriedPick["kind"], name: string): boolean => here.some((p) => p.kind === kind && p.name === name);
  const tenants = new Map<string, Carried>();
  for (const [place, sub] of carried.tenants) { const s = withoutCarried(sub, deeper.get(place) ?? []); if (!carriesNothing(s)) tenants.set(place, s); }
  return { fields: carried.fields.filter((f) => !gone("field", f.name)), leases: carried.leases.filter((l) => !gone("tenant", l.place)), tenants };
}

// ── 读进来 ──────────────────────────────────────────────────────────────────

/** 要对人说一句的事。说什么话不在这里定。 */
export interface Notice {
  /** 在哪：从最外面的客户一路进来经过的每一格的名字（最外面的客户自己 = 空）。 */
  readonly where: readonly string[];
  readonly who: string;
  /** newer-minor = 读了看得懂的；别的 = 没读的原因。 */
  readonly kind: "newer-minor" | Exclude<NotReadWhy, "needs-not-read-tenant" | "unknown-tenant">;
  /** 文件里写的号。 */
  readonly file: Version | null;
  /** 程序里这个客户现在的号（没有号的概念的客户 = null）。 */
  readonly program: Version | null;
  /** unreadable-content：哪里读不懂（英文）。 */
  readonly detail?: string;
}

/** 一处「读旧 major」的转换。 */
export interface Conversion {
  readonly where: readonly string[];
  readonly who: string;
  readonly from: Version;
  readonly to: Version;
  /** 给人看的说明：登记这条转换的那一方写的（OldMajorReader.said）。 */
  readonly said: string;
}

export interface OpenOptions {
  /**
   * 「读旧 major」的转换：ask（默认）= 有要转的就不读，交出单子（needs-consent）；
   * allowed = 人同意了，转；declined = 人没同意，要转的那几格拒读、原样带着。
   */
  readonly conversions?: "ask" | "allowed" | "declined";
  /** 「读旧 major」的代码。默认 = 登记处 old-major-readers.ts 里的。 */
  readonly readers?: readonly OldMajorReader[];
  /** 改名和退役的表。默认 = name-changes.ts 里的。 */
  readonly names?: NameChanges;
}

export type Opened<Value> =
  | {
    readonly kind: "opened";
    readonly value: Value;
    /** 带着的东西：save 时原样递回来。 */
    readonly carried: Carried;
    readonly notices: readonly Notice[];
    /** 这一次做了的转换。 */
    readonly converted: readonly Conversion[];
    /** 坏了的每一格（没读、没带着）。 */
    readonly damaged: readonly Damaged[];
  }
  /** 有要转的，等人同意：一次打开合成这一张单子。 */
  | { readonly kind: "needs-consent"; readonly conversions: readonly Conversion[] }
  /** 整份不开。cause = 起头的那一格（是谁、在哪、为什么）。damaged = 最外面的客户坏了（号对得上、内容读不懂），不是版本不对。 */
  | { readonly kind: "cannot-open"; readonly cause: Notice; readonly damaged: boolean };

/** 坏了的一格：号这个程序认识，内容却不是这一版写得出来的样子。不带着；怎么办由叫的人定。 */
export interface Damaged {
  /** 在哪：从最外面的客户一路进来经过的每一格的名字，最后一段是它自己占的那一格。 */
  readonly where: readonly string[];
  readonly who: string;
  /** 哪里读不懂（英文）。 */
  readonly detail: string;
}

type NoticeWhy = Exclude<NotReadWhy, "needs-not-read-tenant" | "unknown-tenant">;
type Inner =
  | { readonly kind: "read"; readonly value: unknown; readonly carried: Carried; readonly notices: Notice[]; readonly converted: Conversion[]; readonly pending: Conversion[]; readonly damaged: Damaged[] }
  /** 号对得上、内容读不懂。 */
  | { readonly kind: "damaged"; readonly detail: string; readonly pending: Conversion[] }
  /** provisional = 只因为等人同意才没读。 */
  | { readonly kind: "not-read"; readonly why: NotReadWhy; readonly detail?: string; readonly notices: Notice[]; readonly pending: Conversion[]; readonly provisional: boolean };

interface Ctx {
  readonly conversions: "ask" | "allowed" | "declined";
  readonly readers: readonly OldMajorReader[];
  readonly names: NameChanges;
}

// ── 换名字（改名和退役的表里 field 的行）──────────────────────────────────────
// 一个主人的内容拆开（part）之后、交给它（read）之前做。路上的成员用它自己的 part / join 拆开、装回去，所以这里不认识任何一种内容的样子。

type Open = { fields: Record<string, unknown>; leases: Lease[] };
/** 走到一条路说的那个成员里面：一层一层拆开。走不到（没有这个成员、它不是成员、号不对、拆不开）= null。 */
function descend(client: AnyClient, top: Open, members: readonly string[], names: NameChanges): { client: AnyClient; parts: Open; at: number }[] | null {
  const frames = [{ client, parts: top, at: -1 }];
  for (const who of members) {
    const cur = frames[frames.length - 1];
    const tenant = cur.client.tenants.find((t) => t.who === who), at = cur.parts.leases.findIndex((l) => l.who === who);
    if (tenant === undefined || at < 0 || tenant.numberFrom !== "landlord" || tenant.version === null) return null;
    const lease = cur.parts.leases[at];
    if (lease.version == null) return null;
    // 版本不对拒读的东西不换；要走「读旧 major」的也不换（转完再说是那段代码的事）
    const j = judge(lease.version, tenant.version, { essential: false, oldMajorsReadDirectly: tenant.oldMajorsReadDirectly, oldMajorsWithReader: [] });
    if (j.kind !== "read" && j.kind !== "read-with-notice") return null;
    let p: ReturnType<AnyClient["part"]>;
    try { p = tenant.part(lease.raw, tenantNames(names[tenant.who] ?? [])); }
    catch (e) { if (e instanceof Unreadable) return null; throw e; }
    frames.push({ client: tenant, parts: { fields: { ...p.fields }, leases: p.leases.slice() }, at });
  }
  return frames;
}
/** 里面改完了，一层一层装回去。 */
function ascend(frames: { client: AnyClient; parts: Open; at: number }[]): void {
  for (let k = frames.length - 1; k > 0; k--) {
    const f = frames[k], up = frames[k - 1].parts, l = up.leases[f.at];
    up.leases[f.at] = { ...l, raw: f.client.join(f.parts, l.version ?? null) };
  }
}
function moveFields(client: AnyClient, parts: ReturnType<AnyClient["part"]>, changes: readonly NameChange[], names: NameChanges): ReturnType<AnyClient["part"]> {
  const rows = changes.filter((c) => c.kind === "field");
  if (rows.length === 0) return parts;
  const top: Open = { fields: { ...parts.fields }, leases: parts.leases.slice() };
  for (const row of rows) {
    if (row.from.length === 0 || row.to.length === 0) throw new Error(`backward-compatibility: name change of "${client.who}": a field path is empty`);
    const name = row.from[row.from.length - 1], next = row.to[row.to.length - 1];
    // 先看两头：老名字在、新名字不在，才搬
    const to = descend(client, top, row.to.slice(0, -1), names);
    if (to === null || Object.hasOwn(to[to.length - 1].parts.fields, next)) continue;
    const from = descend(client, top, row.from.slice(0, -1), names);
    if (from === null || !Object.hasOwn(from[from.length - 1].parts.fields, name)) continue;
    const value = from[from.length - 1].parts.fields[name];
    delete from[from.length - 1].parts.fields[name];
    ascend(from);
    const again = descend(client, top, row.to.slice(0, -1), names)!;   // 拿走之后再走一遍：两头可能在同一个成员里
    again[again.length - 1].parts.fields[next] = value;
    ascend(again);
  }
  return top;
}

function openOne(client: AnyClient, lease: Lease, where: readonly string[], essential: boolean, ctx: Ctx): Inner {
  let file: Version | null = null;
  const notRead = (why: NoticeWhy, detail?: string): Inner =>
    ({ kind: "not-read", why, ...(detail !== undefined ? { detail } : {}), notices: [{ where, who: client.who, kind: why, file, program: client.version, ...(detail !== undefined ? { detail } : {}) }], pending: [], provisional: false });

  const readers = ctx.readers.filter((r) => r.who === client.who);
  const traits = { essential, oldMajorsReadDirectly: client.oldMajorsReadDirectly, oldMajorsWithReader: readers.map((r) => r.fromMajor) };
  const notices: Notice[] = [], converted: Conversion[] = [], pending: Conversion[] = [], damaged: Damaged[] = [];
  let raw = lease.raw;
  /** 内容读不懂：有号、号对得上的客户 = 坏了；没有号的概念的客户 = 不知道是什么 = 拒读。 */
  const unreadable = (detail: string): Inner => (client.version === null ? notRead("unreadable-content", detail) : { kind: "damaged", detail, pending: [] });

  // 号：没有号的概念的客户不判断；成员的号在装着它的客户的表里（Lease.version）；别的客户自己从自己的内容里读
  if (client.version !== null) {
    if (client.numberFrom === "landlord") file = lease.version ?? null;
    else {
      try { file = client.numberOf(raw, tenantNames(ctx.names[client.who] ?? [])); }
      catch (e) { if (e instanceof Unreadable) return notRead("unreadable-content", e.message); throw e; }
    }
    if (file === null) return notRead("unreadable-version");
    const j = judge(file, client.version, traits);
    if (j.kind === "not-read" || j.kind === "cannot-open") return notRead(j.why);
    if (j.kind === "read-with-notice") notices.push({ where, who: client.who, kind: "newer-minor", file, program: client.version });
    if (j.kind === "read-old-major") {
      const reader = readers.find((r) => r.fromMajor === file!.major)!;
      const conversion: Conversion = { where, who: client.who, from: file, to: client.version, said: reader.said };
      if (ctx.conversions === "ask") return { kind: "not-read", why: "conversion-declined", notices: [], pending: [conversion], provisional: true };
      if (ctx.conversions === "declined") return notRead("conversion-declined");
      let out: ReturnType<OldMajorReader["convert"]>;
      try { out = reader.convert(raw); } catch (e) { if (e instanceof Unreadable) return unreadable(e.message); throw e; }
      const again = judge(out.version, client.version, traits);
      if (again.kind !== "read") throw new Error(`backward-compatibility: old-major reader of "${client.who}" (from major ${reader.fromMajor}) produced ${formatVersion(out.version)}, which the current ${formatVersion(client.version)} cannot read silently`);
      raw = out.raw;
      converted.push(conversion);
    }
  }

  // 改名和退役的表：租客的名字在 part 里面换（客户把读到的名字过一遍 current），字段在 part 之后换。客户看不到老名字。
  const changes = ctx.names[client.who] ?? [];
  let parts: ReturnType<AnyClient["part"]>;
  try { parts = moveFields(client, client.part(raw, tenantNames(changes)), changes, ctx.names); }
  catch (e) { if (e instanceof Unreadable) return unreadable(e.message); throw e; }
  const known: Record<string, unknown> = {}, carriedFields: CarriedField[] = [];
  for (const [name, value] of Object.entries(parts.fields)) {
    if (client.fields.includes(name)) known[name] = value;
    else carriedFields.push({ name, value, bytes: sizeOf(value) });
  }

  const tenants = new Map<string, { who: string; value: unknown }>(), carriedLeases: CarriedLease[] = [], kept: KeptLease[] = [], carriedTenants = new Map<string, Carried>();
  const seen = new Set<string>();
  /** 没读的一格：客户说自己拿着 = 交给客户；不然由读这一份的人带着。 */
  const hold = (l: Lease, why: NotReadWhy, detail?: string): void => {
    if (client.keeps(l, why)) kept.push({ ...l, why, ...(detail !== undefined ? { detail } : {}) });
    else carriedLeases.push({ ...l, why, bytes: client.measure(l.raw) });
  };
  let notReadBy: Extract<Inner, { kind: "not-read" }> | null = null, damagedBy: string | null = null;
  for (const l of parts.leases) {
    if (seen.has(l.place)) throw new Error(`backward-compatibility: "${client.who}" handed out the place "${l.place}" twice`);
    seen.add(l.place);
    const tenant = client.tenants.find((t) => t.who === l.who);
    if (tenant === undefined) { hold(l, "unknown-tenant"); continue; }
    const needed = client.cannotDoWithout.includes(l.who);
    const r = openOne(tenant, l, [...where, l.place], essential && needed, ctx);
    pending.push(...r.pending);
    if (r.kind === "read") {
      tenants.set(l.place, { who: l.who, value: r.value });
      if (!carriesNothing(r.carried)) carriedTenants.set(l.place, r.carried);
      notices.push(...r.notices); converted.push(...r.converted); damaged.push(...r.damaged);
      continue;
    }
    if (r.kind === "damaged") {
      // 离不了的坏了：自己也坏了。别的：记一笔，这一格不读、不带着。
      if (needed) damagedBy ??= `${l.place}: ${r.detail}`;
      else damaged.push({ where: [...where, l.place], who: l.who, detail: r.detail });
      continue;
    }
    hold(l, r.why, r.detail);
    notices.push(...r.notices);
    // 离不了的拒读：自己也拒读。几格都没读时，先报不是「等人同意」的那一格。
    if (needed && (notReadBy === null || (notReadBy.provisional && !r.provisional))) notReadBy = r;
  }
  if (damagedBy !== null) return { kind: "damaged", detail: damagedBy, pending: [] };
  if (notReadBy !== null) {
    return notReadBy.provisional
      ? { kind: "not-read", why: "needs-not-read-tenant", notices: [], pending, provisional: true }
      : { kind: "not-read", why: "needs-not-read-tenant", notices: notReadBy.notices, pending: [], provisional: false };
  }

  let value: unknown;
  try { value = client.read({ fields: known, tenants, carried: carriedLeases.map((l) => ({ place: l.place, who: l.who })), kept }); }
  catch (e) { if (e instanceof Unreadable) return unreadable(e.message); throw e; }
  return { kind: "read", value, carried: { fields: carriedFields, leases: carriedLeases, tenants: carriedTenants }, notices, converted, pending, damaged };
}

/**
 * 读进来。root = 最外面的客户；outermost.raw = 它的地方。最外面的客户没有房东：它的号归它自己读（numberFrom = "own"）；
 * 它要是一个成员（号在房东的表里），由叫的人当房东，把号放在 outermost.version 上。
 */
export function open<Raw, Value>(root: Client<Raw, Value>, outermost: { readonly raw: Raw; readonly version?: Version | null }, options: OpenOptions = {}): Opened<Value> {
  const ctx: Ctx = { conversions: options.conversions ?? "ask", readers: options.readers ?? OLD_MAJOR_READERS, names: options.names ?? NAME_CHANGES };
  const r = openOne(root, { place: "", who: root.who, version: outermost.version, raw: outermost.raw }, [], true, ctx);
  if (r.kind === "damaged") return { kind: "cannot-open", damaged: true, cause: { where: [], who: root.who, kind: "unreadable-content", file: null, program: root.version, detail: r.detail } };
  if (r.kind === "not-read" && !r.provisional) return { kind: "cannot-open", damaged: false, cause: r.notices[0] };
  if (r.pending.length > 0) return { kind: "needs-consent", conversions: r.pending };
  if (r.kind === "not-read") throw new Error("backward-compatibility: not read while waiting for consent, with nothing to consent to");
  return { kind: "opened", value: r.value as Value, carried: r.carried, notices: r.notices, converted: r.converted, damaged: r.damaged };
}

// ── 写出去 ──────────────────────────────────────────────────────────────────

/** 存的时候没写进文件的一格：这一格里带着东西（拒读的、不认识的），客户写的让给带着的。 */
export interface Skipped { readonly where: readonly string[]; readonly place: string; readonly who: string }

function saveOne(client: AnyClient, value: unknown, carried: Carried, where: readonly string[], skipped: Skipped[]): { raw: unknown; needs: Version | null } {
  const at = `"${client.who}"${where.length === 0 ? "" : ` at ${where.join(" / ")}`}`;
  const w = client.write(value);
  if (client.version === null ? w.needs !== null : w.needs === null || !needsIsWritable(w.needs, client.version)) throw new Error(`backward-compatibility: ${at} says its content needs ${w.needs === null ? "no version" : formatVersion(w.needs)}, but its current version is ${client.version === null ? "none" : formatVersion(client.version)}`);
  // 存的时候，认识的字段全部明写：一个不少、一个不多。
  for (const name of client.fields) if (!Object.hasOwn(w.fields, name)) throw new Error(`backward-compatibility: ${at} did not write its field "${name}"`);
  for (const name of Object.keys(w.fields)) if (!client.fields.includes(name)) throw new Error(`backward-compatibility: ${at} wrote the field "${name}" without declaring it`);

  const leases: Lease[] = [], seen = new Set<string>(), held = new Set(carried.leases.map((l) => l.place));
  // 客户自己拿着的没读的格子：原样放回去
  for (const l of w.verbatim ?? []) {
    if (seen.has(l.place) || held.has(l.place)) throw new Error(`backward-compatibility: ${at} handed out the place "${l.place}" twice`);
    seen.add(l.place);
    leases.push(l);
  }
  for (const t of w.tenants) {
    if (seen.has(t.place)) throw new Error(`backward-compatibility: ${at} handed out the place "${t.place}" twice`);
    seen.add(t.place);
    const tenant = client.tenants.find((x) => x.who === t.who);
    if (tenant === undefined) throw new Error(`backward-compatibility: ${at} sublets to "${t.who}" without declaring it as a tenant`);
    // 这一格里带着东西：带着的留下，客户写的不进文件。
    if (held.has(t.place)) { skipped.push({ where, place: t.place, who: t.who }); continue; }
    const sub = saveOne(tenant, t.value, carried.tenants.get(t.place) ?? NOTHING_CARRIED, [...where, t.place], skipped);
    // 成员的号交给装着它的客户写进自己的表；别的租客的号在它自己的内容里，房东不拿
    leases.push(tenant.numberFrom === "landlord" ? { place: t.place, who: t.who, version: sub.needs, raw: sub.raw } : { place: t.place, who: t.who, raw: sub.raw });
  }
  // 带着的原样放回原来的格子，号不动。
  for (const l of carried.leases) leases.push(l.version === undefined ? { place: l.place, who: l.who, raw: l.raw } : { place: l.place, who: l.who, version: l.version, raw: l.raw });
  const fields: Record<string, unknown> = { ...w.fields };
  for (const f of carried.fields) fields[f.name] = f.value;
  return { raw: client.join({ fields, leases }, w.needs), needs: w.needs };
}

/**
 * 写出去。carried = open 交出来的那一份（新建的内容不用给）。
 * 交回最外面的客户的地方（号在自己内容里的客户已经把号写进去了），和它这份内容最低需要的号；skipped = 让给带着的东西、没写进去的每一格。
 */
export function save<Raw, Value>(root: Client<Raw, Value>, value: Value, carried: Carried = NOTHING_CARRIED): { raw: Raw; needs: Version | null; skipped: readonly Skipped[] } {
  const skipped: Skipped[] = [];
  const out = saveOne(root, value, carried, [], skipped);
  return { raw: out.raw as Raw, needs: out.needs, skipped };
}
