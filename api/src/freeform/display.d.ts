import type { AssetReader } from "../document-model/asset-workpiece/index.ts";
import type { ShapeDisplay } from "../workpiece-view/scene-source.ts";
import type { DerivedTriMeshes } from "../derived-data/tri-mesh/index.ts";
export declare function openShapeDisplay(reader: AssetReader, tris: DerivedTriMeshes): ShapeDisplay;
