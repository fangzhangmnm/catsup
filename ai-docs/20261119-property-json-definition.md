# 定义：property 用 JSON，attribute 用数组（给施工的唯一依据）

> **作废（2026-11-19，Claude Fable 5.2）**：这一份把所有属性堆成一份大 JSON，user 否了（总账 1.203 之后）。现行的是 `20261119-two-kinds-of-data-definition.md`。留着只为查经过。

> created 2026-11-19 by Claude Fable 5.2（Catsup统筹）
> as-of 分支 foundation-1 68d21c63 / 2026-11-19
> **状态：草稿，等 user 看过例子才算数。** 出处：总账 1.199、1.201、1.202、2.226。这一份只写定义，不写机制；函数、模块、怎么分由施工的人定。定义没写的不做，列出来。

## 一、一句话

公共块从「一堆定死形状的表」改成一份 JSON。部件块和几何块的写法一个字节不变。

## 二、两样真相

- **property**：每个身份一份 JSON。键是属性名，值的形状自由。
- **attribute**：对齐的数组。几何块里的点、线、面；部件块里的部件（身份、在谁里面、摆的是谁、位置、旋转、缩放、在哪一层、藏、锁）。

「明细」这第三样没有了：一串东西就是一个值为数组的属性。

## 三、从现在的表到 JSON，一条一条对过去

| 现在 | 以后 |
|---|---|
| 公共块里一张属性表的一行 | 那个身份名下的一个键，键 = 表名，值 = 一个对象，对象的键 = 栏名 |
| 没有栏的表（`scene`） | 键在，值是 `{}` |
| 明细表的几行（`material_slot`） | 一个键，值是数组，一行一个对象 |
| 可选的栏没写 | 那个键不出现 |
| 引用栏（指着一个身份） | `{ "ref": "<GUID>" }` |
| 整数格的栏（位置） | 数，单位见第五节 |
| 一样东西带两行同一种属性（现在算毛病） | 写不出来，键只有一个 |
| 人加的表、人加的栏、不认识的 | 名下别的键、别的值，什么形状都行；程序不碰、一直带着、列得出来 |

哪些留在部件块里不进 JSON：`part`、`position`、`rotation`、`scale`、`in_layer`、`locked`、`hidden`，照现在的写法。部件上别的属性（名字、人加的）进 JSON，挂在那个部件的身份名下。

## 四、一个写全了的例子

一把椅子用木头，木头用一张木纹；房子是场景，摆了两把椅子，一把在「家具」层上；从外面的文件嵌入了一盏灯；椅子上有一个人加的「价格」。

包里的先后：清单 → 头 → 属性 → 二进制块。

`workpiece/common.json`（GUID 写成短的，方便看）：

```json
{
  "identities": {
    "chair": {
      "definition": { "kind": "mesh", "file": "workpiece/geometry/chair.safetensors" },
      "part_block": { "file": "workpiece/parts/chair.safetensors" },
      "name": { "text": "椅子" },
      "material_slot": [ { "code": 0, "material": { "ref": "wood" } } ],
      "mirror": { "mode": "edit", "axis": "x" },
      "价格": 199
    },
    "wood": {
      "material": { "color": [0.6, 0.4, 0.2], "color_texture": { "ref": "grain" } },
      "name": { "text": "木头" }
    },
    "grain": {
      "texture": { "value": "color", "content": "image", "media_type": "image/png", "size": [1, 1], "file": "workpiece/texture/grain.png" }
    },
    "house": {
      "definition": { "kind": "empty" },
      "part_block": { "file": "workpiece/parts/house.safetensors" },
      "name": { "text": "房子" },
      "scene": {}
    },
    "furniture": { "layer": { "visible": true }, "name": { "text": "家具" } },
    "lamps-file": { "external_file": { "path": "../library/lamps.catsup" } },
    "lamp": {
      "imports": { "file": { "ref": "lamps-file" }, "remote_guid": "lamp-over-there", "how": "embed", "as": "definition", "stamp": "…", "seal": "…" }
    },
    "p1": { "name": { "text": "靠窗的那把" } }
  },
  "units": { "texture.size": "m", "definition.coplanar_tolerance": "m", "uv_set.cells_per_meter": "cell/m" }
}
```

`workpiece/parts/house.safetensors`（照现在的写法，不变）：身份表里有 `p1`、`p2`，还有占位的 `house`、`chair`、`furniture`；`part` 两行（都在 `house` 里，都摆 `chair`）；`position` 两行；`in_layer` 一行（`p1` 在 `furniture`）。

嵌入的灯：它的属性在口岸自己的那一份 JSON 里，写法和上面一样；它的几何块、部件块在 `imports/` 下。口岸里存的是进口好的东西（已经是这边的写法）。

## 五、单位和引用

- 带单位的数：照现在给数组写单位的办法，搬到 JSON 里——文件里有一个 `units`，写明哪个属性的哪个键是什么单位。光看文件就知道是多少。
- 引用一律写成 `{ "ref": "<GUID>" }`，这样不认识的属性里的引用也认得出来：查谁在用谁、抄的时候跟过去、显示找不到，都靠它。
- 指着的身份文件里没有 = 找不到，照常读、照常存、界面上显示出来。不算毛病。

## 六、上层看到什么

读、列、写三样：给身份和属性名，读到一个值或者「没有」；一个身份有哪些属性；给身份、属性名和一个值，或者拿掉。写了就有，不需要声明。行号、格子数、每栏的类型不露到这一层以上。

## 七、查的结构

谁指着谁、展开、层的池，都是从上面两样真相算出来的，丢了能重建。常走的路不读 JSON。属性改了之后把引用整份重查一遍是允许的（预算见下）。

## 八、预算（user 给的）

存盘 100 毫秒到 10 秒；一次编辑落定几十到两百毫秒；拖动中 30 到 60 帧。它们用来判断哪里值得做增量，不是要去量的验收线。

## 九、攻了一遍（只一遍）

1. 属性的撤销要和数组的撤销在同一条时间线上：一步里既改了属性又挪了部件，撤销要一起回去。怎么接由施工的人定；现成的表和撤销的引擎可以拿来装「身份、属性名、值」。
2. 不认识的属性里的引用，不写成 `{ "ref": … }` 就认不出来。所以第五节把它定成写法，人加的属性想被跟着走也照这个写。
3. 文件头要小（扫一百份文件只读开头）：头的内容照现在不变（清单、外面的文件、来历、货架、自己有哪些资源），写法跟着改成 JSON；属性那一份排在头后面。
4. 部件很多、又各有名字时，属性那一份会很大。存盘预算到 10 秒，够；真不够时再给个别属性用可选的对齐存法，上层看不出来。
5. 老的新格式文件（今晚和之前转出来的）不兼容：照规矩用转换工具重转，程序里不留读旧写法的路。

## 十、怎么算做对

- 第四节的例子读得进，存出去再读，一样。
- 23 份真文件转成这个写法，展开的结果和现在一样。
- 人加一个从没见过的属性：存、重开、撤销、重做之后都在。
- 今晚的三条全流程照过，再加「提出去一把带木头的椅子，木头跟着走」。
