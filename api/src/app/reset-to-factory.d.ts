/** ☰ →「开发者」→「还原出厂设置…」。全程用页面里的面板；做成了 = 带标记刷新，不在这一页说做成了。 */
export declare function resetToFactory(d: {
    beforeWipe(): Promise<void>;
}): Promise<void>;
/** 开机第一件事（谁都还没开自家的库之前）：网址带着两分钟内的标记 = 上一页刚还原出厂，自家的四个库再删一遍（删的请求排在之后的打开前面）。
 *  交回一个等着的结果：说一句剩没剩、把标记从地址栏拿掉。没有标记 = null。 */
export declare function finishResetAtBoot(): Promise<void> | null;
