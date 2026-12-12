// test/checked-command-kit.ts —— 测试自己登记进元婴的命令：程序开头照参数的 schema查一遍。
// created 2026-12-05 by Claude Fable 5.2（部件引擎工单第 2 刀）。元婴的命令登记只收「名字 → 程序」，不查参数的 schema；
// 测试的工具里那些拿着写入口的命令（和自由建模的 adapter 一样）原来靠登记那一层先查样子，这里照同一套（API 的 compileParams）自己查：
// 样子不对 = 说一句 badArgs、不跑。写法和以前的 reg.define({ name, tier, doc, params, run }) 一样，tier、doc 不看。
import type { CommandRegistry, CommandSpec } from "../src/document-model/command-registry/index.ts";
import { compileParams, type Param } from "../src/systems/api/index.ts";

export interface CheckedSpec<W> extends CommandSpec<W> { readonly tier?: string; readonly doc?: string; readonly params: { readonly [key: string]: Param } }
export function defineChecked<W>(reg: CommandRegistry<W>, spec: CheckedSpec<W>): void {
  const { mismatch } = compileParams(spec.params, `define ${spec.name}: params`);
  reg.define({ name: spec.name, run: (w, p, a, comment) => {
    const m = mismatch(a);
    if (m) { comment({ code: "badArgs", why: `${spec.name}: ${m}` }); return undefined; }
    return spec.run(w, p, a, comment);
  } });
}
