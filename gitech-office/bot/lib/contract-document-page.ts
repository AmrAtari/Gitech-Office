// The "Generate contract" page: shows the agreement of one contract (#C-…),
// lets staff fill in what the record does not know, and prints it. Served by
// bot/channels/contracts.ts; the wording is in contract-document.ts.
// String.raw: the script uses no template literals.

export const CONTRACT_DOCUMENT_PAGE_HTML = String.raw`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>GITECH — Contract</title>
<style>
:root{--ink:oklch(.235 .006 65);--muted:oklch(.53 .008 65);--line:oklch(.919 .005 85);--brand:oklch(.575 .205 25);--soft:oklch(.966 .016 25);--grey:oklch(.964 .004 85);--gold:oklch(.83 .16 85)}
*{box-sizing:border-box}
[hidden]{display:none!important}
body{margin:0;background:#e9e7e3;color:var(--ink);font:9.6px/1.5 "Segoe UI",Arial,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact;counter-reset:pg}
.screen{font-size:13px}
.bar{position:sticky;top:0;z-index:2;display:flex;gap:14px;align-items:center;padding:10px 16px;background:var(--ink);color:#fff}
.bar .spacer{flex:1}
.bar button{background:var(--brand);color:#fff;border:0;border-radius:7px;padding:9px 16px;font:inherit;font-weight:600;cursor:pointer}
.bar button:disabled{opacity:.5;cursor:default}
.state{color:#cfccc6}.state.bad{color:#ff9d91}
.panel{width:min(210mm,calc(100% - 24px));margin:18px auto 0;background:#fff;border-radius:12px;padding:14px 18px 16px;box-shadow:0 3px 18px #0001}
.panel h2{font-size:14px;margin:0 0 4px}
.panel p{margin:0;color:var(--muted);font-size:12px}
.fields{display:grid;grid-template-columns:1fr 1fr;gap:10px 12px;margin-top:12px}
.fields label{display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:600}
.fields input,.fields select{font:inherit;font-weight:400;padding:9px 10px;border:1px solid var(--line);border-radius:8px;background:#fff;min-width:0}
.warn{margin:12px 0 0;padding:9px 12px 9px 28px;background:#fff4dc;color:#955706;border-radius:9px;font-size:12px}
@media screen and (max-width:640px){.fields{grid-template-columns:1fr}}

.page{width:210mm;min-height:296.5mm;margin:18px auto;background:#fff;padding:13mm 14mm 10mm;display:flex;flex-direction:column;box-shadow:0 3px 18px #0001;break-after:page;counter-increment:pg}
.page:last-child{break-after:auto}
header{display:flex;justify-content:space-between;align-items:center;padding-bottom:9px;border-bottom:2px solid var(--brand)}
header img{height:15mm}
.meta{display:grid;grid-template-columns:auto auto;gap:3px 10px;font-size:8.5px;color:var(--muted);text-align:right}
.meta b{color:var(--ink)}
.body{flex:1;padding-top:12px;display:flex;flex-direction:column}
footer{display:flex;justify-content:space-between;border-top:1px solid var(--line);padding-top:6px;font-size:7.5px;color:var(--muted)}
.pn::after{content:counter(pg)}
.hero{background:var(--ink);color:#fff;border-radius:12px;padding:15px 20px 12px;display:grid;grid-template-columns:1fr 1fr;gap:4px 20px;border-left:3px solid var(--gold);margin-bottom:12px}
.hero h1{font-size:17px;line-height:1.35;margin:5px 0;font-weight:600}
.hero .eyebrow{color:var(--gold)}
.date{grid-column:1/-1;font-size:9px;color:#cfccc6;border-top:1px solid #fff2;padding-top:7px}
.eyebrow{font-size:8px;letter-spacing:1.4px;font-weight:700;color:var(--muted)}
[dir=rtl]{letter-spacing:0!important}
.row{display:grid;grid-template-columns:1fr 1fr;gap:18px;margin:6px 0;break-inside:avoid}
.row .ar{font-size:10.4px;line-height:1.65}
.row:not(.head) .en,.row:not(.head) .ar,.item span{text-align:justify}
.row:not(.head) .en{hyphens:auto}
.item span{flex:1}
.row.head{margin:12px 0 5px;background:var(--soft);color:var(--brand);border-radius:7px;padding:6px 10px;font-weight:700;font-size:10.5px}
.row.item{border-bottom:1px solid var(--line);padding-bottom:6px}
.item>div{display:flex;gap:7px;align-items:flex-start}
.item i,.parts i{font-style:normal;flex:0 0 17px;height:17px;border-radius:50%;background:var(--grey);color:var(--brand);font-size:8px;font-weight:700;display:grid;place-items:center}
.parties{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:6px 0}
.party{border:1px solid var(--line);border-radius:10px;padding:10px 12px;overflow-wrap:anywhere}
.party .eyebrow{color:var(--brand)}
.party p{margin:7px 0 0}
.party p[dir=rtl]{border-top:1px solid var(--line);padding-top:6px;font-size:10px}
table{width:100%;border-collapse:collapse;margin:7px 0;text-align:center}
tr{break-inside:avoid}
tfoot{display:table-row-group}
th{background:var(--grey);font-size:8px;color:var(--muted);padding:6px 3px}
td{padding:7px 3px;border-bottom:1px solid var(--line)}
tfoot td{background:var(--ink);color:#fff;font-weight:600}
tfoot .v{color:var(--gold);font-size:11px}
.parts{display:grid;grid-template-columns:1fr 1fr;gap:0 20px}
.part{position:relative;cursor:pointer;display:grid;grid-template-columns:17px 1fr 1fr;gap:6px;align-items:center;border-bottom:1px solid var(--line);padding:4.3px 0;font-size:8.8px;line-height:1.3;break-inside:avoid}
.part input{position:absolute;left:-19px;margin:0;width:13px;height:13px;accent-color:var(--brand);cursor:pointer}
.part:nth-child(even) input{left:-15px}
.part.off>span{opacity:.35;text-decoration:line-through}
.part .del{position:absolute;right:-17px;border:0;background:none;color:var(--brand);font-size:15px;line-height:1;padding:0;cursor:pointer}
.part:nth-child(odd) .del{right:auto;left:-33px}
.addpart{display:grid;grid-template-columns:1fr 1fr auto;gap:6px;margin:8px 0 4px}
.addpart input{border:1px solid var(--line);border-radius:7px;padding:6px 8px;font:inherit;min-width:0}
.addpart button{border:0;border-radius:7px;background:var(--brand);color:#fff;padding:6px 12px;font:inherit;font-weight:600;cursor:pointer}
.sign{display:grid;grid-template-columns:1fr 1fr;gap:28px;margin-top:auto;padding:14px 0 12px;break-inside:avoid}
.sign div{display:flex;flex-direction:column;gap:5px}
.sign span{font-weight:700}
.sign u{height:17mm;border:1px dashed var(--line);border-radius:9px}
.sign small{color:var(--muted);font-size:7.5px}
.v{font-weight:600}
@page{size:A4;margin:0}
@media print{body{background:#fff}.screen,.addpart,.part input,.part .del,.part.off{display:none!important}.page{margin:0;box-shadow:none}}
</style>
</head>
<body>
<div class="screen">
  <div class="bar"><strong id="heading">Contract</strong><span class="state" id="state">Loading…</span><span class="spacer"></span><button type="button" id="printBtn" disabled>Print / Save as PDF</button></div>
  <div class="panel" id="panel" hidden>
    <h2>Fill in for the printed contract</h2>
    <p>Saved on this contract as you type. Everything else comes from the contract: to change a price, a date or a lift, use Edit contract.</p>
    <div class="fields">
      <label>Client is
        <select data-f="title"><option value="mr">Mr. · السيد</option><option value="mrs">Mrs. · السيدة</option><option value="company">Company (M/S) · السادة</option></select></label>
      <label>Date on the contract<input type="date" data-f="date"></label>
      <label>Client name in Arabic<input dir="rtl" maxlength="500" data-f="clientNameAr"></label>
      <label>Client address in Arabic<input dir="rtl" maxlength="500" data-f="clientAddressAr"></label>
      <label>Building name in Arabic<input dir="rtl" maxlength="500" data-f="buildingNameAr"></label>
      <label>Area and city in Arabic<input dir="rtl" maxlength="500" data-f="locationAr" placeholder="مثال: المرور، أبوظبي"></label>
      <label>The prices in this contract
        <select data-f="vat"><option value="included">Already include 5% VAT</option><option value="add">Are before VAT: add 5% on top</option></select></label>
    </div>
    <ul class="warn" id="warnings" hidden></ul>
  </div>
</div>
<div id="pages"></div>

<script>
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var base = location.pathname.replace(/document\/?$/, "");
  var root = (location.pathname.match(/^.*?\/v1(?=\/|$)/) || ["/gitech-office/v1"])[0] + "/";
  var id = decodeURIComponent(location.hash.slice(1));
  var FIELDS = Array.prototype.slice.call(document.querySelectorAll("[data-f]"));
  var doc = null, pending = {}, timer = null, chain = Promise.resolve();

  function say(text, bad) { $("state").textContent = text; $("state").className = "state" + (bad ? " bad" : ""); }
  async function api(body) {
    var opts = { headers: { authorization: "Bearer " + (localStorage.getItem("gitech.token") || "") } };
    if (body !== undefined) { opts.method = "POST"; opts.headers["content-type"] = "application/json"; opts.body = JSON.stringify(body); }
    var res = await fetch(base + "api/contracts/" + encodeURIComponent(id) + "/document", opts);
    if (res.status === 401) throw new Error("you are signed out. Sign in again in another tab, then try again.");
    var r = await res.json().catch(function () { return { ok: false, error: "server error (" + res.status + ")" }; });
    if (!r.ok) throw new Error(typeof r.error === "string" ? r.error : "not saved (" + res.status + ")");
    return r;
  }
  function el(tag, props) { return Object.assign(document.createElement(tag), props || {}); }
  function renderParts(k) {
    var box = document.querySelector('[data-list="' + k + '"]');
    if (!box) return;
    var n = 0;
    box.textContent = "";
    doc.parts[k].forEach(function (p, idx) {
      var row = el("label", { className: "part" + (p.on ? "" : " off") });
      var cb = el("input", { type: "checkbox", checked: p.on });
      cb.onchange = function () { p.on = cb.checked; renderParts(k); save({ parts: doc.parts }, 200); };
      row.append(cb, el("i", { textContent: p.on ? ++n : "" }), el("span", { textContent: p.en }), el("span", { textContent: p.ar, dir: "rtl" }));
      if (p.custom) {
        var x = el("button", { type: "button", className: "del", textContent: "×", title: "Remove this part" });
        x.onclick = function (e) { e.preventDefault(); doc.parts[k].splice(idx, 1); renderParts(k); save({ parts: doc.parts }, 200); };
        row.append(x);
      }
      box.append(row);
    });
  }
  function show(r) {
    // Text being typed into an "add part" row survives the redraw.
    var typed = {}, focused = document.activeElement;
    document.querySelectorAll(".addpart input").forEach(function (x) { typed[x.form.getAttribute("data-add") + x.name] = x.value; });
    var focusKey = focused && focused.closest && focused.closest(".addpart") ? focused.form.getAttribute("data-add") + focused.name : null;
    $("pages").innerHTML = r.html;
    document.querySelectorAll(".addpart input").forEach(function (x) {
      var key = x.form.getAttribute("data-add") + x.name;
      x.value = typed[key] || "";
      if (key === focusKey) x.focus({ preventScroll: true });
    });
    renderParts("inc"); renderParts("exc");
    $("warnings").textContent = "";
    r.warnings.forEach(function (w) { $("warnings").append(el("li", { textContent: w })); });
    $("warnings").hidden = !r.warnings.length;
  }
  // Saves run one after another; only the fields that changed are sent.
  function flush() {
    clearTimeout(timer);
    chain = chain.then(async function () {
      var body = pending;
      if (!Object.keys(body).length) return;
      pending = {};
      try {
        var r = await api({ data: body });
        if (!Object.keys(pending).length) { show(r); say("Saved ✓"); }
      } catch (err) {
        pending = Object.assign(body, pending);
        say("Not saved: " + err.message, true);
      }
    });
    return chain;
  }
  function save(change, delay) {
    Object.assign(pending, change);
    say("Saving…");
    clearTimeout(timer);
    timer = setTimeout(flush, delay);
  }
  FIELDS.forEach(function (f) {
    f.addEventListener(f.tagName === "SELECT" || f.type === "date" ? "change" : "input", function () {
      var change = {}, k = f.getAttribute("data-f");
      change[k] = doc[k] = f.value;
      save(change, 600);
    });
  });
  document.addEventListener("submit", function (e) {
    var f = e.target.closest(".addpart");
    if (!f) return;
    e.preventDefault();
    var en = f.elements.en.value.trim(), ar = f.elements.ar.value.trim(), k = f.getAttribute("data-add");
    if (!en && !ar) { f.elements.en.focus(); return; }
    doc.parts[k].push({ en: en, ar: ar, on: true, custom: true });
    f.reset(); renderParts(k); save({ parts: doc.parts }, 200);
  });
  $("printBtn").onclick = async function () {
    await flush();
    if (Object.keys(pending).length && !confirm("Your last changes could not be saved. Print anyway?")) return;
    print();
  };
  window.addEventListener("beforeunload", function (e) { if (Object.keys(pending).length) e.preventDefault(); });
  window.addEventListener("hashchange", function () { location.reload(); });

  if (!localStorage.getItem("gitech.token")) { location.replace(root + "login"); return; }
  api().then(function (r) {
    doc = r.document;
    FIELDS.forEach(function (f) { f.value = doc[f.getAttribute("data-f")]; });
    $("heading").textContent = "Contract " + id;
    document.title = "GITECH contract " + id;
    $("panel").hidden = false; $("printBtn").disabled = false;
    show(r); say("");
  }).catch(function (err) { say("Could not open the contract: " + err.message, true); });
})();
</script>
</body>
</html>
`;
