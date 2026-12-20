// The phone-style task page: its script parses and record values are escaped.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createUser, setOwnPhone } from "../bot/lib/auth.ts";
import type { FilesLike } from "../bot/lib/store.ts";
import { answerMeeting, cancelMeeting, clashFor, createMeeting, freeTime, meetingsFor } from "../bot/lib/meetings.ts";
import { notesFor, replyDetail } from "../bot/lib/task-notifications.ts";
import { cancelReminder, createReminder, remindersFor, sendDueReminders } from "../bot/lib/reminders.ts";
import { sendMeetingReminders, sendMorningSummaries } from "../bot/lib/auto-reminders.ts";
import { REMINDER_WORDS_JS } from "../bot/lib/reminder-words.ts";
import { TASKS_APP_HTML } from "../bot/lib/tasks-app-page.ts";

describe("phone-style task page", () => {
  it("has a script that parses", () => {
    const script = /<script>([\s\S]*?)<\/script>/.exec(TASKS_APP_HTML)?.[1];
    assert.ok(script);
    new Function(script);
  });
  it("escapes titles before showing them", () => {
    assert.ok(TASKS_APP_HTML.includes("esc(t.title)"));
    assert.ok(!/\+ t\.(title|description|assigneeName) \+ ["']</.test(TASKS_APP_HTML));
  });
});

describe("own WhatsApp number", () => {
  it("is saved, cannot be shared or lack a country code, and can be turned off", async () => {
    const data = new Map<string, string>();
    const files: FilesLike = {
      read: async (p) => data.get(p),
      write: async (p, t) => void data.set(p, t),
      list: async (prefix = "") => [...data.keys()].filter((k) => k.startsWith(prefix)).map((path) => ({ path })),
      exists: async (p) => data.has(p),
    };
    for (const username of ["one", "two"]) await createUser(files, { username, name: username, role: "technician", password: "1234", createdBy: "system" });
    assert.deepEqual(await setOwnPhone(files, "one", "+971 50 000 0001"), { ok: true, phone: "971500000001" });
    assert.equal((await setOwnPhone(files, "two", "971500000001")).ok, false);
    assert.equal((await setOwnPhone(files, "two", "0500000002")).ok, false);
    assert.deepEqual(await setOwnPhone(files, "one", ""), { ok: true, phone: "" });
  });
});

describe("reply alerts", () => {
  it("carry the latest reply and its file count", () => {
    const task = { events: [{ kind: "reply_link", text: "Doors fixed", attachments: [{}] }, { kind: "status", text: "x", attachments: [] }] };
    assert.equal(replyDetail(task as never), ": “Doors fixed” (1 file)");
    assert.equal(replyDetail({ events: [] } as never), "");
  });
});

describe("meetings", () => {
  it("are seen by the people invited and cancelled only by the organiser", async () => {
    const data = new Map<string, string>();
    const files: FilesLike = {
      read: async (p) => data.get(p),
      write: async (p, t) => void data.set(p, t),
      list: async (prefix = "") => [...data.keys()].filter((k) => k.startsWith(prefix)).map((path) => ({ path })),
      exists: async (p) => data.has(p),
    };
    const known = new Set(["a", "b", "c"]);
    const input = { title: "Weekly plan", note: "", date: "2026-12-21", time: "09:00", people: ["b", "ghost"] };
    const made = await createMeeting(files, input, { username: "a", name: "A" }, known);
    assert.ok(made.ok);
    assert.deepEqual(made.meeting.people, ["b"]);
    assert.equal((await meetingsFor(files, "b", false)).length, 1);
    assert.equal((await meetingsFor(files, "c", false)).length, 0);
    assert.equal((await cancelMeeting(files, made.meeting.meetingId, "b", false)).ok, false);
    assert.equal((await cancelMeeting(files, made.meeting.meetingId, "a", false)).ok, true);
    assert.equal((await meetingsFor(files, "b", false)).length, 0);
    assert.equal((await createMeeting(files, { ...input, date: "2026-02-30" }, { username: "a", name: "A" }, known)).ok, false);
  });
});

describe("reminders", () => {
  const memory = (): FilesLike => {
    const data = new Map<string, string>();
    return {
      read: async (p) => data.get(p),
      write: async (p, t) => void data.set(p, t),
      list: async (prefix = "") => [...data.keys()].filter((k) => k.startsWith(prefix)).map((path) => ({ path })),
      exists: async (p) => data.has(p),
    };
  };
  const now = Date.parse("2026-12-19T08:00:00Z");
  const input = { text: "Call the client", date: "2026-12-19", time: "13:00", at: "2026-12-19T09:00:00.000Z", ref: null };

  it("belong to one person and cannot be set in the past", async () => {
    const files = memory();
    assert.equal((await createReminder(files, { ...input, at: "2026-12-19T07:00:00.000Z" }, "one", now)).ok, false);
    assert.equal((await createReminder(files, { ...input, at: "2026-12-25T09:00:00.000Z" }, "one", now)).ok, false);
    const made = await createReminder(files, input, "one", now);
    assert.ok(made.ok);
    assert.equal((await remindersFor(files, "two")).length, 0);
    assert.equal((await cancelReminder(files, made.reminder.reminderId, "two")).ok, false);
    assert.equal((await cancelReminder(files, made.reminder.reminderId, "one")).ok, true);
    assert.equal((await remindersFor(files, "one")).length, 0);
  });

  it("are alerted once when due, and WhatsApp is tried again if it was down", async () => {
    const files = memory();
    await createUser(files, { username: "one", name: "One", role: "technician", password: "1234", createdBy: "system" });
    await setOwnPhone(files, "one", "971500000001");
    await createReminder(files, input, "one", now);
    const sent: string[] = [];
    let up = false;
    const send = async (_to: string, text: string) => (up ? (sent.push(text), { ok: true }) : { ok: false, error: "offline" });
    assert.deepEqual(await sendDueReminders(files, send, now), { alerted: 0, whatsappSent: 0 });
    assert.deepEqual(await sendDueReminders(files, send, now + 3600_000), { alerted: 1, whatsappSent: 0 });
    up = true;
    assert.deepEqual(await sendDueReminders(files, send, now + 3660_000), { alerted: 0, whatsappSent: 1 });
    assert.deepEqual(await sendDueReminders(files, send, now + 3720_000), { alerted: 0, whatsappSent: 0 });
    assert.equal(sent.length, 1);
    assert.equal((await notesFor(files, "one")).unread, 1);
  });
});

describe("meeting invitations", () => {
  it("are accepted or refused by the invited, and clash when their times overlap", async () => {
    const data = new Map<string, string>();
    const files: FilesLike = {
      read: async (p) => data.get(p),
      write: async (p, t) => void data.set(p, t),
      list: async (prefix = "") => [...data.keys()].filter((k) => k.startsWith(prefix)).map((path) => ({ path })),
      exists: async (p) => data.has(p),
    };
    const make = async (time: string, by: string) => {
      const r = await createMeeting(files, { title: `At ${time}`, note: "", date: "2026-12-21", time, people: ["b"] }, { username: by, name: by }, new Set(["a", "b", "c"]));
      assert.ok(r.ok);
      return r.meeting;
    };
    const first = await make("09:00", "a"), second = await make("09:00", "c"), later = await make("10:00", "c");
    const all = () => meetingsFor(files, "b", false);
    assert.equal(clashFor(second, await all(), "b")?.meetingId, first.meetingId);
    assert.equal(clashFor(later, await all(), "b"), undefined);
    const nine = Date.parse(first.at!), busy = freeTime(await all(), ["a", "b"], nine, 30, nine + 8 * 3600_000);
    assert.deepEqual(busy.busy, ["a", "b"]);
    assert.equal(busy.next, new Date(nine + 2 * 3600_000).toISOString());
    assert.equal((await answerMeeting(files, first.meetingId, "a", "accepted")).ok, false);
    assert.equal((await answerMeeting(files, first.meetingId, "c", "accepted")).ok, false);
    assert.equal((await answerMeeting(files, first.meetingId, "b", "declined")).ok, true);
    assert.equal(clashFor(second, await all(), "b"), undefined);
  });
});

describe("what the office sends on its own", () => {
  it("reminds those going to a meeting once, and sends the morning summary once", async () => {
    const data = new Map<string, string>();
    const files: FilesLike = {
      read: async (p) => data.get(p),
      write: async (p, t) => void data.set(p, t),
      list: async (prefix = "") => [...data.keys()].filter((k) => k.startsWith(prefix)).map((path) => ({ path })),
      exists: async (p) => data.has(p),
    };
    for (const username of ["ann", "ben", "cat"]) assert.ok((await createUser(files, { username, name: username, role: "technician", password: "1234", createdBy: "system" })).ok);
    const made = await createMeeting(files, { title: "Weekly plan", note: "", date: "2026-12-21", time: "10:00", people: ["ben", "cat"] }, { username: "ann", name: "Ann" }, new Set(["ann", "ben", "cat"]));
    assert.ok(made.ok);
    await answerMeeting(files, made.meeting.meetingId, "ben", "accepted");
    const send = async () => ({ ok: true });
    const start = new Date("2026-12-21T10:00:00").getTime();
    assert.equal((await sendMeetingReminders(files, send, start - 2 * 3600_000)).meetingAlerts, 0);
    assert.equal((await sendMeetingReminders(files, send, start - 1800_000)).meetingAlerts, 2);
    assert.equal((await sendMeetingReminders(files, send, start - 1700_000)).meetingAlerts, 0);
    const morning = new Date("2026-12-21T08:05:00").getTime();
    assert.equal((await sendMorningSummaries(files, send, new Date("2026-12-21T07:00:00").getTime())).summaries, 0);
    assert.equal((await sendMorningSummaries(files, send, morning)).summaries, 3);
    assert.equal((await sendMorningSummaries(files, send, morning + 60_000)).summaries, 0);
  });
});

describe("a reminder typed in one line", () => {
  const read = new Function(`${REMINDER_WORDS_JS} return readReminder;`)() as (s: string, now: Date) => { text: string; date: string; time: string };
  const now = new Date(2026, 11, 19, 10, 0);
  it("is read in English and Arabic on the device's clock", () => {
    const cases: [string, string, string, string][] = [
      ["Remind me tomorrow at 3 to call the client", "call the client", "2026-12-20", "15:00"],
      ["call Ali in 2 hours", "call Ali", "2026-12-19", "12:00"],
      ["send the quote on monday at 9:30 am", "send the quote", "2026-12-21", "09:30"],
      ["pay the invoice 5/1", "pay the invoice", "2027-01-05", "09:00"],
      ["check the lift at 8", "check the lift", "2026-12-20", "08:00"],
      ["ذكرني غدا الساعة ٣ ان اتصل بالعميل", "اتصل بالعميل", "2026-12-20", "15:00"],
      ["ذكرني بعد ساعتين بالاجتماع", "بالاجتماع", "2026-12-19", "12:00"],
    ];
    for (const [said, text, date, time] of cases) assert.deepEqual(read(said, now), { text, date, time }, said);
    assert.deepEqual(read("call the client", now), { text: "call the client", date: "", time: "" });
  });
});
