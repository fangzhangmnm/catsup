# tools/convert-legacy —— 老 .catsup / .glb → 契约第三稿的工程文件

> as-of 2026-11-17 · created 2026-11-16 by Claude Opus 5.5（统筹 11-16 夜契约稿第十节施工单）· 第二段丙（2026-11-17，Claude Opus 5.5）整份改到第三稿（`ai-docs/20261117-file-contract-draft3.md`）+ 新库

只做转换和核对，不动 app（`src/` 一行不改）。转出来的文件是 user 的作品，不进仓，放检疫目录旁边新开的文件夹。

**读写只有一份**：全走 `lib/file-format`（建行、建几何块 / 贴图块、存盘、打开、装进来）和 `lib/binary-layout`（zip、safetensors）。这个文件夹自己不写 zip、不碰 safetensors 的头（守卫 = `test/file-format-guard.test.ts` 第 ⑥ 条）；压缩和解压用 node 自带的 zlib，经 `node-zip-codec.ts` 递给库。

## 怎么跑

```bash
# 转换 + 读回 + 核对（每份一张 .report.md，最后一张 summary.md）
node tools/convert-legacy/run.ts <老文件夹> <输出文件夹> --skip=20261024-d1e6.glb --tank=20261025-tonk.glb
# 拿别人的实现对照：普通解压工具 + Python zipfile + 官方 safetensors 库（要 numpy + safetensors；本机 = ~/venvs/pytorch）
~/venvs/pytorch/bin/python -I tools/convert-legacy/check-official.py <输出文件夹>
# 对抗自测：经新库故意改坏一处 / 直接改 zip，核对和读法都得抓到；拆矩阵拿随机矩阵对（只读，不写东西）
node tools/convert-legacy/selftest-mutations.ts <老文件夹> --skip=20261024-d1e6.glb
```

不出声、不开浏览器。

`run.ts` 每一份查：每个块解开再编码逐字节一样；整份不改再存一次逐字节一样；同一份老文件从头再转一遍逐字节一样；数据层名单里人的东西为零（自定义属性块、不认识的条目、清单里不认识的键；第三十七节把「没理的东西是零」改成这一句）；`verify.ts` 和现行读法逐项比全对上。

## 每个文件

| 文件 | 管什么 |
|---|---|
| `read-legacy.ts` | 用现行读法 `readCatsup` 读老文件；老文件里没写身份的条目，现行读法每次随机现铸，这里借 `src/identity/guid.ts` 的录音带按「文件字节的 sha256 + 第几个」铸，同一份文件转几次都一样 |
| `convert.ts` | 现行读法读出来的东西 → 经新库建出第三稿的文件；规则照第三稿第六节（第一稿第六节、第十一节照旧），点名的都记进报告 |
| `placement.ts` | 老摆放的 3×4 矩阵拆成位置 / 旋转 / 缩放；有切变 = 这一份不转、报告点名是哪个物体 |
| `builtins.ts` | 默认层的新 GUID（2026-11-17 随机铸、写死）+ 老 GUID 的对照表；老文件里的内置正面 / 背面材质怎么认（转成空） |
| `conventions.ts` | 转换和核对共用的、稿里没写死的几样写法（身份怎么算、工作台条目名、贴图块后缀） |
| `mint.ts` | 新铸的身份要能重现：sha256(来源 + 用途) |
| `verify.ts` | 新库读回来，不信转换的中间结果，从老文件那一侧独立推「应该是什么」逐项比 |
| `run.ts` | 跑一个文件夹 |
| `node-zip-codec.ts` | 递给库的压缩和解压（node 的 zlib，等级 9） |
| `check-official.py` | 拿别人的实现对照 |
| `selftest-mutations.ts` | 对抗自测 |

## 第三稿没写死、小弟定的（2026-11-17，报统筹）

- **树**：根定义、摆了多次的定义、一次都没摆的定义各成一棵树；场景的 GUID = 定义的 GUID，场景的名字 = 定义的名字。
- **最上面的物体**：GUID = `mintFrom(定义, "top object")`，没有名字、没有位置 / 旋转 / 缩放 / 层 / 锁 / 藏；它用的几何 = 定义的几何。
- **几何的 GUID**：成树的定义 = `mintFrom(定义, "geometry")`；只摆一次的定义并成普通物体，几何用定义的 GUID（老文件里那份身份留在几何上）。
- **名字**：只摆一次的 = 摆放的名字，没有就用定义的；摆树的物体 = 摆放的名字（没有就不写）。
- **内置的**：默认层照对照表换成新 GUID、在 common 里照样一行层。内置的正面 / 背面材质拿掉了（第三十七节）：老文件材质槽里指着它们的那一格，新文件里是空（`.has` 假、值 0）；画成什么样归画风，不补偿。
- **工作台**：一个条目 `workbench/desk.json` = `{ open_scene, settings, scale_references, desk }`（嵌着写，不摊平）；设置照现行读法 `settingsNow` 读出来明着写，尺度参考没写的写现行默认 `DEFAULT_SCALE_REFS`；桌面态去掉 `extra`。参考窗的文件 = `workbench/references/<老路径>`。
- **贴图块的后缀**：png / jpg / webp / gif，分层的画 = ora。
- **占位的行**：老文件里画指着、但文件里没有的排法 / 贴图 = common 里一行不在的占位（断的引用），报告里点名。
- **孩子的先后**：老文件里孩子有先后（存盘的顺序）；第三稿没有放先后的列，新文件里只是照老的先后写行，读的人不该靠它。
- **几何块里的数组**：沿用第一稿第五节的名字和写法；全是假的标记列不写；几何块里不用 `omitted.`（只有表的块由库省列）。
- 数的类型只用 F64 / I32 / U8 / BOOL；新铸的 GUID 写成 v4 的样子；`saved_by` 写「CatsUp tools/convert-legacy (app <版本>)」。
- 旧存法的画上记着的「画在哪个定义上」不带；c4bf 的老贴图坐标（2.x）不转（第一稿第六节最后一条）。
- 材质槽只列用到的，按老槽号从小到大。
- 写法约定里读的一边不查的：图片在 zip 里存着不压（新库存盘时照做，读的时候压没压都收）。
