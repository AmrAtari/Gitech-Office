// Free WhatsApp feedback, no WhatsApp Business account needed:
// each report gets a personal rating link. Someone taps "Send on WhatsApp"
// (office dashboard or technician page); that opens WhatsApp with the
// Arabic + English message and the link already typed for the client's
// number. The client taps the link, picks 1–5 stars and writes an optional
// comment; it lands on the report by itself.

import { randomBytes } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import type { FeedbackRequest, ServiceReport } from "./model.ts";
import { getRecord, listRecords, updateRecord, type FilesLike } from "./store.ts";
import { normalizePhone, nowIso } from "./workflow.ts";
import { isDemo } from "./demo.ts";

export const newRatingToken = () => randomBytes(16).toString("base64url");

/** Public address of the office: fixed (GITECH_PUBLIC_URL) or the quick tunnel of this run. */
export async function publicBaseUrl(): Promise<string> {
  const fixed = isDemo() ? "" : process.env.GITECH_PUBLIC_URL?.trim();
  if (fixed) return fixed.replace(/\/$/, "");
  try {
    const file = join(process.cwd(), process.env.GITECH_URL_FILE || ".agent-public-url");
    // Ignore an address left over from an earlier run: the tunnel writes it after this server starts.
    const startedAt = Date.now() - process.uptime() * 1000;
    if ((await stat(file)).mtimeMs >= startedAt - 5000) return (await readFile(file, "utf8")).trim().replace(/\/$/, "");
  } catch { /* no tunnel running */ }
  return "";
}

/** The request's rating token; older requests get one the first time it is needed. */
export async function ensureRatingToken(files: FilesLike, reportId: string): Promise<FeedbackRequest | null> {
  const req = await getRecord<FeedbackRequest>(files, "whatsapp", reportId);
  if (!req || req.ratingToken) return req ?? null;
  const out = await updateRecord<FeedbackRequest, FeedbackRequest>(files, "whatsapp", reportId, (r) => {
    r.ratingToken ??= newRatingToken();
    return { value: r, result: r };
  });
  return "requestId" in out ? out : null;
}

export async function findByToken(files: FilesLike, token: string): Promise<FeedbackRequest | null> {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return null;
  const all = await listRecords<FeedbackRequest>(files, "whatsapp");
  return all.find((r) => r.ratingToken === token) ?? null;
}

export const ratingUrl = (base: string, token: string) => `${base}/gitech-office/v1/channels/feedback/?t=${token}`;

/**
 * The https://wa.me/... link that opens WhatsApp (phone, WhatsApp Web or desktop)
 * with the message ready for the client's number. null when there is nothing to send.
 */
export async function whatsappLink(files: FilesLike, reportId: string): Promise<{ url: string; ratingLink: string } | null> {
  const req = await ensureRatingToken(files, reportId);
  if (!req || req.status === "skipped_opt_out") return null;
  const digits = normalizePhone(req.phone).replace(/\D/g, "");
  if (digits.length < 8) return null;
  const base = await publicBaseUrl();
  const link = base && req.ratingToken ? ratingUrl(base, req.ratingToken) : "";
  return { url: `https://wa.me/${digits}?text=${encodeURIComponent(messageText(req, base))}`, ratingLink: link };
}

/** The message the client receives: Arabic + English, with the rating link when the office has a public address. */
export function messageText(req: FeedbackRequest, base: string): string {
  const link = base && req.ratingToken ? ratingUrl(base, req.ratingToken) : "";
  const head = "*GITECH Maintenance · صيانة GITECH*";
  return link
    ? `${head}\n\n${req.messageAr}\n\n${req.messageEn}\n\n⭐ *اضغط للتقييم · Tap to rate:*\n${link}\n\n_أو أرسلوا رقماً من 1 إلى 5 · Or reply with a number 1–5_`
    : `${head}\n\n${req.messageAr}\nنرجو الرد برقم من 1 إلى 5.\n\n${req.messageEn}\nReply with a number from 1 to 5.`;
}

/** Mark the request as sent by hand (once); the office sees "waiting for the client". */
export async function markSentByHand(files: FilesLike, reportId: string, by: string): Promise<boolean> {
  const out = await updateRecord<FeedbackRequest, boolean>(files, "whatsapp", reportId, (r) => {
    if (r.status !== "queued" && r.status !== "failed") return { result: false };
    r.status = "sent";
    r.attempts += 1;
    r.lastError = "";
    r.history.push({ at: nowIso(), status: "sent", note: `sent on WhatsApp by ${by}` });
    return { value: r, result: true };
  });
  return out === true;
}

/** What the rating page shows the client: no internal details. */
export async function ratingPageInfo(files: FilesLike, req: FeedbackRequest) {
  const report = await getRecord<ServiceReport>(files, "reports", req.reportId);
  return {
    clientName: report?.fields.clientName ?? "",
    buildingName: report?.fields.buildingName ?? "",
    visitDate: report?.fields.visitDate ?? "",
    technicianName: report?.fields.technicianName ?? "",
    answered: Boolean(report?.feedback),
  };
}

/** Own-number mode: the rating is a WhatsApp poll inside the chat (no link). Best first. */
export const STAR_POLL = {
  name: "قيّموا زيارة الصيانة · Rate the maintenance visit",
  values: [
    "⭐⭐⭐⭐⭐ ممتاز · Excellent",
    "⭐⭐⭐⭐ جيد · Good",
    "⭐⭐⭐ مقبول · Okay",
    "⭐⭐ ضعيف · Poor",
    "⭐ ضعيف جداً · Very poor",
  ],
  selectableCount: 1,
};

/** The star count of a poll option ("⭐⭐⭐ …" → 3), or null. */
export function starsOf(option: string): number | null {
  const n = (option.match(/⭐/g) ?? []).length;
  return n >= 1 && n <= 5 ? n : null;
}

/** The greeting sent just before the poll. */
export function pollIntroText(req: FeedbackRequest): string {
  return `*GITECH Maintenance · صيانة GITECH*\n\n${req.messageAr}\n\n${req.messageEn}\n\n👇 اختاروا التقييم أدناه · Tap your rating below`;
}
