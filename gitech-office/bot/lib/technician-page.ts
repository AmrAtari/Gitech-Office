// Technician report page (served by bot/channels/technician.ts).
// Technicians sign in with their account, find their unit with a searchable
// typeahead, and the client/unit data auto-fills and locks. For a unit not in
// the register they fill everything by hand (City → Area cascading).
// English only, phone-friendly, GITECH theme.

import { CONTRACT_TYPES, UAE_AREAS, UAE_CITIES, UNIT_TYPES, VISIT_PURPOSES } from "./model.ts";
import { DASHBOARD_LOGO } from "./dashboard-logo.ts";

const titleCase = (s: string) => {
  const t = s.toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const optionList = (values: readonly string[]) =>
  values.map((v) => '<option value="' + v + '">' + titleCase(v) + "</option>").join("");

const PURPOSE_OPTIONS = optionList(VISIT_PURPOSES);
const CONTRACT_OPTIONS = optionList(CONTRACT_TYPES);
const UNIT_TYPE_OPTIONS = optionList(UNIT_TYPES);
const CITY_OPTIONS = UAE_CITIES.map((c) => '<option value="' + c + '">' + c + "</option>").join("");
const AREAS_JSON = JSON.stringify(UAE_AREAS);

export const TECHNICIAN_HTML = String.raw`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>GITECH — Service slip</title>
<style>
  :root {
    --bg:oklch(.977 .003 85); --panel:oklch(1 0 0); --ink:oklch(.235 .006 65);
    --muted:oklch(.53 .008 65); --line:oklch(.919 .005 85);
    --brand:oklch(.575 .205 25); --brand-2:oklch(.65 .21 25); --brand-soft:oklch(.966 .016 25);
    --gold:oklch(.83 .16 85);
    --red:#b42318; --red-soft:#fdecea; --amber:#955706; --amber-soft:#fff4dc; --green:#137333; --green-soft:#e6f4ea;
  }
  * { box-sizing: border-box; }
  body { margin:0; font:15px/1.45 "Segoe UI", system-ui, -apple-system, sans-serif; color:var(--ink); background:var(--bg); }
  header { background:linear-gradient(135deg, var(--brand), var(--brand-2)); color:#fff; padding:14px 18px; }
  [hidden] { display:none !important; }
  .menuwrap { position:relative; margin-left:auto; }
  header .user { display:flex; align-items:center; gap:9px; width:auto; margin:0; border-radius:999px; padding:4px 12px 4px 4px; background:var(--panel); color:var(--ink); border:1px solid var(--line); font-size:12px; font-weight:550; }
  .avatar { width:30px; height:30px; border-radius:50%; background:var(--brand-soft); color:var(--brand); display:grid; place-items:center; font-weight:700; font-size:13px; }
  .drop { position:absolute; right:0; top:calc(100% + 8px); background:var(--panel); color:var(--ink); border:1px solid var(--line); border-radius:12px; box-shadow:0 12px 34px rgba(20,22,43,.14); z-index:10; overflow:hidden; min-width:200px; }
  .drop .info { padding:12px 14px; border-bottom:1px solid var(--line); font-size:14px; }
  .drop .info b { display:block; }
  .drop .info span { color:var(--muted); font-size:12px; }
  .drop .item { display:block; width:100%; margin:0; text-align:left; border:0; border-radius:0; padding:11px 14px; font-weight:450; font-size:12.5px; background:var(--panel); color:var(--ink); }
  @media (max-width:520px) { header .user #techLabel { display:none; } header .user { padding-right:8px; } }
  .hrow { display:flex; align-items:center; gap:12px; max-width:720px; margin:0 auto; }
  .hlogo { height:30px; width:auto; }
  header h1 { margin:0; font-size:17px; font-weight:700; line-height:1.15; }
  header .sub { opacity:.85; font-size:12px; }
  main { max-width:720px; margin:0 auto; padding:16px; }
  .card { background:var(--panel); border:1px solid var(--line); border-radius:14px; padding:16px; margin-bottom:16px; box-shadow:0 2px 3px oklch(.2 0 0/.015), 0 8px 24px oklch(.2 0 0/.04); }
  .card h2 { margin:0 0 4px; font-size:16px; }
  .card .lead { margin:0 0 12px; color:var(--muted); font-size:13px; }
  .section { font-size:11px; text-transform:uppercase; letter-spacing:.9px; color:var(--brand); margin:20px 0 4px; font-weight:700; border-bottom:2px solid var(--gold); padding-bottom:4px; }
  label { display:block; font-weight:600; font-size:13.5px; margin:12px 0 4px; }
  label .opt { font-weight:400; color:var(--muted); }
  input, select, textarea { width:100%; font:inherit; padding:11px 12px; border:1px solid var(--line); border-radius:9px; background:#fff; color:var(--ink); }
  input[readonly], select:disabled, input:disabled { background:var(--brand-soft); color:var(--muted); }
  textarea { min-height:90px; resize:vertical; }
  .two { display:grid; grid-template-columns:1fr 1fr; gap:0 12px; }
  .three { display:grid; grid-template-columns:1fr 1fr 1fr; gap:0 10px; }
  @media (max-width:520px) { .two, .three { grid-template-columns:1fr; } }
  .check { display:flex; gap:8px; align-items:flex-start; font-weight:600; margin-top:12px; }
  .check input { width:auto; margin-top:3px; }
  .safety { border:1px solid #f1b5ae; background:var(--red-soft); border-radius:10px; padding:4px 12px 12px; margin-top:16px; }
  .safety .check { color:var(--red); }
  .hint { color:var(--muted); font-size:12.5px; margin-top:4px; }
  .cond { display:none; }
  .accept { border:1px solid var(--line); background:#fbfcfe; border-radius:10px; padding:12px 14px; margin-top:18px; }
  .accept .t { font-weight:700; font-size:13px; }
  .disclaimer { color:var(--muted); font-size:12.5px; margin:6px 0 0; }
  button { font:inherit; font-weight:650; border:0; border-radius:9px; background:linear-gradient(120deg, var(--brand), var(--brand-2)); color:#fff; padding:13px 18px; cursor:pointer; margin-top:16px; width:100%; }
  button.secondary { background:#fff; color:var(--ink); border:1px solid var(--line); }
  button:disabled { opacity:.6; cursor:default; }
  .result { border-radius:10px; padding:12px 14px; margin-top:14px; display:none; }
  .result.ok { background:var(--green-soft); }
  .result.warn { background:var(--amber-soft); }
  .result.err { background:var(--red-soft); color:var(--red); }
  .result h3 { margin:0 0 6px; font-size:15px; }
  .result p { margin:6px 0; }
  .mono { font-family:Consolas, "Cascadia Mono", monospace; }
  a.wa { display:block; text-align:center; background:#25d366; color:#fff; font-weight:700; padding:13px; border-radius:12px; text-decoration:none; margin-top:8px; }

  .eqwrap { position:relative; }
  .eqresults { position:absolute; top:100%; left:0; right:0; z-index:6; background:var(--panel); border:1px solid var(--line); border-radius:10px; box-shadow:0 12px 30px oklch(.2 0 0/.15); display:none; max-height:280px; overflow:auto; margin-top:2px; }
  .eqitem { display:block; width:100%; text-align:left; padding:10px 12px; border:0; border-bottom:1px solid var(--line); background:var(--panel); cursor:pointer; margin:0; border-radius:0; color:var(--ink); }
  .eqitem:last-child { border-bottom:0; }
  .eqitem:hover { background:var(--brand-soft); }
  .eqitem .eqid { font-weight:700; font-family:Consolas, monospace; color:var(--brand); }
  .eqitem .eqdesc { display:block; color:var(--muted); font-size:12.5px; }
  .eqitem.eqmanual { color:var(--amber); font-weight:600; }
</style>
</head>
<body>
<header>
  <div class="hrow"><img class="hlogo" src="${DASHBOARD_LOGO}" alt="GITECH"><div><h1>Service slip</h1><div class="sub">Maintenance department · technician portal · <a href="../tasks/">My tasks</a></div></div>
    <div class="menuwrap" id="account" hidden>
      <button type="button" class="user" id="userBtn" aria-expanded="false"><span class="avatar" id="techAvatar"></span><span id="techLabel"></span><span aria-hidden="true">▾</span></button>
      <div class="drop" id="userMenu" hidden>
        <div class="info"><b id="techName"></b><span>Signed in</span></div>
        <button type="button" class="item" id="signOutBtn">Log out</button>
      </div>
    </div>
  </div>
</header>
<main>
  <section class="card" id="loginCard">
    <h2>Sign in</h2>
    <p class="lead">Use your technician account to send a report.</p>
    <label for="username">Username</label>
    <input id="username" autocomplete="username">
    <label for="password">Password</label>
    <input id="password" type="password" autocomplete="current-password">
    <button type="button" id="loginBtn">Sign in</button>
    <div class="result err" id="loginErr"></div>
  </section>

  <div id="appWrap" style="display:none">
    <form class="card" id="reportForm" autocomplete="off">
      <h2>Site visit report</h2>
      <p class="lead">Find your unit first — the client and unit data fills in automatically and is locked. If it is not in the list, fill it by hand.</p>

      <div class="section">Unit</div>

      <div class="eqwrap">
        <label for="equipSearch">Find the unit</label>
        <input id="equipSearch" placeholder="Type equipment #, client, building, city, area, phone or account #…">
        <div class="eqresults" id="equipResults"></div>
      </div>
      <div id="manual" style="display:none">
        <label for="equipmentId">Unit #</label><input id="equipmentId" name="equipmentId">
        <div class="hint">Not in the list — the office will register this unit. The info below is entered by hand.</div>
      </div>

      <div class="section">Client &amp; unit</div>

      <label for="clientName">Client</label>
      <input id="clientName" name="clientName" required>

      <label for="clientAccountNo">Client account # <span class="opt">(optional)</span></label>
      <input id="clientAccountNo" name="clientAccountNo">

      <label for="buildingAddress">Route / avenue / location <span class="opt">(optional)</span></label>
      <input id="buildingAddress" name="buildingAddress">

      <label for="city">City</label>
      <select id="city" name="city" required>
        <option value="" selected disabled>Choose city…</option>
        ${CITY_OPTIONS}
      </select>

      <label for="area">Area</label>
      <select id="area" name="area" required>
        <option value="" selected disabled>Choose city first…</option>
      </select>
      <input id="areaOther" name="areaOther" placeholder="Type the area…" style="display:none">

      <label for="buildingName">Unit building</label>
      <input id="buildingName" name="buildingName" required>

      <label for="unitGroup">Unit group <span class="opt">(optional)</span></label>
      <input id="unitGroup" name="unitGroup">

      <label for="unitType">Unit type</label>
      <select id="unitType" name="unitType" required>
        <option value="" selected disabled>Choose…</option>
        ${UNIT_TYPE_OPTIONS}
      </select>

      <label for="clientPhone">Client WhatsApp number</label>
      <input id="clientPhone" name="clientPhone" type="tel" placeholder="+971…" required>

      <label for="clientNotes">Client / customer notes <span class="opt">(optional)</span></label>
      <textarea id="clientNotes" name="clientNotes"></textarea>

      <div class="section">Visit details</div>

      <label for="purposeOfVisit">Purpose of the visit</label>
      <select id="purposeOfVisit" name="purposeOfVisit" required>
        <option value="" selected disabled>Choose…</option>
        ${PURPOSE_OPTIONS}
      </select>

      <label for="contractType">Contract type</label>
      <select id="contractType" name="contractType" required>
        <option value="" selected disabled>Choose…</option>
        ${CONTRACT_OPTIONS}
      </select>

      <label for="visitDate">Service scheduled on</label>
      <input id="visitDate" name="visitDate" type="date" required>

      <div class="two">
        <div><label for="requestedBy">Service requested by <span class="opt">(optional)</span></label><input id="requestedBy" name="requestedBy"></div>
        <div><label for="scheduledBy">Service scheduled by <span class="opt">(optional)</span></label><input id="scheduledBy" name="scheduledBy"></div>
      </div>

      <label for="projectNumber">Project / job / order number <span class="opt">(optional)</span></label>
      <input id="projectNumber" name="projectNumber" list="orderNumbers" placeholder="Choose the lift's order number, or type it">
      <datalist id="orderNumbers"></datalist>
      <div class="hint">For a maintenance visit, the order number links this report to the client's contract.</div>

      <div class="cond" id="rowQuotation"><label for="quotationNo">Quotation # <span class="opt">(repair visit)</span></label><input id="quotationNo" name="quotationNo"></div>
      <div class="cond" id="rowCallout"><label for="callOutReportNo">Call-out report # <span class="opt">(callback visit)</span></label><input id="callOutReportNo" name="callOutReportNo"></div>
      <div class="cond" id="rowMaintenance">
        <label for="maintenancePeriod">Maintenance period <span class="opt">(maintenance visit)</span></label><input id="maintenancePeriod" name="maintenancePeriod">
        <label for="checklistNo">Checklist # <span class="opt">(maintenance visit)</span></label><input id="checklistNo" name="checklistNo">
      </div>

      <div class="section">Technician &amp; work</div>

      <label for="technicianId">Employee # <span class="opt">(optional)</span></label>
      <input id="technicianId" name="technicianId">

      <div class="three">
        <div><label for="arrivalTime">Arrival time <span class="opt">(optional)</span></label><input id="arrivalTime" name="arrivalTime" type="time"></div>
        <div><label for="startTime">Starting time <span class="opt">(optional)</span></label><input id="startTime" name="startTime" type="time"></div>
        <div><label for="completionTime">Completion time <span class="opt">(optional)</span></label><input id="completionTime" name="completionTime" type="time"></div>
      </div>
      <label for="totalHours">Total hours</label>
      <input id="totalHours" name="totalHours" readonly placeholder="Filled automatically from starting and completion times">

      <label for="workDone">Technician comments / work done</label>
      <textarea id="workDone" name="workDone" required></textarea>

      <label for="partsUsed">Parts used <span class="opt">(optional)</span></label>
      <input id="partsUsed" name="partsUsed">

      <label for="preWorkNotes">Pre-work notes <span class="opt">(optional)</span></label>
      <textarea id="preWorkNotes" name="preWorkNotes"></textarea>

      <label for="afterCompletionNotes">After-completion notes <span class="opt">(optional)</span></label>
      <textarea id="afterCompletionNotes" name="afterCompletionNotes"></textarea>

      <label for="pendingWork">Pending work <span class="opt">(optional)</span></label>
      <input id="pendingWork" name="pendingWork">

      <div class="safety">
        <label class="check"><input type="checkbox" id="serious"> This visit found a serious maintenance or safety issue</label>
        <div id="seriousBox" style="display:none">
          <label for="seriousText">What is the issue?</label>
          <textarea id="seriousText" placeholder="e.g. brake not holding; lift switched off and left out of service"></textarea>
          <label class="check"><input type="checkbox" id="peopleAtRisk"> People could be hurt (urgent alert)</label>
        </div>
      </div>

      <div class="accept">
        <div class="t">Acceptance</div>
        <p class="disclaimer">Service was provided in accordance with this slip, and all the work has been clarified and accepted by the customer in accordance with the scope of work and the dates, schedules and persons described in this slip. The client confirms the availability of authorised and trained persons 24/7, with the necessary equipment and keys, to carry out the emergency evacuation in case of trapped persons.</p>
      </div>

      <button type="submit" id="submitBtn">Send report to the office</button>
      <div class="result" id="submitResult"></div>
    </form>
  </div>

</main>
<script>
(function () {
  var base = location.pathname.replace(/\/?$/, "/");
  var $ = function (id) { return document.getElementById(id); };
  function esc(v) { return String(v === null || v === undefined ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"); }
  // Technicians have their own session. Admin and Manager open this page with their office session.
  function token() { return localStorage.getItem("gitech.techToken") || localStorage.getItem("gitech.token") || ""; }
  function authHeaders() { return { "content-type": "application/json", authorization: "Bearer " + token() }; }
  function show(el, cls, html) { el.className = "result " + cls; el.innerHTML = html; el.style.display = "block"; }
  var equipment = [];
  var selectedUnit = null;
  var AREAS = ${AREAS_JSON};
  var IDENTITY_INPUTS = ["clientName", "clientAccountNo", "buildingAddress", "buildingName", "unitGroup"];
  var IDENTITY_SELECTS = ["city", "area", "unitType"];

  function signedIn() { return officeSessionRefused ? Boolean(localStorage.getItem("gitech.techToken")) : Boolean(token()); }
  function renderAuth() {
    $("loginCard").style.display = signedIn() ? "none" : "block";
    $("appWrap").style.display = signedIn() ? "block" : "none";
    $("account").hidden = !signedIn();
    $("userMenu").hidden = true;
    if (signedIn()) {
      var name = localStorage.getItem("gitech.techName") || "technician";
      $("techName").textContent = $("techLabel").textContent = name;
      $("techAvatar").textContent = name.trim().charAt(0).toUpperCase();
    }
  }
  document.addEventListener("click", function (ev) {
    if (ev.target.closest("#userBtn")) $("userMenu").hidden = !$("userMenu").hidden;
    else if (!ev.target.closest(".drop")) $("userMenu").hidden = true;
    $("userBtn").setAttribute("aria-expanded", String(!$("userMenu").hidden));
  });
  var officeSessionRefused = false;
  function signOut() { if (!localStorage.getItem("gitech.techToken")) officeSessionRefused = true; localStorage.removeItem("gitech.techToken"); localStorage.removeItem("gitech.techName"); renderAuth(); }

  $("loginBtn").addEventListener("click", async function () {
    var btn = this; btn.disabled = true; $("loginErr").textContent = ""; $("loginErr").style.display = "none";
    try {
      var res = await fetch(base + "api/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: $("username").value.trim(), password: $("password").value }) });
      var r = await res.json().catch(function () { return { ok: false, error: "Server error (" + res.status + ")" }; });
      if (!r.ok) { $("loginErr").textContent = typeof r.error === "string" ? r.error : "Wrong username or password."; $("loginErr").style.display = "block"; btn.disabled = false; return; }
      localStorage.setItem("gitech.techToken", r.token);
      localStorage.setItem("gitech.techName", r.name || "");
      renderAuth();
      loadEquipment();
    } catch (e) { $("loginErr").textContent = "Could not reach the office."; $("loginErr").style.display = "block"; btn.disabled = false; }
  });
  $("password").addEventListener("keydown", function (ev) { if (ev.key === "Enter") $("loginBtn").click(); });
  $("signOutBtn").addEventListener("click", signOut);

  var d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); $("visitDate").value = d.toISOString().slice(0, 10);

  function setSelectValue(id, val) {
    var sel = $(id);
    if (!val) { sel.value = ""; return; }
    var hit = false;
    for (var i = 0; i < sel.options.length; i++) {
      if (sel.options[i].value.toLowerCase() === String(val).toLowerCase()) { sel.value = sel.options[i].value; hit = true; break; }
    }
    if (!hit) sel.value = "";
  }

  function populateAreas() {
    var city = $("city").value;
    var list = AREAS[city] || [];
    $("area").innerHTML = '<option value="" selected disabled>Choose area…</option>' +
      list.map(function (a) { return '<option value="' + esc(a) + '">' + esc(a) + "</option>"; }).join("") +
      '<option value="__other">Other…</option>';
    $("areaOther").style.display = "none";
    $("areaOther").value = "";
  }
  $("city").addEventListener("change", function () { populateAreas(); if (!$("city").disabled) $("area").value = ""; });
  $("area").addEventListener("change", function () { $("areaOther").style.display = this.value === "__other" ? "block" : "none"; });

  function areaValue() { return $("area").value === "__other" ? $("areaOther").value.trim() : $("area").value; }

  function renderResults(filter) {
    var q = (filter || "").toLowerCase().trim();
    var list = equipment.filter(function (e) {
      return !q || [e.equipmentId, e.clientName, e.buildingName, e.equipmentType, e.city, e.area, e.clientPhone, e.clientAccountNo].join(" ").toLowerCase().indexOf(q) >= 0;
    });
    $("equipResults").innerHTML = list.map(function (e) {
      return '<button type="button" class="eqitem" data-eq="' + esc(e.equipmentId) + '"><span class="eqid">' + esc(e.equipmentId) + '</span><span class="eqdesc">' + esc(e.clientName + " · " + e.buildingName + (e.city ? " · " + e.city : "") + " · " + e.equipmentType) + "</span></button>";
    }).join("") + '<button type="button" class="eqitem eqmanual" data-eq="__manual">Not in the list…</button>';
    $("equipResults").style.display = "block";
  }
  $("equipSearch").addEventListener("input", function () { renderResults(this.value); });
  $("equipSearch").addEventListener("focus", function () { renderResults(this.value); });
  $("equipResults").addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-eq]");
    if (b) selectUnit(b.getAttribute("data-eq"));
  });
  document.addEventListener("click", function (ev) {
    if (!ev.target.closest("#equipSearch") && !ev.target.closest("#equipResults")) $("equipResults").style.display = "none";
  });

  function loadEquipment() {
    fetch(base + "api/equipment", { headers: authHeaders() }).then(function (r) { if (r.status === 401) signOut(); return r.json(); }).then(function (r) {
      equipment = r.equipment || [];
    }).catch(function () { equipment = []; });
    fetch(base + "api/order-numbers", { headers: authHeaders() }).then(function (r) { return r.json(); }).then(function (r) {
      $("orderNumbers").innerHTML = (r.orders || []).map(function (o) { return '<option value="' + esc(o.orderNumber) + '">' + esc(o.label) + "</option>"; }).join("");
    }).catch(function () {});
  }

  function selectUnit(id) {
    $("equipResults").style.display = "none";
    if (!id || id === "__manual") {
      selectedUnit = null;
      $("equipSearch").value = "";
      applyUnitSelection(null);
      return;
    }
    var e = equipment.find(function (x) { return x.equipmentId === id; });
    selectedUnit = e || null;
    $("equipSearch").value = e ? (e.equipmentId + " — " + e.clientName + " · " + e.buildingName) : "";
    applyUnitSelection(e);
  }

  function applyUnitSelection(e) {
    var isManual = !e;
    $("manual").style.display = isManual ? "block" : "none";
    $("equipmentId").required = isManual;
    if (e) {
      $("clientName").value = e.clientName || "";
      $("clientAccountNo").value = e.clientAccountNo || "";
      $("buildingAddress").value = e.buildingAddress || "";
      $("buildingName").value = e.buildingName || "";
      $("unitGroup").value = e.unitGroup || "";
      $("clientPhone").value = e.clientPhone || "";
      setSelectValue("city", e.city);
      populateAreas();
      if (e.area) { setSelectValue("area", e.area); if ($("area").value === "" && e.area) { $("area").value = "__other"; $("areaOther").value = e.area; $("areaOther").style.display = "block"; } }
      setSelectValue("unitType", e.equipmentType);
    } else if (isManual) {
      IDENTITY_INPUTS.forEach(function (id) { $(id).value = ""; });
      setSelectValue("city", ""); setSelectValue("area", ""); setSelectValue("unitType", "");
      $("clientPhone").value = "";
    }
    IDENTITY_INPUTS.forEach(function (id) { $(id).readOnly = Boolean(e); });
    IDENTITY_SELECTS.forEach(function (id) { $(id).disabled = Boolean(e); });
  }

  function purposeChanged() {
    var p = $("purposeOfVisit").value;
    $("rowQuotation").style.display = p === "repair" ? "block" : "none";
    $("rowCallout").style.display = p === "callback" ? "block" : "none";
    $("rowMaintenance").style.display = p === "maintenance" ? "block" : "none";
  }
  $("purposeOfVisit").addEventListener("change", purposeChanged);

  function updateTotal() {
    var s = $("startTime").value, c = $("completionTime").value;
    if (!s || !c) { $("totalHours").value = ""; return; }
    var toMin = function (t) { var p = t.split(":"); return Number(p[0]) * 60 + Number(p[1]); };
    var m = toMin(c) - toMin(s);
    if (m < 0) m += 24 * 60;
    var h = Math.floor(m / 60), mm = m % 60;
    $("totalHours").value = h + "h" + (mm ? " " + mm + "m" : "");
  }
  $("startTime").addEventListener("change", updateTotal);
  $("completionTime").addEventListener("change", updateTotal);

  $("serious").addEventListener("change", function () { $("seriousBox").style.display = this.checked ? "block" : "none"; $("seriousText").required = this.checked; });

  var FIELD_NAMES = ["purposeOfVisit", "contractType", "visitDate", "requestedBy", "scheduledBy", "projectNumber", "quotationNo", "callOutReportNo", "maintenancePeriod", "checklistNo", "clientName", "clientAccountNo", "buildingAddress", "city", "buildingName", "unitGroup", "unitType", "clientPhone", "clientNotes", "technicianId", "arrivalTime", "startTime", "completionTime", "totalHours", "workDone", "partsUsed", "preWorkNotes", "afterCompletionNotes", "pendingWork"];
  var MANUAL_IDENTITY = ["equipmentId", "clientName", "clientAccountNo", "buildingAddress", "city", "area", "buildingName", "unitGroup", "unitType"];

  $("reportForm").addEventListener("submit", async function (ev) {
    ev.preventDefault();
    var btn = $("submitBtn"); btn.disabled = true;
    try {
      var form = this;
      var fields = {};
      FIELD_NAMES.forEach(function (n) { var el = form.elements[n]; if (el) { var v = el.value.trim(); if (v) fields[n] = v; } });
      var av = areaValue(); if (av) fields.area = av;
      var e = selectedUnit;
      var equipmentId = e ? e.equipmentId : $("equipmentId").value.trim();
      if (equipmentId) fields.equipmentId = equipmentId;
      var manualFields = e ? [] : MANUAL_IDENTITY;

      var body = { fields: fields, manualFields: manualFields };
      if ($("serious").checked) body.seriousIssue = { summary: $("seriousText").value.trim(), safetyCritical: $("peopleAtRisk").checked };
      var res = await fetch(base + "api/submit", { method: "POST", headers: authHeaders(), body: JSON.stringify(body) });
      if (res.status === 401) { signOut(); return; }
      var r = await res.json().catch(function () { return { ok: false, error: "Could not reach the office (" + res.status + "). Try again." }; });
      if (!r.ok) { show($("submitResult"), "err", "<h3>Not sent</h3>" + esc(typeof r.error === "string" ? r.error : "Please check the form and try again.")); return; }
      var html = '<h3>Service slip <span class="mono">' + esc(r.reportId) + "</span> sent to the office</h3>";
      if (r.safetyAlert) html += "<p><strong>Safety alert sent to the office.</strong></p>";
      if (r.clientMessaged) html += "<p>The client has been sent a WhatsApp message to rate the visit.</p>";
      else if (r.whatsappLink) {
        html += "<p>Ask the client to rate the visit: tap below to send the message from your WhatsApp.</p>" +
          '<a class="wa" href="' + esc(r.whatsappLink) + '" target="_blank" rel="noopener" data-report="' + esc(r.reportId) + '">Send rating request on WhatsApp</a>';
      } else html += "<p>The office will ask the client for feedback.</p>";
      if (r.officeWillContact) html += "<p>The office may contact you about some details.</p>";
      show($("submitResult"), "ok", html);
      this.reset(); $("visitDate").value = d.toISOString().slice(0, 10);
      $("manual").style.display = "none"; $("seriousBox").style.display = "none";
      ["rowQuotation", "rowCallout", "rowMaintenance"].forEach(function (id) { $(id).style.display = "none"; });
    } catch (e2) { show($("submitResult"), "err", esc(e2.message || e2)); }
    finally { btn.disabled = false; }
  });

  document.addEventListener("click", function (ev) {
    var a = ev.target.closest && ev.target.closest("a.wa");
    if (!a) return;
    fetch(base + "api/whatsapp-sent", { method: "POST", headers: authHeaders(), body: JSON.stringify({ reportId: a.getAttribute("data-report") }) }).catch(function () {});
    a.textContent = "WhatsApp opened ✓";
  });

  renderAuth();
  if (signedIn()) loadEquipment();
})();
</script>
</body>
</html>
`;
