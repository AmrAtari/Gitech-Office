// GITECH Office — record types, statuses and policy settings.
// Source of truth: GITECH_Office_Maintenance_Requirements_Specification (Q1–Q21).
// Anything marked OPEN ITEM is provisional until the business confirms it
// (spec section 12). Change it here, in one place.

// ---------------------------------------------------------------------------
// Policy settings
// ---------------------------------------------------------------------------

/**
 * DECIDED (Q22, 11 Dec 2026): a reason for reopening an approved report is
 * optional. It is recorded in the audit trail whenever one is given.
 */
export const REOPEN_REASON_REQUIRED = false;

/**
 * OPEN ITEM: require the equipmentId to be in the equipment register before a
 * report can be saved. False while the register is being populated: a report
 * about a lift not yet in the register is still saved, and the office registers
 * the lift later. Flip to true once the register is complete.
 */
export const REQUIRE_EQUIPMENT_REGISTERED = false;

/**
 * OPEN ITEM (spec 12.4): exact mandatory report fields.
 * Provisional list: the links the spec requires (client, building, equipment,
 * technician — section 8), the WhatsApp number needed for the feedback
 * request (section 6), the visit date and the work done.
 */
export const REQUIRED_REPORT_FIELDS = [
  "visitDate",
  "clientName",
  "buildingName",
  "equipmentId",
  "unitType",
  "contractType",
  "purposeOfVisit",
  "technicianName",
  "clientPhone",
  "workDone",
] as const;

export const OPTIONAL_REPORT_FIELDS = [
  "technicianId",
  "buildingAddress",
  "city",
  "area",
  "clientAccountNo",
  "unitGroup",
  "requestedBy",
  "scheduledBy",
  "projectNumber",
  "quotationNo",
  "callOutReportNo",
  "maintenancePeriod",
  "checklistNo",
  "arrivalTime",
  "startTime",
  "completionTime",
  "totalHours",
  "preWorkNotes",
  "afterCompletionNotes",
  "clientNotes",
  "partsUsed",
  "pendingWork",
  "clientPresent",
  "safetyObservations",
] as const;

/**
 * Equipment/unit types offered on the paper service slip ("Unit Type").
 * These mirror the values the equipment register's own form offers, so a unit
 * selected from the register auto-fills this field.
 */
export const UNIT_TYPES = ["lift", "elevator", "escalator", "moving walk", "other"] as const;

/** Contract types offered on the paper service slip ("Contract Type"). */
export const CONTRACT_TYPES = [
  "free",
  "paid regular",
  "paid comprehensive",
  "no contract",
  "stand-by service",
  "chargeable",
] as const;

/** Purpose of the visit offered on the paper service slip ("Purpose of the visit"). */
export const VISIT_PURPOSES = ["maintenance", "repair", "callback", "survey"] as const;

/**
 * UAE cities and their areas for the cascading City → Area dropdowns.
 * Single source of truth, so spelling is always consistent. The list is the
 * major/common areas to start; add more as needed.
 */
export const UAE_CITIES = ["Dubai", "Abu Dhabi", "Sharjah", "Ajman", "Ras Al Khaimah", "Umm Al Quwain", "Fujairah"] as const;

export const UAE_AREAS: Record<string, string[]> = {
  Dubai: ["Deira", "Bur Dubai", "Al Karama", "Satwa", "Al Rigga", "Al Mankhool", "Oud Metha", "Jumeirah", "Umm Suqeim", "Al Barsha", "Al Quoz", "Al Safa", "Business Bay", "Downtown", "Sheikh Zayed Road", "Dubai Marina", "Jumeirah Lakes Towers", "Jumeirah Beach Residence", "Palm Jumeirah", "Al Sufouh", "Al Nahda", "Al Qusais", "Mirdif", "Al Warqa", "International City", "Silicon Oasis", "Jebel Ali", "Investment Park", "Al Furjan", "Discovery Gardens", "Arabian Ranches", "Motor City", "Sports City", "Al Rashidiya", "Al Mizhar", "Al Khawaneej", "Za'abeel", "Al Jaddaf", "Jumeirah Village Circle", "Al Mamzar", "Port Saeed"],
  "Abu Dhabi": ["Al Khalidiya", "Al Bateen", "Al Mushrif", "Al Zahiyah", "Al Reem Island", "Al Maryah Island", "Yas Island", "Saadiyat Island", "Corniche", "Al Danah", "Al Manhal", "Al Zaab", "Al Nahyan", "Al Rowdah", "Al Muroor", "Al Wahda", "Al Mina", "Khalifa City", "Mohammed Bin Zayed City", "Mussafah", "Baniyas", "Al Shamkha", "Al Falah", "Madinat Zayed", "Al Raha", "Al Reef", "Al Muneera", "Al Zeina", "Hamdan Street", "Airport Road", "Al Bahia", "Al Shahama", "Al Wathba"],
  Sharjah: ["Al Majaz", "Al Qasimia", "Al Nahda", "Al Khan", "Al Taawun", "Al Layyeh", "Al Rolla", "Al Yarmook", "Al Nud", "Al Ghubaiba", "Al Shahba", "Al Falah", "Muwailih", "Al Rahmaniya", "Al Sajaa", "Al Jurainah", "Al Mamzar", "Al Heerah", "Al Khalidiya", "Al Manakh", "Al Souq", "Al Qadisiya"],
  Ajman: ["Al Nuaimiya", "Al Rashidiya", "Al Jurf", "Al Mowaihat", "Al Rawda", "Al Zahra", "Al Hamidiya", "Al Karama", "Al Tallah", "Al Rumailah", "Al Bustan", "Al Musalla", "Emirates City", "Al Zorah"],
  "Ras Al Khaimah": ["Al Nakheel", "Al Hamra", "Al Jazeera Al Hamra", "Al Dhait", "Al Kharran", "Al Rams", "Al Seer", "Mina Al Arab", "Al Marjan Island", "Al Rifaa", "Al Dhaith"],
  "Umm Al Quwain": ["Al Salamah", "Al Ramlah", "Al Madar", "Al Raas", "Al Aahad", "Al Hamra", "Falaj Al Mualla"],
  Fujairah: ["Al Faseel", "Al Ghurfah", "Al Merashid", "Al Heel", "Dibba", "Khorfakkan", "Kalba", "Al Qurayyah", "Mirbah", "Al Badiyah", "Al Bithnah"],
};

/** OPEN ITEM (spec 12.9): retry limit for failed WhatsApp messages. */
export const WHATSAPP_MAX_ATTEMPTS = 3;

/**
 * The time zone used for the date in report IDs and for "today": the office
 * computer's own clock, unless GITECH_TIME_ZONE (e.g. Asia/Dubai) says otherwise.
 */
export function businessTimeZone(): string {
  return process.env.GITECH_TIME_ZONE?.trim() || Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

export const VALIDATION_DISCLAIMER =
  "Validated for completeness and internal consistency only. This does not certify that the technician physically performed the work.";

// ---------------------------------------------------------------------------
// Roles (spec section 2)
// ---------------------------------------------------------------------------

export const ROLES = [
  "technician",
  "maintenance",
  "operations_manager",
  "admin",
  "manager",
  "report_checker",
  "contracts",
  "projects",
  "system",
] as const;
export type Role = (typeof ROLES)[number];

export type Actor = { name: string; role: Role };

/** Admin (IT Administrator) and Manager (Head of Company): full access — edit, save, reopen, delete, register equipment. */
export const FULL_ACCESS_ROLES: readonly Role[] = ["admin", "manager"];

/** May correct a report before it is saved (technicians may not). */
export const REPORT_EDITOR_ROLES: readonly Role[] = ["maintenance", "admin", "manager"];

/** May save a checked report to the records. */
export const REPORT_SAVER_ROLES: readonly Role[] = ["maintenance", "admin", "manager"];

/** May reopen a saved (locked) report. Maintenance cannot reopen saved history. */
export const REPORT_REOPEN_ROLES: readonly Role[] = ["admin", "manager"];

/** May soft-delete records. */
export const DELETE_ROLES: readonly Role[] = ["admin", "manager"];

/** May register equipment. */
export const REGISTER_EQUIPMENT_ROLES: readonly Role[] = ["admin", "manager"];

/** May browse the reports register and dashboards (technicians may not — Q14). */
export const REGISTER_READER_ROLES: readonly Role[] = [
  "maintenance",
  "operations_manager",
  "admin",
  "manager",
  "system",
];

/** Office roles that may record and review client feedback and manage WhatsApp. */
export const FEEDBACK_OFFICE_ROLES: readonly Role[] = ["maintenance", "admin", "manager"];

/** Roles a sign-in account can have (excludes the internal machine roles). */
export const ACCOUNT_ROLES: readonly Role[] = ["technician", "maintenance", "operations_manager", "contracts", "projects", "admin", "manager"];

/** Roles that may sign in to the office dashboard (technicians use the phone page). */
export const OFFICE_ROLES: readonly Role[] = ["maintenance", "operations_manager", "admin", "manager"];

/** Roles that may sign in to the contracts department page. */
export const CONTRACTS_ROLES: readonly Role[] = ["contracts", "admin", "manager"];

// ---------------------------------------------------------------------------
// Accounts (users who sign in)
// ---------------------------------------------------------------------------

/** A sign-in account. The password is stored as a scrypt hash, never in clear. */
export type User = {
  username: string;
  name: string;
  /** Optional; accounts made before this field existed have none. */
  email?: string;
  /** WhatsApp number, digits with country code (e.g. 9715XXXXXXXX). Tasks are sent here. */
  phone?: string;
  role: Role;
  salt: string;
  hash: string;
  disabled: boolean;
  createdAt: string;
  createdBy: string;
};

export type Session = {
  token: string;
  username: string;
  createdAt: string;
  expiresAt: string;
};

// ---------------------------------------------------------------------------
// Maintenance report (spec section 3)
// ---------------------------------------------------------------------------

export const REPORT_STATUSES = [
  "submitted",
  "awaiting_clarification",
  "ready_for_recheck",
  /** Passed the rule check; waiting for office staff to review and save it. */
  "ready_to_save",
  /** Saved to the records by office staff; locked. */
  "approved",
  "reopened",
] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export type AuditEntry = {
  at: string;
  actor: Actor;
  action: string;
  field?: string;
  oldValue?: string;
  newValue?: string;
  reason?: string;
  note?: string;
};

export type Attachment = { name: string; reference: string; kind: string };

export type ValidationResult = {
  checkedAt: string;
  checkedBy: Actor;
  passed: boolean;
  missingFields: string[];
  inconsistencies: string[];
  suspiciousEntries: string[];
  notes: string;
  disclaimer: string;
};

export type ClarificationResponse = { at: string; by: Actor; text: string };

export type Feedback = {
  rating: number;
  comment: string;
  receivedAt: string;
  outcome: "positive" | "escalated";
  /** OPEN ITEM (spec 12.2): a 4–5 rating with a worrying comment is only flagged for people, not escalated. */
  commentFlaggedForReview: boolean;
  commentFlagReason: string;
  /** Office staff marked this feedback as reviewed. */
  officeReview: { at: string; by: Actor; note: string } | null;
};

/** A serious maintenance or safety issue raised with the report (flag, not a case workflow). */
export type SafetyIssue = {
  summary: string;
  safetyCritical: boolean;
  raisedAt: string;
  raisedBy: Actor;
};

export type ServiceReport = {
  reportId: string;
  status: ReportStatus;
  locked: boolean;
  submittedAt: string;
  submittedBy: Actor;
  /** The technician's submission exactly as received. Never modified (spec 10.1). */
  originalSubmission: Record<string, string>;
  fields: Record<string, string>;
  attachments: Attachment[];
  validation: ValidationResult | null;
  validationHistory: ValidationResult[];
  clarificationItems: string[];
  clarificationResponses: ClarificationResponse[];
  approvedAt: string | null;
  firstApprovedAt: string | null;
  feedbackRequestId: string | null;
  feedback: Feedback | null;
  /** A serious/safety issue flagged on the report. */
  safetyIssue: SafetyIssue | null;
  /** Field names the technician entered by hand ("Other" / not in the list), for the office to review. */
  manualFields: string[];
  /** Soft delete (archive): set when Admin/Manager deletes the record. */
  deletedAt: string | null;
  deletedBy: Actor | null;
  audit: AuditEntry[];
  updatedAt: string;
};

// ---------------------------------------------------------------------------
// Equipment (spec section 4)
// ---------------------------------------------------------------------------

export type EquipmentRecord = {
  equipmentId: string;
  clientName: string;
  buildingName: string;
  equipmentType: string;
  /** Full saved data, auto-filled into the technician form when a unit is selected. */
  city: string;
  area: string;
  clientAccountNo: string;
  buildingAddress: string;
  unitGroup: string;
  clientPhone: string;
  createdAt: string;
  createdBy: Actor;
  serviceHistory: { reportId: string; visitDate: string; approvedAt: string }[];
  /** Soft delete (archive): set when Admin/Manager deletes the record. */
  deletedAt: string | null;
  deletedBy: Actor | null;
  audit: AuditEntry[];
};

// ---------------------------------------------------------------------------
// WhatsApp feedback request (spec section 6)
// ---------------------------------------------------------------------------

export const WHATSAPP_STATUSES = [
  "queued",
  "sent",
  "delivered",
  "read",
  "failed",
  "skipped_opt_out",
] as const;
export type WhatsappStatus = (typeof WHATSAPP_STATUSES)[number];

export type FeedbackRequest = {
  requestId: string;
  reportId: string;
  phone: string;
  messageAr: string;
  messageEn: string;
  status: WhatsappStatus;
  attempts: number;
  lastError: string;
  createdAt: string;
  history: { at: string; status: WhatsappStatus; note: string }[];
  /** WhatsApp's id for the sent message; links replies and delivery updates to it. */
  providerMessageId?: string;
  /** Secret part of the client's personal rating link. */
  ratingToken?: string;
};

// ---------------------------------------------------------------------------
// Notifications (OPEN ITEM spec 12.5: delivery channel and recipients not decided)
// ---------------------------------------------------------------------------

export type Notification = {
  id: string;
  at: string;
  audience: "maintenance" | "operations_manager" | "admin" | "manager";
  priority: "urgent" | "normal";
  kind: string;
  reportId: string;
  message: string;
  delivered: boolean;
};

// ---------------------------------------------------------------------------
// Project: client, order numbers and the lifts under each, with documents
// ---------------------------------------------------------------------------

/** May create and edit projects, and see their documents. */
export const PROJECT_EDITOR_ROLES: readonly Role[] = ["admin", "manager", "projects", "contracts"];

/** May see projects and their lifts (not the documents). */
export const PROJECT_READER_ROLES: readonly Role[] = ["admin", "manager", "projects", "maintenance", "operations_manager", "contracts"];

/** GITECH's own lift brands. Their projects are numbered PR/…; projects for any other brand are numbered OM/…. */
export const OUR_LIFT_BRANDS: readonly string[] = ["XIZI", "Doppler", "Nidec", "Aura"];

export const PROJECT_DOCUMENT_CATEGORIES = [
  "Project Approval",
  "Signed Contract",
  "Finishes Approval",
  "Drawing Approval",
  "Payment Approval",
  "Factory approval",
  "Material Submittal",
  "Site docs",
  "Installation doc",
  "3rd party Doc",
  "Handover Doc",
  "Sample Board",
  "Quotation",
  // Kept so documents saved earlier under these names stay valid.
  "Approved drawings",
  "Factory drawings",
  "Signed factory contract",
  "Client ID",
  "Trade license",
  "Contract",
  "Other",
] as const;

export type ProjectLift = {
  /** The lift / unit number, as technicians write it on their reports. */
  liftNo: string;
  description: string;
  brand: string;
  /** In kg. */
  capacity: string;
  stops: string;
  /** In m/s. */
  speed: string;
};

export type ProjectOrder = { orderNumber: string; lifts: ProjectLift[] };

export type ProjectDocument = {
  documentId: string;
  category: string;
  fileName: string;
  size: number;
  uploadedAt: string;
  uploadedBy: Actor;
  deletedAt: string | null;
};

export type Project = {
  projectId: string;
  projectNumber: string;
  clientName: string;
  clientPhone: string;
  clientEmail: string;
  clientAddress: string;
  buildingName: string;
  city: string;
  area: string;
  /** The company that built the project, and the consultant who supervised it. */
  contractor?: string;
  consultant?: string;
  /** Years of free maintenance the client gets after handover: 0 (none), 1 or 2. */
  freeMaintenanceYears?: number;
  /** The day the free maintenance starts (usually the handover date), YYYY-MM-DD. Empty until known. */
  freeMaintenanceStart?: string;
  notes: string;
  orders: ProjectOrder[];
  documents: ProjectDocument[];
  createdAt: string;
  createdBy: Actor;
  updatedAt: string;
  audit: AuditEntry[];
};

// ---------------------------------------------------------------------------
// Maintenance contract (contracts department)
// ---------------------------------------------------------------------------

export type ContractLift = {
  orderNumber: string;
  description: string;
  /** How many units (lifts) are under this order number. */
  units: string;
  brand: string;
  /** In kg. */
  capacity: string;
  stops: string;
  /** In m/s. */
  speed: string;
  /** In AED. Optional. */
  price: string;
  /** Unit / equipment numbers under this order. Optional. */
  equipment: string;
};

export type ScheduledVisit = { date: string; notes: string; cancelled: boolean };

export type ContractPart = { en: string; ar: string; on: boolean; custom: boolean };

/** What the printed agreement needs on top of the contract record. */
export type ContractDocument = {
  /** The date printed on the agreement, YYYY-MM-DD. */
  date: string;
  title: "mr" | "mrs" | "company";
  clientNameAr: string;
  clientAddressAr: string;
  buildingNameAr: string;
  /** Area and city, in Arabic. */
  locationAr: string;
  /** Whether the lift prices already include 5% VAT, or it is added on top. */
  vat: "included" | "add";
  parts: { inc: ContractPart[]; exc: ContractPart[] };
};

export type Contract = {
  contractId: string;
  status: "draft" | "active";
  /** The project the lifts were picked from. Empty or absent when typed by hand. */
  projectNumber?: string;
  clientName: string;
  clientPhone: string;
  clientAddress: string;
  buildingName: string;
  city: string;
  area: string;
  /** One entry per lift; each lift has its own order number. */
  lifts: ContractLift[];
  startDate: string;
  endDate: string;
  contractType: string;
  /** "per_lift": every lift gets totalVisits. "whole": all lifts share totalVisits. */
  countMode: "per_lift" | "whole";
  totalVisits: number | null;
  /** Show the renewal notification when this many visits are left. */
  notifyAt: number | null;
  notes: string;
  renewedFrom: string | null;
  /** Planned maintenance visits, by normalised order number. */
  schedules?: Record<string, ScheduledVisit[]>;
  /** Saved from the Generate contract page. */
  document?: Partial<ContractDocument>;
  createdAt: string;
  createdBy: Actor;
  updatedAt: string;
  deletedAt: string | null;
  audit: AuditEntry[];
};
