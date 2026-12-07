// src/user-space/interaction/object-window.ts —— 物件设置窗口的内容：盯着谁、读出来排成几节字段、改了一格落成哪条命令。
// created 2026-12-07 by Claude Fable 5.2（UX 表第 58 件）。讨论 ai-docs/talks/20261207-object-settings-window-survey.md。
// 和清单（lists/）、马后炮模块（last-step-edit.ts）并排：带规则，所以住交互；界面那一侧只画 display.object、原样交回 set / act（ui-interface.ts）。
// 每样知识的主人：
//   · 盯着谁 = 这里的一个显式的指针（user 10-28 定的「一个窗口只盯一个指针」「选窗要说明选择的是哪个object」）：默认 = 现在在的这一层（跟着换层走）；
//     右键一个部件「物件设置」= 换成那一份部件；右键空处「物件设置」= 回到现在在的这一层。指针不跟着选区变：锁定选择的东西点不中、藏起和锁定选择会把它从选区里拿掉，
//     窗口要是跟着选区走就没法在这里解开（user 12-07：「锁定、解锁主要落在这里」）。指针是这扇窗的视图态：不进撤销、不进文件、不写选区（同 12-07「不清，只是不看」的思路）。
//     盯着的那一份不在了（删了、挪走了）= 这一刻照现在在的这一层显示，指针留着；它回来（撤销）= 又是它。
//   · 一个物件在数据里是两样：一份部件（藏起、锁定、锁定选择、摆放是这一份的覆盖）和它摆的定义（名字、被摆了几份）。根只有定义，「这一份」的几节不出。
//   · 名字的读法、改名的写法 = asset-name.ts（和层级清单共用）。
//   · 藏起、锁定、锁定选择怎么写（写这一份的覆盖；藏起、锁定选择顺手从 Selection 拿掉）= 「选」的 partFlagCalls（和层级窗口行尾的格子、H 键共用）。
//   · 摆放的数怎么读 = 部件和展开（effectiveProperty、parseTransform）；怎么写进那一块 = 部件引擎的 part.setPlacement（给了哪一样换哪一样，旋转照给的轴和角度原样存）。
//   · 被摆了几份 = 依赖图：指着这个定义的那几样东西的部件清单里，摆它的有几项。做成唯一 = 部件引擎的 part.makeUnique。
// 改 = 写这一份的覆盖（和层级的眼睛一样）。「还原成定义的」「改定义自己的」没做：user 12-07 说 parts 的 override 制度要再想。
// 图层（property layer）那一格没做：新程序里还没有建层、列出层的地方（清单那扇窗以后的一页）；到那时这里加一格。
// 现在只有「物体」一页、几节写在这个文件里；第二家要往这扇窗里交一节的时候再开登记的口（user 11-13：「每个类型会汇报说它有哪些功能」；11-29：「以后有第二个用户了再做」）。
import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Call, Json } from "../../document-model/undo/index.ts";
import type { DepReads } from "../../document-model/dependency/index.ts";
import { HIDDEN, LOCKED, SELECT_LOCKED, effectiveProperty, hiddenOf, lockedOf, partsOf, selectLockedOf, type InstancedObjects } from "../../document-model/expansion/index.ts";
import { TRANSFORM, parseTransform } from "../../document-model/expansion/placement.ts";
import { readEditorScene } from "../../../lib/editor-scene/index.ts";
import { partFlagCalls } from "../../systems/select/index.ts";
import type { FieldDef, NumberOption, OptionValue } from "../../controller/tool-options.ts";
import { OBJECT_GROUP, OBJECT_PAGES, OBJECT_PAGE_KEY, type InteractionActionItem, type ObjectField, type ObjectSection, type ObjectWindowDisplay } from "./ui-interface.ts";
import { assetIcon, assetLabel, assetName, renameAsset } from "./asset-name.ts";

export interface ObjectWindowDeps {
  readonly doc: { readonly reader: AssetReader; readonly dependency: DepReads; instances(root: Guid): InstancedObjects; subscribeChanges(want: { readonly json?: boolean; readonly tables?: boolean }): { take(): unknown; close(): void } };
  readonly scene: Guid;
  /** 现在在哪一层（工作台的视图）。 */
  layerPath(): readonly string[];
  /** 跑一串调用 = 一步；交回跑没跑（被拒 = false）。done = 做成了说的那一句。 */
  step(calls: readonly Call[], label: string, o?: { readonly done?: string }): boolean;
  say(text: string): void;
  refuse(text: string): void;
  /** 做成唯一要一个新的 GUID；不给 = crypto.randomUUID。 */
  newGuid?(): Guid;
}
export interface ObjectWindow {
  readonly open: boolean;
  setOpen(on: boolean): void;
  /** 换成盯着 Active Selection 那一份部件（右键点在部件上「物件设置」：弹菜单之前它已经是 Active），并且开窗。这一层没有 Active 的部件 = 说一句、不动。 */
  pointActive(): void;
  /** 换成盯着现在在的这一层（右键空处「物件设置」），并且开窗。 */
  pointLayer(): void;
  /** 上游（文档、现在在哪一层）或者自己的状态从上次问过以后变过没有。 */
  changed(): boolean;
  /** 这一刻的样子；窗没开着 = null。 */
  display(): ObjectWindowDisplay | null;
  /** 改了一格（key = 那一格的 key，或者 OBJECT_PAGE_KEY = 换一页）。 */
  set(key: string, value: OptionValue): void;
  /** 点了窗里的一个钮；不是这扇窗的 id = false。 */
  act(id: string): boolean;
  close(): void;
}

/** 窗里的钮交回的 id。 */
export const OBJECT_MAKE_UNIQUE = "object.makeUnique";

type Pointer = { readonly kind: "layer" } | { readonly kind: "part"; readonly path: readonly string[] };
/** 这一刻盯着的那一个：path = 从根下来的部件 GUID（[] = 根）；owner、part = 它是谁的哪一项部件（根 = null）；asset = 它摆的定义；layer = 指针是「现在在的这一层」。 */
interface Subject { readonly path: readonly string[]; readonly asset: Guid; readonly owner: Guid | null; readonly part: string | null; readonly layer: boolean }

const same = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((x, i) => x === b[i]);
const DEG = Math.PI / 180;
/** 度数收到九位小数：人打的 45 度经弧度绕一圈回来还是 45（要求总账 1.29）。 */
const cleanDeg = (rad: number): number => Math.round((rad / DEG) * 1e9) / 1e9;
const num = (label: string, o: Partial<NumberOption>): FieldDef => ({ kind: "number", label, def: 0, min: -1e7, max: 1e7, step: 0.01, scope: "session", ...o });
const LENGTH = (label: string): FieldDef => num(label, { quantity: { q: "length" } });
const AXIS = (label: string): FieldDef => num(label, { step: 0.001 });
const ANGLE: FieldDef = num("角度", { quantity: { q: "angle" }, step: 5 * DEG });
const FACTOR = (label: string): FieldDef => num(label, { def: 1, quantity: { q: "factor" }, step: 0.1 });
/** 这一份的三格：哪个 property、怎么读、格子上叫什么；点了这一步叫什么、做完说什么（[开, 关]）。 */
const FLAGS = [
  { key: "hidden", flag: HIDDEN, read: hiddenOf, label: "藏起", step: ["藏起来", "显示"], did: ["藏起了", "显示了"] },
  { key: "locked", flag: LOCKED, read: lockedOf, label: "锁定", step: ["锁上", "解锁"], did: ["锁上了", "解锁了"] },
  { key: "selectLocked", flag: SELECT_LOCKED, read: selectLockedOf, label: "锁定选择", step: ["锁定选择", "解开锁定选择"], did: ["锁定了选择：", "解开了锁定选择："] },
] as const;
const POS_KEYS = ["px", "py", "pz"], AXIS_KEYS = ["ax", "ay", "az"], SCALE_KEYS = ["sx", "sy", "sz"], XYZ = ["X", "Y", "Z"];
const ANGLE_KEY = "angle", NAME_KEY = "name";

export function openObjectWindow(d: ObjectWindowDeps): ObjectWindow {
  const { doc, scene } = d;
  const dc = doc.subscribeChanges({ json: true });
  dc.take();
  let isOpen = false, dirty = true, shown: ObjectWindowDisplay | null = null;
  let pointer: Pointer = { kind: "layer" };
  let page: string = OBJECT_PAGES[0].id;
  /** 上次看到的「现在在哪一层」。 */
  let layerSeen: readonly string[] | null = null;

  /** 这一刻盯着的那一个。盯着的那一份部件不在了 = 照现在在的这一层（指针不动）。读不出场景、现在这一层走不通 = null。 */
  function subject(): Subject | null {
    const sc = readEditorScene(doc.reader, scene);
    if (!sc) return null;
    const t = doc.instances(sc.root);
    const at = (path: readonly string[], layer: boolean): Subject | null => {
      const id = t.instance(path);
      if (id === undefined) return null;
      const parent = t.parent(id);
      return { path, asset: t.asset(id), owner: parent === null ? null : t.asset(parent), part: t.part(id), layer };
    };
    return (pointer.kind === "part" ? at(pointer.path, false) : null) ?? at(d.layerPath(), true);
  }
  /** 这个定义被几项部件摆着（依赖图里指着它的那几样东西的部件清单里数）。 */
  function placedCount(asset: Guid): number {
    let n = 0;
    for (const r of doc.dependency.usedBy(asset)) {
      const L = partsOf(doc.reader, r.guid);
      if (L !== "unreadable") for (const it of L) if (it.asset.ref === asset) n++;
    }
    return n;
  }
  /** 这一份现在用的那一块摆放读出来（没写的那一样照不挪、不转、不缩）；读不懂 = null。 */
  function placement(s: Subject): { position: number[]; axis: number[]; angle: number; scale: number[] } | null {
    const block = effectiveProperty(doc.reader, s.owner, s.part, s.asset, TRANSFORM);
    const t = block === undefined ? {} : parseTransform(block);
    if (!t) return null;
    return { position: [...(t.position ?? [0, 0, 0])], axis: [...(t.rotation?.axis ?? [0, 0, 1])], angle: t.rotation?.angle ?? 0, scale: [...(t.scale ?? [1, 1, 1])] };
  }

  function build(): ObjectWindowDisplay | null {
    const s = subject();
    if (!s) return { page, who: "读不出这个场景", icon: "object", sections: [] };
    const field = (key: string, def: FieldDef, value: OptionValue): ObjectField => ({ group: OBJECT_GROUP, key, def, value });
    const label = assetLabel(doc.reader, s.asset), n = placedCount(s.asset), isPart = s.owner !== null && s.part !== null;
    const who = s.layer ? (s.path.length ? `现在在的这一层：「${label}」` : `最外面一层：「${label}」`) : `部件「${label}」`;
    const unique: InteractionActionItem[] = isPart && n > 1 ? [{ id: OBJECT_MAKE_UNIQUE, label: "做成唯一", icon: "make-unique", hint: "这一份换成一个新的定义，和别的几份分开" }] : [];
    const sections: ObjectSection[] = [{
      id: "definition", title: null,
      fields: [field(NAME_KEY, { kind: "text", label: "名字", placeholder: s.asset.slice(0, 4) }, assetName(doc.reader, s.asset) ?? "")],
      items: unique,
      note: n > 1 ? `这个定义被摆了 ${n} 份：改名、改它里面的东西，每一份一起变` : n === 1 ? "这个定义被摆了 1 份" : null,
    }];
    if (isPart) {
      sections.push({ id: "flags", title: "这一份", items: [], note: null,
        fields: FLAGS.map((f) => field(f.key, { kind: "bool", label: f.label, def: false, scope: "session" }, f.read(effectiveProperty(doc.reader, s.owner, s.part, s.asset, f.flag)))) });
      const pl = placement(s);
      if (!pl) sections.push({ id: "placement", title: "摆放", fields: [], items: [], note: "这一份的摆放读不懂，这里改不了" });
      else sections.push(
        { id: "position", title: "位置", items: [], note: null, fields: POS_KEYS.map((k, i) => field(k, LENGTH(XYZ[i]), pl.position[i])) },
        { id: "rotation", title: "旋转（绕一根轴转一个角度）", items: [], note: null, fields: [...AXIS_KEYS.map((k, i) => field(k, AXIS(`轴 ${XYZ[i]}`), pl.axis[i])), field(ANGLE_KEY, ANGLE, pl.angle * DEG)] },
        { id: "scale", title: "缩放", items: [], note: null, fields: SCALE_KEYS.map((k, i) => field(k, FACTOR(XYZ[i]), pl.scale[i])) },
      );
    }
    return { page, who, icon: assetIcon(doc.reader, s.asset), sections };
  }

  // ---------- 改一格 ----------
  function setFlag(s: Subject, f: (typeof FLAGS)[number], on: boolean): void {
    if (s.owner === null || s.part === null) return;
    const i = on ? 0 : 1;
    d.step(partFlagCalls(doc.reader, scene, s.path.slice(0, -1), s.owner, [s.part], f.flag, on), f.step[i], { done: `${f.did[i]}「${assetLabel(doc.reader, s.asset)}」` });
  }
  function setPlacement(s: Subject, key: string, value: number): void {
    if (s.owner === null || s.part === null) return;
    const pl = placement(s);
    if (!pl) { d.refuse("这一份的摆放读不懂，没改"); return; }
    if (!Number.isFinite(value)) { d.refuse("这不是一个数，没改"); return; }
    const name = assetLabel(doc.reader, s.asset);
    let arg: { [k: string]: Json }, did: string;
    const p = POS_KEYS.indexOf(key), a = AXIS_KEYS.indexOf(key), c = SCALE_KEYS.indexOf(key);
    if (p >= 0) { if (pl.position[p] === value) return; pl.position[p] = value; arg = { position: pl.position }; did = `改了「${name}」的位置`; }
    else if (a >= 0 || key === ANGLE_KEY) {
      const angle = key === ANGLE_KEY ? cleanDeg(value) : pl.angle, axis = [...pl.axis];
      if (a >= 0) axis[a] = value;
      if (angle === pl.angle && same(axis.map(String), pl.axis.map(String))) return;
      if (axis.every((x) => x === 0)) { d.refuse("旋转的轴不能三个数都是 0，没改"); return; }
      arg = { rotation: { axis, angle } }; did = `改了「${name}」的旋转`;
    } else if (c >= 0) { if (pl.scale[c] === value) return; pl.scale[c] = value; arg = { scale: pl.scale }; did = `改了「${name}」的缩放`; }
    else return;
    d.step([{ name: "part.setPlacement", args: { owner: s.owner, parts: [s.part], placement: arg } }], "改摆放", { done: did });
  }

  return {
    get open() { return isOpen; },
    setOpen(on) { if (on === isOpen) return; isOpen = on; dirty = true; },
    pointActive() {
      const sc = readEditorScene(doc.reader, scene), lp = d.layerPath(), a = sc?.active;
      if (!a || a.length !== lp.length + 1 || !same(a.slice(0, lp.length), lp)) { d.say("物件设置：这一层没有 Active 的部件"); return; }
      pointer = { kind: "part", path: [...a] }; isOpen = true; dirty = true;
    },
    pointLayer() { pointer = { kind: "layer" }; isOpen = true; dirty = true; },
    changed() {
      const c = dc.take() !== null, lp = d.layerPath(), l = layerSeen === null || !same(layerSeen, lp);
      if (l) layerSeen = [...lp];
      if (c || l) dirty = true;
      return dirty;
    },
    display() {
      if (!isOpen) { shown = null; dirty = false; return null; }
      if (!dirty && shown) return shown;
      dirty = false;
      shown = build();
      return shown;
    },
    set(key, value) {
      dirty = true;
      if (key === OBJECT_PAGE_KEY) { if (OBJECT_PAGES.some((p) => p.id === value)) page = String(value); return; }
      const s = subject();
      if (!s) return;
      if (key === NAME_KEY) { renameAsset(doc.reader, s.asset, String(value), d); return; }
      const f = FLAGS.find((x) => x.key === key);
      if (f) { setFlag(s, f, value === true); return; }
      if (typeof value === "number") setPlacement(s, key, value);
    },
    act(id) {
      if (id !== OBJECT_MAKE_UNIQUE) return false;
      dirty = true;
      const s = subject();
      if (!s || s.owner === null || s.part === null) { d.say("做成唯一：盯着的不是一份部件"); return true; }
      d.step([{ name: "part.makeUnique", args: { owner: s.owner, parts: [s.part], guid: d.newGuid ? d.newGuid() : (crypto.randomUUID() as Guid) } }], "做成唯一", { done: `「${assetLabel(doc.reader, s.asset)}」的这一份做成了唯一的` });
      return true;
    },
    close() { dc.close(); },
  };
}
