// Outlook side of the task manager: sends the task email and reads the replies.
// IMAP + SMTP with the mailbox login from .env.local (see TASKS_* there).
// Replies are matched by the task id in square brackets in the subject, and only a
// reply that comes from the employee's own address is accepted. The mailbox is only
// read: nothing is deleted or marked as read.

import { isDemo } from "./demo.ts";
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import nodemailer from "nodemailer";
import { publicBaseUrl } from "./client-feedback.ts";
import type { FilesLike } from "./store.ts";
import { addReply, getTask, listTasks, readReply, taskIdFromSubject, taskTag, viaEmail, type Task } from "./tasks.ts";
import { updateRecord } from "./store.ts";
import { nowIso } from "./workflow.ts";

export type MailConfig = {
  address: string;
  password: string;
  imapHost: string;
  imapPort: number;
  smtpHost: string;
  smtpPort: number;
  /** The manager's own mailbox, copied on every task mail so replies reach them too. */
  cc: string;
  fromName: string;
};

export function mailConfig(): MailConfig | null {
  // Outlook can be paused without losing the login: TASKS_MAIL_OFF=1.
  if (isDemo() || process.env.TASKS_MAIL_OFF === "1") return null;
  const address = process.env.TASKS_MAIL_ADDRESS?.trim() ?? "";
  const password = process.env.TASKS_MAIL_PASSWORD ?? "";
  if (!address || !password) return null;
  return {
    address,
    password,
    imapHost: process.env.TASKS_IMAP_HOST?.trim() || "outlook.office365.com",
    imapPort: Number(process.env.TASKS_IMAP_PORT) || 993,
    smtpHost: process.env.TASKS_SMTP_HOST?.trim() || "smtp.office365.com",
    smtpPort: Number(process.env.TASKS_SMTP_PORT) || 587,
    cc: process.env.TASKS_MANAGER_EMAIL?.trim() ?? "",
    fromName: process.env.TASKS_FROM_NAME?.trim() || "GITECH Tasks",
  };
}

const esc = (v: string) => v.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

/** The employee's personal page, when the office has a public address. */
export async function taskLink(task: Task): Promise<string> {
  const base = await publicBaseUrl();
  return base ? `${base}/gitech-office/v1/task/?k=${task.token}` : "";
}

export function mailBody(task: Task, link: string, reminder: boolean): { subject: string; text: string; html: string } {
  const subject = `${taskTag(task.taskId)} ${reminder ? "Reminder: " : ""}${task.title}`;
  const due = task.dueDate ? `Due: ${task.dueDate}` : "No due date";
  const how = "Reply to this email to report progress. Attach your proof (photos, PDF, files) to the reply. Start your reply with DONE when the work is finished.";
  const text = [
    `Hello ${task.assigneeName},`,
    "",
    reminder ? "This task is overdue:" : "You have a new task:",
    task.title,
    task.description ? "\n" + task.description : "",
    "",
    `${due} · Priority: ${task.priority}`,
    "",
    how,
    link ? `Or open your task page: ${link}` : "",
    "",
    "Please keep the code in the subject: " + taskTag(task.taskId),
  ].filter((l) => l !== undefined).join("\n");
  const html = `<div dir="auto" style="font-family:Segoe UI,Arial,sans-serif;font-size:14px;color:#1b2140;max-width:560px">
<p>Hello ${esc(task.assigneeName)},</p>
<p>${reminder ? "This task is <b>overdue</b>:" : "You have a new task:"}</p>
<div style="border:1px solid #d9dcea;border-radius:10px;padding:14px 16px;background:#f6f7fb">
<div style="font-size:16px;font-weight:700">${esc(task.title)}</div>
${task.description ? `<div style="margin-top:8px;white-space:pre-wrap">${esc(task.description)}</div>` : ""}
<div style="margin-top:10px;color:#5b6280">${esc(due)} · Priority: ${esc(task.priority)}</div></div>
<p>${esc(how)}</p>
${link ? `<p><a href="${esc(link)}" style="display:inline-block;background:#d4262c;color:#fff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:600">Open my task page</a></p>` : ""}
<p style="color:#5b6280;font-size:12px">Please keep the code in the subject: ${esc(taskTag(task.taskId))}</p></div>`;
  return { subject, text, html };
}

async function sendMail(cfg: MailConfig, task: Task, reminder: boolean): Promise<void> {
  const transport = nodemailer.createTransport({
    host: cfg.smtpHost,
    port: cfg.smtpPort,
    secure: cfg.smtpPort === 465,
    requireTLS: cfg.smtpPort !== 465,
    auth: { user: cfg.address, pass: cfg.password },
    connectionTimeout: 20_000,
    socketTimeout: 30_000,
  });
  const body = mailBody(task, await taskLink(task), reminder);
  await transport.sendMail({
    from: { name: cfg.fromName, address: cfg.address },
    to: { name: task.assigneeName, address: task.assigneeEmail },
    ...(cfg.cc ? { cc: cfg.cc } : {}),
    ...body,
  });
}

/** Sends the first email of every new task, and one reminder a day for overdue tasks. */
export async function sendDueMails(files: FilesLike, today: string): Promise<{ sent: number; failed: number }> {
  const cfg = mailConfig();
  if (!cfg) return { sent: 0, failed: 0 };
  let sent = 0, failed = 0;
  for (const task of await listTasks(files)) {
    if (!task.assigneeEmail || !viaEmail(task)) continue;
    const first = !task.mailSentAt;
    const late = !first && !!task.dueDate && task.dueDate < today && (task.status === "open" || task.status === "in_progress") && task.lastReminderOn !== today;
    if (!first && !late) continue;
    if (task.status === "closed" || task.status === "cancelled") continue;
    try {
      await sendMail(cfg, task, late);
      await updateRecord<Task, null>(files, "tasks", task.taskId, (t) => {
        if (first) t.mailSentAt = nowIso();
        else t.lastReminderOn = today;
        t.mailError = "";
        t.events.push({ id: Math.random().toString(16).slice(2, 14), at: nowIso(), kind: late ? "reminder" : "status", by: "Office", text: late ? "Overdue reminder emailed" : `Email sent to ${t.assigneeEmail}`, attachments: [], notify: false, notifiedAt: null });
        return { value: t, result: null };
      });
      sent++;
    } catch (error) {
      failed++;
      const message = (error as Error).message.slice(0, 300);
      await updateRecord<Task, null>(files, "tasks", task.taskId, (t) => { t.mailError = message; return { value: t, result: null }; });
    }
  }
  return { sent, failed };
}

/** One reminder email, now (the manager pressed Remind). */
export async function remindByMail(task: Task): Promise<{ ok: boolean; error?: string }> {
  const cfg = mailConfig();
  if (!cfg) return { ok: false, error: "Outlook is paused" };
  try { await sendMail(cfg, task, true); return { ok: true }; } catch (e) { return { ok: false, error: (e as Error).message.slice(0, 200) }; }
}

const addressOf = (from: { value?: { address?: string }[] } | undefined) => (from?.value?.[0]?.address ?? "").trim().toLowerCase();

/** Reads the last week of mail whose subject carries a task id, and adds each new reply to its task. */
export async function readReplies(files: FilesLike): Promise<{ added: number; ignored: number; error?: string }> {
  const cfg = mailConfig();
  if (!cfg) return { added: 0, ignored: 0 };
  const client = new ImapFlow({
    host: cfg.imapHost,
    port: cfg.imapPort,
    secure: true,
    auth: { user: cfg.address, pass: cfg.password },
    logger: false,
    socketTimeout: 60_000,
  });
  client.on("error", () => {});
  let added = 0, ignored = 0;
  try {
    await client.connect();
    const lock = await client.getMailboxLock("INBOX");
    try {
      const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      const uids = (await client.search({ since, subject: "[T-" }, { uid: true })) || [];
      for (const uid of uids.slice(-100)) {
        const msg = await client.fetchOne(String(uid), { source: true }, { uid: true });
        if (!msg || !msg.source) continue;
        const mail = await simpleParser(msg.source);
        const taskId = taskIdFromSubject(mail.subject ?? "");
        const task = taskId ? await getTask(files, taskId) : undefined;
        const messageId = mail.messageId ?? "";
        // Only the employee's own address counts: anyone else could otherwise write into the task.
        if (!task || !messageId || addressOf(mail.from) !== task.assigneeEmail || addressOf(mail.from) === cfg.address.toLowerCase()) { ignored++; continue; }
        if (task.seenMessageIds.includes(messageId)) continue;
        const reply = readReply(mail.text ?? "");
        const proofs = (mail.attachments ?? [])
          .filter((a) => !a.related && a.content?.length)
          .map((a) => ({ fileName: a.filename || "attachment", data: a.content.toString("base64") }));
        const result = await addReply(files, task.taskId, {
          by: task.assigneeName, via: "email", text: reply.text, status: reply.status, files: proofs, messageId,
        });
        if (result.ok) added++;
        else ignored++;
      }
    } finally {
      lock.release();
    }
    await client.logout();
  } catch (error) {
    try { client.close(); } catch { /* already closed */ }
    return { added, ignored, error: (error as Error).message.slice(0, 300) };
  }
  return { added, ignored };
}
