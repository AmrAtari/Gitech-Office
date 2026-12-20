// Office dashboard for GITECH staff: sign-in, the daily operational dashboard,
// the searchable reports register, and (for Admin) account management.
// Local: http://localhost:3000/gitech-office/v1/channels/office/
// Every /api/* route is protected by a sign-in session token; the actor is
// resolved from the session, never from the request body.
// Access is limited to this computer (the SDK's default localDevStrict policy).

import { isDemo, staffAccess } from "../lib/demo.ts";
import { ensureWeb, unlinkWeb, webStatus } from "../lib/whatsapp-web.ts";
import { markSentByHand, whatsappLink } from "../lib/client-feedback.ts";
import { whatsappConfig } from "../lib/whatsapp-cloud.ts";
import { createSession, createUser, ensureAdmin, listUsers, logout, sessionUser, setDisabled, setEmail, setPassword, setPhone, verifyLogin } from "../lib/auth.ts";
import { OFFICE_ROLES, REPORT_STATUSES, type Actor, type ServiceReport } from "../lib/model.ts";
import { EXPORT_FORMATS, exportResponse, reportsDoc } from "../lib/exports.ts";
import { readFile, stat } from "node:fs/promises";
import { networkInterfaces } from "node:os";
import { join } from "node:path";
import { defineChannel, GET, POST } from "@grok/agent-sdk/channels";
import * as z from "zod/v4";
import { DASHBOARD_HTML } from "../lib/dashboard-page.ts";
import { LOGIN_HTML } from "../lib/login-page.ts";
import { runOfficeAction } from "../lib/office-actions.ts";
import { runEquipmentRegistry } from "../tools/equipment_registry.ts";
import type { FilesLike } from "../lib/store.ts";
import { runDailyDashboard } from "../tools/daily_dashboard.ts";
import { runServiceReport } from "../tools/service_report.ts";

const noStore = { "cache-control": "no-store" };
const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json; charset=utf-8", ...noStore } });

const filesOf = (host: unknown) => (host as { files: FilesLike }).files;
const bearer = (request: { headers: { get(n: string): string | null } }) =>
  (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");

/** The signed-in office user behind the request, or null. */
async function officeUser(host: unknown, request: { headers: { get(n: string): string | null } }) {
  const user = await sessionUser(filesOf(host), bearer(request));
  return user && OFFICE_ROLES.includes(user.role) ? user : null;
}
const actorOf = (user: { name: string; role: Actor["role"] }): Actor => ({ name: user.name, role: user.role });

const page = (html: string) =>
  new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "content-security-policy":
        "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' data:",
      ...noStore,
    },
  });

const ROLE_ENUM = ["technician", "maintenance", "operations_manager", "contracts", "projects", "admin", "manager"] as const;

export default defineChannel({
  auth: staffAccess(),
  routes: [
    GET("/", {
      description: "GITECH office dashboard page",
      querySchema: z.object({}),
      handler: async () => page(DASHBOARD_HTML),
    }),
    GET("/login", {
      description: "Sign-in page",
      querySchema: z.object({}),
      handler: async () => page(LOGIN_HTML),
    }),
    POST("/api/login", {
      description: "Sign in with username and password",
      bodySchema: z.object({ username: z.string(), password: z.string() }),
      handler: async (_request, { body, host }) => {
        const files = filesOf(host);
        await ensureAdmin(files);
        const user = await verifyLogin(files, body.username, body.password);
        if (!user) return json({ ok: false, error: "Wrong username or password." }, 401);
        // One sign-in for everyone: the page sends each role to its own page, and every page checks the role again.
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
    GET("/api/whoami", {
      description: "Role behind the session, whichever page it belongs to (used by the sign-in page)",
      querySchema: z.object({}),
      handler: async (request, { host }) => {
        const user = await sessionUser(filesOf(host), bearer(request));
        if (!user) return json({ ok: false, error: "Not signed in" }, 401);
        return json({ ok: true, role: user.role });
      },
    }),
    GET("/api/me", {
      description: "Current signed-in user",
      querySchema: z.object({}),
      handler: async (request, { host }) => {
        const user = await officeUser(host, request);
        if (!user) return json({ ok: false, error: "Not signed in" }, 401);
        return json({ ok: true, username: user.username, name: user.name, role: user.role });
      },
    }),
    POST("/api/change-password", {
      description: "Change the signed-in user's password",
      bodySchema: z.object({ password: z.string() }),
      handler: async (request, { body, host }) => {
        const user = await officeUser(host, request);
        if (!user) return json({ ok: false, error: "Not signed in" }, 401);
        const ok = await setPassword(filesOf(host), user.username, body.password);
        return json(ok ? { ok: true } : { ok: false, error: "Password must be at least 4 characters" }, ok ? 200 : 400);
      },
    }),

    // ---- Admin: accounts --------------------------------------------------
    GET("/api/users", {
      description: "List accounts (Admin)",
      querySchema: z.object({}),
      handler: async (request, { host }) => {
        const user = await officeUser(host, request);
        if (!user || user.role !== "admin") return json({ ok: false, error: "Admin only" }, 403);
        const users = (await listUsers(filesOf(host))).map((u) => ({ username: u.username, name: u.name, email: u.email ?? "", phone: u.phone ?? "", role: u.role, disabled: u.disabled, createdAt: u.createdAt, createdBy: u.createdBy }));
        return json({ ok: true, users });
      },
    }),
    POST("/api/users", {
      description: "Create an account (Admin)",
      bodySchema: z.object({ username: z.string(), name: z.string(), email: z.string().optional(), role: z.enum(ROLE_ENUM), password: z.string() }),
      handler: async (request, { body, host }) => {
        const admin = await officeUser(host, request);
        if (!admin || admin.role !== "admin") return json({ ok: false, error: "Admin only" }, 403);
        const r = await createUser(filesOf(host), { username: body.username, name: body.name, email: body.email, role: body.role, password: body.password, createdBy: admin.username });
        if (!r.ok) return json({ ok: false, error: r.error }, 400);
        return json({ ok: true, user: { username: r.user!.username, name: r.user!.name, role: r.user!.role } });
      },
    }),
    POST("/api/users/:username/password", {
      description: "Reset an account's password (Admin)",
      bodySchema: z.object({ password: z.string() }),
      handler: async (request, { params, body, host }) => {
        const admin = await officeUser(host, request);
        if (!admin || admin.role !== "admin") return json({ ok: false, error: "Admin only" }, 403);
        const ok = await setPassword(filesOf(host), params.username, body.password);
        return json(ok ? { ok: true } : { ok: false, error: "Password must be at least 4 characters" }, ok ? 200 : 400);
      },
    }),
    POST("/api/users/:username/email", {
      description: "Set or clear an account's email (Admin)",
      bodySchema: z.object({ email: z.string() }),
      handler: async (request, { params, body, host }) => {
        const admin = await officeUser(host, request);
        if (!admin || admin.role !== "admin") return json({ ok: false, error: "Admin only" }, 403);
        const ok = await setEmail(filesOf(host), params.username, body.email);
        return json(ok ? { ok: true } : { ok: false, error: "Account not found, or the email address is not valid" }, ok ? 200 : 400);
      },
    }),
    POST("/api/users/:username/phone", {
      description: "Set or clear an account's WhatsApp number (Admin)",
      bodySchema: z.object({ phone: z.string() }),
      handler: async (request, { params, body, host }) => {
        const admin = await officeUser(host, request);
        if (!admin || admin.role !== "admin") return json({ ok: false, error: "Admin only" }, 403);
        const ok = await setPhone(filesOf(host), params.username, body.phone);
        return json(ok ? { ok: true } : { ok: false, error: "Account not found, or the number is not valid (use the country code, e.g. 9715XXXXXXXX)" }, ok ? 200 : 400);
      },
    }),
    POST("/api/users/:username/toggle", {
      description: "Enable or disable an account (Admin)",
      bodySchema: z.object({}),
      handler: async (request, { params, host }) => {
        const admin = await officeUser(host, request);
        if (!admin || admin.role !== "admin") return json({ ok: false, error: "Admin only" }, 403);
        const u = (await listUsers(filesOf(host))).find((x) => x.username === params.username.toLowerCase());
        if (!u) return json({ ok: false, error: "Account not found" }, 404);
        if (u.username === admin.username) return json({ ok: false, error: "You cannot disable your own account" }, 400);
        await setDisabled(filesOf(host), u.username, !u.disabled);
        return json({ ok: true, disabled: !u.disabled });
      },
    }),

    // ---- Data (all require a signed-in office user) -----------------------
    GET("/api/technician-link", {
      description: "The technician page link (signed in)",
      querySchema: z.object({}),
      handler: async (request, { host }) => {
        const user = await officeUser(host, request);
        if (!user) return json({ ok: false, error: "Sign in first" }, 401);
        const port = new URL(request.url).port || "80";
        const path = "/gitech-office/v1/technician/";
        const links = [];
        for (const list of Object.values(networkInterfaces())) {
          for (const a of list ?? []) {
            if (a.family === "IPv4" && !a.internal) links.push({ url: `http://${a.address}:${port}${path}`, note: "For phones on the same Wi-Fi / network as this computer." });
          }
        }
        let publicUrl = isDemo() ? "" : process.env.GITECH_PUBLIC_URL?.trim() ?? "";
        if (!publicUrl) {
          try {
            const file = join(process.cwd(), process.env.GITECH_URL_FILE || ".agent-public-url");
            const startedAt = Date.now() - process.uptime() * 1000;
            if ((await stat(file)).mtimeMs >= startedAt - 5000) publicUrl = (await readFile(file, "utf8")).trim();
          } catch { /* no tunnel running */ }
        }
        if (publicUrl) {
          links.unshift({ url: publicUrl.replace(/\/$/, "") + path, note: "Works from anywhere, mobile data too. Technicians sign in with their account." + (process.env.GITECH_PUBLIC_URL ? "" : " It changes when the office restarts.") });
        }
        links.push({ url: `http://localhost:${port}${path}`, note: "This computer only (for testing)." });
        return json({ ok: true, links, whatsapp: { connected: whatsappConfig() !== null || (await webStatus()).state === "connected" } });
      },
    }),
    GET("/api/equipment", {
      description: "Equipment register",
      querySchema: z.object({}),
      handler: async (request, { host }) => {
        const user = await officeUser(host, request);
        if (!user) return json({ ok: false, error: "Sign in first" }, 401);
        return json(await runEquipmentRegistry({ action: "list", actor: actorOf(user) }, filesOf(host)));
      },
    }),
    GET("/api/trash", {
      description: "Archived reports (Admin / Manager)",
      querySchema: z.object({}),
      handler: async (request, { host }) => {
        const user = await officeUser(host, request);
        if (!user) return json({ ok: false, error: "Sign in first" }, 401);
        return json(await runServiceReport({ action: "trash", actor: actorOf(user) }, filesOf(host)));
      },
    }),
    GET("/api/equipment-trash", {
      description: "Archived equipment (Admin / Manager)",
      querySchema: z.object({}),
      handler: async (request, { host }) => {
        const user = await officeUser(host, request);
        if (!user) return json({ ok: false, error: "Sign in first" }, 401);
        return json(await runEquipmentRegistry({ action: "trash", actor: actorOf(user) }, filesOf(host)));
      },
    }),
    POST("/api/action", {
      description: "An action taken by a signed-in office user",
      bodySchema: z.object({ op: z.string(), input: z.record(z.string(), z.unknown()).default({}) }),
      handler: async (request, { body, host }) => {
        const user = await officeUser(host, request);
        if (!user) return json({ ok: false, error: "Sign in first" }, 401);
        const result = await runOfficeAction(body.op, body.input, actorOf(user), filesOf(host));
        return json(result, result.ok ? 200 : 400);
      },
    }),
    GET("/api/dashboard", {
      description: "Daily operational dashboard data",
      querySchema: z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }),
      handler: async (request, { query, host }) => {
        const user = await officeUser(host, request);
        if (!user) return json({ ok: false, error: "Sign in first" }, 401);
        return json(await runDailyDashboard({ actor: actorOf(user), date: query.date }, filesOf(host)));
      },
    }),
    GET("/api/reports", {
      description: "Searchable reports register",
      querySchema: z.object({
        q: z.string().optional(),
        client: z.string().optional(),
        building: z.string().optional(),
        city: z.string().optional(),
        area: z.string().optional(),
        equipmentId: z.string().optional(),
        technician: z.string().optional(),
        purposeOfVisit: z.string().optional(),
        contractType: z.string().optional(),
        status: z.enum(REPORT_STATUSES).optional(),
        dateFrom: z.string().optional(),
        dateTo: z.string().optional(),
      }),
      handler: async (request, { query, host }) => {
        const user = await officeUser(host, request);
        if (!user) return json({ ok: false, error: "Sign in first" }, 401);
        const { q, ...filters } = query;
        const clean = Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== undefined && v !== ""));
        const result = await runServiceReport({ action: "list", actor: actorOf(user), filters: clean } as never, filesOf(host));
        const needle = q?.trim().toLowerCase();
        if (needle && Array.isArray(result.reports)) {
          const rows = (result.reports as Record<string, unknown>[]).filter((r) =>
            ["reportId", "clientName", "buildingName", "city", "area", "equipmentId", "technicianName"].some((k) =>
              String(r[k] ?? "").toLowerCase().includes(needle),
            ),
          );
          return json({ ...result, count: rows.length, reports: rows });
        }
        return json(result);
      },
    }),
    GET("/api/reports/:id", {
      description: "One report with validation, feedback and full history",
      querySchema: z.object({}),
      handler: async (request, { params, host }) => {
        const user = await officeUser(host, request);
        if (!user) return json({ ok: false, error: "Sign in first" }, 401);
        const files = filesOf(host);
        const result = await runServiceReport({ action: "get", actor: actorOf(user), reportId: params.id } as never, files);
        const link = result.ok ? await whatsappLink(files, params.id) : null;
        return json(
          { ...result, whatsappConnected: whatsappConfig() !== null || (await webStatus()).state === "connected", whatsappLink: link?.url ?? null },
          result.ok ? 200 : 404,
        );
      },
    }),
    POST("/api/export", {
      description: "Service reports as PDF, Word or Excel",
      bodySchema: z.object({ format: z.enum(EXPORT_FORMATS), ids: z.array(z.string()).min(1) }),
      handler: async (request, { body, host }) => {
        const user = await officeUser(host, request);
        if (!user) return json({ ok: false, error: "Sign in first" }, 401);
        return exportResponse(await reportsDoc(filesOf(host), body.ids), body.format);
      },
    }),
    POST("/api/whatsapp-sent", {
      description: "Maintenance staff sent the feedback request themselves from WhatsApp",
      bodySchema: z.object({ reportId: z.string() }),
      handler: async (request, { body, host }) => {
        const user = await officeUser(host, request);
        if (!user) return json({ ok: false, error: "Sign in first" }, 401);
        return json({ ok: await markSentByHand(filesOf(host), body.reportId, user.name) });
      },
    }),
    GET("/api/wa-web", {
      description: "Office WhatsApp number: link status and QR code",
      querySchema: z.object({}),
      handler: async (request, { host }) => {
        const user = await officeUser(host, request);
        if (!user) return json({ ok: false, error: "Sign in first" }, 401);
        await ensureWeb(filesOf(host));
        return json({ ok: true, ...(await webStatus()), cloud: whatsappConfig() !== null });
      },
    }),
    POST("/api/wa-web/link", {
      description: "Start linking the office WhatsApp number",
      bodySchema: z.object({}),
      handler: async (request, { host }) => {
        const user = await officeUser(host, request);
        if (!user) return json({ ok: false, error: "Sign in first" }, 401);
        await ensureWeb(filesOf(host), { link: true });
        await new Promise((r) => setTimeout(r, 2500));
        return json({ ok: true, ...(await webStatus()) });
      },
    }),
    POST("/api/wa-web/unlink", {
      description: "Unlink the office WhatsApp number",
      bodySchema: z.object({}),
      handler: async (request, { host }) => {
        const user = await officeUser(host, request);
        if (!user) return json({ ok: false, error: "Sign in first" }, 401);
        await unlinkWeb();
        return json({ ok: true, ...(await webStatus()) });
      },
    }),
  ],
});
