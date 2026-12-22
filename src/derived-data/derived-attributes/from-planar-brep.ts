// planar_brep 的显式平滑标记派生出最终的硬边列。
// GPT-6.2 Sol（Codex，型号由用户在本次会话确认）· 2026-12-21
import { GEOMETRY_TYPE_KEY, geometryTypeName, MESH_BUILTIN_COLUMNS } from "../../document-model/geometry-type/index.ts";
import type { Step, StepSource } from "./step.ts";
import type { AttributeTables } from "../../utilities/attribute-tables/index.ts";
import { markerOf } from "../../../lib/mesh/index.ts";

const SHARP = "sharp_edge";
const { inheritance, default_value } = MESH_BUILTIN_COLUMNS.sharp_edge;
const SHARP_COLUMN = Object.freeze({ name: SHARP, tuple_size: 1, inheritance, default_value });

const sharpFromSmooth: Step = {
  origin: "rows-unchanged",
  columnDependencies: [{ output: ["edge", SHARP], inputs: [["edge", "smooth"]] }],
  elementwise: true,
  evaluate(input) {
    if (!input.domains().includes("edge")) return { tables: input, origin: () => null };
    const n = input.rows("edge"), sharp = new Uint8Array(n), smooth = markerOf(input, "edge", "smooth", n);
    for (let e = 0; e < n; e++) if (input.alive("edge", e) && !smooth(e)) sharp[e] = 1;
    const columns = [...input.columns("edge").filter((c) => c.name !== SHARP), SHARP_COLUMN];
    const tables: AttributeTables = {
      ...input,
      columns: (d) => d === "edge" ? columns : input.columns(d),
      column: (d, c) => d === "edge" && c === SHARP ? sharp : input.column(d, c),
    };
    return { tables, origin: () => null };
  },
};

export const PLANAR_BREP_STEPS: StepSource = {
  keys: new Set([GEOMETRY_TYPE_KEY]),
  stepsOf: (reader, asset) => geometryTypeName(reader, asset) === "planar_brep" ? [sharpFromSmooth] : [],
};
