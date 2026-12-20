import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { WHATSAPP_MAX_ATTEMPTS, WHATSAPP_STATUSES, type Actor, type FeedbackRequest, type ServiceReport } from "../lib/model.ts";
import { createRecord, getRecord, listRecords, putRecord, updateRecord, type FilesLike } from "../lib/store.ts";
import { sendQueued } from "../lib/whatsapp-cloud.ts";
import { actorSchema, audit, canRetry, normalizePhone, nowIso, requireRole } from "../lib/workflow.ts";

export const inputSchema = z.object({
  action: z.enum(["record_feedback", "add_comment", "send_queued", "mark_reviewed", "record_delivery_status", "retry", "record_opt_out", "list_outbox"]),
  actor: actorSchema,
  reportId: z.string().optional(),
  rating: z.number().int().min(1).max(5).optional().describe("record_feedback: the number the client gave. Never guess."),
  comment: z.string().optional(),
  flagComment: z
    .object({ reason: z.string().min(1) })
    .optional()
    .describe("record_feedback with rating 4–5: the comment reports a problem. Flags it for people; does not escalate."),
  note: z.string().optional().describe("mark_reviewed: what the office found or did"),
  deliveryStatus: z.enum(["sent", "delivered", "read", "failed"]).optional(),
  error: z.string().optional(),
  phone: z.string().optional().describe("record_opt_out: the client's WhatsApp number"),
  status: z.enum(WHATSAPP_STATUSES).optional().describe("list_outbox: filter"),
});
type Input = z.infer<typeof inputSchema>;

export async function runWhatsappFeedback(input: Input, files: FilesLike): Promise<Record<string, unknown>> {
  const actor: Actor = input.actor;
  const now = nowIso();

  if (input.action === "list_outbox") {
    const denied = requireRole(actor, ["maintenance", "operations_manager", "admin", "manager", "system"], "list_outbox");
    if (denied) return { ok: false, error: denied };
    const requests = (await listRecords<FeedbackRequest>(files, "whatsapp")).filter((r) => !input.status || r.status === input.status);
    return { ok: true, count: requests.length, requests };
  }

  if (input.action === "send_queued") {
    const denied = requireRole(actor, ["system", "maintenance", "admin", "manager"], "send_queued");
    if (denied) return { ok: false, error: denied };
    // Reconnect the office's own WhatsApp number if it was linked (loaded lazily: it imports this tool).
    const { ensureWeb } = await import("../lib/whatsapp-web.ts");
    await ensureWeb(files);
    return { ok: true, ...(await sendQueued(files)) };
  }

  if (input.action === "record_opt_out") {
    const denied = requireRole(actor, ["maintenance", "admin", "manager", "system"], "record_opt_out");
    if (denied) return { ok: false, error: denied };
    const phone = normalizePhone(input.phone ?? "");
    if (!phone) return { ok: false, error: "phone is required" };
    const created = await createRecord(files, "optOut", phone, { phone, at: now, recordedBy: actor });
    return { ok: true, phone, alreadyOptedOut: !created };
  }

  const reportId = input.reportId?.trim() ?? "";
  if (!reportId) return { ok: false, error: "reportId is required" };

  if (input.action === "add_comment") {
    // The client's comment arriving in a second WhatsApp message, after the rating.
    const denied = requireRole(actor, ["system"], "add_comment");
    if (denied) return { ok: false, error: denied };
    const comment = input.comment?.trim() ?? "";
    if (!comment) return { ok: false, error: "comment is required" };
    return (await updateRecord<ServiceReport, Record<string, unknown>>(files, "reports", reportId, (r) => {
      if (!r.feedback) return { result: { ok: false, error: `no client feedback on ${reportId} yet` } };
      if (r.feedback.comment) return { result: { ok: false, error: "a comment is already recorded" } };
      r.feedback.comment = comment;
      audit(r, { at: now, actor, action: "feedback_comment_added", note: comment });
      r.updatedAt = now;
      return { value: r, result: { ok: true, reportId } };
    })) as Record<string, unknown>;
  }

  if (input.action === "mark_reviewed") {
    const denied = requireRole(actor, ["maintenance", "admin", "manager"], "mark_reviewed");
    if (denied) return { ok: false, error: denied };
    return (await updateRecord<ServiceReport, Record<string, unknown>>(files, "reports", reportId, (r) => {
      if (!r.feedback) return { result: { ok: false, error: `no client feedback on ${reportId} yet` } };
      if (r.feedback.officeReview) return { result: { ok: false, error: "this feedback is already marked as reviewed" } };
      r.feedback.officeReview = { at: now, by: actor, note: input.note?.trim() ?? "" };
      audit(r, { at: now, actor, action: "feedback_reviewed", note: input.note?.trim() || undefined });
      r.updatedAt = now;
      return { value: r, result: { ok: true, reportId, reviewed: true } };
    })) as Record<string, unknown>;
  }

  if (input.action === "record_delivery_status" || input.action === "retry") {
    const denied = requireRole(actor, ["system", "maintenance", "admin", "manager"], input.action);
    if (denied) return { ok: false, error: denied };
    return (await updateRecord<FeedbackRequest, Record<string, unknown>>(files, "whatsapp", reportId, (r) => {
      if (r.status === "skipped_opt_out") return { result: { ok: false, error: "client opted out; this request must not be sent" } };
      if (input.action === "retry") {
        if (!canRetry(r)) {
          return {
            result: {
              ok: false,
              error: r.status !== "failed" ? `only failed messages are retried (status ${r.status})` : `retry limit of ${WHATSAPP_MAX_ATTEMPTS} attempts reached`,
            },
          };
        }
        r.status = "queued";
        r.history.push({ at: now, status: "queued", note: `retry requested by ${actor.name}` });
        return { value: r, result: { ok: true, reportId, status: r.status, attempts: r.attempts } };
      }
      const status = input.deliveryStatus;
      if (!status) return { result: { ok: false, error: "deliveryStatus is required" } };
      if (status === "sent" || status === "failed") r.attempts += 1;
      r.status = status;
      r.lastError = status === "failed" ? input.error?.trim() ?? "unknown error" : "";
      r.history.push({ at: now, status, note: input.error?.trim() ?? "" });
      return { value: r, result: { ok: true, reportId, status: r.status, attempts: r.attempts, canRetry: canRetry(r) } };
    })) as Record<string, unknown>;
  }

  // record_feedback (spec 6.2, 6.3)
  const denied = requireRole(actor, ["system", "maintenance"], "record_feedback");
  if (denied) return { ok: false, error: denied };
  if (input.rating === undefined) return { ok: false, error: "rating 1–5 is required; ask the client for the number" };
  const request = await getRecord<FeedbackRequest>(files, "whatsapp", reportId);
  if (!request) return { ok: false, error: `no WhatsApp feedback request was sent for ${reportId}` };
  const rating = input.rating;
  const escalate = rating <= 3;
  const comment = input.comment?.trim() ?? "";
  const flagged = !escalate && input.flagComment !== undefined && comment.length > 0;

  const result = await updateRecord<ServiceReport, Record<string, unknown>>(files, "reports", reportId, (r) => {
    if (r.feedback) return { result: { ok: false, error: `feedback is already recorded for ${reportId}`, feedback: r.feedback } };
    r.feedback = {
      rating,
      comment,
      receivedAt: now,
      outcome: escalate ? "escalated" : "positive",
      commentFlaggedForReview: flagged,
      commentFlagReason: flagged ? input.flagComment!.reason.trim() : "",
      officeReview: null,
    };
    audit(r, { at: now, actor, action: "feedback_recorded", newValue: `rating ${rating}`, note: comment || undefined });
    r.updatedAt = now;
    return { value: r, result: { ok: true, reportId, rating, outcome: r.feedback.outcome, commentFlaggedForReview: flagged } };
  });
  if (!(result as { ok?: boolean }).ok) return result as Record<string, unknown>;

  if (request.status !== "read" && request.status !== "skipped_opt_out") {
    request.history.push({ at: now, status: request.status, note: "client replied" });
    await putRecord(files, "whatsapp", reportId, request);
  }

  // Ratings 1–3 are flagged as a complaint for review; there is no separate case workflow.
  return { ...result, nextWorker: "" };
}

export default defineTool({
  description: prompt`
    WhatsApp customer feedback for GITECH maintenance reports. The request itself is queued
    automatically when a report arrives (one per report); this tool does not write message text.
    mark_reviewed (maintenance / admin / manager): the maintenance team has reviewed a complaint or comment.
    record_feedback: attach the client's 1–5 rating and optional comment. Ratings 1–3 are flagged as a complaint for review.
    record_delivery_status / retry: delivery tracking. send_queued: send queued requests through WhatsApp.
    add_comment (system): the client's comment that arrived after the rating.
    record_opt_out: the client asked not to be messaged. list_outbox: queued/failed messages.
  `,
  effect: ({ action }) => (action === "list_outbox" ? "read" : "write"),
  inputSchema,
  async execute(input, ctx) {
    // Round-trip through JSON so the model always receives plain JSON.
    return JSON.parse(JSON.stringify(await runWhatsappFeedback(input, ctx.host.files as unknown as FilesLike)));
  },
});
