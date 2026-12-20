// Shared workflow rules for GITECH Office. Tools call these; they never
// re-implement the rules themselves.

import { randomBytes } from "node:crypto";
import * as z from "zod/v4";
import {
  REQUIRE_EQUIPMENT_REGISTERED,
  REQUIRED_REPORT_FIELDS,
  ROLES,
  WHATSAPP_MAX_ATTEMPTS,
  type Actor,
  type AuditEntry,
  type EquipmentRecord,
  type FeedbackRequest,
  type Notification,
  type Role,
  type ServiceReport,
} from "./model.ts";
import {
  createRecord,
  getRecord,
  putRecord,
  uniqueSuffix,
  type FilesLike,
} from "./store.ts";

export const actorSchema = z.object({
  name: z.string().min(1).describe("Full name of the person (or worker) performing the action"),
  role: z.enum(ROLES),
});

export function nowIso(): string {
  return new Date().toISOString();
}

export function requireRole(actor: Actor, allowed: readonly Role[], action: string): string | null {
  if (!actor.name.trim()) return `${action}: actor name is required`;
  if (!allowed.includes(actor.role)) {
    return `${action} is not permitted for role "${actor.role}". Allowed: ${allowed.join(", ")}`;
  }
  return null;
}

export function audit(target: { audit: AuditEntry[] }, entry: Omit<AuditEntry, "at"> & { at?: string }): void {
  target.audit.push({ at: entry.at ?? nowIso(), ...entry });
}

// --- deterministic report checks (the AI checker adds judgement on top) -------

export function normalizeEquipmentId(id: string): string {
  return id.trim().toUpperCase().replaceAll(/\s+/g, "");
}

export function normalizePhone(phone: string): string {
  return phone.trim().replaceAll(/[^0-9+]/g, "");
}

export function missingFields(fields: Record<string, string>): string[] {
  return REQUIRED_REPORT_FIELDS.filter((f) => (fields[f] ?? "").trim().length === 0);
}

/** Checks that need no judgement. Returns human-readable problems. */
export async function deterministicInconsistencies(
  files: FilesLike,
  fields: Record<string, string>,
  today: string,
): Promise<string[]> {
  const problems: string[] = [];
  const visitDate = fields.visitDate?.trim() ?? "";
  if (visitDate) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(visitDate) || Number.isNaN(Date.parse(visitDate))) {
      problems.push(`visitDate "${visitDate}" is not a valid YYYY-MM-DD date`);
    } else if (visitDate > today) {
      problems.push(`visitDate ${visitDate} is in the future`);
    }
  }
  const phone = fields.clientPhone?.trim() ?? "";
  if (phone && !/^\+?\d{8,15}$/.test(normalizePhone(phone))) {
    problems.push(`clientPhone "${phone}" does not look like a WhatsApp number`);
  }
  if (REQUIRE_EQUIPMENT_REGISTERED) {
    const equipmentId = fields.equipmentId?.trim() ?? "";
    if (equipmentId) {
      const equipment = await getRecord<EquipmentRecord>(files, "equipment", normalizeEquipmentId(equipmentId));
      if (!equipment) {
        problems.push(`equipmentId "${equipmentId}" is not registered in the equipment register`);
      } else {
        const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
        if (fields.clientName && !same(fields.clientName, equipment.clientName)) {
          problems.push(
            `equipment ${equipment.equipmentId} belongs to client "${equipment.clientName}", not "${fields.clientName}"`,
          );
        }
        if (fields.buildingName && !same(fields.buildingName, equipment.buildingName)) {
          problems.push(
            `equipment ${equipment.equipmentId} is in building "${equipment.buildingName}", not "${fields.buildingName}"`,
          );
        }
      }
    }
  }
  return problems;
}

// --- notifications -------------------------------------------------------------

export async function notify(
  files: FilesLike,
  n: Omit<Notification, "id" | "at" | "delivered">,
): Promise<Notification> {
  const notification: Notification = {
    id: `N-${uniqueSuffix()}`,
    at: nowIso(),
    delivered: false,
    ...n,
  };
  await createRecord(files, "notifications", notification.id, notification);
  return notification;
}

// --- safety flag -----------------------------------------------------------------

/** Raise a serious/safety issue on a report (a flag, not a case). */
export function setSafetyIssue(report: ServiceReport, summary: string, safetyCritical: boolean, actor: Actor): void {
  if (report.safetyIssue) return; // keep the first flag
  report.safetyIssue = { summary, safetyCritical, raisedAt: nowIso(), raisedBy: actor };
  audit(report, { actor, action: "safety_issue_flagged", note: summary });
}

// --- WhatsApp feedback request -------------------------------------------------------

export function feedbackMessages(fields: Record<string, string>): { ar: string; en: string } {
  const client = fields.clientName ?? "";
  const building = fields.buildingName ?? "";
  const date = fields.visitDate ?? "";
  return {
    ar: `مرحباً ${client}، زاركم فريق صيانة GITECH في موقع ${building} بتاريخ ${date}. نرجو تقييم الزيارة من 1 إلى 5، ويمكنكم كتابة ملاحظة قصيرة إن رغبتم. شكراً لكم.`,
    en: `Hello ${client}, the GITECH maintenance team visited ${building} on ${date}. Please rate the visit from 1 to 5, and add a short comment if you wish. Thank you.`,
  };
}

/**
 * Queue the one WhatsApp feedback request for a report, as soon as it arrives
 * (owner decision, 11 Dec 2026). A report has at most one request, so a
 * correction or a reopen never sends a second one. Opted-out numbers are
 * recorded but not queued.
 */
export async function queueFeedbackRequest(
  files: FilesLike,
  report: ServiceReport,
): Promise<{ created: boolean; request: FeedbackRequest }> {
  const requestId = `FR-${report.reportId}`;
  const existing = await getRecord<FeedbackRequest>(files, "whatsapp", report.reportId);
  if (existing) return { created: false, request: existing };
  const phone = normalizePhone(report.fields.clientPhone ?? "");
  const optedOut = await getRecord<{ phone: string }>(files, "optOut", phone);
  const messages = feedbackMessages(report.fields);
  const now = nowIso();
  const status = optedOut ? "skipped_opt_out" : "queued";
  const request: FeedbackRequest = {
    requestId,
    reportId: report.reportId,
    phone,
    messageAr: messages.ar,
    messageEn: messages.en,
    status,
    attempts: 0,
    lastError: "",
    createdAt: now,
    ratingToken: randomBytes(16).toString("base64url"),
    history: [{ at: now, status, note: optedOut ? "client has opted out of WhatsApp messages" : "queued when the report arrived" }],
  };
  const created = await createRecord(files, "whatsapp", report.reportId, request);
  if (!created) {
    const again = await getRecord<FeedbackRequest>(files, "whatsapp", report.reportId);
    return { created: false, request: again ?? request };
  }
  return { created: true, request };
}

/** What the office sees on a piece of client feedback. */
export function feedbackLabel(f: { rating: number; comment: string; commentFlaggedForReview: boolean; officeReview: unknown }): {
  label: "complaint" | "comment_to_review" | "positive";
  needsReview: boolean;
} {
  const label = f.rating <= 3 ? "complaint" : f.comment.trim() || f.commentFlaggedForReview ? "comment_to_review" : "positive";
  return { label, needsReview: label !== "positive" && !f.officeReview };
}

/** The WhatsApp message needs the client's number, name, building and visit date. */
export function feedbackRequestBlockers(fields: Record<string, string>): string[] {
  const blockers: string[] = [];
  if (!/^\+?\d{8,15}$/.test(normalizePhone(fields.clientPhone ?? ""))) blockers.push("client WhatsApp number");
  for (const [f, name] of [["clientName", "client name"], ["buildingName", "building"], ["visitDate", "visit date"]] as const) {
    if (!(fields[f] ?? "").trim()) blockers.push(name);
  }
  return blockers;
}

export function canRetry(request: FeedbackRequest): boolean {
  return request.status === "failed" && request.attempts < WHATSAPP_MAX_ATTEMPTS;
}

export async function saveReport(files: FilesLike, report: ServiceReport): Promise<void> {
  report.updatedAt = nowIso();
  await putRecord(files, "reports", report.reportId, report);
}
