export interface XmlHandler {
    /** name、属性名都不带前缀。 */
    open(name: string, attributes: ReadonlyMap<string, string>): void;
    close(name: string): void;
}
export declare function walkXml(text: string, h: XmlHandler): void;
