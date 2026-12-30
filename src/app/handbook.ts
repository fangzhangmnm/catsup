// src/app/handbook.ts —— 使用手册的正文（☰「帮助」→「使用手册」），中文、英文各一份。created 2026-12-28 by Claude Code（首发工单第 3 刀）
// 正文是 md-lite（src/app/ui/md-lite.ts）：段落、「- 」「1. 」列表、两个星号加粗、`code`、[文字](https://…)。画它的是 src/app/help-sheet.ts；快捷键表不在这里，从键表现算。
// 规矩：只写现在做得到的，每一句都在无头浏览器里照着走过一遍；提到的钮、菜单项照界面上现在的字写（界面改了字，这里跟着改）。
// 两份手册分别用对应语言的界面名称。
import { ISSUES_URL, SITE_URL } from "../config.ts";

export type HandbookLang = "zh" | "en";
export interface HandbookSection { readonly id: string; readonly title: string; readonly body: string }

const HOST = new URL(SITE_URL).host;

const ZH: readonly HandbookSection[] = [
  { id: "what", title: "这是什么", body: `CatsUp 是在浏览器里用的三维建模软件：从一个方块开始捏形状，再直接在模型上画颜色。键盘鼠标能用，iPad 配 Apple Pencil 也能用。

现在是早期版本。模型存成自己的 \`.catsup\` 文件，也能导入、导出 GLB、FBX、3MF 和 OBJ。` },
  { id: "view", title: "转视角", body: `- **鼠标**：按住中键拖 = 转，加 Shift = 平移，滚轮 = 缩放。按住右键拖也一样。
- **触屏**：一根手指拖 = 转，两根手指拖 = 平移，捏合 = 缩放。手指只管看；选东西、改形状、画画要用笔或者鼠标。
- **笔**：和鼠标左键一样，用的是手上的工具。换手指拖就是转视角。
- **右上角**：点彩色的轴球 = 正对那个方向，在那一圈里拖 = 转。下面三个钮是平移、缩放、把模型放回画面中间。` },
  { id: "extrude", title: "挤出第一个形状", body: `1. 打开就有一个方块。用「选择」点一下它的顶面，只选中这一张面。
2. 点左栏的「挤出」，按住顶面往上拖，松手。
3. 要准确的长度：松手之后在右下角的小窗里改；或者拖着的时候直接打数，比如 \`50cm\`，再按回车。
4. 不满意就撤销：Ctrl+Z，或者两根手指轻点一下。重做是 Ctrl+Y，或者三根手指轻点。

用键盘更快：选中面，按 E，挪鼠标，点一下定下来，Esc 取消。插入（I）和倒角（Ctrl+B）也是这个用法。左下角一直写着手上的工具现在能做什么。鼠标右键点一下、笔按住不动，会弹出更多命令。` },
  { id: "paint", title: "在模型上画颜色", body: `1. 把顶栏的「自由建模」换成「绘制」。
2. 拿左栏的「画笔」在模型上点一下。第一次画会出来一颗「创建画布…」，点它，再点「确定」。
3. 在模型上拖着画。左边两根滑条是大小和不透明度，点左上角的色块换颜色，按 E 在画笔和橡皮之间换。

图层在「大纲」窗的「图层」那一页，窗用顶栏的「大纲」钮打开。画完换回「自由建模」可以接着改形状，画过的还在。` },
  { id: "files", title: "保存、打开、导出副本", body: `- **保存**：顶栏的软盘钮，或者 Ctrl+S。电脑上的 Chrome 和 Edge 第一次问存在哪里，以后写回同一个文件。别的浏览器是下载一份，iPad 上可以分享到「文件」里。
- **打开**：☰「打开…」，或者把 \`.catsup\` 文件拖进来。从硬盘上打开的文件一开始是锁着的，防止误改；要存回原来的文件，先点顶栏的「接着改」。
- **导出副本**：☰「导出…」→「一份副本」，随时另外留一份。
- **给别的软件**：☰「导出…」里还有 GLB（网页、Blender）、FBX（Unity）、3MF（3D 打印，只有形状）、OBJ。导出的是形状和画上去的颜色，接着编辑请留着 \`.catsup\`。
- **导入模型**：☰「导入模型…」，或者把文件拖进来。OBJ 要和它的 \`.mtl\`、贴图一起选。大小或者朝向不对，在右下角的小窗里改单位和朝上的轴。
- **没存就关了**：下次打开会问要不要恢复。这一份是停手半分钟、或者切到后台时才留的，不能代替保存。` },
  { id: "gallery", title: "图库和网盘", body: `☰「图库…」可以登录 OneDrive（个人账号），或者在电脑上选一个文件夹。图库里的模型改过之后停半分钟会自己存。

用 OneDrive 时，模型放在网盘里 CatsUp 自己的文件夹，在别的设备上登录同一个账号就能接着做。CatsUp 只看得到这一个文件夹。

itch 上的版本和下载的备用版没有网盘，要用网盘请到 [${HOST}](${SITE_URL})。` },
  { id: "encrypt", title: "加密", body: `☰「加密保护…」设一个口令，之后存的都是加密的；导出副本时会问要加密的还是明文的。在图库外面，加密的文件叫 \`.catsup.zip\`，用 7-Zip 输同一个口令也能解开：里面的 \`data.bin\` 改名成 \`.catsup\` 就是原来的文件。

**口令忘了就打不开了，没有找回的办法。** 不想加密了，点 ☰「解除加密…」。` },
  { id: "help", title: "出了问题", body: `- **报告问题**：写在 [GitHub 的问题页](${ISSUES_URL})。请带上版本号（左下角），再贴上 ☰「帮助」→「调试日志」里复制的内容。日志里可能有文件名，发之前看一眼。
- **一直是旧版本，或者界面不对劲**：先保存，再点 ☰「帮助」→「强制更新」。存着的模型和设置不受影响。` },
];

const EN: readonly HandbookSection[] = [
  { id: "what", title: "What is this?", body: `CatsUp is a 3D modeling app that runs in your browser: start from a cube, push it into shape, then paint color straight onto the model. It works with a mouse and keyboard, and on an iPad with an Apple Pencil.

This is an early version. Models are saved as \`.catsup\` files; you can also import and export GLB, FBX, 3MF and OBJ.

CatsUp follows your browser language. You can switch the manual language independently.` },
  { id: "view", title: "Moving the view", body: `- **Mouse**: drag with the middle button to orbit, add Shift to pan, and use the wheel to zoom. Dragging with the right button does the same.
- **Touch**: drag one finger to orbit, drag two fingers to pan, and pinch to zoom. Fingers only move the view; to select, model or paint, use a pen or a mouse.
- **Pen**: works like the left mouse button, using the current tool. Drag with a finger to orbit.
- **Top right corner**: click a colored axis ball to look along that axis, or drag inside the circle to orbit. The three buttons below it pan, zoom, and bring the model back into view.` },
  { id: "extrude", title: "Extrude your first shape", body: `1. A new document starts with a cube. With Select, click the top face so that only this face is selected.
2. Pick Extrude in the left toolbar, drag the top face upward, and release.
3. For an exact length, edit the value in the small panel at the bottom right after you release. Or type a number while dragging, such as \`50cm\`, and press Enter.
4. To undo, press Ctrl+Z or tap with two fingers. To redo, press Ctrl+Y or tap with three fingers.

The keyboard is faster: select a face, press E, move the mouse, and click to confirm; Esc cancels. Inset (I) and Bevel (Ctrl+B) work the same way. The line at the bottom left always shows what the current tool can do. Right-click, or press and hold with the pen, for more commands.` },
  { id: "paint", title: "Paint on the model", body: `1. In the top bar, switch from Freeform to Paint.
2. Pick Brush on the left and click the model. The first time, a Create canvas button appears: click it, then click OK.
3. Drag on the model to paint. The two sliders on the left set size and opacity, the color swatch at the top left changes the color, and E switches between brush and eraser.

Layers are on the Layers tab of the Outliner window, which you open from the top bar. Switch back to Freeform to keep modeling; your painting stays on the model.` },
  { id: "files", title: "Save, open, export a copy", body: `- **Save**: the floppy disk button in the top bar, or Ctrl+S. Chrome and Edge on a computer ask where to save the first time, then write back to the same file. Other browsers download a copy; on an iPad you can share it to Files.
- **Open**: ☰ → Open, or drag a \`.catsup\` file into the window. A file opened from your disk starts out locked against accidental changes. To save back to it, first click Keep editing in the top bar.
- **Export a copy**: ☰ → Export → Download a copy, at any time.
- **For other apps**: ☰ → Export also offers GLB (web, Blender), FBX (Unity), 3MF (3D printing, shape only) and OBJ. These carry the shape and the painted color; keep the \`.catsup\` file for further editing.
- **Import a model**: ☰ → Import model, or drag the file into the window. Select an OBJ together with its \`.mtl\` and textures. If the size or direction is wrong, change the unit or the up axis in the small panel at the bottom right.
- **Closed without saving?** The next time you open CatsUp, it offers to restore your work. That copy is only taken after half a minute without changes, or when the page goes to the background, so it does not replace saving.` },
  { id: "gallery", title: "Gallery and cloud storage", body: `☰ → Gallery lets you sign in to OneDrive with a personal account, or pick a folder on your computer. Models in the gallery save themselves after half a minute without changes.

With OneDrive, models are kept in CatsUp's own folder. Sign in to the same account on another device to continue there. CatsUp can only see that one folder.

The itch version and the downloadable version have no cloud storage. For that, use [${HOST}](${SITE_URL}).` },
  { id: "encrypt", title: "Encryption", body: `☰ → Encrypt sets a password. From then on, everything you save is encrypted; when you export a copy, you choose between encrypted and plain. Outside the gallery, encrypted files are named \`.catsup.zip\`, and 7-Zip can open them with the same password: rename the \`data.bin\` inside to \`.catsup\` to get the original file back.

**If you forget the password, the file cannot be opened. There is no way to recover it.** To stop encrypting, use ☰ → Remove encryption.` },
  { id: "help", title: "Something went wrong", body: `- **Report a problem** on the [GitHub issues page](${ISSUES_URL}), in English or Chinese. Please include the version number (bottom left) and the text copied from ☰ → Help → Debug log. The log may contain file names, so take a look before you post it.
- **Stuck on an old version, or the interface looks wrong?** Save first, then use ☰ → Help → Force update. Your saved models and settings are not affected.` },
];

export const HANDBOOK: Readonly<Record<HandbookLang, readonly HandbookSection[]>> = { zh: ZH, en: EN };
