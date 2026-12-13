// src/systems/api/faces-arrived.ts —— face 到了另一个定义之后，照声明逐家叫：统筹的系统用的那一个函数，和统筹的命令上那一个转手的参数。
// created 2026-12-13 by Claude Fable 5.2（绘制工单 ai-docs/20261209-paint-workorder.md 第 30 刀；设计 = 工单第四节「面跨定义的那一下谁来叫」，user 12-13 看过思路）。
//
// 谁知道什么：
//   · 在 face 上挂着东西的那一家（绘制系统：画；修改器系统：修改器清单）在自己的模块上声明一条命令（ApiModule.facesArrived），参数定死（FacesArrivedArgs）。
//   · 统筹的系统（部件引擎、selection-broadcasting）做完几何那一步（face 抄进、分进另一个定义；管几何的那一家交回它们在那边的行号）叫 announceFacesArrived。
//     它不认识任何一家：有哪几家问 API 的登记，照模块登记的先后一家一家叫。
//   · 每一家自己的参数（新建东西用的 GUID、怎么配……）从统筹的命令的 arrival_options 进来：一个字典，键 = 声明的那个模块的前缀，值原样递给那一家（FacesArrivedArgs.options）。
//     统筹的命令不看里面。键不是声明了的模块 = 整条不做（写错了名字不静默）。
//     新建东西用的 GUID 由叫的人先铸好递进来（照做成唯一的做法：命令里不铸 GUID）；要几个由那一家交一个读法给用户态数。
//   · 有一家说做不了 = 外面统筹的那一条整条不做、说它说的那一句（和统筹的系统叫别的命令一样）。
// 直接叫几何命令（mesh.duplicate、mesh.separate）不经这里：属性的数照抄、挂着的东西不跟（和 Blender 一样）；只有统筹的命令带着。
import { CommandCanceled } from "../../document-model/command-registry/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { CommandContext } from "./registry.ts";
import type { Param } from "./parameter-schema.ts";

/** 统筹的命令上转手的那一个参数。 */
export const ARRIVAL_OPTIONS = { schema: { kind: "json" }, optional: true, doc: "For the commands that systems declare for faces arriving in another definition (they bring along what hangs on the faces: paint, modifiers): a dictionary keyed by the declaring module's prefix (paint, modifier); each value is handed as it is to that module's command as its options (see paint.faces_arrived, modifier.faces_arrived). A key that is not a declaring module = nothing is done (badArgs)." } as const satisfies Param;

/** arrival_options 是不是一个字典、键是不是都有人认领；不是 = 抛 CommandCanceled(badArgs)。统筹的命令在动手之前叫一次（查不过 = 一格没写）。 */
export function checkArrivalOptions(ctx: CommandContext, cmd: string, options: Json | undefined): void {
  if (options === undefined) return;
  const bad = (what: string): never => { throw new CommandCanceled({ code: "badArgs", why: `${cmd}: arrival_options ${what}` }); };
  if (options === null || typeof options !== "object" || Array.isArray(options)) bad("is a dictionary keyed by module prefix");
  const known = new Set(ctx.facesArrivedCommands().map((x) => x.module));
  for (const k of Object.keys(options as object)) if (!known.has(k)) bad(`has the key ${JSON.stringify(k)}, and no module of that prefix declares a command for arriving faces (${[...known].join(", ") || "none"})`);
}

/** face 到了另一个定义：照声明逐家叫。faces 空、from 和 dest 是同一个 = 不叫。有一家没做 = 抛它说的那一句（外面那一条跟着整条不做）。 */
export function announceFacesArrived(ctx: CommandContext, arrived: { readonly from: Guid; readonly dest: Guid; readonly faces: readonly number[] | undefined; readonly moved: boolean }, options: Json | undefined): void {
  if (!arrived.faces || !arrived.faces.length || arrived.from === arrived.dest) return;
  const given = options !== undefined && options !== null && typeof options === "object" && !Array.isArray(options) ? (options as { readonly [k: string]: Json }) : {};
  for (const { module, name } of ctx.facesArrivedCommands()) {
    const own = Object.prototype.hasOwnProperty.call(given, module) ? given[module] : undefined;
    const r = ctx.call(name, { from: arrived.from, dest: arrived.dest, faces: [...arrived.faces], moved: arrived.moved, ...(own !== undefined ? { options: own } : {}) });
    if (!r.done) throw new CommandCanceled(r.said);
  }
}
