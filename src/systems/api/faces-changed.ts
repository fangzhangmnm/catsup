// src/systems/api/faces-changed.ts —— 一个定义里的 face 换了之后，照声明逐家叫：管几何的那一家用的那一个函数。
// created 2026-12-28 by Claude Code（user 12-28：并面「给新面重新铺一块 UV，把两半的画搬过去，并提示一句」、应用镜像「两倍的独立的画」）。
//
// 和 ./faces-arrived.ts 是一对：那边 = face 到了另一个定义，这边 = 还在同一个定义里、face 换了（几张并成一张、长出来新的、整份换掉）。
//   · 在 face 上挂着东西的那一家（绘制系统：画）在自己的模块上声明一条命令（ApiModule.facesChanged），参数定死（FacesChangedArgs）。
//   · 管几何的那一家不认识任何一家：命令做完那一下交出「哪几张是新长的、哪几张是并出来的、各是哪几块并成的」。
//   · 有一家说做不了 = 那条几何命令整条不做、说它说的那一句。
import { CommandCanceled } from "../../document-model/command-registry/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { CommandContext, JoinedFaceJson } from "./registry.ts";

/** 照声明逐家叫。没有新长的、也没有并出来的 = 不叫。 */
export function announceFacesChanged(ctx: CommandContext, changed: { readonly asset: Guid; readonly born: readonly number[]; readonly joined: readonly JoinedFaceJson[] }): void {
  if (!changed.born.length && !changed.joined.length) return;
  for (const { name } of ctx.facesChangedCommands()) {
    const r = ctx.call(name, { asset: changed.asset, born: changed.born, joined: changed.joined as unknown as Json });
    if (!r.done) throw new CommandCanceled(r.said);
  }
}
