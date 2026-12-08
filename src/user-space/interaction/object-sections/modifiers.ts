// src/user-space/interaction/object-sections/modifiers.ts —— 物件设置窗口「修改器」那一页：盯着的那个定义的修改器清单。
// created 2026-12-07 by Claude Fable 5.2（修改器工单 ai-docs/20261207-modifier-workorder.md 第 7 刀）。
// 清单里一个条目 = 一节（user 11-19：「它有一栏一栏，每栏是一个组件」）：图标和名字、作用域的图标、开关、参数的格子、「应用」（这一刻算的才有；工单第 5 刀）、「拿掉」。
//   不算的条目（不认识的种类、号不读、参数不对……）= 一节，写明为什么，只有「拿掉」；人关着的 = 照常出格子。
//   最后一节「加修改器」：这个定义的几何类型吃得了的每一种一个钮。
// 每样知识的主人：清单怎么读、一格这一刻算不算 = 修改器系统（readModifiers、MODIFIER_REGISTRY.standing）；改 = 修改器系统的三条命令；
//   给人看的名字、图标、每个参数是哪种格子 = src/controller/modifier-options.ts。这里只把它们排成节、把一格的改动落成命令。
// 修改器挂在定义上：同一个定义的每一份一起变（部件的覆盖里写 modifiers 不生效）。换先后没做（modifier.move = 工单第 6 刀）。
import type { AssetDoc, Guid } from "../../../document-model/asset-workpiece/index.ts";
import { geometryTypeName } from "../../../document-model/geometry-type/index.ts";
import { MODIFIERS, MODIFIER_REGISTRY, readModifiers, type ModifierSlot, type ModifierStanding } from "../../../systems/modifiers/index.ts";
import type { FieldDef, OptionValue } from "../../../controller/tool-options.ts";
import { MODIFIER_FACES, MODIFIER_SCOPE_FACES, addModifierCalls } from "../../../controller/modifier-options.ts";
import { OBJECT_GROUP, type ObjectField, type ObjectSection } from "../ui-interface.ts";
import type { ObjectSectionSourceOf, ObjectSubject } from "./source.ts";

export const MODIFIERS_PAGE = "modifiers";
/** 一格的 key：modifier/<条目的 guid>/enabled、modifier/<条目的 guid>/param/<参数的名字>。钮的 id：object.modifier.remove/<guid>、object.modifier.apply/<guid>、object.modifier.add/<type>。
 *  这些 id 是这里发出去、界面原样交回的，界面不拼、不拆。 */
const KEY = "modifier/", REMOVE = "object.modifier.remove/", APPLY = "object.modifier.apply/", ADD = "object.modifier.add/";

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

  function sectionOf(slot: ModifierSlot, geometry: string | null, at: number): ObjectSection {
    const guid = guidOf(slot), st = MODIFIER_REGISTRY.standing(slot, geometry);
    const remove = guid === null ? [] : [{ id: REMOVE + guid, label: "拿掉", icon: "trash-can", hint: "把这个修改器从清单里拿掉" }];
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
    return { ...head, items: [...apply, ...remove], fields, note: null };
  }

  return {
    page: MODIFIERS_PAGE,
    sections(s) {
      const slots = slotsOf(s.asset), geometry = geometryTypeName(reader, s.asset);
      if (slots === "unreadable") return [{ id: "modifiers-unreadable", title: null, fields: [], items: [], note: "这个定义的修改器清单读不懂，这里改不了" }];
      const out = slots.map((slot, i) => sectionOf(slot, geometry, i));
      const can = geometry === null ? [] : MODIFIER_REGISTRY.types().filter((t) => MODIFIER_REGISTRY.get(t)!.geometryTypes.includes(geometry));
      out.push({
        id: "modifier-add", title: slots.length ? "加修改器" : null, fields: [],
        items: can.map((t) => ({ id: ADD + t, label: `加${labelOf(t)}`, ...(MODIFIER_FACES[t] ? { icon: MODIFIER_FACES[t].icon } : {}), hint: "加在清单的最后" })),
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
