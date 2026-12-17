// src/user-space/interaction/object-sections/source.ts —— 往物件设置窗口里交节的一家长什么样（节的来源）。
// created 2026-12-07 by Claude Fable 5.2（修改器工单第 7 刀）。
// user 11-13：「每个类型会汇报说它有哪些功能，而不是说我们手写」；11-19：「就是 Unity 的 inspector window，它有一栏一栏，每栏是一个组件，是一个 property」。
// 分工：
//   · 物件设置窗口（../object-window.ts）只知道三件事：盯着谁、开着哪一页、一格的改动和钮的点击交给哪一家。它不认识名字、摆放、修改器。
//   · 一家节的来源知道自己那几节：读哪里、排成哪几格、改一格落成哪条命令、自己的钮做什么。它不认识窗、指针、别的几家。
//   · 往窗里加一摊东西（默认平滑、图层那一格、材质和贴图、带标记的物体自己的字段）= 照这个形状写一家、在交互内核递给 openObjectWindow 的那一串里加一行。
// 一格的 key、一个钮的 id 在整扇窗里不许撞：每一家用自己的前缀。
import type { AssetReader, Guid } from "../../../document-model/asset-workpiece/index.ts";
import type { ApiCall } from "../../../systems/api/index.ts";
import type { DepReads } from "../../../document-model/dependency/index.ts";
import type { OptionValue } from "../../../controller/tool-options.ts";
import type { LastStepEdit, YesNoQuestion } from "../../tools/tool.ts";
import type { InteractionSection } from "../ui-interface.ts";

/** 这一刻盯着的那一个：path = 从根下来的部件 GUID（[] = 根）；owner、part = 它是谁的哪一项部件（根 = null）；asset = 它摆的定义；layer = 指针是「现在在的这一层」。 */
export interface ObjectSubject { readonly path: readonly string[]; readonly asset: Guid; readonly owner: Guid | null; readonly part: string | null; readonly layer: boolean }

/** 一家节的来源拿到的：读的入口、跑一步、说话。 */
export interface ObjectSectionDeps {
  readonly doc: { readonly reader: AssetReader; readonly dependency: DepReads };
  readonly scene: Guid;
  /** 跑一串调用 = 一步；交回跑没跑（被拒 = false）。done = 做成了说的那一句。 */
  step(calls: readonly ApiCall[], label: string, o?: { readonly done?: string }): boolean;
  /** 开一扇弹窗：先填参数、画面跟着变（../dialog.ts）。 */
  openDialog(edit: LastStepEdit): void;
  /** 做之前问一句 yes / no；答应了 = 叫 run。一格正拖着时不弹：只说一句，松手那一下再问。 */
  ask(q: YesNoQuestion, run: () => void): void;
  say(text: string): void;
  refuse(text: string): void;
  /** 要一个新的 GUID；不给 = crypto.randomUUID。 */
  newGuid?(): Guid;
}

export interface ObjectSectionSource {
  /** 这一家的节出在哪一页（OBJECT_PAGES 里的 id）。 */
  readonly page: string;
  /** 对着盯着的那一个，这一刻交哪几节（照先后）。 */
  sections(s: ObjectSubject): readonly InteractionSection[];
  /** 改了一格。这一格不是这一家的 = false。 */
  set(s: ObjectSubject, key: string, value: OptionValue): boolean;
  /** 点了一个钮。这个钮不是这一家的 = false。 */
  act(s: ObjectSubject, id: string): boolean;
}
export type ObjectSectionSourceOf = (d: ObjectSectionDeps) => ObjectSectionSource;
