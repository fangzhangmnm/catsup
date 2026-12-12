// src/systems/modifiers/registry.ts —— 修改器的登记册：有哪几种修改器（条目里的 type → 那一种）；清单里的一格这一刻算不算。
// created 2026-12-07 by Claude Fable 5.2（修改器工单第 2 刀；user 12-07：「登记设计一个中心化的修改器系统」）。
// 加一种修改器 = 写一个 Modifier 的子类（一个文件），放进 ./index.ts 交给登记册的那一串。命令、清单怎么读成一步一步、存和开都不用改。
import { contentJudgement } from "../../backward-compatibility/index.ts";
import { compileParams } from "../api/parameter-schema.ts";
import type { Modifier, ModifierParamValues } from "./modifier.ts";
import type { ModifierSlot } from "./property.ts";

/** 清单里的一格这一刻怎么办：run = 算；off = 人关着的；别的 = 带着、不算、说一句（why 是代号，said 是给开发的人看的一句英文）。 */
export type ModifierStanding =
  | { readonly kind: "run"; readonly modifier: Modifier; readonly params: ModifierParamValues }
  | { readonly kind: "off" }
  | { readonly kind: "skipped"; readonly why: "unreadable" | "typeNotKnown" | "versionNotRead" | "scopeNotThisProgram" | "geometryTypeNotEaten" | "paramsNotRight"; readonly said: string };

export class ModifierRegistry {
  readonly #by = new Map<string, { readonly modifier: Modifier; mismatch(params: unknown): string | null }>();
  constructor(modifiers: readonly Modifier[]) {
    for (const m of modifiers) {
      if (!m || typeof m.type !== "string" || !m.type) throw new Error("ModifierRegistry: a modifier has a non-empty type");
      if (this.#by.has(m.type)) throw new Error(`ModifierRegistry: two modifiers are called ${m.type}`);
      if (m.scope !== "attributes" && m.scope !== "parts") throw new Error(`ModifierRegistry: ${m.type}: scope is attributes | parts`);
      if (!Array.isArray(m.geometryTypes) || typeof m.evaluate !== "function") throw new Error(`ModifierRegistry: ${m.type}: a modifier is { type, scope, geometryTypes, params, origin, evaluate }`);
      const { mismatch } = compileParams(m.params.schema, `ModifierRegistry: ${m.type}: params`);
      const whole = (p: unknown): string | null => mismatch(p) ?? m.params.problem?.(p as ModifierParamValues) ?? null;
      if (whole(m.params.defaults) !== null) throw new Error(`ModifierRegistry: ${m.type}: the default params do not fit its own shape (${whole(m.params.defaults)})`);
      this.#by.set(m.type, { modifier: m, mismatch: whole });
    }
  }
  /** 有哪几种，照名字排。 */
  types(): readonly string[] { return [...this.#by.keys()].sort(); }
  get(type: string): Modifier | undefined { return this.#by.get(type)?.modifier; }
  /** 一份参数对这一种修改器对不对：对 = null，不对 = 一句话。没有这一种 = 抛。 */
  paramsProblem(type: string, params: unknown): string | null {
    const e = this.#by.get(type);
    if (!e) throw new Error(`ModifierRegistry: no modifier is called ${type}`);
    return e.mismatch(params);
  }
  /** 清单里的一格，在一样几何类型是 geometryType 的东西上，这一刻怎么办。 */
  standing(slot: ModifierSlot, geometryType: string | null): ModifierStanding {
    if ("unreadable" in slot) return { kind: "skipped", why: "unreadable", said: slot.unreadable };
    const it = slot.item, e = this.#by.get(it.type);
    if (!e) return { kind: "skipped", why: "typeNotKnown", said: `this program has no modifier called ${it.type}` };
    const m = e.modifier;
    if (contentJudgement(it.version, m.params.version) === "not-read") return { kind: "skipped", why: "versionNotRead", said: `the params of ${it.type} were written by a version this program does not read` };
    if (it.scope !== m.scope) return { kind: "skipped", why: "scopeNotThisProgram", said: `the item says scope ${it.scope}; this program's ${it.type} works on ${m.scope}` };
    if (geometryType === null || !m.geometryTypes.includes(geometryType)) return { kind: "skipped", why: "geometryTypeNotEaten", said: `${it.type} does not work on geometry type ${geometryType ?? "(none)"}` };
    const bad = e.mismatch(it.params);
    if (bad !== null) return { kind: "skipped", why: "paramsNotRight", said: `the params of ${it.type}: ${bad}` };
    if (!it.enabled) return { kind: "off" };
    return { kind: "run", modifier: m, params: it.params };
  }
}
