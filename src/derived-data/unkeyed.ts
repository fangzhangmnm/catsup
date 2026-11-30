// src/derived-data/unkeyed.ts —— 整份只有一份、照账补的派生数据的小类 UnkeyedDerivedData（上岸表第 93 件，2026-11-29）。
// created 2026-11-29 by Claude Fable 5.2。名字 user 2026-11-29 定的（「Unkeyed可以」）：和基类「按键留很多份」对着说——它没有键，整份只有一份。
// user 11-29：「patch 递账：精简，保持行为不变」——部件图、依赖图、没存的 asset 的清单、测试夹具各写了一遍「把两次补之间收到的账记着，补的时候用」，收到这里。
// 基类（./base.ts）的口没动：基类的 patch 照旧不递账。这个小类替子类把账记着，子类只说三件事：听哪一个输入、怎么从头算（build）、一笔账怎么补（apply）。
// 只给「整份只有一份」的用：取账和补是同一次读里连着做的，记着的账攒不起来。
//   每样东西一份的不许照这个做——账从输入里取出来之后没有人替它并了，一份留着却很久没人问的会一笔一笔攒下去（实例化物体的表因此每个根自己开一本账）。
//
// 交细账的口（上岸表第 106 件，edited 2026-11-29 by Claude Opus 5.5；口的样子是 Opus 定的实验性做法，user：「先做的看，而不是我批准的权威」）：
//   基类交给下游的只有「动过」（键只有一个 all）；第 93 件 user 说「细节可以先丢给子类，以后有第二个用户了再做」，第 106 件（放掉孤儿几何）就是第二个用户。
//   · 子类在 apply 里叫 tell(d) 说这一笔让哪几样动了（D 的样子子类定）；下游照普通输入 listen(它.details, …)，拿到的是这期间攒下的那几笔。
//   · 整份从头算过（补坏了、rebuild() 之后、中间有一段没留着）= 说不出是哪几样，交 "all"。文档打开后第一次算的那一次什么都不交：还没有「刚刚变了」可说。
//   · 和基类规矩不一样的一处：基类说「下游来取账时只标脏、不为了回答去算」；细账要先补好才说得出，所以下游来取细账时这里先把自己补好（代价随这期间的账）。
//     第一次取的时候没留着 = 整份算一次（第一次算，什么都不交）。补的时候抛了 = 这一次先不交（问它本身的人从 get 拿到那个错；补好了交 "all"）。
import { DerivedData, type DerivedDataInput, type DerivedDataList, type DerivedDataSubscription } from "./base.ts";

/** 那唯一的一份的键（名单的照片里这一格叫 all）。 */
const ONE = "all";

/** V = 算出来的东西；A = 输入交来的账；D = 交给下游的一笔细账（不交细账的子类不用管，缺省 never）。 */
export abstract class UnkeyedDerivedData<V, A, D = never> extends DerivedData<typeof ONE, V> {
  /** 上一次补之后收到的账，照先后。没留着那一份的时候不记。 */
  readonly #log: A[] = [];
  /** 下游各自的细账：null = 说不出（"all"）。 */
  readonly #detailSubs = new Set<{ items: D[] | null }>();
  /** 算过一次了（之后再整份从头算 = 交 "all"）。 */
  #built = false;
  protected constructor(name: string, list: DerivedDataList, input: DerivedDataInput<A>) {
    super(name, list);
    this.listen<A>(input, (account, mark) => {
      if (mark.kept(ONE)) this.#log.push(account); else this.#log.length = 0;
      mark(ONE, "patch");
    });
  }
  /** 从输入从头算一份。 */
  protected abstract build(): V;
  /** 把一笔账补进 value（照现在的输入）。抛了 = 基类记下第一个错、从头算。要交细账的在这里叫 tell。 */
  protected abstract apply(value: V, account: A): void;
  /** 现在的那一份（先取账、该补的补）。拿到就用，不留着。 */
  protected whole(): V { return this.get(ONE); }
  /** apply 里叫：这一笔让 d 动了，记进每个下游的细账。 */
  protected tell(d: D): void { for (const s of this.#detailSubs) s.items?.push(d); }

  /** 细账：下游 listen 它，拿到这期间攒下的那几笔；"all" = 说不出是哪几样。 */
  readonly details: DerivedDataInput<readonly D[] | "all"> = {
    subscribe: (): DerivedDataSubscription<readonly D[] | "all"> => {
      const s: { items: D[] | null } = { items: [] };
      this.#detailSubs.add(s);
      return {
        take: () => {
          // 先补好才说得出细账（见文件头）。补的时候抛了：这一次先不交，错由问它本身的人从 get 拿到。
          try { this.whole(); } catch { /* 见上一行 */ }
          const items = s.items;
          if (items !== null && items.length === 0) return null;
          s.items = [];
          return items ?? "all";
        },
        close: () => { this.#detailSubs.delete(s); },
      };
    },
  };

  protected compute(): V {   // 只在「要留着的那一份从头算」时叫到：现在的输入里已经有账上的全部
    this.#log.length = 0;
    const v = this.build();
    if (this.#built) for (const s of this.#detailSubs) s.items = null;
    this.#built = true;
    return v;
  }
  protected patch(_key: typeof ONE, value: V): boolean {
    try { for (const account of this.#log) this.apply(value, account); } finally { this.#log.length = 0; }
    return true;
  }
  /** 从头算一份、不留（名单拍照用）：不碰记着的账。 */
  override fromScratch(): V { return this.build(); }
}
