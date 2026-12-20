// Task manager page (served by bot/channels/tasks.ts) for the Manager and Admin.
// It takes the contracts page's styles, like the projects page. Every value from the
// records is escaped before it is shown.

import { CONTRACTS_PAGE_HTML } from "./contracts-page.ts";
import { DASHBOARD_LOGO } from "./dashboard-logo.ts";

const BASE_STYLES = /<style>([\s\S]*?)<\/style>/.exec(CONTRACTS_PAGE_HTML)?.[1] ?? "";

export const TASKS_PAGE_HTML =
  String.raw`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>GITECH — Tasks</title>
<style>` +
  BASE_STYLES +
  String.raw`
  .stats { display:flex; gap:10px; flex-wrap:wrap; margin-bottom:12px; }
  .stats .s { border:1px solid var(--line); border-radius:12px; background:var(--panel); padding:10px 16px; min-width:110px; }
  .stats .s b { display:block; font-size:22px; }
  .stats .s span { font-size:12px; color:var(--muted); }
  .stats .s.bad b { color:#c0262c; } .stats .s.good b { color:#17703a; }
  .chips { display:flex; gap:6px; flex-wrap:wrap; align-items:center; }
  .chip { border:1px solid var(--line); border-radius:999px; padding:5px 13px; font-size:12.5px; background:var(--panel); color:var(--ink); cursor:pointer; }
  .chip.on { background:var(--brand-soft); border-color:var(--brand); color:var(--brand); font-weight:600; }
  .seg { display:flex; border:1px solid var(--line); border-radius:10px; overflow:hidden; background:var(--panel); }
  .seg button { border:0; border-radius:0; background:transparent; padding:7px 14px; font-size:12.5px; }
  .seg button.on { background:var(--grey-soft); font-weight:700; }
  .board { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:14px; align-items:start; }
  .board.one { grid-template-columns:minmax(0,1fr); }
  .col { background:var(--grey-soft); border:1px solid var(--line); border-radius:14px; padding:10px; min-height:140px; }
  .col h4 { margin:2px 4px 10px; font-size:12px; text-transform:uppercase; letter-spacing:.5px; color:var(--muted); display:flex; justify-content:space-between; }
  .tcard { background:var(--panel); border:1px solid var(--line); border-radius:12px; padding:11px 12px; margin-bottom:10px; cursor:pointer; }
  .tcard:hover { border-color:var(--brand); }
  .tcard .ttl { font-weight:700; font-size:13.5px; line-height:1.35; margin:0 0 8px; }
  .tcard .meta { display:flex; align-items:center; gap:7px; flex-wrap:wrap; font-size:12px; color:var(--muted); }
  .tcard .meta + .meta { margin-top:7px; }
  .avatar2 { width:22px; height:22px; border-radius:50%; background:var(--brand-soft); color:var(--brand); display:inline-grid; place-items:center; font-size:11px; font-weight:700; }
  .tag { display:inline-block; padding:1px 8px; border-radius:999px; font-size:11.5px; font-weight:600; background:var(--grey-soft); color:var(--muted); }
  .tag.high { background:#fff3d6; color:#8a5a00; } .tag.urgent { background:#fde5e5; color:#c0262c; }
  .tcard .remind { margin-left:auto; font-size:11.5px; padding:3px 9px; }
  .pnav { display:flex; align-items:center; gap:8px; }
  .pnav .dot { width:9px; height:9px; border-radius:3px; background:var(--brand); flex:none; }
  .pnav .n { margin-left:auto; font-size:11px; color:var(--muted); }
  .menutitle .plus { float:right; border:0; background:none; font-size:16px; line-height:1; padding:0 4px; cursor:pointer; color:var(--muted); }
  .phead { background:var(--panel); border:1px solid var(--line); border-radius:14px; padding:14px 16px; margin-bottom:14px; display:flex; gap:14px; align-items:center; flex-wrap:wrap; }
  .phead h2 { margin:0; font-size:17px; } .phead p { margin:2px 0 0; color:var(--muted); font-size:12.5px; }
  .phead .members { display:flex; margin-left:auto; align-items:center; gap:4px; }
  .phead .members .avatar2 { margin-left:-6px; border:2px solid var(--panel); width:26px; height:26px; }
  .nrow { display:block; width:100%; text-align:left; border:0; border-bottom:1px solid var(--line); border-radius:0; background:var(--panel); padding:10px 14px; font-size:12.5px; font-weight:450; cursor:pointer; white-space:normal; }
  .nrow.unread { background:var(--brand-soft); } .nrow small { display:block; color:var(--muted); margin-top:2px; font-size:11.5px; }
  #bellMenu { width:340px; max-width:90vw; max-height:70vh; overflow:auto; }
  .mlist { display:grid; grid-template-columns:1fr 1fr; gap:4px 12px; margin-top:6px; max-height:220px; overflow:auto; }
  .mlist label { display:flex; gap:8px; align-items:center; font-size:13px; font-weight:450; }
  .mlist input { width:auto; }
  .col.over { border-color:var(--brand); background:var(--brand-soft); }
  .tcard[draggable="true"] { cursor:grab; }
  .empty-col { color:var(--muted); font-size:12.5px; text-align:center; padding:18px 6px; }
  @media (max-width:900px) { .board { grid-template-columns:minmax(0,1fr); } }
  .conn { display:flex; gap:8px; flex-wrap:wrap; margin-bottom:14px; }
  .conn .c { border:1px solid var(--line); border-radius:10px; padding:8px 12px; background:var(--panel); font-size:12.5px; }
  .conn .c b { display:block; font-size:11px; color:var(--muted); text-transform:uppercase; letter-spacing:.5px; }
  .conn .ok { border-color:#9bd5b0; } .conn .bad { border-color:#f0b4b4; background:#fff6f6; }
  .st-open { background:#e8eefc; color:#2a4fb5; } .st-in_progress { background:#fff3d6; color:#8a5a00; }
  .st-done { background:#dff5e6; color:#17703a; } .st-closed, .st-cancelled { background:var(--grey-soft); color:var(--muted); }
  .late { color:#c0262c; font-weight:700; }
  tr.row { cursor:pointer; } tr.row:hover td { background:var(--grey-soft); }
  .tl { margin-top:14px; border-left:2px solid var(--line); padding-left:14px; }
  .tl .ev { margin-bottom:14px; position:relative; }
  .tl .ev::before { content:""; position:absolute; left:-20px; top:5px; width:10px; height:10px; border-radius:50%; background:var(--line); }
  .tl .ev.reply::before { background:var(--brand); }
  .tl .when { color:var(--muted); font-size:11.5px; }
  .tl .txt { white-space:pre-wrap; margin-top:2px; }
  .files { display:flex; gap:6px; flex-wrap:wrap; margin-top:6px; }
  .files button { font-size:12px; }
  .errtxt { color:#c0262c; font-size:12.5px; margin-top:8px; }
  textarea { width:100%; min-height:90px; font:inherit; padding:10px 12px; border:1px solid var(--line); border-radius:10px; }
</style>
</head>
<body>
<div class="app" id="app" hidden>
  <aside class="side">
    <img src="` +
  DASHBOARD_LOGO +
  String.raw`" alt="GITECH">
    <div class="dept">TASKS</div>
    <button type="button" class="nav on" data-scope="all">All tasks</button>
    <button type="button" class="nav" data-scope="mine">My tasks</button>
    <div class="menutitle">Projects <button type="button" class="plus" id="newProjectBtn" aria-label="New project">+</button></div>
    <div id="projectNav"></div>
    <div class="menutitle">Pages</div>
    <a class="nav" id="homeLink">My page</a>
    <a class="nav" data-page="" data-roles="admin manager">Main dashboard</a>
    <a class="nav" data-page="maintenance/" data-roles="admin manager">Maintenance team</a>
    <a class="nav" data-page="contracts/" data-roles="admin manager">Contracts</a>
    <a class="nav" data-page="projects/" data-roles="admin manager">Projects</a>
  </aside>
  <div>
    <header class="top">
      <div><h1>Tasks</h1><div class="sub" id="subLine">Your tasks and the ones you gave. Drag a card to move it to another stage.</div></div>
      <div class="spacer"></div>
      <button type="button" id="checkBtn">Check mail now</button>
      <button type="button" id="refreshBtn">Refresh</button>
      <div class="menuwrap">
        <button type="button" class="bell" id="bellBtn" aria-label="Notifications" aria-expanded="false"><svg viewBox="0 0 24 24"><path d="M18 9a6 6 0 0 0-12 0c0 7-2.5 8-2.5 8h17S18 16 18 9M10 21a2.2 2.2 0 0 0 4 0"/></svg><span class="count" id="bellCount"></span></button>
        <div class="drop notes" id="bellMenu" hidden><div class="title" style="display:flex;justify-content:space-between;align-items:center">Notifications <button type="button" id="readAllBtn" style="font-size:11.5px;padding:2px 8px">Mark all read</button></div><div id="noteList"></div></div>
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
      <div id="projHead"></div>
      <div class="stats" id="stats"></div>
      <div class="conn" id="conn"></div>
      <div class="toolbar">
        <input id="search" type="search" placeholder="Search tasks or employees…">
        <div class="chips" id="chips">
          <button type="button" class="chip on" data-f="active">Active</button><button type="button" class="chip" data-f="done">To check</button><button type="button" class="chip" data-f="overdue">Overdue</button><button type="button" class="chip" data-f="urgent">Urgent</button><button type="button" class="chip" data-f="closed">Closed</button>
        </div>
        <div class="seg" id="seg"><button type="button" class="on" data-v="board">Board</button><button type="button" data-v="list">List</button></div>
        <button type="button" class="primary" id="newBtn">+ New task</button>
      </div>
      <div id="area">
        <div class="board" id="board"></div>
        <div class="box" id="listBox" hidden><table>
          <thead><tr><th>Task</th><th>Title</th><th>Employee</th><th>Due</th><th>Priority</th><th>Stage</th><th>Last update</th><th></th></tr></thead>
          <tbody id="rows"></tbody>
        </table></div>
      </div>
    </main>
  </div>
</div>

<div class="bg" id="modalBg" hidden></div>
<section class="modal" id="modal" hidden>
  <div class="head"><h2 id="modalTitle"></h2><div class="spacer"></div><button type="button" id="closeBtn">✕ Close</button></div>
  <div class="body">
    <form id="form" autocomplete="off" novalidate hidden>
      <label class="f" for="title">What must be done</label><input id="title" placeholder="e.g. Send the signed handover form for Tower A">
      <label class="f" for="description">Details (optional)</label><textarea id="description"></textarea>
      <div class="grid">
        <div style="grid-column:1/-1"><label class="f" for="assignee">Give it to</label><select id="assignee"></select>
          <p class="small" id="assigneeHint" style="margin:6px 0 0"></p></div>
        <div id="otherBox" hidden><label class="f" for="assigneeName">Name</label><input id="assigneeName"></div>
        <div id="otherBox2" hidden><label class="f" for="assigneePhone">WhatsApp number</label><input id="assigneePhone" type="tel" placeholder="9715XXXXXXXX"></div>
        <div><label class="f" for="dueDate">Due date</label><input id="dueDate" type="date"></div>
        <div><label class="f" for="priority">Priority</label><select id="priority"><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option></select></div>
        <div><label class="f" for="sendVia">Send it by</label><select id="sendVia"></select></div>
        <div><label class="f" for="taskProject">Project</label><select id="taskProject"></select></div>
      </div>
      <p class="small" id="formHint" style="margin:10px 0 0">The employee gets the task on WhatsApp. When they reply (photos and files too), this task updates and you get a WhatsApp message.</p>
      <div class="errtxt" id="formErr" hidden></div>
      <div class="btnrow"><button type="submit" class="primary" id="saveBtn">Create and send the task</button><button type="button" id="cancelBtn">Cancel</button></div>
    </form>
    <form id="projForm" autocomplete="off" novalidate hidden>
      <label class="f" for="pName">Project name</label><input id="pName" placeholder="e.g. Office move">
      <label class="f" for="pDesc">What is it about (optional)</label><textarea id="pDesc" style="min-height:60px"></textarea>
      <label class="f">Who is in this project</label><div class="mlist" id="pMembers"></div>
      <p class="small" style="margin:8px 0 0">Everyone in a project sees all its tasks and can move them.</p>
      <div class="errtxt" id="pErr" hidden></div>
      <div class="btnrow"><button type="submit" class="primary" id="pSave">Save project</button><button type="button" id="pCancel">Cancel</button><button type="button" id="pArchive" hidden>Archive project</button></div>
    </form>
    <div id="detail" hidden></div>
  </div>
</section>
<div class="toast" id="toast" hidden></div>

<script>
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var root = (location.pathname.match(/^.*?\/v1(?=\/|$)/) || ["/gitech-office/v1"])[0] + "/";
  var base = location.pathname.replace(/\/?$/, "/");
  var KEY = "gitech.token";
  document.querySelectorAll("[data-page]").forEach(function (a) { a.href = root + a.getAttribute("data-page"); });
  var tasks = [], conn = null, employees = [], me = { boss: false }, projects = [], notes = { unread: 0, items: [] }, openId = null;
  var scope = localStorage.getItem("gitech.tasks.scope") || "all";
  var LABEL = { open: "Open", in_progress: "In progress", done: "Done — to check", closed: "Closed", cancelled: "Cancelled" };
  var PRIORITY = { normal: "Normal", high: "High", urgent: "Urgent" };

  function esc(v) { return String(v === null || v === undefined ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"); }
  var toastTimer;
  function toast(msg, isErr) { var t = $("toast"); t.textContent = msg; t.className = "toast" + (isErr ? " err" : ""); t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.hidden = true; }, isErr ? 6000 : 2600); }
  function token() { return localStorage.getItem(KEY) || localStorage.getItem("gitech.techToken") || ""; }
  function showLogin() { location.replace(root + "login"); }
  function today() { var d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function stamp(iso) { var d = new Date(iso); return isNaN(d) ? "" : d.toLocaleString([], { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }); }
  async function api(path, body) {
    var opts = { headers: { authorization: "Bearer " + token() } };
    if (body !== undefined) { opts.method = "POST"; opts.headers["content-type"] = "application/json"; opts.body = JSON.stringify(body); }
    var res = await fetch(base + "api/" + path, opts);
    if (res.status === 401) { showLogin(); throw new Error("Please sign in again."); }
    var r = await res.json().catch(function () { return { ok: false, error: "Server error (" + res.status + ")" }; });
    if (!r.ok) throw new Error(typeof r.error === "string" ? r.error : "Not saved (" + res.status + ")");
    return r;
  }
  function find(id) { return tasks.find(function (t) { return t.taskId === id; }); }
  function late(t) { return !!t.dueDate && t.dueDate < today() && (t.status === "open" || t.status === "in_progress"); }
  function lastReply(t) { for (var i = t.events.length - 1; i >= 0; i--) if (t.events[i].kind.indexOf("reply") === 0) return t.events[i]; return null; }

  function inScope(t) { return scope === "all" ? true : scope === "mine" ? t.assigneeUsername === me.username : t.projectId === scope; }
  function projectName(id) { var p = projects.find(function (x) { return x.projectId === id; }); return p ? p.name : ""; }
  function renderNav() {
    Array.prototype.forEach.call(document.querySelectorAll("[data-scope]"), function (b) { b.className = "nav" + (b.getAttribute("data-scope") === scope ? " on" : ""); });
    $("projectNav").innerHTML = projects.filter(function (p) { return !p.archived; }).map(function (p) {
      var n = tasks.filter(function (t) { return t.projectId === p.projectId && t.status !== "closed" && t.status !== "cancelled"; }).length;
      return '<button type="button" class="nav pnav' + (p.projectId === scope ? " on" : "") + '" data-scope="' + esc(p.projectId) + '"><span class="dot"></span>' + esc(p.name) + '<span class="n">' + n + "</span></button>";
    }).join("") || '<div class="small" style="padding:4px 12px">No projects yet. Press + to make one.</div>';
    var p = projects.find(function (x) { return x.projectId === scope; });
    if (!p) { $("projHead").innerHTML = ""; return; }
    $("projHead").innerHTML = '<div class="phead"><div><h2>' + esc(p.name) + "</h2>" + (p.description ? "<p>" + esc(p.description) + "</p>" : "") + "<p>Owner: " + esc(p.ownerName) + "</p></div>" +
      '<div class="members">' + p.members.map(function (u) { var e = employees.find(function (x) { return x.username === u; }); var nm = e ? e.name : u; return '<span class="avatar2" title="' + esc(nm) + '">' + esc(nm.trim().charAt(0).toUpperCase()) + "</span>"; }).join("") + "</div>" +
      (p.canEdit ? '<button type="button" id="editProjectBtn">Edit project</button>' : "") + "</div>";
  }
  function renderBell() {
    $("bellCount").textContent = notes.unread ? String(notes.unread) : "";
    $("noteList").innerHTML = notes.items.length ? notes.items.map(function (n) { return '<button type="button" class="nrow' + (n.read ? "" : " unread") + '" data-note="' + esc(n.noteId) + '" data-task="' + esc(n.taskId || "") + '">' + esc(n.text) + "<small>" + esc(stamp(n.at)) + "</small></button>"; }).join("") : '<div class="empty" style="padding:14px">No notifications.</div>';
  }
  function renderStats() {
    var n = function (f) { return tasks.filter(inScope).filter(f).length; };
    function s(cls, num, text) { return '<div class="s ' + cls + '"><b>' + num + "</b><span>" + text + "</span></div>"; }
    $("stats").innerHTML =
      s("", n(function (t) { return t.status === "open"; }), "Not started") +
      s("", n(function (t) { return t.status === "in_progress"; }), "In progress") +
      s("good", n(function (t) { return t.status === "done"; }), "Done — to check") +
      s(n(late) ? "bad" : "", n(late), "Overdue") +
      s("", n(function (t) { return t.status === "closed"; }), "Closed");
  }
  function renderConn() {
    if (!conn) { $("conn").innerHTML = ""; return; }
    var wa = conn.whatsapp === "connected";
    function c(ok, name, text) { return '<div class="c ' + (ok ? "ok" : "bad") + '"><b>' + name + "</b>" + esc(text) + "</div>"; }
    $("conn").innerHTML =
      c(true, "Outlook mailbox", conn.mail ? conn.mailbox : "Paused — tasks go by WhatsApp only") +
      c(conn.managerWhatsapp && wa, "WhatsApp to manager", !conn.managerWhatsapp ? "Manager number not set (TASKS_MANAGER_WHATSAPP)" : wa ? "Linked as " + conn.whatsappNumber : "Office number not linked yet — alerts wait and are sent once it is");
  }
  var filter = "active", view = localStorage.getItem("gitech.tasks.view") === "list" ? "list" : "board";
  function matches(t) {
    if (!inScope(t)) return false;
    var closed = t.status === "closed" || t.status === "cancelled";
    if (filter === "closed") return closed;
    if (closed) return false;
    if (filter === "done") return t.status === "done";
    if (filter === "overdue") return late(t);
    if (filter === "urgent") return t.priority === "urgent" || t.priority === "high";
    return true;
  }
  function files(t) { return t.events.reduce(function (n, e) { return n + e.attachments.length; }, 0); }
  function card(t) {
    var r = lastReply(t), n = files(t), canRemind = t.canManage && (t.status === "open" || t.status === "in_progress");
    return '<div class="tcard" draggable="true" data-id="' + esc(t.taskId) + '"><p class="ttl">' + esc(t.title) + '</p>' +
      '<div class="meta"><span class="avatar2">' + esc(t.assigneeName.trim().charAt(0).toUpperCase()) + "</span><span>" + esc(t.assigneeName) + "</span></div>" +
      '<div class="meta">' + (t.priority !== "normal" ? '<span class="tag ' + esc(t.priority) + '">' + esc(PRIORITY[t.priority]) + "</span>" : "") +
      (t.dueDate ? '<span class="' + (late(t) ? "late" : "") + '">Due ' + esc(t.dueDate) + "</span>" : "") +
      (t.projectId && !projects.some(function (p) { return p.projectId === scope; }) ? '<span class="tag">' + esc(projectName(t.projectId)) + "</span>" : "") +
      (n ? "<span>📎 " + n + "</span>" : "") + (r ? "<span>" + esc(stamp(r.at)) + "</span>" : "") +
      (canRemind ? '<button type="button" class="remind" data-remind="' + esc(t.taskId) + '">Remind</button>' : "") + "</div></div>";
  }
  function render() {
    renderConn(); renderNav(); renderBell(); renderStats();
    var q = $("search").value.trim().toLowerCase();
    var list = tasks.filter(function (t) {
      if (!matches(t)) return false;
      if (!q) return true;
      var text = [t.taskId, t.title, t.assigneeName, t.assigneeEmail].join(" ").toLowerCase();
      return q.split(/\s+/).every(function (w) { return text.indexOf(w) >= 0; });
    });
    $("board").hidden = view !== "board"; $("listBox").hidden = view !== "list";
    Array.prototype.forEach.call($("seg").querySelectorAll("button"), function (b) { b.className = b.getAttribute("data-v") === view ? "on" : ""; });
    Array.prototype.forEach.call($("chips").querySelectorAll(".chip"), function (b) { b.className = "chip" + (b.getAttribute("data-f") === filter ? " on" : ""); });
    if (view === "board") {
      var cols = filter === "closed" ? [["closed", "Closed and cancelled", list]] : [
        ["open", "Not started", list.filter(function (t) { return t.status === "open"; })],
        ["in_progress", "In progress", list.filter(function (t) { return t.status === "in_progress"; })],
        ["done", "Done — to check", list.filter(function (t) { return t.status === "done"; })]];
      $("board").className = "board" + (filter === "closed" ? " one" : "");
      $("board").innerHTML = cols.map(function (c) {
        return '<div class="col" data-col="' + c[0] + '"><h4><span>' + c[1] + "</span><span>" + c[2].length + "</span></h4>" + (c[2].length ? c[2].map(card).join("") : '<div class="empty-col">Nothing here</div>') + "</div>";
      }).join("");
    }
    $("rows").innerHTML = list.length ? list.map(function (t) {
      var r = lastReply(t);
      return '<tr class="row" data-id="' + esc(t.taskId) + '"><td>' + esc(t.taskId) + "</td><td><b>" + esc(t.title) + "</b></td><td>" + esc(t.assigneeName) +
        "</td><td" + (late(t) ? ' class="late"' : "") + ">" + esc(t.dueDate || "—") + "</td><td>" + esc(PRIORITY[t.priority]) +
        '</td><td><span class="pill st-' + esc(t.status) + '">' + esc(LABEL[t.status]) + "</span></td><td>" + (r ? esc(stamp(r.at)) + (r.attachments.length ? " 📎" + r.attachments.length : "") : '<span class="small">no reply yet</span>') + "</td><td>" + (t.canManage && (t.status === "open" || t.status === "in_progress") ? '<button type="button" data-remind="' + esc(t.taskId) + '">Remind</button>' : "") + "</td></tr>";
    }).join("") : '<tr><td colspan="8" class="empty">No tasks here.</td></tr>';
  }
  async function refresh() {
    var r = await api("tasks");
    tasks = r.tasks; conn = r.connections; employees = r.employees || []; me = r.me; projects = r.projects || []; notes = r.notifications || notes;
    if (scope !== "all" && scope !== "mine" && !projects.some(function (p) { return p.projectId === scope; })) scope = "all";
    $("meLabel").textContent = $("meName").textContent = r.me.name;
    $("meAvatar").textContent = r.me.name.trim().charAt(0).toUpperCase();
    $("meRole").textContent = { admin: "Admin", manager: "Manager", technician: "Technician", maintenance: "Maintenance team", operations_manager: "Operation Manager", contracts: "Contracts department", projects: "Projects department" }[r.me.role] || "";
    $("checkBtn").hidden = !me.boss;
    var HOME = { admin: "", manager: "", maintenance: "maintenance/", operations_manager: "maintenance/", contracts: "contracts/", projects: "projects/", technician: "technician/" };
    $("homeLink").href = root + (HOME[me.role] || ""); $("homeLink").textContent = me.boss ? "Main dashboard" : "My department page";
    document.querySelectorAll("[data-roles]").forEach(function (a) { a.hidden = a.getAttribute("data-roles").split(" ").indexOf(me.role) < 0; });
    if (me.boss) $("homeLink").hidden = true;
    $("app").hidden = false;
    render();
    if (openId && !$("modal").hidden && !$("detail").hidden) showDetail(openId);
  }

  function openModal(title) { $("modalTitle").textContent = title; $("modal").hidden = false; $("modalBg").hidden = false; }
  function closeModal() { $("modal").hidden = true; $("modalBg").hidden = true; openId = null; }
  var ROLE = { technician: "Technician", maintenance: "Maintenance team", operations_manager: "Operation Manager", contracts: "Contracts", projects: "Projects", admin: "Admin", manager: "Manager" };
  function fillAssignees() {
    $("assignee").innerHTML = '<option value="">Choose an employee…</option>' +
      employees.map(function (u) { return '<option value="' + esc(u.username) + '">' + esc(u.name) + " — " + esc(ROLE[u.role] || u.role) + (u.phone ? "" : " (no WhatsApp number)") + "</option>"; }).join("") +
      (me.boss ? '<option value="__other">Someone else (type the number)…</option>' : "");
    showAssignee();
  }
  function showAssignee() {
    var v = $("assignee").value, other = v === "__other", u = employees.find(function (x) { return x.username === v; });
    $("otherBox").hidden = $("otherBox2").hidden = !other;
    $("assigneeHint").textContent = u ? (u.phone ? "The task goes to " + u.name + " on WhatsApp." + (me.boss ? " (+" + u.phone + ")" : "") : "This account has no WhatsApp number. Ask the Admin to add it under Users (WhatsApp button).") : "";
    $("assigneeHint").className = "small" + (u && !u.phone ? " late" : "");
  }
  $("assignee").addEventListener("change", showAssignee);
  function openForm() {
    fillAssignees(); $("assigneeName").value = ""; $("assigneePhone").value = "";
    ["title", "description", "dueDate"].forEach(function (id) { $(id).value = ""; });
    $("priority").value = "normal"; $("formErr").hidden = true;
    $("sendVia").innerHTML = '<option value="whatsapp">WhatsApp</option>' + (conn && conn.mail ? '<option value="email">Email (Outlook)</option><option value="both">WhatsApp and email</option>' : "");
    $("sendVia").parentNode.hidden = !(conn && conn.mail);
    $("taskProject").innerHTML = '<option value="">No project</option>' + projects.filter(function (p) { return !p.archived; }).map(function (p) { return '<option value="' + esc(p.projectId) + '">' + esc(p.name) + "</option>"; }).join("");
    $("taskProject").value = projects.some(function (p) { return p.projectId === scope; }) ? scope : "";
    $("projForm").hidden = true; $("form").hidden = false; $("detail").hidden = true; openModal("New task"); $("title").focus();
  }
  function showDetail(id) {
    var t = find(id); if (!t) { closeModal(); return; }
    openId = id; $("form").hidden = true; $("projForm").hidden = true; $("detail").hidden = false;
    $("modalTitle").textContent = t.taskId + " · " + t.title;
    var events = t.events.slice().reverse().map(function (e) {
      var isReply = e.kind.indexOf("reply") === 0;
      var files = e.attachments.map(function (a) { return '<button type="button" data-file="' + esc(a.fileId) + '" data-name="' + esc(a.fileName) + '">⬇ ' + esc(a.fileName) + " (" + Math.max(1, Math.round(a.size / 1024)) + " KB)</button>"; }).join("");
      var how = e.kind === "reply_email" ? " · by email" : e.kind === "reply_whatsapp" ? " · on WhatsApp" : e.kind === "reply_link" ? " · on the task page" : e.kind === "note" ? " · note (only you)" : "";
      return '<div class="ev ' + (isReply ? "reply" : "") + '"><div class="when"><b>' + esc(e.by) + "</b>" + how + " · " + esc(stamp(e.at)) + '</div><div class="txt">' + esc(e.text) + "</div>" + (files ? '<div class="files">' + files + "</div>" : "") + "</div>";
    }).join("");
    var s = t.status, buttons = "", m = t.canManage, openish = s === "open" || s === "in_progress";
    if (m && s === "done") buttons += '<button type="button" class="primary" data-set="closed">✓ Accept and close</button><button type="button" data-set="in_progress">Send back (not finished)</button>';
    if (m && openish) buttons += '<button type="button" class="primary" data-remind="' + esc(t.taskId) + '">Remind the employee</button><button type="button" data-set="closed">Close</button><button type="button" data-set="cancelled">Cancel task</button>';
    if (m && (s === "closed" || s === "cancelled")) buttons += '<button type="button" data-set="open">Reopen</button>';
    if (m && t.assigneePhone || m && t.assigneeEmail) buttons += '<button type="button" data-resend="1">Send it again</button>';
    var stages = s === "closed" || s === "cancelled" ? "" :
      '<div class="btnrow" style="margin-top:12px"><span class="small">Move to:</span>' +
      [["open", "Not started"], ["in_progress", "In progress"], ["done", "Done"]].map(function (x) { return '<button type="button" data-stage="' + x[0] + '"' + (s === x[0] ? ' class="primary"' : "") + ">" + x[1] + "</button>"; }).join("") + "</div>";
    var reply = (t.isAssignee || me.boss) && openish || (t.isAssignee && s === "done") ?
      '<label class="f" for="replyText">Write back, with proof</label><textarea id="replyText" style="min-height:70px" placeholder="What did you do? Any problem?"></textarea>' +
      '<div class="btnrow" style="margin-top:8px"><input type="file" id="replyFiles" multiple style="max-width:260px"><label style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="replyDone" style="width:auto"> The work is finished</label><button type="button" id="replyBtn">Send</button></div><div class="small" id="replyMsg"></div>' : "";
    var who = '<b>' + esc(t.assigneeName) + "</b>" + (t.assigneeEmail ? " · " + esc(t.assigneeEmail) : "");
    var delivery = m ? '<p class="small" style="margin:8px 0 0">' + (t.assigneePhone ? (t.waSentAt ? "Sent on WhatsApp " + esc(stamp(t.waSentAt)) : "Not sent on WhatsApp yet") + " (+" + esc(t.assigneePhone) + ")" : "No WhatsApp number") + (t.assigneeEmail && conn && conn.mail ? " · " + (t.mailSentAt ? "Emailed " + esc(stamp(t.mailSentAt)) : "Email not sent") : "") + (t.link ? ' · <a href="' + esc(t.link) + '" target="_blank" rel="noopener">employee task page</a>' : "") + "</p>" +
      (t.waError ? '<div class="errtxt">WhatsApp problem: ' + esc(t.waError) + "</div>" : "") + (t.mailError && conn && conn.mail ? '<div class="errtxt">Email problem: ' + esc(t.mailError) + "</div>" : "") : "";
    $("detail").innerHTML =
      '<div class="btnrow" style="margin-top:0"><span class="pill st-' + esc(s) + '">' + esc(LABEL[s]) + "</span><span>" + esc(PRIORITY[t.priority]) + " priority</span>" +
      (t.dueDate ? '<span class="' + (late(t) ? "late" : "") + '">Due ' + esc(t.dueDate) + "</span>" : "") + "</div>" +
      '<p style="margin:12px 0 0">For ' + who + ' · given by ' + esc(t.createdBy.name) + "</p>" +
      (t.description ? '<p style="white-space:pre-wrap;margin:8px 0 0">' + esc(t.description) + "</p>" : "") + delivery +
      stages + (buttons ? '<div class="btnrow">' + buttons + "</div>" : "") + reply +
      (m ? '<label class="f" for="noteText">Add a note (the employee does not see it)</label><textarea id="noteText" style="min-height:60px"></textarea><div class="btnrow" style="margin-top:8px"><button type="button" id="noteBtn">Save note</button></div>' : "") +
      '<div class="tl">' + events + "</div>";
  }
  function toBase64(file) {
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () { resolve(String(fr.result).split(",")[1] || ""); };
      fr.onerror = function () { reject(new Error(file.name + " could not be read")); };
      fr.readAsDataURL(file);
    });
  }
  async function moveTask(id, stage) {
    var t = find(id); if (!t || t.status === stage) return;
    try { await api("tasks/" + encodeURIComponent(id) + "/stage", { stage: stage }); await refresh(); toast("Moved to " + LABEL[stage]); }
    catch (err) { toast(err.message, true); }
  }
  async function download(taskId, fileId, name) {
    var res = await fetch(base + "api/tasks/" + encodeURIComponent(taskId) + "/files/download", { method: "POST", headers: { authorization: "Bearer " + token(), "content-type": "application/json" }, body: JSON.stringify({ fileId: fileId }) });
    if (!res.ok) throw new Error("The file could not be downloaded.");
    var url = URL.createObjectURL(await res.blob()), a = document.createElement("a");
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  async function remind(id) {
    try { var r = await api("tasks/" + encodeURIComponent(id) + "/remind", {}); await refresh(); toast("Reminder sent by " + r.how); }
    catch (err) { toast(err.message, true); }
  }
  $("area").addEventListener("click", function (e) { var rb = e.target.closest("[data-remind]"); if (rb) { remind(rb.getAttribute("data-remind")); return; } var tr = e.target.closest("[data-id]"); if (tr) { showDetail(tr.getAttribute("data-id")); openModal($("modalTitle").textContent); } });
  // Drag and drop: any task the person can see can be moved to another stage.
  var dragId = "";
  $("board").addEventListener("dragstart", function (e) { var c = e.target.closest(".tcard"); if (!c) return; dragId = c.getAttribute("data-id"); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", dragId); c.style.opacity = ".5"; });
  $("board").addEventListener("dragend", function (e) { var c = e.target.closest(".tcard"); if (c) c.style.opacity = ""; Array.prototype.forEach.call(document.querySelectorAll(".col.over"), function (x) { x.classList.remove("over"); }); });
  $("board").addEventListener("dragover", function (e) { var col = e.target.closest(".col[data-col]"); if (!col) return; e.preventDefault(); e.dataTransfer.dropEffect = "move"; Array.prototype.forEach.call(document.querySelectorAll(".col.over"), function (x) { if (x !== col) x.classList.remove("over"); }); col.classList.add("over"); });
  $("board").addEventListener("drop", function (e) { var col = e.target.closest(".col[data-col]"); if (!col) return; e.preventDefault(); col.classList.remove("over"); var id = dragId || e.dataTransfer.getData("text/plain"); dragId = ""; if (id) moveTask(id, col.getAttribute("data-col")); });
  $("detail").addEventListener("click", async function (e) {
    var el, t = find(openId); if (!t) return;
    try {
      if ((el = e.target.closest("[data-remind]"))) { await remind(el.getAttribute("data-remind")); }
      else if ((el = e.target.closest("[data-stage]"))) { await moveTask(t.taskId, el.getAttribute("data-stage")); }
      else if (e.target.closest("#replyBtn")) {
        var text = $("replyText").value.trim(), picked = Array.prototype.slice.call($("replyFiles").files), done = $("replyDone").checked;
        if (!text && !picked.length && !done) { $("replyMsg").textContent = "Write a message or add a file first."; return; }
        if (picked.some(function (f) { return f.size > 20 * 1024 * 1024; })) { $("replyMsg").textContent = "A file is larger than 20 MB."; return; }
        $("replyBtn").disabled = true; $("replyMsg").textContent = "Sending…";
        var sendFiles = [];
        for (var i = 0; i < picked.length; i++) sendFiles.push({ fileName: picked[i].name, data: await toBase64(picked[i]) });
        try { await api("tasks/" + encodeURIComponent(t.taskId) + "/reply", { text: text, done: done, files: sendFiles }); await refresh(); toast("Sent. The manager has been told."); }
        catch (err) { $("replyMsg").textContent = err.message; var rb = $("replyBtn"); if (rb) rb.disabled = false; }
      }
      else if ((el = e.target.closest("[data-file]"))) await download(t.taskId, el.getAttribute("data-file"), el.getAttribute("data-name"));
      else if ((el = e.target.closest("[data-set]"))) {
        var next = el.getAttribute("data-set");
        if ((next === "cancelled" || next === "closed") && !confirm((next === "closed" ? "Close " : "Cancel ") + t.taskId + "?")) return;
        await api("tasks/" + encodeURIComponent(t.taskId) + "/status", { status: next }); await refresh(); toast("Saved");
      } else if (e.target.closest("[data-resend]")) { await api("tasks/" + encodeURIComponent(t.taskId) + "/resend", {}); await refresh(); toast("Sent again"); }
      else if (e.target.closest("#noteBtn")) {
        var text = $("noteText").value; if (!text.trim()) return;
        await api("tasks/" + encodeURIComponent(t.taskId) + "/note", { text: text }); await refresh(); toast("Note saved");
      }
    } catch (err) { toast(err.message, true); }
  });
  $("form").addEventListener("submit", async function (e) {
    e.preventDefault(); $("formErr").hidden = true; $("saveBtn").disabled = true;
    try {
      var r = await api("tasks", { title: $("title").value, description: $("description").value, assigneeUsername: $("assignee").value === "__other" ? "" : $("assignee").value, assigneeName: $("assigneeName").value, assigneePhone: $("assigneePhone").value, dueDate: $("dueDate").value, priority: $("priority").value, sendVia: $("sendVia").value, projectId: $("taskProject").value });
      await refresh(); showDetail(r.task.taskId); toast(r.task.waSentAt ? "Task created and sent on WhatsApp" : "Task created. It is sent to the employee within a few minutes.");
    } catch (err) { $("formErr").textContent = err.message; $("formErr").hidden = false; }
    $("saveBtn").disabled = false;
  });
  $("newBtn").onclick = openForm;
  $("cancelBtn").onclick = closeModal; $("closeBtn").onclick = closeModal; $("modalBg").onclick = closeModal;
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !$("modal").hidden) closeModal(); });
  $("search").addEventListener("input", render);
  $("chips").addEventListener("click", function (e) { var b = e.target.closest("[data-f]"); if (b) { filter = b.getAttribute("data-f"); render(); } });
  $("seg").addEventListener("click", function (e) { var b = e.target.closest("[data-v]"); if (b) { view = b.getAttribute("data-v"); localStorage.setItem("gitech.tasks.view", view); render(); } });
  $("refreshBtn").onclick = function () { refresh().catch(function (err) { toast(err.message, true); }); };
  $("checkBtn").onclick = async function () {
    $("checkBtn").disabled = true;
    try {
      var r = await api("check-mail", {}); await refresh();
      toast(r.mailError ? "Mailbox problem: " + r.mailError : r.repliesAdded + " new repl" + (r.repliesAdded === 1 ? "y" : "ies") + " found", !!r.mailError);
    } catch (err) { toast(err.message, true); }
    $("checkBtn").disabled = false;
  };
  $("userBtn").onclick = function () { var h = $("userMenu").hidden; $("userMenu").hidden = !h; $("userBtn").setAttribute("aria-expanded", String(h)); };
  $("signOutBtn").onclick = function () {
    fetch(root + "api/logout", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + token() }, body: "{}" }).catch(function () {}).finally(function () { localStorage.removeItem(KEY); showLogin(); });
  };
  // ---------------- projects, scope and the bell ----------------
  var editingProject = null;
  function openProjectForm(p) {
    editingProject = p || null; $("pErr").hidden = true;
    $("pName").value = p ? p.name : ""; $("pDesc").value = p ? p.description : "";
    $("pMembers").innerHTML = employees.filter(function (u) { return u.username !== me.username || false; }).map(function (u) {
      return '<label><input type="checkbox" value="' + esc(u.username) + '"' + (p && p.members.indexOf(u.username) >= 0 ? " checked" : "") + ">" + esc(u.name) + "</label>";
    }).join("");
    $("pArchive").hidden = !p; $("pSave").textContent = p ? "Save project" : "Create project";
    $("form").hidden = true; $("detail").hidden = true; $("projForm").hidden = false; openModal(p ? "Edit project" : "New project"); $("pName").focus();
  }
  $("newProjectBtn").onclick = function () { openProjectForm(null); };
  $("pCancel").onclick = closeModal;
  $("projForm").addEventListener("submit", async function (e) {
    e.preventDefault(); $("pErr").hidden = true; $("pSave").disabled = true;
    var members = Array.prototype.map.call($("pMembers").querySelectorAll("input:checked"), function (i) { return i.value; });
    try {
      var body = { name: $("pName").value, description: $("pDesc").value, members: members };
      var r = await api(editingProject ? "projects/" + encodeURIComponent(editingProject.projectId) : "projects", body);
      scope = r.project.projectId; localStorage.setItem("gitech.tasks.scope", scope);
      closeModal(); await refresh(); toast(editingProject ? "Project saved" : "Project created");
    } catch (err) { $("pErr").textContent = err.message; $("pErr").hidden = false; }
    $("pSave").disabled = false;
  });
  $("pArchive").onclick = async function () {
    if (!editingProject || !confirm("Archive " + editingProject.name + "? Its tasks stay, but the project leaves the list.")) return;
    try { await api("projects/" + encodeURIComponent(editingProject.projectId), { archived: true }); scope = "all"; localStorage.setItem("gitech.tasks.scope", scope); closeModal(); await refresh(); toast("Project archived"); }
    catch (err) { toast(err.message, true); }
  };
  document.querySelector(".side").addEventListener("click", function (e) {
    var b = e.target.closest("[data-scope]"); if (!b) return;
    scope = b.getAttribute("data-scope"); localStorage.setItem("gitech.tasks.scope", scope); render();
  });
  document.addEventListener("click", function (e) {
    if (e.target.closest("#editProjectBtn")) { var p = projects.find(function (x) { return x.projectId === scope; }); if (p) openProjectForm(p); }
  });
  $("bellBtn").onclick = function () { var h = $("bellMenu").hidden; $("bellMenu").hidden = !h; $("bellBtn").setAttribute("aria-expanded", String(h)); };
  document.addEventListener("click", function (e) { if (!e.target.closest("#bellBtn") && !e.target.closest("#bellMenu")) $("bellMenu").hidden = true; });
  async function readNotes(ids) { try { await api("notifications/read", ids ? { ids: ids } : {}); await refresh(); } catch (err) { toast(err.message, true); } }
  $("readAllBtn").onclick = function () { readNotes(); };
  $("noteList").addEventListener("click", function (e) {
    var b = e.target.closest("[data-note]"); if (!b) return;
    var id = b.getAttribute("data-task"); readNotes([b.getAttribute("data-note")]);
    if (id && find(id)) { $("bellMenu").hidden = true; showDetail(id); openModal($("modalTitle").textContent); }
  });

  if (token()) refresh().catch(function (err) { if (token()) { $("app").hidden = false; toast(err.message, true); } });
  else showLogin();
  setInterval(function () { if (token() && $("modal").hidden) refresh().catch(function () {}); }, 30000);
})();
</script>
</body>
</html>
`;
