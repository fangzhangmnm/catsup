#!/usr/bin/env bash
# 唯一版本号在 src/version.ts（esbuild inline 进 bundle）。用法: ./bump.sh v0.3.0-2026-09-06
set -e
NEW="${1:?usage: ./bump.sh vM.m.p-YYYY-MM-DD}"
cd "$(dirname "$0")"
# 出过门的名字（文件协议收尾工单第 3 刀）：先对着登记查，都过了把现在声明的名字追加进登记；有不过的 = 停在这里，不升号。
node scripts/names-out-the-door.mts
# API 的号（部件引擎工单第 2 刀）：和上一次升号时的命令清单比，对外的样子变了而模块的号没照规矩升 = 停在这里，不升号。
node scripts/api-out-the-door.mts
sed -i "s/APP_VERSION = \"[^\"]*\"/APP_VERSION = \"$NEW\"/" src/version.ts
echo "bumped to $NEW:"; grep -H "APP_VERSION" src/version.ts
