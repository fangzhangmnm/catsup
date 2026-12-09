// src/systems/document-lifecycle/index.ts —— 文档的生命周期这一家（系统层；上岸表第 168 件，2026-12-09 Claude Fable 5.2 从 src/app/ 搬来）。
// 管的是文档本身的生死：新建、打开、保存、导出一份副本、改名、修改锁、崩溃影子、一份文档的家（硬盘上的一个文件 / 图库里的一份 / 还没有家）。
// 它在文档外面：别的系统每开一份文档装一套，它拿着开着的那一份。不碰浏览器的全局、不 import app 壳和用户态；
// 浏览器的东西（对话框、文件接口、IndexedDB、钟）由装它的那一方照口递进来（./ports.ts、LifecycleDeps、HomePorts）。
// 把元婴和文件库接起来的是 ./document-file.ts（文件库不认识元婴，元婴不认识文件库）。
export { openDocumentLifecycle, type DocumentLifecycle, type LifecycleDeps } from "./document-lifecycle.ts";
export { DOC_SURFACE, docModule } from "./api.ts";
export type { CrashStore, FileHandle, LuggageTag, Picked, Writable } from "./ports.ts";
