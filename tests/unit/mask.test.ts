import { describe, expect, it } from "vitest";
import { maskContactInfo, MASK } from "@/lib/chat/mask";

describe("chat masking", () => {
  it.each([
    ["Appelle-moi au 20 123 456", "phone"],
    ["mon num: +216 98.765.432", "phone"],
    ["0021622333444 sur whatsapp", "phone"],
    ["98765432", "phone"],
    ["écris à ahmed.pc@gmail.com", "email"],
    ["ahmed at gmail dot com", "email"],
    ["ahmed [at] gmail [dot] com", "email"],
    ["voir https://example.com/annonce", "link"],
    ["www.monshop.tn", "link"],
    ["wa.me/21620111222", "link"],
    ["facebook.com/ahmed.pc", "link"],
    ["mon site ahmedpc.tn", "link"],
  ])("masks %s", (msg, reason) => {
    const r = maskContactInfo(msg);
    expect(r.masked).toBe(true);
    expect(r.reasons).toContain(reason);
    expect(r.body).toContain(MASK);
  });

  it.each([
    "Bonjour, la RTX 3060 12GB est toujours dispo ?",
    "Je propose 750 TND, remise à Sousse samedi",
    "DDR4-3200 CL16, 2x8 Go, testée 4 passes MemTest86",
    "Cinebench R23 : 11 020 pts",
    "SMART 96 %, 3 120 heures",
    "Merci ! À demain 14h30.",
  ])("leaves normal messages alone: %s", (msg) => {
    const r = maskContactInfo(msg);
    expect(r.masked).toBe(false);
    expect(r.body).toBe(msg);
  });
});
