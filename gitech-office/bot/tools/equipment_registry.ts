import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { DELETE_ROLES, REGISTER_EQUIPMENT_ROLES, REGISTER_READER_ROLES, type Actor, type EquipmentRecord } from "../lib/model.ts";
import { createRecord, getRecord, listRecords, updateRecord, type FilesLike } from "../lib/store.ts";
import { actorSchema, audit, normalizeEquipmentId, nowIso, requireRole } from "../lib/workflow.ts";

export const inputSchema = z.object({
  action: z.enum(["register", "get", "list", "delete", "restore", "trash"]),
  actor: actorSchema,
  equipmentId: z.string().optional().describe("GITECH equipment ID"),
  clientName: z.string().optional(),
  buildingName: z.string().optional(),
  equipmentType: z.string().optional().describe("lift, elevator, escalator, ..."),
  city: z.string().optional(),
  area: z.string().optional(),
  clientAccountNo: z.string().optional(),
  buildingAddress: z.string().optional(),
  unitGroup: z.string().optional(),
  clientPhone: z.string().optional(),
});
type Input = z.infer<typeof inputSchema>;

export async function runEquipmentRegistry(input: Input, files: FilesLike): Promise<Record<string, unknown>> {
  const actor: Actor = input.actor;

  if (input.action === "list") {
    const denied = requireRole(actor, REGISTER_READER_ROLES, "list");
    if (denied) return { ok: false, error: denied };
    const items = (await listRecords<EquipmentRecord>(files, "equipment"))
      .filter((e) => !e.deletedAt)
      .map((e) => ({
        equipmentId: e.equipmentId,
        clientName: e.clientName,
        buildingName: e.buildingName,
        equipmentType: e.equipmentType,
        city: e.city ?? "",
        area: e.area ?? "",
        clientAccountNo: e.clientAccountNo ?? "",
        buildingAddress: e.buildingAddress ?? "",
        unitGroup: e.unitGroup ?? "",
        clientPhone: e.clientPhone ?? "",
        visits: e.serviceHistory.length,
      }));
    return { ok: true, count: items.length, equipment: items };
  }

  if (input.action === "trash") {
    const denied = requireRole(actor, DELETE_ROLES, "trash");
    if (denied) return { ok: false, error: denied };
    const items = (await listRecords<EquipmentRecord>(files, "equipment"))
      .filter((e) => e.deletedAt)
      .map((e) => ({
        equipmentId: e.equipmentId,
        clientName: e.clientName,
        buildingName: e.buildingName,
        equipmentType: e.equipmentType,
        deletedAt: e.deletedAt,
        deletedBy: e.deletedBy?.name ?? "",
      }));
    return { ok: true, count: items.length, equipment: items };
  }

  const equipmentId = normalizeEquipmentId(input.equipmentId ?? "");
  if (!equipmentId) return { ok: false, error: "equipmentId is required" };

  if (input.action === "get") {
    const denied = requireRole(actor, REGISTER_READER_ROLES, "get");
    if (denied) return { ok: false, error: denied };
    const e = await getRecord<EquipmentRecord>(files, "equipment", equipmentId);
    return e ? { ok: true, equipment: e } : { ok: false, error: `equipment not registered: ${equipmentId}` };
  }

  if (input.action === "delete" || input.action === "restore") {
    const denied = requireRole(actor, DELETE_ROLES, input.action);
    if (denied) return { ok: false, error: denied };
    const deleting = input.action === "delete";
    const result = await updateRecord<EquipmentRecord, Record<string, unknown>>(files, "equipment", equipmentId, (e) => {
      if (deleting && e.deletedAt) return { result: { ok: false, error: `equipment ${equipmentId} is already in the archive` } };
      if (!deleting && !e.deletedAt) return { result: { ok: false, error: `equipment ${equipmentId} is not in the archive` } };
      const now = nowIso();
      e.deletedAt = deleting ? now : null;
      e.deletedBy = deleting ? actor : null;
      audit(e, { at: now, actor, action: deleting ? "deleted" : "restored" });
      return { value: e, result: { ok: true, equipmentId, deleted: deleting } };
    });
    return result as Record<string, unknown>;
  }

  const denied = requireRole(actor, REGISTER_EQUIPMENT_ROLES, "register");
  if (denied) return { ok: false, error: denied };
  const clientName = input.clientName?.trim() ?? "";
  const buildingName = input.buildingName?.trim() ?? "";
  const equipmentType = input.equipmentType?.trim() ?? "";
  if (!clientName || !buildingName || !equipmentType) {
    return { ok: false, error: "clientName, buildingName and equipmentType are required" };
  }
  const now = nowIso();
  const record: EquipmentRecord = {
    equipmentId,
    clientName,
    buildingName,
    equipmentType,
    city: input.city?.trim() ?? "",
    area: input.area?.trim() ?? "",
    clientAccountNo: input.clientAccountNo?.trim() ?? "",
    buildingAddress: input.buildingAddress?.trim() ?? "",
    unitGroup: input.unitGroup?.trim() ?? "",
    clientPhone: input.clientPhone?.trim() ?? "",
    createdAt: now,
    createdBy: actor,
    serviceHistory: [],
    deletedAt: null,
    deletedBy: null,
    audit: [{ at: now, actor, action: "registered" }],
  };
  const created = await createRecord(files, "equipment", equipmentId, record);
  if (!created) {
    const existing = await getRecord<EquipmentRecord>(files, "equipment", equipmentId);
    return { ok: false, error: `equipment ${equipmentId} is already registered; duplicates are not allowed`, existing };
  }
  return { ok: true, equipment: record };
}

export default defineTool({
  description: prompt`
    GITECH equipment register: every lift, elevator or escalator has one stable equipment ID linked to its
    client and building, with the service history of approved reports.
    register (admin / manager), get, list. delete / restore / trash (admin / manager): soft-delete (archive).
    Duplicate IDs are refused.
  `,
  effect: ({ action }) => (action === "register" || action === "delete" || action === "restore" ? "write" : "read"),
  inputSchema,
  async execute(input, ctx) {
    // Round-trip through JSON so the model always receives plain JSON.
    return JSON.parse(JSON.stringify(await runEquipmentRegistry(input, ctx.host.files as unknown as FilesLike)));
  },
});
