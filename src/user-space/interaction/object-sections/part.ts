// src/user-space/interaction/object-sections/part.ts —— 物件设置窗口「物体」那一页的几节：名字和被摆了几份、这一份的藏起 / 锁定 / 锁定选择、摆放的数。
// created 2026-12-07 by Claude Fable 5.2（UX 表第 58 件写在 ../object-window.ts 里；修改器工单第 7 刀开了节的来源这个口，原样搬到这里，行为没变）。
// 每样知识的主人：
//   · 一个物件在数据里是两样：一份部件（藏起、锁定、锁定选择、摆放是这一份的覆盖）和它摆的定义（名字、被摆了几份）。根只有定义，「这一份」的几节不出。
//   · 名字的读法、改名的写法 = ../asset-name.ts（和层级清单共用）。
//   · 藏起、锁定、锁定选择怎么写（写这一份的覆盖；藏起、锁定选择顺手从 Selection 拿掉）= 「选」的 partFlagCalls（和层级窗口行尾的格子、H 键共用）。
//   · 摆放的数怎么读 = 部件和展开（effectiveProperty、parseTransform）；怎么写进那一块 = 部件引擎的 part.set_transform（给了哪一样换哪一样，旋转照给的轴和角度原样存）。
//   · 被摆了几份 = 依赖图：指着这个定义的那几样东西的部件清单里，摆它的有几项。做成唯一 = 部件引擎的 part.make_unique。
// 改 = 写这一份的覆盖（和层级的眼睛一样）。「还原成定义的」「改定义自己的」没做：user 12-07 说 parts 的 override 制度要再想。
// 图层（property layer）那一格没做：新程序里还没有建层、列出层的地方（清单那扇窗以后的一页）；到那时这里加一格。
import { uiText } from "../../../controller/ui-language.ts";
import type { Guid } from "../../../document-model/asset-workpiece/index.ts";
import type { Json } from "../../../document-model/undo/index.ts";
import { HIDDEN, LOCKED, SELECT_LOCKED, effectiveProperty, hiddenOf, lockedOf, partsOf, selectLockedOf } from "../../../document-model/expansion/index.ts";
import { TRANSFORM, parseTransform } from "../../../document-model/expansion/placement.ts";
import { partFlagCalls } from "../../../systems/select/index.ts";
import { makeUniqueCall } from "../../../systems/parts/index.ts";
import type { FieldDef, NumberOption, OptionValue } from "../../../controller/tool-options.ts";
import { OBJECT_GROUP, OBJECT_PAGES, type InteractionActionItem, type InteractionField, type InteractionSection } from "../ui-interface.ts";
import { assetLabel, assetName, renameAsset } from "../asset-name.ts";
import type { ObjectSectionSourceOf, ObjectSubject } from "./source.ts";

/** 窗里的钮交回的 id。 */
export const OBJECT_MAKE_UNIQUE = "object.makeUnique";
const ONLY_ONE = "只摆了这一份，已经是唯一的";
type Subject = ObjectSubject;

const same = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((x, i) => x === b[i]);
const DEG = Math.PI / 180;
/** 度数收到九位小数：人打的 45 度经弧度绕一圈回来还是 45（要求总账 1.29）。 */
const cleanDeg = (rad: number): number => Math.round((rad / DEG) * 1e9) / 1e9;
const num = (label: string, o: Partial<NumberOption>): FieldDef => ({ kind: "number", label, def: 0, min: -1e7, max: 1e7, step: 0.01, scope: "session", ...o });
const LENGTH = (label: string): FieldDef => num(label, { quantity: { q: "length" } });
const AXIS = (label: string): FieldDef => num(label, { step: 0.001 });
const ANGLE: FieldDef = num(uiText("角度", "Angle"), { quantity: { q: "angle" }, step: 5 * DEG });
const FACTOR = (label: string): FieldDef => num(label, { def: 1, quantity: { q: "factor" }, step: 0.1 });
/** 这一份的三格：哪个 property、怎么读、格子上叫什么；点了这一步叫什么、做完说什么（[开, 关]）。 */
const FLAGS = [
  { key: "hidden", flag: HIDDEN, read: hiddenOf, label: uiText("藏起", "Hide"), step: [uiText("藏起来", "Hide"), uiText("显示", "Show")], did: ["藏起了", "显示了"] },
  { key: "locked", flag: LOCKED, read: lockedOf, label: "锁定", step: [uiText("锁上", "Lock"), uiText("解锁", "Unlock")], did: ["锁上了", "解锁了"] },
  { key: "selectLocked", flag: SELECT_LOCKED, read: selectLockedOf, label: uiText("锁定选择", "Lock selection"), step: [uiText("锁定选择", "Lock selection"), uiText("解开锁定选择", "Unlock selection")], did: ["锁定了选择：", "解开了锁定选择："] },
] as const;
const POS_KEYS = ["px", "py", "pz"], AXIS_KEYS = ["ax", "ay", "az"], SCALE_KEYS = ["sx", "sy", "sz"], XYZ = ["X", "Y", "Z"];
const ANGLE_KEY = "angle", NAME_KEY = "name";


export const partSections: ObjectSectionSourceOf = (d) => {
  const { doc, scene } = d;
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


  function sections(s: Subject): InteractionSection[] {
    const field = (key: string, def: FieldDef, value: OptionValue): InteractionField => ({ group: OBJECT_GROUP, key, def, value });
    const n = placedCount(s.asset), isPart = s.owner !== null && s.part !== null;
    const unique: InteractionActionItem[] = isPart ? [{ id: OBJECT_MAKE_UNIQUE, label: "做成唯一", icon: "make-unique", hint: "这一份换成一个新的定义，和别的几份分开", ...(n > 1 ? {} : { disabled: ONLY_ONE }) }] : [];
    const out: InteractionSection[] = [{
      id: "definition", title: null,
      fields: [field(NAME_KEY, { kind: "text", label: uiText("名字", "Name"), placeholder: s.asset.slice(0, 4) }, assetName(doc.reader, s.asset) ?? "")],
      items: unique,
      note: n > 1 ? `这个定义被摆了 ${n} 份：改名、改它里面的东西，每一份一起变` : n === 1 ? "这个定义被摆了 1 份" : null,
    }];
    if (isPart) {
      out.push({ id: "flags", title: "这一份", items: [], note: null,
        fields: FLAGS.map((f) => field(f.key, { kind: "bool", label: f.label, def: false, scope: "session" }, f.read(effectiveProperty(doc.reader, s.owner, s.part, s.asset, f.flag)))) });
      const pl = placement(s);
      if (!pl) out.push({ id: "placement", title: "摆放", fields: [], items: [], note: "这一份的摆放读不懂，这里改不了" });
      else out.push(
        { id: "position", title: uiText("位置", "Position"), items: [], note: null, fields: POS_KEYS.map((k, i) => field(k, LENGTH(XYZ[i]), pl.position[i])) },
        { id: "rotation", title: "旋转（绕一根轴转一个角度）", items: [], note: null, fields: [...AXIS_KEYS.map((k, i) => field(k, AXIS(`轴 ${XYZ[i]}`), pl.axis[i])), field(ANGLE_KEY, ANGLE, pl.angle * DEG)] },
        { id: "scale", title: uiText("缩放", "Scale"), items: [], note: null, fields: SCALE_KEYS.map((k, i) => field(k, FACTOR(XYZ[i]), pl.scale[i])) },
      );
    }
    return out;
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
    d.step([{ name: "part.set_transform", args: { owner: s.owner, parts: [s.part], placement: arg } }], "改摆放", { done: did });
  }


  const KEYS = new Set<string>([NAME_KEY, ANGLE_KEY, ...FLAGS.map((f) => f.key), ...POS_KEYS, ...AXIS_KEYS, ...SCALE_KEYS]);
  return {
    page: OBJECT_PAGES[0].id,
    sections,
    set(s, key, value) {
      if (!KEYS.has(key)) return false;
      if (key === NAME_KEY) { renameAsset(doc.reader, s.asset, String(value), d); return true; }
      const f = FLAGS.find((x) => x.key === key);
      if (f) { setFlag(s, f, value === true); return true; }
      if (typeof value === "number") setPlacement(s, key, value);
      return true;
    },
    act(s, id) {
      if (id !== OBJECT_MAKE_UNIQUE) return false;
      if (s.owner === null || s.part === null) { d.say("做成唯一：盯着的不是一份部件"); return true; }
      if (placedCount(s.asset) <= 1) { d.say(`做成唯一：${ONLY_ONE}`); return true; }
      d.step([makeUniqueCall(doc.dependency, s.owner, [s.part], s.asset, () => (d.newGuid ? d.newGuid() : (crypto.randomUUID() as Guid)))], "做成唯一", { done: `「${assetLabel(doc.reader, s.asset)}」的这一份做成了唯一的` });
      return true;
    },
  };
};
