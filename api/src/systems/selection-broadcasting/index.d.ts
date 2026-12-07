import type { ApiModule } from "../api/registry.ts";
/** selection 这个模块。号从 1.0.0 起；1.2.0 = selection.duplicate 加可以省的 dest、childAsset、childPart（部件引擎工单第 9 刀）；1.3.0 = 加了 selection.createParent、selection.explode（工单第 10 刀）；1.3.1 = selection.createParent 的图元改叫 separateElements（2026-12-06：只选着边、点时不再删掉没选着的面）。 */
export declare const SELECTION_API: ApiModule;
