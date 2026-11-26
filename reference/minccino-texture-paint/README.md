# 渲染器的贴图和画（隔离起来的参考）

> created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第三十三刀）· as-of 分支 foundation-1，源提交 76d90084

大刀第三十三刀：渲染器只认新接口（`SceneSource`），老的贴图和画的那几条路从渲染器里拿掉了。user（经统筹转）：「贴图的话和显卡文件，你先隔离起来，到时候可以参考。」这里放的就是那几份。**不进编译**（tsconfig 不 include `reference/`）、不被任何文件 import；以后重做贴图和画时拿来参考，不是拿来接回去。

| 文件 | 原来在哪 | 干什么 |
|---|---|---|
| `live-image.ts` | `src/minccino/providers/three/live-image.ts` | 活的图（画画内核放在同一个显卡画面里的图）：每帧问一遍 `current()`，版本变了就拷进渲染器自己的显示图（带缩小图），只拷变了的格（`changedSince`） |
| `offscreen-gpu-gl.ts` | `src/minccino/providers/three/offscreen-gpu-gl.ts` | 把渲染器的 WebGL 画面借给画画内核用的那一层（离屏的图、程序、画几块）的 three 实现 |
| `offscreen-gpu.ts` | `src/minccino/contract/offscreen-gpu.ts` | 上面那一层的契约（引擎这边对画画内核露的口） |
| `old-types.ts` | `src/minccino/contract/stream.ts`（这一刀删了） | 原样摘出的四个类型：`TextureRef`（一张图的字节）、`LiveImage`（活的图）、`ChangedCells`（变了的格）、`MaterialRef`（块上挂的材质：颜色 + 图） |

渲染器（`src/minccino/providers/three/render3.ts`）里用过它们、这一刀删掉的方法：

- `textureFor` / `texMatFor`：按 `MaterialRef.map` 解码图、给每个材质配一份贴图材质；`texCache`（解码缓存）、`applyTexFilter`（贴图过滤跟画风换）、`texMats`。
- 贴图的槽：每个槽节点的 `tex` 那一组网格（按块的材质分开画）。
- `live` / `liveStats` / `liveMips` / `liveFrameMs` / `liveVerify`：活的图那一套（每帧 `live.update()`）。
- `paintGl` / `resetPaintState` / `offscreenGpu`：把显卡画面借给画画内核（`GlOffscreenGpu`）。
- `onTextureReady`：图解完了叫一声重画。

源代码要看全的，到源提交 76d90084 看 `render3.ts`（那时候这几样都还在）。
