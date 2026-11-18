# 图库库和同步库对文件夹支持到什么程度（第 3 集刀 0 第一件，只读清点）

> created 2026-11-18 by Claude Opus 5.5（Catsup小弟）
> as-of 2026-11-18 · 同步库 = `20260813 internal-store` 的 `src/`（== 标签 v2.3.6，CatsUp 钉的就是 2.3.6）· 图库库 = `20260909 internal-gallery` 标签 **v0.8.10**（CatsUp 钉的 `internal-gallery-0.8.10.tgz`；最新 v0.9.3，和文件夹有关的差别单列）· CatsUp = worktree kernel-pool、分支 foundation-1、e9574120
> 只读了代码和文档，没改、没跑会写东西的命令；没碰 user 的云盘和私人记录。

出处写法：`store:` = `20260813 internal-store/src/`；`gallery:` = `20260909 internal-gallery/src/`（v0.8.10，用 `git show v0.8.10:<路径>` 看）；`d.ts:` = 2.3.6 包里的 `dist/create-store.d.ts`；`catsup:` = 本仓。

## 先说结论（一段话）

同步库按「一个文件夹一个文件夹」工作：能列一个夹里的东西（不递归）、能按身份读一份文件、能只读开头一段、能随机读任意一段、能新建文件、能建文件夹（离线也能建）、能删空文件夹、能把文件挪到别的夹。它**不懂相对地址**：身份一律是相对家的根的完整路径，`..` 它不拦也不解释——定义图那一层必须自己把地址换算成「相对家的根、不带 `..`」的身份再交给库，出了家就自己拒。图库库能进出文件夹、能删空夹、能把文件挪到「上一层或这一层的子夹」，**不能新建文件夹**（界面上没有这个钮），认什么后缀完全跟同步库的文档种类表走。文件夹家和网盘家在这几项上接口一样，差别在三处：「在线」的意思不同、存进一个还不存在的夹时文件夹家会失败（网盘家没验证）、挪文件的底层做法不同。

## 1. 能不能列一个文件夹里有什么

**能，只能一层一层列，不递归，没有「列全库」。**

- 唯一的列举口子是 `files.watchFolder(folder, cb, { onError })`：订阅一个夹，先给本机那一帧，云端到了再用同一个回调给一帧。声明 `d.ts:524`，实现 `store:create-store.ts:754–770`。
- 一帧长这样：`{ folder, items: Item[], folders: string[], complete, stale? }`（`store:listing.ts:125–136`）。`folders` 是**直接子夹**的完整路径。
- `Item`（`store:listing.ts:32–60`）：`identifier`（相对家的根的完整路径）、`syncState`、`size`、`lastModified`、`kind?`（**不是文档的文件没有 kind**，但照样列出来）、`tier`、`cloudSealed`、星、收起。
- 怎么拼出这一帧：本机缓存里这个前缀的键 + 云端这一夹的列表 + 还没建上云的「待建文件夹」（`store:listing.ts:202–262`）。
- 隐藏：名字最后一段以 `.` 开头的不列（`store:base/is-hidden.ts:12–16`），再加宿主给的 `hidden`（CatsUp 的 `HIDDEN_NAME_RE`，`catsup:src/app-store.ts:28`）。
- 不给列全库：`store:create-store.ts:1576–1577` 注释写明「不暴露 list / listAll / localKeys」，全库收敛只在库内部用。图库库那边也写死「永不 list 全库」（`gallery:core/data-face.ts:2`）。
- `complete:false` 的帧（云端还没到 / 列表不全）不许拿来判断「没有了」（技能文档和 `listing.ts` 的注释都这么说）。

**对定义图的含义**：「帮我找」（定稿 3.8：按 GUID 扫各份文件的头）要扫一个项目里所有文件，库里没有现成的递归列举，只能从项目根开始一夹一夹 `watchFolder` 往下走，每夹要等 `complete:true` 才算列全；离线时云端那半拿不到，只能如实说「这些夹没列全」。这一步的代价随项目里的文件夹数和文件数涨。

## 2. 能不能按相对地址读一份文件，能不能只读它开头的一段

**按身份能读；「相对地址」库不认，要自己换算。开头一段能读；任意一段也能读。**

- 按身份拿文件：`store.file(identifier, { mode: "existing" })`（`store:create-store.ts:1425–1429`），`.open()` 拿整份（RawFile，`d.ts:331` 附近）。
- 身份就是「相对家的根的完整路径」：`folder/主干+后缀`，切法只在 `store:base/identifiers.ts` 一处（`parse` 132–147 行，不是文档返回 null；`join` 紧接着）。
- **库没有「相对另一份文件」这个概念**，也**不处理 `..`**：
  - 文件身份的护栏只拒三个保留根 `.trash` / `.backup` / `.<appId>`（`store:base/is-hidden.ts:19–25`）；`..` 只在 collection 名里被拒（同文件 28–32 行），文件身份里不拒。
  - 网盘那边拼地址时把每一段原样编码进 `/approot:/<路径>:`（`store:base/providers/graph.ts:140–142`），`..` 会原样发给微软，结果没验证。
  - 文件夹那边逐段按名字找子项（`store:base/providers/folder.ts:95–104`），`..` 会被当成一个叫 `..` 的子项去找，浏览器的文件夹接口对这个名字会抛错（没在库里处理）。
  - 所以：定义图那一层必须自己把「相对最近的项目根、前面可以有 `..`」的地址（契约第十一节第 5 条）换算成相对家的根、不带 `..` 的身份，**出了家就自己拒**，不能指望库拦。
- 只读开头一段：`RawFile.getHead({ bytesLength, source: "local" | "cloud" })`（声明 `d.ts:355`，实现 `store:create-store.ts:1254–1270`）。本机有副本 = 切本机那份；没有 = 云端按字节范围拉前 n 个字节。**加密的文件返回 null**（拿到的是加密外壳）。CatsUp 现在拿它取缩略图，先 64 KB、不够再补，最多三步（`catsup:src/app/gallery-host.ts:100–118`）。
- 只读 zip 里的一个条目：`ZipFile.getPeek({ bytesLength, zipEntry, source })`（声明 `d.ts:449`，实现 `store:create-store.ts:1444–1459`），只给文档种类表里 `container: "zip"` 的种类用，别的种类调 `store.zip()` 直接抛（`store:create-store.ts:1432–1439`）。**CatsUp 现在两行都声明成 `container: "raw"`**（`catsup:src/app-store.ts:39`），所以现在用不了。
- 读任意一段：`file.openStream()` → `{ totalSize, read(offset, length), … }`（声明 `d.ts:305–321`、`d.ts:394`，实现 `store:create-store.ts:1375` 起）。本机有 = 本机切片；没有 = 云端分片会话。字节是存盘时的原样（加密件就是密文）。

**对定义图的含义**：

- 新格式的工程文件是 zip（`catsup:lib/file-format/project-file.ts:1`），清单 `manifest.json` 写在最前面（同文件 791–795 行），但 zip 的目录在**文件末尾**，`ZipReader.open` 先读最后 22 个字节、再读目录（`catsup:lib/binary-layout/zip*.ts` 的 `open`，101–110 行）。所以「只读头」最顺的路是 **`openStream()` 当随机读的来源**（`totalSize` → `size`，`read` 照用；注意库的 `read` 越界是「自动钳」，`ByteSource` 要求越界拒，接的时候要自己查），读末尾目录 → 再读清单和公共块，网盘上大约三次往返。用 `getHead` 只读前缀也能做，但得另写一个「从前往后读本地文件头」的读法，现在的 zip 读法不支持。
- 加密的文件：头和流拿到的都是密文，不解密读不了头。读别的文件碰到加密的，只能整份 `open()`（要密码在内存里），或者如实报「读不了」。这件要统筹定（见文末）。

## 3. 能不能从 app 里新建一份文件到指定的文件夹；能不能新建文件夹

**都能。但「存进一个还不存在的夹」在文件夹家会失败，要先建夹。**

- 新建文件：`store.file(identifier, { mode: "new" }).save(bytes)`；身份里写哪个夹就进哪个夹。新建前查重名（`nameOccupied`，`store:create-store.ts:773–778`；`makeRaw` 1092 行），撞名不覆盖。公开的预检口子 `files.occupied(identifier)`（`store:create-store.ts:1582`）。
- 建文件夹：`files.ensureFolder(path)`（`store:create-store.ts:1672`）和 `files.newFolder(path)`（1674 行，多一层「忙」的提示）。**离线也能建**：本机先登记成「待建」，回线再补建（`ensureFolderLocalFirst`，`store:create-store.ts:596–606`）。会逐段建中间夹（文件夹那边 `store:base/providers/folder.ts:266–274`；网盘那边 `ensureSubfolder`，`store:base/providers/graph.ts:547–563`）。
- 删文件夹：`files.deleteFolder(path)` 只删空夹，两头（本机、云端）都查空（`store:create-store.ts:1676` 起）。
- 推送新文件时**库不先建父夹**：推送走 `provider.upload(path, …, { conflictBehavior: "fail" })` 或 `uploadStream`（`store:works/cloud-sync.ts:249`、`395`），前面没有 `ensureFolder`（库里只有恢复、搬进回收站、跨夹挪这几条路先建夹：同文件 318、338、387、480 行）。
  - 文件夹家：父夹不存在 → 404（`store:base/providers/folder.ts:227`、`249`）。文件留在本机、标着没推上去，下次重试还是 404，直到有人建了那个夹。
  - 网盘家：按路径 PUT（`store:base/providers/graph.ts:358–372`），微软那边会不会顺手建中间夹，**库里没有依据，我没验证**。
  - 所以：在一个新夹里放一份新文件 = 先 `files.ensureFolder(夹)`，再 `file(…, { mode: "new" }).save()`。CatsUp 现在从不建夹（`src/` 里搜不到 `ensureFolder` / `newFolder` 的调用），它只往图库当前打开的夹里存，那个夹本来就在。
- 一次写好几份文件：库里没有「一起成功或一起不成」的口子，每份各存各的。

**对定义图的含义**：「放成一份新文件」（提出去、文件夹项目的口岸 `imports/`）落盘时，调用的人要按顺序做：先建夹、再逐份新建、最后存改了的那一份；中途失败会留下一部分。这正好对上定稿第六节第 9 条「这一层不存盘，结果里带要建的文件，调的人去写」——怎么写、失败了怎么办是调的人的事，但要在提案里写清楚顺序和失败时这一层看到的样子。

## 4. 认哪些后缀，加一种新后缀（`.catsupproject`）要动哪里

**认什么全由宿主报给同步库的「文档种类表」说了算；图库库不另认。**

- 同步库：`createStore({ docKinds })` 每行 `{ kind, suffix, container: "raw" | "zip", tier?, stem? }`（`store:base/identifiers.ts:30`、`55`）。后缀整串比、不分大小写、长的先试（132–147 行）；**主干不能为空**（`low.length > s.length`，137 行）。会拒有歧义的表（和加密外壳的 `.zip` 撞，113–115 行）。
- CatsUp 现在两行，种类标签都叫 `"glb"`：`.catsup` 和老的 `.glb`，都是 `container: "raw"`（`catsup:src/app-store.ts:39`；后缀定义 `catsup:src/config.ts:15`、`17`、`19`）。
- 图库库：哪些是文档、主干是什么、种类是什么全问 `store.identifiers.parse`（`gallery:core/data-face.ts:3`、`36–43`：parse 不出来的不算作品）。不是文档的文件分成「图片」（`policy.isImage`）和「杂物」（显示、不能打开）（同文件 48–55 行；杂物的卡片 `gallery:ui/templates.ts:124`）。CatsUp 把 `isImage` 设成一律 false（`catsup:src/app/gallery-host.ts:99`），所以现在一份 `.catsupproject` 在图库里会显示成一张打不开的杂物卡片。

加 `.catsupproject` 要动的地方（只列，不动）：

1. `catsup:src/app-store.ts:39` 文档种类表加一行（种类标签、`container` 填什么要定，见文末）。`.catsupproject` 和 `.catsup`、`.zip` 都不互为结尾，不会被判歧义。
2. `catsup:src/app/gallery-host.ts:103` 缩略图认哪几个种类（`thumbs.kinds`），以及取缩略图的那段读法（100–118 行现在读的是老的 glb 头）。
3. CatsUp 自己按后缀干活的几处：`catsup:src/app/doc-names.ts:6`、`10`（`docSuffixOf` / `fullName`）、`catsup:src/app/session.ts:55`、`57`（打开 / 另存的文件选择框）、`658`（新建时查重名只查 `.catsup` / `.glb`）、`1014`、`1065`、`1071`、`1148`（下载名、加密下载、改名保后缀）；`catsup:src/app/main.ts:2300`（放回家时默认后缀）。
4. 图库库本身不用改。
5. 注意命名：同步库认文档要求主干不为空，而且**名字以 `.` 开头的一律不列**（`store:base/is-hidden.ts:12–16`）。所以项目文件得叫 `某某.catsupproject`；要是有人把它就叫 `.catsupproject`（像 `.gitignore` 那样），它既不算文档、也不会出现在图库里。定稿和契约都只说「后缀 `.catsupproject`」，没说这一种（见文末）。

## 5. 图库界面里文件夹现在是什么样（有没有、能不能挪文件）

**有文件夹，能进、能退、能删空的、能把文件挪到「上一层或这一层的子夹」；不能新建文件夹，不能挪文件夹。**

- 进出：子夹显示成卡片，点了进去（`gallery:ui/templates.ts:54`、`gallery:ui/gallery-screen.ts:389`）；顶上一排面包屑（`gallery:core/model/gallery-view-model.ts:93`）。进到哪个夹，宿主记在本机（`catsup:src/app/gallery-host.ts` 的 `folderMemory`）。
- 删空夹：夹卡片上「删除空文件夹」（`gallery:ui/templates.ts:62` → `gallery:core/verbs.ts:243–245` → 同步库 `deleteFolder`，非空拒）。
- 挪文件：卡片菜单「移动到…」（`gallery:ui/templates.compiled.ts:484` → `gallery:ui/gallery-screen.ts:436` → `gallery:core/verbs.ts:144–160`）。**能选的目标只有「当前夹的上一层」和「当前夹的直接子夹」**（`moveTargets`，`gallery:core/verbs.ts:137–143`），要挪得更远得一层一层挪。底下走同步库 `file.tryMove(新身份)`：先查目标撞不撞名，撞了不动（`store:create-store.ts:921–935`）；挪成功后库发「改名」事件 `files.onRenamed`，正开着的那份跟着换身份（`gallery:core/verbs.ts:155`）。
- 新建文件夹：**没有**。图库库的文字表里有「新建文件夹」两句（`gallery:core/text.ts:272–273`），但 v0.8.10 和 v0.9.3 的代码里都没有用到它们、也没有调同步库 `newFolder` 的地方。CatsUp 自己也没有。
- 挪文件夹 / 改文件夹名：没有。
- v0.9.x 和文件夹有关的差别：0.8.12 起子夹不再钉在最上面，和作品合成一列按时间排（`GallerySnapshot.timeline`，`git show v0.9.3:src/core/data-face.ts`）；挪文件的目标名单没变（v0.9.3 `verbs.ts:153`）。0.9.x 多了「存一版」（同夹复制一份 `原名.backup-日期`）。

**对定义图的含义**：现在用户在图库里**造不出一个文件夹项目**（建不了夹），也挪不了一整个夹；文件夹项目只能是用户在电脑上自己建好、选成文件夹家的那种。挪一份文件出它所在的项目、或者挪进别的项目，图库照样让挪，挪完那份文件里的相对地址就可能断——这正是定稿 3.9「断了」那一类，图库那一步不会提醒。

## 6. 文件夹家（用户选的本机文件夹）和网盘家在这几项上有没有差别

**接口一模一样（都是同一个 `createStore`，换的只是底下的 provider），差别在下面四处。**

| 项 | 文件夹家 | 网盘家 | 出处 |
|---|---|---|---|
| 怎么接的 | `attachFolderHome`：provider = 文件夹，`signedIn` 永远真，`isOnline` = 文件夹权限在不在，库按名册条目分开 | `ensureStore`：provider = OneDrive，`signedIn` = 登录了没，`isOnline` = 网络在线 | `catsup:src/app-store.ts:110–112`、`117–120`；库里「在线」= `isOnline ∧ signedIn`，`store:create-store.ts:507–514` |
| 列一个夹 | 读本机目录；夹不存在 → 404 | 网盘列表 | `store:base/providers/folder.ts:193` |
| 新文件进还不存在的夹 | 推送 404，留在本机没推上去 | 没验证 | 见第 3 问 |
| 挪文件 | 浏览器原生挪；不支持就「复制 → 核对 → 删旧的」 | 服务器那边一步挪（改父夹） | `store:base/providers/folder.ts` 文件头 1–30 行；`store:base/providers/graph.ts:577` |
| 读开头 / 任意一段 | 都支持（`downloadRange`） | 都支持（按字节范围） | `store:base/providers/folder.ts:215`；`store:base/providers/graph.ts:156–164`、`337` |
| 名字大小写 | 不分大小写地找，用磁盘上真实的大小写 | OneDrive 本身不分大小写 | `store:base/providers/folder.ts:85–92` |

另外 CatsUp 还有两处临时搭的库：放回文件夹时用的（`signedIn` / `isOnline` 都写死真，`catsup:src/app-store.ts:132`）和离线占位的（都写死假，151 行），和定义图无关，列在这里免得漏。

**对定义图的含义**：定义图那一层不该知道家是哪一种。它要的只是「按身份读、读开头、列一个夹、建夹、建文件」这几样，两种家都有；差别（在线的意思、建夹要先做）由调的人去处理。iPad 上没有文件夹家（`catsup:src/app/gallery-home.ts` 的 `canPickFolder`），那边文件夹项目只能是网盘里的夹。

## 清点里冒出来、要统筹定的事

1. **项目文件能不能就叫 `.catsupproject`**（没有主干）。按同步库现在的规矩，这样的文件不算文档、而且是隐藏的，图库里看不见。我的推荐：规定项目文件必须有主干（`某某.catsupproject`）。
2. ~~一个夹里有两份 `.catsupproject` 算什么：定稿和契约都没写。~~ **更正（同日，Claude Opus 5.5）：我写错了，定稿第三节 3.1 写了**——这个文件夹照样是项目根，地址不受影响；哪一份是门面说不清，标出来，不替人挑。不用统筹再定。
3. **读别的文件时碰到加密的怎么办**：头读不了，只能整份解密（要密码在内存里），还是一律当「读不了」显示成断？
4. **`container` 填 `raw` 还是 `zip`**：新格式是 zip，填 `zip` 就能用库的 `getPeek` 按条目名读清单，但那是库现成的读法、和我们自己的 zip 读法是两套；填 `raw` 就只用 `openStream` 当随机读来源、全走我们自己的 zip 读法。我的推荐是 `raw`（同一样东西只读一种方式），但这是改文档种类表、要统筹点头。
5. **图库里「新建文件夹」「挪文件夹」要不要做**：不做的话用户在 iPad 上造不出文件夹项目。图库库改界面是内部库的事，要不要排、排在第几集，统筹定。
