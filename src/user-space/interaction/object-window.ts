// src/user-space/interaction/object-window.ts —— 物件设置窗口：盯着谁、开着哪一页、一格的改动和钮的点击交给哪一家节的来源。
// created 2026-12-07 by Claude Fable 5.2（UX 表第 58 件）。讨论 ai-docs/talks/20261207-object-settings-window-survey.md。
// 和清单（lists/）、马后炮模块（last-step-edit.ts）并排：带规则，所以住交互；界面那一侧只画 display.object、原样交回 set / act（ui-interface.ts）。
// 这扇窗自己知道的只有三件事（修改器工单第 7 刀，2026-12-07 起）：
//   · 盯着谁 = 这里的一个显式的指针（user 10-28 定的「一个窗口只盯一个指针」「选窗要说明选择的是哪个object」）：默认 = 现在在的这一层（跟着换层走）；
//     右键一个部件「物件设置」= 换成那一份部件；右键空处「物件设置」= 回到现在在的这一层。指针不跟着选区变：锁定选择的东西点不中、藏起和锁定选择会把它从选区里拿掉，
//     窗口要是跟着选区走就没法在这里解开（user 12-07：「锁定、解锁主要落在这里」）。指针是这扇窗的视图态：不进撤销、不进文件、不写选区（同 12-07「不清，只是不看」的思路）。
//     盯着的那一份不在了（删了、挪走了）= 这一刻照现在在的这一层显示，指针留着；它回来（撤销）= 又是它。
//   · 开着哪一页（OBJECT_PAGES）。
//   · 窗里的节由谁交：一串节的来源（object-sections/source.ts；user 11-13：「每个类型会汇报说它有哪些功能，而不是说我们手写」）。这一页的节 = 出在这一页的那几家照先后交的；
//     改了一格、点了一个钮 = 照先后问每一家，谁认谁做。窗不认识名字、摆放、修改器。
// 往窗里加一摊东西 = 写一家节的来源，在交互内核递进来的那一串里加一行（要新的一页 = OBJECT_PAGES 加一行）。
import { modifierBadges } from "./modifier-badges.ts";
import { MODIFIERS_PAGE } from "./object-sections/modifiers.ts";
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Occurrences } from "../../document-model/expansion/index.ts";
import { readEditorScene } from "../../../lib/editor-scene/index.ts";
import type { OptionValue } from "../../controller/tool-options.ts";
import { OBJECT_PAGES, OBJECT_PAGE_KEY, type ObjectWindowDisplay } from "./ui-interface.ts";
import { assetIcon, assetLabel } from "./asset-name.ts";
import type { ObjectSectionDeps, ObjectSectionSourceOf, ObjectSubject } from "./object-sections/source.ts";

export interface ObjectWindowDeps extends ObjectSectionDeps {
  readonly doc: ObjectSectionDeps["doc"] & { occurrences(root: Guid): Occurrences; subscribeChanges(want: { readonly json?: boolean; readonly tables?: boolean }): { take(): unknown; close(): void } };
  /** 现在在哪一层（工作台的视图）。 */
  layerPath(): readonly string[];
  /** 窗里的节由谁交，照先后。 */
  readonly sources: readonly ObjectSectionSourceOf[];
}
export interface ObjectWindow {
  readonly open: boolean;
  setOpen(on: boolean): void;
  /** 换成盯着 Active Selection 那一份部件（右键点在部件上「物件设置」：弹菜单之前它已经是 Active），并且开窗。这一层没有 Active 的部件 = 说一句、不动。 */
  pointActive(): void;
  /** 换成盯着现在在的这一层（右键空处「物件设置」），并且开窗。 */
  pointLayer(): void;
  /** 换成盯着这一份（从根下来的路；根 = []），开窗，换到给的那一页（层级行上修改器的小图标；2026-12-09）。 */
  pointPath(path: readonly string[], page?: string): void;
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

/** 第一行后面修改器的小图标点了 = 换到「修改器」那一页。 */
export const OBJECT_SHOW_MODIFIERS = "object.showModifiers";
type Pointer = { readonly kind: "layer" } | { readonly kind: "part"; readonly path: readonly string[] };
const same = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((x, i) => x === b[i]);

export function openObjectWindow(d: ObjectWindowDeps): ObjectWindow {
  const { doc, scene } = d;
  const sources = d.sources.map((of) => of(d));
  const dc = doc.subscribeChanges({ json: true });
  dc.take();
  let isOpen = false, dirty = true, shown: ObjectWindowDisplay | null = null;
  let pointer: Pointer = { kind: "layer" };
  let page: string = OBJECT_PAGES[0].id;
  /** 上次看到的「现在在哪一层」。 */
  let layerSeen: readonly string[] | null = null;

  /** 这一刻盯着的那一个。盯着的那一份部件不在了 = 照现在在的这一层（指针不动）。读不出场景 = null。现在在的这一层问 d.layerPath()（交互内核递的 active-path.ts 那一处读法，一定走得通）。 */
  function subject(): ObjectSubject | null {
    const sc = readEditorScene(doc.reader, scene);
    if (!sc) return null;
    const t = doc.occurrences(sc.root);
    const at = (path: readonly string[], layer: boolean): ObjectSubject | null => {
      const id = t.occurrence(path);
      if (id === undefined) return null;
      const parent = t.parent(id);
      return { path, asset: t.asset(id), owner: parent === null ? null : t.asset(parent), part: t.part(id), layer };
    };
    return (pointer.kind === "part" ? at(pointer.path, false) : null) ?? at(d.layerPath(), true);
  }
  function build(): ObjectWindowDisplay | null {
    const s = subject();
    if (!s) return { page, who: "读不出这个场景", icon: "object", sections: [] };
    const label = assetLabel(doc.reader, s.asset);
    const who = s.layer ? (s.path.length ? `现在在的这一层：「${label}」` : `最外面一层：「${label}」`) : `部件「${label}」`;
    // 第一行后面：带着的修改器的小图标（2026-12-09，试行；层级的行上是同一份），点了 = 换到「修改器」那一页
    const badges = modifierBadges(doc.reader, s.asset).map((b) => ({ id: OBJECT_SHOW_MODIFIERS, label: b.label, icon: b.icon, on: b.on }));
    return { page, who, icon: assetIcon(doc.reader, s.asset), ...(badges.length ? { badges } : {}), sections: sources.filter((x) => x.page === page).flatMap((x) => x.sections(s)) };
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
    pointPath(path, to) { pointer = same(path, d.layerPath()) ? { kind: "layer" } : { kind: "part", path: [...path] }; if (to && OBJECT_PAGES.some((p) => p.id === to)) page = to; isOpen = true; dirty = true; },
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
      if (s) sources.some((x) => x.set(s, key, value));
    },
    act(id) {
      if (id === OBJECT_SHOW_MODIFIERS) { page = MODIFIERS_PAGE; dirty = true; return true; }
      const s = subject();
      if (!s || !sources.some((x) => x.act(s, id))) return false;
      dirty = true;
      return true;
    },
    close() { dc.close(); },
  };
}
