import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import type { FilesLike } from "../lib/store.ts";
import { sendMeetingReminders, sendMorningSummaries } from "../lib/auto-reminders.ts";
import { sendDueReminders } from "../lib/reminders.ts";
import { sendTextWeb } from "../lib/whatsapp-web.ts";
import { runTaskCycle } from "../lib/tasks-run.ts";
import { actorSchema } from "../lib/workflow.ts";

const inputSchema = z.object({
  action: z.enum(["run_cycle", "send_reminders"]),
  actor: actorSchema,
});

export default defineTool({
  description: prompt`
    Task manager pass: emails new tasks, reads the Outlook replies and proof files, and sends the
    manager what is new on WhatsApp; or sends due reminders, meeting reminders and
    each person's morning summary. Run by the
    schedules only; it takes no other input.
  `,
  effect: "write",
  inputSchema,
  async execute(input, ctx) {
    if (input.actor.role !== "system") return { ok: false, error: "Only the schedule runs this." };
    const files = ctx.host.files as unknown as FilesLike;
    const send = (to: string, text: string) => sendTextWeb(files, to, text);
    const out = input.action === "send_reminders"
      ? { ...(await sendDueReminders(files, send)), ...(await sendMeetingReminders(files, send)), ...(await sendMorningSummaries(files, send)) }
      : await runTaskCycle(files);
    return JSON.parse(JSON.stringify({ ok: true, ...out }));
  },
});
