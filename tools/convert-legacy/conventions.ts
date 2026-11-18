// tools/convert-legacy/conventions.ts —— 转换工具自己定的几样写法（转换和核对共用；核对从老文件那一侧推「应该是什么」时照这里）。
// 契约没写死、小弟定的（报告里逐条列给统筹）：工作台里的条目名、贴图块的后缀、几何块里边标记的列名。
// created 2026-11-17 by Claude Opus 5.5（Catsup小弟，第二段丙；从 convert.ts 拆出来）
// 刀 5 丁（2026-11-18）：第四稿没有树和最上面的物体，新铸身份的那两条（ident）拿掉：定义、部件、几何都用老文件里的 GUID。
import { WORKBENCH_DIR } from "../../lib/file-format/index.ts";

/** 工作台里放桌面态的条目（第三稿第三节：设置、尺度参考、开着哪个场景都归工作台；条目名是小弟定的）。 */
export const DESK_PATH = `${WORKBENCH_DIR}desk.json`;
/** 参考窗的文件放在工作台的这个文件夹下面（老文件里的路径原样接在后面）。 */
export const REFERENCES_DIR = `${WORKBENCH_DIR}references/`;

/** 几何块里边的标记（数组名 edge.<名字>，一个都没标的不写）。名单住库里（第三十七节第 13 条：几何的保留名单进库，转换工具共用）。 */
export { BREP_MARKS, MESH_MARKS } from "../../lib/file-format/index.ts";
/** 贴图的块存成什么后缀（块的路径是数据；只是默认的写法）。 */
export const EXT_OF_MEDIA: Readonly<Record<string, string>> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif", "image/openraster": "ora" };
/** 参考窗的文件：后缀说的媒体种类（新文件里只剩路径，后缀得说对）。 */
export const MEDIA_OF_SUFFIX: Readonly<Record<string, string>> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif", json: "application/json" };

