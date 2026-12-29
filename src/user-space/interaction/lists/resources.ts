// src/user-space/interaction/lists/resources.ts —— 大纲窗的「资源」页：文件里都有什么，按种类一组一组排在同一个列表里；没人用的在这里清。
// created 2026-12-10 by Claude Opus 5.5（占位）；2026-12-17 真做（UX 表第 53 件；设计 = ai-docs/20261217-orphan-cleanup-design.md 第四节）。
// 每样知识的主人：
//   · 哪些可以清、什么时候不给清 = asset 系统（src/systems/assets/ 的 cleanableOrphans）；删 = 它的命令 asset.delete_orphans。这里不另判。
//   · 谁在用、几处、哪张图归谁 = 依赖图（usedBy、ownedBy、ownClosure）。
//   · 读不了的数据：有哪几样、清掉和放回 = 文档的生命周期（经文档的口 carried / toggle）。这里只排。
//   · 折叠、改名、「…」、右键 = 公共层 ./hierarchy-control.ts。
// 这里只管：怎么排成行、行上写什么、确认框上写什么、做完说什么。展开着哪些只在这扇窗里记着，不进文件。
// 清点一次随整份文件的 JSON：只在页开着、文档变了、手上没有手势的时候数（now）。
// user 12-10：「读不了的数据」并进同一个列表，是最后一组。材质那一组还是占位（新程序里还没有材质）。
import { uiText } from "../../../controller/ui-language.ts";
import type { AssetDoc, AssetReader, Guid } from "../../../document-model/asset-workpiece/index.ts";
import type { DepReads } from "../../../derived-data/dependency-graph/index.ts";
import type { ApiCall } from "../../../systems/api/index.ts";
import { cleanableOrphans } from "../../../systems/assets/index.ts";
import { IMAGE_MAPPING, readImageMapping } from "../../../systems/paint/index.ts";
import type { YesNoQuestion } from "../../tools/tool.ts";
import { assetIcon, assetLabel, assetName, assetNameCalls } from "../asset-name.ts";
import type { InteractionActionItem, ListRow } from "../ui-interface.ts";
import { openHierarchyControl, type HierarchyNode } from "./hierarchy-control.ts";
import type { InteractionList } from "./list.ts";

export interface ResourcesDeps {
  readonly doc: { readonly reader: AssetReader; readonly dependency: DepReads; readonly gestureOpen: boolean; subscribeChanges(want: { readonly json?: boolean }): { take(): unknown; close(): void } };
  /** 读不了的数据，一样一行。 */
  carried(): readonly { readonly id: string; readonly label: string; readonly note: string; readonly blocked: string | null; readonly cleared: boolean }[];
  /** 清掉 / 放回一样。 */
  toggle(id: string): void;
  /** 做之前问一句。 */
  ask(q: YesNoQuestion, run: () => void): void;
  step(calls: readonly ApiCall[], label: string, o?: { readonly done?: string }): boolean;
  say(text: string): void;
  refuse(text: string): void;
}
/** 清点出来的一样东西。orphan = 现在可以清。 */
interface Item { readonly guid: Guid; readonly look: HierarchyNode<Ref>["row"]; readonly rename: boolean; readonly orphan: boolean; readonly users: readonly { readonly guid: Guid; readonly count: number; readonly label: string; readonly icon: string }[] }
interface Count { readonly definitions: readonly Item[]; readonly images: readonly Item[]; readonly blocked: boolean; readonly orphans: readonly Guid[] }
type Ref = { readonly kind: "row" } | { readonly kind: "asset"; readonly guid: Guid } | { readonly kind: "carried"; readonly id: string };

const NOT_YET = uiText("还没做", "Not available yet"), PURGE = "resources.purge", DELETE = "delete", TOGGLE = "toggle", STEP = "清理没人用的";
const BLOCKED = "文件里有这个程序读不了的数据，可能有看不见的引用";
const HELP = "文件里都有什么，按种类分组。组件定义和图：每样写着有几处在用，展开看是谁在用。没人用的（从场景走不到的）画得淡，可以清掉，能撤销。\n读不了的数据：这个程序没读、存的时候原样写回的。留着 = 认识它的程序还读得到；「…」里清掉 = 从文件里拿掉。";
const DEFS = "g:definitions", IMAGES = "g:images", MATERIALS = "g:materials", CARRIED = "g:carried";
const byLabel = (a: Item, b: Item): number => Number(b.orphan) - Number(a.orphan) || a.look.label.localeCompare(b.look.label, "zh") || (a.guid < b.guid ? -1 : 1);   // 没人用的排在前面

export function openResourcesList(d: ResourcesDeps): InteractionList {
  const { reader, dependency } = d.doc;
  const dc = d.doc.subscribeChanges({ json: true });
  let expanded: readonly string[] = [DEFS, IMAGES, CARRIED], count: Count | null = null, dirty = true, carriedKey = "";
  const seenCarried = new Set<string>();

  const typeOf = (g: Guid): string | undefined => (reader.find(g, []) as AssetDoc | undefined)?._type;
  /** 一张图叫什么：归哪个定义、在那里的语义名；没有归属 = 它自己的名字或者短码。 */
  const imageLook = (g: Guid): Pick<ListRow, "label" | "unnamed" | "icon"> => {
    const owner = dependency.ownedBy(g)[0]?.guid;
    const semantic = owner === undefined ? undefined : readImageMapping((reader.find(owner, []) as Readonly<Record<string, unknown>> | undefined)?.[IMAGE_MAPPING]).find((m) => m.image === g)?.name;
    return { ...(owner !== undefined && semantic !== undefined ? { label: `${assetLabel(reader, owner)} · ${semantic}` } : nameLook(g)), icon: "image" };
  };
  const nameLook = (g: Guid): Pick<ListRow, "label" | "unnamed"> => ({ label: assetLabel(reader, g), ...(assetName(reader, g) === null ? { unnamed: true as const } : {}) });
  const lookOf = (g: Guid): Pick<ListRow, "label" | "unnamed" | "icon"> => {
    const t = typeOf(g);
    return t === "images" ? imageLook(g) : t === "definitions" ? { ...nameLook(g), icon: assetIcon(reader, g) } : t === "editor_scenes" ? { label: "编辑器场景", icon: "object" } : { ...nameLook(g), icon: "object" };
  };
  function take(): Count {
    const found = cleanableOrphans(reader), orphan = new Set(found.assets), definitions: Item[] = [], images: Item[] = [];
    for (const g of reader.guids()) {
      const t = typeOf(g), into = t === "definitions" ? definitions : t === "images" ? images : null;
      if (!into) continue;
      const users = dependency.usedBy(g).filter((u) => u.guid !== g).map((u) => { const l = lookOf(u.guid); return { guid: u.guid, count: u.count, label: l.label, icon: l.icon ?? "object" }; });
      const n = users.reduce((k, u) => k + u.count, 0), dead = orphan.has(g);
      const tag = !n ? { text: "没人用", label: dead ? "没有任何地方指着它" : `没有看到谁指着它；${BLOCKED}` } : dead ? { text: "只被没人用的用着", label: "指着它的东西自己也没人用" } : { text: `${n} 处在用`, label: "展开看是谁在用" };
      into.push({ guid: g, look: { ...lookOf(g), tag }, rename: t === "definitions", orphan: dead, users });
    }
    return { definitions: definitions.sort(byLabel), images: images.sort(byLabel), blocked: found.blocked !== null, orphans: found.assets };
  }
  const now = (): Count => (count ??= take());

  // ---------- 行 ----------
  const base = { drag: false, place: null, reorder: false } as const;
  const leaf = (id: string, label: string, faded: boolean, more: Partial<HierarchyNode<Ref>> = {}): HierarchyNode<Ref> => ({ ...base, id, ref: { kind: "row" }, thing: id, row: { label }, marks: faded ? ["hidden"] : [], hasChildren: false, children: () => [], rename: false, menu: [], ...more });
  const group = (id: string, label: string, kids: () => readonly HierarchyNode<Ref>[], n: number): HierarchyNode<Ref> => leaf(id, `${label} · ${n}`, n === 0, { hasChildren: n > 0, children: kids });
  function itemNode(x: Item): HierarchyNode<Ref> {
    const id = `a:${x.guid}`, c = now(), can = x.orphan || (c.blocked && !x.users.length);   // 不给清时没人指着的照样有这一项，灰着说为什么
    const menu: InteractionActionItem[] = can ? [{ id: DELETE, label: "删除…", icon: "trash-can", ...(c.blocked ? { disabled: BLOCKED } : {}) }] : [];
    return { ...base, id, ref: { kind: "asset", guid: x.guid }, thing: id, row: x.look, marks: x.orphan ? ["hidden"] : [], hasChildren: x.users.length > 0, rename: x.rename, menu,
      children: () => x.users.map((u) => leaf(`${id}/${u.guid}`, u.label, false, { row: { label: u.label, icon: u.icon, ...(u.count > 1 ? { tag: { text: `${u.count} 处`, label: `它里面有 ${u.count} 处指着` } } : {}) } })) };
  }
  function carriedNode(r: ReturnType<ResourcesDeps["carried"]>[number]): HierarchyNode<Ref> {
    const id = `c:${r.id}`;
    return leaf(id, r.label, r.cleared, { ref: { kind: "carried", id: r.id }, hasChildren: true, children: () => [leaf(`${id}/note`, r.blocked ?? r.note, true)],
      menu: r.blocked !== null ? [] : [r.cleared ? { id: TOGGLE, label: "放回去", icon: "arrow-undo" } : { id: TOGGLE, label: "清掉", icon: "trash-can" }] });
  }
  function top(): readonly HierarchyNode<Ref>[] {
    const c = now(), carried = d.carried();
    return [group(DEFS, "组件定义", () => c.definitions.map(itemNode), c.definitions.length), group(IMAGES, "图", () => c.images.map(itemNode), c.images.length), leaf(MATERIALS, `材质 · ${NOT_YET}`, true),
      ...(carried.length ? [group(CARRIED, "读不了的数据", () => carried.map(carriedNode), carried.length)] : [])];
  }

  // ---------- 清 ----------
  /** 列出全部名字、问一次、一步删掉。 */
  function purge(assets: readonly Guid[]): void {
    const c = now(), pick = new Set(assets), n = assets.length;
    if (!n) return;
    const names = (items: readonly Item[], what: string): string[] => { const ls = items.filter((x) => pick.has(x.guid)).map((x) => x.look.label); return ls.length ? ["", `${what}（${ls.length}）`, ...ls] : []; };
    d.ask({ title: STEP, text: [`这 ${n} 样没人用，要删掉吗？能撤销。`, ...names(c.definitions, "组件定义"), ...names(c.images, "图")].join("\n"), yes: `清理 ${n} 样` },
      () => { d.step([{ name: "asset.delete_orphans", args: { assets: [...assets] } }], STEP, { done: `清掉了 ${n} 样没人用的` }); });
  }
  /** 删一样：它自己的图里一起没人用的跟着。 */
  function purgeOne(g: Guid): void { const ok = new Set(now().orphans); if (ok.has(g)) purge([g, ...dependency.ownClosure(g).filter((x) => ok.has(x))]); }

  return openHierarchyControl<Ref>({
    frame() {
      const c = now(), n = c.orphans.length, off = c.blocked ? BLOCKED : n ? null : "没有没人用的";
      return { title: uiText("资源", "Assets"), minDragDepth: 0, options: [], help: HELP, search: null, empty: null,
        commands: [{ id: PURGE, label: n ? `清理没人用的…（${n}）` : "清理没人用的…", ...(off ? { disabled: off } : {}) }, { id: "resources.packAll", label: "全部打包进文件", disabled: NOT_YET }] };
    },
    top,
    changed() {
      if (dc.take() !== null) dirty = true;
      const carried = d.carried(), k = JSON.stringify(carried), other = k !== carriedKey;
      if (other) {   // 新出来的一样默认展开着：它是什么写在下面一行
        carriedKey = k;
        const fresh = carried.map((r) => `c:${r.id}`).filter((id) => !seenCarried.has(id));
        for (const id of fresh) seenCarried.add(id);
        if (fresh.length) expanded = [...expanded, ...fresh];
      }
      if (!dirty || d.doc.gestureOpen) return other;
      dirty = false; count = null;
      return true;
    },
    close: () => { dc.close(); },
    expansion: { read: () => expanded, write: (rows) => { expanded = rows; } },
    everyRow: () => null,   // 不闪新出来的行
    words: { noun: () => "", one: "这一样" },
    switches: [], isOn: () => false, switchCalls: () => [], others: () => [],
    renameCalls: (r, name) => (r.kind === "asset" ? assetNameCalls(r.guid, name) : []),
    moveCalls: () => [], refuseDrop: () => null, reparent() {},
    tap() {},
    menu(r, item) { if (r.kind === "asset" && item === DELETE) purgeOne(r.guid); else if (r.kind === "carried" && item === TOGGLE) d.toggle(r.id); },
    command(id) { if (id === PURGE && !now().blocked) purge(now().orphans); },
    step: d.step, say: d.say, refuse: d.refuse,
  });
}
