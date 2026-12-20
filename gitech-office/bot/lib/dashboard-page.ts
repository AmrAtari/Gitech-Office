// The maintenance office dashboard (served by bot/channels/office.ts).
// A side menu opens one page at a time; the home page shows statistics only.
// The work itself (reports, feedback, cases, records) is on the other pages. Plain HTML/CSS/JS, no build step. Every value from
// the records is escaped before display. String.raw keeps backslashes as
// written; the script uses no template literals.

import { DASHBOARD_DESIGN } from "./dashboard-design.ts";
import { DASHBOARD_LOGO } from "./dashboard-logo.ts";
import { VIEW_SWITCH_HTML } from "./view-switch.ts";
import { CONTRACT_TYPES, UAE_AREAS, UAE_CITIES, VISIT_PURPOSES } from "./model.ts";

const titleCase = (s: string) => { const t = s.toLowerCase(); return t.charAt(0).toUpperCase() + t.slice(1); };
const filterOptions = (values: readonly string[]) => values.map((v) => '<option value="' + v + '">' + titleCase(v) + "</option>").join("");
const PURPOSE_FILTER_OPTIONS = filterOptions(VISIT_PURPOSES);
const CONTRACT_FILTER_OPTIONS = filterOptions(CONTRACT_TYPES);
const CITY_OPTIONS = UAE_CITIES.map((c) => '<option value="' + c + '">' + c + "</option>").join("");
const AREAS_JSON = JSON.stringify(UAE_AREAS);

export const DASHBOARD_HTML = String.raw`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>GITECH Office — Maintenance</title>
<style>
  :root {
    --bg:#f4f5fb; --panel:#fff; --ink:#171a2e; --muted:#646a82; --line:#e7e8f2;
    --brand:#4f46e5; --brand-2:#257de0; --brand-soft:#eeedfd;
    --red:#b42318; --red-soft:#fdecea; --amber:#955706; --amber-soft:#fff4dc; --green:#137333; --green-soft:#e6f4ea; --grey-soft:#eff0f6;
    --star:#f2a600; --side:#14162b; --shadow:0 1px 2px rgba(20,22,43,.05), 0 8px 24px rgba(20,22,43,.06);
    --s1:#257de0; --s2:#f47230; --s3:#00b894; --s4:#f2a600; --s5:#ee7fac;
    --good:#0aac23; --warn:#fbb315; --crit:#dc3c3d;
  }
  * { box-sizing:border-box; }
  body { margin:0; font:14px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; color:var(--ink); background:var(--bg); }
  svg.ic { width:18px; height:18px; flex:none; fill:none; stroke:currentColor; stroke-width:1.8; stroke-linecap:round; stroke-linejoin:round; }
  button { font:inherit; cursor:pointer; border-radius:10px; border:1px solid var(--line); background:#fff; color:var(--ink); padding:8px 14px; font-weight:550; transition:background .15s, box-shadow .15s, transform .15s; }
  button:hover { background:var(--grey-soft); }
  button:focus-visible, a:focus-visible, input:focus-visible, select:focus-visible, textarea:focus-visible, summary:focus-visible { outline:2px solid var(--brand); outline-offset:2px; }
  button.primary { background:linear-gradient(120deg, var(--brand), var(--brand-2)); border-color:transparent; color:#fff; font-weight:650; box-shadow:0 4px 12px rgba(79,70,229,.25); }
  button.primary:hover { transform:translateY(-1px); }
  button.primary:disabled { background:#b9bbd6; box-shadow:none; transform:none; cursor:default; }
  button.danger { color:var(--red); border-color:#f1b5ae; }
  button.iconbtn { display:inline-flex; align-items:center; gap:7px; }
  input, select, textarea { font:inherit; color:var(--ink); }

  /* side menu */
  .app { display:grid; grid-template-columns:248px minmax(0, 1fr); min-height:100vh; }
  .side { background:var(--side); color:#c9cbe0; padding:18px 14px; display:flex; flex-direction:column; gap:4px; position:sticky; top:0; height:100vh; overflow:auto; z-index:4; }
  .logo { display:flex; align-items:center; gap:11px; padding:2px 8px 18px; color:#fff; }
  .logo .mark { width:38px; height:38px; border-radius:12px; background:linear-gradient(135deg, #6d5df6, var(--brand-2)); display:flex; align-items:center; justify-content:center; font-weight:800; font-size:18px; }
  .logo b { display:block; font-size:15px; letter-spacing:.3px; } .logo small { color:#8f93b3; font-size:12px; }
  .menutitle { font-size:11px; text-transform:uppercase; letter-spacing:.9px; color:#70749a; padding:10px 10px 4px; }
  .nav { display:flex; align-items:center; gap:11px; width:100%; text-align:left; background:none; border:0; color:inherit; padding:10px 12px; border-radius:11px; font-weight:500; }
  .nav:hover { background:rgba(255,255,255,.07); color:#fff; }
  .nav.on { background:linear-gradient(120deg, #5b50ec, var(--brand-2)); color:#fff; font-weight:650; box-shadow:0 6px 16px rgba(37,125,224,.3); }
  .nav .badge { margin-left:auto; background:rgba(255,255,255,.16); color:#fff; border-radius:999px; min-width:22px; padding:0 7px; font-size:11.5px; font-weight:700; text-align:center; }
  .nav .badge:empty { display:none; }
  .side .grow { flex:1; }
  a.nav { text-decoration:none; box-sizing:border-box; }
  .side .tool { display:flex; align-items:center; justify-content:center; gap:8px; width:100%; background:rgba(255,255,255,.06); border-color:rgba(255,255,255,.1); color:#fff; margin-top:6px; }
  .side .tool:hover { background:rgba(255,255,255,.13); }
  #waBtn.on { background:#168a45; border-color:#168a45; }

  /* top bar */
  .top { position:sticky; top:0; z-index:3; background:rgba(244,245,251,.9); backdrop-filter:blur(8px); border-bottom:1px solid var(--line); padding:12px 28px; display:flex; gap:12px; align-items:center; flex-wrap:wrap; }
  .top h1 { margin:0; font-size:21px; font-weight:700; letter-spacing:-.2px; line-height:1.2; }
  .top .sub { color:var(--muted); font-size:12.5px; }
  .top .spacer { flex:1; }
  .top input, .top select { padding:8px 10px; border-radius:10px; border:1px solid var(--line); background:#fff; }
  .who { display:flex; gap:6px; align-items:center; }
  .updated { font-size:12px; color:var(--muted); }
  #menuBtn { display:none; }
  main { padding:22px 28px 60px; max-width:1400px; width:100%; margin:0 auto; }
  .view { display:none; } .view.on { display:block; animation:rise .25s ease-out; }
  @keyframes rise { from { opacity:0; transform:translateY(6px); } to { opacity:1; transform:none; } }
  @media (prefers-reduced-motion:reduce) { .view.on { animation:none; } * { transition:none !important; } }
  .scrim { display:none; }
  @media (max-width:900px) {
    .app { display:block; }
    .side { position:fixed; left:0; top:0; bottom:0; width:260px; height:auto; transform:translateX(-101%); transition:transform .2s; z-index:8; }
    body.menu .side { transform:none; }
    body.menu .scrim { display:block; position:fixed; inset:0; background:rgba(20,22,43,.45); z-index:7; }
    #menuBtn { display:inline-flex; }
    .top, main { padding-left:16px; padding-right:16px; }
    .top { position:static; }
  }

  .note { color:var(--muted); font-size:12.5px; margin:6px 0 0; }
  .banner { display:none; background:var(--red-soft); border:1px solid #f1b5ae; color:var(--red); border-radius:14px; padding:12px 16px; margin-bottom:16px; font-weight:650; }
  .banner .row { cursor:pointer; padding:4px 0; font-weight:400; }

  /* statistics */
  .kpis { display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:14px; margin-bottom:16px; }
  @media (min-width:1500px) { .kpis { grid-template-columns:repeat(6, minmax(0, 1fr)); } }
  @media (max-width:640px) { .kpis { grid-template-columns:repeat(2, minmax(0, 1fr)); } }
  .kpi { display:block; text-align:left; border:1px solid var(--line); border-radius:18px; padding:16px 18px; box-shadow:var(--shadow); position:relative; overflow:hidden; }
  .kpi:hover { background:#fff; transform:translateY(-2px); box-shadow:0 12px 30px rgba(20,22,43,.11); }
  .kpi::after { content:""; position:absolute; right:-28px; top:-28px; width:92px; height:92px; border-radius:50%; background:var(--tint); opacity:.13; }
  .kpi .ico { width:38px; height:38px; border-radius:12px; display:flex; align-items:center; justify-content:center; color:#fff; background:var(--tint); margin-bottom:10px; }
  .kpi .label { display:block; color:var(--muted); font-size:12.5px; font-weight:600; }
  .kpi .big { display:block; font-size:32px; font-weight:750; line-height:1.2; letter-spacing:-.5px; }
  .kpi .small { display:block; color:var(--muted); font-size:12px; font-weight:400; }

  .charts { display:grid; grid-template-columns:repeat(12, minmax(0, 1fr)); gap:16px; }
  .panel { grid-column:span 4; background:var(--panel); border:1px solid var(--line); border-radius:18px; padding:16px 18px 18px; box-shadow:var(--shadow); min-width:0; }
  .panel.w8 { grid-column:span 8; } .panel.w6 { grid-column:span 6; }
  @media (max-width:1180px) { .panel, .panel.w8, .panel.w6 { grid-column:span 12; } }
  .panel h2 { margin:0; font-size:15px; font-weight:700; }
  .panel .hint { color:var(--muted); font-size:12px; margin:0 0 14px; }
  .cols { display:flex; align-items:flex-end; gap:2px; height:190px; border-bottom:1px solid #c2c2c2; }
  .col { flex:1; height:100%; display:flex; flex-direction:column; justify-content:flex-end; align-items:center; min-width:0; }
  .col i { display:block; width:100%; max-width:26px; background:var(--s1); border-radius:4px 4px 0 0; }
  .col:hover i { filter:brightness(.85); } .col:hover { background:var(--grey-soft); }
  .col em { font-style:normal; font-size:11.5px; color:var(--muted); margin-bottom:3px; }
  .xaxis { display:flex; gap:2px; margin-top:5px; } .xaxis span { flex:1; text-align:center; font-size:11px; color:var(--muted); min-width:0; overflow:hidden; white-space:nowrap; }
  @media (max-width:600px) { .xaxis span:nth-child(even) { visibility:hidden; } }
  .donutwrap { display:flex; gap:18px; align-items:center; flex-wrap:wrap; }
  .donut { width:150px; height:150px; flex:none; }
  .donut circle { fill:none; stroke-width:18; }
  .donut text { fill:var(--ink); text-anchor:middle; }
  .legend { flex:1; min-width:150px; }
  .legend div { display:flex; gap:8px; align-items:center; padding:3px 0; font-size:13px; }
  .legend b { margin-left:auto; font-variant-numeric:tabular-nums; }
  .dot { width:10px; height:10px; border-radius:3px; flex:none; }
  .hbar { display:grid; grid-template-columns:minmax(70px, 34%) 1fr 34px; gap:10px; align-items:center; padding:5px 0; font-size:13px; }
  .hbar .name { overflow:hidden; white-space:nowrap; text-overflow:ellipsis; }
  .hbar .track { background:var(--grey-soft); border-radius:4px; height:12px; overflow:hidden; }
  .hbar i { display:block; height:100%; border-radius:0 4px 4px 0; background:var(--s1); }
  .hbar b { text-align:right; font-variant-numeric:tabular-nums; }
  .mix { display:flex; gap:2px; height:18px; border-radius:6px; overflow:hidden; background:var(--grey-soft); margin-bottom:12px; }
  .mix i { display:block; height:100%; }
  .score { display:flex; align-items:baseline; gap:10px; margin-bottom:8px; } .score strong { font-size:40px; font-weight:750; line-height:1; }
  .panel details { margin-top:10px; font-size:12.5px; } .panel summary { cursor:pointer; color:var(--brand); font-weight:600; }
  .tip { position:fixed; display:none; background:var(--ink); color:#fff; font-size:12px; padding:5px 9px; border-radius:7px; pointer-events:none; z-index:30; white-space:nowrap; }

  /* lists */
  section.box { background:var(--panel); border:1px solid var(--line); border-radius:18px; overflow:hidden; box-shadow:var(--shadow); }
  section.box > h2 { margin:0; padding:14px 18px; font-size:15px; display:flex; align-items:center; gap:8px; border-bottom:1px solid var(--line); }
  section.box > h2 .count { margin-left:auto; }
  .count { background:var(--brand-soft); color:var(--brand); border-radius:999px; padding:0 10px; font-size:12px; font-weight:700; }
  .toolbar { display:flex; gap:10px; align-items:center; flex-wrap:wrap; margin-bottom:14px; }
  .chips { display:flex; gap:8px; flex-wrap:wrap; }
  .chip { border-radius:999px; padding:6px 14px; font-size:13px; }
  .chip.on { background:var(--ink); border-color:var(--ink); color:#fff; }
  .chip .n { margin-left:7px; background:rgba(127,130,160,.18); border-radius:999px; padding:0 7px; font-size:11.5px; }
  .toolbar .count { margin-left:auto; }
  .cards { display:grid; grid-template-columns:repeat(auto-fill, minmax(min(300px, 100%), 1fr)); gap:10px; }
  .cards > .empty { grid-column:1 / -1; background:var(--panel); border:1px dashed #d3d5e6; border-radius:18px; padding:44px 16px; }
  .card { background:var(--panel); border:1px solid var(--line); border-top:4px solid #d9dbea; border-radius:14px; padding:12px 14px; cursor:pointer; box-shadow:var(--shadow); display:flex; flex-direction:column; gap:6px; transition:transform .15s, box-shadow .15s; min-width:0; }
  .card:hover { transform:translateY(-2px); box-shadow:0 14px 32px rgba(20,22,43,.12); }
  .card.e-red { border-top-color:var(--crit); } .card.e-amber { border-top-color:var(--warn); } .card.e-green { border-top-color:var(--good); } .card.e-blue { border-top-color:var(--brand-2); }
  .card .line1 { display:flex; gap:8px; align-items:center; flex-wrap:wrap; }
  .card .who2 { color:var(--muted); font-size:12.5px; margin-top:2px; }
  .card .tags { display:flex; gap:5px; flex-wrap:wrap; margin-top:2px; }
  .card .side2 { color:var(--muted); font-size:12px; margin-top:auto; display:flex; justify-content:space-between; }
  .card .side2 span:last-child { color:var(--brand); font-weight:650; }
  .card blockquote, .reviewbox blockquote { margin:8px 0 0; padding:8px 11px; background:#f7f7fc; border-left:3px solid #cfd1e6; border-radius:8px; color:var(--ink); font-size:13px; }
  .stars { color:var(--star); letter-spacing:1px; font-size:15px; }
  .stars .off { color:#d9dbe6; }
  .mono { font-family:Consolas, "Cascadia Mono", monospace; font-size:12.5px; }
  .mflag { color:var(--amber); font-size:10.5px; font-weight:700; margin-left:6px; text-transform:uppercase; letter-spacing:.5px; }
  .empty { color:var(--muted); padding:22px 16px; font-size:13px; text-align:center; }
  .pill { display:inline-block; border-radius:999px; padding:2px 10px; font-size:12px; font-weight:600; white-space:nowrap; background:var(--grey-soft); color:var(--muted); }
  .p-red { background:var(--red-soft); color:var(--red); } .p-amber { background:var(--amber-soft); color:var(--amber); }
  .p-green { background:var(--green-soft); color:var(--green); } .p-blue { background:var(--brand-soft); color:var(--brand); }
  .grid2 { display:grid; grid-template-columns:repeat(auto-fit, minmax(min(380px, 100%), 1fr)); gap:16px; }
  .list .row { display:flex; gap:10px; align-items:baseline; padding:11px 18px; border-bottom:1px solid var(--line); cursor:pointer; }
  .list .row:hover { background:var(--brand-soft); } .list .row:last-child { border-bottom:0; }
  .list .row .main { flex:1; min-width:0; } .list .row .meta { color:var(--muted); font-size:12.5px; }
  .tablewrap { overflow-x:auto; }
  table { width:100%; border-collapse:collapse; background:var(--panel); }
  th, td { text-align:left; padding:10px 14px; border-bottom:1px solid var(--line); vertical-align:top; }
  th { background:#fafaff; color:var(--muted); font-weight:600; font-size:12.5px; white-space:nowrap; }
  td.nowrap, td.mono { white-space:nowrap; }
  tbody tr[data-report], tbody tr[data-case] { cursor:pointer; } tbody tr[data-report]:hover, tbody tr[data-case]:hover { background:var(--brand-soft); }
  .filters { display:flex; flex-wrap:wrap; gap:8px; padding:14px 18px; border-bottom:1px solid var(--line); }
  .filters input, .filters select { padding:8px 10px; border:1px solid var(--line); border-radius:10px; background:#fff; }
  .filters input[name=q] { flex:1; min-width:220px; }
  #repFilters { background:var(--panel); border:1px solid var(--line); border-radius:14px; margin-bottom:12px; }
  .workers { display:grid; grid-template-columns:repeat(auto-fit, minmax(min(200px, 100%), 1fr)); gap:14px; margin-bottom:16px; }
  .worker { background:var(--panel); border:1px solid var(--line); border-radius:16px; padding:14px 16px; box-shadow:var(--shadow); }
  .worker h3 { margin:0 0 8px; font-size:14px; }
  .worker .stat { display:flex; justify-content:space-between; color:var(--muted); font-size:12.5px; padding:3px 0; }
  .worker .stat b { color:var(--ink); }
  .review { background:var(--brand-soft); border-radius:14px; padding:14px 16px; margin-bottom:16px; white-space:pre-wrap; }

  form.act { background:#fafaff; border:1px solid var(--line); border-radius:14px; padding:14px 16px; margin:10px 0 16px; }
  form.act h4 { margin:0 0 6px; font-size:14px; }
  form.act label.f { display:block; font-size:12.5px; color:var(--muted); margin:8px 0 3px; }
  form.act input:not([type=checkbox]), form.act textarea, form.act select { width:100%; padding:8px 10px; border:1px solid var(--line); border-radius:10px; background:#fff; }
  form.act textarea { min-height:70px; resize:vertical; }
  form.act .cb { display:flex; gap:6px; align-items:center; margin-top:10px; font-size:13px; }
  .eqgrid { display:grid; grid-template-columns:repeat(auto-fit, minmax(min(180px, 100%), 1fr)); gap:0 12px; }
  .btnrow { display:flex; gap:8px; flex-wrap:wrap; margin-top:12px; align-items:center; }
  details.more { margin-top:10px; } details.more summary { cursor:pointer; color:var(--brand); font-weight:600; font-size:13px; }

  /* review drawer */
  .drawer-bg { position:fixed; inset:0; background:rgba(20,22,43,.45); display:none; z-index:9; }
  /* Pop-up window centred on the screen; it scrolls inside, the page behind does not. */
  .drawer { position:fixed; top:50%; left:50%; transform:translate(-50%, -50%); width:min(900px, calc(100vw - 32px)); max-height:calc(100vh - 32px); background:var(--panel); border-radius:16px; box-shadow:0 24px 70px rgba(0,0,0,.30); overflow:auto; overscroll-behavior:contain; display:none; z-index:10; }
  body.modal-open { overflow:hidden; }
  @media (max-width: 640px) { .drawer, .drawer.reportdrawer { width:100vw; height:100vh; max-height:100vh; border-radius:0; } }
  .drawer.open, .drawer-bg.open { display:block; }
  .drawer .head { position:sticky; top:0; background:var(--side); color:#fff; padding:14px 22px; display:flex; align-items:center; gap:10px; z-index:2; }
  .drawer .head h2 { margin:0; font-size:17px; } .drawer .head .spacer { flex:1; }
  .drawer .body { padding:16px 22px 40px; }
  .drawer .head button { margin:0; width:auto; padding:7px 13px; font-size:12.5px; background:rgba(255,255,255,.12); color:#fff; border:1px solid rgba(255,255,255,.25); }
  .drawer.reportdrawer { width:min(1000px, calc(100vw - 32px)); height:calc(100vh - 32px); overflow:hidden; }
  .drawer.reportdrawer.open { display:flex; flex-direction:column; }
  .drawer.reportdrawer .body { padding:0; flex:1; overflow:hidden; }
  #reportFrame { width:100%; height:100%; border:0; }
  .drawer h3 { font-size:14px; margin:22px 0 8px; }
  .tracker { display:flex; margin:4px 0 14px; }
  .tracker .t { flex:1; text-align:center; font-size:12px; color:var(--muted); position:relative; padding-top:26px; }
  .tracker .t::before { content:""; position:absolute; top:6px; left:50%; transform:translateX(-50%); width:16px; height:16px; border-radius:50%; background:var(--grey-soft); border:2px solid #cfd1e0; z-index:1; }
  .tracker .t:not(:last-child)::after { content:""; position:absolute; top:13px; left:50%; width:100%; height:2px; background:#cfd1e0; }
  .tracker .t.done { color:var(--green); font-weight:600; } .tracker .t.done::before { background:var(--good); border-color:var(--good); }
  .tracker .t.now { color:var(--amber); font-weight:600; } .tracker .t.now::before { background:#fff; border-color:var(--warn); }
  .reviewbox { border:1px solid var(--line); border-radius:14px; padding:14px 16px; margin-bottom:10px; }
  .reviewbox.red { border-color:#f1b5ae; background:#fffafa; } .reviewbox.amber { border-color:#f3d39c; background:#fffcf5; } .reviewbox.green { border-color:#bfe3c9; background:#fbfefc; }
  .reviewbox h4 { margin:0 0 6px; font-size:13.5px; }
  .reviewbox ul { margin:4px 0 0; padding-left:18px; }
  dl.kv { display:grid; grid-template-columns:160px 1fr; gap:4px 12px; margin:0; }
  dl.kv dt { color:var(--muted); } dl.kv dd { margin:0; white-space:pre-wrap; word-break:break-word; }
  .audit .row { padding:6px 0; border-bottom:1px solid var(--line); }
  .audit .meta { color:var(--muted); font-size:12px; }
  .toast { position:fixed; left:50%; bottom:20px; transform:translateX(-50%); background:var(--ink); color:#fff; padding:11px 18px; border-radius:12px; display:none; max-width:90%; z-index:20; box-shadow:var(--shadow); }
  .toast.err { background:var(--red); }
  .linkbox { display:none; background:var(--panel); border:1px solid var(--line); border-radius:16px; padding:14px 18px; margin-bottom:16px; box-shadow:var(--shadow); }
  .linkbox code { display:block; background:var(--grey-soft); padding:6px 8px; border-radius:8px; margin:6px 0 2px; word-break:break-all; }
  a.wa { display:inline-block; background:#168a45; color:#fff; font-weight:700; padding:9px 16px; border-radius:10px; text-decoration:none; }
  #waBox img { display:block; margin:10px 0; border:8px solid #fff; box-shadow:0 0 0 1px var(--line); }
  .menuwrap { position:relative; } .menuwrap:has(#userBtn) { margin-left:auto; }
  .top .bell { position:relative; width:38px; height:38px; padding:0; border-radius:50%; display:grid; place-items:center; }
  .bell svg { width:19px; height:19px; fill:none; stroke:currentColor; stroke-width:1.8; stroke-linecap:round; stroke-linejoin:round; }
  .bell .count { position:absolute; top:-3px; right:-3px; background:var(--brand); color:#fff; border:2px solid #fff; border-radius:999px; min-width:20px; height:20px; padding:0 4px; font-size:10px; line-height:16px; font-weight:700; }
  .bell .count:empty { display:none; }
  body .top .user { display:flex; align-items:center; gap:9px; border-radius:999px; padding:4px 12px 4px 4px; font-size:12px; font-weight:550; }
  body .top .bell { border-radius:50%; }
  .avatar { width:30px; height:30px; border-radius:50%; background:var(--brand-soft); color:var(--brand); display:grid; place-items:center; font-weight:700; font-size:13px; }
  .drop { position:absolute; right:0; top:calc(100% + 8px); background:#fff; border:1px solid #e6e4e0; border-radius:12px; box-shadow:0 12px 34px rgba(20,22,43,.14); z-index:20; overflow:hidden; text-align:left; }
  .drop[hidden] { display:none; }
  .drop.notes { width:min(340px, calc(100vw - 32px)); max-height:400px; overflow-y:auto; }
  .drop .title { padding:11px 14px; font-weight:650; font-size:12.5px; border-bottom:1px solid #e6e4e0; }
  .drop .item { display:block; width:100%; text-align:left; border:0; border-radius:0; border-bottom:1px solid #e6e4e0; padding:11px 14px; font-weight:450; font-size:12.5px; white-space:normal; }
  .drop .item:last-child { border-bottom:0; }
  .drop .item small { display:block; color:#6f6b67; margin-top:2px; }
  .drop .nothing { padding:16px 14px; color:#6f6b67; font-size:12.5px; }
  .drop.account { min-width:200px; }
  .drop.account .info { padding:12px 14px; border-bottom:1px solid #e6e4e0; }
  .drop.account .info b { display:block; }
  .drop.account .info span { color:#6f6b67; font-size:12px; }
  @media (max-width:640px) { .top .user #meLabel { display:none; } .drop.notes { position:fixed; left:16px; right:16px; top:64px; width:auto; } }
</style>
<style>${DASHBOARD_DESIGN}</style>
</head>
<body>
<svg xmlns="http://www.w3.org/2000/svg" style="display:none">
  <symbol id="i-dash" viewBox="0 0 24 24"><path d="M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-3H4zM14 7h6V4h-6z"/></symbol>
  <symbol id="i-report" viewBox="0 0 24 24"><path d="M7 3h7l5 5v13H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM14 3v5h5M9 13h6M9 17h6"/></symbol>
  <symbol id="i-chat" viewBox="0 0 24 24"><path d="M21 11.5a8.5 8.5 0 0 1-12.4 7.5L3 21l1.9-5.4A8.5 8.5 0 1 1 21 11.5z"/></symbol>
  <symbol id="i-case" viewBox="0 0 24 24"><path d="M12 3 2 20h20zM12 10v4M12 17.5v.1"/></symbol>
  <symbol id="i-day" viewBox="0 0 24 24"><path d="M5 5h14a1 1 0 0 1 1 1v14H4V6a1 1 0 0 1 1-1zM4 10h16M8 3v4M16 3v4M9 15l2 2 4-4"/></symbol>
  <symbol id="i-records" viewBox="0 0 24 24"><path d="M4 5h16v4H4zM5 9v10h14V9M10 13h4"/></symbol>
  <symbol id="i-lift" viewBox="0 0 24 24"><path d="M5 3h14v18H5zM12 3v18M7.5 10 9 8l1.5 2M13.5 14l1.5 2 1.5-2"/></symbol>
  <symbol id="i-check" viewBox="0 0 24 24"><path d="M5 12.5 10 17 19 7"/></symbol>
  <symbol id="i-star" viewBox="0 0 24 24"><path d="m12 4 2.4 5 5.6.7-4.1 3.8 1.1 5.5-5-2.8-5 2.8 1.1-5.5L4 9.700 9.6 9z"/></symbol>
  <symbol id="i-clock" viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2"/></symbol>
  <symbol id="i-refresh" viewBox="0 0 24 24"><path d="M20 11a8 8 0 1 0-.6 4M20 4v7h-7"/></symbol>
  <symbol id="i-link" viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/></symbol>
  <symbol id="i-menu" viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></symbol>
  <symbol id="i-user" viewBox="0 0 24 24"><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20a8 8 0 0 1 16 0"/></symbol>
</svg>
<div class="app">
<aside class="side">
  <div class="logo"><div class="mark">G</div><div><b>GITECH Office</b><small>Maintenance</small></div></div>
  <div class="dashboard-logo"><img src="${DASHBOARD_LOGO}" alt="GITECH"><span>LIFT &amp; ESCALATORS</span></div>
  <div class="menutitle">Overview</div>
  <button type="button" class="nav on" data-nav="dashboard"><svg class="ic"><use href="#i-dash"/></svg>Dashboard</button>
  <div class="menutitle">Daily work</div>
  <button type="button" class="nav" data-nav="reports"><svg class="ic"><use href="#i-report"/></svg>Reports<span class="badge" id="navReports"></span></button>
  <button type="button" class="nav" data-nav="feedback"><svg class="ic"><use href="#i-chat"/></svg>Client feedback<span class="badge" id="navFeedback"></span></button>
  <div class="menutitle">Registers</div>
  <button type="button" class="nav" data-nav="records"><svg class="ic"><use href="#i-records"/></svg>All records</button>
  <a class="nav" data-page="projects/"><svg class="ic"><use href="#i-records"/></svg>Projects</a>
  <a class="nav" data-page="tasks/" id="navTasks"><svg class="ic"><use href="#i-case"/></svg>Tasks</a>
  <button type="button" class="nav" data-nav="equipment"><svg class="ic"><use href="#i-lift"/></svg>Equipment</button>
  <button type="button" class="nav" data-nav="archive" id="navArchive"><svg class="ic"><use href="#i-day"/></svg>Archive</button>
  <button type="button" class="nav" data-nav="users" id="navUsers"><svg class="ic"><use href="#i-user"/></svg>Users</button>
  <div id="allPages" style="display:none">
    <div class="menutitle">All pages</div>
    <a class="nav" data-page=""><svg class="ic"><use href="#i-dash"/></svg>Main dashboard</a>
    <a class="nav" data-page="maintenance/"><svg class="ic"><use href="#i-report"/></svg>Maintenance team</a>
    <a class="nav" data-page="contracts/"><svg class="ic"><use href="#i-records"/></svg>Contracts</a>
    <a class="nav" data-page="technician/" target="_blank"><svg class="ic"><use href="#i-lift"/></svg>Technician form</a>
  </div>
  <div class="grow"></div>
  <button type="button" class="tool" id="waBtn">WhatsApp</button>
  <button type="button" class="tool" id="linkBtn"><svg class="ic"><use href="#i-link"/></svg>Technician link</button>
</aside>
<div class="scrim" id="scrim"></div>
<div>
<header class="top">
  <button type="button" id="menuBtn" class="iconbtn" aria-label="Menu"><svg class="ic"><use href="#i-menu"/></svg></button>
  <div><h1 id="pageTitle">Dashboard</h1><div class="sub" id="pageSub">Statistics for the maintenance office</div></div>
  <div class="spacer"></div>
  <span class="updated" id="updated"></span>
  <input type="date" id="day" aria-label="Day">
  <button type="button" id="refresh" class="iconbtn"><svg class="ic"><use href="#i-refresh"/></svg>Refresh</button>
  <div class="menuwrap">
    <button type="button" class="bell" id="bellBtn" aria-label="Notifications" aria-expanded="false"><svg viewBox="0 0 24 24"><path d="M18 9a6 6 0 0 0-12 0c0 7-2.5 8-2.5 8h17S18 16 18 9M10 21a2.2 2.2 0 0 0 4 0"/></svg><span class="count" id="bellCount"></span></button>
    <div class="drop notes" id="bellMenu" hidden><div class="title">Reports received from technicians</div><div id="alerts"></div></div>
  </div>
  <div class="menuwrap">
    <button type="button" class="user" id="userBtn" aria-expanded="false"><span class="avatar" id="meAvatar"></span><span id="meLabel">Not signed in</span><span aria-hidden="true">▾</span></button>
    <div class="drop account" id="userMenu" hidden>
      <div class="info"><b id="meName"></b><span id="meRole"></span></div>
      <button type="button" class="item" id="signOutBtn">Log out</button>
    </div>
  </div>
</header>
<main>
  <div class="linkbox" id="waBox"></div>
  <div class="linkbox" id="linkBox"></div>
  <div class="banner" id="safety"></div>

  <div class="view on" id="view-dashboard">
    <div class="dashboard-intro">
      <div>
        <div class="eyebrow">Maintenance office</div>
        <h2 id="introTitle">Good morning</h2>
        <p id="introSub">What came in today, what needs attention, and what has been saved.</p>
      </div>
      <div class="workspace-tag"><svg class="ic"><use href="#i-lift"/></svg> GITECH Lift &amp; Escalators</div>
    </div>

    <div class="focus-banner">
      <div class="focus-copy">
        <div class="eyebrow" id="focusEyebrow">Today's focus</div>
        <h2 id="focusTitle">Loading…</h2>
        <p id="focusSub"></p>
        <div class="focus-actions">
          <button type="button" data-go="reports:review">Review reports</button>
          <button type="button" data-go="feedback:review">Client feedback</button>
        </div>
      </div>
      <div class="lift-art">
        <div class="lift-orbit"></div>
        <div class="lift-frame">
          <div class="lift-number" id="focusLiftNumber">—</div>
          <div class="lift-doors"><i></i><i></i></div>
        </div>
        <div class="lift-caption">GITECH · MAINTENANCE</div>
      </div>
    </div>

    <div class="kpis" id="kpis"></div>

    <div class="section-heading"><h2>Overview</h2><span>Last 14 days · all reports</span></div>
    <div class="charts">
      <div class="panel w8"><h2>Reports received</h2><p class="hint">Last 14 days up to the selected day</p><div id="chartTrend"></div></div>
      <div class="panel"><h2>Report status</h2><p class="hint">All reports</p><div id="chartStatus"></div></div>
      <div class="panel"><h2>Client rating</h2><p class="hint">All ratings received</p><div id="chartRating"></div></div>
      <div class="panel"><h2>Feedback type</h2><p class="hint">All feedback received</p><div id="chartMix"></div></div>
      <div class="panel"><h2>From visit to record</h2><p class="hint">How far all reports have got</p><div id="chartFunnel"></div></div>
      <div class="panel w6"><h2>Busiest buildings</h2><p class="hint">Reports per building, top 6</p><div id="chartBuildings"></div></div>
      <div class="panel w6"><h2>WhatsApp requests</h2><p class="hint">Where each report's rating request stands</p><div id="chartWa"></div></div>
    </div>

    <div class="dashboard-footer">
      <span>GITECH Maintenance Office</span>
      <span>Reports, feedback and records · updates every minute</span>
    </div>
  </div>

  <div class="view" id="view-reports" data-viewable="grid">
    <div class="toolbar"><div class="chips" id="repChips"></div><span class="count" id="repCount">0</span></div>
    <form class="filters" id="repFilters" autocomplete="off">
      <input name="q" placeholder="Search report ID, client, building, city, equipment or technician">
      <select name="purposeOfVisit"><option value="">Any purpose</option>${PURPOSE_FILTER_OPTIONS}</select>
      <select name="contractType"><option value="">Any contract</option>${CONTRACT_FILTER_OPTIONS}</select>
      <input name="building" placeholder="Building">
      <select name="city" data-r-city><option value="">All cities</option>${CITY_OPTIONS}</select>
      <select name="area" data-r-area><option value="">All areas</option></select>
      <input name="technician" placeholder="Technician">
      <input type="date" name="dateFrom" aria-label="Visit from"> <input type="date" name="dateTo" aria-label="Visit to">
      <button type="reset">Clear</button>
    </form>
    <div class="cards" id="repCards"></div>
  </div>

  <div class="view" id="view-feedback" data-viewable="grid">
    <div class="toolbar"><div class="chips" id="fbChips"></div><span class="count" id="fbCount">0</span></div>
    <div class="cards" id="fbCards"></div>
  </div>

  <div class="view" id="view-archive" data-viewable="list">
    <p class="note">Records you (Admin / Manager) have deleted. Restore them here.</p>
    <section class="box"><h2>Archived reports <span class="count" id="trashCount">0</span></h2>
      <div class="tablewrap"><table><thead><tr><th>Report ID</th><th>Client</th><th>Building</th><th>Deleted</th><th>By</th><th></th></tr></thead><tbody id="trashRows"></tbody></table></div></section>
    <section class="box" style="margin-top:16px"><h2>Archived equipment <span class="count" id="eqTrashCount">0</span></h2>
      <div class="tablewrap"><table><thead><tr><th>Equipment ID</th><th>Client</th><th>Building</th><th>Type</th><th></th></tr></thead><tbody id="eqTrashRows"></tbody></table></div></section>
  </div>

  <div class="view" id="view-users" data-viewable="list">
    <div class="grid2">
      <section class="box">
        <h2>Add account</h2>
        <form class="act" data-form="userAdd" id="userAddForm">
          <label class="f">Username</label><input name="username" required>
          <label class="f">Full name</label><input name="name" required>
          <label class="f">Email (optional)</label><input name="email" type="email" placeholder="name@company.com">
          <label class="f">Role</label>
          <select name="role"><option value="technician">Technician</option><option value="maintenance">Maintenance team</option><option value="operations_manager">Operation Manager</option><option value="contracts">Contracts department</option><option value="projects">Projects department</option><option value="admin">Admin</option><option value="manager">Manager</option></select>
          <label class="f">Password</label><input name="password" type="password" required>
          <div class="btnrow"><button class="primary" type="submit">Create account</button></div>
        </form>
      </section>
      <section class="box"><h2>Accounts <span class="count" id="userCount">0</span></h2>
        <div class="tablewrap"><table><thead><tr><th>Username</th><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th></th></tr></thead><tbody id="userRows"></tbody></table></div>
      </section>
    </div>
  </div>

  <div class="view" id="view-records" data-viewable="list">
    <div class="toolbar">
      <span class="count" id="recordsSummary">0 reports</span>
      <span class="print-hide" style="margin-left:auto">
        <button type="button" data-do="previewReports">Preview</button>
        <button type="button" data-do="printReports">Print</button>
        <button type="button" data-do="exportPdf">PDF</button>
        <button type="button" data-do="exportDocx">Word</button>
        <button type="button" data-do="exportXlsx">Excel</button>
      </span>
    </div>
    <section class="box">
      <form class="filters" id="filters" autocomplete="off">
        <input name="q" placeholder="Search report ID, client, building, city, equipment or technician">
        <select name="status"><option value="">All statuses</option><option value="submitted">New</option><option value="awaiting_clarification">Findings to fix</option><option value="ready_for_recheck">Corrected</option><option value="ready_to_save">Ready to save</option><option value="approved">Saved</option><option value="reopened">Reopened</option></select>
        <select name="purposeOfVisit"><option value="">Any purpose</option>${PURPOSE_FILTER_OPTIONS}</select>
        <select name="contractType"><option value="">Any contract</option>${CONTRACT_FILTER_OPTIONS}</select>
        <input name="building" placeholder="Building">
        <select name="city" data-f-city><option value="">All cities</option>${CITY_OPTIONS}</select>
        <select name="area" data-f-area><option value="">All areas</option></select>
        <input name="technician" placeholder="Technician">
        <input type="date" name="dateFrom" aria-label="Visit from"> <input type="date" name="dateTo" aria-label="Visit to">
        <button type="reset">Clear</button>
      </form>
      <div class="tablewrap"><table><thead><tr><th><input type="checkbox" id="selectAll" aria-label="Select all"></th><th>Report ID</th><th>Visit</th><th>Client</th><th>Building</th><th>City</th><th>Equipment</th><th>Technician</th><th>Status</th><th>Rating</th></tr></thead><tbody id="records"></tbody></table></div>
    </section>
  </div>

  <div class="view" id="view-equipment" data-viewable="list">
    <form class="act" data-form="equipment" id="equipmentForm" style="display:none"><h4>Register equipment</h4>
      <div class="eqgrid">
        <div><label class="f">Equipment ID</label><input name="equipmentId" required></div>
        <div><label class="f">Client</label><input name="clientName" required></div>
        <div><label class="f">Building</label><input name="buildingName" required></div>
        <div><label class="f">Type</label><select name="equipmentType"><option>lift</option><option>elevator</option><option>escalator</option><option>moving walk</option><option>other</option></select></div>
        <div><label class="f">City</label><select name="city" data-eq-city><option value="">Choose city…</option>${CITY_OPTIONS}</select></div>
        <div><label class="f">Area</label><select name="area" data-eq-area><option value="">Choose city first…</option></select><input name="areaOther" data-eq-area-other placeholder="Other area…" style="display:none"></div>
        <div><label class="f">Unit group</label><input name="unitGroup"></div>
        <div><label class="f">Client account #</label><input name="clientAccountNo"></div>
        <div><label class="f">Route / avenue / location</label><input name="buildingAddress"></div>
        <div><label class="f">Client WhatsApp</label><input name="clientPhone"></div>
      </div>
      <div class="btnrow"><button class="primary" type="submit">Register</button></div></form>
    <section class="box"><div class="tablewrap"><table><thead><tr><th>Equipment ID</th><th>Client</th><th>Building</th><th>Type</th><th>Saved visits</th></tr></thead><tbody id="equipmentRows"></tbody></table></div></section>
  </div>
  <p class="note">Updates every minute. Put your name and role at the top to act. Anyone using this computer can pick any role; individual sign-in comes later.</p>
</main>
</div>
</div>

<div class="drawer-bg" id="drawerBg"></div>
<aside class="drawer" id="drawer" aria-label="Details">
  <div class="head"><h2 id="drawerTitle"></h2><div class="spacer"></div><button type="button" id="drawerClose">✕ Close</button></div>
  <div class="body" id="drawerBody"></div>
</aside>
<div class="drawer-bg" id="reportModalBg"></div>
<aside class="drawer reportdrawer" id="reportModal" aria-label="Report preview">
  <div class="head"><h2 id="reportModalTitle">Report</h2><div class="spacer"></div>
    <button type="button" data-do="previewPdf">PDF</button>
    <button type="button" data-do="previewDocx">Word</button>
    <button type="button" data-do="previewXlsx">Excel</button>
    <button type="button" data-do="printPreview">Print</button>
    <button type="button" id="reportModalClose">✕ Close</button>
  </div>
  <div class="body" id="reportModalBody"><iframe id="reportFrame" title="Report preview"></iframe></div>
</aside>
<div class="toast" id="toast"></div>
<div class="tip" id="tip"></div>

<script>
(function () {
  var base = location.pathname.replace(/\/?$/, "/");
  var root = (location.pathname.match(/^.*?\/v1(?=\/|$)/) || ["/gitech-office/v1"])[0] + "/";
  document.querySelectorAll("[data-page]").forEach(function (a) { a.href = root + a.getAttribute("data-page"); });
  var $ = function (id) { return document.getElementById(id); };
  var NL = String.fromCharCode(10);
  var state = { reports: [], dash: null, me: null, repFilter: "review", fbFilter: "review", selected: new Set(), recordRows: [] };
  var AREAS = ${AREAS_JSON};
  function populateAreaSelect(areaSel, city, all) {
    var list = AREAS[city] || [];
    areaSel.innerHTML = (all ? '<option value="">All areas</option>' : '<option value="">Choose area…</option>') + list.map(function (a) { return '<option value="' + esc(a) + '">' + esc(a) + "</option>"; }).join("") + (all ? "" : '<option value="__other">Other…</option>');
  }
  var current = null;

  // ---------------- helpers ----------------
  function esc(v) { return String(v === null || v === undefined ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"); }
  function label(s) { s = String(s || "").replace(/_/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase(); return s.charAt(0).toUpperCase() + s.slice(1); }
  function pill(text, cls) { return '<span class="pill ' + (cls || "") + '">' + esc(text) + "</span>"; }
  function time(iso) { if (!iso) return ""; var d = new Date(iso); return isNaN(d) ? esc(iso) : esc(d.toLocaleString()); }
  function ago(iso) {
    if (!iso) return ""; var m = Math.round((Date.now() - Date.parse(iso)) / 60000);
    if (m < 1) return "just now"; if (m < 60) return m + " min ago"; var h = Math.round(m / 60); if (h < 24) return h + " h ago"; return Math.round(h / 24) + " d ago";
  }
  function stars(n) { var s = ""; for (var i = 1; i <= 5; i++) s += i <= n ? "★" : '<span class="off">★</span>'; return '<span class="stars" aria-label="' + n + ' of 5">' + s + "</span>"; }
  var STATUS = {
    submitted: ["New — checking", "p-blue"], awaiting_clarification: ["Findings to fix", "p-amber"], ready_for_recheck: ["Corrected — checking", "p-blue"],
    ready_to_save: ["Ready to save", "p-green"], approved: ["Saved", ""], reopened: ["Reopened", "p-amber"]
  };
  function statusPill(s) { var x = STATUS[s] || [label(s), ""]; return pill(x[0], x[1]); }
  var FB_LABEL = { complaint: ["Complaint", "p-red"], comment_to_review: ["Comment to review", "p-amber"], positive: ["Positive", "p-green"] };
  function fbPill(f) { var x = FB_LABEL[f.label]; return pill(x[0], x[1]) + (f.reviewed ? " " + pill("Reviewed ✓", "") : ""); }
  function whatsappPill(r) {
    if (r.feedback) return stars(r.feedback.rating);
    var w = r.whatsappStatus;
    if (!w) return pill("WhatsApp not sent — details missing", "p-amber");
    if (w === "failed") return pill("WhatsApp failed", "p-red");
    if (w === "skipped_opt_out") return pill("Client opted out", "");
    if (w === "queued") return pill("WhatsApp queued — not sent yet", "");
    return pill("WhatsApp " + w + " — waiting for the client", "");
  }
  function onDay(iso) { if (!iso) return false; var d = new Date(iso); var t = state.dash && state.dash.date; if (!t) return false; var local = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); return local === t; }
  function token() { return localStorage.getItem("gitech.token") || ""; }
  function me() { return state.me || { name: "", role: "maintenance" }; }
  function isOffice() { var r = me().role; return r === "maintenance" || r === "admin" || r === "manager"; }
  function isFullAccess() { var r = me().role; return r === "admin" || r === "manager"; }
  function isReadOnly() { return me().role === "operations_manager"; }
  var toastTimer;
  function toast(msg, isErr) { var t = $("toast"); t.textContent = msg; t.className = "toast" + (isErr ? " err" : ""); t.style.display = "block"; clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.style.display = "none"; }, isErr ? 6000 : 2600); }
  async function getJson(path) {
    var res = await fetch(base + path, { headers: { accept: "application/json", authorization: "Bearer " + token() } });
    var body = await res.json().catch(function () { return {}; });
    if (!res.ok && !body.error) throw new Error("Request failed (" + res.status + ")");
    return body;
  }

  // ---------------- grouping: what needs the office ----------------
  function needsReview(r) {
    return r.status === "awaiting_clarification" || r.status === "ready_to_save" || r.status === "reopened" || (r.feedback && r.feedback.needsReview) || r.safety;
  }
  var REP_FILTERS = [
    ["review", "To review", function (r) { return r.status !== "approved" && needsReview(r); }],
    ["findings", "Findings", function (r) { return r.status === "awaiting_clarification"; }],
    ["ready", "Ready to save", function (r) { return r.status === "ready_to_save"; }],
    ["send", "WhatsApp to send", function (r) { return !r.feedback && (r.whatsappStatus === "queued" || r.whatsappStatus === "failed"); }],
    ["today", "Received today", function (r) { return r.status !== "approved" && onDay(r.submittedAt); }],
    ["saved", "Saved", function (r) { return r.status === "approved"; }],
    ["all", "All", function () { return true; }]
  ];
  var FB_FILTERS = [
    ["review", "Needs review", function (r) { return r.feedback.needsReview; }],
    ["complaint", "Complaints", function (r) { return r.feedback.label === "complaint"; }],
    ["comment", "Comments", function (r) { return r.feedback.label === "comment_to_review"; }],
    ["positive", "Positive", function (r) { return r.feedback.label === "positive"; }],
    ["all", "All", function () { return true; }]
  ];
  function chips(el, filters, list, on, key) {
    el.innerHTML = filters.map(function (f) {
      return '<button type="button" class="chip' + (f[0] === on ? " on" : "") + '" data-chip="' + key + ":" + f[0] + '">' + esc(f[1]) + '<span class="n">' + list.filter(f[2]).length + "</span></button>";
    }).join("");
  }

  // ---------------- statistics (dashboard) ----------------
  var PAGES = {
    dashboard: ["Dashboard", "Statistics for the maintenance office"],
    reports: ["Reports", "Maintenance reports received from technicians"],
    feedback: ["Client feedback", "WhatsApp ratings and comments from clients"],
    records: ["All records", "Search every maintenance report"],
    equipment: ["Equipment", "Registered lifts and escalators"],
    archive: ["Archive", "Deleted reports and equipment"],
    users: ["Users", "Accounts and roles"]
  };
  function go(page) {
    if (!PAGES[page]) page = "dashboard";
    document.querySelectorAll(".nav").forEach(function (x) { var on = x.getAttribute("data-nav") === page; x.classList.toggle("on", on); if (on) x.setAttribute("aria-current", "page"); else x.removeAttribute("aria-current"); });
    document.querySelectorAll(".view").forEach(function (x) { x.classList.toggle("on", x.id === "view-" + page); });
    $("pageTitle").textContent = PAGES[page][0]; $("pageSub").textContent = PAGES[page][1];
    document.body.classList.remove("menu");
    if (location.hash !== "#" + page) history.replaceState(null, "", "#" + page);
    window.scrollTo(0, 0);
  }
  function count(list, test) { return list.filter(test).length; }
  function localDay(iso) { var d = new Date(iso); return isNaN(d) ? "" : new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }
  function none(text) { return '<div class="empty">' + esc(text) + "</div>"; }
  function bars(items, max) {
    var top = max || Math.max.apply(null, items.map(function (i) { return i[1]; }).concat(1));
    return items.map(function (i) {
      var tip = i[0] + ": " + i[1];
      return '<div class="hbar" data-tip="' + esc(tip) + '"><span class="name">' + esc(i[0]) + '</span><span class="track"><i style="width:' + Math.round(i[1] * 100 / top) + "%" + (i[2] ? ";background:var(" + i[2] + ")" : "") + '"></i></span><b>' + i[1] + "</b></div>";
    }).join("");
  }
  function legend(items) {
    return '<div class="legend">' + items.map(function (i) { return '<div><span class="dot" style="background:var(' + i[2] + ')"></span>' + esc(i[0]) + "<b>" + i[1] + "</b></div>"; }).join("") + "</div>";
  }
  function donut(items, total) {
    var R = 60, C = 2 * Math.PI * R, at = 0, gap = items.filter(function (i) { return i[1]; }).length > 1 ? 2 : 0;
    var arcs = items.filter(function (i) { return i[1]; }).map(function (i) {
      var len = i[1] / total * C, a = '<circle data-tip="' + esc(i[0] + ": " + i[1]) + '" cx="75" cy="75" r="' + R + '" style="stroke:var(' + i[2] + ')" stroke-dasharray="' + Math.max(len - gap, 1) + " " + C + '" stroke-dashoffset="' + (-at) + '" transform="rotate(-90 75 75)"/>';
      at += len; return a;
    }).join("");
    return '<div class="donutwrap"><svg class="donut" viewBox="0 0 150 150" role="img" aria-label="Report status">' + arcs + '<text x="75" y="76" font-size="28" font-weight="700">' + total + '</text><text x="75" y="94" font-size="11">reports</text></svg>' + legend(items) + "</div>";
  }
  function kpi(icon, tint, name, value, sub, target) {
    return '<button type="button" class="kpi" style="--tint:' + tint + '" data-go="' + target + '"><span class="ico"><svg class="ic"><use href="#i-' + icon + '"/></svg></span><span class="label">' + esc(name) + '</span><span class="big">' + esc(value) + '</span><span class="small">' + esc(sub) + "</span></button>";
  }

  function renderStats() {
    renderBell();
    var rs = state.reports, fb = rs.filter(function (r) { return r.feedback; });
    var notSaved = count(rs, function (r) { return r.status !== "approved"; });
    var toReview = count(rs, function (r) { return r.status !== "approved" && needsReview(r); }) + count(fb, function (r) { return r.status === "approved" && r.feedback.needsReview; });
    var waiting = count(rs, function (r) { return !r.feedback && r.whatsappStatus && r.whatsappStatus !== "skipped_opt_out"; });
    var safety = (state.dash && state.dash.safetyIssues) || [];
    var avg = fb.length ? (fb.reduce(function (n, r) { return n + r.feedback.rating; }, 0) / fb.length).toFixed(1) : "—";
    $("kpis").innerHTML = [
      kpi("report", "#257de0", "Reports received", count(rs, function (r) { return onDay(r.submittedAt); }), "on the selected day · " + rs.length + " in total", "reports:today"),
      kpi("clock", "#c2580f", "To review", toReview, "findings, complaints, comments", "reports:review"),
      kpi("star", "#6a4ce2", "Average rating", avg, fb.length + (fb.length === 1 ? " rating" : " ratings") + " out of 5", "feedback:all"),
      kpi("chat", "#007f68", "Waiting for client", waiting, "rating not received yet", "reports:all"),
      kpi("check", "#137333", "Saved to records", rs.length - notSaved, notSaved + " not saved yet", "reports:saved"),
      kpi("case", "#c62f31", "Safety issues", safety.length, count(safety, function (c) { return c.safetyCritical; }) + " critical", "reports:review")
    ].join("");

    // reports per day, 14 days ending on the selected day
    var end = Date.parse(((state.dash && state.dash.date) || localDay(new Date())) + "T00:00:00Z"), days = [];
    for (var i = 13; i >= 0; i--) days.push(new Date(end - i * 86400000).toISOString().slice(0, 10));
    var per = days.map(function (d) { return count(rs, function (r) { return r.submittedAt && localDay(r.submittedAt) === d; }); });
    var peak = Math.max.apply(null, per.concat(1));
    function short(d) { return Number(d.slice(8)) + "/" + Number(d.slice(5, 7)); }
    var table = $("chartTrend").querySelector("details"), wasOpen = table && table.open;
    $("chartTrend").innerHTML = '<div class="cols">' + per.map(function (n, k) {
      return '<div class="col" data-tip="' + esc(days[k] + ": " + n + (n === 1 ? " report" : " reports")) + '">' + (n ? "<em>" + n + "</em>" : "") + '<i style="height:' + Math.round(n * 88 / peak) + '%"></i></div>';
    }).join("") + '</div><div class="xaxis">' + days.map(function (d) { return "<span>" + short(d) + "</span>"; }).join("") + "</div>" +
      "<details" + (wasOpen ? " open" : "") + "><summary>Show as a table</summary><table><tbody>" + days.map(function (d, k) { return "<tr><td>" + d + "</td><td>" + per[k] + "</td></tr>"; }).join("") + "</tbody></table></details>";

    function byStatus() { var want = arguments; return count(rs, function (r) { return Array.prototype.indexOf.call(want, r.status) >= 0; }); }
    $("chartStatus").innerHTML = rs.length ? donut([
      ["Being checked", byStatus("submitted", "ready_for_recheck"), "--s1"],
      ["Findings to fix", byStatus("awaiting_clarification"), "--s2"],
      ["Ready to save", byStatus("ready_to_save"), "--s3"],
      ["Saved", byStatus("approved"), "--s4"],
      ["Reopened", byStatus("reopened"), "--s5"]
    ], rs.length) : none("No reports yet.");

    $("chartRating").innerHTML = fb.length ? '<div class="score"><strong>' + avg + '</strong>' + stars(Math.round(Number(avg))) + "</div>" +
      bars([5, 4, 3, 2, 1].map(function (n) { return [n + (n === 1 ? " star" : " stars"), count(fb, function (r) { return r.feedback.rating === n; })]; })) : none("No ratings yet.");

    var mix = [
      ["Positive", count(fb, function (r) { return r.feedback.label === "positive"; }), "--good"],
      ["Comment to review", count(fb, function (r) { return r.feedback.label === "comment_to_review"; }), "--warn"],
      ["Complaint", count(fb, function (r) { return r.feedback.label === "complaint"; }), "--crit"]
    ];
    $("chartMix").innerHTML = fb.length ? '<div class="mix">' + mix.filter(function (m) { return m[1]; }).map(function (m) { return '<i data-tip="' + esc(m[0] + ": " + m[1]) + '" style="flex:' + m[1] + ";background:var(" + m[2] + ')"></i>'; }).join("") + "</div>" + legend(mix) : none("No feedback yet.");

    $("chartFunnel").innerHTML = rs.length ? bars([
      ["Received", rs.length],
      ["Passed the check", byStatus("ready_to_save", "approved")],
      ["Client rated", fb.length],
      ["Saved", byStatus("approved")]
    ], rs.length) : none("No reports yet.");

    var places = new Map();
    rs.forEach(function (r) { var b = r.buildingName || "Building not given"; places.set(b, (places.get(b) || 0) + 1); });
    var busiest = Array.from(places).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 6);
    $("chartBuildings").innerHTML = busiest.length ? bars(busiest) : none("No reports yet.");

    function wa(test) { return count(rs, function (r) { return test(r.whatsappStatus); }); }
    $("chartWa").innerHTML = rs.length ? bars([
      ["Rated by client", fb.length],
      ["Sent, no answer yet", count(rs, function (r) { return !r.feedback && ["sent", "delivered", "read"].indexOf(r.whatsappStatus) >= 0; })],
      ["Queued, not sent", count(rs, function (r) { return !r.feedback && r.whatsappStatus === "queued"; })],
      ["Failed", wa(function (w) { return w === "failed"; })],
      ["Client opted out", wa(function (w) { return w === "skipped_opt_out"; })],
      ["Details missing", count(rs, function (r) { return !r.feedback && !r.whatsappStatus; })]
    ]) : none("No reports yet.");

    $("navReports").textContent = count(rs, function (r) { return r.status !== "approved" && needsReview(r); }) || "";
    $("navFeedback").textContent = count(fb, function (r) { return r.feedback.needsReview; }) || "";
  }

  function renderBell() {
    var list = state.reports.filter(function (r) { return r.status !== "approved"; }).sort(function (a, b) { return (Date.parse(b.submittedAt) || 0) - (Date.parse(a.submittedAt) || 0); });
    $("bellCount").textContent = list.length > 99 ? "99+" : list.length || "";
    $("alerts").innerHTML = list.length ? list.map(function (r) {
      var st = (STATUS[r.status] || [label(r.status)])[0];
      return '<button type="button" class="item" data-report="' + esc(r.reportId) + '"><strong>' + esc(r.clientName || "Client not given") + "</strong> · " + esc(r.buildingName || "building not given") +
        "<small>" + esc([r.reportId, r.technicianName, st, ago(r.submittedAt)].filter(Boolean).join(" · ")) + "</small></button>";
    }).join("") : '<div class="nothing">No new reports from technicians.</div>';
  }
  function setMenus(open) {
    [["bellBtn", "bellMenu"], ["userBtn", "userMenu"]].forEach(function (m) {
      $(m[1]).hidden = m[1] !== open;
      $(m[0]).setAttribute("aria-expanded", String(m[1] === open));
    });
  }
  function renderFocus() {
    var rs = state.reports, fb = rs.filter(function (r) { return r.feedback; });
    var toReview = count(rs, function (r) { return r.status !== "approved" && needsReview(r); }) + count(fb, function (r) { return r.status === "approved" && r.feedback.needsReview; });
    var safety = (state.dash && state.dash.safetyIssues) || [];
    var today = count(rs, function (r) { return onDay(r.submittedAt); });
    var saved = count(rs, function (r) { return r.status === "approved"; });
    var h = new Date().getHours();
    $("introTitle").textContent = (h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening") + ", here's the day";
    if (safety.length) {
      $("focusEyebrow").textContent = "Safety first";
      $("focusTitle").textContent = safety.length + " safety issue" + (safety.length > 1 ? "s" : "") + " need attention";
    } else if (toReview) {
      $("focusEyebrow").textContent = "Today's focus";
      $("focusTitle").textContent = toReview + " report" + (toReview > 1 ? "s" : "") + " to review";
    } else {
      $("focusEyebrow").textContent = "All clear";
      $("focusTitle").textContent = "Nothing waiting for review";
    }
    $("focusSub").textContent = today + " received today · " + saved + " saved to records";
    $("focusLiftNumber").textContent = String(toReview || "0");
  }

  /** The Reports page filter form (same fields as All records), applied on top of the tabs. */
  function repMatch(r) {
    var form = $("repFilters"); if (!form) return true;
    var v = {}; new FormData(form).forEach(function (x, k) { v[k] = String(x).trim().toLowerCase(); });
    function has(val, needle) { return !needle || String(val || "").toLowerCase().indexOf(needle) >= 0; }
    if (v.q && !["reportId", "clientName", "buildingName", "city", "area", "equipmentId", "technicianName"].some(function (k) { return has(r[k], v.q); })) return false;
    if (!has(r.purposeOfVisit, v.purposeOfVisit) || !has(r.contractType, v.contractType) || !has(r.buildingName, v.building)) return false;
    if (!has(r.city, v.city) || !has(r.area, v.area) || !has(r.technicianName, v.technician)) return false;
    if (v.dateFrom && (!r.visitDate || r.visitDate < v.dateFrom)) return false;
    if (v.dateTo && (!r.visitDate || r.visitDate > v.dateTo)) return false;
    return true;
  }

  function renderReports() {
    var all = state.reports.filter(repMatch), f = REP_FILTERS.find(function (x) { return x[0] === state.repFilter; }) || REP_FILTERS[0];
    chips($("repChips"), REP_FILTERS, all, state.repFilter, "rep");
    var list = all.filter(f[2]);
    $("repCount").textContent = list.length;
    $("repCards").innerHTML = list.length ? list.map(function (r) {
      var edge = r.safety ? "e-red" : r.status === "awaiting_clarification" ? "e-amber" : r.status === "ready_to_save" || r.status === "approved" ? "e-green" : "e-blue";
      return '<div class="card ' + edge + '" data-report="' + esc(r.reportId) + '"><div>' +
        '<div class="line1"><span class="mono">' + esc(r.reportId) + "</span> " + statusPill(r.status) + (r.safety ? " " + pill("Safety issue", "p-red") : "") + "</div>" +
        "<div><strong>" + esc(r.clientName || "Client not given") + "</strong> · " + esc(r.buildingName || "building not given") + (r.equipmentId ? ' · <span class="mono">' + esc(r.equipmentId) + "</span>" : "") + "</div>" +
        '<div class="who2">Technician ' + esc(r.technicianName || "—") + (r.visitDate ? " · visit " + esc(r.visitDate) : "") + "</div>" +
        '<div class="tags">' + whatsappPill(r) + (r.feedback ? " " + fbPill(r.feedback) : "") + (r.findings.length ? " " + pill(r.findings.length + (r.findings.length === 1 ? " finding" : " findings"), "p-amber") : "") + "</div>" +
        '</div><div class="side2"><span>' + esc(ago(r.submittedAt)) + "</span><span>Open →</span></div></div>";
    }).join("") : '<div class="empty">Nothing here. ' + (state.repFilter === "review" ? "All received reports are reviewed." : "") + "</div>";
  }

  function renderFeedback() {
    var all = state.reports.filter(function (r) { return r.feedback; }).sort(function (a, b) { return Date.parse(b.feedback.receivedAt) - Date.parse(a.feedback.receivedAt); });
    var f = FB_FILTERS.find(function (x) { return x[0] === state.fbFilter; }) || FB_FILTERS[0];
    chips($("fbChips"), FB_FILTERS, all, state.fbFilter, "fb");
    var list = all.filter(f[2]);
    $("fbCount").textContent = list.length;
    $("fbCards").innerHTML = list.length ? list.map(function (r) {
      var fb = r.feedback, edge = fb.reviewed ? "" : fb.label === "complaint" ? "e-red" : fb.label === "comment_to_review" ? "e-amber" : "e-green";
      return '<div class="card ' + edge + '" data-report="' + esc(r.reportId) + '"><div>' +
        '<div class="line1">' + stars(fb.rating) + " " + fbPill(fb) + "</div>" +
        "<div><strong>" + esc(r.clientName) + "</strong> · " + esc(r.buildingName) + ' · <span class="mono">' + esc(r.reportId) + "</span></div>" +
        (fb.comment ? "<blockquote>" + esc(fb.comment) + "</blockquote>" : '<div class="who2">No comment</div>') +
        (fb.flagReason ? '<div class="who2">Flag: ' + esc(fb.flagReason) + "</div>" : "") +
        '</div><div class="side2"><span>' + esc(ago(fb.receivedAt)) + "</span><span>Open →</span></div></div>";
    }).join("") : '<div class="empty">' + (state.fbFilter === "review" ? "No feedback waiting for review." : "No feedback here yet.") + "</div>";
  }

  function renderSafety() {
    var urgent = (state.dash && state.dash.urgentSafetyIssues) || [];
    $("safety").style.display = urgent.length ? "block" : "none";
    $("safety").innerHTML = urgent.length ? "⚠ Urgent safety issue" + (urgent.length > 1 ? "s" : "") + " — " + urgent.map(function (s) {
      return '<div class="row" data-report="' + esc(s.reportId) + '">' + esc(s.summary) + " · report " + esc(s.reportId) + "</div>";
    }).join("") : "";
  }

  async function loadRecords() {
    var params = new URLSearchParams();
    new FormData($("filters")).forEach(function (v, k) { if (String(v).trim()) params.set(k, String(v).trim()); });
    var r = await getJson("api/reports?" + params.toString());
    var rows = r.reports || [];
    state.recordRows = rows;
    $("records").innerHTML = rows.length ? rows.map(function (x) {
      return '<tr data-preview="' + esc(x.reportId) + '"><td><input type="checkbox" class="rowSel" data-id="' + esc(x.reportId) + '"' + (state.selected.has(x.reportId) ? " checked" : "") + '></td><td class="mono">' + esc(x.reportId) + '</td><td class="nowrap">' + esc(x.visitDate) + "</td><td>" + esc(x.clientName) + "</td><td>" + esc(x.buildingName) + "</td><td>" + esc(x.city || "—") +
        '</td><td class="mono">' + esc(x.equipmentId) + "</td><td>" + esc(x.technicianName) + "</td><td>" + statusPill(x.status) + "</td><td>" + (x.feedback ? stars(x.feedback.rating) : "—") + "</td></tr>";
    }).join("") : '<tr><td colspan="10" class="empty">No reports match.</td></tr>';
    var toReview = count(rows, function (x) { return x.status !== "approved" && needsReview(x); });
    var saved = count(rows, function (x) { return x.status === "approved"; });
    var rated = rows.filter(function (x) { return x.feedback; });
    var avg = rated.length ? (rated.reduce(function (n, x) { return n + x.feedback.rating; }, 0) / rated.length).toFixed(1) : "—";
    $("recordsSummary").textContent = rows.length + " report" + (rows.length === 1 ? "" : "s") + " · " + toReview + " to review · " + saved + " saved · avg rating " + avg;
  }
  async function loadEquipment() {
    var r = await getJson("api/equipment"), rows = r.equipment || [];
    var full = isFullAccess();
    $("equipmentRows").innerHTML = rows.length ? rows.map(function (e) {
      return '<tr><td class="mono">' + esc(e.equipmentId) + "</td><td>" + esc(e.clientName) + "</td><td>" + esc(e.buildingName) + "</td><td>" + esc(e.equipmentType) + "</td><td>" + esc(e.visits) + "</td>" +
        (full ? '<td><button type="button" data-eq-del="' + esc(e.equipmentId) + '">Archive</button></td>' : "") + "</tr>";
    }).join("") : '<tr><td colspan="' + (full ? 6 : 5) + '" class="empty">No equipment registered yet. Register each lift and escalator so reports can pass the check.</td></tr>';
  }
  async function loadTrash() {
    if (!isFullAccess()) { $("trashCount").textContent = "0"; $("eqTrashCount").textContent = "0"; $("trashRows").innerHTML = ""; $("eqTrashRows").innerHTML = ""; return; }
    var r = await getJson("api/trash"), rows = r.reports || [];
    $("trashCount").textContent = rows.length;
    $("trashRows").innerHTML = rows.length ? rows.map(function (x) {
      return '<tr><td class="mono">' + esc(x.reportId) + "</td><td>" + esc(x.clientName) + "</td><td>" + esc(x.buildingName) + "</td><td>" + (x.deletedAt ? time(x.deletedAt) : "") + "</td><td>" + esc(x.deletedBy || "") + '</td><td><button type="button" data-eq-restore="report:' + esc(x.reportId) + '">Restore</button></td></tr>';
    }).join("") : '<tr><td colspan="6" class="empty">Nothing archived.</td></tr>';
    var eq = await getJson("api/equipment-trash"), eqRows = eq.equipment || [];
    $("eqTrashCount").textContent = eqRows.length;
    $("eqTrashRows").innerHTML = eqRows.length ? eqRows.map(function (e) {
      return '<tr><td class="mono">' + esc(e.equipmentId) + "</td><td>" + esc(e.clientName) + "</td><td>" + esc(e.buildingName) + "</td><td>" + esc(e.equipmentType) + '</td><td><button type="button" data-eq-restore="equipment:' + esc(e.equipmentId) + '">Restore</button></td></tr>';
    }).join("") : '<tr><td colspan="5" class="empty">Nothing archived.</td></tr>';
  }
  async function loadUsers() {
    if (me().role !== "admin") { $("userCount").textContent = "0"; $("userRows").innerHTML = ""; return; }
    var r = await getJson("api/users");
    var rows = r.users || [];
    $("userCount").textContent = rows.length;
    $("userRows").innerHTML = rows.length ? rows.map(function (u) {
      return '<tr><td class="mono">' + esc(u.username) + "</td><td>" + esc(u.name) + "</td><td>" + esc(u.email || "—") + (u.phone ? '<br><span class="small">WhatsApp +' + esc(u.phone) + "</span>" : "") + "</td><td>" + esc(label(u.role)) + "</td><td>" + (u.disabled ? pill("Disabled", "p-red") : pill("Active", "p-green")) + "</td><td>" +
        '<button type="button" data-user-toggle="' + esc(u.username) + '">' + (u.disabled ? "Enable" : "Disable") + "</button> " +
        '<button type="button" data-user-email="' + esc(u.username) + '" data-email="' + esc(u.email || "") + '">Email</button> ' +
        '<button type="button" data-user-phone="' + esc(u.username) + '" data-phone="' + esc(u.phone || "") + '">WhatsApp</button> ' +
        '<button type="button" data-user-pw="' + esc(u.username) + '">Reset password</button></td></tr>';
    }).join("") : '<tr><td colspan="5" class="empty">No accounts.</td></tr>';
  }

  async function refresh() {
    try {
      var day = $("day").value;
      state.dash = await getJson("api/dashboard" + (day ? "?date=" + encodeURIComponent(day) : ""));
      if (!day && state.dash.date) $("day").value = state.dash.date;
      var reps = await getJson("api/reports");
      state.reports = reps.reports || [];
      renderStats(); renderFocus(); renderReports(); renderFeedback(); renderSafety();
      await Promise.all([loadRecords(), loadEquipment(), loadTrash(), loadUsers()]);
      $("updated").textContent = "Updated " + new Date().toLocaleTimeString();
    } catch (e) { toast(e.message || String(e), true); }
  }

  // ---------------- acting ----------------
  async function act(op, input, okMsg) {
    var who = me();
    if (!who.name) { toast("You are not signed in.", true); return null; }
    var res = await fetch(base + "api/action", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + token() }, body: JSON.stringify({ op: op, input: input }) });
    var body = await res.json().catch(function () { return { ok: false, error: "Server error (" + res.status + ")" }; });
    if (!body.ok) { toast(typeof body.error === "string" ? body.error : (body.error && body.error.message) || "Not saved", true); return null; }
    var msg = okMsg || "Saved";
    if (body.check) msg += body.check.passed ? " — check passed, ready to save" : " — still has findings";
    toast(msg);
    await refresh();
    if (current) await openReport(current.id).catch(function () {});
    return body;
  }
  function fieldHtml(f) {
    var v = f.value === undefined || f.value === null ? "" : f.value;
    if (f.type === "checkbox") return '<label class="cb"><input type="checkbox" name="' + esc(f.name) + '"> ' + esc(f.label) + "</label>";
    var h = '<label class="f">' + esc(f.label) + "</label>";
    if (f.type === "textarea") return h + '<textarea name="' + esc(f.name) + '" placeholder="' + esc(f.placeholder || "") + '">' + esc(v) + "</textarea>";
    if (f.type === "select") return h + '<select name="' + esc(f.name) + '">' + f.options.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(v) ? " selected" : "") + ">" + esc(o[1]) + "</option>"; }).join("") + "</select>";
    return h + '<input name="' + esc(f.name) + '" value="' + esc(v) + '" placeholder="' + esc(f.placeholder || "") + '">';
  }
  function formHtml(id, title, fields, submit, extra) {
    return '<form class="act" data-form="' + id + '">' + (title ? "<h4>" + esc(title) + "</h4>" : "") + fields.map(fieldHtml).join("") + '<div class="btnrow"><button class="primary" type="submit">' + esc(submit) + "</button>" + (extra || "") + "</div></form>";
  }
  function kv(obj, keys, manualFields) {
    var mf = manualFields || [];
    return '<dl class="kv">' + keys.map(function (k) {
      var isManual = mf.indexOf(k[0]) >= 0;
      return "<dt>" + esc(k[1] || label(k[0])) + "</dt><dd>" + (obj[k[0]] ? esc(obj[k[0]]) : '<span style="color:var(--muted)">—</span>') + (isManual ? ' <span class="mflag" title="Entered manually, not from the list">· manual</span>' : "") + "</dd>";
    }).join("") + "</dl>";
  }
  function auditHtml(list) {
    return '<div class="audit">' + (list || []).slice().reverse().map(function (a) {
      var detail = a.field ? esc(label(a.field)) + ": “" + esc(a.oldValue) + "” → “" + esc(a.newValue) + "”" : esc([a.newValue, a.note].filter(Boolean).join(" — "));
      return '<div class="row"><strong>' + esc(label(a.action)) + "</strong> " + detail + (a.reason ? " " + pill("Reason: " + a.reason, "") : "") + '<div class="meta">' + esc(a.actor && a.actor.name) + " (" + esc(label(a.actor && a.actor.role)) + ") · " + time(a.at) + "</div></div>";
    }).join("") + "</div>";
  }
  function syncModalLock() { document.body.classList.toggle("modal-open", $("drawer").classList.contains("open") || $("reportModal").classList.contains("open")); }
  function openDrawer(title, html) { var wasOpen = $("drawer").classList.contains("open"); var top = $("drawer").scrollTop; $("drawerTitle").textContent = title; $("drawerBody").innerHTML = html; $("drawer").classList.add("open"); $("drawerBg").classList.add("open"); $("drawer").scrollTop = wasOpen ? top : 0; syncModalLock(); }
  function closeDrawer() { current = null; $("drawer").classList.remove("open"); $("drawerBg").classList.remove("open"); syncModalLock(); }

  var EDIT_FIELDS = ["visitDate", "clientName", "buildingName", "equipmentId", "unitType", "contractType", "purposeOfVisit", "technicianName", "clientPhone", "workDone", "partsUsed", "pendingWork", "clientPresent", "safetyObservations", "city", "clientAccountNo", "unitGroup", "buildingAddress", "requestedBy", "scheduledBy", "projectNumber", "quotationNo", "callOutReportNo", "maintenancePeriod", "checklistNo", "arrivalTime", "startTime", "completionTime", "totalHours", "preWorkNotes", "afterCompletionNotes", "clientNotes", "technicianId"];

  async function openReport(id) {
    var r = await getJson("api/reports/" + encodeURIComponent(id));
    if (!r.ok) throw new Error(r.error || "Report not found");
    var rep = r.report, fr = r.feedbackRequest, fb = rep.feedback, office = isOffice(), full = isFullAccess(), h = "";
    current = { kind: "report", id: rep.reportId, data: rep, fr: fr };
    var row = state.reports.find(function (x) { return x.reportId === rep.reportId; }) || {};
    var fbInfo = row.feedback || null;

    // 1 received → 2 feedback → 3 review → 4 saved
    var saved = rep.status === "approved";
    var reviewed = saved || (rep.status === "ready_to_save" && (!fbInfo || !fbInfo.needsReview));
    h += '<div class="tracker">' +
      '<div class="t done">Report received</div>' +
      '<div class="t ' + (fb ? "done" : "now") + '">' + (fb ? "Client feedback " + fb.rating + "/5" : "Waiting for client") + "</div>" +
      '<div class="t ' + (reviewed ? "done" : "now") + '">' + (reviewed ? "Reviewed" : "To review") + "</div>" +
      '<div class="t ' + (saved ? "done" : "") + '">' + (saved ? "Saved" : "Not saved") + "</div></div>";
    h += "<p>" + statusPill(rep.status) + " " + (rep.safetyIssue ? pill(rep.safetyIssue.safetyCritical ? "Safety-critical issue" : "Safety issue", "p-red") + " " : "") + '<span class="note">Received ' + time(rep.submittedAt) + " from " + esc(rep.submittedBy && rep.submittedBy.name) + "</span></p>";

    // ---- Review
    h += "<h3>Review</h3>";
    var v = rep.validation;
    if (rep.status === "awaiting_clarification" && rep.clarificationItems.length) {
      h += '<div class="reviewbox amber"><h4>Findings to fix before saving</h4><ul>' + rep.clarificationItems.map(function (x) { return "<li>" + esc(x.replace(/^(missing|inconsistent|suspicious): /, function (m, k) { return label(k) + ": "; })) + "</li>"; }).join("") + "</ul>" +
        '<p class="note">Contact the technician if needed, then correct the report below. It is checked again automatically.</p></div>';
    } else if (v && v.passed) {
      h += '<div class="reviewbox green"><h4>Report check passed</h4><p class="note">' + esc(v.disclaimer) + "</p></div>";
    } else if (!v) {
      h += '<div class="reviewbox"><h4>Not checked yet</h4></div>';
    }
    if (rep.safetyIssue) {
      h += '<div class="reviewbox red"><h4>Safety issue</h4><p>' + esc(rep.safetyIssue.summary) + '</p><p class="note">Raised by ' + esc(rep.safetyIssue.raisedBy && rep.safetyIssue.raisedBy.name) + " · " + time(rep.safetyIssue.raisedAt) + "</p></div>";
    }
    if (fb) {
      var tone = fbInfo && fbInfo.label === "complaint" ? "red" : fbInfo && fbInfo.label === "comment_to_review" ? "amber" : "green";
      h += '<div class="reviewbox ' + tone + '"><h4>Client feedback ' + stars(fb.rating) + " " + (fbInfo ? fbPill(fbInfo) : "") + "</h4>" + (fb.comment ? "<blockquote>" + esc(fb.comment) + "</blockquote>" : '<p class="note">No comment.</p>') +
        (fb.officeReview ? '<p class="note">Reviewed by ' + esc(fb.officeReview.by.name) + " · " + time(fb.officeReview.at) + (fb.officeReview.note ? " — " + esc(fb.officeReview.note) : "") + "</p>" : "") +
        (fb.outcome === "escalated" ? '<p class="note">Complaint (rating 1–3) — flagged for review.</p>' : "");
      if (office && fbInfo && fbInfo.needsReview) h += formHtml("fbReviewed", "", [{ name: "note", label: "What did you find or do? (optional)" }], "Mark feedback as reviewed");
      h += "</div>";
    } else {
      h += '<div class="reviewbox"><h4>Client feedback</h4><p class="note">' + (fr ? (fr.status === "failed" ? "The WhatsApp message failed: " + esc(fr.lastError) : fr.status === "skipped_opt_out" ? "The client asked not to receive WhatsApp messages." :
        fr.status === "queued" ? (r.whatsappConnected ? "WhatsApp request waiting to be sent." : "Not sent yet: the office WhatsApp number is not linked. Link it (WhatsApp button in the side menu), or send this one yourself:") :
        "WhatsApp request " + esc(fr.status) + " — waiting for the client's reply.") : "WhatsApp not sent yet: the report is missing the client's number, name, building or visit date. Correct the report and it is sent automatically.") + "</p>";
      if (office && fr && r.whatsappLink && (fr.status === "queued" || fr.status === "failed")) {
        h += '<div class="btnrow"><a class="wa" href="' + esc(r.whatsappLink) + '" target="_blank" rel="noopener" data-do="waSent">Send on WhatsApp</a><span class="note">Opens WhatsApp with the message and rating link ready; press send there.</span></div>';
      }
      if (office && fr && fr.status !== "skipped_opt_out") {
        h += '<details class="more"><summary>Client replied by phone or another way? Record it</summary>' + formHtml("feedback", "", [
          { name: "rating", label: "Rating the client gave", type: "select", options: [["", "Choose…"], ["5", "5 — very good"], ["4", "4"], ["3", "3"], ["2", "2"], ["1", "1 — very bad"]] },
          { name: "comment", label: "Comment (optional — copy it exactly)", type: "textarea" },
          { name: "flag", label: "Rating is 4 or 5 but the comment reports a problem", type: "checkbox" },
          { name: "flagReason", label: "What is the problem? (if ticked)" }], "Save feedback", fr.status !== "failed" ? '<button type="button" class="danger" data-do="optout">Client asked not to be messaged</button>' : "") + "</details>";
      }
      h += "</div>";
    }

    var said = fr ? (fr.history || []).filter(function (x) { return /^client wrote: /.test(x.note); }) : [];
    if (said.length) h += '<div class="reviewbox"><h4>Client messages on WhatsApp</h4>' + said.map(function (x) { return "<blockquote>" + esc(x.note.slice(14)) + '</blockquote><div class="note">' + time(x.at) + "</div>"; }).join("") + "</div>";

    if (office) {
      if (rep.status === "ready_to_save") {
        h += '<div class="btnrow"><button class="primary" type="button" data-do="save">Save to records</button>' +
          (fb ? "" : '<span class="note">No client feedback yet — you can still save; feedback is added when it arrives.</span>') + "</div>";
      } else if (!saved) {
        h += '<div class="btnrow"><button class="primary" type="button" disabled>Save to records</button><span class="note">' + (rep.status === "awaiting_clarification" ? "Fix the findings first." : "Waiting for the check.") + "</span></div>";
      }
      if (["submitted", "awaiting_clarification", "ready_for_recheck", "reopened", "ready_to_save"].indexOf(rep.status) >= 0) {
        h += '<details class="more"' + (rep.status === "awaiting_clarification" ? " open" : "") + "><summary>Correct the report</summary>" + formHtml("correct", "",
          EDIT_FIELDS.map(function (f) { return { name: f, label: label(f), type: f === "workDone" || f === "safetyObservations" || f === "preWorkNotes" || f === "afterCompletionNotes" || f === "clientNotes" ? "textarea" : "text", value: rep.fields[f] || "" }; })
            .concat([{ name: "reason", label: "Reason for the change", placeholder: "e.g. confirmed by the technician by phone" }]), "Save correction and check again") + "</details>";
      }
      if (saved && full) h += '<details class="more"><summary>Reopen for correction</summary>' + formHtml("reopen", "", [{ name: "reason", label: "Reason (optional)" }], "Reopen") + "</details>";
      // WhatsApp delivery is tracked automatically. Only a failed request with no feedback needs a person.
      if (fr && !fb && fr.status === "failed") {
        h += '<div class="btnrow">' + (fr.attempts < 3 ? '<button type="button" data-do="retry">Retry WhatsApp</button>' : "") + '<button type="button" class="danger" data-do="optout">Client asked not to be messaged</button></div>';
      }
    } else {
      h += '<p class="note">Choose Maintenance team, Admin or Manager at the top to review, correct and save.</p>';
    }

    if (full) {
      if (rep.deletedAt) {
        h += '<div class="btnrow"><button class="primary" type="button" data-do="restore">Restore from archive</button></div>';
      } else {
        h += '<div class="btnrow"><button class="danger" type="button" data-do="delete">Move to archive</button></div>';
      }
    }

    // ---- Details
    h += "<h3>Report</h3>" + kv(rep.fields, [["visitDate", "Service scheduled on"], ["clientName", "Client"], ["buildingName", "Unit building"], ["equipmentId", "Unit #"], ["unitType", "Unit type"], ["contractType", "Contract type"], ["purposeOfVisit", "Purpose of visit"], ["technicianName", "Technician"], ["technicianId", "Employee #"], ["clientPhone", "Client WhatsApp"], ["workDone", "Work done"], ["partsUsed"], ["pendingWork"], ["clientPresent"], ["safetyObservations"], ["buildingAddress", "Route / avenue / location"], ["city", "City"], ["area", "Area"], ["clientAccountNo", "Client account #"], ["unitGroup", "Unit group"], ["requestedBy", "Requested by"], ["scheduledBy", "Scheduled by"], ["projectNumber", "Project / job / order number"], ["quotationNo", "Quotation #"], ["callOutReportNo", "Call-out report #"], ["maintenancePeriod", "Maintenance period"], ["checklistNo", "Checklist #"], ["arrivalTime", "Arrival time"], ["startTime", "Starting time"], ["completionTime", "Completion time"], ["totalHours", "Total hours"], ["preWorkNotes"], ["afterCompletionNotes"], ["clientNotes"]], rep.manualFields);
    h += "<h3>Change history</h3>" + auditHtml(rep.audit);
    var orig = rep.originalSubmission || {};
    h += "<h3>Original technician report</h3>" + kv(orig, Object.keys(orig).map(function (k) { return [k]; }));
    openDrawer(rep.reportId, h);
  }

  var HANDLERS = {
    correct: function (d) {
      var changed = {};
      EDIT_FIELDS.forEach(function (f) { if ((d[f] || "") !== (current.data.fields[f] || "")) changed[f] = d[f]; });
      if (!Object.keys(changed).length) { toast("Nothing was changed.", true); return; }
      act("office_update", { reportId: current.id, fields: changed, reason: d.reason || undefined }, "Correction saved");
    },
    fbReviewed: function (d) { act("feedback_reviewed", { reportId: current.id, note: d.note || undefined }, "Feedback marked as reviewed"); },
    feedback: function (d) {
      if (!d.rating) { toast("Choose the rating the client gave.", true); return; }
      act("record_feedback", { reportId: current.id, rating: Number(d.rating), comment: d.comment || undefined, flagComment: d.flag ? { reason: d.flagReason || "comment reports a problem" } : undefined }, "Feedback saved");
    },
    reopen: function (d) { act("reopen", { reportId: current.id, reason: d.reason || undefined }, "Report reopened"); },
    delivery: function (d) { act("record_delivery_status", { reportId: current.id, deliveryStatus: d.deliveryStatus, error: d.error || undefined }, "Status updated"); },
    equipment: function (d, form) { act("register_equipment", { equipmentId: d.equipmentId, clientName: d.clientName, buildingName: d.buildingName, equipmentType: d.equipmentType, city: d.city, area: d.area === "__other" ? (d.areaOther || "") : (d.area || ""), clientAccountNo: d.clientAccountNo, buildingAddress: d.buildingAddress, unitGroup: d.unitGroup, clientPhone: d.clientPhone }, "Equipment registered").then(function (r) { if (r) form.reset(); }); },
    userAdd: function (d, form) {
      if (!d.username || !d.name || !d.role || !d.password) { toast("Fill all the account fields.", true); return; }
      fetch(base + "api/users", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + token() }, body: JSON.stringify(d) })
        .then(function (r) { return r.json(); })
        .then(function (r) { if (r.ok) { toast("Account created"); form.reset(); loadUsers(); } else toast(r.error || "Not created", true); });
    }
  };
  var DO = {
    save: function () { act("save_report", { reportId: current.id }, "Saved to records"); },
    retry: function () { act("retry_whatsapp", { reportId: current.id }, "Queued to send again"); },
    optout: function () { if (confirm("Record that this client does not want WhatsApp messages? No more requests will be sent to " + current.data.fields.clientPhone + ".")) act("record_opt_out", { phone: current.data.fields.clientPhone }, "Opt-out recorded"); },
    waSent: function () {
      fetch(base + "api/whatsapp-sent", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + token() }, body: JSON.stringify({ reportId: current.id }) })
        .then(function () { setTimeout(function () { refresh().then(function () { if (current) openReport(current.id).catch(function () {}); }); }, 1500); });
    },
    waLink: function () { waPost("api/wa-web/link"); },
    waUnlink: function () { if (confirm("Unlink the office WhatsApp number from this computer? Messages will stop going out automatically.")) waPost("api/wa-web/unlink"); },
    delete: function () { if (confirm("Move this report to the archive? It will be hidden from the lists but can be restored.")) act("delete_report", { reportId: current.id }, "Moved to archive"); },
    restore: function () { act("restore_report", { reportId: current.id }, "Restored"); },
    previewReports: function () { openReportDoc(getSelectedIds(), "preview"); },
    printReports: function () { openReportDoc(getSelectedIds(), "print"); },
    exportPdf: function () { exportReports(getSelectedIds(), "pdf"); },
    exportDocx: function () { exportReports(getSelectedIds(), "docx"); },
    exportXlsx: function () { exportReports(getSelectedIds(), "xlsx"); },
    previewPdf: function () { if (previewReport) exportReports([previewReport.reportId], "pdf"); },
    previewDocx: function () { if (previewReport) exportReports([previewReport.reportId], "docx"); },
    previewXlsx: function () { if (previewReport) exportReports([previewReport.reportId], "xlsx"); },
    printPreview: function () { var f = $("reportFrame"); if (f && f.contentWindow) setTimeout(function () { f.contentWindow.print(); }, 200); }
  };

  // ---------------- report document (preview / print / export) ----------------
  var DOC_CSS = ":root{--ink:oklch(.235 .006 65);--muted:oklch(.53 .008 65);--line:oklch(.919 .005 85);--brand:oklch(.575 .205 25);--brand-soft:oklch(.966 .016 25);--gold:oklch(.83 .16 85);--bg:oklch(.977 .003 85)}*{box-sizing:border-box}body{margin:0;font:13px/1.5 system-ui,'Segoe UI',sans-serif;color:var(--ink);background:var(--bg);padding:26px}.dochead{display:flex;align-items:center;justify-content:space-between;border-bottom:3px solid var(--brand);padding-bottom:12px;margin-bottom:20px}.dochead img{height:38px}.dochead .meta{color:var(--muted);font-size:11px}.report{background:oklch(1 0 0);border:1px solid var(--line);border-radius:12px;padding:18px 20px;margin-bottom:18px;page-break-after:always;box-shadow:0 2px 3px oklch(.2 0 0/.015),0 6px 24px oklch(.2 0 0/.025)}.report:last-of-type{page-break-after:auto;break-after:auto}.rhead{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:10px}.rhead .rid{font-family:Consolas,monospace;font-weight:700;font-size:15px;color:var(--brand)}.rhead .status{font-size:11px;color:var(--muted)}h3.sec{margin:16px 0 6px;padding-bottom:4px;border-bottom:2px solid var(--gold);color:var(--brand);font-size:11px;text-transform:uppercase;letter-spacing:1px}h3.sec:first-child{margin-top:0}table.kv{width:100%;border-collapse:collapse}table.kv th,table.kv td{text-align:left;padding:6px 8px;border-bottom:1px solid var(--line);vertical-align:top}table.kv th{width:210px;color:var(--muted);font-weight:600;white-space:nowrap}.empty{color:oklch(.72 .008 65)}.fb{background:var(--brand-soft);border-radius:8px;padding:10px 12px;margin-top:12px}.safety{background:#fdecea;color:#b42318;border-radius:8px;padding:10px 12px;margin-top:12px;font-weight:600}.mflag{color:#955706;font-size:10px;font-weight:700;margin-left:6px;text-transform:uppercase;letter-spacing:.5px}.foot{color:var(--muted);font-size:11px;margin-top:10px}.docfoot{margin-top:22px;padding-top:12px;border-top:1px solid var(--line);color:var(--muted);font-size:10px;letter-spacing:1px}@media print{body{background:#fff;padding:0}.report{box-shadow:none;border-color:var(--line)}}";
  function getSelectedIds() {
    var ids = Array.from(state.selected);
    if (!ids.length) ids = (state.recordRows || []).map(function (r) { return r.reportId; });
    return ids;
  }
  async function openReportDoc(ids, mode) {
    if (!ids.length) { toast("No reports to show.", true); return; }
    var docs = [];
    for (var i = 0; i < ids.length; i++) {
      var r = await getJson("api/reports/" + encodeURIComponent(ids[i]));
      if (r.ok) docs.push(r.report);
    }
    if (!docs.length) { toast("No reports to show.", true); return; }
    var html = reportDocHtml(docs);
    if (mode === "export") downloadHtml(html, "gitech-service-report.html");
    else openAndMaybePrint(html, mode === "print");
  }
  function reportDocHtml(reps) {
    var logo = (document.querySelector(".dashboard-logo img") || {}).src || "";
    var blocks = reps.map(function (rep) {
      var f = rep.fields || {};
      var fb = rep.feedback;
      var mf = rep.manualFields || [];
      function field(key, labelText) {
        var val = f[key];
        var manual = mf.indexOf(key) >= 0;
        return "<tr><th>" + esc(labelText) + "</th><td>" + (val ? esc(String(val)) : '<span class="empty">—</span>') + (manual ? ' <span class="mflag" title="Entered manually, not from the list">· manual</span>' : "") + "</td></tr>";
      }
      function section(title, rows) { return '<h3 class="sec">' + title + '</h3><table class="kv">' + rows + "</table>"; }
      var basic = section("1 · Basic information",
        field("technicianName", "Technician name") + field("technicianId", "Employee #") +
        field("city", "City") + field("area", "Area") + field("visitDate", "Service scheduled on") +
        field("clientName", "Client") + field("clientAccountNo", "Client account #") + field("projectNumber", "Project / job / order number") +
        field("clientPhone", "Client WhatsApp number"));
      var contract = section("2 · Contract details",
        field("contractType", "Contract type") + field("purposeOfVisit", "Purpose of the visit") +
        field("requestedBy", "Service requested by") + field("scheduledBy", "Service scheduled by") +
        field("quotationNo", "Quotation #") + field("callOutReportNo", "Call-out report #") +
        field("maintenancePeriod", "Maintenance period") + field("checklistNo", "Checklist #"));
      var unit = section("3 · Unit details",
        field("buildingName", "Unit building") + field("equipmentId", "Unit #") + field("unitType", "Unit type") + field("unitGroup", "Unit group") +
        field("buildingAddress", "Route / avenue / location"));
      var work = section("4 · Work performed",
        field("workDone", "Technician comments / work done") + field("partsUsed", "Parts used") +
        field("arrivalTime", "Arrival time") + field("startTime", "Starting time") + field("completionTime", "Completion time") + field("totalHours", "Total hours") +
        field("preWorkNotes", "Pre-work notes") + field("afterCompletionNotes", "After-completion notes") + field("pendingWork", "Pending work") +
        field("clientNotes", "Client / customer notes"));
      var fbHtml = fb ? '<div class="fb"><b>Client feedback:</b> ' + (fb.rating ? fb.rating + "/5" : "—") + (fb.comment ? " — " + esc(fb.comment) : "") + "</div>" : "";
      var safetyHtml = rep.safetyIssue ? '<div class="safety">Safety issue: ' + esc(rep.safetyIssue.summary) + "</div>" : "";
      return '<section class="report"><div class="rhead"><span class="rid">' + esc(rep.reportId) + '</span><span class="status">' + esc(label(rep.status)) + "</span></div>" +
        basic + contract + unit + work + fbHtml + safetyHtml +
        '<p class="foot">Submitted by ' + esc(rep.submittedBy && rep.submittedBy.name) + " · " + time(rep.submittedAt) + (rep.approvedAt ? " · Saved " + time(rep.approvedAt) : "") + "</p></section>";
    }).join("");
    return "<!DOCTYPE html><html lang=\"en\"><head><meta charset=\"utf-8\"><title>GITECH — Service report</title><style>" + DOC_CSS + "</style></head><body>" +
      '<header class="dochead"><img src="' + logo + '" alt="GITECH"><div class="meta">Service report · generated ' + new Date().toLocaleString() + "</div></header>" +
      blocks +
      '<footer class="docfoot">GITECH Maintenance Office — Lift &amp; Escalators</footer></body></html>';
  }
  function openAndMaybePrint(html, print) {
    var w = window.open("", "_blank");
    if (!w) { toast("Pop-up blocked — allow pop-ups to preview.", true); return; }
    w.document.open(); w.document.write(html); w.document.close();
    if (print) setTimeout(function () { w.focus(); w.print(); }, 400);
  }
  function downloadHtml(html, filename) {
    var blob = new Blob([html], { type: "text/html;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
  }
  async function exportReports(ids, format) {
    if (!ids.length) { toast("No reports to export.", true); return; }
    var res = await fetch(base + "api/export", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + token() }, body: JSON.stringify({ format: format, ids: ids }) });
    if (!res.ok) { toast("Could not create the file", true); return; }
    var a = document.createElement("a");
    a.href = URL.createObjectURL(await res.blob());
    a.download = (ids.length === 1 ? ids[0] : "gitech-service-reports") + "." + format;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }
  var previewReport = null;
  async function openReportPreview(id) {
    var r = await getJson("api/reports/" + encodeURIComponent(id));
    if (!r.ok) { toast(r.error || "Report not found", true); return; }
    previewReport = r.report;
    $("reportModalTitle").textContent = "Report " + r.report.reportId;
    $("reportFrame").srcdoc = reportDocHtml([r.report]);
    $("reportModal").classList.add("open");
    $("reportModalBg").classList.add("open");
    syncModalLock();
  }
  function closeReportModal() { $("reportModal").classList.remove("open"); $("reportModalBg").classList.remove("open"); syncModalLock(); }

  // ---------------- office WhatsApp number (linked like WhatsApp Web) ----------------
  var waTimer = null;
  function renderWa(w) {
    $("waBtn").classList.toggle("on", w.state === "connected" || w.cloud);
    $("waBtn").textContent = w.state === "connected" ? "WhatsApp ✓" : "WhatsApp";
    var box = $("waBox"), h = "";
    if (w.cloud) h = "<strong>WhatsApp Business API is connected.</strong> Requests go out automatically.";
    else if (w.state === "connected") h = "<strong>Office WhatsApp linked: " + esc(w.number) + "</strong> " + pill("Sending automatically", "p-green") +
      '<p class="note">Each new report sends the client one message with a rating link. Only answers to that message are read; other chats are ignored.</p><div class="btnrow"><button type="button" class="danger" data-do="waUnlink">Unlink</button></div>';
    else if (w.state === "qr" && w.qr) h = "<strong>Scan with the phone that has the WhatsApp number</strong>" +
      '<img alt="WhatsApp QR code" width="260" height="260" src="' + esc(w.qr) + '"><div class="note">On the phone: WhatsApp → Settings (or ⋮) → Linked devices → Link a device, then point the camera at this code. It refreshes by itself.</div>';
    else if (w.state === "starting") h = "<strong>Connecting to WhatsApp…</strong>";
    else h = "<strong>Office WhatsApp number not linked.</strong> " + (w.error ? esc(w.error) + " " : "") +
      '<p class="note">Link the number once and the rating request for every report goes out from it automatically. Risk: WhatsApp does not allow automated sending from normal accounts and may block the number; it sends only one message per visit to keep this low.</p><div class="btnrow"><button type="button" class="primary" data-do="waLink">Link WhatsApp number</button></div>';
    box.innerHTML = h;
    clearTimeout(waTimer);
    if (box.style.display === "block" && (w.state === "qr" || w.state === "starting")) waTimer = setTimeout(loadWa, 3000);
  }
  async function loadWa() { renderWa(await getJson("api/wa-web")); }
  async function waPost(path) {
    var res = await fetch(base + path, { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + token() }, body: "{}" });
    renderWa(await res.json());
  }

  async function showLink() {
    var box = $("linkBox");
    if (box.style.display === "block") { box.style.display = "none"; return; }
    var r = await getJson("api/technician-link");
    if (!r.ok) { box.innerHTML = "<strong>Technician link is not set up.</strong> " + esc(r.error || "See README: Technician reports."); }
    else {
      box.innerHTML = "<strong>Send this link to the technicians.</strong> They open it on their phone to send reports. Share it only with technicians." +
        r.links.map(function (l) { return "<code>" + esc(l.url) + '</code><div class="note">' + esc(l.note) + "</div>"; }).join("") +
        '<p style="margin-top:14px"><strong>WhatsApp</strong> ' + (r.whatsapp.connected ? pill("Connected", "p-green") : pill("Not connected", "p-amber")) + "</p>" +
        (r.whatsapp.webhookUrl ? "Callback URL for the Meta app (webhook). Update it in Meta after each restart:<code>" + esc(r.whatsapp.webhookUrl) + "</code>" : "") +
        '<div class="note">Setup steps: WHATSAPP_SETUP.md in the project folder.</div>';
    }
    box.style.display = "block";
  }

  // ---------------- wiring ----------------
  document.addEventListener("click", function (ev) {
    var t = ev.target; if (!t.closest) return;
    if (t.closest("#bellBtn")) { setMenus($("bellMenu").hidden ? "bellMenu" : ""); return; }
    if (t.closest("#userBtn")) { setMenus($("userMenu").hidden ? "userMenu" : ""); return; }
    if (!t.closest(".drop") || t.closest(".drop button")) setMenus("");
    var nav = t.closest("[data-nav]"); if (nav) { go(nav.getAttribute("data-nav")); return; }
    var tile = t.closest("[data-go]");
    if (tile) {
      var to = tile.getAttribute("data-go").split(":");
      if (to[0] === "reports" && to[1]) { state.repFilter = to[1]; renderReports(); }
      if (to[0] === "feedback" && to[1]) { state.fbFilter = to[1]; renderFeedback(); }
      go(to[0]); return;
    }
    var chip = t.closest("[data-chip]");
    if (chip) {
      var parts = chip.getAttribute("data-chip").split(":");
      if (parts[0] === "rep") { state.repFilter = parts[1]; renderReports(); }
      else { state.fbFilter = parts[1]; renderFeedback(); }
      return;
    }
    var doEl = t.closest("[data-do]"); if (doEl) { DO[doEl.getAttribute("data-do")](); return; }
    var eqDel = t.closest("[data-eq-del]"); if (eqDel) { if (confirm("Move this equipment to the archive?")) act("delete_equipment", { equipmentId: eqDel.getAttribute("data-eq-del") }, "Moved to archive"); return; }
    var eqRestore = t.closest("[data-eq-restore]"); if (eqRestore) {
      var val = eqRestore.getAttribute("data-eq-restore").split(":");
      if (val[0] === "report") act("restore_report", { reportId: val[1] }, "Restored");
      else act("restore_equipment", { equipmentId: val[1] }, "Restored");
      return;
    }
    var ut = t.closest("[data-user-toggle]"); if (ut) {
      fetch(base + "api/users/" + encodeURIComponent(ut.getAttribute("data-user-toggle")) + "/toggle", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + token() }, body: "{}" }).then(function (r) { return r.json(); }).then(function (r) { toast(r.ok ? "Account updated" : (r.error || "Not updated"), !r.ok); loadUsers(); });
      return;
    }
    var ue = t.closest("[data-user-email]"); if (ue) {
      var en = ue.getAttribute("data-user-email");
      var em = prompt("Email for " + en + " (leave empty to remove it):", ue.getAttribute("data-email") || "");
      if (em === null) return;
      fetch(base + "api/users/" + encodeURIComponent(en) + "/email", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + token() }, body: JSON.stringify({ email: em }) }).then(function (r) { return r.json(); }).then(function (r) { toast(r.ok ? "Email saved" : (r.error || "Not saved"), !r.ok); loadUsers(); });
      return;
    }
    var uph = t.closest("[data-user-phone]"); if (uph) {
      var pn = uph.getAttribute("data-user-phone");
      var ph = prompt("WhatsApp number for " + pn + ", with the country code, e.g. 9715XXXXXXXX (leave empty to remove it):", uph.getAttribute("data-phone") || "");
      if (ph === null) return;
      fetch(base + "api/users/" + encodeURIComponent(pn) + "/phone", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + token() }, body: JSON.stringify({ phone: ph }) }).then(function (r) { return r.json(); }).then(function (r) { toast(r.ok ? "WhatsApp number saved" : (r.error || "Not saved"), !r.ok); loadUsers(); });
      return;
    }
    var up = t.closest("[data-user-pw]"); if (up) {
      var un = up.getAttribute("data-user-pw");
      var p = prompt("New password for " + un + ":");
      if (p === null) return;
      if (p.length < 4) { toast("Password must be at least 4 characters.", true); return; }
      fetch(base + "api/users/" + encodeURIComponent(un) + "/password", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + token() }, body: JSON.stringify({ password: p }) }).then(function (r) { return r.json(); }).then(function (r) { toast(r.ok ? "Password reset" : (r.error || "Not changed"), !r.ok); });
      return;
    }
    var rowSel = t.closest(".rowSel"); if (rowSel) { var sid = rowSel.getAttribute("data-id"); if (rowSel.checked) state.selected.add(sid); else state.selected.delete(sid); return; }
    var selAll = t.closest("#selectAll"); if (selAll) { var on = selAll.checked; (state.recordRows || []).forEach(function (r) { if (on) state.selected.add(r.reportId); else state.selected.delete(r.reportId); }); document.querySelectorAll(".rowSel").forEach(function (c) { c.checked = on; }); return; }
    var pv = t.closest("[data-preview]"); if (pv) { openReportPreview(pv.getAttribute("data-preview")).catch(function (e) { toast(e.message, true); }); return; }
    var el = t.closest("[data-report]"); if (el) openReport(el.getAttribute("data-report")).catch(function (e) { toast(e.message, true); });
  });
  document.addEventListener("submit", function (ev) {
    var form = ev.target;
    if (form.id === "filters" || form.id === "repFilters") { ev.preventDefault(); return; }
    if (!form.matches || !form.matches("form.act")) return;
    ev.preventDefault();
    var handler = HANDLERS[form.getAttribute("data-form")]; if (!handler) return;
    var data = {};
    Array.prototype.forEach.call(form.elements, function (el) { if (el.name) data[el.name] = el.type === "checkbox" ? el.checked : el.value.trim(); });
    handler(data, form);
  });
  var timer;
  $("filters").addEventListener("input", function () { clearTimeout(timer); timer = setTimeout(function () { loadRecords().catch(function (e) { toast(e.message, true); }); }, 250); });
  $("filters").addEventListener("reset", function () { setTimeout(function () { loadRecords().catch(function () {}); }, 0); });
  $("drawerClose").onclick = closeDrawer; $("drawerBg").onclick = closeDrawer;
  $("reportModalClose").onclick = closeReportModal; $("reportModalBg").onclick = closeReportModal;
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") { setMenus(""); closeDrawer(); closeReportModal(); } });
  $("refresh").onclick = refresh; $("day").onchange = refresh; $("linkBtn").onclick = function () { showLink().catch(function (e) { toast(e.message, true); }); };
  $("menuBtn").onclick = function () { document.body.classList.add("menu"); };
  $("scrim").onclick = function () { document.body.classList.remove("menu"); };
  $("linkBtn").addEventListener("click", function () { document.body.classList.remove("menu"); window.scrollTo(0, 0); });
  document.addEventListener("mousemove", function (ev) {
    var el = ev.target.closest && ev.target.closest("[data-tip]"), tip = $("tip");
    if (!el) { tip.style.display = "none"; return; }
    tip.textContent = el.getAttribute("data-tip"); tip.style.display = "block";
    tip.style.left = Math.min(ev.clientX + 12, window.innerWidth - tip.offsetWidth - 8) + "px"; tip.style.top = (ev.clientY - 34) + "px";
  });
  window.addEventListener("hashchange", function () { go(location.hash.slice(1)); });
  go(location.hash.slice(1));
  $("waBtn").onclick = function () { document.body.classList.remove("menu"); window.scrollTo(0, 0); var b = $("waBox"); b.style.display = b.style.display === "block" ? "none" : "block"; loadWa().catch(function (e) { toast(e.message, true); }); };
  loadWa().catch(function () {});
  function applyRole() {
    $("equipmentForm").style.display = isFullAccess() ? "block" : "none";
    $("navArchive").style.display = isFullAccess() ? "" : "none";
    $("navUsers").style.display = me().role === "admin" ? "" : "none";
    $("allPages").style.display = isFullAccess() ? "" : "none";
    if (current) openReport(current.id).catch(function () {});
  }
  var eqCity = document.querySelector("[data-eq-city]");
  var eqArea = document.querySelector("[data-eq-area]");
  var eqAreaOther = document.querySelector("[data-eq-area-other]");
  if (eqCity && eqArea) {
    eqCity.addEventListener("change", function () { populateAreaSelect(eqArea, eqCity.value, false); });
    eqArea.addEventListener("change", function () { if (eqAreaOther) eqAreaOther.style.display = eqArea.value === "__other" ? "block" : "none"; });
  }
  var fCity = document.querySelector("[data-f-city]");
  var fArea = document.querySelector("[data-f-area]");
  if (fCity && fArea) fCity.addEventListener("change", function () { populateAreaSelect(fArea, fCity.value, true); });
  var rCity = document.querySelector("[data-r-city]");
  var rArea = document.querySelector("[data-r-area]");
  if (rCity && rArea) rCity.addEventListener("change", function () { populateAreaSelect(rArea, rCity.value, true); renderReports(); });
  $("repFilters").addEventListener("input", function () { renderReports(); });
  $("repFilters").addEventListener("reset", function () { setTimeout(function () { if (rArea) populateAreaSelect(rArea, "", true); renderReports(); }, 0); });
  async function bootstrap() {
    try {
      var res = await fetch(base + "api/me", { headers: { authorization: "Bearer " + token() } });
      if (!res.ok) { location.replace(root + "login"); return; }
      var d = await res.json();
      // The main dashboard is for Admin and Manager; the maintenance team has its own address.
      if ((d.role === "maintenance" || d.role === "operations_manager") && base === root) { location.replace(root + "maintenance/" + location.hash); return; }
      state.me = { name: d.name, role: d.role };
      $("meLabel").textContent = d.name;
      $("meName").textContent = d.name;
      $("meRole").textContent = label(d.role);
      $("meAvatar").textContent = String(d.name || "?").trim().charAt(0).toUpperCase();
      applyRole();
      await refresh();
    } catch (e) { location.replace(root + "login"); }
  }
  $("signOutBtn").onclick = function () {
    fetch(base + "api/logout", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + token() }, body: "{}" }).finally(function () { localStorage.removeItem("gitech.token"); location.href = root + "login"; });
  };
  bootstrap();
  setInterval(refresh, 60000);
})();
</script>
${VIEW_SWITCH_HTML}</body>
</html>
`;
