// src/systems/paint/stroke-feel.ts —— 一笔的手感：屏幕上的输入点一个一个进，paint.stroke 的笔尖出。给画笔工具用，不是命令。
// created 2026-12-12 by Claude Fable 5.2（绘制工单 ai-docs/20261209-paint-workorder.md 第 23 刀；提案 ai-docs/20261209-paint-kernel-architecture-proposal.md 第 2.4 节）。
// 里面是画画内核的平滑、间距、压感、起笔收笔的渐细（和画画软件同一套；经画的包装过手，这一家不 import 内核）。不碰浏览器，不认识相机、拾取、工具。
// 这一家知道的只有：一颗笔尖在 paint.stroke 里是哪 5 个数（球心 x、y、z，半径，浓度）；内核交的是直径。
//
// 和提案第 2.4 节不一样的地方：
//   · 进来的是屏幕上的点，不是空间里的落点：平滑在屏幕上做（画画内核定的：轨迹在屏幕上，笔尖在空间里）。屏幕上平滑好的中心线怎么落到表面上 = 叫的人给的 placer
//     （画笔工具知道相机和拾取：打射线、把线落密、落点跳到别处时断开）。
//   · 交出去的分两截（为了接进累加的手势，绘制工单第 23 刀）：keep = 上一次问之后新定型的笔尖，以后不再交、也不会变；tail = 还会变的那几颗（平滑还在改的尾巴），下一次重交。
//     画笔工具每一帧：keep 追加成留下的 paint.stroke，tail 追加成下一帧会退掉的 paint.stroke。抬笔（finish）之后再问一次：keep = 剩下的全部（含收笔渐细），tail 是空的。
//     每次交的 keep 接起来 = 抬笔之后整份笔尖的单子，逐位一样。
import { openKernelStrokeFeel, type KernelBrushPreset, type StrokeFeelPlacer, type StrokeFeelSample } from "../../paint-blob/painting.ts";
import { TIP_STRIDE } from "../../utilities/tip-coverage/index.ts";

export type { KernelBrushPreset, StrokeFeelPlacer, StrokeFeelSample };
export type { StrokeFeelPath } from "../../paint-blob/painting.ts";

export interface StrokeFeel {
  /** 又来一个输入点。 */
  add(sample: StrokeFeelSample): void;
  /** 这一次问到的两截（文件头）。都是 paint.stroke 的 tips 的样子（一颗 TIP_STRIDE 个数）。 */
  take(): { readonly keep: Float64Array; readonly tail: Float64Array };
  /** 抬笔。之后不再 add；再 take 一次拿剩下的。 */
  finish(): void;
}
/** 开一笔的手感。
 *  preset = 画画内核的一支笔的预设（null = 内核的缺省）；size = 这一笔在空间里的直径（米；落笔那一刻屏幕上的大小 × 落点那里一个屏幕像素在空间里多大，一笔之内不变）；
 *  placer = 屏幕上的中心线 → 空间里的一条路（定义自己的坐标，米；它的 unit = 一个 texel 在空间里多大）；first = 落笔的那个点。 */
export function openStrokeFeel(o: { readonly preset: KernelBrushPreset | null; readonly size: number; readonly placer: StrokeFeelPlacer; readonly first: StrokeFeelSample }): StrokeFeel {
  const feel = openKernelStrokeFeel(o);
  let kept = 0;
  /** 内核的一颗（x、y、z，直径，浓度）→ paint.stroke 的一颗（x、y、z，半径，浓度）。 */
  const tipsOf = (data: Float64Array, from: number, to: number): Float64Array => {
    const out = new Float64Array((to - from) * TIP_STRIDE);
    for (let i = from, o2 = 0; i < to; i++, o2 += TIP_STRIDE) { out[o2] = data[5 * i]; out[o2 + 1] = data[5 * i + 1]; out[o2 + 2] = data[5 * i + 2]; out[o2 + 3] = data[5 * i + 3] / 2; out[o2 + 4] = Math.min(1, data[5 * i + 4]); }
    return out;
  };
  return {
    add: (sample) => feel.add(sample),
    take() {
      const t = feel.tips(), frozen = Math.max(kept, t.frozen);   // 定型的只会变多
      const keep = tipsOf(t.data, kept, frozen), tail = tipsOf(t.data, frozen, t.count);
      kept = frozen;
      return { keep, tail };
    },
    finish: () => feel.finish(),
  };
}
