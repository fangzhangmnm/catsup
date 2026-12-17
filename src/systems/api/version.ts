// src/systems/api/version.ts —— API 总的号。
// created 2026-12-05 by Claude Fable 5.2（部件引擎工单第 2 刀）。user 2026-12-04：「我建议是 API 也做大版本、小版本和补丁，然后 API 里面的每个大模块也做」；
//   2026-12-05：「号从1.0.0开始可以」（从第 1 刀改完名字的那一刻算；之前的名字不算出过门）。
// 总的号只管骨架：怎么叫命令、名字的规矩、有哪几个模块。一个模块在 API 里换位置、换前缀、整个拿掉 = 升 major；多一个模块 = 升 minor。
// 每个模块自己的号写在它自己的登记里（ApiModule.version）。三个数的意思和文件协议的一样（src/backward-compatibility/version.ts）。
// 号只在升 app 的版本号的时候对一次（scripts/api-out-the-door.mts，bump.sh 叫）；版本的比较只在 src/backward-compatibility/ 里。
import { version } from "../../backward-compatibility/index.ts";

// 1.1.0（2026-12-05，部件引擎工单第 5 刀）：多了一个模块 selection（selection-broadcasting 的四条指令）。
// 1.2.0（2026-12-07，修改器工单第 2 刀）：多了一个模块 modifier（修改器系统的三条命令）。
// 1.3.0（2026-12-09，上岸表第 168 件）：多了一类条目——在文档外面的（./outside-document.ts），和它的第一个模块 doc（文档的生命周期）。
// 1.4.0（2026-12-09，绘制工单第 5 刀）：多了一个模块 uv（UV 系统的两条命令）。
// 1.5.0（2026-12-10，绘制工单第 11 刀）：多了一个模块 paint（绘制系统的两条命令）。
// 2.0.0（2026-12-11，改名施工；user 12-11 批）：九个模块都升了 major（命令名和参数照用语规范改名）。
// 2.1.0（2026-12-13，绘制工单第 26 刀）：多了一个模块 auto_uv（auto uv 的两条命令）。
// 2.2.0（2026-12-16，绘制返工工单第 6 刀；user 批）：开一步交回票（ApiGesture），往里加命令、退回、落定、取消的口从登记处搬到票上。
//   叫法变了，照上面的规矩是 major；改名的那一轮 major 还没收口（api/open-major-round.txt），这一轮里不另升。
// 2.3.0（2026-12-17，资源页的孤儿和清理；user 批）：多了一个模块 asset（asset 系统的一条命令）。
export const API_VERSION = version(2, 3, 0);
