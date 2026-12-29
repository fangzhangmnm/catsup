// GPT-6（小版本、变体未知）· Codex · 2026-12-29
/** Same fallback as the handbook. Only localize display strings, never project data. */
export function uiLanguage(tag: string): "zh" | "en" {
  return /^zh\b/i.test(tag) ? "zh" : "en";
}
export const englishUI = typeof window !== "undefined" && uiLanguage(navigator.language) === "en";
export function uiText(zh: string, en: string): string {
  return englishUI ? en : zh;
}
