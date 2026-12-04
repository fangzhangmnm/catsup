// src/user-space/workbench/files.ts —— 工作台存进文件的样子：工作台、它的三个模块、每个配置组，各是文件协议里的一个客户（上岸表第 133、165 件）。
// created 2026-12-03 by Claude Fable 5.2。rewritten 同日（上岸表第 165 件）：原来每个模块、每个配置组各一个整数的拍子、各自比大小，
//   现在都是 src/backward-compatibility 的客户，号是三个数；这个文件里没有任何版本的判断。大局图 = ai-docs/20261203-file-format-contract.svg。
// user 定的：2026-11-20「工作台（视角、工具、面板）归壳。存盘时壳递给装包的函数，写进 workbench/。不进工件，不能撤销，不标脏。」；
//   2026-12-02 夜「工作台不建议一个uber json，也许是一个专门的文件夹，然后不同模块有自己的版本拍子」；分成配置、视图、AppState 三个文件，12-02 深夜「先这样分」；
//   2026-12-03「拍板。不认识的带着。……然后不认识的字段也都带着」。
// 这个文件是「每个模块叫什么文件名、是谁、现在的号、文件里长什么样」的唯一主人。转租的链：
//   容器 → 工作台（占 workbench/）→ 配置（config.json）→ 一个配置组
//                                 → 视图（view.json）、AppState（app-state.json）
// 存的样子：
//   workbench/<模块>.json   { "version": 这个模块这份内容最低需要的号, "content": 模块自己的内容 }   （version = 工作台给模块留的放号的格子）
//   配置的内容              { "groups": { 配置组: { "version": 号, "values": { 键: 值 } } } }          住文件的键全部明写
//   视图、AppState 的内容   { 键: { scope: 值 } }                                                        登记的键全部明写（没有值 = {}）
// 读的规矩（都由 open 办）：文件不在 = 这个模块照默认；号对不上、样子不对的模块 / 配置组 = 封着带走，这个模块 / 配置组照默认，别的照读；
//   不认识的模块、配置组、键 = 带着；带着的存的时候原样写回，它那一格这一版不写。值不合法 = 只这一格不读、照默认（交回一条，叫的人说一句）；不替人修。
// 本机那一家（配置里住本机的键）用同一个配置的客户：deviceConfigPort。
import { Client, Unreadable, formatVersion, open, parseVersion, save, version, type AnyClient, type Carried, type Lease, type Notice, type Parts, type ReadParts, type Version, type Written } from "../../backward-compatibility/index.ts";
import type { Json, Workbench, WorkbenchKey } from "./index.ts";
import type { ConfigDevicePort, ConfigGroupDecl, ConfigHome, ConfigValues } from "./config.ts";

/** 没读的一样：at = 哪里（模块，后面可以跟配置组、键），why = 为什么。 */
export interface WorkbenchUnread { readonly at: string; readonly why: string }
/** 工作台存进文件的值：模块（是谁）→ 这个模块的值。文件里没有、封着的模块不在里面。 */
export type WorkbenchStored = Readonly<Record<string, unknown>>;

type Obj = { readonly [k: string]: Json };
const isObj = (v: unknown): v is Obj => v !== null && typeof v === "object" && !Array.isArray(v);
const utf8 = new TextEncoder();

/** 一个配置组：字段 = 住这个家的键。 */
class ConfigGroupClient extends Client<Json, Readonly<Record<string, unknown>>> {
  readonly who: string;
  readonly version: Version;
  override readonly fields: readonly string[];
  constructor(decl: ConfigGroupDecl, home: ConfigHome) {
    super();
    this.who = decl.name; this.version = decl.version;
    this.fields = Object.entries(decl.keys).filter(([, d]) => d.home === home).map(([k]) => k);
  }
  part(raw: Json): Parts { if (!isObj(raw)) throw new Unreadable("values is not a dictionary"); return { fields: raw, leases: [] }; }
  join(parts: Parts): Json { return parts.fields as Obj; }
  read(parts: ReadParts): Readonly<Record<string, unknown>> { return parts.fields; }
  write(value: Readonly<Record<string, unknown>>): Written { return { fields: value, tenants: [], needs: this.version }; }
}
/** 配置（一个家的那一份）：转租给每个配置组。 */
class ConfigClient extends Client<Json, ConfigValues> {
  readonly who = "config";
  readonly version = version(1, 0, 0);
  override readonly tenants: readonly AnyClient[];
  constructor(groups: readonly ConfigGroupDecl[], home: ConfigHome) {
    super();
    this.tenants = groups.map((g) => new ConfigGroupClient(g, home)).filter((c) => c.fields.length > 0);
  }
  part(raw: Json): Parts {
    if (!isObj(raw) || !isObj(raw.groups)) throw new Unreadable("config is not { groups }");
    const leases: Lease[] = [];
    for (const [name, e] of Object.entries(raw.groups)) {
      const v = isObj(e) && Object.keys(e).every((k) => k === "version" || k === "values") ? parseVersion(e.version) : null;
      if (!isObj(e) || v === null || !Object.prototype.hasOwnProperty.call(e, "values")) throw new Unreadable(`config group ${name} is not { version, values }`);
      leases.push({ place: name, who: name, version: v, raw: e.values });
    }
    const fields: Record<string, Json> = {};
    for (const [k, v] of Object.entries(raw)) if (k !== "groups") fields[k] = v;
    return { fields, leases };
  }
  join(parts: Parts): Json {
    const groups: Record<string, Json> = {};
    for (const l of parts.leases) groups[l.place] = { version: formatVersion(l.version!), values: l.raw as Json };
    return { ...(parts.fields as Obj), groups };
  }
  read(parts: ReadParts): ConfigValues {
    const out: Record<string, Readonly<Record<string, unknown>>> = {};
    for (const [place, t] of parts.tenants) out[place] = t.value as Readonly<Record<string, unknown>>;
    return out;
  }
  write(value: ConfigValues): Written {
    return { fields: {}, tenants: Object.entries(value).map(([name, values]) => ({ place: name, who: name, value: values })), needs: this.version };
  }
}
/** 一张键的表（视图、AppState）：字段 = 登记的、住文件的键；一个键的值 = { scope: 值 }。 */
class KeysClient extends Client<Json, Obj> {
  readonly who: string;
  readonly version = version(1, 0, 0);
  override readonly fields: readonly string[];
  constructor(who: string, keys: readonly WorkbenchKey<unknown>[]) { super(); this.who = who; this.fields = keys.filter((k) => k.home === "file").map((k) => k.name); }
  part(raw: Json): Parts { if (!isObj(raw)) throw new Unreadable(`${this.who} is not a dictionary of keys`); return { fields: raw, leases: [] }; }
  join(parts: Parts): Json { return parts.fields as Obj; }
  read(parts: ReadParts): Obj { return parts.fields as Obj; }
  write(value: Obj): Written { return { fields: Object.fromEntries(this.fields.map((k) => [k, value[k] ?? {}])), tenants: [], needs: this.version }; }
}

/** 工作台：占 workbench/，一个模块一个文件 <模块>.json。Raw = 那个目录下面的文件（相对路径 → 字节）。 */
class WorkbenchClient extends Client<ReadonlyMap<string, Uint8Array>, WorkbenchStored> {
  readonly who = "catsup-workbench";
  readonly version = version(1, 0, 0);
  override readonly tenants: readonly AnyClient[];
  constructor(modules: readonly AnyClient[]) { super(); this.tenants = modules; }
  part(raw: ReadonlyMap<string, Uint8Array>): Parts {
    const leases: Lease[] = [];
    for (const [path, bytes] of raw) {
      const m = /^([^/]+)\.json$/.exec(path);
      let e: unknown = null;
      if (m) try { e = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)); } catch { e = null; }
      const v = isObj(e) && Object.keys(e).length === 2 && Object.prototype.hasOwnProperty.call(e, "content") ? parseVersion(e.version) : null;
      if (m && v !== null) leases.push({ place: path, who: m[1], version: v, raw: (e as Obj).content });
      else leases.push({ place: path, who: "", version: null, raw: bytes });   // 不是一个模块的文件的样子：字节原样带着
    }
    return { fields: {}, leases };
  }
  join(parts: Parts): ReadonlyMap<string, Uint8Array> {
    const out = new Map<string, Uint8Array>();
    for (const l of parts.leases) out.set(l.place, l.who === "" || l.version === null ? (l.raw as Uint8Array) : utf8.encode(JSON.stringify({ version: formatVersion(l.version), content: l.raw })));
    return out;
  }
  read(parts: ReadParts): WorkbenchStored {
    const out: Record<string, unknown> = {};
    for (const t of parts.tenants.values()) out[t.who] = t.value;
    return out;
  }
  write(value: WorkbenchStored): Written {
    return { fields: {}, tenants: Object.entries(value).map(([who, v]) => ({ place: `${who}.json`, who, value: v })), needs: this.version };
  }
}

const VIEW = "view", APP_STATE = "app-state", CONFIG = "config";
/** 工作台在容器里占的目录。 */
export const WORKBENCH_PLACE = "workbench/";
/** 工作台的客户（交给容器转租）。keys = 工作台登记的那三组键。 */
export function workbenchClient(keys: { readonly config: readonly ConfigGroupDecl[]; readonly view: readonly WorkbenchKey<unknown>[]; readonly appState: readonly WorkbenchKey<unknown>[] }): AnyClient {
  return new WorkbenchClient([new ConfigClient(keys.config, "file"), new KeysClient(VIEW, keys.view), new KeysClient(APP_STATE, keys.appState)]);
}

/** 存的时候叫：三个模块现在的值。不动工作台。 */
export function exportWorkbench(wb: Workbench): WorkbenchStored {
  return { [CONFIG]: wb.config.exportHome("file"), [VIEW]: wb.view.exportFile(), [APP_STATE]: wb.appState.exportFile() };
}
/** 开文件时叫：住文件的那几样整份换成读进来的（没有那个模块 = 照默认）。交回值不合法、没读的每一条。 */
export function importWorkbench(wb: Workbench, stored: WorkbenchStored): readonly WorkbenchUnread[] {
  const unread: WorkbenchUnread[] = [];
  for (const d of wb.config.importHome("file", (stored[CONFIG] as ConfigValues | undefined) ?? null)) unread.push({ at: [`${WORKBENCH_PLACE}${CONFIG}`, d.group, d.key].filter((x) => x).join("："), why: d.why });
  for (const [name, store] of [[VIEW, wb.view], [APP_STATE, wb.appState]] as const) for (const d of store.importFile((stored[name] as Json | undefined) ?? null)) unread.push({ at: d.key ? `${WORKBENCH_PLACE}${name}：${d.key}` : `${WORKBENCH_PLACE}${name}`, why: d.why });
  return unread;
}

/** 配置里住本机的那一家：把一格本机键值（读出、写进一个 JSON）接成配置要的小口。存的样子 = { version, content }，content = 配置的内容（同文件里的）。
 *  读不了的（号对不上、样子不对）= 照默认，那一格不动（之后也不往里写），onNotice 说一句。带着的（不认识的配置组、键）写的时候原样放回。 */
export function deviceConfigPort(cell: { read(): Json | null; write(stored: Json): void }, groups: readonly ConfigGroupDecl[], onNotice: (notices: readonly Notice[]) => void): ConfigDevicePort {
  const client = new ConfigClient(groups, "device");
  let carried: Carried | undefined, sealed = false;
  return {
    read() {
      const j = cell.read();
      if (j === null) return null;
      const r = open(client, { version: isObj(j) ? parseVersion(j.version) : null, raw: isObj(j) ? (j.content ?? null) : null });
      if (r.kind !== "opened") { sealed = true; if (r.kind === "refused") onNotice([r.cause]); return null; }
      carried = r.carried;
      if (r.notices.length) onNotice(r.notices);
      return r.value;
    },
    write(values) {
      if (sealed) return;
      const out = save(client, values, carried);
      cell.write({ version: formatVersion(out.needs), content: out.raw });
    },
  };
}
