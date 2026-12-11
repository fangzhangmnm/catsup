// src/user-space/tools/auto-weld.ts —— 自动焊接的马后炮：一份定义，炸开、合并进这个（以后别的「几样东西并进一份几何」）都用它。
// 2026-12-07 Claude Opus 5.5；user 12-07：「炸开的时候加一个马后炮就是自动焊接」「只焊接两个被合并物体之间的」「不同的自动焊接应该走一个共用的路径」。
//
// 两层各一份，不抄第二份：
//   · 怎么焊 = 系统层一处：part.explode 的 weld（合并进这个经 part.join 交给它，炸开经 selection.explode 交给它）；
//     一份里面自己的点不互相焊，份和份之间、份和原来的之间焊，找重合点 = 管这种几何的那一家的 weldElements（mesh = mesh.merge，group by_distance、only_unselected）。
//   · 马后炮上长什么样 = 这个文件：「自动焊接」开关（出厂关，上条）+「焊接距离」（出厂 0.0001 米，同按距离合并）；
//     开着时标题后面写焊掉了几个点（命令说的 merged）/ 没焊（weldSkipped）。
// 用它的那一项只交一样东西：给一个焊接距离（不焊 = null）要交哪几条调用。

import type { Call } from "../../document-model/undo/index.ts";
import type { LastStepEdit } from "./tool.ts";

/** 自动焊接的出厂距离 = mesh.merge 的 distance 的默认（0.0001 米，同按距离合并）。 */
export const AUTO_WELD_DISTANCE = 0.0001;

/** 这一串命令说的话里焊掉了几个点；说了 weldSkipped = null（没焊）。 */
export function weldedCount(said: readonly { readonly code: string }[]): number | null {
  if (said.some((c) => c.code === "weldSkipped")) return null;
  return said.filter((c) => c.code === "merged").reduce((t, c) => t + Number((c as { count?: unknown }).count ?? 0), 0);
}

/** 带自动焊接的马后炮。title = 那一步的名字；callsOf(焊接距离 | null) = 照这个参数重做那一步要交的调用（落定时交的那一份 = callsOf(null)）。 */
export function autoWeldLastStepEdit(title: string, callsOf: (weld: number | null) => readonly Call[]): LastStepEdit {
  const S = "session" as const;
  let welding = false;
  return {
    title,
    fields: [
      { key: "weld", def: { kind: "bool", label: "自动焊接", def: false, scope: S, onBar: true } },
      { key: "distance", def: { kind: "number", label: "焊接距离", def: AUTO_WELD_DISTANCE, min: 0, max: 10000, step: 0.0001, quantity: { q: "length" }, scope: S } },
    ],
    values: { weld: false, distance: AUTO_WELD_DISTANCE },
    note: (said) => {
      if (!welding) return null;
      const n = weldedCount(said);
      return n === null ? "没焊：这种几何不能焊" : n > 0 ? `焊掉了 ${n} 个点` : "没有重合的点";
    },
    changed: (v) => {
      const d = Number(v.distance);
      if (!(d >= 0)) return null;
      welding = v.weld === true;
      return callsOf(welding ? d : null);
    },
  };
}
