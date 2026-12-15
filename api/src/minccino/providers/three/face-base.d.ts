/** 片段着色器里的声明和两个函数。GLSL1、GLSL3 都能用（three 在 GLSL3 里把 texture2D 定义成 texture）。 */
export declare const FACE_BASE_GLSL = "\n  uniform sampler2D uMap;\n  uniform vec2 uMapSize;\n  uniform bool uShowTexture;\n  uniform bool uMarkTint;\n  // uv = aUv \u4F20\u4E0B\u6765\u7684\u90A3\u4E00\u683C\u3002\u4EA4\u56DE\u90A3\u4E00\u683C\u7684\u753B\uFF08sRGB\u3001\u4E0D\u9884\u4E58\uFF09\uFF1B\u8FD9\u91CC\u6CA1\u6709\u753B = \u900F\u660E\u3002\n  vec4 faceTexture(vec3 uv) {\n    return uShowTexture && uv.z > 0.5 && uMapSize.x > 0.0 ? texture2D(uMap, (floor(uv.xy) + 0.5) / uMapSize) : vec4(0.0);\n  }\n  // c = \u9762\u7684\u5E95\u8272\u3002\u4EA4\u56DE\u753B\u76D6\u4E0A\u53BB\u4E4B\u540E\u7684\u989C\u8272\uFF08sRGB\uFF09\u3002\n  vec3 faceBase(vec3 c, vec3 uv) { vec4 t = faceTexture(uv); return mix(c, t.rgb, t.a); }\n  // \u9009\u4E2D / \u60AC\u505C\u7684\u9762\uFF1Afill = \u6362\u6210\u72B6\u6001\u8272\uFF1Btint = \u5F80\u72B6\u6001\u8272\u62C9\u4E00\u534A\u3002\n  vec3 faceMarked(vec3 c, vec3 mark) { return uMarkTint ? mix(c, mark, 0.5) : mark; }";
/** 这一段要的 uniform（几条 shader 共用同一组对象：换图、换开关大家一起变）。 */
export interface FaceBaseUniforms {
    readonly uMap: {
        value: unknown;
    };
    readonly uMapSize: {
        value: unknown;
    };
    readonly uShowTexture: {
        value: boolean;
    };
    readonly uMarkTint: {
        value: boolean;
    };
}
