// scripts/table-touch-measure.mts —— 大刀第二十三刀第 6 节加的一格（不进 npm test；数写进施工记录，代价是指导意见）。
// created 2026-11-25 by Claude Opus 5.5（Catsup小弟，大刀第二十三刀第 5 段）。只用 src/document-model/undo（工件 + 表），不经 document。
// 场景：一张 N 行的表（默认一百万行），一列 f64 宽 3（像位置）。一次拖动 = 一步；每帧：
//   touch（成批直接改的视图，声明全部行）→ 直接写每一行 → flush 发布这一帧；开着账的那一种 flush 之后 take 一次。
//   拖完落定这一步，再撤销、重做各一次（第二十五刀第 3 段改：原来是拖完取消；edited 2026-11-26 by Claude Opus 5.5）。
//   两种：没有账开着 / 开着一本要表的账（Arrays.openCursor）。这份代码里没有 openCursor（第二十三刀之前）= 只量没开账的那一种。
// 每帧分三段（墙上时间，performance.now）：touch、写、flush；开账的再加 take。前 WARM 帧热身不算。
// 用法：node scripts/table-touch-measure.mts [行数=1000000] [帧数=60]
import * as U from "../src/document-model/undo/index.ts";

const N = Number(process.argv[2] ?? 1_000_000), FRAMES = Number(process.argv[3] ?? 60), WARM = 5, W = 3;
type Stat = number[];
const fmt = (xs: Stat) => {
  const s = [...xs].sort((a, b) => a - b), avg = xs.reduce((a, b) => a + b, 0) / xs.length;
  return `平均 ${avg.toFixed(2)} / 中位 ${s[s.length >> 1].toFixed(2)} / 最慢 ${s[s.length - 1].toFixed(2)} ms`;
};

function run(withCursor: boolean): void {
  const wp = new U.Workpiece(), arr = new U.Arrays(wp, "arr");
  arr.loadTable("pos", N, [{ spec: { name: "p", type: "genericFloat", width: W }, data: new Float64Array(N * W) }]);
  const t = arr.table("pos")!, rows = new Int32Array(N);
  for (let i = 0; i < N; i++) rows[i] = i;
  const open = (arr as unknown as { openCursor?: () => { take(): unknown; close(): void } }).openCursor;
  const cur = withCursor ? open!.call(arr) : null;
  cur?.take();
  const st = { touch: [] as Stat, write: [] as Stat, flush: [] as Stat, take: [] as Stat, all: [] as Stat };
  const s = wp.begin();
  for (let f = 0; f < FRAMES + WARM; f++) {
    const t0 = performance.now();
    const v = t.touch(s.pass, "p", rows);
    const t1 = performance.now();
    const d = v.data, dx = 0.001 * (f + 1);
    for (let i = 0; i < N; i++) d[i * W] = dx;
    const t2 = performance.now();
    s.flush();
    const t3 = performance.now();
    const got = cur?.take();
    const t4 = performance.now();
    if (cur && got === null) throw new Error("table-touch-measure: the cursor saw nothing this frame");
    if (f < WARM) continue;
    st.touch.push(t1 - t0); st.write.push(t2 - t1); st.flush.push(t3 - t2); st.take.push(t4 - t3); st.all.push(t4 - t0);
  }
  // 第二十五刀第 3 段加的：拖完不取消、落定一次，再撤销、重做各一次（各量一次，墙上时间；这一步里每一行都写过）
  const c0 = performance.now(); s.commit(); const c1 = performance.now();
  wp.history.undo(); const c2 = performance.now(); wp.history.redo(); const c3 = performance.now();
  cur?.close();
  const endLine = `  拖完落定 ${(c1 - c0).toFixed(2)} ms；撤销 ${(c2 - c1).toFixed(2)} ms；重做 ${(c3 - c2).toFixed(2)} ms`;
  console.log(`${withCursor ? "开着一本要表的账" : "没有账开着"}：`);
  console.log(`  touch：${fmt(st.touch)}`);
  console.log(`  写：${fmt(st.write)}`);
  console.log(`  flush：${fmt(st.flush)}`);
  if (withCursor) console.log(`  take：${fmt(st.take)}`);
  console.log(`  一帧合计：${fmt(st.all)}`);
  console.log(endLine);
}

const hasCursor = typeof (U.Arrays.prototype as unknown as { openCursor?: unknown }).openCursor === "function";
console.log(`node ${process.version}；${N} 行 × 宽 ${W}；${FRAMES} 帧（前 ${WARM} 帧热身不算）${hasCursor ? "" : "；这份代码没有 openCursor，只量没开账的"}`);
run(false);
if (hasCursor) run(true);
