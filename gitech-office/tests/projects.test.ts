// Projects: numbering rules, who sees the documents, and contracts made for some lifts of an order.
import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { contractsOverview, createDraft, saveContract, type ContractInput } from "../bot/lib/contracts.ts";
import { addDocument, createProject, listProjects, readDocument, removeDocument, updateProject, type ProjectInput } from "../bot/lib/projects.ts";
import * as roles from "../bot/lib/model.ts";
import { LOGIN_HTML } from "../bot/lib/login-page.ts";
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

const admin = { name: "Sam Admin", role: "admin" as const };
const staff = { name: "Contracts Staff", role: "contracts" as const };
const tech = { name: "Ahmed Ali", role: "technician" as const };
const lift = (liftNo: string) => ({ liftNo, description: "", brand: "XIZI", capacity: "630", stops: "12", speed: "1.6" });
const input: ProjectInput = {
  projectNumber: "P-100",
  clientName: "Al Noor Towers",
  buildingName: "Tower A",
  orders: [{ orderNumber: "54317", lifts: [lift("L-1"), lift("L-2")] }],
};

let files: MemoryFiles;
beforeEach(() => {
  files = new MemoryFiles();
});

async function project(data: ProjectInput = input) {
  const r = await createProject(files, data, admin);
  assert.ok(r.ok, JSON.stringify(r));
  return r.project.projectId;
}

describe("projects", () => {
  it("is visible after it is created, with its orders and lifts", async () => {
    await project();
    const [p] = await listProjects(files, false);
    assert.equal(p!.projectNumber, "P-100");
    assert.deepEqual(p!.orders[0]!.lifts.map((l) => l.liftNo), ["L-1", "L-2"]);
  });

  it("keeps the contractor, consultant and free maintenance period, and the new document kinds", async () => {
    const id = await project({ ...input, contractor: "Emrill", consultant: "Dar", freeMaintenanceYears: 2, freeMaintenanceStart: "2026-12-01" });
    const [p] = await listProjects(files, false);
    assert.deepEqual([p!.contractor, p!.consultant, p!.freeMaintenanceYears, p!.freeMaintenanceStart], ["Emrill", "Dar", 2, "2026-12-01"]);
    for (const category of ["Handover Doc", "Quotation", "Contract"]) {
      assert.ok((await addDocument(files, id, { category, fileName: "a.pdf", data: Buffer.from("x").toString("base64") }, admin)).ok, category);
    }
    assert.equal((await updateProject(files, id, { ...input, freeMaintenanceStart: "soon" }, admin)).ok, false);
  });

  it("refuses a project number or an order number that is already used", async () => {
    await project();
    const sameNumber = await createProject(files, { ...input, projectNumber: "p-100", orders: [{ orderNumber: "999", lifts: [lift("A")] }] }, admin);
    assert.match((sameNumber as { error: string }).error, /already exists/);
    const sameOrder = await createProject(files, { ...input, projectNumber: "P-200" }, admin);
    assert.match((sameOrder as { error: string }).error, /already in project P-100/);
  });

  it("needs a project number, an order number and a lift number", async () => {
    for (const bad of [{ ...input, projectNumber: "" }, { ...input, orders: [] }, { ...input, orders: [{ orderNumber: "1", lifts: [] }] }, { ...input, orders: [{ orderNumber: "1", lifts: [lift("")] }] }]) {
      assert.equal((await createProject(files, bad, admin)).ok, false);
    }
  });

  it("keeps PR for our brands and OM for other brands", async () => {
    const make = (projectNumber: string, brand: string) => createProject(files, { ...input, projectNumber, orders: [{ orderNumber: projectNumber + brand, lifts: [{ ...lift("L-1"), brand }] }] }, admin);
    assert.match(((await make("PR/26/900", "Mitsubishi")) as { error: string }).error, /OM number/);
    assert.match(((await make("OM/26/900", "XIZI")) as { error: string }).error, /PR number/);
    assert.ok((await make("PR/26/901", "doppler")).ok);
    assert.ok((await make("OM/26/901", "Mitsubishi")).ok);
  });

  it("can be edited without clashing with itself", async () => {
    const id = await project();
    const r = await updateProject(files, id, { ...input, buildingName: "Tower B" }, admin);
    assert.ok(r.ok);
    assert.equal(r.project.buildingName, "Tower B");
  });
});

describe("projects department", () => {
  it("can have accounts, and signs in to the Projects page", () => {
    assert.ok(roles.ACCOUNT_ROLES.includes("projects"));
    assert.match(LOGIN_HTML, /projects: "projects\/"/);
  });

  it("creates and edits projects, as do Admin, Manager and tender; maintenance does not", () => {
    for (const r of ["projects", "admin", "manager", "contracts"] as const) assert.ok(roles.PROJECT_EDITOR_ROLES.includes(r), r);
    for (const r of ["maintenance", "operations_manager", "technician"] as const) assert.ok(!roles.PROJECT_EDITOR_ROLES.includes(r), r);
  });

  it("has no access to contracts, technician reports or the office dashboard", () => {
    for (const list of [roles.CONTRACTS_ROLES, roles.OFFICE_ROLES, roles.REGISTER_READER_ROLES, roles.REPORT_EDITOR_ROLES, roles.REPORT_SAVER_ROLES, roles.FEEDBACK_OFFICE_ROLES]) assert.ok(!list.includes("projects"));
  });
});

describe("project documents", () => {
  const file = { category: "Trade license", fileName: "license.pdf", data: Buffer.from("secret").toString("base64") };

  it("are listed only when asked for with documents", async () => {
    const id = await project();
    assert.ok((await addDocument(files, id, file, admin)).ok);
    const shared = JSON.stringify(await listProjects(files, false));
    assert.ok(!shared.includes("license.pdf") && !shared.includes("Trade license"));
    assert.match(JSON.stringify(await listProjects(files, true)), /license\.pdf/);
  });

  it("download as they were uploaded, and are gone once removed", async () => {
    const id = await project();
    const r = await addDocument(files, id, file, admin);
    assert.ok(r.ok);
    const docId = r.project.documents[0]!.documentId;
    assert.equal((await readDocument(files, id, docId))?.bytes.toString(), "secret");
    assert.ok((await removeDocument(files, id, docId, admin)).ok);
    assert.equal(await readDocument(files, id, docId), null);
  });

  it("refuses an unknown kind and an empty file", async () => {
    const id = await project();
    assert.equal((await addDocument(files, id, { ...file, category: "Nope" }, admin)).ok, false);
    assert.equal((await addDocument(files, id, { ...file, data: "" }, admin)).ok, false);
  });
});

describe("contracts for lifts picked from a project", () => {
  beforeEach(() => {
    files.data.set("portal/projects/PRJ-seed.json", JSON.stringify({ projectId: "PRJ-seed", projectNumber: "P-100", orders: [], documents: [], createdAt: "", audit: [] }));
  });
  const contract = (equipment: string, extra: ContractInput = {}): ContractInput => ({
    projectNumber: "P-100",
    clientName: "Al Noor Towers",
    buildingName: "Tower A",
    lifts: [{ orderNumber: "54317", units: "1", brand: "XIZI", capacity: "630", stops: "12", speed: "1.6", equipment }],
    startDate: "2026-01-01",
    endDate: "2026-12-31",
    contractType: "paid regular",
    countMode: "per_lift",
    totalVisits: 12,
    notifyAt: 2,
    ...extra,
  });
  async function activate(data: ContractInput) {
    const draft = await createDraft(files, data, staff);
    return { id: draft.contractId, result: await saveContract(files, draft.contractId, {}, staff, true) };
  }
  async function visit(date: string, unit: string) {
    const r = await runServiceReport({ action: "submit", actor: tech, fields: { visitDate: date, projectNumber: "54317", equipmentId: unit, purposeOfVisit: "maintenance" } } as never, files);
    assert.equal(r.ok, true);
    return r.reportId as string;
  }

  it("allows two contracts for different lifts of one order number", async () => {
    assert.ok((await activate(contract("L-1"))).result.ok);
    assert.ok((await activate(contract("L-2"))).result.ok);
  });

  it("refuses the same lift on two contracts", async () => {
    assert.ok((await activate(contract("L-1, L-2"))).result.ok);
    assert.equal((await activate(contract("L-2"))).result.ok, false);
  });

  it("refuses a contract without a project, or with a project that does not exist", async () => {
    const none = (await activate(contract("L-1", { projectNumber: "" }))).result;
    assert.match((none as { error: string }).error, /Choose the project first/);
    const unknown = (await activate(contract("L-1", { projectNumber: "PR/99/999" }))).result;
    assert.match((unknown as { error: string }).error, /no project PR\/99\/999/);
  });

  it("counts a visit on the contract that has the report's Unit #", async () => {
    const a = (await activate(contract("L-1"))).id;
    const b = (await activate(contract("L-2"))).id;
    const onA = await visit("2026-03-01", "L-1");
    const onB = await visit("2026-03-01", "l-2");
    const unknown = await visit("2026-03-02", "");
    const rows = (await contractsOverview(files, "2026-12-16")).reports;
    const row = (id: string) => rows.find((r) => r.reportId === id)!;
    assert.deepEqual([row(onA).contractId, row(onA).visitNo], [a, 1]);
    assert.deepEqual([row(onB).contractId, row(onB).visitNo], [b, 1]);
    assert.equal(row(unknown).contractId, null);
    assert.match(row(unknown).unmatchedReason, /split over several contracts/);
  });

  describe("one project number for all its contracts", () => {
    const row = (orderNumber: string, equipment: string) => ({ orderNumber, equipment, units: "1", brand: "XIZI", capacity: "630", stops: "12", speed: "1.6" });
    const orders = [{ orderNumber: "54317", lifts: [lift("L-1"), lift("L-2")] }, { orderNumber: "666", lifts: [lift("SL01")] }];
    const make = async (...lifts: ReturnType<typeof row>[]) => {
      const { id, result } = await activate(contract("", { lifts }));
      assert.ok(result.ok, JSON.stringify(result));
      return id;
    };
    const views = async () => (await contractsOverview(files, "2026-12-16")).contracts;
    beforeEach(async () => {
      files.data.clear();
      await project({ ...input, orders });
    });

    it("one contract for each lift", async () => {
      await make(row("54317", "L-1"));
      await make(row("54317", "L-2"));
      await make(row("666", "SL01"));
      const all = await views();
      assert.deepEqual(all.map((c) => c.number), ["P-100", "P-100", "P-100"]);
      assert.deepEqual(all.map((c) => c.covers).sort(), ["Order 54317 — Lift L-1", "Order 54317 — Lift L-2", "Order 666 — Lift SL01"]);
    });

    it("one contract for an order number including all its lifts", async () => {
      await make(row("54317", "L-1, L-2"));
      const [c] = await views();
      assert.deepEqual([c!.number, c!.covers], ["P-100", "Order 54317 — all lifts"]);
    });

    it("one contract for all order numbers", async () => {
      await make(row("54317", "L-1, L-2"), row("666", "SL01"));
      const [c] = await views();
      assert.deepEqual([c!.number, c!.covers], ["P-100", "All orders"]);
    });

    it("a contract without a project keeps its own number", async () => {
      const { contractId: id } = await createDraft(files, contract("", { projectNumber: "", lifts: [row("70000", "")] }), staff);
      const [c] = await views();
      assert.deepEqual([c!.number, c!.covers], [id, ""]);
    });
  });

  it("activates with lifts that have different specifications", async () => {
    const data = contract("L-1, L-2");
    data.lifts![0] = { ...data.lifts![0]!, units: "2", capacity: "630 / 800", stops: "12 / 10", speed: "1.6 / 1" };
    assert.ok((await activate(data)).result.ok);
  });
});
