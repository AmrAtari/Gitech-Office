// The employee's personal task page (served by bot/channels/task-link.ts), made for a phone.
// The secret in the address (?k=…) is the only key; the page never shows another task.

export const TASK_LINK_HTML = String.raw`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>GITECH — Your task</title>
<style>
  :root { --brand:#d4262c; --ink:#1b2140; --muted:#5b6280; --line:#d9dcea; --soft:#f6f7fb; }
  * { box-sizing:border-box; }
  body { margin:0; font-family:"Segoe UI",system-ui,Arial,sans-serif; color:var(--ink); background:var(--soft); }
  .wrap { max-width:640px; margin:0 auto; padding:16px; }
  .brand { font-weight:800; letter-spacing:.5px; color:var(--brand); margin:6px 0 14px; }
  .card { background:#fff; border:1px solid var(--line); border-radius:14px; padding:16px; margin-bottom:14px; }
  h1 { font-size:19px; margin:0 0 6px; }
  .pill { display:inline-block; border-radius:999px; padding:2px 10px; font-size:12px; font-weight:700; background:#e8eefc; color:#2a4fb5; }
  .pill.done { background:#dff5e6; color:#17703a; } .pill.closed, .pill.cancelled { background:#eceef5; color:var(--muted); }
  .meta { color:var(--muted); font-size:13px; margin:8px 0; }
  .late { color:var(--brand); font-weight:700; }
  .desc { white-space:pre-wrap; margin:10px 0 0; }
  textarea { width:100%; min-height:110px; font:inherit; padding:10px 12px; border:1px solid var(--line); border-radius:10px; }
  button { font:inherit; font-weight:600; padding:11px 16px; border-radius:10px; border:1px solid var(--line); background:#fff; color:var(--ink); cursor:pointer; }
  button.primary { background:var(--brand); border-color:var(--brand); color:#fff; }
  button:disabled { opacity:.55; }
  .stages { display:flex; gap:8px; flex-wrap:wrap; margin-top:12px; }
  .stages button { flex:1; min-width:100px; }
  .stages button.on { background:var(--brand); border-color:var(--brand); color:#fff; }
  .row { display:flex; gap:10px; flex-wrap:wrap; margin-top:12px; align-items:center; }
  .pick { display:block; margin-top:10px; padding:14px; border:2px dashed var(--line); border-radius:12px; text-align:center; color:var(--muted); cursor:pointer; background:var(--soft); }
  .pick input { display:none; }
  .chips { margin-top:8px; display:flex; flex-direction:column; gap:6px; }
  .chip { display:flex; justify-content:space-between; gap:8px; border:1px solid var(--line); border-radius:8px; padding:6px 10px; font-size:13px; word-break:break-all; }
  .chip button { padding:0 8px; border:0; background:none; color:var(--brand); }
  .ev { border-top:1px solid var(--line); padding:10px 0; } .ev:first-child { border-top:0; }
  .when { color:var(--muted); font-size:12px; } .txt { white-space:pre-wrap; margin-top:2px; }
  .msg { margin-top:10px; font-size:14px; } .msg.err { color:var(--brand); } .msg.ok { color:#17703a; }
  label.chk { display:flex; gap:8px; align-items:center; margin-top:12px; font-weight:600; }
</style>
</head>
<body>
<div class="wrap">
  <div class="brand">GITECH</div>
  <div id="main"><div class="card">Loading…</div></div>
</div>
<script>
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var base = location.pathname.replace(/\/?$/, "/");
  var k = new URLSearchParams(location.search).get("k") || "";
  var MAX = 20 * 1024 * 1024, picked = [], task = null;
  function esc(v) { return String(v === null || v === undefined ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"); }
  function stamp(iso) { var d = new Date(iso); return isNaN(d) ? "" : d.toLocaleString([], { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }); }
  function today() { var d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  async function post(path, body) {
    var res = await fetch(base + "api/" + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    var r = await res.json().catch(function () { return { ok: false, error: "Server error (" + res.status + ")" }; });
    if (!r.ok) throw new Error(typeof r.error === "string" ? r.error : "Not sent");
    return r;
  }
  function toBase64(file) {
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () { resolve(String(fr.result).split(",")[1] || ""); };
      fr.onerror = function () { reject(new Error(file.name + " could not be read")); };
      fr.readAsDataURL(file);
    });
  }
  function draw() {
    var t = task;
    var hist = t.history.slice().reverse().map(function (e) {
      return '<div class="ev"><div class="when"><b>' + esc(e.by) + "</b> · " + esc(stamp(e.at)) + '</div><div class="txt">' + esc(e.text) + "</div>" +
        (e.files.length ? '<div class="when">📎 ' + e.files.map(esc).join(", ") + "</div>" : "") + "</div>";
    }).join("");
    var lateDue = t.dueDate && t.dueDate < today() && t.open && t.status !== "done";
    $("main").innerHTML =
      '<div class="card"><h1>' + esc(t.title) + '</h1><span class="pill ' + esc(t.status) + '">' + esc(t.statusLabel) + "</span>" +
      '<div class="meta">For ' + esc(t.assigneeName) + " · " + esc(t.taskId) + (t.dueDate ? ' · <span class="' + (lateDue ? "late" : "") + '">Due ' + esc(t.dueDate) + "</span>" : "") + "</div>" +
      (t.description ? '<div class="desc">' + esc(t.description) + "</div>" : "") + "</div>" +
      (t.open ?
        '<div class="card"><b>Where is the work?</b><div class="stages">' +
        [["open", "Not started"], ["in_progress", "In progress"], ["done", "Done ✓"]].map(function (s) { return '<button type="button" data-stage="' + s[0] + '" class="' + (t.status === s[0] ? "on" : "") + '">' + s[1] + "</button>"; }).join("") +
        '</div><div class="msg" id="stageMsg"></div></div>' +
        '<div class="card"><b>Write back to the manager</b><textarea id="text" placeholder="What did you do? Any problem?"></textarea>' +
        '<label class="pick" for="files">📎 Add proof — photos, PDF or other files<input id="files" type="file" multiple></label><div class="chips" id="chips"></div>' +
        '<label class="chk"><input type="checkbox" id="done"> The work is finished</label>' +
        '<div class="row"><button type="button" class="primary" id="send">Send</button></div><div class="msg" id="msg"></div></div>'
        : '<div class="card">This task is ' + esc(t.statusLabel.toLowerCase()) + ". Nothing more to send.</div>") +
      (hist ? '<div class="card"><b>History</b>' + hist + "</div>" : "");
    if (!t.open) return;
    $("files").onchange = function () {
      var msg = [];
      Array.prototype.forEach.call($("files").files, function (f) { if (f.size > MAX) msg.push(f.name + " is larger than 20 MB"); else if (picked.length < 10) picked.push(f); });
      $("files").value = ""; chips(); if (msg.length) setMsg(msg.join(". "), true);
    };
    $("send").onclick = send;
    Array.prototype.forEach.call(document.querySelectorAll("[data-stage]"), function (b) {
      b.onclick = async function () {
        try { var r = await post("stage", { k: k, stage: b.getAttribute("data-stage") }); task = r.task; draw(); var m = $("stageMsg"); if (m) { m.textContent = "Saved. The manager has been told."; m.className = "msg ok"; } }
        catch (e) { var n = $("stageMsg"); if (n) { n.textContent = e.message; n.className = "msg err"; } }
      };
    });
  }
  function chips() {
    $("chips").innerHTML = picked.map(function (f, i) { return '<div class="chip"><span>' + esc(f.name) + '</span><button type="button" data-i="' + i + '">✕</button></div>'; }).join("");
    Array.prototype.forEach.call($("chips").querySelectorAll("button"), function (b) { b.onclick = function () { picked.splice(Number(b.getAttribute("data-i")), 1); chips(); }; });
  }
  function setMsg(text, isErr) { var m = $("msg"); if (m) { m.textContent = text; m.className = "msg " + (isErr ? "err" : "ok"); } }
  async function send() {
    var text = $("text").value.trim(), done = $("done").checked;
    if (!text && !picked.length && !done) { setMsg("Write a message or add a file first.", true); return; }
    $("send").disabled = true; setMsg("Sending…", false);
    try {
      var files = [];
      for (var i = 0; i < picked.length; i++) files.push({ fileName: picked[i].name, data: await toBase64(picked[i]) });
      var r = await post("reply", { k: k, text: text, done: done, files: files });
      picked = []; task = r.task; draw();
      setMsg("Sent. The manager has been told." + (r.skipped && r.skipped.length ? " Not added: " + r.skipped.join("; ") : ""), false);
    } catch (e) { setMsg(e.message, true); }
    var s = $("send"); if (s) s.disabled = false;
  }
  if (!k) $("main").innerHTML = '<div class="card">This link is not complete. Open it again from your email.</div>';
  else post("task", { k: k }).then(function (r) { task = r.task; draw(); }).catch(function (e) { $("main").innerHTML = '<div class="card">' + esc(e.message) + "</div>"; });
})();
</script>
</body>
</html>
`;
