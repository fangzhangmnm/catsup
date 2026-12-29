// src/app/handbook-keys-en.ts —— 快捷键表的英文（使用手册英文那一份用）。created 2026-12-28 by Claude Code（首发工单第 3 刀）
// 键表 src/controller/keymap.ts 的中文说明是正本；这里照动作 id 给英文，和弦不抄。手册露出来的每一条、每一节都要有（守卫 test/handbook.test.ts）。

/** 层的 id → 一节的标题、什么时候管用。 */
export const LAYERS_EN: Readonly<Record<string, { readonly title: string; readonly when: string }>> = {
  document: { title: "File", when: "always; while you type in a text box, undo and redo belong to the box" },
  global: { title: "Everywhere", when: "" },
  "workbench:freeform": { title: "Freeform (自由建模)", when: "" },
  gesture: { title: "Modeling, during a drag", when: "after you press or start with a key, before you confirm; press the same axis key again to release it" },
  typing: { title: "Typing a value", when: "during move, rotate, scale, extrude, inset or shrink/fatten; for example S Z 0 flattens along Z. Enter or a click confirms, Backspace edits, Esc cancels" },
  "freeform:pick": { title: "Freeform, what can be selected", when: "when you are not typing a value" },
  paint: { title: "Paint (绘制)", when: "" },
  "window:reference": { title: "Reference window", when: "while the mouse is over it" },
};

/** 打数那一行的键。 */
export const ANY_KEY_EN = "Digits / operators";

/** 动作 id → 做什么。 */
export const ACTIONS_EN: Readonly<Record<string, string>> = {
  undo: "Undo", redo: "Redo", "doc.save": "Save", "doc.open": "Open a local file…",
  "tool.key:w:select": "Tool: Select",
  "lastStep.retype": "Type a value for the last step (reopens the drag you just finished: type a number, X / Y / Z, Enter to confirm, Esc or the same key again to leave it unchanged)",
  "lastStep.type": "Edit the first value of the last step",
  "component.make": "Make a component from the selection (in Freeform, G is Move: use Ctrl+G)",
  hide: "Hide selected objects", "hide.others": "Hide everything that is not selected", "show.all": "Show all",
  "view.zoomExtents": "Zoom to everything", "view.zoomTo": "Zoom to the selection", "view.xray": "X-ray",
  "axis.edit": "Edit the axes (center and orientation of the next transform)",
  "grid.toggle": "Snapping on / off",
  "ui.hideWindows": "Hide / show all windows (touch: tap with four fingers)",
  "select.linked": "Select the connected piece under the cursor", "select.linked:remove": "Deselect the connected piece under the cursor",
  "select.all": "Select all", "select.invert": "Invert selection", "select.none": "Select none",
  "edit.paste": "Paste an image from the clipboard",
  "component.mergeInto": "Join the other selected parts into the one under the cursor",
  "component.explode": "Explode the selected parts",
  "component.separate": "Separate the selected points, edges or faces into a new object",
  delete: "Delete", "delete.menu": "Delete / dissolve (menu at the cursor)",
  cancel: "Cancel / go up one level",
  "modal:move": "Move", "modal:rotate": "Rotate", "modal:scale": "Scale", "modal:extrude": "Extrude", "modal:inset": "Inset",
  "modal:shrink": "Shrink / fatten", "modal:knife": "Knife (then click the first cut point)", "modal:loop_cut": "Loop cut (then click an edge)",
  "modal:bevel": "Bevel", "modal:bevel:points": "Bevel points", "modal:copy": "Duplicate and move",
  "mesh.connect": "Connect selected points across a face", "mesh.makeFace": "Make a face (from an edge loop, a chain, two edges or several points; two points make an edge)",
  "merge.menu": "Merge (menu at the cursor)", "create.menu": "Add a shape (menu at the cursor)", "repeat.last": "Repeat the last step on the current selection",
  "select.more": "Grow selection", "select.less": "Shrink selection", "select.similar": "Select similar (menu at the cursor)",
  "select.nonManifold": "Select non-manifold", "select.mirror": "Mirror selection along X",
  "soft.toggle": "Soft selection on / off", "soft.smaller": "Smaller soft selection radius", "soft.bigger": "Larger soft selection radius",
  "axis.press:x": "Along X", "axis.press:x:shift": "Only in the YZ plane", "axis.press:y": "Along Y", "axis.press:y:shift": "Only in the XZ plane",
  "axis.press:z": "Along Z", "axis.press:z:shift": "Only in the XY plane",
  "axis.press:n": "Along the normal of the face under the cursor", "axis.press:n:shift": "Only in the plane of the face under the cursor",
  "axis.press:t": "Along the edge under the cursor", "axis.press:t:shift": "Only in the plane perpendicular to the edge under the cursor",
  "move.slideToggle": "Slide along edges, this move only",
  "typing.key": "Type the value",
  "pick.solo:verts": "Points only (again: everything)", "pick.solo:edges": "Edges only (again: everything)", "pick.solo:faces": "Faces only (again: everything)",
  "pick.toggle:verts": "Points selectable on / off", "pick.toggle:edges": "Edges selectable on / off", "pick.toggle:faces": "Faces selectable on / off",
  "tool:paint_pen": "Tool: Brush", "paint.toggle_eraser": "Switch between brush and eraser", "modal:eyedropper": "Eyedropper: pick the color where you click next",
  "paint.size_smaller": "Smaller brush", "paint.size_bigger": "Larger brush", "paint.merge_down": "Merge the current layer down",
  "reference.play": "Play / pause", "reference.prevFrame": "Previous frame", "reference.nextFrame": "Next frame", "reference.paste": "Paste an image or text into the reference window",
};
