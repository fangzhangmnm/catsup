// test/undo-painting-kit.ts —— 画（src/paint-blob/painting.ts）给合同测试用的 subject（大刀第二刀第 5 节；不叫 .test.ts 的工具文件）。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第二刀）。
// 只经 src/document-model/undo/index.ts 和 src/paint-blob/painting.ts；写明的例外两处：① node 里的 zip / XML 垫片（照 test/paint-save-kit.ts）；
//   ② 造选区要内核的 Selection 类（内核的选区组件只收现成的 Selection，没有别的公开造法）。
// 随机写 = 放一张空画、放一份原样字节、拿掉、放回同一个、加删图层、往一层里写一块像素（可选：写一块和原来一模一样的）、改选区（一半用只动看法的令牌）、
//   只动看法的令牌改了像素（预期抛、画没变）、绕过包装直接开内核的令牌（预期抛）。用内核公开的写口，不用笔刷引擎。
// 照片 = 名字那一半（[名字, 编号]）+ 每张还活着的画：[编号, 每层（id、名字、整层像素的指纹）, 选区的范围]。只有选区不一样 = 只报 "selection"（第八刀第 2 节）。
// 影子：写成功之后，被写的那张画的那一份照内核现在的样子重拍（写本身对不对是内核的事；这里验的是历史）；别的画的影子不动。
import "../src/paint/kernel/test/kernel-shim.mjs";
import { installDomParserShim } from "../src/paint/kernel/test/xml-shim.mjs";
import * as U from "../src/document-model/undo/index.ts";
import { Painting, type PaintingOpts } from "../src/paint-blob/painting.ts";
import { Selection } from "../src/paint/kernel/src/backend/selection.ts";
import type { Subject } from "./undo-contract.ts";
import { CountingBlobs, TrackedRaw } from "./undo-blobs-kit.ts";
installDomParserShim();

export const W = 8, H = 8;
export const warnings: string[] = [];
export const OPTS: PaintingOpts = { wroteWith: "catsup undo test", warn: (m) => { warnings.push(m); } };
const hash = (u: Uint8ClampedArray | Uint8Array): string => { let x = 2166136261; for (let i = 0; i < u.length; i++) { x ^= u[i]; x = Math.imul(x, 16777619); } return (x >>> 0).toString(16); };

/** 一张摊开的画的样子：[[层 id, 名字, 像素指纹]...], 选区范围。 */
export function printOf(p: Painting): [unknown[], unknown] {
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
  const s = k.selection.view();
  return [leaves, s ? [s.bboxX, s.bboxY, s.bboxW, s.bboxH] : null];
}

export interface PaintH {
  readonly wp: U.Workpiece;
  readonly s: CountingBlobs;
  readonly ids: Map<U.WorkpieceBlob, number>;
  readonly all: U.WorkpieceBlob[];
  names: Map<string, number>;
  /** 影子：画的编号 → [层, 选区] 的 JSON。 */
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
          const same = opts.samePixels && rnd() < 0.3;
          const bytes = same ? k.layerTiles.getRegion(id, x, y, w, hh) : new Uint8ClampedArray(w * hh * 4).map(() => Math.floor(rnd() * 3) * 120);
          const t = p.begin(pass, "pixels"); k.layerTiles.putRegion(id, x, y, w, hh, bytes); t.commit();
        } else if (q < 0.55) { const t = p.begin(pass, "add layer"); k.layerTree!.addLayer(); t.commit(); }
        else if (q < 0.65) { const t = p.begin(pass, "remove layer"); k.layerTree!.removeLayer(pick(leaves, rnd)); t.commit(); }
        else if (q < 0.88) {
          const t = p.begin(pass, "select", { view: rnd() < 0.5 });
          const x = Math.floor(rnd() * W), y = Math.floor(rnd() * H);
          k.selection.set(rnd() < 0.3 ? null : Selection.fromGray8Region(x, y, 2, 2, new Uint8Array(4).fill(255)));
          t.commit();
        } else if (q < 0.95) {
          // 只动看法的令牌却改了像素：抛，画没变
          const t = p.begin(pass, "sneaky", { view: true });
          k.layerTiles.putRegion(leaves[0], 0, 0, 1, 1, Uint8ClampedArray.of(7, 7, 7, 255));
          try { t.commit(); } catch { return "threw"; }
          throw new Error("a view-only token that changed pixels did not throw");
        } else {
          // 后门：绕过包装直接开内核的令牌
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
        // 里面变了：画面也变了 = 两块都报（分不清选区动没动，多报）；只有选区变了 = 只报选区（第八刀第 2 节）
        if (p !== undefined && q !== undefined && p !== q) out.push([k, x, JSON.stringify(JSON.parse(p)[0]) !== JSON.stringify(JSON.parse(q)[0]) ? "picture,selection" : "selection"]);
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
