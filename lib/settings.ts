import { prisma, type Db } from "./db";
import { DEFAULT_FEES, type FeeSettings } from "./fees";

export async function getFees(db: Db = prisma): Promise<FeeSettings> {
  const row = await db.setting.findUnique({ where: { key: "fees" } });
  return { ...DEFAULT_FEES, ...((row?.value as Partial<FeeSettings> | undefined) ?? {}) };
}

export async function saveFees(fees: FeeSettings, db: Db = prisma) {
  await db.setting.upsert({ where: { key: "fees" }, create: { key: "fees", value: fees }, update: { value: fees } });
}
