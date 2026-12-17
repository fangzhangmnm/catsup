import type { DocumentKey } from "../../controller/key-names.ts";
/**
 * 正在打字的框 / 弹出的菜单 / 开着的手势 / 填参数的弹窗 / 拖着的一格字段 / 交互内核弹出的那一页（右键页、键叫出来的小菜单）。
 * 前两样输入模块自己看得到；后四样是交互内核的状态，问 InputReceiver.captured()。
 */
export type CaptureKind = "text" | "menu" | "gesture" | "dialog" | "field" | "popup";
export declare const CAPTURE_SLIPS: Readonly<Record<CaptureKind, readonly DocumentKey[]>>;
/** 文档的这个键被哪一个捕获递条子要走了吗。 */
export declare const heldBack: (key: DocumentKey, captures: readonly (CaptureKind | null)[]) => boolean;
