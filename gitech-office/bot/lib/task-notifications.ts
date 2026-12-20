// The bell inside the portal: one small record per person per event, kept under
// portal/task-notes/<username>-<time>-<random>.json so one person's list is a prefix listing.

import { randomBytes } from "node:crypto";
import { type FilesLike } from "./store.ts";
import type { Task } from "./tasks.ts";
import { nowIso } from "./workflow.ts";

const scope = { scope: "deployment" as const };
const PREFIX = "portal/task-notes/";

export type TaskNote = { noteId: string; username: string; at: string; ms?: number; text: string; taskId?: string; projectId?: string; meetingId?: string; read: boolean };

let lastMs = 0;
/** Strictly increasing, so two notes made in the same millisecond still sort in the order they were made. */
const tick = () => (lastMs = Math.max(Date.now(), lastMs + 1));
const safe = (u: string) => u.replaceAll(/[^a-z0-9._-]/gi, "_");

export async function notify(files: FilesLike, usernames: (string | undefined)[], text: string, ref: { taskId?: string; projectId?: string; meetingId?: string } = {}): Promise<void> {
  const at = nowIso();
  for (const username of new Set(usernames.filter((u): u is string => !!u))) {
    const noteId = `${safe(username)}-${Date.now().toString(36)}-${randomBytes(3).toString("hex")}`;
    const note: TaskNote = { noteId, username, at, ms: tick(), text: text.slice(0, 300), ...ref, read: false };
    await files.write(`${PREFIX}${noteId}.json`, JSON.stringify(note), scope);
  }
}

/** What the latest reply said, to put in the alert: its words and how many files came with it. */
export function replyDetail(task: Task): string {
  const reply = [...task.events].reverse().find((e) => e.kind.startsWith("reply"));
  if (!reply) return "";
  const files = reply.attachments.length ? ` (${reply.attachments.length} file${reply.attachments.length > 1 ? "s" : ""})` : "";
  const words = reply.text.length > 140 ? `${reply.text.slice(0, 140)}…` : reply.text;
  return `: “${words}”${files}`;
}

/** Tell the people around a task (the one who made it and the one it is for) what happened, except whoever did it. */
export async function notifyTask(files: FilesLike, task: Task, actorUsername: string | undefined, text: string): Promise<void> {
  await notify(files, [task.createdByUsername, task.assigneeUsername].filter((u) => u !== actorUsername), text, { taskId: task.taskId, projectId: task.projectId });
}

/** The latest notes of one person, newest first, and how many are unread. */
export async function notesFor(files: FilesLike, username: string, limit = 30): Promise<{ unread: number; items: TaskNote[] }> {
  const entries = await files.list(`${PREFIX}${safe(username)}-`, scope);
  const notes: TaskNote[] = [];
  for (const e of entries.slice(-200)) {
    if (!e.path.endsWith(".json")) continue;
    const text = await files.read(e.path, scope);
    if (text) notes.push(JSON.parse(text) as TaskNote);
  }
  notes.sort((a, b) => (b.ms ?? 0) - (a.ms ?? 0) || b.at.localeCompare(a.at) || b.noteId.localeCompare(a.noteId));
  return { unread: notes.filter((n) => !n.read).length, items: notes.slice(0, limit) };
}

export async function markRead(files: FilesLike, username: string, ids?: string[]): Promise<void> {
  const { items } = await notesFor(files, username, 200);
  for (const n of items) {
    if (n.read || (ids && !ids.includes(n.noteId))) continue;
    await files.write(`${PREFIX}${n.noteId}.json`, JSON.stringify({ ...n, read: true }), scope);
  }
}
