// Sends the feedback requests from the office's own WhatsApp number and reads
// the clients' answers, by linking the number as a WhatsApp Web device (QR code,
// like web.whatsapp.com). Uses the open-source Baileys library.
//
// RISK (owner decision, 11 Dec 2026, own number): WhatsApp does not allow automated
// sending from normal accounts and may ban the number. Kept low by sending only one
// message per visit, to clients just visited, a few seconds apart, and by staying
// quiet: only a clear answer to our request is read; other chats are ignored and
// never stored.
//
// The login is kept in .whatsapp-session/ (private: anyone with that folder can use
// the number). Unlink from the dashboard or from the phone (Linked devices).

import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import makeWASocket, {
  Browsers,
  BufferJSON,
  getAggregateVotesInPollMessage,
  proto,
  DisconnectReason,
  downloadMediaMessage,
  fetchLatestBaileysVersion,
  isJidBroadcast,
  isJidGroup,
  isJidStatusBroadcast,
  isLidUser,
  jidNormalizedUser,
  useMultiFileAuthState,
  type WASocket,
} from "@whiskeysockets/baileys";
import QRCode from "qrcode";
import { isDemo } from "./demo.ts";
import type { Actor } from "./model.ts";
import type { FilesLike } from "./store.ts";
import { handleWebhook, registerWebSender, sendQueued, textPayload, type Sender } from "./whatsapp-cloud.ts";
import { starsOf } from "./client-feedback.ts";
import { getRecord, updateRecord } from "./store.ts";
import type { FeedbackRequest, ServiceReport } from "./model.ts";
import { nowIso } from "./workflow.ts";
import { runWhatsappFeedback } from "../tools/whatsapp_feedback.ts";
import { handleEmployeeMessage } from "./tasks-whatsapp.ts";

const SESSION_DIR = join(process.cwd(), ".whatsapp-session");
// Our own sent messages (request, poll, thank-you) → report. The poll itself is kept so
// the client's vote can be decrypted (votes are end-to-end encrypted with the poll's secret).
const SENT_DIR = join(SESSION_DIR, "sent");
type SentNote = { reportId: string; kind: "request" | "poll" | "thanks"; message?: unknown };
const safeId = (id: string) => id.replace(/[^A-Za-z0-9_-]/g, "_");
async function remember(id: string, note: SentNote) {
  await mkdir(SENT_DIR, { recursive: true });
  await writeFile(join(SENT_DIR, safeId(id) + ".json"), JSON.stringify(note, BufferJSON.replacer));
}
async function recall(id: string): Promise<SentNote | null> {
  try { return JSON.parse(await readFile(join(SENT_DIR, safeId(id) + ".json"), "utf8"), BufferJSON.reviver) as SentNote; } catch { return null; }
}
const CLIENT: Actor = { name: "Client (WhatsApp)", role: "system" };

type State = "off" | "starting" | "qr" | "connected" | "logged_out";
const web: { state: State; qr: string; number: string; error: string; sock: WASocket | null; files: FilesLike | null; retries: number } = {
  state: "off",
  qr: "",
  number: "",
  error: "",
  sock: null,
  files: null,
  retries: 0,
};

const silent = { level: "silent", child: () => silent, trace() {}, debug() {}, info() {}, warn() {}, error() {} };

export const hasSession = () => existsSync(join(SESSION_DIR, "creds.json"));

export async function webStatus() {
  return {
    state: web.state,
    number: web.number,
    error: web.error,
    qr: web.state === "qr" && web.qr ? await QRCode.toDataURL(web.qr, { margin: 1, width: 260 }) : "",
  };
}

/** Start (or keep) the connection. `link` = show a QR code if not linked yet. */
export async function ensureWeb(files: FilesLike, opts: { link?: boolean } = {}): Promise<void> {
  if (isDemo()) return;
  web.files = files;
  if (web.sock || web.state === "starting") return;
  if (!opts.link && !hasSession()) return;
  await connect();
}

async function connect(): Promise<void> {
  web.state = "starting";
  web.error = "";
  try {
    const { state, saveCreds } = await useMultiFileAuthState(SESSION_DIR);
    const { version } = await fetchLatestBaileysVersion().catch(() => ({ version: undefined as never }));
    const sock = makeWASocket({
      auth: state,
      version,
      logger: silent as never,
      browser: Browsers.windows("GITECH Office"),
      markOnlineOnConnect: false, // keep the phone's notifications working
      syncFullHistory: false,
      shouldSyncHistoryMessage: () => false,
      // Needed to decrypt poll votes: give back the poll we sent.
      getMessage: async (key) => ((await recall(key.id ?? ""))?.message as proto.IMessage | undefined) ?? undefined,
    });
    web.sock = sock;
    sock.ev.on("creds.update", saveCreds);
    sock.ev.on("connection.update", (u) => {
      if (u.qr) { web.state = "qr"; web.qr = u.qr; }
      if (u.connection === "open") {
        web.state = "connected";
        web.qr = "";
        web.retries = 0;
        web.number = "+" + jidNormalizedUser(sock.user?.id).split("@")[0];
        registerWebSender(webSend);
        console.log(`[whatsapp] linked as ${web.number}`);
        if (web.files) void sendQueued(web.files).catch(() => {});
      }
      if (u.connection === "close") {
        registerWebSender(null);
        web.sock = null;
        const code = (u.lastDisconnect?.error as { output?: { statusCode?: number } } | undefined)?.output?.statusCode;
        if (code === DisconnectReason.loggedOut || code === DisconnectReason.connectionReplaced || code === DisconnectReason.forbidden) {
          web.state = "logged_out";
          web.error = code === DisconnectReason.loggedOut ? "Unlinked from the phone. Link again from the dashboard." : `WhatsApp closed the link (${code}).`;
          console.log(`[whatsapp] ${web.error}`);
          if (code === DisconnectReason.loggedOut) void rm(SESSION_DIR, { recursive: true, force: true });
          return;
        }
        // Network drop or restart request: reconnect with growing pauses.
        web.state = "starting";
        const wait = Math.min(60_000, 2_000 * 2 ** web.retries++);
        setTimeout(() => void connect(), wait);
      }
    });
    sock.ev.on("messages.update", (updates) => {
      for (const u of updates) {
        if (!u.update.pollUpdates?.length || !web.files) continue;
        void onPollVote(web.files, u.key.id ?? "", u.update.pollUpdates).catch((e) => console.log(`[whatsapp] could not read a vote: ${(e as Error).message}`));
      }
    });
    sock.ev.on("messages.upsert", ({ messages, type }) => {
      if (type !== "notify" || !web.files) return;
      void onMessages(web.files, messages).catch((e) => console.log(`[whatsapp] could not read a reply: ${(e as Error).message}`));
    });
  } catch (e) {
    web.state = "off";
    web.sock = null;
    web.error = (e as Error).message;
  }
}

/** Unlink this office computer from the number and forget the login. */
export async function unlinkWeb(): Promise<void> {
  if (isDemo()) return;
  registerWebSender(null);
  try { await web.sock?.logout(); } catch { /* already closed */ }
  web.sock = null;
  web.state = "off";
  web.number = "";
  await rm(SESSION_DIR, { recursive: true, force: true });
}

const webSend: Sender = async (payload) => {
  const sock = web.sock;
  if (!sock || web.state !== "connected") return { ok: false, error: "WhatsApp is not linked" };
  const digits = String(payload.to ?? "");
  const text = (payload.text as { body?: string } | undefined)?.body ?? "";
  try {
    const [found] = (await sock.onWhatsApp(digits)) ?? [];
    if (!found?.exists) return { ok: false, error: `+${digits} is not on WhatsApp` };
    if (payload.document) {
      const doc = payload.document as { buffer: Uint8Array; fileName: string; mimetype: string };
      const caption = typeof payload.caption === "string" ? payload.caption : "";
      const sent = await sock.sendMessage(found.jid, {
        document: Buffer.from(doc.buffer),
        mimetype: doc.mimetype,
        fileName: doc.fileName,
        ...(caption ? { caption } : {}),
      });
      if (!sent?.key?.id) return { ok: false, error: "WhatsApp did not confirm the document" };
      return { ok: true, messageId: sent.key.id };
    }
    if (payload.image) {
      const img = payload.image as { buffer: Uint8Array; mimetype: string };
      const caption = typeof payload.caption === "string" ? payload.caption : "";
      const sent = await sock.sendMessage(found.jid, { image: Buffer.from(img.buffer), caption: caption || undefined });
      if (!sent?.key?.id) return { ok: false, error: "WhatsApp did not confirm the image" };
      return { ok: true, messageId: sent.key.id };
    }
    // Show the rating link as a card ("Rate your maintenance visit") instead of a bare address.
    const link = text.match(/https?:\/\/\S+\/channels\/feedback\/\?t=[A-Za-z0-9_-]+/)?.[0];
    const sent = await sock.sendMessage(found.jid, link
      ? { text, linkPreview: { "canonical-url": link, "matched-text": link, title: "⭐ قيّم زيارة الصيانة · Rate your maintenance visit", description: "اختر النجوم وأضف ملاحظة · Pick 1–5 stars and add a comment" } }
      : { text });
    if (!sent?.key?.id) return { ok: false, error: "WhatsApp did not confirm the message" };
    const reportId = typeof payload.reportId === "string" ? payload.reportId : "";
    if (reportId) await remember(sent.key.id, { reportId, kind: payload.kind === "thanks" ? "thanks" : "request" });
    const poll = payload.poll as { name: string; values: string[]; selectableCount: number } | undefined;
    if (poll && reportId) {
      // The star rating, inside the chat: the client taps one option.
      await new Promise((r) => setTimeout(r, 1200));
      const p = await sock.sendMessage(found.jid, { poll });
      if (p?.key?.id && p.message) await remember(p.key.id, { reportId, kind: "poll", message: p.message });
    }
    return { ok: true, messageId: sent.key.id };
  } catch (e) {
    return { ok: false, error: `could not send: ${(e as Error).message}` };
  }
};

/** Plain text to one number from the linked office number (used by the Tasks manager alerts). */
export async function sendTextWeb(files: FilesLike, digits: string, text: string): Promise<{ ok: boolean; error?: string }> {
  await ensureWeb(files);
  const r = await webSend({ to: digits, text: { body: text } });
  return r.ok ? { ok: true } : { ok: false, error: r.error };
}

type Media = { caption?: string | null; fileName?: string | null; mimetype?: string | null; fileLength?: unknown };
type WaMessage = {
  key: { id?: string | null; remoteJid?: string | null; remoteJidAlt?: string | null; fromMe?: boolean | null };
  message?: {
    conversation?: string | null;
    extendedTextMessage?: { text?: string | null; contextInfo?: { stanzaId?: string | null } | null } | null;
    imageMessage?: Media | null;
    videoMessage?: Media | null;
    documentMessage?: Media | null;
  } | null;
};

const EXT: Record<string, string> = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "video/mp4": ".mp4", "application/pdf": ".pdf" };

/** The photo, video or document in an employee's message, as a base64 file (up to 20 MB), or null. */
async function mediaOf(m: WaMessage): Promise<{ fileName: string; data: string; caption: string } | null> {
  const msg = m.message;
  const media = msg?.imageMessage ?? msg?.videoMessage ?? msg?.documentMessage;
  if (!media) return null;
  if (Number(media.fileLength ?? 0) > 20 * 1024 * 1024) return null;
  try {
    const buffer = (await downloadMediaMessage(m as never, "buffer", {})) as Buffer;
    const mime = media.mimetype ?? "";
    const name = media.fileName || `${msg?.imageMessage ? "photo" : msg?.videoMessage ? "video" : "file"}-${Date.now()}${EXT[mime] ?? ""}`;
    return { fileName: name, data: buffer.toString("base64"), caption: media.caption ?? "" };
  } catch {
    return null;
  }
}

async function onMessages(files: FilesLike, messages: WaMessage[]) {
  const items = [];
  for (const m of messages) {
    const jid = m.key.remoteJid ?? "";
    if (m.key.fromMe || !jid || isJidGroup(jid) || isJidBroadcast(jid) || isJidStatusBroadcast(jid)) continue;
    // Newer WhatsApp may hide the number behind a "LID"; the phone-number form comes alongside.
    const pnJid = isLidUser(jid) ? m.key.remoteJidAlt ?? "" : jid;
    const from = jidNormalizedUser(pnJid).split("@")[0] ?? "";
    const text = m.message?.conversation ?? m.message?.extendedTextMessage?.text ?? "";
    // An employee answering a task: the text, and any photo or file, go into that task and nowhere else.
    const media = from ? await mediaOf(m) : null;
    if (from && (text || media)) {
      const handledByTask = await handleEmployeeMessage(
        files,
        { from, text: text || media?.caption || "", messageId: m.key.id ?? "", files: media ? [{ fileName: media.fileName, data: media.data }] : [] },
        (to, body) => webSend(textPayload(to, body)),
      ).catch(() => false);
      if (handledByTask) continue;
    }
    if (!from || !text) continue;
    items.push({ id: m.key.id ?? "", from, type: "text", text: { body: text }, context: { id: m.message?.extendedTextMessage?.contextInfo?.stanzaId ?? "" } });
  }
  if (!items.length) return;
  const { handled } = await handleWebhook(files, { entry: [{ changes: [{ value: { messages: items } }] }] }, {
    quiet: true,
    send: webSend,
    recordFeedback: async (reportId, rating, comment) =>
      runWhatsappFeedback({ action: "record_feedback", actor: CLIENT, reportId, rating, comment: comment || undefined }, files) as Promise<{ ok: boolean }>,
    addComment: async (reportId, comment) =>
      runWhatsappFeedback({ action: "add_comment", actor: CLIENT, reportId, comment }, files) as Promise<{ ok: boolean }>,
    reportFor: async (id) => (await recall(id))?.reportId ?? null,
    optOut: async (phone) => runWhatsappFeedback({ action: "record_opt_out", actor: CLIENT, phone }, files),
  });
  if (handled.length) console.log(`[whatsapp] ${handled.join("; ")}`);
}

type PollUpdate = NonNullable<proto.IWebMessageInfo["pollUpdates"]>[number];

/** A client tapped a star option in our poll. */
async function onPollVote(files: FilesLike, pollId: string, pollUpdates: PollUpdate[]) {
  const note = await recall(pollId);
  if (!note || note.kind !== "poll" || !note.message) return;
  const votes = getAggregateVotesInPollMessage({ message: note.message as proto.IMessage, pollUpdates });
  const chosen = votes.find((v) => v.voters.length > 0);
  if (!chosen) return; // vote taken back
  const rating = starsOf(chosen.name);
  if (!rating) return;
  const report = await getRecord<ServiceReport>(files, "reports", note.reportId);
  const req = await getRecord<FeedbackRequest>(files, "whatsapp", note.reportId);
  if (!report || !req) return;
  if (report.feedback) { console.log(`[whatsapp] ${note.reportId}: vote changed to ${rating}, first rating kept (${report.feedback.rating})`); return; }
  await updateRecord<FeedbackRequest, null>(files, "whatsapp", note.reportId, (r) => {
    r.history.push({ at: nowIso(), status: r.status, note: `client wrote: ${chosen.name} (poll)` });
    return { value: r, result: null };
  });
  const r = (await runWhatsappFeedback({ action: "record_feedback", actor: CLIENT, reportId: note.reportId, rating }, files)) as { ok: boolean };
  console.log(`[whatsapp] ${note.reportId}: rating ${rating} from the poll`);
  if (!r.ok) return;
  const digits = req.phone.replace(/\D/g, "");
  await webSend({
    ...textPayload(digits, rating >= 4
      ? "شكراً لكم على تقييمكم! 🙏 إن رغبتم بإضافة ملاحظة، ردّوا على هذه الرسالة.\nThank you for your rating! To add a comment, reply to this message."
      : "شكراً لكم، نأسف لذلك وسيتواصل معكم فريقنا قريباً. يمكنكم الرد على هذه الرسالة بتوضيح المشكلة.\nThank you. We are sorry, our team will contact you soon. You can reply to this message to tell us what went wrong."),
    reportId: note.reportId,
    kind: "thanks",
  });
}
