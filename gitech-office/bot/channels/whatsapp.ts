// WhatsApp webhook: Meta delivers the clients' replies and the delivery
// updates (sent / delivered / read / failed) here.
// Callback URL to register in the Meta app:  <public address>/gitech-office/v1/channels/whatsapp/
//
// Who gets in:
//   POST  only with a valid X-Hub-Signature-256 made with WHATSAPP_APP_SECRET (checked by the SDK
//         over the raw body), so nobody can post fake ratings.
//   GET   only Meta's one-time "verify" handshake carrying WHATSAPP_VERIFY_TOKEN.
// Everything else gets 401.

import { timingSafeEqual } from "node:crypto";
import { defineChannel, GET, hmacSignatureAuth, POST, type AuthPolicy } from "@grok/agent-sdk/channels";
import * as z from "zod/v4";
import type { FilesLike } from "../lib/store.ts";
import { cloudSender, handleWebhook, whatsappConfig, WHATSAPP_CLIENT, type Sender } from "../lib/whatsapp-cloud.ts";
import { runWhatsappFeedback } from "../tools/whatsapp_feedback.ts";

const filesOf = (host: unknown) => (host as { files: FilesLike }).files;

function sameText(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Admits only Meta's GET subscription handshake with our verify token. */
const verifyHandshake: AuthPolicy = (request) => {
  if (request.method !== "GET") return null;
  const expected = process.env.WHATSAPP_VERIFY_TOKEN?.trim() ?? "";
  const q = new URL(request.url).searchParams;
  if (expected.length < 8 || q.get("hub.mode") !== "subscribe" || !sameText(q.get("hub.verify_token") ?? "", expected)) return null;
  return { authenticator: "whatsapp-verify", principalId: "meta", principalType: "service" };
};

const noSend: Sender = async () => ({ ok: false, error: "WhatsApp is not connected" });

export default defineChannel({
  auth: [hmacSignatureAuth({ header: "x-hub-signature-256", secret: "WHATSAPP_APP_SECRET", prefix: "sha256=" }), verifyHandshake],
  routes: [
    GET("/", {
      description: "Meta webhook verification",
      querySchema: z.object({ "hub.mode": z.string().optional(), "hub.verify_token": z.string().optional(), "hub.challenge": z.string().optional() }),
      handler: async (_request, { query }) => new Response(query["hub.challenge"] ?? "", { headers: { "content-type": "text/plain" } }),
    }),
    POST("/", {
      description: "Client replies and delivery updates from WhatsApp",
      bodySchema: z.looseObject({}),
      handler: async (_request, { body, host }) => {
        const files = filesOf(host);
        const cfg = whatsappConfig();
        const { handled } = await handleWebhook(files, body, {
          send: cfg ? cloudSender(cfg) : noSend,
          recordFeedback: async (reportId, rating, comment) =>
            runWhatsappFeedback({ action: "record_feedback", actor: WHATSAPP_CLIENT, reportId, rating, comment: comment || undefined }, files) as Promise<{ ok: boolean }>,
          addComment: async (reportId, comment) =>
            runWhatsappFeedback({ action: "add_comment", actor: WHATSAPP_CLIENT, reportId, comment }, files) as Promise<{ ok: boolean }>,
          optOut: async (phone) => runWhatsappFeedback({ action: "record_opt_out", actor: WHATSAPP_CLIENT, phone }, files),
        });
        if (handled.length) console.log(`[whatsapp] ${handled.join("; ")}`);
        // Always 200 quickly: Meta retries anything else.
        return new Response(JSON.stringify({ ok: true }), { headers: { "content-type": "application/json" } });
      },
    }),
  ],
});
