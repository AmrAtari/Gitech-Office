// Maintenance contracts: the contracts department's records and the visit
// counting. Visit numbers are never stored — they are worked out from the
// maintenance reports every time, so a corrected, archived or restored report
// changes the count by itself.
//
// Counting rules:
//   - only reports with purpose "maintenance" count (repairs and callbacks do not);
//   - an archived (rejected) report does not count;
//   - a second report for the same order number on the same day is a duplicate
//     and does not count;
//   - a report belongs to the active contract that has its order number
//     (the report's projectNumber field) and whose dates include the visit date.

import * as z from "zod/v4";
import { CONTRACT_TYPES, type Actor, type Contract, type Project, type ServiceReport } from "./model.ts";
import { createWithSequentialId, getRecord, isoDate, listRecords, updateRecord, withLock, type FilesLike } from "./store.ts";
import { audit, nowIso } from "./workflow.ts";

const text = z.string().trim().max(500);
/** An empty number box arrives as null. */
const count = z.number().int().min(0).max(100_000).nullable();

export const contractInputSchema = z
  .object({
    projectNumber: text,
    clientName: text,
    clientPhone: text,
    clientAddress: text,
    buildingName: text,
    city: text,
    area: text,
    lifts: z
      .array(z.object({ orderNumber: text, description: text.default(""), units: text.default(""), brand: text.default(""), capacity: text.default(""), stops: text.default(""), speed: text.default(""), price: text.default(""), equipment: text.default("") }))
      .max(500),
    startDate: text,
    endDate: text,
    contractType: text,
    countMode: z.enum(["per_lift", "whole"]),
    totalVisits: count,
    notifyAt: count,
    notes: z.string().trim().max(5000),
  })
  .partial();
export type ContractInput = z.input<typeof contractInputSchema>;

type Result = { ok: true; contract: Contract } | { ok: false; error: string };

export function normalizeOrderNumber(value: string | undefined): string {
  return (value ?? "").trim().toUpperCase().replaceAll(/\s+/g, "");
}

/** What still stops this contract from being active. Empty means it is complete. */
export function contractProblems(c: Contract): string[] {
  const problems: string[] = [];
  if (!c.projectNumber) problems.push("Choose the project first: search it under Fill from a project.");
  if (!c.clientName) problems.push("Enter the client name.");
  if (!c.buildingName) problems.push("Enter the building.");
  const numbers = c.lifts.map((l) => normalizeOrderNumber(l.orderNumber));
  if (!numbers.length) problems.push("Add at least one lift with its order number.");
  else if (numbers.includes("")) problems.push("Every lift needs an order number.");
  if (new Set(numbers).size !== numbers.length) problems.push("The same order number is entered twice.");
  for (const l of c.lifts) {
    const where = l.orderNumber ? ` for order number ${l.orderNumber}` : "";
    // Lifts picked together from a project can differ: "630 / 800".
    const each = (v: string | undefined) => (v ?? "").split("/").map((x) => x.trim());
    const positive = (v: string | undefined) => each(v).every((x) => Number(x) > 0);
    if (!/^[1-9]\d*$/.test(l.units ?? "")) problems.push(`Enter the number of units${where}.`);
    if (!l.brand) problems.push(`Enter the lift brand${where}.`);
    if (!positive(l.capacity)) problems.push(`Enter the lift capacity${where}.`);
    if (!each(l.stops).every((x) => /^[1-9]\d*$/.test(x))) problems.push(`Enter the number of stops${where}.`);
    if (!positive(l.speed)) problems.push(`Enter the lift speed${where}.`);
    if (l.price && !(Number(l.price) >= 0)) problems.push(`The price${where} is not a valid amount.`);
  }
  const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
  if (!isDate(c.startDate)) problems.push("Enter the start date.");
  if (!isDate(c.endDate)) problems.push("Enter the end date.");
  if (isDate(c.startDate) && isDate(c.endDate) && c.endDate < c.startDate) problems.push("The end date is before the start date.");
  if (!(CONTRACT_TYPES as readonly string[]).includes(c.contractType)) problems.push("Choose the contract type.");
  if (!c.totalVisits || c.totalVisits < 1) problems.push("Enter the total number of visits.");
  if (c.notifyAt === null) problems.push("Enter how many visits should be left when you are notified.");
  else if (c.totalVisits && c.notifyAt >= c.totalVisits) problems.push("The notification number must be smaller than the total number of visits.");
  return problems;
}

function unitsOf(lift: { equipment?: string }): string[] {
  return (lift.equipment ?? "").split(/[,;]/).map(normalizeOrderNumber).filter(Boolean);
}

/** Two contracts from a project may share an order number when they cover different lifts of it. */
function differentLifts(a: Contract, b: Contract, order: string): boolean {
  if (!a.projectNumber || !b.projectNumber) return false;
  const row = (c: Contract) => c.lifts.find((l) => normalizeOrderNumber(l.orderNumber) === order);
  const x = unitsOf(row(a) ?? {}), y = unitsOf(row(b) ?? {});
  return x.length > 0 && y.length > 0 && !x.some((u) => y.includes(u));
}

/** An order number (or one of its lifts) can be on only one running contract at a time (a renewal may overlap the contract it renews). */
function clash(c: Contract, all: Contract[]): string | null {
  const mine = new Set(c.lifts.map((l) => normalizeOrderNumber(l.orderNumber)));
  for (const o of all) {
    if (o.contractId === c.contractId || o.status !== "active" || o.deletedAt) continue;
    if (o.contractId === c.renewedFrom || o.renewedFrom === c.contractId) continue;
    if (o.endDate < c.startDate || o.startDate > c.endDate) continue;
    const same = o.lifts.find((l) => mine.has(normalizeOrderNumber(l.orderNumber)) && !differentLifts(c, o, normalizeOrderNumber(l.orderNumber)));
    if (same) return `Order number ${same.orderNumber} is already on contract ${o.contractId} for these dates.`;
  }
  return null;
}

export async function createDraft(files: FilesLike, input: ContractInput, actor: Actor, renewedFrom: string | null = null): Promise<Contract> {
  const now = nowIso();
  const data = contractInputSchema.parse(input);
  const { record } = await createWithSequentialId<Contract>(files, "contracts", "C", (contractId) => ({
    contractId,
    status: "draft",
    projectNumber: "",
    clientName: "",
    clientPhone: "",
    clientAddress: "",
    buildingName: "",
    city: "",
    area: "",
    startDate: "",
    endDate: "",
    contractType: "",
    countMode: "per_lift",
    totalVisits: null,
    notifyAt: 2,
    notes: "",
    ...data,
    lifts: (data.lifts ?? []) as Contract["lifts"],
    renewedFrom,
    createdAt: now,
    createdBy: actor,
    updatedAt: now,
    deletedAt: null,
    audit: [{ at: now, actor, action: renewedFrom ? `renewal_of_${renewedFrom}` : "created" }],
  }));
  return record;
}

/** Autosave for a draft; for an active contract the result must still be complete. */
export async function saveContract(files: FilesLike, contractId: string, input: ContractInput, actor: Actor, activate = false): Promise<Result> {
  // One lock for all activations, so two contracts cannot claim an order number at once.
  return withLock("contracts:save", async () => {
    const all = await listRecords<Contract>(files, "contracts");
    const projects = await listRecords<Project>(files, "projects");
    return (await updateRecord<Contract, Result>(files, "contracts", contractId, (c) => {
      if (c.deletedAt) return { result: { ok: false, error: `${contractId} was discarded.` } };
      const next = { ...c, ...contractInputSchema.parse(input), updatedAt: nowIso(), audit: [...c.audit] } as Contract;
      if (activate) next.status = "active";
      if (next.status === "active") {
        const known = projects.some((p) => normalizeOrderNumber(p.projectNumber) === normalizeOrderNumber(next.projectNumber));
        const problem = contractProblems(next)[0] ?? (known ? clash(next, all) : `There is no project ${next.projectNumber}. Choose one under Fill from a project.`);
        if (problem) return { result: { ok: false, error: problem } };
        audit(next, { actor, action: c.status === "draft" ? "activated" : "edited" });
      }
      return { value: next, result: { ok: true, contract: next } };
    })) as Result;
  });
}

/** Only a draft can be discarded. */
export async function discardDraft(files: FilesLike, contractId: string, actor: Actor): Promise<Result> {
  return (await updateRecord<Contract, Result>(files, "contracts", contractId, (c) => {
    if (c.status !== "draft") return { result: { ok: false, error: "Only a draft can be discarded." } };
    c.deletedAt = nowIso();
    c.updatedAt = c.deletedAt;
    audit(c, { actor, action: "discarded" });
    return { value: c, result: { ok: true, contract: c } };
  })) as Result;
}

/** A new draft with the same client and lifts. Dates are left for the staff to enter. */
export async function renewContract(files: FilesLike, contractId: string, actor: Actor): Promise<Result> {
  return withLock(`contracts:renew:${contractId}`, async () => {
    const c = await getRecord<Contract>(files, "contracts", contractId);
    if (!c || c.deletedAt || c.status !== "active") return { ok: false, error: "Only an active contract can be renewed." };
    const existing = (await listRecords<Contract>(files, "contracts")).find((x) => x.renewedFrom === contractId && !x.deletedAt);
    if (existing) return { ok: true, contract: existing };
    const { projectNumber, clientName, clientPhone, clientAddress, buildingName, city, area, lifts, contractType, countMode, totalVisits, notifyAt, notes } = c;
    const contract = await createDraft(files, { projectNumber, clientName, clientPhone, clientAddress, buildingName, city, area, lifts, contractType, countMode, totalVisits, notifyAt, notes }, actor, contractId);
    if (c.document) {
      const { date: _date, ...kept } = c.document;
      return (await updateRecord<Contract, Result>(files, "contracts", contract.contractId, (draft) => {
        draft.document = kept;
        return { value: draft, result: { ok: true, contract: draft } };
      })) as Result;
    }
    return { ok: true, contract };
  });
}

export const scheduleSchema = z
  .array(z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Every scheduled visit needs a date."), notes: text.default(""), cancelled: z.boolean().default(false) }))
  .max(1000);

/** Replace the planned visits of one order number on a contract. */
export async function saveSchedule(files: FilesLike, contractId: string, orderNumber: string, visits: unknown, actor: Actor): Promise<Result> {
  const parsed = scheduleSchema.safeParse(visits);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid schedule." };
  const key = normalizeOrderNumber(orderNumber);
  return withLock("contracts:save", async () => {
    return (await updateRecord<Contract, Result>(files, "contracts", contractId, (c) => {
      if (c.deletedAt || !c.lifts.some((l) => normalizeOrderNumber(l.orderNumber) === key)) return { result: { ok: false, error: `Order number ${orderNumber} is not on ${contractId}.` } };
      c.schedules = { ...c.schedules, [key]: [...parsed.data].sort((a, b) => a.date.localeCompare(b.date)) };
      c.updatedAt = nowIso();
      audit(c, { actor, action: "schedule_edited", note: orderNumber });
      return { value: c, result: { ok: true, contract: c } };
    })) as Result;
  });
}

// --- visit counting --------------------------------------------------------------

export type VisitRow = {
  reportId: string;
  status: string;
  visitDate: string;
  orderNumber: string;
  clientName: string;
  buildingName: string;
  equipmentId: string;
  technicianName: string;
  workDone: string;
  partsUsed: string;
  pendingWork: string;
  purpose: string;
  contractId: string | null;
  /** 1, 2, 3… for a counted maintenance visit; null for repairs, callbacks and duplicates. */
  visitNo: number | null;
  totalVisits: number | null;
  duplicate: boolean;
  /** Why a maintenance report is not on any contract. */
  unmatchedReason: string;
};

export type Counter = { orderNumber: string; description: string; done: number; total: number; left: number };

export type ContractView = Contract & {
  /** The number staff see: the project number, the same for every contract of the project, or the contract ID when no project is linked. */
  number: string;
  /** Which part of the project this contract is for. Empty when no project is linked. */
  covers: string;
  state: "draft" | "active" | "renew_soon" | "completed" | "expired" | "renewed";
  problems: string[];
  done: number;
  total: number;
  left: number;
  liftCounters: Counter[];
  renewalId: string | null;
};

export type Overview = {
  today: string;
  contracts: ContractView[];
  reports: VisitRow[];
  alerts: { contractId: string; message: string }[];
};

/** "All orders", "Order 666444 — Lift SL01", "Order 54317 — all lifts"… */
function coverage(c: Contract, projects: Project[]): string {
  const key = normalizeOrderNumber(c.projectNumber);
  if (!key) return "";
  const project = projects.find((p) => normalizeOrderNumber(p.projectNumber) === key);
  const rowFor = (order: string) => c.lifts.find((l) => normalizeOrderNumber(l.orderNumber) === normalizeOrderNumber(order));
  const hasAll = (o: Project["orders"][number]) => {
    const units = unitsOf(rowFor(o.orderNumber) ?? {});
    return o.lifts.every((l) => units.includes(normalizeOrderNumber(l.liftNo)));
  };
  if (project && project.orders.length > 1 && project.orders.every(hasAll)) return "All orders";
  return c.lifts
    .filter((row) => row.orderNumber)
    .map((row) => {
      const order = project?.orders.find((o) => normalizeOrderNumber(o.orderNumber) === normalizeOrderNumber(row.orderNumber));
      if (order && order.lifts.length > 1 && hasAll(order)) return `Order ${row.orderNumber} — all lifts`;
      return row.equipment ? `Order ${row.orderNumber} — Lift ${row.equipment}` : `Order ${row.orderNumber}`;
    })
    .join("; ");
}

export async function contractsOverview(files: FilesLike, today: string = isoDate()): Promise<Overview> {
  const contracts = (await listRecords<Contract>(files, "contracts")).filter((c) => !c.deletedAt);
  const active = contracts.filter((c) => c.status === "active").sort((a, b) => b.startDate.localeCompare(a.startDate) || b.contractId.localeCompare(a.contractId));
  const reports = (await listRecords<ServiceReport>(files, "reports"))
    .filter((r) => !r.deletedAt)
    .sort((a, b) => (a.fields.visitDate ?? "").localeCompare(b.fields.visitDate ?? "") || a.reportId.localeCompare(b.reportId));

  const seen = new Set<string>();
  const counters = new Map<string, number>();
  const rows: VisitRow[] = [];
  for (const r of reports) {
    const f = r.fields;
    const purpose = (f.purposeOfVisit ?? "").trim().toLowerCase();
    const order = normalizeOrderNumber(f.projectNumber);
    const date = f.visitDate ?? "";
    const holders = order ? active.filter((c) => c.lifts.some((l) => normalizeOrderNumber(l.orderNumber) === order)) : [];
    const inRange = holders.filter((c) => date >= c.startDate && date <= c.endDate);
    // Several contracts can share an order number when each covers different lifts;
    // then the report's Unit # says which contract the visit belongs to.
    const unitsOn = (c: Contract) => unitsOf(c.lifts.find((l) => normalizeOrderNumber(l.orderNumber) === order) ?? {});
    const unit = normalizeOrderNumber(f.equipmentId);
    const split = inRange.some((a) => inRange.some((b) => differentLifts(a, b, order)));
    const contract = (split ? inRange.find((c) => unitsOn(c).includes(unit)) : inRange[0]) ?? null;
    const row: VisitRow = {
      reportId: r.reportId,
      status: r.status,
      visitDate: date,
      orderNumber: f.projectNumber ?? "",
      clientName: f.clientName ?? "",
      buildingName: f.buildingName ?? "",
      equipmentId: f.equipmentId ?? "",
      technicianName: f.technicianName ?? "",
      workDone: f.workDone ?? "",
      partsUsed: f.partsUsed ?? "",
      pendingWork: f.pendingWork ?? "",
      purpose,
      contractId: contract?.contractId ?? null,
      visitNo: null,
      totalVisits: contract?.totalVisits ?? null,
      duplicate: false,
      unmatchedReason: "",
    };
    if (purpose === "maintenance") {
      if (!order) row.unmatchedReason = "The report has no order number.";
      else if (!holders.length) row.unmatchedReason = "No active contract has this order number.";
      else if (!contract && split) row.unmatchedReason = "This order number is split over several contracts, and the report's Unit # is not one of their lift numbers.";
      else if (!contract) row.unmatchedReason = "The visit date is outside the contract dates.";
      else {
        const day = split ? `${contract.contractId}|${order}|${date}` : `${order}|${date}`;
        if (seen.has(day)) row.duplicate = true;
        else {
          seen.add(day);
          const key = contract.countMode === "whole" ? contract.contractId : `${contract.contractId}|${order}`;
          const n = (counters.get(key) ?? 0) + 1;
          counters.set(key, n);
          row.visitNo = n;
        }
      }
    }
    rows.push(row);
  }

  const alerts: Overview["alerts"] = [];
  const projects = await listRecords<Project>(files, "projects");
  const views: ContractView[] = contracts.map((c) => {
    const total = c.totalVisits ?? 0;
    const counted = rows.filter((v) => v.contractId === c.contractId && v.visitNo !== null);
    const liftCounters: Counter[] = c.lifts.map((l) => {
      const done = counted.filter((v) => normalizeOrderNumber(v.orderNumber) === normalizeOrderNumber(l.orderNumber)).length;
      return { orderNumber: l.orderNumber, description: l.description, done, total, left: Math.max(0, total - done) };
    });
    const perLift = c.countMode === "per_lift";
    const allVisits = perLift ? total * c.lifts.length : total;
    const left = perLift ? liftCounters.reduce((n, l) => n + l.left, 0) : Math.max(0, total - counted.length);
    const renewal = contracts.find((x) => x.renewedFrom === c.contractId) ?? null;
    const limit = c.notifyAt ?? 2;
    const low = perLift ? liftCounters.filter((l) => l.left <= limit) : [];
    let state: ContractView["state"] = "active";
    if (c.status === "draft") state = "draft";
    else if (renewal?.status === "active") state = "renewed";
    else if (left === 0) state = "completed";
    else if (c.endDate < today) state = "expired";
    else if (perLift ? low.length > 0 : left <= limit) state = "renew_soon";

    if (state === "renew_soon" || state === "completed" || state === "expired") {
      // With several order numbers, the message itself names the ones that are running out.
      const part = c.lifts.length > 1 ? "" : coverage(c, projects);
      const who = `Contract ${c.projectNumber || c.contractId}${part ? ` (${part})` : ""}, ${c.clientName}`;
      const visits = (n: number) => (n === 0 ? "no maintenance visits left" : `only ${n} maintenance visit${n === 1 ? "" : "s"} left`);
      let what: string;
      if (state === "expired") what = `the contract ended on ${c.endDate}`;
      else if (perLift && c.lifts.length > 1) what = (state === "completed" ? liftCounters : low).map((l) => `order ${l.orderNumber} has ${visits(l.left)}`).join("; ");
      else what = visits(left);
      alerts.push({ contractId: c.contractId, message: `${who}: ${what}. Please renew.` });
    }
    return { ...c, number: c.projectNumber || c.contractId, covers: coverage(c, projects), state, problems: contractProblems(c), done: counted.length, total: allVisits, left, liftCounters, renewalId: renewal?.contractId ?? null };
  });
  views.sort((a, b) => b.contractId.localeCompare(a.contractId));
  rows.reverse();
  return { today, contracts: views, reports: rows, alerts };
}

/** Order numbers on running contracts, offered as suggestions on the technician form. */
export async function activeOrderNumbers(files: FilesLike, today: string = isoDate()): Promise<{ orderNumber: string; label: string }[]> {
  const out = new Map<string, string>();
  for (const c of await listRecords<Contract>(files, "contracts")) {
    if (c.deletedAt || c.status !== "active" || c.endDate < today) continue;
    for (const l of c.lifts) out.set(l.orderNumber, [c.clientName, c.buildingName, l.description].filter(Boolean).join(" · "));
  }
  return [...out].map(([orderNumber, label]) => ({ orderNumber, label }));
}
