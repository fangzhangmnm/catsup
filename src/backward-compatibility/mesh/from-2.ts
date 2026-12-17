// src/backward-compatibility/mesh/from-2.ts —— 几何类型 mesh 第 2 版的 geometry.safetensors → 第 3 版（列的默认值工单第 3 刀；major 是 user 2026-12-17 批的）。
// created 2026-12-17 by Claude Opus 5.5。登记在 ../old-major-readers.ts；打开时弹一次框，人同意了才走到这里。
// 第 3 版变的只有文件头里每一列的声明（attributes 那张清单），表里的数一个字节不动：
//   · 每一列多一格 default_value（一格凭空来时填什么），一个分量一个数或者 null（= NaN，「没有」）。已经写着的（第 2 版末尾几天存的）原样留着。
//     没写的照第 2 版当时的做法补：grown 是 nan 的 = 全是 null；行号列 = −1；别的 = 0。
//   · 继承规则的 grown 剩两个词：
//       nan       → default_value（填的就是上面那些 null）
//       empty     → 角上的列 = neighbour，别的图元的列 = default_value。角上换成 neighbour 是照它原来的行为：第 2 版里从老面的一条边上长出来的面（挤出的侧面），
//                   只有写了 nan 的列不抄老角，写 empty 的照抄；第 3 版里照抄的词是 neighbour。
//       neighbour 不动。别的词（第 2 版也不认识的）不动。
// 这个文件夹不 import 外面的东西，所以 safetensors 的头在这里自己拆（8 个字节的头长 + 一段 JSON + 数）；数那一段原样接回去，数对不对由读第 3 版的代码照旧查。
import { Unreadable } from "../client.ts";
import type { OldMajorReader } from "../old-major-readers.ts";
import { version } from "../version.ts";

type Dict = Record<string, unknown>;
const isDict = (x: unknown): x is Dict => typeof x === "object" && x !== null && !Array.isArray(x);

/** 一列的声明，第 2 版的写法 → 第 3 版的写法。width = 一行几个数。 */
function declaration(old: Dict, width: number): Dict {
  const rule = isDict(old.inheritance) ? old.inheritance : null, out: Dict = { ...old };
  if (!Object.hasOwn(old, "default_value")) out.default_value = new Array<number | null>(width).fill(rule?.grown === "nan" ? null : old.type === "index" ? -1 : 0);
  if (rule?.grown === "nan") out.inheritance = { ...rule, grown: "default_value" };
  if (rule?.grown === "empty") out.inheritance = { ...rule, grown: old.domain === "corner" ? "neighbour" : "default_value" };
  return out;
}

/** geometry.safetensors 的字节，第 2 版 → 第 3 版。 */
function convert(bytes: Uint8Array): Uint8Array {
  if (bytes.length < 8) throw new Unreadable("geometry: shorter than 8 bytes");
  const said = new DataView(bytes.buffer, bytes.byteOffset, 8).getBigUint64(0, true);
  if (said > BigInt(bytes.length - 8)) throw new Unreadable("geometry: header longer than the file");
  const end = 8 + Number(said);
  let header: unknown;
  try { header = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(8, end))); } catch { throw new Unreadable("geometry: header is not JSON"); }
  if (!isDict(header)) throw new Unreadable("geometry: header is not an object");
  const arrays = header, meta = header.__metadata__;
  if (!isDict(meta) || typeof meta.attributes !== "string") return bytes;   // 一列声明都没有：没有要换的
  let list: unknown;
  try { list = JSON.parse(meta.attributes); } catch { throw new Unreadable("geometry: the header key attributes is not JSON"); }
  if (!Array.isArray(list)) throw new Unreadable("geometry: the header key attributes is not a list");
  const attributes = list.map((x: unknown) => {
    // 一行几个数写在数组的形状里。声明的骨架不对、数组不在 = 原样，读第 3 版的代码说得出哪里不对
    const array = isDict(x) && typeof x.array === "string" && Object.hasOwn(arrays, x.array) ? arrays[x.array] : null, shape = isDict(array) ? array.shape : null;
    if (!isDict(x) || !Array.isArray(shape)) return x;
    const width: unknown = shape.length === 2 ? shape[1] : 1;
    return typeof width === "number" && Number.isInteger(width) && width >= 1 && width <= 64 ? declaration(x, width) : x;
  });
  const json = new TextEncoder().encode(JSON.stringify({ ...header, __metadata__: { ...meta, attributes: JSON.stringify(attributes) } }));
  const room = json.length + ((8 - (json.length % 8)) % 8), out = new Uint8Array(8 + room + bytes.length - end);
  new DataView(out.buffer).setBigUint64(0, BigInt(room), true);
  out.fill(0x20, 8, 8 + room);   // 头补空格到 8 的倍数
  out.set(json, 8);
  out.set(bytes.subarray(end), 8 + room);
  return out;
}

export const MESH_FROM_2: OldMajorReader = Object.freeze({
  who: "mesh",
  fromMajor: 2,
  said: "这份文件是上一版格式存的。打开要改每一列的声明的写法：补上「凭空的值」（一格没有人给值时填什么），「凭空长出来」那一栏的词换成新的。表里的数一个不改。",
  convert: (raw: unknown) => ({ raw: convert(raw as Uint8Array), version: version(3, 0, 0) }),
});
