/** 带种子的随机数：每叫一次交 [0, 1) 里的下一个数。种子按 32 位无符号整数取。 */
export declare function seededRandom(seed: number): () => number;
