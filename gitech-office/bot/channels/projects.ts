// Projects: order numbers and their lifts, with the project documents.
// Admin and Manager create, edit and see the documents; the maintenance team and
// the contracts department see the projects and lifts only. Every check is made
// here — the page only hides what the role cannot use.
// Local: http://localhost:3000/gitech-office/v1/projects/

import { staffAccess } from "../lib/demo.ts";
import { defineChannel, GET, POST } from "@grok/agent-sdk/channels";
import * as z from "zod/v4";
import { sessionUser } from "../lib/auth.ts";
import { addDocument, createProject, listProjects, projectInputSchema, readDocument, removeDocument, updateProject } from "../lib/projects.ts";
import { PROJECTS_PAGE_HTML } from "../lib/projects-page.ts";
import { PROJECT_EDITOR_ROLES, PROJECT_READER_ROLES, type Actor, type Project, type Role, type User } from "../lib/model.ts";
import type { FilesLike } from "../lib/store.ts";

const noStore = { "cache-control": "no-store" };
const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json; charset=utf-8", ...noStore } });

const filesOf = (host: unknown) => (host as { files: FilesLike }).files;
type Req = { headers: { get(n: string): string | null } };
const bearer = (request: Req) => (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");

/** The signed-in user, or the response that refuses them. */
async function allowed(host: unknown, request: Req, roles: readonly Role[]): Promise<User | Response> {
  const user = await sessionUser(filesOf(host), bearer(request));
  if (!user) return json({ ok: false, error: "Sign in first" }, 401);
  if (!roles.includes(user.role)) return json({ ok: false, error: roles === PROJECT_EDITOR_ROLES ? "Your account can see projects but not change them or open their documents." : "Your account cannot see projects." }, 403);
  return user;
}
const actorOf = (user: User): Actor => ({ name: user.name, role: user.role });
const answer = (result: { ok: true; project: Project } | { ok: false; error: string }) =>
  json(result.ok ? { ok: true, projectId: result.project.projectId } : result, result.ok ? 200 : 400);

export default defineChannel({
  auth: staffAccess(),
  routes: [
    GET("/", {
      description: "Projects page",
      querySchema: z.object({}),
      handler: async () =>
        new Response(PROJECTS_PAGE_HTML, {
          headers: {
            "content-type": "text/html; charset=utf-8",
            "content-security-policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' data: blob:; frame-src blob:",
            ...noStore,
          },
        }),
    }),
    GET("/api/projects", {
      description: "Projects with their order numbers and lifts; documents for Admin and Manager",
      querySchema: z.object({}),
      handler: async (request, { host }) => {
        const user = await allowed(host, request, PROJECT_READER_ROLES);
        if (user instanceof Response) return user;
        const canEdit = PROJECT_EDITOR_ROLES.includes(user.role);
        return json({ ok: true, me: { name: user.name, role: user.role, canEdit }, projects: await listProjects(filesOf(host), canEdit) });
      },
    }),
    POST("/api/projects", {
      description: "Create a project (Admin, Manager)",
      bodySchema: z.object({ data: projectInputSchema }),
      handler: async (request, { body, host }) => {
        const user = await allowed(host, request, PROJECT_EDITOR_ROLES);
        if (user instanceof Response) return user;
        return answer(await createProject(filesOf(host), body.data, actorOf(user)));
      },
    }),
    POST("/api/projects/:id", {
      description: "Edit a project (Admin, Manager)",
      bodySchema: z.object({ data: projectInputSchema }),
      handler: async (request, { params, body, host }) => {
        const user = await allowed(host, request, PROJECT_EDITOR_ROLES);
        if (user instanceof Response) return user;
        return answer(await updateProject(filesOf(host), params.id, body.data, actorOf(user)));
      },
    }),
    POST("/api/projects/:id/documents", {
      description: "Add a document to a project (Admin, Manager)",
      bodySchema: z.object({ category: z.string(), fileName: z.string(), data: z.string() }),
      handler: async (request, { params, body, host }) => {
        const user = await allowed(host, request, PROJECT_EDITOR_ROLES);
        if (user instanceof Response) return user;
        return answer(await addDocument(filesOf(host), params.id, body, actorOf(user)));
      },
    }),
    POST("/api/projects/:id/documents/remove", {
      description: "Remove a document from a project (Admin, Manager)",
      bodySchema: z.object({ documentId: z.string() }),
      handler: async (request, { params, body, host }) => {
        const user = await allowed(host, request, PROJECT_EDITOR_ROLES);
        if (user instanceof Response) return user;
        return answer(await removeDocument(filesOf(host), params.id, body.documentId, actorOf(user)));
      },
    }),
    POST("/api/projects/:id/documents/download", {
      description: "Download a project document (Admin, Manager)",
      bodySchema: z.object({ documentId: z.string() }),
      handler: async (request, { params, body, host }) => {
        const user = await allowed(host, request, PROJECT_EDITOR_ROLES);
        if (user instanceof Response) return user;
        const file = await readDocument(filesOf(host), params.id, body.documentId);
        if (!file) return json({ ok: false, error: "Document not found." }, 404);
        return new Response(new Uint8Array(file.bytes), {
          headers: {
            "content-type": "application/octet-stream",
            "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
            "x-content-type-options": "nosniff",
            ...noStore,
          },
        });
      },
    }),
  ],
});
