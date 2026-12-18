// experiments/20261218-yuanying-9-audit/probe.ts —— 元婴返工工单第 9 刀（体检）的探针：三件怀疑各跑一下，打印发生了什么（结果和读法 = 工单第二十三节）。
// created 2026-12-18 by Claude Fable 5.2。跑法：node experiments/20261218-yuanying-9-audit/probe.ts
import { fileURLToPath } from "node:url";
const root = process.argv[2] ?? fileURLToPath(new URL("../..", import.meta.url)).replace(/\/$/, "");
const U = await import(root + "/src/document-model/undo/index.ts");
const mk = () => { const wp = new U.Workpiece(), a = new U.Arrays(wp, "a", { devChecks: true, indexTarget: (_t: string, of: string) => of });
  a.loadTable("p", 3, [{ spec: { name: "x", type: "generic_float", tuple_size: 1 }, data: [0, 1, 2] }]);
  a.loadTable("e", 2, [{ spec: { name: "p", type: "index", of: "p", tuple_size: 1 }, data: [0, 1] }]);
  return { wp, a }; };
const tryIt = (what: string, f: () => unknown) => { try { console.log(what, "→", JSON.stringify(f())); } catch (e) { console.log(what, "→ 抛：", String((e as Error).message).slice(0, 170)); } };

// ① 整列写把 0 写成 −0，关上，发布一帧
{ const { wp, a } = mk(); const s = wp.begin(); const o = a.open(s.pass);
  const d = o.table("p")!.column("x").writable() as Float64Array; d[0] = -0; o.close(true);
  tryIt("① 整列写 0 → −0 之后发布", () => { s.flush(); return "没抛"; });
  tryIt("① 之后落定", () => { s.commit(); return Object.is(a.table("p")!.column("x")[0], -0) ? "落定了，格里是 −0" : "落定了，格里是 0"; }); }
// ①b 逐格写同样的事
{ const { wp, a } = mk(); const s = wp.begin(); const o = a.open(s.pass);
  o.table("p")!.column("x").set(0, -0); o.close(true);
  tryIt("①b 逐格写 0 → −0 之后发布", () => { s.flush(); return "没抛"; });
  tryIt("①b 落定、撤销之后那一格", () => { s.commit(); const h = wp.history.undo(); return { 有记录: h !== null && h !== undefined, 是负零: Object.is(a.table("p")!.column("x")[0], -0) }; }); }
// ② 整列写一个行号列的当中，问通用的反查
{ const { wp, a } = mk(); const s = wp.begin(); const o = a.open(s.pass);
  const who = (row: number) => { const out: number[] = []; a.referrers("p", row, (_t: string, _c: string, r: number) => out.push(r)); return out; };
  who(0);   // 先建好反查
  const d = o.table("e")!.column("p").writable() as Int32Array; d[0] = 2;   // 第 0 条边改指第 2 个点
  tryIt("② 整列写当中，通用的反查问「谁指着第 0 个点」", () => who(0));
  tryIt("② 整列写当中，通用的反查问「谁指着第 2 个点」", () => who(2));
  tryIt("② 同一时刻把手上绑定的反查", () => o.table("e")!.column("p").referrers!.first(0));
  o.close(true); tryIt("② 关上之后通用的反查问第 0、第 2 个点", () => [who(0), who(2)]); s.cancel(); }
// ③ 整列写交出去的数组，这一段关了、这一步落定了之后再写
{ const { wp, a } = mk(); const s = wp.begin(); const o = a.open(s.pass);
  const d = o.table("p")!.column("x").writable() as Float64Array; d[1] = 10; o.close(true); s.commit();
  d[2] = 99;   // 一步之外，谁的账上都没有
  tryIt("③ 落定之后往留着的数组里写，表里读到", () => Array.from(a.table("p")!.column("x")));
  tryIt("③ 下一步开、发布（开发检查开着）", () => { const s2 = wp.begin(); try { s2.flush(); return "没抛"; } finally { try { s2.cancel(); } catch {} } });
  tryIt("③ 撤销上一步之后表里", () => { wp.history.undo(); return Array.from(a.table("p")!.column("x")); }); }
