// Record store for GITECH Office.
// Spec section 8 selects a structured database; the engine is an OPEN ITEM
// (spec 12.10). Until it is chosen, every record type is a JSON document in
// the Agent SDK deployment file store, and all access goes through this file
// so it can be replaced by a database adapter without touching the tools.

import { businessTimeZone } from "./model.ts";

/** The subset of the host files API this store needs (kept small so tests can fake it). */
export type FilesLike = {
  readonly capabilities?: { conflictDetection?: boolean };
  read(path: string, options?: { scope?: "deployment" }): Promise<string | undefined>;
  write(
    path: string,
    data: string,
    options?: { scope?: "deployment"; ifMatch?: string | null },
  ): Promise<void>;
  list(prefix?: string, options?: { scope?: "deployment" }): Promise<{ path: string }[]>;
  exists(path: string, options?: { scope?: "deployment" }): Promise<boolean>;
};

const scope = { scope: "deployment" as const };

export const COLLECTIONS = {
  reports: "portal/reports/",
  equipment: "portal/equipment/",
  whatsapp: "portal/whatsapp/",
  optOut: "portal/whatsapp-optout/",
  notifications: "portal/notifications/",
  users: "portal/users/",
  sessions: "portal/sessions/",
  contracts: "portal/contracts/",
  projects: "portal/projects/",
  projectFiles: "portal/project-files/",
  /** Manager tasks and the proof files attached to them. */
  tasks: "portal/tasks/",
  taskFiles: "portal/task-files/",
  meetings: "portal/meetings/",
  /** Personal reminders: one person, one date and time. */
  reminders: "portal/reminders/",
  /** Work projects that group tasks (not the lift projects). */
  taskProjects: "portal/task-projects/",
  /** In-portal notifications, one record per person per event. */
  taskNotes: "portal/task-notes/",
  /** WhatsApp message ids already handled (Meta can deliver an event twice). */
  waInbound: "portal/whatsapp-inbound/",
} as const;
export type Collection = keyof typeof COLLECTIONS;

export function recordPath(collection: Collection, key: string): string {
  return `${COLLECTIONS[collection]}${key}.json`;
}

// --- in-process lock: serialises read-modify-write and ID allocation ---------

const locks = new Map<string, Promise<unknown>>();

export async function withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const previous = locks.get(key) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = previous.then(() => current);
  locks.set(key, chained);
  try {
    await previous;
    return await fn();
  } finally {
    release();
    if (locks.get(key) === chained) {
      locks.delete(key);
    }
  }
}

// --- basic record access -------------------------------------------------------

export async function getRecord<T>(files: FilesLike, collection: Collection, key: string): Promise<T | undefined> {
  const text = await files.read(recordPath(collection, key), scope);
  return text ? (JSON.parse(text) as T) : undefined;
}

export async function putRecord(files: FilesLike, collection: Collection, key: string, value: unknown): Promise<void> {
  await files.write(recordPath(collection, key), JSON.stringify(value, null, 2), scope);
}

/** Create only if absent. Returns false when the record already exists. */
export async function createRecord(
  files: FilesLike,
  collection: Collection,
  key: string,
  value: unknown,
): Promise<boolean> {
  const path = recordPath(collection, key);
  return withLock(`create:${path}`, async () => {
    if (await files.exists(path, scope)) {
      return false;
    }
    try {
      await files.write(path, JSON.stringify(value, null, 2), { ...scope, ifMatch: null });
      return true;
    } catch (error) {
      // A conflict-detecting store refuses the write when another host created it first.
      if (await files.exists(path, scope)) {
        return false;
      }
      throw error;
    }
  });
}

export async function listRecords<T>(files: FilesLike, collection: Collection): Promise<T[]> {
  const entries = await files.list(COLLECTIONS[collection], scope);
  const records: T[] = [];
  for (const entry of entries) {
    if (!entry.path.endsWith(".json")) continue;
    const text = await files.read(entry.path, scope);
    if (text) records.push(JSON.parse(text) as T);
  }
  return records;
}

/** Update a record under a lock so concurrent edits are not lost. */
export async function updateRecord<T, R>(
  files: FilesLike,
  collection: Collection,
  key: string,
  fn: (current: T) => Promise<{ value?: T; result: R }> | { value?: T; result: R },
): Promise<R | { ok: false; error: string }> {
  const path = recordPath(collection, key);
  return withLock(`record:${path}`, async () => {
    const current = await getRecord<T>(files, collection, key);
    if (current === undefined) {
      return { ok: false as const, error: `${collection} record not found: ${key}` };
    }
    const { value, result } = await fn(current);
    if (value !== undefined) {
      await putRecord(files, collection, key, value);
    }
    return result;
  });
}

// --- IDs ----------------------------------------------------------------------

/** YYYYMMDD in the business time zone. */
export function dateKey(at: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: businessTimeZone(),
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(at);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}${get("month")}${get("day")}`;
}

/** YYYY-MM-DD in the business time zone. */
export function isoDate(at: Date = new Date()): string {
  const key = dateKey(at);
  return `${key.slice(0, 4)}-${key.slice(4, 6)}-${key.slice(6, 8)}`;
}

/**
 * Allocate `<PREFIX>-YYYYMMDD-NNN` and create the record in one step.
 * The sequence restarts every day (Q2). Uniqueness holds under simultaneous
 * submissions: allocation is serialised in-process, and the create refuses an
 * existing key, so a clash moves on to the next number instead of overwriting.
 * After 999 the number simply grows to four digits.
 */
export async function createWithSequentialId<T>(
  files: FilesLike,
  collection: Collection,
  prefix: string,
  build: (id: string) => T,
  at: Date = new Date(),
): Promise<{ id: string; record: T }> {
  const stem = `${prefix}-${dateKey(at)}-`;
  return withLock(`seq:${collection}:${stem}`, async () => {
    const entries = await files.list(`${COLLECTIONS[collection]}${stem}`, scope);
    let next = 1;
    for (const entry of entries) {
      const match = /-(\d+)\.json$/.exec(entry.path);
      if (match) next = Math.max(next, Number(match[1]) + 1);
    }
    for (let attempt = 0; attempt < 1000; attempt++) {
      const id = `${stem}${String(next).padStart(3, "0")}`;
      const record = build(id);
      if (await createRecord(files, collection, id, record)) {
        return { id, record };
      }
      next++;
    }
    throw new Error(`could not allocate a unique ${prefix} id`);
  });
}

let notificationCounter = 0;
export function uniqueSuffix(): string {
  notificationCounter = (notificationCounter + 1) % 1_000_000;
  return `${Date.now().toString(36)}-${notificationCounter.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
