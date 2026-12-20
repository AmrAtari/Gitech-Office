import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import {
  DELETE_ROLES,
  OPTIONAL_REPORT_FIELDS,
  REGISTER_READER_ROLES,
  REOPEN_REASON_REQUIRED,
  REPORT_EDITOR_ROLES,
  REPORT_REOPEN_ROLES,
  REPORT_SAVER_ROLES,
  REPORT_STATUSES,
  REQUIRED_REPORT_FIELDS,
  VALIDATION_DISCLAIMER,
  type Actor,
  type EquipmentRecord,
  type ServiceReport,
  type ValidationResult,
} from "../lib/model.ts";
import {
  createWithSequentialId,
  getRecord,
  isoDate,
  listRecords,
  updateRecord,
  type FilesLike,
} from "../lib/store.ts";
import {
  actorSchema,
  audit,
  deterministicInconsistencies,
  missingFields,
  normalizeEquipmentId,
  notify,
  nowIso,
  feedbackLabel,
  feedbackRequestBlockers,
  queueFeedbackRequest,
  requireRole,
  setSafetyIssue,
} from "../lib/workflow.ts";
import { sendReportCopy } from "../lib/whatsapp-cloud.ts";

/** Send the client's WhatsApp feedback request now, if the report has what the message needs. */
async function queueIfPossible(files: FilesLike, reportId: string, actor: Actor) {
  const report = await getRecord<ServiceReport>(files, "reports", reportId);
  if (!report) return null;
  if (report.feedbackRequestId) return { queued: false, requestId: report.feedbackRequestId, reason: "already sent" };
  const blockers = feedbackRequestBlockers(report.fields);
  if (blockers.length) return { queued: false, requestId: null, reason: `waiting for: ${blockers.join(", ")}` };
  const queued = await queueFeedbackRequest(files, report);
  await updateRecord<ServiceReport, null>(files, "reports", reportId, (r) => {
    r.feedbackRequestId = queued.request.requestId;
    if (queued.created) audit(r, { actor, action: "feedback_request_queued", note: queued.request.status });
    r.updatedAt = nowIso();
    return { value: r, result: null };
  });
  return { queued: queued.created, requestId: queued.request.requestId, status: queued.request.status, sent: false };
}

const KNOWN_FIELDS = [...REQUIRED_REPORT_FIELDS, ...OPTIONAL_REPORT_FIELDS] as const;

const attachmentSchema = z.object({
  name: z.string().min(1),
  reference: z.string().min(1).describe("Where the uploaded photo/document is stored (URL or file path)"),
  kind: z.string().default("photo"),
});

const seriousIssueSchema = z.object({
  summary: z.string().min(1).describe("What in the report indicates a serious maintenance issue"),
  safetyCritical: z.boolean(),
});

export const inputSchema = z.object({
  action: z.enum([
    "submit",
    "technician_status",
    "technician_respond",
    "check",
    "office_update",
    "approve",
    "reopen",
    "delete",
    "restore",
    "trash",
    "get",
    "list",
  ]),
  actor: actorSchema,
  reportId: z.string().optional(),
  fields: z.record(z.string(), z.string()).optional().describe(
    `Report fields. Required: ${REQUIRED_REPORT_FIELDS.join(", ")}. Optional: ${OPTIONAL_REPORT_FIELDS.join(", ")}.`,
  ),
  manualFields: z.array(z.string()).optional().describe("Field names the technician entered by hand (not from a list/register)"),
  attachments: z.array(attachmentSchema).optional(),
  seriousIssue: seriousIssueSchema.optional().describe(
    "Set on submit or check when the report shows a serious maintenance issue. Flags it for review.",
  ),
  inconsistencies: z.array(z.string()).optional().describe("check: contradictions found by the checker"),
  suspiciousEntries: z.array(z.string()).optional().describe("check: entries that look implausible"),
  notes: z.string().optional(),
  reason: z.string().optional().describe("office_update / reopen: why the change is made"),
  responseText: z.string().optional().describe("technician_respond: the technician's answer to the clarification request"),
  filters: z
    .object({
      reportId: z.string().optional(),
      client: z.string().optional(),
      building: z.string().optional(),
      city: z.string().optional().describe("Area (city)"),
      area: z.string().optional(),
      equipmentId: z.string().optional(),
      technician: z.string().optional(),
      purposeOfVisit: z.string().optional(),
      contractType: z.string().optional(),
      status: z.enum(REPORT_STATUSES).optional(),
      dateFrom: z.string().optional().describe("YYYY-MM-DD, compared with the visit date"),
      dateTo: z.string().optional().describe("YYYY-MM-DD, compared with the visit date"),
    })
    .optional(),
});

type Input = z.infer<typeof inputSchema>;

function cleanFields(fields: Record<string, string> | undefined): {
  fields: Record<string, string>;
  unknown: string[];
} {
  const out: Record<string, string> = {};
  const unknown: string[] = [];
  for (const [key, value] of Object.entries(fields ?? {})) {
    if ((KNOWN_FIELDS as readonly string[]).includes(key)) out[key] = value.trim();
    else unknown.push(key);
  }
  return { fields: out, unknown };
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export async function runServiceReport(input: Input, files: FilesLike): Promise<Record<string, unknown>> {
  const actor: Actor = input.actor;
  const now = nowIso();

  // ---------------------------------------------------------------- submit
  if (input.action === "submit") {
    const denied = requireRole(actor, ["technician"], "submit");
    if (denied) return { ok: false, error: denied };
    const { fields, unknown } = cleanFields(input.fields);
    if (!fields.technicianName) fields.technicianName = actor.name;
    const { id, record } = await createWithSequentialId<ServiceReport>(files, "reports", "SR", (reportId) => {
      const r: ServiceReport = {
        reportId,
        status: "submitted",
        locked: false,
        submittedAt: now,
        submittedBy: actor,
        originalSubmission: { ...fields },
        fields: { ...fields },
        attachments: input.attachments ?? [],
        validation: null,
        validationHistory: [],
        clarificationItems: [],
        clarificationResponses: [],
        approvedAt: null,
        firstApprovedAt: null,
        feedbackRequestId: null,
        feedback: null,
        safetyIssue: null,
        manualFields: input.manualFields ?? [],
        deletedAt: null,
        deletedBy: null,
        audit: [{ at: now, actor, action: "submitted", note: unknown.length ? `ignored unknown fields: ${unknown.join(", ")}` : undefined }],
        updatedAt: now,
      };
      // Safety flag is immediate and independent of checking.
      if (input.seriousIssue) setSafetyIssue(r, input.seriousIssue.summary, input.seriousIssue.safetyCritical, actor);
      return r;
    });
    // The client's WhatsApp feedback request goes out as soon as the report arrives.
    const feedbackRequest = await queueIfPossible(files, id, actor);
    // Every report goes to the checker, complete or not.
    return {
      ok: true,
      reportId: id,
      status: record.status,
      missingFields: missingFields(record.fields),
      ignoredFields: unknown,
      safetyIssue: record.safetyIssue ? { summary: record.safetyIssue.summary, safetyCritical: record.safetyIssue.safetyCritical } : null,
      feedbackRequest,
      nextWorker: "report-checker",
    };
  }

  const reportId = input.reportId?.trim() ?? "";

  // ---------------------------------------------------------------- list (register)
  if (input.action === "list") {
    const denied = requireRole(actor, REGISTER_READER_ROLES, "list");
    if (denied) return { ok: false, error: denied };
    const f = input.filters ?? {};
    const contains = (value: string | undefined, needle: string | undefined) =>
      !needle || (value ?? "").toLowerCase().includes(needle.trim().toLowerCase());
    const reports = await listRecords<ServiceReport>(files, "reports");
    const rows = [];
    for (const r of reports) {
      if (r.deletedAt) continue;
      const visit = r.fields.visitDate ?? "";
      if (!contains(r.reportId, f.reportId)) continue;
      if (!contains(r.fields.clientName, f.client)) continue;
      if (!contains(r.fields.buildingName, f.building)) continue;
      if (!contains(r.fields.city, f.city)) continue;
      if (!contains(r.fields.area, f.area)) continue;
      if (f.equipmentId && normalizeEquipmentId(r.fields.equipmentId ?? "") !== normalizeEquipmentId(f.equipmentId)) continue;
      if (!contains(r.fields.technicianName, f.technician)) continue;
      if (!contains(r.fields.purposeOfVisit, f.purposeOfVisit)) continue;
      if (!contains(r.fields.contractType, f.contractType)) continue;
      if (f.status && r.status !== f.status) continue;
      if (f.dateFrom && (!visit || visit < f.dateFrom)) continue;
      if (f.dateTo && (!visit || visit > f.dateTo)) continue;
      rows.push({
        reportId: r.reportId,
        status: r.status,
        visitDate: visit,
        submittedAt: r.submittedAt,
        clientName: r.fields.clientName ?? "",
        buildingName: r.fields.buildingName ?? "",
        city: r.fields.city ?? "",
        area: r.fields.area ?? "",
        equipmentId: r.fields.equipmentId ?? "",
        unitType: r.fields.unitType ?? "",
        contractType: r.fields.contractType ?? "",
        purposeOfVisit: r.fields.purposeOfVisit ?? "",
        technicianName: r.fields.technicianName ?? "",
        rating: r.feedback?.rating ?? null,
        safety: Boolean(r.safetyIssue?.safetyCritical),
        safetyIssue: r.safetyIssue?.summary ?? null,
        findings: r.status === "awaiting_clarification" ? r.clarificationItems : [],
        checked: r.validation !== null,
        whatsappStatus: (await getRecord<{ status: string }>(files, "whatsapp", r.reportId))?.status ?? null,
        feedback: r.feedback
          ? { rating: r.feedback.rating, comment: r.feedback.comment, receivedAt: r.feedback.receivedAt, reviewed: Boolean(r.feedback.officeReview), flagReason: r.feedback.commentFlagReason, ...feedbackLabel(r.feedback) }
          : null,
        savedAt: r.approvedAt,
      });
    }
    rows.sort((a, b) => b.reportId.localeCompare(a.reportId));
    return { ok: true, count: rows.length, reports: rows };
  }

  // ---------------------------------------------------------------- trash (deleted reports)
  if (input.action === "trash") {
    const denied = requireRole(actor, DELETE_ROLES, "trash");
    if (denied) return { ok: false, error: denied };
    const reports = (await listRecords<ServiceReport>(files, "reports")).filter((r) => r.deletedAt);
    const rows = reports
      .map((r) => ({
        reportId: r.reportId,
        clientName: r.fields.clientName ?? "",
        buildingName: r.fields.buildingName ?? "",
        status: r.status,
        deletedAt: r.deletedAt,
        deletedBy: r.deletedBy?.name ?? "",
      }))
      .sort((a, b) => (b.deletedAt ?? "").localeCompare(a.deletedAt ?? ""));
    return { ok: true, count: rows.length, reports: rows };
  }

  if (!reportId) return { ok: false, error: "reportId is required" };
  const report = await getRecord<ServiceReport>(files, "reports", reportId);
  if (!report) return { ok: false, error: `report not found: ${reportId}` };

  // ---------------------------------------------------------------- get (detail page)
  if (input.action === "get") {
    const denied = requireRole(actor, REGISTER_READER_ROLES, "get");
    if (denied) return { ok: false, error: denied };
    const feedbackRequest = await getRecord(files, "whatsapp", reportId);
    return { ok: true, report, feedbackRequest: feedbackRequest ?? null };
  }

  // ---------------------------------------------------------------- delete / restore (soft, archive)
  if (input.action === "delete" || input.action === "restore") {
    const denied = requireRole(actor, DELETE_ROLES, input.action);
    if (denied) return { ok: false, error: denied };
    const deleting = input.action === "delete";
    const result = await updateRecord<ServiceReport, Record<string, unknown>>(files, "reports", reportId, (r) => {
      if (deleting && r.deletedAt) return { result: { ok: false, error: `${reportId} is already in the archive` } };
      if (!deleting && !r.deletedAt) return { result: { ok: false, error: `${reportId} is not in the archive` } };
      r.deletedAt = deleting ? now : null;
      r.deletedBy = deleting ? actor : null;
      audit(r, { at: now, actor, action: deleting ? "deleted" : "restored" });
      r.updatedAt = now;
      return { value: r, result: { ok: true, reportId, deleted: deleting } };
    });
    return result as Record<string, unknown>;
  }

  // ---------------------------------------------------------------- technician views (Q14)
  if (input.action === "technician_status" || input.action === "technician_respond") {
    const denied = requireRole(actor, ["technician"], input.action);
    if (denied) return { ok: false, error: denied };
    if (!sameName(report.submittedBy.name, actor.name)) {
      return { ok: false, error: "technicians can only see reports they submitted" };
    }
    if (input.action === "technician_status") {
      return {
        ok: true,
        reportId,
        status: report.status,
        clarificationRequested: report.status === "awaiting_clarification" ? report.clarificationItems : [],
      };
    }
    const text = input.responseText?.trim() ?? "";
    if (!text) return { ok: false, error: "responseText is required" };
    if (report.status !== "awaiting_clarification") {
      return { ok: false, error: `no clarification is pending on ${reportId} (status ${report.status})` };
    }
    await updateRecord<ServiceReport, null>(files, "reports", reportId, (r) => {
      r.clarificationResponses.push({ at: now, by: actor, text });
      audit(r, { actor, action: "technician_clarification_response", note: text });
      r.updatedAt = now;
      return { value: r, result: null };
    });
    await notify(files, {
      audience: "maintenance",
      priority: "normal",
      kind: "technician_clarification_response",
      reportId,
      message: `Technician ${actor.name} answered the clarification request on ${reportId}: ${text}`,
    });
    return { ok: true, reportId, status: report.status, recorded: true, nextStep: "maintenance team update the report" };
  }

  // ---------------------------------------------------------------- office_update (correct before save)
  if (input.action === "office_update") {
    const denied = requireRole(actor, REPORT_EDITOR_ROLES, "office_update");
    if (denied) return { ok: false, error: denied };
    const { fields: changes, unknown } = cleanFields(input.fields);
    if (Object.keys(changes).length === 0 && !(input.attachments?.length)) {
      return { ok: false, error: "no recognised fields or attachments to update", ignoredFields: unknown };
    }
    const result = await updateRecord<ServiceReport, Record<string, unknown>>(files, "reports", reportId, (r) => {
      if (r.locked || r.status === "approved") {
        return { result: { ok: false, error: `${reportId} is approved and locked. Reopen it first.` } };
      }
      const changed: string[] = [];
      for (const [field, value] of Object.entries(changes)) {
        const old = r.fields[field] ?? "";
        if (old === value) continue;
        r.fields[field] = value;
        changed.push(field);
        audit(r, { at: now, actor, action: "field_changed", field, oldValue: old, newValue: value, reason: input.reason?.trim() || undefined });
      }
      for (const a of input.attachments ?? []) {
        r.attachments.push(a);
        audit(r, { at: now, actor, action: "attachment_added", newValue: `${a.name} (${a.reference})`, reason: input.reason?.trim() || undefined });
      }
      r.status = "ready_for_recheck";
      r.updatedAt = now;
      return { value: r, result: { ok: true, reportId, status: r.status, changedFields: changed, ignoredFields: unknown, nextWorker: "report-checker" } };
    });
    // A correction may add the details the WhatsApp request was waiting for.
    if ((result as { ok?: boolean }).ok) {
      return { ...(result as Record<string, unknown>), feedbackRequest: await queueIfPossible(files, reportId, actor) };
    }
    return result as Record<string, unknown>;
  }

  // ---------------------------------------------------------------- approve = save it to the records
  if (input.action === "approve") {
    const denied = requireRole(actor, REPORT_SAVER_ROLES, "approve");
    if (denied) return { ok: false, error: denied };
    const result = await updateRecord<ServiceReport, Record<string, unknown>>(files, "reports", reportId, (r) => {
      if (r.status !== "ready_to_save" || !r.validation?.passed) {
        return { result: { ok: false, error: `${reportId} cannot be saved yet (${r.status.replaceAll("_", " ")}). Fix the findings first; it is checked again automatically.` } };
      }
      r.status = "approved";
      r.locked = true;
      r.approvedAt = now;
      r.firstApprovedAt ??= now;
      audit(r, { at: now, actor, action: "approved", note: input.notes?.trim() || "Reviewed and saved to the records" });
      r.updatedAt = now;
      return { value: r, result: { ok: true, reportId, status: r.status, savedAt: now, disclaimer: VALIDATION_DISCLAIMER } };
    });
    if ((result as { ok?: boolean }).ok) {
      // Add the visit to the equipment's service history.
      await updateRecord<EquipmentRecord, null>(files, "equipment", normalizeEquipmentId(report.fields.equipmentId ?? ""), (e) => {
        if (e.serviceHistory.some((h) => h.reportId === reportId)) return { result: null };
        e.serviceHistory.push({ reportId, visitDate: report.fields.visitDate ?? "", approvedAt: now });
        return { value: e, result: null };
      });
      // Send the client a copy of the report (best effort).
      const copy = await sendReportCopy(files, report);
      return { ...(result as Record<string, unknown>), reportCopy: copy };
    }
    return result as Record<string, unknown>;
  }

  // ---------------------------------------------------------------- reopen (admin / manager only)
  if (input.action === "reopen") {
    const denied = requireRole(actor, REPORT_REOPEN_ROLES, "reopen");
    if (denied) return { ok: false, error: denied };
    const reason = input.reason?.trim() ?? "";
    if (REOPEN_REASON_REQUIRED && !reason) return { ok: false, error: "a reason is required to reopen an approved report" };
    const result = await updateRecord<ServiceReport, Record<string, unknown>>(files, "reports", reportId, (r) => {
      if (r.status !== "approved") {
        return { result: { ok: false, error: `only approved reports can be reopened (${reportId} is ${r.status})` } };
      }
      r.status = "reopened";
      r.locked = false;
      r.approvedAt = null;
      audit(r, { at: now, actor, action: "reopened", reason: reason || undefined });
      r.updatedAt = now;
      return { value: r, result: { ok: true, reportId, status: r.status, reasonRecorded: reason || null, nextStep: "correct the report with office_update; it is then re-checked" } };
    });
    return result as Record<string, unknown>;
  }

  // ---------------------------------------------------------------- check (rule-based)
  const denied = requireRole(actor, ["report_checker"], "check");
  if (denied) return { ok: false, error: denied };
  if (!["submitted", "ready_for_recheck", "reopened", "ready_to_save"].includes(report.status)) {
    return {
      ok: false,
      error: `${reportId} is ${report.status}; only new, corrected or reopened reports are checked`,
    };
  }
  const today = isoDate();
  const missing = missingFields(report.fields);
  const deterministic = await deterministicInconsistencies(files, report.fields, today);
  const inconsistencies = [...deterministic, ...(input.inconsistencies ?? []).map((s) => s.trim()).filter(Boolean)];
  const suspicious = (input.suspiciousEntries ?? []).map((s) => s.trim()).filter(Boolean);
  const passed = missing.length === 0 && inconsistencies.length === 0 && suspicious.length === 0;
  const validation: ValidationResult = {
    checkedAt: now,
    checkedBy: actor,
    passed,
    missingFields: missing,
    inconsistencies,
    suspiciousEntries: suspicious,
    notes: input.notes?.trim() ?? "",
    disclaimer: VALIDATION_DISCLAIMER,
  };

  const outcome = await updateRecord<ServiceReport, Record<string, unknown>>(files, "reports", reportId, async (r) => {
    if (r.updatedAt !== report.updatedAt) {
      return { result: { ok: false, error: `${reportId} changed while it was being checked. Run the check again.` } };
    }
    r.validation = validation;
    r.validationHistory.push(validation);
    if (input.seriousIssue) setSafetyIssue(r, input.seriousIssue.summary, input.seriousIssue.safetyCritical, actor);
    if (!passed) {
      r.status = "awaiting_clarification";
      r.clarificationItems = [
        ...missing.map((f) => `missing: ${f}`),
        ...inconsistencies.map((s) => `inconsistent: ${s}`),
        ...suspicious.map((s) => `suspicious: ${s}`),
      ];
      audit(r, { at: now, actor, action: "validation_failed", note: r.clarificationItems.join("; ") });
      r.updatedAt = now;
      return { value: r, result: { ok: true, reportId, status: r.status, passed: false, clarificationItems: r.clarificationItems } };
    }
    // Passing the check does not save the report: the maintenance team reviews it (and the client's feedback) and saves it.
    r.status = "ready_to_save";
    r.clarificationItems = [];
    audit(r, { at: now, actor, action: "validation_passed", note: VALIDATION_DISCLAIMER });
    r.updatedAt = now;
    return { value: r, result: { ok: true, reportId, status: r.status, passed: true, disclaimer: VALIDATION_DISCLAIMER, nextStep: "maintenance team review and save" } };
  });

  if (!passed) {
    await notify(files, {
      audience: "maintenance",
      priority: "normal",
      kind: "clarification_needed",
      reportId,
      message: `Report ${reportId} needs clarification from technician ${report.fields.technicianName ?? report.submittedBy.name}: ${[
        ...missing.map((f) => `missing ${f}`),
        ...inconsistencies,
        ...suspicious,
      ].join("; ")}`,
    });
  }

  return outcome;
}

export default defineTool({
  description: prompt`
    The GITECH maintenance report record. Every action needs actor {name, role}.
    submit (technician): new report; the system assigns the permanent SR-YYYYMMDD-NNN id and
      queues the client's WhatsApp feedback request at once. A seriousIssue is flagged for review.
    technician_status / technician_respond (technician, own reports only).
    check (report_checker, automatic): record validation; passes → ready_to_save; otherwise awaiting_clarification
      and the maintenance team is notified.
    approve (maintenance / admin / manager): after review, save a ready_to_save report to the records; it is then locked.
    office_update (maintenance / admin / manager): correct fields before saving; audited.
    reopen (admin / manager): unlock an approved report for correction; audited.
    delete / restore / trash (admin / manager): soft-delete (archive) a report, restore it, or list the archive.
    get / list: report detail and the searchable reports register.
    Never invent field values.
  `,
  effect: ({ action }) => (["get", "list", "trash", "technician_status"].includes(action) ? "read" : "write"),
  inputSchema,
  async execute(input, ctx) {
    // Round-trip through JSON so the model always receives plain JSON.
    return JSON.parse(JSON.stringify(await runServiceReport(input, ctx.host.files as unknown as FilesLike)));
  },
});
