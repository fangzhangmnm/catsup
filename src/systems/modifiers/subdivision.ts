// src/systems/modifiers/subdivision.ts —— 细分（subdivision）：Catmull–Clark，分 levels 级。来历的档 = 有新造的行。
// created 2026-12-08 by Claude Fable 5.2（修改器工单 ai-docs/20261207-modifier-workorder.md 第 6 刀；user 12-06：「现在只需要mirror和subdiv。
//   subdiv我估计会很少用，只是用来和mirror并排帮助你看出形状的」）。
// 分的算法在小库 src/utilities/subdivision（不依赖格式）；这里只包一层：从图元表里拿出多边形网格的真相六列交给它，把它交回来的摆成修改器交的样子。
// 定了的（11-10、11-14）：只平滑位置这一列；别的列一律线性分（UV 的区域照样一分四、不做平滑）；对称在细分之前（排在 mirror 后面，两半接成一个光滑的形状）。
// 行怎么排、每一行的来历 = 小库文件头：吃进来的行都留在原来的行号上（老点、每条边的第一段、每张面的第一个四边形、老点上的角），新造的在末尾。
//   所以别的列里存着的行号在结果里照旧指得准；应用（modifier.apply）照行号写回去就对。
// 没点名的列由修改器系统照来历带（./carry.ts）：面、分出来的两段边整行照抄（材质槽、棱、藏、接缝跟着走）；面里面新长的边 = 凭空（标记都是关的）；
//   新点、新角夹在老的之间（小数的列线性混）。
// 这里知道多边形网格的真相六列的名字；不知道元婴、谁读结果。
import { version } from "../../backward-compatibility/index.ts";
import type { AttributeTables } from "../../utilities/attribute-tables/index.ts";
import { catmullClark } from "../../utilities/subdivision/index.ts";
import { Modifier, type ModifierParams, type ModifierResult } from "./modifier.ts";

export type SubdivisionParams = { readonly levels: number };

export class SubdivisionModifier extends Modifier<SubdivisionParams> {
  readonly type = "subdivision";
  readonly scope = "attributes" as const;
  readonly geometryTypes = Object.freeze(["mesh"]);
  readonly origin = "has-new-rows" as const;
  readonly params: ModifierParams<SubdivisionParams> = Object.freeze({
    version: version(1, 0, 0),
    schema: Object.freeze({ levels: Object.freeze({ schema: Object.freeze({ kind: "number" as const }), doc: "How many times every face is split (Catmull–Clark): a whole number, 1 or more. Each level makes about four times as many faces." }) }),
    defaults: Object.freeze({ levels: 1 }),
    problem: (p: SubdivisionParams): string | null => (Number.isInteger(p.levels) && p.levels >= 1 ? null : "levels is a whole number, 1 or more"),
  });

  /** 分一级 = 每个角一个四边形，之后每一级四倍（照表的行数估，含死的行）。 */
  outputRows(input: AttributeTables, params: SubdivisionParams): { readonly [domain: string]: number } {
    let face = input.domains().includes("corner") ? input.rows("corner") : 0;
    for (let l = 1; l < params.levels; l++) face *= 4;
    return { face, corner: 4 * face };
  }

  evaluate(input: AttributeTables, params: SubdivisionParams): ModifierResult {
    const domains = input.domains();
    if (!["point", "corner", "face", "edge"].every((d) => domains.includes(d))) return {};
    const alive = (d: string): Uint8Array => { const n = input.rows(d), a = new Uint8Array(n); for (let r = 0; r < n; r++) a[r] = input.alive(d, r) ? 1 : 0; return a; };
    const out = catmullClark({
      pointRows: input.rows("point"), pointAlive: alive("point"), position: input.column("point", "position"),
      edgeRows: input.rows("edge"), edgeAlive: alive("edge"), edgePoint: input.column("edge", "point"),
      cornerRows: input.rows("corner"), cornerAlive: alive("corner"), cornerPoint: input.column("corner", "point"), cornerNext: input.column("corner", "next"), cornerEdge: input.column("corner", "edge"),
      faceRows: input.rows("face"), faceAlive: alive("face"), faceCorner: input.column("face", "corner"),
    }, params.levels);
    const m = out.mesh, ints = (x: ArrayLike<number>): Int32Array => (x instanceof Int32Array ? x : Int32Array.from(x as ArrayLike<number>));
    return {
      point: { rows: m.pointRows, origin: out.origin.point, blend: out.blend.point, columns: { position: { tuple_size: 3, values: m.position } } },
      edge: { rows: m.edgeRows, origin: out.origin.edge, columns: { point: { tuple_size: 2, values: ints(m.edgePoint) } } },
      corner: { rows: m.cornerRows, origin: out.origin.corner, blend: out.blend.corner,
        columns: { point: { tuple_size: 1, values: ints(m.cornerPoint) }, next: { tuple_size: 1, values: ints(m.cornerNext) }, edge: { tuple_size: 1, values: ints(m.cornerEdge) } } },
      face: { rows: m.faceRows, origin: out.origin.face, columns: { corner: { tuple_size: 1, values: ints(m.faceCorner) } } },
    };
  }
}
