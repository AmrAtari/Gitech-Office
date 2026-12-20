// Task manager: reading replies, status changes, proof files, WhatsApp alerts to the manager.
import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import type { FilesLike } from "../bot/lib/store.ts";
import { addReply, alertText, createTask, digestText, getTask, listTasks, markNotified, readProof, readReply, setStage, setStatus, taskByToken, taskIdFromSubject, type TaskInput } from "../bot/lib/tasks.ts";
import { mailBody } from "../bot/lib/tasks-mail.ts";
import { canManage, canSee, isBoss } from "../bot/lib/tasks.ts";
import { createTaskProject, editTaskProject, memberIds, ownedIds, projectsFor } from "../bot/lib/task-projects.ts";
import { markRead, notesFor, notify, notifyTask } from "../bot/lib/task-notifications.ts";
import { assignmentText, handleEmployeeMessage, remindEmployee, sendTaskWhatsapps } from "../bot/lib/tasks-whatsapp.ts";
import { cleanPhone } from "../bot/lib/auth.ts";

class MemoryFiles implements FilesLike {
  data = new Map<string, string>();
  async read(path: string) { return this.data.get(path); }
  async write(path: string, text: string) { this.data.set(path, text); }
  async list(prefix = "") { return [...this.data.keys()].filter((k) => k.startsWith(prefix)).sort().map((path) => ({ path })); }
  async exists(path: string) { return this.data.has(path); }
}

const manager = { name: "Head Manager", role: "manager" as const };
const input: TaskInput = { title: "Send the handover form", description: "Tower A", assigneeName: "Sara", assigneeEmail: "Sara@Company.com", dueDate: "2026-12-20", priority: "high" };
let files: MemoryFiles;
beforeEach(() => { files = new MemoryFiles(); });

describe("reading a reply", () => {
  it("drops the quoted mail and finds DONE", () => {
    const r = readReply("Done, signed copy attached.\n\nOn Thu, 17 Dec 2026 at 09:00, GITECH Tasks <t@x.com> wrote:\n> You have a new task");
    assert.equal(r.text, "Done, signed copy attached.");
    assert.equal(r.status, "done");
  });
  it("reads Arabic done and keeps ordinary replies as progress-neutral", () => {
    assert.equal(readReply("تم الانتهاء").status, "done");
    assert.equal(readReply("I will send it tomorrow").status, null);
    assert.equal(readReply("From: manager\nstuff").text, "");
  });
  it("finds the task id in a subject, also after Re:", () => {
    assert.equal(taskIdFromSubject("RE: [T-20261217-001] Send the form"), "T-20261217-001");
    assert.equal(taskIdFromSubject("Hello"), null);
  });
});

describe("tasks", () => {
  it("creates a task with a personal token and a lower-case email", async () => {
    const r = await createTask(files, input, manager);
    assert.ok(r.ok);
    assert.match(r.task.taskId, /^T-\d{8}-001$/);
    assert.equal(r.task.assigneeEmail, "sara@company.com");
    assert.equal((await taskByToken(files, r.task.token))?.taskId, r.task.taskId);
    assert.equal(await taskByToken(files, "x".repeat(30)), undefined);
  });
  it("refuses a task with no valid email or title", async () => {
    assert.equal((await createTask(files, { ...input, assigneeEmail: "sara" }, manager)).ok, false);
    assert.equal((await createTask(files, { ...input, title: " " }, manager)).ok, false);
  });
  it("a reply with a proof file moves the task on, queues a WhatsApp alert and keeps the file", async () => {
    const { task } = (await createTask(files, input, manager)) as { task: { taskId: string } };
    const data = Buffer.from("proof").toString("base64");
    const r = await addReply(files, task.taskId, { by: "Sara", via: "email", text: "Done, see photo", status: "done", files: [{ fileName: "photo.jpg", data }], messageId: "<m1>" });
    assert.ok(r.ok);
    const t = (await getTask(files, task.taskId))!;
    assert.equal(t.status, "done");
    const text = alertText(t)!;
    assert.match(text, /Done, see photo/);
    assert.match(text, /📎1/);
    const file = t.events.flatMap((e) => e.attachments)[0]!;
    assert.equal((await readProof(files, task.taskId, file.fileId))?.bytes.toString(), "proof");
    // Once sent, nothing is waiting any more.
    await markNotified(files, task.taskId, t.events.filter((e) => e.notify).map((e) => e.id));
    assert.equal(alertText((await getTask(files, task.taskId))!), null);
  });
  it("the same mail is never added twice", async () => {
    const { task } = (await createTask(files, input, manager)) as { task: { taskId: string } };
    const again = { by: "Sara", via: "email" as const, text: "ok", files: [], messageId: "<m1>" };
    assert.ok((await addReply(files, task.taskId, again)).ok);
    assert.equal((await addReply(files, task.taskId, again)).ok, false);
    assert.equal((await getTask(files, task.taskId))!.events.filter((e) => e.kind === "reply_email").length, 1);
  });
  it("a plain reply puts the task in progress, and a late reply does not reopen a closed task", async () => {
    const { task } = (await createTask(files, input, manager)) as { task: { taskId: string } };
    await addReply(files, task.taskId, { by: "Sara", via: "link", text: "Started", files: [] });
    assert.equal((await getTask(files, task.taskId))!.status, "in_progress");
    await setStatus(files, task.taskId, "closed", manager);
    await addReply(files, task.taskId, { by: "Sara", via: "link", text: "One more thing", status: "done", files: [] });
    assert.equal((await getTask(files, task.taskId))!.status, "closed");
  });
  it("skips a file that is not valid base64 or is empty, but keeps the message", async () => {
    const { task } = (await createTask(files, input, manager)) as { task: { taskId: string } };
    const r = await addReply(files, task.taskId, { by: "Sara", via: "link", text: "hi", files: [{ fileName: "a.txt", data: "!!!" }, { fileName: "b.txt", data: "" }] });
    assert.ok(r.ok);
    assert.equal(r.skipped?.length, 2);
  });
  it("a file of one task cannot be read through another task", async () => {
    const a = (await createTask(files, input, manager)) as { task: { taskId: string } };
    const b = (await createTask(files, input, manager)) as { task: { taskId: string } };
    await addReply(files, a.task.taskId, { by: "Sara", via: "link", text: "x", files: [{ fileName: "f.txt", data: Buffer.from("s").toString("base64") }] });
    const fileId = (await getTask(files, a.task.taskId))!.events.flatMap((e) => e.attachments)[0]!.fileId;
    assert.equal(await readProof(files, b.task.taskId, fileId), null);
  });
});

describe("what the manager receives", () => {
  it("the morning summary lists done, overdue and open tasks, and skips closed ones", async () => {
    await createTask(files, input, manager);
    await createTask(files, { ...input, title: "Second job", dueDate: "2026-12-30" }, manager);
    const closed = (await createTask(files, { ...input, title: "Old job" }, manager)) as { task: { taskId: string } };
    await setStatus(files, closed.task.taskId, "closed", manager);
    const text = digestText(await listTasks(files), "2026-12-25")!;
    assert.match(text, /Overdue \(1\)/);
    assert.match(text, /Open \(1\)/);
    assert.doesNotMatch(text, /Old job/);
    assert.equal(digestText([], "2026-12-25"), null);
  });
  it("the task email carries the id in the subject, the link and how to reply", async () => {
    const { task } = (await createTask(files, input, manager)) as { task: Parameters<typeof mailBody>[0] };
    const m = mailBody(task, "https://x.example/t?k=1", false);
    assert.match(m.subject, /^\[T-\d{8}-001\] Send the handover form$/);
    assert.match(m.text, /Start your reply with DONE/);
    assert.match(m.html, /https:\/\/x\.example\/t\?k=1/);
    assert.match(mailBody(task, "", true).subject, /Reminder:/);
  });
});

describe("tasks on WhatsApp", () => {
  const phoneInput: TaskInput = { ...input, assigneeEmail: "", assigneePhone: "00971 50 123 4567" };
  const sent: { to: string; text: string }[] = [];
  const send = async (to: string, text: string) => { sent.push({ to, text }); return { ok: true }; };
  beforeEach(() => { sent.length = 0; });

  it("a task needs a WhatsApp number or an email, and the number is kept as digits", async () => {
    assert.equal((await createTask(files, { ...input, assigneeEmail: "" }, manager)).ok, false);
    const r = await createTask(files, phoneInput, manager);
    assert.ok(r.ok);
    assert.equal(r.task.assigneePhone, "971501234567");
    assert.equal(cleanPhone("+971 50 123 4567"), "971501234567");
    assert.equal(cleanPhone("12"), null);
  });
  it("sends a new task once, with the code and how to reply, and a reminder only when overdue", async () => {
    await createTask(files, phoneInput, manager);
    assert.equal((await sendTaskWhatsapps(files, "2026-12-17", send)).sent, 1);
    assert.equal(sent[0]!.to, "971501234567");
    assert.match(sent[0]!.text, /\[T-\d{8}-001\]/);
    assert.match(sent[0]!.text, /Start your reply with DONE/);
    assert.equal((await sendTaskWhatsapps(files, "2026-12-18", send)).sent, 0);
    assert.equal((await sendTaskWhatsapps(files, "2026-12-25", send)).sent, 1);
    assert.match(sent[1]!.text, /Reminder/);
    assert.equal((await sendTaskWhatsapps(files, "2026-12-25", send)).sent, 0);
  });
  it("keeps the task waiting when WhatsApp is down", async () => {
    const r = (await createTask(files, phoneInput, manager)) as { task: { taskId: string } };
    const down = await sendTaskWhatsapps(files, "2026-12-17", async () => ({ ok: false, error: "WhatsApp is not linked" }));
    assert.equal(down.sent, 0);
    assert.equal((await getTask(files, r.task.taskId))!.waSentAt, null);
    assert.equal((await sendTaskWhatsapps(files, "2026-12-17", send)).sent, 1);
  });
  it("the employee's answer with a photo goes into the task and the manager's alert is queued", async () => {
    const r = (await createTask(files, phoneInput, manager)) as { task: { taskId: string } };
    const photo = [{ fileName: "photo.jpg", data: Buffer.from("img").toString("base64") }];
    const acks: string[] = [];
    const ok = await handleEmployeeMessage(files, { from: "971501234567", text: "DONE, quotation sent", messageId: "wa1", files: photo }, async (_to, t) => { acks.push(t); return { ok: true }; });
    assert.equal(ok, true);
    const t = (await getTask(files, r.task.taskId))!;
    assert.equal(t.status, "done");
    assert.equal(t.events.at(-2)!.kind, "reply_whatsapp");
    assert.match(alertText(t)!, /quotation sent.*📎1|📎1/s);
    assert.equal(acks.length, 1);
    // The same message delivered twice is not added twice.
    assert.equal(await handleEmployeeMessage(files, { from: "971501234567", text: "DONE, quotation sent", messageId: "wa1", files: [] }, async () => ({ ok: true })), false);
  });
  it("ignores a number with no unfinished task, and picks the task named by its code", async () => {
    assert.equal(await handleEmployeeMessage(files, { from: "971509999999", text: "hello", messageId: "x", files: [] }, async () => ({ ok: true })), false);
    const a = (await createTask(files, phoneInput, manager)) as { task: { taskId: string } };
    const b = (await createTask(files, { ...phoneInput, title: "Second" }, manager)) as { task: { taskId: string } };
    await handleEmployeeMessage(files, { from: "971501234567", text: `[${a.task.taskId}] working on it`, messageId: "y", files: [] }, async () => ({ ok: true }));
    assert.equal((await getTask(files, a.task.taskId))!.events.filter((e) => e.kind === "reply_whatsapp").length, 1);
    assert.equal((await getTask(files, b.task.taskId))!.events.filter((e) => e.kind === "reply_whatsapp").length, 0);
    assert.match(assignmentText((await getTask(files, b.task.taskId))!, "https://x/y", false), /Or open your task page: https:\/\/x\/y/);
  });
});

describe("the manager's flow: send by, stages, remind", () => {
  const phoneInput: TaskInput = { ...input, assigneeEmail: "", assigneePhone: "971501234567" };
  const okMail = async () => ({ ok: true });

  it("sending by email needs an email, sending by WhatsApp needs a number", async () => {
    assert.equal((await createTask(files, { ...phoneInput, sendVia: "email" }, manager)).ok, false);
    assert.equal((await createTask(files, { ...input, assigneePhone: "", sendVia: "whatsapp" }, manager)).ok, false);
    assert.ok((await createTask(files, { ...input, assigneePhone: "971501234567", sendVia: "both" }, manager)).ok);
  });
  it("a task sent by email is not sent on WhatsApp", async () => {
    await createTask(files, { ...input, assigneePhone: "971501234567", sendVia: "email" }, manager);
    const sent: string[] = [];
    await sendTaskWhatsapps(files, "2026-12-17", async (to) => { sent.push(to); return { ok: true }; });
    assert.equal(sent.length, 0);
  });
  it("the employee moves the stage, the manager's alert is queued, and a closed task cannot be moved", async () => {
    const r = (await createTask(files, phoneInput, manager)) as { task: { taskId: string } };
    assert.ok((await setStage(files, r.task.taskId, "in_progress", "Sara")).ok);
    assert.ok((await setStage(files, r.task.taskId, "done", "Sara")).ok);
    const t = (await getTask(files, r.task.taskId))!;
    assert.equal(t.status, "done");
    assert.match(alertText(t)!, /In progress → Done/);
    assert.equal((await setStage(files, r.task.taskId, "cancelled" as never, "Sara")).ok, false);
    await setStatus(files, r.task.taskId, "closed", manager);
    assert.equal((await setStage(files, r.task.taskId, "in_progress", "Sara")).ok, false);
  });
  it("Remind sends one message, records it, and refuses a second one within ten minutes", async () => {
    const r = (await createTask(files, phoneInput, manager)) as { task: { taskId: string } };
    const sent: string[] = [];
    const send = async (_to: string, text: string) => { sent.push(text); return { ok: true }; };
    const first = await remindEmployee(files, r.task.taskId, "Head Manager", send, okMail);
    assert.ok(first.ok);
    assert.match(sent[0]!, /Please try to finish this task/);
    assert.equal((await remindEmployee(files, r.task.taskId, "Head Manager", send, okMail)).ok, false);
    assert.equal(sent.length, 1);
  });
  it("Remind says so when WhatsApp fails and sends nothing else", async () => {
    const r = (await createTask(files, phoneInput, manager)) as { task: { taskId: string } };
    const out = await remindEmployee(files, r.task.taskId, "Head Manager", async () => ({ ok: false, error: "not linked" }), okMail);
    assert.equal(out.ok, false);
    assert.match((out as { error: string }).error, /not linked/);
    assert.equal((await getTask(files, r.task.taskId))!.lastRemindAt, undefined);
  });
});

describe("who can see and manage a task", () => {
  const phoneInput: TaskInput = { ...input, assigneeEmail: "", assigneePhone: "971501234567", assigneeUsername: "sara" };
  it("Admin and Manager see everything; others see what is theirs or what they made", async () => {
    const made = await createTask(files, phoneInput, { name: "Omar", role: "technician" }, "omar");
    assert.ok(made.ok);
    const t = made.task;
    assert.equal(canSee({ username: "sara", role: "maintenance" }, t), true);
    assert.equal(canSee({ username: "omar", role: "technician" }, t), true);
    assert.equal(canSee({ username: "lina", role: "projects" }, t), false);
    assert.equal(canSee({ username: "boss", role: "manager" }, t), true);
    assert.equal(isBoss({ username: "x", role: "admin" }), true);
  });
  it("only Admin, Manager and the maker can close or remind; the person it is for cannot", async () => {
    const made = await createTask(files, phoneInput, { name: "Omar", role: "technician" }, "omar");
    assert.ok(made.ok);
    assert.equal(canManage({ username: "omar", role: "technician" }, made.task), true);
    assert.equal(canManage({ username: "sara", role: "maintenance" }, made.task), false);
    assert.equal(canManage({ username: "boss", role: "manager" }, made.task), true);
  });
  it("a move by someone who is not Admin or Manager is queued for the manager, a boss's own move is not", async () => {
    const made = (await createTask(files, phoneInput, manager, "boss")) as { task: { taskId: string } };
    await setStage(files, made.task.taskId, "in_progress", "Head Manager", false);
    assert.equal(alertText((await getTask(files, made.task.taskId))!), null);
    await setStage(files, made.task.taskId, "done", "Sara", true);
    assert.match(alertText((await getTask(files, made.task.taskId))!)!, /Sara moved the task/);
  });
});

describe("work projects and the bell", () => {
  const omar = { username: "omar", name: "Omar", role: "technician" };
  const sara = { username: "sara", name: "Sara", role: "maintenance" };
  const lina = { username: "lina", name: "Lina", role: "projects" };

  it("a project has its owner as a member, and members see every task in it", async () => {
    const p = await createTaskProject(files, { name: "Office move", members: ["sara"] }, omar);
    assert.ok(p.ok);
    assert.deepEqual(p.project.members.sort(), ["omar", "sara"]);
    const t = await createTask(files, { ...input, assigneeEmail: "", assigneePhone: "971501234567", assigneeUsername: "omar", projectId: p.project.projectId }, { name: "Omar", role: "technician" }, "omar");
    assert.ok(t.ok);
    const forSara = memberIds(await projectsFor(files, sara), sara);
    assert.equal(canSee(sara, t.task, forSara), true);
    assert.equal(canSee(lina, t.task, memberIds(await projectsFor(files, lina), lina)), false);
    assert.equal(canSee({ username: "boss", role: "manager" }, t.task), true);
  });
  it("only the owner, Admin or Manager manage the project's tasks; a plain member does not", async () => {
    const p = (await createTaskProject(files, { name: "Q1 tenders", members: ["sara", "lina"] }, omar)) as { project: { projectId: string } };
    const t = (await createTask(files, { ...input, assigneeEmail: "", assigneePhone: "971501234567", assigneeUsername: "lina", projectId: p.project.projectId }, { name: "Sara", role: "maintenance" }, "sara")) as { task: Parameters<typeof canManage>[1] };
    const owned = (u: typeof omar) => async () => ownedIds(await projectsFor(files, u), u);
    assert.equal(canManage(omar, t.task, await owned(omar)()), true);
    assert.equal(canManage(lina, t.task, await owned(lina)()), false);
    assert.equal(canManage(sara, t.task, await owned(sara)()), true, "the maker can");
  });
  it("adding members reports who is new, and a project needs a name", async () => {
    const p = (await createTaskProject(files, { name: "Audit" }, omar)) as { project: { projectId: string } };
    const r = await editTaskProject(files, p.project.projectId, { members: ["omar", "sara"] });
    assert.ok(r.ok);
    assert.deepEqual(r.added, ["sara"]);
    assert.equal((await createTaskProject(files, { name: " " }, omar)).ok, false);
  });
  it("notifications go to the right people, not to whoever did it, and can be marked read", async () => {
    const made = (await createTask(files, { ...input, assigneeEmail: "", assigneePhone: "971501234567", assigneeUsername: "sara" }, { name: "Omar", role: "technician" }, "omar")) as { task: Parameters<typeof notifyTask>[1] };
    await notifyTask(files, made.task, "sara", "Sara moved it");
    assert.equal((await notesFor(files, "omar")).unread, 1);
    assert.equal((await notesFor(files, "sara")).unread, 0);
    await notify(files, ["omar"], "Another one");
    const list = await notesFor(files, "omar");
    assert.equal(list.unread, 2);
    assert.equal(list.items[0]!.text, "Another one");
    await markRead(files, "omar");
    assert.equal((await notesFor(files, "omar")).unread, 0);
  });
});
