// Actions people take from the office web pages (running without AI).
// Each action is validated with the same schema the AI tools use, and runs the
// same workflow code, so the rules are identical whether a person or an AI
// worker does the step. Role checks happen inside the workflow.

import { sendQueued } from "./whatsapp-cloud.ts";
import * as z from "zod/v4";
import { type Actor } from "./model.ts";
import type { FilesLike } from "./store.ts";
import { inputSchema as equipmentInput, runEquipmentRegistry } from "../tools/equipment_registry.ts";
import { inputSchema as reportInput, runServiceReport } from "../tools/service_report.ts";
import { inputSchema as whatsappInput, runWhatsappFeedback } from "../tools/whatsapp_feedback.ts";

/** Without AI, the Report Checker is the rule-based check: missing fields, formats, equipment register. */
export const RULES_CHECKER: Actor = { name: "Report Checker (rules)", role: "report_checker" };

type Runner = (input: never, files: FilesLike) => Promise<Record<string, unknown>>;
type Op = {
  schema: z.ZodType;
  run: Runner;
  action?: string;
  /** Run the rule-based check right after (new report, or a correction). */
  autoCheck?: boolean;
  /** For "run check now": who may press it; the check itself runs as the rules checker. */
  triggeredBy?: readonly string[];
};

export const OFFICE_OPS: Record<string, Op> = {
  office_update: { schema: reportInput, run: runServiceReport as Runner, action: "office_update", autoCheck: true },
  save_report: { schema: reportInput, run: runServiceReport as Runner, action: "approve" },
  reopen: { schema: reportInput, run: runServiceReport as Runner, action: "reopen" },
  recheck: { schema: reportInput, run: runServiceReport as Runner, action: "check", triggeredBy: ["maintenance", "admin", "manager"] },
  delete_report: { schema: reportInput, run: runServiceReport as Runner, action: "delete" },
  restore_report: { schema: reportInput, run: runServiceReport as Runner, action: "restore" },
  record_feedback: { schema: whatsappInput, run: runWhatsappFeedback as Runner, action: "record_feedback" },
  feedback_reviewed: { schema: whatsappInput, run: runWhatsappFeedback as Runner, action: "mark_reviewed" },
  record_delivery_status: { schema: whatsappInput, run: runWhatsappFeedback as Runner, action: "record_delivery_status" },
  retry_whatsapp: { schema: whatsappInput, run: runWhatsappFeedback as Runner, action: "retry" },
  record_opt_out: { schema: whatsappInput, run: runWhatsappFeedback as Runner, action: "record_opt_out" },
  register_equipment: { schema: equipmentInput, run: runEquipmentRegistry as Runner, action: "register" },
  delete_equipment: { schema: equipmentInput, run: runEquipmentRegistry as Runner, action: "delete" },
  restore_equipment: { schema: equipmentInput, run: runEquipmentRegistry as Runner, action: "restore" },
};

/**
 * Run one office action as the given authenticated actor (resolved from the
 * session by the channel). The actor is never taken from the request body.
 */
export async function runOfficeAction(
  op: string,
  input: Record<string, unknown>,
  actor: Actor,
  files: FilesLike,
): Promise<Record<string, unknown>> {
  const def = OFFICE_OPS[op];
  if (!def) return { ok: false, error: `unknown action: ${op}` };
  if (def.triggeredBy && !def.triggeredBy.includes(actor.role)) {
    return { ok: false, error: `${op} is not permitted for role "${actor.role}"` };
  }
  const effective = def.triggeredBy ? RULES_CHECKER : actor;
  // The page cannot choose the action or actor; those come from the op table.
  const parsed = def.schema.safeParse({ ...input, action: def.action, actor: effective });
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { ok: false, error: `${issue?.path.join(".") || "input"}: ${issue?.message ?? "invalid"}` };
  }
  const result = await def.run(parsed.data as never, files);
  // A correction can add the client's number, and a retry re-queues: send now if WhatsApp is connected.
  if (result.ok && (op === "office_update" || op === "retry_whatsapp")) await sendQueued(files);
  if (def.autoCheck && result.ok && typeof result.reportId === "string") {
    const check = await runServiceReport({ action: "check", actor: RULES_CHECKER, reportId: result.reportId } as never, files);
    return { ...result, check };
  }
  return result;
}
