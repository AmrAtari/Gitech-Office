import { defineAgent } from "@grok/agent-sdk";

export default defineAgent({
  description:
    "Record a client's WhatsApp rating (1–5) and comment against an approved GITECH report; ratings 1–3 open a case for the Team Leader. Also handles WhatsApp delivery status, retries of failed messages and client opt-outs.",
});
