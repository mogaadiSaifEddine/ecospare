import type { User } from "@prisma/client";
import { prisma } from "@/lib/db";
import { DomainError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/rateLimit";
import { isStaff } from "@/lib/auth/roles";
import { maskContactInfo } from "./mask";

export const MAX_MESSAGE = 1000;

function clean(body: string) {
  const b = body.replace(/\s+\n/g, "\n").trim();
  if (!b) throw new DomainError("EMPTY_MESSAGE");
  if (b.length > MAX_MESSAGE) throw new DomainError("MESSAGE_TOO_LONG");
  return b;
}

/** Buyer starts (or continues) a conversation with the seller about a listing. */
export async function startThread(buyer: User, listingId: string, body: string) {
  const text = clean(body);
  const listing = await prisma.listing.findUnique({ where: { id: listingId } });
  if (!listing || !["ACTIVE", "RESERVED", "SOLD"].includes(listing.status)) throw new DomainError("NOT_FOUND");
  if (listing.sellerId === buyer.id) throw new DomainError("OWN_LISTING");
  await enforceRateLimit(`chat:new:${buyer.id}`, 20, 60 * 60);
  const thread = await prisma.thread.upsert({
    where: { listingId_buyerId: { listingId, buyerId: buyer.id } },
    create: { listingId, buyerId: buyer.id, sellerId: listing.sellerId },
    update: {},
  });
  await sendMessage(buyer, thread.id, text);
  return thread;
}

export async function getThreadForUser(user: User, threadId: string) {
  const thread = await prisma.thread.findUnique({
    where: { id: threadId },
    include: {
      listing: { include: { model: true } },
      buyer: { select: { id: true, name: true } },
      seller: { select: { id: true, name: true } },
      messages: { orderBy: { createdAt: "asc" }, take: 500 },
    },
  });
  if (!thread) return null;
  if (thread.buyerId !== user.id && thread.sellerId !== user.id && !isStaff(user)) return null;
  return thread;
}

export async function sendMessage(user: User, threadId: string, body: string) {
  const text = clean(body);
  const thread = await prisma.thread.findUnique({ where: { id: threadId } });
  if (!thread || (thread.buyerId !== user.id && thread.sellerId !== user.id)) throw new DomainError("NOT_FOUND");
  await enforceRateLimit(`chat:msg:${user.id}`, 30, 10 * 60);
  const { body: masked, masked: flagged } = maskContactInfo(text);
  const [message] = await prisma.$transaction([
    prisma.message.create({ data: { threadId, senderId: user.id, body: masked, flagged } }),
    prisma.thread.update({ where: { id: threadId }, data: { updatedAt: new Date() } }),
  ]);
  return message;
}

export async function threadsForUser(userId: string) {
  return prisma.thread.findMany({
    where: { OR: [{ buyerId: userId }, { sellerId: userId }] },
    include: {
      listing: { include: { model: { select: { brand: true, name: true } } } },
      buyer: { select: { id: true, name: true } },
      seller: { select: { id: true, name: true } },
      messages: { orderBy: { createdAt: "desc" }, take: 1 },
    },
    orderBy: { updatedAt: "desc" },
    take: 100,
  });
}
