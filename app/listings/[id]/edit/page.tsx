import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { getFees } from "@/lib/settings";
import { modelOptions } from "@/lib/listings/formData";
import { ListingForm } from "@/app/sell/ListingForm";
import type { EvidenceItem } from "@/lib/catalog";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("sell");
  return { title: t("editTitle") };
}

export default async function EditListingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(`/listings/${id}/edit`);
  const listing = await prisma.listing.findUnique({ where: { id }, include: { model: true } });
  if (!listing || listing.sellerId !== user.id) notFound();
  const t = await getTranslations("sell");
  if (!["DRAFT", "ACTIVE"].includes(listing.status)) {
    return (
      <div className="container-page max-w-3xl py-6">
        <h1 className="text-2xl font-bold">{t("editTitle")}</h1>
        <p className="card mt-4 p-4">{t("locked")}</p>
      </div>
    );
  }
  const [models, fees] = await Promise.all([modelOptions(), getFees()]);
  return (
    <div className="container-page max-w-3xl py-6">
      <h1 className="text-2xl font-bold">{t("editTitle")}</h1>
      <div className="mt-6">
        <ListingForm
          models={models}
          fees={fees}
          initial={{
            id: listing.id,
            status: listing.status,
            modelId: listing.modelId,
            category: listing.model.category,
            condition: listing.condition,
            priceTnd: Number(listing.priceTnd),
            city: listing.city,
            usage: listing.usage,
            description: listing.description,
            evidence: listing.evidence as EvidenceItem[],
            photos: listing.photos,
            serialPhotoIndex: listing.serialPhotoIndex,
          }}
        />
      </div>
    </div>
  );
}
