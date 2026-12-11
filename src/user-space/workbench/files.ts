// src/user-space/workbench/files.ts —— 工作台存进文件的样子：工作台、它的三个模块、每个配置组，各是文件协议里的一个客户（上岸表第 133、165 件）。
// created 2026-12-03 by Claude Fable 5.2。rewritten 同日（上岸表第 165 件）：原来每个模块、每个配置组各一个整数的拍子、各自比大小，
//   现在都是 src/backward-compatibility 的客户，号是三个数；这个文件里没有任何版本的判断。大局图 = ai-docs/golden/文件契约.svg。
// user 定的：2026-11-20「工作台（视角、工具、面板）归壳。存盘时壳递给装包的函数，写进 workbench/。不进工件，不能撤销，不标脏。」；
//   2026-12-02 夜「工作台不建议一个uber json，也许是一个专门的文件夹，然后不同模块有自己的版本拍子」；分成配置、视图、AppState 三个文件，12-02 深夜「先这样分」；
//   2026-12-03「拍板。不认识的带着。……然后不认识的字段也都带着」。
// 这个文件是「每个模块叫什么文件名、是谁、现在的号、文件里长什么样」的唯一主人。转租的链：
//   容器 → 工作台（占 workbench/）→ 配置（config.json）→ 一个配置组
//                                 → 视图（view.json）、AppState（app_state.json）→ 一个子模块
// 存的样子（号归客户自己管，user 2026-12-04：每个客户的号写在自己的内容里；上岸表第 171 件）：
//   workbench/workbench.json  { "workbench": 工作台自己的号 }
//   workbench/<模块>.json     { "version": 这个模块自己的号, "content": 模块的内容 }
//   配置的内容                { "groups": { 配置组: { "version": 号, "values": { 键: 值 } } } }   住文件的键全部明写。
//                             配置组是配置里的成员（小到没有自己的头）：它的号写在配置的这张表里，配置只保管、不解释。
//   视图、AppState 的内容     { "submodules": { 子模块: { "version": 号, "values": { 键: { scope: 值 } } } } }   登记的键全部明写（没有值 = {}）。
//                             子模块是视图、AppState 里的成员，和配置组同一种做法：号写在这张表里，视图、AppState 只保管、不解释
//                             （画风工单第 1 刀，2026-12-10）。一个子模块的版本不对 = 只有这个子模块拒读、带着，别的子模块照读。
//                             这之前（视图 1.2.0、AppState 1.0.0 为止）键直接摆在内容里；那几个键现在是视图、AppState 不认识的字段，带着、原样写回，
//                             老文件的视图、AppState 照默认（没有转换；改名和退役的表里登记了每个键搬进了哪个子模块）。
// 读的规矩（都由 src/backward-compatibility 的 open 办）：
//   · 文件不在 = 这个模块照默认。
//   · 版本不对的（号这个程序不认识、号读不出来）模块 / 配置组 / 子模块、不认识的模块、配置组、子模块、键 = 拒读，原样带着；这个模块 / 配置组照默认，别的照读；
//     存的时候带着的原样写回，它那一格这一版不写。
//   · 坏了的（号对得上、内容不是这一版写得出来的样子）模块 / 配置组 = 不读、不带着，照默认，说一句；存的时候换成这一版的。
//   · 值不合法 = 只这一格不读、照默认（交回一条，叫的人说一句）；不替人修。
// 本机那一家（配置里住本机的键）用同一个配置的客户：deviceConfigPort。
import { Client, Unreadable, formatVersion, open, parseVersion, save, version, type AnyClient, type Carried, type Damaged, type Lease, type Notice, type Parts, type ReadParts, type TenantNames, type Version, type Written } from "../../backward-compatibility/index.ts";
import type { Json, Workbench, WorkbenchSubmodule } from "./index.ts";
import type { ConfigDevicePort, ConfigGroupDecl, ConfigHome, ConfigValues } from "./config.ts";

/** 没读的一样：at = 哪里（模块，后面可以跟配置组、键），why = 为什么。 */
export interface WorkbenchUnread { readonly at: string; readonly why: string }
/** 工作台存进文件的值：模块（是谁）→ 这个模块的值。文件里没有、没读的模块不在里面。 */
export type WorkbenchStored = Readonly<Record<string, unknown>>;

type Obj = { readonly [k: string]: Json };
const isObj = (v: unknown): v is Obj => v !== null && typeof v === "object" && !Array.isArray(v);
const utf8 = new TextEncoder();

/** 一个模块的文件 = { version, content }：号在自己的文件里，自己读、自己写。 */
function envelope(bytes: Uint8Array, who: string): Obj {
  let e: unknown;
  try { e = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)); } catch { throw new Unreadable(`${who} is not UTF-8 JSON`); }
  if (!isObj(e)) throw new Unreadable(`${who} is not a JSON object`);
  return e;
}
const sealEnvelope = (needs: Version | null, content: Json): Uint8Array => utf8.encode(JSON.stringify({ version: formatVersion(needs!), content }));

/** 一个成员（一个配置组、视图和 AppState 的一个子模块）：小到没有自己的头，号在装着它的客户的那张表里；字段 = 它的键。 */
class ValuesMember extends Client<Json, Readonly<Record<string, unknown>>> {
  readonly who: string;
  readonly version: Version;
  override readonly numberFrom = "landlord" as const;
  override readonly fields: readonly string[];
  constructor(who: string, v: Version, fields: readonly string[]) { super(); this.who = who; this.version = v; this.fields = fields; }
  part(raw: Json): Parts { if (!isObj(raw)) throw new Unreadable("values is not a dictionary"); return { fields: raw, leases: [] }; }
  join(parts: Parts): Json { return parts.fields as Obj; }
  read(parts: ReadParts): Readonly<Record<string, unknown>> { return parts.fields; }
  write(value: Readonly<Record<string, unknown>>): Written { return { fields: value, tenants: [], needs: this.version }; }
}
/** 一张成员的表 { 名字: { version, values } } 拆成一格一格。what = 这张表里的一行叫什么（报错时用）。名字照改名和退役的表换成现在的。 */
function memberLeases(table: Obj, current: TenantNames, what: string): Lease[] {
  const leases: Lease[] = [], now = current(Object.keys(table));
  for (const [was, e] of Object.entries(table)) {
    const name = now(was);
    if (!isObj(e) || Object.keys(e).some((k) => k !== "version" && k !== "values") || !Object.prototype.hasOwnProperty.call(e, "values")) throw new Unreadable(`${what} ${name} is not { version, values }`);
    // 成员的号在这张表里：有这一行就得读得成三个数；没有这一行 = 不知道是哪一版
    const v = Object.prototype.hasOwnProperty.call(e, "version") ? parseVersion(e.version) : null;
    if (Object.prototype.hasOwnProperty.call(e, "version") && v === null) throw new Unreadable(`${what} ${name}: version is not a version`);
    leases.push({ place: name, who: name, version: v, raw: e.values });
  }
  return leases;
}
/** memberLeases 的反面。 */
function memberTable(leases: readonly Lease[]): Obj {
  const table: Record<string, Json> = {};
  for (const l of leases) table[l.place] = l.version == null ? { values: l.raw as Json } : { version: formatVersion(l.version), values: l.raw as Json };
  return table;
}
/** 配置（一个家的那一份）：一个模块的文件；里面的每个配置组是它的成员。 */
class ConfigClient extends Client<Uint8Array, ConfigValues> {
  readonly who = "config";
  readonly version = version(2, 0, 0);   // 2.0.0（2026-12-11，改名施工）：配置组的名字照用语规范换过，没有转换
  override readonly tenants: readonly AnyClient[];
  constructor(groups: readonly ConfigGroupDecl[], home: ConfigHome) {
    super();
    this.tenants = groups.map((g) => new ValuesMember(g.name, g.version, Object.entries(g.keys).filter(([, d]) => d.home === home).map(([k]) => k))).filter((c) => c.fields.length > 0);
  }
  override numberOf(raw: Uint8Array): Version | null { return parseVersion(envelope(raw, this.who).version); }
  part(raw: Uint8Array, current: TenantNames): Parts {
    const content = envelope(raw, this.who).content;
    if (!isObj(content) || !isObj(content.groups)) throw new Unreadable("config is not { groups }");
    const leases = memberLeases(content.groups, current, "config group");
    const fields: Record<string, Json> = {};
    for (const [k, v] of Object.entries(content)) if (k !== "groups") fields[k] = v;
    return { fields, leases };
  }
  join(parts: Parts, needs: Version | null): Uint8Array {
    return sealEnvelope(needs, { ...(parts.fields as Obj), groups: memberTable(parts.leases) });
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
/** 一张键的表（视图、AppState）：一个模块的文件；里面的每个子模块是它的成员，子模块的字段 = 它登记的、住文件的键；一个键的值 = { scope: 值 }。
 *  读出来、交去写的值 = 不分子模块的一张表 { 键: { scope: 值 } }（工作台的键的表不认识子模块）。 */
class KeysClient extends Client<Uint8Array, Obj> {
  readonly who: string;
  readonly version: Version;
  override readonly tenants: readonly ValuesMember[];
  constructor(who: string, submodules: readonly WorkbenchSubmodule[], v: Version) {
    super(); this.who = who; this.version = v;
    this.tenants = submodules.map((m) => new ValuesMember(m.name, m.version, m.keys.filter((k) => k.home === "file").map((k) => k.name))).filter((c) => c.fields.length > 0);
  }
  override numberOf(raw: Uint8Array): Version | null { return parseVersion(envelope(raw, this.who).version); }
  part(raw: Uint8Array, current: TenantNames): Parts {
    const content = envelope(raw, this.who).content;
    if (!isObj(content)) throw new Unreadable(`${this.who} is not a dictionary`);
    // 没有 submodules 这一格 = 一个子模块都没写（更老的 minor 存的）：每个子模块照默认
    const table = Object.prototype.hasOwnProperty.call(content, "submodules") ? content.submodules : {};
    if (!isObj(table)) throw new Unreadable(`${this.who}: submodules is not a dictionary`);
    const fields: Record<string, Json> = {};
    for (const [k, v] of Object.entries(content)) if (k !== "submodules") fields[k] = v;
    return { fields, leases: memberLeases(table, current, `${this.who} submodule`) };
  }
  join(parts: Parts, needs: Version | null): Uint8Array { return sealEnvelope(needs, { ...(parts.fields as Obj), submodules: memberTable(parts.leases) }); }
  read(parts: ReadParts): Obj {
    const out: Record<string, Json> = {};
    for (const t of parts.tenants.values()) Object.assign(out, t.value as Obj);
    return out;
  }
  write(value: Obj): Written {
    return { fields: {}, tenants: this.tenants.map((m) => ({ place: m.who, who: m.who, value: Object.fromEntries(m.fields.map((k) => [k, value[k] ?? {}])) })), needs: this.version };
  }
}

const HEADER = "workbench.json";
/** 工作台：占 workbench/。它自己的头 workbench.json 里是它自己的号；一个模块一个文件 <模块>.json，原样交给那个模块。 */
class WorkbenchClient extends Client<ReadonlyMap<string, Uint8Array>, WorkbenchStored> {
  readonly who = "catsup_workbench";
  readonly version = version(1, 0, 0);
  override readonly tenants: readonly AnyClient[];
  constructor(modules: readonly AnyClient[]) { super(); this.tenants = modules; }
  override numberOf(raw: ReadonlyMap<string, Uint8Array>): Version | null {
    const head = raw.get(HEADER);
    if (head === undefined) throw new Unreadable(`no workbench/${HEADER}`);
    return parseVersion(envelope(head, HEADER).workbench);
  }
  part(raw: ReadonlyMap<string, Uint8Array>, current: TenantNames): Parts {
    const leases: Lease[] = [], fields: Record<string, Json> = {};
    for (const [k, v] of Object.entries(envelope(raw.get(HEADER)!, HEADER))) if (k !== "workbench") fields[k] = v;
    const module = (path: string): string | null => /^([^/]+)\.json$/.exec(path)?.[1] ?? null;
    // 模块的名字（文件名）照改名和退役的表换成现在的；这一格占哪里跟着现在的名字
    const now = current([...raw.keys()].flatMap((path) => { const m = path === HEADER ? null : module(path); return m === null ? [] : [m]; }));
    for (const [path, bytes] of raw) {
      if (path === HEADER) continue;
      const m = module(path);
      if (m === null) leases.push({ place: path, who: "", raw: bytes });   // 不是 <模块>.json 的：没人认领，字节原样带着
      else leases.push({ place: `${now(m)}.json`, who: now(m), raw: bytes });
    }
    return { fields, leases };
  }
  join(parts: Parts, needs: Version | null): ReadonlyMap<string, Uint8Array> {
    const out = new Map<string, Uint8Array>([[HEADER, utf8.encode(JSON.stringify({ workbench: formatVersion(needs!), ...(parts.fields as Obj) }))]]);
    for (const l of parts.leases) out.set(l.place, l.raw as Uint8Array);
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

const VIEW = "view", APP_STATE = "app_state", CONFIG = "config";
/** 视图这个模块的号。1.1.0（2026-12-07，Claude Opus 5.5）：加了层级窗口展开着哪些、合不合成一行两个键（minor：老程序读得懂别的键、这两个带着）。
 *  1.2.0（2026-12-09，Claude Opus 5.5）：加了浮窗开没开、摆在哪（float_window）。
 *  1.3.0（2026-12-10，Claude Fable 5.2；画风工单第 1 刀）：键分进子模块，每个子模块自己的号（./keys.ts）。从这一版起，加键、改一个键的意思升的是那个子模块的号；
 *  视图自己的号只在 view.json 自己的样子（子模块的表之外）变了的时候升。不升 major 的依据（user 2026-12-03 定的三个数：minor =「会丢东西，看不见之类的」，
 *  major =「会导致重大安全事故」；user 2026-12-07 说视图的数据「版本错误丢了就丢了，不敏感」）：老文件的视图照默认开一次，属于 minor；
 *  升 major 的话老的 view.json 拒读带着、占着这一格，这份文件之后新的视图写不进去。 */
const VIEW_VERSION = version(1, 3, 0);
/** AppState 这个模块的号。1.1.0（2026-12-10，同上）：键分进子模块。 */
const APP_STATE_VERSION = version(1, 1, 0);
/** 工作台在容器里占的目录。 */
export const WORKBENCH_PLACE = "workbench/";
/** 工作台的客户（交给容器转租）。keys = 工作台登记的配置组和视图、AppState 的子模块。 */
export function workbenchClient(keys: { readonly config: readonly ConfigGroupDecl[]; readonly view: readonly WorkbenchSubmodule[]; readonly appState: readonly WorkbenchSubmodule[] }): AnyClient {
  return new WorkbenchClient([new ConfigClient(keys.config, "file"), new KeysClient(VIEW, keys.view, VIEW_VERSION), new KeysClient(APP_STATE, keys.appState, APP_STATE_VERSION)]);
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

/** 配置里住本机的那一家：把一格本机键值（读出、写进一个 JSON）接成配置要的小口。那一格里存的 = 配置这个模块的文件的样子 { version, content }。
 *  版本不对的（号这个程序不认识、读不出来）= 照默认，那一格不动（之后也不往里写），onNotice 说一句。坏了的 = 照默认，说一句，下次写的时候换成这一版的。
 *  大号比这个程序老的（older-major）= 照默认，不说，下次写的时候换成这一版的（user 2026-12-11：「不回退号，然后也不用说，因为只有我一个人的设备，我又还没有正式开始用，然后它也不是作品，而只是一些看法」）。
 *  带着的（不认识的配置组、键）写的时候原样放回。 */
export function deviceConfigPort(cell: { read(): Json | null; write(stored: Json): void }, groups: readonly ConfigGroupDecl[], onNotice: (notices: readonly Notice[], damaged: readonly Damaged[]) => void): ConfigDevicePort {
  const client = new ConfigClient(groups, "device");
  let carried: Carried | undefined, notMine = false;
  return {
    read() {
      const j = cell.read();
      if (j === null) return null;
      const r = open(client, { raw: utf8.encode(JSON.stringify(j)) });
      if (r.kind !== "opened") {
        // 整格没读：坏了的、大号比这个程序老的 = 以后换成这一版的；别的版本不对的 = 那一格不动
        const older = r.kind === "cannot-open" && !r.damaged && r.cause.kind === "older-major";
        notMine = !(r.kind === "cannot-open" && (r.damaged || older));
        if (r.kind === "cannot-open" && !older) onNotice([r.cause], []);
        return null;
      }
      carried = r.carried;
      if (r.notices.length || r.damaged.length) onNotice(r.notices, r.damaged);
      return r.value;
    },
    write(values) {
      if (notMine) return;
      const out = save(client, values, carried);
      cell.write(JSON.parse(new TextDecoder().decode(out.raw)) as Json);
    },
  };
}
