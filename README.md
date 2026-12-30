# CatsUp

在浏览器里用的三维建模软件：从一个方块开始捏形状，再直接在模型上画颜色。开源的网页应用（PWA），键盘鼠标能用，iPad 配 Apple Pencil 也能用。

*A 3D modeling app that runs in your browser: start from a cube, push it into shape, then paint color straight onto the model. [English below](#english).*

- **正式版**：https://catsup.weebpaint.com/
- **开发版（随 main 更新）**：https://catsup.weebpaint.com/dev/

[中文使用手册](https://catsup.weebpaint.com/manual/zh/) · [English manual](https://catsup.weebpaint.com/manual/) · [itch.io](https://fangzhangmnm.itch.io/catsup)

中文浏览器默认显示中文，其他语言默认显示英文。应用内可从 ☰ → 帮助 → 使用手册切换手册语言。部分高级设置仍显示中文。

## 现状（v0.24.5 · 2026-12-29）

早期版本。

- **自由建模**：选点、边、面，移动、旋转、缩放、挤出、插入、倒角、环切、刀，拖着的时候可以直接打数。
- **绘制**：自动展 UV、建画布，在模型上画；有图层、画笔、橡皮。画画的内核来自 [WeebPaint](https://weebpaint.com/)。
- **文件**：自己的 `.catsup` 格式。存在硬盘上，或者放进图库（OneDrive 里 CatsUp 自己的文件夹，或者电脑上的一个文件夹）。可以加密。
- **和别的软件**：导入、导出 GLB、FBX、3MF（3D 打印）、OBJ，带形状和颜色贴图（3MF 只有形状）。
- **还没有**：SketchUp 式的画线成面和推拉。

代码从 `src/app/boot.ts` 启动，网页显示用 three.js（在 `src/vendor/three/`，不从外面的网址加载）。`src/app/main.ts` 和 `src/kernel/` 是老程序，不进编译，留着对照。

## 跑起来

需要 Node 24。

```
npm install          # 只为 tsc 类型检查；运行时没有 npm 依赖
npm test
bash scripts/build.sh
python3 -m http.server 8765   # 开 http://localhost:8765/
```

## 读什么

1. `CLAUDE.md`：施工的入口。
2. `ai-docs/golden/`：大局图和用语规范。
3. `ai-docs/20261026-pipelines.md`：一个操作从手上走到屏幕和文件的流程。

`ai-docs/` 是和 AI 一起写的设计稿和工单，与代码一起公开。

## 报告问题

写在 [GitHub 的问题页](https://github.com/fangzhangmnm/catsup/issues)，中文、英文都可以。

## English

CatsUp is an early-stage 3D modeling app that runs in your browser. It works with a mouse and keyboard, and on an iPad with an Apple Pencil.

- **Stable**: https://catsup.weebpaint.com/
- **Development** (follows `main`): https://catsup.weebpaint.com/dev/

What works in v0.24.5

- **Freeform modeling**: select vertices, edges and faces; move, rotate, scale, extrude, inset, bevel, loop cut and knife, with exact numbers typed while you drag.
- **Painting**: automatic UV unwrapping, then paint directly on the model with layers, a brush and an eraser. The painting engine comes from [WeebPaint](https://weebpaint.com/).
- **Files**: CatsUp's own `.catsup` format, saved to disk or kept in a gallery (CatsUp's own folder in your OneDrive, or a folder on your computer). Files can be encrypted.
- **Other apps**: import and export GLB, FBX, 3MF (3D printing) and OBJ, with shape and color textures (3MF is shape only).
- **Not there yet**: SketchUp-style drawing and push/pull.

[Read the manual](https://catsup.weebpaint.com/manual/) · [Try CatsUp on itch.io](https://fangzhangmnm.itch.io/catsup) · [Download the offline copy](https://github.com/fangzhangmnm/catsup/releases/latest)

CatsUp opens in Chinese for Chinese browser locales and in English otherwise. Some advanced settings still appear in Chinese. Open ☰ → Help → Manual to switch the manual language.

To run it locally you need Node 24; the commands are [above](#跑起来). Report problems on the [issues page](https://github.com/fangzhangmnm/catsup/issues), in English or Chinese.

## License

MITNC-1.0，见 [`LICENSE`](LICENSE)，条文在 https://github.com/the-shop/mitnc 。three.js 和图标库各自是 MIT、ISC，见 `src/vendor/three/LICENSE` 和 `assets/icons.svg` 的头注释。
