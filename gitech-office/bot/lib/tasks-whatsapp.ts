// WhatsApp side of the task manager: the task goes to the employee on WhatsApp (from the
// linked office number), and the employee's answer, with photos or files, comes back into the
// task. Only numbers that have an unfinished task are read; every other chat stays ignored.

import { publicBaseUrl } from "./client-feedback.ts";
import { viaEmail } from "./tasks.ts";
import { addReply, getTask, listTasks, readReply, taskForPhone, taskIdFromSubject, taskTag, viaWhatsapp, type Task } from "./tasks.ts";
import { updateRecord, type FilesLike } from "./store.ts";
import { notifyTask, replyDetail } from "./task-notifications.ts";
import { nowIso } from "./workflow.ts";

export type SendText = (digits: string, text: string) => Promise<{ ok: boolean; error?: string }>;

const PRIORITY = { normal: "", high: " · ⚠ High priority", urgent: " · 🔴 URGENT" } as const;

export function assignmentText(task: Task, link: string, reminder: boolean | "nudge"): string {
  return [
    `${reminder === "nudge" ? "⏰ Please try to finish this task" : reminder ? "⏰ Reminder, this task is overdue" : "📌 New task"} ${taskTag(task.taskId)}`,
    task.title,
    ...(task.description ? ["", task.description] : []),
    "",
    `${task.dueDate ? "Due: " + task.dueDate : "No due date"}${PRIORITY[task.priority]}`,
    "",
    "Reply to this message to report progress. You can send photos or files as proof. Start your reply with DONE when the work is finished.",
    ...(link ? ["", `Or open your task page: ${link}`] : []),
  ].join("\n");
}

/** Sends every new task, and one reminder a day for overdue ones, to the employee's WhatsApp. */
export async function sendTaskWhatsapps(files: FilesLike, today: string, send: SendText): Promise<{ sent: number; error?: string }> {
  const base = await publicBaseUrl();
  let sent = 0;
  for (const task of await listTasks(files)) {
    if (!task.assigneePhone || !viaWhatsapp(task) || (task.status !== "open" && task.status !== "in_progress")) continue;
    const first = !task.waSentAt;
    const late = !first && !!task.dueDate && task.dueDate < today && task.lastReminderOn !== today;
    if (!first && !late) continue;
    const link = base ? `${base}/gitech-office/v1/task/?k=${task.token}` : "";
    const result = await send(task.assigneePhone, assignmentText(task, link, late));
    if (!result.ok) {
      await updateRecord<Task, null>(files, "tasks", task.taskId, (t) => { t.waError = (result.error ?? "not sent").slice(0, 300); return { value: t, result: null }; });
      return { sent, error: result.error }; // WhatsApp is down: stop, try again on the next pass
    }
    await updateRecord<Task, null>(files, "tasks", task.taskId, (t) => {
      const now = nowIso();
      if (first) t.waSentAt = now; else t.lastReminderOn = today;
      t.waError = "";
      t.events.push({ id: Math.random().toString(16).slice(2, 14), at: now, kind: late ? "reminder" : "status", by: "Office", text: late ? "Overdue reminder sent on WhatsApp" : `Sent to ${t.assigneeName} on WhatsApp (+${t.assigneePhone})`, attachments: [], notify: false, notifiedAt: null });
      return { value: t, result: null };
    });
    sent++;
    await new Promise((r) => setTimeout(r, 3000)); // a few seconds apart
  }
  return { sent };
}

/** The manager's Remind button: ask the employee, by the way the task was sent, to try to finish it. */
export async function remindEmployee(files: FilesLike, taskId: string, by: string, send: SendText, mail: (t: Task) => Promise<{ ok: boolean; error?: string }>): Promise<{ ok: true; task: Task; how: string } | { ok: false; error: string }> {
  const task = await getTask(files, taskId);
  if (!task) return { ok: false, error: "Task not found." };
  if (task.status === "closed" || task.status === "cancelled") return { ok: false, error: "This task is closed." };
  if (task.lastRemindAt && Date.now() - Date.parse(task.lastRemindAt) < 10 * 60 * 1000) return { ok: false, error: "A reminder was sent a few minutes ago. Wait a little before sending another." };
  const base = await publicBaseUrl();
  const link = base ? `${base}/gitech-office/v1/task/?k=${task.token}` : "";
  const done: string[] = [], failed: string[] = [];
  if (viaWhatsapp(task) && task.assigneePhone) {
    const r = await send(task.assigneePhone, assignmentText(task, link, "nudge"));
    (r.ok ? done : failed).push(r.ok ? "WhatsApp" : `WhatsApp (${r.error})`);
  }
  if (viaEmail(task) && task.assigneeEmail) {
    const r = await mail(task);
    (r.ok ? done : failed).push(r.ok ? "email" : `email (${r.error})`);
  }
  if (!done.length) return { ok: false, error: failed.length ? `Not sent: ${failed.join("; ")}` : "The employee has no way to be reached for this task." };
  const out = await updateRecord<Task, Task>(files, "tasks", taskId, (t) => {
    const now = nowIso();
    t.lastRemindAt = now;
    t.events.push({ id: Math.random().toString(16).slice(2, 14), at: now, kind: "reminder", by, text: `${by} sent a reminder by ${done.join(" and ")}`, attachments: [], notify: false, notifiedAt: null });
    return { value: t, result: t };
  });
  return "taskId" in out ? { ok: true, task: out, how: done.join(" and ") } : { ok: false, error: out.error };
}

export type EmployeeMessage = { from: string; text: string; messageId: string; files: { fileName: string; data: string }[] };

/** A WhatsApp message from an employee who has an unfinished task. True when it was added to that task (so nothing else reads it). */
export async function handleEmployeeMessage(files: FilesLike, msg: EmployeeMessage, ack: SendText): Promise<boolean> {
  const task = await taskForPhone(files, msg.from, msg.text);
  if (!task) return false;
  // The code in the text only picks the task; the reply keeps the employee's own words.
  const reply = readReply(msg.text.replace(taskIdFromSubject(msg.text) ? taskTag(taskIdFromSubject(msg.text)!) : "", "").trim());
  const result = await addReply(files, task.taskId, {
    by: task.assigneeName, via: "whatsapp", text: reply.text || msg.text.trim(), status: reply.status, files: msg.files, messageId: msg.messageId || undefined,
  });
  if (result.ok) {
    await notifyTask(files, result.task, task.assigneeUsername, `${task.assigneeName} answered "${task.title}" on WhatsApp${replyDetail(result.task)}`).catch(() => {});
    await ack(msg.from, `✅ Received. The manager has been told.${result.skipped?.length ? "\nNot added: " + result.skipped.join("; ") : ""}`).catch(() => {});
  }
  return result.ok || result.error === "Already added.";
}
