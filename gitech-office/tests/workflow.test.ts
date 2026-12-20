// Deterministic workflow tests (no model, no network).
// Run: npm test
import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import type { EquipmentRecord, FeedbackRequest, Notification, ServiceReport } from "../bot/lib/model.ts";
import { createWithSequentialId, dateKey, getRecord, listRecords, type FilesLike } from "../bot/lib/store.ts";
import { runDailyDashboard } from "../bot/tools/daily_dashboard.ts";
import { runEquipmentRegistry } from "../bot/tools/equipment_registry.ts";
import { runServiceReport } from "../bot/tools/service_report.ts";
import { runWhatsappFeedback } from "../bot/tools/whatsapp_feedback.ts";
import { isoDate } from "../bot/lib/store.ts";

class MemoryFiles implements FilesLike {
  readonly capabilities = { conflictDetection: true };
  data = new Map<string, string>();
  async read(path: string) {
    return this.data.get(path);
  }
  async write(path: string, text: string, options?: { ifMatch?: string | null }) {
    await new Promise((r) => setImmediate(r)); // let concurrent calls interleave
    if (options?.ifMatch === null && this.data.has(path)) throw new Error("conflict");
    this.data.set(path, text);
  }
  async list(prefix = "") {
    return [...this.data.keys()].filter((k) => k.startsWith(prefix)).sort().map((path) => ({ path }));
  }
  async exists(path: string) {
    return this.data.has(path);
  }
}

const tech = { name: "Ahmed Ali", role: "technician" as const };
const otherTech = { name: "Sara Noor", role: "technician" as const };
const maintenance = { name: "Mona Maintenance", role: "maintenance" as const };
const opsManager = { name: "Omar Ops", role: "operations_manager" as const };
const admin = { name: "Sam Admin", role: "admin" as const };
const checker = { name: "Report Checker", role: "report_checker" as const };
const manager = { name: "Khalid Manager", role: "manager" as const };
const whatsapp = { name: "WhatsApp feedback", role: "system" as const };

const completeFields = {
  visitDate: "2026-12-10",
  clientName: "Al Noor Towers",
  buildingName: "Tower A",
  equipmentId: "eq-0001",
  unitType: "lift",
  contractType: "paid regular",
  purposeOfVisit: "maintenance",
  technicianName: "Ahmed Ali",
  clientPhone: "+971501234567",
  workDone: "Monthly preventive maintenance; lubricated guide rails; tested door sensors.",
};

let files: MemoryFiles;

async function registerEquipment() {
  const r = await runEquipmentRegistry(
    { action: "register", actor: admin, equipmentId: "EQ-0001", clientName: "Al Noor Towers", buildingName: "Tower A", equipmentType: "lift" },
    files,
  );
  assert.equal(r.ok, true, JSON.stringify(r));
}

async function submit(fields: Record<string, string>, extra: Record<string, unknown> = {}) {
  const r = await runServiceReport({ action: "submit", actor: tech, fields, ...extra } as never, files);
  assert.equal(r.ok, true, JSON.stringify(r));
  return r.reportId as string;
}

async function check(reportId: string, extra: Record<string, unknown> = {}) {
  return runServiceReport({ action: "check", actor: checker, reportId, ...extra } as never, files);
}

async function approvedReport(): Promise<string> {
  await registerEquipment();
  const id = await submit(completeFields);
  const r = await check(id);
  assert.equal(r.passed, true, JSON.stringify(r));
  const saved = await runServiceReport({ action: "approve", actor: maintenance, reportId: id } as never, files);
  assert.equal(saved.ok, true, JSON.stringify(saved));
  return id;
}

const report = (id: string) => getRecord<ServiceReport>(files, "reports", id) as Promise<ServiceReport>;

beforeEach(() => {
  files = new MemoryFiles();
});

describe("report IDs (Q2)", () => {
  it("uses SR-YYYYMMDD-NNN and stays unique under simultaneous submissions", async () => {
    const ids = await Promise.all(Array.from({ length: 25 }, () => submit(completeFields)));
    assert.equal(new Set(ids).size, 25);
    const today = dateKey();
    for (const id of ids) assert.match(id, new RegExp(`^SR-${today}-\\d{3}$`));
    assert.deepEqual(
      [...ids].sort(),
      Array.from({ length: 25 }, (_, i) => `SR-${today}-${String(i + 1).padStart(3, "0")}`),
    );
  });

  it("restarts the sequence on a new date", async () => {
    const a = await createWithSequentialId(files, "reports", "SR", (id) => ({ id }), new Date("2026-12-10T10:00:00Z"));
    const b = await createWithSequentialId(files, "reports", "SR", (id) => ({ id }), new Date("2026-12-10T11:00:00Z"));
    const c = await createWithSequentialId(files, "reports", "SR", (id) => ({ id }), new Date("2026-12-11T09:00:00Z"));
    assert.deepEqual([a.id, b.id, c.id], ["SR-20261210-001", "SR-20261210-002", "SR-20261211-001"]);
  });

  it("does not let a caller choose or change the ID", async () => {
    await registerEquipment();
    const id = await submit(completeFields, { reportId: "SR-CUSTOM" });
    assert.notEqual(id, "SR-CUSTOM");
    await runServiceReport({ action: "office_update", actor: maintenance, reportId: id, fields: { workDone: "corrected" } } as never, files);
    assert.equal((await report(id)).reportId, id);
  });
});

describe("checking, clarification and approval", () => {
  it("sends incomplete reports to the checker, blocks approval, and loops until valid", async () => {
    await registerEquipment();
    const { workDone: _omit, ...partial } = completeFields;
    const sub = await runServiceReport({ action: "submit", actor: tech, fields: partial } as never, files);
    assert.equal(sub.nextWorker, "report-checker");
    assert.deepEqual(sub.missingFields, ["workDone"]);
    const id = sub.reportId as string;

    const c1 = await check(id);
    assert.equal(c1.passed, false);
    assert.equal((await report(id)).status, "awaiting_clarification");
    const notes = await listRecords<Notification>(files, "notifications");
    assert.ok(notes.some((n) => n.audience === "maintenance" && n.kind === "clarification_needed" && n.reportId === id));

    // technician sees status and answers
    const st = await runServiceReport({ action: "technician_status", actor: tech, reportId: id } as never, files);
    assert.deepEqual(st.clarificationRequested, ["missing: workDone"]);
    const other = await runServiceReport({ action: "technician_status", actor: otherTech, reportId: id } as never, files);
    assert.equal(other.ok, false);
    const resp = await runServiceReport(
      { action: "technician_respond", actor: tech, reportId: id, responseText: "Replaced door roller" } as never,
      files,
    );
    assert.equal(resp.ok, true);

    // technicians cannot edit; maintenance can
    const techEdit = await runServiceReport({ action: "office_update", actor: tech, reportId: id, fields: { workDone: "x" } } as never, files);
    assert.equal(techEdit.ok, false);
    const upd = await runServiceReport(
      { action: "office_update", actor: maintenance, reportId: id, fields: { workDone: "Replaced door roller" }, reason: "confirmed by phone" } as never,
      files,
    );
    assert.equal(upd.ok, true);
    assert.equal(upd.nextWorker, "report-checker");
    const r = await report(id);
    assert.equal(r.status, "ready_for_recheck");
    assert.equal(r.originalSubmission.workDone, undefined, "original submission must stay as submitted");
    const change = r.audit.find((a) => a.action === "field_changed");
    assert.deepEqual(
      { field: change?.field, oldValue: change?.oldValue, newValue: change?.newValue, reason: change?.reason, by: change?.actor.name },
      { field: "workDone", oldValue: "", newValue: "Replaced door roller", reason: "confirmed by phone", by: "Mona Maintenance" },
    );

    const c2 = await check(id);
    assert.equal(c2.passed, true);
    assert.equal((await report(id)).status, "ready_to_save", "passing the check does not save it");
    assert.equal((await report(id)).locked, false);
    const save = await runServiceReport({ action: "approve", actor: maintenance, reportId: id } as never, files);
    assert.equal(save.ok, true);
    const done = await report(id);
    assert.equal(done.status, "approved");
    assert.equal(done.locked, true);
    assert.match(done.validation!.disclaimer, /does not certify/);
  });

  it("treats checker contradictions as blocking", async () => {
    await registerEquipment();
    const id = await submit(completeFields);
    const r = await check(id, { inconsistencies: ["parts used says none but work done says motor replaced"] });
    assert.equal(r.passed, false);
  });

  it("does not block on unregistered equipment (register is optional during rollout)", async () => {
    const id = await submit(completeFields); // equipmentId "eq-0001" is not registered
    const r = await check(id);
    assert.equal(r.passed, true, JSON.stringify(r));
    assert.equal((await report(id)).status, "ready_to_save");
  });

  it("adds approved visits to the equipment service history", async () => {
    const id = await approvedReport();
    const eq = await getRecord<EquipmentRecord>(files, "equipment", "EQ-0001");
    assert.deepEqual(eq?.serviceHistory.map((h) => h.reportId), [id]);
  });
});

describe("approved reports: lock and reopen", () => {
  it("refuses edits until reopened, audits the reopen, and requires re-validation", async () => {
    const id = await approvedReport();
    const locked = await runServiceReport({ action: "office_update", actor: maintenance, reportId: id, fields: { workDone: "x" } } as never, files);
    assert.equal(locked.ok, false);
    const byTech = await runServiceReport({ action: "reopen", actor: tech, reportId: id } as never, files);
    assert.equal(byTech.ok, false);
    const byOps = await runServiceReport({ action: "reopen", actor: opsManager, reportId: id } as never, files);
    assert.equal(byOps.ok, false);
    const byMaintenance = await runServiceReport({ action: "reopen", actor: maintenance, reportId: id } as never, files);
    assert.equal(byMaintenance.ok, false, "maintenance cannot reopen saved history");

    const re = await runServiceReport({ action: "reopen", actor: admin, reportId: id, reason: "wrong part number" } as never, files);
    assert.equal(re.ok, true);
    let r = await report(id);
    assert.equal(r.status, "reopened");
    assert.equal(r.locked, false);
    assert.equal(r.audit.find((a) => a.action === "reopened")?.reason, "wrong part number");

    await runServiceReport({ action: "office_update", actor: maintenance, reportId: id, fields: { partsUsed: "Door roller DR-22" } } as never, files);
    r = await report(id);
    assert.equal(r.status, "ready_for_recheck");
    const again = await check(id);
    assert.equal(again.passed, true);
    assert.equal((await runServiceReport({ action: "approve", actor: maintenance, reportId: id } as never, files)).ok, true);
    // no duplicate WhatsApp request after correction and re-saving
    assert.equal((await listRecords(files, "whatsapp")).length, 1);
  });

  it("admin can reopen without a reason (reason optional)", async () => {
    const id = await approvedReport();
    const re = await runServiceReport({ action: "reopen", actor: admin, reportId: id } as never, files);
    assert.equal(re.ok, true);
  });
});

describe("safety flag", () => {
  it("flags a safety issue immediately at submission, even for an incomplete report", async () => {
    const sub = await runServiceReport(
      {
        action: "submit",
        actor: tech,
        fields: { clientName: "Al Noor Towers", buildingName: "Tower A" },
        seriousIssue: { summary: "Brake not holding; lift taken out of service", safetyCritical: true },
      } as never,
      files,
    );
    assert.equal(sub.ok, true);
    assert.equal((sub.safetyIssue as { safetyCritical: boolean }).safetyCritical, true);
    const r = await report(sub.reportId as string);
    assert.equal(r.status, "submitted");
    assert.equal(r.safetyIssue?.safetyCritical, true);
    assert.equal(r.safetyIssue?.summary, "Brake not holding; lift taken out of service");
  });

  it("keeps the first safety flag when the check also flags one", async () => {
    const id = await submit(completeFields, { seriousIssue: { summary: "Door lock fault", safetyCritical: true } });
    await check(id, { seriousIssue: { summary: "Door lock fault again", safetyCritical: true } });
    const r = await report(id);
    assert.equal(r.safetyIssue?.summary, "Door lock fault");
  });
});

describe("customer feedback", () => {
  it("queues exactly one bilingual request as soon as the report arrives", async () => {
    await registerEquipment();
    const id = await submit(completeFields);
    assert.equal((await report(id)).status, "submitted");
    const req = await getRecord<FeedbackRequest>(files, "whatsapp", id);
    assert.equal(req?.status, "queued");
    assert.match(req!.messageEn, /Hello Al Noor Towers, the GITECH maintenance team visited Tower A on 2026-12-10/);
    assert.match(req!.messageAr, /Al Noor Towers/);
  });

  it("waits for the client's number; a correction that adds it sends the request", async () => {
    await registerEquipment();
    const { clientPhone: _p, ...noPhone } = completeFields;
    const sub = await runServiceReport({ action: "submit", actor: tech, fields: noPhone } as never, files);
    const id = sub.reportId as string;
    assert.equal((sub.feedbackRequest as { queued: boolean }).queued, false);
    const r = await runWhatsappFeedback({ action: "record_feedback", actor: whatsapp, reportId: id, rating: 5 } as never, files);
    assert.equal(r.ok, false, "no feedback without a request");
    const upd = await runServiceReport({ action: "office_update", actor: maintenance, reportId: id, fields: { clientPhone: "+971501234567" } } as never, files);
    assert.equal((upd.feedbackRequest as { queued: boolean }).queued, true);
    assert.equal((await getRecord<FeedbackRequest>(files, "whatsapp", id))?.status, "queued");
  });

  it("labels feedback for the office and lets maintenance mark it reviewed", async () => {
    const { feedbackLabel } = await import("../bot/lib/workflow.ts");
    const f = (rating: number, comment = "", flagged = false) => feedbackLabel({ rating, comment, commentFlaggedForReview: flagged, officeReview: null });
    assert.deepEqual(f(2), { label: "complaint", needsReview: true });
    assert.deepEqual(f(5, "door still squeaks"), { label: "comment_to_review", needsReview: true });
    assert.deepEqual(f(5), { label: "positive", needsReview: false });

    const id = await approvedReport();
    await runWhatsappFeedback({ action: "record_feedback", actor: whatsapp, reportId: id, rating: 4, comment: "ok but late" } as never, files);
    const byOps = await runWhatsappFeedback({ action: "mark_reviewed", actor: opsManager, reportId: id } as never, files);
    assert.equal(byOps.ok, false);
    const ok = await runWhatsappFeedback({ action: "mark_reviewed", actor: maintenance, reportId: id, note: "called the client" } as never, files);
    assert.equal(ok.ok, true);
    const fb = (await report(id)).feedback!;
    assert.equal(feedbackLabel(fb).needsReview, false);
    assert.equal(fb.officeReview?.note, "called the client");
  });

  it("flags ratings 1–3 as a complaint for review (no case workflow)", async () => {
    for (const rating of [1, 2, 3]) {
      files = new MemoryFiles();
      const id = await approvedReport();
      const r = await runWhatsappFeedback({ action: "record_feedback", actor: whatsapp, reportId: id, rating, comment: "late" } as never, files);
      assert.equal(r.outcome, "escalated");
      assert.equal(r.nextWorker, "");
      assert.equal((await report(id)).feedback?.rating, rating);
    }
  });

  it("records 4–5 as positive without a case; a worrying comment is only flagged", async () => {
    const id = await approvedReport();
    const r = await runWhatsappFeedback(
      { action: "record_feedback", actor: whatsapp, reportId: id, rating: 4, comment: "Good, but the door still squeaks", flagComment: { reason: "unfinished work" } } as never,
      files,
    );
    assert.equal(r.outcome, "positive");
    assert.equal(r.commentFlaggedForReview, true);
    const dup = await runWhatsappFeedback({ action: "record_feedback", actor: whatsapp, reportId: id, rating: 1 } as never, files);
    assert.equal(dup.ok, false, "second feedback must not overwrite the first");
  });

  it("respects opt-out and limits retries of failed messages", async () => {
    await runWhatsappFeedback({ action: "record_opt_out", actor: maintenance, phone: "+971 50 123 4567" } as never, files);
    const id = await approvedReport();
    assert.equal((await getRecord<FeedbackRequest>(files, "whatsapp", id))?.status, "skipped_opt_out");

    files = new MemoryFiles();
    const id2 = await approvedReport();
    for (let i = 0; i < 3; i++) {
      const f = await runWhatsappFeedback({ action: "record_delivery_status", actor: whatsapp, reportId: id2, deliveryStatus: "failed", error: "timeout" } as never, files);
      assert.equal(f.ok, true);
      const retry = await runWhatsappFeedback({ action: "retry", actor: maintenance, reportId: id2 } as never, files);
      assert.equal(retry.ok, i < 2, `retry ${i + 1}`);
    }
  });
});

describe("roles, register and dashboard access", () => {
  it("searches and filters the register; technicians are refused", async () => {
    const id = await approvedReport();
    await submit({ ...completeFields, clientName: "Other Client" });
    const byClient = await runServiceReport({ action: "list", actor: maintenance, filters: { client: "al noor" } } as never, files);
    assert.deepEqual((byClient.reports as { reportId: string }[]).map((r) => r.reportId), [id]);
    const byStatus = await runServiceReport({ action: "list", actor: maintenance, filters: { status: "submitted" } } as never, files);
    assert.equal(byStatus.count, 1);
    const denied = await runServiceReport({ action: "list", actor: tech } as never, files);
    assert.equal(denied.ok, false);
    const detail = await runServiceReport({ action: "get", actor: tech, reportId: id } as never, files);
    assert.equal(detail.ok, false);
  });

  it("operations manager is read-only; maintenance can save; admin can do everything", async () => {
    await registerEquipment();
    const id = await submit(completeFields);
    await check(id);

    const opsSave = await runServiceReport({ action: "approve", actor: opsManager, reportId: id } as never, files);
    assert.equal(opsSave.ok, false, "operations manager cannot save");
    const opsEdit = await runServiceReport({ action: "office_update", actor: opsManager, reportId: id, fields: { workDone: "x" } } as never, files);
    assert.equal(opsEdit.ok, false, "operations manager cannot edit");

    const save = await runServiceReport({ action: "approve", actor: maintenance, reportId: id } as never, files);
    assert.equal(save.ok, true);
    const reopened = await runServiceReport({ action: "reopen", actor: admin, reportId: id } as never, files);
    assert.equal(reopened.ok, true);
  });

  it("shows the daily operational picture", async () => {
    const id = await approvedReport();
    await submit(completeFields, { seriousIssue: { summary: "Exposed wiring in machine room", safetyCritical: true } });
    await runWhatsappFeedback({ action: "record_feedback", actor: whatsapp, reportId: id, rating: 3 } as never, files);
    const d = await runDailyDashboard({ actor: maintenance }, files);
    assert.equal((d.reportsReceivedToday as unknown[]).length, 2);
    assert.equal((d.safetyIssues as unknown[]).length, 1);
    assert.equal((d.urgentSafetyIssues as unknown[]).length, 1);
    assert.equal((d.feedbackReceivedToday as unknown[]).length, 1);
    const denied = await runDailyDashboard({ actor: tech }, files);
    assert.equal(denied.ok, false);
  });

  it("refuses duplicate equipment IDs; only admin/manager register", async () => {
    await registerEquipment();
    const dup = await runEquipmentRegistry(
      { action: "register", actor: admin, equipmentId: " eq-0001 ", clientName: "X", buildingName: "Y", equipmentType: "lift" },
      files,
    );
    assert.equal(dup.ok, false);
    const byTech = await runEquipmentRegistry(
      { action: "register", actor: tech, equipmentId: "EQ-9", clientName: "X", buildingName: "Y", equipmentType: "lift" },
      files,
    );
    assert.equal(byTech.ok, false);
    const byMaintenance = await runEquipmentRegistry(
      { action: "register", actor: maintenance, equipmentId: "EQ-9", clientName: "X", buildingName: "Y", equipmentType: "lift" },
      files,
    );
    assert.equal(byMaintenance.ok, false, "maintenance cannot register equipment");
  });
});

describe("saving to the records", () => {
  it("only maintenance/admin/manager save, and only after the check passed", async () => {
    await registerEquipment();
    const { workDone: _w, ...partial } = completeFields;
    const bad = await submit(partial);
    await check(bad);
    const refused = await runServiceReport({ action: "approve", actor: maintenance, reportId: bad } as never, files);
    assert.equal(refused.ok, false);
    const good = await submit(completeFields);
    await check(good);
    assert.equal((await runServiceReport({ action: "approve", actor: opsManager, reportId: good } as never, files)).ok, false);
    assert.equal((await runServiceReport({ action: "approve", actor: tech, reportId: good } as never, files)).ok, false);
    assert.equal((await runServiceReport({ action: "approve", actor: maintenance, reportId: good } as never, files)).ok, true);
    const eq = await getRecord<EquipmentRecord>(files, "equipment", "EQ-0001");
    assert.deepEqual(eq?.serviceHistory.map((h) => h.reportId), [good]);
  });
});

describe("soft delete (archive)", () => {
  it("admin archives and restores a report; maintenance cannot delete", async () => {
    const id = await approvedReport();
    const byMaintenance = await runServiceReport({ action: "delete", actor: maintenance, reportId: id } as never, files);
    assert.equal(byMaintenance.ok, false);
    const del = await runServiceReport({ action: "delete", actor: admin, reportId: id } as never, files);
    assert.equal(del.ok, true);
    const list = await runServiceReport({ action: "list", actor: admin } as never, files);
    assert.equal((list.reports as unknown[]).length, 0, "deleted reports are hidden from the register");
    const trash = await runServiceReport({ action: "trash", actor: admin } as never, files);
    assert.equal((trash.reports as unknown[]).length, 1);
    const restore = await runServiceReport({ action: "restore", actor: admin, reportId: id } as never, files);
    assert.equal(restore.ok, true);
    assert.equal((await report(id)).deletedAt, null);
  });

  it("admin archives and restores equipment; deleted equipment is hidden", async () => {
    await registerEquipment();
    const del = await runEquipmentRegistry({ action: "delete", actor: admin, equipmentId: "EQ-0001" }, files);
    assert.equal(del.ok, true);
    const list = await runEquipmentRegistry({ action: "list", actor: admin }, files);
    assert.equal((list.equipment as unknown[]).length, 0);
    const restore = await runEquipmentRegistry({ action: "restore", actor: admin, equipmentId: "EQ-0001" }, files);
    assert.equal(restore.ok, true);
    assert.equal((await getRecord<EquipmentRecord>(files, "equipment", "EQ-0001"))?.deletedAt, null);
  });
});

describe("office actions from the pages (no AI)", () => {
  it("refuses machine roles and read-only roles, and checks automatically after a correction", async () => {
    const { runOfficeAction } = await import("../bot/lib/office-actions.ts");
    await registerEquipment();
    const { workDone: _w, ...partial } = completeFields;
    const id = await submit(partial);
    await check(id);
    for (const role of ["system", "report_checker", "technician", "operations_manager"]) {
      const r = await runOfficeAction("office_update", { reportId: id, fields: { workDone: "x" } }, { name: "x", role } as never, files);
      assert.equal(r.ok, false, role);
    }
    const r = await runOfficeAction("office_update", { reportId: id, fields: { workDone: "Replaced door roller" } }, maintenance, files);
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal((r.check as { passed: boolean }).passed, true);
    assert.equal((await report(id)).status, "ready_to_save");
  });
});

describe("sign-in (accounts & sessions)", () => {
  it("seeds a default admin and verifies login", async () => {
    const { ensureAdmin, verifyLogin, listUsers } = await import("../bot/lib/auth.ts");
    await ensureAdmin(files);
    const users = await listUsers(files);
    assert.equal(users.length, 1);
    assert.equal(users[0]!.username, "admin");
    assert.equal(users[0]!.role, "admin");
    assert.ok(await verifyLogin(files, "admin", "1123"));
    assert.equal(await verifyLogin(files, "admin", "wrong"), null);
    await ensureAdmin(files); // idempotent: does not re-seed
    assert.equal((await listUsers(files)).length, 1);
  });

  it("creates users, resolves sessions, and enforces disabled + password reset", async () => {
    const { createUser, verifyLogin, createSession, sessionUser, setDisabled, setPassword } = await import("../bot/lib/auth.ts");
    const r = await createUser(files, { username: "Tech1", name: "Ahmed", role: "technician", password: "pass123", createdBy: "admin" });
    assert.equal(r.ok, true);
    const dup = await createUser(files, { username: "tech1", name: "X", role: "technician", password: "pass123", createdBy: "admin" });
    assert.equal(dup.ok, false, "duplicate username refused (case-insensitive)");
    assert.ok(await verifyLogin(files, "tech1", "pass123"));
    const session = await createSession(files, "tech1");
    assert.equal((await sessionUser(files, session.token))?.role, "technician");
    await setDisabled(files, "tech1", true);
    assert.equal(await verifyLogin(files, "tech1", "pass123"), null);
    assert.equal(await sessionUser(files, session.token), null, "disabled user's session is rejected");
    await setDisabled(files, "tech1", false);
    await setPassword(files, "tech1", "newpass");
    assert.equal(await verifyLogin(files, "tech1", "pass123"), null);
    assert.ok(await verifyLogin(files, "tech1", "newpass"));
  });
});

describe("account email", () => {
  it("is optional, checked when given, and can be changed later", async () => {
    const { createUser, listUsers, setEmail } = await import("../bot/lib/auth.ts");
    const files = new MemoryFiles();
    const mk = (username: string, email?: string) => createUser(files, { username, name: "N", email, role: "technician", password: "pass123", createdBy: "admin" });
    assert.equal((await mk("a1")).user?.email, "");
    assert.equal((await mk("a2", " Ahmed@Company.com ")).user?.email, "ahmed@company.com");
    assert.equal((await mk("a3", "not-an-email")).ok, false);
    assert.equal(await setEmail(files, "a1", "x@y.ae"), true);
    assert.equal(await setEmail(files, "a1", "bad"), false);
    assert.equal(await setEmail(files, "nobody", "x@y.ae"), false);
    assert.equal((await listUsers(files)).find((u) => u.username === "a1")?.email, "x@y.ae");
  });
});

describe("equipment full data & manual entry", () => {
  it("stores the full client/unit data on the register and returns it in the list", async () => {
    const r = await runEquipmentRegistry(
      { action: "register", actor: admin, equipmentId: "L-1001", clientName: "Al Noor Towers", buildingName: "Tower A", equipmentType: "lift", city: "Abu Dhabi", area: "Al Shamkha", clientAccountNo: "ACC-0451", buildingAddress: "Building 12", unitGroup: "Group 1", clientPhone: "+971501234567" },
      files,
    );
    assert.equal(r.ok, true);
    const e = await getRecord<EquipmentRecord>(files, "equipment", "L-1001");
    assert.equal(e?.city, "Abu Dhabi");
    assert.equal(e?.area, "Al Shamkha");
    assert.equal(e?.clientAccountNo, "ACC-0451");
    assert.equal(e?.buildingAddress, "Building 12");
    assert.equal(e?.clientPhone, "+971501234567");
    const list = await runEquipmentRegistry({ action: "list", actor: admin }, files);
    assert.equal((list.equipment as { area: string }[])[0]!.area, "Al Shamkha");
  });

  it("records manual fields on submit so the office can review them", async () => {
    const id = await submit(completeFields, { manualFields: ["equipmentId", "clientName", "buildingName", "unitType", "city", "area"] });
    const r = await report(id);
    assert.ok(r.manualFields.includes("clientName"));
    assert.ok(r.manualFields.includes("area"));
    assert.ok(r.manualFields.includes("equipmentId"));
  });
});

describe("technician report page", () => {
  it("has a script that parses", async () => {
    const { TECHNICIAN_HTML } = await import("../bot/lib/technician-page.ts");
    new Function(TECHNICIAN_HTML.split("<script>")[1]!.split("</script>")[0]!);
  });

  it("is English-only and drives dropdowns from the model option lists", async () => {
    const { TECHNICIAN_HTML } = await import("../bot/lib/technician-page.ts");
    const { UNIT_TYPES, CONTRACT_TYPES, VISIT_PURPOSES } = await import("../bot/lib/model.ts");
    assert.doesNotMatch(TECHNICIAN_HTML, /[\u0600-\u06FF]/, "no Arabic characters in the form");
    for (const value of [...UNIT_TYPES, ...CONTRACT_TYPES, ...VISIT_PURPOSES]) {
      assert.ok(TECHNICIAN_HTML.includes('value="' + value + '"'), `dropdown option ${value} is present`);
    }
  });
});

describe("service slip fields (English paper form)", () => {
  it("stores the full field set and reads it back unchanged", async () => {
    await registerEquipment();
    const id = await submit({
      ...completeFields,
      city: "Abu Dhabi",
      clientAccountNo: "ACC-1024",
      unitGroup: "Group A",
      requestedBy: "Building manager",
      scheduledBy: "Office",
      projectNumber: "PJ-55",
      quotationNo: "Q-9",
      callOutReportNo: "CO-3",
      maintenancePeriod: "Monthly",
      checklistNo: "CL-1",
      arrivalTime: "09:00",
      startTime: "09:30",
      completionTime: "11:45",
      totalHours: "2h 15m",
      preWorkNotes: "Checked door operation first",
      afterCompletionNotes: "Lubricated and tested",
      clientNotes: "Please call before the next visit",
      partsUsed: "Door roller DR-22",
      pendingWork: "Replace governor cable",
    });
    const r = await report(id);
    assert.equal(r.fields.city, "Abu Dhabi");
    assert.equal(r.fields.clientAccountNo, "ACC-1024");
    assert.equal(r.fields.unitGroup, "Group A");
    assert.equal(r.fields.quotationNo, "Q-9");
    assert.equal(r.fields.callOutReportNo, "CO-3");
    assert.equal(r.fields.maintenancePeriod, "Monthly");
    assert.equal(r.fields.totalHours, "2h 15m");
    assert.equal(r.fields.preWorkNotes, "Checked door operation first");
    assert.equal(r.fields.afterCompletionNotes, "Lubricated and tested");
    assert.equal(r.fields.clientNotes, "Please call before the next visit");
    assert.equal(r.fields.unitType, "lift");
    assert.equal(r.fields.contractType, "paid regular");
    assert.equal(r.fields.purposeOfVisit, "maintenance");
  });
});

describe("office dashboard page", () => {
  it("has a script that parses and escapes record values before display", async () => {
    const { DASHBOARD_HTML } = await import("../bot/lib/dashboard-page.ts");
    const script = DASHBOARD_HTML.split("<script>")[1]!.split("</script>")[0]!;
    assert.doesNotThrow(() => new Function(script));
    assert.match(script, /function esc\(v\)/);
    for (const section of ["urgentSafetyIssues", "safetyIssues", "repCards", "fbCards", "comment_to_review", "ready_to_save", "save_report", "feedback_reviewed"]) {
      assert.ok(script.includes(section), section);
    }
  });
});

describe("WhatsApp connection (Meta Cloud API)", () => {
  const sentPayloads: Record<string, any>[] = [];
  let nextId = 0;
  const fakeSend = async (p: Record<string, unknown>) => { sentPayloads.push(p as Record<string, any>); return { ok: true as const, messageId: `wamid.${++nextId}` }; };
  const hooks = () => ({
    send: fakeSend,
    recordFeedback: async (reportId: string, rating: number, comment: string) =>
      runWhatsappFeedback({ action: "record_feedback", actor: { name: "Client (WhatsApp)", role: "system" }, reportId, rating, comment: comment || undefined } as never, files) as Promise<{ ok: boolean }>,
    addComment: async (reportId: string, comment: string) =>
      runWhatsappFeedback({ action: "add_comment", actor: { name: "Client (WhatsApp)", role: "system" }, reportId, comment } as never, files) as Promise<{ ok: boolean }>,
    optOut: async (phone: string) => runWhatsappFeedback({ action: "record_opt_out", actor: { name: "Client (WhatsApp)", role: "system" }, phone } as never, files),
  });
  const inbound = (id: string, text: string, kind: "text" | "list" = "text", from = "971501234567") => ({
    entry: [{ changes: [{ value: { messages: [kind === "text" ? { id, from, type: "text", text: { body: text } } : { id, from, type: "interactive", interactive: { type: "list_reply", list_reply: { id: text } } }] } }] }],
  });

  it("reads ratings in English or Arabic digits, with or without a comment", async () => {
    const { parseReply } = await import("../bot/lib/whatsapp-cloud.ts");
    assert.deepEqual(parseReply("4 good work"), { rating: 4, comment: "good work", optOut: false });
    assert.deepEqual(parseReply("٢ تأخر الفني"), { rating: 2, comment: "تأخر الفني", optOut: false });
    assert.deepEqual(parseReply("rate_5"), { rating: 5, comment: "", optOut: false });
    assert.equal(parseReply("10 out of 10").rating, null);
    assert.equal(parseReply("STOP").optOut, true);
  });

  it("sends queued requests once and records the WhatsApp message id", async () => {
    const { sendQueued } = await import("../bot/lib/whatsapp-cloud.ts");
    await registerEquipment();
    const id = await submit(completeFields);
    const r1 = await sendQueued(files, fakeSend);
    assert.equal(r1.sent, 1);
    const last = sentPayloads.at(-1)!;
    assert.equal(last.to, "971501234567");
    assert.equal(last.type, "interactive");
    const req = await getRecord<FeedbackRequest>(files, "whatsapp", id);
    assert.equal(req?.status, "sent");
    assert.ok(req?.providerMessageId);
    assert.equal((await sendQueued(files, fakeSend)).sent, 0, "never sent twice");
  });

  it("marks a failed send so the office can retry", async () => {
    const { sendQueued } = await import("../bot/lib/whatsapp-cloud.ts");
    await registerEquipment();
    const id = await submit(completeFields);
    await sendQueued(files, async () => ({ ok: false as const, error: "[131030] not allowed" }));
    const req = await getRecord<FeedbackRequest>(files, "whatsapp", id);
    assert.equal(req?.status, "failed");
    assert.match(req!.lastError, /131030/);
  });

  it("puts a list-reply rating and a later comment on the report; ignores duplicate deliveries", async () => {
    const { sendQueued, handleWebhook } = await import("../bot/lib/whatsapp-cloud.ts");
    await registerEquipment();
    const id = await submit(completeFields);
    await sendQueued(files, fakeSend);
    await handleWebhook(files, inbound("m1", "rate_5", "list"), hooks());
    await handleWebhook(files, inbound("m1", "rate_5", "list"), hooks());
    let rep = await report(id);
    assert.equal(rep.feedback?.rating, 5);
    assert.equal(rep.feedback?.comment, "");
    await handleWebhook(files, inbound("m2", "The door still squeaks"), hooks());
    rep = await report(id);
    assert.equal(rep.feedback?.comment, "The door still squeaks");
    const { feedbackLabel } = await import("../bot/lib/workflow.ts");
    assert.equal(feedbackLabel(rep.feedback!).label, "comment_to_review");
    assert.equal(rep.audit.filter((a) => a.action === "feedback_recorded").length, 1);
  });

  it("a low rating by text flags a complaint; delivery updates never go backwards", async () => {
    const { sendQueued, handleWebhook } = await import("../bot/lib/whatsapp-cloud.ts");
    await registerEquipment();
    const id = await submit(completeFields);
    await sendQueued(files, fakeSend);
    const wamid = (await getRecord<FeedbackRequest>(files, "whatsapp", id))!.providerMessageId!;
    const status = (s: string) => ({ entry: [{ changes: [{ value: { statuses: [{ id: wamid, status: s }] } }] }] });
    await handleWebhook(files, status("read"), hooks());
    await handleWebhook(files, status("delivered"), hooks());
    assert.equal((await getRecord<FeedbackRequest>(files, "whatsapp", id))?.status, "read");
    await handleWebhook(files, inbound("m9", "2 technician was late"), hooks());
    const rep = await report(id);
    assert.equal(rep.feedback?.rating, 2);
    assert.equal(rep.feedback?.outcome, "escalated");
  });

  it("STOP records the opt-out", async () => {
    const { handleWebhook } = await import("../bot/lib/whatsapp-cloud.ts");
    await handleWebhook(files, inbound("m5", "STOP"), hooks());
    assert.ok(await getRecord(files, "optOut", "+971501234567") || await getRecord(files, "optOut", "971501234567"));
  });
});

describe("free WhatsApp: own number and rating link", () => {
  const hooksFor = (sent: unknown[]) => ({
    quiet: true,
    send: async (p: Record<string, unknown>) => { sent.push(p); return { ok: true as const, messageId: "x" }; },
    recordFeedback: async (reportId: string, rating: number, comment: string) =>
      runWhatsappFeedback({ action: "record_feedback", actor: { name: "Client (WhatsApp)", role: "system" }, reportId, rating, comment: comment || undefined } as never, files) as Promise<{ ok: boolean }>,
    addComment: async () => ({ ok: false }),
    optOut: async (phone: string) => runWhatsappFeedback({ action: "record_opt_out", actor: { name: "Client (WhatsApp)", role: "system" }, phone } as never, files),
  });
  const msg = (id: string, text: string, from = "971501234567", contextId = "") =>
    ({ entry: [{ changes: [{ value: { messages: [{ id, from, type: "text", text: { body: text }, context: { id: contextId } }] } }] }] });

  it("personal-number mode ignores normal chats and only takes a clear answer", async () => {
    const { handleWebhook, sendQueued } = await import("../bot/lib/whatsapp-cloud.ts");
    await registerEquipment();
    const id = await submit(completeFields);
    await sendQueued(files, async () => ({ ok: true as const, messageId: "wamid.req" }));
    const sent: unknown[] = [];
    await handleWebhook(files, msg("a1", "hi, are you coming tomorrow?"), hooksFor(sent));
    await handleWebhook(files, msg("a2", "5 min late sorry"), hooksFor(sent));
    await handleWebhook(files, msg("a3", "hello", "971559999999"), hooksFor(sent));
    assert.equal((await report(id)).feedback, null, "chat messages are not ratings");
    assert.equal(sent.length, 0, "no automatic prompts on a personal number");
    const req = await getRecord<FeedbackRequest>(files, "whatsapp", id);
    assert.ok(!req!.history.some((h) => h.note.includes("are you coming")), "other chats are never stored");
    await handleWebhook(files, msg("a4", "٤"), hooksFor(sent));
    assert.equal((await report(id)).feedback?.rating, 4);
    assert.equal(sent.length, 1, "one thank-you");
  });

  it("a reply quoting our message can carry a comment", async () => {
    const { handleWebhook, sendQueued } = await import("../bot/lib/whatsapp-cloud.ts");
    await registerEquipment();
    const id = await submit(completeFields);
    await sendQueued(files, async () => ({ ok: true as const, messageId: "wamid.req2" }));
    await handleWebhook(files, msg("b1", "2 the alarm still beeps", "971501234567", "wamid.req2"), hooksFor([]));
    const rep = await report(id);
    assert.equal(rep.feedback?.rating, 2);
    assert.equal(rep.feedback?.comment, "the alarm still beeps");
    assert.equal(rep.feedback?.outcome, "escalated");
  });

  it("star poll options map to ratings; a comment comes only as a reply to our messages", async () => {
    const { starsOf, STAR_POLL } = await import("../bot/lib/client-feedback.ts");
    assert.deepEqual(STAR_POLL.values.map(starsOf), [5, 4, 3, 2, 1]);
    const { handleWebhook, sendQueued } = await import("../bot/lib/whatsapp-cloud.ts");
    await registerEquipment();
    const id = await submit(completeFields);
    await sendQueued(files, async () => ({ ok: true as const, messageId: "wamid.req3" }));
    await runWhatsappFeedback({ action: "record_feedback", actor: { name: "Client (WhatsApp)", role: "system" }, reportId: id, rating: 5 } as never, files);
    const hooks = { ...hooksFor([]), reportFor: async (mid: string) => (mid === "wamid.thanks" ? id : null),
      addComment: async (reportId: string, comment: string) =>
        runWhatsappFeedback({ action: "add_comment", actor: { name: "Client (WhatsApp)", role: "system" }, reportId, comment } as never, files) as Promise<{ ok: boolean }> };
    await handleWebhook(files, msg("c1", "see you at the gym later"), hooks);
    assert.equal((await report(id)).feedback?.comment, "", "a normal chat is not a comment");
    await handleWebhook(files, msg("c2", "very fast and clean work", "971501234567", "wamid.thanks"), hooks);
    assert.equal((await report(id)).feedback?.comment, "very fast and clean work");
  });

  it("the rating link works once, and the WhatsApp message carries it", async () => {
    const { findByToken, whatsappLink, messageText, markSentByHand } = await import("../bot/lib/client-feedback.ts");
    await registerEquipment();
    const id = await submit(completeFields);
    const req = (await getRecord<FeedbackRequest>(files, "whatsapp", id))!;
    assert.ok(req.ratingToken && req.ratingToken.length >= 20);
    assert.equal((await findByToken(files, req.ratingToken!))?.reportId, id);
    assert.equal(await findByToken(files, "not-a-real-token-123456"), null);
    assert.match(messageText(req, "https://office.example"), /https:\/\/office\.example\/gitech-office\/v1\/channels\/feedback\/\?t=/);
    const link = await whatsappLink(files, id);
    assert.match(link!.url, /^https:\/\/wa\.me\/971501234567\?text=/);
    assert.equal(await markSentByHand(files, id, "Mona"), true);
    assert.equal(await markSentByHand(files, id, "Mona"), false, "only once");
    assert.equal((await getRecord<FeedbackRequest>(files, "whatsapp", id))?.status, "sent");
  });
});
