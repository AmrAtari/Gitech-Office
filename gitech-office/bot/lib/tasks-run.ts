// One pass of the task manager, run every few minutes by bot/schedules/tasks.ts:
//   1. send new and overdue tasks to the employees on WhatsApp (and by email when Outlook is on),
//   2. read the replies from the Outlook mailbox when it is on (WhatsApp replies arrive on their own),
//   3. send the manager what is new on WhatsApp (kept and retried if WhatsApp is down),
//   4. once a day, send the manager a summary.
// Nothing here needs a public address, so it keeps working after every restart.

import { businessTimeZone } from "./model.ts";
import { isoDate, type FilesLike } from "./store.ts";
import { alertText, digestText, listTasks, markNotified } from "./tasks.ts";
import { readReplies, sendDueMails } from "./tasks-mail.ts";
import { sendTaskWhatsapps } from "./tasks-whatsapp.ts";
import { sendTextWeb } from "./whatsapp-web.ts";

const STATE_PATH = "portal/task-state.json";
const scope = { scope: "deployment" as const };

/** The manager's WhatsApp number from the settings, digits only (e.g. 9715XXXXXXXX). */
export function managerNumber(): string {
  const digits = (process.env.TASKS_MANAGER_WHATSAPP ?? "").replaceAll(/\D/g, "");
  return digits.startsWith("00") ? digits.slice(2) : digits;
}

const hourNow = () => Number(new Intl.DateTimeFormat("en-GB", { timeZone: businessTimeZone(), hour: "2-digit", hour12: false }).format(new Date())) % 24;

async function readState(files: FilesLike): Promise<{ digestOn?: string }> {
  try { return JSON.parse((await files.read(STATE_PATH, scope)) ?? "{}"); } catch { return {}; }
}

export type CycleResult = { employeesMessaged: number; employeeError?: string; mailsSent: number; mailsFailed: number; repliesAdded: number; mailError?: string; whatsappSent: number; whatsappError?: string; digestSent: boolean };

export async function runTaskCycle(files: FilesLike): Promise<CycleResult> {
  const today = isoDate();
  const result: CycleResult = { employeesMessaged: 0, mailsSent: 0, mailsFailed: 0, repliesAdded: 0, whatsappSent: 0, digestSent: false };

  const wa = await sendTaskWhatsapps(files, today, (to, text) => sendTextWeb(files, to, text));
  result.employeesMessaged = wa.sent;
  if (wa.error) result.employeeError = wa.error;
  const out = await sendDueMails(files, today);
  result.mailsSent = out.sent;
  result.mailsFailed = out.failed;
  const read = await readReplies(files);
  result.repliesAdded = read.added;
  if (read.error) result.mailError = read.error;

  const to = managerNumber();
  if (!to) return result;

  for (const task of await listTasks(files)) {
    const text = alertText(task);
    if (!text) continue;
    const ids = task.events.filter((e) => e.notify && !e.notifiedAt).map((e) => e.id);
    const sent = await sendTextWeb(files, to, text);
    if (sent.ok) {
      await markNotified(files, task.taskId, ids);
      result.whatsappSent++;
      await new Promise((r) => setTimeout(r, 3000)); // a few seconds apart, as for the client messages
    } else {
      result.whatsappError = sent.error; // stays queued; tried again on the next pass
      break;
    }
  }

  const hour = Number(process.env.TASKS_DIGEST_HOUR ?? 8);
  const state = await readState(files);
  if (!result.whatsappError && hourNow() >= hour && state.digestOn !== today) {
    const text = digestText(await listTasks(files), today);
    if (!text) {
      await files.write(STATE_PATH, JSON.stringify({ digestOn: today }), scope);
    } else if ((await sendTextWeb(files, to, text)).ok) {
      await files.write(STATE_PATH, JSON.stringify({ digestOn: today }), scope);
      result.digestSent = true;
    }
  }
  return result;
}
