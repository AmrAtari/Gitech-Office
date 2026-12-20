import { defineSchedule } from "@grok/agent-sdk/schedules";

// People's own reminders: every minute, send the ones that are due (an alert in the
// portal, and WhatsApp to the person's own number when it is saved).
export default defineSchedule({
  cron: "* * * * *",
  async run({ callTool }) {
    await callTool("task_manager", { action: "send_reminders", actor: { name: "Task manager", role: "system" } });
  },
});
