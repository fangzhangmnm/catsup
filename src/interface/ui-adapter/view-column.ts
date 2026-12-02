// src/interface/ui-adapter/view-column.ts —— 新页面右上角那一列（最上面一行视图的三颗钮、视图方块、平移 / 缩放拖柄、缩放到全部；没接的灰着摆出来）。
// created 2026-11-30 by Claude Opus 5.5（那时是 src/app/view-column.ts）。user 11-30：「全量的ui都恢复，没接的先灰调」「锁轴 现在我也在内耗，可以先灰」。
// 2026-12-02（UX 表第 34 件，Claude Fable 5.2）：搬进适配器，改成只认识交互内核和界面之间的抽象接口，不再拿相机：
//   · 视图方块照 display.viewCube 画（相机的三个方向和投影，只有数）；那一栏变了才重画。
//   · 点轴球 = act("view.axis:+x" …)；空处双击 = act("view.toggleProjection")；点放大镜 = act("view.zoomTap")；点缩放到全部 = act("view.zoomExtents")。
//     「已经在那个视图 → 翻到对面」这条规则搬进了交互内核（src/interface/interaction/actions.ts）。
//   · 按住拖（环绕、平移、缩放）是连续的量，接口的 act 不带量：送到壳递进来的 nav（ViewNavigation），和画布上拖着动相机进壳里同一个地方。
//     要不要给 act 加量、让拖也经接口，等 user 定（提案第九节第 4 件；接口成员的形状要改先报 user）。
//   · 这里判的只有「是点还是拖」「是不是双击」：门槛照老的原样。
// 长什么样、点了做什么照老的 src/app/view-gizmo.ts + 老 main.ts 那一段（老的吃老程序的编辑器、不进编译，不改它）。
// 老的里没搬的：镜像的小方片（对称还没装回来）、步行时点轴球不切视图（步行没接）。
// 对齐的钮（吸附锁钮、锁轴三行）下架了：UX 表第 19 件，user 11-30「对齐的那几个按钮全量sunset。x ray放在最上面，就是从右到左视图设置，xray，参考小窗」；
//   对齐以后上工具仪表盘（设计稿 ai-docs/20261130-interaction-big-picture.md 第六节）。
// 灰着的（摆出来、点不了、悬停说「还没接」）：最上面一行的视图设置、X 光、参考小窗。
import type { InteractionUiInterface } from "../interaction/ui-interface.ts";
import type { AdapterPart } from "./part.ts";
import { iconHtml } from "../../app/ui/icon.ts";
import { VIEW_GIZMO_DRAG_SLOP_PX } from "../../controller/feel.ts";
import { hypot, pow, tan } from "../../utilities/exact-math/index.ts";

/** 六个轴球。id 原样交回给 act（"view.axis:" + id）。 */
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
/** 缩放拖柄：上下拖一个 CSS px 乘多少（老的原样）。 */
const ZOOM_PER_PX = 1.01;
const NOT_YET = "还没接";

/** 拖着动相机的三个连续的量往哪送（壳递进来；量的单位 = CSS 像素、倍数）。 */
export interface ViewNavigation {
  /** 环绕：这一下挪了多少像素。 */
  orbit(dxPx: number, dyPx: number): void;
  /** 平移：这一下挪了多少像素。 */
  pan(dxPx: number, dyPx: number): void;
  /** 缩放：视野乘多少。 */
  zoomBy(factor: number): void;
}

const greyBtn = (cls: string, icon: string | null, text: string | null, title: string): HTMLButtonElement => {
  const b = document.createElement("button"); b.type = "button"; b.className = `gizmo-btn ${cls}`; b.disabled = true;
  b.title = `${title}：${NOT_YET}`;
  if (icon) b.innerHTML = iconHtml(icon); else if (text) b.textContent = text;
  return b;
};

export function viewColumnPart(d: { readonly ui: InteractionUiInterface; readonly nav: ViewNavigation; readonly root: HTMLElement }): AdapterPart {
  const { ui, nav, root } = d, tc = ui.cursor();
  root.replaceChildren();
  // 第一行：从右到左 = 视图设置、X 光、参考小窗（靠右排，所以 DOM 里倒着放）——灰着
  const top = document.createElement("div"); top.className = "gizmo-top"; root.appendChild(top);
  top.append(greyBtn("gizmo-ref", "picture-in-picture", null, "参考小窗"), greyBtn("gizmo-xray", "xray", null, "X 光"), greyBtn("gizmo-menu", "sliders", null, "视图设置"));

  // 视图方块
  const svgNS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("viewBox", `0 0 ${SIZE} ${SIZE}`); svg.setAttribute("class", "gizmo-svg"); svg.setAttribute("aria-label", "视图方向");
  root.appendChild(svg);

  // 平移 / 缩放拖柄
  const navEl = document.createElement("div"); navEl.className = "gizmo-btns gizmo-nav"; root.appendChild(navEl);
  const mk = (icon: string, cls: string, title: string): HTMLButtonElement => {
    const b = document.createElement("button"); b.type = "button"; b.className = `gizmo-btn ${cls}`; b.title = title; b.innerHTML = iconHtml(icon); navEl.appendChild(b); return b;
  };
  /** 按下后挪过门槛才算拖、才动相机（笔手抖不误动）；没挪过就松手 = 点一下。 */
  const drag = (b: HTMLButtonElement, onDrag: (dx: number, dy: number) => void, onTap?: () => void): void => {
    let d: { id: number; x: number; y: number; x0: number; y0: number; moving: boolean } | null = null;
    b.addEventListener("pointerdown", (ev) => { ev.preventDefault(); ev.stopPropagation(); b.setPointerCapture(ev.pointerId); d = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, x0: ev.clientX, y0: ev.clientY, moving: false }; b.classList.add("dragging"); });
    b.addEventListener("pointermove", (ev) => {
      if (!d || ev.pointerId !== d.id) return;
      if (!d.moving) { if (hypot(ev.clientX - d.x0, ev.clientY - d.y0) < VIEW_GIZMO_DRAG_SLOP_PX) return; d.moving = true; d.x = ev.clientX; d.y = ev.clientY; return; }
      onDrag(ev.clientX - d.x, ev.clientY - d.y); d.x = ev.clientX; d.y = ev.clientY;
    });
    const end = (ev: PointerEvent): void => {
      if (!d || ev.pointerId !== d.id) return;
      const tap = !d.moving && ev.type === "pointerup";
      d = null; b.classList.remove("dragging");
      if (tap) onTap?.();
    };
    b.addEventListener("pointerup", end); b.addEventListener("pointercancel", end);
  };
  drag(mk("hand", "gizmo-pan", "平移（按住拖）"), (dx, dy) => nav.pan(dx, dy));
  drag(mk("zoom", "gizmo-zoom", "缩放：点一下 = 有选区缩放到选区、没有就缩放到全部；按住上下拖 = 缩放"), (_dx, dy) => nav.zoomBy(pow(ZOOM_PER_PX, dy)), () => ui.act("view.zoomTap"));
  // 缩放到全部：一颗单独的钮（UX 表第 32 件，user 11-30「然后需要zoom to fit的实体按钮」）；图标 maximize-viewport = 图标库注释里的「四角取景框 = 缩放到全部」
  mk("maximize-viewport", "gizmo-fit", "缩放到全部（Shift+Z）").addEventListener("click", () => ui.act("view.zoomExtents"));

  // ---------- 视图方块：画 ----------
  /** 一个世界方向 → 方块里的点 + 深度（正 = 远）。透视 = 方块自己一块小屏幕、自己在正中（老的原样）。 */
  const projectVec = (x: number, y: number, z: number): { x: number; y: number; depth: number } => {
    const cam = ui.display.viewCube, r = cam.right, u = cam.up, f = cam.forward;
    const cx = x * r[0] + y * r[1] + z * r[2], cy = x * u[0] + y * u[1] + z * u[2], cz = x * f[0] + y * f[1] + z * f[2];
    if (cam.projection !== "persp") return { x: C + LEN * cx, y: C - LEN * cy, depth: cz };
    const D = (C / LEN) / tan(cam.fovY / 2), k = D / Math.max(0.2, D + cz);
    return { x: C + LEN * cx * k, y: C - LEN * cy * k, depth: cz };
  };
  const project = () => AXES.map((a) => ({ a, ...projectVec(a.v[0], a.v[1], a.v[2]) })).sort((p, q) => q.depth - p.depth);   // 远的先画
  /** 方框裁到轴端小球最远能到的地方（老的 fitBox 原样）。 */
  let boxR = C, boxFov = NaN;
  const fitBox = (): void => {
    const fov = ui.display.viewCube.fovY;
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
  let down: { x: number; y: number; moved: boolean; id: number } | null = null;
  const toSvg = (ev: PointerEvent) => { const b = svg.getBoundingClientRect(); return { x: C - boxR + ((ev.clientX - b.left) / b.width) * 2 * boxR, y: C - boxR + ((ev.clientY - b.top) / b.height) * 2 * boxR }; };
  svg.addEventListener("pointerdown", (ev) => { ev.preventDefault(); ev.stopPropagation(); svg.setPointerCapture(ev.pointerId); down = { x: ev.clientX, y: ev.clientY, moved: false, id: ev.pointerId }; });
  svg.addEventListener("pointermove", (ev) => {
    if (!down || ev.pointerId !== down.id) return;
    const dx = ev.clientX - down.x, dy = ev.clientY - down.y;
    if (!down.moved && hypot(dx, dy) < ORBIT_SLOP_PX) return;
    down.moved = true;
    nav.orbit(dx, dy);
    down.x = ev.clientX; down.y = ev.clientY;
  });
  let lastEmptyTap: { t: number; x: number; y: number } | null = null;
  const up = (ev: PointerEvent): void => {
    if (!down || ev.pointerId !== down.id) return;
    const wasClick = !down.moved && ev.type === "pointerup"; down = null;
    if (!wasClick) return;
    const p = toSvg(ev);
    let best: (typeof AXES)[number] | null = null, bd = AXIS_HIT;
    for (const q of project()) { const d = hypot(q.x - p.x, q.y - p.y); if (d < bd) { bd = d; best = q.a; } }
    if (!best) {
      const now = performance.now(), l = lastEmptyTap;
      if (l && now - l.t < DOUBLE_TAP_MS && hypot(ev.clientX - l.x, ev.clientY - l.y) < DOUBLE_TAP_PX) { lastEmptyTap = null; ui.act("view.toggleProjection"); return; }
      lastEmptyTap = { t: now, x: ev.clientX, y: ev.clientY };
      return;
    }
    lastEmptyTap = null;
    ui.act(`view.axis:${best.id}`);   // 切到哪个视图、已经在那个视图就翻到对面，由交互内核定
  };
  svg.addEventListener("pointerup", up); svg.addEventListener("pointercancel", up);

  renderCamera();
  return {
    sync() {
      const f = tc.take();
      if (f && !f.has("viewCube")) return;
      renderCamera();
    },
    close() { tc.close(); },
  };
}
