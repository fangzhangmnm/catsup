// src/user-space/interaction/object-sections/modifiers.ts —— 物件设置窗口「修改器」那一页：盯着的那个定义的修改器清单。
// created 2026-12-07 by Claude Fable 5.2（修改器工单 ai-docs/20261207-modifier-workorder.md 第 7 刀）。
// 清单里一个条目 = 一节（user 11-19：「它有一栏一栏，每栏是一个组件」）：图标和名字、作用域的图标、开关、参数的格子、「应用」（这一刻算的才有；工单第 5 刀）、「拿掉」。
//   不算的条目（不认识的种类、号不读、参数不对……）= 一节，写明为什么，只有「拿掉」；人关着的 = 照常出格子。
//   最后一节「加修改器」：这个定义的几何类型吃得了的每一种一个钮。
// 每样知识的主人：清单怎么读、一格这一刻算不算 = 修改器系统（readModifiers、MODIFIER_REGISTRY.standing）；改 = 修改器系统的三条命令；
//   给人看的名字、图标、每个参数是哪种格子 = src/controller/modifier-options.ts。这里只把它们排成节、把一格的改动落成命令。
// 修改器挂在定义上：同一个定义的每一份一起变（部件的覆盖里写 modifiers 不生效）。
// edited 2026-12-08 by Claude Fable 5.2（工单第 6 刀）：每个条目多「上移」「下移」（modifier.move）；排在「有新造的行」的修改器（细分）后面的条目写一句
//   「算出来的那一部分点不中、吸不到」（不拦，工单第 5 节第 6 刀第 5 件）；细分的级数改到估计的面数很大时先问一句（同一个数再改一次 = 照做）。
import type { AssetDoc, Guid } from "../../../document-model/asset-workpiece/index.ts";
import { geometryTypeName } from "../../../document-model/geometry-type/index.ts";
import { MODIFIERS, MODIFIER_REGISTRY, modifierOutputRows, readModifiers, type ModifierSlot, type ModifierStanding } from "../../../systems/modifiers/index.ts";
import type { FieldDef, OptionValue } from "../../../controller/tool-options.ts";
import { MODIFIER_FACES, MODIFIER_SCOPE_FACES, SUBDIVISION_ASK_FACES, addModifierCalls } from "../../../controller/modifier-options.ts";
import { OBJECT_GROUP, type ObjectField, type ObjectSection } from "../ui-interface.ts";
import type { ObjectSectionSourceOf, ObjectSubject } from "./source.ts";

export const MODIFIERS_PAGE = "modifiers";
/** 一格的 key：modifier/<条目的 guid>/enabled、modifier/<条目的 guid>/param/<参数的名字>。钮的 id：object.modifier.remove/<guid>、object.modifier.apply/<guid>、object.modifier.add/<type>。
 *  这些 id 是这里发出去、界面原样交回的，界面不拼、不拆。 */
const KEY = "modifier/", REMOVE = "object.modifier.remove/", APPLY = "object.modifier.apply/", ADD = "object.modifier.add/", UP = "object.modifier.up/", DOWN = "object.modifier.down/";
/** 这一种修改器吐出来的行是不是都回得到吃进来的行（不是 = 排在它后面的修改器算出来的部分点不中）。不认识的种类 = 当作是。 */
const keepsRows = (type: string): boolean => { const g = MODIFIER_REGISTRY.get(type)?.origin; return g === undefined || g === "rows-unchanged" || g === "each-from-one"; };

const WHY: { readonly [k in Extract<ModifierStanding, { kind: "skipped" }>["why"]]: string } = {
  unreadable: "这个条目读不懂",
  typeNotKnown: "这个程序不认识这一种修改器",
  versionNotRead: "这个条目的参数是这个程序不读的版本写的",
  scopeNotThisProgram: "这个条目写的作用域和这个程序的这一种不一样",
  geometryTypeNotEaten: "这一种修改器不吃这种几何类型",
  paramsNotRight: "这个条目的参数不对",
};
const guidOf = (slot: ModifierSlot): string | null => ("item" in slot ? slot.item.guid : slot.guid);
const labelOf = (type: string): string => MODIFIER_FACES[type]?.label ?? type;

/** 一个参数是哪种格子：表里写了照表；没写照参数的类型给最朴素的（数、开关、文字）；别的类型 = null（这一格不出）。 */
function fieldDefOf(type: string, name: string): FieldDef | null {
  const face = MODIFIER_FACES[type]?.fields[name];
  if (face) return face;
  const kind = MODIFIER_REGISTRY.get(type)?.params.shape[name]?.shape.kind;
  if (kind === "number") return { kind: "number", label: name, def: 0, min: -1e7, max: 1e7, step: 1, scope: "session" };
  if (kind === "boolean") return { kind: "bool", label: name, def: false, scope: "session" };
  if (kind === "string") return { kind: "text", label: name };
  return null;
}

export const modifierSections: ObjectSectionSourceOf = (d) => {
  const reader = d.doc.reader;
  const slotsOf = (asset: Guid): readonly ModifierSlot[] | "unreadable" => readModifiers((reader.find(asset, []) as AssetDoc | undefined)?.[MODIFIERS]);
  const field = (key: string, def: FieldDef, value: OptionValue): ObjectField => ({ group: OBJECT_GROUP, key, def, value });

  /** 上一次问过的那一下（细分的级数：估计的面数很大）：同一个条目、同一个数再改一次 = 照做。 */
  let asked: { readonly guid: string; readonly levels: number } | null = null;

  function sectionOf(slot: ModifierSlot, geometry: string | null, at: number, slots: readonly ModifierSlot[]): ObjectSection {
    const guid = guidOf(slot), st = MODIFIER_REGISTRY.standing(slot, geometry);
    const move = guid === null ? [] : [
      ...(at > 0 && guidOf(slots[at - 1]) !== null ? [{ id: UP + guid, label: "上移", icon: "chevron-up", hint: "在清单里往前挪一个：修改器照清单的先后算" }] : []),
      ...(at < slots.length - 1 ? [{ id: DOWN + guid, label: "下移", icon: "chevron-down", hint: "在清单里往后挪一个：修改器照清单的先后算" }] : []),
    ];
    const remove = [...move, ...(guid === null ? [] : [{ id: REMOVE + guid, label: "拿掉", icon: "trash-can", hint: "把这个修改器从清单里拿掉" }])];
    if (!("item" in slot)) return { id: `modifier-${guid ?? at}`, title: "读不懂的条目", fields: [], items: remove, note: `${WHY.unreadable}：带着、不算，存的时候原样写回` };
    const it = slot.item, face = MODIFIER_FACES[it.type], scope = MODIFIER_SCOPE_FACES[it.scope];
    const head = { id: `modifier-${it.guid}`, title: labelOf(it.type), ...(face ? { icon: face.icon } : {}), ...(scope ? { marks: [scope] } : {}), items: remove };
    if (st.kind === "skipped") return { ...head, fields: [], note: `${WHY[st.why]}：带着、不算，存的时候原样写回` };
    const fields: ObjectField[] = [field(`${KEY}${it.guid}/enabled`, { kind: "bool", label: "开着", def: true, scope: "session" }, it.enabled)];
    for (const name of Object.keys(it.params)) {
      const def = fieldDefOf(it.type, name), v = it.params[name];
      if (def && (typeof v === "string" || typeof v === "number" || typeof v === "boolean")) fields.push(field(`${KEY}${it.guid}/param/${name}`, def, v));
    }
    const apply = st.kind === "run" ? [{ id: APPLY + it.guid, label: "应用", icon: "check", hint: "从清单的头到这一个为止算出来的写进几何，拿掉这几个" }] : [];
    // 前面有一个算着的、有新造的行的修改器（细分）：这一个算出来的部分回不到存着的行
    const earlier = st.kind === "run" ? slots.slice(0, at).find((x) => "item" in x && !keepsRows(x.item.type) && MODIFIER_REGISTRY.standing(x, geometry).kind === "run") : undefined;
    const note = earlier && "item" in earlier ? `排在「${labelOf(earlier.item.type)}」后面：这一个算出来的那一部分点不中、吸不到（要点得中 = 把它挪到「${labelOf(earlier.item.type)}」前面）` : null;
    return { ...head, items: [...apply, ...remove], fields, note };
  }

  return {
    page: MODIFIERS_PAGE,
    sections(s) {
      const slots = slotsOf(s.asset), geometry = geometryTypeName(reader, s.asset);
      if (slots === "unreadable") return [{ id: "modifiers-unreadable", title: null, fields: [], items: [], note: "这个定义的修改器清单读不懂，这里改不了" }];
      const out = slots.map((slot, i) => sectionOf(slot, geometry, i, slots));
      const can = geometry === null ? [] : MODIFIER_REGISTRY.types().filter((t) => MODIFIER_REGISTRY.get(t)!.geometryTypes.includes(geometry));
      out.push({
        id: "modifier-add", title: slots.length ? "加修改器" : null, fields: [],
        items: can.map((t) => ({ id: ADD + t, label: `加${labelOf(t)}`, ...(MODIFIER_FACES[t] ? { icon: MODIFIER_FACES[t].icon } : {}), hint: keepsRows(t) ? "加在清单里：排在细分这一类的前面" : "加在清单的最后" })),
        note: can.length ? (slots.length ? null : "这个定义还没有修改器。修改器挂在定义上：同一个定义的每一份一起变") : "这种东西挂不了修改器",
      });
      return out;
    },
    set(s: ObjectSubject, key, value) {
      if (!key.startsWith(KEY)) return false;
      const [guid, what, name] = key.slice(KEY.length).split("/");
      const slot = (() => { const L = slotsOf(s.asset); return L === "unreadable" ? undefined : L.find((x) => guidOf(x) === guid); })();
      if (!slot || !("item" in slot)) { d.refuse("这个修改器不在了，没改"); return true; }
      const title = labelOf(slot.item.type);
      if (what === "enabled") d.step([{ name: "modifier.set", args: { asset: s.asset, guid, enabled: value === true } }], value === true ? "打开修改器" : "关掉修改器", { done: `${value === true ? "打开了" : "关掉了"}「${title}」` });
      else if (what === "param" && name) {
        if (slot.item.params[name] === value) return true;
        // 细分的级数：估计的面数很大 = 先问一句、不改；同一个数再改一次 = 照做（慢的事先问，不替人决定不做）
        if (slot.item.type === "subdivision" && name === "levels" && typeof value === "number" && Number.isInteger(value) && value > Number(slot.item.params[name])) {
          const faces = modifierOutputRows(reader, s.asset, "subdivision", { ...slot.item.params, levels: value })?.face ?? 0;
          if (faces > SUBDIVISION_ASK_FACES && !(asked && asked.guid === guid && asked.levels === value)) {
            asked = { guid, levels: value };
            d.refuse(`细分到 ${value} 级估计有 ${Math.round(faces / 10000)} 万张面以上（照存着的几何估的，每一级四倍），会很慢。还没改：真要这么细，把这一格再改成 ${value} 一次`);
            return true;
          }
        }
        asked = null;
        d.step([{ name: "modifier.set", args: { asset: s.asset, guid, params: { [name]: value } } }], "改修改器的参数", { done: `改了「${title}」的参数` });
      }
      return true;
    },
    act(s, id) {
      if (id.startsWith(REMOVE)) {
        const guid = id.slice(REMOVE.length), L = slotsOf(s.asset), slot = L === "unreadable" ? undefined : L.find((x) => guidOf(x) === guid);
        if (!slot) { d.refuse("这个修改器不在了，没拿"); return true; }
        d.step([{ name: "modifier.remove", args: { asset: s.asset, guid } }], "拿掉修改器", { done: `拿掉了「${"item" in slot ? labelOf(slot.item.type) : "读不懂的条目"}」` });
        return true;
      }
      if (id.startsWith(APPLY)) {
        const guid = id.slice(APPLY.length), L = slotsOf(s.asset), slot = L === "unreadable" ? undefined : L.find((x) => guidOf(x) === guid);
        if (!slot || !("item" in slot)) { d.refuse("这个修改器不在了，没应用"); return true; }
        d.step([{ name: "modifier.apply", args: { asset: s.asset, guid } }], "应用修改器", { done: `应用了「${labelOf(slot.item.type)}」：算出来的写进了几何` });
        return true;
      }
      if (id.startsWith(UP) || id.startsWith(DOWN)) {
        const up = id.startsWith(UP), guid = id.slice((up ? UP : DOWN).length), L = slotsOf(s.asset), at = L === "unreadable" ? -1 : L.findIndex((x) => guidOf(x) === guid);
        if (L === "unreadable" || at < 0) { d.refuse("这个修改器不在了，没挪"); return true; }
        // 上移 = 挪到前一个的前面；下移 = 挪到后面第二个的前面（后面只有一个 = 挪到最后）
        const before = up ? (at > 0 ? guidOf(L[at - 1]) : null) : at + 2 < L.length ? guidOf(L[at + 2]) : undefined;
        if (before === null || (!up && at >= L.length - 1)) { d.refuse(up ? "已经在最前面了，或者前一个条目没有身份、挪不过去" : "已经在最后面了，或者后面的条目没有身份、挪不过去"); return true; }
        const slot = L[at], title = "item" in slot ? labelOf(slot.item.type) : "读不懂的条目";
        d.step([{ name: "modifier.move", args: { asset: s.asset, guid, ...(before !== undefined ? { before } : {}) } }], up ? "上移修改器" : "下移修改器", { done: `「${title}」${up ? "往前" : "往后"}挪了一个` });
        return true;
      }
      if (id.startsWith(ADD)) {
        const type = id.slice(ADD.length);
        // mirror：存着的几何先沿镜像面切开、清掉另一半（addModifierCalls）。窗里没有点下去的那一点，留坐标是正的那一半；要留另一半 = 右键点在那一半上「加对称」
        const m = MODIFIER_REGISTRY.get(type), defaults = m ? (m.params.defaults as { readonly [k: string]: string | number | boolean }) : undefined;
        d.step(addModifierCalls(s.asset, type, d.newGuid ? d.newGuid() : (crypto.randomUUID() as Guid), defaults) as never, `加${labelOf(type)}`, { done: `加了「${labelOf(type)}」` });
        return true;
      }
      return false;
    },
  };
};
