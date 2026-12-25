import type { PlanarBrepWrite, Reference } from "./base.ts";
/** 一对并点的报告。旧行看这一对开始时，added 看这一对结束时，后面仍可能消失。 */
export interface Merged {
    /** from 和 into 之间那条边：没了。 */
    readonly collapsedEdges: readonly number[];
    /** from 上的边（from，x）没了，接替它的是已经在的（into，x）= kept。 */
    readonly mergedEdges: readonly {
        readonly dead: number;
        readonly kept: number;
    }[];
    /** from 上的边（from，x）没了，接替它的是为它新加的（into，x）= added。 */
    readonly replacedEdges: readonly {
        readonly dead: number;
        readonly added: number;
    }[];
    /** 只报这一对结束时还在、由 from 改指到 into 的角。 */
    readonly movedCorners: readonly number[];
    /** 留下的圈上，多个连续位置缩成一个。corners 含 kept，照正面走向（frontClockwise 假 = 沿 next，真 = 逆着 next），从入口到出口。
     *  记录的是角的每次经过。没缩在一起的两次经过不共用来历。 */
    readonly cornerRuns: readonly {
        readonly kept: number;
        readonly corners: readonly number[];
    }[];
    /** 这次换圈实际删掉的全部角，含 cornerRuns 里除 kept 外的角。整圈删掉只报删除。 */
    readonly removedCorners: readonly number[];
    /** 实际删掉的全部洞和面。fused 里的 hole 计入 removedHoles 一次。 */
    readonly removedHoles: readonly number[];
    readonly removedFaces: readonly number[];
    /** 两圈在 at 临时接起来。hole 是撤下的洞行，keptHole 是另一行洞，−1 表示外圈。
     *  cuts 是在两圈上选的两个角，先报续用圈再报撤下圈。两次经过各自保留。 */
    readonly fused: readonly {
        readonly face: number;
        readonly hole: number;
        readonly keptHole: number;
        readonly at: number;
        readonly cuts: readonly [number, number];
    }[];
    /** 汇总这对并点中换圈、删边、删点清掉的格。 */
    readonly cleared: readonly Reference[];
}
/** 并点：先查点名。照给定先后，每对须为两个不同的活点，先前的 from 已死。整批点名不合法则一格不写。
 *  结果与 pairs 一一对应，同序接来历。后一对看前一对做完的样子。距离和归属由结算机筛。
 *  照原子的定义，四步（先后不能换：改道要用的边得先在）：
 *    1. from 的每个邻居 x（into 除外）：into 和 x 之间没有边就加一条（addEdges）。
 *    2. 换圈一次（setLoops）。先在圈上把 from 当 into，跨首尾的连续同点也缩成一个，隔开的不缩。
 *       单独的 from 用 move。连续一段留正面走向最后一个旧 into，整圈同点直接删圈。先缩再数，再接圈。
 *       不足三个角删洞或删面连洞。余下同面共点的两圈照提案第二节接成一圈，存续的洞指定旧行。
 *    3. 删掉 from 上所有的边（removeEdges）：这时没有角用它们了。
 *    4. 删点 from（removePoints）。
 *  例（四边形 ABCD、没有对角线，A 并进 B）：加边 BD；圈 A→B→C→D 换成 B→C→D（D 的角改走 BD）；删 AB、AD；删 A。
 *  工作量：两端的关联项、涉及的圈长和连带删掉的行。 */
export declare function mergePoints(write: PlanarBrepWrite, pairs: readonly {
    readonly from: number;
    readonly into: number;
}[]): readonly Merged[];
