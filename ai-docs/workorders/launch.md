# 首发

> created 2026-12-28 by Claude Code，依据 user 当天的单子和刀序。现状核对到本地 `main@f29ed92bc`。

<!-- pwa-workorder:v1 -->
| 刀号 | 状态 | 前置 | 标题 |
| --- | --- | --- | --- |
| 1 | done | - | 收起五样没接通的入口 |
| 2 | done | - | 补上部署和打包漏掉的文件 |
| 3 | done | - | 按现在的程序写使用手册 |
| 4 | done | 1,2,3 | 升补丁号，推开发版，走一遍首发流程 |
| 5 | done | 4 | 推正式版，做 GitHub release 和 itch 包 |
| 6 | todo | 5 | 网站搬到腾讯云 EdgeOne |
| 7 | todo | 6 | 发宣发帖 |
<!-- /pwa-workorder -->

第 1、2、3 刀互不相干，可以分头做，都接在 `launch-0.24` 上（见第 4 刀），一起进第 4 刀。工单和状态仍在本地 main 上改。

## 缘由

user 2026-12-28：「Catsup 帮我弄一个宣发工单，快，敏捷」，附五样暂时关掉的功能和三处「真的有裸露的电线」；工程存取、图片导入保留。同日定后半段：「最后一刀是push prod然后做release和itch包，看一下我们的约定，然后最后一刀之后一刀是折腾腾讯云。再之后是post 宣发」。

清点和实测的依据在[欠账表第一节](../20261123-v2-debt-ledger.md)「首次公开预览要临时隐藏的入口」。

## 第 1 刀：收起五样没接通的入口

不露出来，不是画灰。已有的几何命令、触控导航、笔的输入都不动。

| 收起的 | 在哪 | 怎么收 |
| --- | --- | --- |
| GLB / OBJ 导入 | `src/app/boot.ts` 的 `page.import` | 拿掉这一项 |
| GLB / OBJ 导出 | 同上 `page.exportModel` | 拿掉这一项；「导出…」里留「一份副本（.catsup）」 |
| 手指也能画 | 同上 `page.finger` | 拿掉这一项 |
| 抬笔宽限 | 同上 `page.liftGrace` | 拿掉这一项 |
| 边标注 | `src/controller/placement.ts` 自由建模的 `mark` 组 | 拿掉整组，不留空的分隔线；工具名和图标留着 |

- 没人用的 `NOT_YET_IO`、`NOT_YET_INPUT` 一起删，旁边的注释改成现状。老程序 `src/app/main.ts` 不进编译，不动。
- 验收：无头截图看 ☰ 文件页、设置页、左栏；「导入图片…」「粘贴图片」「打开…」「导出… → 一份副本」都在。不新写界面自动化测试。
- 恢复的条件记在欠账表那一节，做完在那里销账。

**收工**（Claude Code · 2026-12-28）：五样都收起了，欠账表已改。进首发的是分支 `launch-1` 的 `a7c62367a`，接在 `c2470bef5` 上，没合进 `launch-0.24`。同一份改动在基线改定之前已合进本地 main（`e04203e28`），没推；`launch-1` 合回 main 试过，没有冲突。改了 `boot.ts`、`placement.ts`、`ui-interface.ts` 的注释，连同大局图《交互的规则》的左栏。类型检查过；`npm test` 普通档在 `a7c62367a` 上 150 个文件 1568 过、0 红，在 `e04203e28` 上 170 个文件 1847 过、0 红，两边红线守卫和画画内核那一套也过。合进 main 时脚本提醒的完整随机乱走（`--full`）没跑。无头截图看过左栏、☰ 文件页、「导出…」、设置页，要保留的几项都在，页面没报错。没升版本号、没构建，归第 4 刀。

## 第 2 刀：补上部署和打包漏掉的文件

- **官网漏 `boot-guard.js`**：`.github/workflows/deploy.yml` 里 `compose` 的文件清单加上它。2026-12-28 实测 `/boot-guard.js` 和 `/dev/boot-guard.js` 都是 404；两份 `7zz.wasm` 都是 200，官网的加密不缺文件。
- **itch 包漏 7-Zip 运行库**：`scripts/pack-site.mjs` 的 `copySite` 只拷 `index.html` 直接引用的文件，`src/crypto/sevenzip.ts` 用到时才载的 `vendor/7z-wasm/7zz.umd.js`、`7zz.wasm` 没进包。补上这两个和同目录的 `License.txt`。
- **备用版（双击打开的那一份）光拷文件不够**：它也走 `copySite`，但 `sevenzip.ts` 用 `fetch` 取 wasm，双击打开的页面读不了旁边的文件（读代码的判断，没实测）。第 5 刀的 release 要放这一份，所以照[家族规则书](../../../ai-docs/20261103-three-shapes-rulebook.md)第 3.5 节，把 wasm 做成旁边的 `.data.js`，用到才载，交出去之前核哈希。样板 = MoonSinger `scripts/pack-local.mjs`。
- **守卫**：部署清单漏文件是第二次（第一次 2026-09-20 漏 `vendor/`）。加一条单测：`index.html` 引用的本地文件、`service-worker.js` 的预缓存清单，都要被 `deploy.yml` 的清单盖住；`sevenzip.ts` 里的两个路径都要在 itch 包里。
- 验收：itch 包放进跨域框，备用版双击打开（`file:`），各开一份加密的 `.catsup.zip`，输口令能打开、内容对；口令错时说得清楚。

**收工**（Claude Code · 2026-12-28）：三处漏件都补上了，守卫单测加了。进首发的是分支 `launch-2` 的 `83e2da60e`，接在 `c2470bef5` 上，没合进 `launch-0.24`，也没进本地 main。

- 备用版的 wasm 从旁边的 `7zz.wasm.data.js` 取，读口是新文件 `src/resources.ts`，三种部署方式都核源码里钉的哈希。备用版直接 `fetch` 会不会失败没有单独试。
- 查出一处顺带改了：加密库把解密时抛的错一律当成「口令不对」，所以缺 7-Zip 的包里输对了口令也会说不对。现在 7-Zip 起不来时说的是 7-Zip 的事。
- `npm test` 普通档 150 个文件 1571 过、0 红，红线守卫和画画内核那一套也过，类型检查过。`local-smoke.mjs` 19 过，`itch-fixture.mjs` 16 过，两份包都用 `--fresh` 从这份源码现打，都走了：加密、导出、换空白浏览器打开、口令错一次再对、导出明文和加密之前逐条目一样。备用版另试了 7-Zip 的文件少了、坏了一个字节。都是无头 Chromium，Safari、Firefox 没试。
- 官网的 `boot-guard.js` 要等第 4 刀推了开发版才看得到 200。没升版本号、没构建，归第 4 刀。

## 第 3 刀：按现在的程序写使用手册

现在 `src/app/help-sheet.ts` 只出快捷键表，开头写着「正文还没有重写」。老正文 `src/app/readme-docs.ts` 讲的是老程序，不拿来改。

- 正文短，一屏到两屏：这是什么；转视角（鼠标、触控、笔）；从方块挤出第一个形状；切到绘制画一笔；保存、打开、导出副本；网盘和图库（itch 和备用版没有网盘）；加密；出了问题去哪报告。只写现在能做的。
- 中文一份、英文一份，同一张面板里切换。界面其余部分仍是中文，这一轮不做整套翻译。英文这一份是按「目前只有中文」读出来的范围，user 没逐字说。
- 快捷键表现在不出绘制那一层：`src/controller/keymap.ts` 的 `LAYER_DOCS` 没有 `paint`，`help-sheet.ts` 的 `SHOWN` 也没有。补上。先看 `test/keymap.test.ts` 「层没有名字」那一条现在是不是红的。
- 顺手把 `README.md` 的「现状」改到现在，它停在 v0.3.0，讲的是老内核。
- 验收：照着手册在无头浏览器里走一遍，每一句都做得到；文字给 user 过目。

**收工**（Claude Code · 2026-12-28）：手册写好了，中文、英文各一份，同一张面板里切换，一开始照浏览器的语言。进首发的是分支 `launch-3-handbook` 的 `0e26ae5d8`，接在 `c2470bef5` 上，没合进 `launch-0.24`，也没进本地 main。文字已交 user 过目，user 要改就在这个分支上接着改。

- user 当天说「如果英文有缺也可以一起翻译一下」。做了的英文：手册正文、快捷键表、`README.md` 里一段。界面别处仍是中文，英文手册在每个钮的英文名后面带着界面上的中文。
- 快捷键表补了「绘制」那一层，另拿掉现在按不响的（剪切、拷贝、搜索、轮不到的 X、镜像会话、步行）。`test/keymap.test.ts` 在老名单里，平时不跑，所以那一层没名字没人报；新的 `test/handbook.test.ts` 查层名和英文齐不齐。
- `npm test` 普通档在 `0e26ae5d8` 上 151 个文件 1572 过、0 红，红线守卫和画画内核那一套也过，类型检查过。
- 照手册走的是无头 Chromium，只模拟了触摸和笔。没走到的：登录网盘、图库里的自动保存（读代码写的），iPad 上分享到「文件」，「强制更新」。
- 和 `launch-1`、`launch-2` 试合没有冲突。第 4 刀合到 `github/main` 时 `README.md` 会撞，合回本地 main 时 `README.md`、`test/run.mjs` 会撞：README 用这一刀的，`run.mjs` 两边的行都留。
- 走的时候看到两处程序的毛病，没在这一刀修，记在[欠账表第一节](../20261123-v2-debt-ledger.md)「首次公开预览」那一节末尾。

## 第 4 刀：升补丁号，推开发版，走一遍首发流程

- **基线 = 线上开发版的 v0.24.0**（user 2026-12-28：「chatgpt说的是从0.24.0」；本节原来写的「从本地 main 出」作废）。首发分支 = `launch-0.24`（工作树 `.claude/worktrees/launch-0.24`），起点 `9bc997390` = 打出线上那个包的提交，另带一个换许可证的提交 `c2470bef5`。不从 `github/main@fcf699dc9` 开：那里的源码在打包之后又进了元婴返工等 78 个提交，没重新构建过，从那里一构建就不是 v0.24.0 了。
- 第 1–3 刀各在自己的分支上做，分支接在 `launch-0.24` 上，提交后停在那里，不用 `ship-main.sh` 合 main。这一刀把三个分支合进 `launch-0.24`，再升号、构建。
- 推开发版：`launch-0.24` 不在 `github/main` 的后面，不能快进。在 `github/main` 上合并 `launch-0.24`，产物（`dist/`、`index.html`）用 `launch-0.24` 的那一份、不重新构建，推到 github 的 main；随后把这个合并合回本地 main，两边不错位。不走 `ship-main.sh`，它查的几样手动核：版本号比远端新、升号之后没再改随应用发出去的文件、`index.html` 指着的包在树里。
- 正式版用 `launch-0.24` 本身：现在的 `prod` 是它的祖先，可以快进，源码和产物对得上。
- 照[本仓流程](../20261221-workflow.md)：`bump.sh` 升补丁号，`scripts/build.sh`，产物和版本一起提交。
- 走一遍：默认方块挤出、绘制、撤销重做、导出副本、换空白浏览器重开；网盘登录只核对入口在。
- 红线：升号后的提交上 `npm test`（自带红线守卫和画画内核那一套）和 `node test/par.mjs --full` 都要绿。原来写的 `probe-sweep.mjs --redline` 作废：那九个探针操作的是老程序 `src/app/main.ts` 露出来的 `__catsup`，新程序没有；2026-12-17 在 v0.23.287 上的那一次八个全红，也是这样。
- 基线核过（Claude Code · 2026-12-28，在 `c2470bef5` 上）：重新构建和线上 `/dev/` 的包一致；类型检查过；`npm test` 1568 过、0 红；`--full` 41 过、0 红；真浏览器里画、Esc、撤销、重做、下载都对；存出的文件用同日的本地 main 打开，画面逐像素一样，能接着画。没核：iPad 真机、网盘同步、加密工程。
- 收工写一行：跑了哪一档、结果、提交号。

**收工**（Claude Code · 2026-12-28）：v0.24.1 推上了开发版，线上 `/dev/` 的包和仓里的逐字节一样，`boot-guard.js` 是 200。

- 提交：`launch-0.24` 的 `605a00273`（第 5 刀的 `prod` 快进到这一个）；开发版主线上的合并 `2e92418d8`；合回本地 main 的 `c9e921704`。
- 第 3 刀走出来的两处毛病一起修了（`128fd6366`）：右键拖转视角不再弹菜单，手册的右键那一句不再只提 Windows；确认框的危险钮改成红底白字。
- 在 `605a00273` 上：`npm test` 1575 过、0 红；`--full` 41 过、0 红；itch 包冒烟 16 过；备用版冒烟 19 过，两个都含加密工程存了再开。
- 合并之后：开发版主线 `npm test` 1612 过、0 红，类型检查两处报错在 `test/open-command-whole.test.ts`，那里原来就有，本地 main 已修；本地 main `npm test` 1854 过、0 红，类型检查过。
- 首发流程照 `deploy.yml` 拼出来的站点走：挤出、建画布画一笔、撤销重做、导出副本、换空白浏览器重开（画面逐像素一样）、图库里有「登录网盘」、中英手册都打得开。没有 404，没有页面报错。
- 没核：iPad 真机、网盘登录和同步、macOS 上的右键拖、Safari 和 Firefox。

## 第 5 刀：推正式版，做 GitHub release 和 itch 包

**动手前 user 说一句「推」**（家规硬规则 5）。

- **线上已有一份正式版**：`https://catsup.weebpaint.com/` 现在是 v0.19.114（2026-11-14，老程序），远端 `prod` 分支在 `c9c134c32`，是 main 的祖先，可以快进。推上去之后老程序从根路径消失，老程序的 GLB 容器文件新程序明确拒开（欠账表里有实测）。推之前跟 user 说一次。
- 顺序：
  1. `prod` 快进到 `launch-0.24` 上第 4 刀验过的那个提交，推 github。核根路径的版本号、`boot-guard.js` 是 200。
  2. 打标签 `vX.Y.Z`，建 GitHub release，附件 `CatsUp-vX.Y.Z.zip` = 备用版（`scripts/pack-local.mjs`）。写法照 MoonSinger v0.17.59：下载解开、双击哪个文件、在哪些浏览器验过、完整版的网址。
  3. itch 推两个条目：`html` = 浏览器里玩（`scripts/pack-itch.mjs`），`local` = 下载的备用版。抄 MoonSinger 的 `scripts/push-itch.sh`、`push-local.sh`，但守卫用 WeebPaint 的那一种：HEAD 必须等于 prod。
- **只有 user 能做**，开工时一次说齐：
  - itch 上新建 CatsUp 的项目页（`fangzhangmnm.itch.io/catsup` 现在是 404），先存成草稿；
  - 第一次推完，在后台给 `html` 那一条勾「This file will be played in the browser」；
  - 这台机器的 butler 登录若已失效，重新授权一次。
- 验收：在 itch 草稿页里真打开一次，画一笔、下载工程；release 的 zip 下载回来双击能开。

**做到哪了**（Claude Code · 2026-12-28，user 当天说「推」）：

- 正式版：`prod` 从 `c9c134c32` 快进到 `605a00273`。根路径的包和仓里的逐字节一样，`boot-guard.js` 是 200。推 `prod` 本身触发的部署是失败的：Pages 的环境只许 `main` 和 `gh-pages` 部署。从 main 手动触发一次（`gh workflow run deploy.yml --ref main`）就换上了，流程本来就把两个分支一起拼。
- GitHub release：`v0.24.1`，附件 `CatsUp-v0.24.1.zip`。下载回来和本地那份一样，解开跑备用版冒烟 19 过、0 红。
- itch：项目 `fangzhangmnm/catsup` 已由 user 建好，没公开。`html` 和 `local` 两条都传了 v0.24.1，处理完成。传之前 itch 包冒烟 16 过、0 红。
- 这次直接叫 butler 传的（用画画仓 `tools/butler/butler`，本机登录有效），`scripts/push-itch.sh`、`push-local.sh` 没写。
- 12-28 留待验收的是 itch 草稿页能否在浏览器里打开、画一笔和下载工程。次日已核对。

**草稿页验收**（GPT-6（小版本、变体未知）· Codex · 2026-12-29，用户提供访客预览链接，要求看最终版）

- 实际 itch 页面、未登录 Chromium、英文浏览器环境。点 Run tool 打开 v0.24.1，在默认方块上切到绘制、画笔、创建画布，用默认自动 UV 画一条黑线。从保存窗口点下载，收到 11,253 字节的 `.catsup`，完整性检查通过。另开无缓存的浏览器上下文再进预览页，将下载的工程拖入，笔迹还在。两次 1440×950 截图中方块正面笔迹区域（570,230 起，170×154）解码后像素一致。
- 手机和平板用 Chromium 模拟触控与设备标识，只验启动。两者都能进入全屏，手机入口还有 itch 的设备不适配提示。没进管理后台。预览入口可用，去掉预览参数时普通访客仍得到 404。公开由用户决定，见第 7 刀。本次没有改线上状态。
- 和 12-28 已记录的 release 验收合并，第 5 刀完成。验收记录不留预览密钥。

**v0.24.8 备好了，等 user 说「推」**（Claude Code · 2026-12-30，user：「修一下，然后把推送什么的都准备好，itch好了我会叫你推，你不用轮询它」）

- 要推的提交 = `666aea154`（开发版已推）。比正式版 v0.24.4 多：模型导入导出、合并进带镜像的物体、炸开合并先解开画、英文界面补导出和恢复那几句。
- 在这个提交上：类型检查过；`npm test` 1898 过、0 红；`--full` 180 过、0 红；itch 夹具 16 过，备用版冒烟 19 过，英文走查过；英文界面下在 itch 框里画一笔、四种格式导出再导回都过。没核：Blender、Unity、切片软件实际打开，iPad 真机，Safari。
- 备好的东西在主文件夹 `.local-build/release-v0.24.8/`（不进 git）：`CatsUp-v0.24.8.zip`、`notes.md`（release 正文）、`itch/html`、`itch/local`。没有了就在 `666aea154` 上用两个打包脚本重打。
- user 说「推」之后，在仓根依次做：
  1. `git push github 666aea154:refs/heads/prod`，再 `gh workflow run deploy.yml --ref main -R fangzhangmnm/catsup`（推 prod 自己触发的那一次会失败，Pages 只许 main 部署）。核根路径的包 = `catsup-2d2ce567b56d.mjs`。
  2. `gh release create v0.24.8 .local-build/release-v0.24.8/CatsUp-v0.24.8.zip -R fangzhangmnm/catsup --target 666aea1541b5e71dfd88ee8c9b8db45a4e46eabf --title "CatsUp v0.24.8" --notes-file .local-build/release-v0.24.8/notes.md`
  3. butler（画画仓 `tools/butler/butler`）：`push .local-build/release-v0.24.8/itch/html fangzhangmnm/catsup:html --userversion v0.24.8`，`itch/local` 同样推到 `:local`，再 `status fangzhangmnm/catsup` 看处理完没有。
- 12-30 19:48 前后 itch 的作品页和上传接口都不通，是 itch 那边的故障。

## 第 6 刀：网站搬到腾讯云 EdgeOne

照[家族做法](../../../ai-docs/20261128-edgeone-pages-hosting.md)第三节的顺序做，坑看第四节。项目名照惯例 `catsup-site`，域名 `catsup.weebpaint.com`。GitHub Pages 照发，当热备。

- AI 先做：`deploy.yml` 加上传那一步，根目录加 `edgeone.json`。CatsUp 的主程序是 `.mjs`，不补文件类型就开不了机。没有密钥时这一步自己跳过，所以可以提前合进去。
- `deploy.yml` 照被推的那个分支跑，main 和 prod 两边都要有这一步；推 prod 再问一次 user。想省掉这一次，就把这两处改动提前放进第 4 刀。
- **只有 user 能做**，一次说齐，写明「证书签下来之前别改 DNS」：
  1. 把 `EDGEONE_API_TOKEN` 填进 CatsUp 仓的 Actions 密钥（现在没有）；
  2. 新项目绑自定义域名，按提示加验证记录；
  3. 证书选「DNS 委派验证」，等签下来；
  4. 在 Porkbun 把 `catsup` 的 CNAME 改过去。
- 域名不变，浏览器里存的作品、设置、登录都还在。
- 验收：`/` 和 `/dev/` 都是 200，`.mjs`、`.wasm`、`.webmanifest` 的类型对，无头浏览器两边都起得来。

## 第 7 刀：发宣发帖

- 素材、文案、成品都放[宣发仓](../../../20260821%20WeebPaint宣发/CLAUDE.md)，新建 `yyyymmdd CatsUp 首发/`；待办记宣发仓的 `ai-docs/20261111-promo-ledger.md`，这里不重抄。
- 现成的 `20260903 CatsUp 早期演示` 是 v0.2.15 的老程序，首发要重录。
- 字归 user，发帖只有 user 能点。发哪几个平台没定，开工时问一次。文案不提第 1 刀收起的几样，也不提硬表面推拉和 VR，新程序里还没有。
- 发帖前把 itch 页从草稿转成公开。

## 不在这一轮

- 高屏幕的左栏和「…」里还有别的灰格（缩放、坐标架、卷尺、量角器、圆规等），视图窗「单位」页有三行「还没接」。user 的单子里没有，不动。
- 浏览器的后退见 [browser-back.md](browser-back.md)。
