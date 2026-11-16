# tools/convert-legacy —— 老 .catsup / .glb → 契约稿第一稿的新包

> as-of 2026-11-16 · created 2026-11-16 by Claude Opus 5.5（统筹 11-16 夜契约稿 `ai-docs/20261116-file-contract-draft1.md` 第十节施工单）

只做转换和核对，不动 app（`src/` 一行不改）。转出来的包是 user 的作品，不进仓，放检疫目录旁边新开的文件夹。

## 怎么跑

```bash
# 转换 + 验收 1、2、3、5、6（每份一张 .report.md，最后一张 summary.md）
node tools/convert-legacy/run.ts <老文件夹> <输出文件夹> --skip=20261024-d1e6.glb --tank=20261025-tonk.glb
# 验收 4：普通解压工具 + 官方 safetensors 库（要 numpy + safetensors；本机 = ~/venvs/pytorch）
~/venvs/pytorch/bin/python -I tools/convert-legacy/check-official.py <输出文件夹>
# 对抗自测：故意改坏一处，核对和读回都得抓到（只读，不写东西）
node tools/convert-legacy/selftest-mutations.ts <老文件夹> --skip=20261024-d1e6.glb
```

不出声、不开浏览器。22 份真文件：run.ts 整条约 0.4 秒，自测约 0.3 秒（本机 2026-11-16 量）。

## 每个文件

| 文件 | 管什么 |
|---|---|
| `read-legacy.ts` | 用现行读法 `readCatsup` 读老文件；老文件里没写身份的条目，现行读法每次随机现铸，这里借 `src/identity/guid.ts` 的录音带按「文件字节的 sha256 + 第几个」铸，同一份文件转几次都一样 |
| `convert.ts` | 现行读法读出来的东西 → 新包的内存形状；规则照契约第六节和第十一节，点名的都记进报告 |
| `codec.ts` | 新包的写和读（只给这个工具用的读回）；读回时核所有指向、形状、压法，不认识的文件直接报错 |
| `safetensors.ts` / `zip.ts` | 两种外壳的写和读，确定性：同样的内容写出同样的字节 |
| `verify.ts` | 验收 2：不信转换的中间结果，从老文件那一侧独立推「应该是什么」，和读回来的逐项比 |
| `run.ts` | 跑一个文件夹：转 → 写 → 读回 → 再写比字节 → 从头再转一遍比字节 → 核对 → 报告 |
| `check-official.py` | 验收 4 |
| `selftest-mutations.ts` | 对抗自测 |

## 稿里没写细、我自己定的写法

- 数的类型：只用 F64 / I32 / U8 / BOOL。长短不一的列，`.end` 用 I32；文字列 = `.bytes`（U8）+ `.end`。
- 「一格是多少」的字串：`1 m`、`1e-6 m`、`1 deg`、`1 cell`、`1 cell/m`、`0.0009765625 cell`。
- 设置：照现行读法的 `settingsNow` 原样写，键名 camelCase；老的格距键（gridStep 等）点名不带。
- 全是默认值的列省掉。根的绘图轴是单位轴时，`draw_frame.has` 写假。
- 名字：只摆一次的 = 摆放的名字，没有就用定义的；摆多次的，摆放实体 = 摆放的名字（没有就空），模型的根 = 定义的名字。
- 先后：实体、几何按树走的先后；边 = 走面时第一次碰到的先后，再接只在边表里的边。
- 新铸的 GUID：`sha256("catsup contract 1 conversion / <用途> / <来源>")` 取 16 字节，写成 v4 的样子。
- 曲线参数每列各带一个 `.has`。参考几何不存 id。
- 桌面态去掉 `extra`。`saved_by` 写「CatsUp tools/convert-legacy (app <版本>)」。
- 旧存法的画上记着的「画在哪个定义上」不带；c4bf 的老贴图坐标（2.x）不转（第六节最后一条）。
- 材质槽只列用到的，按老槽号从小到大。
- safetensors 里数组的先后照官方库的排法；zip 里时间固定 1980-01-01、没有 extra 字段、不用 zip64。
- 参考窗的文件按后缀定存还是压；媒体类型不存，读的时候按后缀认（转换时核过后缀和老文件写的对得上）。
- 读回时：不认识的文件、压法不对（图片和 ora 必须存着不压，别的必须 deflate）都直接报错。
