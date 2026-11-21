# 数学小库补齐（第六刀之四）：施工单

> created 2026-11-21 by Claude Fable 5.2（Catsup统筹）· as-of 分支 foundation-1 提交 2dfe4b83
> user 11-21：「给你二十分钟先把数学库给补一下」（总账 1.357；统筹读成：开一小刀给施工的会话，上限二十分钟，补弥补刀没做的五个函数）
> 这一刀只认这一页。定义沿用弥补刀施工单（`20261121-knife6b-fixup-workorder.md`）第四节那六条，抄在下面，加了第 7 到 10 条。

## 〇、先读这五条

1. **上限二十分钟（11-21 追加了十一个函数之后改成四十五分钟，见一之二）。** 照先后做：`tan`、`exp`、`log`、`pow`、`hypot`，然后是一之二的十一个。一个函数连同它的测试和钉位是一个边界，做完一个提交一个。到点停在边界上；做到一半的那个不导出、不提交。
2. 只动 `lib/exact-math/index.ts`、`test/exact-math.test.ts`、`scripts/gen-exact-math-pins.mts`、`test/fixtures/exact-math/pins.json`。已经钉过的六个函数的钉位一个位都不许变。
3. 两句话顶着、或者第 8 条里说的「超过了」：停下来报，不要改算法去凑、不要挑输入。
4. 每个函数至少故意弄坏一处，看红不红。全套最后跑一次，报数。
5. 不碰画画内核那份拷贝；不用 `git add -A`。施工记录写在这一页末尾，再发一句话给统筹。

## 一、定义

```ts
export function tan(x: number): number;
export function exp(x: number): number;
export function log(x: number): number;
export function pow(x: number, y: number): number;
/** 平方和开方。 */
export function hypot(x: number, y: number, z?: number): number;
```

1. 里面只许用：加减乘除、`Math.sqrt`、`Math.abs`、`Math.floor`、`Math.trunc`、比较、位运算、`Float64Array` / `Uint32Array` 拆位、写死的常数。别的 `Math` 函数一个都不许出现。
2. 和真值差不超过一个最小刻度（1 ulp）。很大的角可以不保证这么准，但照样要处处一样。
3. 特殊的输入照 `Math` 的规矩：NaN、无穷大、正负零、定义域外。
4. 到时间了做到哪算哪；没做的函数不导出，不许留一个转调原生的假的。
5. 这一刀只做库和测试。
6. **来源**：Sun 的 fdlibm 的算法可以用，文件头已经有它的版权声明；拿不准就照公开的做法自己写。报告里每个函数写清来源和它的误差界。
7. `tan` 的约角用库里现成的那一支（`remPio2`），很大的角和 `sin`、`cos` 同一个规矩。
8. **和原生比的口径**（十万个随机输入，写死种子，范围盖住定义域；特殊输入逐个对）：
   - `tan`、`exp`、`log`：差不超过一个最小刻度。
   - `pow`、`hypot`：原生自己也只是近似，允许差到两个最小刻度【统筹定的】。
   - 有超过的：停在这个函数，不导出它，把输入和两边的值列出来报。
9. `pow` 的特殊输入照 `Math.pow`，不是照 C99：指数是 NaN 交 NaN（指数是正负零交 1 在它前面）；底的绝对值是 1、指数是正负无穷，交 NaN。
10. `hypot`：中间不许提前溢出或者下溢（`hypot(3e200, 4e200)` 是 `5e200`）。两个参数照第 2 条。三个参数的 fdlibm 没有，做法你定，误差界写在注释里，可以到两个最小刻度【统筹定的】。`z` 不给和给 0 一样。

## 一之二、追加的十一个（user 11-21：「还有别的什么相关的函数也都一起做一下。对，让小弟做」；总账 1.358）

**往这个库里放什么的标准【统筹定的】**：语言自带的 `Math` 里，标准只要求「近似」的函数，这个库每个都有一份。照这条，前面十一个之外还差下面这些。标准要求每一位都对的（`sqrt`、`abs`、`floor`、`ceil`、`round`、`trunc`、`sign`、`min`、`max`、`fround`、`imul`、`clz32`）不进这个库，用原生的。

```ts
export function log2(x: number): number;
export function log10(x: number): number;
export function cbrt(x: number): number;
export function expm1(x: number): number;
export function log1p(x: number): number;
export function sinh(x: number): number;
export function cosh(x: number): number;
export function tanh(x: number): number;
export function asinh(x: number): number;
export function acosh(x: number): number;
export function atanh(x: number): number;
```

- 排在前面五个之后，照上面的先后接着做。还是一个函数一个边界、做完一个提交一个、做到哪算哪、没做的不导出。
- **上限改成四十五分钟（从这一刀开工算）【统筹定的：user 给的二十分钟是按五个函数给的，加了十一个】。**
- 第一节第 1 到 6 条照旧。和原生比的口径：这十一个都是一个最小刻度；有超过的照第 8 条（停在这个函数、不导出、列出来报）。
- `log2` 在 2 的整数次幂上要交回精确的整数（`log2(8)` 是 `3`）；`log10` 在 10 的整数次幂上同理；`cbrt` 在整数的立方上交回那个整数。做不到的写进报告。
- 第二节第 17、18、19 条照样每个函数都做；第三节的报告照样每个函数都列。

## 二、去攻的（接着弥补刀第六节的号）

17. 每个做了的函数：十万个随机输入和原生比，口径照第 8 条；特殊输入逐个对。
18. 每个做了的函数写死一批输入和结果的二进制位，逐位比（零、负零、很小的数、很大的、定义域边上的；`tan` 加接近四分之一圈整数倍的；`pow` 加整数指数、0.5、负底）。生成之前先过第 17 条。
19. 读源码的守卫照旧；「没做的不导出」那一条跟着改。

钉位文件不另记哈希【统筹定的，总账第四节第 61 条 L3】。

## 三、停下时报什么

1. 五个函数各做到哪、各自的提交。
2. 第 17 条每个函数：和原生不一样的有多少、最大差几个最小刻度。
3. 全套的数。
4. 每个函数的来源和误差界。
5. 和这一页不一样的地方。
6. 弄坏了哪几处、红没红。

## 施工记录

（施工的会话写在下面。）
