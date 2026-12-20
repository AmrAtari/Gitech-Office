// Projects: the master record of a job — client, location, order numbers and the
// lifts under each order number, plus the project's documents. Admin and Manager
// create and edit them and are the only ones who see the documents; the
// maintenance team and the contracts department read the project and its lifts.
//
// A project is stored under an internal id (the project number is typed by the
// Admin and may contain characters a file name cannot). Each document's bytes
// are a separate record, so listing projects never reads them.

import { randomBytes } from "node:crypto";
import * as z from "zod/v4";
import { normalizeOrderNumber } from "./contracts.ts";
import { OUR_LIFT_BRANDS, PROJECT_DOCUMENT_CATEGORIES, type Actor, type Project, type ProjectDocument } from "./model.ts";
import { createRecord, getRecord, listRecords, putRecord, updateRecord, withLock, type FilesLike } from "./store.ts";
import { audit, nowIso } from "./workflow.ts";

/** The server accepts 32 MB requests; a file grows by a third when sent as base64. */
export const MAX_DOCUMENT_BYTES = 20 * 1024 * 1024;

const text = z.string().trim().max(500).default("");

export const projectInputSchema = z.object({
  projectNumber: text,
  clientName: text,
  clientPhone: text,
  clientEmail: text,
  clientAddress: text,
  buildingName: text,
  city: text,
  area: text,
  contractor: text,
  consultant: text,
  /** 0 = no free maintenance; the form offers 1 or 2 years. */
  freeMaintenanceYears: z.number().int().min(0).max(5).default(0),
  freeMaintenanceStart: z.string().trim().max(10).default(""),
  notes: z.string().trim().max(5000).default(""),
  orders: z
    .array(
      z.object({
        orderNumber: text,
        lifts: z.array(z.object({ liftNo: text, description: text, brand: text, capacity: text, stops: text, speed: text })).max(500),
      }),
    )
    .max(500)
    .default([]),
});
export type ProjectInput = z.input<typeof projectInputSchema>;
type ProjectData = z.output<typeof projectInputSchema>;

type Result = { ok: true; project: Project } | { ok: false; error: string };

const PROJECT_ID = /^PRJ-[a-f0-9]{16}$/;
const DOCUMENT_ID = /^DOC-[a-f0-9]{24}$/;
const newId = (prefix: string, bytes: number) => `${prefix}-${randomBytes(bytes).toString("hex")}`;

function problemWith(data: ProjectData, others: Project[]): string | null {
  if (!data.projectNumber) return "Enter the project number.";
  if (!data.clientName) return "Enter the client name.";
  if (!data.orders.length) return "Add at least one order number.";
  if (data.freeMaintenanceStart && !(/^\d{4}-\d{2}-\d{2}$/.test(data.freeMaintenanceStart) && !Number.isNaN(Date.parse(data.freeMaintenanceStart)))) return "The free maintenance start date is not a valid date.";
  const orders = new Set<string>();
  for (const o of data.orders) {
    const key = normalizeOrderNumber(o.orderNumber);
    if (!key) return "Every order needs its order number.";
    if (orders.has(key)) return `Order number ${o.orderNumber} is entered twice.`;
    orders.add(key);
    if (!o.lifts.length) return `Add at least one lift under order number ${o.orderNumber}.`;
    const lifts = new Set<string>();
    for (const l of o.lifts) {
      const unit = normalizeOrderNumber(l.liftNo);
      if (!unit) return `Every lift under order number ${o.orderNumber} needs its lift number.`;
      // Contracts keep the chosen lift numbers as one comma-separated list.
      if (/[,;]/.test(l.liftNo)) return `Lift number "${l.liftNo}" cannot contain a comma or semicolon.`;
      if (lifts.has(unit)) return `Lift number ${l.liftNo} is entered twice under order number ${o.orderNumber}.`;
      lifts.add(unit);
      for (const [label, value] of [["capacity", l.capacity], ["number of stops", l.stops], ["speed", l.speed]] as const) {
        if (value && !(Number(value) > 0)) return `The ${label} of lift ${l.liftNo} (order ${o.orderNumber}) must be a number.`;
      }
    }
  }
  const kind = /^(PR|OM)\//i.exec(data.projectNumber)?.[1]?.toUpperCase();
  if (kind) {
    const ours = new Set(OUR_LIFT_BRANDS.map((b) => b.toLowerCase()));
    for (const l of data.orders.flatMap((o) => o.lifts)) {
      if (!l.brand || ours.has(l.brand.toLowerCase()) === (kind === "PR")) continue;
      return kind === "PR"
        ? `A PR project is for our brands (${OUR_LIFT_BRANDS.join(", ")}). Lift ${l.liftNo} is ${l.brand}: give the project an OM number.`
        : `An OM project is for other brands. Lift ${l.liftNo} is ${l.brand}, one of our brands: give the project a PR number.`;
    }
  }
  for (const p of others) {
    if (normalizeOrderNumber(p.projectNumber) === normalizeOrderNumber(data.projectNumber)) return `Project number ${data.projectNumber} already exists.`;
    const same = p.orders.find((o) => orders.has(normalizeOrderNumber(o.orderNumber)));
    if (same) return `Order number ${same.orderNumber} is already in project ${p.projectNumber}.`;
  }
  return null;
}

function parse(input: unknown): ProjectData | string {
  const parsed = projectInputSchema.safeParse(input);
  return parsed.success ? parsed.data : "Some of the values are too long or not valid.";
}

export async function createProject(files: FilesLike, input: unknown, actor: Actor): Promise<Result> {
  const data = parse(input);
  if (typeof data === "string") return { ok: false, error: data };
  // One lock for all saves, so two projects cannot take the same number at once.
  return withLock("projects:save", async () => {
    const problem = problemWith(data, await listRecords<Project>(files, "projects"));
    if (problem) return { ok: false, error: problem };
    const now = nowIso();
    const project: Project = {
      projectId: newId("PRJ", 8),
      ...data,
      documents: [],
      createdAt: now,
      createdBy: actor,
      updatedAt: now,
      audit: [{ at: now, actor, action: "created" }],
    };
    if (!(await createRecord(files, "projects", project.projectId, project))) return { ok: false, error: "The project could not be saved. Try again." };
    return { ok: true, project };
  });
}

export async function updateProject(files: FilesLike, projectId: string, input: unknown, actor: Actor): Promise<Result> {
  if (!PROJECT_ID.test(projectId)) return { ok: false, error: "Project not found." };
  const data = parse(input);
  if (typeof data === "string") return { ok: false, error: data };
  return withLock("projects:save", async () => {
    const others = (await listRecords<Project>(files, "projects")).filter((p) => p.projectId !== projectId);
    const problem = problemWith(data, others);
    if (problem) return { ok: false, error: problem };
    return (await updateRecord<Project, Result>(files, "projects", projectId, (p) => {
      const next: Project = { ...p, ...data, updatedAt: nowIso(), audit: [...p.audit] };
      audit(next, { actor, action: "edited" });
      return { value: next, result: { ok: true, project: next } };
    })) as Result;
  });
}

/** Projects as one role sees them: without `withDocuments` there is no trace of the files. */
export async function listProjects(files: FilesLike, withDocuments: boolean) {
  const projects = await listRecords<Project>(files, "projects");
  projects.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return projects.map((p) => {
    const { documents, audit: _history, ...shared } = p;
    return withDocuments ? { ...shared, documents: documents.filter((d) => !d.deletedAt) } : shared;
  });
}

export async function addDocument(
  files: FilesLike,
  projectId: string,
  input: { category: string; fileName: string; data: string },
  actor: Actor,
): Promise<Result> {
  if (!PROJECT_ID.test(projectId) || !(await getRecord<Project>(files, "projects", projectId))) return { ok: false, error: "Project not found." };
  if (!(PROJECT_DOCUMENT_CATEGORIES as readonly string[]).includes(input.category)) return { ok: false, error: "Choose what kind of document this is." };
  const fileName = input.fileName.replaceAll(/[\\/:*?"<>|\u0000-\u001f]/g, "_").trim().slice(-200);
  if (!fileName) return { ok: false, error: "The file has no name." };
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(input.data)) return { ok: false, error: `${fileName} could not be read.` };
  const size = Buffer.byteLength(input.data, "base64");
  if (!size) return { ok: false, error: `${fileName} is empty.` };
  if (size > MAX_DOCUMENT_BYTES) return { ok: false, error: `${fileName} is larger than 20 MB.` };
  const doc: ProjectDocument = { documentId: newId("DOC", 12), category: input.category, fileName, size, uploadedAt: nowIso(), uploadedBy: actor, deletedAt: null };
  // Bytes first: a document that is listed can always be downloaded.
  await putRecord(files, "projectFiles", doc.documentId, { data: input.data });
  return (await updateRecord<Project, Result>(files, "projects", projectId, (p) => {
    p.documents.push(doc);
    p.updatedAt = doc.uploadedAt;
    audit(p, { actor, action: "document_added", note: fileName });
    return { value: p, result: { ok: true, project: p } };
  })) as Result;
}

/** Takes the document off the project. The file itself stays in the store, so a mistake can be undone. */
export async function removeDocument(files: FilesLike, projectId: string, documentId: string, actor: Actor): Promise<Result> {
  if (!PROJECT_ID.test(projectId)) return { ok: false, error: "Project not found." };
  return (await updateRecord<Project, Result>(files, "projects", projectId, (p) => {
    const doc = p.documents.find((d) => d.documentId === documentId && !d.deletedAt);
    if (!doc) return { result: { ok: false, error: "Document not found." } };
    doc.deletedAt = nowIso();
    p.updatedAt = doc.deletedAt;
    audit(p, { actor, action: "document_removed", note: doc.fileName });
    return { value: p, result: { ok: true, project: p } };
  })) as Result;
}

export async function readDocument(files: FilesLike, projectId: string, documentId: string): Promise<{ fileName: string; bytes: Buffer } | null> {
  if (!PROJECT_ID.test(projectId) || !DOCUMENT_ID.test(documentId)) return null;
  const project = await getRecord<Project>(files, "projects", projectId);
  const doc = project?.documents.find((d) => d.documentId === documentId && !d.deletedAt);
  if (!doc) return null;
  const stored = await getRecord<{ data: string }>(files, "projectFiles", documentId);
  return stored ? { fileName: doc.fileName, bytes: Buffer.from(stored.data, "base64") } : null;
}
