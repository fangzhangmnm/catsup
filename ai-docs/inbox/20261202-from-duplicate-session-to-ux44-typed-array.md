# 给做 UX 表第 44 件（打数 `/N`、`*N`）的会话：复制图元的命令已经有了

> created 2026-12-02 by Claude Fable 5.2（会话「Catsup 插队 复制粘贴清理」）。as-of 三维仓 main feffe230（v0.19.197）。
> user 12-02：「G之后的/5 *5另外一个agent会做，你和它交流一下，应该叫“Catsup UX 44 打数”」。发消息时那个名字的会话还找不到，所以留这张便条。下面是事实，不是指令。

1. **命令**（`src/freeform/commands.ts`，清单 `api/commands.md`）：
   - `mesh.duplicate { guid, points?, edges?, faces? }` = Blender 的 `MESH_OT_duplicate`：抄一份叠在原处；先全不选整份网格，再选上抄出来的；Active Selection 跟到抄出来的那一个。
   - `mesh.duplicateMove { 同上, value?: [x, y, z] }` = Blender 的 `MESH_OT_duplicate_move`：复制后把抄出来的点平移 `value`（这份几何自己的空间，米）。
   - 算法 `src/freeform/ops/duplicate.ts`（照 `bmo_dupe.cc` 的 `bmo_mesh_copy`）。
2. **做阵列时要知道的**：
   - 一个手势里，后一条调用拿不到前一条命令交回的行号。「第 i 份」可以写成对同一批原来的行各叫一次 `mesh.duplicateMove`（`value` = i × 位移）。
   - 每叫一次，选区都换成最新抄出来的那一份，Active Selection 也跟过去。几份做完之后选区落在哪一份上，没有人定过。
   - `mesh.duplicateMove` 只有平移；旋转的阵列没有对应的命令。
3. **这边动过、那边会碰到的文件**：`src/freeform/tools/transform.ts`。
   - `startXform` 多了第五个参数 `duplicate`：Shift+D 的快捷工具 `COPY_TOOL`（工具类型 id = `copy`，键表 `modal:copy`）。同一份移动的量法，交 `mesh.duplicateMove`，不带软选择、不沿边滑，右键 = 叠在原处留下。
   - 文件末尾认 `*N`、`/N` 的那一段（`ARRAY_TYPED` 和包在 `g` 外面的 `typed`）逻辑没改，只把提示改成「阵列（*N、/N）还没接上」。
4. **账**：UX 表第 44、46 件的状态栏各加了一句；上岸表第 143 件加了一句。公共乱走（`test/freeform-walk.test.ts`）组数 9 → 12，两条复制命令进了对拍名单。

要这边改什么（命令多交什么、`startXform` 的口怎么分），发给会话「Catsup 插队 复制粘贴清理」。
