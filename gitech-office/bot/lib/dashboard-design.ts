// Global GITECH office theme: applies to the whole app (sidebar, top bar, nav, panels).
export const DASHBOARD_DESIGN = String.raw`
.dashboard-logo { display:none; }
body {
  --bg:oklch(.977 .003 85); --panel:oklch(1 0 0); --ink:oklch(.235 .006 65);
  --muted:oklch(.53 .008 65); --line:oklch(.919 .005 85);
  --brand:oklch(.575 .205 25); --brand-2:oklch(.65 .21 25); --brand-soft:oklch(.966 .016 25);
  --side:oklch(.235 .006 65); --grey-soft:oklch(.964 .004 85);
  --s1:oklch(.59 .205 25); --s2:oklch(.73 .14 65); --s3:oklch(.57 .07 170);
  --s4:oklch(.8 .155 85); --s5:oklch(.44 .008 65);
  --shadow:0 2px 3px oklch(.2 0 0 / .015),0 6px 24px oklch(.2 0 0 / .025);
  --dashboard-dark:oklch(.235 .006 65); --dashboard-light:oklch(.985 .003 85);
  --dashboard-gold:oklch(.83 .16 85); --dashboard-dim:oklch(.72 .008 65);
  --dashboard-art:oklch(.36 .006 65); --dashboard-art-line:oklch(.48 .01 65);
}
body .app { grid-template-columns:232px minmax(0,1fr); }
body .side { background:var(--panel); border-right:1px solid var(--line); color:var(--muted); padding:30px 16px 20px; gap:5px; }
body .logo { display:none; }
body .dashboard-logo { display:block; padding:0 8px 28px; }
.dashboard-logo img { display:block; width:184px; height:auto; }
.dashboard-logo span { display:block; color:var(--muted); letter-spacing:2px; font-size:9px; margin:18px 0 0; }
body .menutitle { color:var(--muted); font-size:9px; letter-spacing:1.7px; padding:20px 12px 8px; }
body .nav { border-radius:8px; padding:12px; font-size:12px; }
body .nav:hover { background:var(--grey-soft); color:var(--ink); }
body .nav.on { background:var(--brand-soft); color:var(--brand); box-shadow:none; position:relative; }
body .nav.on::before { content:''; position:absolute; left:-16px; height:24px; width:3px; background:var(--brand); border-radius:0 3px 3px 0; }
body .nav .badge { background:var(--brand-soft); color:var(--brand); }
body .side .tool { background:var(--panel); color:var(--ink); border-color:var(--line); font-size:12px; padding:11px; }
body .side .tool:hover { background:var(--grey-soft); }
body #waBtn.on { color:var(--green); background:var(--green-soft); }
body .top { background:var(--panel); padding:20px 30px; gap:10px; }
body .top h1 { font-size:18px; letter-spacing:-.5px; }
body .top .sub { font-size:11px; margin-top:4px; }
body .top input,body .top select { font-size:11px; border-radius:7px; padding:8px; min-width:0; }
body .top button { font-size:11px; border-radius:7px; }
body .updated { font-size:10px; }
body .who { flex-basis:100%; justify-content:flex-end; border-top:1px solid var(--line); padding-top:10px; }
body main { padding:28px 30px 24px; max-width:1500px; }
body main > p.note { display:none; }
.dashboard-intro { display:flex; align-items:center; justify-content:space-between; gap:20px; margin-bottom:25px; }
.eyebrow { font-size:9px; letter-spacing:1.8px; font-weight:700; color:var(--muted); }
.dashboard-intro h2 { font-size:29px; letter-spacing:-1.2px; line-height:1.2; margin:8px 0; font-weight:650; }
.dashboard-intro p { font-size:12px; color:var(--muted); margin:0; }
.workspace-tag { border:1px solid var(--line); background:var(--panel); padding:8px 11px; border-radius:7px; display:flex; align-items:center; gap:8px; font-size:10px; white-space:nowrap; }
.workspace-tag svg { color:var(--brand); width:15px; }
.focus-banner { background:var(--dashboard-dark); color:var(--dashboard-light); border-radius:14px; padding:28px 30px; display:grid; grid-template-columns:minmax(0,1fr) 220px; overflow:hidden; position:relative; min-height:220px; margin-bottom:30px; }
.focus-banner::after { content:''; width:3px; background:var(--dashboard-gold); position:absolute; left:0; top:35px; bottom:35px; }
.focus-copy { position:relative; z-index:1; }
.focus-banner .eyebrow { color:var(--dashboard-gold); }
.focus-banner h2 { font-size:24px; letter-spacing:-.7px; font-weight:550; margin:12px 0 7px; }
.focus-banner p { font-size:12px; color:var(--dashboard-dim); margin:0; }
.focus-actions { display:flex; gap:10px; margin-top:23px; flex-wrap:wrap; }
.focus-actions button { background:var(--brand); border-color:var(--brand); color:var(--dashboard-light); border-radius:7px; display:flex; align-items:center; gap:10px; font-size:11px; padding:10px 13px; }
.focus-actions button + button { background:transparent; border-color:var(--dashboard-art-line); }
.focus-actions button:hover { background:var(--brand-2); }
.lift-art { position:relative; display:flex; align-items:center; justify-content:center; }
.lift-frame { width:102px; height:152px; border:1px solid var(--dashboard-art-line); padding:8px; z-index:1; background:var(--dashboard-dark); box-shadow:12px 10px 0 var(--dashboard-art); transform:skewY(-7deg); }
.lift-number { color:var(--dashboard-gold); font-family:monospace; text-align:center; font-size:11px; margin-bottom:8px; }
.lift-doors { display:flex; gap:2px; height:105px; border:1px solid var(--dashboard-art-line); padding:3px; }
.lift-doors i { flex:1; background:linear-gradient(110deg,var(--dashboard-art),var(--dashboard-art-line)); }
.lift-orbit { position:absolute; width:235px; height:235px; border:1px solid var(--dashboard-art); border-radius:50%; }
.lift-orbit::after { content:''; position:absolute; inset:20px; border:1px dashed var(--dashboard-art-line); border-radius:50%; }
.lift-caption { position:absolute; bottom:-10px; font-size:7px; letter-spacing:2px; color:var(--dashboard-dim); }
.section-heading { display:flex; align-items:center; justify-content:space-between; gap:12px; margin:0 0 14px; }
.section-heading h2 { font-size:15px; font-weight:650; margin:0; letter-spacing:-.3px; }
.section-heading span { font-size:10px; color:var(--muted); }
#view-dashboard .kpis { gap:12px; margin-bottom:30px; }
#view-dashboard .kpi { background:var(--panel); border-radius:11px; padding:18px; display:grid; grid-template-columns:minmax(0,1fr) 34px; }
#view-dashboard .kpi::after { content:'\2197'; position:absolute; right:18px; top:auto; bottom:17px; width:auto; height:auto; background:none; color:var(--muted); opacity:1; font-size:14px; }
#view-dashboard .kpi .ico { grid-column:2; grid-row:1 / 3; width:32px; height:32px; border-radius:9px; color:var(--tint); background:color-mix(in oklch,var(--tint) 10%,var(--panel)); margin:0; }
#view-dashboard .kpi .label { grid-row:1; grid-column:1; font-size:11px; font-weight:500; }
#view-dashboard .kpi .big { grid-row:2; grid-column:1; margin:7px 0 10px; font-size:30px; letter-spacing:-1px; font-weight:650; }
#view-dashboard .kpi .small { grid-column:1 / -1; font-size:9px; padding-right:16px; }
#view-dashboard .kpi:hover { border-color:var(--tint); box-shadow:var(--shadow); }
#view-dashboard .charts { gap:14px; }
#view-dashboard .panel { border-radius:12px; padding:20px; box-shadow:var(--shadow); }
#view-dashboard .panel h2 { font-size:13px; letter-spacing:-.2px; }
#view-dashboard .panel .hint { font-size:10px; margin:4px 0 22px; }
#view-dashboard .cols { height:185px; border-color:var(--line); background:repeating-linear-gradient(to top,transparent 0,transparent 45px,var(--line) 46px,transparent 47px); gap:7px; }
#view-dashboard .col i { border-radius:5px 5px 0 0; background:linear-gradient(to top,var(--brand),var(--brand-2)); max-width:24px; }
#view-dashboard .col em { font-size:10px; }
#view-dashboard .xaxis span { font-size:9px; }
#view-dashboard .panel details { font-size:10px; }
#view-dashboard .donutwrap { justify-content:center; gap:16px; }
#view-dashboard .donut { width:132px; height:132px; }
#view-dashboard .legend { min-width:130px; }
#view-dashboard .legend div { font-size:10px; padding:5px 0; }
#view-dashboard .dot { width:7px; height:7px; border-radius:50%; }
#view-dashboard .hbar { font-size:10px; padding:7px 0; gap:8px; }
#view-dashboard .hbar .track { height:7px; border-radius:20px; }
#view-dashboard .hbar i { border-radius:20px; }
#view-dashboard .score strong { font-size:36px; }
#view-dashboard .mix { height:10px; margin:18px 0; }
#view-dashboard .empty { font-size:11px; padding:28px 5px; }
.dashboard-footer { margin-top:30px; border-top:1px solid var(--line); padding-top:18px; display:flex; justify-content:space-between; font-size:9px; color:var(--muted); }
@media (min-width:1100px) { #view-dashboard .panel { grid-column:span 4; } #view-dashboard .panel.w8 { grid-column:span 8; } #view-dashboard .panel.w6 { grid-column:span 6; } }
@media (min-width:1550px) { #view-dashboard .kpis { grid-template-columns:repeat(6,minmax(0,1fr)); } }
@media (max-width:900px) { body .app { display:block; } body .top { padding:16px 20px; } body main { padding:24px 20px; } }
@media (max-width:600px) { .dashboard-intro { align-items:flex-start; } .dashboard-intro h2 { font-size:24px; } .workspace-tag { display:none; } .focus-banner { padding:24px; grid-template-columns:1fr; min-height:0; } .focus-banner h2 { font-size:22px; } .lift-art { display:none; } .section-heading span { max-width:130px; text-align:right; } #view-dashboard .kpi { padding:14px; } #view-dashboard .kpi .label { font-size:10px; } #view-dashboard .kpi .ico { width:27px; height:27px; } #view-dashboard .kpi .big { font-size:26px; } body .who { justify-content:flex-start; } body .updated { display:none; } .dashboard-footer { gap:18px; } }
@media print {
  .side, .top, .drawer, .drawer-bg, .toast, .tip, .banner, .linkbox, .filters, .print-hide, .dashboard-intro, .focus-banner, .section-heading, .dashboard-footer { display: none !important; }
  .app { display: block !important; }
  main { padding: 0 !important; max-width: none !important; margin: 0 !important; }
  .view { display: none !important; }
  .view.on { display: block !important; }
  body { background: #fff !important; }
  .card, .panel, section.box { box-shadow: none !important; border-color: #ddd !important; }
}
`;