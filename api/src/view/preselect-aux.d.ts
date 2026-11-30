import type { PickHit } from "../systems/pick/index.ts";
import type { SnapWorld } from "../derived-data/snap-world/index.ts";
import type { AuxItem } from "../look/aux.ts";
export declare function preselectAux(w: SnapWorld, hit: PickHit, layerPath: readonly string[]): AuxItem[];
