import { describe, expect, it } from "vitest";
import fr from "@/messages/fr.json";
import en from "@/messages/en.json";

function keys(obj: Record<string, unknown>, prefix = ""): string[] {
  return Object.entries(obj).flatMap(([k, v]) => (v && typeof v === "object" ? keys(v as Record<string, unknown>, `${prefix}${k}.`) : [`${prefix}${k}`]));
}

describe("i18n messages", () => {
  it("French and English have exactly the same keys", () => {
    const f = new Set(keys(fr));
    const e = new Set(keys(en));
    expect([...f].filter((k) => !e.has(k))).toEqual([]);
    expect([...e].filter((k) => !f.has(k))).toEqual([]);
  });
  it("ICU placeholders match between languages", () => {
    const get = (o: unknown, path: string) => path.split(".").reduce((a: any, k) => a?.[k], o) as string; // eslint-disable-line @typescript-eslint/no-explicit-any
    const vars = (s: string) => [...s.matchAll(/\{(\w+)\s*[,}]/g)].map((m) => m[1]).sort().join(",");
    for (const k of keys(fr)) expect(vars(get(en, k)), k).toBe(vars(get(fr, k)));
  });
});
