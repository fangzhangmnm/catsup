// painting-workpiece —— PaintingWorkpiece（ADR-0008 §3；T2 起步、T3b 长出树模式）。
// 目标终态（提案 .h）：layerTree/layerTiles/selection/floatLayer/pendingFill/persp (recorded)
// + referenceGallery/palette (silent) + load()/exportData()。
//
// 两种形态（迁移期并存，cutover 后只剩树模式）：
//   - host 模式（T2 app 现状）：tile substrate 经外部 TilesHost 解析（doc 树查找）；layerTree = null。
//   - 树模式（T3b）：opts.tree 给出出生尺寸 → 内建 LayerTree + 树背 host（pixelsRef → tileset 注册表）；
//     出生 = 单空叶 doc；内容经 load(data) 令牌灌入。
//
// load = 令牌写（ADR-0008 §3）：解码器产 plain data（PaintingData：json 形 + 内联 tile 字节）→
//   挂起 tile 收集（树根记录已携带全部所有权信息）→ loadRoot 换整根 → commit → 清栈 + markSaved。
//   旧 doc 的 tileset 随被清掉的 record（旧根）释放——换文档零手工 dispose。
// exportData = 编码器读口：冻结快照语义（bytes 当场拷出，后续编辑不追写——freezeDocForEncode 的 v2 形）。

import { Workpiece, type WorkpieceOpts, type CollectorComponent } from "./workpiece.ts";
import { LayerTiles, type TilesHost, type Rect } from "./layer-tiles.ts";
import { LayerTree, isGroupNode, isLeafNode, isUnreadableNode, type TreeJson, type TreeNode, type TreeLeaf, type CarriedXml, type StackXmlCarried, type UnreadableStackNode } from "./layer-tree.ts";
import { SelectionComponent } from "./selection-component.ts";
import { FloatLayerComponent } from "./float-component.ts";
import { PendingFill } from "./pending-fill.ts";
import { PerspComponent, type PerspHost } from "./persp-component.ts";
import { LayerPixels } from "../tiles/tile-layer.ts";
import { isGuid, newGuid } from "../../common/guid.ts";
import { SharedPixels } from "./frozen-painting.ts";
import { BackgroundComponent } from "./background-component.ts";
import { isBackgroundColor, type PaintingBackground } from "../../common/painting-background.ts";

// ---- 装载/导出的 plain data（解码器/编码器的唯一交换形；判别同 TreeNode："children" in n）----
/** 节点上带着的（ORA 4 工单第 1 刀；意思见 layer-tree.ts 的 NodeCarried）。都可以没有。 */
interface PaintingDataCarried { carried?: CarriedXml; unknownCompositeOp?: string }
/**
 * 节点的身份（ORA 4 工单第 3 刀）：guid = 文件里的身份；id = 内存里的句柄，不进文件。
 * 两个都可以不给：load 的时候没给 id 的照先后发；没给 guid、给的不是 GUID 的写法、和前面的节点重复的，发新的（exportData 交出来的每个节点都有）。
 */
interface PaintingDataIdentity { id?: number; guid?: string }
export interface PaintingDataLeaf extends PaintingDataCarried, PaintingDataIdentity {
  id?: number; name: string; visible: boolean; opacity: number; mode: string;
  clippingMask: boolean; lockAlpha: boolean;
  /** 是 SharedPixels = 拿着图块的一份（exportShared）：装载时直接共用图块，不拷。 */
  pixels: { readonly rect: Rect; readonly bytes: Uint8ClampedArray } | null;
}
export interface PaintingDataGroup extends PaintingDataCarried, PaintingDataIdentity {
  id?: number; name: string; visible: boolean; opacity: number; mode: string;
  clippingMask: boolean; children: PaintingDataNode[];
}
/** 读不了的节点（ORA 4 工单第 2 刀；意思见 layer-tree.ts 的 TreeUnreadable）。判别："unreadable" in n，先于 "children" in n。 */
export interface PaintingDataUnreadable extends PaintingDataIdentity { unreadable: UnreadableStackNode }
export type PaintingDataNode = PaintingDataLeaf | PaintingDataGroup | PaintingDataUnreadable;
export interface PaintingData {
  width: number; height: number;
  activeId?: number | null;
  referenceLayerId?: number | null;
  nodes: PaintingDataNode[];
  /** <image> 的 xres / yres 原文；没有 = 不写进文件。 */
  xres?: string;
  yres?: string;
  /** <image> 和根 <stack> 上带着的。 */
  stackXmlCarried?: StackXmlCarried;
  /** 背景（ORA 4 工单第 4 刀）：一个颜色、一个眼睛。没有这个键 = 文件里没有背景 = 不显示、没有颜色（load 不猜、不补白）。exportData 交出来的一定有。 */
  background?: PaintingBackground;
}
/** 图层（组里的也算）。 */
export function* leavesOf(nodes: readonly PaintingDataNode[]): Iterable<PaintingDataLeaf> {
  for (const n of nodes) { if ("unreadable" in n) continue; if ("children" in n) yield* leavesOf(n.children); else yield n; }
}
/** 还掉 exportShared 拿着的图块。 */
export function releaseShared(data: PaintingData): void { for (const n of leavesOf(data.nodes)) if (n.pixels instanceof SharedPixels) n.pixels.release(); }
const carriedOf = (n: { carried?: CarriedXml; unknownCompositeOp?: string }): PaintingDataCarried => ({
  ...(n.carried ? { carried: n.carried } : {}),
  ...(n.unknownCompositeOp !== undefined ? { unknownCompositeOp: n.unknownCompositeOp } : {}),
});
const docCarriedOf = (d: { xres?: string; yres?: string; stackXmlCarried?: StackXmlCarried }): { xres?: string; yres?: string; stackXmlCarried?: StackXmlCarried } => ({
  ...(d.xres !== undefined ? { xres: d.xres } : {}),
  ...(d.yres !== undefined ? { yres: d.yres } : {}),
  ...(d.stackXmlCarried ? { stackXmlCarried: d.stackXmlCarried } : {}),
});

/** 无 app（node 测试）时的内存 persp host：只承接快照互换，无 remap 数学。 */
function memoryPerspHost(): PerspHost {
  let data: unknown = null;
  const cp = (v: unknown) => (v == null ? null : JSON.parse(JSON.stringify(v)));
  return { snapshot: () => cp(data), restore: (s) => { data = cp(s); }, remap: () => {} };
}

export class PaintingWorkpiece extends Workpiece {
  readonly layerTiles: LayerTiles;
  readonly layerTree: LayerTree | null;
  readonly selection: SelectionComponent;   // recorded（不持久化，跨 session 清——T4a）
  readonly floatLayer: FloatLayerComponent; // recorded（不持久化，退出前 settle——T4b）
  readonly pendingFill: PendingFill;        // recorded（不持久化；fill 工具期非 null——T4c）
  readonly persp: PerspComponent;           // recorded（持久化去向=desk 文件；记账面=doc 变换 remap——T4d）
  readonly background: BackgroundComponent; // recorded（进文件：stack.xml 的 <image> 上——ORA 4 工单第 4 刀）

  constructor(opts: WorkpieceOpts & {
    host?: TilesHost;
    tree?: { width: number; height: number; maxLeaves?: () => number };
    /** desk persp 配置的读写口（app 接 workbench-state；不传 = 内存 host，纯测试用）。 */
    persp?: PerspHost;
  }) {
    super(opts);
    if (opts.tree) {
      // 树模式：host = pixelsRef 解析（经 layerTree json → tileset 注册表）
      const treeHost: TilesHost = {
        getPixels: (layerId) => {
          const leaf = this.layerTree?.leafById(layerId);
          return leaf ? this.layerTiles.tilesetPixels(leaf.pixelsRef) : null;
        },
        eachLayer: (cb) => {
          this.layerTree?.eachLeaf((leaf) => {
            const lp = this.layerTiles.tilesetPixels(leaf.pixelsRef);
            if (lp) cb(leaf.id, lp);
          });
        },
        replacePixels: (layerId, np) => {
          const leaf = this.layerTree?.leafById(layerId);
          if (leaf) this.layerTiles.swapTilesetPixels(leaf.pixelsRef, np);
        },
      };
      this.layerTiles = new LayerTiles(this, treeHost);
      const ref0 = this.layerTiles.createTileset(new LayerPixels(opts.tree.width, opts.tree.height));
      this.layerTree = new LayerTree({
        wp: this, tiles: this.layerTiles, maxLeaves: opts.tree.maxLeaves,
        initial: {
          nodes: [{ id: 1, guid: newGuid(), name: "Layer 1", visible: true, opacity: 1, mode: "source-over", clippingMask: false, lockAlpha: false, pixelsRef: ref0 }],
          activeId: 1, referenceLayerId: null,
          width: opts.tree.width, height: opts.tree.height,
          xres: "72", yres: "72",   // 新建的画写 72；读进来的画照文件（load 整个换掉）
        },
      });
      this.layerTiles.releaseTileset(ref0);   // json 已收养——净移交
      this.register(this.layerTiles, { undo: "recorded" });
      this.register(this.layerTree, { undo: "recorded" });
    } else {
      if (!opts.host) throw new Error("PaintingWorkpiece: host mode needs opts.host (or pass opts.tree for tree mode)");
      this.layerTiles = new LayerTiles(this, opts.host);
      this.layerTree = null;
      this.register(this.layerTiles, { undo: "recorded" });
    }
    this.selection = new SelectionComponent(this);
    this.register(this.selection, { undo: "recorded" });
    this.floatLayer = new FloatLayerComponent(this);
    this.register(this.floatLayer, { undo: "recorded" });
    this.pendingFill = new PendingFill(this);
    this.register(this.pendingFill, { undo: "recorded" });
    this.persp = new PerspComponent(this, opts.persp ?? memoryPerspHost());
    this.register(this.persp, { undo: "recorded" });
    this.background = new BackgroundComponent(this);   // 出生 = 不显示、没有颜色；新建的画的白色背景由建画的地方给（load 的 data.background）
    this.register(this.background, { undo: "recorded" });
  }

  /** 装载（杀 docRaw/adoptState 的后继）：令牌灌入 → 清栈 → markSaved。 */
  load(data: PaintingData): void {
    const tree = this._requireTree();
    // 先查再开令牌：背景色不是 "#rrggbb" 的写法 = 交错了东西（从文件读来的画在解码时已经分出去了，见 ora-stack-xml.ts）。
    if (data.background?.color !== undefined && !isBackgroundColor(data.background.color)) throw new Error(`PaintingWorkpiece.load: background color is not "#rrggbb" (${String(data.background.color)})`);
    const token = this.begin("load");
    this.layerTiles._suspendCollect(true);   // 树根记录携带全部所有权；tile diff 白收（马上清栈）
    let created: number[] = [];
    try {
      const built = this._buildNodes(data.nodes, data.width, data.height);
      created = built.refs;
      const firstLeaf = (ns: TreeNode[]): number | null => {
        for (const n of ns) {
          if (isLeafNode(n)) return n.id;
          if (isUnreadableNode(n)) continue;
          const r = firstLeaf(n.children); if (r !== null) return r;
        }
        return null;
      };
      tree.loadRoot({
        nodes: built.nodes,
        activeId: data.activeId ?? firstLeaf(built.nodes),
        referenceLayerId: data.referenceLayerId ?? null,
        width: data.width, height: data.height,
        ...docCarriedOf(data),
      });
      this.background.replace(data.background);   // 没给 = 不显示、没有颜色
    } finally {
      for (const r of created) this.layerTiles.releaseTileset(r);   // 新根已收养——净移交
      this.layerTiles._suspendCollect(false);
    }
    token.commit();
    this.undoStack?.clear();   // 旧 doc 根 record 驱逐 → 旧 tileset 全释放（换文档零手工 dispose）
    this.markSaved();
  }

  /** 编码器读口：冻结快照（bytes 当场拷出；空叶 pixels=null）。 */
  exportData(): PaintingData {
    return this._export((n) => {
      const b = this.layerTiles.contentBounds(n.id, true);
      return b ? { rect: b, bytes: this.layerTiles.getRegion(n.id, b.x, b.y, b.w, b.h) } : null;
    });
  }
  /** 同一份数据，像素不拷：每个图层拿着这一刻的图块（SharedPixels）。用完 releaseShared。 */
  exportShared(): PaintingData {
    return this._export((n) => { const lp = this.layerTiles.tilesetPixels(n.pixelsRef); return lp && SharedPixels.of(lp); });
  }
  private _export(pixelsOf: (n: TreeLeaf) => PaintingDataLeaf["pixels"]): PaintingData {
    const tree = this._requireTree();
    const v = tree.view();
    const walk = (ns: readonly TreeNode[]): PaintingDataNode[] => ns.map((n): PaintingDataNode => {
      if (isUnreadableNode(n)) return { id: n.id, guid: n.guid, unreadable: n.unreadable };
      if (isGroupNode(n)) {
        return { id: n.id, guid: n.guid, name: n.name, visible: n.visible, opacity: n.opacity, mode: n.mode, clippingMask: n.clippingMask, ...carriedOf(n), children: walk(n.children) };
      }
      return {
        id: n.id, guid: n.guid, name: n.name, visible: n.visible, opacity: n.opacity, mode: n.mode,
        clippingMask: n.clippingMask, lockAlpha: n.lockAlpha, ...carriedOf(n),
        pixels: pixelsOf(n),
      };
    });
    return {
      width: v.width, height: v.height,
      activeId: v.activeId, referenceLayerId: v.referenceLayerId,
      nodes: walk(v.nodes),
      ...docCarriedOf(v),
      background: this.background.view(),
    };
  }

  // ---- 内部 ----

  private _requireTree(): LayerTree {
    if (!this.layerTree) throw new Error("PaintingWorkpiece: host mode has no layerTree (load/export is a tree-mode capability)");
    return this.layerTree;
  }

  private _buildNodes(nodes: PaintingDataNode[], docW: number, docH: number): { nodes: TreeNode[]; refs: number[] } {
    const refs: number[] = [];
    let auto = 1;
    const usedIds = new Set<number>();
    const collectIds = (ns: PaintingDataNode[]) => {
      for (const n of ns) { if (n.id !== undefined) usedIds.add(n.id); if ("children" in n) collectIds(n.children); }
    };
    collectIds(nodes);
    const nextAuto = () => { while (usedIds.has(auto)) auto++; usedIds.add(auto); return auto; };
    // GUID：一棵树里互不重复。按走法的先后（深度优先、组先于它的子节点），给的是 GUID 的写法而且前面没出现过 = 留着；别的发新的。
    //   从文件读来的画在解码的时候已经处理过重复和没有的（ora.ts，并且报了一句），到这里每个都留着。
    const seenGuids = new Set<string>();
    const guidOf = (n: PaintingDataNode): string => {
      const g = isGuid(n.guid) && !seenGuids.has(n.guid) ? n.guid : newGuid();
      seenGuids.add(g);
      return g;
    };
    const walk = (ns: PaintingDataNode[]): TreeNode[] => ns.map((n): TreeNode => {
      const id = n.id ?? nextAuto();
      const guid = guidOf(n);
      if ("unreadable" in n) return { id, guid, unreadable: n.unreadable };
      if ("children" in n) {
        return { id, guid, name: n.name, visible: n.visible, opacity: n.opacity, mode: n.mode, clippingMask: n.clippingMask, ...carriedOf(n), children: walk(n.children) };
      }
      const lp = new LayerPixels(docW, docH);
      if (n.pixels instanceof SharedPixels && n.pixels.docW === docW && n.pixels.docH === docH) lp.restore(n.pixels.tiles);   // 共用图块：谁先改谁那一块才另开
      else if (n.pixels) lp.putRegion(n.pixels.rect.x, n.pixels.rect.y, n.pixels.rect.w, n.pixels.rect.h, n.pixels.bytes);
      const ref = this.layerTiles.createTileset(lp);
      refs.push(ref);
      return { id, guid, name: n.name, visible: n.visible, opacity: n.opacity, mode: n.mode, clippingMask: n.clippingMask, lockAlpha: n.lockAlpha, ...carriedOf(n), pixelsRef: ref } satisfies TreeLeaf;
    });
    return { nodes: walk(nodes), refs };
  }
}
