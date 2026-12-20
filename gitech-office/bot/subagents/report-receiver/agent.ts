import { defineAgent } from "@grok/agent-sdk";

export default defineAgent({
  description:
    "Take a maintenance report from a GITECH technician (portal submission), show the technician the status of the report they just submitted, or record their answer to a clarification request. Raises serious safety issues immediately.",
});
