// Work projects (Asana style): a project groups tasks and has members. Not the lift projects of
// bot/lib/projects.ts. Members see every task of the project; the owner (and Admin, Manager) edits it.

import { randomBytes } from "node:crypto";
import { getRecord, listRecords, putRecord, updateRecord, type FilesLike } from "./store.ts";
import { isBoss, type Viewer } from "./tasks.ts";
import { nowIso } from "./workflow.ts";

export type TaskProject = {
  projectId: string;
  name: string;
  description: string;
  ownerUsername: string;
  ownerName: string;
  /** Usernames; always includes the owner. */
  members: string[];
  archived: boolean;
  createdAt: string;
  updatedAt: string;
};

const PROJECT_ID = /^TP-[0-9a-f]{8}$/;
export const isMember = (u: Viewer, p: TaskProject) => isBoss(u) || p.members.includes(u.username);
export const canEditProject = (u: Viewer, p: TaskProject) => isBoss(u) || p.ownerUsername === u.username;

export type ProjectInput = { name: string; description?: string; members?: string[] };
type Result = { ok: true; project: TaskProject } | { ok: false; error: string };

export function checkProjectName(name: string): string | null {
  return name.trim().length < 2 ? "Give the project a name." : name.trim().length > 80 ? "The project name is too long." : null;
}

export async function createTaskProject(files: FilesLike, input: ProjectInput, owner: { username: string; name: string }): Promise<Result> {
  const problem = checkProjectName(input.name);
  if (problem) return { ok: false, error: problem };
  const now = nowIso();
  const project: TaskProject = {
    projectId: `TP-${randomBytes(4).toString("hex")}`,
    name: input.name.trim(),
    description: (input.description ?? "").trim().slice(0, 1000),
    ownerUsername: owner.username,
    ownerName: owner.name,
    members: [...new Set([owner.username, ...(input.members ?? [])])],
    archived: false,
    createdAt: now,
    updatedAt: now,
  };
  await putRecord(files, "taskProjects", project.projectId, project);
  return { ok: true, project };
}

export async function getTaskProject(files: FilesLike, id: string): Promise<TaskProject | undefined> {
  return PROJECT_ID.test(id) ? getRecord<TaskProject>(files, "taskProjects", id) : undefined;
}

/** The projects this person belongs to (Admin and Manager: all of them). */
export async function projectsFor(files: FilesLike, user: Viewer): Promise<TaskProject[]> {
  const all = await listRecords<TaskProject>(files, "taskProjects");
  return all.filter((p) => isMember(user, p)).sort((a, b) => a.name.localeCompare(b.name));
}

export const memberIds = (projects: TaskProject[], user: Viewer) => new Set(projects.filter((p) => p.members.includes(user.username) || isBoss(user)).map((p) => p.projectId));
export const ownedIds = (projects: TaskProject[], user: Viewer) => new Set(projects.filter((p) => canEditProject(user, p)).map((p) => p.projectId));

export async function editTaskProject(files: FilesLike, id: string, patch: Partial<ProjectInput> & { archived?: boolean }): Promise<Result & { added?: string[] }> {
  if (patch.name !== undefined) {
    const problem = checkProjectName(patch.name);
    if (problem) return { ok: false, error: problem };
  }
  const out = await updateRecord<TaskProject, Result & { added?: string[] }>(files, "taskProjects", id, (p) => {
    const before = new Set(p.members);
    if (patch.name !== undefined) p.name = patch.name.trim();
    if (patch.description !== undefined) p.description = patch.description.trim().slice(0, 1000);
    if (patch.members) p.members = [...new Set([p.ownerUsername, ...patch.members])];
    if (patch.archived !== undefined) p.archived = patch.archived;
    p.updatedAt = nowIso();
    return { value: p, result: { ok: true, project: p, added: p.members.filter((m) => !before.has(m)) } };
  });
  return out as Result & { added?: string[] };
}
