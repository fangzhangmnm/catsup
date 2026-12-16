// minccino/providers/three/face-base.ts —— 面的底色那一段：线稿、纸、全量三条面 shader 共用（绘制工单第 34 刀）。
// created 2026-12-14 by Claude Opus 5.5（user 12-13：「我想在白的盒子上涂，或者说我画一个黄色，它就是黄色而不是黄乘灰色」「别的画风也要显示画」）
//
// 一张面的底色 = 顶点的颜色（现在没有物体色、面色，一律白；第 43 刀换成照读法交的颜色，这一段不用再改），
// 有画的地方（image_mapping 里名字是 color 的那一行的图）换成画的颜色：不乘底色，画黄色就是黄色。光照照旧乘在后面，归各条 shader。
// 选中的面怎么画也在这里（画风的 marks.faces）：fill = 换成状态色，tint = 往状态色拉一半（画还看得见）。
//
// 每样东西的来处：
//   aUv（顶点属性，vec3）= 这个顶点在图上的像素坐标 + 这张面有没有位置（z：1 / 0）；几何上没有这个属性 = 显卡给的缺省 0 = 没有画。
//   uMap / uMapSize = 这一份几何的图（Renderer3.bindMap 每画一个槽之前换；uMapSize 是 0 = 这一刻没有图）。
//   uShowTexture = 画风的表面「显示贴图」开着（compile.ts 算好交进来；三种表面都管，第 49 刀起：底色是哪一种由各条 shader 先定好再交进来）。
//   uMarkTint = 画风的 marks.faces 是 tint。
// 洞（alpha cutout；绘制工单第 61 刀，2026-12-15，Claude Fable 5.2；user 12-13：背景的眼睛关掉才是打洞）：这一格有画、而画在这一格的 alpha 不到一半 = 这一格不画（faceHole）。
//   引擎只照交来的图的 alpha 办，不知道背景、图层：上游的画背景显示着 = 交来的图整张不透明 = 没有洞。不做半透明。
//   没有画的面（没有图、这张面在图上没有位置、「显示贴图」关着）不是洞，照旧画底色。
//   洞是几何上的事：每一遍把面画进深度的画面都要照同一个 faceHole 丢掉——三条面 shader（像素描边读的就是它们写的深度）、线露不露读的面的平面（line-visibility.ts）、
//   遮蔽的深度（ao-bake.ts）。往引擎里再加一遍画面的深度 = 材质带上 HOLE_VERT / HOLE_FRAG 那几句和这一组 uniform（换图的钩子 Renderer3.bindMap 认的是 uMap 那个对象）。
// 不是洞的格一律照不透明画、用画自己的颜色，不照 alpha 混底色（绘制工单第 62 刀，2026-12-15，Claude Opus 5.5；同 glTF 的 MASK）：
//   混的话笔画软边上 alpha 在一半到 1 之间的那一圈透出白的底色 = 白边。
// vUv 一律声明成 centroid：开着抗锯齿时，三角形边上的像素中心可以在三角形外面，照中心插值的 uv 会跑到 chart 外面那一格（空的 = 洞），
//   填满的面沿着棱漏出一串点。往引擎里再加一条读 aUv 的面 shader = 进出两头都写 centroid。
// 取样拿到的是存着的 sRGB 的数（不预乘）；取那一格的正中：放大缩小都是最近的那一格，不靠贴图自己的取样设置（上游交来的那一种引擎不许改）。

/** 片段着色器里的声明和两个函数。GLSL1、GLSL3 都能用（three 在 GLSL3 里把 texture2D 定义成 texture）。 */
export const FACE_BASE_GLSL = /* glsl */`
  uniform sampler2D uMap;
  uniform vec2 uMapSize;
  uniform bool uShowTexture;
  uniform bool uMarkTint;
  // uv = aUv 传下来的那一格。交回那一格的画的颜色（sRGB）和有没有画（a：1 / 0）。先问过 faceHole 再叫：alpha 不到一半的格不会到这里。
  vec4 faceTexture(vec3 uv) {
    return uShowTexture && uv.z > 0.5 && uMapSize.x > 0.0 ? vec4(texture2D(uMap, (floor(uv.xy) + 0.5) / uMapSize).rgb, 1.0) : vec4(0.0);
  }
  // 这一格是不是画上的洞（文件头）。
  bool faceHole(vec3 uv) {
    return uShowTexture && uv.z > 0.5 && uMapSize.x > 0.0 && texture2D(uMap, (floor(uv.xy) + 0.5) / uMapSize).a < 0.5;
  }
  // c = 面的底色。交回有画的地方换成画的颜色之后的（sRGB）。
  vec3 faceBase(vec3 c, vec3 uv) { vec4 t = faceTexture(uv); return mix(c, t.rgb, t.a); }
  // 选中 / 悬停的面：fill = 换成状态色；tint = 往状态色拉一半。
  vec3 faceMarked(vec3 c, vec3 mark) { return uMarkTint ? mix(c, mark, 0.5) : mark; }`;

/** 只写深度的那几遍画面（线露不露读的面的平面、遮蔽的深度）要的洞的判断：顶点着色器里的声明和 main 里的一句；片元着色器里的声明和 main 开头的一句。GLSL3。 */
export const HOLE_VERT_DECL = /* glsl */`in vec3 aUv; centroid out vec3 vUv;`;
export const HOLE_VERT_MAIN = /* glsl */`vUv = aUv;`;
export const HOLE_FRAG_DECL = /* glsl */`centroid in vec3 vUv;
${FACE_BASE_GLSL}`;
export const HOLE_FRAG_MAIN = /* glsl */`if (faceHole(vUv)) discard;`;

/** 这一段要的 uniform（几条 shader 共用同一组对象：换图、换开关大家一起变）。 */
export interface FaceBaseUniforms {
  readonly uMap: { value: unknown };
  readonly uMapSize: { value: unknown };
  readonly uShowTexture: { value: boolean };
  readonly uMarkTint: { value: boolean };
}
