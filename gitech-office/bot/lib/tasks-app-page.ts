// The phone-style task page (served by bot/channels/tasks.ts at tasks/m). It is a
// web page laid out like a phone app: bottom tabs, a timeline by due date, one
// screen per task. It uses the same data routes and sign-in as the task board.
// Every value from the records is escaped before it is shown. Colours and logo
// are the office dashboard's.

import { DASHBOARD_LOGO } from "./dashboard-logo.ts";
import { REMINDER_WORDS_JS } from "./reminder-words.ts";

export const TASKS_APP_HTML = String.raw`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>GITECH Tasks</title>
<style>
  :root { --brand:#4f46e5; --brand-2:#257de0; --soft:#eeedfd; --ink:#171a2e; --muted:#646a82; --line:#e7e8f2; --bg:#f4f5fb; --card:#fff; --red:#b42318; --amber:#955706; --green:#137333; --side:#14162b; --shadow:0 1px 2px rgba(20,22,43,.05), 0 8px 24px rgba(20,22,43,.06); }
  * { box-sizing:border-box; -webkit-tap-highlight-color:transparent; }
  [hidden] { display:none !important; }
  body { margin:0; background:var(--bg); color:var(--ink); font:15px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; }
  .wrap { max-width:520px; margin:0 auto; min-height:100vh; padding-bottom:calc(84px + env(safe-area-inset-bottom)); }
  header { position:sticky; top:0; z-index:2; background:var(--bg); border-bottom:1px solid var(--line); margin-bottom:12px; padding:12px 16px; display:flex; align-items:center; gap:10px; }
  h1 { font-size:22px; font-weight:700; letter-spacing:-.2px; margin:0; flex:1; }
  .brand { display:flex; align-items:center; gap:10px; background:var(--side); color:#c9cbe0; padding:calc(10px + env(safe-area-inset-top)) 16px 10px; font-size:11px; font-weight:700; letter-spacing:1.2px; }
  .brand img { height:34px; max-width:150px; object-fit:contain; background:#fff; border-radius:8px; padding:3px 8px; }
  h2 { font-size:13px; text-transform:uppercase; letter-spacing:.6px; color:var(--muted); margin:18px 0 8px; }
  main { padding:0 16px; }
  button, input, select, textarea { font:inherit; color:inherit; }
  button { border:1px solid var(--line); background:var(--card); border-radius:12px; min-height:44px; padding:8px 14px; cursor:pointer; }
  button.primary { background:linear-gradient(120deg, var(--brand), var(--brand-2)); border-color:transparent; color:#fff; font-weight:650; box-shadow:0 4px 12px rgba(79,70,229,.25); }
  button.danger { color:var(--red); }
  button:disabled { opacity:.5; }
  button.link { border:0; background:none; color:var(--brand); padding:0 4px; }
  input, select, textarea { width:100%; border:1px solid var(--line); border-radius:12px; padding:11px 12px; background:var(--card); }
  textarea { min-height:84px; }
  label.f { display:block; font-size:13px; color:var(--muted); margin:12px 0 4px; }
  .tiles { display:grid; grid-template-columns:repeat(3,1fr); gap:10px; }
  .tile { text-align:left; padding:12px; min-height:78px; border-radius:18px; box-shadow:var(--shadow); }
  .tile b { display:block; font-size:26px; line-height:1.1; }
  .tile span { font-size:12.5px; color:var(--muted); }
  .tile.bad b { color:var(--red); } .tile.good b { color:var(--green); }
  .card { display:block; width:100%; text-align:left; border-radius:18px; box-shadow:var(--shadow); padding:13px 14px; margin-bottom:10px; border-left:5px solid var(--brand); }
  .card.in_progress { border-left-color:#d99a00; } .card.done { border-left-color:var(--green); } .card.closed, .card.cancelled { border-left-color:#b6bdc9; } .card.late { border-left-color:var(--red); }
  .card .t { display:block; font-weight:650; margin-bottom:6px; overflow-wrap:anywhere; }
  .meta { display:flex; flex-wrap:wrap; gap:6px; align-items:center; font-size:13px; color:var(--muted); }
  .pill { padding:2px 9px; border-radius:999px; font-size:12px; font-weight:600; background:var(--soft); color:var(--brand); }
  .pill.in_progress, .pill.high { background:#fff3d6; color:var(--amber); }
  .pill.done { background:#dff5e6; color:var(--green); }
  .pill.closed, .pill.cancelled { background:#eceff3; color:var(--muted); }
  .pill.urgent, .pill.late { background:#fde5e5; color:var(--red); }
  .chips { display:flex; gap:8px; overflow-x:auto; padding:2px 0 10px; }
  .chips button { white-space:nowrap; border-radius:999px; min-height:36px; padding:4px 14px; font-size:14px; }
  .chips button.on { background:linear-gradient(120deg, var(--brand), var(--brand-2)); border-color:transparent; color:#fff; }
  .line { position:relative; padding-left:22px; }
  .line::before { content:""; position:absolute; left:6px; top:6px; bottom:6px; width:2px; background:var(--line); }
  .node { position:relative; }
  .node::before { content:""; position:absolute; left:-21px; top:18px; width:12px; height:12px; border-radius:50%; background:var(--card); border:3px solid var(--brand); }
  .node.late::before { border-color:var(--red); } .node.done::before { border-color:var(--green); } .node.in_progress::before { border-color:#d99a00; }
  .day { font-weight:700; margin:16px 0 8px; } .day.late { color:var(--red); }
  .day small { font-weight:450; color:var(--muted); margin-left:6px; }
  .empty { text-align:center; color:var(--muted); padding:34px 10px; }
  nav { position:fixed; left:0; right:0; bottom:0; z-index:3; background:var(--side); padding:6px 8px calc(6px + env(safe-area-inset-bottom)); }
  nav div { max-width:520px; margin:0 auto; display:grid; grid-template-columns:repeat(5,1fr); align-items:end; }
  nav button { border:0; background:none; min-height:52px; padding:4px 0; font-size:11.5px; color:#c9cbe0; position:relative; border-radius:11px; }
  nav button i { display:block; font-style:normal; font-size:20px; line-height:1.2; }
  nav button.on { background:linear-gradient(120deg, #5b50ec, var(--brand-2)); color:#fff; font-weight:700; }
  nav button.add.on { background:none; }
  nav button.add i { width:48px; height:48px; margin:-18px auto 0; border-radius:50%; background:linear-gradient(120deg, var(--brand), var(--brand-2)); color:#fff; font-size:28px; line-height:46px; }
  nav .count { position:absolute; top:2px; left:56%; background:var(--red); color:#fff; border-radius:999px; font-size:10px; padding:0 5px; }
  .screen { position:fixed; inset:0; z-index:4; background:var(--bg); overflow-y:auto; -webkit-overflow-scrolling:touch; }
  .screen > div { max-width:520px; margin:0 auto; padding:0 16px calc(40px + env(safe-area-inset-bottom)); }
  .screen header { margin:0 -16px; }
  .screen header h1 { font-size:18px; }
  .box { background:var(--card); border:1px solid var(--line); box-shadow:var(--shadow); border-radius:18px; padding:14px; margin-bottom:12px; }
  .steps { display:grid; grid-template-columns:repeat(3,1fr); gap:6px; }
  .steps button { font-size:13px; padding:6px; }
  .steps button.past { background:var(--soft); border-color:var(--soft); color:var(--brand); }
  .steps button.on { background:var(--brand); border-color:var(--brand); color:#fff; font-weight:700; }
  .stack { display:grid; gap:8px; margin-top:10px; }
  .ev .when { font-size:12px; color:var(--muted); }
  .ev .txt { white-space:pre-wrap; overflow-wrap:anywhere; }
  .ev { background:var(--card); border:1px solid var(--line); border-radius:14px; padding:10px 12px; margin-bottom:10px; }
  .ev button { font-size:13px; min-height:36px; margin:6px 6px 0 0; max-width:100%; overflow:hidden; text-overflow:ellipsis; }
  .err { color:var(--red); font-size:14px; margin-top:8px; }
  a.wa { display:block; text-align:center; text-decoration:none; background:#1f9d55; color:#fff; font-weight:650; border-radius:12px; padding:11px 14px; min-height:44px; }
  .said { display:block; margin-top:9px; padding:8px 10px; border-radius:8px; background:var(--grey-soft); font-size:13.5px; overflow-wrap:anywhere; }
  .said small { display:block; color:var(--muted); font-size:11.5px; }
  .ev.reply { border-left:3px solid var(--brand); }
  .item { margin-bottom:12px; }
  .item .card { margin-bottom:0; }
  .more { width:100%; min-height:38px; margin-top:4px; font-size:13px; color:var(--brand); }
  .prog { list-style:none; margin:8px 0 0 8px; padding:0 0 0 18px; border-left:2px solid var(--line); }
  .prog li { position:relative; padding-bottom:12px; font-size:13.5px; overflow-wrap:anywhere; }
  .prog li::before { content:''; position:absolute; left:-24px; top:5px; width:10px; height:10px; border-radius:50%; background:var(--card); border:2px solid var(--brand); }
  .prog li.now::before { background:var(--brand); }
  .prog small { display:block; color:var(--muted); font-size:11.5px; }
  .prog span { display:block; white-space:pre-wrap; }
  .yearbar { display:flex; align-items:center; justify-content:space-between; }
  .yearbar b { font-size:22px; }
  .year { display:grid; grid-template-columns:repeat(4,1fr); gap:6px; margin:8px 0; }
  .year button { padding:6px 0; font-size:12px; color:var(--muted); }
  .year button b { display:block; font-size:17px; color:var(--ink); }
  .year button.bad b { color:var(--brand); }
  .year button.on { background:var(--soft); border-color:var(--brand); }
  .date { scroll-margin-top:90px; border-top:1px solid var(--line); padding:8px 0; }
  .date.today { background:var(--soft); margin:0 -8px; padding:8px; border-radius:12px; }
  .datehead { display:flex; align-items:center; gap:8px; margin-bottom:6px; }
  .datehead b { flex:1; font-size:14px; } .datehead b.late { color:var(--brand); }
  .date.free { padding:2px 0; } .date.free .datehead { margin:0; } .date.free .datehead b { font-weight:450; color:var(--muted); }
  .date.today.free { padding:8px; }
  .add-meet { min-height:34px; padding:2px 10px; font-size:12.5px; }
  .meeting { background:var(--card); border:1px solid var(--line); border-left:5px solid var(--dark); border-radius:12px; padding:10px 12px; margin-bottom:10px; overflow-wrap:anywhere; }
  .meeting span, .meeting small { display:block; } .meeting small { color:var(--muted); font-size:12px; margin-top:3px; }
  .cal { display:grid; grid-template-columns:repeat(7,minmax(0,1fr)); gap:4px; }
  .cal .wd { text-align:center; font-size:11px; color:var(--muted); }
  .cal button { padding:3px 0; min-height:50px; border-radius:8px; }
  .cal button b { display:block; font-size:14px; font-weight:600; }
  .cal button i { display:flex; justify-content:center; gap:2px; min-height:16px; font-style:normal; }
  .cal em, .key { font-style:normal; font-size:10px; line-height:15px; min-width:15px; border-radius:999px; color:#fff; }
  .cal em.t, .key.t { background:var(--brand); } .cal em.m, .key.m { background:var(--dark); }
  .key { display:inline-block; min-width:9px; width:9px; height:9px; margin:0 3px 0 6px; }
  .cal button.today { border-color:var(--brand); } .cal button.today b { color:var(--brand); }
  .cal button.on { background:var(--soft); border-color:var(--brand); box-shadow:inset 0 0 0 1px var(--brand); }
  .cal button.bad { background:var(--soft); }
  #dayview { scroll-margin-bottom:96px; }
  .addrow { display:flex; align-items:center; gap:8px; margin-bottom:10px; } .addrow input { flex:1; min-width:0; }
  .toast { position:fixed; left:16px; right:16px; bottom:96px; z-index:6; max-width:488px; margin:0 auto; background:var(--ink); color:#fff; border-radius:12px; padding:12px 14px; text-align:center; }
  .toast.bad { background:var(--red); }
  .check { display:flex; gap:10px; align-items:center; margin:10px 0; } .check input { width:22px; height:22px; }

  /* Same theme as the office dashboard (dashboard-design.ts). */
  :root { --bg:oklch(.977 .003 85); --card:oklch(1 0 0); --ink:oklch(.235 .006 65); --muted:oklch(.53 .008 65); --line:oklch(.919 .005 85);
    --brand:oklch(.575 .205 25); --brand-2:oklch(.65 .21 25); --soft:oklch(.966 .016 25); --grey-soft:oklch(.964 .004 85); --gold:oklch(.83 .16 85);
    --dark:oklch(.235 .006 65); --light:oklch(.985 .003 85); --dim:oklch(.72 .008 65);
    --shadow:0 2px 3px oklch(.2 0 0 / .015), 0 6px 24px oklch(.2 0 0 / .025); }
  .brand { background:var(--card); border-bottom:1px solid var(--line); color:var(--muted); font-size:9px; font-weight:450; letter-spacing:2px; padding:calc(14px + env(safe-area-inset-top)) 16px 12px; justify-content:space-between; }
  .brand img { height:auto; width:150px; max-width:45%; background:none; border-radius:0; padding:0; }
  header { background:var(--card); }
  h1 { font-size:18px; letter-spacing:-.5px; font-weight:700; }
  h2 { font-size:9px; letter-spacing:1.7px; }
  button, input, select, textarea, a.wa { border-radius:8px; }
  button.primary { background:var(--brand); border-color:var(--brand); box-shadow:none; }
  button.link { color:var(--brand); }
  .hero { position:relative; background:var(--dark); color:var(--light); border-radius:14px; padding:20px 22px; margin:4px 0 16px; }
  .hero::after { content:''; position:absolute; left:0; top:22px; bottom:22px; width:3px; background:var(--gold); }
  .hero small { display:block; color:var(--gold); font-size:9px; font-weight:700; letter-spacing:1.8px; text-transform:uppercase; }
  .hero b { display:block; font-size:22px; font-weight:550; letter-spacing:-.6px; margin:8px 0 4px; }
  .hero span { font-size:12px; color:var(--dim); }
  .tile { border-radius:11px; box-shadow:none; }
  .tile b { font-size:28px; font-weight:650; letter-spacing:-1px; }
  .card, .box, .ev { border-radius:12px; box-shadow:var(--shadow); }
  .card.in_progress, .node.in_progress::before { border-color:var(--line); }
  .card.in_progress { border-left-color:var(--gold); }
  .node.in_progress::before { border-color:var(--gold); }
  .pill { background:var(--grey-soft); color:var(--ink); }
  .pill.in_progress, .pill.high { background:#fff3d6; color:var(--amber); }
  .pill.done { background:#dff5e6; color:var(--green); }
  .pill.urgent, .pill.late { background:var(--soft); color:var(--brand); }
  .chips button.on { background:var(--soft); border-color:var(--brand); color:var(--brand); font-weight:650; }
  .steps button.past { background:var(--soft); border-color:var(--soft); color:var(--brand); }
  .steps button.on { background:var(--brand); border-color:var(--brand); }
  nav { background:var(--card); border-top:1px solid var(--line); }
  nav button { color:var(--muted); border-radius:8px; }
  nav button.on { background:var(--soft); color:var(--brand); }
  nav button.add.on { background:none; }
  nav button.add i { background:var(--brand); }
  .calmenu { position:fixed; z-index:3; right:max(12px, calc(50% - 248px)); bottom:calc(72px + env(safe-area-inset-bottom)); display:grid; gap:6px; min-width:180px; background:var(--card); border:1px solid var(--line); border-radius:12px; padding:8px; box-shadow:0 8px 28px rgba(0,0,0,.16); }
  .calmenu button { text-align:left; }
  .cal em.r, .key.r { background:var(--gold); color:var(--dark); }
  .reminder { background:var(--card); border:1px solid var(--line); border-left:5px solid var(--gold); border-radius:12px; padding:10px 12px; margin-bottom:10px; overflow-wrap:anywhere; }
  .warn { display:block; margin-top:6px; padding:6px 10px; border-radius:8px; background:#fff3d6; color:var(--amber); font-size:13px; font-weight:600; }
  .answers { display:flex; gap:8px; margin:8px 0 2px; } .answers button { flex:1; }
  .reminder small { display:block; color:var(--muted); font-size:12px; margin-top:3px; }
</style>
</head>
<body>

<form id="login" class="wrap" hidden novalidate>
  <div class="brand"><img src="` + DASHBOARD_LOGO + String.raw`" alt="GITECH">LIFT &amp; ESCALATORS</div>
  <header><h1>GITECH Tasks</h1></header>
  <main>
    <label class="f" for="user">Username</label><input id="user" autocomplete="username" autocapitalize="none" autocorrect="off">
    <label class="f" for="pass">Password</label><input id="pass" type="password" autocomplete="current-password">
    <div class="err" id="loginErr" hidden></div>
    <div class="stack"><button class="primary" id="loginBtn">Sign in</button></div>
  </main>
</form>

<div id="app" class="wrap" hidden>
  <div class="brand"><img src="` + DASHBOARD_LOGO + String.raw`" alt="GITECH">LIFT &amp; ESCALATORS</div>
  <header><h1 id="heading">Today</h1><button type="button" id="meBtn" aria-label="My WhatsApp">👤</button><button type="button" id="refreshBtn" aria-label="Refresh">↻</button></header>
  <main id="view"></main>
  <div class="calmenu" id="calMenu" hidden>
    <button type="button" data-tab="meetings">📅 Meetings</button>
    <button type="button" data-tab="taskcal">☰ Tasks</button>
  </div>
  <nav><div>
    <button type="button" data-tab="home"><i>⌂</i>Today</button>
    <button type="button" data-tab="tasks"><i>☰</i>Tasks</button>
    <button type="button" class="add" id="addBtn" aria-label="New task"><i>+</i></button>
    <button type="button" id="calBtn" aria-haspopup="true" aria-expanded="false"><i>◷</i>Calendar ▴</button>
    <button type="button" data-tab="alerts"><i>◉</i>Alerts<span class="count" id="count" hidden></span></button>
  </div></nav>
</div>

<div class="screen" id="screen" hidden><div>
  <header><button type="button" class="link" id="backBtn">‹ Back</button><h1 id="screenTitle"></h1></header>
  <div id="screenBody"></div>
</div></div>
<div class="toast" id="toast" role="status" hidden></div>

<script>
(function () {
` + REMINDER_WORDS_JS + String.raw`
  var $ = function (id) { return document.getElementById(id); };
  var root = (location.pathname.match(/^.*?\/v1(?=\/|$)/) || ["/gitech-office/v1"])[0] + "/";
  var base = location.pathname.replace(/m\/?$/, "");
  var KEY = "gitech.token";
  var tasks = [], meetings = [], reminders = [], remindFor = null, employees = [], projects = [], me = {}, notes = { unread: 0, items: [] };
  var tab = "home", scope = "mine", year = new Date().getFullYear(), month = new Date().getMonth(), selected = "", opened = {}, lastUnread = null, filter = "active", openId = null, toastTimer;
  var LABEL = { open: "Not started", in_progress: "In progress", done: "Done, to check", closed: "Closed", cancelled: "Cancelled" };
  var TITLE = { home: "Today", tasks: "Tasks", meetings: "Meetings calendar", taskcal: "Tasks calendar", alerts: "Alerts" };

  function esc(v) { return String(v === null || v === undefined ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"); }
  function token() { return localStorage.getItem(KEY) || ""; }
  function toast(msg, bad) { var t = $("toast"); t.textContent = msg; t.className = "toast" + (bad ? " bad" : ""); t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.hidden = true; }, bad ? 6000 : 2600); }
  function iso(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function day(offset) { var d = new Date(); d.setDate(d.getDate() + offset); return iso(d); }
  function nice(date) { var d = new Date(date + "T12:00:00"); return isNaN(d) ? "" : d.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" }); }
  function stamp(at) { var d = new Date(at); return isNaN(d) ? "" : d.toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }); }
  function active(t) { return t.status !== "closed" && t.status !== "cancelled"; }
  function late(t) { return !!t.dueDate && t.dueDate < day(0) && (t.status === "open" || t.status === "in_progress"); }
  function find(id) { return tasks.find(function (t) { return t.taskId === id; }); }
  function forMe(t) { return t.assigneeUsername === me.username; }
  function byMe(t) { return t.createdByUsername === me.username && !forMe(t); }
  function scoped() { return tasks.filter(scope === "all" ? function () { return true; } : scope === "byme" ? byMe : forMe); }
  function lastReply(t) { for (var i = t.events.length - 1; i >= 0; i--) if (t.events[i].kind.indexOf("reply") === 0) return t.events[i]; return null; }
  function scopeChips() { var o = [["mine", "Given to me"], ["byme", "Given by me"]]; if (me.boss) o.push(["all", "Everyone"]); return chips("scope", scope, o); }

  function showLogin() { $("app").hidden = true; $("screen").hidden = true; $("login").hidden = false; }
  async function api(path, body) {
    var opts = { headers: { authorization: "Bearer " + token() } };
    if (body !== undefined) { opts.method = "POST"; opts.headers["content-type"] = "application/json"; opts.body = JSON.stringify(body); }
    var res = await fetch(base + "api/" + path, opts);
    if (res.status === 401) { showLogin(); throw new Error("Please sign in again."); }
    var r = await res.json().catch(function () { return { ok: false, error: "Server error (" + res.status + ")" }; });
    if (!r.ok) throw new Error(typeof r.error === "string" ? r.error : "Not saved (" + res.status + ")");
    return r;
  }

  function preview(t) {
    var r = lastReply(t); if (!r) return "";
    var n = r.attachments.length;
    return '<span class="said" dir="auto"><b>' + esc(r.by) + ":</b> " + esc(r.text.length > 90 ? r.text.slice(0, 90) + "…" : r.text) + (n ? " 📎" + n : "") + '<small>' + esc(stamp(r.at)) + "</small></span>";
  }
  function stepName(e) {
    if (e.kind === "created") return "Task given";
    if (e.kind === "reminder") return "Reminder";
    if (e.kind === "note") return "Private note";
    return e.kind.indexOf("reply") === 0 ? "Reply" : "Stage changed";
  }
  function steps(t) {
    var on = !!opened[t.taskId];
    var rows = !on ? "" : '<ol class="prog">' + t.events.map(function (e) {
      var n = e.attachments.length;
      return "<li><b>" + stepName(e) + "</b><small>" + esc(e.by) + " · " + esc(stamp(e.at)) + '</small><span dir="auto">' + esc(e.text) + (n ? " 📎" + n : "") + "</span></li>";
    }).join("") + '<li class="now"><b>Now: ' + esc(LABEL[t.status]) + "</b></li></ol>";
    return '<button type="button" class="more" data-steps="' + esc(t.taskId) + '" aria-expanded="' + on + '">' + (on ? "Hide progress ▴" : "Show progress (" + t.events.length + ") ▾") + "</button>" + rows;
  }
  function card(t) {
    var cls = late(t) ? "late" : t.status;
    return '<div class="item"><button type="button" class="card ' + esc(cls) + '" data-open="' + esc(t.taskId) + '"><span class="t" dir="auto">' + esc(t.title) + '</span><span class="meta">' +
      '<span class="pill ' + esc(t.status) + '">' + esc(LABEL[t.status]) + "</span>" +
      (t.priority !== "normal" ? '<span class="pill ' + esc(t.priority) + '">' + esc(t.priority === "urgent" ? "Urgent" : "High") + "</span>" : "") +
      (late(t) ? '<span class="pill late">Overdue</span>' : "") +
      "<span>" + esc(forMe(t) ? "From " + t.createdBy.name : "To " + t.assigneeName) + "</span>" +
      (t.dueDate ? "<span>· " + esc(nice(t.dueDate)) + "</span>" : "") + "</span>" + preview(t) + "</button>" + steps(t) + "</div>";
  }
  function list(items, empty) { return items.length ? items.map(card).join("") : '<div class="empty">' + esc(empty) + "</div>"; }
  function chips(name, current, options) {
    return '<div class="chips">' + options.map(function (o) { return '<button type="button" data-' + name + '="' + o[0] + '" class="' + (current === o[0] ? "on" : "") + '">' + o[1] + "</button>"; }).join("") + "</div>";
  }
  function byDue(a, b) { return (a.dueDate || "9999").localeCompare(b.dueDate || "9999"); }

  function home() {
    var mine = tasks.filter(function (t) { return active(t) && forMe(t); }), given = tasks.filter(function (t) { return active(t) && byMe(t); });
    var related = mine.concat(given), overdue = related.filter(late), checking = given.filter(function (t) { return t.status === "done"; });
    var replies = given.filter(lastReply).sort(function (a, b) { return lastReply(b).at.localeCompare(lastReply(a).at); }).slice(0, 3);
    function tile(cls, n, text, to) { return '<button type="button" class="tile ' + cls + '" data-go="' + to + '"><b>' + n + "</b><span>" + text + "</span></button>"; }
    function group(title, items, empty) { return "<h2>" + title + " (" + items.length + ")</h2>" + list(items.sort(byDue), empty); }
    return '<div class="hero"><small>' + esc(nice(day(0))) + "</small><b>Hello, " + esc(me.name) + "</b><span>" + (overdue.length ? overdue.length + " overdue. Start with those." : "Nothing is overdue.") + "</span></div>" +
      '<div class="tiles">' + tile("", mine.length, "Given to me", "mine") + tile("", given.length, "Given by me", "byme") + tile("good", checking.length, "To check", "check") + "</div>" +
      (replies.length ? "<h2>Latest replies to you</h2>" + replies.map(card).join("") : "") +
      group("Given to me", mine, "Nothing is waiting for you.") + group("Given by me", given, "You have not given any open task.");
  }
  function allTasks() {
    var items = scoped().filter(function (t) {
      if (filter === "closed") return !active(t);
      if (!active(t)) return false;
      return filter === "overdue" ? late(t) : filter === "done" ? t.status === "done" : true;
    });
    var q = (window.searchText || "").toLowerCase();
    if (q) items = items.filter(function (t) { return (t.title + " " + t.assigneeName + " " + t.taskId).toLowerCase().indexOf(q) >= 0; });
    return '<input id="search" type="search" placeholder="Search tasks or people" value="' + esc(window.searchText || "") + '">' +
      '<div style="height:10px"></div>' + scopeChips() +
      chips("filter", filter, [["active", "Active"], ["overdue", "Overdue"], ["done", "To check"], ["closed", "Closed"]]) +
      '<div id="found">' + list(items.sort(byDue), "No tasks here.") + "</div>";
  }
  /** The date a task sits on in the year: its due date, or the day it was given when it has none. */
  function when(t) { return t.dueDate || (t.createdAt ? iso(new Date(t.createdAt)) : ""); }
  function clock(d) { return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); }
  /** Show a meeting or reminder on this device's own clock, wherever it was set. */
  function onThisClock(x) { var d = x.at ? new Date(x.at) : null; if (d && !isNaN(d)) { x.date = iso(d); x.time = clock(d); } return x; }
  function span(m) { var s = m.time ? new Date(m.date + "T" + m.time + ":00").getTime() : NaN; return isNaN(s) ? null : [s, s + (m.minutes || 60) * 60000]; }
  function monthName(i, style) { return new Date(2000, i, 15).toLocaleDateString([], { month: style }); }
  function nameOf(username) { var u = employees.find(function (x) { return x.username === username; }); return u ? u.name : username === me.username ? me.name : username; }
  function myMeetings() {
    return meetings.filter(function (m) { return m.createdByUsername === me.username || m.people.indexOf(me.username) >= 0; });
  }
  function invited(m) { return m.createdByUsername !== me.username && m.people.indexOf(me.username) >= 0; }
  function answerOf(m, username) { return (m.responses || {})[username] || ""; }
  function refused(m) { return invited(m) && answerOf(m, me.username) === "declined"; }
  /** Another meeting of mine running at the same time; one I refused does not count. */
  function clash(m) {
    var a = span(m);
    return !a ? null : myMeetings().find(function (x) { var b = span(x); return x.meetingId !== m.meetingId && !refused(x) && !!b && a[0] < b[1] && b[0] < a[1]; }) || null;
  }
  function meetingCard(m, withDate) {
    var mine = answerOf(m, me.username), other = refused(m) ? null : clash(m), buttons = "";
    var who = m.people.filter(function (u) { return u !== m.createdByUsername; }).map(function (u) {
      var a = answerOf(m, u); return nameOf(u) + (a === "accepted" ? " ✓ accepted" : a === "declined" ? " ✗ refused" : " · no answer yet");
    }).join(", ");
    if (invited(m)) buttons = (mine ? '<span class="pill ' + (mine === "accepted" ? "done" : "closed") + '">' + (mine === "accepted" ? "You accepted" : "You refused") + "</span>" : "") +
      '<div class="answers">' + (mine === "accepted" ? "" : '<button type="button" class="primary" data-answer="accepted" data-meeting="' + esc(m.meetingId) + '">Accept</button>') +
      (mine === "declined" ? "" : '<button type="button" data-answer="declined" data-meeting="' + esc(m.meetingId) + '">Refuse</button>') + "</div>";
    return '<div class="meeting"><b dir="auto">📅 ' + esc((withDate === true ? nice(m.date) + " · " : "") + (m.time ? m.time + " (" + (m.minutes || 60) + " min) · " : "")) + esc(m.title) + "</b>" +
      (m.note ? '<span dir="auto">' + esc(m.note) + "</span>" : "") +
      "<small>By " + esc(m.createdByName) + (who ? " · " + esc(who) : "") + "</small>" +
      (other ? '<span class="warn" dir="auto">⚠ You already have another meeting at that time: ' + esc(other.title) + "</span>" : "") + buttons +
      (refused(m) ? "" : '<button type="button" class="link" data-remindme="meeting:' + esc(m.meetingId) + '">⏰ Remind me</button>') +
      (m.createdByUsername === me.username ? '<button type="button" class="link" data-cancel="' + esc(m.meetingId) + '">Cancel meeting</button>' : "") + "</div>";
  }
  function answerMeeting(id, answer) {
    var m = meetings.find(function (x) { return x.meetingId === id; }), other = m && answer === "accepted" ? clash(m) : null;
    if (other && !confirm("You already have another meeting at that time: " + other.title + ". Accept anyway?")) return;
    act("meetings/" + encodeURIComponent(id) + "/answer", { answer: answer }, answer === "accepted" ? "Meeting accepted" : "Meeting refused");
  }
  function reminderCard(r, onItsTask) {
    var about = r.ref && r.ref.kind === "task" && onItsTask !== true ? '<button type="button" class="link" data-open="' + esc(r.ref.id) + '">Open task</button>' : "";
    return '<div class="reminder"><b dir="auto">⏰ ' + esc(r.time) + " · " + esc(r.text) + "</b><small>" + esc(nice(r.date)) + (r.firedAt ? " · sent" : "") + (r.waError ? " · WhatsApp not sent: " + esc(r.waError) : "") + "</small>" +
      about + '<button type="button" class="link" data-unremind="' + esc(r.reminderId) + '">Delete</button></div>';
  }
  /** One month and the chosen day. Meetings and tasks have their own calendar; a reminder shows on the calendar of what it is about, and one about neither on both. */
  function calendar(kind) {
    var meetingsView = kind === "meeting";
    var items = meetingsView ? myMeetings() : scoped().filter(function (t) { return t.status !== "cancelled"; });
    var dateOf = meetingsView ? function (m) { return m.date; } : when;
    var mineToo = reminders.filter(function (r) { return !r.ref || r.ref.kind === kind; });
    var key = meetingsView ? "m" : "t", noun = meetingsView ? "meetings" : "tasks";
    var last = new Date(year, month + 1, 0).getDate(), lead = (new Date(year, month, 1).getDay() + 6) % 7;
    var cells = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(function (w) { return '<span class="wd">' + w + "</span>"; }).join("") + new Array(lead + 1).join("<span></span>");
    var total = 0, totalReminders = 0;
    for (var d = 1; d <= last; d++) {
      var date = iso(new Date(year, month, d, 12));
      var here = items.filter(function (x) { return dateOf(x) === date && !(meetingsView && refused(x)); }), rem = mineToo.filter(function (r) { return r.date === date; });
      total += here.length; totalReminders += rem.length;
      cells += '<button type="button" data-day="' + date + '" class="' + (date === selected ? "on " : "") + (date === day(0) ? "today " : "") + (!meetingsView && here.some(late) ? "bad" : "") + '" aria-label="' + esc(nice(date)) + ": " + here.length + " " + noun + ", " + rem.length + ' reminders"><b>' + d + "</b><i>" +
        (here.length ? '<em class="' + key + '">' + here.length + "</em>" : "") + (rem.length ? '<em class="r">' + rem.length + "</em>" : "") + "</i></button>";
    }
    var dayItems = items.filter(function (x) { return dateOf(x) === selected; }), dayReminders = mineToo.filter(function (r) { return r.date === selected; });
    return (meetingsView ? "" : scopeChips()) + '<div class="yearbar"><button type="button" data-move="-1" aria-label="Previous month">‹</button><b>' + esc(monthName(month, "long")) + " " + year + '</b><button type="button" data-move="1" aria-label="Next month">›</button></div>' +
      '<p class="meta">' + total + " " + noun + " · " + totalReminders + ' reminders · <em class="key ' + key + '"></em>' + (meetingsView ? "meeting" : "task") + ' <em class="key r"></em>reminder</p><div class="cal">' + cells + "</div>" +
      '<div id="dayview"><div class="day">' + esc(nice(selected)) + (selected === day(0) ? " · Today" : "") + "<small>" + (dayItems.length + dayReminders.length) + "</small></div>" +
      '<div class="addrow"><label for="slot">Time</label><input id="slot" type="time" value="09:00">' + (meetingsView ? '<button type="button" class="primary" data-meet="' + selected + '">+ Meeting</button>' : "") + '<button type="button" data-newremind="' + selected + '">+ Reminder</button></div>' +
      (dayReminders.length ? "<h2>Reminders</h2>" + dayReminders.map(reminderCard).join("") : "") +
      (dayItems.length ? "<h2>" + (meetingsView ? "Meetings" : "Tasks") + "</h2>" + dayItems.map(meetingsView ? function (m) { return meetingCard(m); } : card).join("") : "") +
      (dayItems.length + dayReminders.length ? "" : '<div class="empty">Nothing on this day.</div>') + "</div>";
  }
  /** A reminder for anything: about a task, about a meeting, or just a note to yourself. */
  function reminderForm(ref, date, time) {
    var t = ref && ref.kind === "task" ? find(ref.id) : null;
    var m = ref && ref.kind === "meeting" ? meetings.find(function (x) { return x.meetingId === ref.id; }) : null;
    remindFor = { ref: ref, back: openId };
    openId = null;
    if (!date) {
      var soon = new Date(Date.now() + 3600000);
      var meetingAhead = m && m.date >= day(0);
      date = meetingAhead ? m.date : t && t.dueDate >= day(0) ? t.dueDate : iso(soon);
      time = meetingAhead && m.time ? m.time : date === day(0) ? String(soon.getHours()).padStart(2, "0") + ":" + String(soon.getMinutes()).padStart(2, "0") : "09:00";
    }
    var later = new Date(Date.now() + 3600000);
    if (date === day(0) && iso(later) === date && new Date(date + "T" + time + ":00") < new Date()) time = String(later.getHours()).padStart(2, "0") + ":" + String(later.getMinutes()).padStart(2, "0");
    openScreen("New reminder", '<form id="rform" novalidate>' + (ref ? "" : '<label class="f" for="rsay">Say it in one line (English or Arabic)</label><input id="rsay" dir="auto" placeholder="Remind me tomorrow at 3 to call the client">') + '<label class="f" for="rtext">Remind me about</label><input id="rtext" dir="auto" maxlength="200" value="' + esc(t ? t.title : m ? m.title : "") + '">' +
      '<label class="f" for="rdate">Date</label><input id="rdate" type="date" value="' + esc(date) + '">' +
      '<label class="f" for="rtime">Time</label><input id="rtime" type="time" value="' + esc(time || "09:00") + '">' +
      '<p class="meta">At this time you get an alert here' + (me.phone ? " and a WhatsApp message." : ". Add your WhatsApp number (👤) to get it on WhatsApp too.") + "</p>" +
      '<div class="err" id="formErr" hidden></div><div class="stack"><button class="primary" id="saveBtn">Set reminder</button></div></form>');
  }
  async function saveReminder() {
    $("formErr").hidden = true; $("saveBtn").disabled = true;
    var date = $("rdate").value, time = $("rtime").value, moment = new Date(date + "T" + time + ":00"), from = remindFor;
    try {
      if (!date || !time || isNaN(moment)) throw new Error("Choose the date and the time.");
      await api("reminders", { text: $("rtext").value, date: date, time: time, at: moment.toISOString(), ref: from.ref });
      await refresh(); if (from.back) detail(from.back); else closeScreen(); toast("Reminder set for " + nice(date) + ", " + time);
    } catch (err) { $("formErr").textContent = err.message; $("formErr").hidden = false; $("saveBtn").disabled = false; }
  }
  function refOf(value) { var i = value.indexOf(":"); return { kind: value.slice(0, i), id: value.slice(i + 1) }; }
  function removeReminder(id) { if (confirm("Delete this reminder?")) act("reminders/" + encodeURIComponent(id) + "/cancel", {}, "Reminder deleted"); }
  function meetingForm(date, time) {
    openId = null;
    var people = employees.slice();
    if (!people.some(function (u) { return u.username === me.username; })) people.unshift({ username: me.username, name: me.name });
    openScreen("New meeting", '<form id="mform" novalidate><label class="f" for="mtitle">Meeting about</label><input id="mtitle" dir="auto">' +
      '<label class="f" for="mdate">Date</label><input id="mdate" type="date" value="' + esc(date) + '">' +
      '<label class="f" for="mtime">Time</label><input id="mtime" type="time" value="' + esc(time || "09:00") + '">' +
      '<label class="f" for="mlen">How long</label><select id="mlen">' + [15, 30, 45, 60, 90, 120, 180].map(function (n) { return '<option value="' + n + '"' + (n === 60 ? " selected" : "") + ">" + n + " minutes</option>"; }).join("") + "</select>" +
      '<div id="busy"></div>' +
      '<label class="f">Who is invited</label><div class="box">' + people.map(function (u) { return '<label class="check"><input type="checkbox" name="who" value="' + esc(u.username) + '"' + (u.username === me.username ? " checked" : "") + "> " + esc(u.name) + (u.username === me.username ? " (you)" : "") + "</label>"; }).join("") + "</div>" +
      '<label class="f" for="mnote">Note (optional)</label><textarea id="mnote" dir="auto"></textarea>' +
      '<div class="err" id="formErr" hidden></div><div class="stack"><button class="primary" id="saveBtn">Add meeting</button></div></form>');
    checkBusy();
  }
  function invitees() { return Array.prototype.map.call(document.querySelectorAll("#mform input[name=who]:checked"), function (i) { return i.value; }); }
  var checkNo = 0;
  /** Before sending: say who is busy then, and offer the next time everybody is free. */
  async function checkBusy() {
    var box = $("busy"), date = $("mdate").value, at = new Date(date + "T" + $("mtime").value + ":00"), mine = ++checkNo;
    if (!box) return;
    if (isNaN(at)) { box.innerHTML = ""; return; }
    try {
      var r = await api("meetings/check", { at: at.toISOString(), until: new Date(date + "T20:00:00").toISOString(), minutes: Number($("mlen").value), people: invitees() });
      if (mine !== checkNo || !$("busy")) return;
      var next = r.next ? new Date(r.next) : null;
      $("busy").innerHTML = !r.busy.length ? "" : '<span class="warn">⚠ Busy at that time: ' + esc(r.busy.map(nameOf).join(", ")) + "</span>" +
        (next ? '<button type="button" class="link" data-usetime="' + clock(next) + '">Everybody is free at ' + clock(next) + ": use it</button>" : "");
    } catch (err) { /* the warning is only advice: saving still works */ }
  }
  async function saveMeeting() {
    $("formErr").hidden = true; $("saveBtn").disabled = true;
    var date = $("mdate").value;
    var who = invitees(), starts = new Date(date + "T" + $("mtime").value + ":00");
    try {
      await api("meetings", { title: $("mtitle").value, note: $("mnote").value, date: date, time: $("mtime").value, people: who, minutes: Number($("mlen").value), at: isNaN(starts) ? undefined : starts.toISOString() });
      tab = "meetings"; year = Number(date.slice(0, 4)); month = Number(date.slice(5, 7)) - 1; selected = date;
      await refresh(); closeScreen(); showDay(); toast("Meeting added");
    } catch (err) { $("formErr").textContent = err.message; $("formErr").hidden = false; $("saveBtn").disabled = false; }
  }
  function showDay() { var el = $("dayview"); if (el) el.scrollIntoView({ block: "nearest", behavior: "smooth" }); }
  function alerts() {
    var coming = reminders.filter(function (r) { return !r.firedAt; });
    var asked = meetings.filter(function (m) { return invited(m) && !answerOf(m, me.username) && m.date >= day(0); });
    var top = '<div class="stack" style="margin:0 0 10px"><button type="button" class="primary" data-newremind="">+ New reminder</button></div>' +
      (asked.length ? "<h2>Meeting invitations (" + asked.length + ")</h2>" + asked.map(function (m) { return meetingCard(m, true); }).join("") : "") +
      (coming.length ? "<h2>Upcoming reminders (" + coming.length + ")</h2>" + coming.map(reminderCard).join("") : "") + "<h2>Alerts</h2>";
    if (!notes.items.length) return top + '<div class="empty">No alerts yet.</div>';
    return top + (notes.unread ? '<div class="stack" style="margin-bottom:10px"><button type="button" data-readall="1">Mark all as read</button></div>' : "") + notes.items.map(function (n) {
      return '<button type="button" class="card' + (n.read ? " closed" : "") + '" data-note="' + esc(n.noteId) + '" data-task="' + esc(n.taskId || "") + '" data-about="' + esc(n.meetingId || "") + '"><span class="t" dir="auto">' + esc(n.text) + '</span><span class="meta">' + esc(stamp(n.at)) + "</span></button>";
    }).join("");
  }
  function render() {
    if (!selected) selected = day(0);
    $("heading").textContent = TITLE[tab];
    Array.prototype.forEach.call(document.querySelectorAll("[data-tab]"), function (b) { b.className = b.getAttribute("data-tab") === tab ? "on" : ""; });
    $("calBtn").className = tab === "meetings" || tab === "taskcal" ? "on" : "";
    $("count").hidden = !notes.unread; $("count").textContent = String(notes.unread);
    $("view").innerHTML = tab === "home" ? home() : tab === "tasks" ? allTasks() : tab === "meetings" ? calendar("meeting") : tab === "taskcal" ? calendar("task") : alerts();
  }
  async function refresh() {
    var r = await api("tasks");
    tasks = r.tasks; meetings = (r.meetings || []).map(onThisClock); reminders = (r.reminders || []).map(onThisClock); employees = r.employees || []; projects = r.projects || []; me = r.me; notes = r.notifications || notes;
    $("login").hidden = true; $("app").hidden = false;
    if (lastUnread !== null && notes.unread > lastUnread && notes.items[0]) toast(notes.items[0].text);
    lastUnread = notes.unread;
    render();
  }

  function openScreen(title, html) { $("screenTitle").textContent = title; $("screenBody").innerHTML = html; $("screen").hidden = false; }
  function closeScreen() { $("screen").hidden = true; openId = null; history.replaceState(null, "", location.pathname); }
  function detail(id) {
    var t = find(id); if (!t) { closeScreen(); toast("That task is no longer available.", true); return; }
    openId = id;
    var s = t.status, open = s === "open" || s === "in_progress", order = ["open", "in_progress", "done"], at = order.indexOf(s);
    var project = projects.find(function (p) { return p.projectId === t.projectId; });
    var steps = at < 0 ? "" : '<h2>Progress</h2><div class="steps">' + order.map(function (x, i) { return '<button type="button" data-stage="' + x + '" class="' + (i === at ? "on" : i < at ? "past" : "") + '">' + (x === "done" ? "Done" : LABEL[x]) + "</button>"; }).join("") + "</div>";
    var own = reminders.filter(function (r) { return r.ref && r.ref.kind === "task" && r.ref.id === id && !r.firedAt; });
    var actions = active(t) ? '<button type="button" data-remindme="task:' + esc(id) + '">⏰ Remind me</button>' : "";
    if (t.canManage && t.assigneePhone && active(t)) actions += waButton(t.assigneePhone, "New task from " + me.name + ": " + t.title + (t.dueDate ? " (due " + nice(t.dueDate) + ")" : "") + (t.link ? "\n" + t.link : ""), "Send from my WhatsApp");
    if (t.canManage && s === "done") actions += '<button type="button" class="primary" data-set="closed">Accept and close</button><button type="button" data-set="in_progress">Send back, not finished</button>';
    if (t.canManage && open) actions += '<button type="button" data-remind="1">Remind ' + esc(t.assigneeName) + '</button><button type="button" data-set="closed">Close</button><button type="button" class="danger" data-set="cancelled">Cancel task</button>';
    if (t.canManage && !active(t)) actions += '<button type="button" data-set="open">Reopen</button>';
    var canReply = (t.isAssignee || me.boss) && open || (t.isAssignee && s === "done");
    var reply = canReply ? '<h2>Send an update</h2><div class="box"><textarea id="replyText" dir="auto" placeholder="What did you do? Any problem?"></textarea><label class="f" for="replyFiles">Photos or files</label><input type="file" id="replyFiles" multiple>' +
      '<label class="check"><input type="checkbox" id="replyDone"> The work is finished</label><div class="stack"><button type="button" class="primary" id="replyBtn">Send update</button></div><div class="err" id="replyErr" hidden></div></div>' : "";
    var events = t.events.slice().reverse().map(function (e) {
      return '<div class="node ' + (e.kind.indexOf("reply") === 0 ? "done" : "") + '"><div class="ev"><div class="when">' + esc(stamp(e.at)) + " · " + esc(e.by) + (e.kind === "note" ? " · private note" : "") + '</div><div class="txt" dir="auto">' + esc(e.text) + "</div>" +
        e.attachments.map(function (a) { return '<button type="button" data-file="' + esc(a.fileId) + '" data-name="' + esc(a.fileName) + '">⬇ ' + esc(a.fileName) + "</button>"; }).join("") + "</div></div>";
    }).join("");
    var said = t.events.filter(function (e) { return e.kind.indexOf("reply") === 0; }).reverse();
    var replies = said.length ? "<h2>Replies (" + said.length + ")</h2>" + said.map(function (e) {
      return '<div class="ev reply"><div class="when"><b>' + esc(e.by) + "</b> · " + esc(stamp(e.at)) + '</div><div class="txt" dir="auto">' + esc(e.text) + "</div>" +
        e.attachments.map(function (a) { return '<button type="button" data-file="' + esc(a.fileId) + '" data-name="' + esc(a.fileName) + '">⬇ ' + esc(a.fileName) + "</button>"; }).join("") + "</div>";
    }).join("") : (t.isAssignee ? "" : '<h2>Replies</h2><div class="box meta">No reply yet from ' + esc(t.assigneeName) + ".</div>");
    openScreen(t.taskId, '<div class="box"><span class="t" dir="auto"><b>' + esc(t.title) + "</b></span>" +
      (t.description ? '<p dir="auto" style="white-space:pre-wrap;margin:8px 0">' + esc(t.description) + "</p>" : "") +
      '<div class="meta" style="margin-top:8px"><span class="pill ' + esc(s) + '">' + esc(LABEL[s]) + "</span>" + (late(t) ? '<span class="pill late">Overdue</span>' : "") +
      "<span>For " + esc(t.assigneeName) + " · from " + esc(t.createdBy.name) + "</span>" + (t.dueDate ? "<span>· Due " + esc(nice(t.dueDate)) + "</span>" : "") + (project ? "<span>· " + esc(project.name) + "</span>" : "") + "</div></div>" +
      replies + steps + (actions ? '<div class="stack">' + actions + "</div>" : "") + (own.length ? "<h2>My reminders</h2>" + own.map(function (r) { return reminderCard(r, true); }).join("") : "") + reply +
      (t.canManage ? '<h2>Private note</h2><div class="box"><textarea id="noteText" dir="auto" placeholder="Only managers see this"></textarea><div class="stack"><button type="button" id="noteBtn">Save note</button></div></div>' : "") +
      '<h2>History</h2><div class="line">' + events + "</div>");
    history.replaceState(null, "", "#" + id);
  }
  function newTask() {
    openId = null;
    openScreen("New task", '<form id="form" novalidate><label class="f" for="title">What must be done</label><input id="title" dir="auto">' +
      '<label class="f" for="description">Details (optional)</label><textarea id="description" dir="auto"></textarea>' +
      '<label class="f" for="assignee">Give it to</label><select id="assignee"><option value="">Choose a person</option>' + employees.map(function (u) { return '<option value="' + esc(u.username) + '">' + esc(u.name) + (u.phone ? "" : " (no WhatsApp number)") + "</option>"; }).join("") + "</select>" +
      '<label class="f" for="dueDate">Due date</label><input id="dueDate" type="date">' +
      '<label class="f" for="priority">Priority</label><select id="priority"><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option></select>' +
      '<label class="f" for="project">Project</label><select id="project"><option value="">No project</option>' + projects.filter(function (p) { return !p.archived; }).map(function (p) { return '<option value="' + esc(p.projectId) + '">' + esc(p.name) + "</option>"; }).join("") + "</select>" +
      '<div class="err" id="formErr" hidden></div><div class="stack"><button class="primary" id="saveBtn">Create task</button></div></form>');
  }

  function waLink(phone, text) { return "https://wa.me/" + encodeURIComponent(phone) + "?text=" + encodeURIComponent(text); }
  function waButton(phone, text, label) { return '<a class="wa" target="_blank" rel="noopener" href="' + esc(waLink(phone, text)) + '">' + esc(label) + "</a>"; }
  function profile() {
    openId = null;
    var on = !!me.phone;
    openScreen("My WhatsApp", '<div class="box"><div class="meta"><span class="pill ' + (on ? "done" : "closed") + '">' + (on ? "Active" : "Not active") + "</span><span>" + esc(me.name) + "</span></div>" +
      '<label class="f" for="myPhone">Your WhatsApp number, with country code</label><input id="myPhone" type="tel" inputmode="tel" placeholder="9715XXXXXXXX" value="' + esc(me.phone || "") + '">' +
      '<div class="err" id="phoneErr" hidden></div><div class="stack"><button type="button" class="primary" data-phone="save">' + (on ? "Save number" : "Activate") + "</button>" +
      (on ? waButton(me.phone, "GITECH Tasks: my WhatsApp number works.", "Send a test to myself") + '<button type="button" class="danger" data-phone="off">Turn off</button>' : "") + "</div></div>" +
      '<p class="meta">Tasks given to you go to this number. Send the test to check that it opens your own chat.</p>');
  }
  async function savePhone(value) {
    try { var r = await api("my-phone", { phone: value }); await refresh(); profile(); toast(r.phone ? "WhatsApp activated" : "WhatsApp turned off"); }
    catch (err) { $("phoneErr").textContent = err.message; $("phoneErr").hidden = false; }
  }

  async function act(path, body, done) {
    try { await api(path, body); await refresh(); if (openId) detail(openId); toast(done); }
    catch (err) { toast(err.message, true); }
  }
  function toBase64(file) {
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () { resolve(String(fr.result).split(",")[1] || ""); };
      fr.onerror = function () { reject(new Error(file.name + " could not be read")); };
      fr.readAsDataURL(file);
    });
  }
  async function sendReply(id) {
    var text = $("replyText").value.trim(), picked = Array.prototype.slice.call($("replyFiles").files), done = $("replyDone").checked, err = $("replyErr"), btn = $("replyBtn");
    function fail(m) { err.textContent = m; err.hidden = false; btn.disabled = false; }
    if (!text && !picked.length && !done) return fail("Write a message or add a file first.");
    if (picked.length > 10) return fail("Send at most 10 files at a time.");
    if (picked.some(function (f) { return f.size > 20 * 1024 * 1024; })) return fail("A file is larger than 20 MB.");
    btn.disabled = true; err.hidden = true;
    try {
      var files = [];
      for (var i = 0; i < picked.length; i++) files.push({ fileName: picked[i].name, data: await toBase64(picked[i]) });
      await api("tasks/" + encodeURIComponent(id) + "/reply", { text: text, done: done, files: files });
      await refresh(); detail(id); toast("Update sent");
    } catch (e) { fail(e.message); }
  }
  async function download(id, fileId, name) {
    var res = await fetch(base + "api/tasks/" + encodeURIComponent(id) + "/files/download", { method: "POST", headers: { authorization: "Bearer " + token(), "content-type": "application/json" }, body: JSON.stringify({ fileId: fileId }) });
    if (!res.ok) throw new Error("The file could not be downloaded.");
    var url = URL.createObjectURL(await res.blob()), a = document.createElement("a");
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  $("view").addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    var v;
    if ((v = b.getAttribute("data-open"))) detail(v);
    else if ((v = b.getAttribute("data-steps"))) { opened[v] = !opened[v]; render(); }
    else if ((v = b.getAttribute("data-move"))) {
      var to = new Date(year, month + Number(v), 1, 12);
      year = to.getFullYear(); month = to.getMonth();
      selected = day(0).slice(0, 7) === iso(to).slice(0, 7) ? day(0) : iso(to);
      render();
    }
    else if ((v = b.getAttribute("data-day"))) { selected = v; render(); showDay(); }
    else if ((v = b.getAttribute("data-meet"))) meetingForm(v, $("slot").value);
    else if ((v = b.getAttribute("data-newremind")) !== null) { openId = null; reminderForm(null, v, v ? $("slot").value : ""); }
    else if ((v = b.getAttribute("data-remindme"))) { openId = null; reminderForm(refOf(v)); }
    else if ((v = b.getAttribute("data-unremind"))) removeReminder(v);
    else if ((v = b.getAttribute("data-answer"))) answerMeeting(b.getAttribute("data-meeting"), v);
    else if ((v = b.getAttribute("data-cancel"))) { if (confirm("Cancel this meeting?")) act("meetings/" + encodeURIComponent(v) + "/cancel", {}, "Meeting cancelled"); }
    else if ((v = b.getAttribute("data-scope"))) { scope = v; render(); }
    else if ((v = b.getAttribute("data-filter"))) { filter = v; render(); }
    else if ((v = b.getAttribute("data-go"))) { scope = v === "check" ? "byme" : v; filter = v === "check" ? "done" : "active"; tab = "tasks"; render(); }
    else if (b.getAttribute("data-readall")) act("notifications/read", {}, "All read");
    else if ((v = b.getAttribute("data-note"))) {
      var task = b.getAttribute("data-task"), about = b.getAttribute("data-about");
      api("notifications/read", { ids: [v] }).then(refresh).then(function () {
        if (task) return detail(task);
        var m = meetings.find(function (x) { return x.meetingId === about; });
        if (m) { tab = "meetings"; year = Number(m.date.slice(0, 4)); month = Number(m.date.slice(5, 7)) - 1; selected = m.date; render(); showDay(); }
      }).catch(function (err) { toast(err.message, true); });
    }
  });
  $("view").addEventListener("input", function (e) {
    if (e.target.id !== "search") return;
    window.searchText = e.target.value;
    render();
    var s = $("search"); s.focus(); s.setSelectionRange(s.value.length, s.value.length);
  });
  $("screenBody").addEventListener("click", async function (e) {
    var b = e.target.closest("button"); if (!b) return;
    var use = b.getAttribute("data-usetime");
    if (use) { $("mtime").value = use; checkBusy(); return; }
    var phone = b.getAttribute("data-phone");
    if (phone) { savePhone(phone === "off" ? "" : $("myPhone").value); return; }
    if (!openId) return;
    var id = openId, at = "tasks/" + encodeURIComponent(id), v, t = find(id);
    if ((v = b.getAttribute("data-stage"))) { if (t && t.status !== v) act(at + "/stage", { stage: v }, "Moved to " + LABEL[v]); }
    else if ((v = b.getAttribute("data-set"))) { if ((v === "closed" || v === "cancelled") && !confirm((v === "closed" ? "Close " : "Cancel ") + id + "?")) return; act(at + "/status", { status: v }, "Saved"); }
    else if ((v = b.getAttribute("data-remindme"))) reminderForm(refOf(v));
    else if ((v = b.getAttribute("data-unremind"))) removeReminder(v);
    else if (b.getAttribute("data-remind")) act(at + "/remind", {}, "Reminder sent");
    else if (b.id === "noteBtn") { if ($("noteText").value.trim()) act(at + "/note", { text: $("noteText").value }, "Note saved"); }
    else if (b.id === "replyBtn") sendReply(id);
    else if ((v = b.getAttribute("data-file"))) download(id, v, b.getAttribute("data-name")).catch(function (err) { toast(err.message, true); });
  });
  $("screenBody").addEventListener("input", function (e) {
    if (e.target.id !== "rsay") return;
    var r = readReminder(e.target.value, new Date());
    $("rtext").value = r.text;
    if (r.date) { $("rdate").value = r.date; $("rtime").value = r.time; }
  });
  $("screenBody").addEventListener("change", function (e) {
    if ($("mform") && (e.target.name === "who" || ["mdate", "mtime", "mlen"].indexOf(e.target.id) >= 0)) checkBusy();
  });
  $("screenBody").addEventListener("submit", async function (e) {
    e.preventDefault();
    if (e.target.id === "mform") return saveMeeting();
    if (e.target.id === "rform") return saveReminder();
    $("formErr").hidden = true; $("saveBtn").disabled = true;
    try {
      var r = await api("tasks", { title: $("title").value, description: $("description").value, assigneeUsername: $("assignee").value, dueDate: $("dueDate").value, priority: $("priority").value, projectId: $("project").value });
      await refresh(); detail(r.task.taskId); toast("Task created");
    } catch (err) { $("formErr").textContent = err.message; $("formErr").hidden = false; $("saveBtn").disabled = false; }
  });
  function calMenu(open) { $("calMenu").hidden = !open; $("calBtn").setAttribute("aria-expanded", String(open)); }
  document.addEventListener("click", function (e) {
    if (e.target.closest("#calBtn")) return calMenu($("calMenu").hidden);
    var b = e.target.closest("[data-tab]"); if (b) { tab = b.getAttribute("data-tab"); render(); window.scrollTo(0, 0); }
    calMenu(false);
  });
  $("addBtn").onclick = newTask;
  $("meBtn").onclick = profile;
  $("backBtn").onclick = closeScreen;
  $("refreshBtn").onclick = function () { refresh().then(function () { toast("Up to date"); }).catch(function (err) { toast(err.message, true); }); };
  async function start() {
    await refresh();
    var id = location.hash.slice(1); if (id && find(id)) detail(id);
  }
  $("login").addEventListener("submit", async function (e) {
    e.preventDefault(); $("loginErr").hidden = true; $("loginBtn").disabled = true;
    try {
      var res = await fetch(root + "api/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: $("user").value, password: $("pass").value }) });
      var r = await res.json();
      if (!r.ok) throw new Error(r.error || "Sign-in failed");
      localStorage.setItem(KEY, r.token); $("pass").value = ""; await start();
    } catch (err) { $("loginErr").textContent = err.message; $("loginErr").hidden = false; }
    $("loginBtn").disabled = false;
  });
  if (token()) start().catch(function (err) { if (token()) toast(err.message, true); });
  else showLogin();
  setInterval(function () { if (token() && $("screen").hidden && !$("app").hidden && !(document.activeElement && document.activeElement.id === "search")) refresh().catch(function () {}); }, 30000);
})();
</script>
</body>
</html>
`;
