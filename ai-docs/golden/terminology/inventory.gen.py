#!/usr/bin/env python3
# inventory.gen.py —— 把程序里登记着的、出过门的名字抽成一份纯文本清单 inventory.txt（一行一个名字，排过序）。
# created 2026-12-10 by Claude Fable 5.2。用法：python3 inventory.gen.py
# 用处：下一次普查先跑它，再和 snapshots/ 里上一次冻的那一份 diff —— 多出来的行 = 还没进 terminology.tsv 的新名字。
# 来源两处（都是程序自己生成的登记，这个脚本不读源码）：
#   src/backward-compatibility/names-out-the-door.json   文件里的名字：客户、字段、租客、跟着 major 走的声明
#   api/commands.md                                       命令和参数
import json, os, re

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, "..", "..", ".."))
out = []

d = json.load(open(os.path.join(ROOT, "src/backward-compatibility/names-out-the-door.json"), encoding="utf-8"))
for who, c in d["clients"].items():
    out.append(f"file client {who}")
    out += [f"file field {who}.{f}" for f in c["fields"]]
    out += [f"file tenant {who}/{t}" for t in c["tenants"]]
for key, majors in d["by_major"].items():
    for major, items in majors.items():
        out += [f"file frozen [{key} @ major {major}] {i}" for i in items]

cur = None
for line in open(os.path.join(ROOT, "api/commands.md"), encoding="utf-8"):
    m = re.match(r"### (\S+)", line)
    if m:
        cur = m.group(1); out.append(f"command {cur}"); continue
    m = re.match(r"(\s+)- `([^`]+)`（(必有|可省)）", line)
    if m and cur:
        out.append(f"command arg {cur} {'  ' * (len(m.group(1)) // 2 - 1)}{m.group(2)}")

out = sorted(set(out))
open(os.path.join(HERE, "inventory.txt"), "w", encoding="utf-8").write("\n".join(out) + "\n")
print(f"inventory.txt: {len(out)} names")
