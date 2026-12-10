// src/backward-compatibility/client.ts —— 客户：文件协议里唯一的概念，一个抽象类。
// created 2026-12-03 by Claude Fable 5.2（上岸表第 164 件；文件协议大局图第一组「客户和转租」）。
//
// 每个客户交四样：占哪块地方 · 现在的号 · 有哪些字段 · 读和写（写的时候交「这份内容最低需要的号」）。
// 客户可以转租：把自己的地方分给下一层客户（租客）。房东对每个租客只做两件事：记下这块地方给了谁 · 把内容原样交给它。
// 没人认的原样带着。租客里面是什么，房东不看；租客的号，房东也不看。
// 号归客户自己管（user 2026-12-04：「版本的维护应该都是租客的责任。房东不帮你捉鬼，也不帮你开门」）：
//   · 有自己的头的客户（numberFrom = "own"）：号写在自己的内容里，自己读（numberOf），自己写（join 收到的 needs）。
//   · 没有号的概念的客户（version = null；一张 png、别人的格式）：不编号，不判断；读不读得了由它自己的 read 说（抛 Unreadable = 拒读）。
//   · 成员（numberFrom = "landlord"）：小到没有自己的头的东西（一样东西上的一个 property、一个配置组）。它的号写在装着它的那个客户的内容里、
//     离它最近的一张表里；装着它的客户只保管这张表（从表里取出来放在 Lease.version 上），不解释。判断照旧照成员自己声明的号。
// 客户声明自己离不了哪几个租客：离不了的拒读，自己也拒读；一路传到最外面的客户 = 整份不开。
// 拒读的、不认识的租客由谁拿着：默认由读这一份的人拿着（tree.ts 的 Carried）；客户可以声明自己拿着哪几格（keeps），
//   那几格在 read 的时候原样交给它、write 的时候它原样交回（Written.verbatim）——「一块地方里带着的东西，由这块地方的主人拿着」。
//
// 子类里没有和历史有关的代码，也没有版本的比较：子类只说自己现在的样子（声明 + 几个动作），
// 号对不对得上、读不读、带不带着，全部由 tree.ts 的 open / save 照 judge.ts 办。

import type { TenantNames } from "./name-changes.ts";
import type { Version } from "./version.ts";

/** 一个租客在房东的地方里占的一格：占哪里 · 是谁 · 号 · 里面的东西（房东不看）。 */
export interface Lease {
  /** 占哪里：在房东的地方里的名字（一个目录、一个 JSON 的键、一行的名字……由房东定）。一个房东里不重复。 */
  readonly place: string;
  /** 是谁：客户的名字。 */
  readonly who: string;
  /** 成员的号（装着它的客户从自己的表里取出来的）= 读这份内容最低需要哪一版；null = 表里没有、读不成三个数。
   *  租客（号在它自己的内容里）不给这一格：由租客自己读。带着的东西单子上的号、原样放回去时也用这一格。 */
  readonly version?: Version | null;
  /** 里面的东西，原样。 */
  readonly raw: unknown;
}

/** 一个客户的地方拆开来：自己的字段（认识的、不认识的都在）+ 转租出去的每一格。 */
export interface Parts {
  readonly fields: Readonly<Record<string, unknown>>;
  readonly leases: readonly Lease[];
}

/** 为什么没读一格：号这个程序不认识（更老的、更新的、读不出来）、内容读不懂、不认识是谁、没同意转换、它离不了的东西没读。 */
export type NotReadWhy = "older-major" | "newer-major" | "unreadable-version" | "unreadable-content" | "conversion-declined" | "needs-not-read-tenant" | "unknown-tenant";
/** 客户自己拿着的一格（keeps）：原样的那一格，加上为什么没读。 */
export interface KeptLease extends Lease { readonly why: NotReadWhy; readonly detail?: string }

/** 读的时候交给客户的：认识的字段、读了的租客的值、带着没读的那几格（只说占哪里、是谁）、客户自己拿着的那几格（原样）。 */
export interface ReadParts {
  /** 只有客户声明过的字段；文件里没写的不在里面（按现在的默认补是客户自己的事）。 */
  readonly fields: Readonly<Record<string, unknown>>;
  /** 读了的租客：占哪里 → 是谁、读出来的值。 */
  readonly tenants: ReadonlyMap<string, { readonly who: string; readonly value: unknown }>;
  /** 带着没读的那几格（拒读的、不认识的；客户自己拿着的不在这里）。 */
  readonly carried: readonly { readonly place: string; readonly who: string }[];
  /** 客户自己拿着的那几格（keeps 说要的）：没读的原样交给它，写的时候它经 Written.verbatim 原样交回。 */
  readonly kept: readonly KeptLease[];
}

/** 写的时候客户交的。 */
export interface Written {
  /** 声明过的字段全部明写，一个不少、一个不多。 */
  readonly fields: Readonly<Record<string, unknown>>;
  /** 转租出去的每一格：占哪里、是谁、交给租客去写的值。 */
  readonly tenants: readonly { readonly place: string; readonly who: string; readonly value: unknown }[];
  /** 客户自己拿着的没读的格子：原样放回去（号、内容一个字节不动）。 */
  readonly verbatim?: readonly Lease[];
  /** 这份内容最低需要的号（不比客户现在的号新，major 一样）。没有号的概念的客户 = null。 */
  readonly needs: Version | null;
}

/**
 * 这一份内容的样子不是这个客户写出来的样子（解不开、少了它一定会写的东西）：numberOf / part / read 抛这个。
 * 怎么办看号（tree.ts）：连号都读不出来（numberOf 抛、没有号的概念的客户）= 不知道是什么 = 拒读，原样带着；
 * 号对得上、内容读不懂（part / read 抛）= 坏了，不带着，交给叫的人定。离不了的客户 = 整份不开。不替人修。
 * （上岸表第 165 件加的，2026-12-03，Claude Fable 5.2。）
 */
export class Unreadable extends Error {
  constructor(reason: string) { super(reason); this.name = "Unreadable"; }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyClient = Client<any, any>;

/**
 * 客户。Raw = 这个客户的地方在房东手里的样子（字节、一个 JSON 值、一批文件……），Value = 读出来给程序用的样子。
 */
export abstract class Client<Raw = unknown, Value = unknown> {
  /** 是谁：客户的名字，文件里「是谁」那一栏写的就是它。 */
  abstract readonly who: string;
  /** 现在的号。null = 没有号的概念（不编号、不判断）。 */
  abstract readonly version: Version | null;
  /** 号写在哪：own = 自己的内容里（自己读、自己写）；landlord = 这是一个成员，号在装着它的客户的表里。 */
  readonly numberFrom: "own" | "landlord" = "own";
  /** 有哪些字段：现在认识的全部名字。文件里别的名字 = 不认识的字段，原样带着。 */
  readonly fields: readonly string[] = [];
  /** 转租给谁：现在认识的租客。文件里别的租客 = 不认识的，原样带着。 */
  readonly tenants: readonly AnyClient[] = [];
  /** 离不了谁：租客的名字。离不了的租客有一格拒读，这个客户的这一份也拒读。 */
  readonly cannotDoWithout: readonly string[] = [];
  /** 「老的 major 可以直接读」：是哪几个 major。 */
  readonly oldMajorsReadDirectly: readonly number[] = [];

  /** 占哪块地方（结构）：把自己的地方拆成字段和转租出去的每一格。不看租客里面，不看号。样子不对 = 抛 Unreadable。
   *  current = 换租客名字的函数（改名和退役的表，name-changes.ts）：从自己内容里读到的租客的名字（是谁那一栏、一个键、一个文件名、一个文件夹名）
   *  先把一份内容里的那一批兄弟一起交给它，拿回来的名字再去定这一格占哪里、是谁。客户不用知道有哪些老名字；没有租客的客户不用管这个参数。 */
  abstract part(raw: Raw, current: TenantNames): Parts;
  /** 占哪块地方（结构）：part 的反面。给的字段和格子都要原样放回去，带着的也在里面。
   *  needs = 这份内容最低需要的号：号在自己内容里的客户（numberFrom = "own"）把它写进自己的头；别的客户不用看。 */
  abstract join(parts: Parts, needs: Version | null): Raw;
  /** 从自己的内容里读出文件里写的号（numberFrom = "own" 而且有号的客户要写）。读不出来 = null（这一份拒读）；内容的样子不对可以抛 Unreadable。
   *  current = 和 part 收到的同一个换名字的函数（2026-12-09 加的）：号写在一个文件里、那个文件的名字改过的客户，找那个文件之前先把文件名过一遍它；别的客户不用管。 */
  numberOf(_raw: Raw, _current: TenantNames): Version | null { throw new Error(`backward-compatibility: "${this.who}" keeps its number in its own content but does not say how to read it (numberOf)`); }
  /** 没读的这一格由自己拿着吗（默认 = 不，由读这一份的人拿着）。 */
  keeps(_lease: Lease, _why: NotReadWhy): boolean { return false; }
  /** 读。认识的字段的值不是这个客户写得出来的 = 抛 Unreadable。 */
  abstract read(parts: ReadParts): Value;
  /** 写。 */
  abstract write(value: Value): Written;

  /** 带着的东西有多大（字节）。给的是这个客户转租出去的一格里面的东西。默认的量法见 sizeOf。 */
  measure(raw: unknown): number {
    return sizeOf(raw);
  }
}

/** 默认的量法：字节数组 = 它的长度；字符串 = UTF-8 的长度；Map = 每个值的和；别的 = 写成 JSON 的长度。 */
export function sizeOf(raw: unknown): number {
  if (raw === undefined) return 0;
  if (raw instanceof ArrayBuffer) return raw.byteLength;
  if (ArrayBuffer.isView(raw)) return raw.byteLength;
  if (typeof raw === "string") return new TextEncoder().encode(raw).length;
  if (raw instanceof Map) { let n = 0; for (const v of raw.values()) n += sizeOf(v); return n; }
  const text = JSON.stringify(raw);
  return text === undefined ? 0 : new TextEncoder().encode(text).length;
}

/** 成员：小到没有自己的头的东西（一样东西上的一个 property、一个配置组里的值）。值原样过手，号在装着它的客户的表里。 */
class Member extends Client<unknown, unknown> {
  readonly who: string;
  readonly version: Version;
  override readonly numberFrom = "landlord" as const;
  override readonly fields = ["value"];
  constructor(who: string, version: Version) { super(); this.who = who; this.version = version; }
  part(raw: unknown): Parts { return { fields: { value: raw }, leases: [] }; }
  join(parts: Parts): unknown { return parts.fields.value; }
  read(parts: ReadParts): unknown { return parts.fields.value; }
  write(value: unknown): Written { return { fields: { value }, tenants: [], needs: this.version }; }
}
/** 声明一个成员：是谁、现在的号。 */
export function member(who: string, version: Version): AnyClient { return new Member(who, version); }
