import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import { evaluatedEdgeMark } from "../../derived-data/evaluated-edge-mark/index.ts";
import type { FaceRange, FaceRegion } from "../tools/face-region.ts";
type Doc = Parameters<typeof evaluatedEdgeMark>[0];
/** walk = 管这种几何的那一家引擎的走法。交回存着的面，从小到大；这张面不在、不是这一家的几何 = null。 */
export declare function faceRegionIn(doc: Doc, walk: FaceRegion, asset: Guid, face: number, range: FaceRange): readonly number[] | null;
export {};
