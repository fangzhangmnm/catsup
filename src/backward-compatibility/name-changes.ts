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

/** 现在的表。 */
export const NAME_CHANGES: NameChanges = Object.freeze({
  // 2026-12-09（绘制工单第 4 刀；user：asset 类型 textures 改叫 images，照 Blender）：类型的名字 = 内核里的文件夹名；这种类型的主 JSON 的文件名跟着改。
  "catsup-kernel": Object.freeze([Object.freeze({ kind: "tenant", from: "textures", to: "images" } as const)]),
  images: Object.freeze([Object.freeze({ kind: "tenant", from: "texture.json", to: "image.json" } as const)]),
  // 2026-12-10（画风工单第 1 刀）：视图、AppState 的键分进了子模块（成员）。目的地的成员不在的时候这种行不做（文件头「什么时候不换」），
  //   所以分子模块之前存的文件里，这几个键照不认识的字段带着，视图、AppState 照默认。
  view: Object.freeze([
    Object.freeze({ kind: "field", from: ["editor_camera"], to: ["camera", "editor_camera"] } as const),
    Object.freeze({ kind: "field", from: ["active_path"], to: ["active_path", "active_path"] } as const),
    Object.freeze({ kind: "field", from: ["hierarchy_expanded"], to: ["hierarchy", "hierarchy_expanded"] } as const),
    Object.freeze({ kind: "field", from: ["hierarchy_merged"], to: ["hierarchy", "hierarchy_merged"] } as const),
    Object.freeze({ kind: "field", from: ["float_window"], to: ["float_windows", "float_window"] } as const),
  ]),
  "app-state": Object.freeze([
    Object.freeze({ kind: "field", from: ["tool"], to: ["tool", "tool"] } as const),
    Object.freeze({ kind: "field", from: ["mode"], to: ["mode", "mode"] } as const),
  ]),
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
