// debug-lines.ts —— 黑匣子的纯文本行（零 DOM / 零包依赖 / 零 import，可 node 直测）：开机 URL 一行、写入的总闸 noCoords。
// created 2026-09-20 by Claude Fable 5.1（配 debug-log.ts；拆开是为了测试不必拖进 @internal/gallery）
// edited 2026-12-02 by Claude Fable 5.2（上岸表第 130 件）：老编辑器记账的一行（traceLine）搬去 src/app/editor-trace-line.ts、留给老程序；
//   这个文件不再 import 老编辑器，算新程序的文件。

/** 开机 URL 一行（canary 探针页「原始 fragment 抓取」的同义物）：路径 + query 键 + hash 键。
 *  OAuth 回程的 error / error_description / error_uri **原文照抄**（这就是「授权没反应」要看的那句），
 *  code / state / client_info 等只记长度——一次性授权码不落黑匣子。必须在 initAuth 之前取：MSAL 处理完会把 hash 抹掉。 */
export function bootUrlLine(loc: { pathname: string; search: string; hash: string }): string {
  const summarize = (raw: string): string => {
    const q = raw.replace(/^[?#]/, "");
    if (!q) return "-";
    const parts: string[] = [];
    for (const [k, v] of new URLSearchParams(q)) {
      if (k === "error" || k === "error_description" || k === "error_uri") parts.push(`${k}=${v.slice(0, 300)}`);
      else parts.push(`${k}(${v.length})`);
    }
    return parts.length ? parts.join(" ") : "-";
  };
  return `url path=${loc.pathname} query=[${summarize(loc.search)}] hash=[${summarize(loc.hash)}]`;
}

// 黑匣子落 localStorage，解开的加密模型也在这条路上：**模型的坐标不许进来**（家族规则书 §1 第 5 条；工单 C2 ②，2026-11-03 Claude Opus 5.5）。
//   出错文案、面包屑都过一遍；老编辑器的 op 行（src/app/editor-trace-line.ts）也过它。
const COORD3 = /-?\d+(?:\.\d+)?(?:e-?\d+)?\s*,\s*-?\d+(?:\.\d+)?(?:e-?\d+)?\s*,\s*-?\d+(?:\.\d+)?(?:e-?\d+)?/gi;
const COORD_JSON = /"[xyz]"\s*:\s*-?[\d.]+(?:e-?\d+)?/gi;
/** 黑匣子写入的总闸（debug-log.ts 的 record / note 都过它：错误文案里内核爱带坐标，比如 `face [(x,y,z) …]`）。 */
export const noCoords = (s: string): string => s.replace(COORD3, "…").replace(COORD_JSON, "…");
