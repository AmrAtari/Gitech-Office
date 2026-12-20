// What the office sends on its own, checked every minute:
//   1. an hour before a meeting, a reminder to its organiser and everyone who accepted,
//   2. each morning, each person's day: meetings, tasks due and overdue, invitations to answer.
// Each is an alert in the portal and, when the person's number is saved, a WhatsApp message.

import { listUsers } from "./auth.ts";
import { span, type Meeting } from "./meetings.ts";
import { businessTimeZone } from "./model.ts";
import { isoDate, listRecords, updateRecord, withLock, type FilesLike } from "./store.ts";
import { notify } from "./task-notifications.ts";
import { isOverdue, listTasks, TASK_ROLES } from "./tasks.ts";

export const MEETING_LEAD_MINUTES = 60;
const STATE_PATH = "portal/morning-state.json";
const scope = { scope: "deployment" as const };
type SendText = (to: string, text: string) => Promise<{ ok: boolean; error?: string }>;

const clock = (at: number) => new Intl.DateTimeFormat("en-GB", { timeZone: businessTimeZone(), hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(at);
const people = async (files: FilesLike) => (await listUsers(files)).filter((u) => !u.disabled && u.username !== "system");

export async function sendMeetingReminders(files: FilesLike, send: SendText, now = Date.now()): Promise<{ meetingAlerts: number; meetingWhatsapps: number }> {
  return withLock("meeting-reminders:send", async () => {
    const result = { meetingAlerts: 0, meetingWhatsapps: 0 };
    const users = await people(files);
    const mark = (id: string, key: "alerted" | "waReminded", username: string) =>
      updateRecord<Meeting, null>(files, "meetings", id, (m) => ({ value: { ...m, [key]: [...(m[key] ?? []), username] }, result: null }));
    for (const m of await listRecords<Meeting>(files, "meetings")) {
      const when = span(m);
      if (m.cancelled || !when || now >= when[0] || now < when[0] - MEETING_LEAD_MINUTES * 60_000) continue;
      const going = new Set([m.createdByUsername, ...m.people.filter((u) => m.responses?.[u] === "accepted")]);
      for (const user of users.filter((u) => going.has(u.username))) {
        const text = `⏰ Meeting at ${clock(when[0])}: ${m.title}`;
        if (!m.alerted?.includes(user.username)) {
          await notify(files, [user.username], text, { meetingId: m.meetingId });
          await mark(m.meetingId, "alerted", user.username);
          result.meetingAlerts++;
        }
        // Retried every minute until the meeting starts.
        if (user.phone && !m.waReminded?.includes(user.username) && (await send(user.phone, text)).ok) {
          await mark(m.meetingId, "waReminded", user.username);
          result.meetingWhatsapps++;
        }
      }
    }
    return result;
  });
}

type MorningState = { day: string; alerted: string[]; done: string[] };

/** Sent from GITECH_MORNING_HOUR (default 8, "off" to stop) until noon, so starting the office at night sends nothing. */
export async function sendMorningSummaries(files: FilesLike, send: SendText, now = Date.now()): Promise<{ summaries: number }> {
  return withLock("morning:send", async () => {
    const result = { summaries: 0 };
    const setting = process.env.GITECH_MORNING_HOUR?.trim() || "8";
    const hour = Number(clock(now).slice(0, 2));
    if (setting === "off" || !(hour >= Number(setting) && hour < 12)) return result;
    const today = isoDate(new Date(now));
    let state: MorningState = { day: today, alerted: [], done: [] };
    try {
      const saved = JSON.parse((await files.read(STATE_PATH, scope)) ?? "null") as MorningState | null;
      if (saved?.day === today) state = saved;
    } catch { /* start the day again */ }
    const meetings = (await listRecords<Meeting>(files, "meetings")).filter((m) => !m.cancelled);
    const tasks = (await listTasks(files)).filter((t) => t.status === "open" || t.status === "in_progress");
    for (const user of await people(files)) {
      const u = user.username;
      if (state.done.includes(u) || !(TASK_ROLES as readonly string[]).includes(user.role)) continue;
      const todays = meetings
        .flatMap((m) => {
          const when = span(m);
          const mine = m.createdByUsername === u || (m.people.includes(u) && m.responses?.[u] !== "declined");
          return mine && (when ? isoDate(new Date(when[0])) : m.date) === today ? [{ start: when?.[0] ?? 0, line: `• ${when ? clock(when[0]) + " " : ""}${m.title}` }] : [];
        })
        .sort((a, b) => a.start - b.start);
      const own = tasks.filter((t) => t.assigneeUsername === u);
      const due = own.filter((t) => t.dueDate === today), late = own.filter((t) => isOverdue(t, today));
      const unanswered = meetings.filter((m) => m.createdByUsername !== u && m.people.includes(u) && !m.responses?.[u] && m.date >= today).length;
      const lines = [
        todays.length ? `Meetings today:\n${todays.map((x) => x.line).join("\n")}` : "",
        due.length ? `Due today:\n${due.map((t) => `• ${t.title}`).join("\n")}` : "",
        late.length ? `Overdue: ${late.length}\n${late.slice(0, 5).map((t) => `• ${t.title}`).join("\n")}` : "",
        unanswered ? `Meeting invitations to answer: ${unanswered}` : "",
      ].filter(Boolean);
      if (lines.length) {
        if (!state.alerted.includes(u)) {
          await notify(files, [u], `☀ Your day: ${todays.length} meetings, ${due.length} due, ${late.length} overdue, ${unanswered} invitations to answer`);
          state.alerted.push(u);
        }
        if (user.phone && !(await send(user.phone, `☀ Good morning ${user.name}\n\n${lines.join("\n\n")}`)).ok) continue; // tried again next minute
        result.summaries++;
      }
      state.done.push(u);
    }
    await files.write(STATE_PATH, JSON.stringify(state), scope);
    return result;
  });
}
