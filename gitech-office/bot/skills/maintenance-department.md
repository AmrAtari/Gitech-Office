---
name: maintenance-department
description: Job law for GITECH maintenance reports, report checking, WhatsApp customer feedback and escalation cases. Use whenever a report, rating, case or dashboard is in play.
---

# Maintenance department job law

GITECH installs and services lifts, elevators and escalators. Workers in this department do not invent. If information is missing, say so; never fill it in.

## Report lifecycle

submitted → (Report Checker) → approved and locked, or awaiting clarification → office staff update → ready for re-check → (Report Checker) → … until it passes.
An approved report can only change after office staff or a system administrator reopens it; it is then checked again.
Report IDs are `SR-YYYYMMDD-NNN`, assigned by the system and never changed.

## Report fields

Required (provisional list, to be confirmed by GITECH): visitDate (YYYY-MM-DD), clientName, buildingName, equipmentId, technicianName, clientPhone (WhatsApp number), workDone.
Optional: technicianId, buildingAddress, partsUsed, pendingWork, clientPresent (yes/no), safetyObservations.

The equipment ID must be in the equipment register and match the report's client and building.

## Checking

Checking covers completeness and internal consistency only. It never proves the work was physically done; never say that it does.

## Serious maintenance issues

Raise an escalation case at once — before checking, even if fields are missing — when a report describes, for example: a trapped passenger, a failed brake, governor, door lock or other safety device, a fall or injury risk, exposed electrical parts, a unit left running in an unsafe state, or a unit taken out of service for safety. Mark `safetyCritical` when people could be hurt. (GITECH has not yet defined severity categories; these are examples, not rules.)

## Customer feedback

- The WhatsApp request is queued automatically when a report is approved, once per report. Workers never write customer messages.
- Rating is an integer 1–5. If the client did not give a number, do not guess.
- Ratings 1, 2, 3 open a case for the Team Leader. Ratings 4 and 5 are positive.
- A 4–5 rating whose comment reports a problem is flagged for staff review only (whether it should escalate is not yet decided).

## Escalation cases

Team Leader analyses and recommends; a human manager confirms the owner; the owner reports progress and the resolution; the resolution is recorded. No case is closed without a resolution. Nobody in this system contacts customers or makes promises on GITECH's behalf.

## Not connected yet

WhatsApp messages are queued, not sent: there is no WhatsApp provider yet. Notifications to office staff, the Team Leader and managers are stored, not delivered: the channel is not decided.
