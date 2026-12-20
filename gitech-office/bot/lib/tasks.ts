// Task manager: the Manager or Admin creates a task and gives it to an employee.
// The employee gets an email (Outlook) and a personal link. Replies by email and
// proof uploaded on the link are added to the task by the office, and each new
// event is queued for a WhatsApp message to the manager.
//
// Storage: one JSON record per task (portal/tasks/T-YYYYMMDD-NNN.json); each proof
// file is a separate record (portal/task-files/<fileId>.json) so the task stays small.

import { randomBytes } from "node:crypto";
import type { Actor } from "./model.ts";
import { createWithSequentialId, getRecord, isoDate, listRecords, putRecord, updateRecord, type FilesLike } from "./store.ts";
import { nowIso } from "./workflow.ts";

/** Every account may use Tasks: it sees what is given to it or made by it. Admin and Manager see everything. */
export const TASK_ROLES = ["technician", "maintenance", "operations_manager", "contracts", "projects", "admin", "manager"] as const;
export const BOSS_ROLES = ["admin", "manager"] as const;
export type Viewer = { username: string; role: string };
export const isBoss = (u: Viewer) => (BOSS_ROLES as readonly string[]).includes(u.role);
/** `mine` = the ids of the work projects the person belongs to: a member sees every task of the project. */
export const canSee = (u: Viewer, t: Task, mine?: ReadonlySet<string>) =>
  isBoss(u) || t.assigneeUsername === u.username || t.createdByUsername === u.username || (!!t.projectId && !!mine?.has(t.projectId));
/** Close, cancel, reopen, remind, resend and note: Admin, Manager, whoever made the task, and the owner of its project. */
export const canManage = (u: Viewer, t: Task, owned?: ReadonlySet<string>) =>
  isBoss(u) || t.createdByUsername === u.username || (!!t.projectId && !!owned?.has(t.projectId));
export const isAssignee = (u: Viewer, t: Task) => t.assigneeUsername === u.username;
export const TASK_STATUSES = ["open", "in_progress", "done", "closed", "cancelled"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export const TASK_PRIORITIES = ["normal", "high", "urgent"] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const MAX_PROOF_BYTES = 20 * 1024 * 1024;
export const MAX_FILES_PER_REPLY = 10;
const TASK_ID = /^T-\d{8}-\d{3,}$/;
const FILE_ID = /^TF-[0-9a-f]{24}$/;

export const SEND_VIA = ["whatsapp", "email", "both"] as const;
export type SendVia = (typeof SEND_VIA)[number];
export const viaWhatsapp = (t: { sendVia?: SendVia }) => (t.sendVia ?? "whatsapp") !== "email";
export const viaEmail = (t: { sendVia?: SendVia }) => (t.sendVia ?? "whatsapp") !== "whatsapp";

export type TaskFile = { fileId: string; fileName: string; size: number };
export type TaskEventKind = "created" | "reply_email" | "reply_link" | "reply_whatsapp" | "status" | "note" | "reminder";
export type TaskEvent = {
  id: string;
  at: string;
  kind: TaskEventKind;
  by: string;
  text: string;
  attachments: TaskFile[];
  /** Waiting to be sent to the manager on WhatsApp. */
  notify: boolean;
  notifiedAt: string | null;
};

export type Task = {
  taskId: string;
  title: string;
  description: string;
  assigneeName: string;
  assigneeEmail: string;
  /** The account the task was given to; empty when the manager typed someone outside the list. */
  assigneeUsername?: string;
  /** How the manager chose to send it to the employee. */
  sendVia?: SendVia;
  /** When the manager last pressed Remind. */
  lastRemindAt?: string;
  /** WhatsApp number of the employee, digits with country code. The task is sent here and replies are read from here. */
  assigneePhone?: string;
  dueDate: string;
  priority: TaskPriority;
  status: TaskStatus;
  /** The secret in the employee's personal link. */
  token: string;
  createdAt: string;
  createdBy: Actor;
  createdByUsername?: string;
  /** The work project this task is under, if any. */
  projectId?: string;
  updatedAt: string;
  /** Mail state: the first email must reach the employee; reminders go out once per day when overdue. */
  mailSentAt: string | null;
  mailError: string;
  /** The same for WhatsApp. */
  waSentAt?: string | null;
  waError?: string;
  lastReminderOn: string;
  /** Message-IDs of mails already read, so a reply is never added twice. */
  seenMessageIds: string[];
  events: TaskEvent[];
};

const eventId = () => randomBytes(6).toString("hex");
export const newToken = () => randomBytes(24).toString("base64url");

export const taskTag = (taskId: string) => `[${taskId}]`;
/** The task a mail belongs to: its id in square brackets in the subject. */
export function taskIdFromSubject(subject: string): string | null {
  return /\[(T-\d{8}-\d{3,})\]/.exec(subject)?.[1] ?? null;
}

export const STATUS_LABEL: Record<TaskStatus, string> = {
  open: "Open",
  in_progress: "In progress",
  done: "Done — to check",
  closed: "Closed",
  cancelled: "Cancelled",
};

// --- reading a reply ---------------------------------------------------------------

const QUOTE_START = [
  /^on .{5,120} wrote:\s*$/i,
  /^-{2,}\s*original message\s*-{2,}/i,
  /^_{5,}\s*$/,
  /^from:\s.+/i,
  /^sent from my /i,
  /^get outlook for /i,
  /^في .{3,120} كتب/,
  /^من:\s.+/,
];
const DONE_WORDS = /^(?:done|completed?|finished|closed|تم|تمّ|منجز|انتهى|اكتمل)(?![\p{L}\p{N}])/iu;
const PROGRESS_WORDS = /^(?:started|in progress|working on it|on it|بدأت|جاري|قيد التنفيذ)(?![\p{L}\p{N}])/iu;

/** The new text of a reply (without the quoted mail below it) and the status it asks for, if any. */
export function readReply(raw: string): { text: string; status: TaskStatus | null } {
  const kept: string[] = [];
  for (const line of raw.replaceAll("\r\n", "\n").split("\n")) {
    const t = line.trim();
    if (QUOTE_START.some((r) => r.test(t)) || t.startsWith(">")) break;
    kept.push(line);
  }
  const text = kept.join("\n").trim().slice(0, 4000);
  const first = text.split("\n").find((l) => l.trim())?.trim() ?? "";
  const status: TaskStatus | null = DONE_WORDS.test(first) ? "done" : PROGRESS_WORDS.test(first) ? "in_progress" : null;
  return { text, status };
}

// --- records -----------------------------------------------------------------------

export type TaskInput = {
  title: string;
  description: string;
  assigneeName: string;
  assigneeEmail: string;
  assigneeUsername?: string;
  assigneePhone?: string;
  sendVia?: string;
  projectId?: string;
  dueDate: string;
  priority: string;
};

/** Digits with the country code; a leading 00 or + is dropped. Empty when there is no number. */
export function phoneDigits(value: string | undefined): string {
  const digits = (value ?? "").replaceAll(/\D/g, "");
  return digits.startsWith("00") ? digits.slice(2) : digits;
}

export function checkInput(input: TaskInput): string | null {
  if (input.title.trim().length < 3) return "Give the task a title.";
  if (!input.assigneeName.trim()) return "Who is the task for? Add the employee's name.";
  const email = input.assigneeEmail.trim();
  const phone = phoneDigits(input.assigneePhone);
  const via = (input.sendVia ?? (phone ? "whatsapp" : "email")) as SendVia;
  if (!(SEND_VIA as readonly string[]).includes(via)) return "Choose how to send the task.";
  if (viaWhatsapp({ sendVia: via }) && !phone) return "The employee needs a WhatsApp number to get the task on WhatsApp.";
  if (viaEmail({ sendVia: via }) && !email) return "The employee needs an email address to get the task by email.";
  if (email && !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)) return "The email address is not valid.";
  if (phone && (phone.length < 8 || phone.length > 15)) return "The WhatsApp number is not valid. Use the country code, e.g. 9715XXXXXXXX.";
  if (input.dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(input.dueDate)) return "The due date is not valid.";
  if (!(TASK_PRIORITIES as readonly string[]).includes(input.priority)) return "Choose a priority.";
  return null;
}

export async function createTask(files: FilesLike, input: TaskInput, actor: Actor, createdByUsername?: string): Promise<{ ok: true; task: Task } | { ok: false; error: string }> {
  const problem = checkInput(input);
  if (problem) return { ok: false, error: problem };
  const now = nowIso();
  const { record } = await createWithSequentialId<Task>(files, "tasks", "T", (taskId) => ({
    taskId,
    title: input.title.trim().slice(0, 200),
    description: input.description.trim().slice(0, 4000),
    assigneeName: input.assigneeName.trim().slice(0, 100),
    assigneeEmail: input.assigneeEmail.trim().toLowerCase(),
    ...(input.assigneeUsername ? { assigneeUsername: input.assigneeUsername } : {}),
    sendVia: (input.sendVia ?? (phoneDigits(input.assigneePhone) ? "whatsapp" : "email")) as SendVia,
    ...(phoneDigits(input.assigneePhone) ? { assigneePhone: phoneDigits(input.assigneePhone) } : {}),
    waSentAt: null,
    waError: "",
    dueDate: input.dueDate,
    priority: input.priority as TaskPriority,
    status: "open",
    token: newToken(),
    createdAt: now,
    createdBy: actor,
    ...(createdByUsername ? { createdByUsername } : {}),
    ...(input.projectId ? { projectId: input.projectId } : {}),
    updatedAt: now,
    mailSentAt: null,
    mailError: "",
    lastReminderOn: "",
    seenMessageIds: [],
    events: [{ id: eventId(), at: now, kind: "created", by: actor.name, text: `Task given to ${input.assigneeName.trim()}`, attachments: [], notify: false, notifiedAt: null }],
  }));
  return { ok: true, task: record };
}

export const getTask = (files: FilesLike, taskId: string) => (TASK_ID.test(taskId) ? getRecord<Task>(files, "tasks", taskId) : Promise.resolve(undefined));

export async function listTasks(files: FilesLike): Promise<Task[]> {
  const all = await listRecords<Task>(files, "tasks");
  return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function taskByToken(files: FilesLike, token: string): Promise<Task | undefined> {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return undefined;
  return (await listRecords<Task>(files, "tasks")).find((t) => t.token === token);
}

type Change = { ok: true; task: Task } | { ok: false; error: string };

/** The manager changes the status (close, reopen, cancel…). Not sent back to the manager on WhatsApp. */
export async function setStatus(files: FilesLike, taskId: string, status: TaskStatus, actor: Actor, note = ""): Promise<Change> {
  if (!(TASK_STATUSES as readonly string[]).includes(status)) return { ok: false, error: "Unknown status." };
  const out = await updateRecord<Task, Change>(files, "tasks", taskId, (t) => {
    const now = nowIso();
    const text = `${actor.name}: ${STATUS_LABEL[t.status]} → ${STATUS_LABEL[status]}${note ? " — " + note : ""}`;
    t.status = status;
    t.updatedAt = now;
    t.events.push({ id: eventId(), at: now, kind: "status", by: actor.name, text, attachments: [], notify: false, notifiedAt: null });
    return { value: t, result: { ok: true, task: t } };
  });
  return out;
}

/** The employee moves the task along (not started / in progress / done) from their page. The manager is told. */
export async function setStage(files: FilesLike, taskId: string, stage: TaskStatus, by: string, notify = true): Promise<Change> {
  if (stage !== "open" && stage !== "in_progress" && stage !== "done") return { ok: false, error: "Choose a stage." };
  return updateRecord<Task, Change>(files, "tasks", taskId, (t) => {
    if (t.status === "closed" || t.status === "cancelled") return { result: { ok: false, error: "This task is closed." } };
    if (t.status === stage) return { result: { ok: true, task: t } };
    const now = nowIso();
    t.events.push({ id: eventId(), at: now, kind: "status", by, text: `${by} moved the task: ${STATUS_LABEL[t.status]} → ${STATUS_LABEL[stage]}`, attachments: [], notify, notifiedAt: null });
    t.status = stage;
    t.updatedAt = now;
    return { value: t, result: { ok: true, task: t } };
  }) as Promise<Change>;
}

export async function addNote(files: FilesLike, taskId: string, text: string, actor: Actor): Promise<Change> {
  if (!text.trim()) return { ok: false, error: "Write the note first." };
  const out = await updateRecord<Task, Change>(files, "tasks", taskId, (t) => {
    const now = nowIso();
    t.updatedAt = now;
    t.events.push({ id: eventId(), at: now, kind: "note", by: actor.name, text: text.trim().slice(0, 4000), attachments: [], notify: false, notifiedAt: null });
    return { value: t, result: { ok: true, task: t } };
  });
  return out;
}

/** The task an employee's WhatsApp message is about: the one named by its code, else their newest unfinished task. */
export async function taskForPhone(files: FilesLike, phone: string, text: string): Promise<Task | undefined> {
  const digits = phoneDigits(phone);
  if (!digits) return undefined;
  const mine = (await listTasks(files)).filter((t) => t.assigneePhone === digits && (t.status === "open" || t.status === "in_progress"));
  const code = taskIdFromSubject(text);
  return (code && mine.find((t) => t.taskId === code)) || mine[0];
}

export type Incoming = {
  by: string;
  via: "email" | "link" | "whatsapp";
  text: string;
  /** Status the employee asked for (a clear “done” in the reply, or the Done button on the link). */
  status?: TaskStatus | null;
  files: { fileName: string; data: string }[];
  messageId?: string;
};

const cleanName = (n: string) => n.replaceAll(/[\\/:*?"<>|\u0000-\u001f]/g, "_").trim().slice(-200) || "file";

/** Adds an employee's reply (from the mailbox or the personal link) to the task. */
export async function addReply(files: FilesLike, taskId: string, incoming: Incoming): Promise<Change & { skipped?: string[] }> {
  const skipped: string[] = [];
  const stored: TaskFile[] = [];
  for (const f of incoming.files.slice(0, MAX_FILES_PER_REPLY)) {
    const fileName = cleanName(f.fileName);
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(f.data)) { skipped.push(`${fileName} could not be read`); continue; }
    const size = Buffer.byteLength(f.data, "base64");
    if (!size) { skipped.push(`${fileName} is empty`); continue; }
    if (size > MAX_PROOF_BYTES) { skipped.push(`${fileName} is larger than 20 MB`); continue; }
    const fileId = `TF-${randomBytes(12).toString("hex")}`;
    // Bytes first: a listed file can always be downloaded.
    await putRecord(files, "taskFiles", fileId, { taskId, data: f.data });
    stored.push({ fileId, fileName, size });
  }
  if (incoming.files.length > MAX_FILES_PER_REPLY) skipped.push(`only the first ${MAX_FILES_PER_REPLY} files were kept`);
  const text = incoming.text.trim();
  if (!text && !stored.length && !incoming.status) return { ok: false, error: "Write a message or add a file.", skipped };

  const out = await updateRecord<Task, Change>(files, "tasks", taskId, (t) => {
    if (incoming.messageId && t.seenMessageIds.includes(incoming.messageId)) return { result: { ok: false, error: "Already added." } };
    const now = nowIso();
    if (incoming.messageId) t.seenMessageIds = [...t.seenMessageIds, incoming.messageId].slice(-200);
    t.events.push({
      id: eventId(), at: now, kind: incoming.via === "email" ? "reply_email" : incoming.via === "whatsapp" ? "reply_whatsapp" : "reply_link", by: incoming.by,
      text: text || (stored.length ? "Sent proof" : ""), attachments: stored, notify: true, notifiedAt: null,
    });
    // A closed task is not reopened by a late reply; the manager sees it and decides.
    if (t.status === "open" || t.status === "in_progress") {
      const next: TaskStatus = incoming.status === "done" ? "done" : "in_progress";
      if (next !== t.status) {
        t.events.push({ id: eventId(), at: now, kind: "status", by: "Office", text: `${STATUS_LABEL[t.status]} → ${STATUS_LABEL[next]} (reply from ${incoming.by})`, attachments: [], notify: false, notifiedAt: null });
        t.status = next;
      }
    }
    t.updatedAt = now;
    return { value: t, result: { ok: true, task: t } };
  });
  return { ...out, skipped };
}

export async function readProof(files: FilesLike, taskId: string, fileId: string): Promise<{ fileName: string; bytes: Buffer } | null> {
  if (!TASK_ID.test(taskId) || !FILE_ID.test(fileId)) return null;
  const task = await getRecord<Task>(files, "tasks", taskId);
  const file = task?.events.flatMap((e) => e.attachments).find((a) => a.fileId === fileId);
  if (!task || !file) return null;
  const stored = await getRecord<{ taskId: string; data: string }>(files, "taskFiles", fileId);
  return stored && stored.taskId === taskId ? { fileName: file.fileName, bytes: Buffer.from(stored.data, "base64") } : null;
}

// --- WhatsApp to the manager ---------------------------------------------------------

export const isOverdue = (t: Task, today = isoDate()) => !!t.dueDate && t.dueDate < today && (t.status === "open" || t.status === "in_progress");

/** One message per task for everything that happened since the last one. Null when nothing is waiting. */
export function alertText(task: Task): string | null {
  const waiting = task.events.filter((e) => e.notify && !e.notifiedAt);
  if (!waiting.length) return null;
  const lines = [`📌 ${task.taskId} · ${task.title}`, `${task.assigneeName} — ${STATUS_LABEL[task.status]}`];
  for (const e of waiting) {
    const files = e.attachments.length ? ` 📎${e.attachments.length}` : "";
    lines.push(`• ${e.text.replaceAll(/\s+/g, " ").slice(0, 300)}${files}`);
  }
  if (task.status === "done") lines.push("✅ Marked done. Check the proof and close the task.");
  return lines.join("\n");
}

export async function markNotified(files: FilesLike, taskId: string, eventIds: string[]): Promise<void> {
  await updateRecord<Task, null>(files, "tasks", taskId, (t) => {
    const now = nowIso();
    for (const e of t.events) if (eventIds.includes(e.id)) e.notifiedAt = now;
    return { value: t, result: null };
  });
}

/** Morning summary for the manager: what is overdue, what waits for a check, what is open. */
export function digestText(tasks: Task[], today = isoDate()): string | null {
  const live = tasks.filter((t) => t.status !== "closed" && t.status !== "cancelled");
  if (!live.length) return null;
  const line = (t: Task) => `• ${t.taskId} ${t.title} — ${t.assigneeName}${t.dueDate ? ` (due ${t.dueDate})` : ""}`;
  const overdue = live.filter((t) => isOverdue(t, today));
  const check = live.filter((t) => t.status === "done");
  const rest = live.filter((t) => !overdue.includes(t) && !check.includes(t));
  const out = [`🗂 Tasks — ${today}`];
  if (check.length) out.push("", `✅ Done, waiting for your check (${check.length})`, ...check.map(line));
  if (overdue.length) out.push("", `⏰ Overdue (${overdue.length})`, ...overdue.map(line));
  if (rest.length) out.push("", `Open (${rest.length})`, ...rest.slice(0, 15).map(line), ...(rest.length > 15 ? [`…and ${rest.length - 15} more`] : []));
  return out.join("\n");
}
