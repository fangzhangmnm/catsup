// src/systems/paint/image-pixels.ts —— 给显示的读法之二：一份文档里每张图现在合成好的像素，和「哪几张图的像素要重拿」的账。
// created 2026-12-09 by Claude Fable 5.2（绘制工单第 4 刀；接口提案 ai-docs/20261209-paint-kernel-architecture-proposal.md 第 2.3 节、第四节）。
// 总接线一份文档开一个，递给显示入口（src/workpiece-view/scene-source.ts 的 DisplayImages 那个口）；显示不 import 绘制系统。
// 提案里这一份读法是一个函数 paintImagePixels(reader, image)；做成带一本账的对象，是为了回答提案第八节留给这一刀的问题
//   「收着的画解开好了，怎么通知显示重拿」：解开不是文档里的写（不进元婴的账），所以这一家自己记一本账，显示每帧取。
// 一张图读得出像素要四样都成立，哪一样不成立 = null（显示照白模画；不替人修、不替人重连）：
//   · 这样东西在、是图（asset 类型 images）；
//   · 它的 color_settings 是这一版读得出的那一种（颜色、sRGB、不预乘）；
//   · 它的字节是一张画（画的包装 Painting，格式 ora）——导入的原图（png、jpg）这一版不读；
//   · 画摊开了。还收着 = 这一下就叫它摊开（异步），摊开好了记进账；摊开失败说一句（warn），不再试，直到这张图的字节被换过。
//     别人已经叫了、正在摊开的（开局交互内核先叫这一层的画，src/user-space/interaction/ready-images.ts）也等：交回 null 的图只要还会好，好了就一定记进账，不管是谁叫的（2026-12-30，Claude Code）。
// 谁叫摊开：显示问到的才摊开（没有人摆着的图不动）。以后画笔工具进工具时也叫（提案第 2.4 节的 readyImage），那是第 11 刀的事。
// 账上记什么：显示问过的图里——文档里它的 JSON 或者字节被写过、它整个加了 / 没了、它摊开好了、开着的一笔盖在它上面的样子变了。可以多报，不许漏。
//   最后一样不是文档里的写（伪图层不是真相）：听发布的第二栏（onVisibleChanges；绘制返工工单第 3 刀，2026-12-16 Claude Opus 5.5）。这里只拿它知道哪张图要重拿，盖着什么只问画要合成好的图。
// 绘制工单第 14 刀（2026-12-10，Claude Fable 5.2）：画的显卡接口和渲染引擎共用一块显卡画面时（浏览器里），交的是合成好的那张图在显卡上的贴图（onGraphics），
//   不读回、不交字节；不共用时（Node 里）照旧交字节。哪一种由画的包装答（pictureOnGraphics() 有没有），这个文件不解释那张贴图。
// 这个文件不碰浏览器，不 import 用户态；认识的只有元婴读的面、画的包装、自己那两个 property。
import type { AssetReader, DocumentChangeSubscription, Guid, VisibleChanges } from "../../document-model/asset-workpiece/index.ts";
import { Painting } from "../../paint-blob/painting.ts";
import { strokeVisibleChanges } from "./base/open-stroke.ts";
import { IMAGE_ASSET_TYPE, COLOR_SETTINGS, isReadableColor, readColorSettings } from "./properties.ts";

/** 一张图合成好的像素：sRGB、不预乘、行从上到下（color_settings 1.0.0 写的那三样）。rgba 是画的包装手上留着的那一份：下一次问之前有效，不许改。
 *  serial = 这一份的号（像素每变一次换一个）。changed = 问的时候给了 have（上一次拿到的那一份的号）才有：从那一份到这一份只有这个矩形里的格变了
 *  （w、h 是 0 = 一格没变）；没有这一栏 = 整张都当变了。绘制工单第 11 刀：显示只重传改到的那一块。 */
export interface ImagePixels { readonly width: number; readonly height: number; readonly rgba: Uint8Array; readonly serial: number; readonly changed?: { readonly x: number; readonly y: number; readonly w: number; readonly h: number } }
/** 一张图合成好的样子，已经在显卡上（画的显卡接口和渲染引擎共用一块显卡画面时）：内容的约定和 ImagePixels 一样（sRGB、不预乘、贴图的第 0 行 = 图最上面一行）。
 *  onGraphics = 那块画面上的贴图对象，归画画内核；下一次问这张图之前有效。serial = 这一份的号。 */
export interface ImageOnGraphics { readonly width: number; readonly height: number; readonly onGraphics: unknown; readonly serial: number }
export interface PaintImagePixels {
  /** 这张图现在的像素；读不了、还收着 = null（见文件头）。have = 问的人上一次拿到的那一份的号（没有就不给）。
   *  画的显卡接口和渲染引擎共用一块显卡画面 = 交 ImageOnGraphics（不读回）。 */
  pixels(image: Guid, have?: number): ImagePixels | ImageOnGraphics | null;
  /** 开一本账：从开账（或者上一次取）到现在，问过的图里哪几张的像素要重拿。不用了 close。 */
  subscribe(): { take(): readonly Guid[]; close(): void };
  /** 问过的图里现在还没摊开的，等到都有了结果（摊开了，或者摊不开）。没有要等的 = 马上好；不会 rejected。要一张画面齐全的图的人先等它（导出一份副本时拍封面）。 */
  ready(): Promise<void>;
  /** 不再听文档。 */
  close(): void;
}
type Waiting = { readonly blob: Painting; readonly done: Promise<void> };
type Src = { readonly reader: AssetReader; subscribeChanges(want: { readonly json?: boolean; readonly blob?: boolean }): DocumentChangeSubscription; onVisibleChanges(fn: (c: VisibleChanges) => void): () => void };

/** 一份文档的图的像素。warn = 摊开失败时往哪说（不许吞）。 */
export function openPaintImagePixels(doc: Src, warn: (msg: string) => void): PaintImagePixels {
  if (!doc || !doc.reader || typeof doc.subscribeChanges !== "function" || typeof doc.onVisibleChanges !== "function") throw new Error("openPaintImagePixels: doc is the document (reader, subscribeChanges, onVisibleChanges)");
  if (typeof warn !== "function") throw new Error("openPaintImagePixels: warn is a function");
  const r = doc.reader, changes = doc.subscribeChanges({ json: true, blob: true });
  /** 显示问过的图。 */
  const asked = new Set<Guid>();
  /** 摊开失败过的那一份字节：不再试。 */
  const failed = new WeakSet<Painting>();
  /** 问的时候还没摊开的图：等的是哪一份字节。有了结果就拿掉。 */
  const waiting = new Map<Guid, Waiting>();
  const books = new Set<Set<Guid>>();
  let open = true;
  const mark = (g: Guid): void => { for (const b of books) b.add(g); };
  const stopVisible = doc.onVisibleChanges((c) => { for (const s of strokeVisibleChanges(c.participants)) if (asked.has(s.image)) mark(s.image); });
  /** 把文档的账翻进自己的账：问过的图被写过、加了、没了。 */
  const follow = (): void => {
    const touched = changes.take();
    if (touched) for (const g of touched.keys()) if (asked.has(g)) mark(g);
  };
  return Object.freeze({
    pixels(image: Guid, have?: number): ImagePixels | ImageOnGraphics | null {
      if (!open) throw new Error("openPaintImagePixels: closed");
      asked.add(image);
      if (!r.has(image) || r.find(image, ["_type"]) !== IMAGE_ASSET_TYPE) return null;
      if (!isReadableColor(readColorSettings(r.find(image, [COLOR_SETTINGS])))) return null;
      const blob = r.blob(image);
      if (!(blob instanceof Painting)) return null;
      if ((blob.state === "folded" || blob.state === "unfolding") && !failed.has(blob)) {
        if (waiting.get(image)?.blob !== blob) {   // unfold()：已经在摊开的交回同一个，不会摊两遍
          const mine: Waiting = { blob, done: blob.unfold().then(() => { if (open) mark(image); }, (e: unknown) => { failed.add(blob); warn(`paint: image ${image} cannot be shown (${e instanceof Error ? e.message : String(e)})`); }).then(() => { if (waiting.get(image) === mine) waiting.delete(image); }) };
          waiting.set(image, mine);
        }
        return null;
      }
      const shared = blob.pictureOnGraphics();
      if (shared) return shared;
      const pic = blob.picture();
      if (!pic) return null;
      const changed = have === undefined ? null : blob.pictureChangedSince(have);
      return changed ? { ...pic, changed } : pic;
    },
    subscribe() {
      if (!open) throw new Error("openPaintImagePixels: closed");
      const book = new Set<Guid>();
      books.add(book);
      return { take: (): readonly Guid[] => { follow(); const out = [...book]; book.clear(); return out; }, close: (): void => { books.delete(book); } };
    },
    async ready(): Promise<void> { await Promise.all([...waiting.values()].map((x) => x.done)); },
    close(): void { if (!open) return; open = false; changes.close(); stopVisible(); books.clear(); asked.clear(); waiting.clear(); },
  });
}

/** 把一张图解开（异步）：解开好了这张图才能画（paint.stroke 对还收着的图说 imageNotReady）。已经解开 = 马上好。
 *  这样东西不在、不是一张画 = rejected。解开不是文档里的写，不进撤销。 */
export function readyPaintImage(reader: AssetReader, image: Guid): Promise<void> {
  const blob = reader.has(image) ? reader.blob(image) : undefined;
  if (!(blob instanceof Painting)) return Promise.reject(new Error(`readyPaintImage: ${image} is not a painting`));
  return blob.unfold();
}

/** 交给别的程序用的一张图：整张画写成的 ORA（里面的 mergedimage.png = 合成好的一张，透明的地方已经填了颜色），多大，有没有洞（alpha 不到一半的 texel）。
 *  不是一张画、这一版读不了它的颜色 = null；解不开、现在合成不了（没有显卡接口）= rejected。模型进出工单第 2 刀（2026-12-29，Claude Code）。 */
export async function paintImageForOthers(reader: AssetReader, image: Guid): Promise<{ readonly ora: Uint8Array; readonly width: number; readonly height: number; readonly holes: boolean } | null> {
  const blob = reader.has(image) ? reader.blob(image) : undefined;
  if (!(blob instanceof Painting) || !isReadableColor(readColorSettings(reader.find(image, [COLOR_SETTINGS])))) return null;
  await blob.unfold();
  const pic = blob.picture();   // 合成不了时在这里停下：接着编 ORA 只会得到一张透明的占位
  if (!pic) throw new Error(`paintImageForOthers: ${image} cannot be composited now`);
  let holes = false;
  for (let i = 3; i < pic.rgba.length && !holes; i += 4) holes = pic.rgba[i] < 128;
  return { ora: await blob.toBytes(), width: pic.width, height: pic.height, holes };
}
