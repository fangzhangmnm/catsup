# experiments/20261218-yuanying-1-measure/profile-summary.py —— 把 node --cpu-prof 的采样按文件、按函数汇总（自己花的时间）。
# created 2026-12-18 by Claude Fable 5.2（元婴返工工单第 1 刀的读数：挤出、倒角里八成多的时间不在写的面上，追它花在哪）。
# 跑法：node --expose-gc --cpu-prof --cpu-prof-dir=<临时目录> experiments/20261218-yuanying-1-measure/run.ts 乙
#       python3 -I experiments/20261218-yuanying-1-measure/profile-summary.py <临时目录>/<那个 .cpuprofile>
import collections, json, os, sys
d = json.load(open(sys.argv[1]))
nodes = {n["id"]: n for n in d["nodes"]}
own = collections.Counter()
for s, t in zip(d["samples"], d["timeDeltas"]): own[s] += t
total = sum(own.values())
short = lambda u: u.split("/src/")[-1] if "/src/" in u else (os.path.basename(u) or "(native)")
by_file, by_fn = collections.Counter(), collections.Counter()
for i, t in own.items():
    cf = nodes[i]["callFrame"]
    by_file[short(cf["url"])] += t
    by_fn[(cf["functionName"] or "(anon)", short(cf["url"]), cf["lineNumber"] + 1)] += t
print("total", round(total / 1000), "ms")
for f, t in by_file.most_common(16): print(f"{100 * t / total:5.1f}%  {t / 1000:8.0f} ms  {f}")
print("---")
for (n, f, l), t in by_fn.most_common(30): print(f"{100 * t / total:5.1f}%  {t / 1000:7.0f} ms  {n}  {f}:{l}")
