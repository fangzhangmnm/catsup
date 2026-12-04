// src/backward-compatibility/version.ts —— 三个数：major.minor.patch。
// created 2026-12-03 by Claude Fable 5.2（上岸表第 164 件；文件协议大局图 ai-docs/20261203-file-format-contract.svg 第二组）。
//
// 三个数量的是：号对不上的时候，人要不要知道、要不要有人动手（和工作量无关）。
//   patch = 无伤大雅的 bug，或者影响不大的行为变化；对人不说。
//   minor = 会丢东西、看不见，或者和人在意的预期行为不对；提示行一句。
//   major = 会出重大安全事故（把人写的东西弄坏、弄丢）；不许碰：拒读，原样带着。
// 文件里写的号 = 读这份内容最低需要哪一版，不是写它的程序是哪一版。
// 版本的比较只许出现在 src/backward-compatibility/ 里面。

export interface Version {
  readonly major: number;
  readonly minor: number;
  readonly patch: number;
}

const whole = (n: number) => Number.isSafeInteger(n) && n >= 0;

export function version(major: number, minor: number, patch: number): Version {
  if (!whole(major) || !whole(minor) || !whole(patch)) throw new Error(`version: three non-negative integers expected, got ${major}.${minor}.${patch}`);
  return { major, minor, patch };
}

const TEXT = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

/** 文件里的写法「21.0.0」→ 三个数。别的写法（一个整数、少一位、带前缀、不是字符串）= null，由叫的人决定怎么办。 */
export function parseVersion(text: unknown): Version | null {
  if (typeof text !== "string") return null;
  const m = TEXT.exec(text);
  if (m === null) return null;
  const [major, minor, patch] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return whole(major) && whole(minor) && whole(patch) ? { major, minor, patch } : null;
}

export function formatVersion(v: Version): string {
  return `${v.major}.${v.minor}.${v.patch}`;
}

/** 负 = a 比 b 老，0 = 一样，正 = a 比 b 新。三位都比（判断怎么读的时候 patch 不参与，那在 judge.ts）。 */
export function compareVersions(a: Version, b: Version): number {
  return a.major - b.major || a.minor - b.minor || a.patch - b.patch;
}

/** 几个号里最新的那一个（一份内容用到几样东西，最低需要的号 = 其中最新的）。 */
export function newestVersion(first: Version, ...rest: Version[]): Version {
  let out = first;
  for (const v of rest) if (compareVersions(v, out) > 0) out = v;
  return out;
}
