// src/user-space/workbench/config.ts —— 工作台的配置：一条设置 = 配置组 + 键 + 值（UX 表第 35 件）。
// created 2026-12-02 by Claude Opus 5.5。设计 = ai-docs/20261201-ui-port-and-adapter-proposal.md 第十二节，照 user 11-30、12-01 定的改过：
//   · 「一条设置 = 设置组 + 键 + 值」「每个配置组有自己的版本拍子」「设置组配置只存改过的」（user 11-30、12-01）。
//   · 「不认识的字段丢掉，认识的字段读或者升级」（user 12-01；提案里「版本拍子不一样整份不读」作废）；「丢字段、升级字段时可以说一句」。
//   · 配置只放 settings 语义的东西（工具的状态、默认缺省值）；相机、现在在哪一层在视图，手上的工具、模式在 AppState（user 12-01）。
// 规矩：
//   · 声明在代码里：每个配置组登记 { 名字, 版本拍子, 键 → { 默认, 家, 合法的样子 } }。读 = 改过的值，没改过 = 默认；写的值等于默认 = 从改过的里拿掉。
//   · 家：none（不存）/ file（存盘时顺手带上：壳叫 exportFile / importFile）/ device（本机：装配时递的小口，改了就写）/ library（本库：没接，登记了就报错）。
//   · 存的样子（每个家一份）：{ 配置组: { beat: 版本拍子, values: { 改过的键: 值 } } }。
//   · 读存着的：不认识的配置组、不认识的键、不住这个家的键 = 丢掉；值不合法 = 只这一格丢掉，照默认；拍子比这一版新 = 整组丢掉。都交回一句「丢了什么、为什么」，不替人修。
//     拍子比这一版旧或者一样 = 认识的键照读：现在每组都是第 1 拍，没有升级的代码；升级的代码放哪 user 没定（UX 表第 35 件「没定的」）。
//   · 不在工件里、不进撤销、不标脏。谁要知道变了，开一个 cursor，在同步点 take()：交回变了的「配置组.键」，没变 = null。
//   · 这一层不认识工具、浏览器的本地存储、包：配置组由登记的那一方交进来（config-groups.ts），本机那一家后面是什么由装配的那一处定。
import type { Json } from "./index.ts";

export type ConfigHome = "none" | "file" | "device" | "library";
export type ConfigValue = string | number | boolean;
export interface ConfigKeyDecl {
  readonly def: ConfigValue;
  readonly home: ConfigHome;
  /** 交进来的值 → 合法的样子（数夹到范围、按步长取整……）；不合法 = undefined。存着的值只有 coerce 交回它自己才算合法（读存着的不替人修）。 */
  coerce(v: unknown): ConfigValue | undefined;
}
export interface ConfigGroupDecl {
  readonly name: string;
  /** 版本拍子：一个正整数。只在一个键的意思变了、又不换键名的时候升；加键、删键不用升。 */
  readonly beat: number;
  readonly keys: Readonly<Record<string, ConfigKeyDecl>>;
}
/** 读存着的时候丢掉的一样：哪个配置组、哪个键（整组丢 = 没有 key）、为什么。 */
export interface ConfigDropped { readonly group: string; readonly key?: string; readonly why: string }
/** 本机那一家的小口：读出上次写的那一份（没有 = null），写进整份。 */
export interface ConfigDevicePort { read(): Json | null; write(stored: Json): void }
export interface ConfigCursor { take(): readonly string[] | null; close(): void }

export interface Config {
  /** 改过的值，没改过 = 声明里的默认。配置组、键没登记 = 抛（写错了名字是程序的错）。 */
  get(group: string, key: string): ConfigValue;
  /** 照声明改成合法的样子再写；不合法 = false，什么都不变。 */
  set(group: string, key: string, value: unknown): boolean;
  /** 回到默认：给了 key 只这一个键，不给 = 整组。 */
  reset(group: string, key?: string): void;
  /** 这个配置组的声明（交互内核拼用户配置字段时用）。 */
  describe(group: string): ConfigGroupDecl;
  cursor(): ConfigCursor;
  /** 壳存盘时叫：住文件的那几组改过的值。 */
  exportFile(): Json;
  /** 壳开文件时叫：住文件的值整份换成读进来的这一份；交回丢掉了什么（壳说一句）。 */
  importFile(stored: Json): readonly ConfigDropped[];
}

const isObj = (v: unknown): v is { readonly [k: string]: Json } => v !== null && typeof v === "object" && !Array.isArray(v);

export function openConfig(groups: readonly ConfigGroupDecl[], opts: { readonly device?: ConfigDevicePort; /** 读本机那一家时丢掉的（开的时候读一次）。 */ readonly onDeviceDropped?: (dropped: readonly ConfigDropped[]) => void } = {}): Config {
  const decls = new Map<string, ConfigGroupDecl>();
  for (const g of groups) {
    if (decls.has(g.name)) throw new Error(`config: group "${g.name}" registered twice`);
    if (!Number.isInteger(g.beat) || g.beat < 1) throw new Error(`config: group "${g.name}": beat must be a positive integer`);
    for (const [k, d] of Object.entries(g.keys)) {
      if (d.coerce(d.def) !== d.def) throw new Error(`config: ${g.name}.${k}: default does not pass its own check`);
      if (d.home === "library") throw new Error(`config: ${g.name}.${k}: the library home is not wired`);
    }
    decls.set(g.name, g);
  }
  /** 改过的值：配置组 → 键 → 值（等于默认的不在这里）。 */
  const changedValues = new Map<string, Map<string, ConfigValue>>();
  const cursors = new Set<Set<string>>();
  const declOf = (group: string, key: string): ConfigKeyDecl => {
    const d = decls.get(group)?.keys[key];
    if (!d) throw new Error(`config: ${group}.${key} is not registered`);
    return d;
  };
  const read = (group: string, key: string): ConfigValue => changedValues.get(group)?.get(key) ?? declOf(group, key).def;
  /** 放一个合法的值（等于默认 = 拿掉）；读到的值变了才记账。交回值有没有变。 */
  const put = (group: string, key: string, v: ConfigValue): boolean => {
    const before = read(group, key), d = declOf(group, key);
    let m = changedValues.get(group);
    if (v === d.def) { m?.delete(key); if (m && !m.size) changedValues.delete(group); }
    else { if (!m) changedValues.set(group, (m = new Map())); m.set(key, v); }
    if (before === v) return false;
    for (const c of cursors) c.add(`${group}.${key}`);
    return true;
  };
  const exportHome = (home: ConfigHome): Json => {
    const out: Record<string, Json> = {};
    for (const name of [...changedValues.keys()].sort()) {
      const g = decls.get(name)!, values: Record<string, Json> = {};
      for (const [k, v] of [...changedValues.get(name)!].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) if (g.keys[k]!.home === home) values[k] = v;
      if (Object.keys(values).length) out[name] = { beat: g.beat, values };
    }
    return out;
  };
  /** 住 home 的键全部回到默认，再照 stored 放；交回丢掉的。 */
  const importHome = (home: ConfigHome, stored: Json): ConfigDropped[] => {
    const dropped: ConfigDropped[] = [], incoming = new Map<string, ConfigValue>();
    if (!isObj(stored)) { if (stored !== null) dropped.push({ group: "", why: "存着的配置不是一张表，整份没读" }); }
    else for (const [name, entry] of Object.entries(stored)) {
      const g = decls.get(name);
      if (!g) { dropped.push({ group: name, why: "不认识这个配置组" }); continue; }
      if (!isObj(entry) || !Number.isInteger(entry.beat) || (entry.beat as number) < 1 || !isObj(entry.values)) { dropped.push({ group: name, why: "这一组存的样子不对，整组没读" }); continue; }
      if ((entry.beat as number) > g.beat) { dropped.push({ group: name, why: `这一组是更新的一版存的（第 ${entry.beat} 拍，这一版认到第 ${g.beat} 拍），整组没读` }); continue; }
      for (const [k, v] of Object.entries(entry.values)) {
        const d = g.keys[k];
        if (!d) { dropped.push({ group: name, key: k, why: "不认识这个键" }); continue; }
        if (d.home !== home) { dropped.push({ group: name, key: k, why: "这个键不住这里" }); continue; }
        if (d.coerce(v) !== v) { dropped.push({ group: name, key: k, why: "值不合法，照默认" }); continue; }
        incoming.set(`${name}\u0000${k}`, v as ConfigValue);
      }
    }
    for (const g of decls.values()) for (const [k, d] of Object.entries(g.keys)) if (d.home === home) put(g.name, k, incoming.get(`${g.name}\u0000${k}`) ?? d.def);
    return dropped;
  };

  if (opts.device) {
    const dropped = importHome("device", opts.device.read());
    if (dropped.length) opts.onDeviceDropped?.(dropped);
  }

  return {
    get: read,
    set(group, key, value) {
      const d = declOf(group, key), v = d.coerce(value);
      if (v === undefined) return false;
      if (put(group, key, v) && d.home === "device") opts.device?.write(exportHome("device"));
      return true;
    },
    reset(group, key) {
      const g = decls.get(group);
      if (!g) throw new Error(`config: group "${group}" is not registered`);
      if (key !== undefined) declOf(group, key);
      let device = false;
      for (const [k, d] of Object.entries(g.keys)) if (key === undefined || key === k) { if (put(group, k, d.def) && d.home === "device") device = true; }
      if (device) opts.device?.write(exportHome("device"));
    },
    describe(group) {
      const g = decls.get(group);
      if (!g) throw new Error(`config: group "${group}" is not registered`);
      return g;
    },
    cursor() {
      const pending = new Set<string>();
      cursors.add(pending);
      let open = true;
      return {
        take() {
          if (!open) throw new Error("config cursor: closed");
          if (!pending.size) return null;
          const out = [...pending].sort();
          pending.clear();
          return out;
        },
        close() { open = false; cursors.delete(pending); pending.clear(); },
      };
    },
    exportFile: () => exportHome("file"),
    importFile: (stored) => importHome("file", stored),
  };
}
