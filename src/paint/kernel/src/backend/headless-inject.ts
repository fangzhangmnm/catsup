// headless-inject —— 没有浏览器时装配根 WeebPaintBackend 要递的那两样（created 2026-12-17 by Claude Opus 5.5；三维绘制返工工单第 23 刀，user 12-17：
//   「而在装配根把『缺省用它』写成了静态引用 这个问题根治」「装配根不再自己引用软件显卡，显卡一律由外面递」，画笔引擎「也一起治，做成可选项」）。
//   ① 软件的显卡接口 SoftGl2Port（连着它的软件着色程序）② 画画的二维笔 TWO_D_BRUSH（引擎 + 出厂的笔设置）。
// 谁用：无头的入口（MCP）、测试。装配根和 src/ 里别的文件都不许 import 这个文件：引用了就跟进每一个嵌入方的包
//   （守卫 = test/kernel-boundary.test.mjs「the assembly root does not pull in …」）。嵌进别的程序的宿主只递自己用得到的那一样。
import { BrushEngine } from "./brush.ts";
import { DEFAULT_CONFIG } from "../common/current-brush-config.ts";
import { SoftGl2Port } from "./soft-gl2-port.ts";
import type { BackendInject, BackendBrush } from "./weebpaint-backend.ts";

/** 画画的二维笔：每一笔新建一个引擎；笔的快照没写的字段用出厂的笔设置。不带状态，几份画可以共用。 */
export const TWO_D_BRUSH: BackendBrush = Object.freeze({ createEngine: () => new BrushEngine(), defaults: DEFAULT_CONFIG });

/** 软件的显卡接口 + 画画的二维笔，加上叫的人自己要递的（同名的以叫的人的为准）。每叫一次一个新的显卡接口；要几份画共用一个，自己建好写在 gl 里。 */
export function headlessInject(inject: BackendInject = {}): BackendInject {
  return { ...inject, gl: inject.gl ?? new SoftGl2Port(), brush: inject.brush ?? TWO_D_BRUSH };
}
