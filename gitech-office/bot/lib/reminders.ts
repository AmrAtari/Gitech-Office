// Personal reminders: a person picks a date and time, on its own or about a task or a meeting.
// When it is due they get an alert in the portal and, if their WhatsApp number is saved, a
// message there. Only they see it. One JSON record each: portal/reminders/R-YYYYMMDD-NNN.json.

import { listUsers } from "./auth.ts";
import { createWithSequentialId, getRecord, listRecords, updateRecord, withLock, type FilesLike } from "./store.ts";
import { notify } from "./task-notifications.ts";
import { nowIso } from "./workflow.ts";

export type ReminderRef = { kind: "task" | "meeting"; id: string };
export type Reminder = {
  reminderId: string;
  username: string;
  text: string;
  /** The date and time as the person chose them, on their own clock. */
  date: string;
  time: string;
  /** The same moment as an instant; this is what decides when it is due. */
  at: string;
  ref: ReminderRef | null;
  firedAt: string | null;
  waPending: boolean;
  waAttempts: number;
  waError: string;
  cancelled: boolean;
  createdAt: string;
};
export type ReminderInput = { text: string; date: string; time: string; at: string; ref: ReminderRef | null };

/** One pass a minute, so WhatsApp is retried for about half an hour. */
const WA_TRIES = 30;

export async function createReminder(files: FilesLike, input: ReminderInput, username: string, now = Date.now()): Promise<{ ok: true; reminder: Reminder } | { ok: false; error: string }> {
  const text = input.text.trim();
  if (!text) return { ok: false, error: "Write what to remind you about." };
  const local = Date.parse(`${input.date}T${input.time}:00Z`);
  const at = Date.parse(input.at);
  // No time zone is more than 14 hours from UTC, so a larger gap means the two do not match.
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(input.time) || !Number.isFinite(local) || !Number.isFinite(at) || Math.abs(local - at) > 14 * 3600_000) {
    return { ok: false, error: "Choose the date and the time." };
  }
  if (at < now - 60_000) return { ok: false, error: "That time has already passed." };
  const { record } = await createWithSequentialId<Reminder>(files, "reminders", "R", (reminderId) => ({
    reminderId, username, text: text.slice(0, 200), date: input.date, time: input.time, at: new Date(at).toISOString(), ref: input.ref,
    firedAt: null, waPending: false, waAttempts: 0, waError: "", cancelled: false, createdAt: nowIso(),
  }));
  return { ok: true, reminder: record };
}

/** This person's reminders, soonest first. Deleted ones are left out. */
export async function remindersFor(files: FilesLike, username: string): Promise<Reminder[]> {
  return (await listRecords<Reminder>(files, "reminders"))
    .filter((r) => !r.cancelled && r.username === username)
    .sort((a, b) => a.at.localeCompare(b.at));
}

export async function cancelReminder(files: FilesLike, reminderId: string, username: string): Promise<{ ok: boolean; error?: string }> {
  const missing = { ok: false, error: "Reminder not found." };
  if (!/^R-\d{8}-\d{3,}$/.test(reminderId)) return missing;
  const out = await updateRecord<Reminder, { ok: boolean; error?: string }>(files, "reminders", reminderId, (r) => {
    if (r.username !== username) return { result: missing };
    r.cancelled = true;
    return { value: r, result: { ok: true } };
  });
  return out.ok ? out : missing;
}

/** A reminder about a meeting that was cancelled or that the person refused, or a task that is closed or cancelled, is not sent. */
async function stillWanted(files: FilesLike, ref: ReminderRef | null, username: string): Promise<boolean> {
  if (!ref) return true;
  if (ref.kind === "meeting") {
    const m = await getRecord<{ cancelled: boolean; responses?: Record<string, string> }>(files, "meetings", ref.id);
    return !m?.cancelled && m?.responses?.[username] !== "declined";
  }
  const status = (await getRecord<{ status: string }>(files, "tasks", ref.id))?.status;
  return status !== "closed" && status !== "cancelled";
}

type SendText = (to: string, text: string) => Promise<{ ok: boolean; error?: string }>;

export async function sendDueReminders(files: FilesLike, send: SendText, now = Date.now()): Promise<{ alerted: number; whatsappSent: number }> {
  return withLock("reminders:send", async () => {
    const result = { alerted: 0, whatsappSent: 0 };
    const users = await listUsers(files);
    const save = (id: string, change: Partial<Reminder>) =>
      updateRecord<Reminder, null>(files, "reminders", id, (r) => ({ value: { ...r, ...change }, result: null }));
    for (const r of await listRecords<Reminder>(files, "reminders")) {
      if (r.cancelled || Date.parse(r.at) > now || (r.firedAt && !r.waPending)) continue;
      const user = users.find((u) => u.username === r.username && !u.disabled);
      if (!user || !(await stillWanted(files, r.ref, r.username))) {
        await save(r.reminderId, { cancelled: true });
        continue;
      }
      if (!r.firedAt) {
        await notify(files, [r.username], `⏰ Reminder: ${r.text}`, r.ref?.kind === "task" ? { taskId: r.ref.id } : r.ref ? { meetingId: r.ref.id } : {});
        await save(r.reminderId, { firedAt: new Date(now).toISOString(), waPending: Boolean(user.phone) });
        result.alerted++;
      }
      if (!user.phone) continue;
      const sent = await send(user.phone, `⏰ Reminder: ${r.text}\n${r.date} ${r.time}`);
      if (sent.ok) {
        await save(r.reminderId, { waPending: false, waError: "" });
        result.whatsappSent++;
      } else {
        await save(r.reminderId, { waAttempts: r.waAttempts + 1, waPending: r.waAttempts + 1 < WA_TRIES, waError: (sent.error ?? "not sent").slice(0, 300) });
      }
    }
    return result;
  });
}
