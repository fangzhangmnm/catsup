// src/backward-compatibility/name-changes.ts —— 改名和退役的表：手写的数据，和读它的两个小函数。
// created 2026-12-04 by Claude Fable 5.2（文件协议收尾工单第 4 刀；文件协议大局图第三组「名字」）。
// user 2026-12-03：名字可以改（不接受「定了就不改，拼错也留着」）；改名表用 Unity 那一种——读的时候认老名字，写的时候只写新名字；
//   同一个 JSON 文件里可以跨客户搬；表是数据，放在这个文件夹里。
//
// 表按主人分：主人 = 一个客户（照「是谁」找）。一个主人的表里三种行：
//   tenant   这个主人的一个租客 / 成员改了名字（一个 property、一个配置组、一个模块、一种 asset 类型）：老名字 → 新名字。
//   field    一个字段改了名字、搬了地方：从哪 → 到哪。一条路 = [成员的名字…, 字段的名字]；只有一段 = 主人自己的字段。
//            路上经过的只能是成员（号写在主人的表里的那一种 = 和主人住同一个 JSON 文件），所以搬不出这个 JSON 文件。
//   retired  一个字段 / 租客不要了。运行时什么都不做：退役的名字程序不再声明，文件里它下面的值就是不认识的字段 / 不认识的租客，原样带着。
//            这一行是给守卫看的：这个名字永远不许再声明（不许装别的意思）。加回来、意思一样 = 把这一行拿掉，带着的值自己活过来。
// 做的先后：一个主人的表，先照写的先后换租客的名字，再照写的先后做 field 的行；field 的路上，成员写现在的名字。
//   连着改的（A → B，后来 B → C）照写的先后各写一行，读的时候挨个做，效果 = 一步到 C。
// 什么时候不换：新名字在文件里已经有了（两处都在）= 不换，老名字下面的照不认识的带着；路上的成员不在、版本不对、读不懂 = 这一行不做。
// 值不动，文件里不留两处，不出提示。客户的代码里不出现老名字：
//   · 字段：open 在客户的 part 之后、交给客户之前换（tree.ts）。
//   · 租客的名字：open 递给 part 一个换名字的函数（TenantNames），客户把从自己内容里读到的租客的名字过一遍它，再去定占哪里、是谁。
// 列名不在这张表里（列名不在 JSON 文件的字段里）：内核的列改名 = 几何类型升 major 或者换新名字；用户的列名是用户的。
// 加一行不用批（大局图第四组「不说」那一档）；加了行，守卫 test/name-changes.test.ts 会对着出过门的名字的登记查。

/** 表里的一行。 */
export type NameChange =
  | { readonly kind: "tenant"; readonly from: string; readonly to: string }
  | { readonly kind: "field"; readonly from: readonly string[]; readonly to: readonly string[] }
  | { readonly kind: "retired"; readonly what: "field" | "tenant"; readonly name: string };

/** 整张表：主人（是谁）→ 它的行，照写的先后。 */
export type NameChanges = Readonly<Record<string, readonly NameChange[]>>;

/** 现在的表。
 *  2026-12-11 清空（改名施工；user 12-11：「好，升major」「我又不想留一大堆很脏的remapping，尤其是如果有swap的话」）：存进文件的名字照用语规范全部换过，
 *  容器升到 3.0.0、内核升到 22.0.0，这之前存的文件整份拒开，所以这之前的行（asset 类型 textures → images、视图和 AppState 分子模块的那几行）都用不上了。
 *  这张表只接「新名字以前从没用过」的改名（user 12-11 没反对的建议，等 user 定）：两个名字互换、一个拆成几个、值的改名、attribute 的改名走 major，不给这张表加新的能力。 */
/** 2026-12-12（绘制工单第 15 刀，Claude Fable 5.2）：property uv_layout 退役，取代它的是 uv_policy（UV 系统，src/systems/uv/property.ts）。
 *  不写成改名（tenant 那一种）：样子变了（条目从 { method, texel_density } 变成 { unwrap: { method, texel_density }, pack: { margin } }），改名会把老的值当成新的样子读。
 *  退役 = 文件里的 uv_layout 成了不认识的 property，原样带着；uv_layout 这个名字以后不许再声明。主人 = 登记里列着 uv_layout 这个租客的每种 asset 类型。 */
const UV_LAYOUT_RETIRED: NameChange = Object.freeze({ kind: "retired", what: "tenant", name: "uv_layout" });
/** 2026-12-15（平滑工单第 3 刀，Claude Opus 5.5；user 12-14：「default smooth model……现在到底欠了多少」→ 刀表「default_smooth_mode 退役」）：property default_smooth_mode 退役。
 *  取代它的是修改器「按角度平滑」（smooth_by_angle，src/systems/modifiers/smooth-by-angle.ts）写进最后那份表的边的 sharp；交给显示的几何只问 sharp。
 *  退役 = 文件里的 default_smooth_mode 成了不认识的 property，原样带着、不转换；这个名字以后不许再声明。主人和 uv_layout 一样是每种 asset 类型。 */
const DEFAULT_SMOOTH_MODE_RETIRED: NameChange = Object.freeze({ kind: "retired", what: "tenant", name: "default_smooth_mode" });
/** 2026-12-15（绘制工单第 84 刀，Claude Opus 5.5；user：「要不要跟着界面改名 可以」）：油漆桶「停在」那两格改名，和界面上的字一个意思（「分界」user 定了不当官方词）。值的意思没变。 */
const BUCKET_STOP_AT: readonly NameChange[] = Object.freeze([{ kind: "field", from: ["delimit_sharp"], to: ["stop_at_sharp"] }, { kind: "field", from: ["delimit_uv_seam"], to: ["stop_at_uv_seam"] },
  // 2026-12-17（绘制工单第 73 刀，Claude Opus 5.5；user：「之前那个无脑的可以退役了」）：油漆桶不再按面填，「范围」没有了。老文件里的 range 原样带着、不读
  { kind: "retired", what: "field", name: "range" }] as const);
/** 2026-12-17（层次控件工单第 3 刀，Claude Opus 5.5）：视图的子模块 paint_target 里的 paint_layer（点着的图层的位置）退役，取代它的是 paint_layer_guid（图层的 GUID）。
 *  不写成改名：值的意思变了。退役 = 老文件里的 paint_layer 原样带着、不读、不转换（老文件打开 = 点着最上面一层）；这个名字以后不许再声明。 */
const PAINT_LAYER_RETIRED: NameChange = Object.freeze({ kind: "retired", what: "field", name: "paint_layer" });
/** 第 9 刀以 planar_brep 2.0.0 接替 brep 1.0.0 的空登记。旧值和旧几何仍按文件库的未知客户处理。 */
const BREP_PLACEHOLDER_RETIRED: NameChange = Object.freeze({ kind: "retired", what: "tenant", name: "brep" });
export const NAME_CHANGES: NameChanges = Object.freeze({
  audio: [UV_LAYOUT_RETIRED, DEFAULT_SMOOTH_MODE_RETIRED],
  definitions: [UV_LAYOUT_RETIRED, DEFAULT_SMOOTH_MODE_RETIRED, BREP_PLACEHOLDER_RETIRED],
  editor_scenes: [UV_LAYOUT_RETIRED, DEFAULT_SMOOTH_MODE_RETIRED],
  images: [UV_LAYOUT_RETIRED, DEFAULT_SMOOTH_MODE_RETIRED],
  import_origins: [UV_LAYOUT_RETIRED, DEFAULT_SMOOTH_MODE_RETIRED],
  import_replicas: [UV_LAYOUT_RETIRED, DEFAULT_SMOOTH_MODE_RETIRED],
  layers: [UV_LAYOUT_RETIRED, DEFAULT_SMOOTH_MODE_RETIRED],
  materials: [UV_LAYOUT_RETIRED, DEFAULT_SMOOTH_MODE_RETIRED],
  paint_bucket: BUCKET_STOP_AT,
  paint_target: [PAINT_LAYER_RETIRED],
  texts: [UV_LAYOUT_RETIRED, DEFAULT_SMOOTH_MODE_RETIRED],
});

/** 换租客的名字：给一批兄弟租客在文件里的名字（一个主人的一份内容里的全部），交回「文件里的名字 → 现在的名字」。 */
export type TenantNames = (inFile: Iterable<string>) => (name: string) => string;

const SAME: TenantNames = () => (name) => name;

/** 照一个主人的表做出换租客名字的函数。 */
export function tenantNames(changes: readonly NameChange[]): TenantNames {
  const rows = changes.filter((c) => c.kind === "tenant");
  if (rows.length === 0) return SAME;
  return (inFile) => {
    const now = new Map<string, string>(), taken = new Set<string>();
    for (const n of inFile) { now.set(n, n); taken.add(n); }
    for (const row of rows) {
      if (!taken.has(row.from) || taken.has(row.to)) continue;   // 新名字已经在：不换
      for (const [was, is] of now) if (is === row.from) now.set(was, row.to);
      taken.delete(row.from); taken.add(row.to);
    }
    return (name) => now.get(name) ?? name;
  };
}
