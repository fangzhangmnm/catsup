// src/backward-compatibility/client.ts —— 客户：文件协议里唯一的概念，一个抽象类。
// created 2026-12-03 by Claude Fable 5.2（上岸表第 164 件；文件协议大局图第一组「客户和转租」）。
//
// 每个客户交四样：占哪块地方 · 现在的号 · 有哪些字段 · 读和写（写的时候交「这份内容最低需要的号」）。
// 客户可以转租：把自己的地方分给下一层客户（租客）。对每个租客做三样：原样交给它 · 没人认的原样带着 · 留一个格子放它的号。
// 租客里面是什么，房东不看。
// 客户声明自己离不了哪几个租客：离不了的被封着，自己也封着；一路传到最外面的客户 = 整份不开。
//
// 子类里没有和历史有关的代码，也没有版本的比较：子类只说自己现在的样子（下面四个声明 + 四个动作），
// 号对不对得上、读不读、带不带着，全部由 tree.ts 的 open / save 照 judge.ts 办。

import type { Version } from "./version.ts";

/** 一个租客在房东的地方里占的一格：占哪里 · 是谁 · 号 · 里面的东西（房东不看）。 */
export interface Lease {
  /** 占哪里：在房东的地方里的名字（一个目录、一个 JSON 的键、一行的名字……由房东定）。一个房东里不重复。 */
  readonly place: string;
  /** 是谁：客户的名字。 */
  readonly who: string;
  /** 房东留的那个格子里写的号 = 读这份内容最低需要哪一版。null = 格子里的东西读不成三个数。 */
  readonly version: Version | null;
  /** 里面的东西，原样。 */
  readonly raw: unknown;
}

/** 一个客户的地方拆开来：自己的字段（认识的、不认识的都在）+ 转租出去的每一格。 */
export interface Parts {
  readonly fields: Readonly<Record<string, unknown>>;
  readonly leases: readonly Lease[];
}

/** 读的时候交给客户的：认识的字段、读了的租客的值、带着没读的那几格（只说占哪里、是谁）。 */
export interface ReadParts {
  /** 只有客户声明过的字段；文件里没写的不在里面（按现在的默认补是客户自己的事）。 */
  readonly fields: Readonly<Record<string, unknown>>;
  /** 读了的租客：占哪里 → 是谁、读出来的值。 */
  readonly tenants: ReadonlyMap<string, { readonly who: string; readonly value: unknown }>;
  /** 带着没读的那几格（封着的、不认识的）。 */
  readonly carried: readonly { readonly place: string; readonly who: string }[];
}

/** 写的时候客户交的。 */
export interface Written {
  /** 声明过的字段全部明写，一个不少、一个不多。 */
  readonly fields: Readonly<Record<string, unknown>>;
  /** 转租出去的每一格：占哪里、是谁、交给租客去写的值。 */
  readonly tenants: readonly { readonly place: string; readonly who: string; readonly value: unknown }[];
  /** 这份内容最低需要的号（不比客户现在的号新，major 一样）。 */
  readonly needs: Version;
}

/**
 * 这一份内容的样子不是这个客户写出来的样子（解不开、少了它一定会写的东西）：part / read 抛这个。
 * 照「不认识的带着」办：这一格封着带走，一个字节不动，提示一句；离不了的客户 = 整份不开。不替人修。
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
  /** 现在的号。 */
  abstract readonly version: Version;
  /** 有哪些字段：现在认识的全部名字。文件里别的名字 = 不认识的字段，原样带着。 */
  readonly fields: readonly string[] = [];
  /** 转租给谁：现在认识的租客。文件里别的租客 = 不认识的，原样带着。 */
  readonly tenants: readonly AnyClient[] = [];
  /** 离不了谁：租客的名字。离不了的租客有一格被封着，这个客户的这一份也封着。 */
  readonly cannotDoWithout: readonly string[] = [];
  /** 「老的 major 可以直接读」：是哪几个 major。 */
  readonly oldMajorsReadDirectly: readonly number[] = [];

  /** 占哪块地方（结构）：把自己的地方拆成字段和转租出去的每一格。不看租客里面，不看号。样子不对 = 抛 Unreadable。 */
  abstract part(raw: Raw): Parts;
  /** 占哪块地方（结构）：part 的反面。给的字段和格子都要原样放回去，带着的也在里面。 */
  abstract join(parts: Parts): Raw;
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
