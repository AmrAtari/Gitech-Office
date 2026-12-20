// Projects page (served by bot/channels/projects.ts). One page for every team:
// Admin and Manager get the form and the documents, the others read and search.
// It looks like the contracts page, so it takes that page's styles and adds its
// own. Every value from the records is escaped before display.

import { CONTRACTS_PAGE_HTML } from "./contracts-page.ts";
import { DASHBOARD_LOGO } from "./dashboard-logo.ts";
import { VIEW_SWITCH_HTML } from "./view-switch.ts";
import { PROJECT_DOCUMENT_CATEGORIES, UAE_AREAS, UAE_CITIES } from "./model.ts";

const BASE_STYLES = /<style>([\s\S]*?)<\/style>/.exec(CONTRACTS_PAGE_HTML)?.[1] ?? "";
const CITY_OPTIONS = UAE_CITIES.map((c) => '<option value="' + c + '">' + c + "</option>").join("");
const CATEGORY_OPTIONS = PROJECT_DOCUMENT_CATEGORIES.map((c) => '<option value="' + c + '">' + c + "</option>").join("");

export const PROJECTS_PAGE_HTML =
  String.raw`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>GITECH — Projects</title>
<style>` +
  BASE_STYLES +
  String.raw`
  .order { border:1px solid var(--line); border-radius:12px; padding:4px 12px 14px; margin-top:12px; background:var(--grey-soft); }
  .order .lift { background:#fff; }
  .order > .btnrow { margin-top:12px; }
  .order button { font-size:12px; }
  .docrow { display:grid; grid-template-columns:200px minmax(0,1fr) auto; gap:8px; align-items:center; margin-top:8px; }
  .docrow .name { word-break:break-all; }
  @media (max-width:600px) { .docrow { grid-template-columns:1fr; } }
  .liftlist { margin-top:12px; }
  .drop a.item { color:var(--ink); text-decoration:none; }
  .drop a.item:hover { background:var(--grey-soft); }
  .modal .tabs { margin:0 -22px; padding:0 22px; position:sticky; top:48px; background:var(--panel); z-index:1; }
  .tabs .n { display:inline-block; min-width:18px; margin-left:6px; padding:0 6px; border-radius:999px; background:var(--grey-soft); color:var(--muted); font-size:11px; font-weight:700; }
  .tabs button.on .n { background:var(--brand-soft); color:var(--brand); }
  .dropzone { display:block; margin-top:12px; padding:18px; border:2px dashed var(--line); border-radius:12px; text-align:center; color:var(--muted); cursor:pointer; background:var(--grey-soft); }
  .dropzone.over, .dropzone:hover { border-color:var(--brand); color:var(--brand); background:var(--brand-soft); }
  .dropzone input { display:none; }
  .dropzone b { color:var(--ink); }
  .docrow.file { grid-template-columns:200px minmax(0,1fr) auto; }
  .docrow .meta { display:block; color:var(--muted); font-size:12px; }
  .docrow .exports { display:flex; gap:6px; flex-wrap:wrap; }
  .doctype { margin:16px 0 0; font-size:12px; font-weight:700; color:var(--muted); text-transform:uppercase; letter-spacing:.6px; }
  .pv { position:fixed; inset:0; z-index:30; background:rgba(20,22,43,.7); display:flex; align-items:center; justify-content:center; padding:12px; }
  .pv[hidden] { display:none; }
  .pv .card { background:var(--panel); border-radius:14px; width:min(1100px,100%); height:calc(100vh - 24px); display:flex; flex-direction:column; overflow:hidden; }
  .pv .bar { display:flex; align-items:center; gap:10px; padding:10px 16px; background:var(--ink); color:#fff; }
  .pv .bar b { flex:1; word-break:break-all; font-size:14px; }
  .pv .bar button { background:rgba(255,255,255,.12); color:#fff; border-color:rgba(255,255,255,.25); font-size:12.5px; }
  .pv .view { flex:1; min-height:0; display:flex; align-items:center; justify-content:center; background:var(--grey-soft); overflow:auto; }
  .pv iframe { width:100%; height:100%; border:0; background:#fff; }
  .pv img { max-width:100%; max-height:100%; object-fit:contain; }
  .pv .nopv { padding:30px; text-align:center; color:var(--muted); }
</style>
</head>
<body>
<div class="app" id="app" hidden>
  <aside class="side">
    <img src="` +
  DASHBOARD_LOGO +
  String.raw`" alt="GITECH">
    <div class="dept">PROJECTS</div>
    <a class="nav on" data-page="projects/">Projects</a>
    <a class="nav" data-page="tasks/">Tasks</a>
    <div class="menutitle" data-roles="admin manager maintenance operations_manager contracts">Pages</div>
    <a class="nav" data-page="" data-roles="admin manager">Main dashboard</a>
    <a class="nav" data-page="maintenance/" data-roles="admin manager maintenance operations_manager">Maintenance team</a>
    <a class="nav" data-page="contracts/" data-roles="admin manager contracts">Contracts</a>
  </aside>
  <div>
    <header class="top">
      <div><h1>Projects</h1><div class="sub">Every project, its order numbers and the lifts under each one</div></div>
      <div class="spacer"></div>
      <button type="button" id="refreshBtn">Refresh</button>
      <div class="menuwrap">
        <button type="button" class="bell" id="bellBtn" aria-label="Notifications" aria-expanded="false"><svg viewBox="0 0 24 24"><path d="M18 9a6 6 0 0 0-12 0c0 7-2.5 8-2.5 8h17S18 16 18 9M10 21a2.2 2.2 0 0 0 4 0"/></svg><span class="count" id="bellCount"></span></button>
        <div class="drop notes" id="bellMenu" hidden><div class="title">Notifications</div><div id="alerts"><div class="empty">No notifications</div></div></div>
      </div>
      <div class="menuwrap">
        <button type="button" class="user" id="userBtn" aria-expanded="false"><span class="avatar" id="meAvatar"></span><span id="meLabel"></span><span aria-hidden="true">▾</span></button>
        <div class="drop account" id="userMenu" hidden>
          <div class="info"><b id="meName"></b><span class="small" id="meRole"></span></div>
          <button type="button" class="item" id="signOutBtn">Log out</button>
        </div>
      </div>
    </header>
    <main data-viewable="list" id="view-projects">
      <div class="toolbar">
        <input id="search" type="search" placeholder="Search project number, order number, lift number, client, building…">
        <select id="kindFilter" aria-label="Project type"><option value="">All types</option><option value="PR">PR — our brands</option><option value="OM">OM — other brands</option></select>
        <select id="brandFilter" aria-label="Lift brand"><option value="">All brands</option></select>
        <select id="cityFilter" aria-label="City"><option value="">All cities</option></select>
        <select id="sortBy" aria-label="Sort">
          <option value="">Newest first</option>
          <option value="number">Project number</option>
          <option value="client">Client A–Z</option>
          <option value="lifts">Most lifts</option>
        </select>
        <button type="button" id="clearBtn">Clear</button>
        <button type="button" class="primary" id="newBtn" hidden>+ New project</button>
      </div>
      <p class="small" id="resultCount" style="margin:0 0 12px"></p>
      <div class="box"><table>
        <thead><tr><th>Project no.</th><th>Client</th><th>Building</th><th>City / area</th><th>Order numbers</th><th>Lifts</th></tr></thead>
        <tbody id="rows"></tbody>
      </table></div>
    </main>
  </div>
</div>

<div class="bg" id="modalBg" hidden></div>
<section class="modal" id="modal" hidden>
  <div class="head"><h2 id="modalTitle"></h2><div class="spacer"></div><button type="button" id="closeBtn">✕ Close</button></div>
  <div class="body">
    <div class="tabs" id="tabs" hidden></div>
    <form id="form" autocomplete="off" hidden novalidate>
      <div data-pane="main">
      <div class="section">Project</div>
      <label class="f" for="projectNumber">Project number</label><input id="projectNumber" data-f="projectNumber" placeholder="e.g. PR/26/064"><p class="small" style="margin:6px 0 0">PR/… for our brands (XIZI, Doppler, Nidec, Aura). OM/… for other brands.</p>
      <div class="section">Client</div>
      <label class="f" for="clientName">Client name</label><input id="clientName" data-f="clientName">
      <div class="grid">
        <div><label class="f" for="clientPhone">Client phone</label><input id="clientPhone" data-f="clientPhone" type="tel" placeholder="+971…"></div>
        <div><label class="f" for="clientEmail">Client email</label><input id="clientEmail" data-f="clientEmail" type="email"></div>
      </div>
      <label class="f" for="clientAddress">Client address</label><input id="clientAddress" data-f="clientAddress">
      <div class="grid">
        <div><label class="f" for="contractor">Contractor</label><input id="contractor" data-f="contractor" placeholder="Main contractor"></div>
        <div><label class="f" for="consultant">Consultant</label><input id="consultant" data-f="consultant" placeholder="Supervising consultant"></div>
      </div>
      <div class="section">Free maintenance</div>
      <div class="grid">
        <div><label class="f" for="freeMaintenanceYears">Free maintenance period</label><select id="freeMaintenanceYears" data-f="freeMaintenanceYears"><option value="0">None</option><option value="1">1 year</option><option value="2">2 years</option></select></div>
        <div><label class="f" for="freeMaintenanceStart">Starts on (handover date)</label><input id="freeMaintenanceStart" data-f="freeMaintenanceStart" type="date"></div>
      </div>
      <p class="small" style="margin:6px 0 0">The contracts department sees this on the project and plans and follows up the free visits. Leave the date empty if the handover has not happened yet.</p>
      <div class="section">Location</div>
      <label class="f" for="buildingName">Building</label><input id="buildingName" data-f="buildingName">
      <div class="grid">
        <div><label class="f" for="city">City</label><select id="city" data-f="city"><option value="">Choose city…</option>` +
  CITY_OPTIONS +
  String.raw`</select></div>
        <div><label class="f" for="area">Area</label><input id="area" data-f="area" list="areaList"><datalist id="areaList"></datalist></div>
      </div>
      <div class="section">Notes</div>
      <textarea id="notes" data-f="notes" aria-label="Notes"></textarea>
      </div>
      <div data-pane="orders" hidden>
      <div class="section">Order numbers and their lifts</div>
      <p class="small">The lift number is the Unit # the technicians write on their service reports.</p>
      <div id="orders"></div>
      <datalist id="brandList"><option value="XIZI"><option value="Doppler"><option value="Nidec"><option value="Aura"></datalist>
      <div style="margin-top:10px"><button type="button" id="addOrderBtn">+ Add another order number</button></div>
      </div>
      <div data-pane="docs" hidden>
      <div class="section">Documents — the maintenance team cannot see these</div>
      <div id="savedDocs"></div>
      <label class="dropzone" data-drop="docs"><b>Choose files</b> or drop them here — you can pick several at once<br><span class="small">Up to 20 MB each. Set the kind of document on each file.</span><input type="file" multiple data-pick="docs"></label>
      <div id="newDocs"></div>
      </div>
      <div data-pane="quote" hidden>
      <div class="section">Quotation — the maintenance team cannot see these</div>
      <div id="savedQuotes"></div>
      <label class="dropzone" data-drop="quote"><b>Choose quotation files</b> or drop them here — you can pick several at once<br><span class="small">Up to 20 MB each.</span><input type="file" multiple data-pick="quote"></label>
      <div id="newQuotes"></div>
      </div>
      <div class="formerr" id="formErr" hidden></div>
      <div class="btnrow"><button type="submit" class="primary" id="submitBtn"></button><span class="saved" id="saveState"></span></div>
    </form>
    <div id="detail" hidden></div>
  </div>
</section>
<div class="pv" id="pv" hidden><div class="card"><div class="bar"><b id="pvName"></b><button type="button" id="pvDownload">Download</button><button type="button" id="pvClose">✕ Close</button></div><div class="view" id="pvView"></div></div></div>
<div class="toast" id="toast" hidden></div>

<script>
(function () {
  var base = location.pathname.replace(/\/?$/, "/");
  var $ = function (id) { return document.getElementById(id); };
  var root = (location.pathname.match(/^.*?\/v1(?=\/|$)/) || ["/gitech-office/v1"])[0] + "/";
  var KEY = "gitech.token";
  document.querySelectorAll("[data-page]").forEach(function (a) { a.href = root + a.getAttribute("data-page"); });
  var AREAS = ` +
  JSON.stringify(UAE_AREAS) +
  String.raw`;
  var CATEGORY_OPTIONS = ` +
  JSON.stringify(CATEGORY_OPTIONS) +
  String.raw`;
  var MAX_BYTES = 20 * 1024 * 1024;
  var projects = [], me = { canEdit: false };
  // The open form: id is null until the project has been created.
  var editing = null;

  function esc(v) { return String(v === null || v === undefined ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"); }
  var toastTimer;
  function toast(msg, isErr) { var t = $("toast"); t.textContent = msg; t.className = "toast" + (isErr ? " err" : ""); t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.hidden = true; }, isErr ? 6000 : 2600); }
  function token() { return localStorage.getItem(KEY) || ""; }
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
  function find(id) { return projects.find(function (p) { return p.projectId === id; }); }

  function liftCount(p) { return p.orders.reduce(function (n, o) { return n + o.lifts.length; }, 0); }
  function brandsOf(p) {
    var out = [];
    p.orders.forEach(function (o) { o.lifts.forEach(function (l) { if (l.brand) out.push(l.brand); }); });
    return out;
  }
  // The choices are the brands and cities that are really in the projects.
  function fillFilter(id, all, values) {
    var el = $(id), was = el.value, seen = {};
    if (was) values = values.concat(was);
    values = values.filter(function (v) { var k = String(v || "").trim().toLowerCase(); if (!k || seen[k]) return false; seen[k] = true; return true; }).sort(function (a, b) { return a.localeCompare(b); });
    el.innerHTML = '<option value="">' + all + "</option>" + values.map(function (v) { return '<option value="' + esc(v) + '">' + esc(v) + "</option>"; }).join("");
    el.value = values.indexOf(was) >= 0 ? was : "";
  }
  function render() {
    fillFilter("brandFilter", "All brands", projects.reduce(function (all, p) { return all.concat(brandsOf(p)); }, []));
    fillFilter("cityFilter", "All cities", projects.map(function (p) { return p.city; }));
    var q = $("search").value.trim().toLowerCase();
    var kind = $("kindFilter").value, brand = $("brandFilter").value.toLowerCase(), city = $("cityFilter").value.toLowerCase(), sort = $("sortBy").value;
    var list = projects.filter(function (p) {
      if (kind && String(p.projectNumber).trim().toUpperCase().indexOf(kind + "/") !== 0) return false;
      if (city && String(p.city || "").trim().toLowerCase() !== city) return false;
      if (brand && !brandsOf(p).some(function (b) { return b.trim().toLowerCase() === brand; })) return false;
      if (!q) return true;
      var text = [p.projectNumber, p.clientName, p.clientPhone, p.buildingName, p.city, p.area];
      p.orders.forEach(function (o) { text.push(o.orderNumber); o.lifts.forEach(function (l) { text.push(l.liftNo, l.description, l.brand); }); });
      text = text.join(" ").toLowerCase();
      return q.split(/\s+/).every(function (w) { return text.indexOf(w) >= 0; });
    });
    if (sort === "number") list.sort(function (a, b) { return a.projectNumber.localeCompare(b.projectNumber, undefined, { numeric: true }); });
    else if (sort === "client") list.sort(function (a, b) { return String(a.clientName).localeCompare(String(b.clientName)); });
    else if (sort === "lifts") list.sort(function (a, b) { return liftCount(b) - liftCount(a); });
    else list.sort(function (a, b) { return String(b.createdAt || "").localeCompare(String(a.createdAt || "")); });
    $("resultCount").textContent = !projects.length ? "" : list.length === projects.length ? projects.length + (projects.length === 1 ? " project" : " projects") : list.length + " of " + projects.length + " projects";
    $("rows").innerHTML = list.length ? list.map(function (p) {
      return '<tr data-open="' + esc(p.projectId) + '"><td class="mono nowrap">' + esc(p.projectNumber) + "</td><td>" + esc(p.clientName) + "</td><td>" + esc(p.buildingName || "—") + "</td><td>" + esc([p.city, p.area].filter(Boolean).join(" · ") || "—") +
        '</td><td class="mono">' + p.orders.map(function (o) { return esc(o.orderNumber); }).join("<br>") + "</td><td>" + p.orders.reduce(function (n, o) { return n + o.lifts.length; }, 0) + "</td></tr>";
    }).join("") : '<tr><td colspan="6" class="empty">' + (projects.length ? "No projects match." : me.canEdit ? "No projects yet. Press New project to add the first one." : "No projects yet.") + "</td></tr>";
  }
  // The same notifications as on the person's own page: contract renewals for
  // the tender department, reports from technicians for everyone else.
  async function loadBell() {
    // The projects department has no access to reports or contracts, so nothing to fetch.
    if (me.role === "projects") return;
    var tender = me.role === "contracts";
    var res = await fetch(root + (tender ? "contracts/api/overview" : "maintenance/api/reports"), { headers: { authorization: "Bearer " + token() } });
    if (!res.ok) return;
    var r = await res.json();
    var items = tender ? r.alerts.map(function (a) { return a.message; })
      : (r.reports || []).filter(function (x) { return x.status !== "approved"; }).map(function (x) { return [x.clientName || "Client not given", x.buildingName, x.reportId].filter(Boolean).join(" · "); });
    var href = esc(root + (tender ? "contracts/" : "maintenance/#reports"));
    $("bellCount").textContent = items.length > 99 ? "99+" : items.length || "";
    $("alerts").innerHTML = items.length ? items.map(function (t) { return '<a class="item" href="' + href + '">' + esc(t) + "</a>"; }).join("") : '<div class="empty">No notifications</div>';
  }
  function setMenus(open) {
    [["bellBtn", "bellMenu"], ["userBtn", "userMenu"]].forEach(function (m) {
      $(m[1]).hidden = m[1] !== open;
      $(m[0]).setAttribute("aria-expanded", String(m[1] === open));
    });
  }
  async function refresh() {
    var r = await api("projects");
    projects = r.projects; me = r.me;
    $("meLabel").textContent = $("meName").textContent = me.name;
    $("meAvatar").textContent = me.name.trim().charAt(0).toUpperCase();
    document.querySelectorAll("[data-roles]").forEach(function (a) { a.hidden = a.getAttribute("data-roles").split(" ").indexOf(me.role) < 0; });
    $("meRole").textContent = { admin: "Admin", manager: "Manager", contracts: "Tender department", projects: "Projects department", maintenance: "Maintenance team", operations_manager: "Operation Manager" }[me.role] || "";
    loadBell().catch(function () {});
    $("newBtn").hidden = !me.canEdit;
    if (location.hash === "#new" && me.canEdit) { history.replaceState(null, "", location.pathname); openForm(null); }
    $("app").hidden = false;
    render();
  }

  // ---------------- form (Admin, Manager) ----------------
  var FIELDS = Array.prototype.slice.call(document.querySelectorAll("#form [data-f]"));
  var LIFT_FIELDS = [
    ["liftNo", "Lift number / Unit #", 'placeholder="e.g. L-1001"'],
    ["description", "Lift name / description (optional)", 'placeholder="e.g. Passenger lift"'],
    ["brand", "Lift brand", 'list="brandList" placeholder="e.g. XIZI"'],
    ["capacity", "Lift capacity (kg)", 'inputmode="decimal" placeholder="e.g. 630"'],
    ["stops", "Number of stops", 'inputmode="numeric" placeholder="e.g. 12"'],
    ["speed", "Lift speed (m/s)", 'inputmode="decimal" placeholder="e.g. 1.6"']
  ];
  function liftRow(box, l) {
    var d = document.createElement("div");
    d.className = "lift";
    d.innerHTML = '<div class="fields">' + LIFT_FIELDS.map(function (f) {
      return '<label class="f">' + f[1] + "<input " + f[2] + ' data-lift="' + f[0] + '"></label>';
    }).join("") + '</div><button type="button" class="danger" data-remove-lift>Remove this lift</button>';
    LIFT_FIELDS.forEach(function (f) { d.querySelector('[data-lift=' + f[0] + ']').value = l[f[0]] || ""; });
    box.appendChild(d);
  }
  function orderRow(o) {
    var d = document.createElement("div");
    d.className = "order";
    d.innerHTML = '<label class="f">Order number (serial number)<input data-order-no placeholder="e.g. 54317"></label><div data-lifts></div>' +
      '<div class="btnrow"><button type="button" data-add-lift>+ Add a lift to this order number</button><button type="button" class="danger" data-remove-order>Remove this order number</button></div>';
    d.querySelector("[data-order-no]").value = o.orderNumber || "";
    (o.lifts && o.lifts.length ? o.lifts : [{}]).forEach(function (l) { liftRow(d.querySelector("[data-lifts]"), l); });
    $("orders").appendChild(d);
  }
  // ---- tabs ----
  var tab = "main";
  function savedDocs() { var p = editing && editing.id ? find(editing.id) : null; return p && p.documents ? p.documents : []; }
  function countNew(box) { return $(box).children.length; }
  function setTab(name) {
    tab = name;
    document.querySelectorAll("[data-pane]").forEach(function (el) { el.hidden = el.getAttribute("data-pane") !== name; });
    document.querySelectorAll("#tabs [data-tab]").forEach(function (b) { b.className = b.getAttribute("data-tab") === name ? "on" : ""; });
  }
  function drawTabs(list) {
    $("tabs").innerHTML = list.map(function (t) {
      return '<button type="button" data-tab="' + t[0] + '">' + esc(t[1]) + (t[2] ? '<span class="n">' + t[2] + "</span>" : "") + "</button>";
    }).join("");
    $("tabs").hidden = false;
    setTab(list.some(function (t) { return t[0] === tab; }) ? tab : list[0][0]);
  }
  function editTabs() {
    var saved = savedDocs(), quotes = saved.filter(function (d) { return d.category === "Quotation"; }).length;
    var nd = countNew("newDocs"), nq = countNew("newQuotes");
    drawTabs([["main", "Main info"], ["orders", "Orders & lifts", $("orders").children.length], ["docs", "Documents", saved.length - quotes + nd], ["quote", "Quotation", quotes + nq]]);
  }

  // ---- files: preview, size, kind ----
  var MIME = { pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", bmp: "image/bmp", txt: "text/plain", csv: "text/plain" };
  function ext(name) { var m = /\.([A-Za-z0-9]+)$/.exec(name || ""); return m ? m[1].toLowerCase() : ""; }
  function sizeText(n) { return n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB"; }
  // The kind of document is guessed from the file name; the person can change it.
  function guess(name) {
    var n = String(name).toLowerCase();
    var rules = [[/quot/, "Quotation"], [/handover/, "Handover Doc"], [/sample/, "Sample Board"], [/submittal|material/, "Material Submittal"], [/finish/, "Finishes Approval"], [/payment/, "Payment Approval"], [/install/, "Installation doc"], [/3rd|third/, "3rd party Doc"], [/site/, "Site docs"], [/factory.*approv|approv.*factory/, "Factory approval"], [/drawing|dwg/, "Drawing Approval"], [/project.*approv/, "Project Approval"], [/trade|licen/, "Trade license"], [/(^|[^a-z])(id|emirates|passport)([^a-z]|$)/, "Client ID"], [/signed|contract/, "Signed Contract"]];
    for (var i = 0; i < rules.length; i++) if (rules[i][0].test(n)) return rules[i][1];
    return "Other";
  }
  var pvUrl = null, pvBlob = null, pvName = "";
  function closePreview() { $("pv").hidden = true; $("pvView").innerHTML = ""; if (pvUrl) URL.revokeObjectURL(pvUrl); pvUrl = null; pvBlob = null; }
  function preview(blob, name) {
    closePreview();
    var type = MIME[ext(name)];
    pvName = name; pvBlob = blob;
    $("pvName").textContent = name;
    var view = $("pvView");
    if (type) {
      pvUrl = URL.createObjectURL(new Blob([blob], { type: type }));
      var el = document.createElement(type.indexOf("image/") === 0 ? "img" : "iframe");
      el.src = pvUrl; el.alt = name;
      view.appendChild(el);
    } else {
      view.innerHTML = '<div class="nopv"><p>A preview of .' + esc(ext(name) || "this kind of") + ' files is not available in the browser.</p><p>Use Download to open it on your computer.</p></div>';
    }
    $("pv").hidden = false;
  }
  function saveBlob(blob, name) {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }
  // Several files at once: one row per file, each with its own kind.
  function addFiles(box, files, fixedKind) {
    Array.prototype.forEach.call(files, function (f) {
      var d = document.createElement("div");
      d.className = "docrow file";
      d._file = f;
      d.innerHTML = (fixedKind ? '<span class="pill">' + esc(fixedKind) + "</span>" : '<select aria-label="Kind of document">' + CATEGORY_OPTIONS + "</select>") +
        '<span class="name">' + esc(f.name) + '<span class="meta">' + sizeText(f.size) + ' · not saved yet</span></span><span class="exports"><button type="button" data-preview-new>Preview</button><button type="button" class="danger" data-remove-doc aria-label="Remove">✕</button></span>';
      if (!fixedKind) d.querySelector("select").value = guess(f.name);
      else d.setAttribute("data-kind", fixedKind);
      $(box).appendChild(d);
    });
    if (editing) editing.dirty = true;
    editTabs(); setTab(tab);
  }
  function savedRow(d) {
    return '<div class="docrow file"><span>' + esc(d.category) + '</span><span class="name">' + esc(d.fileName) + '<span class="meta">' + sizeText(d.size || 0) + (d.uploadedAt ? " · " + esc(String(d.uploadedAt).slice(0, 10)) : "") + '</span></span><span class="exports"><button type="button" data-preview="' + esc(d.documentId) + '" data-name="' + esc(d.fileName) + '">Preview</button><button type="button" data-download="' + esc(d.documentId) + '" data-name="' + esc(d.fileName) + '">Download</button><button type="button" class="danger" data-delete-doc="' + esc(d.documentId) + '" data-name="' + esc(d.fileName) + '">Remove</button></span></div>';
  }
  function showSavedDocs() {
    var docs = savedDocs(), quotes = docs.filter(function (d) { return d.category === "Quotation"; }), others = docs.filter(function (d) { return d.category !== "Quotation"; });
    // Documents are listed under their kind, in the order the kinds are offered.
    var kinds = ` + JSON.stringify(PROJECT_DOCUMENT_CATEGORIES) +
  String.raw`;
    $("savedDocs").innerHTML = others.length ? kinds.map(function (k) {
      var list = others.filter(function (d) { return d.category === k; });
      return list.length ? '<div class="doctype">' + esc(k) + " (" + list.length + ")</div>" + list.map(savedRow).join("") : "";
    }).join("") : '<p class="small">No documents saved yet.</p>';
    $("savedQuotes").innerHTML = quotes.length ? quotes.map(savedRow).join("") : '<p class="small">No quotations saved yet.</p>';
    if (editing) editTabs();
  }
  function formData() {
    var out = {};
    FIELDS.forEach(function (el) { out[el.getAttribute("data-f")] = el.value.trim(); });
    out.freeMaintenanceYears = Number(out.freeMaintenanceYears) || 0;
    out.orders = Array.prototype.map.call($("orders").children, function (box) {
      return {
        orderNumber: box.querySelector("[data-order-no]").value.trim(),
        lifts: Array.prototype.map.call(box.querySelectorAll(".lift"), function (row) {
          var l = {};
          LIFT_FIELDS.forEach(function (f) { l[f[0]] = row.querySelector('[data-lift=' + f[0] + ']').value.trim(); });
          return l;
        }).filter(function (l) { return LIFT_FIELDS.some(function (f) { return l[f[0]]; }); })
      };
    }).filter(function (o) { return o.orderNumber || o.lifts.length; });
    return out;
  }
  function areas() { $("areaList").innerHTML = (AREAS[$("city").value] || []).map(function (a) { return '<option value="' + esc(a) + '">'; }).join(""); }
  function openModal() { $("modal").hidden = false; $("modalBg").hidden = false; }
  function openForm(p) {
    editing = { id: p ? p.projectId : null, dirty: false, busy: false };
    var v = p || {};
    FIELDS.forEach(function (el) { el.value = v[el.getAttribute("data-f")] || (el.id === "freeMaintenanceYears" ? "0" : ""); });
    $("orders").innerHTML = "";
    (v.orders && v.orders.length ? v.orders : [{}]).forEach(orderRow);
    $("newDocs").innerHTML = ""; $("newQuotes").innerHTML = "";
    tab = "main";
    showSavedDocs();
    areas();
    $("modalTitle").textContent = p ? "Project " + p.projectNumber : "New project";
    $("submitBtn").textContent = p ? "Save changes" : "Create project";
    $("saveState").textContent = "";
    $("formErr").hidden = true;
    $("form").hidden = false; $("detail").hidden = true;
    openModal();
  }
  function closeModal() {
    if (editing && editing.busy) return;
    if (editing && editing.dirty && !confirm("Close without saving your changes to this project?")) return;
    editing = null; closePreview();
    $("modal").hidden = true; $("modalBg").hidden = true;
  }
  function base64(file) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { var s = String(r.result); resolve(s.slice(s.indexOf(",") + 1)); };
      r.onerror = function () { reject(new Error(file.name + " could not be read.")); };
      r.readAsDataURL(file);
    });
  }
  $("form").addEventListener("input", function () { if (editing) editing.dirty = true; });
  $("form").addEventListener("change", function () { if (editing) editing.dirty = true; areas(); });
  $("form").addEventListener("submit", async function (ev) {
    ev.preventDefault();
    var e = editing; if (!e || e.busy) return;
    $("formErr").hidden = true;
    var rows = Array.prototype.slice.call($("newDocs").children).concat(Array.prototype.slice.call($("newQuotes").children));
    var tooBig = null;
    rows.forEach(function (row) {
      var f = row._file;
      if (f.size > MAX_BYTES) tooBig = f.name + " is larger than 20 MB.";
      else if (!f.size) tooBig = f.name + " is empty.";
    });
    if (tooBig) { var bad = rows.find(function (r) { return r._file.size > MAX_BYTES || !r._file.size; }); setTab($("newQuotes").contains(bad) ? "quote" : "docs"); $("formErr").textContent = tooBig; $("formErr").hidden = false; return; }
    e.busy = true; $("submitBtn").disabled = true;
    var created = !e.id;
    try {
      $("saveState").textContent = "Saving…";
      var r = await api(e.id ? "projects/" + encodeURIComponent(e.id) : "projects", { data: formData() });
      e.id = r.projectId;
      for (var i = 0; i < rows.length; i++) {
        var file = rows[i]._file;
        $("saveState").textContent = "Uploading " + file.name + " (" + (i + 1) + " of " + rows.length + ")…";
        try {
          await api("projects/" + encodeURIComponent(e.id) + "/documents", { category: rows[i].getAttribute("data-kind") || rows[i].querySelector("select").value, fileName: file.name, data: await base64(file) });
        } catch (err) {
          throw new Error("The project is saved, but " + file.name + " was not uploaded: " + err.message + " Files that were uploaded are already listed; press Save again to send the rest.");
        }
        // Uploaded: a retry must not send it a second time.
        rows[i].remove();
      }
      e.dirty = false; e.busy = false;
      closeModal();
      toast(created ? "Project created. Maintenance and tender can see it now." : "Project saved");
      await refresh();
    } catch (err) {
      $("formErr").textContent = err.message; $("formErr").hidden = false;
      if (e.id) {
        $("submitBtn").textContent = "Save changes";
        await refresh().catch(function () {});
        showSavedDocs();
      }
    } finally {
      e.busy = false; $("submitBtn").disabled = false; $("saveState").textContent = "";
    }
  });

  async function fetchDoc(id) {
    var res = await fetch(base + "api/projects/" + encodeURIComponent(editing.id) + "/documents/download", { method: "POST", headers: { authorization: "Bearer " + token(), "content-type": "application/json" }, body: JSON.stringify({ documentId: id }) });
    if (res.status === 401) { showLogin(); throw new Error("Please sign in again."); }
    if (!res.ok) throw new Error("The file could not be opened (" + res.status + ").");
    return res.blob();
  }
  async function download(id, name) {
    try { saveBlob(await fetchDoc(id), name); } catch (err) { toast(err.message, true); }
  }
  async function previewSaved(id, name) {
    try { preview(await fetchDoc(id), name); } catch (err) { toast(err.message, true); }
  }

  // ---------------- read-only view (maintenance team) ----------------
  function kv(rows) {
    return '<dl class="kv">' + rows.filter(function (x) { return x[1]; }).map(function (x) { return "<dt>" + esc(x[0]) + "</dt><dd>" + esc(x[1]) + "</dd>"; }).join("") + "</dl>";
  }
  function show(p) {
    editing = null;
    tab = "main";
    $("modalTitle").textContent = "Project " + p.projectNumber;
    var main = kv([
      ["Project number", p.projectNumber], ["Client", p.clientName], ["Phone", p.clientPhone], ["Email", p.clientEmail], ["Address", p.clientAddress],
      ["Building", p.buildingName], ["City / area", [p.city, p.area].filter(Boolean).join(" · ")],
      ["Contractor", p.contractor], ["Consultant", p.consultant],
      ["Free maintenance", p.freeMaintenanceYears ? p.freeMaintenanceYears + (p.freeMaintenanceYears === 1 ? " year" : " years") + (p.freeMaintenanceStart ? " from " + p.freeMaintenanceStart : "") : ""], ["Notes", p.notes]]);
    var orders = p.orders.map(function (o) {
      return '<div class="section">Order ' + esc(o.orderNumber) + '</div><div class="box liftlist"><table><thead><tr><th>Lift</th><th>Description</th><th>Brand</th><th>Capacity (kg)</th><th>Stops</th><th>Speed (m/s)</th></tr></thead><tbody>' +
        o.lifts.map(function (l) {
          return '<tr><td class="mono">' + [l.liftNo, l.description || "—", l.brand || "—", l.capacity || "—", l.stops || "—", l.speed || "—"].map(esc).join("</td><td>") + "</td></tr>";
        }).join("") + "</tbody></table></div>";
    }).join("");
    $("detail").innerHTML = '<div data-pane="main"><div class="section">Main information</div>' + main + '</div><div data-pane="orders" hidden>' + orders + "</div>";
    $("detail").hidden = false; $("form").hidden = true;
    drawTabs([["main", "Main info"], ["orders", "Orders & lifts", p.orders.length]]);
    openModal();
  }

  document.addEventListener("click", async function (ev) {
    var t = ev.target; if (!t.closest) return;
    var el;
    if (t.closest("#bellBtn")) { setMenus($("bellMenu").hidden ? "bellMenu" : ""); return; }
    if (t.closest("#userBtn")) { setMenus($("userMenu").hidden ? "userMenu" : ""); return; }
    if (!t.closest(".drop")) setMenus("");
    if ((el = t.closest("#tabs [data-tab]"))) { setTab(el.getAttribute("data-tab")); return; }
    if ((el = t.closest("[data-open]"))) { var p = find(el.getAttribute("data-open")); if (p) (me.canEdit ? openForm : show)(p); return; }
    if (!editing || editing.busy) return;
    if (t.closest("[data-remove-lift]")) {
      var box = t.closest("[data-lifts]");
      t.closest(".lift").remove();
      if (!box.children.length) liftRow(box, {});
      editing.dirty = true; return;
    }
    if ((el = t.closest("[data-add-lift]"))) { liftRow(el.closest(".order").querySelector("[data-lifts]"), {}); return; }
    if (t.closest("[data-remove-order]")) {
      t.closest(".order").remove();
      if (!$("orders").children.length) orderRow({});
      editing.dirty = true; return;
    }
    if (t.closest("[data-remove-doc]")) { t.closest(".docrow").remove(); editTabs(); return; }
    if ((el = t.closest("[data-preview-new]"))) { var f = el.closest(".docrow")._file; preview(f, f.name); return; }
    if ((el = t.closest("[data-preview]"))) { await previewSaved(el.getAttribute("data-preview"), el.getAttribute("data-name")); return; }
    if ((el = t.closest("[data-download]"))) { await download(el.getAttribute("data-download"), el.getAttribute("data-name")); return; }
    if ((el = t.closest("[data-delete-doc]"))) {
      if (!confirm("Remove " + el.getAttribute("data-name") + " from this project?")) return;
      try {
        await api("projects/" + encodeURIComponent(editing.id) + "/documents/remove", { documentId: el.getAttribute("data-delete-doc") });
        await refresh(); showSavedDocs(); toast("Document removed");
      } catch (err) { toast(err.message, true); }
    }
  });
  $("addOrderBtn").onclick = function () { orderRow({}); };
  // Pick or drop several files at once.
  document.querySelectorAll("[data-pick]").forEach(function (input) {
    var quote = input.getAttribute("data-pick") === "quote";
    input.addEventListener("change", function () { addFiles(quote ? "newQuotes" : "newDocs", input.files, quote ? "Quotation" : ""); input.value = ""; });
  });
  document.querySelectorAll("[data-drop]").forEach(function (zone) {
    var quote = zone.getAttribute("data-drop") === "quote";
    ["dragenter", "dragover"].forEach(function (n) { zone.addEventListener(n, function (e) { e.preventDefault(); zone.classList.add("over"); }); });
    ["dragleave", "drop"].forEach(function (n) { zone.addEventListener(n, function (e) { e.preventDefault(); zone.classList.remove("over"); }); });
    zone.addEventListener("drop", function (e) { if (e.dataTransfer && e.dataTransfer.files.length) addFiles(quote ? "newQuotes" : "newDocs", e.dataTransfer.files, quote ? "Quotation" : ""); });
  });
  $("pvClose").onclick = closePreview;
  $("pvDownload").onclick = function () { if (pvBlob) saveBlob(pvBlob, pvName); };
  $("pv").addEventListener("click", function (e) { if (e.target === $("pv")) closePreview(); });
  $("newBtn").onclick = function () { openForm(null); };
  $("closeBtn").onclick = closeModal;
  $("modalBg").onclick = closeModal;
  document.addEventListener("keydown", function (e) { if (e.key !== "Escape") return; if (!$("pv").hidden) closePreview(); else if (!$("modal").hidden) closeModal(); });
  $("search").addEventListener("input", render);
  ["kindFilter", "brandFilter", "cityFilter", "sortBy"].forEach(function (id) { $(id).addEventListener("change", render); });
  $("clearBtn").onclick = function () { ["search", "kindFilter", "brandFilter", "cityFilter", "sortBy"].forEach(function (id) { $(id).value = ""; }); render(); };
  $("refreshBtn").onclick = function () { refresh().catch(function (err) { toast(err.message, true); }); };
  $("signOutBtn").onclick = function () {
    fetch(root + "api/logout", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + token() }, body: "{}" }).catch(function () {}).finally(function () { localStorage.removeItem(KEY); showLogin(); });
  };

  if (token()) refresh().catch(function (err) { if (token()) { $("app").hidden = false; toast(err.message, true); } });
  else showLogin();
  setInterval(function () { if (token() && $("modal").hidden) refresh().catch(function () {}); }, 30000);
})();
</script>
` +
  VIEW_SWITCH_HTML +
  String.raw`
</body>
</html>
`;
