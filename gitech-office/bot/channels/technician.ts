// How technicians send their site-visit reports to the office.
// A phone-friendly page reachable from other devices (office Wi-Fi, or the
// internet through a tunnel). Technicians sign in with their account; the
// report is attributed to the signed-in technician, not a shared link.

import { ensureWeb } from "../lib/whatsapp-web.ts";
import { whatsappLink, markSentByHand } from "../lib/client-feedback.ts";
import { getRecord } from "../lib/store.ts";
import type { FeedbackRequest } from "../lib/model.ts";
import { allowAll, defineChannel, GET, POST } from "@grok/agent-sdk/channels";
import * as z from "zod/v4";
import { createSession, ensureAdmin, sessionUser, verifyLogin } from "../lib/auth.ts";
import { activeOrderNumbers } from "../lib/contracts.ts";
import { RULES_CHECKER } from "../lib/office-actions.ts";
import type { FilesLike } from "../lib/store.ts";
import { TECHNICIAN_HTML } from "../lib/technician-page.ts";
import { sendQueued } from "../lib/whatsapp-cloud.ts";
import { runEquipmentRegistry } from "../tools/equipment_registry.ts";
import { inputSchema as reportInput, runServiceReport } from "../tools/service_report.ts";

const noStore = { "cache-control": "no-store" };
const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json; charset=utf-8", ...noStore } });
const filesOf = (host: unknown) => (host as { files: FilesLike }).files;
const bearer = (request: { headers: { get(n: string): string | null } }) =>
  (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");

/** The signed-in technician behind the request, or null. */
async function technicianUser(host: unknown, request: { headers: { get(n: string): string | null } }) {
  const user = await sessionUser(filesOf(host), bearer(request));
  // Admin and Manager can open the form with their office session; signing in here stays technician-only.
  return user && (user.role === "technician" || user.role === "admin" || user.role === "manager") ? user : null;
}

const submitSchema = z.object({
  fields: z.record(z.string(), z.string()),
  manualFields: z.array(z.string()).optional(),
  seriousIssue: z.object({ summary: z.string().trim().min(3), safetyCritical: z.boolean() }).optional(),
});

export default defineChannel({
  auth: [allowAll()],
  routes: [
    GET("/", {
      description: "Technician report page (sign in first)",
      querySchema: z.object({}),
      handler: async () =>
        new Response(TECHNICIAN_HTML, {
          headers: {
            "content-type": "text/html; charset=utf-8",
            "content-security-policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' data:",
            "referrer-policy": "no-referrer",
            ...noStore,
          },
        }),
    }),
    POST("/api/login", {
      description: "Sign in as a technician",
      bodySchema: z.object({ username: z.string(), password: z.string() }),
      handler: async (_request, { body, host }) => {
        const files = filesOf(host);
        await ensureAdmin(files);
        const user = await verifyLogin(files, body.username, body.password);
        if (!user) return json({ ok: false, error: "Wrong username or password." }, 401);
        if (user.role !== "technician") return json({ ok: false, error: "This sign-in is for technicians. Office staff use the office dashboard." }, 403);
        const session = await createSession(files, user.username);
        return json({ ok: true, token: session.token, name: user.name, role: user.role });
      },
    }),
    POST("/api/logout", {
      description: "End the technician session",
      bodySchema: z.object({}),
      handler: async (request, { host }) => {
        const user = await technicianUser(host, request);
        if (user) {
          const { logout } = await import("../lib/auth.ts");
          await logout(filesOf(host), bearer(request));
        }
        return json({ ok: true });
      },
    }),
    GET("/api/equipment", {
      description: "Equipment list for the report form",
      querySchema: z.object({}),
      handler: async (request, { host }) => {
        const user = await technicianUser(host, request);
        if (!user) return json({ ok: false, error: "Sign in first" }, 401);
        return json(await runEquipmentRegistry({ action: "list", actor: { name: "Technician page", role: "system" } }, filesOf(host)));
      },
    }),
    GET("/api/order-numbers", {
      description: "Order numbers on active maintenance contracts, suggested on the report form",
      querySchema: z.object({}),
      handler: async (request, { host }) => {
        const user = await technicianUser(host, request);
        if (!user) return json({ ok: false, error: "Sign in first" }, 401);
        return json({ ok: true, orders: await activeOrderNumbers(filesOf(host)) });
      },
    }),
    POST("/api/submit", {
      description: "A technician sends a site-visit report",
      bodySchema: submitSchema,
      handler: async (request, { body, host }) => {
        const user = await technicianUser(host, request);
        if (!user) return json({ ok: false, error: "Sign in first" }, 401);
        const files = filesOf(host);
        const actor = { name: user.name, role: "technician" as const };
        const parsed = reportInput.safeParse({ action: "submit", actor, fields: { ...body.fields, technicianName: user.name }, manualFields: body.manualFields, seriousIssue: body.seriousIssue });
        if (!parsed.success) return json({ ok: false, error: parsed.error.issues[0]?.message ?? "invalid report" }, 400);
        const result = await runServiceReport(parsed.data, files);
        if (!result.ok) return json(result, 400);
        // The rule-based check runs straight away so the office sees any findings.
        const check = await runServiceReport({ action: "check", actor: RULES_CHECKER, reportId: result.reportId } as never, files);
        await ensureWeb(files);
        await sendQueued(files);
        const pending = await getRecord<FeedbackRequest>(files, "whatsapp", result.reportId as string);
        const manual = pending?.status === "queued" ? await whatsappLink(files, result.reportId as string) : null;
        return json({
          ok: true,
          reportId: result.reportId,
          safetyAlert: Boolean(result.safetyIssue),
          clientFeedbackRequested: Boolean((result.feedbackRequest as { requestId?: string } | null)?.requestId),
          officeWillContact: check.passed === false,
          clientMessaged: pending?.status === "sent",
          whatsappLink: manual?.url ?? null,
        });
      },
    }),
    POST("/api/whatsapp-sent", {
      description: "The technician sent the client the feedback request from their own WhatsApp",
      bodySchema: z.object({ reportId: z.string() }),
      handler: async (request, { body, host }) => {
        const user = await technicianUser(host, request);
        if (!user) return json({ ok: false, error: "Sign in first" }, 401);
        return json({ ok: await markSentByHand(filesOf(host), body.reportId, `technician ${user.name}`) });
      },
    }),
  ],
});
