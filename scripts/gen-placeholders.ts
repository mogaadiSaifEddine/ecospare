/**
 * Generates WebP placeholder photos for seed listings into public/seed/.
 * Run once with: npx tsx scripts/gen-placeholders.ts  (outputs are committed)
 */
import sharp from "sharp";
import { mkdirSync } from "node:fs";
import { SEED_MODELS } from "../prisma/data/catalog";

const COLORS: Record<string, [string, string]> = {
  GPU: ["#064e3b", "#10b981"],
  CPU: ["#1e3a8a", "#60a5fa"],
  RAM: ["#581c87", "#c084fc"],
  SSD: ["#7c2d12", "#fb923c"],
  HDD: ["#334155", "#94a3b8"],
  MOTHERBOARD: ["#14532d", "#4ade80"],
  PSU: ["#3f3f46", "#a1a1aa"],
};

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

function shape(category: string, variant: number) {
  const tilt = variant === 1 ? 'transform="rotate(-6 400 300)"' : "";
  switch (category) {
    case "GPU":
      return `<g ${tilt}><rect x="150" y="200" width="500" height="190" rx="18" fill="#111827"/><circle cx="290" cy="295" r="70" fill="#1f2937" stroke="#374151" stroke-width="8"/><circle cx="510" cy="295" r="70" fill="#1f2937" stroke="#374151" stroke-width="8"/><rect x="200" y="390" width="300" height="18" fill="#d4a017"/></g>`;
    case "CPU":
      return `<g ${tilt}><rect x="270" y="170" width="260" height="260" rx="14" fill="#9ca3af"/><rect x="310" y="210" width="180" height="180" rx="8" fill="#d1d5db"/></g>`;
    case "RAM":
      return `<g ${tilt}><rect x="120" y="250" width="560" height="110" rx="8" fill="#111827"/><rect x="140" y="270" width="520" height="50" fill="#1f2937"/><rect x="120" y="350" width="560" height="14" fill="#d4a017"/></g>`;
    case "SSD":
      return `<g ${tilt}><rect x="160" y="260" width="480" height="90" rx="10" fill="#0f172a"/><rect x="200" y="280" width="140" height="50" fill="#334155"/><rect x="370" y="280" width="90" height="50" fill="#334155"/><rect x="620" y="270" width="20" height="70" fill="#d4a017"/></g>`;
    case "HDD":
      return `<g ${tilt}><rect x="230" y="150" width="340" height="300" rx="16" fill="#9ca3af"/><circle cx="400" cy="280" r="100" fill="#d1d5db"/><circle cx="400" cy="280" r="18" fill="#6b7280"/></g>`;
    case "MOTHERBOARD":
      return `<g ${tilt}><rect x="200" y="130" width="400" height="340" rx="10" fill="#14532d"/><rect x="250" y="180" width="110" height="110" fill="#d1d5db"/><rect x="400" y="180" width="18" height="200" fill="#111827"/><rect x="440" y="180" width="18" height="200" fill="#111827"/><rect x="240" y="350" width="140" height="22" fill="#111827"/></g>`;
    default:
      return `<g ${tilt}><rect x="230" y="170" width="340" height="260" rx="12" fill="#27272a"/><circle cx="400" cy="300" r="90" fill="#3f3f46" stroke="#52525b" stroke-width="8"/></g>`;
  }
}

function svg(m: (typeof SEED_MODELS)[number], variant: number) {
  const [a, b] = COLORS[m.category];
  const sticker =
    variant === 2
      ? `<g><rect x="180" y="190" width="440" height="220" rx="10" fill="#f8fafc" stroke="#cbd5e1" stroke-width="4"/>
         <text x="210" y="245" font-family="DejaVu Sans, sans-serif" font-size="28" font-weight="700" fill="#0f172a">${esc(m.brand)}</text>
         <text x="210" y="290" font-family="DejaVu Sans Mono, monospace" font-size="24" fill="#334155">S/N: ${m.slug.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6)}${(m.guidePriceTnd * 7919) % 100000}</text>
         <text x="210" y="330" font-family="DejaVu Sans Mono, monospace" font-size="20" fill="#64748b">MADE IN TAIWAN · REV 1.0</text>
         <g fill="#0f172a">${Array.from({ length: 34 }, (_, i) => `<rect x="${210 + i * 11}" y="350" width="${i % 3 ? 4 : 7}" height="40"/>`).join("")}</g></g>`
      : shape(m.category, variant);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
  <rect width="800" height="600" fill="url(#g)"/>
  ${sticker}
  <text x="40" y="560" font-family="DejaVu Sans, sans-serif" font-size="30" font-weight="700" fill="#ffffff">${esc(m.brand)} ${esc(m.name)}</text>
</svg>`;
}

async function main() {
  mkdirSync("public/seed", { recursive: true });
  for (const m of SEED_MODELS) {
    for (let v = 0; v < 3; v++) {
      await sharp(Buffer.from(svg(m, v))).webp({ quality: 72 }).toFile(`public/seed/${m.slug}-${v + 1}.webp`);
    }
  }
  console.log(`Generated ${SEED_MODELS.length * 3} images`);
}
main();
