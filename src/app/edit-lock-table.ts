// src/app/edit-lock-table.ts —— 修改锁的表：锁着的时候哪些地方照样能动（家族标准里的「看法」）。只此一处。
// created 2026-12-02 by Claude Fable 5.2（上岸表第 134 件）。家族标准 = 家族根 ai-docs/20261108-edit-lock-standard.md 第三½节。
// 三类东西：
//   · 作品内容（几何、部件、属性）：锁着不能动。没列进这张表的地方一律算内容。
//   · 看法：锁着能动，但锁着期间对文件一个字节都不写；导出一份副本跟着眼前的样子。= 这张表。
//   · 工作台（相机、现在在哪一层、手上的工具、配置）：不在工件里，不经过元婴写入的门，锁着照常动、同样不写进文件。
// 这张表的样子 = 元婴写入的门的放行清单（Document.setWriteLock 的 passes：按 asset 类型列出地方）。
//   总接线（src/app/boot.ts）装门的时候随门交给元婴；元婴照它拦写、拦落定、拦撤销重做（撤销重做跟着要翻的那一步走：那一步只动过表里的地方 = 能翻）。
// 上面两层不另写名单，照同一个意思办：
//   · 工具的底座：默认选择行为起的手势 = 只写选区 = 看法，放行；工具自己起的手势 = 改模型，起手之前就拒（文档的口的 refuseEdit）。
//   · 交互内核：点一下就做的命令不分类，跑了被元婴的门拒 = 什么都不变，提示行说锁着。
// 现在表里只有一类：选区（user 2026-12-01：「物体的眼睛，选择这些跟」「只读的时候可以动，只是没法存罢了」）。
//   物体的眼睛（部件的 display.hidden；H / Alt+H 藏起、显示）user 同一句定了锁着能动，这一版没进表，锁着时藏起、显示被拒：
//   命令 part.setProperty 写的是部件的整格 display（里面还住着部件在哪一层 layer，那是内容），部件还没有自己的值时写的是整格 override。
//   放行清单只能照写的地方放行，照现在的写法放行 = 连 layer 和别的属性一起放行。要进表 = 元婴先有一个只写 hidden 那一格的写法
//   （改命令 = 元婴的口，要 user 批）；有了之后在这里加一行 definitions 的 paths: ["parts", { by: "guid" }, "override", "display", "hidden"]。
// 纯数据。

/** 看法：锁着时照样能写的地方。 */
export const LOOK_PLACES = Object.freeze({
  // 点、边、面的选中，Active Selection
  definitions: Object.freeze({ columns: Object.freeze(["point.select", "edge.select", "face.select", "active.point", "active.edge", "active.face"]) }),
  // 部件的选区（选着谁、Active 是谁）
  editor_scenes: Object.freeze({ paths: Object.freeze([Object.freeze(["view_layer"])]) }),
});
