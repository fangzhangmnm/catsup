// src/app/reference-window-host.ts —— 参考窗的宿主（新程序）：家族共享库 @internal/reference-window 的元素接到这一页上。
// created 2026-12-03 by Claude Fable 5.2。user 12-03：「reference不归workbench」「（变了的那一路）也是注册的时候注入。管这个的模块不认识注册的模块。然后参考库也许也不用认识，组装壳做就可以了」。
// **新程序里唯一认识那个库的文件**（老程序的那一份 src/app/reference-host.ts 不进编译；守卫 test/reference-window-guard.test.ts）。
// 它不认识文档的生命周期、文件库、交互内核、输入闸：只交出几个普通的口，由总接线 src/app/boot.ts 接到那几处。
//   · 牌组在包里 = 库定的一个目录 REFERENCE_DIRECTORY（清单 + 每张卡的字节）。清单的形状、版本拍子、不认识的卡原样带着都归库；这里只搬字节。
//       load(files)  换了一份文档：这个目录下读到的文件交给库读（空的 = 空牌组）。这一下不算变了。
//       files()      现在这个目录的全部文件（叫的那一刻的牌组）。
//       rev()        人加卡、删卡、挪卡一次换一个数；翻页、缩放、播放、开关窗、挪窗不换。onChange = 换的时候叫。
//   · 读不了的（清单比库新、读出错）：字节原样带着、files() 原样交回，窗先不显示这一份、也不往里加，明说。
//   · 字节原样存（没有转码器）。单张超过 ASK_ABOVE 先问「存进文件 / 只放内存 / 不要」；音频、视频照库的默认只放内存（存的时候不带字节，下次是空位，同名文件拖回来补上）。
//   · 修改锁：三维的锁只管文件、不管内存（user 2026-12-02），所以不接库的 canEdit——锁着时窗里照常加卡、删卡，存不存由文档的生命周期定。
//   · 窗开没开、摆在哪：这一页上的状态，换文档不动；现在不存（存在哪 user 没定）。打码也不存。
//   · 键不看浏览器的焦点（输入模块施工单第 28 刀，2026-12-17）：指着这扇窗时键归它，总接线照键表 REFERENCE_WINDOW 认成动作、交给 act()（播放、逐帧、粘贴）。宿主不认识键表、输入闸。
//     库自己在元素上也听这几个键（照焦点认）；按过之后焦点会被摘掉，而且 act() 做了的那一下不再往元素上传，所以不会做两遍。
//     粘贴要浏览器给 paste 事件：认出「粘贴」的那一下放给浏览器、记下来，紧跟着的那个 paste 事件归这扇窗。
import { REF_LOW_RES_MODES } from "@internal/reference-window";
import type { WpReferenceWindow, RefMenuPort, RefMenuOpts, RefPanelRect, RefImportQuestion, RefImportChoice, RefLowResMode } from "@internal/reference-window";
import { encodeDeck, decodeDeck, deckDir, mimeForName, DeckManifestTooNewError } from "@internal/reference-window/deck";
import { togglePopupMenu } from "./ui/popup-menu.ts";

const APP = "catsup";
/** 牌组在包里的目录（库照 app 的名字定的；以 "/" 结尾）。 */
export const REFERENCE_DIRECTORY = `${deckDir(APP)}/`.replace(/\/+$/, "/");
/** 参考窗在容器的清单里那一行写的名字（参考窗是容器转租出去的一个客户）。清单里不写号、这里也不编号（user 2026-12-04：号归客户自己管）：
 *  牌组的格式和号归参考窗的库，读不读得了由库说（见上面「读不了的」）。 */
export const REFERENCE_CLIENT = Object.freeze({ who: "reference_window" });
const KINDS = ["image", "text", "audio", "video"] as const;
/** 认出「粘贴」那一下键之后，等浏览器的 paste 事件最多等多久（它在另一个任务里来）。 */
const PASTE_WAIT_MS = 500;
/** 单张超过这么多字节先问（家族的提醒线）。 */
export const ASK_ABOVE = 4 * 1024 * 1024;

/** 目录里的文件：包里的整条路径 → 字节。 */
export type ReferenceFiles = ReadonlyMap<string, Uint8Array>;

export interface ReferenceWindowHostDeps {
  info(text: string): void;
  error(text: string): void;
  /** 浮窗不往上越过的线（CSS px）。 */
  topFloor(): number;
  /** 这一页上第一次开窗放哪。 */
  defaultRect(): RefPanelRect;
  /** 超过 ASK_ABOVE：问 存进文件 / 只放内存 / 不要。 */
  askImport(q: RefImportQuestion): Promise<RefImportChoice>;
  /** 关窗、Esc 之后焦点还给画布。 */
  focusCanvas(): void;
}

/** 参考窗眼前的样子：开没开、摆在哪（这一页上没摆过 = null）、收没收成小图标、打码的档位和样子。 */
export interface ReferenceWindowLook { readonly open: boolean; readonly rect: RefPanelRect | null; readonly minimized: boolean; readonly lowRes: number; readonly lowResMode: RefLowResMode }
export interface ReferenceWindowHost {
  /** 换了一份文档。 */
  load(files: ReferenceFiles): void;
  files(): Promise<ReferenceFiles>;
  rev(): number;
  /** 牌组变了（rev 换了）、窗开了关了、卡的张数变了的时候叫（只接一个）。 */
  onChange(fn: () => void): void;
  /** 开着 = 关，关着 = 开。 */
  toggle(): void;
  /** 要开着没有（宿主记着的；不是「现在显示着没有」：弹窗开着时被窗口系统先藏起，照旧答 true）。 */
  isOpen(): boolean;
  /** 窗口系统拨这扇窗的开关用（只有它叫；总接线交给 ui/float-host.ts 的 joinWindowStack）：设参考窗库的 open。藏起时记着收没收成小图标，放回来时还原。 */
  show(on: boolean): void;
  /** 「要不要开着」变了告诉谁（总接线接到窗口系统的 setWanted）。没接 = 宿主自己直接设开关。 */
  bindSwitch(set: (wanted: boolean) => void): void;
  /** 键表里的一个动作（reference.play / prevFrame / nextFrame / paste）。taken = 做了；browser = 要浏览器接着给 paste 事件；null = 这张卡上没有这件事。 */
  act(action: string, repeat: boolean): "taken" | "browser" | null;
  /** 窗眼前的样子（2026-12-09；总接线把它存进工作台的视图，宿主不认识工作台）。 */
  look(): ReferenceWindowLook;
  /** 照存着的样子开、摆（文档装上时；不算人动的）。摆完钳回视口（库的 reclamp）。rect = null = 位置不动；lowResMode 不是库认得的样子 = 不动。 */
  restore(s: { readonly open: boolean; readonly rect: Partial<RefPanelRect> | null; readonly minimized: boolean; readonly lowRes: number; readonly lowResMode: unknown }): void;
  /** 拿着吸管没有：true = 笔、鼠标、手指在窗里按下就取色（库的 pick 属性）；false = 照平常（按住 = 平移；手指长按照样取色，归库）。 */
  sampling(on: boolean): void;
  /** 取到颜色时叫谁（只接一个；null = 不接）："#rrggbb" 或者 null（那里是透明的）；done = 松手了。取的是窗里看到的像素（打着码 = 打码之后的）。 */
  onColor(fn: ((color: string | null, done: boolean) => void) | null): void;
  /** 显示着的牌组有几张（带着没显示的 = 0）。 */
  count(): number;
  /** 导入（菜单、拖放、粘贴的文件都走这一条）。 */
  importFiles(files: File[]): Promise<void>;
  readonly el: WpReferenceWindow;
}

/** 库的菜单端口 → 这一页的弹出菜单。 */
const menuPort: RefMenuPort = (o: RefMenuOpts) => {
  const h = togglePopupMenu<string>({
    anchor: o.anchor, align: o.align === "right" ? "end" : "start", onPick: o.onPick, ...(o.onClose ? { onClose: o.onClose } : {}),
    items: () => o.items().filter((it) => !it.hidden).map((it) => ({ id: it.id, label: it.label, ...(it.icon ? { icon: it.icon } : {}), ...(it.separatorBefore ? { separatorBefore: true } : {}) })),
  });
  return h ? { close: () => h.close(), refresh: () => h.refresh(), get isOpen() { return h.isOpen(); } } : null;
};

const CARRIED_SAID = "这个文件的参考窗是更新的版本存的：原样留着、保存时原样写回，这一版先不显示、也不往里加";

export function createReferenceWindowHost(d: ReferenceWindowHostDeps): ReferenceWindowHost {
  const el = document.createElement("wp-reference-window") as WpReferenceWindow;
  el.className = "ref-window";
  const fileInput = document.createElement("input");
  fileInput.type = "file"; fileInput.multiple = true; fileInput.hidden = true; fileInput.accept = "image/*,audio/*,video/*,.txt,.md,text/plain,text/markdown";
  document.body.append(el, fileInput);

  /** 这份文档带来的那个目录（load 时的样子）。读着的时候、读不了的时候，files() 交回它。 */
  let original: ReferenceFiles = new Map();
  /** 牌组和 original 对上了（读完了，或者本来就是空的）：files() 从牌组编。 */
  let ready = true;
  /** 读不了：original 原样带着，窗不显示这一份。 */
  let carried = false;
  let rev = 0;
  /** 载入的号：读的期间又换了文档 = 那一次作废。 */
  let loadSeq = 0;
  /** 载入期间牌组整个换掉不算人改的。 */
  let applying = false;
  /** 这一页上开过窗（没开过 = 第一次开时放到默认的位置）。 */
  let placed = false;
  let loading: Promise<void> = Promise.resolve();
  let changed: () => void = () => {};

  el.menuPort = menuPort;
  el.setAttribute("no-cloud", "");
  el.labels = {
    load: "导入图片 / 文字 / 视频 / 音频…", paste: "粘贴", oneToOne: "原尺寸", del: "删掉这张", delConfirm: "再点一次删掉", closeWin: "收起参考窗",
    prev: "上一张", next: "下一张", menu: "参考窗菜单", move: "点一下缩成小图标，按住拖动挪位置", resize: "改大小", resizeAria: "改大小",
    moveEarlier: "往前挪", moveLater: "往后挪", jump: "跳到…", kindNames: { image: "图片", text: "文字", audio: "音频", video: "视频" }, linkMissing: "内容不在了",
    play: "播放", pause: "暂停", loop: "循环", rate: "速度", prevFrame: "上一帧", nextFrame: "下一帧",
    ram: "只放内存（不存进文件）", ramMissing: "只在内存里，没存进文件——把这个文件拖进来，或者点 ＋ 重新导入，就补回这里",
    minimize: "缩成小图标", restore: "点一下恢复，按住拖动挪位置",
    lowRes: "打码", lowResOff: "关", lowResMode: "样子", lowResSmooth: "低清", lowResBlocky: "马赛克", lowResGaussian: "模糊",
  };
  const syncFloor = (): void => { el.topFloor = d.topFloor(); el.bottomFloor = 0; if (el.open) el.reclamp(); };
  // 摆在哪的下限只有 topFloor 一条（总接线从窗口系统 ui/float-host.ts 递）：库缺省的左、上各 96（画画软件的布局）在三维里是一堵看不见的墙——
  // 拖的时候不拦、存了再开被推回 (96, 96)（user 2026-12-10「位置避让出过一次空气墙的glitch」）。库 0.6.2 起能改。
  el.placeFloor = { left: 0, top: 0 };
  syncFloor();   // 第一次灌位置之前就要有三维的 topFloor（以前等到开窗、视口变了才设，第一次摆用的是库的缺省 60）
  window.addEventListener("resize", syncFloor);

  el.deck.onChange((what) => {
    if (applying) return;
    if (what.type === "cards") { rev++; changed(); }
  });
  // 「要不要开着」由宿主记（wanted）；开关（参考窗库的 open）由窗口系统经 show 拨（2026-12-13 窗口系统整顿：一扇窗只有一个拨开关的人）。
  // 库的 open 由程序设时不发事件，只有人点了参考窗自己的 × 才发 openchange：收到 = 人关的。
  let wanted = false, tell: (w: boolean) => void = (w) => show(w);
  /** 被窗口系统先藏起的那一刻收没收成小图标（库关窗时会把小图标还原成整窗）。 */
  let minimizedWhenHidden = false;
  function show(on: boolean): void {
    if (on === el.open) return;
    if (on) { if (!placed) el.rect = d.defaultRect(); el.open = true; placed = true; if (minimizedWhenHidden) el.minimized = true; minimizedWhenHidden = false; syncFloor(); }
    else { minimizedWhenHidden = el.minimized; el.open = false; }
  }
  const setWanted = (w: boolean): void => { wanted = w; tell(w); if (!w) minimizedWhenHidden = false; };   // 人不要它开着了：再开 = 整窗（照库原来的规矩）
  el.addEventListener("openchange", () => { if (el.open) { placed = true; syncFloor(); } else { setWanted(false); d.focusCanvas(); } changed(); });
  // 挪了、改了大小、收起 / 恢复、换了打码：窗的样子变了（存进视图；不动 rev，不算改过文档。2026-12-09）
  for (const ev of ["rectchange", "minimizechange", "lowreschange"]) el.addEventListener(ev, () => changed());

  // 取色：库读自己画布上的像素、发事件；颜色写到哪归接的人（2026-12-17）
  let onColor: ((color: string | null, done: boolean) => void) | null = null, picked: string | null = null;
  el.addEventListener("colorpickstart", () => { picked = null; });
  el.addEventListener("colorpick", (e) => { picked = ((e as CustomEvent).detail as { hex: string | null }).hex; onColor?.(picked, false); });
  el.addEventListener("colorpickend", () => onColor?.(picked, true));

  // ＋ 菜单、粘贴、拖放
  el.addEventListener("requestload", () => { fileInput.value = ""; fileInput.click(); });
  fileInput.addEventListener("change", () => { const files = [...(fileInput.files ?? [])]; if (files.length) void importFiles(files); });
  el.addEventListener("requestpaste", () => { void pasteFromClipboard(); });
  /** 刚认出「粘贴」那一下键：紧跟着的 paste 事件归这扇窗。 */
  let pasteMine = false;
  window.addEventListener("paste", (e) => {
    if (!pasteMine) return;
    pasteMine = false;
    const cd = e.clipboardData; if (!cd) return;
    e.preventDefault(); e.stopPropagation();
    const files = [...cd.files];
    if (files.length) { void importFiles(files); return; }
    const text = cd.getData("text/plain");
    if (text.trim()) { void addText(text); return; }
    d.error("剪贴板里没有图片或文字");
  }, true);
  // 拖到窗上的文件归窗：不往上传（整页的拖入 = 打开文档，在 src/app/document-page.ts）
  el.addEventListener("dragover", (e) => { if (e.dataTransfer && Array.from(e.dataTransfer.types).includes("Files")) { e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect = "copy"; } });
  el.addEventListener("drop", (e) => { const files = [...(e.dataTransfer?.files ?? [])]; if (!files.length) return; e.preventDefault(); e.stopPropagation(); void importFiles(files); });
  el.addEventListener("notice", (e) => {
    const n = (e as CustomEvent).detail as { level: string; code: string; name?: string; message: string };
    d.error(n.code === "decode-failed" ? `这个浏览器打不开这张${n.name ? `：${n.name}` : ""}` : `参考窗：${n.message}`);
  });

  async function importFiles(files: File[]): Promise<void> {
    await loading;
    if (carried) { d.error(CARRIED_SAID); return; }
    const r = await el.importFiles(files, { kinds: KINDS, ask: (q) => d.askImport(q), askAbove: { image: ASK_ABOVE, text: ASK_ABOVE, audio: ASK_ABOVE, video: ASK_ABOVE }, ramAbove: ASK_ABOVE });
    for (const k of r.skipped) {
      if (k.why === "unsupported") d.error(`认不出：${k.name}（参考窗收图片、文字、视频和音频）`);
      else if (k.why === "failed") d.error(`没加上：${k.name}（${k.message ?? "出错了"}）`);
    }
    const said = [r.added.length ? `加了 ${r.added.length} 张` : "", r.filled.length ? `补回 ${r.filled.length} 张（只放内存的空位）` : "", ...r.notes].filter(Boolean);
    if (r.added.length || r.filled.length) { open(); d.info(`参考窗：${said.join("；")}`); }
  }
  async function addText(text: string): Promise<void> {
    await loading;
    if (carried) { d.error(CARRIED_SAID); return; }
    el.addText(text, { name: "" });
    open();
  }
  async function pasteFromClipboard(): Promise<void> {
    try {
      for (const it of await navigator.clipboard.read()) {
        const img = it.types.find((x) => x.startsWith("image/"));
        if (img) { await importFiles([new File([await it.getType(img)], `粘贴.${img.split("/")[1] ?? "png"}`, { type: img })]); return; }
        if (it.types.includes("text/plain")) { const text = await (await it.getType("text/plain")).text(); if (text.trim()) { await addText(text); return; } }
      }
      d.error("剪贴板里没有图片或文字");
    } catch {
      try { const text = await navigator.clipboard.readText(); if (text.trim()) { await addText(text); return; } } catch { /* 浏览器不给读 */ }
      d.error("读不了剪贴板：鼠标停在参考窗上，再按 Ctrl / ⌘+V");
    }
  }
  /** 开窗（已经开着 = 不动）。 */
  function open(): void {
    if (!wanted) setWanted(true);
  }

  return {
    load(files) {
      const my = ++loadSeq;
      original = new Map(files); carried = false; ready = false;
      applying = true;
      try { el.deck.clear(); } finally { applying = false; }
      if (!original.size) { ready = true; loading = Promise.resolve(); changed(); return; }
      loading = (async () => {
        try {
          const decoded = await decodeDeck({ app: APP, knownKinds: KINDS, getFile: (p) => { const b = original.get(p); return b ? new Blob([b as BlobPart], { type: mimeForName(p) }) : null; } });
          if (my !== loadSeq) return;
          applying = true;
          try { el.deck.restore(decoded); } finally { applying = false; }
          ready = true;
          if (decoded.verdict === "newer-minor") d.info("这个文件的参考窗是更新的版本存的：这一版没有的功能保存时不丢，只是看不到");
        } catch (e) {
          if (my !== loadSeq) return;
          carried = true;
          if (wanted) setWanted(false);
          if (e instanceof DeckManifestTooNewError) d.error(`这个文件的参考窗是更新的版本存的（参考清单第 ${e.fileVersion} 版，这一版认到第 ${e.libVersion} 版）：原样留着、保存时原样写回，这里先不显示`);
          else d.error(`参考窗读不出来：${(e as Error).message}（字节原样留着、保存时原样写回）`);
        }
        changed();
      })();
      changed();
    },
    async files() {
      if (carried || !ready) return original;
      const out = new Map<string, Uint8Array>();
      const encoded = [...encodeDeck(el.deck.snapshot(), { app: APP })];   // 牌组是叫的这一刻的样子；下面只是把 Blob 变成字节
      if (encoded.length === 1 && el.deck.size === 0) return out;           // 空牌组不写这个目录（只剩一张空的清单 = 不写）
      for (const [path, blob] of encoded) out.set(path, new Uint8Array(await blob.arrayBuffer()));
      return out;
    },
    rev: () => rev,
    onChange(fn) { changed = fn; },
    look: () => ({ open: wanted, rect: placed ? { ...el.rect } : null, minimized: wanted && !el.open ? minimizedWhenHidden : el.minimized, lowRes: el.lowRes, lowResMode: el.lowResMode }),
    restore(s) {
      if (s.rect) { el.rect = s.rect; placed = true; }
      el.minimized = s.minimized;
      el.lowRes = s.lowRes;
      if ((REF_LOW_RES_MODES as readonly unknown[]).includes(s.lowResMode)) el.lowResMode = s.lowResMode as RefLowResMode;
      const on = s.open && !carried;
      setWanted(on);
      syncFloor();
    },
    toggle() {
      if (carried) { d.error(CARRIED_SAID); return; }
      if (wanted) setWanted(false); else open();
    },
    isOpen: () => wanted,
    show,
    bindSwitch(set) { tell = set; },
    act(action, repeat) {
      const cur = el.deck.current;
      if (action === "reference.paste") { pasteMine = true; setTimeout(() => { pasteMine = false; }, PASTE_WAIT_MS); return "browser"; }
      if (carried || !cur) return null;
      if (action === "reference.play") { if (cur.kind !== "audio" && cur.kind !== "video") return null; if (!repeat) el.togglePlay(); return "taken"; }
      if (cur.kind !== "video") return null;
      if (action !== "reference.nextFrame" && action !== "reference.prevFrame") throw new Error(`reference window: no action ${action}`);
      el.stepFrame(action === "reference.nextFrame" ? 1 : -1);
      return "taken";
    },
    sampling(on) { el.toggleAttribute("pick", on); },
    onColor(fn) { onColor = fn; },
    count: () => (carried ? 0 : el.deck.size),
    importFiles,
    el,
  };
}
