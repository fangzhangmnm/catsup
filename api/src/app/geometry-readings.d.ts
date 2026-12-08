import { configureGeometryReading, type GeometryReading } from "../derived-data/of-document.ts";
/** 几何类型（geometry_type 的名字）→ 读法。 */
export declare const GEOMETRY_READINGS: Readonly<Record<string, GeometryReading>>;
/** 给一份刚建好的文档递上产品的那张表，交回这份文档（建文档的地方包一层用）。 */
export declare function withGeometryReadings<D extends Parameters<typeof configureGeometryReading>[0]>(doc: D): D;
