import { defineSchedule } from "@grok/agent-sdk/schedules";

// Safety net: every 2 minutes, send any WhatsApp feedback request still queued
// (for example after a retry, or if WhatsApp was unreachable). Requests are also
// sent straight away when a report arrives. Does nothing until WhatsApp is connected.
export default defineSchedule({
  cron: "*/2 * * * *",
  async run({ callTool }) {
    await callTool("whatsapp_feedback", { action: "send_queued", actor: { name: "WhatsApp sender", role: "system" } });
  },
});
