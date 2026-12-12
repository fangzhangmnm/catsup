// src/systems/select/route.ts —— 两层之间的路线：两条路径分岔之后各自经过的每一层的摆放，照文件里写的读出来（不乘、不折）。
// created 2026-12-06 by Claude Fable 5.2。从 src/systems/selection-broadcasting/commands.ts 搬来（部件引擎工单第 9 刀写的 placementsAlong / routeBetween，读法没变）：
//   层级窗口里拖一行换主人（part.set_parent）也要同一条路线，读法只留这一份。路径（从编辑器场景的根下来的部件 GUID）是「选」这一家的东西，所以住这里。
//   折进部件的摆放 = 部件引擎的 placement-math.ts；乘到点上 = 管那种几何的那一家。
import type { AssetDoc, AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import { partsOf } from "../../document-model/expansion/index.ts";
import { TRANSFORM, parseTransform, placementValue } from "../../document-model/expansion/placement.ts";
import type { PlacementArg, RouteArg } from "../api/transform-schema.ts";

/** 一条路径上每一层的摆放（照文件里 transform 那一块认识的三个键）；这一层没有摆放 = 一份空的。有一层的摆放读不懂 = 交回是哪个部件。走不通 = 抛。 */
function placementsAlong(reader: AssetReader, root: Guid, path: readonly string[]): PlacementArg[] | { readonly unreadable: string } {
  const out: PlacementArg[] = [];
  let owner = root;
  for (const step of path) {
    const list = partsOf(reader, owner), it = list === "unreadable" ? undefined : list.find((x) => x.guid === step);
    if (!it) throw new Error(`routeBetween: the path ${JSON.stringify(path)} can't be walked at ${step}`);
    const block = placementValue(it.override, (reader.find(it.asset.ref, []) as AssetDoc | undefined)?.[TRANSFORM]);
    const t = block === undefined ? {} : parseTransform(block);
    if (!t) return { unreadable: step };
    out.push({ ...(t.position ? { position: t.position } : {}), ...(t.rotation ? { rotation: t.rotation } : {}), ...(t.scale ? { scale: t.scale } : {}) });
    owner = it.asset.ref;
  }
  return out;
}
/** 从 from 这一层到 to 这一层的路线：公共的那一段不算；往上的最里面的在前，往下的最外面的在前。
 *  有一层的摆放读不懂 = { unreadable: 那个部件 }（叫的人说一句，不当成没写）。路径走不通 = 抛（叫之前先确认过走得通）。 */
export function routeBetween(reader: AssetReader, root: Guid, from: readonly string[], to: readonly string[]): RouteArg | { readonly unreadable: string } {
  let n = 0;
  while (n < from.length && n < to.length && from[n] === to[n]) n++;
  const a = placementsAlong(reader, root, from), b = placementsAlong(reader, root, to);
  if (!Array.isArray(a)) return a as { readonly unreadable: string };
  if (!Array.isArray(b)) return b as { readonly unreadable: string };
  const up = a.slice(n).reverse(), down = b.slice(n);
  return { ...(up.length ? { up } : {}), ...(down.length ? { down } : {}) };
}
