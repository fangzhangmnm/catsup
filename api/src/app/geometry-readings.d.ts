import { configureGeometryReading, texelOwnersOf, type GeometryReading } from "../derived-data/of-document.ts";
import { type PaintReads } from "../systems/paint/index.ts";
/** 几何类型（geometry_type 的名字）→ 读法。 */
export declare const GEOMETRY_READINGS: Readonly<Record<string, GeometryReading>>;
/** 一样东西的清单从哪来（存着的 attribute 和别人看到的 attribute 之间的那一串步骤）：现在只有修改器系统交的一个（修改器工单第 2 刀）。 */
export declare const GEOMETRY_STEP_SOURCES: readonly import("../derived-data/derived-attributes/step.ts").StepSource[];
/** 给一份刚建好的文档递上产品的那张表，交回这份文档（建文档的地方包一层用）。 */
export declare function withGeometryReadings<D extends Parameters<typeof configureGeometryReading>[0]>(doc: D): D;
/** 绘制系统的命令要读的两样派生数据，从一份文档上读（绘制工单第 11 刀，2026-12-10 Claude Fable 5.2）：每一格归谁、最后那一份的表面。
 *  系统层的命令的上下文里没有派生数据，所以由总接线每份文档建一份递给绘制系统的模块（paintApi）；绘制系统不 import 派生数据是怎么从文档上取的。
 *  最后那一份的面 → 存着的哪张面 = derived attributes 的来历（和 derived query「最后那一份上的落点」同一个读法）。 */
export declare function paintReadsOf(doc: Parameters<typeof texelOwnersOf>[0]): PaintReads;
