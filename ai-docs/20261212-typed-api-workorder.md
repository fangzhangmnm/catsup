# 工单：给 API 加类型（命令名、参数的声明、处理函数、调用处连上编译器）

> created 2026-12-12 by Claude Fable 5.2（设计会话，没有施工）。as-of 2026-12-12（main = 46134817，v0.23.87）。
> 给谁：施工的会话，一刀一个会话。交接页 = `ai-docs/20261211-handoff-typed-api.md`（要解决什么、现在的样子；先读它）。
> 带引号的是 user 的原话；哪些是 user 定的、哪些是设计会话的读法，看第一节。2026-12-12 同一天照 user 的决定改过一遍（元婴加类型、不设不查类型的口、加 `appendCall`）。

## 一、user 定了的和没定的

- user 2026-12-12 说过的：
  - 总表用 declaration merging：「甲听起来不错，我先问一下」——是接话，不算批准；后面问的四个问题都答了，user 没有反对，接着提了下一条。
  - 「这种错要到运行时才报「没有这条命令」。 这个运行时要接住，然后也希望加上静态检查」——定了，写进第 4 刀。
  - 「我想要一个是方便吃书改名字，不光是名字还有签名。我还希望能自动生成api documentation之类的东西或者快捷键表」——改名字、改签名是这张工单的目标；快捷键表不在这张工单里（键位住 `src/controller/keymap.ts`，不在 API 里）。
  - 活的量大就要工单：「如果是后者的话那么你给我工单」。
- **定了**：用 string literal type 叫命令、总表由各模块中心登记（declaration merging）。user 12-12：「string literal type（单例类型） 好……那么按照modern typescript的best practice去做吧」；问了「能不能每个系统中心化地登记，这个会简单问题复杂化吗」，设计会话答的是每家多一行、和运行时的登记是同一件事。同日 user 明说：「Declaration merging 看懂了，可以，我本来就喜欢这么写」。
- **定了**：元婴自己给 28 条命令写参数的类型，API 的声明和它对账（第三节第 5 条）。user 12-12：「如果这个类型不是api需要类型，而是元婴地interface没有做typed的话，那么方案B确实应该」。
- **定了**：不设不查类型的口。user 12-12：「好那么不要untypedcall」。
- **定了**：`Shape` 改名 `ParameterSchema`，在五刀之前单独做（「改名的一刀」，第五节表的上面）。user 12-12：「提议 同意，定，更新docs，以及第零刀是不是可以让他小返工一下对齐，更干净？」——后半句设计会话读作：改名用第零刀的脚本先做一遍，后面五刀从干净的名字起步。
- **第零刀做了（2026-12-12）**：语言服务。user 12-12：「第零刀还是开一个session我们一起装一下插件，或者评估一下是否需要装」；评估之后 user：「好，那么拍，不装语言服务」。不装插件，仓里放脚本 `scripts/ts-lang.mts`（找引用、转到定义、看类型、照符号改名）。本页说「F2」「语言服务的重命名」的地方 = `node scripts/ts-lang.mts rename`。见本页末尾「第零刀做出来的样子」。
- **没定、不挡施工**：系统层要不要立一家专管元婴的系统、别人不直接叫元婴（user 12-12 提的选项；12-04 的记录是「门开在元婴上，只开文件模型 API 这一档，不包」）。和加类型互不相干，这张工单不做。
- **批了**：自由建模 51 处 `def` 搬到模块顶层（第 2 刀）。user 12-12：「丙、自由建模 51 条命令的搬动 要做」。

## 二、做完是什么样

1. TS 里写的调用：写错命令名、写错参数名、漏了必有的参数、参数的类型不对 = 编译时红。
2. 改命令名、参数名、record 里的字段名 = 在声明处 F2 一次，处理函数和调用处跟着变。改签名（加必有的参数、换类型、删参数）= 改声明，对不上的调用处全部红。
3. 处理函数里不写 `a.x as T`：系统层、自由建模、元婴的 28 条都是。
4. 总接线登记的命令名和总表的名字一字不差，差一条 = 编译不过。
5. 叫命令的门不收类型是 `string` 的名字，`src` 和测试里都没有不查类型的口。运行时不变：从外面来的调用照旧过 APIRegistry 的样子检查；没登记的名字照旧抛，用户态每一处接成「没做成」。
6. 对外的样子不变：命令名、参数名、参数的样子、`api/commands.md`（重新生成一字不差）、API 的号都不动。不动文件格式；元婴只加类型，行为一行不改。

一处做不到的，写明：参数先拼进一个变量再传的调用处，多出来的键编译器不报（TypeScript 只对直接写的对象字面量查多余的键），由运行时的样子检查报 badArgs。

## 三、设计

1. **类型的主人 = `src/systems/api/`。**「一种 schema 对应哪种 TS 类型」和参数的 schema（`ParameterSchema`，改名之前叫 `Shape`、「参数的样子」）是同一样知识，加在 `parameter-schema.ts`（改名之前 `shape.ts`）。运行时照样子查参数的程序不动。
2. **一条命令的声明写成常量，类型从声明推**（`const` 类型参数保住字面量；公用的参数常量写 `as const`，不标成 `Param`）。不引库。`src/systems/api/transform-shape.ts` 里手写的 `TransformArg`、`PlacementArg`、`RouteArg`、`Vec3Arg` 改成从样子推，只剩一份。
3. **命令名 → 参数类型的总表 = 一个空的 interface `ApiCommandMap`，各模块用 `declare module` 往里登记。** 运行时 APIRegistry 在类型上的对应物：叫的人照名字叫、不 import 那一家；系统之间不互相 import 的规矩不破。
4. **叫命令的门按名字取参数类型**：`appendCommand`、`runGesture`、`adjustLastGesture`、`ctx.call`。调用处 `{ name, args }` 的写法不变。门另加一个收整条的入口 `appendCall(c: ApiCall)`：工具的底座、交互的动作门里转手的代码（`for (const c of calls) doc.appendCommand(c.name, c.args)`）把一条拆成名字和参数之后，两样之间的对应在类型上会丢（correlated union），整条递就不丢。用户态现在从元婴 import 的 `Call` 换成 API 的 `ApiCall`。
5. **文件模型 API（元婴的 28 条）：元婴自己写参数的类型，API 的声明和它对账。** 元婴只写纯的 TS 类型（一张「命令名 → 参数类型」的表，住元婴里），不写样子、不 import `src/systems/api`（user 2026-12-05「我觉得元婴的正确性是对api系统无知的」不动）；`reg.define` 照名字给处理函数的 `a` 这份类型，元婴里的强转去掉。API 的声明（`document-model-api.ts`，在上层，import 元婴的类型）照元婴的类型核对：样子的键多了、少了，推出来的类型赋不进元婴那一份 = 编译不过。同一个参数名在两处各写一遍（元婴的类型、API 的样子），原因是样子是运行时的值、带说明和 TS 类型写不出的约束，类型擦掉之后生成不了它。改名时一次 F2 能不能两处一起跟到，施工时在真代码上试，结果写进「第 3 刀做出来的样子」。元婴的处理函数照旧不靠上面有人查过参数（红线测试 `test/document-model-bad-args.test.ts` 不动）。
6. **命令名是变量的地方**：
   - 几何指令（九件）：每件事定死的参数从注释改成类型表 `GeometryInstructionArgsMap`；`geometryCommand` 交回带类型的名字 `GeometryCommandName<W>`；模块声明「这件事叫我的哪条命令」的地方，由编译器核对那条命令收得下定死的参数。
   - 循环里登记的只有 `mesh.select_more` / `mesh.select_less`，拆成两条声明共用一个函数。
   - 不设不查类型的口。故意写错参数的测试用 `// @ts-expect-error`（编译器不报错它反而红，顺带当了类型的测试）；乱走的出题器里名字是写死的照常有类型，名字是变量的那几处改成写死名字的分支，或者直接对着元婴文档叫。以后做 MCP、脚本的入口时，在登记处加一个照角色起名的门（收文字和 `unknown`，只做运行时检查），不在这张工单里。施工时遇到非强转不可的地方 = 停下来报 user。
7. schema 是 `json` 的参数（20 处）推出来是 `Json`，schema 不改。
8. **总接线的静态检查**（user 12-12 要的）：`src/app/boot.ts` 的 `API_MODULES`、`scripts/gen-commands.mts` 的 `PRODUCT_API_MODULES` 各写一句类型上的断言——名单里各模块的命令名并起来 = `keyof ApiCommandMap`，两边一字不差。要做到这一条，`ApiModule` 得带着它的命令名的字面量类型。

## 四、接口提案（.h；名字都是 TS 内部的，是提案）

```ts
// src/systems/api/parameter-schema.ts（现在的 shape.ts；新增）
export type InferSchema<S>;   // guid→Guid  string→string  number→number  boolean→boolean  json→Json
                              // numbers→Numbers | readonly number[]   list→readonly T[]   map→{ readonly [k: string]: T }
                              // tuple→定长   union→几种之一   record→InferArgs<fields>
export type InferArgs<P>;        // 一张参数表 → 参数的类型；optional 的可以省

// src/systems/api/registry.ts
export interface ApiCommandMap {}
export type ApiCall = { [N in keyof ApiCommandMap]: { readonly name: N; readonly args?: ApiCommandMap[N] } }[keyof ApiCommandMap];
export function defineCommand<const N extends string, const P extends Params>(spec: {
  readonly name: N; readonly doc: string; readonly params: P;
  run?(ctx: CommandContext, args: InferArgs<P>, comment: (c: CommandComment) => void): unknown }): ApiCommandSpec<N, P>;
export type CommandMapOf<L extends readonly { readonly name: string; readonly params: Params }[]>;   // 只看 name、params，不看 run

export interface GeometryInstructionArgsMap { transformElements: …; duplicateElements: …; /* 九件 */ }
export interface CommandContext {
  call<N extends keyof ApiCommandMap>(name: N, args: ApiCommandMap[N]): CallResult;
  call<W extends GeometryInstruction>(name: GeometryCommandName<W>, args: GeometryInstructionArgsMap[W]): CallResult;
  geometryCommand<W extends GeometryInstruction>(geometryType: string, what: W): GeometryCommandName<W> | undefined;
}
export class APIRegistry {
  appendCommand<N extends keyof ApiCommandMap>(name: N, args: ApiCommandMap[N]): unknown;
  appendCall(call: ApiCall): unknown;
  runGesture(commands: readonly ApiCall[], opts?): unknown[] | JoinRefused;
  adjustLastGesture(step: number, commands: readonly ApiCall[]): number | null;
}

// 元婴（src/document-model；不 import src/systems/api）
export interface DocumentModelCommandMap { "document.asset.add": { readonly asset: Guid; readonly type: string; readonly properties?: { readonly [k: string]: Json } }; /* 28 条 */ }
// src/systems/api/document-model-api.ts：声明照 DocumentModelCommandMap 核对（键一字不差，推出来的类型赋得进）

// 每个模块（部件引擎为例）
export const PART_COMMANDS = [ defineCommand({ name: "part.transform", doc, params: { … }, run(ctx, a) { /* a.owner: Guid */ } }), … ] as const;
declare module "../api/registry.ts" { interface ApiCommandMap extends CommandMapOf<typeof PART_COMMANDS> {} }
```

设计会话用仓里的 TypeScript 5.7.3 在小样上核对过的（小样没有进仓，下面的写法照抄就是小样）：

```ts
export type InferArgs<P> =
  { readonly [K in keyof P as P[K] extends { optional: true } ? never : K]: P[K] extends { schema: infer S } ? InferSchema<S> : never } &
  { readonly [K in keyof P as P[K] extends { optional: true } ? K : never]?: P[K] extends { schema: infer S } ? InferSchema<S> : never };
export type CommandMapOf<L extends readonly { readonly name: string; readonly params: Params }[]> = { [C in L[number] as C["name"]]: InferArgs<C["params"]> };
```

- 写错命令名、参数名、漏必有的、类型不对：四种都在出错的那一行红。
- 语言服务的重命名：参数名（声明 → 处理函数 → 调用处 → `ctx.call` 的参数）、命令名（字符串字面量，声明和每个调用处）、record 的字段名，都找得到。
- `CommandMapOf` 的约束里带上 `run` 会让第二个模块的 `declare module` 报「类型实例化过深」（`run` 的 `ctx` 又指回 `ApiCommandMap`）；约束只写 `name`、`params` 就没有。
- 117 条命令、700 处调用的小样，类型检查 1.1 秒。

## 四½、名字（2026-12-12 照用语规范的指导意见理过一遍）

user 12-12：「大厂里再用的jargon合法，你提出的词必须按照命名规范整改一下」。这张工单新加的标识符都是 TS 内部的（camelCase / PascalCase），不是 published 的名字。

| 这张工单里的名字 | 照哪个现成的叫法 |
| --- | --- |
| `ApiCommandMap`（命令名 → 参数类型的表；设计会话在对话里叫过「总表」，不是术语） | TypeScript 标准库的 `HTMLElementTagNameMap`、`WindowEventMap`：同一种用法，名字都以 `Map` 结尾 |
| `CommandMapOf<L>`、`GeometryInstructionArgsMap`、`DocumentModelCommandMap` | 同上 |
| `defineCommand(...)` | `defineComponent`（Vue）、`defineConfig`（Vite）；仓里现成的 `reg.define`。自由建模里的 `def` 第 2 刀换成它（不缩写） |
| `InferArgs<P>` | zod 的 `z.infer`、tRPC 的 `inferRouterInputs` |
| `InferSchema<S>` | zod 的 `z.infer`；跟着 `ParameterSchema` |
| `ApiCall`、`appendCall` | 跟着仓里现成的 `Call`、`appendCommand` |
| `GeometryCommandName<W>` | branded type（TypeScript 圈子的通用叫法），名字是直接描述 |

文档和对话里的说法：handler（处理函数）、type assertion（强转）、string literal type、declaration merging、mapped type、conditional type、discriminated union、compile-time assertion（设计会话叫过「对账」）、entry point（设计会话叫过「门」；仓里 12-05 的提案已经写明「门」不是官方词）。

**`Shape` → `ParameterSchema`（user 12-12 定：「提议 同意，定，更新docs」）。** 它形容的是一个值的类型描述（递归：清单的项、record 的字段各自又是一个），不是整套 API，所以不叫 APISchema。对应 OpenAPI 的 Schema Object，`Param` 对应 Parameter Object（里面装它的字段就叫 `schema`），`ApiCommandSpec` 对应 Operation Object / MCP 的 Tool。`Param`、`ApiCommandSpec`、`params`、`doc` 不改（类型名大写单数、字段名小写复数，和行业一样）。中文从「参数的样子」换成「参数的 schema」。本页这一节以上有几处「对外的样子」说的是 API 对外长什么样，不是这个词，没有换。

## 五、五刀

**改名的一刀（在第 1 刀之前）**：`Shape` → `ParameterSchema`。只改名，不改结构、不改行为。**2026-12-12 做了**，见本页末尾「改名的一刀做出来的样子」。

- 改什么：类型 `Shape` → `ParameterSchema`；`Param` 的键 `shape` → `schema`（源码里约 30 个文件、400 处）；常量 `VEC3_SHAPE`、`TRANSFORM_SHAPE`、`PLACEMENT_SHAPE`、`ROUTE_SHAPE` 和各命令文件里同一类的局部常量 → `…_SCHEMA`；文件 `src/systems/api/shape.ts` → `parameter-schema.ts`、`transform-shape.ts` → `transform-schema.ts`（import 跟着改）；注释、三维仓 `CLAUDE.md`、`ai-docs/golden/` 里现行的页上「参数的样子」→「参数的 schema」（历史的页、talks 不动）。
- 怎么改：先用 `node scripts/ts-lang.mts rename`；没标类型的对象（`as const` 的参数常量）脚本跟不到，照类型检查报的红补。
- 不碰的：`kind: "record"` 的 `fields`、十一种 `kind` 的名字；`src/look`、`src/minccino` 里的 `shape`（像素形状，另一个词）；命令说明和参数名里的 shape（`profile_shape` 这个 published 的参数名、「Profile shape 0 to 1」这类英文说明）是另一个词，一个字不动——所以不许照字面整仓替换。运行时报错的英文句子里的 shape（`shape.ts` 里「fits none of its 2 shapes」「a shape is { kind, … }」这一类）是这个词，换成 schema；有测试钉着这几句的，测试跟着改。
- 做完的标志：类型检查和全套绿；`src` 里（上面不碰的除外）搜不到 `Shape`、`shape:`；`api/commands.md` 重新生成，和改名之前一字不差（设计会话看过：那一页里现有的 5 处 shape 都是上面说的另一个词）。
- 起手句：「catsup：照 ai-docs/20261212-typed-api-workorder.md 做改名的一刀，开 worktree 做，做好合」。

**验收（设计会话，Claude Fable 5.2，2026-12-12）**：第 1、2、3 刀在 main 上各核过一遍（类型检查、全套 1029 过 0 红、命令清单一字不差、读参数的强转 0 处、表里 110 条 + `doc.*` 14 条、元婴类型改一个键编译器在处理函数和断言两处拦住），都认可。命令的总数以 110 为准（本页别处写的 111、28、53 是设计时数错的）。

**第 4 刀另外要做的三件**（验收时补的）：① 在文档外面的那一类的入口 `OutsideDocumentRegistry.call` 换成 `call<N extends keyof ApiOutsideCommandMap>(name: N, args: ApiOutsideCommandMap[N])`，叫它的地方照红改（第 3 刀留下的）；② `src/systems/parts/commands.ts` 里驼峰的局部常量 `vec3Shape`、`transformShape` 改成 `vec3Schema`、`transformSchema`（改名的一刀只找了 `…_SHAPE`，别的命令文件里同一类的一起看）；③ 换完入口之后试一次「从文件模型 API 的声明处（`document-model-api.ts`）改一个参数名，`src` 里的调用处跟不跟」，结果写进记录——第 3 刀的记录说从声明处找不到调用处，验收时对系统层的命令试是找得到的，文件模型 API 那 29 条没有单独试。

**第 4、5 刀不合成一个会话、也不同时做**（user 12-12 问的）：第 5 刀靠第 4 刀换好的入口签名；第 4 刀合回 main 之后验收一次再发第 5 刀。

先后：改名的一刀 → 第 1 刀 → 第 2、3 刀（两刀互不相干，谁先都行）→ 第 4 刀 → 第 5 刀。每刀：开 worktree 做、类型检查和 `npm test` 绿、提交、`bash scripts/ship-main.sh <分支> --local` 合回 main（只合进本地 main、不推；2026-12-12 加的开关，这之前脚本没有只合不推的走法）；都是架构改动，不推开发版、不升补丁号。每刀开工时先跑一次全套记下基线，收工时和基线比。每刀收工时重新生成 `api/commands.md`，和开工前比要一字不差。每刀做完在本页末尾写「第 N 刀做出来的样子」。

| 刀 | 做什么 | 做完的标志 |
| --- | --- | --- |
| 1（2026-12-12 做了） | 基建：`InferSchema`、`InferArgs`、`defineCommand`、`CommandMapOf`、空的 `ApiCommandMap`、`ApiCall`；`transform-schema.ts` 的手写类型改成推出来的。系统层五家（部件引擎、selection-broadcasting、修改器、UV、绘制）的声明改用 `defineCommand`、登记进总表，处理函数拿推出来的类型。门的签名这一刀不换（调用处照旧不查）。 | 五家的 `commands.ts` 里没有 `a.x as T`；总表里有五家的命令。 |
| 2 | 自由建模：`src/freeform/commands.ts` 的 51 处 `def` 从 `registerFreeformCommands` 的函数体搬到模块顶层的一串声明，登记进总表，处理函数拿推出来的类型；函数体里夹着的局部帮手（`kindOf`、`flagArg`、`runDuplicate`、`BEVEL_PARAMS`、`SEL3` 等）跟着搬到顶层。逻辑不改，每条程序开头自己照样子查一遍的那一道留着。 | 文件里没有 `a.x as T`；`mesh.*` 53 条在总表里；公共的随机乱走照旧过。 |
| 3 | 文件模型 API 的声明（`src/systems/api/document-model-api.ts`）写成带字面量类型的常量、登记进总表；`doc.*`（`src/systems/document-lifecycle/api.ts`，在文档外面的那一类，另一个登记处 `outside-document.ts`）同样处理：声明带类型、`run` 的参数拿推出来的类型，另立一张总表或者并进同一张由施工的会话照代码定并写明依据。元婴：加 28 条命令的参数类型表，处理函数拿这份类型、强转去掉，行为不改；API 的声明和它对账（第三节第 5 条）。 | 111 条命令全部在总表里；元婴的命令文件里没有 `a.x as T`；改元婴类型里一个键、不改 API 的声明，编译不过（试一次、改回去）。 |
| 4（2026-12-12 做了） | 换门：`appendCommand`、`runGesture`、`adjustLastGesture`、`ctx.call` 换成有类型的签名，加 `appendCall`；几何指令的类型表和声明处的核对；`src` 里约 160 处调用处照编译器报的红改，用户态的 `Call` 换成 `ApiCall`；五家系统里各自的 `call(ctx, name, args)` 帮手换成有类型的。总接线和 `scripts/gen-commands.mts` 的静态检查（第三节第 8 条）。运行时那一半：把用户态叫命令的每一处列出来，逐处核对「没登记的名字抛出来之后接成『没做成』、开着的那一步退回去、页面照常能用」，没接住的补上；设计会话只抽查了工具的底座（`src/user-space/tools/base.ts`）和交互的动作门（`src/user-space/interaction/actions.ts`、`kernel.ts`），都接住了。 | `src` 里类型检查绿；从总接线的名单里去掉一家，`boot.ts` 编译不过（试一次、改回去）。 |
| 5（2026-12-12 做了） | 测试和脚本：`test/`、`scripts/`、`experiments/` 里经 APIRegistry 叫的约 570 处照红改；乱走的出题器（`test/freeform-walk-kit.ts`、`test/document-walk-kit.ts`、`test/column-sums-kit.ts`）和故意写错参数的测试照第三节第 6 条；直接对着元婴文档叫的不动。加守卫：一条搜字眼的测试，`src` 和 `test` 里（登记处自己除外）不许把东西强转成 `ApiCall`、`keyof ApiCommandMap`，不许对叫命令的名字和参数写 `as any`、`as never`。三维仓 `CLAUDE.md` 第五节「APIRegistry」一条补「加一条命令怎么写」的新写法，大局图、API 表要不要动由施工的会话核对。欠账表（`ai-docs/20261123-v2-debt-ledger.md`）和 `ai-docs/20261212-todos-after-account-switch.md` 第 1 条划掉。 | 全套和基线一样；守卫绿。 |

## 六、约束

- 接不上的地方停下来报 user，不绕着接（三维仓 `CLAUDE.md` 第三节）。
- 起名、说话照 `ai-docs/golden/用语规范.md`；新加的名字都是 TS 内部的，不是 published 的名字，不用进用语规范的表。
- 不量速度。
- 这几刀碰到几乎每个命令文件：别的会碰命令文件的活等手上这一刀合回 main 再开。
- **第 2、3 刀可以同时做**（user 12-12 问的；别的刀照先后，一次一刀）。两刀改的文件基本不重叠，两处守住：① 元婴的命令登记 `reg.define`：第 3 刀给它加类型时，不在元婴那张表里的名字（自由建模的 `mesh.*`）照旧登记得进去；② `defineCommand` 要补变体（自由建模的处理函数、`doc.*` 的处理函数）就写在自己的文件里，不改第 1 刀留下的基建文件，非改不可的由后合的一刀对上。先做完的先合；后合的一刀先把 main 并进自己的分支，重新跑类型检查和全套，绿了再合。

## 第零刀做出来的样子（2026-12-12，评估 = Claude Opus 5.5，脚本和规矩 = Claude Fable 5.2）

user 12-12：「关键是调查一下装了语言服务之后claude code行为的变化是变良性了还是负优化」「联网进行调查别人的报告。如果这个语言服务是第三方野鸡社区插件的话就需要小心一点」→ 看了调查的结果：「好，那么拍，不装语言服务。……脚本开worktree做，以及相关的规则，做好合」。

**调查的结果（Claude Code 2.1.332；换了版本要重新看）**

- 来源：`typescript-lsp` 插件在 Anthropic 官方市场（`anthropics/claude-plugins-official`），只有一个配置文件。它运行的程序 `typescript-language-server` 是社区维护的（最早 TypeFox，3 个维护者，每周下载约一百万次），里面包着微软 TypeScript 自带的 tsserver。
- 装了之后多的：一个查询的工具，九种操作（goToDefinition、findReferences、hover、documentSymbol、workspaceSymbol、goToImplementation、prepareCallHierarchy、incomingCalls、outgoingCalls）。**没有 rename**。系统提示不变。
- 装了之后每次改完文件，诊断自动进上下文：每个文件最多 10 条、一次最多 30 条、单条截到 4000 字符、报过的不再报。插件的 `lspServers` 配置里写 `diagnostics: false` 能只关这一样。
- 别人的报告（博客和 GitHub issue 的镜像，没有逐条核对）：说好的集中在查询（找定义、找引用一次到位）；说坏的集中在自动进上下文的诊断——用 Bash 改了文件之后诊断是过期的、同一个仓的几个 worktree 之间诊断会串、提示词里写到的文件路径也会触发诊断、提示级的误报也进上下文。三维常用脚本改文件、默认在 worktree 里施工，前两条都会遇到。
- 定的：不装。这几刀最要的是改名，插件没有；诊断那一半在三维的做法下坏处多。

**脚本 `scripts/ts-lang.mts`**

- 用仓里 TypeScript 5.7.3 的 LanguageService；看 `tsconfig.json` 的名单加 `scripts/`；一次两三秒。用法在脚本的文件头和三维仓 `CLAUDE.md` 第七节。
- 在真代码上试过的：
  - `refs`：`TransformArg` 10 处、5 个文件。
  - `rename`：`TransformArg` → `TransformArgX` 改 5 个文件、类型检查绿，再改回来和原来一个字节不差。
  - 转口：语言服务照编辑器的默认做法，遇到 `export { X } from` 会写成 `export { 新名 as X }`，转口后面的文件不跟。脚本每一轮改完，对名单里留下的别名接着改，直到没有，再把 `{ 新名 as 新名 }` 收成 `{ 新名 }`。
  - 简写：interface 的字段改名，`{ width }` 写成 `{ breadth: width }`、解构同理，类型检查绿。
- 现在够不着的（就是这张工单要解决的）：命令名和命令的参数名。在 `part.transform` 的处理函数里对 `owner` 改名，只找得到函数里面的 4 处，调用处一处都不跟。第 3 刀「一次改名能不能两处一起跟到」、第 4 刀之后的改名，都用这个脚本试。
- 没做的：改完自动跑类型检查（照旧 `npm run typecheck`）；移动文件时跟着改 import。

## 改名的一刀做出来的样子（2026-12-12，Claude Opus 5.5）

user 12-12：「看一下工单，有几个简单的改名，改一下」。照第五节「改名的一刀」做的，worktree `rename-parameter-schema`。

- 改了的：类型 `Shape` → `ParameterSchema`；`Param` 的键 `shape` → `schema`；四个常量 `…_SHAPE` → `…_SCHEMA`（各命令文件里没有别的 `…_SHAPE` 局部常量）；文件 `shape.ts` → `parameter-schema.ts`、`transform-shape.ts` → `transform-schema.ts`；`parameter-schema.ts` 里的内部函数 `shapeOf` → `schemaOf`、`gen-commands.mts` 的 `shapeText` → `schemaText`；报错的英文句子里的 shape → schema（`test/api-registry.test.ts` 钉着的跟着改）；注释、三维仓 `CLAUDE.md`、golden 里「整体的代码架构」「用语规范」两张图（改 `.gen.py` / `指导意见.txt` 后重新生成）里的「参数的样子」→「参数的 schema」。
- **工单没点名、照同一个词一起改的**：修改器的 `ModifierParams.shape`（`src/systems/modifiers/modifier.ts`，装的是一张 `Param` 表，就是修改器参数的 schema）→ `schema`。
- **留着没改的**：`scripts/gen-commands.mts` 写进 `api/commands.md` 的那两句（「参数的样子（十一种）……」「管的是对外的样子」）——是生成的页面上的字，改了 `api/commands.md` 就不再一字不差；要换等下一次本来就要改那一页的时候。
- 怎么改的：`node scripts/ts-lang.mts rename` 改了 `Shape`、`Param.shape`、四个常量、`ModifierParams.shape`（转口和 import 跟着到了）；没标类型的参数常量（修改器的两份声明、绘制和自由建模各一两个 `as const`、两个测试辅助文件）照类型检查报的红和逐个文件看过之后改。
- 合的时候 `ship-main.sh` 拦下了（改了源码没升号；还把 golden 里中文名字的图错当成随 app 发出去的）：这一刀是手动快进进本地 main 的；同一天脚本加了 `--local`、修了中文文件名，后面几刀用 `--local`。
- 核对：类型检查绿；全套和开工前一样（1029 过、0 红、7 待办）；`api/commands.md` 重新生成，一字不差；`src` 里搜 `Shape`、`shape:`，剩下的都是另一个词（`profile_shape` 这个 published 的参数名、吸附世界的 `shape`、像素形状、笔刷形状、safetensors 的 shape）。

## 第 1 刀做出来的样子（2026-12-12，Claude Fable 5.2）

user 12-12：「catsup api 第 1 刀：基建，加系统层五家。」worktree `typed-api-1`。

- **加的（都只是类型，运行时一行没变）**：
  - `src/systems/api/parameter-schema.ts`：`Params`（一张参数表）、`InferSchema<S>`、`InferArgs<P>`。
  - `src/systems/api/registry.ts`：`ApiCommandSpec<N, P>`（名字和参数表带字面量类型；不写 = 原来的样子）、空的 `ApiCommandMap`、`ApiCall`、`CommandMapOf<L>`、`defineCommand`。
  - `src/systems/api/transform-schema.ts`：四个 schema 常量写成 `as const satisfies ParameterSchema`，`Vec3Arg`、`TransformArg`、`PlacementArg`、`RouteArg` 改成 `InferSchema<typeof …>`，手写的那一份删了。
- **五家**（`src/systems/parts`、`selection-broadcasting`、`modifiers`、`uv`、`paint` 的 `commands.ts`）：29 条声明改用 `defineCommand`；各文件末尾一句 `declare module "../api/registry.ts" { interface ApiCommandMap extends CommandMapOf<typeof …> {} }`；处理函数里的 `a.x as T` 全部去掉。公用的参数常量（`OWNER`、`PARTS_P`、`SCENE`、`LAYER`、`P_GUID`、`P_SEMANTIC`）从 `: Param` 改成 `as const satisfies Param`。修改器的声明在函数 `modifierCommands(registry)` 里面（说明里要列登记了哪几种修改器），登记用的是 `CommandMapOf<ReturnType<typeof modifierCommands>>`。
- **和第四节的提案不一样的两处**：
  - `ApiCommandSpec<N, P>` 的 `run` 收的照旧是 `Args`；推出来的类型只在 `defineCommand` 的参数上。`defineCommand` 里有一句 `spec as ApiCommandSpec<N, P>`（依据：APIRegistry 叫 `run` 之前照这张参数表查过参数），整个仓里从「推出来的类型」放宽到 `Args` 只在这一处。这样 `readonly ApiCommandSpec[]`（`ApiModule.commands`）不用带着每条命令的参数类型，也避开了第四节记的「类型实例化过深」。
  - `InferSchema` 对类型已经被抹成 `ParameterSchema` 的 schema（常量标成了 `: Param`、`: ParameterSchema`）推出 `unknown`：处理函数里一用就红，不会悄悄变成一个很宽的类型。
- **顺手的一处**：`TRANSFORM_SCHEMA` 里 `rotation` 和 `scale_axes_rotation` 两处一字不差的字段表收成一个局部常量 `AXIS_ANGLE_FIELDS`。
- **留着的强转**（都不是读处理函数的参数；是往外叫命令、读命令交回的东西的地方，门的签名第 4 刀才换）：
  - selection-broadcasting：`el.args as { readonly [k: string]: Json }`、`sep.args as …`（几何指令拼出来的那一条，等第 4 刀的 `GeometryInstructionArgsMap`）。
  - 修改器：`tablesToJson(…) as unknown as Json`（交给 replaceAll 的表）。
  - UV：`write` 里叫 `document.asset.set_attribute_values` 的那一句 `as unknown as Json`（参数里有数的数组，`Json` 收不下）。
  - 绘制：叫 `uv.layout` 的一句 `as unknown as Json`（同上）、`laid.out as { placed? }`（命令交回的东西没有类型，这张工单不管交回的类型）。
  - 部件引擎：`copyJson(…) as PlacementArg`（读出来的摆放抄一份）。
- **第 4 刀会遇到的一件事**：对着 `ApiCall`（discriminated union）直接写字面量、参数写错时，编译器报红的位置对，但那句话有时说的是别的命令的参数（试的例子：`part.transform` 漏了 `transform`，报的是「少了 `placement`」）。照名字取参数类型的签名（`appendCommand<N>(name: N, args: ApiCommandMap[N])`）没有这个问题；`runGesture`、`appendCall` 收 `ApiCall` 的地方会有。
- **核对**：
  - 类型检查绿；全套和开工前一样（1029 过、0 红、7 待办）；`api/commands.md` 重新生成一字不差；`api/src` 的接口头文件重打了（连同这之前几次没重打的）。
  - 五家的 `commands.ts` 里搜不到 `a.x as`、`args.x as`。
  - 用一个临时文件试过（没进仓）：`keyof ApiCommandMap` 是 29 个名字；对 `ApiCall` 写错命令名、漏必有的参数、参数的类型不对、写错参数名，四种都红；`paint.stroke`（record、tuple、numbers）、`modifier.add`（json）、`uv.layout`（numbers 给普通的清单）写对的都过。
  - `node scripts/ts-lang.mts rename` 在 `part.transform` 的声明处改 `pivot`：声明和处理函数里的那一处一起跟到（调用处要等第 4 刀换了门）。

## 第 2 刀做出来的样子（2026-12-12，Claude Opus 5.5）

user 12-12：「catsup api第 2 刀：自由建模。51 处 def 从函数体搬到模块顶层，mesh.* 的命令进表，处理函数不再写强转。你会和第三刀并行」。worktree `typed-api-2`。只动了 `src/freeform/commands.ts`（和重打的 `api/src/freeform/commands.d.ts`），没碰第 1 刀的基建文件，也没碰元婴和文件模型 API 的声明（第 3 刀的地盘）。

- **搬动**：51 处 `def` 从 `registerFreeformCommands` 的函数体搬到模块顶层。照原来的先后分成八串 `as const` 的声明（`ADD_MOVE_AND_PICK_COMMANDS`、`SELECT_MORE_LESS_COMMANDS`、`SELECT_AND_EXTRUDE_COMMANDS`、`DUPLICATE_COMMANDS`、`BRIDGE_CUT_DELETE_INSET_COMMANDS`、`BEVEL_COMMANDS`、`MERGE_FACE_MARK_COMMANDS`、`POSITION_ADJUST_BISECT_FLIP_COMMANDS`），中间夹着的局部帮手（`kindOf`、`putSel`、`flagArg`、`runDuplicate`、`runDuplicateInto`、`selectOnly`、`BEVEL_PARAMS`、`bevelOptions`、`bevelGlue`、`merged`、位置调整那一组、`SEL3` 等）原地变成模块顶层的常量。合起来是 `FREEFORM_COMMANDS`（顺序 = 命令清单上的顺序），末尾一句 `declare module "../systems/api/registry.ts" { interface ApiCommandMap extends CommandMapOf<typeof FREEFORM_COMMANDS> {} }`。总表里多了 52 条 `mesh.*`（工单写的 53 是估的，命令清单上一直是 52 条）。
- **`defineFreeformCommand`**（`defineCommand` 的自由建模变体，照第六节第 ② 条写在自己的文件里）：收 `(name, doc, params, program)`，`program` 收 `(写入口, 通行证, 参数, 命令名)`，参数拿 `InferArgs<P>`；声明时 `compileParams` 一次，交回 `{ name, doc, params, program, mismatch }`。和 `defineCommand` 一样有一句 `program as FreeformProgram`（类型上放宽成收查过的参数），自由建模里只这一处。
- **跑的那一圈**从 `def` 的闭包里拿出来成 `runFreeform`（查参数 → 程序 → 收尾：落到夹住的面不留的那一侧、correctFaceAttributes、夹住了几下、Active Selection、中间层的话），逻辑一行没改。`registerFreeformCommands(reg, clip)` 只剩一个循环；第二个参数 `described` 删了（只有 `FREEFORM_API_MODULE` 用它，现在直接从 `FREEFORM_COMMANDS` 取 `{ name, doc, params }`，不再借一本假的登记册）。`edgeSnap`（倒角两个帮手之间传的一份表）跟着搬成模块顶层的 `let`，和原来的 `opened`、`clipSource` 一个做法。
- **扩选 / 缩选**：原来的循环拆成两条声明，共用参数表 `SELECT_MORE_LESS_PARAMS` 和程序 `selectMoreOrLess(more)`。
- **去掉的强转**：`a.asset as Guid` 64 处、`a.transform as TransformArg`、`a.route as RouteArg`、`a.dest as Guid`、`a.frame`、`a.matrix`、`a.new_positions`、`a.ray`、`a.points` / `a.edges`（刀）、`a.sections`、`a.axes`。「先查是不是某几个字之一、再强转」的（`kind`、`type`、`compare`、`mark`、`method`、桥接的 `type` / `interpolation` / `profile_shape`、环切的 `falloff`、有限溶解的 `delimit`、倒角的 `pick`、位置调整的 `oneOf`）换成一个类型守卫 `isOneOf(xs, v)`；`bisect` 的 `axis` 直接写成 0 / 1 / 2 的三目；倒角的 `custom_profile` 换成一个类型守卫 `isPairs`。报错的英文句子一个字没改。可以不给的参数里有三处原来写 `has(a, k) ? a.k : 默认`，换成 `a.k ?? 默认`、`a.ray === undefined`（查过参数的普通字典上两种写法一样）。
- **公用的参数常量**照第 1 刀的写法改成带字面量类型：`GUID`、`NUM`、`VEC3`、`BOOL`（新）、`CORRECT(…)`、`INFLUENCE`、`GROUPS`、`ORIGIN`、`AXES` 是 `as const satisfies Param / ParameterSchema`；`BEVEL_PARAMS` 是 `as const satisfies Params`；`ROWS(…)` 写成两个重载（给不给 `optional`），实现照旧。复制几条共用的帮手收 `DuplicateArgs`（`asset`、三列行号、`route`），`runDuplicateInto` 的 `dest` 改成单独一个参数。
- **留着的强转**（都不是处理函数读参数）：每条程序开头那一道自己查参数用的小函数（`intIn`、`vec`、`rowsOf` 收 `unknown`）；读列交回的值（`mat(f) as number | null`、倒角里的 `n as (typeof EDGE_COLS)[number]`）；`runFreeform` 里查过参数之后的 `a as Args`。
- **核对**：类型检查绿；全套和开工前一样（1029 过、0 红、7 待办）；`api/commands.md` 重新生成，一字不差；`api/src/freeform/commands.d.ts` 重打了。用一个临时文件试过（没进仓）：总表里 `mesh.` 开头的正好 52 个；对 `ApiCall` 写错命令名、漏必有的参数、参数的类型不对、写错参数名，四种都红；`mesh.smooth_points` 的 `axes`（布尔的三元组）写对的过。`node scripts/ts-lang.mts rename` 在 `mesh.transform` 的声明处改 `pivot`：声明和处理函数里的那一处一起跟到（`has(a, "pivot")` 这种字符串里的跟不到，照旧 grep）。
- **和第 3 刀**：两边都只在自己的文件里加东西；第 3 刀给元婴的 `reg.define` 加类型时，自由建模这边经 `registerFreeformCommands` 登记的名字不在元婴那张表里，要照旧登记得进去（第六节第 ① 条）。

## 第 3 刀做出来的样子（2026-12-12，Claude Opus 5.5）

user 12-12：「catsup api第 3 刀：文件模型 API 和 doc.*。……你会和第二刀并行」。worktree `typed-api-3`。没碰第 1 刀的基建文件（`registry.ts`、`parameter-schema.ts`、`transform-schema.ts`）。

- **数目和工单不一样**：元婴的命令是 29 条（`document.asset.*` 22 + `document.part.*` 7），不是 28；自由建模 `mesh.*` 是 52 条，不是 53。所以总数 = 29（第 1 刀）+ 52（第 2 刀）+ 29（这一刀）= 110，不是 111；`node scripts/gen-commands.mts` 报的也是 110。这一刀自己加了 58 条；并上第 2 刀之后 `ApiCommandMap` 里 110 条 = 全部登记了的命令（合回 main 之前并过 main、数过）。`doc.*` 14 条不在这 110 里（见下）。
- **元婴**（不 import `src/systems/api`）：
  - `src/document-model/command-registry/index.ts`：空的 `DocumentModelCommandMap`、`NumbersArg`（数的数组或普通的数的清单）、`CommandArgs<N>`（在表里的照表，不在的 = 原来的 `Args`）；`CommandSpec<W, N>`、`define<const N>`。`define` 里有一句放宽（`run` 的参数从 `CommandArgs<N>` 放宽成 `Args`），元婴里只这一处；依据写在那里：元婴这一层不查参数，这张表是写给叫的人的契约，不对的参数照旧由写的面拒。
  - 表由三个命令文件各自在文件末尾用 declaration merging 登记（`asset-commands/index.ts` 20 条、`dependency/commands.ts` 2 条、`expansion/part-commands.ts` 7 条），类型和处理函数在一个文件里。没有照工单字面写成一个文件里的一张表：和 `ApiCommandMap` 同一种写法，改一条命令时类型就在处理函数下面。
  - 自由建模的 `reg.define({ name, run })` 名字是变量（`string`）、或者是不在表里的 `mesh.*` 字面量，都拿 `Args`：第 2 刀那边不受影响（第六节第 ① 条）。
  - 处理函数里的 `a.x as T` 全部去掉；`nums()`（把 `unknown` 强转成 `ArrayLike<number>` 的帮手）删了。
  - **留着的**：
    - `document.asset.add_attribute` 交给容器之前一句 `spec as ColumnSpec`。这条命令收的声明可以写继承规则的三栏、缺 `interpolation`（缺了照默认表补）；这样东西不是 mesh、没有默认表的时候，残缺的那一份照原样交给容器、由容器拒（`checkSpec` 照任何输入查）。类型上证明不了它是完整的 `ColumnSpec`，不改行为就绕不开。要去掉，得把容器入口（`addColumn`、`addTable` 的 `ColumnInit`）的类型改成「没查过的声明」，那是写的面的事，这一刀没动。这一处工单第三节第 6 条说的「停下来报 user」：在收工的回复里报了。
    - 9 处 `!`（非空断言）：`has(a, "values")` 这类判断不收窄类型，判过之后取值写 `a.values!`（`set_property_values`、`remap_users`、`part.add`、`part.reorder`、`part.set_property`）。行为和原来一样（原来是 `as`）。
    - `edit_blob` 的 `return … as never`（命令交回的东西，不是参数）、`bytesOf` 里对 `unknown` 的那一句（运行时逐个查字节的入口）。
  - `registerAssetCommands` 的 `defaultInheritance` 收的声明从 `ColumnSpec` 改成 `Omit<ColumnSpec, "inheritance">`（它是来问继承规则的默认，本来就不该看继承规则）；实现方收 `ColumnSpec` 的照旧赋得进。
- **文件模型 API**（`src/systems/api/document-model-api.ts`）：29 条声明写成 `DOCUMENT_ASSET_COMMANDS`、`DOCUMENT_PART_COMMANDS` 两串 `defineCommand`（`as const`），登记进 `ApiCommandMap`。文件末尾 `DOCUMENT_MODEL_TYPES_MATCH` 是编译时的断言，对不上的那一行红、类型里写着是哪几条命令：
  1. 命令名两边一字不差；
  2. 每条命令的参数名、哪些可以省一字不差，record 里一层一层同样（`KeysMatch`；开头的捷径用严格相等，不用「互相赋得进」——多一个可以省的键两个方向都赋得进，头一版就漏在这里）；
  3. 声明推出来的类型赋得进元婴那一份，只是元婴写的枚举词（`ColumnSpec` 的 `type`、`store`，`inheritance` 的几栏）先放宽成 `string` 再比（`WidenWords`）：schema 没有枚举这一种，这些词由写的面在运行时查。
  - 试过会红的（改坏一处、看红、改回去）：元婴的表多一个必有的键；元婴把 `count` 改成 `string`；元婴把 `entry.override`（record 里面）改成必有；元婴把 `reorder.before` 改成必有；元婴的表少一条；API 的声明多一个可以省的参数；API 的 `entry` 里多一个可以省的字段；API 把 `inheritance.interpolation` 改成必有；API 把 `indices` 改成 `string`。九种都在断言那一行红（元婴那一侧改的，处理函数里也跟着红）。
- **`doc.*`：另立一张表 `ApiOutsideCommandMap`**（空的 interface 在 `src/systems/api/outside-document.ts`，`src/systems/document-lifecycle/api.ts` 末尾登记 14 条）。依据：叫的门不一样——`OutsideDocumentRegistry.call` 要等、不在一步里、不进撤销，一份文档的 `APIRegistry` 里叫不到；并进 `ApiCommandMap`，`appendCommand("doc.save")` 就编译得过、到运行时才抛「没有这条命令」。`doc.*` 的声明用自己文件里的帮手 `entry(...)`（同 `defineCommand`，里面同样一句放宽，依据是 `OutsideDocumentRegistry.call` 叫之前照参数表查过）；`run` 拿到推出来的类型（`doc.open` 的 `library`、`doc.rename` 的 `new_name` 是 `string | undefined`）。
  - **第 4 刀要知道**：`OutsideDocumentRegistry.call(name: string, args)` 的签名这一刀没换（工单第 4 刀列的门里没有它）。要换成 `call<N extends keyof ApiOutsideCommandMap>(name: N, args: ApiOutsideCommandMap[N])`，叫它的地方照红改。
- **一次改名能不能两处一起跟到**（工单第三节第 5 条要试的）：不能。元婴类型里的参数名和 API 声明里的参数名是两个符号：在元婴的表里对 `document.asset.copy` 的 `new_asset` 找引用，到得了处理函数里的 `a.new_asset`，到不了 API 的声明；反过来也一样。改一个 `document.*` 的参数名 = 两边各改一次（`node scripts/ts-lang.mts rename`），漏改的一边由断言红出来。另外看到一件第 4 刀会遇到的事：从 API 声明里的参数名找引用，列不出经 `ApiCommandMap` 写的调用处；从调用处找，找得到声明，从调用处改名也两处一起改（`--dry` 看过）。这是语言服务对 mapped type（`CommandMapOf`、`InferArgs` 里带 `as` 的键）找引用不对称，第 1 刀的系统层同样。
- **核对**：类型检查绿；全套和开工前一样（1029 过、0 红、7 待办）；`api/commands.md` 重新生成一字不差；`api/src` 的接口头文件重打了（`document-model-api.d.ts` 带上了声明的字面量类型，30 KB）。元婴三个命令文件里搜不到 `a.x as`、`pa.x as`。

## 第 4 刀做出来的样子（2026-12-12，Claude Fable 5.2）

user 12-12：「Catsup 第 4 刀：换入口。 叫命令的入口只收表里的名字和对应的参数，src 里的调用处照编译器报的红改；几何指令九件事变成强类型；总接线登记的命令和表不一致就编译不过；没登记的名字在运行时每一处都接成「没做成」。」worktree `typed-api-4`。

- **入口的签名**（`src/systems/api/registry.ts`；运行时一行没变，`#call` 照旧收字符串、照参数表查）：
  - `appendCommand<N extends keyof ApiCommandMap>(name: N, args: ApiCommandMap[N])`；新加 `appendCall(call: ApiCall)`；`runGesture`、`adjustLastGesture` 收 `readonly ApiCall[]`。
  - `CommandContext.call` 两个重载：照表里的名字叫；照 `geometryCommand` 交回的名字（`GeometryCommandName<W>`）叫、参数 = `GeometryInstructionArgsMap[W]`。
  - `ApiCall` 收紧了一处：参数全都可以省的命令，`args` 才可以不写（第 1 刀的写法里每条的 `args` 都可以不写，漏了必有的参数也过）。
  - `OutsideDocumentRegistry.call<N extends keyof ApiOutsideCommandMap>(name: N, ...)`（验收时补的第 ① 件）：参数全都可以省的那几条可以不写参数，运行时照旧「不给 = 空的一份」。`has(name)` 改成类型守卫（`name is keyof ApiOutsideCommandMap`）：总接线里「界面交回的动作名在不在这一类里」那一处，问过 `has` 之后就能叫。
  - `commandsThroughApi` 交回的类型如实写成 `ThroughApi<D>`（手势和历史的口是 APIRegistry 的，`modifyPreviousCommand`、`gestureCommands`、`commandNames` 三个没有）；以前写的是 `D`，文档自己那个收字符串的 `appendCommand` 的类型就漏给了用户态。Proxy 上有一句 `as unknown as ThroughApi<D>`。
- **几何指令九件事**：定死的参数从注释改成 `GeometryInstructionArgsMap`（`GeometryInstruction` = 它的键）。`GeometryCommandName<W>` 是带记号的字符串，只有 `APIRegistry.geometryCommand` 造得出来（那里一句 `as`）。声明处的核对 = `GeometryCommands.commands` 的每一格是 `GeometryCommandFor<W>`：定死的那一份里有这条命令不认识的参数名、这条命令有定死的那一份里没有的必有参数、同名的参数类型收不下，三种都编译不过。
  - 试过（改坏、看红、改回去）：自由建模的声明里 `transformAll` 写成 `mesh.delete_elements`、`mesh.duplicate_all` = 红。写成 `mesh.transform` = 不红：`mesh.transform` 收得下 `{ asset, transform, pivot? }`（点名的三格都可以省），类型上分不出「整份」和「点名的」。
  - selection-broadcasting 的 `elementCall`（交回一条拼了一半的调用、叫的那一处再强转着补参数）改成 `elementCommand`：交回带记号的名字和点名的图元，这件事自己的参数由叫的那一处照类型补。第 1 刀留下的两处 `el.args as …`、`sep.args as …` 没有了。
- **五家系统的 `call` 帮手**：`call<N extends keyof ApiCommandMap>(ctx, name: N, args: ApiCommandMap[N])`；部件引擎、修改器、selection-broadcasting 另有 `callGeometry<W>(ctx, name: GeometryCommandName<W>, args)`。第 1 刀留下的 UV、绘制两处 `as unknown as Json` 没有了（参数里的数的数组，照名字取的类型收得下）。修改器 `tablesToJson(…) as unknown as Json`、部件引擎 `copyJson(…) as PlacementArg` 照旧留着（不是叫命令的名字和参数的对应）。
- **总接线的静态检查**：`ApiModule<N>` 带着命令名的字面量类型（各家写 `ApiModule<CommandNamesOf<typeof 自己的声明>>`）；`ModulesMatchCommandMap<typeof 名单>` 在 `src/app/boot.ts` 的 `API_MODULES`、`scripts/gen-commands.mts` 的 `PRODUCT_API_MODULES` 各断言一句。试过：从 `API_MODULES` 去掉 `UV_API`，那一行红，类型里写着 `inApiCommandMapButNotRegistered: "uv.layout" | "uv.snap"`；改回去。在文档外面的那一类（`doc.*`）没有加同一种断言。
- **`src` 里的调用处**：用户态、自由建模的工具、「选」、selection-broadcasting 里从元婴 import 的 `Call` 全部换成 `ApiCall`（27 个文件）；`ToolDoc` 的 `appendCommand(name: string, …)` 换成 `appendCall(call: ApiCall)`，底座三处转手的循环整条递。换完编译器报了 30 来处，逐处改；改的时候去掉的强转：
  - 先拼进 `Record<string, unknown>`、`{ [k: string]: Json }` 再传的：倒角工具、橡皮、选成环、做成组件、炸开、合并进这个、部件引擎的 `document.part.add`——改成有类型的变量或者直接写对象字面量。
  - `as unknown as Json`：路线、摆放、轴加角度（6 处）——照名字取的类型本来就收得下。
  - `as ApiCall`、`as unknown as readonly ApiCall[]`、`as never`：建基本体、橡皮、加对称、加细分、物件设置窗口的修改器那一页（3 处）、做成唯一、总接线的 `seedNewDocument` 和 `runStep`。`src/controller/modifier-options.ts` 里自己写的 `CallOf`（名字是 `string`）换成 `ApiCall`；带着的单子上的 `clean`、文档的生命周期的 `runStep` 同样。
  - 编译器查出来的一处：选成环（`loopCalls`）以前把可能是 `null` 的 `ctx.layer` 强转着交给 `asset`；前面的 `own()` 其实已经保证不是 `null`，条件里补了一句 `layer === null`，行为没变。
  - 倒角工具：工具选项的值只知道是字、数、真假之一，现在照命令的每个参数是哪一种收（不是那一种的不带）；以前原样带上、由运行时的参数检查拒。
- **现在 `src` 里和叫命令有关的强转**只剩登记处自己的两句（`geometryCommand`、`commandsThroughApi`）和第 1、2、3 刀写明留着的 `defineCommand` 那一类放宽。selection-broadcasting 的 `call(ctx, c: ApiCall)` 里是 `ctx.call(c.name, c.args)`：整条拆开之后名字和参数的对应在类型上丢了（编译得过，是因为两边都是整张表的并集）；`CommandContext` 上没有收整条的口，这一刀没加。
- **验收时补的第 ② 件**：`src/systems/parts/commands.ts` 的 `vec3Shape`、`transformShape` → `vec3Schema`、`transformSchema`（`node scripts/ts-lang.mts rename`）。别的命令文件里搜过驼峰的 `…Shape`：`selectionShape`、`profileShape`、`primitiveShape` 都是另一个词，没动。
- **验收时补的第 ③ 件：从文件模型 API 的声明处改参数名，`src` 里的调用处跟不跟**——跟。在 `document-model-api.ts` 里 `document.part.add` 的 `entry` 上 `refs` 和 `rename --dry`：声明 1 处 + 部件引擎里 4 处调用处；从调用处起头同样是这 5 处。元婴那一侧（`DocumentModelCommandMap` 里的 `entry`、处理函数里的 `a.entry`）不跟，和第 3 刀记的一样，漏改由断言红出来。
- **运行时那一半：没登记的名字抛出来之后，用户态每一处接没接住**。用户态和总接线里叫命令的地方一共这些，逐处读过，外面都有接：
  - 工具的底座 `src/user-space/tools/base.ts` 三处：每一帧（`rerun`）、等着的时候又按下（`secondary`）= 取消这一下、提示行「没做成：……」；右键弹之前先跑的一步 = 取消那一步、不弹、提示行「没做成：……」。
  - 交互的动作门 `src/user-space/interaction/actions.ts` 两处：`step` = 提示行「……：做不成」、交回 false；造面 = 「造面：做不成」。
  - 马后炮 `src/user-space/interaction/last-step-edit.ts` 三处：「没改成，还是原来那样」「没改成」「再做一次……：没做成」。
  - 文档的生命周期清带着的数据（`runStep`）=「没清掉 ……」；`doc.*`（总接线的 `outsideApi.call`）= `.catch` 进控制台。
  - 总接线的 `seedNewDocument`（新文档放开局的东西）外面没有专门接：三条命令的名字是写死的、现在过编译器，没有补。
  - 用开发时的探针跑过（没留进常驻的那一套）：照总接线装交互内核，登记处故意少部件引擎和 selection-broadcasting 两家。按 G 起手 = 没有东西抛到外面、手势收了、文档和历史不变、提示行「没做成：APIRegistry: no command named selection.transform」；右键页点「删除」= 提示行「删除：做不成」、文档不变；之后按 A 全选照常做成。没有要补的地方。
- **测试动了一处**：`test/tool-base.test.ts` 的假文档（记底座往里跑了哪些调用的 Proxy）补了 `appendCall`——底座现在整条递，假文档上只有 `appendCommand` 时底座每一帧都取消。别的测试一个字没动。
- **类型检查现在的样子**：`src`、`scripts/gen-commands.mts` 0 红；`test/` 里 149 处红、13 个文件（`modifier-tails`、`api-registry`、`modifier-apply`、`mirror-cut-weld`、`document-walk-kit`、`tool-base`、`origin-on-separate`、`document-model-bad-args` 这几个最多），是第 5 刀的活。`npm run typecheck` 在第 5 刀做完之前整体是红的；`scripts/gen-api.sh` 因为 tsc 交回非零会停，这一刀的接口头文件是照它的步骤手动重打的。
- **核对**：全套和开工前一样（1029 过、0 红、7 待办；测试是 Node 直接跑，不看类型）；`api/commands.md` 重新生成一字不差；`api/src` 重打了。
- **测试记录**：在提交 6db7424a（合回 main 之前在分支上是 2608af8c，接到 main 上之后内容一样、多了 main 上一条只改 CLAUDE.md 的提交）的那一份代码上跑了全套（`npm test`，一分钟以内的那一档：91 个文件 + 红线守卫 + 画画内核那一套）= 1029 过、0 红、7 待办，红线守卫过，画画内核那一套过 637；类型检查 `src` 和 `scripts/gen-commands.mts` 0 红、`test/` 149 红（第 5 刀的活）。没有跑探针整跑、没有跑无头浏览器。


## 第 5 刀做出来的样子（2026-12-12，Claude Fable 5.2）

user 12-12：「catsup api第5刀做」。worktree `typed-api-5`。`src` 一行没动；运行时一行没变。

- **开工时的样子和工单估的不一样**：类型检查 `test/` 里 149 处红、13 个文件。别的调用处不红，是因为测试和脚本里叫命令的括号里本来就写着 `as never`（180 处，28 个文件）——换了入口之后编译器照旧什么都不查。这一刀先把 180 处 `as never` / `as any` 去掉，再照编译器报的红改。
- **调用处**：
  - 强转成元婴的 `Call`、`Call[]` 再交给 APIRegistry 的（修改器、镜像、绘制的八个测试文件）：去掉强转，类型换成 `ApiCall`。
  - `test/mesh-def-kit.ts` 的 `emptyMeshCalls` 交回带类型的 `document.asset.add` 调用（对着元婴文档叫、经 APIRegistry 叫都收得下）。
  - 把名字和参数分开传的帮手（`run(s, name, args)`、`run(name, args)`）改成收整条 `ApiCall`；参数先放进常量的（`BRUSH`、摆放、三个数的方向）标上命令的参数类型；`unknown` 的值标成 `Json`。
  - **对着元婴文档直接叫的**（`d.runGesture`、`d.appendCommand`，收元婴的 `Call`）：工单写的是不动。守卫是搜字眼的，分不出叫的是文档还是 APIRegistry，所以这些地方的 `as never` 也去掉了，照 `Call` 的类型写；改的只有类型标注。
- **登记处的测试 `test/api-registry.test.ts`**：它自己登记的 `test.*` 七条不进 `ApiCommandMap`（进了，总接线「登记的命令 = 表」那一句断言就红）。文件里自己立一张表 `TestCommandMap` = 产品的表 + `test.*`，声明用 `defineCommand`（处理函数里的 `x.a as string` 没有了）。**留着两处强转**：`fresh()` 里 `new APIRegistry(…) as unknown as TestRegistry`（同一个登记处，叫命令的三个入口照 `TestCommandMap` 收）、`testContext(ctx)`（命令的上下文照 `TestCommandMap` 叫）。强转的是登记处和上下文这两个对象，叫命令的名字和参数没有强转；不这样写就得把 `APIRegistry`、`CommandContext` 改成带类型参数的（动 `src`），这一刀没动。「叫命令经 APIRegistry 的包装」那一条用例里的系统层命令从 `test.add_two` 换成产品里的 `part.add_child`（包装只收产品的表）。
- **乱走的出题器 `test/document-walk-kit.ts`**：部件引擎、换主人、写摆放、修改器、UV、选区六处出的题从 `Call` 换成 `ApiCall`，中间的值从 `Json` 换成 `TransformArg`、`PlacementArg`、`RouteArg`、三个数的元组；交给登记处从 `appendCommand(c.name, c.args)` 换成 `appendCall(c)`。「名字二选一、参数一样」的一处（`part.reset_origin` / `part.apply_scale`）拆成两个分支。掷骰子的表达式和先后照原样写；没有另外核对随机序列和改之前一字不差（公共的随机乱走照旧过）。出的题里故意乱写的值（转轴是 0、缩放有 0、不在的列名、不认识的修改器）类型上都是对的，没有用到 `@ts-expect-error`。`look` 的参数放宽成只要 `reader`。
- **工具底座的测试 `test/tool-base.test.ts`**：文档的类型如实写成 `ThroughApi<Document>`；记调用的假文档只接 `appendCall`（第 4 刀补的那一支里拆开再叫 `appendCommand` 的写法没有了）。
- **`// @ts-expect-error` 七处**（都是故意写错的；编译器不报错它反而红）：`api-registry.test.ts` 四处（名字是变量、参数多一个不认识的键；没登记的名字；测试命令里两次给 schema 不对的参数）、`document-lifecycle.test.ts` 两处（`doc.nope`、参数给了一个数）、`document-model-bad-args.test.ts` 一处（把垃圾直接交给元婴）。
- **`scripts/`、`experiments/`**（不在类型检查的名单里；这一刀用一份临时的配置单独查了一次，没有进仓）：
  - 经 APIRegistry 叫命令的 `scripts/probe-uv-layout.mts`、`probe-texel-owners.mts`、`gen-commands.mts`、`gen-command-shelf.mts`：去掉 `as never` 之后和叫命令有关的红 0 处。
  - `experiments/20261210-paint-14-shared-graphics/page.ts`：里面写的还是 12-11 改名之前的命令名和参数名（`mesh.addPrimitive`、`paint.addImage`、`guid`、`image`、`density`），以前被 `as never` 盖着；照现行的名字改了，`run` 收 `ApiCall`。**没有在无头浏览器里跑这个探针**。
  - 没动的：`scripts/engine-view/main.ts`、`scripts/document-drag-measure.mts` 在这一刀之前就编不过（缺的导出、参数个数对不上，和叫命令无关），只去掉了叫命令处的 `as never`。
- **守卫 `test/typed-api-guard.test.ts`**（登记在 `test/run.mjs`）：`src`、`test`、`scripts`、`experiments` 里（`src/systems/api/` 除外）① 不把东西强转成 `ApiCall`、`keyof ApiCommandMap`、`keyof ApiOutsideCommandMap`；② 叫命令的那一对括号里（`appendCommand`、`appendCall`、`runGesture`、`adjustLastGesture`、`ctx.call`、`call(ctx, …)`、`callGeometry`、`api.call`、`outsideApi.call`）没有 `as any`、`as never`。试过：临时放一个违规的文件，守卫红、报出文件和行；删掉。守卫查不到的：先在括号外面强转成别的类型再传进来。
- **文档**：三维仓 `CLAUDE.md` 第五节「APIRegistry」一条加了「命令带着类型」（加一条命令怎么写、怎么叫、守卫、怎么改名）；第七节语言服务那一条里「够不着的」改了一句。欠账表、`20261212-todos-after-account-switch.md` 第 1 条划掉。大局图和 `api/commands.md` 没动：这张工单只加了 TS 的类型，分层、对外的命令和参数都没变（`api/commands.md` 重新生成一字不差）。
- **改名现在跟到哪**（`node scripts/ts-lang.mts rename … --dry`，没有写文件）：从 `uv.layout` 的声明处改参数名 `texel_density` = 40 处、8 个文件（声明、处理函数、`src` 和 `test` 里的调用处）；从声明处改命令名 `uv.snap` = 8 处、6 个文件。
- **没做、留着的**：selection-broadcasting 的 `call(ctx, c: ApiCall)` 里拆开再叫（第 4 刀记的，`CommandContext` 上没有收整条的入口）；在文档外面的那一类（`doc.*`）没有「登记的命令 = 表」的断言（第 4 刀记的）。
- **测试记录**：在提交 bb540cbf 的那一份代码上——类型检查（`npm run typecheck`）0 红；全套（`npm test`，一分钟以内的那一档：92 个文件 + 红线守卫 + 画画内核那一套）= 1031 过、0 红、7 待办（基线 1029 过，多的 2 条是新加的守卫），红线守卫过，画画内核那一套过 637；`api/commands.md` 重新生成一字不差，`api/src` 重打没有变化。没有跑探针整跑、没有跑无头浏览器。

## 收工：第 4、5 刀的验收和留下的四件小事（设计会话，Claude Fable 5.2，2026-12-12）

照家族根「验收不重跑施工会话已经跑过的测试」验收的：读了记录、提交和改动，采信施工会话报的测试结果（提交 bb540cbf 上类型检查 0 红、全套 1031 过 0 红 7 待办、`api/commands.md` 一字不差），没有重跑；读代码时只看了倒角工具一处的改动。五刀全部完成，交接页里「做完再放行别的活」解除。

留下的四件小事，都不挡别的活，谁碰到谁做：

1. **倒角工具（`src/freeform/tools/bevel.ts` 的 `callsFor`）**：工具选项的值照「字、数、真假」收进命令的参数，不是那一种的不带、不说话。第 4 刀之前是原样带上、由运行时的参数检查拒并说一句。工具选项声明的类型和命令的参数对不上时，现在的表现是选项不起作用、没有提示。让工具选项的声明带着类型，这段过滤就不用写。
2. **`doc.*`（在文档外面的那一类）没有「登记的命令 = `ApiOutsideCommandMap`」的编译时断言**；一份文档里的 110 条有（`ModulesMatchCommandMap`）。
3. **`CommandContext` 没有收整条 `ApiCall` 的入口**：selection-broadcasting 的 `call(ctx, c: ApiCall)` 里拆成 `ctx.call(c.name, c.args)`，名字和参数的对应编译器没有查（correlated union）。
4. **`experiments/20261210-paint-14-shared-graphics/page.ts`** 照现行的命令名改过，没有在无头浏览器里跑。

## 第 6 刀（补的）：收工时留下的四件小事

> 2026-12-12，设计会话（Claude Fable 5.2）写。user：「倒角工具我能开一个opus一口气做一下吗，写一下补充的工单第六刀」。一个会话做完；建议模型 = Opus。
> 起手句：「catsup：照 ai-docs/20261212-typed-api-workorder.md 做第 6 刀，开 worktree 做，做好合」。

先读本页第三节（设计）和上面「收工」一节。四件互不相干，照下面的先后做，每件一个提交也行、合成一个也行。

**① 倒角工具：工具选项的值进命令参数的那一段（主要的一件）**

- 现在的样子（`src/freeform/tools/bevel.ts`）：工具选项读进 `extra`，类型是 `Record<string, string | number | boolean>`（第 95–100 行一带）；`callsFor` 里三个循环照 `typeof` 把值收进命令的参数，不是那一种的不带、不说话（第 107–110 行）。
- 要的样子：
  - 类型只在一处收窄：工具选项的值进 `extra` 的那一处（读 `tb[k]` 的地方，和「给上一步打数」的面板把值写回 `ex` 的地方）。`Extra` 的类型改成从命令的参数类型来的——`Partial<Pick<BevelSharedArgs, 那十个键>>` 加上 `percent`——之后 `callsFor` 里直接展开进参数，三个 `typeof` 的循环删掉。
  - 进门那一处遇到值不是这个参数要的那一种（工具选项的声明和命令的参数对不上，是写程序的人的错）= 抛，报出是哪个选项、要的是哪一种、给的是什么。工具的底座会把它接成「没做成：……」。不许不带、不说话。
  - 怎么知道每个键要哪一种：照 `src/controller/tool-options.ts` 里这把工具每个选项的声明（`en` / `bo` / 数的那几种）；先看那个文件有没有现成的按种类读值的函数，有就用，没有就在倒角工具里写一个小的，不改 `tool-options.ts` 的对外的样子。
- 不做的：不把整个工具选项系统改成带类型的（见下面「记一笔」）。
- 核对：类型检查；`npm test`；倒角工具有测试就点名跑。行为上正常的选项值和改之前一样（参数一样）。

**② `doc.*`：登记的命令 = `ApiOutsideCommandMap` 的编译时断言**

- 照一份文档里那 110 条的做法（`ModulesMatchCommandMap`，`src/app/boot.ts` 的 `API_MODULES` 旁边那一句）：在文档外面的那一类的模块带着命令名的字面量类型，建 `OutsideDocumentRegistry` 的地方（总接线）和 `scripts/gen-commands.mts` 各断言一句。
- 核对：从名单里临时去掉 `doc` 这一家，那一行编译不过；改回去。

**③ `CommandContext` 加收整条的入口**

- `CommandContext.call` 加一个重载：`call(c: ApiCall): CallResult`（登记处的 `#call` 照旧，只是多一种收法）。`src/systems/selection-broadcasting/commands.ts` 里的 `call(ctx, c: ApiCall)` 改成整条递，不拆成名字和参数。
- 别的系统里有同一种「拆开再叫」的一起改。

**④ 绘制的探针页在无头浏览器里跑一次**

- `node experiments/20261210-paint-14-shared-graphics/run.mjs <输出文件夹>`（无头）。第 5 刀照现行的命令名改过 `page.ts`，没有跑过。跑不过 = 照报的错改探针页；是程序的毛病就停下来报，不在这一刀里修程序。

**规矩**：开 worktree 做；类型检查和 `npm test` 绿；`bash scripts/ship-main.sh --local <分支>` 合回 main；不推开发版、不升补丁号。收工时在本页末尾写「第 6 刀做出来的样子」，里面一行测试记录（跑了哪一档、结果、在哪个提交上）。起名、说话照用语规范；接不上的地方停下来报。

**记一笔（不在这一刀里做）**：倒角工具这一段的根子是工具选项的值在类型上只知道是「字、数、真假之一」（`OptionValue`），每个选项的声明其实知道自己是哪一种。哪一天第二把工具也要把选项的值交给命令的参数，就该让工具选项的声明带着字面量类型、读出来的值照声明有类型，和这张工单对命令做的是同一件事；到那时候单开一件。

## 第 6 刀做出来的样子（2026-12-12，Claude Opus 5.5）

user 12-12：「catsup api第六刀 做」。worktree `typed-api-6`，三个提交（①②③ 各一个）；运行时只有 ① 的进门检查是新的，别的只动类型。

- **① 倒角工具**（`src/freeform/tools/bevel.ts`）：文件顶上一张 `BEVEL_EXTRA_KIND`（十一个命令参数 + 工具自己的 `percent` 各是哪一种），用 `satisfies` 和命令的参数类型对账，对不上编译器报。唯一的门 `admitExtra(来源, 值)`：起手读工具条的那一处、调整面板写回的那一处各过一次；值不是那一种、键不认识 = 抛（「倒角：工具条的选项 segments 要 number，给的是 …」）。`Extra` 的类型 = `Partial<Pick<BevelSharedArgs, …>> & { percent?: number }`，`callsFor` 里直接展开，三个照 `typeof` 收的循环删了。`tool-options.ts` 里没有按种类读值的现成函数（`coerceOption` 是照声明夹值，不是这件事），没改它。
  - **和工单写的不一样的一处**：调整面板（`changed`）抛的话由工具的底座接成「没做成：……」；起手那一处在 `tool.begin` 里，底座在那里是原样往外抛（`src/user-space/tools/base.ts` 第 586 行一带），不会变成提示行上的一句，会是控制台里一条没接住的错。照样不是「不带、不说话」；要它也进提示行得改底座，这一刀没动。
  - 正常的选项值进命令的参数和改之前一样（`spread` 照旧除以 `scale`，百分比量法照旧用 `percent` 当宽）。没有测试直接走倒角工具；`test/freeform-bevel.test.ts` 测的是命令。
- **② `doc.*` 的编译时断言**：`ApiOutsideInfo` / `ApiOutsideSpec` / `ApiOutsideSurface` / `ApiOutsideModule` 带一个名字的类型参数（不写 = `string`，和 `ApiModule<N>` 同一种做法）；新类型 `OutsideModulesMatchCommandMap`（`src/systems/api/outside-document.ts`）。`DOC_SURFACE`、`docModule` 带着 doc 的十四条名字。总接线 `src/app/boot.ts` 多一张名单 `OUTSIDE_MODULES` 和断言一句；`scripts/gen-commands.mts` 的 `PRODUCT_OUTSIDE` 改成 `as const`、断言一句。试过：名单里去掉 doc 这一家，那一行编译不过、报出缺的十四条；改回去 0 红。`gen-commands.mts` 用一份临时配置单独查过，没红。
- **③ `CommandContext.call(c: ApiCall)`**：`src/systems/api/registry.ts` 加一个重载，登记处建上下文时认两种收法、都走 `#call`。`src/systems/selection-broadcasting/commands.ts` 的 `call(ctx, c)` 整条递。别的系统里没有第二处拆开再叫；`test/` 里还有几处 `appendCommand(c.name, c.args)`，都是直接对元婴文档叫、收元婴的 `Call`，不是这一件，没动。
- **④ 绘制的探针页**：`node experiments/20261210-paint-14-shared-graphics/run.mjs <输出文件夹>` 无头跑过，没改。结果和绘制工单第十八节记的一样：六笔之后那一帧带像素的上传 0 次、屏幕变 6662 格，撤销重做差 0 格，交字节那条路一次 97×146 的上传、两条路差 0 格，丢了又恢复差 0 格。控制台十三条「object does not belong to this context」，第十八节记过（恢复时放掉丢之前的对象）。
- **测试记录**：在提交 95ec1dae 上——类型检查 0 红；全套（`npm test`）1031 过、0 红、7 待办，红线守卫过，画画内核那一套过 637；`api/commands.md` 重新生成一字不差。只跑了这一档和上面的探针。
