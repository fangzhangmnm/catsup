// test/undo-painting-kit.ts —— 画（src/paint-blob/painting.ts）给合同测试用的 subject（大刀第二刀第 5 节；不叫 .test.ts 的工具文件）。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第二刀）。
// 只经 src/document-model/undo/index.ts 和 src/paint-blob/painting.ts；写明的例外：node 里的 zip / XML 垫片（照 test/paint-save-kit.ts）。
// 写画的里面 = 产品走的那个口（inside.edit，就是 document.asset.edit_blob 转进来的；绘制返工工单第 30 刀起，之前用画的底座自己的 write）。
// 随机写 = 放一张空画、放一份原样字节、拿掉、放回同一个、加删图层、往一层里填一块颜色或者清一块（可选：填成原来一模一样的）、样子不对的改法（预期抛、画没变）、
//   绕过画的底座直接开内核的令牌（预期抛）。
// 照片 = 名字那一半（[名字, 编号]）+ 每张还活着的画：[编号, 每层（id、名字、整层像素的指纹）]。
// 影子：写成功之后，被写的那张画的那一份照内核现在的样子重拍（写本身对不对是内核的事；这里验的是历史）；别的画的影子不动。
import "../src/paint/kernel/test/kernel-shim.mjs";
import { installDomParserShim } from "../src/paint/kernel/test/xml-shim.mjs";
import * as U from "../src/document-model/undo/index.ts";
import { Painting, type PaintingOpts } from "../src/paint-blob/painting.ts";
import type { Subject } from "./undo-contract.ts";
import { CountingBlobs, TrackedRaw } from "./undo-blobs-kit.ts";
installDomParserShim();

export const W = 8, H = 8;
export const warnings: string[] = [];
export const OPTS: PaintingOpts = { wroteWith: "catsup undo test", warn: (m) => { warnings.push(m); } };
const hash = (u: Uint8ClampedArray | Uint8Array): string => { let x = 2166136261; for (let i = 0; i < u.length; i++) { x ^= u[i]; x = Math.imul(x, 16777619); } return (x >>> 0).toString(16); };

/** 改画的里面（产品的口）。 */
export const editPainting = (p: Painting, pass: U.WritePass, edit: object, buffers: { readonly [name: string]: U.Numbers } = {}): unknown => p.inside.edit!(pass, edit, [], buffers);
/** 往一层里的一个矩形填一种颜色；color = null = 清成空白。 */
export const fillRect = (p: Painting, pass: U.WritePass, layer: number, x: number, y: number, w: number, h: number, color: string | null): unknown =>
  editPainting(p, pass, { op: "fill", layer, color, to: [{ x, y, w, h, offset: 0, stride: w }] }, { to: new Int32Array(w * h), regions: Int32Array.of(0) });
/** 一个 0–255 的数 → 灰色。 */
export const gray = (v: number): string => `#${v.toString(16).padStart(2, "0").repeat(3)}`;

/** 一张摊开的画的样子：[[层 id, 名字, 像素指纹]...]。 */
export function printOf(p: Painting): unknown[] {
  const k = p.kernel!;
  const leaves: unknown[] = [];
  const walk = (ns: readonly { id: number; name: string; children?: unknown }[]) => {
    for (const n of ns) {
      if ("children" in n && Array.isArray(n.children)) { leaves.push(["g", n.id, n.name]); walk(n.children as never); continue; }
      const v = k.layerTree!.view();
      leaves.push([n.id, n.name, hash(k.layerTiles.getRegion(n.id, 0, 0, v.width, v.height))]);
    }
  };
  walk(k.layerTree!.view().nodes as never);
  return leaves;
}

export interface PaintH {
  readonly wp: U.Workpiece;
  readonly s: CountingBlobs;
  readonly ids: Map<U.WorkpieceBlob, number>;
  readonly all: U.WorkpieceBlob[];
  names: Map<string, number>;
  /** 影子：画的编号 → 每层的 JSON。 */
  looks: Map<number, string>;
  /** 画出生时的样子（回到它出生之前的照片时，它里面就是这个样子）。 */
  readonly born: Map<number, string>;
}
interface Photo { n: [string, number][]; v: [number, string][] }
const KEYS = ["a", "b", "c"];
const pick = <T>(xs: readonly T[], rnd: () => number): T => xs[Math.floor(rnd() * xs.length)];
const isP = (b: U.WorkpieceBlob): b is Painting => b instanceof Painting;
const gone = (b: U.WorkpieceBlob) => (isP(b) ? b.state === "released" : (b as TrackedRaw).released > 0);

/** samePixels = 随机写里有「往一层里写一块和原来一模一样的像素」。 */
export function paintingsSubject(name: string, made: PaintH[] = [], opts: { samePixels?: boolean } = {}): Subject<PaintH> {
  const fresh = (h: PaintH, rnd: () => number): U.WorkpieceBlob => {
    const b = rnd() < 0.25 ? new TrackedRaw(Uint8Array.of(Math.floor(rnd() * 256)), "raw") : Painting.blank(W, H, OPTS);
    h.ids.set(b, h.ids.size + 1); h.all.push(b);
    if (isP(b)) { const l = JSON.stringify(printOf(b)); h.looks.set(h.ids.get(b)!, l); h.born.set(h.ids.get(b)!, l); }
    return b;
  };
  const photoOf = (h: PaintH, names: Map<string, number>, look: (id: number, p: Painting) => string): string => JSON.stringify({
    n: [...names].sort((x, y) => (x[0] < y[0] ? -1 : 1)),
    v: h.all.filter((b): b is Painting => isP(b) && b.state === "unfolded").map((p) => [h.ids.get(p)!, look(h.ids.get(p)!, p)]),
  } satisfies Photo);
  const relook = (h: PaintH, p: Painting) => h.looks.set(h.ids.get(p)!, JSON.stringify(printOf(p)));
  return {
    name,
    make: (wp, rnd) => {
      const h: PaintH = { wp, s: new CountingBlobs(wp, name), ids: new Map(), all: [], names: new Map(), looks: new Map(), born: new Map() };
      for (const k of KEYS) if (rnd() < 0.6) { const b = fresh(h, rnd); h.s.load(k, b); h.names.set(k, h.ids.get(b)!); }
      made.push(h);
      return h;
    },
    write: (h, pass, rnd) => {
      const r = rnd(), key = pick(KEYS, rnd);
      const inside = [...h.s.keys()].map((k) => h.s.get(k)!).filter(isP);
      const outside = h.all.filter((b) => !gone(b) && ![...h.s.keys()].some((k) => h.s.get(k) === b));
      if (r < 0.5 && inside.length) {
        const p = pick(inside, rnd), k = p.kernel!, leaves: number[] = [];
        k.layerTree!.eachLeaf((l) => leaves.push(l.id));
        const q = rnd();
        if (q < 0.4) {
          const id = pick(leaves, rnd), x = Math.floor(rnd() * W), y = Math.floor(rnd() * H), w = 1 + Math.floor(rnd() * (W - x)), hh = 1 + Math.floor(rnd() * (H - y));
          if (opts.samePixels && rnd() < 0.3) { const at = k.layerTiles.getRegion(id, x, y, 1, 1); fillRect(p, pass, id, x, y, 1, 1, at[3] ? `#${[at[0], at[1], at[2]].map((v) => v.toString(16).padStart(2, "0")).join("")}` : null); }
          else fillRect(p, pass, id, x, y, w, hh, pick([null, gray(0), gray(120), gray(240)], rnd));
        } else if (q < 0.65 || leaves.length < 2) editPainting(p, pass, { op: "layer_add", name: "add" });
        else if (q < 0.8) editPainting(p, pass, { op: "layer_remove", layer: pick(leaves, rnd) });
        else if (q < 0.9) {
          // 样子不对的改法：抛，画没变
          try { fillRect(p, pass, leaves[0], W - 1, 0, 2, 1, gray(7)); } catch { return "threw"; }
          throw new Error("a fill that sticks out of the canvas did not throw");
        } else {
          // 后门：绕过画的底座直接开内核的令牌
          try { k.begin("back door"); } catch { return "threw"; }
          throw new Error("kernel.begin() outside the wrapper did not throw");
        }
        relook(h, p);
        return "ok";
      }
      if (r < 0.65) { const b = fresh(h, rnd); h.s.set(pass, key, b); h.names.set(key, h.ids.get(b)!); return "ok"; }
      if (r < 0.78) { h.s.set(pass, key, undefined); h.names.delete(key); return "ok"; }
      if (outside.length) { const b = pick(outside, rnd); h.s.set(pass, key, b); h.names.set(key, h.ids.get(b)!); }
      return "ok";
    },
    snap: (h) => {
      const names = new Map<string, number>();
      for (const k of h.s.keys()) names.set(k, h.ids.get(h.s.get(k)!)!);
      return photoOf(h, names, (_id, p) => JSON.stringify(printOf(p)));
    },
    shadow: (h) => photoOf(h, h.names, (id) => h.looks.get(id)!),
    restore: (h, s) => {
      const p = JSON.parse(s) as Photo;
      h.names = new Map(p.n);
      const inPhoto = new Map(p.v);
      for (const [id] of h.looks) h.looks.set(id, inPhoto.get(id) ?? h.born.get(id)!);
    },
    diff: (a, b) => {
      const A = JSON.parse(a) as Photo, B = JSON.parse(b) as Photo;
      const na = new Map(A.n), nb = new Map(B.n), va = new Map(A.v), vb = new Map(B.v);
      const out: unknown[][] = [];
      for (const k of [...new Set([...na.keys(), ...nb.keys()])].sort()) {
        const x = na.get(k) ?? null, y = nb.get(k) ?? null;
        if (x !== y) { out.push([k, x, y]); continue; }
        const p = va.get(x!), q = vb.get(x!);
        if (p !== undefined && q !== undefined && p !== q) out.push([k, x, "picture"]);
      }
      return out.length ? { key: JSON.stringify(out) } : null;
    },
    norm: (r) => {
      const x = r as U.BlobsChanges, h = made[made.length - 1];
      const id = (b: U.WorkpieceBlob | undefined) => (b === undefined ? null : h.ids.get(b) ?? -1);
      return { key: JSON.stringify(x.changed.map((c) => (c.before !== c.after ? [c.key, id(c.before), id(c.after)] : [c.key, id(c.before), c.inside!.areas.join(",")]))) };
    },
    liveRecords: (h) => h.s.live.size,
  };
}

/** 走完以后：作废整条历史（开着的一步先取消）；不在 Blobs 里的都 release 过、在里面的没有；在里面的画能折回（内核那边没有活着的步）。 */
export function paintEndCheck(h: PaintH, eq: (a: unknown, b: unknown, m: string) => void): void {
  if (h.wp.open) { try { h.wp.open.cancel(); } catch { /* 取消时听的人抛了不要紧 */ } }
  h.wp.voidHistory(h.s, "走完了");
  const placed = new Set([...h.s.keys()].map((k) => h.s.get(k)));
  for (const b of h.all) {
    eq(gone(b), !placed.has(b), `blob #${h.ids.get(b)}：${placed.has(b) ? "还在 Blobs 里却 release 了" : "没人拿着了却没 release"}`);
    if (isP(b) && placed.has(b)) eq(b.foldRefusal(), null, `画 #${h.ids.get(b)} 内核那边还有活着的步`);
  }
}
