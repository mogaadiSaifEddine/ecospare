import Link from "next/link";
import { useTranslations } from "next-intl";
import type { ListingStatus } from "@prisma/client";

/** Action area of the listing page: buy / edit (offers and chat are added in the trust phase). */
export function ListingSlots({
  listingId,
  sellerId,
  status,
  user,
}: {
  listingId: string;
  sellerId: string;
  status: ListingStatus;
  price: number;
  user: { id: string } | null;
}) {
  const t = useTranslations("listing");
  const isOwner = user?.id === sellerId;
  if (isOwner) {
    return (
      <div className="mt-4 flex flex-col gap-2">
        {["DRAFT", "ACTIVE"].includes(status) && <Link href={`/listings/${listingId}/edit`} className="btn-secondary">{t("edit")}</Link>}
        <Link href="/my-listings" className="btn-ghost">{t("manage")}</Link>
      </div>
    );
  }
  if (status !== "ACTIVE") return null;
  return (
    <div className="mt-4 flex flex-col gap-2">
      <Link href={`/checkout/${listingId}`} className="btn-primary text-base" data-testid="buy-button">{t("buy")}</Link>
    </div>
  );
}
