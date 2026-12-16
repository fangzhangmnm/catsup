// .ora 布局归一化：把任何历史布局的 entry 表变成**当前布局**（format 4），读端从此只认一种形状。
// created 2026-09-29 by Claude Fable 5.1（持久化立宪，user 同日「weebpaint升级同意」；机制照 CatsUp 契约 §7）
//
// 这是 ora.ts 读端过去散着的 20 处兼容分支（dualRead / 单张兜底 / 根目录 mp4 …）收拢成的一张表。
// 纯函数：进一张 { 路径 → 字节 } 表，出一张新表 + 做了哪些搬动（给日志）。不读写文件，不碰 DOM。
// 幂等：当前布局的文件跑一遍什么都不动。
//
// 为什么是「归一化」不是「按版本号链式升级」：WeebPaint 的历史布局从来没严格按版本走——format 2 的文件里
//   仍可能留着根目录的 timelapse.mp4（2026-08-30 整改批明说「旧 entry 追溯搬家不迁」）。所以布局这一层
//   用「旧路径 → 新路径」的条件搬动，任何文件跑一遍都安全；JSON 子结构（desk / 清单）才用严格的版本链。
//
// 当前布局（format 4；改动布局必须按 CLAUDE.md「ora 布局变更纪律」上报 + 附目录表）：
//   mimetype · stack.xml · mergedimage.png · data/<guid>.png（ORA 4 工单第 3 刀起；之前的画是 data/layer<id>.png，照 stack.xml 里写的 src 读）
//   `.weebpaint/` 一家一个文件夹（ORA 4 工单第 5 刀，user 12-14「可以」；`.weebpaint/` 只放不是画的东西）：
//   .weebpaint/timelapse/timelapse.mp4 · .weebpaint/timelapse/timelapse.json  ← 录像
//   .weebpaint/references/manifest.json · .weebpaint/references/r<i>.<ext>    ← 参考窗（@internal/reference-window 的目录契约）
//   .weebpaint/workbench/editor-state.json                                    ← desk（format 3 起不再含 refPanels）
//   Thumbnails/thumbnail.png
//   webpaint/state.json                                                       ← 旧轨（v0.8.21 停写；只读，原样留着）

export type EntryMap = Record<string, Uint8Array>;

export const REFERENCES_DIR = ".weebpaint/references";
export const REFERENCES_MANIFEST = `${REFERENCES_DIR}/manifest.json`;
/** `.weebpaint/` 下这一版自己写的三个文件的路径（format 4；路径只在这里写一次，ora.ts 的读和写都用它）。 */
export const DESK_PATH = ".weebpaint/workbench/editor-state.json";
export const TIMELAPSE_MP4_PATH = ".weebpaint/timelapse/timelapse.mp4";
export const TIMELAPSE_JSON_PATH = ".weebpaint/timelapse/timelapse.json";
/** format ≤3 时这三个文件的路径（读认老名字，写只写新名字；下面 ⑤）。 */
const DESK_PATH_V3 = ".weebpaint/editor-state.json";
const TIMELAPSE_MP4_PATH_V3 = ".weebpaint/timelapse.mp4";
const TIMELAPSE_JSON_PATH_V3 = ".weebpaint/timelapse.json";

export interface NormalizedLayout {
  files: EntryMap;
  /** 做了哪些搬动（人话，给日志）。空 = 文件本来就是当前布局。 */
  migrated: string[];
}

const enc = new TextEncoder(), dec = new TextDecoder("utf-8");
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);

export function normalizeLayout(input: EntryMap): NormalizedLayout {
  const files: EntryMap = { ...input };
  const migrated: string[] = [];
  const move = (from: string, to: string): boolean => {
    if (!(from in files) || to in files) return false;
    files[to] = files[from];
    delete files[from];
    migrated.push(`${from} → ${to}`);
    return true;
  };

  // ① 点目录改名（2026-08-20「新写旧读」）：.webpaint/… → .weebpaint/…
  for (const p of Object.keys(files)) {
    if (p.startsWith(".webpaint/")) move(p, ".weebpaint/" + p.slice(".webpaint/".length));
  }
  // ② timelapse.mp4 从根目录搬进 .weebpaint/（format 2 起与 json 团圆）
  move("timelapse.mp4", TIMELAPSE_MP4_PATH_V3);

  // ③ 参考清单独立成文件（format 3）：desk（editor-state.json）里的 refPanels → references/manifest.json
  //    清单本身的形状不动（键名 index / items / kind / src / vp 就是库的 v1 清单，缺 version 当 v1）。
  if (!(REFERENCES_MANIFEST in files) && DESK_PATH_V3 in files) {
    const parsed = parseJson(files[DESK_PATH_V3]);
    if (isObj(parsed) && isObj(parsed.refPanels)) {
      const manifest = parsed.refPanels;
      if (Array.isArray(manifest.items) && manifest.items.length > 0) {
        files[REFERENCES_MANIFEST] = enc.encode(JSON.stringify(manifest));
        migrated.push(`editor-state.json#refPanels → ${REFERENCES_MANIFEST}`);
      }
      delete parsed.refPanels;
      files[DESK_PATH_V3] = enc.encode(JSON.stringify(parsed));
    }
  }

  // ④ 单张参考（format ≤1）：weebpaint/reference.png 或更老的 webpaint/reference.png → 一张卡的清单
  //    视口：老 desk 的 refPanel.viewport 若不是默认值（从没动过）就带上，否则留空让窗口打开时自适应。
  if (!(REFERENCES_MANIFEST in files)) {
    const legacy = ["weebpaint/reference.png", "webpaint/reference.png"].find((p) => p in files);
    if (legacy) {
      const dest = `${REFERENCES_DIR}/r0.png`;   // 名字叫 png 未必是 png（历史如此）——消费方按内容嗅探
      files[dest] = files[legacy];
      delete files[legacy];
      const vp = legacyRefViewport(files[DESK_PATH_V3]);
      files[REFERENCES_MANIFEST] = enc.encode(JSON.stringify({ index: 0, items: [{ kind: "image", src: dest, vp }] }));
      migrated.push(`${legacy} → ${dest} + ${REFERENCES_MANIFEST}`);
    }
  }
  // ⑤ `.weebpaint/` 一家一个文件夹（format 4）：三个文件搬进各自的文件夹。只改路径，字节不动、不出提示。
//    排在最后：上面 ②③④ 说的都是 format ≤3 的路径。新旧两个名字都在（这一版不会写出这种文件）= 读新名字的，老名字的那一个没人认领、原样带着。
  move(DESK_PATH_V3, DESK_PATH);
  move(TIMELAPSE_MP4_PATH_V3, TIMELAPSE_MP4_PATH);
  move(TIMELAPSE_JSON_PATH_V3, TIMELAPSE_JSON_PATH);

  // 两张旧单张同时存在（理论上不会）：剩下那张没人认领，原样留在表里；2026-12-15 起（ORA 4 工单第 2 刀）没人认领的 entry 原路径原样带着，它跟着文件走。

  return { files, migrated };
}

function parseJson(bytes: Uint8Array | undefined): unknown {
  if (!bytes) return undefined;
  try { return JSON.parse(dec.decode(bytes)); } catch { return undefined; }
}
/** 老 desk 里单张参考的视口：默认单位视口 = 从没动过 → null（打开时 fit，无损）。 */
function legacyRefViewport(deskBytes: Uint8Array | undefined): { tx: number; ty: number; scale: number; rot: number } | null {
  const d = parseJson(deskBytes);
  const v = isObj(d) && isObj(d.refPanel) && isObj(d.refPanel.viewport) ? d.refPanel.viewport : null;
  if (!v) return null;
  const { tx, ty, scale, rot } = v as Record<string, unknown>;
  if (![tx, ty, scale, rot].every((n) => typeof n === "number" && Number.isFinite(n))) return null;
  const moved = tx !== 0 || ty !== 0 || scale !== 1 || rot !== 0;
  return moved ? { tx: tx as number, ty: ty as number, scale: scale as number, rot: rot as number } : null;
}
