// src/derived-data/unkeyed.ts —— 整份只有一份、照账补的派生数据的小类 UnkeyedDerivedData（上岸表第 93 件，2026-11-29）。
// created 2026-11-29 by Claude Fable 5.2。名字 user 2026-11-29 定的（「Unkeyed可以」）：和基类「按键留很多份」对着说——它没有键，整份只有一份。
// user 11-29：「patch 递账：精简，保持行为不变」——部件图、依赖图、没存的 asset 的清单、测试夹具各写了一遍「把两次补之间收到的账记着，补的时候用」，收到这里。
// 基类（./base.ts）的口没动：基类的 patch 照旧不递账。这个小类替子类把账记着，子类只说三件事：听哪一个输入、怎么从头算（build）、一笔账怎么补（apply）。
// 只给「整份只有一份」的用：取账和补是同一次读里连着做的，记着的账攒不起来。
//   每样东西一份的不许照这个做——账从输入里取出来之后没有人替它并了，一份留着却很久没人问的会一笔一笔攒下去（occurrence 的表因此每个根自己开一本账）。
// edited 2026-11-30 by Claude Fable 5.2（上岸表第 111 件）：第 106 件加的交细账的口（details / tell，连同「下游来取细账时先把自己补好」那条例外）拿掉了，别再找。
import { DerivedData, type DerivedDataInput, type DerivedDataList } from "./base.ts";

/** 那唯一的一份的键（名单的照片里这一格叫 all）。 */
const ONE = "all";

/** V = 算出来的东西；A = 输入交来的账。 */
export abstract class UnkeyedDerivedData<V, A> extends DerivedData<typeof ONE, V> {
  /** 上一次补之后收到的账，照先后。没留着那一份的时候不记。 */
  readonly #log: A[] = [];
  protected constructor(name: string, list: DerivedDataList, input: DerivedDataInput<A>) {
    super(name, list);
    this.listen<A>(input, (account, mark) => {
      if (mark.kept(ONE)) this.#log.push(account); else this.#log.length = 0;
      mark(ONE, "patch");
    });
  }
  /** 从输入从头算一份。 */
  protected abstract build(): V;
  /** 把一笔账补进 value（照现在的输入）。抛了 = 基类记下第一个错、从头算。 */
  protected abstract apply(value: V, account: A): void;
  /** 现在的那一份（先取账、该补的补）。拿到就用，不留着。 */
  protected whole(): V { return this.get(ONE); }
  protected compute(): V {   // 只在「要留着的那一份从头算」时叫到：现在的输入里已经有账上的全部
    this.#log.length = 0;
    return this.build();
  }
  protected patch(_key: typeof ONE, value: V): boolean {
    try { for (const account of this.#log) this.apply(value, account); } finally { this.#log.length = 0; }
    return true;
  }
  /** 从头算一份、不留（名单拍照用）：不碰记着的账。 */
  override fromScratch(): V { return this.build(); }
}
