# GITECH Office — Specification implementation report

**Date:** 11 December 2026
**Specification:** *GITECH Office — Maintenance Reporting & Feedback System, Requirements Specification (Discussion Baseline)*, decisions Q1–Q22
**Backup of the project before these changes:** `..\_backup_before_spec_2026-12-11\gitech-office\`

## 1. Summary

The agent project now follows the agreed maintenance-report lifecycle: technician submission → AI check → clarification by office staff → automatic approval and lock → WhatsApp feedback request → rating escalation → Team Leader case → manager-confirmed assignment → recorded resolution. The rules live in the tools (host code), so the AI workers cannot skip them.

| Check | Result |
|---|---|
| TypeScript (`npm run check`) | Passes. It failed before these changes (TS5097 on `.ts` imports). |
| Agent SDK validation (`npm run validate`) | No diagnostics. |
| Workflow tests (`npm test`, 20 tests, no model needed) | 20/20 pass. |
| Tools called through the real Agent SDK host (`agent-sdk tool call`) | Equipment registration, submission, check/approval with WhatsApp queueing, and the dashboard all work. The ID sequence carries on across server restarts. |

## 2. What changed

| Area | Files |
|---|---|
| Record types, statuses, roles, policy settings (open items in one place) | `bot/lib/model.ts` (new) |
| Record store, unique daily ID allocation, locking | `bot/lib/store.ts` (new) |
| Shared rules: role checks, audit, deterministic validation, cases, WhatsApp queue | `bot/lib/workflow.ts` (new) |
| Report lifecycle: submit, check, clarification, office update, reopen, register, detail | `bot/tools/service_report.ts` (replaces `save_service_report.ts`) |
| Escalation cases | `bot/tools/escalation_case.ts` (new) |
| WhatsApp feedback, delivery status, retry, opt-out | `bot/tools/whatsapp_feedback.ts` (replaces `queue_whatsapp.ts`) |
| Equipment register and service history | `bot/tools/equipment_registry.ts` (new) |
| Daily operational dashboard | `bot/tools/daily_dashboard.ts` (new) |
| Dispatcher and workers | `bot/instructions.md`, `bot/subagents/*` (new: `team-leader`, `office-desk`, `feedback/instructions.md`) |
| Department rules | `bot/skills/maintenance-department.md` |
| Tests | `tests/workflow.test.ts` (new), `package.json` (`npm test`), `tsconfig.json` |
| Team Leader daily review | `bot/lib/daily-report.ts`, `bot/tools/daily_report.ts`, `bot/schedules/daily-review.ts` (new) |
| Removed | `bot/lib/portal.ts`, `bot/tools/save_service_report.ts`, `bot/tools/queue_whatsapp.ts`, demo `bot/tools/echo.ts` and `evals/smoke.eval.ts` |

## 2a. Original brief (maintenance department workers)

| Brief | Implementation |
|---|---|
| Report receiver gets the site-visit form and creates the service report | `report-receiver` worker + `service_report submit` |
| Each report is sent to a team member to check the data and save it to the portal | `report-checker` worker + `service_report check` (approves and saves, or asks for clarification) |
| Feedback worker sends a bilingual WhatsApp rating request (rating + comment) | Queued automatically on approval, Arabic + English, one per report |
| Feedback is added to the report; a bad rating or comment goes to the Team Leader | `whatsapp_feedback record_feedback` adds it to the report; ratings 1–3 open a Team Leader case; worrying comments on 4–5 are flagged |
| Team Leader reviews the workers' jobs, follows up, and keeps daily reports | `daily_report` tool + daily schedule (`bot/schedules/daily-review.ts`): each worker's work for the day and a follow-up list (who, what, how long waiting), saved every evening and shown on the dashboard; the Team Leader worker adds its written review. Follow-up thresholds (2 h unchecked, 24 h clarification, 48 h no client reply, 48 h case without update) are provisional: `FOLLOW_UP_HOURS` in `bot/lib/daily-report.ts` |

## 2b. Owner decisions of 11 Dec 2026 (office without AI)

| Decision | What changed |
| --- | --- |
| Run without an AI model for now | People do every step on web pages; the report check is rule-based and runs automatically on arrival and after each correction. |
| The WhatsApp feedback request goes out when the report arrives | Queued on submit (once the client number, name, building and visit date are there), no longer on approval. Still one request per report. |
| Office staff review and save | Passing the check now gives **Ready to save** (`ready_to_save`); office staff save it to the records (`approve` action), which locks it and adds it to the equipment history. This replaces automatic approval (Q3/Q4 as first built). |
| Feedback labels for the office | Complaint (1–3, also escalated as before), Comment to review (4–5 with a comment or flag), Positive. Office staff mark complaints and comments as reviewed (`mark_reviewed`). |
| Technicians only send reports | A phone page reached through a secret link (`GITECH_TECHNICIAN_KEY`), open to other devices; everything else stays on the office computer. Technicians see only "sent to the office"; status lookup and answering clarifications from the page were removed. Office staff can also send a report to the Team Leader by hand (case source `office_review`). |

## 3. Traceability: decision → implementation → test

| Q | Decision | How it is implemented | Tested |
|---|---|---|---|
| 1 | Every report goes to the Checker; missing info blocks approval | `submit` always returns `nextWorker: report-checker`; `check` fails on missing fields | ✔ |
| 2 | `SR-YYYYMMDD-NNN`, daily sequence, unique, permanent | `createWithSequentialId`: serialised allocation plus create-if-absent, so a clash moves on instead of overwriting. Callers cannot pass or change the ID | ✔ (25 simultaneous submits; date rollover) |
| 3 | Automatic approval after validation | `check` passes → `approved`, `locked`. No human step | ✔ |
| 4 | Serious issues escalate automatically; safety alerts immediate | `seriousIssue` on `submit` (before checking, even for incomplete reports) or on `check` → case + urgent Team Leader alert. One open case per report and source | ✔ |
| 5, 5.1 | WhatsApp request immediately after approval | Queued inside the approval step; one request per report, never re-sent after reopen and re-approval | ✔ |
| 6 | Rating 1–5 plus invitation to comment | Fixed Arabic/English template filled from the approved report; the comment is optional | ✔ |
| 7 | Ratings 1–3 escalate; 4–5 positive | `record_feedback` opens a `low_rating` case for 1–3 | ✔ |
| 8 | Team Leader analyses, recommends, tracks; no customer contact | `team-leader` worker plus `escalation_case analyze`. No tool can message a customer | ✔ |
| 9 | AI recommends; human manager confirms | `confirm_assignment` is allowed for the `manager` role only | ✔ |
| 10 | Structured database | Typed record collections behind one store module (see limitation L2) | — |
| 11 | Unique, stable equipment ID linked to client/building, service history | Equipment register; duplicate IDs refused (case- and space-insensitive); the check refuses an unknown equipment ID or a client/building mismatch; approved visits are added to the service history | ✔ |
| 12–14 | Portal submission; individual technician accounts; submission-only visibility | Technicians can only `submit`, see the status of their own report, and answer clarification. Register, detail and dashboard are refused | ✔ (see L1) |
| 15 | Account admin by system administrator only | Not in this project (no user accounts here, see L1) | — |
| 16 | Daily operational dashboard | Web page at `/gitech-office/v1/channels/office/` (`bot/channels/office.ts`, `bot/lib/dashboard-page.ts`) and the `daily_dashboard` tool: received today, awaiting clarification, open escalations, awaiting assignment, feedback, failed WhatsApp, urgent safety. The web home page also shows operational statistics (counts, status, ratings, buildings); no technician performance | ✔ |
| 17 | Searchable register with filters and detail page | On the same web page (free-text search, filters, click a row for details), backed by `service_report list` (report ID, client, building, equipment, technician, status, escalation, date range) and `get` (fields, attachments, validation, feedback, cases, full audit, original submission) | ✔ |
| 18 | Office staff are notified, contact the technician, and update the report | Failed check → office-staff notification; `technician_respond`; `office_update` → `ready_for_recheck` → re-check | ✔ |
| 19 | Office/admin may edit submitted reports; all changes audited | Every field change records who, when, old value, new value and reason. `originalSubmission` is never modified | ✔ |
| 20 | Approved reports are locked; reopen before editing | `office_update` refuses approved reports; `reopen` → `reopened`; re-validation is needed to return to approved | ✔ |
| 21 | Reopen by office staff and admins | Role check; technicians and the Team Leader are refused | ✔ |
| 22 | Reopening reason is optional (decided 11 Dec 2026) | `reopen` accepts a reason and records it in the audit trail when given; it never requires one (`REOPEN_REASON_REQUIRED = false`) | ✔ |

Also from spec section 13: the check result always carries the disclaimer that validation does not certify the work was physically performed. No action exists that closes or discards a case without a resolution; a resolution needs a confirmed owner and the responsible person's name.

## 4. Open decisions (not invented; provisional defaults are flagged)

| # | Open item | What the code does now | Where to change |
|---|---|---|---|
| 12.2 | Escalate serious complaints in 4–5 star comments? | Not escalated. The comment is flagged for staff review and shown on the dashboard | `whatsapp_feedback.ts` |
| 12.3 | Comment optional or mandatory? | Optional, as recommended | — |
| 12.4 | Mandatory report fields | Provisional: visitDate, clientName, buildingName, equipmentId, technicianName, clientPhone, workDone | `REQUIRED_REPORT_FIELDS` |
| 12.5 | Severity categories, detection rules, alert recipients | Severity is free text from the Team Leader. Detection uses example triggers in the skill. Alerts go to `team_leader` | skill + `openCase` |
| 12.6 | Case statuses and SLAs | Provisional statuses: awaiting review → awaiting assignment → assigned → in progress → resolved. No SLAs | `CASE_STATUSES` |
| 12.7 | Which manager role confirms assignments | One generic `manager` role | `ROLES` |
| 12.8 | Equipment-ID convention | Any ID, normalised to upper case without spaces | `normalizeEquipmentId` |
| 12.9 | WhatsApp provider, templates, retry limit | Queue plus status tracking only. Retry limit 3 (provisional) | `WHATSAPP_MAX_ATTEMPTS` |
| 12.10 | Database, hosting, backup, retention | Agent SDK deployment file store (see L2) | `bot/lib/store.ts` |
| 12.11 | ERP integration | None | — |
| 12.12 | Detailed permissions per role | Coarse role checks as in section 2 | `model.ts` role lists |
| — | Business time zone for IDs and "today" | UTC unless the `GITECH_TIME_ZONE` environment variable is set (e.g. `Asia/Dubai`) | environment |
| — | Who creates the case for a low rating | The system opens it automatically so it cannot be lost; the Team Leader then analyses it. The spec says the Team Leader "creates a case"; confirm this reading | `whatsapp_feedback.ts` |

## 5. Known limitations

- **L1 – No real sign-in.** The actor's name and role are passed with each tool call, and the AI fills them in from the conversation. That enforces the workflow, but it is not security. Individual technician accounts, password management and admin-only account administration (Q13, Q15) belong to the portal or identity layer in front of this agent. Bind `actor` to the authenticated session before production.
- **L2 – Not yet a database.** Records are JSON documents in the Agent SDK file store, all behind `bot/lib/store.ts`, so a database adapter can replace it in one place. ID uniqueness is guaranteed within one server process. It also holds across hosts only when the store reports `conflictDetection`.
- **L3 – Nothing is delivered externally yet.** WhatsApp requests are queued (`sent: false`) and notifications are stored, not delivered. A provider integration must call `record_delivery_status`.
- **L4 – Read-only, local-only staff page.** The dashboard and reports register page is read-only: corrections, reopening and case assignment are still done through the agent. It opens only on the same computer (the SDK's default local policy). On Cursor hosting, custom routes answer `202` without a body, so the page needs another host before it can be deployed.
- **L5 – Attachments are references.** The report stores where a photo or document is kept; uploading the files is the portal's job.

## 6. How to verify

```powershell
npm run check      # TypeScript
npm run validate   # Agent SDK project
npm test           # 24 workflow, dashboard and daily-review tests
```
