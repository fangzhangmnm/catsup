// src/systems/modifiers/modifier.ts —— 修改器的基类：每个修改器继承这一个，写五样声明加一个函数。
// created 2026-12-07 by Claude Fable 5.2（修改器工单 ai-docs/20261207-modifier-workorder.md 第 2 刀；user 12-07：「登记设计一个中心化的修改器系统啊，
//   然后不同的修改器基于这个，建议我们有一个基类。修改器都实现这个。基类要够抽象，够窄」「为什么基类要认识cage，think critically」）。
// 原理（user 12-06）：「吃进去图元吐出来图元」。一个修改器是一个纯函数：吃一份只读的图元表和自己的参数，交「吐出来有哪些行、每一行的来历、它自己算的列」。
//   它没点名的列（UV、自定义的列）由修改器系统照来历带着走（./carry.ts，只有一份实现）。
// 一个修改器不知道：元婴、撤销、命令、文件、别的修改器、它没点名的列、谁读结果、cage。
import type { Version } from "../../backward-compatibility/index.ts";
import type { ColumnInheritance, DefaultValue, Json } from "../../document-model/undo/index.ts";
import type { OriginGrade } from "../../derived-data/derived-attributes/step.ts";
import type { AttributeNumbers, AttributeTables } from "../../utilities/attribute-tables/index.ts";
import type { Param } from "../api/parameter-schema.ts";

export type { OriginGrade };

/** 修改器的作用域（user 12-07：「你需要报告是哪种，也有图标展示。现在先做第一种」）：attributes = 吃图元表吐图元表；parts = 会摆出部件（第二期）。 */
export type ModifierScope = "attributes" | "parts";

/** 一个修改器的参数：一个普通的字典。 */
export type ModifierParamValues = { readonly [key: string]: Json };

/** 参数的 schema：号（归这一种修改器自己管，写在条目的 _version 里）、每个参数长什么样、默认值（条目里每一格都明写，默认值只在加的时候用）、
 *  样子之外的规矩（problem：不对 = 一句话，对 = null）。 */
export interface ModifierParams<P extends ModifierParamValues> {
  readonly version: Version;
  readonly schema: { readonly [key: string]: Param };
  readonly defaults: P;
  problem?(params: P): string | null;
}

/** 修改器自己算的一列：整列（这种图元的行数 × 宽）。
 *  declaration（列的默认值工单第 4 刀，2026-12-17，Claude Opus 5.5）：一列只有一份声明。吃进来的表里没有的名字 = 新造的一列，必须交；已经有的名字 = 不许交，声明（连宽）照吃进来的那一份。
 *    不照办 = 抛，说是哪个修改器、哪一列（./carry.ts）。后面的修改器带这一列时读它：凭空的行填什么、夹在几行之间混不混。 */
export interface ModifierColumn {
  readonly tuple_size: number;
  readonly values: AttributeNumbers;
  readonly unit?: string;
  readonly declaration?: ModifierColumnDeclaration;
}
/** 新造的一列的声明：样子就是容器的 ColumnSpec 里那两栏（几何类型登记着的内置列 = 直接拿登记的那一份）。 */
export interface ModifierColumnDeclaration { readonly inheritance: ColumnInheritance; readonly default_value: DefaultValue }

/** 一种图元吐出来的样子：两种写法。行变了 = ModifierDomainRows；行原样不动、只换（或者加）几列 = ModifierDomainColumns。 */
export type ModifierDomainResult = ModifierDomainRows | ModifierDomainColumns;
/** 行原样不动、只换几列（平滑工单第 2 刀，2026-12-15；按角度平滑只写边的 sharp）：没点名的列原样交出去，不照来历抄；这种图元的来历 = null（行原样不动）、没有位移换算。 */
export interface ModifierDomainColumns {
  readonly sameRows: true;
  /** 这个修改器自己算的列：整列（吃进来的行数 × 宽）。吃进来的表里没有的名字 = 加一列（必须带声明）。 */
  readonly columns: { readonly [name: string]: ModifierColumn };
}
/** 行变了的那一种写法。 */
export interface ModifierDomainRows {
  readonly sameRows?: undefined;
  /** 吐出来有几行。 */
  readonly rows: number;
  /** 每一行照着吃进来的哪一行（不照着哪一行 = −1；「每一行照着一个」这一档不许有 −1）。照着一行的：活不活跟着那一行；−1 的 = 新造的，活着。 */
  readonly origin: Int32Array;
  /** 来历带权重（修改器工单第 6 刀，2026-12-08；可以不写）：origin 是 −1 的第 i 行夹在吃进来的 row[start[i] .. start[i + 1]) 这几行之间，各占 weight 那么多（加起来是 1）。
   *  没点名的列照它带：存小数的列按权重混；别的列（整数、开关、行号）取占得最多的那一行的。origin 是 −1 又没有 blend 的行 = 凭空，没点名的列填默认值。 */
  readonly blend?: { readonly start: Int32Array; readonly row: Int32Array; readonly weight: Float64Array };
  /** 这个修改器自己算的列：整列（行数 × 宽）。吃进来的表里没有的名字 = 加一列（必须带声明）。没点名的列由修改器系统照来历带（./carry.ts）。 */
  readonly columns?: { readonly [name: string]: ModifierColumn };
  /** 位移换算（修改器工单第 4 刀，2026-12-07；可以不写）：吐出来的每一行 = 它照着的那一行照这个矩阵摆过去的样子。一行 12 个数，3 × 4、一行一行排，这样东西自己的坐标。
   *  不写 = 每一行都在它照着的那一行原来的地方。这是函数自己的数学：吃进来的点动一下，吐出来的点怎么动（mirror = 镜出来的行是一个固定的反射）。
   *  用处：人在吐出来的那一行上动手时，把这一下换回存着的那一行上（src/systems/to-stored）。修改器不知道谁读它。 */
  readonly motion?: Float64Array;
}
/** 一个修改器交的：图元的种类 → 那一种吐出来的样子。没写的那一种 = 行原样不动、每一列原样。 */
export type ModifierResult = { readonly [domain: string]: ModifierDomainResult };

/** 一个夹住的坐标面：第 axis 个坐标是 0 的那一面；keep = 存着的那一半在哪一侧（1 = 正，−1 = 负；没有 = 不分。2026-12-09 加，修改器收尾）。 */
export interface ClipPlaneOf { readonly axis: 0 | 1 | 2; readonly keep?: 1 | -1 }
/** 每个修改器继承这一个：五样声明加一个函数。 */
export abstract class Modifier<P extends ModifierParamValues = ModifierParamValues> {
  /** 条目里的 type。 */
  abstract readonly type: string;
  /** 作用域。 */
  abstract readonly scope: ModifierScope;
  /** 吃哪几种几何类型（geometry_type 的名字）。 */
  abstract readonly geometryTypes: readonly string[];
  /** 参数的 schema：查参数、界面、默认值。 */
  abstract readonly params: ModifierParams<P>;
  /** 来历到哪一档。
   *  凭空造出来的面（来历是 −1、又没有 blend）在上面画不了：绘制靠来历回到存着的面去铺 UV（绘制返工工单 24.3）。要能画 = 交来历，或者自己带 UV 那一列，或者人先应用。 */
  abstract readonly origin: OriginGrade;
  /** 排在清单最后（可以不写；平滑工单第 2 刀，2026-12-15）：写了 = modifier.add 把它加在最后，别的修改器加在它前面，modifier.move 不把它挪离最后、不把别的挪到它后面。
   *  这是这一种修改器自己的意思（按角度平滑写的是最后那份表的 sharp）；读的时候照文件里写的先后算，不替人重排。 */
  readonly last?: boolean;
  /** 纯函数：只读吃进来的这一份。 */
  abstract evaluate(input: AttributeTables, params: P): ModifierResult;
  /** 夹住（可以不写；2026-12-08，Blender 镜像修改器的 Clipping）：存着的点不许穿过、落在上面的点不许离开的坐标面——这样东西自己坐标架里第 axis 个坐标是 0 的那一面。
   *  这是函数自己的数学：存着的点过了这一面，吐出来的两半就叠在一起；面上的点离开这一面，两半之间就裂开。谁照它办修改器不知道。 */
  clipPlanes?(params: P): readonly ClipPlaneOf[];
  /** 吐出来大约有多少行（可以不写；修改器工单第 6 刀，2026-12-08）：图元的种类 → 大概的行数，不用真算一遍。这是函数自己的数学（细分 = 每一级四倍）。
   *  用处：会很大时叫的人先问一句再做。谁问、问了怎么办修改器不知道；命令不看它。 */
  outputRows?(input: AttributeTables, params: P): { readonly [domain: string]: number };
}
