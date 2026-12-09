#!/usr/bin/env bash
# scripts/build.sh —— src/app/boot.ts（大刀第三十九刀起；之前是 src/app/main.ts）→ dist/catsup-<hash>.mjs；in-place 改 index.html 引新 hash。
# created by Claude Fable 5 2026-09-01（playground 版）；**0.3 app 壳纪元重写 2026-09-06 by Claude Fable 5.1**（家族 content-hash 形，抄 WebXiaoHeiWu）
# （bundle 名 catsup-；service-worker.js 的 install regex 必须跟它一致。）
# 用法：编辑 src/ → bash scripts/build.sh → git commit；上线走 scripts/push-dist.sh（→ catsup 公仓 /dev/）
set -euo pipefail
cd "$(dirname "$0")/.."

ENTRY="./src/app/boot.ts"   # 大刀第三十九刀：产品入口换成新的总接线；老的 src/app/main.ts、session.ts 不进编译
OUT_DIR="./dist"
ESBUILD_VER="0.24.0"
ESBUILD="./tools/esbuild/esbuild"

# 没 esbuild 自动 curl 一份（tools/ gitignored；tools/=构建工具，区别于运行时 vendor）
if [ ! -x "$ESBUILD" ]; then
  case "$(uname -s)-$(uname -m)" in
    Linux-x86_64)   plat="linux-x64" ;;
    Linux-aarch64)  plat="linux-arm64" ;;
    Darwin-arm64)   plat="darwin-arm64" ;;
    Darwin-x86_64)  plat="darwin-x64" ;;
    *) echo "[build] 未知平台 $(uname -s)-$(uname -m)，手动放 esbuild 进 $ESBUILD" >&2; exit 1 ;;
  esac
  echo "[build] 拉 esbuild $plat-$ESBUILD_VER..."
  mkdir -p tools/esbuild
  TMP=$(mktemp -d)
  curl -sL "https://registry.npmjs.org/@esbuild/${plat}/-/${plat}-${ESBUILD_VER}.tgz" | tar -xz -C "$TMP"
  mv "$TMP/package/bin/esbuild" "$ESBUILD"; chmod +x "$ESBUILD"; rm -rf "$TMP"
fi

# 0. 类型检查门（esbuild 只 strip 不检查；tsc 才是真护栏）
TSC="./node_modules/.bin/tsc"
if [ -x "$TSC" ]; then
  echo "[build] 类型检查 tsc --noEmit…"
  "$TSC" --noEmit -p tsconfig.json || { echo "[build] ✗ 类型检查失败，已挡下构建。" >&2; exit 1; }
  echo "[build] ✓ 类型通过"
else
  echo "[build] ⚠ 未装 tsc（node_modules 缺）——跳过类型检查。装一下：npm install" >&2
fi

# 0.5 experiments 隔离 lint（可丢区 write-only：src/、test/ 永不 import experiments/）
echo "[build] experiments 隔离 lint…"
EXP_HITS=$(grep -rnE "(from|import)[[:space:]]*\(?[[:space:]]*['\"][^'\"]*experiments/" src test --include='*.ts' --include='*.mjs' 2>/dev/null || true)
if [ -n "$EXP_HITS" ]; then echo "[build] ✗ src/test 不得 import experiments/：" >&2; echo "$EXP_HITS" >&2; exit 1; fi
echo "[build] ✓ experiments 隔离干净"

# 0.6 ghost-world lint（user 2026-09-03 立法：旧 snapshot 禁入对齐引擎——世界只准经 liveWorld()）
if grep -nE 'snapPoint\(this\.checkpoint|pickEntity\(this\.checkpoint|drawPlaneAt\(this\.checkpoint|rectFirstPlane\(this\.checkpoint|resolveRectPlane\(this\.checkpoint' src/editor/editor.ts; then
  echo "[build] ✗ 旧鬼进对齐引擎（上列行）——世界必须经 liveWorld()" >&2; exit 1
fi
echo "[build] ✓ 对齐引擎无旧鬼"

# 0.65 flatscreen 护栏 lint（user 2026-09-07 VR 真机轮：「从 lint 的层面把所有 flatscreen 的东西都护栏一下」）
#   工具/拾取/求解只认 PointerFrame + 它的角度尺视口（fvp）；canvas 尺寸（vp）只给相机 fit / 渲染 / resize。
#   血案：推拉自由拖把 canvas 尺寸喂给 800×800 虚拟屏的 (400,400) 光标，VR 里射线整个斜掉（桌面 vp≡fvp，golden 抓不到）。
echo "[build] flatscreen 护栏 lint…"
FLAT_FAIL=0
# 剥掉注释再查（// 与 /* */），注释里提 OrbitCamera/editor 是允许的
strip_comments() { perl -0pe 's#/\*.*?\*/##gs; s#//[^\n]*##g' "$@"; }
code_grep() { local pat="$1"; shift; local hit=0; for f in "$@"; do if strip_comments "$f" | grep -nE "$pat" | sed "s#^#$f:#"; then hit=1; fi; done; return $((1 - hit)); }
# ① editor.ts：frame().ray/angularPx/viewDir 的实参里不许出现 this.vp()；epsScale 只准吃 fvp()
if code_grep 'frame\(\)\.(ray|angularPx|viewDir)\([^;]*this\.vp\(\)' src/editor/editor.ts; then echo "[build] ✗ frame().* 配了 canvas 视口 vp()——指针帧的角度尺是 fvp()" >&2; FLAT_FAIL=1; fi
if code_grep 'epsScale\(this\.vp\(\)\)' src/editor/editor.ts; then echo "[build] ✗ epsScale 吃了 vp()——ε 的分母是指针帧视口 fvp()" >&2; FLAT_FAIL=1; fi
# ② editor.ts：指针数学不许直接找桌面相机（cam.ray/angularPx/viewDir/forward）——一律经 frame()
if code_grep 'this\.cam\.(ray|angularPx|viewDir|forward)\(' src/editor/editor.ts; then echo "[build] ✗ 指针数学直接用了 OrbitCamera——VR 会话中 frame() 才是指针帧" >&2; FLAT_FAIL=1; fi
# ③ 求解器/拾取/工具/指针帧：零 DOM、零屏幕、零 OrbitCamera（只准认 PointerFrame 接口）
if code_grep 'OrbitCamera|clientWidth|clientHeight|devicePixelRatio|getBoundingClientRect|\bwindow\.|\bdocument\.|clientX|clientY' src/editor/solver.ts src/editor/pick.ts src/editor/tools.ts src/editor/xr-pointer-frame.ts src/editor/pointer-frame.ts; then echo "[build] ✗ 求解器/拾取层出现屏幕/DOM/相机——只准认 PointerFrame" >&2; FLAT_FAIL=1; fi
# ④ player 深模块：零 DOM、零 three、零 editor（flat-input.ts 是键盘适配器，允许 window 监听）
if code_grep "\bwindow\.|\bdocument\.|from ['\"]three|/editor/" src/player/player.ts src/player/input.ts src/player/teleport.ts src/player/world-query.ts src/player/xr-input.ts; then echo "[build] ✗ player 深模块碰了 DOM/three/editor" >&2; FLAT_FAIL=1; fi
[ "$FLAT_FAIL" = 0 ] || { echo "[build] ✗ flatscreen 护栏未过，已挡下构建。" >&2; exit 1; }
echo "[build] ✓ flatscreen 护栏通过"

# 0.7 three 边界 lint：three 只准出现在 src/minccino/providers/three/（Tron 第一刀步 5 起；以前是 src/editor/render3.ts；相机/拾取/求解零 three）
THREE_HITS=$(grep -rlE "from ['\"](three|(\.\./)+vendor/three)" src --include='*.ts' | grep -v "^src/minccino/providers/three/" || true)
if [ -n "$THREE_HITS" ]; then echo "[build] ✗ three 越界（只准 src/minccino/providers/three/）：" >&2; echo "$THREE_HITS" >&2; exit 1; fi
echo "[build] ✓ three 只在 src/minccino/providers/three/"

# 0.8 图标 sprite 内联对账

# ---- 0.8 云同步单一接缝 lint（pwa-cloud-store skill §2；JRB 同款）：value-level @internal/store 只准在 src/app-store.ts，
#      @internal/encryption 只准在 src/encryption.ts；禁深 import 包内部（CSS 两个例外）。守卫测试 test/redline-guard.test.mjs 同时执法。
echo "[build] 云同步接缝 lint…"
VIOL=$(grep -rnE '^import\s+(?!type\s)' src --include='*.ts' -P 2>/dev/null | grep -E 'from "@internal/store"' | grep -v '^src/app-store.ts' | grep -v '^src/app/library-store.ts' || true)
[ -z "$VIOL" ] || { echo "[build] ✗ value-level @internal/store import outside src/app-store.ts:"; echo "$VIOL"; exit 1; }
VIOL=$(grep -rnE '^import\s+(?!type\s)' src --include='*.ts' -P 2>/dev/null | grep -E 'from "@internal/encryption"' | grep -v '^src/encryption.ts' || true)
[ -z "$VIOL" ] || { echo "[build] ✗ value-level @internal/encryption import outside src/encryption.ts:"; echo "$VIOL"; exit 1; }
VIOL=$(grep -rnE "from ['\"]@internal/(store|encryption|gallery|workbench-elements)/[^'\"]+['\"]" src test --include='*.ts' --include='*.mjs' | grep -vE "@internal/store/testing|gallery\.css|workbench-elements\.css" || true)
[ -z "$VIOL" ] || { echo "[build] ✗ deep import into @internal package guts:"; echo "$VIOL"; exit 1; }
echo "[build] ✓ 云同步接缝干净"

python3 scripts/inline-sprites.py --check || { echo "[build] ✗ 图标 sprite 未内联/已陈旧 — 跑: python3 scripts/inline-sprites.py" >&2; exit 1; }

mkdir -p "$OUT_DIR"
TMP_OUT="$OUT_DIR/catsup-tmp.mjs"

# 1. esbuild bundle（three 走 alias 指向 vendored 文件）
"$ESBUILD" "$ENTRY" --bundle --format=esm --target=es2020 --minify --keep-names --sourcemap=linked --tree-shaking=true \
  --alias:three=./src/vendor/three/three.module.js \
  --outfile="$TMP_OUT"

# 2. content hash → 文件名
HASH=$(sha256sum "$TMP_OUT" | awk '{print substr($1, 1, 12)}')
OUT="$OUT_DIR/catsup-$HASH.mjs"
mv "$TMP_OUT" "$OUT"
mv "$TMP_OUT.map" "$OUT.map"
sed -i "s|sourceMappingURL=$(basename "$TMP_OUT").map|sourceMappingURL=catsup-$HASH.mjs.map|" "$OUT"
find "$OUT_DIR" -maxdepth 1 -name 'catsup-*.mjs' -not -name "catsup-$HASH.mjs" -delete
find "$OUT_DIR" -maxdepth 1 -name 'catsup-*.mjs.map' -not -name "catsup-$HASH.mjs.map" -delete

# 3a. index.html 里有合并冲突的标记 = 不过。下面的 sed 会把冲突两边的引用行一起改掉、grep 照样过（2026-12-03：v0.19.237 的合并把标记提交了，
#     连着几版没发现，标记的文字显示在界面顶上）。
if grep -nE '^(<<<<<<<|=======|>>>>>>>)( |$)' index.html >&2; then echo "[build] ✗ index.html has merge conflict markers" >&2; exit 1; fi
# 3. index.html 指向新 hash
sed -i -E "s|src=\"\./dist/catsup-[a-z0-9-]+\.mjs\"|src=\"./dist/catsup-$HASH.mjs\"|" index.html
grep -q "catsup-$HASH.mjs" index.html || { echo "[build] ✗ index.html bundle reference not updated" >&2; exit 1; }
# 3b. 样式表带内容哈希查询串：文件名不变的 css 会被 Pages 让浏览器缓存 10 分钟 → 新 bundle 配旧 css（2026-10-25 iPad 上 gizmo 新 DOM + 旧样式 = 放大镜压在吸附锁下面、☰ 居中）。
#     SW 按 ignoreSearch 取缓存，查询串不影响离线回退。
for CSS in styles.css vendor/internal-css/gallery.css vendor/internal-css/workbench-elements.css; do
  CH=$(sha256sum "$CSS" | awk '{print substr($1, 1, 12)}')
  sed -i -E "s#href=\"\./${CSS//./\\.}(\?v=[a-z0-9]+)?\"#href=\"./$CSS?v=$CH\"#" index.html
  grep -q "href=\"./$CSS?v=$CH\"" index.html || { echo "[build] ✗ index.html stylesheet $CSS not versioned" >&2; exit 1; }
done

echo "[build] $OUT ($(stat -c%s "$OUT") bytes, hash=$HASH)"
echo "[build] 本地看：python3 -m http.server 8765 → http://localhost:8765/"
