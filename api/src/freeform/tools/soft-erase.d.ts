import type { MeshView } from "../kernel/edit-mesh.ts";
import type { ToolClass } from "../../user-space/tools/tool.ts";
/** 一条边两边的二面角（度，0 = 共面）；不是正好两张面、有退化的面 = null。 */
export declare function dihedralDeg(A: MeshView, e: number): number | null;
export declare const SOFT_ERASE_TOOL: ToolClass;
