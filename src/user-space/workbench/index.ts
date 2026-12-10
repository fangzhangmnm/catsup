// src/user-space/workbench/index.ts —— 工作台：壳的一张键的登记表（大刀第三十九刀；user 1.273 / 1.386 / 1.699：工作台归壳，差不多就是一张键的表）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。施工单 ai-docs/20261121-big-knife-workorder.md「第三十九刀」。
// 规矩（施工单照 user 定的）：
//   · 不在工件里、不进撤销、不标脏；三个家 = 文件 / 设备 / 素材库（home）。这一刀只有「文件」那一家，而且只在内存里（持久化放工具之后，user 1.714）：
//     exportFile / importFile 是以后存进文件、读出来的那个口，这一刀没人调。设备、素材库两家没接。
//   · 键按「哪个编辑器场景」分开记（scope = 编辑器场景的 GUID；user 1.717「相机和当前工具都归文件，包括编辑模式和在哪个层次里面」）。
//     「在哪个层次」不在这里：它在编辑器场景的 view_layer.active_path 里。
//   · 界面不拿东西：谁要知道变了，开一个 cursor，在同步点 take()；交回变了的「键名@scope」，没变 = null。
//   · importFile 读到形状不对的键 = 那一格回到 initial；不修、不抛（修文件归人，文件就是语义）。不认识的键名不读。
//     2026-12-03（上岸表第 133 件，Claude Fable 5.2）：没读的每一样交回一条（哪个键、为什么），叫的人说一句。
// 这一层只认识键：不认识相机、工具、document（它们的意思归登记键的那一方，键在 keys.ts）。
// 2026-12-01（上岸表第 125 件，Claude Fable 5.2；user 12-01：配置「是工作台里的一个顶层对象」、「叫【视图】 view」、「第三个workbench里面的东西，【AppState】」）：
//   工作台 = 三个顶层对象 config（配置）/ view（视图）/ appState（AppState），每个是一张自己的键的表（KeyStore，形状就是原来的整张表）。
//   「在哪个层次」从这一天起住在视图里（键 active_path），不在编辑器场景里；上面第 7 行那一句是 11-26 的样子。
//   配置那一张的形状（配置组、版本拍子）归 UX 表第 35 件，这里原样放着。
// 2026-12-02（UX 表第 35 件，Claude Opus 5.5）：配置换成 ./config.ts（配置组 + 键 + 值、只存改过的、每组一个版本拍子、文件和本机两家）；
//   视图、AppState 照旧是下面这张键的表（KeyStore）。
// 2026-12-03（上岸表第 133、165 件，Claude Fable 5.2）：三个顶层对象存进文件的样子（文件名、是谁、现在的号）在 ./files.ts；
//   不认识的键由 ./files.ts 的客户带着，到不了下面的 importFile。
// 2026-12-10（画风工单第 1 刀，Claude Fable 5.2）：视图、AppState 的键分进子模块（WorkbenchSubmodule），每个子模块自己的号；
//   子模块只管存进文件时分成几格、各是哪一版（./files.ts）。下面这张键的表照旧不分子模块：读写一个键不用知道它在哪个子模块里。
import type { Version } from "../../backward-compatibility/index.ts";
import { openConfig, type Config, type ConfigDevicePort, type ConfigDropped, type ConfigGroupDecl } from "./config.ts";

/** 键的值：普通的 JSON（存文件时原样写出去）。 */
export type Json = null | boolean | number | string | readonly Json[] | { readonly [k: string]: Json };
export type Home = "file" | "device" | "library";
export interface WorkbenchKey<T> {
  readonly name: string;
  readonly home: Home;
  readonly initial: T;
  check(v: unknown): v is T;
}
/** 视图、AppState 里的一个子模块：一组一起升号的键。name = 存进文件的名字；version = 这个子模块现在的号（三个数的意思照文件协议：
 *  加键 = minor；改一个键的意思又不换名字 = 换新名字，或者升 major——升了 major，老文件里的这个子模块拒读、带着，别的子模块照读）。 */
export interface WorkbenchSubmodule {
  readonly name: string;
  readonly version: Version;
  readonly keys: readonly WorkbenchKey<unknown>[];
}
/** 读存着的时候没读的一样：哪个键（带 scope 的写「键@scope」；整份 = ""）、为什么。 */
export interface KeyDropped { readonly key: string; readonly why: string }
export interface WorkbenchCursor { take(): readonly string[] | null; close(): void }
export interface KeyStore {
  get<T>(key: WorkbenchKey<T>, scope?: string): T;
  set<T>(key: WorkbenchKey<T>, value: T, scope?: string): void;
  cursor(): WorkbenchCursor;
  exportFile(): Json;
  /** 住文件的格整份换成读进来的（null = 全照 initial）；交回没读的。 */
  importFile(j: Json): readonly KeyDropped[];
}

const NO_SCOPE = "";
const tag = (name: string, scope: string): string => (scope === NO_SCOPE ? name : `${name}@${scope}`);

/** 工作台：三个顶层对象。配置 = 配置组 + 键 + 值；视图、AppState 各是一张键的表。 */
export interface Workbench { readonly config: Config; readonly view: KeyStore; readonly appState: KeyStore }
export function openWorkbench(keys: { readonly config: readonly ConfigGroupDecl[]; readonly view: readonly WorkbenchSubmodule[]; readonly appState: readonly WorkbenchSubmodule[] },
  opts: { readonly device?: ConfigDevicePort; readonly onDeviceDropped?: (dropped: readonly ConfigDropped[]) => void } = {}): Workbench {
  for (const submodules of [keys.view, keys.appState]) {
    const subs = submodules.map((m) => m.name);
    for (const n of subs) if (subs.indexOf(n) !== subs.lastIndexOf(n)) throw new Error(`workbench: submodule "${n}" registered twice`);
  }
  const view = keys.view.flatMap((m) => m.keys), appState = keys.appState.flatMap((m) => m.keys);
  const names = [...view, ...appState].map((k) => k.name);
  for (const n of names) if (names.indexOf(n) !== names.lastIndexOf(n)) throw new Error(`workbench: key "${n}" registered twice`);
  return Object.freeze({ config: openConfig(keys.config, opts), view: openKeyStore(view), appState: openKeyStore(appState) });
}
export function openKeyStore(keys: readonly WorkbenchKey<unknown>[]): KeyStore {
  const byName = new Map<string, WorkbenchKey<unknown>>();
  for (const k of keys) {
    if (byName.has(k.name)) throw new Error(`workbench: key "${k.name}" registered twice`);
    if (!k.check(k.initial)) throw new Error(`workbench: key "${k.name}": initial does not pass its own check`);
    byName.set(k.name, k);
  }
  const values = new Map<string, Map<string, unknown>>();   // 键名 → scope → 值（没写过的格 = initial）
  const cursors = new Set<Set<string>>();
  const known = (key: WorkbenchKey<unknown>): WorkbenchKey<unknown> => {
    const k = byName.get(key.name);
    if (k !== key) throw new Error(`workbench: key "${key.name}" is not registered here`);
    return k;
  };
  const changed = (name: string, scope: string): void => { const t = tag(name, scope); for (const c of cursors) c.add(t); };
  const put = (name: string, scope: string, v: unknown): void => {
    let m = values.get(name);
    if (!m) values.set(name, (m = new Map()));
    m.set(scope, v);
    changed(name, scope);
  };
  return {
    get<T>(key: WorkbenchKey<T>, scope = NO_SCOPE): T {
      known(key as WorkbenchKey<unknown>);
      const m = values.get(key.name);
      return (m && m.has(scope) ? m.get(scope) : key.initial) as T;
    },
    set<T>(key: WorkbenchKey<T>, value: T, scope = NO_SCOPE): void {
      known(key as WorkbenchKey<unknown>);
      if (!key.check(value)) throw new Error(`workbench: key "${key.name}": value does not pass its check`);
      put(key.name, scope, value);
    },
    cursor() {
      const pending = new Set<string>();
      cursors.add(pending);
      let open = true;
      return {
        take() {
          if (!open) throw new Error("workbench cursor: closed");
          if (!pending.size) return null;
          const out = [...pending].sort();
          pending.clear();
          return out;
        },
        close() { open = false; cursors.delete(pending); pending.clear(); },
      };
    },
    exportFile(): Json {
      const out: Record<string, Record<string, Json>> = {};
      for (const k of byName.values()) {
        if (k.home !== "file") continue;
        const m = values.get(k.name);
        if (!m || !m.size) continue;
        const row: Record<string, Json> = {};
        for (const [s, v] of [...m].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) row[s] = v as Json;
        out[k.name] = row;
      }
      return out;
    },
    importFile(j: Json): readonly KeyDropped[] {
      const dropped: KeyDropped[] = [];
      const rows = j !== null && typeof j === "object" && !Array.isArray(j) ? (j as { readonly [k: string]: Json }) : {};
      if (rows !== j && j !== null) dropped.push({ key: "", why: "存着的不是一张表，整份没读" });
      for (const name of Object.keys(rows)) {
        const k = byName.get(name);
        if (!k) dropped.push({ key: name, why: "不认识这个键" });
        else if (k.home !== "file") dropped.push({ key: name, why: "这个键不住文件" });
      }
      for (const k of byName.values()) {
        if (k.home !== "file") continue;
        const old = values.get(k.name);
        if (old) for (const s of old.keys()) changed(k.name, s);   // 换文件 = 这一家的旧格全作废
        values.delete(k.name);
        const row = rows[k.name];
        if (row === undefined) continue;
        if (row === null || typeof row !== "object" || Array.isArray(row)) { dropped.push({ key: k.name, why: "存的样子不对，照默认" }); continue; }
        for (const [s, v] of Object.entries(row as { readonly [k: string]: Json })) {
          if (k.check(v)) put(k.name, s, v);
          else dropped.push({ key: tag(k.name, s), why: "值的样子不对，照默认" });   // 形状不对 = 不读，照 initial；不修不抛
        }
      }
      return dropped;
    },
  };
}
