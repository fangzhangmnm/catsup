# 老硬表面内核随模型大小 N 怎么涨：量出来的数

> created 2026-12-18 by Claude Opus 5.5（BRep 工单第 2 刀要的量）。as-of 提交 a64a6e34c（`src/kernel/` 最后一次改动 2026-11-16）。
> 机器：AMD Ryzen 7 7840U（16 线程，共用机），WSL2，Node v24.21.0；`nice -n 19`，一次只跑一个进程，`--max-old-space-size=8192`。
> 这一页只放数和量的过程中看到的事。

## 怎么跑

在仓根（这个 worktree 的根）：

```sh
nice -n 19 node experiments/20261218-brep-old-kernel-measure/run.mjs          # A、D、B、C 全部，约 25 分钟；结果追加进 results.json
nice -n 19 node experiments/20261218-brep-old-kernel-measure/run.mjs B --model=grid --N=10000 --mode=global   # 只量其中一格
node experiments/20261218-brep-old-kernel-measure/report.mjs > 表.md          # 从 results.json 排出下面这些表
```

- `models.ts`：两种模型。A1 = ⌈N/6⌉ 个 1 m 立方体排成三维格阵、相邻隔 1 m（格距 2 m）；A2 = z = 0 上 n × n 个 1 m 方格（n = round(√N)）；A3 = 同一张平面上 n+1 条横线、n+1 条竖线（每条一整条线段）。同一个模型另有一份 `Kernel.fromBrep` 吃的快照（照一个立方体 / 一个方格经 absorb 之后 `toBrep` 出来的样子平移）。
- `job.mts`：一个子进程量一件事；`run.mjs`：一个一个地叫它。一项累计超过 60 s 就不做下一次；一次调用在累计 62 s 时还没回来 = 杀掉、记「超过 60 秒没量完」，剩下的项换新进程接着量；某个 N 上超过 60 s 的项，更大的 N 不再量。
- `heap-analysis.mjs`：读 V8 heap snapshot，按构造函数名汇总、算支配树（D 用）。
- A、D 量之前先在 60 张面的小模型上跑一次同一种调用（热身，编译出来的代码少算进内存的差）。B、C 的模型走 `Kernel.fromBrep` 装（点、边、面、平面的个数和 absorb 建出来的一样，A 表里 A1 / A1ref、A2 / A2ref 两行对得上）。
- B 每种操作 20 次，每次的位置不一样，四种操作（B1+B4、B2、B3、B5）的位置也互不相同：A1 上 = 第 c 个立方体的顶面（对角线、挪顶面的角往上 1 cm、推顶面 0.5 m、点顶面中心），A2 上 = 第 s 个方格（对角线、挪右上角往 +x 1 cm、推这一格 0.5 m、点这一格中心）。B4 擦的是同一次 B1 刚加的那条边。hitTest 的容差 1 mm。

## 结果表（report.mjs 排的，原始数字）

### A 整批建模（一次调用吃进全部）

Δheap / Δexternal / ΔarrayBuffers = 做之前、之后各 gc 两次后 process.memoryUsage() 的差；字节/面 = Δheap ÷ 面数。量之前先在 60 张面的小模型上跑一次同一种调用（热身）。
A1ref、A2ref 是参照：同一个模型走 Kernel.fromBrep（开文件那条路）装进来，不经结算机。

| 项 | N（目标） | 输入的面 | 时间 ms | Δheap MB | Δexternal MB | ΔarrayBuffers MB | 字节/面 | 点 | 边 | 面 | 平面 | 面事件 | 改动日志号 | 备注 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| A1 | 1000 | 1002 | 297.2 | 4.10 | 0.11 | 0.03 | 4287 | 1336 | 2004 | 1002 | 34 | 1002 | 4342 | |
| A1 | 10000 | 10002 | 3824 | 40.30 | 0.33 | 0.25 | 4225 | 13336 | 20004 | 10002 | 72 | 10002 | 43342 | |
| A1 | 100000 | | | | | | | | | | | | | 超过 60 秒没量完（A1 的一次调用 62 s 还没回来，杀掉了） |
| A2 | 1000 | 1024 | 336.0 | 4.03 | 0.11 | 0.03 | 4128 | 1089 | 2112 | 1024 | 1 | 1024 | 4225 | |
| A2 | 10000 | 10000 | 11031 | 36.85 | 0.33 | 0.25 | 3864 | 10201 | 20200 | 10000 | 1 | 10000 | 40401 | |
| A2 | 100000 | | | | | | | | | | | | | 超过 60 秒没量完（A2 的一次调用 62 s 还没回来，杀掉了） |
| A3 | 1000 | 1024 | 255.6 | 4.06 | 0.11 | 0.03 | 4154 | 1089 | 2112 | 1024 | 1 | 1024 | 6271 | |
| A3 | 10000 | 10000 | 10066 | 34.79 | 0.33 | 0.25 | 3648 | 10201 | 20200 | 10000 | 1 | 10000 | 60399 | |
| A3 | 100000 | | | | | | | | | | | | | 超过 60 秒没量完（A3 的一次调用 62 s 还没回来，杀掉了） |
| A1ref | 1000 | 1002 | 27.2 | 3.73 | 0.08 | 0.00 | 3907 | 1336 | 2004 | 1002 | 34 | 0 | 4342 | |
| A1ref | 10000 | 10002 | 260.3 | 35.60 | 0.08 | 0.00 | 3733 | 13336 | 20004 | 10002 | 72 | 0 | 43342 | |
| A1ref | 100000 | 100002 | 2048 | 357.24 | 0.08 | 0.00 | 3746 | 133336 | 200004 | 100002 | 154 | 0 | 433342 | |
| A2ref | 1000 | 1024 | 32.9 | 3.96 | 0.08 | 0.00 | 4052 | 1089 | 2112 | 1024 | 1 | 0 | 4225 | |
| A2ref | 10000 | 10000 | 263.9 | 35.24 | 0.08 | 0.00 | 3695 | 10201 | 20200 | 10000 | 1 | 0 | 40401 | |
| A2ref | 100000 | 99856 | 2194 | 344.28 | 0.08 | 0.00 | 3615 | 100489 | 200344 | 99856 | 1 | 0 | 400689 | |

A 的结算机分段（`src/editor/perf-stats.ts` 的 perf.last：每段最近一次的 ms，整批建模只结算一次，所以就是这一次的）：

| 项 | N | 总 ms | settle.identity.pre | settle.identity.bury | settle.insert | settle.planarize | settle.touched.planes | settle.touched.discover | settle.touched.scope | settle.touched | regions.group | regions.find | regions.planes（个数，不是 ms） | regions.edges（个数，不是 ms） | settle.regions | settle.identity.rings | settle.claims | settle.decide | settle.faceLinks | settle.bury | settle.dissolve | settle.layers |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| A1 | 1000 | 297.2 | 4.436 | 0.013 | 83.2 | 42.4 | 8.724 | 21.4 | 55.8 | 28.8 | 0.316 | 24.6 | 34 | 4008 | 25.1 | 0.301 | 20.9 | 2.829 | 1.149 | 0.145 | 0.328 | 1.056 |
| A1 | 10000 | 3824 | 43.3 | 0.020 | 613.8 | 384.9 | 66.7 | 200.4 | 642.3 | 578.1 | 1.570 | 403.7 | 72 | 40008 | 405.4 | 6.629 | 797.9 | 29.4 | 22.7 | 1.743 | 7.595 | 10.4 |
| A2 | 1000 | 336.0 | 4.079 | 0.012 | 84.9 | 41.5 | 6.764 | 18.2 | 23.7 | 98.9 | 0.179 | 16.1 | 1 | 2112 | 16.4 | 0.161 | 35.6 | 1.807 | 1.426 | 0.166 | 0.396 | 1.092 |
| A2 | 10000 | 11031 | 50.0 | 0.018 | 672.9 | 330.6 | 48.3 | 137.8 | 149.9 | 7102 | 1.140 | 116.9 | 1 | 20200 | 118.2 | 4.161 | 2347 | 13.6 | 15.4 | 1.825 | 9.085 | 17.0 |
| A3 | 1000 | 255.6 | 0.089 | 0.004 | 42.3 | 48.5 | 0.577 | 19.3 | 24.7 | 95.4 | 0.174 | 16.4 | 1 | 2112 | 16.7 | 0.236 | 1.471 | 0.891 | 1.275 | 0.141 | 0.553 | 2.727 |
| A3 | 10000 | 10066 | 0.181 | 0.004 | 421.8 | 388.8 | 4.580 | 143.0 | 186.3 | 8756 | 1.161 | 116.5 | 1 | 20200 | 117.8 | 1.548 | 14.3 | 6.967 | 11.1 | 1.912 | 2.906 | 7.587 |

### B 大模型上平常的一步（每种操作 20 次、位置各不相同，取中位数）

模型 = A1（立方体格阵）、A2（方格平面）的同一个模型，走 Kernel.fromBrep 装（点、边、面、平面的个数和 absorb 建出来的一样，见 A 表）。时间 ms：中位（最小–最大），括号里是做了几次。

#### A1 立方体格阵

| 操作 | N=1000 | N=10000 | N=100000 |
|---|---|---|---|
| B1 local | 1.335（0.898–3.069）×20 | 2.885（2.383–6.391）×20 | 15.8（14.9–24.0）×20 |
| B2 local | 5.140（2.801–8.231）×20 | 6.440（5.058–10.2）×20 | 22.4（20.6–34.6）×20 |
| B3 local | 4.218（2.493–5.492）×20 | 5.760（4.896–8.209）×20 | 21.3（19.7–30.7）×20 |
| B4 local | 1.597（1.169–5.297）×20 | 17.3（13.6–41.8）×20 | 212.9（197.4–251.5）×20 |
| B1 global | 59.2（54.4–102.5）×20 | 1407（1329–1591）×20 | 超过 60 秒没量完：第 1 次在累计 62 s 时还没回来，杀掉了 |
| B2 global | 68.4（63.0–86.9）×20 | 1453（1366–1513）×20 | 超过 60 秒没量完：第 1 次在累计 62 s 时还没回来，杀掉了 |
| B3 global | 69.3（66.0–89.3）×20 | 1534（1471–1690）×20 | 超过 60 秒没量完：第 1 次在累计 62 s 时还没回来，杀掉了 |
| B4 global | 36.3（33.3–72.4）×20 | 552.8（539.7–607.8）×20 | B1.global 超过 60 秒被杀，这一项跟着停了（B4 擦的是 B1 刚加的边） |
| B5 hitTest | 0.393（0.291–1.113）×20 | 3.640（3.138–6.956）×20 | 45.5（37.4–50.6）×20 |

建模型（fromBrep）的时间和第一次操作的样子：

- N=1000 local：建模型 46.7 ms；B1.local：cube1：面 1002 → 1003；DIVIDE×1；B4.local：面 1003 → 1002；MERGE×1；B2.local：cube3：面 1002 → 1003；DIVIDE×1 STRETCH×1；B3.local：cube5：面 1022 → 1022；STRETCH×1；B5：cube7：{"face":44}
- N=1000 global：建模型 52.3 ms；B1.global：cube1：面 1002 → 1003；DIVIDE×1；B4.global：面 1003 → 1002；MERGE×1；B2.global：cube3：面 1002 → 1003；DIVIDE×1 STRETCH×1；B3.global：cube5：面 1022 → 1022；STRETCH×1
- N=10000 local：建模型 307.7 ms；B1.local：cube10：面 10002 → 10003；DIVIDE×1；B4.local：面 10003 → 10002；MERGE×1；B2.local：cube31：面 10002 → 10003；DIVIDE×1 STRETCH×1；B3.local：cube52：面 10022 → 10022；STRETCH×1；B5：cube72：{"face":434}
- N=10000 global：建模型 286.5 ms；B1.global：cube10：面 10002 → 10003；DIVIDE×1；B4.global：面 10003 → 10002；MERGE×1；B2.global：cube31：面 10002 → 10003；DIVIDE×1 STRETCH×1；B3.global：cube52：面 10022 → 10022；STRETCH×1
- N=100000 local：建模型 2290 ms；B1.local：cube104：面 100002 → 100003；DIVIDE×1；B4.local：面 100003 → 100002；MERGE×1；B2.local：cube312：面 100002 → 100003；DIVIDE×1 STRETCH×1；B3.local：cube520：面 100022 → 100022；STRETCH×1；B5：cube729：{"face":4376}
- N=100000 global：建模型 2317 ms；

#### A2 方格平面

| 操作 | N=1000 | N=10000 | N=100000 |
|---|---|---|---|
| B1 local | 1.871（1.227–4.181）×20 | 6.182（4.076–11.5）×20 | 47.5（37.9–72.0）×20 |
| B2 local | 2.805（1.950–4.856）×20 | 5.780（4.809–11.3）×20 | 45.6（41.8–54.7）×20 |
| B3 local | 3.942（2.984–6.452）×20 | 10.6（8.049–23.9）×20 | 58.0（49.7–73.5）×20 |
| B4 local | 9.291（7.211–18.2）×20 | 114.3（108.4–192.2）×20 | 2126（1924–2645）×20 |
| B1 global | 57.8（50.4–93.8）×20 | 超过 60 秒没量完：做完 15 次：中位 3971（3669–4147）；第 16 次在累计 62 s 时还没回来，杀掉了 | 没量（N=10000 已超过 60 秒） |
| B2 global | 57.2（50.7–68.2）×20 | 4021（3608–4565）×15 累计超过 60 秒停了 | 没量（N=10000 已超过 60 秒） |
| B3 global | 69.6（64.4–81.9）×20 | 超过 60 秒没量完：做完 14 次：中位 4135（3763–4843）；第 15 次在累计 62 s 时还没回来，杀掉了 | 没量（N=10000 已超过 60 秒） |
| B4 global | 22.4（20.2–37.5）×20 | 做完 15 次：中位 285.4（264.7–316.0）；B1.global 超过 60 秒被杀，这一项跟着停了（B4 擦的是 B1 刚加的边） | 没量（N=10000 已超过 60 秒） |
| B5 hitTest | 0.709（0.408–1.480）×20 | 4.984（4.008–8.369）×20 | 75.3（54.2–83.9）×20 |

建模型（fromBrep）的时间和第一次操作的样子：

- N=1000 local：建模型 41.2 ms；B1.local：sq0,6：面 1024 → 1025；DIVIDE×1；B4.local：面 1025 → 1024；MERGE×1；B2.local：sq0,19：面 1024 → 1024；STRETCH×1；B3.local：sq1,0：面 1024 → 1029；BIRTH×5 STRETCH×1；B5：sq1,12：{"face":45}
- N=1000 global：建模型 46.1 ms；B1.global：sq0,6：面 1024 → 1025；DIVIDE×1；B4.global：面 1025 → 1024；MERGE×1；B2.global：sq0,19：面 1024 → 1024；STRETCH×1；B3.global：sq1,0：面 1024 → 1029；BIRTH×5 STRETCH×1
- N=10000 local：建模型 291.3 ms；B1.local：sq0,62：面 10000 → 10001；DIVIDE×1；B4.local：面 10001 → 10000；MERGE×1；B2.local：sq1,87：面 10000 → 10000；STRETCH×1；B3.local：sq3,12：面 10000 → 10004；BIRTH×4 STRETCH×1；B5：sq4,37：{"face":438}
- N=100000 local：建模型 2535 ms；B1.local：sq1,308：面 99856 → 99857；DIVIDE×1；B4.local：面 99857 → 99856；MERGE×1；B2.local：sq5,292：面 99856 → 99856；STRETCH×1；B3.local：sq9,276：面 99856 → 99860；BIRTH×4 STRETCH×1；B5：sq13,260：{"face":4369}
- N=100000 global：没跑（几项在更小的 N 上已超过 60 秒）
- N=10000 global：建模型 289.2 ms；B2.global：sq1,87：面 10000 → 10000；STRETCH×1

### C 整份的操作（各一次，模型同 B，local）

| 模型 | N | 面 | clone ms | clone 之后多出来的堆 MB | toBrep ms | transformAll(平移 1 m) ms | transformAll 的事件 |
|---|---|---|---|---|---|---|---|
| A1 | 1000 | 1002 | 7.070 | 3.32 | 1.447 | 555.7 | STRETCH×1 |
| A1 | 10000 | 10002 | 63.8 | 32.37 | 16.0 | 20523 | STRETCH×1 |
| A1 | 100000 | 100002 | 714.4 | 330.13 | 216.5 | 超过 60 秒没量完（transformAll 的一次调用 62 s 还没回来，杀掉了） |  |
| A2 | 1000 | 1024 | 7.688 | 3.69 | 1.597 | 608.3 | STRETCH×1 |
| A2 | 10000 | 10000 | 65.7 | 35.09 | 16.6 | 29237 | STRETCH×1 |
| A2 | 100000 | 99856 | 711.2 | 349.37 | 246.1 | 超过 60 秒没量完（transformAll 的一次调用 62 s 还没回来，杀掉了） |  |

### N 涨 10 倍时时间涨几倍（由上面几张表算的：后一格 ÷ 前一格；括号里是面数实际涨了几倍）

| 项 | 1 千 → 1 万 | 1 万 → 10 万 |
|---|---|---|
| A1（整批建模） | ×12.9（面 ×9.98） | — |
| A2（整批建模） | ×32.8（面 ×9.77） | — |
| A3（整批建模） | ×39.4（面 ×9.77） | — |
| A1ref（整批建模） | ×9.6（面 ×9.98） | ×7.9（面 ×10.00） |
| A2ref（整批建模） | ×8.0（面 ×9.77） | ×8.3（面 ×9.99） |
| A1 上 B1 local（中位） | ×2.2（面 ×9.98） | ×5.5（面 ×10.00） |
| A1 上 B2 local（中位） | ×1.3（面 ×9.98） | ×3.5（面 ×10.00） |
| A1 上 B3 local（中位） | ×1.4（面 ×9.98） | ×3.7（面 ×10.00） |
| A1 上 B4 local（中位） | ×10.8（面 ×9.98） | ×12.3（面 ×10.00） |
| A1 上 B5 hitTest（中位） | ×9.3（面 ×9.98） | ×12.5（面 ×10.00） |
| A1 上 B1 global（中位） | ×23.8（面 ×9.98） | — |
| A1 上 B2 global（中位） | ×21.3（面 ×9.98） | — |
| A1 上 B3 global（中位） | ×22.1（面 ×9.98） | — |
| A1 上 B4 global（中位） | ×15.2（面 ×9.98） | — |
| A2 上 B1 local（中位） | ×3.3（面 ×9.77） | ×7.7（面 ×9.99） |
| A2 上 B2 local（中位） | ×2.1（面 ×9.77） | ×7.9（面 ×9.99） |
| A2 上 B3 local（中位） | ×2.7（面 ×9.77） | ×5.5（面 ×9.99） |
| A2 上 B4 local（中位） | ×12.3（面 ×9.77） | ×18.6（面 ×9.99） |
| A2 上 B5 hitTest（中位） | ×7.0（面 ×9.77） | ×15.1（面 ×9.99） |
| A2 上 B1 global（中位） | — | — |
| A2 上 B2 global（中位） | ×70.3（面 ×9.77） | — |
| A2 上 B3 global（中位） | — | — |
| A2 上 B4 global（中位） | — | — |
| A1 上 clone | ×9.0（面 ×9.98） | ×11.2（面 ×10.00） |
| A1 上 toBrep | ×11.1（面 ×9.98） | ×13.5（面 ×10.00） |
| A1 上 transformAll | ×36.9（面 ×9.98） | — |
| A2 上 clone | ×8.5（面 ×9.77） | ×10.8（面 ×9.99） |
| A2 上 toBrep | ×10.4（面 ×9.77） | ×14.8（面 ×9.99） |
| A2 上 transformAll | ×48.1（面 ×9.77） | — |

grid 1 万的 global 那几项只做完了 14–15 次（累计到 60 秒停了），倍数用的是做完那几次的中位：

- A2 上 B1 global：1 千 → 1 万 ×68.7（面 ×9.77；1 万做完 15 次）
- A2 上 B3 global：1 千 → 1 万 ×59.4（面 ×9.77；1 万做完 14 次）
- A2 上 B4 global：1 千 → 1 万 ×12.7（面 ×9.77；1 万做完 15 次）

### D 内存的去向（A2 方格平面，N = 10000，经 absorb 建，10000 张面）

absorb 12115 ms；Δheap 37.15 MB，Δexternal 0.33 MB；两份 heap snapshot 相减的 self size 合计 37.46 MB；建之后那一份 snapshot 文件 44.34 MB。

① 两份 heap snapshot（建之前、建之后）按构造函数名 / 种类相减，前 30 行：

| 构造函数名 / 种类 | 多出的个数 | 多出的 self size MB | 占合计 |
|---|---|---|---|
| (array) (object elements) | 80609 | 12.21 | 32.6% |
| (array)  | 20808 | 9.83 | 26.2% |
| Object | 140825 | 6.37 | 17.0% |
| (heap number) | 205850 | 3.14 | 8.4% |
| Array | 90606 | 2.77 | 7.4% |
| (object shape) system / WeakArrayList | 6 | 0.81 | 2.2% |
| Set | 20805 | 0.63 | 1.7% |
| (string) | 10483 | 0.48 | 1.3% |
| IdSet | 10202 | 0.47 | 1.2% |
| (code) | 1374 | 0.39 | 1.0% |
| (native) system / JSArrayBufferData | 1 | 0.25 | 0.7% |
| (hidden) system / WeakArrayList | 90 | 0.06 | 0.2% |
| (closure) | 188 | 0.01 | 0.0% |
| (object shape) system / Map | 137 | 0.01 | 0.0% |
| (object shape) system / DescriptorArray | 33 | 0.01 | 0.0% |
| (hidden) system / FunctionTemplateInfo | 68 | 0.01 | 0.0% |
| (hidden) system / ProtectedFixedArray | 45 | 0.00 | 0.0% |
| (hidden) system / ArrayList | 5 | 0.00 | 0.0% |
| system / Context | 4 | 0.00 | 0.0% |
| (hidden) system / PropertyArray | 13 | 0.00 | 0.0% |
| (hidden) system / ObjectTemplateInfo | 13 | 0.00 | 0.0% |
| (hidden) system / FunctionTemplateRareData | 9 | 0.00 | 0.0% |
| (hidden) system / SharedFunctionInfoWrapper | 45 | 0.00 | 0.0% |
| (hidden) system / AccessorPair | 28 | 0.00 | 0.0% |
| (object shape) system / PrototypeInfo | 11 | 0.00 | 0.0% |
| Socket | 1 | 0.00 | 0.0% |
| (hidden) system / WeakCell | 7 | 0.00 | 0.0% |
| (native) Node / PipeWrap | 1 | 0.00 | 0.0% |
| Channel | 7 | 0.00 | 0.0% |
| WeakReference | 7 | 0.00 | 0.0% |

② 支配树（heap snapshot 里从 GC 根出发、弱边不算；Cooper–Harvey–Kennedy 迭代 5 轮，740553 个节点）：每个字段的 retained size = 去掉它 GC 能收走的；「自己的」= 支配树上最近的被点名的祖先是它的那些节点（嵌套的字段不重复算）。Kernel 整个 retained 34.33 MB（Δheap 37.15 MB，差的是内核以外的：编译出来的代码等）。

| 字段 | retained MB | 自己的 MB | 每张面 字节（自己的） | 自己的节点数 | 自己的里面最大的几种（构造函数名 / 种类：个数，KB） |
|---|---|---|---|---|---|
| Kernel（别的） | 34.33 | 0.01 | 1 | 32 | (hidden) system / WeakArrayList：4，4；(object shape) system / Map：19，1；(object shape) system / DescriptorArray：3，1；Kernel：1，0；(closure)：3，0 |
| _graph（别的） | 23.41 | 0.01 | 1 | 23 | (hidden) system / WeakArrayList：9，4；(object shape) system / Map：10，1；(object shape) system / DescriptorArray：1，0；PlanarGraph：1，0；system / Context：1，0 |
| _graph.vertsById（点） | 3.43 | 3.43 | 359 | 71422 | (array) (object elements)：10202，1595；Object：10201，638；(heap number)：30603，478；IdSet：10201，478；Array：10202，319 |
| _graph.edgesById（边） | 4.80 | 4.80 | 504 | 60615 | (array) (object elements)：20201，3181；Object：20200，1105；Array：20201，631；(code)：9，3；IdMap：1，0 |
| _graph.vertByKey（坐标字符串 → 点号） | 0.83 | 0.83 | 87 | 10203 | (array) ：1，448；(string)：10201，397；Map：1，0 |
| _graph.levels（边的空间索引：格 → 边） | 9.15 | 9.15 | 960 | 41623 | (array) ：20807，8722；Set：20805，650；(hidden) system / WeakArrayList：3，1；(object shape) system / Map：3，0；(object shape) system / DescriptorArray：1，0 |
| _graph.edgeCells（边的空间索引：边 → 格） | 5.19 | 5.19 | 544 | 60602 | (array) (object elements)：20200，2998；(array) ：1，896；Object：20200，789；Array：20200，631；Map：1，0 |
| store（别的） | 10.17 | 0.00 | 0 | 13 | (hidden) system / WeakArrayList：5，0；(object shape) system / Map：5，0；(object shape) system / DescriptorArray：1，0；FaceStore：1，0；Array：1，0 |
| store.byId（面） | 10.09 | 10.09 | 1058 | 210619 | (array) (object elements)：30001，4534；Object：80201，3602；Array：40001，1250；(heap number)：60402，944；(code)：9，1 |
| store.byPlane（平面 → 面） | 0.08 | 0.08 | 8 | 6 | (array) (object elements)：2，78；Array：2，0；IdMap：1，0；IdSet：1，0 |
| planes（平面登记处） | 0.00 | 0.00 | 0 | 53 | (hidden) system / WeakArrayList：10，2；(object shape) system / Map：11，1；(object shape) system / DescriptorArray：3，0；Object：6，0；(array) ：2，0 |
| columns | 0.00 | 0.00 | 0 | 9 | (object shape) system / Map：3，0；(hidden) system / WeakArrayList：2，0；(array) ：1，0；BrepColumns：1，0；(object shape) system / DescriptorArray：1，0 |
| curveReg | 0.00 | 0.00 | 0 | 11 | (object shape) system / Map：3，0；(hidden) system / WeakArrayList：2，0；CurveRegistry：1，0；IdMap：2，0；(object shape) system / DescriptorArray：1，0 |
| changes（改动日志） | 0.25 | 0.25 | 26 | 20 | (native) system / JSArrayBufferData：1，256；(hidden) system / WeakArrayList：5，1；(object shape) system / Map：7，0；(object shape) system / DescriptorArray：2，0；LogData：1，0 |
| eventLog（面事件日志） | 0.50 | 0.50 | 52 | 10002 | Object：10000，391；(array) (object elements)：1，117；Array：1，0 |
| 合计（自己的） | | 34.33 | 3600 | | |

③ 字段上数出来的个数：

```json
{
 "vertices": {
  "live": 10201,
  "capacity": 10202,
  "starEntries": 40400
 },
 "edges": {
  "live": 20200,
  "capacity": 20201,
  "faceLinks": 40000
 },
 "vertByKey": {
  "size": 10201,
  "sampleKey": "1000000,0,0"
 },
 "spatialIndex": {
  "levels": [
   {
    "level": 0,
    "size": 1,
    "cells": 20804,
    "edges": 20200
   }
  ],
  "cells": 20804,
  "cellEntries": 242400,
  "levelEdges": 20200,
  "edgeCells": 20200,
  "edgeCellKeys": 242400
 },
 "faces": {
  "live": 10000,
  "capacity": 10001,
  "ringEdges": 40000,
  "ringPts": 40000,
  "holes": 0,
  "byPlane": 1,
  "byPlaneEntries": 10000,
  "nextId": 10001
 },
 "planes": {
  "recs": 1,
  "buckets": 1,
  "pending": 0
 },
 "columns": {
  "cols": 0
 },
 "curves": {
  "curves": 0,
  "ofEdge": 0
 },
 "changeLog": {
  "seq": 40401,
  "entriesKept": 40401,
  "bufLength": 65536,
  "bufBytes": 262144,
  "ancestors": 0
 },
 "eventLog": {
  "length": 10000,
  "kinds": "BIRTH×10000"
 },
 "removedPending": {
  "edges": 0,
  "faces": 0
 }
}
```

④ 每种记录的样子（第一条的键）：

```json
{
 "vertex": {
  "keys": [
   "id",
   "x",
   "y",
   "z",
   "edges"
  ],
  "edgesType": "IdSet",
  "edgesKeys": [
   "a",
   "onTouch"
  ]
 },
 "edge": {
  "keys": [
   "id",
   "a",
   "b",
   "faceLinks"
  ],
  "faceLinks": [
   1
  ]
 },
 "face": {
  "keys": [
   "id",
   "planeId",
   "outer",
   "holes",
   "bbox"
  ],
  "outerKeys": [
   "edges",
   "pts",
   "vids"
  ],
  "dirEdge": {
   "edge": 1,
   "forward": true
  },
  "pt2": {
   "x": 0,
   "y": 0
  },
  "vidsLen": 4,
  "bbox": {
   "x0": 0,
   "y0": -1,
   "x1": 1,
   "y1": 0
  }
 },
 "planeRec": {
  "id": 1,
  "plane": {
   "n": {
    "x": 0,
    "y": 0,
    "z": 1
   },
   "d": 0
  },
  "basis": {
   "u": {
    "x": 0,
    "y": 1,
    "z": 0
   },
   "v": {
    "x": -1,
    "y": 0,
    "z": 0
   }
  }
 }
}
```


## 量的过程中看到的事

**抛了的**：没有。全部调用都没抛异常，子进程没有崩、没有撞上 8 GB 的堆上限；B 的每一格里也没有「找不到要挪的点 / 要推的面」这类跳过。

**超过 60 秒没量完的**：

- A1、A2、A3 在 N = 10 万：一次 absorb / addEdges 在 62 s 时还没回来，杀掉了。
- B 的 global 在 A1 的 N = 10 万：B1、B2、B3 的第一次调用各自在 62 s 时还没回来；B4 擦的是 B1 加的边，跟着没量。
- B 的 global 在 A2 的 N = 1 万：B1 做完 15 次、B3 做完 14 次之后被杀（每次约 4 s），B2 做完 15 次累计过了 60 s 停下，B4 做完 15 次随 B1 停；所以 A2 的 N = 10 万 global 整个没跑。
- C 的 transformAll 在 N = 10 万（A1、A2 都是）：一次调用在 62 s 时还没回来。

**N 涨 10 倍、时间涨远超 10 倍的**（上面倍数表里的）：

- 整批建模 1 千 → 1 万：A2 ×32.8、A3 ×39.4、A1 ×12.9。同一个模型走 fromBrep 是 ×8.0–×9.6、1 万 → 10 万 ×7.9–×8.3。
  - 分段里涨得最多的：A2 的 settle.touched 98.9 → 7102 ms（×72）、settle.claims 35.6 → 2347 ms（×66）；A3 的 settle.touched 95.4 → 8756 ms（×92）；A1 的 settle.claims 20.9 → 798 ms（×38）、settle.touched 28.8 → 578 ms（×20）。A2 的 1 万那一次 settle.touched 占了 11031 ms 里的 7102 ms，A3 占了 10066 ms 里的 8756 ms。
- B 的 global 1 千 → 1 万：A1 上 B1、B2、B3 ×21–×24、B4 ×15；A2 上 B1 ×69、B2 ×70、B3 ×59（用做完的那十四五次的中位）、B4 ×13。
- C 的 transformAll 1 千 → 1 万：A1 ×36.9（556 ms → 20.5 s）、A2 ×48.1（608 ms → 29.2 s）。
- 1 万 → 10 万略超 10 倍的：A2 上 B4 local ×18.6（114 ms → 2126 ms）、B5 hitTest ×15.1；A1 上 B4 local ×12.3（17.3 ms → 213 ms）、B5 ×12.5；toBrep ×13.5 / ×14.8；clone ×11.2 / ×10.8。
- local 的 B1、B2、B3 每涨 10 倍 ×1.3–×7.9（A1 上 10 万时 15.8–22.4 ms，A2 上 10 万时 45.6–58.0 ms）。

**内存**（A 表、D）：

- 整批建模之后每张面 3.6–4.3 KB（absorb / addEdges 建的 3.6–4.3 KB，fromBrep 装的 3.6–3.9 KB）；N = 10 万 fromBrep 装出来 Δheap 344–357 MB。clone 一份多出来的堆和原件差不多（10 万时 330–349 MB）。Δexternal 都在 0.33 MB 以内。
- D（A2，1 万张面，经 absorb）：Kernel 整个 retained 34.33 MB。边的空间索引（`_graph.levels` 9.15 MB + `_graph.edgeCells` 5.19 MB）合计 14.34 MB，比面（`store.byId` 10.09 MB）、边（`edgesById` 4.80 MB）、点（`vertsById` 3.43 MB）都多；索引里 20200 条边每条登记在 12 个格里（242400 条，20804 个格，一格一个 `Set`）。`vertByKey`（10201 个形如 `"1000000,0,0"` 的字符串键）0.83 MB；面事件日志 10000 条 BIRTH 0.50 MB；改动日志 0.25 MB（一张 65536 格的 Int32Array，记着 40401 条）。columns、curveReg、planes 各不到 0.01 MB。
- D 起先用的是「逐个字段拿掉、gc 两次、看 heapUsed 少了多少」：同一个 `vertByKey` 这样量出 0.01 MB，支配树给 0.83 MB；单独写的小脚本里，一个还被局部变量拿着、不该被收的 Map 量出「少了 4 MB」（gc 之后 heapUsed 的差带着别的垃圾）。所以 D 的分解用 heap snapshot 的支配树，不用这个办法。

**模型和位置的细节**：

- B 的第一次操作的事件（B 表下面的列表）：A1 上 B1 = DIVIDE×1，B4 = MERGE×1，B2（顶面的一个角往上 1 cm）= 顶面 DIVIDE×1（折成两张）加 STRETCH×1，B3（推顶面）= 面数不变、STRETCH×1。A2 上 B2（平面内挪一个点）= STRETCH×1、面数不变；B3 = BIRTH×4 加 STRETCH×1；N = 1 千时 B3 的第一个位置 sq1,0 挨着整张平面的边上，事件是 BIRTH×5。
- B、C 的模型走 fromBrep 装（10 万时 2.0–2.5 s）。为了看建法会不会让数差很多，在 absorb 建出来的 1 万模型上另跑了一遍 B 的 local（只打在对话里，没进 results.json）：

  | 操作（local，中位 ms） | A1 1 万 fromBrep 装 | A1 1 万 absorb 建 | A2 1 万 fromBrep 装 | A2 1 万 absorb 建 |
  |---|---|---|---|---|
  | B1 | 2.885 | 3.459 | 6.182 | 4.528 |
  | B2 | 6.440 | 6.996 | 5.780 | 6.213 |
  | B3 | 5.760 | 6.706 | 10.6 | 9.528 |
  | B4 | 17.3 | 21.5 | 114.3 | 108.0 |
  | B5 hitTest | 3.640 | 6.199 | 4.984 | 5.225 |

- A3 在 1 万切出来的点、边、面和 A2 一样（10201 / 20200 / 10000），改动日志的号 60399（A2 是 40401）。
- `regions.planes`、`regions.edges` 两格是 `perf.last` 里记的个数，不是 ms（分段表的表头写着）。
