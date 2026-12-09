// src/user-space/workbench/files.ts —— 工作台存进文件的样子：工作台、它的三个模块、每个配置组，各是文件协议里的一个客户（上岸表第 133、165 件）。
// created 2026-12-03 by Claude Fable 5.2。rewritten 同日（上岸表第 165 件）：原来每个模块、每个配置组各一个整数的拍子、各自比大小，
//   现在都是 src/backward-compatibility 的客户，号是三个数；这个文件里没有任何版本的判断。大局图 = ai-docs/golden/文件契约.svg。
// user 定的：2026-11-20「工作台（视角、工具、面板）归壳。存盘时壳递给装包的函数，写进 workbench/。不进工件，不能撤销，不标脏。」；
//   2026-12-02 夜「工作台不建议一个uber json，也许是一个专门的文件夹，然后不同模块有自己的版本拍子」；分成配置、视图、AppState 三个文件，12-02 深夜「先这样分」；
//   2026-12-03「拍板。不认识的带着。……然后不认识的字段也都带着」。
// 这个文件是「每个模块叫什么文件名、是谁、现在的号、文件里长什么样」的唯一主人。转租的链：
//   容器 → 工作台（占 workbench/）→ 配置（config.json）→ 一个配置组
//                                 → 视图（view.json）、AppState（app-state.json）
// 存的样子（号归客户自己管，user 2026-12-04：每个客户的号写在自己的内容里；上岸表第 171 件）：
//   workbench/workbench.json  { "workbench": 工作台自己的号 }
//   workbench/<模块>.json     { "version": 这个模块自己的号, "content": 模块的内容 }
//   配置的内容                { "groups": { 配置组: { "version": 号, "values": { 键: 值 } } } }   住文件的键全部明写。
//                             配置组是配置里的成员（小到没有自己的头）：它的号写在配置的这张表里，配置只保管、不解释。
//   视图、AppState 的内容     { 键: { scope: 值 } }                                                 登记的键全部明写（没有值 = {}）
// 读的规矩（都由 src/backward-compatibility 的 open 办）：
//   · 文件不在 = 这个模块照默认。
//   · 版本不对的（号这个程序不认识、号读不出来）模块 / 配置组、不认识的模块、配置组、键 = 拒读，原样带着；这个模块 / 配置组照默认，别的照读；
//     存的时候带着的原样写回，它那一格这一版不写。
//   · 坏了的（号对得上、内容不是这一版写得出来的样子）模块 / 配置组 = 不读、不带着，照默认，说一句；存的时候换成这一版的。
//   · 值不合法 = 只这一格不读、照默认（交回一条，叫的人说一句）；不替人修。
// 本机那一家（配置里住本机的键）用同一个配置的客户：deviceConfigPort。
import { Client, Unreadable, formatVersion, open, parseVersion, save, version, type AnyClient, type Carried, type Damaged, type Lease, type Notice, type Parts, type ReadParts, type TenantNames, type Version, type Written } from "../../backward-compatibility/index.ts";
import type { Json, Workbench, WorkbenchKey } from "./index.ts";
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

/** 一个配置组：配置里的成员（号在配置的表里）；字段 = 住这个家的键。 */
class ConfigGroupClient extends Client<Json, Readonly<Record<string, unknown>>> {
  readonly who: string;
  readonly version: Version;
  override readonly numberFrom = "landlord" as const;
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
/** 配置（一个家的那一份）：一个模块的文件；里面的每个配置组是它的成员。 */
class ConfigClient extends Client<Uint8Array, ConfigValues> {
  readonly who = "config";
  readonly version = version(1, 0, 0);
  override readonly tenants: readonly AnyClient[];
  constructor(groups: readonly ConfigGroupDecl[], home: ConfigHome) {
    super();
    this.tenants = groups.map((g) => new ConfigGroupClient(g, home)).filter((c) => c.fields.length > 0);
  }
  override numberOf(raw: Uint8Array): Version | null { return parseVersion(envelope(raw, this.who).version); }
  part(raw: Uint8Array, current: TenantNames): Parts {
    const content = envelope(raw, this.who).content;
    if (!isObj(content) || !isObj(content.groups)) throw new Unreadable("config is not { groups }");
    const leases: Lease[] = [], now = current(Object.keys(content.groups));   // 配置组的名字照改名和退役的表换成现在的
    for (const [was, e] of Object.entries(content.groups)) {
      const name = now(was);
      if (!isObj(e) || Object.keys(e).some((k) => k !== "version" && k !== "values") || !Object.prototype.hasOwnProperty.call(e, "values")) throw new Unreadable(`config group ${name} is not { version, values }`);
      // 配置组的号在配置的这张表里：有这一行就得读得成三个数；没有这一行 = 不知道是哪一版
      const v = Object.prototype.hasOwnProperty.call(e, "version") ? parseVersion(e.version) : null;
      if (Object.prototype.hasOwnProperty.call(e, "version") && v === null) throw new Unreadable(`config group ${name}: version is not a version`);
      leases.push({ place: name, who: name, version: v, raw: e.values });
    }
    const fields: Record<string, Json> = {};
    for (const [k, v] of Object.entries(content)) if (k !== "groups") fields[k] = v;
    return { fields, leases };
  }
  join(parts: Parts, needs: Version | null): Uint8Array {
    const groups: Record<string, Json> = {};
    for (const l of parts.leases) groups[l.place] = l.version == null ? { values: l.raw as Json } : { version: formatVersion(l.version), values: l.raw as Json };
    return sealEnvelope(needs, { ...(parts.fields as Obj), groups });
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
/** 一张键的表（视图、AppState）：一个模块的文件；字段 = 登记的、住文件的键；一个键的值 = { scope: 值 }。 */
class KeysClient extends Client<Uint8Array, Obj> {
  readonly who: string;
  readonly version: Version;
  override readonly fields: readonly string[];
  constructor(who: string, keys: readonly WorkbenchKey<unknown>[], v: Version) { super(); this.who = who; this.version = v; this.fields = keys.filter((k) => k.home === "file").map((k) => k.name); }
  override numberOf(raw: Uint8Array): Version | null { return parseVersion(envelope(raw, this.who).version); }
  part(raw: Uint8Array): Parts {
    const content = envelope(raw, this.who).content;
    if (!isObj(content)) throw new Unreadable(`${this.who} is not a dictionary of keys`);
    return { fields: content, leases: [] };
  }
  join(parts: Parts, needs: Version | null): Uint8Array { return sealEnvelope(needs, parts.fields as Obj); }
  read(parts: ReadParts): Obj { return parts.fields as Obj; }
  write(value: Obj): Written { return { fields: Object.fromEntries(this.fields.map((k) => [k, value[k] ?? {}])), tenants: [], needs: this.version }; }
}

const HEADER = "workbench.json";
/** 工作台：占 workbench/。它自己的头 workbench.json 里是它自己的号；一个模块一个文件 <模块>.json，原样交给那个模块。 */
class WorkbenchClient extends Client<ReadonlyMap<string, Uint8Array>, WorkbenchStored> {
  readonly who = "catsup-workbench";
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

const VIEW = "view", APP_STATE = "app-state", CONFIG = "config";
/** 视图这个模块的号。1.1.0（2026-12-07，Claude Opus 5.5）：加了层级窗口展开着哪些、合不合成一行两个键（minor：老程序读得懂别的键、这两个带着）。
 *  1.2.0（2026-12-09，Claude Opus 5.5）：加了浮窗开没开、摆在哪（float_window）。 */
const VIEW_VERSION = version(1, 2, 0);
/** 工作台在容器里占的目录。 */
export const WORKBENCH_PLACE = "workbench/";
/** 工作台的客户（交给容器转租）。keys = 工作台登记的那三组键。 */
export function workbenchClient(keys: { readonly config: readonly ConfigGroupDecl[]; readonly view: readonly WorkbenchKey<unknown>[]; readonly appState: readonly WorkbenchKey<unknown>[] }): AnyClient {
  return new WorkbenchClient([new ConfigClient(keys.config, "file"), new KeysClient(VIEW, keys.view, VIEW_VERSION), new KeysClient(APP_STATE, keys.appState, version(1, 0, 0))]);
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
        // 整格没读：坏了的 = 以后换成这一版的；版本不对的 = 那一格不动
        notMine = !(r.kind === "cannot-open" && r.damaged);
        if (r.kind === "cannot-open") onNotice([r.cause], []);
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
