// The printable agreement: amounts in words, what it shows, and what is saved on the contract.
import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { amountInWords, contractTotals, getContractDocument, saveContractDocument } from "../bot/lib/contract-document.ts";
import { createDraft, renewContract, saveContract, type ContractInput } from "../bot/lib/contracts.ts";
import type { FilesLike } from "../bot/lib/store.ts";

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
const lift = { orderNumber: "98654", units: "1", brand: "Doppler", capacity: "630", stops: "10", speed: "1.75", price: "6000" };
const input: ContractInput = {
  projectNumber: "P-TEST",
  clientName: "Amr",
  buildingName: "Six Villas",
  lifts: [lift, { ...lift, orderNumber: "54317" }],
  startDate: "2027-01-01",
  endDate: "2027-12-31",
  contractType: "paid regular",
  countMode: "per_lift",
  totalVisits: 12,
  notifyAt: 2,
};

let files: MemoryFiles;
let id: string;
beforeEach(async () => {
  files = new MemoryFiles();
  files.data.set("portal/projects/PRJ-test.json", JSON.stringify({ projectId: "PRJ-test", projectNumber: "P-TEST", orders: [], documents: [], createdAt: "", audit: [] }));
  id = (await createDraft(files, input, staff)).contractId;
  assert.equal((await saveContract(files, id, {}, staff, true)).ok, true);
});
async function read(contractId = id) {
  const r = await getContractDocument(files, contractId);
  assert.ok(r.ok);
  return r;
}

describe("contract agreement", () => {
  it("writes amounts in words in both languages", () => {
    const cases: [number, string, string][] = [
      [5250, "Five thousand two hundred fifty Dirhams only", "خمسة آلاف ومئتان وخمسون درهم فقط"],
      [12000, "Twelve thousand Dirhams only", "اثنا عشر ألف درهم فقط"],
      [2000, "Two thousand Dirhams only", "ألفا درهم فقط"],
      [200, "Two hundred Dirhams only", "مئتا درهم فقط"],
      [103000, "One hundred three thousand Dirhams only", "مئة وثلاثة آلاف درهم فقط"],
      [1500021, "One million five hundred thousand twenty-one Dirhams only", "مليون وخمسمئة ألف وواحد وعشرون درهم فقط"],
      [6300.5, "Six thousand three hundred Dirhams and fifty fils only", "ستة آلاف وثلاثمئة درهم وخمسون فلساً فقط"],
    ];
    for (const [n, en, ar] of cases) assert.deepEqual(amountInWords(n), { en, ar });
  });

  it("fills the agreement from the contract", async () => {
    const { html } = await read();
    for (const text of ["Amr", "Six Villas", "98654", "54317", "01-01-2027", "31-12-2027", "AED 12,000", "Twelve thousand Dirhams only", "Elevators Regular"]) assert.ok(html.includes(text), text);
    assert.ok(!html.includes('data-list="inc"'));
  });

  it("adds the parts lists and the comprehensive clause to a comprehensive contract", async () => {
    assert.equal((await saveContract(files, id, { contractType: "paid comprehensive" }, staff)).ok, true);
    const r = await read();
    assert.ok(r.html.includes("Elevators Comprehensive"));
    assert.ok(r.html.includes('data-list="inc"') && r.html.includes('data-list="exc"'));
    assert.equal(r.document.parts.inc.length, 35);
    assert.equal(r.document.parts.exc.length, 6);
  });

  it("adds VAT on top only when asked", async () => {
    const c = JSON.parse(files.data.get(`portal/contracts/${id}.json`)!);
    assert.equal(contractTotals(c, "included").total, 12000);
    assert.equal(contractTotals(c, "add").total, 12600);
  });

  it("warns about a missing price and leaves a blank, never a zero fee", async () => {
    await saveContract(files, id, { lifts: [{ ...lift, price: "" }] }, staff);
    const r = await read();
    assert.ok(r.warnings.some((w) => w.includes("no price")));
    assert.ok(!r.html.includes("Zero Dirhams"));
  });

  it("escapes what staff typed", async () => {
    const r = await saveContractDocument(files, id, { clientNameAr: "<img src=x onerror=alert(1)>" }, staff);
    assert.ok(r.ok && !r.html.includes("<img src=x") && r.html.includes("&lt;img src=x"));
  });

  it("saves the names and parts on the contract and leaves the rest of it alone", async () => {
    const parts = { inc: [{ en: "Cabin fan", ar: "مروحة", on: true, custom: true }], exc: [{ en: "The motor", ar: "المحرك", on: false }] };
    assert.ok((await saveContractDocument(files, id, { clientNameAr: "عمرو", parts }, staff)).ok);
    assert.ok((await saveContractDocument(files, id, { buildingNameAr: "مجمع" }, staff)).ok);
    const r = await read();
    assert.equal(r.document.clientNameAr, "عمرو");
    assert.equal(r.document.buildingNameAr, "مجمع");
    assert.equal(r.document.parts.inc[0]!.en, "Cabin fan");
    assert.equal(r.document.parts.exc[0]!.on, false);
    const c = JSON.parse(files.data.get(`portal/contracts/${id}.json`)!);
    assert.equal(c.clientName, "Amr");
    assert.equal(c.audit.filter((a: { action: string }) => a.action === "contract_document_edited").length, 1);
    // Editing the contract afterwards keeps them.
    await saveContract(files, id, { clientPhone: "971500000000" }, staff);
    assert.equal((await read()).document.clientNameAr, "عمرو");
  });

  it("carries names and parts into a renewal, but not the old date", async () => {
    await saveContractDocument(files, id, { clientNameAr: "عمرو", date: "2020-07-01" }, staff);
    const renewal = await renewContract(files, id, staff);
    assert.ok(renewal.ok);
    assert.equal(renewal.contract.document?.clientNameAr, "عمرو");
    assert.equal(renewal.contract.document?.date, undefined);
  });

  it("answers not found for a contract that does not exist", async () => {
    assert.equal((await getContractDocument(files, "C-20990101-001")).ok, false);
    assert.equal((await saveContractDocument(files, "C-20990101-001", {}, staff)).ok, false);
  });
});
