import { PrismaClient, type Condition } from "@prisma/client";
import { SEED_MODELS } from "./data/catalog";
import { buildSearchText, isTested, type EvidenceItem } from "../lib/catalog";
import { quote, toDecimalString, toMillimes } from "../lib/money";
import { DEFAULT_FEES } from "../lib/fees";

const prisma = new PrismaClient();

const SELLERS = [
  { key: "amine", name: "Amine B.", email: "amine@ecospare.test", city: "Tunis", phone: "+21620111222", verified: true },
  { key: "sarra", name: "Sarra K.", email: "sarra@ecospare.test", city: "Ariana", phone: "+21622333444", verified: true },
  { key: "youssef", name: "Youssef M.", email: "youssef@ecospare.test", city: "Sfax", phone: "+21655666777", verified: false },
  { key: "ines", name: "Ines T.", email: "ines@ecospare.test", city: "Sousse", phone: "+21698123456", verified: true },
  { key: "mehdi", name: "Mehdi H.", email: "mehdi@ecospare.test", city: "Nabeul", phone: "+21629876543", verified: false },
] as const;

type L = {
  seller: (typeof SELLERS)[number]["key"];
  model: string;
  condition: Condition;
  price: number;
  usage: string;
  description: string;
  evidence: EvidenceItem[];
  daysAgo: number;
};

const LISTINGS: L[] = [
  { seller: "amine", model: "rtx3060", condition: "GOOD", price: 760, usage: "18 mois de jeu, jamais minée", description: "Carte propre, ventilateurs silencieux. Boîte d'origine incluse.", evidence: [{ label: "3DMark Time Spy", value: "8 790 points" }, { label: "FurMark 15 min", value: "71 °C max, stable" }], daysAgo: 1 },
  { seller: "sarra", model: "rtx3070", condition: "LIKE_NEW", price: 1190, usage: "8 mois, usage bureautique et jeux légers", description: "Comme neuve, facture disponible.", evidence: [{ label: "3DMark Time Spy", value: "13 450 points" }], daysAgo: 2 },
  { seller: "youssef", model: "rx6600", condition: "GOOD", price: 560, usage: "1 an", description: "Fonctionne parfaitement, vendue car upgrade.", evidence: [], daysAgo: 3 },
  { seller: "ines", model: "gtx1660s", condition: "FAIR", price: 390, usage: "3 ans, ventilateur un peu bruyant", description: "Quelques rayures sur le backplate.", evidence: [{ label: "FurMark 10 min", value: "78 °C, aucun artefact" }], daysAgo: 4 },
  { seller: "mehdi", model: "r5-5600", condition: "LIKE_NEW", price: 340, usage: "6 mois", description: "Vendu sans ventirad. Pâte thermique nettoyée.", evidence: [{ label: "Cinebench R23 multi", value: "11 020 pts" }], daysAgo: 1 },
  { seller: "amine", model: "i5-12400f", condition: "GOOD", price: 470, usage: "1 an", description: "Avec ventirad Intel d'origine.", evidence: [], daysAgo: 6 },
  { seller: "sarra", model: "r7-5800x3d", condition: "LIKE_NEW", price: 860, usage: "10 mois", description: "Le roi du gaming AM4. Boîte + facture.", evidence: [{ label: "Cinebench R23 multi", value: "14 900 pts" }, { label: "Photo des pins", value: "Aucun pin tordu (photo 2)" }], daysAgo: 2 },
  { seller: "youssef", model: "fury-16-ddr4", condition: "GOOD", price: 165, usage: "2 ans", description: "Kit 2×8 Go, XMP stable à 3200.", evidence: [{ label: "MemTest86 passes", value: "4" }, { label: "MemTest86 erreurs", value: "0" }], daysAgo: 5 },
  { seller: "ines", model: "vengeance-32-ddr5", condition: "NEW_SEALED", price: 410, usage: "Neuf, jamais ouvert", description: "Cadeau en double, encore scellé.", evidence: [], daysAgo: 0 },
  { seller: "mehdi", model: "970evo-1tb", condition: "GOOD", price: 220, usage: "2 ans dans un PC portable", description: "Santé excellente.", evidence: [{ label: "Santé SMART", value: "96 %" }, { label: "Heures de fonctionnement", value: "3 120 h" }], daysAgo: 3 },
  { seller: "amine", model: "mx500-500", condition: "FAIR", price: 85, usage: "4 ans", description: "Disque système, formaté.", evidence: [{ label: "Santé SMART", value: "88 %" }, { label: "Heures de fonctionnement", value: "11 400 h" }], daysAgo: 8 },
  { seller: "sarra", model: "nv2-1tb", condition: "LIKE_NEW", price: 195, usage: "3 mois", description: "Remplacé par un 2 To.", evidence: [], daysAgo: 1 },
  { seller: "youssef", model: "wdblue-1tb", condition: "GOOD", price: 55, usage: "3 ans de stockage", description: "Aucun secteur réalloué.", evidence: [{ label: "Santé SMART", value: "100 %" }, { label: "Heures de fonctionnement", value: "9 800 h" }], daysAgo: 7 },
  { seller: "ines", model: "b550-tomahawk", condition: "GOOD", price: 640, usage: "1 an et demi", description: "BIOS à jour (compatible Ryzen 5000).", evidence: [{ label: "Test POST", value: "OK avec Ryzen 5 5600 + 16 Go" }], daysAgo: 2 },
  { seller: "mehdi", model: "rm750x", condition: "LIKE_NEW", price: 330, usage: "1 an", description: "Tous les câbles modulaires inclus.", evidence: [{ label: "Test de charge", value: "600 W pendant 30 min, stable" }], daysAgo: 4 },
  { seller: "amine", model: "barracuda-2tb", condition: "FOR_PARTS", price: 25, usage: "Ne démarre plus", description: "Pour pièces : clic au démarrage. Vendu en l'état.", evidence: [], daysAgo: 9 },
];

/** Past completed sales so profiles have reviews, sales counts and guide prices have history. */
const HISTORY = [
  { seller: "amine", model: "rtx3060", price: 800, stars: 5, text: "Carte conforme, vendeur très réactif." },
  { seller: "amine", model: "fury-16-ddr4", price: 180, stars: 5, text: "Parfait, merci !" },
  { seller: "amine", model: "wdblue-1tb", price: 65, stars: 4, text: "Bon disque, livraison un peu lente." },
  { seller: "sarra", model: "r5-5600", price: 370, stars: 5, text: "Impeccable." },
  { seller: "sarra", model: "970evo-1tb", price: 250, stars: 5, text: "SMART à 98 % comme annoncé." },
  { seller: "sarra", model: "mwe550", price: 170, stars: 4, text: "RAS." },
  { seller: "ines", model: "rx6600", price: 600, stars: 5, text: "Remise en main propre à Sousse, top." },
  { seller: "mehdi", model: "mx500-500", price: 120, stars: 3, text: "Correct, mais emballage léger." },
] as const;

async function main() {
  // Wipe (dev only).
  await prisma.$transaction([
    prisma.review.deleteMany(),
    prisma.dispute.deleteMany(),
    prisma.payment.deleteMany(),
    prisma.orderEvent.deleteMany(),
    prisma.order.deleteMany(),
    prisma.offer.deleteMany(),
    prisma.message.deleteMany(),
    prisma.thread.deleteMany(),
    prisma.report.deleteMany(),
    prisma.listing.deleteMany(),
    prisma.catalogModel.deleteMany(),
    prisma.auditLog.deleteMany(),
    prisma.phoneOtp.deleteMany(),
    prisma.rateLimit.deleteMany(),
    prisma.setting.deleteMany(),
    prisma.session.deleteMany(),
    prisma.account.deleteMany(),
    prisma.user.deleteMany(),
  ]);

  await prisma.setting.create({ data: { key: "fees", value: DEFAULT_FEES } });

  const models = new Map<string, { id: string; brand: string; name: string; category: string }>();
  for (const m of SEED_MODELS) {
    const row = await prisma.catalogModel.create({
      data: { category: m.category, brand: m.brand, name: m.name, specs: m.specs, guidePriceTnd: m.guidePriceTnd },
    });
    models.set(m.slug, row);
  }

  await prisma.user.create({ data: { name: "Admin Ecospare", email: "admin@ecospare.test", role: "ADMIN", city: "Tunis", emailVerified: new Date(), verifiedAt: new Date(), idVerificationStatus: "APPROVED" } });
  await prisma.user.create({ data: { name: "Modératrice Lina", email: "mod@ecospare.test", role: "MODERATOR", city: "Tunis", emailVerified: new Date() } });
  const buyer = await prisma.user.create({ data: { name: "Karim Acheteur", email: "buyer@ecospare.test", city: "Tunis", phone: "+21650000001", emailVerified: new Date() } });
  const buyer2 = await prisma.user.create({ data: { name: "Olfa Acheteuse", email: "buyer2@ecospare.test", city: "Sfax", emailVerified: new Date() } });

  const sellers = new Map<string, { id: string; city: string }>();
  for (const s of SELLERS) {
    const u = await prisma.user.create({
      data: {
        name: s.name, email: s.email, city: s.city, phone: s.phone, phoneVerifiedAt: new Date(), emailVerified: new Date(),
        verifiedAt: s.verified ? new Date() : null, idVerificationStatus: s.verified ? "APPROVED" : "NONE",
        createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 200),
      },
    });
    sellers.set(s.key, { id: u.id, city: s.city });
  }

  const day = 24 * 60 * 60 * 1000;
  for (const l of LISTINGS) {
    const m = models.get(l.model)!;
    const s = sellers.get(l.seller)!;
    const createdAt = new Date(Date.now() - l.daysAgo * day - Math.floor(Math.random() * 3600_000));
    await prisma.listing.create({
      data: {
        sellerId: s.id, modelId: m.id, condition: l.condition, priceTnd: l.price, city: s.city, usage: l.usage,
        description: l.description, photos: [1, 2, 3].map((i) => `/seed/${l.model}-${i}.webp`), serialPhotoIndex: 2,
        evidence: l.evidence, tested: isTested(l.evidence, false), status: "ACTIVE", createdAt, publishedAt: createdAt,
        searchText: buildSearchText({ ...m, description: l.description, usage: l.usage, city: s.city }),
      },
    });
  }

  for (const [i, h] of HISTORY.entries()) {
    const m = models.get(h.model)!;
    const s = sellers.get(h.seller)!;
    const when = new Date(Date.now() - (30 + i * 5) * day);
    const listing = await prisma.listing.create({
      data: {
        sellerId: s.id, modelId: m.id, condition: "GOOD", priceTnd: h.price, city: s.city, photos: [1, 2, 3].map((n) => `/seed/${h.model}-${n}.webp`),
        serialPhotoIndex: 2, status: "SOLD", createdAt: when, publishedAt: when, searchText: buildSearchText({ ...m, city: s.city }),
      },
    });
    const q = quote(toMillimes(h.price), "COURIER");
    const b = i % 2 ? buyer2 : buyer;
    const order = await prisma.order.create({
      data: {
        listingId: listing.id, buyerId: b.id, sellerId: s.id, itemTnd: toDecimalString(q.item), protectionFeeTnd: toDecimalString(q.protectionFee),
        shippingTnd: toDecimalString(q.shipping), commissionTnd: toDecimalString(q.commission), delivery: "COURIER", paymentMethod: "CARD",
        status: "COMPLETED", createdAt: when, paidAt: when, shippedAt: when, deliveredAt: when, releaseAt: when, completedAt: when, payoutAt: when, paidOutAt: when,
        trackingNumber: `RP${100000 + i}TN`,
      },
    });
    await prisma.payment.create({ data: { orderId: order.id, kind: "CHARGE", provider: "mock", providerRef: `seed_ch_${i}`, amountTnd: toDecimalString(q.total), status: "RELEASED" } });
    await prisma.payment.create({ data: { orderId: order.id, kind: "PAYOUT", provider: "mock", providerRef: `seed_po_${i}`, amountTnd: toDecimalString(q.sellerNet), status: "RELEASED" } });
    await prisma.review.create({ data: { orderId: order.id, authorId: b.id, targetId: s.id, stars: h.stars, text: h.text, createdAt: when } });
  }

  // Aggregates
  for (const s of sellers.values()) {
    const agg = await prisma.review.aggregate({ where: { targetId: s.id }, _avg: { stars: true }, _count: true });
    const sales = await prisma.order.count({ where: { sellerId: s.id, status: "COMPLETED" } });
    await prisma.user.update({
      where: { id: s.id },
      data: { ratingAvg: agg._avg.stars ?? 0, ratingCount: agg._count, completedSales: sales },
    });
  }

  console.log(`Seeded ${SEED_MODELS.length} models, ${SELLERS.length} sellers, ${LISTINGS.length} active listings, ${HISTORY.length} past sales.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
