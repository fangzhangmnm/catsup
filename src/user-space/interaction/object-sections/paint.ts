// src/user-space/interaction/object-sections/paint.ts —— 物件设置窗口「绘制」那一页：盯着的那个定义的 image_mapping、uv_policy（绘制工单第 22 刀）。
// created 2026-12-12 by Claude Opus 5.5。设计 = ai-docs/20261209-paint-workorder.md 第四节「第 22 刀」：物件设置窗口多一家节的来源，能看、能改这两个 property（自动 / 手动 UV 在这里改）。
// 两节一组（照 Unity 的 Inspector，一个块一样东西）：
//   · image_mapping 的每一项一节：标题 = 项的名字；一格 = 照哪个 UV map（文字）；下面一句 = 画布有没有、是不是 paint target。读不懂的项不出格子，一句话说有几项读不懂、原样留着。
//   · uv_policy：image_mapping 用到的 UV map 和 uv_policy 里写着的 UV map 各一节：方法（自动 = per_face、手动 = manual）、texel_density、UV pack margin。
//     没有指派的 UV map 方法那一格写「没有指派（当成手动）」；选了一种 = 条目新建（默认值明写进去，写法只在 UV 系统的 uvPolicyWrites）。
// 每样知识的主人：两个 property 的意思和读法 = 绘制系统（readImageMapping）、UV 系统（readUvPolicyEntry、uvPolicyWrites）；写 = 文件模型 API 的 document.asset.set_property_values（一格一步、能撤销）。
//   这里只把它们排成节、把一格的改动落成那一条命令。两个 property 都只住定义：盯着一份部件时改的是它摆的定义（同一个定义的每一份一起变）。
// 第 29 刀（2026-12-13，Claude Opus 5.5）：自动的 UV map 那一节多一颗「重排」钮 = paint.repack（全部 chart 重排压紧、画跟着走、画布裁小；一步、能撤销）。
//   人点的重排只在这里；auto uv 自己不在删面之后重排（尽量懒：空出来的位置下次铺的时候用上）。
// 第 89 刀（2026-12-17，Claude Opus 5.5）：「重排」旁边多一颗「改分辨率…」，开弹窗（./resample.ts）。texel density 那一格只管以后新铺的面，标签写明。
// 2026-12-28（Claude Code）：再多一颗「删除」= paint.delete_uv_map（user 12-28：「重排和改分辨率之外能不能加一个拿掉重来的，叫做删除」）。手动的 UV map 也有。
// 没写的数不替人编一个默认：texel_density、margin 没写 = 格子上 0，下面一句说「没写」（0 本身不合法，填 0 = 不改、说一句）。
import { uiText } from "../../../controller/ui-language.ts";
import type { AssetDoc, Guid } from "../../../document-model/asset-workpiece/index.ts";
import type { Json } from "../../../document-model/undo/index.ts";
import { IMAGE_MAPPING, IMAGE_MAPPING_ITEMS, MAPPING_ROW, RESAMPLE_FILTERS, readImageMapping } from "../../../systems/paint/index.ts";
import { PACK_KEY, UNWRAP_KEY, UNWRAP_METHOD, UV_POLICY, UV_POLICY_ITEMS, readUvPolicyEntry, uvPolicyWrites } from "../../../systems/auto-uv/index.ts";
import type { ApiCall } from "../../../systems/api/index.ts";
import type { FieldDef, OptionValue } from "../../../controller/tool-options.ts";
import { resampleEdit, type ResampleChoices } from "./resample.ts";
import { OBJECT_GROUP, type InteractionField, type InteractionSection } from "../ui-interface.ts";
import type { ObjectSectionSourceOf } from "./source.ts";

export const PAINT_PAGE = "paint";
/** 一格的 key：paint/map/<项的名字>/uv、paint/policy/<UV map>/<method | texel_density | margin>；名字用 encodeURIComponent 包着（名字里可以有 /）。界面原样交回，不拼、不拆。 */
const MAP = "paint/map/", POLICY = "paint/policy/";
/** 「重排」钮的 id：paint/repack/<UV map>（名字用 encodeURIComponent 包着）。 */
const REPACK = "paint/repack/", REPACK_OFF = "这个 UV map 不归自动管";
/** 「改分辨率…」钮的 id：paint/resample/<UV map>。 */
const RESAMPLE = "paint/resample/";
/** 「删除」钮的 id：paint/delete/<UV map>。 */
const DELETE = "paint/delete/";
const enc = encodeURIComponent, dec = decodeURIComponent;
const UNASSIGNED = "";

type Dict = { readonly [k: string]: unknown };
const isDict = (v: unknown): v is Dict => !!v && typeof v === "object" && !Array.isArray(v);

const METHOD_DEF = (assigned: boolean): FieldDef => ({ kind: "enum", label: "UV 怎么来", scope: "session", def: UNWRAP_METHOD.perFace, values: [
  { id: UNWRAP_METHOD.perFace, label: "自动（每张 face 一块）", hint: "UV 系统自动 unwrap、pack；笔碰到没有位置的面当场铺" },
  { id: UNWRAP_METHOD.manual, label: uiText("手动", "Manual"), hint: "UV 系统不动这个 UV map；笔碰到没有位置的面画不上，要人先铺" },
  ...(assigned ? [] : [{ id: UNASSIGNED, label: "没有指派（当成手动）", disabled: "选上面两种之一 = 交给 UV 系统管" }]),
] });
const DENSITY_DEF: FieldDef = { kind: "number", label: "新铺的 texel / 米", def: 0, min: 0, max: 1e6, step: 1, scope: "session" };
const MARGIN_DEF: FieldDef = { kind: "number", label: "UV pack margin（texel）", def: 0, min: 0, max: 4096, step: 1, scope: "session" };
const UV_DEF: FieldDef = { kind: "text", label: "UV map", placeholder: "角上一列的名字" };

export const paintSections: ObjectSectionSourceOf = (d) => {
  /** 上一次选的取样：这一份文档开着时记着，不进文件。 */
  const choices: ResampleChoices = { filter: RESAMPLE_FILTERS[0] };
  const reader = d.doc.reader;
  const propsOf = (asset: Guid): AssetDoc | undefined => reader.find(asset, []) as AssetDoc | undefined;
  const field = (key: string, def: FieldDef, value: OptionValue): InteractionField => ({ group: OBJECT_GROUP, key, def, value });
  const setCall = (asset: Guid, at: string[], ids: string[], values: Json[]): ApiCall => ({ name: "document.asset.set_property_values", args: { asset, at, ids, values } });

  /** uv_policy 里写着的 UV map（items 的键；读不懂 = 空）。 */
  function policyColumns(value: unknown): string[] {
    return isDict(value) && isDict(value[UV_POLICY_ITEMS]) ? Object.keys(value[UV_POLICY_ITEMS] as Dict) : [];
  }

  function policySection(value: unknown, column: string, used: boolean): InteractionSection {
    const id = `paint-policy-${column}`, title = `UV map「${column}」`;
    const read = readUvPolicyEntry(value, column);
    if (read === "unreadable") return { id, title, fields: [], items: [], note: "uv_policy 里这个 UV map 的条目读不懂：这里改不了，原样留着" };
    const e = read.entry, k = (what: string): string => `${POLICY}${enc(column)}/${what}`;
    const methodKnown = e?.method === UNWRAP_METHOD.perFace || e?.method === UNWRAP_METHOD.manual;
    const notes: string[] = [];
    if (!used) notes.push("image_mapping 里没有一项照这个 UV map");
    if (e === null) notes.push("没有指派：UV 系统不动它（当成手动）");
    else {
      if (e.method !== undefined && !methodKnown) notes.push(`方法「${e.method}」这个程序不认识：UV 系统不动它`);
      if (e.method === undefined) notes.push("条目里没写方法：UV 系统不动它");
      if (e.density === undefined) notes.push("texel density 没写（格子上的 0 = 没写）：unwrap 不做");
      if (e.margin === undefined) notes.push("UV pack margin 没写（格子上的 0 = 没写）：pack 不做");
    }
    const fields: InteractionField[] = [field(k("method"), METHOD_DEF(methodKnown), methodKnown ? e!.method! : UNASSIGNED)];
    const off = e === null ? { disabled: "没有指派：先选上面的方法" } : {};
    fields.push({ ...field(k("texel_density"), DENSITY_DEF, e?.density ?? 0), ...off }, { ...field(k("margin"), MARGIN_DEF, e?.margin ?? 0), ...off });
    const items = [{ id: `${REPACK}${enc(column)}`, label: "重排", tip: "全部 chart 从空的 atlas 重新排、压紧；画跟着整格平移，画布裁到占着的范围", ...(e?.method === UNWRAP_METHOD.perFace ? {} : { disabled: REPACK_OFF }) },
      { id: `${RESAMPLE}${enc(column)}`, label: "改分辨率…", tip: "整张画变细或者变粗，画跟着缩放", ...(used ? {} : { disabled: "没有图照这个 UV map 画" }) },
      { id: `${DELETE}${enc(column)}`, label: uiText("删除", "Delete"), tip: "这套 UV 和照它画的画一起拿掉，回到没开始画的样子；能撤销" }];   // 一直在，不是自动的灰着：换方法时下面不跳
    return { id, title, icon: "grid", fields, items, note: notes.length ? notes.join("；") : null };
  }

  return {
    page: PAINT_PAGE,
    sections(s) {
      const props = propsOf(s.asset);
      const mapping = props?.[IMAGE_MAPPING], policy = props?.[UV_POLICY];
      const rows = readImageMapping(mapping), out: InteractionSection[] = [];
      const shared = s.owner !== null ? "挂在定义上：同一个定义的每一份一起变" : null;
      // image_mapping
      const rawItems = isDict(mapping) && isDict(mapping[IMAGE_MAPPING_ITEMS]) ? Object.keys(mapping[IMAGE_MAPPING_ITEMS] as Dict) : [];
      if (mapping === undefined) out.push({ id: "paint-mapping-none", title: "image_mapping", fields: [], items: [], note: "这个定义还没有 image_mapping：还没开始画" });
      else if (!isDict(mapping) || !isDict(mapping[IMAGE_MAPPING_ITEMS])) out.push({ id: "paint-mapping-unreadable", title: "image_mapping", fields: [], items: [], note: "image_mapping 读不懂：这里改不了，原样留着" });
      else {
        for (const r of rows) {
          const note = [r.image === null ? "没有自己的画布（图由材质带来）" : "有自己的画布", ...(shared ? [shared] : [])].join("；");
          out.push({ id: `paint-map-${r.name}`, title: r.name, icon: "image", fields: [field(`${MAP}${enc(r.name)}/uv`, UV_DEF, r.uv)], items: [], note });
        }
        const bad = rawItems.length - rows.length;
        if (bad > 0) out.push({ id: "paint-mapping-bad", title: null, fields: [], items: [], note: `image_mapping 里还有 ${bad} 项读不懂：不出格子，原样留着` });
      }
      // uv_policy
      const used = new Set(rows.map((r) => r.uv));
      const columns = [...new Set([...rows.map((r) => r.uv), ...policyColumns(policy)])];
      if (policy !== undefined && !(isDict(policy) && isDict(policy[UV_POLICY_ITEMS]))) out.push({ id: "paint-policy-unreadable", title: "uv_policy", fields: [], items: [], note: "uv_policy 读不懂：这里改不了，原样留着" });
      else for (const c of columns) out.push(policySection(policy, c, used.has(c)));
      return out;
    },
    set(s, key, value) {
      if (key.startsWith(MAP)) {
        const [name, what] = key.slice(MAP.length).split("/").map(dec);
        if (what !== MAPPING_ROW.uv || name === undefined) return true;
        if (typeof value !== "string" || value === "") { d.refuse("UV map 的名字不能空着，没改"); return true; }
        const row = readImageMapping(propsOf(s.asset)?.[IMAGE_MAPPING]).find((r) => r.name === name);
        if (!row) { d.refuse(`image_mapping 里「${name}」这一项不在了，没改`); return true; }
        if (row.uv === value) return true;
        d.step([setCall(s.asset, [IMAGE_MAPPING, IMAGE_MAPPING_ITEMS, name], [MAPPING_ROW.uv], [value])], "改 image_mapping", { done: `「${name}」改成照 UV map「${value}」（像素不搬：要搬用 paint.remap）` });
        return true;
      }
      if (key.startsWith(POLICY)) {
        const [column, what] = key.slice(POLICY.length).split("/").map(dec);
        if (column === undefined || what === undefined) return true;
        const value0 = propsOf(s.asset)?.[UV_POLICY];
        let group: "unwrap" | "pack", changed: { [k: string]: Json };
        if (what === "method") {
          if (value !== UNWRAP_METHOD.perFace && value !== UNWRAP_METHOD.manual) return true;
          group = "unwrap"; changed = { [UNWRAP_KEY.method]: value };
        } else if (what === "texel_density") {
          if (typeof value !== "number" || !(Number.isFinite(value) && value > 0)) { d.refuse("texel density 要大于 0，没改"); return true; }
          group = "unwrap"; changed = { [UNWRAP_KEY.density]: value };
        } else if (what === "margin") {
          if (typeof value !== "number" || !(Number.isInteger(value) && value >= 0)) { d.refuse("UV pack margin 要是不为负的整数，没改"); return true; }
          group = "pack"; changed = { [PACK_KEY.margin]: value };
        } else return true;
        const now = readUvPolicyEntry(value0, column);
        if (now !== "unreadable" && now.entry) {
          const k = Object.keys(changed)[0]!, cur = k === UNWRAP_KEY.method ? now.entry.method : k === UNWRAP_KEY.density ? now.entry.density : now.entry.margin;
          if (cur === changed[k]) return true;
        }
        const writes = uvPolicyWrites(value0, column, group, changed);
        if (writes === "unreadable") { d.refuse(`uv_policy 里 UV map「${column}」的条目读不懂，没改`); return true; }
        d.step(writes.map((w) => setCall(s.asset, w.at, w.ids, w.values)), "改 uv_policy", { done: `UV map「${column}」：改了${what === "method" ? (value === UNWRAP_METHOD.perFace ? "成自动" : "成手动") : what === "margin" ? " UV pack margin" : " texel density"}（已经铺好的 UV 不跟着变：要重铺用 uv.unwrap_pack）` });
        return true;
      }
      return false;
    },
    act(s, id) {
      if (id.startsWith(RESAMPLE)) {
        const edit = resampleEdit(d.doc.reader, s.asset, dec(id.slice(RESAMPLE.length)), choices);
        if (typeof edit === "string") d.refuse(`改分辨率：${edit}`); else d.openDialog(edit);
        return true;
      }
      if (id.startsWith(DELETE)) {
        const column = dec(id.slice(DELETE.length));
        d.step([{ name: "paint.delete_uv_map", args: { asset: s.asset, uv_map: column } }], "删除 UV map", { done: `UV map「${column}」和照它画的画拿掉了，下一笔从头铺（图还在「资源」里，清理没人用的时候一起清）` });
        return true;
      }
      if (!id.startsWith(REPACK)) return false;
      const column = dec(id.slice(REPACK.length));
      const read = readUvPolicyEntry(propsOf(s.asset)?.[UV_POLICY], column);
      if (read === "unreadable" || read.entry?.method !== UNWRAP_METHOD.perFace) { d.say(`重排：${REPACK_OFF}`); return true; }
      d.step([{ name: "paint.repack", args: { asset: s.asset, uv_map: column } }], "重排", { done: `UV map「${column}」重排压紧了` });
      return true;
    },
  };
};
