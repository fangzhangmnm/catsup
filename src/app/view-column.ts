// src/app/view-column.ts —— 新页面右上角那一列（视图方块、平移 / 缩放拖柄、吸附锁钮；没接的灰着摆出来）。
// created 2026-11-30 by Claude Opus 5.5。user 11-30：「全量的ui都恢复，没接的先灰调」「锁轴 现在我也在内耗，可以先灰」。
// 长什么样、点了做什么照老的 src/app/view-gizmo.ts + 老 main.ts 那一段（老的吃老程序的编辑器、不进编译，不改它）；
// 变的是数据从哪来：相机读宿主给的那一份（工作台 editor_camera 照出来的），动相机经宿主的 camAct 写回工作台；吸附锁钮读写工作台 snap_lock。
// 这个文件不开 cursor、不轮询：宿主（boot.ts）在同步点看到相机键 / snap_lock 变了，叫 renderCamera() / renderSnap()。
// 老的里没搬的：镜像的小方片（对称还没装回来）、步行时点轴球不切视图（步行没接）、吸附钮长按的栅格菜单（新程序没有栅格设置）。
// 灰着的（摆出来、点不了、悬停说「还没接」）：参考窗、渲染（视图设置）、X 光、锁轴三行（按钮锁的规矩还在手势讨论里）。
import { iconHtml } from "./ui/icon.ts";
import { VIEW_GIZMO_DRAG_SLOP_PX } from "../controller/feel.ts";
import type { OrbitCamera, Viewport } from "../view/camera.ts";
import { hypot, pow, tan } from "../utilities/exact-math/index.ts";

type ViewName = "right" | "left" | "back" | "front" | "top" | "bottom";
const AXES: readonly { id: string; v: readonly [number, number, number]; color: string; label: string; view: ViewName; opposite: ViewName }[] = [
  { id: "+x", v: [1, 0, 0], color: "#d9342b", label: "X", view: "right", opposite: "left" },
  { id: "-x", v: [-1, 0, 0], color: "#d9342b", label: "", view: "left", opposite: "right" },
  { id: "+y", v: [0, 1, 0], color: "#2e8b57", label: "Y", view: "back", opposite: "front" },
  { id: "-y", v: [0, -1, 0], color: "#2e8b57", label: "", view: "front", opposite: "back" },
  { id: "+z", v: [0, 0, 1], color: "#1e6fd9", label: "Z", view: "top", opposite: "bottom" },
  { id: "-z", v: [0, 0, -1], color: "#1e6fd9", label: "", view: "bottom", opposite: "top" },
];
/** 视图方块的大小（CSS px）、轴长、轴端小球半径（老的原样）。 */
const SIZE = 96, C = SIZE / 2, LEN = 34, R_POS = 9.5, R_NEG = 7;
/** 点中轴球的距离（方块里的单位）、空处双击的时间和距离（老的原样）。 */
const AXIS_HIT = 14, DOUBLE_TAP_MS = 400, DOUBLE_TAP_PX = 12, ORBIT_SLOP_PX = 3;
/** 缩放拖柄：上下拖一个 CSS px 乘多少（老的原样）。 */
const ZOOM_PER_PX = 1.01;
const NOT_YET = "还没接";

export interface ViewColumnHost {
  /** 现在的相机（只读；宿主从工作台的值照出来）。 */
  camera(): OrbitCamera;
  /** 动相机：从工作台的值起算、算完写回工作台。 */
  camAct(f: (c: OrbitCamera) => void): void;
  vp(): Viewport;
  /** 点放大镜：有选区缩放到选区，没有缩放到全部。 */
  zoomTap(): void;
  /** 这一刻吸不吸（手势中改过的照空心那一份）。 */
  snapOn(): boolean;
  /** 这一刻的吸附是不是手势中改的、只管这一下（空心；UX 表第 3 件）。 */
  snapOnce(): boolean;
  /** 点锁钮：手势外 = 常驻，手势中 = 只管这一下（宿主转给底座判）。 */
  setSnap(on: boolean): void;
}
export interface ViewColumn { renderCamera(): void; renderSnap(): void; }

const greyBtn = (cls: string, icon: string | null, text: string | null, title: string): HTMLButtonElement => {
  const b = document.createElement("button"); b.type = "button"; b.className = `gizmo-btn ${cls}`; b.disabled = true;
  b.title = `${title}：${NOT_YET}`;
  if (icon) b.innerHTML = iconHtml(icon); else if (text) b.textContent = text;
  return b;
};

export function mountViewColumn(root: HTMLElement, host: ViewColumnHost): ViewColumn {
  root.replaceChildren();
  // 第一行：参考窗、渲染（视图设置）——灰着
  const top = document.createElement("div"); top.className = "gizmo-top"; root.appendChild(top);
  top.append(greyBtn("gizmo-ref", "picture-in-picture", null, "参考窗"), greyBtn("gizmo-menu", "sliders", null, "渲染（视图设置）"));

  // 视图方块
  const svgNS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("viewBox", `0 0 ${SIZE} ${SIZE}`); svg.setAttribute("class", "gizmo-svg"); svg.setAttribute("aria-label", "视图方向");
  root.appendChild(svg);

  // 平移 / 缩放拖柄
  const nav = document.createElement("div"); nav.className = "gizmo-btns gizmo-nav"; root.appendChild(nav);
  const mk = (icon: string, cls: string, title: string): HTMLButtonElement => {
    const b = document.createElement("button"); b.type = "button"; b.className = `gizmo-btn ${cls}`; b.title = title; b.innerHTML = iconHtml(icon); nav.appendChild(b); return b;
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
  drag(mk("hand", "gizmo-pan", "平移（按住拖）"), (dx, dy) => host.camAct((c) => c.pan(dx, dy, host.vp())));
  drag(mk("zoom", "gizmo-zoom", "缩放：点一下 = 有选区缩放到选区、没有就缩放到全部（Shift+Z）；按住上下拖 = 缩放"), (_dx, dy) => host.camAct((c) => c.zoomBy(pow(ZOOM_PER_PX, dy))), () => host.zoomTap());

  // 挂件一行：吸附锁钮、X 光（灰）
  const widgets = document.createElement("div"); widgets.className = "gizmo-btns gizmo-widgets"; root.appendChild(widgets);
  const snapBtn = document.createElement("button"); snapBtn.type = "button"; snapBtn.className = "gizmo-btn gizmo-snap"; snapBtn.title = "吸附（点 / 边 / 面）";
  snapBtn.innerHTML = iconHtml("snap-element") + '<span class="gizmo-snaplock"></span>';
  snapBtn.addEventListener("click", () => host.setSnap(!host.snapOn()));
  widgets.append(snapBtn, greyBtn("gizmo-xray", "xray", null, "X 光"));

  // 锁轴三行：「X｜YZ」「Y｜XZ」「Z｜XY」——灰着
  const lockBox = document.createElement("div"); lockBox.className = "gizmo-btns gizmo-locks"; root.appendChild(lockBox);
  for (const [a, plane] of [["x", "YZ"], ["y", "XZ"], ["z", "XY"]] as const) {
    const row = document.createElement("div"); row.className = "gizmo-lock-row"; lockBox.appendChild(row);
    row.append(greyBtn(`gizmo-lock lock-${a}`, null, a.toUpperCase(), `方向锁 ${a.toUpperCase()}`), greyBtn(`gizmo-lock lock-${a} lock-plane`, null, plane, `面锁 ${plane}`));
  }

  // ---------- 视图方块：画 ----------
  /** 一个世界方向 → 方块里的点 + 深度（正 = 远）。透视 = 方块自己一块小屏幕、自己在正中（老的原样）。 */
  const projectVec = (x: number, y: number, z: number): { x: number; y: number; depth: number } => {
    const cam = host.camera(), r = cam.right(), u = cam.up(), f = cam.forward();
    const cx = x * r.x + y * r.y + z * r.z, cy = x * u.x + y * u.y + z * u.z, cz = x * f.x + y * f.y + z * f.z;
    if (cam.projection !== "persp") return { x: C + LEN * cx, y: C - LEN * cy, depth: cz };
    const D = (C / LEN) / tan(cam.fovY / 2), k = D / Math.max(0.2, D + cz);
    return { x: C + LEN * cx * k, y: C - LEN * cy * k, depth: cz };
  };
  const project = () => AXES.map((a) => ({ a, ...projectVec(a.v[0], a.v[1], a.v[2]) })).sort((p, q) => q.depth - p.depth);   // 远的先画
  /** 方框裁到轴端小球最远能到的地方（老的 fitBox 原样）。 */
  let boxR = C, boxFov = NaN;
  const fitBox = (): void => {
    const fov = host.camera().fovY;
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

  // ---------- 视图方块：点球 = 切视图（已在那个视图 → 翻到对面）；拖 = 环绕；空处双击 = 透视 / 平行 ----------
  let down: { x: number; y: number; moved: boolean; id: number } | null = null;
  const toSvg = (ev: PointerEvent) => { const b = svg.getBoundingClientRect(); return { x: C - boxR + ((ev.clientX - b.left) / b.width) * 2 * boxR, y: C - boxR + ((ev.clientY - b.top) / b.height) * 2 * boxR }; };
  svg.addEventListener("pointerdown", (ev) => { ev.preventDefault(); ev.stopPropagation(); svg.setPointerCapture(ev.pointerId); down = { x: ev.clientX, y: ev.clientY, moved: false, id: ev.pointerId }; });
  svg.addEventListener("pointermove", (ev) => {
    if (!down || ev.pointerId !== down.id) return;
    const dx = ev.clientX - down.x, dy = ev.clientY - down.y;
    if (!down.moved && hypot(dx, dy) < ORBIT_SLOP_PX) return;
    down.moved = true;
    host.camAct((c) => c.orbit(dx, dy));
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
      if (l && now - l.t < DOUBLE_TAP_MS && hypot(ev.clientX - l.x, ev.clientY - l.y) < DOUBLE_TAP_PX) { lastEmptyTap = null; host.camAct((c) => { c.projection = c.projection === "persp" ? "ortho" : "persp"; }); return; }
      lastEmptyTap = { t: now, x: ev.clientX, y: ev.clientY };
      return;
    }
    lastEmptyTap = null;
    const target = best;
    host.camAct((c) => {
      const before = `${c.yaw.toFixed(3)}|${c.pitch.toFixed(3)}`;
      c.setView(target.view);
      if (`${c.yaw.toFixed(3)}|${c.pitch.toFixed(3)}` === before) c.setView(target.opposite);   // 已经在这个视图 → 翻到对面
    });
  };
  svg.addEventListener("pointerup", up); svg.addEventListener("pointercancel", up);

  // ---------- 吸附锁钮：亮 = 开（常驻）；空心框 = 只管这一下；角上的小锁跟着开 / 关 ----------
  const renderSnap = (): void => {
    const on = host.snapOn(), once = host.snapOnce();
    snapBtn.classList.toggle("on", on && !once);   // 常驻的 = 实心；手势中改的 = 空心框（.once，和工具栏借来的那把同一个样子），小锁照这一下开不开
    snapBtn.classList.toggle("once", once);
    const lk = snapBtn.querySelector(".gizmo-snaplock") as HTMLElement, want = on ? "lock" : "unlock";
    if (lk.dataset.icon !== want) { lk.dataset.icon = want; lk.innerHTML = iconHtml(want); }
  };

  renderCamera(); renderSnap();
  return { renderCamera, renderSnap };
}
