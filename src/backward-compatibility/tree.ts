// src/backward-compatibility/tree.ts —— 照着客户的声明，把一份内容读进来（open）、写出去（save）；带着的东西和它的单子。
// created 2026-12-03 by Claude Fable 5.2（上岸表第 164 件；文件协议大局图第一组、第二组）。
//
// open：从最外面的客户往里走。每一格先照 judge.ts 判断，再决定读、读并提示一句、走「读旧 major」的代码、封着带走。
//   · 不认识的租客、不认识的字段原样带着；封着的原样带着，一个字节不动。
//   · 离不了的租客被封着 → 这个客户的这一份也封着 → 一路传到最外面 = 整份不开。
//   · 「读旧 major」要人同意：一次打开里要转的合成一张单子交出去（needs-consent），叫的人问过一次再来。
//   · 一格的内容不是它的客户写出来的样子（part / read 抛 Unreadable）= 封着带走，提示一句（上岸表第 165 件加的）。
// save：客户写认识的；带着的原样放回原来的格子，号不动。一格里带着东西、客户又往这一格写 = 带着的留下，客户写的不进文件，记进 skipped
//   （封着的一个字节不动；上岸表第 165 件改的：原来是当场抛，那样一个封着的模块会让整份存不了）。
// 带着的东西（Carried）跟着这一份开着的内容走：open 交出来，save 时原样递回来。

import type { AnyClient, Client, Lease } from "./client.ts";
import { Unreadable, sizeOf } from "./client.ts";
import { judge, needsIsWritable } from "./judge.ts";
import { OLD_MAJOR_READERS, type OldMajorReader } from "./old-major-readers.ts";
import { formatVersion, type Version } from "./version.ts";

// ── 带着的东西 ──────────────────────────────────────────────────────────────

/** 一格为什么封着。 */
export type SealedWhy =
  /** 文件里的 major 比程序老，没有声明可以直接读，也没有「读旧 major」的代码。 */
  | "older-major"
  /** 文件里的 major 比程序新。 */
  | "newer-major"
  /** 放号的格子里的东西读不成三个数。 */
  | "unreadable-version"
  /** 里面的内容不是这个客户写出来的样子。 */
  | "unreadable-content"
  /** 有「读旧 major」的代码，人没同意转。 */
  | "conversion-declined"
  /** 它离不了的一个租客封着。 */
  | "needs-sealed-tenant";

export type CarriedWhy = SealedWhy | "unknown-tenant" | "unknown-field";

export interface CarriedLease extends Lease {
  readonly why: Exclude<CarriedWhy, "unknown-field">;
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
  /** 整格带着的租客：封着的、不认识的。 */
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
  /** 文件里写的号（字段、读不出号的 = null）。 */
  readonly version: Version | null;
  readonly why: CarriedWhy;
  readonly bytes: number;
}

/** 带着的东西的单子：封着的客户、不认识的客户、不认识的字段，一样一行。 */
export function listCarried(carried: Carried, where: readonly string[] = []): CarriedEntry[] {
  const out: CarriedEntry[] = [];
  for (const f of carried.fields) out.push({ where, kind: "field", name: f.name, who: null, version: null, why: "unknown-field", bytes: f.bytes });
  for (const l of carried.leases) out.push({ where, kind: "tenant", name: l.place, who: l.who, version: l.version, why: l.why, bytes: l.bytes });
  for (const [place, sub] of carried.tenants) out.push(...listCarried(sub, [...where, place]));
  return out;
}

// ── 读进来 ──────────────────────────────────────────────────────────────────

/** 要对人说一句的事。说什么话不在这里定。 */
export interface Notice {
  /** 在哪：从最外面的客户一路进来经过的每一格的名字（最外面的客户自己 = 空）。 */
  readonly where: readonly string[];
  readonly who: string;
  /** newer-minor = 读了看得懂的；别的 = 封着带走的原因。 */
  readonly kind: "newer-minor" | Exclude<SealedWhy, "needs-sealed-tenant">;
  /** 文件里写的号。 */
  readonly file: Version | null;
  /** 程序里这个客户现在的号。 */
  readonly program: Version;
  /** unreadable-content：哪里读不懂（英文）。 */
  readonly detail?: string;
}

/** 一处「读旧 major」的转换。 */
export interface Conversion {
  readonly where: readonly string[];
  readonly who: string;
  readonly from: Version;
  readonly to: Version;
}

export interface OpenOptions {
  /**
   * 「读旧 major」的转换：ask（默认）= 有要转的就不读，交出单子（needs-consent）；
   * allowed = 人同意了，转；declined = 人没同意，要转的那几格封着带走。
   */
  readonly conversions?: "ask" | "allowed" | "declined";
  /** 「读旧 major」的代码。默认 = 登记处 old-major-readers.ts 里的。 */
  readonly readers?: readonly OldMajorReader[];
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
  }
  /** 有要转的，等人同意：一次打开合成这一张单子。 */
  | { readonly kind: "needs-consent"; readonly conversions: readonly Conversion[] }
  /** 整份不开。cause = 起头的那一格（是谁、在哪、为什么）。 */
  | { readonly kind: "refused"; readonly cause: Notice };

type Inner =
  | { readonly kind: "read"; readonly value: unknown; readonly carried: Carried; readonly notices: Notice[]; readonly converted: Conversion[]; readonly pending: Conversion[] }
  /** provisional = 只因为等人同意才没读。 */
  | { readonly kind: "sealed"; readonly why: SealedWhy; readonly notices: Notice[]; readonly pending: Conversion[]; readonly provisional: boolean };

interface Ctx {
  readonly conversions: "ask" | "allowed" | "declined";
  readonly readers: readonly OldMajorReader[];
}

function openOne(client: AnyClient, lease: Lease, where: readonly string[], essential: boolean, ctx: Ctx): Inner {
  const sealed = (why: Exclude<SealedWhy, "needs-sealed-tenant">, detail?: string): Inner =>
    ({ kind: "sealed", why, notices: [{ where, who: client.who, kind: why, file: lease.version, program: client.version, ...(detail !== undefined ? { detail } : {}) }], pending: [], provisional: false });

  if (lease.version === null) return sealed("unreadable-version");
  const readers = ctx.readers.filter((r) => r.who === client.who);
  const traits = { essential, oldMajorsReadDirectly: client.oldMajorsReadDirectly, oldMajorsWithReader: readers.map((r) => r.fromMajor) };
  const notices: Notice[] = [], converted: Conversion[] = [], pending: Conversion[] = [];
  let raw = lease.raw;

  const j = judge(lease.version, client.version, traits);
  if (j.kind === "sealed" || j.kind === "refused") return sealed(j.why);
  if (j.kind === "read-with-notice") notices.push({ where, who: client.who, kind: "newer-minor", file: lease.version, program: client.version });
  if (j.kind === "read-old-major") {
    const conversion: Conversion = { where, who: client.who, from: lease.version, to: client.version };
    if (ctx.conversions === "ask") return { kind: "sealed", why: "conversion-declined", notices: [], pending: [conversion], provisional: true };
    if (ctx.conversions === "declined") return sealed("conversion-declined");
    const reader = readers.find((r) => r.fromMajor === lease.version!.major)!;
    const out = reader.convert(raw);
    const again = judge(out.version, client.version, traits);
    if (again.kind !== "read") throw new Error(`backward-compatibility: old-major reader of "${client.who}" (from major ${reader.fromMajor}) produced ${formatVersion(out.version)}, which the current ${formatVersion(client.version)} cannot read silently`);
    raw = out.raw;
    converted.push(conversion);
  }

  let parts: ReturnType<AnyClient["part"]>;
  try { parts = client.part(raw); }
  catch (e) { if (e instanceof Unreadable) return sealed("unreadable-content", e.message); throw e; }
  const known: Record<string, unknown> = {}, carriedFields: CarriedField[] = [];
  for (const [name, value] of Object.entries(parts.fields)) {
    if (client.fields.includes(name)) known[name] = value;
    else carriedFields.push({ name, value, bytes: sizeOf(value) });
  }

  const tenants = new Map<string, { who: string; value: unknown }>(), carriedLeases: CarriedLease[] = [], carriedTenants = new Map<string, Carried>();
  const seen = new Set<string>();
  let sealedBy: Extract<Inner, { kind: "sealed" }> | null = null;
  for (const l of parts.leases) {
    if (seen.has(l.place)) throw new Error(`backward-compatibility: "${client.who}" handed out the place "${l.place}" twice`);
    seen.add(l.place);
    const tenant = client.tenants.find((t) => t.who === l.who);
    if (tenant === undefined) { carriedLeases.push({ ...l, why: "unknown-tenant", bytes: client.measure(l.raw) }); continue; }
    const needed = client.cannotDoWithout.includes(l.who);
    const r = openOne(tenant, l, [...where, l.place], essential && needed, ctx);
    pending.push(...r.pending);
    if (r.kind === "read") {
      tenants.set(l.place, { who: l.who, value: r.value });
      if (!carriesNothing(r.carried)) carriedTenants.set(l.place, r.carried);
      notices.push(...r.notices); converted.push(...r.converted);
      continue;
    }
    carriedLeases.push({ ...l, why: r.why, bytes: client.measure(l.raw) });
    notices.push(...r.notices);
    // 离不了的被封着：自己也封着。几格都封着时，先报不是「等人同意」的那一格。
    if (needed && (sealedBy === null || (sealedBy.provisional && !r.provisional))) sealedBy = r;
  }
  if (sealedBy !== null) {
    return sealedBy.provisional
      ? { kind: "sealed", why: "needs-sealed-tenant", notices: [], pending, provisional: true }
      : { kind: "sealed", why: "needs-sealed-tenant", notices: sealedBy.notices, pending: [], provisional: false };
  }

  let value: unknown;
  try { value = client.read({ fields: known, tenants, carried: carriedLeases.map((l) => ({ place: l.place, who: l.who })) }); }
  catch (e) { if (e instanceof Unreadable) return sealed("unreadable-content", e.message); throw e; }
  return { kind: "read", value, carried: { fields: carriedFields, leases: carriedLeases, tenants: carriedTenants }, notices, converted, pending };
}

/**
 * 读进来。root = 最外面的客户；outermost = 它的地方和文件里写着的它的号（最外面的客户没有房东，号由叫的人从文件里取）。
 */
export function open<Raw, Value>(root: Client<Raw, Value>, outermost: { readonly version: Version | null; readonly raw: Raw }, options: OpenOptions = {}): Opened<Value> {
  const ctx: Ctx = { conversions: options.conversions ?? "ask", readers: options.readers ?? OLD_MAJOR_READERS };
  const r = openOne(root, { place: "", who: root.who, version: outermost.version, raw: outermost.raw }, [], true, ctx);
  if (r.kind === "sealed" && !r.provisional) return { kind: "refused", cause: r.notices[0] };
  if (r.pending.length > 0) return { kind: "needs-consent", conversions: r.pending };
  if (r.kind === "sealed") throw new Error("backward-compatibility: sealed while waiting for consent, with nothing to consent to");
  return { kind: "opened", value: r.value as Value, carried: r.carried, notices: r.notices, converted: r.converted };
}

// ── 写出去 ──────────────────────────────────────────────────────────────────

/** 存的时候没写进文件的一格：这一格里带着东西（封着的、不认识的），客户写的让给带着的。 */
export interface Skipped { readonly where: readonly string[]; readonly place: string; readonly who: string }

function saveOne(client: AnyClient, value: unknown, carried: Carried, where: readonly string[], skipped: Skipped[]): { raw: unknown; needs: Version } {
  const at = `"${client.who}"${where.length === 0 ? "" : ` at ${where.join(" / ")}`}`;
  const w = client.write(value);
  if (!needsIsWritable(w.needs, client.version)) throw new Error(`backward-compatibility: ${at} says its content needs ${formatVersion(w.needs)}, but its current version is ${formatVersion(client.version)}`);
  // 存的时候，认识的字段全部明写：一个不少、一个不多。
  for (const name of client.fields) if (!Object.hasOwn(w.fields, name)) throw new Error(`backward-compatibility: ${at} did not write its field "${name}"`);
  for (const name of Object.keys(w.fields)) if (!client.fields.includes(name)) throw new Error(`backward-compatibility: ${at} wrote the field "${name}" without declaring it`);

  const leases: Lease[] = [], seen = new Set<string>(), held = new Set(carried.leases.map((l) => l.place));
  for (const t of w.tenants) {
    if (seen.has(t.place)) throw new Error(`backward-compatibility: ${at} handed out the place "${t.place}" twice`);
    seen.add(t.place);
    const tenant = client.tenants.find((x) => x.who === t.who);
    if (tenant === undefined) throw new Error(`backward-compatibility: ${at} sublets to "${t.who}" without declaring it as a tenant`);
    // 这一格里带着东西：带着的留下，客户写的不进文件。
    if (held.has(t.place)) { skipped.push({ where, place: t.place, who: t.who }); continue; }
    const sub = saveOne(tenant, t.value, carried.tenants.get(t.place) ?? NOTHING_CARRIED, [...where, t.place], skipped);
    leases.push({ place: t.place, who: t.who, version: sub.needs, raw: sub.raw });
  }
  // 带着的原样放回原来的格子，号不动。
  for (const l of carried.leases) leases.push({ place: l.place, who: l.who, version: l.version, raw: l.raw });
  const fields: Record<string, unknown> = { ...w.fields };
  for (const f of carried.fields) fields[f.name] = f.value;
  return { raw: client.join({ fields, leases }), needs: w.needs };
}

/**
 * 写出去。carried = open 交出来的那一份（新建的内容不用给）。
 * 交回最外面的客户的地方，和它这份内容最低需要的号（最外面的客户没有房东，号由叫的人写进文件）；skipped = 让给带着的东西、没写进去的每一格。
 */
export function save<Raw, Value>(root: Client<Raw, Value>, value: Value, carried: Carried = NOTHING_CARRIED): { raw: Raw; needs: Version; skipped: readonly Skipped[] } {
  const skipped: Skipped[] = [];
  const out = saveOne(root, value, carried, [], skipped);
  return { raw: out.raw as Raw, needs: out.needs, skipped };
}
