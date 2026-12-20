import { defineSchedule } from "@grok/agent-sdk/schedules";

// Task manager: every 3 minutes, email new tasks, read the Outlook replies and proof
// files, and send the manager what is new on WhatsApp (plus a morning summary).
// Does nothing until the mailbox login is filled in .env.local.
export default defineSchedule({
  cron: "*/3 * * * *",
  async run({ callTool }) {
    await callTool("task_manager", { action: "run_cycle", actor: { name: "Task manager", role: "system" } });
  },
});
