import type { AttributeTables } from "../../utilities/attribute-tables/index.ts";
import type { Step } from "../../derived-data/derived-attributes/step.ts";
/** 从存着的那一份起，照先后跑完给的几步，交最后那一份表。 */
export declare function runSteps(stored: AttributeTables, steps: readonly Step[]): AttributeTables;
