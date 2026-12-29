// src/user-space/interaction/command-say.ts —— 命令说的话 → 提示行的一句话。全仓只有这一张对照表（UX 表第 33 件）。
// created 2026-12-01 by Claude Fable 5.2。原来有三份：src/app/context-popup.ts 的 sayAfter、src/app/key-actions.ts 各个动作里、src/app/boot.ts 的扩缩选。
// 规矩（UX 表第 5 件）：命令说了「没做成 / 什么都没变」，照实说，不报菜单名装作做成了。认不出的代号原样带上。
import { uiText } from "../../controller/ui-language.ts";
import { paintFollowedText, withoutPaintFollowed } from "../tools/paint-followed.ts";
/** 命令说的一句话：代号 + 这个代号自己带的几栏（need、kind……）。 */
export interface Said { readonly code: string }

const KIND_TEXT: Readonly<Record<string, string>> = { point: uiText("点", "Vertex"), edge: uiText("边", "Edge"), face: uiText("面", "Face"), element: "点、边或面" };

/**
 * 跑完一步之后提示行说什么。
 * ran = 这一步有没有跑命令（一条都没有 = 当作没变）；done = 做成了说的那一句（不给 = label）；unchanged = 「选区没有变」那一种的另一个说法。
 */
export function sayAfterCommands(label: string, comments: readonly Said[], o: { readonly ran?: boolean; readonly done?: string; readonly unchanged?: string } = {}): string {
  // 改了面之后画跟没跟上（paint.faces_changed，2026-12-28）：别的话照旧说，这半句接在后面
  const paint = paintFollowedText(comments), text = sayRest(label, withoutPaintFollowed(comments), o);
  return paint ? `${text}；${paint}` : text;
}
function sayRest(label: string, comments: readonly Said[], o: { readonly ran?: boolean; readonly done?: string; readonly unchanged?: string }): string {
  const said = comments.map((c) => c.code);
  if (o.ran === false || said.includes("selectionUnchanged")) return o.unchanged ?? `${label}：选区没有变`;
  if (said.includes("startNotSelected")) return `${label}：这一个没有选着`;
  if (said.includes("noActiveSelection")) return `${label}：没做，没有 Active Selection（先点选一个当起点）`;
  const few = comments.find((c) => c.code === "tooFewElements") as (Said & { readonly need?: unknown; readonly kind?: unknown }) | undefined;
  if (few) return `${label}：没做，要选至少 ${String(few.need)} 个${KIND_TEXT[String(few.kind)] ?? String(few.kind)}`;
  // 清理没人用的（asset.delete_orphans，2026-12-17）：名单里有一样在用、或者有看不见的引用 = 整条不做
  if (said.includes("notOrphan")) return `${label}：没做，名单里有一样现在有人用了`;
  if (said.includes("unreadableData")) return `${label}：没做，文件里有这个程序读不了的数据，可能指着它们`;
  // 桥接（mesh.bridge_edge_loops，2026-12-16）：圈不干净整条不做
  if (said.includes("bridge.forkedLoop")) return `${label}：没做，选区的外沿有分叉（有两块只碰着一个角，或者多选了边），分不清哪一圈`;
  if (said.includes("bridge.mixedOpenClosed")) return `${label}：没做，开口的和闭合的混着选了，连不起来`;
  if (said.includes("bridge.needTwoLoops")) return `${label}：没做，要选两圈边，或者两片不挨着的面`;
  const odd = comments.find((c) => c.code === "bridge.pairsNeedEven") as (Said & { readonly loops?: unknown }) | undefined;
  if (odd) return `${label}：没做，选了 ${String(odd.loops)} 圈，旁边还有面，只能两两成对，要双数`;
  const none = comments.find((c) => c.code === "bridgeNoNewFaces") as (Said & { readonly removed?: unknown }) | undefined;
  if (none) return `${label}：没有新面，两头之间本来就有面${Number(none.removed) ? `；只挖掉了选着的 ${String(none.removed)} 张面` : ""}`;
  if (said.includes("nothingToMerge")) return `${label}：没有能合并的点，什么都没变`;
  // 加列时没写继承规则，照默认继承规则表补上了（文件协议收尾，2026-12-04）：披露补的是什么
  const filled = comments.find((c) => c.code === "inheritDefaulted") as (Said & { readonly domain?: unknown; readonly column?: unknown; readonly merge?: unknown; readonly grown?: unknown; readonly differ?: unknown; readonly interpolation?: unknown }) | undefined;
  // 没写 default_value，照类型补上了（列的默认值工单第 1 刀，2026-12-17）：接在继承规则那一句后面，只有它时自己一句
  const empty = comments.find((c) => c.code === "defaultValueDefaulted") as (Said & { readonly domain?: unknown; readonly column?: unknown; readonly default_value?: unknown }) | undefined;
  const emptySaid = empty ? `没写 default_value（凭空时填什么），照类型补上了（${String(empty.default_value)}）` : "";
  if (filled) return `${label}：列 ${String(filled.domain)}.${String(filled.column)} 没写继承规则，照默认补上了（merge ${String(filled.merge)}、grown ${String(filled.grown)}、differ ${String(filled.differ)}、interpolation ${String(filled.interpolation)}）${empty ? `；${emptySaid}` : ""}`;
  const interp = comments.find((c) => c.code === "interpolationDefaulted") as (Said & { readonly domain?: unknown; readonly column?: unknown; readonly interpolation?: unknown }) | undefined;
  if (interp) return `${label}：列 ${String(interp.domain)}.${String(interp.column)} 的继承规则没写 interpolation，照默认补上了（${String(interp.interpolation)}）${empty ? `；${emptySaid}` : ""}`;
  if (empty) return `${label}：列 ${String(empty.domain)}.${String(empty.column)} ${emptySaid}`;
  // 对 Selection 的指令（selection.*）：选着的图元这种几何没有这条指令，没动，别的照做了（部件引擎工单第 5 刀）
  if (said.includes("notSupported")) return `${o.done ?? label}（选着的点、边、面没有这个功能，没动）`;
  // 改原点（part.set_origin，部件引擎工单第 8 刀）：世界里不动做不到的三种，都没做
  if (said.includes("notPlaced")) return `${label}：没做，没有部件摆着这个定义（场景的根），挪了原点世界里的东西会动`;
  if (said.includes("usedOutsideParts")) return `${label}：没做，除了部件清单还有别的地方指着这个定义，那里看到的会动`;
  // 原点复位、应用缩放（2026-12-06）：缩放有 0、带镜像 = 没做
  if (said.includes("zeroScale")) return `${label}：没做，这一份的缩放有 0，算不回去`;
  if (said.includes("mirrored")) return `${label}：没做，这一份是镜像的（缩放有负的），镜像还不能烘进几何`;
  if (said.includes("wouldShear")) return `${label}：没做，有部件和缩放的轴斜着，缩放不均匀会把它拉歪（斜切），摆放存不了`;
  if (said.includes("noGeometryCommand")) return `${label}：没做，这种几何还不能整份${label === "炸开" ? "抄出来" : uiText("挪", "Nudge")}`;
  // 炸开、做成组件（部件引擎工单第 10 刀）：世界里不动做不到 = 没做；外面这一层放不下这种几何 = 做了，几何装进了新建的子物体
  if (said.includes("cannotKeepPlace")) return `${label}：没做，有部件到了那一层要带切变或者镜像才能留在原地，摆放存不了`;
  // 合并进这个（part.join，2026-12-06）：被合并的那几份摆的就是留下的这一份的定义、或者它在里面 = 会摆出圈
  if (said.includes("wouldLoop") && label === "顶替父物体") return `${label}：没做，父物体里别的地方也摆着这一个，换了会绕成圈`;
  if (said.includes("needOnePart")) return `${label}：没做，要只选着一个部件`;
  const shared = comments.find((c) => c.code === "sharedDefinitionsChanged") as (Said & { readonly count?: unknown }) | undefined;
  if (shared) return `${o.done ?? label}（这两个定义别处还摆着 ${String(shared.count)} 份，那里跟着变了）`;
  if (said.includes("wouldLoop")) return `${label}：没做，要合并的部件里摆着留下的这一个，合并了会摆出圈`;
  // 应用修改器（modifier.apply，修改器工单第 5 刀，2026-12-08）：做不了的几种
  if (said.includes("modifierOff")) return `${label}：没做，这个修改器关着，没有算出来的可以写`;
  if (said.includes("modifierNotRun")) return `${label}：没做，这个修改器现在不算`;
  if (said.includes("propertyOnlyOnDefinition")) return `${label}：没做，这一样只认定义上的（比如修改器），写在这一份部件上不起作用；要这一份不一样，先做成唯一`;   // 2026-12-09
  if (said.includes("modifierAlreadyThere")) return `${label}：没挪，它已经在那个位置上了`;
  if (said.includes("cannotReplace") || said.includes("columnNotDeclared")) return `${label}：没做，算出来的写不回这份几何`;
  // 画跟着面到另一个定义（paint.faces_arrived，绘制工单第 30 刀，2026-12-13）：整条没做的两种
  // 改分辨率（paint.resample、paint.scale_atlas，绘制工单第 89 刀）
  const big = comments.find((c) => c.code === "canvasTooBig") as (Said & { readonly width?: unknown; readonly height?: unknown }) | undefined;
  if (big) return `${label}：画布会变成 ${String(big.width)} × ${String(big.height)}，太大了`;
  const hold = comments.find((c) => c.code === "canvasCannotHold") as (Said & { readonly width?: unknown; readonly height?: unknown; readonly most?: unknown }) | undefined;
  if (hold) return `${label}：没做，画布会变成 ${String(hold.width)} × ${String(hold.height)}，一边最多 ${String(hold.most)}，存不了`;
  if (said.includes("densityScaleNotFound") || said.includes("densityScaleNotRight")) return `${label}：没做，贴图密度的倍数那一列不在，或者有面的倍数不是正数`;
  if (said.includes("densityScaleManual")) return `${label}：没做，这个 UV map 是手动的，不自动铺`;
  const coarser = comments.find((c) => c.code === "paintCoarser") as (Said & { readonly count?: unknown }) | undefined;
  if (coarser) return `${o.done ?? label}：${String(coarser.count)} 张面的画变粗了，丢了的细节撤销可以回来`;
  if (said.includes("noFacesWithUvs")) return `${label}：没有一张面铺了 UV，没有可缩放的`;
  if (said.includes("needImageGuids")) return `${label}：没做，画要跟着面过去、那一边要新建图，新图的 GUID 没给够`;
  if (said.includes("imageNotReady")) return `${label}：没做，有一张图还没解开，画没法跟着面过去（等它解开再试）`;
  const col = comments.find((c) => c.code === "columnMismatch") as (Said & { readonly table?: unknown; readonly column?: unknown }) | undefined;
  if (col) return `${label}：没做，两边的列 ${String(col.table)}.${String(col.column)} 声明不一样，不替人换算`;
  if (said.includes("geometryWentIntoChild")) return `${o.done ?? label}（这一层放不下这种几何，装进了新建的子物体）`;
  // 分出来（mesh.separate，2026-12-06）：选着的点、边整个围住的面、边一起带上了 = 披露带了几个（user 12-06：「整张被围住才带上」）
  const cameF = comments.find((c) => c.code === "facesCameAlong") as (Said & { readonly count?: unknown }) | undefined, cameE = comments.find((c) => c.code === "edgesCameAlong") as (Said & { readonly count?: unknown }) | undefined;
  if (cameF || cameE) return `${o.done ?? label}（被选着的围住的${[cameF ? ` ${String(cameF.count)} 张面` : "", cameE ? ` ${String(cameE.count)} 条边` : ""].filter((x) => x).join("、")}一起带上了）`;
  // 并掉了几个点（合并、按距离合并、炸开之后的自动焊接；2026-12-07，user：「能预览看见有多少个点被合并」）；自动焊接没做 = 说为什么
  const mergedN = comments.filter((c) => c.code === "merged").reduce((n, c) => n + Number((c as Said & { readonly count?: unknown }).count ?? 0), 0);
  if (said.includes("weldSkipped")) return `${o.done ?? label}（没焊：这种几何不能焊）`;
  if (mergedN > 0 && said.every((c) => c === "merged" || c === "rowsGivenTwice")) return `${o.done ?? label}（并掉了 ${mergedN} 个点）`;
  // 沿坐标面切开（mesh.bisect，2026-12-08；「加对称」那一下先切开、清掉不留的那一半）：切了多少、清掉多少说出来；夹在坐标面上的挪动（pointsClipped）说有几下
  const cut = comments.find((c) => c.code === "bisected") as (Said & { readonly cutEdges?: unknown; readonly cutFaces?: unknown; readonly goneFaces?: unknown; readonly goneEdges?: unknown; readonly gonePoints?: unknown }) | undefined;
  const clippedN = comments.filter((c) => c.code === "pointsClipped").reduce((n, c) => n + Number((c as Said & { readonly count?: unknown }).count ?? 0), 0);
  const tail = [
    cut ? `沿镜像面切开了 ${String(cut.cutEdges)} 条边、${String(cut.cutFaces)} 张面，清掉了另一半的 ${String(cut.goneFaces)} 张面、${String(cut.goneEdges)} 条边、${String(cut.gonePoints)} 个点` : "",
    clippedN ? `${clippedN} 个点被留在了镜像面上` : "",
    // 新造的几何落到镜像面不留的那一侧（2026-12-09，试行）：整块在那一侧 = 翻到存着的那一半（看到的不变）；跨着面 = 沿面切开、清掉那一侧
    ...comments.filter((c) => c.code === "bornKeptSide").map((c) => { const b = c as Said & { readonly mirrored?: unknown; readonly cut?: unknown; readonly goneFaces?: unknown };
      return [Number(b.mirrored) ? `新造的 ${String(b.mirrored)} 个点落在另一半，翻到了存着的那一半` : "", Number(b.cut) ? `新造的几何跨着镜像面，沿面切开，清掉了另一半的 ${String(b.goneFaces)} 张面` : ""].filter((x) => x).join("；"); }),
    // 画跟着面到了另一个定义（绘制工单第 30 刀）：披露图层配上了几层、新建了几层；有画没跟过去 = 说是哪一种
    ...(() => {
      const carried = comments.filter((c) => c.code === "paintCarried") as readonly (Said & { readonly matched?: unknown; readonly created?: unknown; readonly differing?: unknown })[];
      if (!carried.length) return [];
      const sum = (k: "matched" | "created" | "differing"): number => carried.reduce((n, c) => n + Number(c[k] ?? 0), 0);
      const m = sum("matched"), n = sum("created"), d = sum("differing");
      return [`画跟着面过去了${m ? `，并进现成的图层 ${m} 层` : ""}${n ? `，新建图层 ${n} 层` : ""}${d ? `（其中 ${d} 层两边设置不一样，照留下那一边的）` : ""}`];
    })(),
    ...comments.filter((c) => c.code === "paintNotCarried").map((c) => {
      const r = String((c as Said & { readonly reason?: unknown }).reason);
      return r === "otherUvMap" ? "有一种画两边照的不是同一个 UV map，没跟过去" : r === "uvMapNotThere" || r === "uvMapNotPixels" ? "有画照的 UV map 在那一边用不了，没跟过去" : "那一边的 UV map 是手动的，现成的图没动";
    }),
  ].filter((x) => x).join("；");
  const other = said.filter((c) => c !== "rowsGivenTwice" && c !== "merged" && c !== "bisected" && c !== "nothingToBisect" && c !== "pointsClipped" && c !== "bornKeptSide" && c !== "paintCarried" && c !== "paintNotCarried");
  if (other.length) return `${label}（${[...other, ...(tail ? [tail] : [])].join("、")}）`;
  return tail ? `${o.done ?? label}（${tail}）` : o.done ?? label;
}
