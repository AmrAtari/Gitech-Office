import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { REGISTER_READER_ROLES, type FeedbackRequest, type Notification, type ServiceReport } from "../lib/model.ts";
import { isoDate, listRecords, type FilesLike } from "../lib/store.ts";
import { actorSchema, feedbackLabel, requireRole } from "../lib/workflow.ts";

const inputSchema = z.object({
  actor: actorSchema,
  date: z.string().optional().describe("YYYY-MM-DD; defaults to today in the business time zone"),
});
type Input = z.infer<typeof inputSchema>;

/** Daily operations view. Not historical analytics, no technician performance. */
export async function runDailyDashboard(input: Input, files: FilesLike): Promise<Record<string, unknown>> {
  const denied = requireRole(input.actor, REGISTER_READER_ROLES, "daily_dashboard");
  if (denied) return { ok: false, error: denied };
  const day = input.date?.trim() || isoDate();
  const onDay = (iso: string | undefined | null) => !!iso && isoDate(new Date(iso)) === day;

  const reports = await listRecords<ServiceReport>(files, "reports");
  const requests = await listRecords<FeedbackRequest>(files, "whatsapp");
  const notifications = await listRecords<Notification>(files, "notifications");
  const live = reports.filter((r) => !r.deletedAt);

  const brief = (r: ServiceReport) => ({
    reportId: r.reportId,
    status: r.status,
    clientName: r.fields.clientName ?? "",
    buildingName: r.fields.buildingName ?? "",
  });

  const safetyReports = live.filter((r) => r.safetyIssue);
  const complaints = live.filter((r) => r.feedback && feedbackLabel(r.feedback).label === "complaint" && feedbackLabel(r.feedback).needsReview);

  return {
    ok: true,
    date: day,
    reportsReceivedToday: live.filter((r) => onDay(r.submittedAt)).map(brief),
    awaitingClarification: live.filter((r) => r.status === "awaiting_clarification").map(brief),
    safetyIssues: safetyReports.map((r) => ({
      reportId: r.reportId,
      summary: r.safetyIssue!.summary,
      safetyCritical: r.safetyIssue!.safetyCritical,
      status: r.status,
    })),
    complaints: complaints.map((r) => ({
      reportId: r.reportId,
      rating: r.feedback!.rating,
      comment: r.feedback!.comment,
    })),
    feedbackReceivedToday: live
      .filter((r) => onDay(r.feedback?.receivedAt))
      .map((r) => ({
        reportId: r.reportId,
        rating: r.feedback!.rating,
        outcome: r.feedback!.outcome,
        commentFlaggedForReview: r.feedback!.commentFlaggedForReview,
      })),
    failedWhatsappMessages: requests
      .filter((q) => q.status === "failed")
      .map((q) => ({ reportId: q.reportId, attempts: q.attempts, lastError: q.lastError })),
    urgentSafetyIssues: safetyReports.filter((r) => r.safetyIssue!.safetyCritical).map((r) => ({
      reportId: r.reportId,
      summary: r.safetyIssue!.summary,
      status: r.status,
    })),
    undeliveredNotifications: notifications.filter((n) => !n.delivered).length,
  };
}

export default defineTool({
  description: prompt`
    The GITECH daily operational dashboard: reports received today, reports awaiting clarification,
    safety issues, complaints, feedback received, failed WhatsApp messages and urgent safety issues.
    Operational only; no analytics or technician performance.
  `,
  effect: "read",
  inputSchema,
  async execute(input, ctx) {
    // Round-trip through JSON so the model always receives plain JSON.
    return JSON.parse(JSON.stringify(await runDailyDashboard(input, ctx.host.files as unknown as FilesLike)));
  },
});
