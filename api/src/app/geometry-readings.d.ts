import { configureGeometryReading, type GeometryReading } from "../derived-data/of-document.ts";
/** 几何类型（geometry_type 的名字）→ 读法。 */
export declare const GEOMETRY_READINGS: Readonly<Record<string, GeometryReading>>;
/** 一样东西的清单从哪来（存着的 attribute 和别人看到的 attribute 之间的那一串步骤）：现在只有修改器系统交的一个（修改器工单第 2 刀）。 */
export declare const GEOMETRY_STEP_SOURCES: readonly import("../derived-data/derived-attributes/step.ts").StepSource[];
/** 给一份刚建好的文档递上产品的那张表，交回这份文档（建文档的地方包一层用）。 */
export declare function withGeometryReadings<D extends Parameters<typeof configureGeometryReading>[0]>(doc: D): D;
