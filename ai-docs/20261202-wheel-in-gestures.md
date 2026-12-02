# 三维 · 手势里的滚轮：Blender 哪些操作用滚轮、我们怎么开口子

> created 2026-12-02 by Claude Opus 5.5 · as-of 分支 `wheel-in-gesture`（worktree `.claude/worktrees/wheel-in-gesture`，从 main 的 v0.19.172 起）
> 状态：环切、倒角、软选择半径、创建里圆的段数四样做了，合回 main、推了开发版。输入那一侧加的第十个成员 user 12-02 批了（「同意」）。

## 〇、user 的要求（原话）

user 2026-12-02：「catsup 交互 环切的时候鼠标滚轮是不是应该可以调整段数，然后系统的看一下blender还有其他的操作需要滚轮机制吗，系统的整理一下。看一下输入应该怎么开这个口子。看大局图和交互大局图」「深模块窄接口 单一职责无知。」「记得更新操作定义表」「开一个worktree做」

## 一、Blender 里哪些操作用滚轮

查的是本机的 Blender 5.3 手册（`~/jupyter/third-party/blender-manual/blender_manual_v530_en.html/`），把带滚轮键名的页面全翻了一遍。手册里写着的：

| Blender 的操作 | 滚轮做什么 | 同一件事的别的键 | 手册页 |
|---|---|---|---|
| 环切（Loop Cut and Slide，Ctrl+R） | 第一步（还没点下去切）改几刀 | PageUp / PageDown、打数 | `modeling/meshes/editing/edge/loopcut_slide.html` |
| 环切 | Alt + 滚轮 = 平滑度（手册说第一步看不见预演，通常切完再在调整面板里改） | — | 同上 |
| 倒角（Ctrl+B 边、Ctrl+Shift+B 点） | 拖着时改段数 | S 然后挪鼠标 | `modeling/meshes/editing/edge/bevel.html`、`vertex/bevel_vertices.html` |
| 软选择（移动 / 旋转 / 缩放时） | 改影响半径 | PageUp / PageDown | `editors/3dview/controls/proportional_editing.html` |
| 圈选（C） | 改圈的半径 | 小键盘 + / − | `interface/selecting.html` |
| 画笔（蜡笔）的直线、折线、方框、圆、弧、曲线 | 改最后那条线上有几个点 | 小键盘 + / − | `grease_pencil/modes/draw/tools/line.html` 一组 |
| 步行 / 飞行导航 | 改速度、加速度 | 小键盘 + / − | `editors/3dview/navigate/walk_fly.html` |
| 骨骼的自动 IK | 改链的长度 | PageUp / PageDown | `animation/armatures/posing/tool_settings.html` |
| 视口导航 | 滚轮 = 缩放；Shift + 滚轮 = 上下平移；Ctrl + 滚轮 = 左右平移 | — | `editors/3dview/navigate/navigation.html` |
| 界面上的数字格、下拉框 | 光标停在上面 Ctrl + 滚轮 = 一格一格改 / 换选项 | — | `interface/controls/buttons/fields.html`、`menus.html` |

挤出、插入、刀、移动 / 旋转 / 缩放（软选择关着时）、加基本体，手册里没有写滚轮。

**规律**：滚轮在一个手势进行当中改的是**这个手势的一个整数或者一个半径**（几刀、段数、点数、半径），鼠标位置同时还在给主要的那个量（滑到哪、倒多宽、挪多远），两样不打架。手势外滚轮 = 缩放视图。同一件事几乎都配着键盘的一对键（PageUp / PageDown 或者小键盘 + / −），给没有滚轮的时候用。

## 二、我们这边

| 操作 | 滚轮 | 状态 |
|---|---|---|
| 环切（Ctrl+R 借刀的那一下） | 往上 = 多一刀、往下 = 少一刀，1 到 64 刀；PageUp / PageDown 同；打数 = 直接给几刀；提示行写着现在几刀 | **做了**（这个 worktree） |
| 倒角（Ctrl+B、Ctrl+Shift+B、左栏拖） | 拖着时往上 = 多一段，1 到 1000 段；起头是工具条上设的段数，改了只管这一下，落定后的小窗从改过的数起头；提示行写着几段 | **做了**（这个 worktree） |
| 环切的平滑度（Alt + 滚轮） | 没搬：切之前看不见预演（Blender 手册自己也说切完再改好），切完的小窗里有 | 不搬 |
| 软选择的半径（移动 / 旋转 / 缩放） | 手势里工具不认的滚轮，手势那把工具读软选择、软选择开着、没按 Ctrl / Alt → 一格 = 一下 `]` / `[`（半径乘 / 除 1.1，写常驻的配置，和键表的动作进同一个门），不缩放。规矩在交互内核 | **做了**（user 12-02「要」） |
| 创建里圆的段数 | 圆的几种在手势里滚轮改段数，3 到 128，只管这一下，落定后的小窗从改过的数起头；平的方的几种不认（照旧缩放）。Blender 加基本体没有，蜡笔的圆、弧用滚轮改点数，是同一种事 | **做了**（user 12-02「要」） |
| 圈选 | 我们没有圈选 | 不适用 |
| 步行 | 新程序没接步行（UX 表第 60 件） | 到那件再说 |
| Shift / Ctrl + 滚轮平移 | 相机的事，归交互内核的相机那一段；现在按着修饰键的滚轮照样缩放 | 候选，没做 |
| 界面上的数字格 Ctrl + 滚轮 | 归界面零件（适配器那一侧），不走这个口子；工具仪表盘做的时候一起想 | 候选，没做 |

**按着 Ctrl / Alt 的滚轮，环切和倒角都不认，照旧缩放**：浏览器里触控板的捏合缩放报的是按着 Ctrl 的滚轮，认了就捏不动了。

## 三、口子怎么开（四条原则对一遍）

滚轮原来在输入抽象层（`src/interface/input-abstraction/dom.ts`）里**直接**缩放相机，工具根本拿不到。改成照键盘那一条路走：

```
设备（滚轮事件）
  → 输入抽象层：只做两件事——把单位折成 CSS px（按行、按页报的折好）；数这一下凑够了几格（wheel.ts）
      交出去 InputReceiver.wheel({ x, y, mods, dyPx, notches })
  → 交互内核（kernel.input.wheel）：一下滚轮归谁只在这里定
      手势开着 → 问底座 base.gestureWheel(notches, mods)
          → 底座问这一下的工具 ToolGesture.wheel(ctx, notches, mods)：认了 = 不缩放，凑够了格就补一帧
      工具不认，手势那把工具读软选择、软选择开着、没按 Ctrl / Alt → 每格一下「软选择半径大 / 小一点」（键表 ] [ 同一个动作）
      都不是 / 没有手势 → 朝光标缩放（滚一下 × 1.1，值没改，搬进手感表 WHEEL_ZOOM_STEP）
```

- **无知**：输入抽象层不知道滚轮是用来缩放还是改刀数（原来它知道「滚轮 = 缩放」，这一条知识搬走了）；工具不知道滚轮是鼠标还是触控板，只看整数的格数；底座不知道哪把工具拿滚轮干什么。
- **单一职责**：「鼠标的格子和触控板怎么分、几 px 算一格」只在 `src/interface/input-abstraction/wheel.ts`（数值在手感表 `src/controller/feel.ts`：一格 100 px，一下报到半格以上 = 鼠标的格子，比半格少的攒够 50 px 算一格，方向反过来清零）；「一下滚轮归谁」只在交互内核；「这一下滚轮改什么」只在那把工具。
- **深模块窄接口**：形状和键盘那一路的 `ToolGesture.key` / `ToolBase.gestureKey` 一模一样，各多一个口：
  - `InputReceiver.wheel(e)`——输入那一侧的第十个成员（原来九个）。**这一个要 user 批**（三维仓 `CLAUDE.md`：「加一个成员先报 user」）。守卫 `test/interaction-ui-interface.test.ts` 钉的成员名单跟着改了。
  - `ToolBase.gestureWheel(notches, mods)`——底座转手，同 `gestureKey`。
  - `ToolGesture.wheel?(ctx, notches, mods): boolean`——可选；不写的工具行为不变（滚轮照旧缩放）。`notches` 可以是 0（触控板的一小下）：工具照样答认不认，认了这一下就不缩放，免得触控板划一下一会儿改刀数、一会儿缩放。
- **人类易懂**：提示行上环切写「环切 3 刀」、倒角写「n 段」；工具的提示表多一格「滚轮 → 几刀 / 段数」。
- 相机那一侧的 `InputReceiver.camera.zoomAt` 留着：双指捏合还走它。

## 四、user 拍的（12-02 全部回了）

1. **输入那一侧加第十个成员 `wheel`**：user「同意」。
2. **软选择的半径用滚轮**：user「要」。
3. **创建里圆的段数用滚轮**：user「要」。

user 同时说「做好合main推dev」。

## 五、验了什么、没验什么

- 验了：类型检查；全套测试（第一版 613 过、0 红；加软选择和创建之后又跑一遍，结果记在提交里）；滚轮折格子的规则开发时用小脚本对过（鼠标一格 100 px = 1 格、200 px = 2 格、按行报 3 行 = 1 格、触控板 30 下每下 4 px = 2 格、反方向清零），脚本没留。
- 没验：无头浏览器里实际按 Ctrl+R、滚滚轮、点下去切——这一次在这台机器上开本地服务器跑浏览器脚本被权限规则拦了，没绕。手感（滚一格是不是正好一刀、触控板会不会太灵）没人试过。
- Mac 的鼠标滚轮在 Chrome 里一格报多少 px 没查；报得少的话会走「攒够 50 px 算一格」那一路，可能要滚两三下才多一刀。
