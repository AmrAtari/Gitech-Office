// The client's rating page, reached from the link in the WhatsApp message.
// Open to everyone (clients have no account); each link carries a random
// 128-bit token for one report, and works only until the client has answered.

import { allowAll, defineChannel, GET, POST } from "@grok/agent-sdk/channels";
import * as z from "zod/v4";
import { findByToken, ratingPageInfo } from "../lib/client-feedback.ts";
import type { Actor } from "../lib/model.ts";
import { RATING_HTML } from "../lib/rating-page.ts";
import type { FilesLike } from "../lib/store.ts";
import { runWhatsappFeedback } from "../tools/whatsapp_feedback.ts";

const CLIENT: Actor = { name: "Client (rating link)", role: "system" };
const noStore = { "cache-control": "no-store" };
const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json; charset=utf-8", ...noStore } });
const filesOf = (host: unknown) => (host as { files: FilesLike }).files;
const invalid = () => json({ ok: false, error: "This link is not valid. · هذا الرابط غير صالح." }, 404);

export default defineChannel({
  auth: [allowAll()],
  routes: [
    GET("/", {
      description: "Client rating page",
      querySchema: z.object({ t: z.string().optional() }),
      handler: async () =>
        new Response(RATING_HTML, {
          headers: {
            "content-type": "text/html; charset=utf-8",
            "content-security-policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'",
            "referrer-policy": "no-referrer",
            ...noStore,
          },
        }),
    }),
    GET("/api/info", {
      description: "What the rating page shows",
      querySchema: z.object({ t: z.string().default("") }),
      handler: async (_request, { query, host }) => {
        const files = filesOf(host);
        const req = await findByToken(files, query.t);
        if (!req) return invalid();
        return json({ ok: true, ...(await ratingPageInfo(files, req)) });
      },
    }),
    POST("/api/rate", {
      description: "The client sends the rating",
      bodySchema: z.object({ t: z.string(), rating: z.number().int().min(1).max(5), comment: z.string().max(1000).optional() }),
      handler: async (_request, { body, host }) => {
        const files = filesOf(host);
        const req = await findByToken(files, body.t);
        if (!req) return invalid();
        const r = await runWhatsappFeedback(
          { action: "record_feedback", actor: CLIENT, reportId: req.reportId, rating: body.rating, comment: body.comment?.trim() || undefined },
          files,
        );
        if (!r.ok) return json({ ok: false, error: "We already have your rating. Thank you! · تم استلام تقييمكم، شكراً لكم." }, 409);
        return json({ ok: true });
      },
    }),
  ],
});
