// Contracts department: drafts, activation, visit counting and renewal notifications.
import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { activeOrderNumbers, contractsOverview, createDraft, discardDraft, renewContract, saveContract, saveSchedule, type ContractInput } from "../bot/lib/contracts.ts";
import { contractsListDoc, orderDoc, reportsDoc, toDocx, toPdf, toXlsx } from "../bot/lib/exports.ts";
import type { FilesLike } from "../bot/lib/store.ts";
import { runServiceReport } from "../bot/tools/service_report.ts";

class MemoryFiles implements FilesLike {
  data = new Map<string, string>();
  async read(path: string) {
    return this.data.get(path);
  }
  async write(path: string, text: string) {
    this.data.set(path, text);
  }
  async list(prefix = "") {
    return [...this.data.keys()].filter((k) => k.startsWith(prefix)).sort().map((path) => ({ path }));
  }
  async exists(path: string) {
    return this.data.has(path);
  }
}

const staff = { name: "Contracts Staff", role: "contracts" as const };
const tech = { name: "Ahmed Ali", role: "technician" as const };
const admin = { name: "Sam Admin", role: "admin" as const };
const TODAY = "2026-12-16";
const specs = { units: "1", brand: "XIZI", capacity: "630", stops: "12", speed: "1.6" };
const complete: ContractInput = {
  projectNumber: "P-TEST",
  clientName: "Al Noor Towers",
  buildingName: "Tower A",
  lifts: [{ orderNumber: "54317", description: "Lift A", ...specs }],
  startDate: "2026-01-01",
  endDate: "2026-12-31",
  contractType: "paid regular",
  countMode: "per_lift",
  totalVisits: 12,
  notifyAt: 2,
};

let files: MemoryFiles;
beforeEach(() => {
  files = new MemoryFiles();
  files.data.set("portal/projects/PRJ-test.json", JSON.stringify({ projectId: "PRJ-test", projectNumber: "P-TEST", orders: [], documents: [], createdAt: "", audit: [] }));
});

async function active(input: ContractInput = {}) {
  const draft = await createDraft(files, { ...complete, ...input }, staff);
  const r = await saveContract(files, draft.contractId, {}, staff, true);
  assert.equal(r.ok, true, JSON.stringify(r));
  return draft.contractId;
}
async function visit(date: string, order = "54317", purpose = "maintenance") {
  const r = await runServiceReport({ action: "submit", actor: tech, fields: { visitDate: date, projectNumber: order, purposeOfVisit: purpose } } as never, files);
  assert.equal(r.ok, true);
  return r.reportId as string;
}
const day = (n: number) => `2026-03-${String(n).padStart(2, "0")}`;
async function visits(count: number, order = "54317") {
  for (let i = 1; i <= count; i++) await visit(day(i), order);
}
const overview = () => contractsOverview(files, TODAY);
const view = async (id: string) => (await overview()).contracts.find((c) => c.contractId === id)!;

describe("contract form", () => {
  it("saves a half-filled form as a draft and keeps what is typed later", async () => {
    const draft = await createDraft(files, { clientName: "Al" }, staff);
    await saveContract(files, draft.contractId, { clientName: "Al Noor" }, staff);
    const c = await view(draft.contractId);
    assert.equal(c.state, "draft");
    assert.equal(c.clientName, "Al Noor");
  });

  it("does not activate an incomplete contract", async () => {
    const draft = await createDraft(files, { clientName: "Al Noor" }, staff);
    const r = await saveContract(files, draft.contractId, {}, staff, true);
    assert.equal(r.ok, false);
    assert.equal((await view(draft.contractId)).state, "draft");
  });

  for (const field of ["units", "brand", "capacity", "stops", "speed"] as const) {
    it(`does not activate without the lift's ${field}`, async () => {
      const draft = await createDraft(files, { ...complete, lifts: [{ orderNumber: "54317", ...specs, [field]: "" }] }, staff);
      const r = await saveContract(files, draft.contractId, {}, staff, true);
      assert.equal(r.ok, false);
    });
  }

  it("does not let an active contract be edited into an incomplete one", async () => {
    const id = await active();
    const r = await saveContract(files, id, { clientName: "" }, staff);
    assert.equal(r.ok, false);
    assert.equal((await view(id)).clientName, "Al Noor Towers");
  });

  it("refuses an order number that is already on a running contract", async () => {
    await active();
    const draft = await createDraft(files, complete, staff);
    const r = await saveContract(files, draft.contractId, {}, staff, true);
    assert.equal(r.ok, false);
  });

  it("discards drafts only", async () => {
    const id = await active();
    assert.equal((await discardDraft(files, id, staff)).ok, false);
    const draft = await createDraft(files, {}, staff);
    assert.equal((await discardDraft(files, draft.contractId, staff)).ok, true);
    assert.equal((await overview()).contracts.length, 1);
  });
});

describe("visit counting", () => {
  it("numbers each maintenance report out of the total, oldest first", async () => {
    await active();
    const second = await visit(day(20));
    const first = await visit(day(5));
    const { reports } = await overview();
    assert.equal(reports.find((r) => r.reportId === first)!.visitNo, 1);
    assert.equal(reports.find((r) => r.reportId === second)!.visitNo, 2);
    assert.equal(reports[0]!.totalVisits, 12);
  });

  it("does not count repairs, callbacks, same-day duplicates or archived reports", async () => {
    const id = await active();
    await visit(day(1));
    await visit(day(1));
    await visit(day(2), "54317", "repair");
    await visit(day(3), "54317", "callback");
    const bad = await visit(day(4));
    await runServiceReport({ action: "delete", actor: admin, reportId: bad } as never, files);
    assert.equal((await view(id)).done, 1);
    assert.equal((await overview()).reports.filter((r) => r.duplicate).length, 1);
  });

  it("matches order numbers regardless of spaces and case", async () => {
    const id = await active({ lifts: [{ orderNumber: "ab 123", description: "", ...specs }] });
    await visit(day(1), "AB123");
    assert.equal((await view(id)).done, 1);
  });

  it("counts each lift separately in per-lift mode", async () => {
    const id = await active({ lifts: [{ orderNumber: "A1", description: "", ...specs }, { orderNumber: "B1", description: "", ...specs }] });
    await visits(3, "A1");
    await visit(day(1), "B1");
    const c = await view(id);
    assert.deepEqual(c.liftCounters.map((l) => [l.done, l.left]), [[3, 9], [1, 11]]);
    assert.equal(c.total, 24);
  });

  it("shares one counter in whole-contract mode", async () => {
    const id = await active({ countMode: "whole", lifts: [{ orderNumber: "A1", description: "", ...specs }, { orderNumber: "B1", description: "", ...specs }] });
    await visit(day(1), "A1");
    await visit(day(1), "B1");
    const c = await view(id);
    assert.deepEqual([c.done, c.total, c.left], [2, 12, 10]);
  });

  it("lists reports it cannot match, with the reason", async () => {
    await active();
    await visit(day(1), "99999");
    await visit(day(2), "");
    await visit("2025-06-01");
    const reasons = (await overview()).reports.map((r) => r.unmatchedReason).sort();
    assert.deepEqual(reasons, ["No active contract has this order number.", "The report has no order number.", "The visit date is outside the contract dates."]);
  });

  it("counts reports that arrived before the contract was activated", async () => {
    await visits(2);
    assert.equal((await view(await active())).done, 2);
  });
});

describe("renewal notifications", () => {
  it("stays quiet at 9 of 12 and notifies at 10 of 12", async () => {
    const id = await active();
    await visits(9);
    assert.equal((await overview()).alerts.length, 0);
    await visit(day(10));
    const o = await overview();
    assert.equal((await view(id)).state, "renew_soon");
    assert.match(o.alerts[0]!.message, /only 2 maintenance visits left\. Please renew\./);
  });

  it("uses the number chosen on the contract", async () => {
    const id = await active({ notifyAt: 5 });
    await visits(7);
    assert.equal((await view(id)).state, "renew_soon");
  });

  it("names the lift that is running out", async () => {
    await active({ totalVisits: 4, lifts: [{ orderNumber: "A1", description: "", ...specs }, { orderNumber: "B1", description: "", ...specs }] });
    await visits(2, "A1");
    const { alerts } = await overview();
    assert.match(alerts[0]!.message, /order A1 has only 2/);
    assert.doesNotMatch(alerts[0]!.message, /B1/);
  });

  it("marks a contract completed when no visits are left, and expired after its end date", async () => {
    const id = await active({ totalVisits: 3 });
    await visits(3);
    assert.equal((await view(id)).state, "completed");
    const old = await active({ lifts: [{ orderNumber: "OLD1", description: "", ...specs }], startDate: "2025-01-01", endDate: "2025-12-31" });
    assert.equal((await view(old)).state, "expired");
  });

  it("clears the notification once the renewal is activated", async () => {
    const id = await active({ totalVisits: 3 });
    await visits(3);
    const r = await renewContract(files, id, staff);
    assert.ok(r.ok);
    assert.equal((await overview()).alerts.length, 1, "a renewal that is still a draft does not clear it");
    const again = await renewContract(files, id, staff);
    assert.ok(again.ok && again.contract.contractId === r.contract.contractId, "no second renewal draft");
    const activated = await saveContract(files, r.contract.contractId, { startDate: "2026-12-01", endDate: "2027-11-30" }, staff, true);
    assert.equal(activated.ok, true, JSON.stringify(activated));
    assert.equal((await view(id)).state, "renewed");
    assert.equal((await overview()).alerts.length, 0);
  });
});

describe("technician order-number list", () => {
  it("offers only order numbers from running, activated contracts", async () => {
    await active();
    await active({ lifts: [{ orderNumber: "OLD1", description: "", ...specs }], startDate: "2025-01-01", endDate: "2025-12-31" });
    await createDraft(files, { lifts: [{ orderNumber: "DRAFT1", description: "", ...specs }] }, staff);
    assert.deepEqual((await activeOrderNumbers(files, TODAY)).map((o) => o.orderNumber), ["54317"]);
  });
});

describe("order number: price, schedule and exports", () => {
  const lifts = [
    { orderNumber: "54317", ...specs, price: "12000", equipment: "L-1, L-2" },
    { orderNumber: "99001", ...specs, price: "8000" },
  ];

  it("keeps a schedule per order number, also after the contract is edited", async () => {
    const id = await active({ lifts });
    assert.ok((await saveSchedule(files, id, "54317", [{ date: "2026-04-01" }, { date: "2026-02-01" }], staff)).ok);
    assert.ok((await saveContract(files, id, { notes: "changed" }, staff)).ok);
    const c = await view(id);
    assert.deepEqual(c.schedules!["54317"]!.map((v) => v.date), ["2026-02-01", "2026-04-01"]);
    assert.equal(c.schedules!["99001"], undefined);
  });

  it("refuses a schedule for an order number that is not on the contract, or without a date", async () => {
    const id = await active({ lifts });
    assert.equal((await saveSchedule(files, id, "nope", [], staff)).ok, false);
    assert.equal((await saveSchedule(files, id, "54317", [{ date: "" }], staff)).ok, false);
  });

  it("puts only this order's reports and schedule in its export, with visits marked done in order", async () => {
    const id = await active({ lifts });
    const mine = await visit(day(5));
    const other = await visit(day(6), "99001");
    await saveSchedule(files, id, "54317", [{ date: "2026-03-05" }, { date: "2026-04-05" }, { date: "2027-04-05" }], staff);
    const doc = (await orderDoc(files, id, "54317"))!;
    const text = JSON.stringify(doc);
    assert.ok(text.includes(mine) && !text.includes(other));
    assert.ok(text.includes(`Done (${mine})`));
    assert.ok(text.includes("12,000 AED") && text.includes("20,000 AED"));
  });

  it("writes real PDF, Word and Excel files", async () => {
    const id = await active({ lifts });
    const report = await visit(day(5));
    for (const doc of [await reportsDoc(files, [report]), await contractsListDoc(files, [id]), await orderDoc(files, id, "54317")]) {
      assert.ok(doc);
      assert.equal(Buffer.from(toPdf(doc).slice(0, 5)).toString(), "%PDF-");
      assert.ok(Buffer.from(toDocx(doc)).includes("word/document.xml"));
      assert.ok(Buffer.from(toXlsx(doc)).includes("xl/workbook.xml"));
    }
  });

  it("has nothing to export for unknown ids", async () => {
    assert.equal(await reportsDoc(files, ["../users/admin", "SR-20260101-999"]), null);
  });
});
