# 元婴里的「几何类型」这一层：设计稿

> created 2026-11-29 by Claude Fable 5.2；同日晚照 user 的话改成设计稿（注册制、unknown-type、单位另立一层）。as-of：三维仓本地 main，39984681 之后。
> 定了的和原话 = `ai-docs/talks/20261129-geometry-type-layer-in-yuanying.md`。**user 11-29：「不开工，我们就做设计稿，以及做加的工作项，我会排序。」** 工作项 = 上岸表第 106–110 件。形状在施工中变了要回写这一页。
> 标【定了】的是 user 说的；标【提案】的是统筹写的，没定。

## 一、它是什么

- 【定了】位置：元婴里，文档的口下面，和部件和展开并排。
- 【定了】它知道：有哪几种几何类型；每一种的真相是哪几列、每列的数据类型；每一种「表和表之间怎么连才算这种类型」的规矩。
- 【定了】它是这种几何的数据结构的专家，不知道怎么改。怎么改归自由建模。它和自由建模都要用的算法放小库。
- 【定了】几何类型用注册制，可以扩充，不写死（user：「可扩充，不写死，用注册制度」）。现在登记三种：mesh、brep、empty。
- 【定了】它不管：行号指着活着的行（元婴本来就查）；点的位置合不合理、流形不流形（归自由建模）；用户自己挂的列（任何定义都可以挂，比如刷怪区、草高、碰撞类型）；派生数据怎么算；列的单位（另立一层，第六节）。
- 【提案】目录 `src/document-model/geometry-type/`。

## 二、三种登记的类型和 unknown-type

- mesh：真相六列；规矩见第三节。
- 【定了】brep：空壳——名字登记上，真相列单子是空的，没有规矩，没有派生数据的做法，没有编辑。做 brep 的时候再填。
- 【定了】empty：算一种。没有真相列。
- 【定了】unknown-type：定义上写的类型没注册过 = 只读，不检查，不改（user：「定义上写的是没注册的：加一个unknown-type，只读，不检查不改」）。
- 没定：定义上根本没写这一格算什么；unknown-type 的「只读」管到哪（只管它的表，还是整个定义）。

## 三、维护的不变量

1. 【定了】`geometry_type` 这一格不能直接改写（换类型只能走明着的转换；转换以后再谈）。
2. 【定了】mesh：真相六列都在，每列的数据类型对；删不掉。
3. 【定了】mesh：每张面从第一个角顺着 next 走回起点；每个活着的角正好在一张面的圈上。
4. 【定了】mesh：角指着活着的边，那条边两头正是这个角的点和下一个角的点。
5. 【定了】mesh：每条边有两头；两头是两个不同的活着的点；一对点最多一行边。

【定了，「先这样」】两种跑法：落定前只查这一步碰过的行，不成立 = 拒这一步（一条命令当中暂时不成立没关系）；打开文件时整份查，不成立 = 读不懂，不自愈。

## 四、对外的口【提案】

```ts
// src/document-model/geometry-type/index.ts

export const GEOMETRY_TYPE_KEY = "geometry_type";          // 原来叫 definition_type

/** 一列真相：哪张表、哪一列、数据类型、宽、是不是行号列（指着哪张表）。 */
export interface TruthColumn {
  readonly domain: string; readonly column: string;
  readonly dataType: "f64" | "i32" | "u8" | "bool";
  readonly width: number; readonly indexOf?: string;
}

/** 一种几何类型的登记：名字、真相列、规矩。规矩的问法和元婴现成的 Rule 一样：
 *  changes = 这一步变了什么（只查碰过的）；null = 从头查全部。 */
export interface GeometryTypeEntry {
  readonly name: string;
  readonly truthColumns: readonly TruthColumn[];
  check?(reader: AssetReader, guid: Guid, changes: AssetChange | null): readonly RuleProblem[];
}

/** 登记册：登记一种；名字重了 = 抛。 */
export interface GeometryTypes {
  register(entry: GeometryTypeEntry): void;
  get(name: string): GeometryTypeEntry | undefined;          // 没登记 = undefined（unknown-type）
  /** 这个定义是哪一种：登记过的那一条；写了没登记的 = "unknown"；不是定义 = undefined。 */
  of(reader: AssetReader, guid: Guid): GeometryTypeEntry | "unknown" | undefined;
}

/** 交给文档的口的登记单：只交规矩（第三节）。 */
export function geometryTypeRegistration(types: GeometryTypes): Registration;
```

- 元婴现成的规矩的口（`Rule.check(reader, changes | null)`）够用，**不用给元婴开新的口**。
- 没定：三种类型由谁登记（这一层自带，还是外面交进来）。

## 五、拿掉的【定了：「都拿掉」】

- 工件和文档注册单上的「内置列」`builtinColumns`（一个口，整个拿掉）。
- `src/freeform/kernel/edge-rows.ts`。
- 自由建模底座里抄的真相六列的单子 `STRUCTURE`、自由建模注册单上的 `builtinColumns`。
- 网格小库 `readMesh` 里的检查：只剩把圈读出来。三角形的缓存不再每次重算都查。
- 吸附对象、交给显示的三角形和线里「两头是同一个点的边跳过」。
- 网格小库里的真相六列单子 `MESH_COLUMNS`（改成读这一层的）。
- 读 `definition_type` 的几处（`src/derived-data/of-document.ts` 等）改成问这一层。

## 六、列的单位：另立一层 attribute-unit【方向定了，设计没谈】

user 11-29：「我再反思一下，就是一个数据类型要不要带单位，我觉得要，那么我改口，归元婴，而且不是geometry type，而是加一个attribute-unit的规则，在geometry type下面，也许是和引用 命令这些平行」

- 【定了】列带单位；归元婴；不归几何类型；在几何类型下面。
- 现状：只有一列有单位——点的位置，写在表的说明里（键 `unit.point.position`，值 `1e-6 m`，常数在度量衡小库 `src/utilities/units`）；`readMesh` 和三角形的缓存各查一次「不是这句话就读不懂」。
- 没定：它维护哪几条不变量；和管引用、命令并排还是有先后。统筹的提案见讨论日记第八节。

## 七、动手时可能要报的口

- 第三节第 1 条要知道这一格原来的值。规矩的口现在只给现在的样子和「哪里被写过」，不给旧值。不够的话停下来报。
- 第 3、5 条只查碰过的行时，要问「哪些角指着这个点」「哪些边用着这一对点」，这是元婴的行号反查。规矩里拿不拿得到，动手时核；拿不到停下来报。
- unknown-type 的只读要在落定前拒掉对它的写；规矩的口够不够，动手时核。

## 八、没定的（汇总）

1. 定义上没写 `geometry_type` 算什么。
2. unknown-type 的只读管到哪。
3. 三种类型由谁登记。
4. 改名之后老文件怎么办（契约号升不升）。
5. attribute-unit 维护什么、放在哪一排。
6. 「工件落定的门里不查几何规矩」那句要不要作废（user：「也许可以sunset」）。
7. 换类型的明着的转换（user：「以后可以讨论」）。
