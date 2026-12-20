# GITECH Office – Code Review

> **Status (11 Dec 2026):** this review describes the first prototype. Its P0 and most P1 findings were addressed when the requirements specification was implemented. See `SPEC_IMPLEMENTATION.md`.

## Overall verdict

The direction is sound: a dispatcher routes work to focused workers, and shared tools own report persistence. Keep this architecture for the next iteration. However, this snapshot is a prototype and is not ready for real maintenance operations until the workflow gaps below are closed and tested.

## What is working conceptually

- Clear separation between report intake, checking, client feedback, and escalation.
- A shared report model and a single persistence tool avoid each worker inventing its own storage format.
- The instructions explicitly prohibit inventing missing visit details.
- The WhatsApp queue correctly reports `sent: false`; it does not pretend to send messages.
- Required fields and optional fields are documented centrally enough to form a useful first contract.

## Findings – fix before operational use

### 1. The `team-leader` worker is missing

The dispatcher routes bad ratings and daily reviews to `team-leader`, but there is no `bot/subagents/team-leader/` implementation in this snapshot. Escalation therefore has no actual worker to execute the job.

### 2. Missing-field routing is inconsistent

`report-receiver` instructions say the checker is assigned, but `save_service_report` returns an empty `nextWorker` whenever required fields are missing. The dispatcher only calls the checker when `nextWorker` is `report-checker`. Consequently, incomplete reports stop before the checker can record/review their missing fields. Define one deliberate policy: either route every received report to the checker (which records missing fields and stops), or return a clear missing-information outcome and have the dispatcher request the missing details. Do not leave this as an accidental dead end.

### 3. Feedback can be attached before a report is saved

`attach_feedback` checks that a report exists but does not require `savedToPortal === true`. Add that guard so feedback cannot be attached to an unverified or incomplete report.

### 4. Rating escalation reason does not follow the documented reason list

The tool writes `rating_1_to_3`, while the maintenance skill lists `complaint`, `unfinished_work`, `damage`, `delay`, `unsafe`, `rude`, `callback`, and `unsure`. Align the data contract. A low score can be represented as a separate escalation trigger rather than pretending it is one of the comment categories.

### 5. Report IDs can collide

IDs are currently based only on visit date and client phone. Two reports for the same client on the same day can overwrite each other. Use a collision-resistant ID (for example, a generated UUID) and keep date/phone as searchable fields, not as the unique key.

### 6. Receiving a report can overwrite an existing report

The `receive` action writes directly to the derived path without checking whether that ID already exists. Add duplicate protection and an explicit update/amend action with audit history.

### 7. WhatsApp queue accepts arbitrary text

The instructions require an exact Arabic/English message pair, but the queue tool accepts any `messageArEn`. Validate that the report is saved, derive the phone and message from the stored report, and prevent duplicate queueing unless a human explicitly requests a resend. Keep actual sending as a separate future integration.

### 8. Validation is only checking whether fields are non-empty

The checker does not validate date format, phone format, allowed equipment types, or data consistency. Add schema-level validation and distinguish `missing_fields` from `invalid_fields`; never silently rewrite technician-provided facts.

### 9. No real maintenance workflow evaluations

The only evaluation checks the echo tool. Add tests for complete intake, missing fields, invalid values, successful save, duplicate intake, feedback queue, ratings 1–3, ratings 4–5, complaint comments, and team-leader escalation. Include tests that prove workers cannot skip stages or invent values.

## Recommended target workflow

1. Receive the technician submission and create a unique report record.
2. Validate required fields and formats. If information is missing/invalid, return a precise list and request correction; do not proceed to client feedback.
3. Checker reviews the stored record and explicitly approves it. Save an audit entry with checker identity and timestamp.
4. Feedback worker creates a bilingual message from the approved report and queues it once.
5. When client feedback arrives, attach it to the exact report. Escalate low ratings and actionable comments.
6. Team leader reviews escalations, records owner/action/due date/resolution, and closes the follow-up.
7. Keep a searchable report history and a daily summary for authorized staff.

## Product improvements after workflow reliability

- Build a simple staff-facing dashboard: New / Missing Information / Awaiting Check / Saved / Feedback Queued / Escalated / Closed.
- Add search by report ID, site, client, technician, date, and status.
- Add role-based access and an audit trail for edits, approvals, feedback, and escalation closure.
- Store phone numbers and client data with appropriate access controls and retention rules.
- Add a real WhatsApp provider only after message templates, consent, retries, delivery status, and duplicate prevention are defined.
- Add operational monitoring: failed jobs, retry handling, tool errors, and a daily exception report.

## Priority order

**P0 – before pilot:** implement team-leader, fix missing-field routing, prevent ID collisions/overwrites, block feedback on unsaved reports, align escalation reasons, and add workflow evaluations.

**P1 – before wider rollout:** robust field validation, audit history, duplicate queue prevention, permissions, and searchable dashboard.

**P2 – integrations and scale:** live WhatsApp, database-backed storage, reporting, monitoring, and deployment hardening.

## Validation status of this review

The source files were inspected. An attempt to install dependencies in this environment timed out, so the Agent SDK CLI, TypeScript check, validation command, and eval suite could not be executed here. Do not treat the project as runtime-verified until those commands pass in your Node.js environment.
