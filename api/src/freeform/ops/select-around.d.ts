import type { MeshView } from "../kernel/edit-mesh.ts";
import type { LinkedFrom } from "./select-linked.ts";
/** isSharp = 这条边标没标 sharp（算法不认识列，命令读好了交进来）。 */
export declare function selectAround(m: MeshView, from: LinkedFrom, isSharp?: (e: number) => boolean): {
    point: number[];
    edge: number[];
    face: number[];
};
