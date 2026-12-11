#!/usr/bin/env python3
# terminology.gen.py —— 读 terminology.tsv，画 terminology.svg。svg 是生成物，不手改；改表改 tsv 再跑一遍。
# created 2026-12-10 by Claude Fable 5.2。用法：python3 terminology.gen.py
import csv, html, os

HERE = os.path.dirname(os.path.abspath(__file__))
rows = list(csv.DictReader(open(os.path.join(HERE, "terminology.tsv"), encoding="utf-8"), delimiter="\t", quoting=csv.QUOTE_NONE))

# 一栏：tsv 里的键、表头、宽（px）
COLS = [("id", "号", 44), ("name", "现在的名字", 230), ("what", "它是什么", 250), ("graphics", "图形学", 170), ("gamedev", "gamedev", 140),
        ("blender", "Blender 和别的软件", 200), ("verdict", "建议", 64), ("proposal", "改成", 170), ("why", "理由", 330), ("user", "user 定", 110)]
FONT, LINE, PAD = 12, 16, 6
# 三档（user 12-10）：user 定的（绿）、tentative（黄，user 先这么定 / 等别的决定）、AI 建议（没定：建议改 橙、拿不准 紫、保留 白）
TINT = {"user定": "#cdeccd", "tentative": "#fff3b0", "建议改": "#fde7c8", "拿不准": "#e6e6f5", "保留": "#ffffff"}

def width_of(ch):   # 一个字大概多宽
    return FONT if ord(ch) > 0x2E7F else FONT * 0.56

def wrap(text, w):
    out, cur, used = [], "", 0.0
    for ch in text:
        cw = width_of(ch)
        if used + cw > w - 2 * PAD and cur:
            out.append(cur); cur, used = "", 0.0
        cur += ch; used += cw
    if cur or not out: out.append(cur)
    return out

W = sum(c[2] for c in COLS) + 20
parts, y = [], 16
def text(x, yy, s, weight="normal", size=FONT, fill="#1a1a1a"):
    parts.append(f'<text x="{x:.0f}" y="{yy:.0f}" font-size="{size}" font-weight="{weight}" fill="{fill}">{html.escape(s)}</text>')

text(10, y + 18, "三维：出过门的名字和口头说法，对照图形学、gamedev、Blender 的叫法", "bold", 20); y += 34
count = {}
for r in rows: count[r["verdict"]] = count.get(r["verdict"], 0) + 1
text(10, y + 12, f"一共 {len(rows)} 条：" + "，".join(f"{k} {count.get(k, 0)}" for k in TINT) + "。先后照专业的叫法取：图形学 > gamedev > Blender > 其他软件；user 定过的词在前。「user 定」一栏空着 = 还没定。", size=13); y += 22
x = 10
for k, v in TINT.items():
    parts.append(f'<rect x="{x}" y="{y}" width="14" height="14" fill="{v}" stroke="#888"/>'); text(x + 20, y + 12, {"user定": "user 定的", "tentative": "tentative", "建议改": "AI 建议改", "拿不准": "AI 拿不准", "保留": "AI 建议保留"}[k]); x += 120
y += 30

# 命名规范的指导意见（guidance.txt）
text(10, y + 14, "命名规范的指导意见", "bold", 15); y += 24
for line in open(os.path.join(HERE, "guidance.txt"), encoding="utf-8"):
    if line.startswith("#") or not line.strip(): continue
    tag, body = line.rstrip("\n").split("\t", 1)
    lines = wrap(body, W - 90)
    h = len(lines) * LINE + 2 * PAD - 2
    parts.append(f'<rect x="10" y="{y}" width="{W - 20}" height="{h}" fill="{"#cdeccd" if tag == "定" else "#e6e6f5"}" stroke="#bbb"/>')
    text(10 + PAD, y + PAD + 10, "user 定的" if tag == "定" else "建议，没定", "bold")
    for i, ln in enumerate(lines): text(80 + PAD, y + PAD + 10 + i * LINE, ln)
    y += h
y += 6

def header():
    global y
    x = 10
    parts.append(f'<rect x="10" y="{y}" width="{W - 20}" height="22" fill="#333"/>')
    for _, title, w in COLS:
        text(x + PAD, y + 16, title, "bold", fill="#fff"); x += w
    y += 22

section = None
for r in rows:
    if r["section"] != section:
        section = r["section"]; y += 14
        text(10, y + 14, section, "bold", 15); y += 22
        header()
    cells = [wrap(r[k] or "", w) for k, _, w in COLS]
    h = max(len(c) for c in cells) * LINE + 2 * PAD - 2
    parts.append(f'<rect x="10" y="{y}" width="{W - 20}" height="{h}" fill="{TINT.get(r["verdict"], "#fff")}" stroke="#bbb"/>')
    x = 10
    for (k, _, w), lines in zip(COLS, cells):
        for i, ln in enumerate(lines):
            text(x + PAD, y + PAD + 10 + i * LINE, ln, "bold" if k in ("name", "proposal") else "normal")
        x += w
        parts.append(f'<line x1="{x}" y1="{y}" x2="{x}" y2="{y + h}" stroke="#ddd"/>')
    y += h

H = y + 20
svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="system-ui, \'Noto Sans CJK SC\', \'PingFang SC\', sans-serif">'
       f'<rect width="{W}" height="{H}" fill="#fafafa"/>' + "".join(parts) + "</svg>\n")
open(os.path.join(HERE, "terminology.svg"), "w", encoding="utf-8").write(svg)
print(f"terminology.svg: {len(rows)} rows, {W}x{H}")
