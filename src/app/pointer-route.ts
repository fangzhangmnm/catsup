// src/app/pointer-route.ts —— 指针路由的新家（大刀第三十九刀，2026-11-26 Claude Opus 5.5，Catsup小弟；施工单「第三十九刀」）。
// 规则从老的 src/app/gestures.ts 原样拷来（老文件不改、不进编译）。只改了三处：这段头；老的 import 编辑器换成下面的 RouteTarget / ToolPointer
//   （照老 Editor 在这个文件里用到的那几样写成结构类型：老的 Editor 有几十个口，这里只要这些）；函数签名里的 Editor 换成 RouteTarget。
// 去向变了、规则没变：相机的三样（orbit / pan / zoomAt）由装配的那一处（src/app/boot.ts）接到工作台的 editor_camera；工具指针接到工具底座的 pointer()。
// 下面从「// gestures.ts ——」起是老文件的原文。
// gestures.ts —— 指针路由：mouse / pen / touch 谁是「工具指针」、谁是「相机手势」。
// created 2026-09-06 by Claude Fable 5.1（user：「iPad as first class citizen」）；同日按 WeebPaint input.ts 的坑重写多指 tap（user：「undo redo 的手势，这个参考 weebpaint 的坑」）
//
// 口径（抄 WeebPaint pointer-route.ts 的教义，改成 3D 相机版）：
//   mouse：左键=工具；中/右键拖=环绕，Shift+中/右=平移；滚轮=朝光标缩放。
//   pen  ：永远=工具（Apple Pencil 悬停=吸附预告）。见过 pen 的设备，手指永久降级为相机（手掌≡单指 touch，物理不可分）。
//   touch：单指=环绕；双指=平移+捏合缩放；双指轻点=撤销、三指轻点=重做（Procreate 方言，WeebPaint 同款）。
//          「手指画」开关打开且没见过 pen → 单指=工具，第二指落下即取消工具手势转相机。
//   画到一半转视角（B23，2026-10-24 user「能不能一根线或者别的操作画到一半的时候调整视角」）：
//     · 笔也能「点两下」（main armable）：点一下定首点、抬笔、手指转视角、再点落定（SU iPad 同款）；单指轻点 / Esc 取消
//     · 笔按住拖的中途：双指 = 环绕 + 捏合缩放（单指仍当手掌）；平时双指 = 平移 + 缩放不变
//     · 相机一动就按工具指针最后的屏幕位置重算预览（retrack），不用动笔
//
// 多指 tap 的四个坑（WeebPaint input.ts 血泪，逐条照抄）：
//   ① tap 时长从**最早**参与触点落下算（掌根久搁 = 慢 tap = 超限剔除；从第二指到来算会漏掉）。
//   ② 位移门按**每根手指**离各自起点算（16px），不是质心——捏一下再松开不是 tap。
//   ③ 掌触门：笔尖活动（落/移/抬）后 600ms 内的多指 tap 一律视作手掌闪灭，吞掉不撤销；只挡 tap，pinch/pan 不动。
//   ④ 幽灵指针：iOS 偶尔丢 pointerup → 卡在 map 里把单指误判成双指。pen 落下 = 权威信号，清空全部 touch；
//      任何 down 前清掉 8s 没动静的 touch。
// Editor 只吃工具指针（pointerDown/Move/Up/Leave）；相机改动直接打 editor.cam 再 draw。

import { FINGER_DOUBLE_TAP_MS, FINGER_DOUBLE_TAP_PX, LONG_PRESS_MS, GESTURE_TAP_MAX_MS, GESTURE_TAP_MAX_MOVE, PALM_PEN_GUARD_MS, STALE_TOUCH_MS, SINGLE_TAP_MS, UNLOCK_PX } from "../controller/feel.ts";   // 时间 / 距离的数值住手感表（2026-10-28）
import { pressDown, pressMove, pressureKnown, type PressHit, type PressState } from "../controller/hard-press.ts";
import { GrabRelay, type RelayAction, type RelayEnv } from "../controller/grab-relay.ts";   // 笔轻 = 选、重 = 抓（第七节第 6 步）
import { TAP_RULES, unitPx } from "../controller/feel.ts";   // 重按（笔的设计稿第七节第 2 步）：判法在那里，这里只喂笔的样本
import { hypot } from "../utilities/exact-math/index.ts";
/** 递给工具的一下指针（老 src/editor/editor.ts ToolPointer 的字段，原样；start 只剩 pointer / keyboard 两个值）。 */
export interface ToolPointer {
  x: number; y: number;
  clientX: number; clientY: number;
  pointerType: string;
  start?: "pointer" | "keyboard";
  armable?: boolean;
  shiftKey: boolean;
  copy?: boolean;
  altKey?: boolean;
  /** Ctrl（或 Mac 的 Cmd）自己按着没有：copy 把 Ctrl 和 Alt 并成一位，按着 Alt 时分不出 Ctrl（选成环的 Ctrl+Alt = 边圈要分；2026-11-28 Claude Opus 5.5）。 */
  ctrlKey?: boolean;
  travel?: number;
  at?: number; pressure?: number; press?: PressHit; lift?: boolean; intent?: "select" | "grab";
}
/** 路由往下递的那一方（老文件里 editor.xxx 用到的全部）。 */
export interface RouteTarget {
  pointerDown(p: ToolPointer): void;
  pointerMove(p: ToolPointer): void;
  pointerUp(p: ToolPointer): void;
  pointerLeave(): void;
  cancel(): void;
  abortGesture(): void;
  gestureInProgress(): boolean;
  hasActableSelection(): boolean;
  pressKindAt: RelayEnv["kindAt"];
  rightClickInGesture(): boolean;
  fingerTap(x: number, y: number): boolean;
  hierarchyTapAt(x: number, y: number): void;
  draw(): void;
  readonly cam: { orbit(dx: number, dy: number): void; pan(dx: number, dy: number, vp: { w: number; h: number }): void; zoomAt(f: number, sx: number, sy: number, vp: { w: number; h: number }): void };
  vp(): { w: number; h: number };
}

type Role = "tool" | "orbit" | "pan" | "hold" | "multi";
interface Tracked { type: string; role: Role; x: number; y: number; downX: number; downY: number; downAt: number; lastAt: number; press?: PressState; relay?: GrabRelay; }   // relay = 这一下笔在「抓东西」的工具里，轻重翻成按下 / 拖 / 松手   // press = 笔的工具指针这一下的重按状态
interface GestureTap { firstDownTime: number; isTap: boolean; maxCount: number; start: Map<number, { x: number; y: number }>; }

export interface GestureOpts {
  /** 输入闸（第二层自检）：这一下能不能进场景。门口没吞到的（程序发的事件、以后别的输入适配器）在这里挡。 */
  admits?(source: "pointer" | "touch" | "wheel"): boolean;
  fingerDraws(): boolean;
  onUndo(): void;
  onRedo(): void;
  /** 四指轻点（Procreate 同款 = 全屏 / 藏界面；CatsUp = 一键藏起所有窗，user 10-30）。缺 = 当重做。 */
  onFourTap?(): void;
  /** 步行模式：环绕/平移手势改成视角（返回 true = 已消费）。2026-09-07 VR 纪元 */
  look?(dxPx: number, dyPx: number): boolean;
  /** 步行模式中滚轮无意义（相机每帧由 player 写）。 */
  walking?(): boolean;
  /** 这一下工具手势进行当中相机不许动（画画工作台的一笔：贴图主线 1-7「一笔进行当中视角不动」）。true = 工具指针活着时，环绕 / 平移 / 双指都不碰相机（平时「画到一半转视角」照旧）。 */
  cameraLocked?(): boolean;
  /** 工具停摆（teleport 充能中）：不喂工具指针事件、悬停预告清掉（VR 同款，vr.ts）。 */
  toolBlocked?(): boolean;
  /** 上下文菜单（#19，2026-10-21）：桌面右键（没拖成环绕）/ 触屏长按（没动）→ 在该点弹菜单。坐标 = 画布本地 + client。 */
  onContext?(x: number, y: number, clientX: number, clientY: number): void;
  /** 没键盘时点键名芯片锁住的修饰键（= 一直按着；app/mfd.ts）。 */
  latched?(): { shift: boolean; ctrl: boolean; alt: boolean };
  /** 长按是否可用（main：只在选择工具里）。 */
  longPressEnabled?(): boolean;
  /** 「点两下 / 点三下」是否可用（缺省 = 只有鼠标）：#23 移动 / 旋转对笔和手指也开。 */
  armable?(pointerType: string): boolean;
  /** 笔的工具指针判到一次重按（hard-press.ts）：hit = 点下在哪（画布本地）；clientX / Y = 同一点的 client 坐标（笔尖闪一圈用）。同一下也带在递给编辑器的 ToolPointer.press 上。 */
  onHardPress?(hit: PressHit, clientX: number, clientY: number): void;
  /** 现在的工具是「笔轻 = 选、重 = 抓」那一族（stance.ts PEN_PRESS = grab；第七节第 6 步）。只有报压感的笔走这条。 */
  penGrab?(): boolean;
  /** 抬笔宽限（ms；设计稿第三节）：现在的工具用重按时 > 0。报压感的笔抬起先等这么久，其间又落下 = 当没断过；过了才交给编辑器（带 lift）。缺 / 0 = 不等。 */
  liftGraceMs?(): number;
}


export function attachGestures(canvas: HTMLCanvasElement, editor: RouteTarget, opts: GestureOpts): { dispose(): void; penEverSeen(): boolean; lastPointer(): ToolPointer | null } {
  const pointers = new Map<number, Tracked>();
  let penEverSeen = false;
  let lastPenActivity = -Infinity;
  /** 这支笔报压感（hard-press.ts pressureKnown 见过一次就记住，整个会话）：报的笔松开 = 抬笔（ToolPointer.lift）；不报的笔松开 = 普通的松开（点一下 = 点）。 */
  let penPressure = false;
  /** 抬笔宽限里压着的那一下松开（设计稿第三节）：期间笔又落下 = 接着这一下走（同一份 Tracked、同一份重按状态），不交松开、也不交按下。 */
  let pendingLift: { t: Tracked; finish: () => void; timer: number } | null = null;
  const flushLift = (): void => { const p = pendingLift; if (!p) return; pendingLift = null; clearTimeout(p.timer); p.finish(); };
  /** 笔轻 = 选、重 = 抓（controller/grab-relay.ts）：要问的三件事 + 把动作递给编辑器（按下带意思、松手只在编辑器还在手势里时递：Esc 取消过的不再松一次）。 */
  const relayEnv: RelayEnv = { kindAt: (x, y) => editor.pressKindAt(x, y), busy: () => editor.gestureInProgress(), hasActableSelection: () => editor.hasActableSelection(), get slop() { return TAP_RULES.pen.slop * unitPx({ h: canvas.clientHeight || 1 }); } };   // 点按容差按 fovY 的 1/800 换算
  const runRelay = (acts: readonly RelayAction[], base: ToolPointer): void => {
    const r = canvas.getBoundingClientRect();
    for (const a of acts) {
      if (a.a === "abort") { editor.abortGesture(); continue; }
      const p: ToolPointer = { ...base, x: a.x, y: a.y, clientX: r.left + a.x, clientY: r.top + a.y, press: undefined, lift: undefined, ...(a.a === "down" && a.intent ? { intent: a.intent } : {}) };
      if (a.a === "down") editor.pointerDown(p); else if (a.a === "move") editor.pointerMove(p); else if (editor.gestureInProgress()) editor.pointerUp(p);
    }
  };
  /** locked = 笔按住拖的中途凑成的双指：先当手掌，质心 / 指距累计动过 UNLOCK_PX 才解锁成相机（user 2026-10-24「要不要大动作解锁」）。 */
  let multi: { cx: number; cy: number; d: number; locked: boolean; travel: number } | null = null;
  let tap: GestureTap | null = null;
  /** 上一次单指轻点（双击进出组件层级用）。 */
  let lastFingerTap: { at: number; x: number; y: number } | null = null;

  const local = (ev: PointerEvent): { x: number; y: number } => {
    const r = canvas.getBoundingClientRect();
    return { x: ev.clientX - r.left, y: ev.clientY - r.top };
  };
  const tp = (ev: PointerEvent): ToolPointer => {
    const s = local(ev), L = opts.latched?.() ?? { shift: false, ctrl: false, alt: false };   // 锁住的修饰键 = 一直按着（iPad 没键盘）
    return { x: s.x, y: s.y, clientX: ev.clientX, clientY: ev.clientY, pointerType: ev.pointerType, armable: opts.armable ? opts.armable(ev.pointerType) : ev.pointerType === "mouse", shiftKey: ev.shiftKey || L.shift, copy: ev.ctrlKey || ev.altKey || ev.metaKey || L.ctrl || L.alt, altKey: ev.altKey || L.alt, ctrlKey: ev.ctrlKey || ev.metaKey || L.ctrl, at: ev.timeStamp, pressure: ev.pressure };   // at = 事件自己的时间：抬笔结算按它算停了多久（不按处理时刻：帧慢不算人停）；pressure = 压感（画画的一笔要）
  };
  /** 重按：只喂笔的工具指针（按下 = 落笔，之后每个移动；浏览器合并掉的样本也喂，判得准些）。判到 = 告诉宿主，并返回它（带在这一下的 ToolPointer 上）。工具不读压力（设计稿第五节）。 */
  const feedPress = (ev: PointerEvent, t: Tracked): PressHit | null => {
    if (ev.pointerType !== "pen") return null;
    const r = canvas.getBoundingClientRect(), co = t.press ? ev.getCoalescedEvents?.() ?? [] : [];
    let hit: PressHit | null = null;
    for (const e of co.length ? co : [ev]) {
      const s = { t: e.timeStamp, p: e.pressure, x: e.clientX - r.left, y: e.clientY - r.top }, step = t.press ? pressMove(t.press, s) : pressDown(s);
      t.press = step.state; hit = step.hit ?? hit;
    }
    if (hit) opts.onHardPress?.(hit, hit.x + r.left, hit.y + r.top);
    return hit;
  };
  const touches = (): [number, Tracked][] => [...pointers.entries()].filter(([, p]) => p.type === "touch");
  const toolPointerActive = (): boolean => [...pointers.values()].some((p) => p.role === "tool");
  /** 工具指针（或悬停）最后一次的屏幕位置：相机动了之后拿它重算预览（B23）。 */
  let lastTool: ToolPointer | null = null;
  const retrack = (): void => { if (lastTool && (toolPointerActive() || editor.gestureInProgress())) editor.pointerMove(lastTool); };

  function purgeTouches(all: boolean): void {
    const now = performance.now();
    for (const [id, p] of touches()) {
      if (all || now - p.lastAt > STALE_TOUCH_MS) pointers.delete(id);
    }
    if (touches().length < 2) multi = null;
    if (touches().length === 0) tap = null;
  }

  /** ≥2 指落定：重锚质心/指距；tap 记录只在首次建立（最早触点时刻、各指起点、峰值指数）。 */
  function beginMulti(): void {
    const ts = touches();
    if (ts.length < 2) return;
    const [[, a], [, b]] = ts;
    multi = { cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, d: hypot(a.x - b.x, a.y - b.y), locked: toolPointerActive(), travel: 0 };
    if (!tap) tap = { firstDownTime: Math.min(...ts.map(([, t]) => t.downAt)), isTap: true, maxCount: 0, start: new Map() };
    tap.maxCount = Math.max(tap.maxCount, ts.length);
    for (const [id, t] of ts) { if (!tap.start.has(id)) tap.start.set(id, { x: t.downX, y: t.downY }); t.role = "multi"; }
  }

  // 右键 / 长按 → 上下文菜单
  let rightDown: { x: number; y: number; moved: boolean } | null = null;
  let longPress: { id: number; timer: number; x: number; y: number; cx: number; cy: number } | null = null;
  const clearLongPress = (): void => { if (longPress) { clearTimeout(longPress.timer); longPress = null; } };
  const armLongPress = (ev: PointerEvent, t: Tracked): void => {
    clearLongPress();
    if (!opts.onContext || !(opts.longPressEnabled?.() ?? false)) return;
    if (ev.pointerType === "mouse") return;
    if (!(t.role === "tool" || (ev.pointerType === "touch" && t.role === "orbit" && touches().length === 1))) return;
    const id = ev.pointerId, x = t.x, y = t.y, cx = ev.clientX, cy = ev.clientY;
    const timer = window.setTimeout(() => {
      longPress = null;
      const cur = pointers.get(id);
      if (!cur || hypot(cur.x - x, cur.y - y) > GESTURE_TAP_MAX_MOVE) return;
      if (cur.role === "tool") editor.abortGesture();   // 选择工具的框选起手作废，选区保留
      cur.role = "hold";
      opts.onContext!(x, y, cx, cy);
    }, LONG_PRESS_MS);
    longPress = { id, timer, x, y, cx, cy };
  };

  function onDown(ev: PointerEvent): void {
    if (opts.admits && !opts.admits(ev.pointerType === "touch" ? "touch" : "pointer")) return;
    const s = local(ev);
    try { canvas.setPointerCapture(ev.pointerId); } catch { /* 合成事件/已释放的指针会抛 InvalidState，不许把 down 整个打断 */ }
    if (pendingLift && ev.pointerType === "pen") {   // 抬笔宽限之内笔又落下 = 当没断过：接着那一下走（编辑器看到的只是一次移动）
      const t = pendingLift.t; clearTimeout(pendingLift.timer); pendingLift = null;
      t.x = s.x; t.y = s.y; t.lastAt = lastPenActivity = performance.now(); pointers.set(ev.pointerId, t);
      lastTool = tp(ev); const hit = feedPress(ev, t);
      if (t.relay) { runRelay(t.relay.move(s), lastTool); if (hit) runRelay(t.relay.hard(hit, relayEnv), lastTool); return; }
      editor.pointerMove(hit ? { ...lastTool, press: hit } : lastTool);
      return;
    }
    flushLift();   // 别的指针落下：压着的抬笔先交
    const now = performance.now();
    purgeTouches(ev.pointerType === "pen");   // ④ 幽灵清理：pen 落下清全部 touch；否则只清 stale
    const base: Tracked = { type: ev.pointerType, role: "hold", x: s.x, y: s.y, downX: s.x, downY: s.y, downAt: now, lastAt: now };
    if (ev.pointerType === "mouse") {
      if (ev.button === 0) base.role = toolPointerActive() ? "hold" : "tool";
      else base.role = ev.shiftKey ? "pan" : "orbit";
      ev.preventDefault();
    } else if (ev.pointerType === "pen") {
      penEverSeen = true;
      lastPenActivity = now;
      base.role = toolPointerActive() ? "hold" : "tool";
    } else {
      // touch：见过 pen 的设备手指永远=相机；笔尖刚活动过的触点先当手掌（hold，仍可凑多指手势）
      if (now - lastPenActivity < PALM_PEN_GUARD_MS) base.role = "hold";
      else if (!penEverSeen && opts.fingerDraws() && touches().length === 0 && !toolPointerActive()) base.role = "tool";
      else base.role = "orbit";
    }
    pointers.set(ev.pointerId, base);
    if (ev.pointerType === "mouse" && ev.button === 2) rightDown = { x: s.x, y: s.y, moved: false };
    armLongPress(ev, base);
    if (ev.pointerType === "touch") {
      const ts = touches();
      if (ts.length >= 2) {
        clearLongPress();
        // 第二指落下：工具手势让位给相机（手指画模式下画到一半也取消——SU iPad 同款）
        for (const [, t] of ts) if (t.role === "tool") editor.cancel();
        beginMulti();
        return;
      }
    }
    if (base.role === "tool") {
      if (opts.toolBlocked?.()) { base.role = "hold"; return; }   // 充能中落笔 = 无事发生（既不画也不转相机）
      lastTool = tp(ev);
      const hit = feedPress(ev, base);
      if (ev.pointerType === "pen" && opts.penGrab?.() && (penPressure || (base.press && pressureKnown(base.press)))) {   // 报压感的笔 + 抓东西的工具：轻 = 选、重 = 抓（grab-relay.ts）
        base.relay = new GrabRelay(); runRelay(base.relay.down(s, hit, relayEnv), lastTool); return;
      }
      editor.pointerDown(hit ? { ...lastTool, press: hit } : lastTool);   // press 只带在这一下上：lastTool 相机动了会重放（retrack），不许把同一次重按再递一遍
    }
  }

  function onMove(ev: PointerEvent): void {
    if (longPress && longPress.id === ev.pointerId) { const q = local(ev); if (hypot(q.x - longPress.x, q.y - longPress.y) > GESTURE_TAP_MAX_MOVE) clearLongPress(); }
    const t = pointers.get(ev.pointerId);
    const s = local(ev);
    if (!t) {
      // 悬停（mouse / Pencil hover）：吸附预告
      if (ev.pointerType !== "touch" && !toolPointerActive()) { if (opts.toolBlocked?.()) editor.pointerLeave(); else { lastTool = tp(ev); editor.pointerMove(lastTool); } }
      return;
    }
    const dx = s.x - t.x, dy = s.y - t.y;
    t.x = s.x; t.y = s.y; t.lastAt = performance.now();
    if (ev.pointerType === "pen") lastPenActivity = t.lastAt;
    switch (t.role) {
      case "tool": { lastTool = tp(ev); const hit = feedPress(ev, t); if (t.relay) { runRelay(t.relay.move(s), lastTool); if (hit) runRelay(t.relay.hard(hit, relayEnv), lastTool); return; } editor.pointerMove(hit ? { ...lastTool, press: hit } : lastTool); return; }   // 同上：重按不进 lastTool   // 同上：重按不进 lastTool
      case "orbit": if (opts.look?.(dx, dy)) { editor.draw(); return; } if (toolPointerActive() && opts.cameraLocked?.()) return; editor.cam.orbit(dx, dy); retrack(); editor.draw(); return;
      case "pan": if (opts.look?.(dx, dy)) { editor.draw(); return; } if (toolPointerActive() && opts.cameraLocked?.()) return; editor.cam.pan(dx, dy, editor.vp()); retrack(); editor.draw(); return;
      case "multi": {
        // ② 位移门：每根手指离自己的起点
        if (tap?.isTap) {
          for (const [id, p] of touches()) {
            const st = tap.start.get(id);
            if (st && hypot(p.x - st.x, p.y - st.y) > GESTURE_TAP_MAX_MOVE) { tap.isTap = false; break; }
          }
        }
        const ts = touches().filter(([, p]) => p.role === "multi");
        if (ts.length < 2 || !multi) return;
        const [[, a], [, b]] = ts;
        const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2, d = hypot(a.x - b.x, a.y - b.y);
        if (opts.walking?.()) { multi.cx = cx; multi.cy = cy; multi.d = d; return; }
        if (multi.locked) {   // 大动作解锁：没动够 UNLOCK_PX 之前当手掌，不碰相机；解锁时从当前位置起算，不把积累的位移一下子甩出去
          multi.travel += hypot(cx - multi.cx, cy - multi.cy) + Math.abs(d - multi.d);
          multi.cx = cx; multi.cy = cy; multi.d = d;
          if (multi.travel < UNLOCK_PX) return;
          multi.locked = false;
          return;
        }
        if (toolPointerActive() && opts.cameraLocked?.()) { multi.cx = cx; multi.cy = cy; multi.d = d; return; }   // 画画的一笔当中：相机不动（1-7）
        // 笔按住拖的中途（工具指针活着）：双指质心 = 环绕（单指被当手掌，转不了）；平时 = 平移
        if (toolPointerActive()) editor.cam.orbit(cx - multi.cx, cy - multi.cy); else editor.cam.pan(cx - multi.cx, cy - multi.cy, editor.vp());
        if (d > 1 && multi.d > 1) editor.cam.zoomAt(multi.d / d, cx, cy, editor.vp());
        multi.cx = cx; multi.cy = cy; multi.d = d;
        retrack();
        editor.draw();
        return;
      }
      case "hold": return;
    }
  }

  function onUp(ev: PointerEvent, cancelled: boolean): void {
    const t = pointers.get(ev.pointerId);
    if (longPress && longPress.id === ev.pointerId) clearLongPress();
    if (!t) return;
    pointers.delete(ev.pointerId);
    if (ev.pointerType === "mouse" && ev.button === 2 && rightDown) rightDown.moved = hypot(t.x - rightDown.x, t.y - rightDown.y) > GESTURE_TAP_MAX_MOVE;
    const now = performance.now();
    if (ev.pointerType === "pen") lastPenActivity = now;   // ③ 掌触门从抬笔起算
    if (t.role === "tool") {
      if (cancelled) { editor.cancel(); return; }
      if (ev.pointerType === "pen" && t.press && pressureKnown(t.press)) penPressure = true;
      const lift = ev.pointerType === "pen" && penPressure, up = lift ? { ...tp(ev), lift } : tp(ev), grace = lift ? opts.liftGraceMs?.() ?? 0 : 0;
      const finish = t.relay ? (): void => runRelay(t.relay!.up(up, relayEnv), up) : (): void => editor.pointerUp(up);   // 抓东西的工具：抬笔交给 grab-relay（抓着 = 落定、框着 = 框选生效、轻点 = 点一下）
      if (grace > 0) { flushLift(); pendingLift = { t, finish, timer: window.setTimeout(flushLift, grace) }; return; }   // 抬笔宽限：先压着（设计稿第三节）
      finish();
      return;
    }
    if (ev.pointerType !== "touch") return;
    const rest = touches();
    if (rest.length === 0) {
      if (tap) {
        // 所有触点都松手 → 判定双指/三指 tap：①从最早触点算时长 ③笔尖时近性门
        const elapsed = now - tap.firstDownTime;
        const palmGuard = now - lastPenActivity < PALM_PEN_GUARD_MS;
        if (!cancelled && tap.isTap && elapsed < GESTURE_TAP_MAX_MS && !palmGuard) {
          if (tap.maxCount === 2) opts.onUndo();
          else if (tap.maxCount === 3 || (tap.maxCount >= 4 && !opts.onFourTap)) opts.onRedo();
          else if (tap.maxCount >= 4) opts.onFourTap!();
        }
        tap = null;
        multi = null;
        return;
      }
      // 单指轻点（从未凑成多指、没动、不在掌触门内）：当作「取消/收笔」——iPad 上 Esc 的替身；
      // 同一处很快点第二下 = 双击：点在子组件 / 组上进去、点在空处退一层（user 10-28 夜「手指双击能不能也能进出hierarchy」；鼠标双击同语义）
      if (t.role === "orbit" && !cancelled && now - t.downAt < SINGLE_TAP_MS && hypot(t.x - t.downX, t.y - t.downY) < GESTURE_TAP_MAX_MOVE && now - lastPenActivity >= PALM_PEN_GUARD_MS) {
        const prev = lastFingerTap;
        if (prev && now - prev.at < FINGER_DOUBLE_TAP_MS && hypot(t.x - prev.x, t.y - prev.y) < FINGER_DOUBLE_TAP_PX) { lastFingerTap = null; editor.hierarchyTapAt(t.x, t.y); }
        else { lastFingerTap = { at: now, x: t.x, y: t.y }; if (!editor.fingerTap(t.x, t.y)) editor.cancel(); }   // 当前工具认手指轻点（步行放人）就交给它，不认 = 取消
      }
      return;
    }
    if (t.role === "multi") {
      if (rest.length >= 2) beginMulti();          // 三指抬一指：重锚，tap 记录保留（峰值指数不变）
      else { rest[0][1].role = "hold"; multi = null; }   // 剩最后一指：不接管为环绕（防抬手瞬间视角跳）
    }
  }

  const onWheel = (ev: WheelEvent): void => {
    ev.preventDefault();
    if (opts.walking?.() || (opts.admits && !opts.admits("wheel"))) return;
    const r = canvas.getBoundingClientRect();
    editor.cam.zoomAt(ev.deltaY > 0 ? 1.1 : 1 / 1.1, ev.clientX - r.left, ev.clientY - r.top, editor.vp());
    retrack();
    editor.draw();
  };
  const onLeave = (): void => { if (!toolPointerActive()) editor.pointerLeave(); };
  const onCtx = (e: Event): void => {
    e.preventDefault();
    const me = e as MouseEvent;
    // 右键拖成了环绕就不弹；触屏长按走自家计时器（系统 contextmenu 事件在 iOS 上不来）
    if (rightDown?.moved) { rightDown = null; return; }
    rightDown = null;
    if (editor.rightClickInGesture()) return;
    if (!opts.onContext) return;   // 2026-11-28（Claude Opus 5.5）：挪到问完手势之后——新页面不给菜单（没有 onContext），以前在这里先返回，手势里的右键（挤出的原地留下）递不到底座   // 手势中右键的含义归编辑器（T102：以前 app 层按工作台 if、只认自由建模，硬表面推拉时右键弹出了菜单）；不在手势里才是菜单区留着（Blender G / R / S / E 同款），不弹菜单
    if ((me as PointerEvent).pointerType === "touch") return;
    const r = canvas.getBoundingClientRect();
    opts.onContext(me.clientX - r.left, me.clientY - r.top, me.clientX, me.clientY);
  };
  const up = (ev: PointerEvent): void => onUp(ev, false);
  const cancel = (ev: PointerEvent): void => onUp(ev, true);

  // 2026-11-30（Claude Opus 5.5；user 11-30「ctrl B啊S啊鼠标的手势很奇怪……很多时候鼠标移动了没反应」）：鼠标 / 笔在整个窗口上的最后位置（画布本地坐标）。
  //   · 键盘起手（S、Ctrl+B……）在这一点起手：原来用的是光标最后一次在画布上的位置，光标去过工具条、面板再按键，起点就对不上。
  //   · 键盘起手之后不按键挪光标（手势开着、没有按着的工具指针）：光标在画布上面盖着的工具条、提示行、面板上也照样递给手势（Blender 同样，整个窗口都算）。
  //     在画布上的那一下由画布自己的 onMove 递，这里不重复。
  let lastSeen: ToolPointer | null = null;
  const onWindowMove = (ev: PointerEvent): void => {
    if (ev.pointerType === "touch") return;
    lastSeen = tp(ev);
    if (ev.target === canvas || pointers.size > 0 || !editor.gestureInProgress() || opts.toolBlocked?.()) return;
    lastTool = lastSeen;
    editor.pointerMove(lastSeen);
  };
  window.addEventListener("pointermove", onWindowMove);
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", cancel);
  canvas.addEventListener("pointerleave", onLeave);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  canvas.addEventListener("contextmenu", onCtx);
  return {
    penEverSeen: () => penEverSeen,
    lastPointer: () => lastSeen,
    dispose() {
      window.removeEventListener("pointermove", onWindowMove);
      if (pendingLift) { clearTimeout(pendingLift.timer); pendingLift = null; }
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", cancel);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("contextmenu", onCtx);
    },
  };
}
