// src/document-model/undo/show.ts —— 报错里显示一个值：只显示类型和开头一小段，不往里走（大刀第五刀之二第 6 节）。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第五刀之二）。
// 这个库不进出存储，所以里面一处都不许把值转成 JSON 字符串（守卫在 test/undo.test.ts）；要显示就用这个。
// 本文件不 import 任何东西。

/** 字符串带引号、超过 40 个字截断加省略号；数、布尔、null、undefined 照写；清单 = array(几项)；字典 = object(几个键)；别的 = 它的类型名。 */
export function show(v: unknown): string {
  if (typeof v === "string") return v.length > 40 ? `"${v.slice(0, 40)}…"` : `"${v}"`;
  if (v === null) return "null";
  if (v === undefined || typeof v === "number" || typeof v === "boolean") return String(v);
  if (typeof v !== "object") return typeof v;
  if (Array.isArray(v)) return `array(${v.length})`;
  const p = Object.getPrototypeOf(v);
  if (p === Object.prototype || p === null) return `object(${Object.keys(v).length})`;
  return Object.prototype.toString.call(v).slice(8, -1);
}
