// src/user-space/interaction/active-path.ts —— 「现在在哪一层」的唯一一处读法。
// created 2026-12-14 by Claude Fable 5.2（user 12-14：「好，你做第一刀」；起因和讨论 = ai-docs/talks/20261214-active-path-one-reader.md）。
//
// 两样知识，各一个主人：
//   · 存着的那条路 = 工作台的视图里 active_path 那一格（keys.ts 的 ACTIVE_PATH）。不进撤销；写它的是进一层、退一层那几处。
//   · 这一刻人在哪一层 = 这个文件。读法只有一条：存着的路从根往下走，走得通的最长的那一段。
// 为什么要有这一处：文档会在视图不知情的时候变（撤销、重做、回到文件的样子、从别处删掉或者炸开），存着的路指着的部件可以不在了。
//   这不是出错，是「现在在哪一层不进撤销」带来的正常的状态。存着的那一格不改写：那个部件回来了（重做），人又在它里面
//   （和物件设置窗口的指针同一个做法：object-window.ts「盯着的那一份不在了 = 指针留着，它回来又是它」）。
// 规矩：用户态里要知道现在在哪一层的，都问这里；别处不读 ACTIVE_PATH 那一格的值（守卫 test/active-path.test.ts）。
//   交给系统层的 active_path / layerPath 参数都是这里读出来的，所以系统层收到的路一定走得通；「选」遇到走不通的路照旧抛。
import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import { assetAtPath, readEditorScene } from "../../../lib/editor-scene/index.ts";
import type { Workbench } from "../workbench/index.ts";
import { ACTIVE_PATH } from "../workbench/keys.ts";

export interface ActivePathNow {
  /** 现在在哪一层：从根下来的一串部件的 guid，[] = 根这一层。场景读得出来时，这条路一定走得通。 */
  readonly path: readonly string[];
  /** 存着的那条路比 path 长 = 后面几段指着的部件不在了。 */
  readonly cut: boolean;
}

/** 场景读不出来（没有能读的编辑器场景、根不在了）= 没有东西可走：照存着的原样交、cut = false；这种时候叫的人本来就各自先查场景。 */
export function readActivePath(reader: AssetReader, wb: Workbench, scene: Guid): ActivePathNow {
  const stored = wb.view.get(ACTIVE_PATH, scene), sc = readEditorScene(reader, scene);
  if (!sc || !reader.has(sc.root)) return { path: stored, cut: false };
  // 「走得通」的定义只有 assetAtPath 一份；平常第一下就通，断了才往回一段一段试
  for (let n = stored.length; n > 0; n--) if (assetAtPath(reader, sc.root, n === stored.length ? stored : stored.slice(0, n)) !== null) return n === stored.length ? { path: stored, cut: false } : { path: stored.slice(0, n), cut: true };
  return { path: stored.length ? [] : stored, cut: stored.length > 0 };
}

/** 现在在哪一层。 */
export const activePath = (reader: AssetReader, wb: Workbench, scene: Guid): readonly string[] => readActivePath(reader, wb, scene).path;
