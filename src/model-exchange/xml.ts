// src/model-exchange/xml.ts —— 顺着走一遍 XML：遇到一个标签开、一个标签关各叫一次。模型进出工单第 3 刀。created 2026-12-29 by Claude Code。
// 只给 3MF 用：不建树（一个模型几十万行 vertex），不管实体声明、不管标签之间的字。Node 里没有 DOMParser。
const ENTITY: Readonly<Record<string, string>> = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };
const plain = (s: string): string => (s.includes("&") ? s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (all, e: string) => (e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENTITY[e] ?? all)) : s);
const local = (s: string): string => s.slice(s.indexOf(":") + 1);

export interface XmlHandler {
  /** name、属性名都不带前缀。 */
  open(name: string, attributes: ReadonlyMap<string, string>): void;
  close(name: string): void;
}
export function walkXml(text: string, h: XmlHandler): void {
  const TAG = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<[?!][^>]*>|<(\/?)([^\s/>]+)((?:"[^"]*"|'[^']*'|[^>"'])*)>/g, ATTRIBUTE = /([^\s=/]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  for (let m = TAG.exec(text); m; m = TAG.exec(text)) {
    if (m[2] === undefined) continue;
    const name = local(m[2]);
    if (m[1]) { h.close(name); continue; }
    const attributes = new Map<string, string>();
    for (const a of m[3]!.matchAll(ATTRIBUTE)) attributes.set(local(a[1]!), plain(a[2] ?? a[3] ?? ""));
    h.open(name, attributes);
    if (m[3]!.endsWith("/")) h.close(name);
  }
}
