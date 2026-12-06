/** Generates PWA icons into public/icons/. Run: npx tsx scripts/gen-icons.ts */
import sharp from "sharp";
const svg = (pad: number) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="${pad ? 0 : 112}" fill="#059669"/><g transform="translate(${pad} ${pad}) scale(${(512 - 2 * pad) / 512})"><path d="M144 336c0-112 80-176 224-176-16 128-80 208-176 208-19 0-35-5-48-13l-32 45" fill="none" stroke="#fff" stroke-width="38" stroke-linecap="round" stroke-linejoin="round"/></g></svg>`;
async function main() {
  for (const s of [192, 512]) await sharp(Buffer.from(svg(0))).resize(s, s).png().toFile(`public/icons/icon-${s}.png`);
  await sharp(Buffer.from(svg(80))).resize(512, 512).png().toFile("public/icons/maskable-512.png");
  await sharp(Buffer.from(svg(0))).resize(180, 180).png().toFile("public/icons/apple-touch-icon.png");
}
main();
