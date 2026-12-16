// guid —— 图层栈里节点的 GUID（ORA 4 工单第 3 刀，2026-12-15；家族根 CLAUDE.md「文件里条目的身份 = GUID，不用序号」）。
// created 2026-12-15 by Claude Fable 5.2
//
// 写法 = UUID 的 36 个字符，十六进制一律小写：xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx。
// 文件里别的写法（大写、花括号、没有连字符、别的字符）这一版不当成 GUID：它要拿来当 zip 里的文件名（data/<guid>.png），所以只认这一种。
// 这个文件是内核的（三维逐字节拷去用），要在 Node 和浏览器里都能跑，不引用壳的东西。

const GUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** 是不是这一版认的 GUID 写法。 */
export const isGuid = (v: unknown): v is string => typeof v === "string" && GUID_RE.test(v);

const HEX: string[] = [];
for (let i = 0; i < 256; i++) HEX.push((i + 0x100).toString(16).slice(1));

/** 随机的一个（UUID 第 4 版）。randomUUID 只在安全上下文里有；没有的时候用 getRandomValues 自己拼，两条路出来的是同一种东西。 */
function randomGuid(): string {
  const c = globalThis.crypto;
  if (typeof c?.randomUUID === "function") return c.randomUUID();
  const b = c.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  let s = "";
  for (let i = 0; i < 16; i++) { s += HEX[b[i]]; if (i === 3 || i === 5 || i === 7 || i === 9) s += "-"; }
  return s;
}

let _source: (() => string) | null = null;
/**
 * 换掉 GUID 的来源（null = 换回随机的）。给要逐字节比对的测试和冻样本的工具用：注入一个按先后数数的来源，同一份输入两次跑出来的 GUID 一样。
 * 注入的来源交出来的必须是 isGuid 认的写法（newGuid 每次都查，不是 = 抛）。
 */
export function setGuidSource(fn: (() => string) | null): void { _source = fn; }

/** 发一个新的 GUID。 */
export function newGuid(): string {
  const g = _source ? _source() : randomGuid();
  if (!isGuid(g)) throw new Error(`newGuid: the GUID source returned "${String(g)}", which is not a lowercase UUID`);
  return g;
}

/** 按先后数数的来源（测试用）：00000000-0000-4000-8000-000000000001、…002、… */
export function countingGuidSource(start = 1): () => string {
  let n = start;
  return () => `00000000-0000-4000-8000-${(n++).toString(16).padStart(12, "0")}`;
}
