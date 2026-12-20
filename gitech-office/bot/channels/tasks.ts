// Tasks for everyone who signs in. Admin and Manager see every task; everybody else sees the
// tasks given to them and the ones they made. Anyone can give a task to a colleague and move the
// tasks they can see from one stage to another. Closing, cancelling, reminding and notes belong to
// Admin, Manager and the person who made the task. Every check is made here; the page only hides
// what the person cannot use.
// Local: http://localhost:3000/gitech-office/v1/tasks/   (this computer only, like the dashboard)

import { answerMeeting, cancelMeeting, clashFor, createMeeting, freeTime, meetingsFor } from "../lib/meetings.ts";
import { cancelReminder, createReminder, remindersFor } from "../lib/reminders.ts";
import { TASKS_APP_HTML } from "../lib/tasks-app-page.ts";
import { staffAccess } from "../lib/demo.ts";
import { defineChannel, GET, POST } from "@grok/agent-sdk/channels";
import * as z from "zod/v4";
import { listUsers, sessionUser, setOwnPhone } from "../lib/auth.ts";
import type { Actor, User } from "../lib/model.ts";
import { isoDate, updateRecord, type FilesLike } from "../lib/store.ts";
import {
  addNote, addReply, canManage, canSee, createTask, getTask, isAssignee, isBoss, listTasks, readProof, SEND_VIA, setStage, setStatus,
  STATUS_LABEL, TASK_PRIORITIES, TASK_ROLES, TASK_STATUSES, type Task,
} from "../lib/tasks.ts";
import { canEditProject, createTaskProject, editTaskProject, getTaskProject, isMember, memberIds, ownedIds, projectsFor, type TaskProject } from "../lib/task-projects.ts";
import { markRead, notesFor, notifyTask, notify, replyDetail } from "../lib/task-notifications.ts";
import { mailConfig, remindByMail, sendDueMails, taskLink } from "../lib/tasks-mail.ts";
import { managerNumber, runTaskCycle } from "../lib/tasks-run.ts";
import { remindEmployee, sendTaskWhatsapps } from "../lib/tasks-whatsapp.ts";
import { TASKS_PAGE_HTML } from "../lib/tasks-page.ts";
import { sendTextWeb, webStatus } from "../lib/whatsapp-web.ts";

const noStore = { "cache-control": "no-store" };
const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json; charset=utf-8", ...noStore } });
const filesOf = (host: unknown) => (host as { files: FilesLike }).files;
type Req = { headers: { get(n: string): string | null } };
const bearer = (request: Req) => (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");

async function signedIn(host: unknown, request: Req): Promise<User | Response> {
  const user = await sessionUser(filesOf(host), bearer(request));
  if (!user) return json({ ok: false, error: "Sign in first" }, 401);
  if (!(TASK_ROLES as readonly string[]).includes(user.role)) return json({ ok: false, error: "This account cannot use Tasks." }, 403);
  return user;
}
const bossOnly = (user: User): Response | null => (isBoss(user) ? null : json({ ok: false, error: "Admin and Manager only." }, 403));

type Access = { user: User; task: Task; owned: ReadonlySet<string> };
/** The user and a task they are allowed to see; a task they may not see looks like one that does not exist. */
async function visibleTask(host: unknown, request: Req, id: string): Promise<Access | Response> {
  const user = await signedIn(host, request);
  if (user instanceof Response) return user;
  const files = filesOf(host);
  const task = await getTask(files, id);
  const projects = await projectsFor(files, user);
  if (!task || !canSee(user, task, memberIds(projects, user))) return json({ ok: false, error: "Task not found." }, 404);
  return { user, task, owned: ownedIds(projects, user) };
}
async function managedTask(host: unknown, request: Req, id: string): Promise<Access | Response> {
  const got = await visibleTask(host, request, id);
  if (got instanceof Response) return got;
  if (!canManage(got.user, got.task, got.owned)) return json({ ok: false, error: "Only Admin, Manager, the person who made the task or the owner of its project can do this." }, 403);
  return got;
}

/** Send what is waiting right away (WhatsApp to the employee, and email when Outlook is on) instead of at the next pass. */
async function sendNow(files: FilesLike) {
  await sendTaskWhatsapps(files, isoDate(), (to, text) => sendTextWeb(files, to, text)).catch(() => {});
  await sendDueMails(files, isoDate()).catch(() => {});
}
const actorOf = (user: User): Actor => ({ name: user.name, role: user.role });

/** A task as this person sees it. Contact details, mail state and the personal link are for those who manage the task. */
async function view(task: Task, user: User, owned: ReadonlySet<string>) {
  const { token: _token, seenMessageIds: _seen, ...rest } = task;
  const manage = canManage(user, task, owned);
  const base = { ...rest, canManage: manage, isAssignee: isAssignee(user, task) };
  if (!manage) {
    const { assigneeEmail: _e, assigneePhone: _p, mailError: _m, waError: _w, ...safe } = base;
    return { ...safe, events: safe.events.filter((e) => e.kind !== "note"), link: "" };
  }
  return { ...base, link: await taskLink(task) };
}
const answer = async (r: { ok: true; task: Task } | { ok: false; error: string }, user: User, owned: ReadonlySet<string>) =>
  r.ok ? json({ ok: true, task: await view(r.task, user, owned) }) : json(r, 400);

const projectView = (p: TaskProject, user: User) => ({ ...p, canEdit: canEditProject(user, p) });

export default defineChannel({
  auth: staffAccess(),
  routes: [
    GET("/", {
      description: "Tasks page",
      querySchema: z.object({}),
      handler: async () =>
        new Response(TASKS_PAGE_HTML, {
          headers: {
            "content-type": "text/html; charset=utf-8",
            "content-security-policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' data: blob:",
            ...noStore,
          },
        }),
    }),
    GET("/m", {
      description: "Tasks page laid out like a phone app",
      querySchema: z.object({}),
      handler: async () =>
        new Response(TASKS_APP_HTML, {
          headers: {
            "content-type": "text/html; charset=utf-8",
            "content-security-policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' data: blob:",
            ...noStore,
          },
        }),
    }),
    GET("/api/tasks", {
      description: "The tasks this person can see, the colleagues they can give tasks to, and (Admin, Manager) the connection state",
      querySchema: z.object({}),
      handler: async (request, { host }) => {
        const user = await signedIn(host, request);
        if (user instanceof Response) return user;
        const files = filesOf(host);
        const boss = isBoss(user);
        const wa = boss ? await webStatus().catch(() => ({ state: "off", number: "" })) : null;
        const projects = await projectsFor(files, user);
        const mine = memberIds(projects, user), owned = ownedIds(projects, user);
        return json({
          ok: true,
          me: { name: user.name, role: user.role, username: user.username, boss, phone: user.phone ?? "" },
          connections: boss && wa ? {
            mail: Boolean(mailConfig()), mailbox: mailConfig()?.address ?? "",
            managerWhatsapp: Boolean(managerNumber()), whatsapp: wa.state, whatsappNumber: wa.number,
          } : null,
          // The colleagues to choose from. Only Admin and Manager are told who has no email or number.
          employees: (await listUsers(files))
            .filter((u) => !u.disabled && u.username !== "system")
            .map((u) => ({ username: u.username, name: u.name, role: u.role, phone: boss ? u.phone ?? "" : u.phone ? "yes" : "", email: boss ? u.email ?? "" : "" }))
            .sort((a, b) => a.name.localeCompare(b.name)),
          projects: projects.map((p) => projectView(p, user)),
          notifications: await notesFor(files, user.username),
          // Meetings are personal, for Admin and Manager too: the ones they made or were invited to.
          meetings: await meetingsFor(files, user.username, false),
          reminders: await remindersFor(files, user.username),
          tasks: await Promise.all((await listTasks(files)).filter((t) => canSee(user, t, mine)).map((t) => view(t, user, owned))),
        });
      },
    }),
    POST("/api/meetings", {
      description: "Put a meeting on a day and invite colleagues",
      bodySchema: z.object({ title: z.string(), note: z.string().default(""), date: z.string(), time: z.string().default(""), people: z.array(z.string()).max(50).default([]), at: z.string().optional(), minutes: z.number().optional() }),
      handler: async (request, { body, host }) => {
        const user = await signedIn(host, request);
        if (user instanceof Response) return user;
        const files = filesOf(host);
        const known = new Set((await listUsers(files)).filter((u) => !u.disabled).map((u) => u.username));
        const r = await createMeeting(files, body, { username: user.username, name: user.name }, known);
        if (!r.ok) return json(r, 400);
        // One alert each, so that the warning about a meeting at the same time is that person's own.
        const all = await meetingsFor(files, user.username, true);
        for (const username of r.meeting.people.filter((u) => u !== user.username)) {
          const clash = clashFor(r.meeting, all, username);
          const warning = clash ? `⚠ You already have "${clash.title}" at that time. ` : "";
          await notify(files, [username], `${warning}${user.name} invited you to a meeting: ${r.meeting.title}, ${r.meeting.date} ${r.meeting.time}`.trim(), { meetingId: r.meeting.meetingId });
        }
        return json(r);
      },
    }),
    POST("/api/meetings/check", {
      description: "Who is busy at a proposed meeting time, and the next time everybody is free",
      bodySchema: z.object({ at: z.string(), until: z.string(), minutes: z.number().int().min(5).max(720), people: z.array(z.string()).max(50) }),
      handler: async (request, { body, host }) => {
        const user = await signedIn(host, request);
        if (user instanceof Response) return user;
        const at = Date.parse(body.at), until = Date.parse(body.until);
        if (!Number.isFinite(at) || !Number.isFinite(until)) return json({ ok: false, error: "Choose the date and the time." }, 400);
        // Only who is busy is told, never what their other meeting is.
        const all = await meetingsFor(filesOf(host), user.username, true);
        return json({ ok: true, ...freeTime(all, [...new Set([user.username, ...body.people])], at, body.minutes, until) });
      },
    }),
    POST("/api/meetings/:id/answer", {
      description: "Accept or refuse a meeting I was invited to",
      bodySchema: z.object({ answer: z.enum(["accepted", "declined"]) }),
      handler: async (request, { params, body, host }) => {
        const user = await signedIn(host, request);
        if (user instanceof Response) return user;
        const files = filesOf(host);
        const r = await answerMeeting(files, params.id, user.username, body.answer);
        if (!r.ok) return json(r, 400);
        await notify(files, [r.meeting.createdByUsername], `${user.name} ${body.answer === "accepted" ? "accepted" : "refused"} your meeting: ${r.meeting.title}, ${r.meeting.date} ${r.meeting.time}`.trim(), { meetingId: r.meeting.meetingId });
        return json(r);
      },
    }),
    POST("/api/meetings/:id/cancel", {
      description: "Cancel a meeting (organiser, Admin, Manager)",
      bodySchema: z.object({}),
      handler: async (request, { params, host }) => {
        const user = await signedIn(host, request);
        if (user instanceof Response) return user;
        const files = filesOf(host);
        const r = await cancelMeeting(files, params.id, user.username, isBoss(user));
        if (!r.ok) return json(r, 400);
        await notify(files, r.meeting.people.filter((u) => u !== user.username), `${user.name} cancelled the meeting: ${r.meeting.title}, ${r.meeting.date}`);
        return json(r);
      },
    }),
    POST("/api/reminders", {
      description: "Set a reminder for myself at a date and time, on its own or about a task or a meeting",
      bodySchema: z.object({ text: z.string(), date: z.string(), time: z.string(), at: z.string(), ref: z.object({ kind: z.enum(["task", "meeting"]), id: z.string() }).nullable().default(null) }),
      handler: async (request, { body, host }) => {
        const user = await signedIn(host, request);
        if (user instanceof Response) return user;
        const files = filesOf(host);
        if (body.ref?.kind === "task") {
          const got = await visibleTask(host, request, body.ref.id);
          if (got instanceof Response) return got;
        } else if (body.ref && !(await meetingsFor(files, user.username, false)).some((m) => m.meetingId === body.ref?.id)) {
          return json({ ok: false, error: "Meeting not found." }, 404);
        }
        const r = await createReminder(files, body, user.username);
        return json(r, r.ok ? 200 : 400);
      },
    }),
    POST("/api/reminders/:id/cancel", {
      description: "Delete one of my reminders",
      bodySchema: z.object({}),
      handler: async (request, { params, host }) => {
        const user = await signedIn(host, request);
        if (user instanceof Response) return user;
        const r = await cancelReminder(filesOf(host), params.id, user.username);
        return json(r, r.ok ? 200 : 400);
      },
    }),
    POST("/api/my-phone", {
      description: "The signed-in person switches their own WhatsApp number on, or off (empty)",
      bodySchema: z.object({ phone: z.string() }),
      handler: async (request, { body, host }) => {
        const user = await signedIn(host, request);
        if (user instanceof Response) return user;
        const r = await setOwnPhone(filesOf(host), user.username, body.phone);
        return json(r, r.ok ? 200 : 400);
      },
    }),
    POST("/api/tasks", {
      description: "Create a task and give it to a colleague",
      bodySchema: z.object({
        title: z.string(), description: z.string().default(""),
        /** An account from the list; its name and saved WhatsApp number or email are used. Empty = someone typed in by hand (Admin, Manager). */
        assigneeUsername: z.string().default(""), assigneeName: z.string().default(""), assigneeEmail: z.string().default(""), assigneePhone: z.string().default(""),
        sendVia: z.enum(SEND_VIA).default("whatsapp"),
        dueDate: z.string().default(""), priority: z.enum(TASK_PRIORITIES).default("normal"),
        projectId: z.string().default(""),
      }),
      handler: async (request, { body, host }) => {
        const user = await signedIn(host, request);
        if (user instanceof Response) return user;
        const files = filesOf(host);
        const boss = isBoss(user);
        let input = { ...body, sendVia: boss ? body.sendVia : ("whatsapp" as const) };
        if (body.assigneeUsername) {
          const person = (await listUsers(files)).find((u) => u.username === body.assigneeUsername.toLowerCase() && !u.disabled);
          if (!person) return json({ ok: false, error: "That colleague was not found." }, 400);
          if (input.sendVia !== "email" && !person.phone) return json({ ok: false, error: `${person.name} has no WhatsApp number yet. Ask the Admin to add it under Users (WhatsApp button).` }, 400);
          if (input.sendVia !== "whatsapp" && !person.email) return json({ ok: false, error: `${person.name} has no email yet. Ask the Admin to add it under Users (Email button).` }, 400);
          input = { ...input, assigneeUsername: person.username, assigneeName: person.name, assigneeEmail: person.email ?? "", assigneePhone: person.phone ?? "" };
        } else if (!boss) {
          return json({ ok: false, error: "Choose a colleague from the list." }, 400);
        }
        const projects = await projectsFor(files, user);
        let project: TaskProject | undefined;
        if (body.projectId) {
          project = projects.find((p) => p.projectId === body.projectId);
          if (!project || project.archived) return json({ ok: false, error: "That project was not found, or it is archived." }, 400);
        }
        const made = await createTask(files, input, actorOf(user), user.username);
        if (!made.ok) return json(made, 400);
        // Send now rather than at the next pass; a failure is shown on the task and retried.
        await sendNow(files);
        await notify(files, [made.task.assigneeUsername].filter((u) => u !== user.username), `${user.name} gave you a task: ${made.task.title}`, { taskId: made.task.taskId, projectId: made.task.projectId });
        return answer({ ok: true, task: (await getTask(files, made.task.taskId)) ?? made.task }, user, ownedIds(projects, user));
      },
    }),
    POST("/api/tasks/:id/stage", {
      description: "Move a task to another stage (drag and drop)",
      bodySchema: z.object({ stage: z.enum(["open", "in_progress", "done"]) }),
      handler: async (request, { params, body, host }) => {
        const got = await visibleTask(host, request, params.id);
        if (got instanceof Response) return got;
        // Admin and Manager moving a task do not need telling; everybody else's move is sent to the manager on WhatsApp.
        const r = await setStage(filesOf(host), params.id, body.stage, got.user.name, !isBoss(got.user));
        if (r.ok && r.task.status !== got.task.status) await notifyTask(filesOf(host), r.task, got.user.username, `${got.user.name} moved "${r.task.title}" to ${STATUS_LABEL[r.task.status]}`);
        return answer(r, got.user, got.owned);
      },
    }),
    POST("/api/tasks/:id/reply", {
      description: "The person the task is for writes back, with proof files",
      bodySchema: z.object({ text: z.string().default(""), done: z.boolean().default(false), files: z.array(z.object({ fileName: z.string(), data: z.string() })).max(10).default([]) }),
      handler: async (request, { params, body, host }) => {
        const got = await visibleTask(host, request, params.id);
        if (got instanceof Response) return got;
        if (!isAssignee(got.user, got.task) && !isBoss(got.user)) return json({ ok: false, error: "Only the person the task is for can answer it." }, 403);
        if (got.task.status === "closed" || got.task.status === "cancelled") return json({ ok: false, error: "This task is closed." }, 400);
        const r = await addReply(filesOf(host), params.id, { by: got.user.name, via: "link", text: body.text, status: body.done ? "done" : null, files: body.files });
        if (!r.ok) return json({ ok: false, error: r.error }, 400);
        await notifyTask(filesOf(host), r.task, got.user.username, `${got.user.name} answered "${r.task.title}"${body.done ? " and marked it done" : ""}${replyDetail(r.task)}`);
        return json({ ok: true, task: await view(r.task, got.user, got.owned), skipped: r.skipped ?? [] });
      },
    }),
    POST("/api/tasks/:id/status", {
      description: "Close, cancel or reopen a task",
      bodySchema: z.object({ status: z.enum(TASK_STATUSES), note: z.string().default("") }),
      handler: async (request, { params, body, host }) => {
        const got = await managedTask(host, request, params.id);
        if (got instanceof Response) return got;
        const r = await setStatus(filesOf(host), params.id, body.status, actorOf(got.user), body.note);
        if (r.ok) await notifyTask(filesOf(host), r.task, got.user.username, `${got.user.name} set "${r.task.title}" to ${STATUS_LABEL[r.task.status]}`);
        return answer(r, got.user, got.owned);
      },
    }),
    POST("/api/tasks/:id/note", {
      description: "Add a note to a task (the employee does not see it)",
      bodySchema: z.object({ text: z.string() }),
      handler: async (request, { params, body, host }) => {
        const got = await managedTask(host, request, params.id);
        if (got instanceof Response) return got;
        return answer(await addNote(filesOf(host), params.id, body.text, actorOf(got.user)), got.user, got.owned);
      },
    }),
    POST("/api/tasks/:id/resend", {
      description: "Send the task again",
      bodySchema: z.object({}),
      handler: async (request, { params, host }) => {
        const got = await managedTask(host, request, params.id);
        if (got instanceof Response) return got;
        const files = filesOf(host);
        await updateRecord<Task, null>(files, "tasks", params.id, (t) => { t.mailSentAt = null; t.waSentAt = null; return { value: t, result: null }; });
        await sendNow(files);
        const task = await getTask(files, params.id);
        return task ? json({ ok: true, task: await view(task, got.user, got.owned) }) : json({ ok: false, error: "Task not found." }, 404);
      },
    }),
    POST("/api/tasks/:id/remind", {
      description: "Ask the employee to try to finish the task (one click)",
      bodySchema: z.object({}),
      handler: async (request, { params, host }) => {
        const got = await managedTask(host, request, params.id);
        if (got instanceof Response) return got;
        const files = filesOf(host);
        const r = await remindEmployee(files, params.id, got.user.name, (to, text) => sendTextWeb(files, to, text), remindByMail);
        if (r.ok) await notify(files, [r.task.assigneeUsername].filter((u) => u !== got.user.username), `${got.user.name} asks you to finish "${r.task.title}"`, { taskId: r.task.taskId, projectId: r.task.projectId });
        return r.ok ? json({ ok: true, how: r.how, task: await view(r.task, got.user, got.owned) }) : json(r, 400);
      },
    }),
    POST("/api/projects", {
      description: "Create a work project (anyone); the creator owns it",
      bodySchema: z.object({ name: z.string(), description: z.string().default(""), members: z.array(z.string()).default([]) }),
      handler: async (request, { body, host }) => {
        const user = await signedIn(host, request);
        if (user instanceof Response) return user;
        const files = filesOf(host);
        const known = new Set((await listUsers(files)).filter((u) => !u.disabled).map((u) => u.username));
        const r = await createTaskProject(files, { ...body, members: body.members.filter((m) => known.has(m)) }, { username: user.username, name: user.name });
        if (!r.ok) return json(r, 400);
        await notify(files, r.project.members.filter((m) => m !== user.username), `${user.name} added you to the project ${r.project.name}`, { projectId: r.project.projectId });
        return json({ ok: true, project: projectView(r.project, user) });
      },
    }),
    POST("/api/projects/:id", {
      description: "Edit, archive or change the members of a project (its owner, Admin, Manager)",
      bodySchema: z.object({ name: z.string().optional(), description: z.string().optional(), members: z.array(z.string()).optional(), archived: z.boolean().optional() }),
      handler: async (request, { params, body, host }) => {
        const user = await signedIn(host, request);
        if (user instanceof Response) return user;
        const files = filesOf(host);
        const project = await getTaskProject(files, params.id);
        if (!project || !isMember(user, project)) return json({ ok: false, error: "Project not found." }, 404);
        if (!canEditProject(user, project)) return json({ ok: false, error: "Only the owner, Admin or Manager can change this project." }, 403);
        const known = new Set((await listUsers(files)).filter((u) => !u.disabled).map((u) => u.username));
        const r = await editTaskProject(files, params.id, { ...body, members: body.members?.filter((m) => known.has(m)) });
        if (!r.ok) return json(r, 400);
        await notify(files, (r.added ?? []).filter((m) => m !== user.username), `${user.name} added you to the project ${r.project.name}`, { projectId: r.project.projectId });
        return json({ ok: true, project: projectView(r.project, user) });
      },
    }),
    POST("/api/notifications/read", {
      description: "Mark notifications as read",
      bodySchema: z.object({ ids: z.array(z.string()).optional() }),
      handler: async (request, { body, host }) => {
        const user = await signedIn(host, request);
        if (user instanceof Response) return user;
        await markRead(filesOf(host), user.username, body.ids);
        return json({ ok: true });
      },
    }),
    POST("/api/check-mail", {
      description: "Read the mailbox and send the WhatsApp alerts now (Admin, Manager)",
      bodySchema: z.object({}),
      handler: async (request, { host }) => {
        const user = await signedIn(host, request);
        if (user instanceof Response) return user;
        const refused = bossOnly(user);
        if (refused) return refused;
        return json({ ok: true, ...(await runTaskCycle(filesOf(host))) });
      },
    }),
    POST("/api/tasks/:id/files/download", {
      description: "Download a proof file",
      bodySchema: z.object({ fileId: z.string() }),
      handler: async (request, { params, body, host }) => {
        const got = await visibleTask(host, request, params.id);
        if (got instanceof Response) return got;
        const file = await readProof(filesOf(host), params.id, body.fileId);
        if (!file) return json({ ok: false, error: "File not found." }, 404);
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
