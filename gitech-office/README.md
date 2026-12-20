# GITECH Office

The GITECH maintenance office: technicians send site-visit reports from their phones, clients are asked for feedback on WhatsApp, and office staff review and save each report on a dashboard. It runs without an AI model.

## How the office works (no AI needed)

1. **Technician sends the report** from a phone, using the technician link.
2. **The client gets a WhatsApp message at once**, in Arabic and English, asking for a rating (1–5) and a comment.
3. **The office reviews** on the dashboard: findings from the automatic report check, plus the client's feedback. Feedback is labelled **Complaint** (rating 1–3, also sent to the Team Leader automatically), **Comment to review** (4–5 with a comment) or **Positive**.
4. **The office saves the report to the records.** It is then locked; change it only by reopening it.

## Quick start (Windows)

1. Install **Node.js 22 LTS or newer** (npm is included): https://nodejs.org/
2. Double-click **`RUN.bat`**. The first run installs dependencies (needs internet) and creates the technician link key in `.env.local`.
3. If Windows asks about network access, allow **Private networks**, so phones on the office Wi-Fi can reach this computer.
4. Open the office dashboard on this computer: **http://localhost:3000/gitech-office/v1/channels/office/**
5. Click **Technician link** at the top and send that link to the technicians. They open it on their phone and send reports.
6. Keep the RUN.bat window open while the office is working. `Ctrl+C` stops it.

## Technician reports: how they reach you

RUN.bat starts the office **and** a free Cloudflare quick tunnel, which gives the office computer a public address. Click **Technician link** on the dashboard:

- **The first link (`https://….trycloudflare.com/…`) works from anywhere**, mobile data included. Send this one to technicians.
- **It changes every time the office restarts.** After a restart, send the technicians the new link (the old one stops working).
- The `http://192.168.x.x:3000/…` link works only on the office Wi-Fi, but it never changes.
- **Only the technician page can be reached from outside**, and only with the key in the link. The dashboard, the records and every other route answer only on the office computer (checked: they return 401 through the public address).
- Anyone with the link can send a report, so share it only with technicians. If it leaks, change `GITECH_TECHNICIAN_KEY` in `.env.local` and restart.
- The office computer must be on, with RUN.bat running, to receive reports.

The tunnel needs `cloudflared` (installed with `winget install Cloudflare.cloudflared`). Without it, the office still starts and reports come from the Wi-Fi only. To skip the tunnel, set `GITECH_NO_TUNNEL=1`. For a link that never changes, set up a named Cloudflare tunnel (needs a free Cloudflare account and a domain) or host the office, and put its address in `.env.local` as `GITECH_PUBLIC_URL=https://…`.

## Office dashboard

A side menu opens one page at a time. The **Dashboard** home page shows statistics only: reports received, to review, average rating, waiting for the client, saved, open cases, and charts of the last 14 days, report status, ratings, feedback type, buildings and WhatsApp requests. Click a tile to open the matching list. **WhatsApp** and **Technician link** are at the bottom of the menu.

- **Reports:** each card shows status (New, Findings to fix, Ready to save, Saved), safety issues, and the WhatsApp/feedback state.
- **Client feedback:** stars, the client's comment, and the label. Filters: Needs review, Complaints, Comments, Positive.
- Click a card to review it: findings, feedback, **Mark feedback as reviewed**, **Save to records**, correct the report (it is checked again automatically), send it to the Team Leader, reopen, WhatsApp delivery status and opt-out.
- The other menu pages: follow-ups and escalation cases (Team Leader analysis, manager assignment, resolution), the Team Leader daily review, all records with search, and the equipment register.

Put your name and role at the top before acting; every change is recorded with that name. This is not a sign-in: anyone using the office computer can pick any role.

**WhatsApp:** once connected (see [WHATSAPP_SETUP.md](WHATSAPP_SETUP.md)), each request is sent through Meta's WhatsApp Business Platform as soon as the report arrives, and the client's rating and comment land on the report automatically. Until then, requests wait in the queue; office staff can send them by hand and type the reply in with **Client replied by phone or another way? Record it**.

## WhatsApp feedback (free, from the office's own number)

1. On the dashboard, press **WhatsApp** → **Link WhatsApp number**, and scan the QR code from the phone
   (WhatsApp → Settings → Linked devices → Link a device). Done once; the link is kept in `.whatsapp-session/`
   (private: anyone with this folder can use the number; it is in `.gitignore`).
2. When a technician sends a report, the client gets one Arabic + English message from that number with a
   **personal rating link** (1–5 stars + comment) and the option to reply with a number 1–5.
3. The rating lands on the report by itself; ratings of 3 or less open a case for the Team Leader; `STOP` / `توقف` stops messages.
4. Only answers to the rating request are read (a bare 1–5, or a reply quoting the message). Other chats on the
   number are ignored and never stored, and nothing is sent to them.

If the number is not linked, the report drawer and the technician's confirmation show **Send on WhatsApp**:
it opens WhatsApp with the message and link ready for the client's number; press send there.

**Risk:** this uses WhatsApp Web linking (the open-source Baileys library), which WhatsApp does not allow for
automated sending from normal accounts; WhatsApp may block the number. It sends one message per visit, a few
seconds apart, to keep this low. The official alternative is the WhatsApp Business API (see `WHATSAPP_SETUP.md`);
when it is set up it is used instead.

**Note:** the rating link uses the public address. With the free quick tunnel it changes when the office restarts,
so links sent before a restart stop working (the client can still reply with a number). Set `GITECH_PUBLIC_URL`
to a fixed address to avoid this.

## Team Leader daily review

Every evening (18:00 UTC; change it in `bot/schedules/daily-review.ts`) the day's report is built and saved: what was received, checked, saved and reviewed, client feedback, cases, plus a follow-up list of what is stuck or overdue and who must act. The Team Leader adds their written review on the dashboard.

## Useful commands

```bash
npm run validate  # Validate Agent SDK project configuration
npm run info      # Show project/agent information
npm run check     # TypeScript type-check
npm test          # Workflow tests (no model or sign-in needed)
npm run run:demo  # Send a basic demo message to the agent
npm run office    # Start the office and the public tunnel (what RUN.bat does)
npm run dev       # Development server (this computer only, schedules off)
```

Run the checks from this folder, not from its parent directory. Use Node.js, not Bun.

## Current scope and limitations

- **No real sign-in.** Technicians share one secret link; office users type their name and pick a role.
- **WhatsApp** works with Meta's test number today; real clients need business verification, an approved template and a fixed public address (see WHATSAPP_SETUP.md).
- **The report check is rule-based:** required fields, date, phone number, and equipment registered to that client and building. It does not spot contradictions in the text; office staff review that.
- **No photos or files** from technicians yet.
- **Storage:** records are JSON files in the Agent SDK store on the office computer (`.agent-serve`). Back up that folder.

See `SPEC_IMPLEMENTATION.md` for the decision-by-decision traceability, the open decisions and the limitations. `PROJECT_REVIEW.md` is the earlier code review of the first prototype.

## Contracts department

- Page: `http://localhost:3000/gitech-office/v1/channels/contracts/` (this computer, like the office dashboard).
- Sign in with an account of role **Contracts department** (Admin creates it under Users). Admin and Manager can sign in too.
- A contract is saved as a draft from the first keystroke and counts visits once it is activated.
- A visit is counted from a technician report with purpose *maintenance*, an order number on the contract and a visit date inside the contract dates. Archived reports and a second report for the same order number on the same day are not counted.
- Code: `bot/channels/contracts.ts`, `bot/lib/contracts.ts`, `bot/lib/contracts-page.ts`; tests: `tests/contracts.test.ts`.
- **Generate contract** (on an activated contract) opens the Arabic/English agreement, ready to print or save as PDF. The Arabic names, the date and the parts lists are saved on the contract; *paid comprehensive* contracts get the parts lists. The wording and the default parts are in `bot/lib/contract-document.ts`; the page is `bot/lib/contract-document-page.ts`; tests: `tests/contract-document.test.ts`.

## Addresses and sign-in

One sign-in page (`http://localhost:3000/gitech-office/v1/login`) sends each account to its own page:

| Role | Address |
| --- | --- |
| Admin, Manager | `http://localhost:3000/gitech-office/v1` (main dashboard, with a menu of all pages) |
| Maintenance team, Operation Manager | `http://localhost:3000/gitech-office/v1/maintenance/` |
| Contracts department | `http://localhost:3000/gitech-office/v1/contracts/` |
| Technician | `http://localhost:3000/gitech-office/v1/technician/` |

The short addresses are mapped onto the SDK's `/v1/channels/<name>/` routes by `scripts/short-urls.mjs`, which `npm run office` (and RUN.bat) loads. The long addresses keep working.

## Projects

- Page: `http://localhost:3000/gitech-office/v1/projects/` (also **Projects** in the side menu of the dashboard and the contracts page).
- The **Projects department** has its own accounts (Admin creates them under Users, role *Projects department*) and lands on this page after sign-in. It has no access to contracts or technician reports.
- Admin, Manager, the Projects department and the Contracts (tender) department create and edit projects: project number, client and location, order numbers, the lifts under each order number, and documents (drawings, factory contract, client ID, trade license, up to 20 MB each). The maintenance team does not see the documents.
- Maintenance team and Operation Manager see and search the projects and their lifts.
- The contracts list shows one row per project number (`OM/26/02`) with its contracts under it. A project can have one contract per lift, one per order number, or one for all its order numbers; every one of them carries the same project number. A contract cannot be activated without a project. Projects numbered `PR/…` take only our lift brands (XIZI, Doppler, Nidec, Aura, see `OUR_LIFT_BRANDS` in `bot/lib/model.ts`) and `OM/…` only other brands. The tender page also shows client feedback, read-only. The dashboard, contracts and projects pages have a List / Grid switch in the top bar (`bot/lib/view-switch.ts`), remembered per screen on each device; the projects page can be searched, filtered by type, brand and city, and sorted.
- A new contract can be filled from a project: search it, tick the lifts, press **Fill the contract**. Two contracts may share an order number when they cover different lifts of it; a visit is then counted by the Unit # on the technician's report.
- Code: `bot/channels/projects.ts`, `bot/lib/projects.ts`, `bot/lib/projects-page.ts`; tests: `tests/projects.test.ts`. Documents are stored in `.agent-serve` with the other records.

## Tasks (Manager and Admin)

- Page: `http://localhost:3000/gitech-office/v1/tasks/` (also **Tasks** in the dashboard menu). Only Admin and Manager.
- **Before use:** the Admin opens **Users** and presses **WhatsApp** on each employee to save their number (with the country code, e.g. `9715XXXXXXXX`).
- The manager creates a task and picks the employee from the list. The office sends it from the linked office number to the employee's WhatsApp, with a personal link (the link needs a public address; without one the message just says to reply).
- **The employee replies on WhatsApp**, photos and files included, or on the link. Starting the reply with DONE marks it done. Only numbers that have an unfinished task are read; every other chat is still ignored. If the employee has several tasks, the one named by its code `[T-…]` is used, else the newest.
- **The manager gets a WhatsApp message** for every reply or proof (to `TASKS_MANAGER_WHATSAPP`) and a summary every morning (`TASKS_DIGEST_HOUR`, default 8). If WhatsApp is down, tasks and alerts wait and are sent when it is back. Overdue tasks get one reminder a day.
- **Send it by:** the manager chooses WhatsApp (email and "both" appear when Outlook is on).
- **The employee's page** has stage buttons (Not started, In progress, Done); each change reaches the manager on WhatsApp.
- **The manager's page** shows counts at the top (not started, in progress, to check, overdue, closed) and a **Remind** button on every open task: one click sends the employee "please try to finish this" the same way the task was sent (once every 10 minutes at most).
- The manager checks the proof on the page and presses **Accept and close** (or sends it back).
- **Outlook is paused** (`TASKS_MAIL_OFF=1` in `.env.local`) because the company's Microsoft 365 blocks password login. The email code is still there: remove that line and fill `TASKS_MAIL_ADDRESS` / `TASKS_MAIL_PASSWORD` to turn it on, or switch it to Microsoft Graph later.
- Code: `bot/channels/tasks.ts`, `bot/channels/task-link.ts`, `bot/lib/tasks*.ts`, `bot/lib/task-link-page.ts`, `bot/schedules/tasks.ts`, `bot/tools/task_manager.ts`; WhatsApp replies are read in `bot/lib/whatsapp-web.ts`; tests: `tests/tasks.test.ts`.

### Task projects and the bell

- Anyone can make a **work project** (the + next to *Projects* on the Tasks page) and pick who is in it. Members see all its tasks and can move them; the owner, Admin and Manager can edit or archive it. These are separate from the lift Projects page.
- A task can belong to one project (choose it in the new-task form). *All tasks*, *My tasks* and each project are in the left list.
- The **bell** shows what happened: a task given to you, a stage moved, an answer, a reminder, being added to a project. Records: `portal/task-notes/`. WhatsApp alerts to the manager work as before.
- Work projects: `portal/task-projects/`. Code: `bot/lib/task-projects.ts`, `bot/lib/task-notifications.ts`.


## Meetings and reminders

- The phone page (`tasks/m`) has a Meetings calendar and a Tasks calendar, under **Calendar** in the bottom menu.
- Invitations can be accepted or refused. Overlapping meetings are warned about, and the organiser is offered a free time.
- Reminders can be typed in one line, in English or Arabic.
- The office sends a meeting reminder one hour before, and each person's morning summary at 8:00 (`GITECH_MORNING_HOUR` in `.env.local`; `off` stops it).
- Times follow the device in use. "Today" on the office side follows the office computer's clock (`GITECH_TIME_ZONE` overrides it).
- Nothing is sent while the office is not running. `AUTOSTART-ON.bat` starts it when you sign in to Windows; `AUTOSTART-OFF.bat` stops that.

### A web address that does not change

1. In Cloudflare (with your own domain), create a tunnel and give it a public hostname that points to `http://localhost:3000`.
2. Add to `.env.local`: `GITECH_TUNNEL_TOKEN=` (the tunnel's token) and `GITECH_PUBLIC_URL=https://your-hostname`.
3. Restart the office.

## Public demo for testers

Double-click **`DEMO.bat`**. It serves the whole app through a temporary Cloudflare link, on port 3002, next to the real office.

- It has its own records (`.demo-state/`), which start empty. WhatsApp and email are off.
- Accounts and passwords are made on the first run and listed in `.demo-accounts.json`.
- When `[tunnel] Public address ready` appears, send testers that address followed by `/gitech-office/v1/login`.
- The computer must stay on. The link changes at every start. Ten wrong passwords lock an account name for 15 minutes.
- Testers must use made-up data only.
