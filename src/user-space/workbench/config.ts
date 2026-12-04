// src/user-space/workbench/config.ts —— 工作台的配置：一条设置 = 配置组 + 键 + 值（UX 表第 35 件）。
// created 2026-12-02 by Claude Opus 5.5。设计 = ai-docs/20261201-ui-port-and-adapter-proposal.md 第十二节，照 user 11-30、12-01 定的改过：
//   · 「一条设置 = 设置组 + 键 + 值」「每个配置组有自己的版本拍子」「设置组配置只存改过的」（user 11-30、12-01）。
//   · 「不认识的字段丢掉，认识的字段读或者升级」（user 12-01；提案里「版本拍子不一样整份不读」作废）；「丢字段、升级字段时可以说一句」。
//   · 配置只放 settings 语义的东西（工具的状态、默认缺省值）；相机、现在在哪一层在视图，手上的工具、模式在 AppState（user 12-01）。
// 规矩：
//   · 声明在代码里：每个配置组登记 { 名字, 版本拍子, 键 → { 默认, 家, 合法的样子 } }。读 = 改过的值，没改过 = 默认；写的值等于默认 = 从改过的里拿掉。
//   · 家：none（不存）/ file（存盘时顺手带上：壳叫 exportHome / importHome）/ device（本机：装配时递的小口，改了就写）/ library（本库：没接，登记了就报错）。
//   · 2026-12-03（上岸表第 165 件，Claude Fable 5.2）：每个配置组是文件协议里的一个客户，号是三个数（decl.version）。这个文件不管存的样子、不比号：
//     它只交出、收进「配置组 → 键 → 值」（exportHome / importHome）；存成什么样、号对不对得上、不认识的配置组和键怎么带着，
//     归 ./files.ts 里的客户和 src/backward-compatibility/。存的时候住这个家的键全部明写（大局图：认识的字段全部明写；读进来等于默认的照旧不算改过）。
//   · 收进来的值不合法 = 只这一格不读，照默认，交回一句「哪一格、为什么」，不替人修。
//   · 不在工件里、不进撤销、不标脏。谁要知道变了，开一个 cursor，在同步点 take()：交回变了的「配置组.键」，没变 = null。
//   · 这一层不认识工具、浏览器的本地存储、包：配置组由登记的那一方交进来（config-groups.ts），本机那一家后面是什么由装配的那一处定。
import type { Version } from "../../backward-compatibility/index.ts";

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
  /** 这个配置组现在的号（三个数；升哪一位看文件协议大局图第二组）。 */
  readonly version: Version;
  readonly keys: Readonly<Record<string, ConfigKeyDecl>>;
}
/** 读存着的时候丢掉的一样：哪个配置组、哪个键（整组丢 = 没有 key）、为什么。 */
export interface ConfigDropped { readonly group: string; readonly key?: string; readonly why: string }
/** 一个家的值：配置组 → 键 → 值。 */
export type ConfigValues = Readonly<Record<string, Readonly<Record<string, unknown>>>>;
/** 本机那一家的小口：读出上次写的那一份（没有、读不了 = null），写进整份。存成什么样归装它的人（./files.ts 的 deviceConfigPort）。 */
export interface ConfigDevicePort { read(): ConfigValues | null; write(values: ConfigValues): void }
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
  /** 住这个家的每个键现在的值（全部明写；一个键都没有的配置组不在里面）。存盘时叫 "file"。 */
  exportHome(home: ConfigHome): ConfigValues;
  /** 住这个家的值整份换成给的这一份（没给的键 = 默认）；交回没读的（值不合法、不认识的）。开文件时叫 "file"。 */
  importHome(home: ConfigHome, values: ConfigValues | null): readonly ConfigDropped[];
}

export function openConfig(groups: readonly ConfigGroupDecl[], opts: { readonly device?: ConfigDevicePort; /** 读本机那一家时丢掉的（开的时候读一次）。 */ readonly onDeviceDropped?: (dropped: readonly ConfigDropped[]) => void } = {}): Config {
  const decls = new Map<string, ConfigGroupDecl>();
  for (const g of groups) {
    if (decls.has(g.name)) throw new Error(`config: group "${g.name}" registered twice`);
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
  const exportHome = (home: ConfigHome): ConfigValues => {
    const out: Record<string, Record<string, unknown>> = {};
    for (const g of decls.values()) {
      const values: Record<string, unknown> = {};
      for (const [k, d] of Object.entries(g.keys)) if (d.home === home) values[k] = read(g.name, k);
      if (Object.keys(values).length) out[g.name] = values;
    }
    return out;
  };
  /** 住 home 的键全部回到默认，再照 values 放；交回没读的。 */
  const importHome = (home: ConfigHome, values: ConfigValues | null): ConfigDropped[] => {
    const dropped: ConfigDropped[] = [], incoming = new Map<string, ConfigValue>();
    for (const [name, entry] of Object.entries(values ?? {})) {
      const g = decls.get(name);
      if (!g) { dropped.push({ group: name, why: "不认识这个配置组" }); continue; }
      for (const [k, v] of Object.entries(entry)) {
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
    exportHome,
    importHome,
  };
}
