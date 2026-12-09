// src/app/crash-shadow.ts —— 崩溃影子的规矩：什么时候拍一帧、什么时候删、开机时哪几帧是上次留下来的。纯模块：不碰 DOM、不碰 IndexedDB，全部经 ports 递进来；node 里能跑。
// created 2026-12-02 by Claude Fable 5.2（上岸表第 135 件）。提案 = ai-docs/20261202-no-library-home-interface-proposal.md 第四节、5.2；照画画的做法。
// 崩溃影子的库（一帧怎么放进 IndexedDB、一张行李牌一帧）= src/app/crash-store.ts，这里只经它的口读写。
// 崩溃影子是附加层：承重的是「改过没存」的标记、关页的挽留框、存 = 回家三样。这个模块整个坏了，那三样照常。
// 规矩：
//   · 拍：开着的那一份改过没存，上次拍过之后文档又写过，而且文档已经 SHADOW_IDLE_MS 没有再写（页面要到后台时不等这一段），拍一帧。
//     一帧 = 和保存同一份字节（整份的包）。一份开着的文档一张行李牌，一张牌只留最新的一帧。
//   · 删：存成了；换开了别的文档（人同意离开，或者没有没存的）；改过没存不再成立（撤销回到了存的那一刻）。
//   · 留着：没存就关了页面、页面崩了。下次开机 leftovers() 交出来，由人选恢复、丢弃、这次不管。
//   · 别的窗口里开着的文档的帧不算上次留下来的：每个窗口拿着自己那张行李牌（ports.hold），开机时问「这张牌别处拿着吗」（ports.heldElsewhere）。
//   · 拍不成（库打不开、存满了）= 报一次，等文档下一次写过再试；别的照常。
//   · 一次只拍一帧：上一帧还在排字节、还在写，这一下不拍。
import type { CrashStore, LuggageTag } from "./ports.ts";

/** 文档多久没有再写才拍（毫秒）。 */
export const SHADOW_IDLE_MS = 30_000;

/** 开着的那一份文档，崩溃影子要问的几样。文档的生命周期递。 */
export interface ShadowSubject {
  /** 改过没存。 */
  unsaved(): boolean;
  /** 上次问过之后文档写过没有（问一次清一次）。 */
  written(): boolean;
  /** 现在能不能拍：一步开着、新建打开保存做到一半 = 不能。 */
  ready(): boolean;
  /** 和保存同一份字节（加密的 = 包好的密文）。不钉、不动检查点。null = 这一拍拍不了（加密的、手上没口令：不留明文），文档下一次写过再试。 */
  bytes(): Promise<Uint8Array | null>;
  /** 带后缀的文件名（给恢复时看的，不是身份）。 */
  name(): string;
  home(): "file" | "none";
}

export interface ShadowPorts {
  readonly store: CrashStore;
  mintTag(): LuggageTag;
  /** 现在的时刻（毫秒）。 */
  now(): number;
  /** 这一页拿着这张行李牌，拿到页面没了为止（页面崩了、关了，浏览器自己放）。不给 = 不分辨别的窗口。 */
  hold?(tag: LuggageTag): void;
  release?(tag: LuggageTag): void;
  /** 这张行李牌现在别的窗口拿着吗。 */
  heldElsewhere?(tag: LuggageTag): Promise<boolean>;
  report(what: string, e: unknown): void;
}

/** 上次留下来的一帧（不带字节）。 */
export interface Leftover { readonly tag: LuggageTag; readonly name: string; /** 拍的时刻（毫秒）。 */ readonly at: number; readonly home: "file" | "none" }

export interface CrashShadow {
  /** 换了一份文档（null = 没有开着的）：上一份的帧删掉，这一份铸一张新的行李牌。unshot = 这一份一装上就有没拍过的东西（恢复出来的）。 */
  follow(subject: ShadowSubject | null, opts?: { readonly unshot?: boolean }): void;
  /** 隔一会儿叫一次（一秒）：照文件头的规矩拍或者删。 */
  tick(): Promise<void>;
  /** 页面要到后台了：不等空闲，该拍就拍。 */
  flush(): Promise<void>;
  /** 存成了：删。 */
  saved(): void;
  /** 开机：上次留下来的帧，新的在前。别的窗口拿着的、这一页自己的不算。读不出来 = 空的。 */
  leftovers(): Promise<readonly Leftover[]>;
  /** 取走一帧的字节（取和删是同一下，两个窗口只有一个拿得到）。不在了 = null。 */
  take(l: Leftover): Promise<Uint8Array | null>;
  /** 取走了但是没恢复成：放回去，下次开机再问。 */
  putBack(l: Leftover, bytes: Uint8Array): Promise<void>;
  /** 人明说丢掉。 */
  discard(l: Leftover): Promise<void>;
}

export function createCrashShadow(ports: ShadowPorts): CrashShadow {
  let subject: ShadowSubject | null = null;
  /** 开着的那一份的行李牌。 */
  let tag: LuggageTag | null = null;
  /** 库里有没有这张牌的帧（拍成过、还没删）。 */
  let framed = false;
  /** 上次拍过之后文档又写过。 */
  let unshot = false;
  let lastWrite = 0;
  /** 每换一份文档、每存成一次加一：排字节的那一段里换了、存了，拍出来的那一帧不留。 */
  let epoch = 0;
  let running: Promise<void> | null = null;

  const drop = (t: LuggageTag): void => { ports.store.discard(t).catch((e) => ports.report("drop the crash shadow frame", e)); };

  async function shoot(s: ShadowSubject, t: LuggageTag): Promise<void> {
    const at = epoch;
    unshot = false;   // 排字节的那一段里文档又写了 = 下一下 written() 报出来，再拍
    try {
      const bytes = await s.bytes();
      if (epoch !== at || bytes === null) return;
      await ports.store.put(t, new Blob([bytes as unknown as BlobPart]), { state: "crash", name: s.name(), at: ports.now(), homeKind: s.home() === "file" ? "file" : "transient" });
      if (epoch !== at) { drop(t); return; }   // 写的那一段里存成了、换了一份：这一帧不留
      framed = true;
    } catch (e) { ports.report("write the crash shadow frame", e); }   // 报一次；文档下一次写过再试
  }

  async function step(force: boolean): Promise<void> {
    const s = subject, t = tag;
    if (!s || !t) return;
    if (s.written()) { unshot = true; lastWrite = ports.now(); }
    if (!s.unsaved()) {
      unshot = false;
      if (running) epoch++;   // 正在拍的那一帧不留
      if (framed) { framed = false; drop(t); }
      return;
    }
    if (!unshot || running) return;
    if (!force && ports.now() - lastWrite < SHADOW_IDLE_MS) return;
    if (!s.ready()) return;
    const run = shoot(s, t).finally(() => { if (running === run) running = null; });
    running = run;
    await run;
  }

  const metaOf = (l: Leftover) => ({ state: "crash" as const, name: l.name, at: l.at, homeKind: l.home === "file" ? "file" as const : "transient" as const });

  return {
    follow(next, opts = {}) {
      const old = tag;
      epoch++;
      if (old) { drop(old); ports.release?.(old); }
      subject = next; tag = next ? ports.mintTag() : null;
      framed = false; unshot = !!opts.unshot; lastWrite = ports.now();
      if (tag) ports.hold?.(tag);
    },
    tick: () => step(false),
    flush: () => step(true),
    saved() {
      epoch++; unshot = false;
      if (tag && framed) { framed = false; drop(tag); }
    },
    async leftovers() {
      try {
        const out: Leftover[] = [];
        for (const m of await ports.store.listAtBoot()) {
          if (m.state !== "crash" || m.tag === tag) continue;
          if (ports.heldElsewhere && (await ports.heldElsewhere(m.tag))) continue;
          out.push({ tag: m.tag, name: m.name, at: m.at, home: m.homeKind === "file" ? "file" : "none" });
        }
        return out;
      } catch (e) { ports.report("list the crash shadow frames", e); return []; }
    },
    async take(l) {
      const b = await ports.store.adopt(l.tag);
      return b ? new Uint8Array(await b.arrayBuffer()) : null;
    },
    putBack: (l, bytes) => ports.store.put(l.tag, new Blob([bytes as unknown as BlobPart]), metaOf(l)),
    discard: (l) => ports.store.discard(l.tag),
  };
}
