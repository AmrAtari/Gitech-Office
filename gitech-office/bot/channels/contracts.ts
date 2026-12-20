// Contracts department: maintenance contracts, visit counting and renewal
// notifications. Its own sign-in (role "contracts"; Admin and Manager too).
// Local: http://localhost:3000/gitech-office/v1/channels/contracts/
// Like the office dashboard, access is limited to this computer (the SDK's
// default localDevStrict policy), and every data route needs a session token.

import { staffAccess } from "../lib/demo.ts";
import { defineChannel, GET, POST } from "@grok/agent-sdk/channels";
import * as z from "zod/v4";
import { createSession, ensureAdmin, logout, sessionUser, verifyLogin } from "../lib/auth.ts";
import { contractInputSchema, contractsOverview, createDraft, discardDraft, renewContract, saveContract, saveSchedule } from "../lib/contracts.ts";
import { contractsListDoc, EXPORT_FORMATS, exportResponse, orderDoc, reportsDoc } from "../lib/exports.ts";
import { documentInputSchema, getContractDocument, saveContractDocument } from "../lib/contract-document.ts";
import { CONTRACT_DOCUMENT_PAGE_HTML } from "../lib/contract-document-page.ts";
import { listProjects } from "../lib/projects.ts";
import { runServiceReport } from "../tools/service_report.ts";
import { CONTRACTS_PAGE_HTML } from "../lib/contracts-page.ts";
import { CONTRACTS_ROLES, type Actor, type User } from "../lib/model.ts";
import type { FilesLike } from "../lib/store.ts";

const noStore = { "cache-control": "no-store" };
const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json; charset=utf-8", ...noStore } });

const filesOf = (host: unknown) => (host as { files: FilesLike }).files;
type Req = { headers: { get(n: string): string | null } };
const bearer = (request: Req) => (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");

async function contractsUser(host: unknown, request: Req) {
  const user = await sessionUser(filesOf(host), bearer(request));
  return user && CONTRACTS_ROLES.includes(user.role) ? user : null;
}
const actorOf = (user: User): Actor => ({ name: user.name, role: user.role });
const signInFirst = () => json({ ok: false, error: "Sign in first" }, 401);
const answer = (result: { ok: boolean }) => json(result, result.ok ? 200 : 400);

export default defineChannel({
  auth: staffAccess(),
  routes: [
    GET("/", {
      description: "Contracts department page",
      querySchema: z.object({}),
      handler: async () =>
        new Response(CONTRACTS_PAGE_HTML, {
          headers: {
            "content-type": "text/html; charset=utf-8",
            "content-security-policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' data:",
            ...noStore,
          },
        }),
    }),
    GET("/document", {
      description: "The printable agreement of one contract (the contract ID is in the #fragment)",
      querySchema: z.object({}),
      handler: async () =>
        new Response(CONTRACT_DOCUMENT_PAGE_HTML, {
          headers: {
            "content-type": "text/html; charset=utf-8",
            "content-security-policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' data:",
            ...noStore,
          },
        }),
    }),
    GET("/api/contracts/:id/document", {
      description: "The printable agreement of one contract",
      querySchema: z.object({}),
      handler: async (request, { params, host }) => {
        const user = await contractsUser(host, request);
        if (!user) return signInFirst();
        if (!/^C-\d{8}-\d+$/.test(params.id)) return json({ ok: false, error: "Contract not found" }, 404);
        return answer(await getContractDocument(filesOf(host), params.id));
      },
    }),
    POST("/api/contracts/:id/document", {
      description: "Save the Arabic names, date and parts lists of a contract's printable agreement",
      bodySchema: z.object({ data: documentInputSchema }),
      handler: async (request, { params, body, host }) => {
        const user = await contractsUser(host, request);
        if (!user) return signInFirst();
        if (!/^C-\d{8}-\d+$/.test(params.id)) return json({ ok: false, error: "Contract not found" }, 404);
        return answer(await saveContractDocument(filesOf(host), params.id, body.data, actorOf(user)));
      },
    }),
    POST("/api/login", {
      description: "Sign in to the contracts department",
      bodySchema: z.object({ username: z.string(), password: z.string() }),
      handler: async (_request, { body, host }) => {
        const files = filesOf(host);
        await ensureAdmin(files);
        const user = await verifyLogin(files, body.username, body.password);
        if (!user) return json({ ok: false, error: "Wrong username or password." }, 401);
        if (!CONTRACTS_ROLES.includes(user.role)) return json({ ok: false, error: "This sign-in is for the contracts department." }, 403);
        const session = await createSession(files, user.username);
        return json({ ok: true, token: session.token, name: user.name, role: user.role });
      },
    }),
    POST("/api/logout", {
      description: "End the current session",
      bodySchema: z.object({}),
      handler: async (request, { host }) => {
        await logout(filesOf(host), bearer(request));
        return json({ ok: true });
      },
    }),
    GET("/api/overview", {
      description: "Contracts, maintenance reports with their visit numbers, and renewal notifications",
      querySchema: z.object({}),
      handler: async (request, { host }) => {
        const user = await contractsUser(host, request);
        if (!user) return signInFirst();
        return json({ ok: true, me: { name: user.name, role: user.role }, ...(await contractsOverview(filesOf(host))) });
      },
    }),
    GET("/api/projects", {
      description: "Projects with their order numbers and lifts, to fill a contract from (no documents)",
      querySchema: z.object({}),
      handler: async (request, { host }) => {
        const user = await contractsUser(host, request);
        if (!user) return signInFirst();
        return json({ ok: true, projects: await listProjects(filesOf(host), false) });
      },
    }),
    GET("/api/feedback", {
      description: "Client ratings and comments on maintenance visits, read-only for the tender department",
      querySchema: z.object({}),
      handler: async (request, { host }) => {
        const user = await contractsUser(host, request);
        if (!user) return signInFirst();
        const result = await runServiceReport({ action: "list", actor: { name: "Contracts page", role: "system" }, filters: {} } as never, filesOf(host));
        if (!result.ok) return json(result, 400);
        const rows = (result.reports as Record<string, unknown>[]).filter((r) => r.feedback);
        const feedback = rows.map((r) => ({ reportId: r.reportId, clientName: r.clientName, buildingName: r.buildingName, technicianName: r.technicianName, feedback: r.feedback }));
        return json({ ok: true, feedback });
      },
    }),
    POST("/api/export", {
      description: "Service reports, the contracts list or one order number as PDF, Word or Excel",
      bodySchema: z.object({
        format: z.enum(EXPORT_FORMATS),
        kind: z.enum(["reports", "contracts", "order"]),
        ids: z.array(z.string()).default([]),
        contractId: z.string().default(""),
        orderNumber: z.string().default(""),
      }),
      handler: async (request, { body, host }) => {
        const user = await contractsUser(host, request);
        if (!user) return signInFirst();
        const files = filesOf(host);
        const doc = body.kind === "reports" ? await reportsDoc(files, body.ids) : body.kind === "contracts" ? await contractsListDoc(files, body.ids) : await orderDoc(files, body.contractId, body.orderNumber);
        return exportResponse(doc, body.format);
      },
    }),
    POST("/api/report-preview", {
      description: "One service report, laid out for preview",
      bodySchema: z.object({ id: z.string() }),
      handler: async (request, { body, host }) => {
        const user = await contractsUser(host, request);
        if (!user) return signInFirst();
        const doc = await reportsDoc(filesOf(host), [body.id]);
        return doc ? json({ ok: true, parts: doc.parts }) : json({ ok: false, error: "Report not found" }, 404);
      },
    }),
    POST("/api/contracts/:id/schedule", {
      description: "Save the planned maintenance visits of one order number",
      bodySchema: z.object({ orderNumber: z.string(), visits: z.array(z.unknown()) }),
      handler: async (request, { params, body, host }) => {
        const user = await contractsUser(host, request);
        if (!user) return signInFirst();
        if (!/^C-\d{8}-\d+$/.test(params.id)) return json({ ok: false, error: "Contract not found" }, 404);
        return answer(await saveSchedule(filesOf(host), params.id, body.orderNumber, body.visits, actorOf(user)));
      },
    }),
    POST("/api/contracts", {
      description: "Start a new contract (saved as a draft)",
      bodySchema: z.object({ data: contractInputSchema }),
      handler: async (request, { body, host }) => {
        const user = await contractsUser(host, request);
        if (!user) return signInFirst();
        return json({ ok: true, contract: await createDraft(filesOf(host), body.data, actorOf(user)) });
      },
    }),
    POST("/api/contracts/:id", {
      description: "Save a contract (autosave for drafts); activate completes it",
      bodySchema: z.object({ data: contractInputSchema, activate: z.boolean().default(false) }),
      handler: async (request, { params, body, host }) => {
        const user = await contractsUser(host, request);
        if (!user) return signInFirst();
        if (!/^C-\d{8}-\d+$/.test(params.id)) return json({ ok: false, error: "Contract not found" }, 404);
        return answer(await saveContract(filesOf(host), params.id, body.data, actorOf(user), body.activate));
      },
    }),
    POST("/api/contracts/:id/discard", {
      description: "Discard a draft contract",
      bodySchema: z.object({}),
      handler: async (request, { params, host }) => {
        const user = await contractsUser(host, request);
        if (!user) return signInFirst();
        if (!/^C-\d{8}-\d+$/.test(params.id)) return json({ ok: false, error: "Contract not found" }, 404);
        return answer(await discardDraft(filesOf(host), params.id, actorOf(user)));
      },
    }),
    POST("/api/contracts/:id/renew", {
      description: "Start the renewal of a contract (a new draft with the same details)",
      bodySchema: z.object({}),
      handler: async (request, { params, host }) => {
        const user = await contractsUser(host, request);
        if (!user) return signInFirst();
        if (!/^C-\d{8}-\d+$/.test(params.id)) return json({ ok: false, error: "Contract not found" }, 404);
        return answer(await renewContract(filesOf(host), params.id, actorOf(user)));
      },
    }),
  ],
});
