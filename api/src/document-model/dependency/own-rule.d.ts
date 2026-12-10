import type { Rule } from "../asset-workpiece/index.ts";
import { DependencyGraph } from "../../derived-data/dependency-graph/index.ts";
export declare const ONE_OWNER = "one-owner";
/** 归属的引用的规矩。dependencyOf = 用的人那一张依赖图，或者交回它的函数。 */
export declare function ownRules(dependencyOf: DependencyGraph | (() => DependencyGraph)): readonly Rule[];
