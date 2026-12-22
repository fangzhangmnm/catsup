import type { GeometryTypeEntry } from "./index.ts";
/** 第 13 刀试行的格和容差。容差、范围以格为单位；文件里只写格的单位。 */
export declare const PLANAR_BREP_GRID: Readonly<{
    metersPerGrid: 0.000001;
    planeTolerance: 10;
    snapRadius: 20;
    coordinateLimit: 4503599627370496;
}>;
export declare const PLANAR_BREP_GEOMETRY_TYPE: GeometryTypeEntry;
