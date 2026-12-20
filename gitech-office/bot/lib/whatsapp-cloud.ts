// WhatsApp Business Platform (Meta Cloud API): send the queued feedback
// requests and handle the client's replies and delivery updates.
//
// Settings (.env.local, never in code):
//   WHATSAPP_TOKEN            access token (test: temporary token; live: system-user token)
//   WHATSAPP_PHONE_NUMBER_ID  the sending number's "Phone number ID"
//   WHATSAPP_APP_SECRET       the Meta app's App secret (checks reply signatures)
//   WHATSAPP_VERIFY_TOKEN     any text you choose; typed into Meta when registering the webhook
//   WHATSAPP_TEMPLATE_NAME    optional: approved template for the first message (see README)
//   WHATSAPP_TEMPLATE_LANG    optional: its language code, default "en"
//   WHATSAPP_API_VERSION      optional: Graph API version, default v23.0
//
// Without a template, the first message is a normal interactive message. WhatsApp only
// delivers those within 24 hours after the client last wrote to the business number, so
// for testing, send any message to the test number from your phone first.

import { isDemo } from "./demo.ts";
import { messageText, publicBaseUrl, STAR_POLL } from "./client-feedback.ts";
import { reportImage } from "./report-image.ts";
import { WHATSAPP_MAX_ATTEMPTS, type Actor, type FeedbackRequest, type ServiceReport } from "./model.ts";
import { createRecord, getRecord, listRecords, updateRecord, type FilesLike } from "./store.ts";
import { normalizePhone, nowIso } from "./workflow.ts";

export const WHATSAPP_CLIENT: Actor = { name: "Client (WhatsApp)", role: "system" };
export const WHATSAPP_SENDER: Actor = { name: "WhatsApp sender", role: "system" };

/** A comment sent after the rating is still attached within this window. */
export const COMMENT_WINDOW_HOURS = 24;

type Config = { token: string; phoneNumberId: string; version: string; template: string; templateLang: string };

export function whatsappConfig(): Config | null {
  if (isDemo()) return null;
  const token = process.env.WHATSAPP_TOKEN?.trim() ?? "";
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() ?? "";
  if (!token || !phoneNumberId) return null;
  return {
    token,
    phoneNumberId,
    version: process.env.WHATSAPP_API_VERSION?.trim() || "v23.0",
    template: process.env.WHATSAPP_TEMPLATE_NAME?.trim() ?? "",
    templateLang: process.env.WHATSAPP_TEMPLATE_LANG?.trim() || "en",
  };
}

/** WhatsApp wants the number as digits with country code, no "+". */
export const waDigits = (phone: string) => normalizePhone(phone).replace(/\D/g, "");

const NL = "\n";
const RATING_ROWS = [
  ["rate_5", "5 ★★★★★", "Excellent · ممتاز"],
  ["rate_4", "4 ★★★★", "Good · جيد"],
  ["rate_3", "3 ★★★", "OK · مقبول"],
  ["rate_2", "2 ★★", "Poor · ضعيف"],
  ["rate_1", "1 ★", "Very poor · ضعيف جداً"],
] as const;

export function requestPayload(req: FeedbackRequest, fields: Record<string, string>, cfg: Config): Record<string, unknown> {
  const to = waDigits(req.phone);
  if (cfg.template) {
    // Template body must use {{1}} client, {{2}} building, {{3}} visit date.
    return {
      messaging_product: "whatsapp",
      to,
      type: "template",
      template: {
        name: cfg.template,
        language: { code: cfg.templateLang },
        components: [
          {
            type: "body",
            parameters: [fields.clientName ?? "", fields.buildingName ?? "", fields.visitDate ?? ""].map((text) => ({ type: "text", text })),
          },
        ],
      },
    };
  }
  const body = `${req.messageEn}${NL}${NL}${req.messageAr}${NL}${NL}Tap "Rate the visit", or reply with a number 1–5 and any comment.${NL}اضغط "قيّم الزيارة" أو أرسل رقماً من 1 إلى 5 مع أي ملاحظة.`;
  return {
    messaging_product: "whatsapp",
    to,
    type: "interactive",
    interactive: {
      type: "list",
      body: { text: body.slice(0, 1024) },
      action: {
        button: "Rate the visit / قيّم",
        sections: [{ title: "Rating / التقييم", rows: RATING_ROWS.map(([id, title, description]) => ({ id, title, description })) }],
      },
    },
  };
}

export const textPayload = (phone: string, text: string) => ({ messaging_product: "whatsapp", to: waDigits(phone), type: "text", text: { body: text } });

/** The client's copy of the report, sent after the team reviews and saves it. */
export function reportCopyMessage(report: ServiceReport): string {
  const f = report.fields;
  const client = f.clientName ?? "";
  const building = f.buildingName ?? "";
  const date = f.visitDate ?? "";
  const work = f.workDone ?? "";
  const tech = f.technicianName ?? "";
  const lines = [
    "*GITECH Maintenance · صيانة GITECH*",
    "",
    `مرحباً ${client}، نرفق لكم تقرير صيانة وحدتكم في ${building} بتاريخ ${date}.`,
    `Hello ${client}, here is your maintenance report for your unit at ${building} on ${date}.`,
  ];
  if (work) lines.push("", `🔧 *الأعمال المنجزة · Work done:* ${work}`);
  if (tech) lines.push(`👷 *الفني · Technician:* ${tech}`);
  lines.push(`🧾 *تقرير · Report:* ${report.reportId}`, "", "شكراً لثقتكم بنا · Thank you for choosing GITECH.");
  return lines.join("\n");
}

/** Send the client their report copy (best effort): a themed PNG image on the office number, or a text summary on the Cloud API. */
export async function sendReportCopy(files: FilesLike, report: ServiceReport): Promise<{ sent: boolean; error?: string }> {
  const cfg = whatsappConfig();
  const phone = normalizePhone(report.fields.clientPhone ?? "");
  if (!/^\d{8,15}$/.test(phone.replace(/\D/g, ""))) return { sent: false, error: "no client number" };

  if (cfg) {
    // Cloud API: media send needs an upload step first; fall back to the text summary for now.
    const result = await cloudSender(cfg)(textPayload(phone, reportCopyMessage(report)));
    return result.ok ? { sent: true } : { sent: false, error: result.error };
  }

  if (!webSender) return { sent: false, error: "WhatsApp is not connected" };
  try {
    const image = await reportImage(report);
    const result = await webSender({
      to: waDigits(phone),
      image: { buffer: image, mimetype: "image/png" },
      caption: reportCopyMessage(report),
    });
    return result.ok ? { sent: true } : { sent: false, error: result.error };
  } catch (e) {
    return { sent: false, error: `could not build the report image: ${(e as Error).message}` };
  }
}

export type SendResult = { ok: true; messageId: string } | { ok: false; error: string };
export type Sender = (payload: Record<string, unknown>) => Promise<SendResult>;

/** Real sender: one call to the Cloud API. Tests pass a fake instead. */
export function cloudSender(cfg: Config): Sender {
  return async (payload) => {
    try {
      const res = await fetch(`https://graph.facebook.com/${cfg.version}/${cfg.phoneNumberId}/messages`, {
        method: "POST",
        headers: { authorization: `Bearer ${cfg.token}`, "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = (await res.json().catch(() => ({}))) as { messages?: { id: string }[]; error?: { code?: number; message?: string; error_data?: { details?: string } } };
      if (res.ok && body.messages?.[0]?.id) return { ok: true, messageId: body.messages[0].id };
      const e = body.error ?? {};
      return { ok: false, error: explainError(e.code, e.error_data?.details || e.message || `HTTP ${res.status}`) };
    } catch (err) {
      return { ok: false, error: `could not reach WhatsApp: ${(err as Error).message}` };
    }
  };
}

function explainError(code: number | undefined, detail: string): string {
  const hints: Record<number, string> = {
    131047: "more than 24 hours since the client last wrote to us; an approved template is needed (WHATSAPP_TEMPLATE_NAME)",
    131030: "this number is not on the test number's allowed list (add it in the Meta app)",
    190: "the access token has expired or is wrong (WHATSAPP_TOKEN)",
    131026: "the number cannot receive WhatsApp messages",
    132001: "the template name or language does not exist or is not approved",
  };
  return `${code ? `[${code}] ` : ""}${code && hints[code] ? hints[code] : detail}`;
}

/** WhatsApp Web (own number) sender, registered by whatsapp-web.ts when linked. */
let webSender: Sender | null = null;
export function registerWebSender(s: Sender | null) { webSender = s; }

const sending = new Set<string>();

/** Send every queued feedback request. Returns what happened, one line per request. */
export async function sendQueued(files: FilesLike, send?: Sender): Promise<{ sent: number; failed: number; skipped: string }> {
  const cfg = whatsappConfig();
  const viaWeb = !send && !cfg && webSender !== null;
  if (!cfg && !send && !viaWeb) return { sent: 0, failed: 0, skipped: "WhatsApp is not connected" };
  const doSend = send ?? (cfg ? cloudSender(cfg) : webSender!);
  let first = true;
  let sent = 0;
  let failed = 0;
  for (const req of await listRecords<FeedbackRequest>(files, "whatsapp")) {
    if (req.status !== "queued" || req.attempts >= WHATSAPP_MAX_ATTEMPTS || sending.has(req.reportId)) continue;
    sending.add(req.reportId);
    try {
      const report = await getRecord<ServiceReport>(files, "reports", req.reportId);
      let payload: Record<string, unknown>;
      if (viaWeb) {
        // Own number: plain text with the personal rating link (the reliable path), a few seconds apart like a person.
        if (!first) await new Promise((r) => setTimeout(r, 4000 + Math.random() * 5000));
        const base = await publicBaseUrl();
        payload = { ...textPayload(req.phone, messageText(req, base)), reportId: req.reportId, poll: STAR_POLL };
      } else {
        payload = requestPayload(req, report?.fields ?? {}, cfg ?? { token: "", phoneNumberId: "", version: "", template: "", templateLang: "en" });
      }
      first = false;
      const result = await doSend(payload);
      const now = nowIso();
      await updateRecord<FeedbackRequest, null>(files, "whatsapp", req.reportId, (r) => {
        if (r.status !== "queued") return { result: null };
        r.attempts += 1;
        if (result.ok) {
          r.status = "sent";
          r.providerMessageId = result.messageId;
          r.lastError = "";
          r.history.push({ at: now, status: "sent", note: viaWeb ? "sent from the office WhatsApp number" : "sent through WhatsApp" });
        } else {
          r.status = "failed";
          r.lastError = result.error;
          r.history.push({ at: now, status: "failed", note: result.error });
        }
        return { value: r, result: null };
      });
      if (result.ok) sent++;
      else failed++;
    } finally {
      sending.delete(req.reportId);
    }
  }
  return { sent, failed, skipped: "" };
}

// ---------------------------------------------------------------- replies

const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";
const toLatinDigits = (s: string) => s.replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d)));

/** "4 good work" → {rating 4, comment "good work"}; "rate_2" (list reply) → {rating 2}. */
export function parseReply(text: string): { rating: number | null; comment: string; optOut: boolean } {
  const t = toLatinDigits(text).trim();
  if (/^(stop|unsubscribe|توقف|إيقاف|ايقاف)$/i.test(t)) return { rating: null, comment: "", optOut: true };
  const list = /^rate_([1-5])$/.exec(t);
  if (list) return { rating: Number(list[1]), comment: "", optOut: false };
  const m = /^([1-5])(?![\d.])\s*(?:\/\s*5)?\s*[-–:,.،]?\s*([\s\S]*)$/.exec(t);
  if (m) return { rating: Number(m[1]), comment: m[2]!.trim(), optOut: false };
  return { rating: null, comment: t, optOut: false };
}

type Inbound = { id: string; from: string; text: string; contextId: string };
type StatusUpdate = { id: string; status: string; error: string };

/** Pull the client messages and delivery updates out of a Meta webhook body. */
export function readWebhook(body: unknown): { messages: Inbound[]; statuses: StatusUpdate[] } {
  const messages: Inbound[] = [];
  const statuses: StatusUpdate[] = [];
  const entries = (body as { entry?: unknown[] })?.entry ?? [];
  for (const entry of entries as { changes?: { value?: Record<string, unknown> }[] }[]) {
    for (const change of entry.changes ?? []) {
      const v = change.value ?? {};
      for (const m of (v.messages as Record<string, any>[] | undefined) ?? []) {
        const text =
          m.type === "text" ? m.text?.body :
          m.type === "interactive" ? (m.interactive?.list_reply?.id ?? m.interactive?.button_reply?.id) :
          m.type === "button" ? m.button?.text : "";
        messages.push({ id: String(m.id ?? ""), from: String(m.from ?? ""), text: String(text ?? ""), contextId: String(m.context?.id ?? "") });
      }
      for (const s of (v.statuses as Record<string, any>[] | undefined) ?? []) {
        const err = s.errors?.[0];
        statuses.push({ id: String(s.id ?? ""), status: String(s.status ?? ""), error: err ? explainError(err.code, err.error_data?.details || err.title || "") : "" });
      }
    }
  }
  return { messages, statuses };
}

const STATUS_RANK: Record<string, number> = { queued: 0, failed: 1, sent: 2, delivered: 3, read: 4 };

export type ReplyHooks = {
  recordFeedback: (reportId: string, rating: number, comment: string) => Promise<{ ok: boolean }>;
  addComment: (reportId: string, comment: string) => Promise<{ ok: boolean }>;
  optOut: (phone: string) => Promise<unknown>;
  send: Sender;
  /**
   * Personal-number mode (WhatsApp Web): react only to a clear answer to our request (a bare
   * 1–5, or a reply quoting our message), never prompt, and never log the person's other chats.
   */
  quiet?: boolean;
  /** Which report one of our own messages (request, poll, thank-you) belongs to; for replies that quote it. */
  reportFor?: (messageId: string) => Promise<string | null>;
};

/** Apply one webhook delivery. Meta may deliver the same event twice; each message is handled once. */
export async function handleWebhook(files: FilesLike, body: unknown, hooks: ReplyHooks): Promise<{ handled: string[] }> {
  const { messages, statuses } = readWebhook(body);
  const handled: string[] = [];
  const requests = await listRecords<FeedbackRequest>(files, "whatsapp");

  for (const s of statuses) {
    const req = requests.find((r) => r.providerMessageId === s.id);
    if (!req || !["sent", "delivered", "read", "failed"].includes(s.status)) continue;
    await updateRecord<FeedbackRequest, null>(files, "whatsapp", req.reportId, (r) => {
      if (s.status !== "failed" && STATUS_RANK[s.status]! <= STATUS_RANK[r.status]!) return { result: null };
      r.status = s.status as FeedbackRequest["status"];
      r.lastError = s.status === "failed" ? s.error || "delivery failed" : "";
      r.history.push({ at: nowIso(), status: r.status, note: s.status === "failed" ? r.lastError : "update from WhatsApp" });
      return { value: r, result: null };
    });
    handled.push(`${req.reportId}: ${s.status}`);
  }

  for (const m of messages) {
    if (!m.id || !(await createRecord(files, "waInbound", m.id.replace(/[^A-Za-z0-9_-]/g, "_"), { at: nowIso(), from: m.from }))) continue;
    const mine = requests
      .filter((r) => waDigits(r.phone) === m.from && r.status !== "skipped_opt_out")
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    const ctxReport = m.contextId && hooks.reportFor ? await hooks.reportFor(m.contextId) : null;
    const req = mine.find((r) => r.reportId === ctxReport) ?? mine.find((r) => m.contextId && r.providerMessageId === m.contextId) ?? mine[0];
    const reply = parseReply(m.text);
    if (hooks.quiet) {
      const quoted = Boolean(req && m.contextId && (req.providerMessageId === m.contextId || req.reportId === ctxReport));
      const bare = /^\s*[1-5]\s*(?:\/\s*5)?\s*$/.test(m.text.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))));
      if (!req) continue; // not a client with a feedback request: a normal chat, ignore it
      if (!reply.optOut && !quoted && !bare) continue; // not an answer to our request
    }
    if (reply.optOut) {
      await hooks.optOut(m.from);
      await hooks.send(textPayload(m.from, "You will not receive more messages from GITECH. · لن تصلكم رسائل أخرى من GITECH."));
      handled.push(`${m.from}: opted out`);
      continue;
    }
    if (!req) { handled.push(`${m.from}: no feedback request for this number`); continue; }
    const report = await getRecord<ServiceReport>(files, "reports", req.reportId);
    if (!report) continue;
    if (!hooks.quiet || !report.feedback) {
      await updateRecord<FeedbackRequest, null>(files, "whatsapp", req.reportId, (r) => {
        r.history.push({ at: nowIso(), status: r.status, note: `client wrote: ${m.text.slice(0, 300)}` });
        return { value: r, result: null };
      });
    }

    if (!report.feedback) {
      if (reply.rating === null && hooks.quiet) { handled.push(`${req.reportId}: reply without a rating kept`); continue; }
      if (reply.rating === null) {
        await hooks.send(textPayload(m.from, "Please reply with a number from 1 to 5 to rate the visit, then any comment. · نرجو الرد برقم من 1 إلى 5 لتقييم الزيارة، ثم أي ملاحظة."));
        handled.push(`${req.reportId}: asked for a number`);
        continue;
      }
      const r = await hooks.recordFeedback(req.reportId, reply.rating, reply.comment);
      if (r.ok) {
        await hooks.send(textPayload(m.from, reply.comment
          ? "Thank you for your feedback. · شكراً لملاحظاتكم."
          : "Thank you! If you wish, reply with a short comment. · شكراً لكم! يمكنكم الرد بملاحظة قصيرة إن رغبتم."));
      }
      handled.push(`${req.reportId}: rating ${reply.rating}`);
      continue;
    }
    const fresh = Date.now() - Date.parse(report.feedback.receivedAt) < COMMENT_WINDOW_HOURS * 36e5;
    if (!report.feedback.comment && fresh && reply.rating === null && reply.comment) {
      // (personal number: only reached by a reply quoting one of our messages)
      const r = await hooks.addComment(req.reportId, reply.comment);
      if (r.ok) await hooks.send(textPayload(m.from, "Thank you for your comment. · شكراً لملاحظتكم."));
      handled.push(`${req.reportId}: comment added`);
      continue;
    }
    handled.push(`${req.reportId}: message kept in the WhatsApp history`);
  }
  return { handled };
}
