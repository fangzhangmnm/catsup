// src/user-space/ui-adapter/view-column.ts —— 新页面右上角那一列 = 一个导航控件（最上面一行视图的三颗钮、视图方块、平移 / 缩放拖柄、缩放到全部；没接的灰着摆出来）。
// created 2026-11-30 by Claude Opus 5.5（那时是 src/app/view-column.ts）。user 11-30：「全量的ui都恢复，没接的先灰调」「锁轴 现在我也在内耗，可以先灰」。
// 2026-12-02（UX 表第 34 件，Claude Fable 5.2）：搬进适配器，改成只认识交互内核和界面之间的抽象接口，不再拿相机：
//   · 视图方块、平移拖柄、缩放拖柄是「可以拖动的控件」（接口上的第四种东西；user 12-02：「那是一个单独的控件类型，不是按钮」「它不是一个命令，而是类似cube一样一个可以拖动的东西」）：
//     按住拖 = drag(控件的 id, 这一下挪了多少)，每挪一下交一次，只交挪动量（user 12-02：「给挪动量更好，更舒服」「球之类的也一样」）。拖了做什么（环绕、平移、缩放，每像素缩放多少）由交互内核定，这里只报。
//     导航球和下面一排是一个东西（这个文件）；它的元件用界面小部件「拖动手柄」src/app/ui/drag-handle.ts（看上去像按钮，实际上是按住拖的东西；user 12-02）。
//   · 视图方块照 display.viewNavigation.cube 画（相机的三个方向和投影，只有数）；那一栏变了才重画。拖柄有哪几个、叫什么、什么图标照 display.viewNavigation.handles。
//   · 控件上点一下的部分照旧是点一项：点轴球 = act(cube.axisTap + 轴球的名字)；空处双击 = act(cube.emptyDoubleTap)；拖柄没拖就松手 = act(那个拖柄的 tap)；
//     缩放到全部是一颗普通的钮：点一下 = act("view.zoomTap")，连点两下 = act("view.zoomScene")。「已经在那个视图 → 翻到对面」在交互内核（src/user-space/interaction/actions.ts）。
//   · 这里判的只有「是点还是拖」「是不是双击」：门槛照老的原样。
// 长什么样、点了做什么照老的 src/app/view-gizmo.ts + 老 main.ts 那一段（老的吃老程序的编辑器、不进编译，不改它）。
// 老的里没搬的：镜像的小方片（对称还没装回来）、步行时点轴球不切视图（步行没接）。
// 对齐的钮（吸附锁钮、锁轴三行）下架了：UX 表第 19 件，user 11-30「对齐的那几个按钮全量sunset。x ray放在最上面，就是从右到左视图设置，xray，参考小窗」；
//   对齐以后上工具仪表盘（设计稿 ai-docs/20261130-interaction-big-picture.md 第六节）。
// 灰着的（摆出来、点不了、悬停说「还没接」）：最上面一行的视图设置、X 光。〔2026-12-10 画风工单第 3 刀接上了：两颗钮照 display.viewSettings 的 xray、button 画，点 = act(那一项的 id)；Claude Opus 5.5〕
// 2026-12-03（Claude Fable 5.2）：第一行最左边 = display.windows 的每一项各一颗钮（参考小窗；开着 = 亮）；那一栏空着 = 照旧摆一颗灰的参考小窗。
import { uiText } from "../../controller/ui-language.ts";
import type { DragControl, InteractionActionItem, InteractionUiInterface } from "../interaction/ui-interface.ts";
import type { AdapterPart } from "./part.ts";
import { iconHtml } from "../../app/ui/icon.ts";
import { VIEW_GIZMO_DRAG_SLOP_PX } from "../../controller/feel.ts";
import { mountDragHandle } from "../../app/ui/drag-handle.ts";
import { hypot, tan } from "../../utilities/exact-math/index.ts";

/** 六个轴球。id = 轴球的名字，接在 cube.axisTap 后面交回给 act。 */
const AXES: readonly { id: string; v: readonly [number, number, number]; color: string; label: string }[] = [
  { id: "+x", v: [1, 0, 0], color: "#d9342b", label: "X" },
  { id: "-x", v: [-1, 0, 0], color: "#d9342b", label: "" },
  { id: "+y", v: [0, 1, 0], color: "#2e8b57", label: "Y" },
  { id: "-y", v: [0, -1, 0], color: "#2e8b57", label: "" },
  { id: "+z", v: [0, 0, 1], color: "#1e6fd9", label: "Z" },
  { id: "-z", v: [0, 0, -1], color: "#1e6fd9", label: "" },
];
/** 视图方块的大小（CSS px）、轴长、轴端小球半径（老的原样）。 */
const SIZE = 96, C = SIZE / 2, LEN = 34, R_POS = 9.5, R_NEG = 7;
/** 点中轴球的距离（方块里的单位）、空处双击的时间和距离（老的原样）。 */
const AXIS_HIT = 14, DOUBLE_TAP_MS = 400, DOUBLE_TAP_PX = 12, ORBIT_SLOP_PX = 3;
const NOT_YET = uiText("还没接", "Unavailable");


const greyBtn = (cls: string, icon: string | null, text: string | null, title: string): HTMLButtonElement => {
  const b = document.createElement("button"); b.type = "button"; b.className = `gizmo-btn ${cls}`; b.disabled = true;
  b.title = `${title}：${NOT_YET}`;
  if (icon) b.innerHTML = iconHtml(icon); else if (text) b.textContent = text;
  return b;
};

export function viewColumnPart(d: { readonly ui: InteractionUiInterface; readonly root: HTMLElement }): AdapterPart {
  const { ui, root } = d, tc = ui.cursor();
  root.replaceChildren();
  // 第一行：从右到左 = 视图设置、X 光、参考小窗（靠右排，所以 DOM 里倒着放）
  /** 一项画成一颗钮：开着 = 亮；点 = 交回 id。 */
  const itemBtn = (cls: string, it: InteractionActionItem): HTMLButtonElement => {
    const b = document.createElement("button"); b.type = "button"; b.className = `gizmo-btn ${cls}${it.state === "on" ? " on" : ""}`;
    b.title = it.hint ? `${it.label}：${it.hint}` : it.label; b.setAttribute("aria-pressed", it.state === "on" ? "true" : "false");
    b.innerHTML = iconHtml(it.icon ?? "icon-missing");
    b.addEventListener("click", () => ui.act(it.id));
    return b;
  };
  const top = document.createElement("div"); top.className = "gizmo-top"; root.appendChild(top);
  const renderTop = (): void => {
    const wins = ui.display.windows.map((w) => itemBtn("gizmo-ref", w)), vs = ui.display.viewSettings;
    top.replaceChildren(...(wins.length ? wins : [greyBtn("gizmo-ref", "picture-in-picture", null, uiText("参考小窗", "Reference"))]), itemBtn("gizmo-xray", vs.xray), itemBtn("gizmo-menu", vs.button));
  };
  renderTop();

  // 视图方块
  const svgNS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("viewBox", `0 0 ${SIZE} ${SIZE}`); svg.setAttribute("class", "gizmo-svg"); svg.setAttribute("aria-label", uiText("视图方向", "View orientation"));
  root.appendChild(svg);

  // 平移 / 缩放拖柄
  const navEl = document.createElement("div"); navEl.className = "gizmo-btns gizmo-nav"; root.appendChild(navEl);
  const mk = (icon: string, cls: string, title: string): HTMLButtonElement => {
    const b = document.createElement("button"); b.type = "button"; b.className = `gizmo-btn ${cls}`; b.title = title; b.innerHTML = iconHtml(icon); navEl.appendChild(b); return b;
  };
  // 拖柄：照 display 交出来的那几个可以拖动的控件摆（样式的类名照 id 的后一段：view.pan → gizmo-pan）
  /** 一个可以拖动的控件接到一个拖动手柄上：每挪一下把挪动量交回接口；没拖就松手 = onTap。 */
  const wire = (el: HTMLElement | SVGElement, c: DragControl, feel: { slopPx: number; carrySlop: boolean; pressedClass?: string }, onTap?: (ev: PointerEvent) => void): void =>
    mountDragHandle(el, { ...feel, onDrag: (dx, dy) => ui.drag(c.id, dx, dy), ...(onTap ? { onTap } : {}) });
  for (const h of ui.display.viewNavigation.handles)
    wire(mk(h.icon ?? "icon-missing", `gizmo-${h.id.split(".").pop()}`, h.label), h, { slopPx: VIEW_GIZMO_DRAG_SLOP_PX, carrySlop: false, pressedClass: "dragging" }, h.tap ? () => ui.act(h.tap!) : undefined);
  // 缩放到全部：一颗单独的钮（UX 表第 32 件，user 11-30「然后需要zoom to fit的实体按钮」）；图标 zoom-fit = 四角取景框 + 中间放大镜（user 2026-12-11「小按钮中间加一个放大镜」）
  // 点一下 = 有选区缩放到选区、没有缩放到这一层；紧接着再点一下 = 缩放到整个场景（user 2026-12-11）。连点自己数（不靠 dblclick：触屏上不一定有）。
  let fitLast = -Infinity;
  mk("zoom-fit", "gizmo-fit", uiText("点一下：缩放到选区，没有选中的就缩放到这一层（Shift+Z）；点两下：缩放到整个场景", "Click to frame selection or level (Shift+Z). Double click to frame all")).addEventListener("click", (ev) => {
    const again = ev.timeStamp - fitLast < DOUBLE_TAP_MS;
    fitLast = again ? -Infinity : ev.timeStamp;
    ui.act(again ? "view.zoomScene" : "view.zoomTap");
  });

  // ---------- 视图方块：画 ----------
  /** 一个世界方向 → 方块里的点 + 深度（正 = 远）。透视 = 方块自己一块小屏幕、自己在正中（老的原样）。 */
  const projectVec = (x: number, y: number, z: number): { x: number; y: number; depth: number } => {
    const cam = ui.display.viewNavigation.cube, r = cam.right, u = cam.up, f = cam.forward;
    const cx = x * r[0] + y * r[1] + z * r[2], cy = x * u[0] + y * u[1] + z * u[2], cz = x * f[0] + y * f[1] + z * f[2];
    if (cam.projection !== "persp") return { x: C + LEN * cx, y: C - LEN * cy, depth: cz };
    const D = (C / LEN) / tan(cam.fovY / 2), k = D / Math.max(0.2, D + cz);
    return { x: C + LEN * cx * k, y: C - LEN * cy * k, depth: cz };
  };
  const project = () => AXES.map((a) => ({ a, ...projectVec(a.v[0], a.v[1], a.v[2]) })).sort((p, q) => q.depth - p.depth);   // 远的先画
  /** 方框裁到轴端小球最远能到的地方（老的 fitBox 原样）。 */
  let boxR = C, boxFov = NaN;
  const fitBox = (): void => {
    const fov = ui.display.viewNavigation.cube.fovY;
    if (fov === boxFov) return;
    boxFov = fov;
    const D = (C / LEN) / tan(fov / 2);
    boxR = D * D > 1.05 ? Math.min(C, Math.max(LEN, LEN / Math.sqrt(1 - 1 / (D * D))) + R_POS + 1) : C;
    svg.setAttribute("viewBox", `${C - boxR} ${C - boxR} ${2 * boxR} ${2 * boxR}`);
    root.style.setProperty("--gizmo-w", `${2 * boxR}px`);
  };
  const renderCamera = (): void => {
    fitBox();
    const pts = project();
    let html = "";
    for (const p of pts) if (p.a.label) html += `<line x1="${C}" y1="${C}" x2="${p.x.toFixed(1)}" y2="${p.y.toFixed(1)}" stroke="${p.a.color}" stroke-width="2" stroke-linecap="round" opacity="${p.depth > 0 ? 0.45 : 0.9}"/>`;
    for (const p of pts) {
      const neg = !p.a.label, rr = neg ? R_NEG : R_POS, op = p.depth > 0 ? 0.55 : 1;
      html += `<g class="gizmo-axis" data-id="${p.a.id}" opacity="${op}"><circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${rr}" fill="${neg ? "rgba(255,255,255,.75)" : p.a.color}" stroke="${p.a.color}" stroke-width="${neg ? 1.5 : 0}"/>`;
      if (!neg) html += `<text x="${p.x.toFixed(1)}" y="${(p.y + 3.5).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="700" fill="#fff">${p.a.label}</text>`;
      html += "</g>";
    }
    svg.innerHTML = html;
  };

  // ---------- 视图方块：点球 = 切视图；拖 = 环绕；空处双击 = 透视 / 平行 ----------
  const toSvg = (ev: PointerEvent) => { const b = svg.getBoundingClientRect(); return { x: C - boxR + ((ev.clientX - b.left) / b.width) * 2 * boxR, y: C - boxR + ((ev.clientY - b.top) / b.height) * 2 * boxR }; };
  let lastEmptyTap: { t: number; x: number; y: number } | null = null;
  const tapCube = (ev: PointerEvent): void => {
    const p = toSvg(ev);
    let best: (typeof AXES)[number] | null = null, bd = AXIS_HIT;
    for (const q of project()) { const d = hypot(q.x - p.x, q.y - p.y); if (d < bd) { bd = d; best = q.a; } }
    if (!best) {
      const now = performance.now(), l = lastEmptyTap;
      if (l && now - l.t < DOUBLE_TAP_MS && hypot(ev.clientX - l.x, ev.clientY - l.y) < DOUBLE_TAP_PX) { lastEmptyTap = null; ui.act(ui.display.viewNavigation.cube.emptyDoubleTap); return; }
      lastEmptyTap = { t: now, x: ev.clientX, y: ev.clientY };
      return;
    }
    lastEmptyTap = null;
    ui.act(`${ui.display.viewNavigation.cube.axisTap}${best.id}`);   // 切到哪个视图、已经在那个视图就翻到对面，由交互内核定
  };
  wire(svg, ui.display.viewNavigation.cube.drag, { slopPx: ORBIT_SLOP_PX, carrySlop: true }, tapCube);

  renderCamera();
  return {
    sync() {
      const f = tc.take();
      if (!f || f.has("windows") || f.has("viewSettings")) renderTop();
      if (f && !f.has("viewNavigation")) return;
      renderCamera();
    },
    close() { tc.close(); root.replaceChildren(); },
  };
}
