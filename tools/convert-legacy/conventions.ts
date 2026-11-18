// tools/convert-legacy/conventions.ts —— 转换工具自己定的几样写法（转换和核对共用；核对从老文件那一侧推「应该是什么」时照这里）。
// 契约第三稿没写死、小弟定的（报告里逐条列给统筹）：几种新铸的身份怎么算、工作台里的条目名、贴图块的后缀、几何块里边标记的列名。
// created 2026-11-17 by Claude Opus 5.5（Catsup小弟，第二段丙；从 convert.ts 拆出来）
import { WORKBENCH_DIR } from "../../lib/file-format/index.ts";
import { mintFrom, type Guid } from "./mint.ts";

/** 工作台里放桌面态的条目（第三稿第三节：设置、尺度参考、开着哪棵树都归工作台；条目名是小弟定的）。 */
export const DESK_PATH = `${WORKBENCH_DIR}desk.json`;
/** 参考窗的文件放在工作台的这个文件夹下面（老文件里的路径原样接在后面）。 */
export const REFERENCES_DIR = `${WORKBENCH_DIR}references/`;

/** 几何块里边的标记（数组名 edge.<名字>，一个都没标的不写）。 */
export const MESH_MARKS = ["soft", "smooth", "uv_seam", "hide_edge", "sharp_edge"] as const;
export const BREP_MARKS = ["soft", "smooth", "fold", "hide_edge"] as const;
/** 贴图的块存成什么后缀（块的路径是数据；只是默认的写法）。 */
export const EXT_OF_MEDIA: Readonly<Record<string, string>> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif", "image/openraster": "ora" };
/** 参考窗的文件：后缀说的媒体种类（新文件里只剩路径，后缀得说对）。 */
export const MEDIA_OF_SUFFIX: Readonly<Record<string, string>> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif", json: "application/json" };


/** 身份怎么分（第三稿第六节；verify.ts 照同一张表从老文件那一侧推「应该是什么」）。 */
export const ident = {
  /** 树的最上面那个物体：没有名字、没有位置。 */
  topObject: (def: Guid): Guid => mintFrom(def, "top object"),
  /** 成树的定义（根、摆多次、没摆）的几何。只摆一次的定义并成普通物体，几何用定义的 GUID。 */
  treeGeometry: (def: Guid): Guid => mintFrom(def, "geometry"),
};
