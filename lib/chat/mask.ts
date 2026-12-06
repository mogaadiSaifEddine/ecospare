/**
 * Masks contact details in chat messages so deals stay on the platform (and under buyer protection).
 * Masked messages are flagged for moderation.
 */
export const MASK = "[•••]";

const EMAIL = /[a-z0-9._%+-]+\s*(?:@|\(at\)|\[at\]|\s+at\s+|\s*arobase\s*)\s*[a-z0-9-]+(?:\s*(?:\.|\(dot\)|\[dot\]|\s+dot\s+|\s+point\s+)\s*[a-z0-9-]+)*\s*(?:\.|\(dot\)|\[dot\]|\s+dot\s+|\s+point\s+)\s*[a-z]{2,}\b/gi;
const URL = /\b(?:https?:\/\/|www\.)[^\s<>"']+/gi;
const SOCIAL = /\b(?:wa\.me|t\.me|m\.me|fb\.me|bit\.ly|tinyurl\.com|instagram\.com|facebook\.com|tiktok\.com|snapchat\.com|whatsapp\.com|telegram\.me|linktr\.ee)(?:\/[^\s<>"']*)?/gi;
const DOMAIN = /\b[a-z0-9][a-z0-9-]{1,62}\.(?:com|net|org|tn|io|me|fr|co|info|biz|shop|store|app|link|ly|gl|xyz|online)(?:\/[^\s<>"']*)?\b/gi;
// 8+ digits, optionally prefixed by +216/00216 and separated by single spaces, dots or dashes (Tunisian numbers are 8 digits).
const PHONE = /(?:(?:\+|00)\s?216[\s.-]?)?(?:\d[\s.-]?){7}\d/g;
// Handles like "@ahmed_pc" or "insta: ahmed" are allowed; we only target contact channels above.

export type MaskResult = { body: string; masked: boolean; reasons: ("email" | "phone" | "link")[] };

export function maskContactInfo(input: string): MaskResult {
  const reasons = new Set<MaskResult["reasons"][number]>();
  let body = input;
  const rep = (re: RegExp, reason: MaskResult["reasons"][number]) => {
    body = body.replace(re, () => {
      reasons.add(reason);
      return MASK;
    });
  };
  rep(EMAIL, "email");
  rep(URL, "link");
  rep(SOCIAL, "link");
  rep(DOMAIN, "link");
  rep(PHONE, "phone");
  return { body, masked: reasons.size > 0, reasons: [...reasons] };
}
