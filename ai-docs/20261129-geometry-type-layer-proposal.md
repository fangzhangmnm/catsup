# 元婴里的「几何类型」这一层：提案（对外的口）

> created 2026-11-29 by Claude Fable 5.2。as-of：三维仓本地 main，4dde5a0e 之后。上岸表第 105 件。
> 定了的和原话 = `ai-docs/talks/20261129-geometry-type-layer-in-yuanying.md`。**这一页是提案：user 批之前不照它施工。** 形状在施工中变了要回写这一页。

## 一、它是什么

- 位置：元婴里，文档的口下面，和部件和展开并排。目录 `src/document-model/geometry-type/`。
- 它知道：有哪几种几何类型（mesh、brep、empty）；每一种的真相是哪几列、每列的数据类型；每一种「表和表之间怎么连才算这种类型」的规矩。
- 它是这种几何的数据结构的专家，不知道怎么改（user 11-29）。怎么改归自由建模。它和自由建模都要用的算法放小库。
- 它不管：行号指着活着的行（元婴本来就查）；点的位置合不合理、流形不流形（归自由建模）；用户自己挂的列（任何定义都可以挂）；派生数据怎么算；点的位置的单位。

## 二、维护的不变量

1. 每个定义的 `geometry_type` 是登记过的一种。
2. `geometry_type` 这一格不能直接改写（换类型以后再谈）。
3. mesh：真相六列都在，每列的数据类型对；删不掉。
4. mesh：每张面从第一个角顺着 next 走回起点；每个活着的角正好在一张面的圈上。
5. mesh：角指着活着的边，那条边两头正是这个角的点和下一个角的点。
6. mesh：每条边有两头；两头是两个不同的活着的点；一对点最多一行边。

brep：名字登记上，真相列单子是空的，没有规矩。empty：没有真相列，没有规矩。

两种跑法：落定前只查这一步碰过的行，不成立 = 拒这一步（一条命令当中暂时不成立没关系）；打开文件时整份查，不成立 = 读不懂，不自愈。

## 三、对外的口（提案 .h）

```ts
// src/document-model/geometry-type/index.ts

/** 几何类型的名字。写在定义的一格 property 里。 */
export type GeometryType = "mesh" | "brep" | "empty";
export const GEOMETRY_TYPE_KEY = "geometry_type";          // 原来叫 definition_type

/** 一列真相：哪张表、哪一列、数据类型、宽、是不是行号列（指着哪张表）。 */
export interface TruthColumn {
  readonly domain: string; readonly column: string;
  readonly dataType: "f64" | "i32" | "u8" | "bool";
  readonly width: number; readonly indexOf?: string;
}

/** 一种几何类型的真相列。mesh = 六列；brep、empty = 空。只有这一份，别处不许再抄。 */
export function truthColumnsOf(type: GeometryType): readonly TruthColumn[];

/** 这个定义是哪一种；不是定义、或者那一格不是登记过的一种 = undefined。 */
export function geometryTypeOf(reader: AssetReader, guid: Guid): GeometryType | undefined;

/** 交给文档的口的登记单：只交规矩（第二节那六条）。放进 src/document-model/document/standard.ts 的自带名单。 */
export const geometryTypeRegistration: Registration;
```

元婴现成的规矩的口已经够用：`Rule.check(reader, changes | null)`——`changes` 是这一步变了什么（落定前只查碰过的），`null` 是从头查全部（打开时）。**不用给元婴开新的口。**

## 四、拿掉的

- 工件和文档注册单上的「内置列」`builtinColumns`（一个口，整个拿掉）。
- `src/freeform/kernel/edge-rows.ts`。
- 自由建模底座里抄的真相六列的单子 `STRUCTURE`、自由建模注册单上的 `builtinColumns`。
- 网格小库 `readMesh` 里的检查：只剩把圈读出来。三角形的缓存不再每次重算都查。
- 吸附对象、交给显示的三角形和线里「两头是同一个点的边跳过」。
- 网格小库里的真相六列单子 `MESH_COLUMNS`（改成读这一层的）。
- `src/derived-data/of-document.ts` 等处读 `definition_type` 的地方改成问 `geometryTypeOf`。

## 五、动手时可能要报的口（现在不知道够不够）

- 第 2 条「不能直接改写」要知道这一格原来的值。规矩的口现在只给现在的样子和「哪里被写过」，不给旧值。不够的话停下来报。
- 第 4、6 条只查碰过的行时，要问「哪些角指着这个点」「哪些边用着这一对点」，这是元婴的行号反查。规矩里拿不拿得到，动手时核；拿不到停下来报。

## 六、等 user 定的

见回复和讨论日记第七节。
