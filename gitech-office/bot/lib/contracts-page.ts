// Contracts department page (served by bot/channels/contracts.ts).
// Sign-in, the contracts list, the contract form (autosaved as a draft from
// the first keystroke), maintenance reports with their visit numbers, and
// renewal notifications. Plain HTML/CSS/JS, no build step. Every value from the
// records is escaped before display. String.raw: the script uses no template literals.

import { DASHBOARD_LOGO } from "./dashboard-logo.ts";
import { CONTRACT_TYPES, UAE_AREAS, UAE_CITIES } from "./model.ts";
import { VIEW_SWITCH_HTML } from "./view-switch.ts";

const titleCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const TYPE_OPTIONS = CONTRACT_TYPES.filter((t) => t !== "no contract")
  .map((v) => '<option value="' + v + '">' + titleCase(v) + "</option>")
  .join("");
const CITY_OPTIONS = UAE_CITIES.map((c) => '<option value="' + c + '">' + c + "</option>").join("");
const AREAS_JSON = JSON.stringify(UAE_AREAS);

export const CONTRACTS_PAGE_HTML = String.raw`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>GITECH — Maintenance contracts</title>
<style>
  :root {
    --bg:oklch(.977 .003 85); --panel:oklch(1 0 0); --ink:oklch(.235 .006 65);
    --muted:oklch(.53 .008 65); --line:oklch(.919 .005 85);
    --brand:oklch(.575 .205 25); --brand-2:oklch(.65 .21 25); --brand-soft:oklch(.966 .016 25);
    --grey-soft:oklch(.964 .004 85);
    --red:#b42318; --red-soft:#fdecea; --amber:#955706; --amber-soft:#fff4dc; --green:#137333; --green-soft:#e6f4ea;
    --shadow:0 2px 3px oklch(.2 0 0/.015), 0 6px 24px oklch(.2 0 0/.035);
  }
  * { box-sizing:border-box; }
  [hidden] { display:none !important; }
  body { margin:0; font:14px/1.5 system-ui, "Segoe UI", sans-serif; color:var(--ink); background:var(--bg); }
  button { font:inherit; cursor:pointer; border-radius:8px; border:1px solid var(--line); background:var(--panel); color:var(--ink); padding:8px 14px; font-weight:550; }
  button:hover { background:var(--grey-soft); }
  a.btn { display:inline-flex; align-items:center; text-decoration:none; border-radius:8px; border:1px solid var(--line); background:var(--panel); color:var(--ink); padding:8px 14px; font-weight:550; }
  a.btn:hover { background:var(--grey-soft); }
  button.primary { background:linear-gradient(120deg, var(--brand), var(--brand-2)); border-color:transparent; color:#fff; font-weight:650; }
  button.danger { color:var(--red); border-color:#f1b5ae; }
  button:disabled { opacity:.55; cursor:default; }
  input, select, textarea { font:inherit; color:var(--ink); padding:10px 11px; border:1px solid var(--line); border-radius:9px; background:#fff; width:100%; min-width:0; }
  textarea { min-height:90px; resize:vertical; }
  button:focus-visible, input:focus-visible, select:focus-visible, textarea:focus-visible { outline:2px solid var(--brand); outline-offset:2px; }

  .login { min-height:100vh; display:grid; place-items:center; padding:20px; }
  .login form { width:min(380px,100%); background:var(--panel); border:1px solid var(--line); border-radius:16px; padding:34px 30px; box-shadow:var(--shadow); }
  .login img { display:block; width:200px; margin:0 auto 22px; }
  .login h1 { font-size:20px; margin:0 0 4px; text-align:center; }
  .login .lead { color:var(--muted); font-size:12.5px; text-align:center; margin:0 0 16px; }
  .login label { display:block; font-size:12px; font-weight:600; margin:14px 0 5px; }
  .login button { width:100%; margin-top:22px; padding:12px; }
  .login .err { color:var(--red); font-size:12.5px; margin-top:12px; text-align:center; min-height:1em; }

  .app { display:grid; grid-template-columns:232px minmax(0,1fr); min-height:100vh; }
  .side { background:var(--panel); border-right:1px solid var(--line); padding:30px 16px 20px; display:flex; flex-direction:column; gap:5px; }
  .side img { display:block; width:184px; margin:0 8px; }
  .side .dept { color:var(--muted); letter-spacing:2px; font-size:9px; margin:18px 8px 24px; }
  .nav { display:flex; align-items:center; gap:10px; width:100%; text-align:left; border:0; background:none; color:var(--muted); padding:12px; font-size:12.5px; font-weight:500; }
  .nav:hover { color:var(--ink); }
  a.nav { text-decoration:none; }
  .menutitle { color:var(--muted); font-size:9px; letter-spacing:1.7px; text-transform:uppercase; padding:26px 12px 6px; }
  .nav.on { background:var(--brand-soft); color:var(--brand); }
  .nav .badge { margin-left:auto; background:var(--brand); color:#fff; border-radius:999px; min-width:22px; padding:0 7px; font-size:11px; font-weight:700; text-align:center; }
  .nav .badge:empty { display:none; }
  .top { background:var(--panel); border-bottom:1px solid var(--line); padding:18px 30px; display:flex; align-items:center; gap:10px; flex-wrap:wrap; }
  .top h1 { margin:0; font-size:18px; letter-spacing:-.4px; }
  .top .sub { color:var(--muted); font-size:11.5px; }
  .top .spacer { flex:1; }
  .top button { font-size:12px; }
  main { padding:24px 30px 50px; max-width:1400px; }
  @media (max-width:900px) { .app { display:block; } .side { border-right:0; border-bottom:1px solid var(--line); padding:14px; } .side img, .side .dept { display:none; } main, .top { padding-left:16px; padding-right:16px; } }

  .menuwrap { position:relative; }
  .top .bell { position:relative; width:38px; height:38px; padding:0; border-radius:50%; display:grid; place-items:center; }
  .bell svg { width:19px; height:19px; fill:none; stroke:currentColor; stroke-width:1.8; stroke-linecap:round; stroke-linejoin:round; }
  .bell .count { position:absolute; top:-3px; right:-3px; background:var(--brand); color:#fff; border:2px solid #fff; border-radius:999px; min-width:20px; height:20px; padding:0 4px; font-size:10px; line-height:16px; font-weight:700; }
  .bell .count:empty { display:none; }
  .top .user { display:flex; align-items:center; gap:9px; border-radius:999px; padding:4px 12px 4px 4px; }
  .avatar { width:30px; height:30px; border-radius:50%; background:var(--brand-soft); color:var(--brand); display:grid; place-items:center; font-weight:700; font-size:13px; }
  .drop { position:absolute; right:0; top:calc(100% + 8px); background:var(--panel); border:1px solid var(--line); border-radius:12px; box-shadow:0 12px 34px rgba(20,22,43,.14); z-index:6; overflow:hidden; }
  .drop.notes { width:min(340px, calc(100vw - 32px)); max-height:400px; overflow-y:auto; }
  .drop .title { padding:11px 14px; font-weight:650; font-size:12.5px; border-bottom:1px solid var(--line); }
  .drop .item { display:block; width:100%; text-align:left; border:0; border-radius:0; border-bottom:1px solid var(--line); padding:11px 14px; font-weight:450; font-size:12.5px; white-space:normal; }
  .drop .item:last-child { border-bottom:0; }
  .drop.account { min-width:200px; }
  .drop.account .info { padding:12px 14px; border-bottom:1px solid var(--line); }
  .drop.account .info b { display:block; }
  .toolbar { display:flex; gap:10px; margin-bottom:14px; flex-wrap:wrap; }
  .toolbar input { flex:1; min-width:220px; width:auto; }
  .toolbar select { width:auto; max-width:190px; }
  .progress { min-width:110px; }
  .progress b { font-variant-numeric:tabular-nums; }
  .progress .track { margin-top:4px; }
  .box { background:var(--panel); border:1px solid var(--line); border-radius:14px; box-shadow:var(--shadow); overflow-x:auto; }
  table { width:100%; border-collapse:collapse; }
  th, td { text-align:left; padding:11px 14px; border-bottom:1px solid var(--line); vertical-align:top; }
  th { color:var(--muted); font-size:12px; font-weight:600; white-space:nowrap; background:var(--grey-soft); }
  tbody tr:last-child td { border-bottom:0; }
  tbody tr[data-open], tbody tr[data-report], tbody tr[data-project] { cursor:pointer; }
  tbody tr[data-open]:hover, tbody tr[data-report]:hover, tbody tr[data-project]:hover { background:var(--brand-soft); }
  .mono { font-family:Consolas, "Cascadia Mono", monospace; font-size:12.5px; }
  .nowrap { white-space:nowrap; }
  .empty { color:var(--muted); text-align:center; padding:28px 14px; }
  .pill { display:inline-block; border-radius:999px; padding:2px 10px; font-size:12px; font-weight:600; white-space:nowrap; background:var(--grey-soft); color:var(--muted); }
  .p-red { background:var(--red-soft); color:var(--red); } .p-amber { background:var(--amber-soft); color:var(--amber); }
  .p-green { background:var(--green-soft); color:var(--green); } .p-brand { background:var(--brand-soft); color:var(--brand); }
  .small { color:var(--muted); font-size:12px; }

  .bg { position:fixed; inset:0; background:rgba(20,22,43,.45); z-index:9; }
  .modal { position:fixed; top:50%; left:50%; transform:translate(-50%,-50%); width:min(860px, calc(100vw - 24px)); max-height:calc(100vh - 24px); overflow:auto; background:var(--panel); border-radius:16px; box-shadow:0 24px 70px rgba(0,0,0,.3); z-index:10; }
  .modal .head { position:sticky; top:0; background:var(--ink); color:#fff; padding:13px 20px; display:flex; align-items:center; gap:10px; z-index:2; }
  .modal .head h2 { margin:0; font-size:16px; }
  .modal .head .spacer { flex:1; }
  .modal .head button { background:rgba(255,255,255,.12); color:#fff; border-color:rgba(255,255,255,.25); font-size:12.5px; }
  .modal .body { padding:8px 22px 26px; }
  .section { font-size:11px; text-transform:uppercase; letter-spacing:.9px; color:var(--brand); margin:22px 0 4px; font-weight:700; border-bottom:2px solid oklch(.83 .16 85); padding-bottom:4px; }
  label.f { display:block; font-size:12.5px; font-weight:600; margin:12px 0 4px; }
  .grid { display:grid; grid-template-columns:1fr 1fr; gap:0 12px; }
  @media (max-width:600px) { .grid { grid-template-columns:1fr; } }
  .lift { border:1px solid var(--line); border-radius:12px; padding:4px 12px 14px; margin-top:10px; background:var(--grey-soft); }
  .lift .fields { display:grid; grid-template-columns:1fr 1fr 1fr; gap:0 10px; }
  @media (max-width:600px) { .lift .fields { grid-template-columns:1fr; } }
  .lift button { margin-top:12px; font-size:12px; }
  .btnrow { display:flex; gap:8px; flex-wrap:wrap; align-items:center; margin-top:20px; }
  .saved { font-size:12px; color:var(--muted); }
  .qtabs { display:flex; gap:8px; flex-wrap:wrap; margin-bottom:14px; }
  .qtabs button { border-radius:999px; padding:7px 14px; font-size:13px; font-weight:500; color:var(--muted); }
  .qtabs button.on { background:var(--brand); border-color:var(--brand); color:#fff; }
  .pcard { background:var(--panel); border:1px solid var(--line); border-radius:14px; box-shadow:var(--shadow); margin-bottom:14px; overflow:hidden; }
  .phead { display:flex; align-items:center; gap:16px; padding:14px 18px; background:var(--grey-soft); cursor:pointer; }
  .phead:hover { background:var(--brand-soft); }
  .phead .no { font-family:Consolas, "Cascadia Mono", monospace; font-size:14px; font-weight:700; min-width:96px; }
  .phead .who { flex:1; min-width:0; line-height:1.35; overflow-wrap:anywhere; }
  .phead .who b { display:block; font-weight:600; }
  .phead .go { color:var(--muted); font-size:20px; line-height:1; width:14px; text-align:center; transition:transform .15s; }
  .phead[aria-expanded=true] .go { transform:rotate(90deg); }
  .phead[aria-expanded=false] { background:var(--panel); }
  .phead[aria-expanded=false]:hover { background:var(--brand-soft); }
  .phead .openp { font-size:12px; padding:6px 10px; }
  .phead .pill { padding:4px 12px; }
  .crow { display:grid; grid-template-columns:minmax(0,1.6fr) minmax(0,1.2fr) 110px 100px 110px; gap:14px; align-items:center; padding:12px 18px; border-top:1px solid var(--line); }
  .crow.lab { padding-top:8px; padding-bottom:8px; font-size:11.5px; color:var(--muted); }
  .crow[data-open] { cursor:pointer; }
  .crow[data-open]:hover { background:var(--brand-soft); }
  .crow .what { min-width:0; overflow-wrap:anywhere; }
  .crow .what b { display:block; font-weight:600; }
  .crow .what .small { display:block; }
  .crow .r { text-align:right; white-space:nowrap; }
  .crow .st { text-align:right; }
  .crow .none { grid-column:1 / -1; color:var(--muted); font-size:12.5px; }
  .phead:focus-visible, .crow:focus-visible { outline:2px solid var(--brand); outline-offset:-2px; }
  .loose { color:var(--muted); font-weight:600; font-size:13px; margin:24px 0 10px; }
  .pcard:first-child > .crow:first-child, .loose + .pcard > .crow:first-child { border-top:0; }
  .nothing { padding:28px 14px; }
  .stars { color:#e0a100; letter-spacing:1px; white-space:nowrap; } .stars .off { color:var(--line); }
  @media (max-width:760px) { .phead { flex-wrap:wrap; gap:8px; } .crow { grid-template-columns:1fr 1fr; gap:8px; } .crow.lab { display:none; } .crow .r { text-align:left; } }
  #picker input[type=search] { background:#fff; }
  .hits { display:grid; gap:6px; margin-top:8px; }
  .hits button { text-align:left; font-weight:450; }
  .picked { border:1px solid var(--brand); border-radius:12px; padding:10px 14px 14px; margin-top:10px; }
  .picked fieldset { border:1px solid var(--line); border-radius:10px; margin:10px 0 0; padding:6px 10px 8px; }
  .picked legend { font-weight:650; font-size:12.5px; padding:0 5px; }
  .picked label.lifti { display:flex; gap:9px; align-items:baseline; padding:5px 0; font-size:13px; }
  .picked label.lifti input { width:auto; }
  .saved.bad { color:var(--red); }
  .formerr { background:var(--red-soft); color:var(--red); border-radius:10px; padding:10px 12px; margin-top:14px; }
  .counter { display:flex; gap:12px; align-items:center; padding:12px 0; border-bottom:1px solid var(--line); }
  .counter .who { flex:1; min-width:0; }
  .counter .num { font-size:22px; font-weight:700; font-variant-numeric:tabular-nums; }
  .track { height:7px; border-radius:20px; background:var(--grey-soft); overflow:hidden; margin-top:6px; }
  .track i { display:block; height:100%; background:var(--brand); border-radius:20px; }
  dl.kv { display:grid; grid-template-columns:160px 1fr; gap:6px 12px; }
  dl.kv dt { color:var(--muted); } dl.kv dd { margin:0; white-space:pre-wrap; word-break:break-word; }
  .orderlink { display:block; border:0; background:var(--brand-soft); color:var(--brand); border-radius:7px; padding:3px 9px; margin:2px 0; font-family:Consolas, monospace; font-size:12.5px; }
  .orderlink:hover { background:var(--brand); color:#fff; }
  .orders { display:grid; grid-template-columns:repeat(auto-fill, minmax(min(240px, 100%), 1fr)); gap:10px; margin-top:12px; }
  .ordercard { text-align:left; padding:13px 14px; border-radius:12px; font-weight:450; }
  .ordercard:hover { border-color:var(--brand); background:var(--brand-soft); }
  .ordercard b { display:block; font-size:15px; }
  .ordercard .go { display:block; color:var(--brand); font-weight:650; font-size:12px; margin-top:8px; }
  .tabs { display:flex; gap:4px; border-bottom:1px solid var(--line); margin-top:12px; overflow-x:auto; }
  .tabs button { border:0; background:none; border-radius:0; color:var(--muted); border-bottom:2px solid transparent; padding:10px 12px; white-space:nowrap; }
  .tabs button.on { color:var(--brand); border-bottom-color:var(--brand); }
  .pane { padding-top:14px; }
  .back { margin-top:10px; font-size:12.5px; }
  .exports { display:flex; gap:6px; align-items:center; flex-wrap:wrap; }
  .exports button { font-size:12px; padding:6px 10px; }
  .sched input[type=date] { min-width:145px; }
  .sched input:not([type=checkbox]) { padding:7px 8px; }
  .sched input[type=checkbox] { width:auto; }
  .sched td { padding:8px; vertical-align:middle; }
  .toast { position:fixed; left:50%; bottom:20px; transform:translateX(-50%); background:var(--ink); color:#fff; padding:11px 18px; border-radius:12px; max-width:90%; z-index:20; }
  .toast.err { background:var(--red); }
</style>
</head>
<body>
<div class="app" id="app" hidden>
  <aside class="side">
    <img src="${DASHBOARD_LOGO}" alt="GITECH">
    <div class="dept">CONTRACTS DEPARTMENT</div>
    <button type="button" class="nav on" data-nav="contracts">Contracts</button>
    <a class="nav" data-page="projects/">Projects</a>
    <a class="nav" data-page="tasks/">Tasks</a>
    <button type="button" class="nav" data-nav="reports">Maintenance reports</button>
    <button type="button" class="nav" data-nav="feedback">Client feedback</button>
    <button type="button" class="nav" data-nav="unmatched">Unmatched reports<span class="badge" id="navUnmatched"></span></button>
    <div id="allPages" hidden>
      <div class="menutitle">All pages</div>
      <a class="nav" data-page="">Main dashboard</a>
      <a class="nav" data-page="maintenance/">Maintenance team</a>
      <a class="nav" data-page="contracts/">Contracts</a>
      <a class="nav" data-page="technician/" target="_blank">Technician form</a>
    </div>
  </aside>
  <div>
    <header class="top">
      <div><h1 id="pageTitle"></h1><div class="sub" id="pageSub"></div></div>
      <div class="spacer"></div>
      <button type="button" id="refreshBtn">Refresh</button>
      <div class="menuwrap">
        <button type="button" class="bell" id="bellBtn" aria-label="Notifications" aria-expanded="false"><svg viewBox="0 0 24 24"><path d="M18 9a6 6 0 0 0-12 0c0 7-2.5 8-2.5 8h17S18 16 18 9M10 21a2.2 2.2 0 0 0 4 0"/></svg><span class="count" id="bellCount"></span></button>
        <div class="drop notes" id="bellMenu" hidden><div class="title">Notifications</div><div id="alerts"></div></div>
      </div>
      <div class="menuwrap">
        <button type="button" class="user" id="userBtn" aria-expanded="false"><span class="avatar" id="meAvatar"></span><span id="meLabel"></span><span aria-hidden="true">▾</span></button>
        <div class="drop account" id="userMenu" hidden>
          <div class="info"><b id="meName"></b><span class="small" id="meRole"></span></div>
          <button type="button" class="item" id="signOutBtn">Log out</button>
        </div>
      </div>
    </header>
    <main>
      <div id="view-contracts" data-viewable="list">
        <div class="qtabs" id="qtabs"></div>
        <div class="toolbar">
          <input id="search" type="search" placeholder="Search contract, client, phone, building, area, order number, brand…">
          <select id="stateFilter">
            <option value="">All contracts</option>
            <option value="needs">Needs a contract</option>
            <option value="draft">Draft</option>
            <option value="active">Active</option>
            <option value="renew_soon">Renew soon</option>
            <option value="completed">Completed</option>
            <option value="expired">Expired</option>
            <option value="renewed">Renewed</option>
          </select>
          <select id="typeFilter"><option value="">All types</option>${TYPE_OPTIONS}</select>
          <select id="cityFilter"><option value="">All cities</option>${CITY_OPTIONS}</select>
          <select id="visitsFilter">
            <option value="">Any visits left</option>
            <option value="0">No visits left</option>
            <option value="2">2 or fewer left</option>
            <option value="5">5 or fewer left</option>
          </select>
          <button type="button" id="clearBtn">Clear</button>
          <a class="btn" data-page="projects/#new">+ New project</a>
          <button type="button" class="primary" id="newBtn">+ New contract</button>
        </div>
        <div class="exports" style="margin-bottom:12px"><span class="small">Export this list:</span>
          <button type="button" data-export="contracts:pdf">PDF</button><button type="button" data-export="contracts:docx">Word</button><button type="button" data-export="contracts:xlsx">Excel</button>
        </div>
        <div style="margin-bottom:12px"><button type="button" id="detailsBtn"></button></div>
        <div id="contractRows"></div>
      </div>
      <div id="view-reports" data-viewable="list" hidden>
        <div class="box"><table>
          <thead><tr><th>Report</th><th>Visit date</th><th>Client</th><th>Building</th><th>Order no.</th><th>Technician</th><th>Contract</th><th>Visit</th></tr></thead>
          <tbody id="reportRows"></tbody>
        </table></div>
      </div>
      <div id="view-feedback" data-viewable="list" hidden>
        <div class="qtabs" id="fbTabs"></div>
        <div class="box"><table>
          <thead><tr><th>Rating</th><th>Client</th><th>Building</th><th>Comment</th><th>Type</th><th>Received</th><th>Technician</th><th>Report</th></tr></thead>
          <tbody id="feedbackRows"></tbody>
        </table></div>
      </div>
      <div id="view-unmatched" data-viewable="list" hidden>
        <div class="box"><table>
          <thead><tr><th>Report</th><th>Visit date</th><th>Client</th><th>Building</th><th>Order no.</th><th>Technician</th><th>Why it is not counted</th></tr></thead>
          <tbody id="unmatchedRows"></tbody>
        </table></div>
      </div>
    </main>
  </div>
</div>

<div class="bg" id="modalBg" hidden></div>
<section class="modal" id="modal" hidden>
  <div class="head"><h2 id="modalTitle"></h2><span id="modalPill"></span><div class="spacer"></div><button type="button" id="closeBtn">✕ Close</button></div>
  <div class="body">
    <form id="form" autocomplete="off" hidden novalidate>
      <div class="section">Fill from a project</div>
      <div id="picker">
        <label class="f" for="projectSearch">Search by project number, order number, client or building</label>
        <input id="projectSearch" type="search" placeholder="e.g. P-100 or 54317">
        <div id="projectResults"></div>
      </div>
      <input type="hidden" id="projectNumber" data-f="projectNumber">
      <div class="section">Client</div>
      <label class="f" for="clientName">Client name</label><input id="clientName" data-f="clientName">
      <div class="grid">
        <div><label class="f" for="clientPhone">Client phone</label><input id="clientPhone" data-f="clientPhone" type="tel" placeholder="+971…"></div>
        <div><label class="f" for="clientAddress">Client address</label><input id="clientAddress" data-f="clientAddress"></div>
      </div>
      <div class="section">Location</div>
      <label class="f" for="buildingName">Building</label><input id="buildingName" data-f="buildingName">
      <div class="grid">
        <div><label class="f" for="city">City</label><select id="city" data-f="city"><option value="">Choose city…</option>${CITY_OPTIONS}</select></div>
        <div><label class="f" for="area">Area</label><input id="area" data-f="area" list="areaList"><datalist id="areaList"></datalist></div>
      </div>
      <div class="section">Lifts and order numbers</div>
      <div id="lifts"></div>
      <datalist id="brandList"><option value="XIZI"><option value="Doppler"><option value="Nidec"><option value="Aura"></datalist>
      <div style="margin-top:10px"><button type="button" id="addLiftBtn">+ Add another order number</button></div>
      <p>Price of the whole contract: <strong id="formPrice"></strong></p>
      <div class="section">Contract terms</div>
      <label class="f" for="contractType">Contract type</label>
      <select id="contractType" data-f="contractType"><option value="">Choose…</option>${TYPE_OPTIONS}</select>
      <div class="grid">
        <div><label class="f" for="startDate">Start date</label><input id="startDate" data-f="startDate" type="date"></div>
        <div><label class="f" for="endDate">End date</label><input id="endDate" data-f="endDate" type="date"></div>
      </div>
      <label class="f" for="countMode">How are the visits counted?</label>
      <select id="countMode" data-f="countMode">
        <option value="per_lift">Each order number has its own number of visits</option>
        <option value="whole">One number of visits for the whole contract</option>
      </select>
      <div class="grid">
        <div><label class="f" for="totalVisits" id="totalLabel"></label><input id="totalVisits" data-f="totalVisits" type="number" min="1" step="1" placeholder="12"></div>
        <div><label class="f" for="notifyAt">Notify me when this many visits are left</label><input id="notifyAt" data-f="notifyAt" type="number" min="0" step="1"></div>
      </div>
      <label class="f" for="notes">Notes</label><textarea id="notes" data-f="notes"></textarea>
      <div class="formerr" id="formErr" hidden></div>
      <div class="btnrow">
        <button type="submit" class="primary" id="submitBtn"></button>
        <button type="button" class="danger" id="discardBtn">Discard draft</button>
        <span class="saved" id="saveState"></span>
      </div>
    </form>
    <div id="detail" hidden></div>
  </div>
</section>
<div class="toast" id="toast" hidden></div>

<script>
(function () {
  var base = location.pathname.replace(/\/?$/, "/");
  var $ = function (id) { return document.getElementById(id); };
  var root = (location.pathname.match(/^.*?\/v1(?=\/|$)/) || ["/gitech-office/v1"])[0] + "/";
  var KEY = "gitech.token";
  document.querySelectorAll("[data-page]").forEach(function (a) { a.href = root + a.getAttribute("data-page"); });
  var AREAS = ${AREAS_JSON};
  var data = { contracts: [], reports: [], alerts: [] };
  // Every project from the Projects page: those without a contract are listed too.
  var projects = [];
  var feedback = [], fbFilter = "";
  var FB = { complaint: ["Complaint", "p-red"], comment_to_review: ["Comment to review", "p-amber"], positive: ["Positive", "p-green"] };
  function renderFeedback() {
    var tabs = [["", "All"], ["complaint", "Complaints"], ["comment_to_review", "Comments"], ["positive", "Positive"]];
    $("fbTabs").innerHTML = tabs.map(function (t) {
      var n = feedback.filter(function (r) { return !t[0] || r.feedback.label === t[0]; }).length;
      return '<button type="button" data-fbtab="' + t[0] + '"' + (fbFilter === t[0] ? ' class="on"' : "") + ">" + t[1] + " " + n + "</button>";
    }).join("");
    var list = feedback.filter(function (r) { return !fbFilter || r.feedback.label === fbFilter; }).sort(function (a, b) { return (Date.parse(b.feedback.receivedAt) || 0) - (Date.parse(a.feedback.receivedAt) || 0); });
    $("feedbackRows").innerHTML = list.length ? list.map(function (r) {
      var f = r.feedback, stars = "", when = Date.parse(f.receivedAt);
      for (var i = 1; i <= 5; i++) stars += i <= f.rating ? "★" : '<span class="off">★</span>';
      var type = FB[f.label] || [f.label || "—", ""];
      return '<tr data-report="' + esc(r.reportId) + '"><td><span class="stars" aria-label="' + esc(f.rating) + ' of 5">' + stars + "</span></td><td>" + esc(r.clientName || "—") + "</td><td>" + esc(r.buildingName || "—") + "</td><td>" + esc(f.comment || "—") + "</td><td>" + pill(type[0], type[1]) + '</td><td class="nowrap">' + esc(isNaN(when) ? "—" : new Date(when).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })) + "</td><td>" + esc(r.technicianName || "—") + '</td><td class="mono nowrap">' + esc(r.reportId) + "</td></tr>";
    }).join("") : '<tr><td colspan="8" class="empty">' + (feedback.length ? "Nothing here." : "No client feedback yet.") + "</td></tr>";
  }
  function numberOf(id) { var c = data.contracts.find(function (x) { return x.contractId === id; }); return c ? c.number + (c.covers ? " · " + c.covers : "") : id; }
  // The open form: id is null until the first autosave has created the draft.
  var editing = null;

  function esc(v) { return String(v === null || v === undefined ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"); }
  function pill(text, cls) { return '<span class="pill ' + (cls || "") + '">' + esc(text) + "</span>"; }
  var STATES = { draft: ["Draft", ""], active: ["Active", "p-green"], renew_soon: ["Renew soon", "p-amber"], completed: ["Completed", "p-red"], expired: ["Expired", "p-red"], renewed: ["Renewed", "p-brand"] };
  function statePill(s) { return pill(STATES[s][0], STATES[s][1]); }
  var toastTimer;
  function toast(msg, isErr) { var t = $("toast"); t.textContent = msg; t.className = "toast" + (isErr ? " err" : ""); t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.hidden = true; }, isErr ? 6000 : 2600); }
  function token() { return localStorage.getItem(KEY) || ""; }
  // The sign-in page is shared; it sends a signed-in user of another department back to their own page.
  function showLogin() { location.replace(root + "login"); }
  async function api(path, body) {
    var opts = { headers: { authorization: "Bearer " + token() } };
    if (body !== undefined) { opts.method = "POST"; opts.headers["content-type"] = "application/json"; opts.body = JSON.stringify(body); }
    var res = await fetch(base + "api/" + path, opts);
    if (res.status === 401) { showLogin(); throw new Error("Please sign in again."); }
    var r = await res.json().catch(function () { return { ok: false, error: "Server error (" + res.status + ")" }; });
    if (!r.ok) throw new Error(typeof r.error === "string" ? r.error : "Not saved (" + res.status + ")");
    return r;
  }

  var PAGES = {
    contracts: ["Maintenance contracts", "Client contracts and how many visits are done"],
    reports: ["Maintenance reports", "Every report sent by the technicians, with its visit number"],
    feedback: ["Client feedback", "Ratings and comments from clients after a maintenance visit"],
    unmatched: ["Unmatched reports", "Maintenance reports that could not be counted on a contract"]
  };
  function go(page) {
    Object.keys(PAGES).forEach(function (p) { $("view-" + p).hidden = p !== page; });
    document.querySelectorAll(".nav[data-nav]").forEach(function (x) { x.classList.toggle("on", x.getAttribute("data-nav") === page); });
    $("pageTitle").textContent = PAGES[page][0]; $("pageSub").textContent = PAGES[page][1];
  }

  function visitText(r) {
    if (r.visitNo !== null) return pill("Visit " + r.visitNo + " / " + (r.totalVisits || "—"), "p-green");
    if (r.duplicate) return pill("Duplicate — not counted", "p-amber");
    if (r.purpose !== "maintenance") return pill((r.purpose || "no purpose") + " — not counted", "");
    return pill("Unmatched", "p-amber");
  }
  var visibleIds = [];
  function money(v) { return v ? Number(v).toLocaleString("en-US") + " AED" : "—"; }
  function priceOf(c) {
    var priced = c.lifts.filter(function (l) { return l.price; });
    return priced.length ? money(priced.reduce(function (n, l) { return n + Number(l.price); }, 0)) : "—";
  }
  function orderBtn(c, l) {
    return '<button type="button" class="orderlink" title="Open this order number" data-order="' + esc(l.orderNumber) + '" data-contract="' + esc(c.contractId) + '">' + esc(l.orderNumber) + "</button>";
  }
  function render() {
    $("alerts").innerHTML = data.alerts.length ? data.alerts.map(function (a) {
      return '<button type="button" class="item" data-open="' + esc(a.contractId) + '">' + esc(a.message) + "</button>";
    }).join("") : '<div class="empty">No notifications</div>';
    $("bellCount").textContent = data.alerts.length || "";
    var q = $("search").value.trim().toLowerCase(), st = $("stateFilter").value;
    var type = $("typeFilter").value, city = $("cityFilter").value, maxLeft = $("visitsFilter").value;
    var list = data.contracts.filter(function (c) {
      if (st && c.state !== st) return false;
      if (type && c.contractType !== type) return false;
      if (city && c.city !== city) return false;
      if (maxLeft !== "" && (c.state === "draft" || c.left > Number(maxLeft))) return false;
      if (!q) return true;
      var text = [c.number, c.covers, c.contractId, c.projectNumber || "", c.clientName, c.clientPhone, c.clientAddress, c.buildingName, c.city, c.area, c.contractType, c.notes];
      c.lifts.forEach(function (l) { text.push(l.orderNumber, l.description, l.brand); });
      text = text.join(" ").toLowerCase();
      return q.split(/\s+/).every(function (word) { return text.indexOf(word) >= 0; });
    });
    visibleIds = list.map(function (c) { return c.contractId; });
    function day(v) {
      var t = Date.parse((v || "") + "T00:00:00Z");
      return isNaN(t) ? "—" : new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
    }
    /** What the contract is for: a title and, under it, the lifts. */
    function whatOf(c, p) {
      var rows = c.lifts.filter(function (l) { return l.orderNumber; });
      if (c.covers === "All orders") return ["All order numbers", rows.map(function (l) { return l.orderNumber; }).join(", ")];
      if (!rows.length) return ["Lifts not chosen yet", ""];
      var lifts = rows.map(function (l) {
        if (!l.equipment) return "";
        var o = p.orders.find(function (x) { return norm(x.orderNumber) === norm(l.orderNumber); });
        var chosen = l.equipment.split(/[,;]/).map(norm);
        var all = o && o.lifts.length > 1 && o.lifts.every(function (x) { return chosen.indexOf(norm(x.liftNo)) >= 0; });
        return (all ? "All lifts: " : "Lift ") + l.equipment;
      }).filter(Boolean);
      return [(rows.length === 1 ? "Order " : "Orders ") + rows.map(function (l) { return l.orderNumber; }).join(", "), lifts.join("; ")];
    }
    function contractRow(c, what) {
      var draft = c.state === "draft";
      var visits = c.total ? c.done + " of " + c.total + ' done<div class="track"><i style="width:' + Math.min(100, Math.round(c.done * 100 / c.total)) + '%"></i></div>' : '<span class="small">Not started</span>';
      return '<div class="crow" role="button" tabindex="0" data-open="' + esc(c.contractId) + '"><div class="what"><b>' + esc(what[0]) + "</b>" + (what[1] ? '<span class="small">' + esc(what[1]) + "</span>" : "") + "</div><div>" + visits +
        '</div><span class="r">' + esc(priceOf(c)) + '</span><span class="r">' + esc(draft ? "—" : day(c.endDate)) + '</span><span class="st">' + statePill(c.state) + "</span></div>";
    }
    var labels = '<div class="crow lab"><span>Contract for</span><span>Visits</span><span class="r">Price</span><span class="r">Ends</span><span class="st">Status</span></div>';
    function projectCard(p, own) {
      var open = isOpen(p.projectId);
      var c = coverOf(p);
      var running = data.contracts.filter(function (x) { return norm(x.projectNumber) === norm(p.projectNumber) && ["draft", "expired", "renewed"].indexOf(x.state) < 0; });
      var total = priceOf({ lifts: running.reduce(function (all, x) { return all.concat(x.lifts); }, []) });
      var facts = [p.buildingName, p.orders.length + (p.orders.length === 1 ? " order number" : " order numbers"), total === "—" ? "" : total].filter(Boolean).join(" · ");
      var badge = c.covered === 0 ? pill(c.lifts + (c.lifts === 1 ? " lift" : " lifts") + " · no contract yet", "p-amber") : pill((c.covered === c.lifts ? "✓ " : "") + c.covered + " of " + c.lifts + (c.lifts === 1 ? " lift" : " lifts"), c.covered === c.lifts ? "p-green" : "p-amber");
      var fm = freeOf(p);
      if (fm) badge = pill("Free maintenance · " + fm.label, "p-brand") + " " + badge;
      var head = '<div class="phead" role="button" tabindex="0" aria-expanded="' + open + '" title="' + (open ? "Hide the details" : "Show the details") + '" data-fold="' + esc(p.projectId) + '"><span class="no">' + esc(p.projectNumber) + "</span>";
      if (!open) return '<div class="pcard">' + head + '<span class="who"><b>' + esc(p.clientName) + "</b></span>" + badge + '<span class="go" aria-hidden="true">›</span></div></div>';
      return '<div class="pcard">' + head + '<span class="who"><b>' + esc(p.clientName) + '</b><span class="small">' + esc(facts) + "</span></span>" + badge + '<button type="button" class="openp" data-project="' + esc(p.projectId) + '">Open project</button><span class="go" aria-hidden="true">›</span></div>' +
        (own.length ? labels + own.map(function (x) { return contractRow(x, whatOf(x, p)); }).join("") : '<div class="crow"><span class="none">No contract to show here. Press Open project to see its lifts or make a contract.</span></div>') + "</div>";
    }
    function projectOf(c) { return projects.find(function (p) { return norm(c.projectNumber) === norm(p.projectNumber); }); }
    // One card per project, with its contracts inside. Contracts without a project come last.
    var narrowed = st || type || maxLeft !== "";
    var html = "";
    projects.forEach(function (p) {
      var all = data.contracts.filter(function (c) { return projectOf(c) === p; });
      var own = list.filter(function (c) { return projectOf(c) === p; });
      var text = [p.projectNumber, p.clientName, p.clientPhone, p.buildingName, p.city, p.area].concat(p.orders.map(function (o) { return o.orderNumber; })).join(" ").toLowerCase();
      var found = (!city || p.city === city) && q.split(/\s+/).every(function (word) { return text.indexOf(word) >= 0; });
      var show;
      if (st === "needs") { show = found && needsContract(p) && !type && maxLeft === ""; own = all; }
      else show = own.length > 0 || (found && !narrowed && !all.length);
      if (!show) return;
      html += projectCard(p, own);
    });
    var loose = list.filter(function (c) { return !projectOf(c); });
    if (loose.length) html += '<div class="loose">Not linked to a project</div><div class="pcard">' + loose.map(function (c) {
      var orders = c.lifts.map(function (l) { return l.orderNumber; }).filter(Boolean);
      return contractRow(c, [c.clientName || "No client yet", [c.number, c.buildingName, orders.length ? (orders.length === 1 ? "Order " : "Orders ") + orders.join(", ") : ""].filter(Boolean).join(" · ")]);
    }).join("") + "</div>";
    $("detailsBtn").textContent = allOpen ? "Hide all details" : "Show all details";
    $("detailsBtn").hidden = !projects.length;
    $("contractRows").innerHTML = html || '<div class="pcard"><div class="empty nothing">' + (data.contracts.length || projects.length ? "Nothing matches." : "No projects or contracts yet. Press New project to add the first one.") + "</div></div>";
    function countState(s) { return data.contracts.filter(function (c) { return c.state === s; }).length; }
    var entries = projects.length + data.contracts.filter(function (c) { return !projectOf(c); }).length;
    $("qtabs").innerHTML = [["", "All", entries], ["needs", "Needs a contract", projects.filter(needsContract).length], ["renew_soon", "Renew soon", countState("renew_soon")], ["draft", "Drafts", countState("draft")]].map(function (t) {
      return '<button type="button" data-qtab="' + t[0] + '" aria-pressed="' + (st === t[0]) + '"' + (st === t[0] ? ' class="on"' : "") + ">" + t[1] + " " + t[2] + "</button>";
    }).join("");

    function cells(r) {
      return '<td class="mono nowrap">' + esc(r.reportId) + '</td><td class="nowrap">' + esc(r.visitDate) + "</td><td>" + esc(r.clientName) + "</td><td>" + esc(r.buildingName) + '</td><td class="mono">' + esc(r.orderNumber || "—") + "</td><td>" + esc(r.technicianName) + "</td>";
    }
    $("reportRows").innerHTML = data.reports.length ? data.reports.map(function (r) {
      return '<tr data-report="' + esc(r.reportId) + '">' + cells(r) + '<td class="mono nowrap">' + esc(r.contractId ? numberOf(r.contractId) : "—") + "</td><td>" + visitText(r) + "</td></tr>";
    }).join("") : '<tr><td colspan="8" class="empty">No reports yet.</td></tr>';
    var un = data.reports.filter(function (r) { return r.unmatchedReason; });
    $("navUnmatched").textContent = un.length || "";
    $("unmatchedRows").innerHTML = un.length ? un.map(function (r) {
      return '<tr data-report="' + esc(r.reportId) + '">' + cells(r) + "<td>" + esc(r.unmatchedReason) + "</td></tr>";
    }).join("") : '<tr><td colspan="7" class="empty">Every maintenance report is on a contract.</td></tr>';
  }
  async function refresh() {
    var all = await Promise.all([api("overview"), api("projects"), api("feedback")]);
    var r = all[0];
    data = r; projects = all[1].projects; feedback = all[2].feedback || [];
    renderFeedback();
    $("meLabel").textContent = $("meName").textContent = r.me.name;
    $("meAvatar").textContent = r.me.name.trim().charAt(0).toUpperCase();
    $("meRole").textContent = { contracts: "Contracts department", admin: "Admin", manager: "Manager" }[r.me.role] || "";
    $("allPages").hidden = !(r.me.role === "admin" || r.me.role === "manager");
    $("app").hidden = false;
    render();
  }

  // ---------------- contract form, autosaved ----------------
  var FIELDS = Array.prototype.slice.call(document.querySelectorAll("#form [data-f]"));
  var LIFT_FIELDS = [
    ["orderNumber", "Order number", 'placeholder="e.g. 54317"'],
    ["units", "Number of units", 'type="number" min="1" step="1" placeholder="e.g. 2"'],
    ["description", "Lift name / description (optional)", 'placeholder="e.g. Passenger lifts"'],
    ["brand", "Lift brand", 'list="brandList" placeholder="e.g. XIZI"'],
    ["capacity", "Lift capacity (kg)", 'inputmode="decimal" placeholder="e.g. 630"'],
    ["stops", "Number of stops", 'inputmode="numeric" placeholder="e.g. 12"'],
    ["speed", "Lift speed (m/s)", 'inputmode="decimal" placeholder="e.g. 1.6"'],
    ["price", "Price of this order (AED)", 'type="number" min="0" step="any" placeholder="e.g. 12000"'],
    ["equipment", "Equipment / unit numbers (optional)", 'placeholder="e.g. L-1001, L-1002"']
  ];
  function liftRow(l) {
    var d = document.createElement("div");
    d.className = "lift";
    d.innerHTML = '<div class="fields">' + LIFT_FIELDS.map(function (f) {
      return '<label class="f">' + f[1] + "<input " + f[2] + ' data-lift="' + f[0] + '"></label>';
    }).join("") + '</div><button type="button" class="danger" data-remove>Remove this order number</button>';
    LIFT_FIELDS.forEach(function (f) { d.querySelector('[data-lift=' + f[0] + ']').value = l[f[0]] || ""; });
    $("lifts").appendChild(d);
  }
  function formData() {
    var out = {};
    FIELDS.forEach(function (el) {
      var k = el.getAttribute("data-f");
      out[k] = el.type === "number" ? (el.value === "" ? null : Math.max(0, Math.floor(Number(el.value)))) : el.value.trim();
    });
    out.lifts = Array.prototype.map.call($("lifts").children, function (row) {
      var l = {};
      LIFT_FIELDS.forEach(function (f) { l[f[0]] = row.querySelector('[data-lift=' + f[0] + ']').value.trim(); });
      return l;
    }).filter(function (l) { return LIFT_FIELDS.some(function (f) { return l[f[0]]; }); });
    return out;
  }
  function modeChanged() {
    $("formPrice").textContent = priceOf({ lifts: formData().lifts });
    $("totalLabel").textContent = $("countMode").value === "whole" ? "Total visits for the whole contract" : "Total visits for each order number";
    $("areaList").innerHTML = (AREAS[$("city").value] || []).map(function (a) { return '<option value="' + esc(a) + '">'; }).join("");
  }
  function openModal() { $("modal").hidden = false; $("modalBg").hidden = false; }
  function openForm(c) {
    if (view && view.dirty && !confirm("Leave without saving the schedule?")) return;
    view = null;
    editing = { id: c ? c.contractId : null, draft: !c || c.status === "draft", dirty: false, timer: null, chain: Promise.resolve() };
    var v = c || { countMode: "per_lift", notifyAt: 2 };
    FIELDS.forEach(function (el) { var x = v[el.getAttribute("data-f")]; el.value = x === null || x === undefined ? "" : x; });
    $("lifts").innerHTML = "";
    (v.lifts && v.lifts.length ? v.lifts : [{}]).forEach(liftRow);
    modeChanged();
    resetPicker();
    $("modalTitle").textContent = c ? c.number || c.contractId : "New contract";
    $("modalPill").innerHTML = editing.draft ? pill("Draft", "") : "";
    $("submitBtn").textContent = editing.draft ? "Save and activate contract" : "Save changes";
    $("discardBtn").hidden = !c || !editing.draft;
    $("saveState").textContent = editing.draft ? "Saved automatically as a draft while you type." : "";
    $("saveState").className = "saved";
    $("formErr").hidden = true;
    $("form").hidden = false; $("detail").hidden = true;
    openModal();
  }
  function autosave() {
    var e = editing;
    if (!e || !e.draft) return e ? e.chain : Promise.resolve();
    clearTimeout(e.timer);
    // Saves run one after another, so the draft is created once and the newest text wins.
    e.chain = e.chain.then(async function () {
      if (!e.dirty || editing !== e) return;
      e.dirty = false;
      var body = { data: formData() };
      try {
        var r = await api(e.id ? "contracts/" + encodeURIComponent(e.id) : "contracts", body);
        e.id = r.contract.contractId;
        $("modalTitle").textContent = body.data.projectNumber || "New contract";
        $("discardBtn").hidden = false;
        $("saveState").textContent = "Draft saved ✓"; $("saveState").className = "saved";
      } catch (err) {
        e.dirty = true;
        $("saveState").textContent = "Not saved: " + err.message; $("saveState").className = "saved bad";
      }
    });
    return e.chain;
  }
  function changed() {
    var e = editing; if (!e) return;
    e.dirty = true;
    modeChanged();
    if (!e.draft) return;
    $("saveState").textContent = "Saving…"; $("saveState").className = "saved";
    clearTimeout(e.timer);
    e.timer = setTimeout(autosave, 600);
  }
  function closeModalNow() {
    if (editing) clearTimeout(editing.timer);
    editing = null; view = null;
    $("modal").hidden = true; $("modalBg").hidden = true;
  }
  async function closeModal() {
    if (view && view.dirty && !confirm("Close without saving the schedule?")) return;
    var e = editing;
    if (e && e.dirty) {
      if (e.draft) {
        await autosave();
        if (e.dirty && !confirm("The last changes could not be saved. Close anyway?")) return;
      } else if (!confirm("Close without saving your changes to this contract?")) return;
    }
    closeModalNow();
    refresh().catch(function (err) { toast(err.message, true); });
  }
  // ---- fill the contract from a project: pick the project, then the lifts ----
  var picked = null;
  function resetPicker() {
    picked = null;
    $("projectSearch").value = "";
    showHits();
    api("projects").then(function (r) { projects = r.projects; if (!picked) showHits(); }).catch(function (err) { toast(err.message, true); });
  }
  function showHits() {
    var box = $("projectResults");
    if (picked) {
      box.innerHTML = '<div class="picked"><b>Project ' + esc(picked.projectNumber) + "</b> — " + esc([picked.clientName, picked.buildingName].filter(Boolean).join(" · ")) +
        '<div class="small">Tick the lifts this contract is for.</div>' + picked.orders.map(function (o, oi) {
          return "<fieldset><legend>Order " + esc(o.orderNumber) + "</legend>" +
            (o.lifts.length > 1 ? '<label class="lifti"><input type="checkbox" data-pick-all="' + oi + '"> <b>All lifts of this order</b></label>' : "") +
            o.lifts.map(function (l, li) {
              var specs = [l.description, l.brand, l.capacity ? l.capacity + " kg" : "", l.stops ? l.stops + " stops" : "", l.speed ? l.speed + " m/s" : ""].filter(Boolean).join(" · ");
              return '<label class="lifti"><input type="checkbox" data-pick="' + oi + ":" + li + '"> <span><b>Lift ' + esc(l.liftNo) + "</b> " + esc(specs) + "</span></label>";
            }).join("") + "</fieldset>";
        }).join("") +
        '<div class="btnrow"><button type="button" class="primary" data-pick-fill>Fill the contract with the ticked lifts</button><button type="button" data-pick-cancel>Choose another project</button></div></div>';
      return;
    }
    var q = $("projectSearch").value.trim().toLowerCase(), linked = $("projectNumber").value;
    if (!q) { box.innerHTML = linked ? '<p class="small">Filled from project <b>' + esc(linked) + "</b>.</p>" : ""; return; }
    var hits = projects.filter(function (p) {
      var text = [p.projectNumber, p.clientName, p.buildingName].concat(p.orders.map(function (o) { return o.orderNumber; })).join(" ").toLowerCase();
      return q.split(/\s+/).every(function (w) { return text.indexOf(w) >= 0; });
    }).slice(0, 8);
    box.innerHTML = hits.length ? '<div class="hits">' + hits.map(function (p) {
      return '<button type="button" data-pick-project="' + esc(p.projectId) + '"><b>' + esc(p.projectNumber) + "</b> — " + esc([p.clientName, p.buildingName].filter(Boolean).join(" · ")) +
        '<br><span class="small">Orders: ' + esc(p.orders.map(function (o) { return o.orderNumber + " (" + o.lifts.length + (o.lifts.length === 1 ? " lift)" : " lifts)"); }).join(", ")) + "</span></button>";
    }).join("") + "</div>" : '<p class="small">No project matches.</p>';
  }
  function joined(lifts, key) {
    var values = lifts.map(function (l) { return (l[key] || "").trim(); }).filter(Boolean);
    var unique = values.filter(function (v, i) { return values.indexOf(v) === i; });
    return unique.join(" / ");
  }
  function fillFromProject() {
    var p = picked, chosen = {};
    $("projectResults").querySelectorAll("[data-pick]:checked").forEach(function (el) {
      var at = el.getAttribute("data-pick").split(":");
      var o = p.orders[at[0]];
      (chosen[o.orderNumber] = chosen[o.orderNumber] || []).push(o.lifts[at[1]]);
    });
    if (!Object.keys(chosen).length) { toast("Tick at least one lift.", true); return; }
    var linked = $("projectNumber").value, rows = formData().lifts;
    if (linked && linked !== p.projectNumber) {
      if (!confirm("This contract was filled from project " + linked + ". Replace its lifts with lifts from project " + p.projectNumber + "?")) return;
      rows = [];
    }
    Object.keys(chosen).forEach(function (order) {
      var lifts = chosen[order];
      var row = rows.find(function (r) { return norm(r.orderNumber) === norm(order); });
      if (!row) { row = { price: "" }; rows.push(row); }
      row.orderNumber = order;
      row.units = String(lifts.length);
      row.equipment = lifts.map(function (l) { return l.liftNo; }).join(", ");
      ["description", "brand", "capacity", "stops", "speed"].forEach(function (k) { row[k] = joined(lifts, k); });
    });
    $("lifts").innerHTML = "";
    rows.forEach(liftRow);
    ["clientName", "clientPhone", "clientAddress", "buildingName", "city", "area"].forEach(function (k) { if (p[k]) $(k).value = p[k]; });
    $("projectNumber").value = p.projectNumber;
    var fm = freeOf(p);
    if (fm && !$("contractType").value) {
      $("contractType").value = "free";
      if (!$("startDate").value && fm.start) { $("startDate").value = fm.start; $("endDate").value = fm.end; }
    }
    picked = null;
    $("projectSearch").value = "";
    showHits();
    changed();
    toast("Contract filled from project " + p.projectNumber);
  }
  $("picker").addEventListener("click", function (ev) {
    var t = ev.target, el;
    if ((el = t.closest("[data-pick-project]"))) {
      picked = projects.find(function (p) { return p.projectId === el.getAttribute("data-pick-project"); }) || null;
      showHits();
    } else if (t.closest("[data-pick-cancel]")) { picked = null; showHits(); }
    else if (t.closest("[data-pick-fill]")) fillFromProject();
  });
  $("picker").addEventListener("change", function (ev) {
    var all = ev.target.getAttribute("data-pick-all");
    if (all !== null) $("picker").querySelectorAll('[data-pick^="' + all + ':"]').forEach(function (x) { x.checked = ev.target.checked; });
  });
  $("projectSearch").addEventListener("input", function () { picked = null; showHits(); });
  $("projectSearch").addEventListener("keydown", function (ev) { if (ev.key === "Enter") ev.preventDefault(); });
  // Searching and ticking lifts is not an edit of the contract.
  function edited(ev) { if (!ev.target.closest("#picker")) changed(); }
  $("form").addEventListener("input", edited);
  $("form").addEventListener("change", edited);
  $("form").addEventListener("submit", async function (ev) {
    ev.preventDefault();
    var e = editing; if (!e) return;
    $("submitBtn").disabled = true; $("formErr").hidden = true;
    try {
      if (e.draft) {
        if (!e.id) e.dirty = true;
        await autosave();
        if (!e.id) throw new Error("The contract could not be saved. Check the connection and try again.");
      }
      await api("contracts/" + encodeURIComponent(e.id), { data: formData(), activate: e.draft });
      e.dirty = false;
      toast(e.draft ? "Contract activated" : "Contract saved");
      closeModalNow();
      await refresh();
    } catch (err) {
      $("formErr").textContent = err.message; $("formErr").hidden = false;
    } finally { $("submitBtn").disabled = false; }
  });
  $("discardBtn").onclick = async function () {
    var e = editing; if (!e || !confirm("Discard this draft contract?")) return;
    try {
      clearTimeout(e.timer); e.dirty = false;
      await e.chain;
      if (e.id) await api("contracts/" + encodeURIComponent(e.id) + "/discard", {});
      closeModalNow(); toast("Draft discarded"); await refresh();
    } catch (err) { toast(err.message, true); }
  };

  // ---------------- contract, order number and report views ----------------
  // view: what the modal shows when it is not the form.
  var view = null;
  function norm(v) { return String(v || "").trim().toUpperCase().replace(/\s+/g, ""); }
  function kv(rows) {
    return '<dl class="kv">' + rows.filter(function (x) { return x[1]; }).map(function (x) { return "<dt>" + esc(x[0]) + "</dt><dd>" + esc(x[1]) + "</dd>"; }).join("") + "</dl>";
  }
  function exportButtons(what) {
    return '<span class="exports"><span class="small">Download:</span><button type="button" data-export="' + what + ':pdf">PDF</button><button type="button" data-export="' + what + ':docx">Word</button><button type="button" data-export="' + what + ':xlsx">Excel</button></span>';
  }
  function contractKv(c) {
    return kv([
      ["Project", c.projectNumber], ["Contract for", c.covers], ["Client", c.clientName], ["Phone", c.clientPhone], ["Address", c.clientAddress], ["Building", c.buildingName],
      ["City / area", [c.city, c.area].filter(Boolean).join(" · ")], ["Contract type", c.contractType],
      ["Price of the contract", priceOf(c)], ["Start date", c.startDate], ["End date", c.endDate], ["Notify at", c.notifyAt + " visits left"],
      ["Renewal of", c.renewedFrom && numberOf(c.renewedFrom)], ["Renewed by", c.renewalId && numberOf(c.renewalId)], ["Notes", c.notes]]);
  }
  function contractButtons(c) {
    return '<div class="btnrow"><a class="btn" target="_blank" rel="noopener" href="' + esc(base + "document#" + encodeURIComponent(c.contractId)) + '">Generate contract</a><button type="button" data-edit="' + esc(c.contractId) + '">Edit contract</button>' +
      '<button type="button" class="primary" data-renew="' + esc(c.contractId) + '">' + (c.renewalId ? "Open the renewal" : "Renew contract") + "</button></div>";
  }
  function display(title, pillHtml, html) {
    editing = null;
    $("modalTitle").textContent = title;
    $("modalPill").innerHTML = pillHtml;
    $("detail").innerHTML = html;
    $("detail").hidden = false; $("form").hidden = true;
    openModal();
  }
  function showContract(c) {
    view = { kind: "contract", id: c.contractId };
    var h = '<div class="section">Order numbers — open one to see everything about it</div><div class="orders">' + c.liftCounters.map(function (l, i) {
      var lift = c.lifts[i];
      var visits = c.countMode === "whole" ? l.done + " visits done" : l.done + " / " + l.total + " visits · " + l.left + " left";
      return '<button type="button" class="ordercard" data-order="' + esc(l.orderNumber) + '" data-contract="' + esc(c.contractId) + '"><b>Order ' + esc(l.orderNumber) + "</b>" +
        '<span class="small">' + esc([lift.description, lift.brand, lift.units ? lift.units + " unit(s)" : ""].filter(Boolean).join(" · ")) + "<br>" + esc(visits) + "<br>" + esc(money(lift.price)) + '</span><span class="go">Open →</span></button>';
    }).join("") + "</div>";
    if (c.countMode === "whole") h += '<p class="small">Visits are counted for the whole contract: ' + c.done + " / " + c.total + " done, " + c.left + " left.</p>";
    h += '<div class="section">Contract details</div>' + contractKv(c) + contractButtons(c);
    display(c.number + (c.covers ? " · " + c.covers : ""), statePill(c.state), h);
  }

  // ---- a project: its order numbers, their lifts, and who has a contract ----
  /** The contract (running or draft) that has this lift, or null. An ended contract leaves the lift free. */
  function holderOf(p, o, l) {
    return data.contracts.find(function (c) {
      if (c.state === "draft" || c.state === "expired" || c.state === "renewed" || norm(c.projectNumber) !== norm(p.projectNumber)) return false;
      return c.lifts.some(function (row) {
        return norm(row.orderNumber) === norm(o.orderNumber) && (row.equipment || "").split(/[,;]/).map(norm).indexOf(norm(l.liftNo)) >= 0;
      });
    }) || null;
  }
  // Projects start folded to one line. allOpen is the "Show all details" choice;
  // flipped holds the projects the person has set the other way by hand.
  var allOpen = false, flipped = {};
  try { allOpen = localStorage.getItem("gitech.contracts.details") === "all"; } catch (e) {}
  function isOpen(id) { return allOpen !== Boolean(flipped[id]); }
  function coverOf(p) {
    var lifts = 0, covered = 0;
    p.orders.forEach(function (o) { o.lifts.forEach(function (l) { lifts++; if (holderOf(p, o, l)) covered++; }); });
    return { lifts: lifts, covered: covered };
  }
  /** The free maintenance the project already comes with, or null. The end is one day before the anniversary. */
  function freeOf(p) {
    var years = Number(p.freeMaintenanceYears) || 0;
    if (!years) return null;
    var end = "";
    if (p.freeMaintenanceStart && !isNaN(Date.parse(p.freeMaintenanceStart + "T00:00:00Z"))) {
      var d = new Date(Date.parse(p.freeMaintenanceStart + "T00:00:00Z"));
      d.setUTCFullYear(d.getUTCFullYear() + years); d.setUTCDate(d.getUTCDate() - 1);
      end = d.toISOString().slice(0, 10);
    }
    return { years: years, start: p.freeMaintenanceStart || "", end: end, label: years + (years === 1 ? " year" : " years") };
  }
  function needsContract(p) { var c = coverOf(p); return c.covered < c.lifts; }
  function showProject(p) {
    view = { kind: "project", id: p.projectId };
    var lifts = 0, free = 0;
    var body = p.orders.map(function (o, oi) {
      var freeHere = 0;
      var rows = o.lifts.map(function (l, li) {
        var c = holderOf(p, o, l);
        lifts++;
        if (!c) { free++; freeHere++; }
        var specs = [l.description, l.brand, l.capacity ? l.capacity + " kg" : "", l.stops ? l.stops + " stops" : "", l.speed ? l.speed + " m/s" : ""].filter(Boolean).join(" · ");
        return '<div class="counter"><div class="who"><b>Lift ' + esc(l.liftNo) + '</b><div class="small">' + esc(specs) + "</div></div>" +
          (c ? pill("Has a contract", "p-green") + '<button type="button" data-open="' + esc(c.contractId) + '">Open contract</button>'
             : pill("No contract", "") + '<button type="button" data-make="' + oi + ":" + li + '">Contract for this lift</button>') + "</div>";
      }).join("");
      return '<div class="section">Order ' + esc(o.orderNumber) + "</div>" + rows +
        (freeHere > 1 ? '<div class="btnrow" style="margin-top:12px"><button type="button" data-make="' + oi + '">One contract for this order number (' + (freeHere === o.lifts.length ? "all " : "the other ") + freeHere + " lifts)</button></div>" : "");
    }).join("");
    var fm = freeOf(p);
    var top = kv([["Client", p.clientName], ["Building", p.buildingName], ["City / area", [p.city, p.area].filter(Boolean).join(" · ")], ["Contractor", p.contractor], ["Consultant", p.consultant],
      ["Free maintenance", fm ? fm.label + (fm.start ? " · " + fm.start + " to " + fm.end : " · start date not entered yet") : ""]]) +
      (fm ? '<p class="small">This project already comes with free maintenance. Make the contract below (type Free) and plan the visits in it, then follow them up.</p>' : "") +
      (free > 1 && p.orders.length > 1 ? '<div class="btnrow" style="margin-top:4px"><button type="button" class="primary" data-make="all">' + (free === lifts ? "One contract for all order numbers" : "One contract for all lifts without a contract") + " (" + free + " lifts)</button></div>" : "");
    display("Project " + p.projectNumber, "", top + body);
  }
  /** Start a new contract for "all", one order ("1") or one lift ("1:0"), leaving out lifts that already have one. */
  function makeContract(p, what) {
    var keys = [];
    p.orders.forEach(function (o, oi) {
      o.lifts.forEach(function (l, li) {
        if ((what === "all" || what === String(oi) || what === oi + ":" + li) && !holderOf(p, o, l)) keys.push(oi + ":" + li);
      });
    });
    openForm(null);
    picked = p;
    showHits();
    keys.forEach(function (k) { $("projectResults").querySelector('[data-pick="' + k + '"]').checked = true; });
    fillFromProject();
  }

  function orderReports(c, order) {
    return data.reports.filter(function (r) { return norm(r.orderNumber) === norm(order) && (r.contractId === c.contractId || r.contractId === null); });
  }
  function showOrder(c, order, tab) {
    var lift = c.lifts.find(function (l) { return norm(l.orderNumber) === norm(order); });
    if (!lift) return showContract(c);
    if (!view || view.kind !== "order" || view.id !== c.contractId || view.order !== lift.orderNumber) {
      view = { kind: "order", id: c.contractId, order: lift.orderNumber, tab: "details", dirty: false,
        visits: ((c.schedules || {})[norm(order)] || []).map(function (v) { return { date: v.date, notes: v.notes, cancelled: v.cancelled }; }) };
    }
    if (tab) view.tab = tab;
    var reports = orderReports(c, lift.orderNumber);
    var tabs = [["details", "Equipment"], ["contract", "Contract"], ["schedule", "Scheduled visits (" + view.visits.length + ")"], ["reports", "Service reports (" + reports.length + ")"]];
    var h = '<button type="button" class="back" data-back-contract="' + esc(c.contractId) + '">← All order numbers of this contract</button>' +
      '<div class="tabs">' + tabs.map(function (t) { return '<button type="button" data-tab="' + t[0] + '"' + (t[0] === view.tab ? ' class="on"' : "") + ">" + esc(t[1]) + "</button>"; }).join("") + '</div><div class="pane">';
    if (view.tab === "details") {
      h += kv([["Order number", lift.orderNumber], ["Description", lift.description], ["Number of units", lift.units], ["Equipment / unit numbers", lift.equipment],
        ["Lift brand", lift.brand], ["Capacity (kg)", lift.capacity], ["Number of stops", lift.stops], ["Speed (m/s)", lift.speed], ["Price of this order", money(lift.price)]]);
    } else if (view.tab === "contract") {
      h += contractKv(c) + contractButtons(c);
    } else if (view.tab === "schedule") {
      h += scheduleHtml(c, reports);
    } else {
      h += reports.length ? '<div class="box sched"><table><thead><tr><th>Report</th><th>Date</th><th>Visit</th><th>Technician</th><th></th></tr></thead><tbody>' + reports.map(function (r) {
        return '<tr><td class="mono nowrap">' + esc(r.reportId) + '</td><td class="nowrap">' + esc(r.visitDate) + "</td><td>" + visitText(r) + "</td><td>" + esc(r.technicianName) + '</td><td><div class="exports"><button type="button" data-report="' + esc(r.reportId) + '">Preview</button>' +
          ["pdf:PDF", "docx:Word", "xlsx:Excel"].map(function (f) { var x = f.split(":"); return '<button type="button" data-export="report:' + x[0] + '" data-id="' + esc(r.reportId) + '">' + x[1] + "</button>"; }).join("") + "</div></td></tr>";
      }).join("") + "</tbody></table></div>" : '<p class="small">No service reports for this order number yet. They appear here when a technician sends a report with order number ' + esc(lift.orderNumber) + ".</p>";
    }
    h += '</div><div class="btnrow">' + exportButtons("order") + "</div>";
    display("Order " + lift.orderNumber + " — " + c.clientName, statePill(c.state), h);
  }

  function scheduleHtml(c, reports) {
    // The first planned visit is done by the first counted report, the second by the second, and so on.
    var done = reports.filter(function (r) { return r.contractId === c.contractId && r.visitNo !== null; }).slice().reverse();
    view.visits.sort(function (a, b) { return (a.date || "9999").localeCompare(b.date || "9999"); });
    var next = 0;
    var rows = view.visits.map(function (v, i) {
      var st;
      if (v.cancelled) st = pill("Cancelled", "");
      else {
        var r = done[next++];
        st = r ? pill("Done — " + r.reportId, "p-green") : v.date && v.date < data.today ? pill("Overdue", "p-red") : pill("Upcoming", "p-brand");
      }
      return '<tr><td>' + (i + 1) + '</td><td><input type="date" aria-label="Visit date" data-visit="' + i + '" data-k="date" value="' + esc(v.date) + '"></td><td>' + st + '</td><td><input aria-label="Notes" placeholder="Notes" data-visit="' + i + '" data-k="notes" value="' + esc(v.notes) + '"></td>' +
        '<td><label class="small nowrap"><input type="checkbox" data-visit="' + i + '" data-k="cancelled"' + (v.cancelled ? " checked" : "") + '> Cancelled</label></td><td><button type="button" class="danger" data-visit-remove="' + i + '" aria-label="Remove this visit">✕</button></td></tr>';
    }).join("");
    return (rows ? '<div class="box sched"><table><thead><tr><th>#</th><th>Date</th><th>Status</th><th>Notes</th><th></th><th></th></tr></thead><tbody>' + rows + "</tbody></table></div>"
      : '<p class="small">No visits are scheduled for this order number yet.</p>') +
      '<div class="btnrow"><button type="button" data-visit-add>+ Add a visit</button>' + (view.visits.length ? "" : '<button type="button" data-visit-auto>Create the dates automatically</button>') +
      '<button type="button" class="primary" data-visit-save>Save schedule</button><span class="saved" id="schedState">' + (view.dirty ? "Not saved yet." : "") + "</span></div>";
  }
  function autoDates(c) {
    var n = c.totalVisits || 0, start = Date.parse(c.startDate + "T00:00:00Z"), end = Date.parse(c.endDate + "T00:00:00Z");
    if (c.countMode === "whole") n = Math.ceil(n / Math.max(1, c.lifts.length));
    var out = [];
    for (var i = 0; i < n; i++) out.push({ date: new Date(start + Math.floor((end - start) * i / n)).toISOString().slice(0, 10), notes: "", cancelled: false });
    return out;
  }

  async function showReport(id) {
    var from = view && view.kind === "order" ? view : null;
    try {
      var r = await api("report-preview", { id: id });
      if (from) from.tab = "reports"; else view = null;
      var h = from ? '<button type="button" class="back" data-back-order>← Back to order ' + esc(from.order) + "</button>" : "";
      h += r.parts.map(function (p) { return '<div class="section">' + esc(p.heading) + "</div>" + kv(p.rows); }).join("");
      h += '<div class="btnrow"><span class="exports"><span class="small">Download:</span>' + ["pdf:PDF", "docx:Word", "xlsx:Excel"].map(function (f) { var x = f.split(":"); return '<button type="button" data-export="report:' + x[0] + '" data-id="' + esc(id) + '">' + x[1] + "</button>"; }).join("") + "</span></div>";
      var row = data.reports.find(function (x) { return x.reportId === id; });
      display(id, row ? visitText(row) : "", h);
    } catch (err) { toast(err.message, true); }
  }

  async function download(spec, id) {
    var x = spec.split(":"), kind = x[0], format = x[1], body, name;
    if (kind === "contracts") {
      if (!visibleIds.length) { toast("There are no contracts in the list to export.", true); return; }
      body = { kind: "contracts", ids: visibleIds }; name = "gitech-contracts";
    } else if (kind === "order") {
      if (view.dirty) { toast("Save the schedule first, so it is in the file.", true); return; }
      body = { kind: "order", contractId: view.id, orderNumber: view.order }; name = "order-" + view.order.replace(/[^\w.-]+/g, "_");
    } else { body = { kind: "reports", ids: [id] }; name = id; }
    body.format = format;
    try {
      var res = await fetch(base + "api/export", { method: "POST", headers: { authorization: "Bearer " + token(), "content-type": "application/json" }, body: JSON.stringify(body) });
      if (res.status === 401) { showLogin(); return; }
      if (!res.ok) throw new Error("The file could not be created (" + res.status + ").");
      var a = document.createElement("a");
      a.href = URL.createObjectURL(await res.blob());
      a.download = name + "." + format;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    } catch (err) { toast(err.message, true); }
  }

  async function viewClick(t) {
    var el;
    if ((el = t.closest("[data-export]"))) { await download(el.getAttribute("data-export"), el.getAttribute("data-id")); return true; }
    if ((el = t.closest("[data-order]"))) { var c = findContract(el.getAttribute("data-contract")); view = null; if (c) showOrder(c, el.getAttribute("data-order")); return true; }
    if ((el = t.closest("[data-back-contract]"))) {
      if (view && view.dirty && !confirm("Leave without saving the schedule?")) return true;
      showContract(findContract(el.getAttribute("data-back-contract"))); return true;
    }
    if (t.closest("[data-back-order]")) { showOrder(findContract(view.id), view.order); return true; }
    if (!view || view.kind !== "order") return false;
    var cur = findContract(view.id);
    if ((el = t.closest("[data-tab]"))) { showOrder(cur, view.order, el.getAttribute("data-tab")); return true; }
    if (t.closest("[data-visit-add]")) { view.visits.push({ date: "", notes: "", cancelled: false }); view.dirty = true; showOrder(cur, view.order); return true; }
    if (t.closest("[data-visit-auto]")) { view.visits = autoDates(cur); view.dirty = true; showOrder(cur, view.order); return true; }
    if ((el = t.closest("[data-visit-remove]"))) { view.visits.splice(Number(el.getAttribute("data-visit-remove")), 1); view.dirty = true; showOrder(cur, view.order); return true; }
    if (t.closest("[data-visit-save]")) {
      try {
        await api("contracts/" + encodeURIComponent(view.id) + "/schedule", { orderNumber: view.order, visits: view.visits });
        view.dirty = false;
        await refresh();
        showOrder(findContract(view.id), view.order);
        toast("Schedule saved");
      } catch (err) { toast(err.message, true); }
      return true;
    }
    return false;
  }
  $("detail").addEventListener("input", function (ev) {
    var i = ev.target.getAttribute("data-visit");
    if (i === null || !view || view.kind !== "order") return;
    var k = ev.target.getAttribute("data-k");
    view.visits[Number(i)][k] = k === "cancelled" ? ev.target.checked : ev.target.value;
    view.dirty = true;
    $("schedState").textContent = "Not saved yet.";
  });
  function findContract(id) { return data.contracts.find(function (c) { return c.contractId === id; }); }

  function setMenus(open) {
    [["bellBtn", "bellMenu"], ["userBtn", "userMenu"]].forEach(function (m) {
      $(m[1]).hidden = m[1] !== open;
      $(m[0]).setAttribute("aria-expanded", String(m[1] === open));
    });
  }
  document.addEventListener("click", async function (ev) {
    var t = ev.target; if (!t.closest) return;
    var el;
    if (t.closest("#bellBtn")) { setMenus($("bellMenu").hidden ? "bellMenu" : ""); return; }
    if (t.closest("#userBtn")) { setMenus($("userMenu").hidden ? "userMenu" : ""); return; }
    if (!t.closest(".drop") || t.closest(".drop button")) setMenus("");
    if (await viewClick(t)) return;
    if ((el = t.closest("[data-fbtab]"))) { fbFilter = el.getAttribute("data-fbtab"); renderFeedback(); return; }
    if (t.closest("#detailsBtn")) {
      allOpen = !allOpen; flipped = {};
      try { localStorage.setItem("gitech.contracts.details", allOpen ? "all" : "folded"); } catch (e) {}
      render(); return;
    }
    if ((el = t.closest("[data-fold]")) && !t.closest("[data-project]")) {
      var fid = el.getAttribute("data-fold"); flipped[fid] = !flipped[fid]; render();
      var again = Array.prototype.find.call(document.querySelectorAll("[data-fold]"), function (x) { return x.getAttribute("data-fold") === fid; });
      if (again) again.focus({ preventScroll: true });
      return;
    }
    if ((el = t.closest("[data-qtab]"))) { $("stateFilter").value = el.getAttribute("data-qtab"); render(); return; }
    if ((el = t.closest("[data-nav]"))) { go(el.getAttribute("data-nav")); return; }
    if (t.closest("[data-remove]")) {
      t.closest(".lift").remove();
      if (!$("lifts").children.length) liftRow({});
      changed(); return;
    }
    if ((el = t.closest("[data-edit]"))) { openForm(findContract(el.getAttribute("data-edit"))); return; }
    if ((el = t.closest("[data-renew]"))) {
      el.disabled = true;
      try {
        var r = await api("contracts/" + encodeURIComponent(el.getAttribute("data-renew")) + "/renew", {});
        await refresh();
        var c = findContract(r.contract.contractId);
        if (c.status === "draft") openForm(c); else showContract(c);
      } catch (err) { toast(err.message, true); el.disabled = false; }
      return;
    }
    if ((el = t.closest("[data-open]"))) {
      var found = findContract(el.getAttribute("data-open"));
      if (!found) return;
      if (found.state === "draft") openForm(found); else showContract(found);
      return;
    }
    if ((el = t.closest("[data-make]")) && view && view.kind === "project") {
      var owner = projects.find(function (p) { return p.projectId === view.id; });
      if (owner) makeContract(owner, el.getAttribute("data-make"));
      return;
    }
    if ((el = t.closest("[data-project]"))) {
      var proj = projects.find(function (p) { return p.projectId === el.getAttribute("data-project"); });
      if (proj) showProject(proj);
      return;
    }
    if ((el = t.closest("[data-report]"))) showReport(el.getAttribute("data-report"));
  });
  $("addLiftBtn").onclick = function () { liftRow({}); };
  $("newBtn").onclick = function () { openForm(null); };
  $("closeBtn").onclick = closeModal;
  $("modalBg").onclick = closeModal;
  document.addEventListener("keydown", function (e) {
    if ((e.key !== "Enter" && e.key !== " ") || !e.target.matches || !e.target.matches('[role="button"][tabindex]')) return;
    e.preventDefault(); e.target.click();
  });
  document.addEventListener("keydown", function (e) { if (e.key !== "Escape") return; setMenus(""); if (!$("modal").hidden) closeModal(); });
  $("search").addEventListener("input", render);
  ["stateFilter", "typeFilter", "cityFilter", "visitsFilter"].forEach(function (id) { $(id).addEventListener("change", render); });
  $("clearBtn").onclick = function () { ["search", "stateFilter", "typeFilter", "cityFilter", "visitsFilter"].forEach(function (id) { $(id).value = ""; }); render(); };
  $("refreshBtn").onclick = function () { refresh().catch(function (err) { toast(err.message, true); }); };
  $("signOutBtn").onclick = function () {
    api("logout", {}).catch(function () {}).finally(function () { localStorage.removeItem(KEY); showLogin(); });
  };

  go("contracts");
  if (token()) refresh().catch(function (err) { if (token()) { $("app").hidden = false; toast(err.message, true); } });
  else showLogin();
  setInterval(function () { if (token() && $("modal").hidden) refresh().catch(function () {}); }, 30000);
})();
</script>
${VIEW_SWITCH_HTML}
</body>
</html>
`;
