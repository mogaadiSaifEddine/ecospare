import type { Category, Condition } from "@prisma/client";

export const CATEGORIES: Category[] = ["GPU", "CPU", "RAM", "SSD", "HDD", "MOTHERBOARD", "PSU"];
export const CONDITIONS: Condition[] = ["NEW_SEALED", "LIKE_NEW", "GOOD", "FAIR", "FOR_PARTS"];

export const CITIES = [
  "Tunis", "Ariana", "Ben Arous", "Manouba", "Nabeul", "Zaghouan", "Bizerte", "Béja", "Jendouba", "Le Kef",
  "Siliana", "Sousse", "Monastir", "Mahdia", "Sfax", "Kairouan", "Kasserine", "Sidi Bouzid", "Gabès",
  "Médenine", "Tataouine", "Gafsa", "Tozeur", "Kébili",
] as const;

/** Evidence fields suggested per category (labels are i18n keys under "evidence"). */
export const EVIDENCE_HINTS: Record<Category, { key: string; tool: string }[]> = {
  HDD: [
    { key: "smartHealth", tool: "CrystalDiskInfo" },
    { key: "powerOnHours", tool: "CrystalDiskInfo" },
  ],
  SSD: [
    { key: "smartHealth", tool: "CrystalDiskInfo" },
    { key: "powerOnHours", tool: "CrystalDiskInfo" },
  ],
  GPU: [{ key: "benchmark", tool: "FurMark / 3DMark" }],
  RAM: [
    { key: "memtestPasses", tool: "MemTest86" },
    { key: "memtestErrors", tool: "MemTest86" },
  ],
  CPU: [{ key: "cinebench", tool: "Cinebench" }, { key: "pinsPhoto", tool: "Photo" }],
  MOTHERBOARD: [{ key: "postTest", tool: "POST" }],
  PSU: [{ key: "loadTest", tool: "Load tester" }],
};

/** Human-readable spec keys per category (for the listing spec table). */
export const SPEC_KEYS: Record<Category, string[]> = {
  GPU: ["chipset", "vram", "memoryType", "tdpW", "outputs"],
  CPU: ["socket", "cores", "threads", "baseGhz", "boostGhz", "tdpW"],
  RAM: ["type", "capacityGb", "speedMhz", "modules", "latency"],
  SSD: ["interface", "formFactor", "capacityGb", "readMbs", "writeMbs"],
  HDD: ["interface", "formFactor", "capacityGb", "rpm", "cacheMb"],
  MOTHERBOARD: ["socket", "chipset", "formFactor", "memorySlots", "memoryType"],
  PSU: ["wattage", "efficiency", "modular", "formFactor"],
};

export type EvidenceItem = { label: string; value: string };

export function isTested(evidence: EvidenceItem[], revoked: boolean) {
  return !revoked && evidence.some((e) => e.label.trim() && e.value.trim());
}

export function buildSearchText(parts: {
  brand: string;
  name: string;
  category: string;
  description?: string;
  usage?: string;
  city?: string;
}) {
  return [parts.brand, parts.name, parts.category, parts.city ?? "", parts.usage ?? "", parts.description ?? ""]
    .join(" ")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .slice(0, 4000);
}
