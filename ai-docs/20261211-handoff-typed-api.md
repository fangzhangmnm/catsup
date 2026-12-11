# 交接：给 API 加类型（命令名和参数类型连上线）

> created 2026-12-11 by Claude Fable 5.2。as-of 2026-12-11（main = 5eb401d2，v0.23.40，已推开发版）。
> 给谁：新开的 Fable 会话。user 12-11：「推一下开发板，然后你写个 hand off，我插队做一下」。
> 这一页是交接，不是设计稿：下面「方向」一节是写交接的会话的想法，user 没看过、没批过。先出设计给 user 看，再施工。

## 要解决什么

API 这条边界没有类型：一条命令的名字、它的参数的声明、处理函数里读参数的地方、调用处写的参数，这四样在编译器眼里互不相干。

- 命令名是字符串（`"mesh.loop_cut"`）。调用处写的是 `{ name: "…", args: { … } }`，类型是 `Call`（`src/document-model/undo/gestures.ts`：`{ name: string; args?: Arg }`）。
- 参数的声明是运行时的数据：`params: { asset: { shape: { kind: "guid" } }, … }`（`Param`、`Shape` 在 `src/systems/api/shape.ts`）。
- 处理函数拿到的是一本无类型的字典（`Args`），里面写的是 `a.asset as Guid`、`a.cuts as number`。四个主要的文件里这样的强转有 120 处左右（`src/freeform/commands.ts` 69、`src/document-model/asset-commands/index.ts` 23、`src/systems/parts/commands.ts` 15、`src/systems/selection-broadcasting/commands.ts` 14）。
- 写错命令名、写错参数名、漏了必有的参数，编译不报错；运行时登记处（APIRegistry）照参数的样子拒，说一句 badArgs。

这件事是 2026-12-11 改名施工时看出来的（user：「typescript不是强类型的吗，为什么不能f2？」）。那一轮 111 条命令、280 处参数改名，F2 用不上，是照语法树写替换脚本加手改做的；参数先拼好再传的地方脚本认不出来，全靠测试红了才找到。经过 = `ai-docs/20261211-renaming-workorder.md`。

## 做完是什么样

1. 调用处写错命令名、写错参数名、漏了必有的参数、参数的类型不对 = 编译时红。
2. 改一个参数的名字 = 在声明处按一次 F2（或者语言服务的重命名），读的地方和调用处跟着变。
3. 处理函数里不写 `a.x as T`：拿到的参数已经是声明推出来的类型。
4. 运行时的检查不变：MCP、乱走的测试、任何从外面来的调用照旧过 APIRegistry 的样子检查（类型只管 TS 里写的调用）。
5. `api/commands.md` 照旧从登记生成，内容不变（这件事不改对外的样子，API 的号不动）。

## 现在的样子（从这几个文件看起）

- **参数的样子** `src/systems/api/shape.ts`：`Shape` 十一种（guid、string、number、boolean、json、list、map、tuple、record、numbers……）、`Param`、`Args`。
- **登记处** `src/systems/api/registry.ts`：`ApiCommandSpec`（`name`、`doc`、`params`、`run(ctx, a, comment)`）、`ApiModule`、`CommandContext`（`ctx.call(name, args)`）、`runGesture(commands: readonly Call[])`、`appendCommand(name, args)`。命令名的格式检查 `NAME_RE`（只认小写加下划线）。
- **命令的声明，五种写法**：
  - 系统层：对象字面量 `{ name, doc, params, run(ctx, a) }`——`src/systems/parts/commands.ts`、`selection-broadcasting/commands.ts`、`modifiers/commands.ts`、`uv/commands.ts`、`paint/commands.ts`。
  - 自由建模：`def("mesh.x", doc, { params }, (w, p, a, C) => …)`——`src/freeform/commands.ts`（1660 行，53 条；有几条是在循环里注册的，名字是变量）。
  - 文件模型 API：声明（`name`、`doc`、`params`）在 `src/systems/api/document-model-api.ts`，处理函数在元婴里 `reg.define({ name, run(w, p, a) })`——`src/document-model/asset-commands/index.ts`、`expansion/part-commands.ts`、`dependency/commands.ts`。声明和处理函数分在两层，是这件事里最要想清楚的一处（元婴不认识 API 登记）。
  - 在文档外面的：`src/systems/document-lifecycle/api.ts`（`doc.*`，`run: (l, a) => …`）。
  - 几何指令（GeometryInstruction）：`registry.ts` 第 59–76 行；部件引擎、selection-broadcasting 按「这种几何类型声明的那条命令」去叫，命令名是运行时查出来的（`call(ctx, mover, { asset, transform })`），参数的样子是定死的。
- **公用的参数样子**：`src/systems/api/transform-shape.ts`（`TRANSFORM_SHAPE` / `TransformArg`、`PLACEMENT_SHAPE` / `PlacementArg`、路线）——这里已经是「样子和类型各写一遍」，两边靠人对。
- **调用处**：工具（`src/freeform/tools/*.ts`、`src/user-space/tools/*.ts`）、交互（`src/user-space/interaction/*.ts`）、系统之间（`call(ctx, "…", { … })`）、测试（`test/*.ts`，乱走的出题器在 `test/freeform-walk-kit.ts`、`test/document-walk-kit.ts`、`test/column-sums-kit.ts`）。
- **老名字 → 新名字**：`src/systems/api/name-changes.ts`。

## 方向（写交接的会话的想法，没批过）

- 声明写成常量，从它推类型：`ParamsOf<typeof PARAMS>`，照 `Shape` 的 kind 映射到 TS 类型（guid → `Guid`，numbers → `ArrayLike<number>`，record → 对象，optional → 可以省）。和 zod 的 `infer` 是同一个路子，不引库。
- 一张「命令名 → 参数类型」的总表（各模块的表并起来），`Call` 变成按名字分的联合类型，`ctx.call`、`runGesture` 按名字取参数类型。
- 处理函数的 `a` 用推出来的类型。
- 要先回答的几个问题：
  1. 文件模型 API 的声明在系统层、处理函数在元婴，类型从哪一边出。
  2. 命令名是变量的调用（几何指令、乱走的出题器、循环里注册的）怎么办：是给一个明写的「不查类型」的口，还是把几何指令也做成有类型的。
  3. `json` 这一种样子（`spec`、`params`、`tables` 这些）推出来只能是 `Json`，要不要把常用的几个改成 record。
  4. 测试里故意写错参数的地方（查「样子不对就拒」的那些）怎么写。
  5. 编译时间：111 条命令的联合类型会不会让类型检查明显变慢（现在 7 秒）。

## 约束

- 先出设计给 user 看（接口的 .h 提案照家族的 API .h ritual），批了再施工。
- 不改对外的样子：命令名、参数名、参数的样子都不动；`api/commands.md` 生成出来应该一字不差。API 的号不动。
- 不动文件格式、不动元婴的规矩。
- 测试的基线：全套 954 过；红的 4 条是这之前就红的（`test/freeform-walk.test.ts` 的「第三十刀」3 条——吸附对照在 seed 1 step 83 的一处；`test/workpiece-view-imports-guard.test.ts` 1 条——`scripts/probe-paint-display.mts` import 了自由建模）。这 4 条不归这件事。
- 仓里别的活都停着（绘制工单第 13 刀的设计讨论停在一半）。这件事会碰到几乎每个命令文件和调用处，做完再放行别的活。
- 起名、说话照 `ai-docs/golden/用语规范.md`。

## 这之前刚做完的（背景）

改名施工（2026-12-11，v0.23.40，已推开发版）：存进文件的名字和命令、参数全部照用语规范换过；容器 3.0.0、内核 22.0.0、API 2.0.0。账 = `ai-docs/20261211-renaming-workorder.md`；三维仓 `CLAUDE.md` 第一节开头有一段。
