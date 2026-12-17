import { type BlockKeys } from "../../user-space/input-abstraction/index.ts";
/** 交回退名册。keyboard 每次现问；undefined = 现在不要键。 */
export declare const joinKeyedBlock: (el: HTMLElement, keyboard: () => BlockKeys | undefined) => (() => void);
