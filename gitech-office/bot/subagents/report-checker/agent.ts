import { defineAgent } from "@grok/agent-sdk";

export default defineAgent({
  description:
    "Check one GITECH maintenance report for completeness, contradictions and suspicious entries. Passing reports are approved automatically; otherwise office staff are asked to clarify. Flags serious maintenance issues.",
});
