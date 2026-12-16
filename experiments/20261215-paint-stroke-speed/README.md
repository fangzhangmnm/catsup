# 画一笔量速度、比画出来一不一样（绘制工单第 59、82、83 刀）

> created 2026-12-15 by Claude Opus 5.5。结论写在 `ai-docs/20261215-handoff-blob-edit-protocol.md` 第四节。只在 Node.js 里跑，不开浏览器。在仓的根或者 worktree 的根跑。

```bash
D=experiments/20261215-paint-stroke-speed
node $D/run.mts frame                  # 一帧多少毫秒，四种笔大小
node $D/run.mts hash > /tmp/new.txt    # 240 笔随机笔触（种子固定），每一笔之后图的哈希

# 时间花在哪
node --cpu-prof --cpu-prof-dir=/tmp/prof $D/run.mts frame && node $D/shares.mjs /tmp/prof/*.cpuprofile

# 和另一个提交比：把那个提交整份拷出来，根当第二个参数
mkdir /tmp/old && git archive <提交> | tar x -C /tmp/old && ln -s "$PWD/node_modules" /tmp/old/node_modules
node $D/run.mts frame /tmp/old
node $D/run.mts hash /tmp/old | cmp - /tmp/new.txt && echo 一样
```

- `frame`：1 米的方块细分四级再应用（1536 张 face），密度 255，圆笔、max。一帧一条 `paint.stroke`：留下的两颗笔尖加尾巴两颗，写 `unfinished`（绘制返工工单第 2 刀起；量更早的提交要用那个提交上的这份脚本）。前四帧当预热不算，后十帧取中位。**不含**显卡合成、显示、指针事件里找落点。
- `hash`：方块、方块加 mirror、细分两级、细分三级加 mirror，各 60 笔；max / over、像素笔、橡皮都有。一笔一步，不测续成一笔（那个归 `test/paint-23-stroke-gesture.test.ts`）。
- 同一台机器上两份轮着跑再比；别的会话在跑测试时数会飘。
- 用的是内核自带的软件显卡接口，所以这里不打合成和抬笔落层的数：那是软件在算，说明不了真的显卡。
