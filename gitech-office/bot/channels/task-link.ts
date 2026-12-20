// The employee's personal task page. No account: the secret in the link (?k=…) is the key,
// the same way the technician link used to work. The page shows only that one task and lets
// the employee write back, attach proof and mark the work done. Reachable through the tunnel.

import { allowAll, defineChannel, GET, POST } from "@grok/agent-sdk/channels";
import * as z from "zod/v4";
import type { FilesLike } from "../lib/store.ts";
import { addReply, setStage, STATUS_LABEL, taskByToken, type Task } from "../lib/tasks.ts";
import { notifyTask, replyDetail } from "../lib/task-notifications.ts";
import { TASK_LINK_HTML } from "../lib/task-link-page.ts";

const noStore = { "cache-control": "no-store" };
const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json; charset=utf-8", ...noStore } });
const filesOf = (host: unknown) => (host as { files: FilesLike }).files;

/** What the employee may see: the task, their own replies and the manager's status changes (never the manager's notes). */
const view = (t: Task) => ({
  taskId: t.taskId, title: t.title, description: t.description, assigneeName: t.assigneeName, dueDate: t.dueDate, priority: t.priority,
  status: t.status, statusLabel: STATUS_LABEL[t.status], open: t.status !== "closed" && t.status !== "cancelled",
  history: t.events.filter((e) => e.kind === "reply_email" || e.kind === "reply_link" || e.kind === "reply_whatsapp" || e.kind === "created")
    .map((e) => ({ at: e.at, by: e.by, text: e.text, files: e.attachments.map((a) => a.fileName) })),
});

export default defineChannel({
  auth: [allowAll()],
  routes: [
    GET("/", {
      description: "Employee task page",
      querySchema: z.object({}),
      handler: async () =>
        new Response(TASK_LINK_HTML, {
          headers: {
            "content-type": "text/html; charset=utf-8",
            "content-security-policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' data:",
            "referrer-policy": "no-referrer",
            ...noStore,
          },
        }),
    }),
    POST("/api/task", {
      description: "The employee's task",
      bodySchema: z.object({ k: z.string() }),
      handler: async (_request, { body, host }) => {
        const task = await taskByToken(filesOf(host), body.k);
        return task ? json({ ok: true, task: view(task) }) : json({ ok: false, error: "This link is not valid." }, 404);
      },
    }),
    POST("/api/stage", {
      description: "The employee moves the task to a new stage",
      bodySchema: z.object({ k: z.string(), stage: z.enum(["open", "in_progress", "done"]) }),
      handler: async (_request, { body, host }) => {
        const files = filesOf(host);
        const task = await taskByToken(files, body.k);
        if (!task) return json({ ok: false, error: "This link is not valid." }, 404);
        const result = await setStage(files, task.taskId, body.stage, task.assigneeName);
        if (result.ok && result.task.status !== task.status) await notifyTask(files, result.task, task.assigneeUsername, `${task.assigneeName} moved "${task.title}" to ${STATUS_LABEL[result.task.status]}`);
        return result.ok ? json({ ok: true, task: view(result.task) }) : json({ ok: false, error: result.error }, 400);
      },
    }),
    POST("/api/reply", {
      description: "The employee writes back, with proof files",
      bodySchema: z.object({
        k: z.string(), text: z.string().default(""), done: z.boolean().default(false),
        files: z.array(z.object({ fileName: z.string(), data: z.string() })).max(10).default([]),
      }),
      handler: async (_request, { body, host }) => {
        const files = filesOf(host);
        const task = await taskByToken(files, body.k);
        if (!task) return json({ ok: false, error: "This link is not valid." }, 404);
        if (task.status === "closed" || task.status === "cancelled") return json({ ok: false, error: "This task is closed." }, 400);
        const result = await addReply(files, task.taskId, { by: task.assigneeName, via: "link", text: body.text, status: body.done ? "done" : null, files: body.files });
        if (!result.ok) return json({ ok: false, error: result.error }, 400);
        await notifyTask(files, result.task, task.assigneeUsername, `${task.assigneeName} answered "${task.title}"${body.done ? " and marked it done" : ""}${replyDetail(result.task)}`);
        return json({ ok: true, task: view(result.task), skipped: result.skipped ?? [] });
      },
    }),
  ],
});
