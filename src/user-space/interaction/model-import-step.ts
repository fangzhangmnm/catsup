// src/user-space/interaction/model-import-step.ts —— 「一次导入模型」：一份读好的模型进文档的那一步，和它的马后炮。模型进出工单第 4 刀。
// created 2026-12-29 by Claude Code。规矩 = ai-docs/20261217-import-workorder.md 第二节第 11、13、14、17 条：生在这一层的原点；单位旁边写出实际多大；轴、左右手、贴图上下都能改；原点两格。
// 和导入图片同一种东西（LastStepEdit）。改一格 = 退回去、照新的值从读好的那一份重算一遍。
// 读好的那一份、贴图的原图只住这里，不进历史；马后炮收起时放掉（release）。放掉之后再改 = 抛，要重调就重新导入。
import { uiText } from "../../controller/ui-language.ts";
import { fmtLen } from "../../controller/units.ts";
import type { EnumOption, OptionValue } from "../../controller/tool-options.ts";
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { ImageImport } from "../../image-import/index.ts";
import { AXES, type Axis, type Convention, type ExchangeNote, type FormatId, HUB, Notes, type Parsed, convertScene, placedMeshes, toHub } from "../../model-exchange/index.ts";
import type { ApiCall } from "../../systems/api/index.ts";
import { type Picture, canvasColumns, documentCallsOf } from "../../systems/model-exchange/index.ts";
import type { LastStepEdit } from "../tools/tool.ts";
import { asOriginHorizontal, asOriginVertical, originBy, originHorizontalOption, originVerticalOption } from "../tools/origin-rule.ts";

/** app 壳读好、解好码交进来的一份。 */
export interface ModelImport {
  readonly parsed: Parsed & { readonly format: FormatId; readonly name: string };
  /** 场景里的第几张图 → 开着的一次图片导入；解不出来的不在里面。 */
  readonly images: ReadonlyMap<number, ImageImport>;
  /** 没带法向的网格生来带着的修改器（产品定的那一份）。 */
  smoothByAngle(asset: Guid): readonly ApiCall[];
  /** 落定了：没带的东西说给人听。 */
  landed(notes: readonly ExchangeNote[]): void;
}
export interface ModelImportStep extends LastStepEdit {
  /** 照现在的值第一次建。 */
  first(): readonly ApiCall[];
  /** 最近一次建的时候没带的。 */
  readonly notes: readonly ExchangeNote[];
  /** 现在多大（米）：宽、深、高。 */
  readonly size: readonly [number, number, number];
}

/** 贴图一开始的最长边上限（px），和一张画布一开始的边长上限。 */
const PICTURE_EDGE = 2048, CANVAS_EDGE = 4096;
const UNITS: readonly { readonly id: string; readonly label: string; readonly meters: number }[] = [
  { id: "m", label: uiText("米", "Meters"), meters: 1 }, { id: "cm", label: uiText("厘米", "Centimeters"), meters: 0.01 }, { id: "mm", label: uiText("毫米", "Millimeters"), meters: 0.001 },
  { id: "in", label: uiText("英寸", "Inches"), meters: 0.0254 }, { id: "ft", label: uiText("英尺", "Feet"), meters: 0.3048 },
];
const FILE_UNIT = "file";
const choice = (label: string, def: string, values: EnumOption["values"], section?: string): EnumOption => ({ kind: "enum", label, def, scope: "session", values, ...(section ? { section } : {}) });
const axisValues = AXES.map((a) => ({ id: a, label: `${a[0] === "-" ? "−" : "+"}${a[1]!.toUpperCase()}` }));

export function modelImportStep(d: { readonly model: ModelImport; readonly owner: Guid; mint(): Guid }): ModelImportStep {
  let model: ModelImport | null = d.model;
  const { parsed, images } = d.model, was = parsed.convention, guids = new Map<string, Guid>();
  const id = (key: string): Guid => { let g = guids.get(key); if (!g) guids.set(key, (g = d.mint())); return g; };
  // 单位那一格：每一档旁边写着照它算出来最长的一边有多长
  const raw = boxOf(convertScene(parsed.scene, { ...was, metersPerUnit: 1 }, HUB)), longest = Math.max(...raw.hi.map((x, i) => x - raw.lo[i]!)), sized = (label: string, meters: number): string => uiText(`${label}（最长 ${fmtLen(longest * meters, 2)}）`, `${label} (longest side ${fmtLen(longest * meters, 2)})`);
  const known = UNITS.find((u) => Math.abs(u.meters / was.metersPerUnit - 1) < 1e-6), unit = known?.id ?? FILE_UNIT;
  const units = [...(known ? [] : [{ id: FILE_UNIT, label: sized(uiText("文件里写的", "As in the file"), was.metersPerUnit) }]), ...UNITS.map((u) => ({ id: u.id, label: sized(u.label, u.meters) }))];
  // 贴图：一个网格用到几张就要并排放几张，一开始的大小照画布放得下来
  const edges = [...images.values()].map((x) => Math.max(x.recipe().source.width, x.recipe().source.height)), most = Math.max(1, ...edges), startEdge = Math.min(most, PICTURE_EDGE, Math.floor(CANVAS_EDGE / canvasColumns(mostPictures(parsed))));
  const TEXTURES = uiText("贴图", "Textures"), COORDINATES = uiText("坐标", "Coordinates");
  let values: Readonly<Record<string, OptionValue>> = {
    unit, origin_h: "keep", origin_v: "keep", up: was.up, front: was.front, hand: was.hand, merge: true,
    ...(images.size ? { textures: true, flip_v: false, longest_edge: startEdge } : {}),
  };
  let notes: readonly ExchangeNote[] = [], size: readonly [number, number, number] = [0, 0, 0];

  const conventionOf = (v: Readonly<Record<string, OptionValue>>): Convention => ({
    up: v.up as Axis, front: v.front as Axis, hand: v.hand === "left" ? "left" : "right",
    metersPerUnit: UNITS.find((u) => u.id === v.unit)?.meters ?? was.metersPerUnit, v: v.flip_v === true ? (was.v === "up" ? "down" : "up") : was.v,
  });
  const callsOf = (v: Readonly<Record<string, OptionValue>>): readonly ApiCall[] => {
    if (!model) throw new Error(uiText("这一次导入已经结束了，要改就重新导入", "This import is over, import the file again"));
    const hub = toHub(parsed, { convention: conventionOf(v), mergePoints: v.merge !== false }), box = boxOf(hub.scene), more = new Notes(), pictures = new Map<number, Picture>();
    if (v.textures === true) for (const [i, x] of images) {
      const edge = Math.round(Number(v.longest_edge)), own = Math.max(x.recipe().source.width, x.recipe().source.height);
      x.setOutput({ longest_edge: edge >= own ? null : edge, sampling: "area" });
      pictures.set(i, x.confirm().image);
    }
    const origin = originBy([box.lo, box.hi], 2, asOriginHorizontal(v.origin_h), asOriginVertical(v.origin_v));
    const calls = documentCallsOf(hub.scene, { owner: d.owner, name: parsed.name, origin, pictures, id, smoothByAngle: model.smoothByAngle }, more);
    notes = [...hub.notes, ...more.list()]; size = [0, 1, 2].map((i) => box.hi[i]! - box.lo[i]!) as unknown as typeof size;
    return calls;
  };
  return {
    title: uiText("导入模型", "Import model"),
    fields: [
      { key: "unit", def: { ...choice(uiText("文件的单位", "File unit"), unit, units), pinned: "bar" } },
      { key: "origin_h", def: originHorizontalOption("keep", uiText("照文件里的", "As in the file")) },
      { key: "origin_v", def: originVerticalOption("keep", uiText("照文件里的", "As in the file")) },
      { key: "merge", def: { kind: "bool", label: uiText("合并重合的点", "Merge points at the same place"), def: true, scope: "session" } },
      { key: "up", def: choice(uiText("朝上的轴", "Up axis"), was.up, axisValues, COORDINATES) },
      { key: "front", def: choice(uiText("正面朝哪根轴", "Front axis"), was.front, axisValues, COORDINATES) },
      { key: "hand", def: choice(uiText("左右手系", "Handedness"), was.hand, [{ id: "right", label: uiText("右手系", "Right-handed") }, { id: "left", label: uiText("左手系", "Left-handed") }], COORDINATES) },
      ...(images.size ? [
        { key: "textures", def: { kind: "bool", label: uiText("带贴图", "Bring textures"), def: true, scope: "session", section: TEXTURES } as const },
        { key: "longest_edge", def: { kind: "number", label: uiText("贴图最长边", "Longest texture side"), def: startEdge, min: 1, max: most, step: 1, unit: "px", scope: "session", section: TEXTURES } as const },
        { key: "flip_v", def: { kind: "bool", label: uiText("贴图上下颠倒", "Flip textures vertically"), def: false, scope: "session", section: TEXTURES } as const },
      ] : []),
    ],
    get values() { return values; },
    get notes() { return notes; },
    get size() { return size; },
    /** 朝上和正面不能是同一根轴：改了一格撞上了，另一格跟着转过去（像把模型绕着侧面那根轴转 90 度）。 */
    follow(v, key) {
      if ((key !== "up" && key !== "front") || String(v.up)[1] !== String(v.front)[1]) return v;
      const other = key === "up" ? "front" : "up", from = String(values[key]);
      return { ...v, [other]: v[key] === values[other] ? `${from[0] === "-" ? "+" : "-"}${from[1]}` : from };
    },
    first: () => callsOf(values),
    changed(v) { const calls = callsOf(v); values = { ...v }; return calls; },
    release() { if (model) { model = null; for (const x of images.values()) x.close(); } },
  };
}

function boxOf(scene: Parsed["scene"]): { readonly lo: number[]; readonly hi: number[] } {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const m of placedMeshes(scene)) for (const p of m.cornerPoint) for (let i = 0; i < 3; i++) { const x = m.position[3 * p + i]!; if (x < lo[i]!) lo[i] = x; if (x > hi[i]!) hi[i] = x; }
  return { lo, hi };
}
/** 一个网格最多用到几张不同的图。 */
function mostPictures(parsed: Parsed): number {
  const { meshes, materials } = parsed.scene;
  return Math.max(1, ...meshes.map((m) => new Set(Array.from(m.faceMaterial, (x) => (x < 0 ? null : materials[x]!.image)).filter((i) => i !== null)).size));
}
