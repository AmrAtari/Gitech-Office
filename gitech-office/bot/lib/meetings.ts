// Meetings on the task timeline: a date, a time and the people invited. Only the
// organiser and the people invited see one (Admin and Manager see all). One JSON
// record per meeting: portal/meetings/M-YYYYMMDD-NNN.json.

import { createWithSequentialId, listRecords, updateRecord, type FilesLike } from "./store.ts";
import { nowIso } from "./workflow.ts";

export type Meeting = {
  meetingId: string;
  title: string;
  note: string;
  date: string;
  time: string;
  people: string[];
  createdByUsername: string;
  createdByName: string;
  createdAt: string;
  cancelled: boolean;
  /** Each invited person's answer. Nobody listed here has answered yet; meetings made before answers have none. */
  responses?: Record<string, MeetingAnswer>;
  /** When it starts, as an instant taken from the organiser's device; `date` and `time` are what they chose there. */
  at?: string;
  minutes?: number;
  /** Who was already reminded before it starts, in the portal and on WhatsApp. */
  alerted?: string[];
  waReminded?: string[];
};
export const DEFAULT_MINUTES = 60;
/** Start and end in milliseconds; none without a time. Older meetings are read on the office computer's clock. */
export function span(m: { date: string; time: string; at?: string; minutes?: number }): [number, number] | null {
  if (!m.time) return null;
  const start = m.at ? Date.parse(m.at) : Date.parse(`${m.date}T${m.time}:00`);
  return Number.isFinite(start) ? [start, start + (m.minutes || DEFAULT_MINUTES) * 60_000] : null;
}
export type MeetingAnswer = "accepted" | "declined";
export type MeetingInput = { title: string; note: string; date: string; time: string; people: string[]; at?: string; minutes?: number };
type Result = { ok: true; meeting: Meeting } | { ok: false; error: string };

export async function createMeeting(files: FilesLike, input: MeetingInput, organiser: { username: string; name: string }, known: ReadonlySet<string>): Promise<Result> {
  const title = input.title.trim();
  if (title.length < 3) return { ok: false, error: "Give the meeting a title." };
  const day = new Date(`${input.date}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== input.date) return { ok: false, error: "Choose the date." };
  if (input.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(input.time)) return { ok: false, error: "Choose a valid time." };
  const minutes = input.minutes ?? DEFAULT_MINUTES;
  if (!Number.isInteger(minutes) || minutes < 5 || minutes > 12 * 60) return { ok: false, error: "Choose how long it takes." };
  // No time zone is more than 14 hours from UTC, so a larger gap means the instant and the chosen time do not match.
  if (input.at && !(Math.abs(Date.parse(input.at) - Date.parse(`${input.date}T${input.time}:00Z`)) <= 14 * 3600_000)) return { ok: false, error: "Choose a valid time." };
  const at = span({ date: input.date, time: input.time, at: input.at });
  const people = [...new Set(input.people)].filter((u) => known.has(u));
  if (!people.length) return { ok: false, error: "Choose who is invited." };
  const { record } = await createWithSequentialId<Meeting>(files, "meetings", "M", (meetingId) => ({
    meetingId,
    title: title.slice(0, 200),
    note: input.note.trim().slice(0, 2000),
    date: input.date,
    time: input.time,
    ...(at ? { at: new Date(at[0]).toISOString() } : {}),
    minutes,
    people,
    createdByUsername: organiser.username,
    createdByName: organiser.name,
    createdAt: nowIso(),
    cancelled: false,
  }));
  return { ok: true, meeting: record };
}

/** The meetings this person takes part in; `all` for Admin and Manager. Cancelled ones are left out. */
export async function meetingsFor(files: FilesLike, username: string, all: boolean): Promise<Meeting[]> {
  return (await listRecords<Meeting>(files, "meetings"))
    .filter((m) => !m.cancelled && (all || m.createdByUsername === username || m.people.includes(username)))
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
}

const takesPart = (m: Meeting, username: string) =>
  m.createdByUsername === username || (m.people.includes(username) && m.responses?.[username] !== "declined");
const overlaps = (a: [number, number], b: [number, number] | null) => !!b && a[0] < b[1] && b[0] < a[1];

/** Another meeting this person has that runs at the same time as this one. One they refused does not count. */
export function clashFor(meeting: Meeting, all: Meeting[], username: string): Meeting | undefined {
  const mine = span(meeting);
  return mine ? all.find((m) => m.meetingId !== meeting.meetingId && !m.cancelled && takesPart(m, username) && overlaps(mine, span(m))) : undefined;
}

/** Who is busy at a proposed time, and the next start (half-hour steps, ending by `until`) when everybody is free. */
export function freeTime(all: Meeting[], people: string[], at: number, minutes: number, until: number): { busy: string[]; next: string | null } {
  const busyAt = (start: number) => people.filter((u) => all.some((m) => !m.cancelled && takesPart(m, u) && overlaps([start, start + minutes * 60_000], span(m))));
  const busy = busyAt(at);
  if (!busy.length) return { busy, next: null };
  const half = 30 * 60_000;
  for (let start = at + half; start + minutes * 60_000 <= Math.min(until, at + 24 * 3600_000); start += half) {
    if (!busyAt(start).length) return { busy, next: new Date(start).toISOString() };
  }
  return { busy, next: null };
}

/** An invited person accepts or refuses. They can change their answer later. */
export async function answerMeeting(files: FilesLike, meetingId: string, username: string, answer: MeetingAnswer): Promise<Result> {
  const missing: Result = { ok: false, error: "Meeting not found." };
  if (!/^M-\d{8}-\d{3,}$/.test(meetingId)) return missing;
  const out = await updateRecord<Meeting, Result>(files, "meetings", meetingId, (m) => {
    if (m.cancelled || !m.people.includes(username) || m.createdByUsername === username) return { result: missing };
    m.responses = { ...m.responses, [username]: answer };
    return { value: m, result: { ok: true, meeting: m } };
  });
  return "ok" in out ? (out as Result) : missing;
}

/** Only the organiser, Admin or Manager can cancel. */
export async function cancelMeeting(files: FilesLike, meetingId: string, username: string, boss: boolean): Promise<Result> {
  if (!/^M-\d{8}-\d{3,}$/.test(meetingId)) return { ok: false, error: "Meeting not found." };
  const out = await updateRecord<Meeting, Result>(files, "meetings", meetingId, (m) => {
    if (!boss && m.createdByUsername !== username) return { result: { ok: false, error: "Only the organiser can cancel this meeting." } };
    m.cancelled = true;
    return { value: m, result: { ok: true, meeting: m } };
  });
  return "ok" in out ? (out as Result) : { ok: false, error: "Meeting not found." };
}
