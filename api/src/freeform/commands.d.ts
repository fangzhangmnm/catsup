import type { AssetWriter } from "../document-model/asset-workpiece/index.ts";
import { type CommandRegistry } from "../document-model/command-registry/index.ts";
import { type ApiCommandSpec, type ApiModule } from "../systems/api/index.ts";
/** 命令（mesh.*）登记进一本登记册。 */
/** described 给了 = 每条命令对外怎么叫（名字、说明、参数的样子）顺手放进去（给 API 的登记用；FREEFORM_API_MODULE 就是这么收的）。
 *  adapter（部件引擎工单第 2 刀，2026-12-05）：这些命令是系统层的东西，程序却登记在元婴的登记里、拿着元婴的写入口。元婴不查参数的样子，
 *  所以每条的程序开头自己照参数的样子查一遍（不对 = 说一句 badArgs、不跑）：不经 APIRegistry 直接对着文档叫的人（测试、公共随机乱走）得到的回答一样。消灭 adapter 时这一道一起没。 */
export declare function registerFreeformCommands(reg: CommandRegistry<AssetWriter>, described?: ApiCommandSpec[]): void;
/** 自由建模的登记：只登命令（mesh.* 19 条），不交规矩、不建表。形状就是 src/document-model/document 的 Registration（新的线里别的库不许 import src/document-model/document，这里照形状写）。 */
export declare const FREEFORM_REGISTRATION: {
    readonly name: "freeform";
    commands(reg: CommandRegistry<AssetWriter>): void;
};
/** 自由建模的命令在 API 里的登记：模块 mesh，adapter 这一层（程序在元婴的登记里）。号从 1.0.0 起算（user 2026-12-05）；1.1.0 = 加了 mesh.transform（工单第 5 刀）。 */
export declare const FREEFORM_API_MODULE: ApiModule;
