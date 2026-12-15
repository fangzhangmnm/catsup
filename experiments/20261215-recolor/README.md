# recolor 研发轮 · 第 0 次

> created 2026-12-15 by Claude Opus 5.5。绘制工单第 77 刀；结论写在工单那一节，这里只放脚本。

Python 3 + numpy + Pillow。素材（猪龟、小红帽、熊的 `.catsup`，可莉的立绘）是 user 的，不进仓；拷成输入文件夹里的 `turtle.zip`、`red.zip`、`bear.zip`、`klee0.png`。

- `extract.py <输入>`：从包里拿出合成图，另存成 png。
- `recolor.py`：分组和换颜色的算法（别的脚本 import 它）。
- `make.py <输入> <本文件夹> <输出>`：出对比图，并把换过的贴图装回 `.catsup`。
- `region.py <输入> <本文件夹> <输出>`：加不加分区线索的对比。
- 在模型上看 = `MODEL=<.catsup> node scripts/probe-screen-preview.mts <输出> "写实=shot"`（文件本来就存在绘制模式里的加 `FREEFORM=1`）。
