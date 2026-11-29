// test/undo-blobs-kit.ts —— Blobs 给合同测试用的 subject + 一个测试里写的小 blob（大刀第二刀第 5 节；不叫 .test.ts 的工具文件）。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第二刀）。只经 src/document-model/undo/index.ts。
// 小 blob：里面一个整数，带 inside；数得出活着几份记录、release 叫了几次；能塞会抛的（swap / seal）；可以是看法的（里面只有一块：看法的叫 "view"，别的叫 "value"；第八刀第 2 节）。
// 照片 = 名字那一半（按名字排：[名字, 编号, 放进来的 blob 已经 release 了没有]）+ 里面那一半（每个没 release 的小 blob：[编号, 值, 是不是看法]）。
//   blob 按对象算：测试给每个 blob 编号。不在 Blobs 里的小 blob 里面也拍（它以后会被放回来，回到记号、撤销都得把它也放对），但不算「变了」。
import * as U from "../src/document-model/undo/index.ts";
import type { Subject } from "./undo-contract.ts";

interface TRec { readonly id: number; readonly other: number }
export class TinyBlob implements U.WorkpieceBlob, U.BlobInside<TRec> {
  readonly format = "tiny";
  value: number; readonly view: boolean;
  released = 0; armed = false; sealBomb = false;
  readonly live = new Set<TRec>();
  host: U.BlobHost | null = null;
  readonly inside: U.BlobInside<TRec> = this;
  private _start = 0; private _marks: number[] = []; private _pub: number | null = null; private _n = 0; private _open = false;
  constructor(value: number, view = false) { this.value = value; this.view = view; }
  /** 它里面那一块的名字。 */
  get area(): string { return this.view ? "view" : "value"; }
  bind(h: U.BlobHost): void { if (this.host) throw new Error("tiny: bound twice"); this.host = h; }
  add(pass: U.WritePass, d: number): void {
    if (!this.host) throw new Error("tiny: not in any blobs");
    this.host.beforeWrite(pass, this.area, "tiny add");
    if (!this._open) { this._open = true; this._start = this.value; }
    this._set(this.value + d);
  }
  private _set(v: number): void { if (this._pub === null) this._pub = this.value; this.value = v; }
  markRefusal(): string | null { return null; }
  mark(): void { if (!this._open) { this._open = true; this._start = this.value; } this._marks.push(this.value); }
  rewindTo(k: number): void { if (!this._open) return; this._set(k === 0 ? this._start : this._marks[k - 1]); this._marks.length = k; }
  seal(): { rec: TRec } | null {
    if (this.sealBomb) { this.sealBomb = false; throw new Error("tiny: seal bomb"); }
    const was = this._open ? this._start : this.value;
    this._open = false; this._marks = [];
    if (was === this.value) return null;
    const rec = { id: ++this._n, other: was }; this.live.add(rec); return { rec };
  }
  swap(rec: TRec): TRec {
    if (this.armed) throw new Error("tiny: armed");
    if (!this.live.has(rec)) throw new Error("tiny: swap of a dead record");
    const back = { id: ++this._n, other: this.value };
    this._set(rec.other); this.live.delete(rec); this.live.add(back); return back;
  }
  bytes(_r: TRec): number { return 40; }
  dispose(rec: TRec): void { if (!this.live.delete(rec)) throw new Error("tiny: dispose of a dead record"); }
  changes(since: "step" | "publish"): { areas: readonly string[]; from: number; to: number } | null {
    const from = since === "step" ? (this._open ? this._start : this.value) : (this._pub ?? this.value);
    if (since === "publish") this._pub = null;
    return from === this.value ? null : { areas: [this.area], from, to: this.value };
  }
  toBytes(): Promise<Uint8Array> { return Promise.resolve(Uint8Array.of(this.value & 255)); }
  memoryBytes(): number { return 8; }
  release(): void { this.released++; if (this.released > 1) throw new Error("tiny: released twice"); }
  /** 抄一份：现在的值（一步开着时含这一步写的），没有历史。 */
  clone(): TinyBlob { return new TinyBlob(this.value, this.view); }
}

/** 数自己活着几份记录的 Blobs（合同测试的 liveRecords 用；只在外面包一层，不改里面）。 */
export class CountingBlobs extends U.Blobs {
  readonly live = new Set<unknown>();
  /** 合同测试的「下一次 seal 抛」：先让每个小 blob 都带上炸弹再封；碰过的小 blob 一个都没有（没炸）= 自己把封好的对调回去再抛。 */
  sealBomb: TinyBlob[] | null = null;
  seal(): ReturnType<U.Blobs["seal"]> {
    const bomb = this.sealBomb;
    this.sealBomb = null;
    if (!bomb) { const s = super.seal(); if (s) this.live.add(s.rec); return s; }
    for (const b of bomb) b.sealBomb = true;
    let s: ReturnType<U.Blobs["seal"]>;
    try { s = super.seal(); } finally { for (const b of bomb) b.sealBomb = false; }
    if (s) super.dispose(super.swap(s.rec));
    throw new Error("blobs: seal bomb (no touched tiny blob)");
  }
  swap(r: Parameters<U.Blobs["swap"]>[0]): ReturnType<U.Blobs["swap"]> { const b = super.swap(r); this.live.delete(r); this.live.add(b); return b; }
  dispose(r: Parameters<U.Blobs["dispose"]>[0]): void { super.dispose(r); this.live.delete(r); }
}

const KEYS = ["a", "b", "c", "d"];
const pick = <T>(xs: readonly T[], rnd: () => number): T => xs[Math.floor(rnd() * xs.length)];
export interface BlobsH {
  readonly wp: U.Workpiece;
  readonly s: CountingBlobs;
  /** 小 blob 造出来时的值（回到它出生之前的照片时，它里面就是这个值）。 */
  readonly born: Map<number, number>;
  readonly ids: Map<U.WorkpieceBlob, number>;
  readonly all: U.WorkpieceBlob[];
  /** 影子：名字 → 编号；小 blob 编号 → 值。 */
  names: Map<string, number>;
  vals: Map<number, number>;
}
const isTiny = (b: U.WorkpieceBlob): b is TinyBlob => b instanceof TinyBlob;
/** 数得出 release 了没有的原样字节。 */
export class TrackedRaw extends U.RawBytes {
  released = 0;
  release(): void { this.released++; if (this.released > 1) throw new Error("raw: released twice"); }
  clone(): TrackedRaw { return new TrackedRaw(this.bytes, this.format); }
}
interface Photo { n: [string, number, number][]; v: [number, number, number][] }

/** 造好之后交给测试（走完以后查 release）。 */
export function blobsSubject(name: string, made: BlobsH[] = []): Subject<BlobsH> {
  const fresh = (h: BlobsH, rnd: () => number): U.WorkpieceBlob => {
    const b = rnd() < 0.35 ? new TrackedRaw(Uint8Array.of(Math.floor(rnd() * 256)), "raw") : new TinyBlob(Math.floor(rnd() * 5), rnd() < 0.25);
    h.ids.set(b, h.ids.size + 1); h.all.push(b);
    if (isTiny(b)) { h.vals.set(h.ids.get(b)!, b.value); h.born.set(h.ids.get(b)!, b.value); }
    return b;
  };
  const alive = (b: U.WorkpieceBlob) => !(b as TinyBlob | TrackedRaw).released;
  const photoOf = (h: BlobsH, names: Map<string, number>, val: (id: number, b: TinyBlob) => number): string => {
    const p: Photo = {
      n: [...names].sort((x, y) => (x[0] < y[0] ? -1 : 1)).map(([k, id]) => [k, id, 0]),
      v: h.all.filter((b): b is TinyBlob => isTiny(b) && b.released === 0).map((b) => [h.ids.get(b)!, val(h.ids.get(b)!, b), b.view ? 1 : 0]),
    };
    return JSON.stringify(p);
  };
  return {
    name,
    make: (wp, rnd) => {
      const h: BlobsH = { wp, s: new CountingBlobs(wp, name), born: new Map(), ids: new Map(), all: [], names: new Map(), vals: new Map() };
      for (const k of KEYS) if (rnd() < 0.5) { const b = fresh(h, rnd); h.s.load(k, b); h.names.set(k, h.ids.get(b)!); }
      made.push(h);
      return h;
    },
    write: (h, pass, rnd) => {
      const r = rnd(), key = pick(KEYS, rnd);
      const inside = [...h.s.keys()].map((k) => h.s.get(k)!).filter(isTiny);
      const outside = h.all.filter((b) => alive(b) && ![...h.s.keys()].some((k) => h.s.get(k) === b));
      if (r < 0.3 && inside.length) {
        const b = pick(inside, rnd), d = Math.floor(rnd() * 3) - 1;
        b.add(pass, d); h.vals.set(h.ids.get(b)!, h.vals.get(h.ids.get(b)!)! + d);
        return "ok";
      }
      if (r < 0.45) { const b = fresh(h, rnd); h.s.set(pass, key, b); h.names.set(key, h.ids.get(b)!); return "ok"; }
      if (r < 0.58) { h.s.set(pass, key, undefined); h.names.delete(key); return "ok"; }
      if (r < 0.78 && outside.length) {
        // 放回同一个对象（拿掉过的、或者历史里还拿着的）
        const b = pick(outside, rnd); h.s.set(pass, key, b); h.names.set(key, h.ids.get(b)!); return "ok";
      }
      if (r < 0.86) {
        // 放进一个已经在别的名字下的：抛、什么都没动；放回它自己的名字下 = 照做（没变）
        const ks = [...h.s.keys()];
        if (!ks.length) return "ok";
        const at = pick(ks, rnd), b = h.s.get(at)!;
        if (at === key) { h.s.set(pass, key, b); return "ok"; }
        try { h.s.set(pass, key, b); } catch { return "threw"; }
        throw new Error(`blobs set ${key} to a blob under ${at} did not throw`);
      }
      if (r < 0.92) {
        // 不在 Blobs 里的小 blob 里面写：抛
        const t = outside.filter(isTiny).filter((b) => b.host);
        if (!t.length) return "ok";
        try { pick(t, rnd).add(pass, 1); } catch { return "threw"; }
        throw new Error("writing inside a blob that is not in blobs did not throw");
      }
      return "ok";
    },
    snap: (h) => {
      const names = new Map<string, number>();
      for (const k of h.s.keys()) names.set(k, h.ids.get(h.s.get(k)!)!);
      const p = JSON.parse(photoOf(h, names, (_id, b) => b.value)) as Photo;
      // 在 Blobs 里的却已经 release 了 = 标出来（影子里永远是 0）
      p.n = p.n.map(([k, id]) => [k, id, (h.s.get(k) as TinyBlob | TrackedRaw).released ? 1 : 0]);
      return JSON.stringify(p);
    },
    shadow: (h) => photoOf(h, h.names, (id) => h.vals.get(id)!),
    restore: (h, s) => {
      const p = JSON.parse(s) as Photo;
      h.names = new Map(p.n.map(([k, id]) => [k, id]));
      // 照片里没有的小 blob = 那时还没出生：回到那时，它里面就是出生时的值
      const inPhoto = new Map(p.v.map(([id, v]) => [id, v]));
      for (const [id] of h.vals) h.vals.set(id, inPhoto.has(id) ? inPhoto.get(id)! : h.born.get(id)!);
    },
    diff: (a, b) => {
      const A = JSON.parse(a) as Photo, Bp = JSON.parse(b) as Photo;
      const na = new Map(A.n.map(([k, id]) => [k, id])), nb = new Map(Bp.n.map(([k, id]) => [k, id]));
      const va = new Map(A.v.map(([id, v, w]) => [id, [v, w]])), vb = new Map(Bp.v.map(([id, v, w]) => [id, [v, w]]));
      const out: unknown[][] = [];
      for (const k of [...new Set([...na.keys(), ...nb.keys()])].sort()) {
        const x = na.get(k) ?? null, y = nb.get(k) ?? null;
        if (x !== y) { out.push([k, x, y]); continue; }
        const p = va.get(x!), q = vb.get(x!);
        if (p && q && p[0] !== q[0]) out.push([k, x, p[0], q[0], p[1] ? "view" : "value"]);
      }
      return out.length ? { key: JSON.stringify(out) } : null;
    },
    norm: (r) => {
      const x = r as U.BlobsChanges, h = made[made.length - 1];
      const id = (b: U.WorkpieceBlob | undefined) => (b === undefined ? null : h.ids.get(b) ?? -1);
      return {
        key: JSON.stringify(x.changed.map((c) => {
          if (c.before !== c.after) return [c.key, id(c.before), id(c.after)];
          const i = c.inside as unknown as { areas: readonly string[]; from: number; to: number };
          return [c.key, id(c.before), i.from, i.to, i.areas.join(",")];
        })),
      };
    },
    liveRecords: (h) => h.s.live.size,
    arm: (h, on) => { for (const b of h.all) if (isTiny(b)) b.armed = on; },
    armSeal: (h) => { h.s.sealBomb = h.all.filter(isTiny); },
  };
}

// —— 第五刀之二第 3 段：能按范围改的字节的随机走（第 7 节第 13 条）——
/** 对调可以塞一个会抛的。 */
export class ArmedRanged extends U.RangedBytes {
  armed = false;
  swap(rec: Parameters<U.RangedBytes["swap"]>[0]): ReturnType<U.RangedBytes["swap"]> { if (this.armed) throw new Error("ranged: armed"); return super.swap(rec); }
}
export interface RangedH { wp: U.Workpiece; s: CountingBlobs; f: ArmedRanged; model: Uint8Array }
const RB = 4096;   // 定义里定的块大小（第五刀之二第 3 节「存法」）：报的 ranges 照块对
const hex = (b: Uint8Array) => { let s = ""; for (const x of b) s += (x < 16 ? "0" : "") + x.toString(16); return s; };
const unhex = (s: string) => { const out = new Uint8Array(s.length / 2); for (let i = 0; i < out.length; i++) out[i] = parseInt(s.slice(2 * i, 2 * i + 2), 16); return out; };
/** 两份字节差在哪：长度 + 两边都有的那一段里有不一样字节的块。 */
function blocksDiffer(a: Uint8Array, b: Uint8Array): number[] {
  const n = Math.min(a.length, b.length), out: number[] = [];
  for (let i = 0; i * RB < n; i++) { for (let x = i * RB; x < Math.min((i + 1) * RB, n); x++) if (a[x] !== b[x]) { out.push(i); break; } }
  return out;
}
export function rangedSubject(name: string, made: RangedH[] = []): Subject<RangedH> {
  const MAX = 5 * RB;
  return {
    name,
    make: (wp, rnd) => {
      const n = Math.floor(rnd() * 3 * RB), init = new Uint8Array(n);
      for (let i = 0; i < n; i++) init[i] = Math.floor(rnd() * 4);
      const f = new ArmedRanged(init, "bin", { maxLength: MAX });
      const h: RangedH = { wp, s: new CountingBlobs(wp, name), f, model: init.slice() };
      h.s.load("f", f);
      made.push(h);
      return h;
    },
    write: (h, pass, rnd) => {
      const r = rnd(), len = h.model.length;
      if (r < 0.55) {
        const k = 1 + Math.floor(rnd() * 3), offs: number[] = [], ps: Uint8Array[] = [];
        for (let i = 0; i < k; i++) {
          const n = Math.floor(rnd() * (rnd() < 0.3 ? RB + 200 : 40)), o = Math.floor(rnd() * Math.max(1, len - n + 1));
          if (o + n > len) { offs.push(0); ps.push(new Uint8Array(0)); continue; }
          const p = new Uint8Array(n); const v = Math.floor(rnd() * 4); for (let x = 0; x < n; x++) p[x] = rnd() < 0.5 ? v : h.model[o + x];
          offs.push(o); ps.push(p);
        }
        h.f.write(pass, offs, ps);
        for (let i = 0; i < k; i++) h.model.set(ps[i], offs[i]);
        return "ok";
      }
      if (r < 0.75) {
        const n = Math.floor(rnd() * (MAX + 1));
        h.f.setLength(pass, n);
        const m = new Uint8Array(n); m.set(h.model.subarray(0, Math.min(n, len))); h.model = m;
        return "ok";
      }
      if (r < 0.85) {   // 越界的写：抛、什么都没动
        try { h.f.write(pass, [len], [Uint8Array.of(1)]); } catch { return "threw"; }
        throw new Error("write past the end did not throw");
      }
      if (r < 0.92) {
        try { h.f.setLength(pass, rnd() < 0.5 ? MAX + 1 : 1.5); } catch { return "threw"; }
        throw new Error("bad setLength did not throw");
      }
      try { h.f.write(pass, [0, 0], [new Uint8Array(0)]); } catch { return "threw"; }
      throw new Error("offsets / pieces length mismatch did not throw");
    },
    snap: (h) => hex(h.f.read(0, h.f.length)),
    shadow: (h) => hex(h.model),
    restore: (h, s) => { h.model = unhex(s); },
    diff: (a, b) => {
      if (a === b) return null;
      const A = unhex(a), Bb = unhex(b);
      return { key: JSON.stringify([A.length, Bb.length, blocksDiffer(A, Bb), U.RANGED_BYTES_AREA]) };
    },
    norm: (rep) => {
      const x = rep as U.BlobsChanges;
      if (x.changed.length !== 1 || x.changed[0].before !== x.changed[0].after) throw new Error(`ranged: unexpected blobs report ${JSON.stringify(x.changed.map((c) => c.key))}`);
      const c = x.changed[0].inside as unknown as U.RangedBytesChanges;
      const bl = new Set<number>();
      for (const r of c.ranges) for (let i = Math.floor(r.offset / RB); i * RB < r.offset + r.length; i++) bl.add(i);
      return { key: JSON.stringify([c.lengthBefore, c.lengthAfter, [...bl].sort((p, q) => p - q), c.areas.join(",")]) };
    },
    liveRecords: (h) => h.s.live.size,
    arm: (h, on) => { h.f.armed = on; },
  };
}
