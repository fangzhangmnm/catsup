# impostor / 远景 / 草：考古出来的 user 偏好（2026-12-18）

> as-of v0.23.x / 2026-12-18 · Claude Opus 5.5 写。起因：家族根会话里聊 octahedral impostor 和 GTA6 的「按行裁窄」，user：「看一下catsup里面我的偏好……大概能想象到我偏好的技术路线 好好考古一下」。
> 下面「原话」一栏都有出处；「推出来的路线」是 AI 的推论，user 没拍，不是规矩。

## 一、原话和出处

- **伸缩 = 只取需要的东西**：「可串流可伸缩的数据驱动世界模型。可伸缩的意思是说，你只取你需要的东西」「我想做的是谷歌地图」（11-19，记忆 `feedback_catsup_star_citizen_is_committed_never_say_not_now_20261119`）。
- **月亮永远在**：「对于vr，或者lod，比如你回忆一下gta vcs的superlod。可能我们有不同的culling 视锥。不然的话我们永远看不到月亮了」（`20261029-tron-epoch-ledger.md` T19）；高中那一级 = 分带视锥 + superlod + 自动 LOD 生成 + render tree（同页第 3 节）。
- **离线算的结果不进内容，可以缓存**：T19 ⑥「离线算结果视图侧不进内容：对，但可以 IDB 缓存、专门一个 quota……能低精度就不要高精度」（表里是 Opus 的转述，原话没逐字核）。
- **自动 LOD、合批、切片归渲染引擎，不进文档、用户看不见**（11-13，记忆 `catsup-split-regroup-first-class-no-hidden-data`，user 倾向）。
- **不同风格、平台不能强制转换；不同的 core 可混搭、不能 fallback**；「PSP 接得住」= 不胖（draw call 账、WC3 时代风格）（10-24，记忆 `feedback_fixed_pipeline_floor_unlit_baked_20261024`）。10-26 和 PBR、几何草和解（同一条记忆的文件头）。
- **预渲染 sprite 是一种渲染策略**：「像素画三渲二 预渲染 sprite 可以 你的总结很贴合我的理解」；例子 FF7 场景、博德之门、帝国时代、Factorio（12-15，`talks/20261215-material-render-epoch-environment-vs-rendering.md` 第 94–98 行）。
- **DOS 照 Doom 画**：「dos先按照标准doom画」（`20261214-screen-and-look-workorder.md` 第 3 件）。
- **草是语义的例子**：「你对一个草地一层层"删除信息"的时候肯定也是会变成一个绿色的mario 64平面的」「直接读erosion brush的sediment map，rock, nutrition之类的啊。然后关于什么土壤会长草这个知识是归material的」「引擎因为技术原因没法实现它，最后只能映射到草的长度之类的上面……下一代引擎可以读同样的东西做出更真实的画面」（12-13，`talks/20261213-paint-bucket-and-color-sources.md` 第十一、十三节）。
- **画和显示不一样 = 显著的 flag**（12-15，`CLAUDE.md` 第一节「线、面、高亮谁露谁不露」一条）。
- **屏的大小是唯一真相，窗口大小不进 3D**（12-16，`CLAUDE.md` 第一节）。
- **billboard 在三维里是另一样东西**：hierarchy 上的一种物体（`talks/20261030-world-things.md` 第 7 行）；「画了房子之后最想干的事情是在上面写到此一游」（T105）。远景替身要说 impostor，不说 billboard。
- **减少绘制调用「高中（优化阶段）再考虑」**（11-13，`20261027-brainstorms-by-epoch.md` 第 138 行）。

## 二、推出来的路线（AI 的推论，没拍）

1. impostor = 渲染引擎的派生数据，键 = 资产 + 画风 + 屏；不进文件，存本机缓存（有配额、能丢、能重烤）；加载时或后台烤。
2. 通过当前画风烤，不另做一套「低配画风」：换画风 = 重烤。像素类的屏照渲染像素定每格多大、最近邻取样、只取最近的一个视角（Doom 的八方向 sprite）；全量渲染照 octahedral 三视角混合加深度。
3. 视角数和每格分辨率由屏和切换距离算出来（物体在那一刻占几个渲染像素），DOS 的屏自然得到很小的 atlas。
4. 只在地上走的用半八面体；自由飞的（星际公民那一类）用完整八面体；最远的一带按 superlod 合成一丛一个 impostor，保证月亮在。
5. 按行裁窄（GTA6 那种）是引擎里省 fill rate 的手段，对 Quest、没有 prepass 的 deferred 值得做，不进文件。
6. 草不走 impostor：map（三次元的事实）→ material（什么土长什么草）→ 引擎按距离一层层删信息：近处几何、中间卡片、最远烘进地面的颜色。

## 三、仍未知

- user 没有直接谈过 impostor；第二节每一条都要 user 拍。
- impostor 要不要随导出交给别的引擎（导出时烤进包里）没谈过。
