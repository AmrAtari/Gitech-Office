// Sign-in page (served by bot/channels/office.ts at /login). English only.
// After a successful sign-in the session token is kept in localStorage and the
// browser returns to the dashboard.

import { DASHBOARD_LOGO } from "./dashboard-logo.ts";

export const LOGIN_HTML = String.raw`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>GITECH Office — Sign in</title>
<style>
  :root { --bg:oklch(.977 .003 85); --panel:oklch(1 0 0); --ink:oklch(.235 .006 65); --muted:oklch(.53 .008 65); --line:oklch(.919 .005 85); --brand:oklch(.575 .205 25); --brand-2:oklch(.65 .21 25); }
  * { box-sizing:border-box; }
  body { margin:0; font:14px/1.5 system-ui, "Segoe UI", sans-serif; color:var(--ink); background:var(--bg); min-height:100vh; display:grid; place-items:center; padding:20px; }
  .card { width:min(380px,100%); background:var(--panel); border:1px solid var(--line); border-radius:16px; padding:34px 30px; box-shadow:0 2px 3px oklch(.2 0 0/.015), 0 8px 28px oklch(.2 0 0/.05); }
  .logo { display:block; width:200px; height:auto; margin:0 auto; }
  .sub { text-align:center; color:var(--muted); font-size:10px; letter-spacing:2px; margin:10px 0 24px; }
  h1 { font-size:20px; letter-spacing:-.3px; margin:0 0 4px; text-align:center; }
  .lead { color:var(--muted); font-size:12.5px; text-align:center; margin:0 0 20px; }
  label { display:block; font-size:12px; font-weight:600; margin:14px 0 5px; }
  input { width:100%; font:inherit; padding:11px 12px; border:1px solid var(--line); border-radius:9px; background:#fff; }
  button { width:100%; margin-top:22px; font:inherit; font-weight:650; color:#fff; background:linear-gradient(120deg, var(--brand), var(--brand-2)); border:0; border-radius:9px; padding:12px; cursor:pointer; }
  button:disabled { opacity:.6; cursor:default; }
  .err { color:#b42318; font-size:12.5px; margin-top:12px; text-align:center; min-height:1em; }
</style>
</head>
<body>
<main class="card">
  <img class="logo" src="${DASHBOARD_LOGO}" alt="GITECH">
  <p class="sub">LIFT &amp; ESCALATORS</p>
  <h1>Sign in</h1>
  <p class="lead">Sign in with your account</p>
  <form id="loginForm" autocomplete="off">
    <label for="username">Username</label>
    <input id="username" name="username" autocomplete="username" required>
    <label for="password">Password</label>
    <input id="password" name="password" type="password" autocomplete="current-password" required>
    <button type="submit" id="btn">Sign in</button>
    <div class="err" id="err"></div>
  </form>
</main>
<script>
(function () {
  var root = (location.pathname.match(/^.*?\/v1(?=\/|$)/) || ["/gitech-office/v1"])[0] + "/";
  var base = root;
  var $ = function (id) { return document.getElementById(id); };
  var HOME = { admin: "", manager: "", maintenance: "maintenance/", operations_manager: "maintenance/", contracts: "contracts/", projects: "projects/", technician: "technician/" };
  // Already signed in: go straight to your own page.
  var existing = localStorage.getItem("gitech.token");
  if (existing) fetch(base + "api/whoami", { headers: { authorization: "Bearer " + existing } }).then(function (res) { return res.ok ? res.json() : null; }).then(function (r) {
    if (r && r.ok && r.role !== "technician" && r.role in HOME) location.replace(root + HOME[r.role]);
  }).catch(function () {});
  $("loginForm").addEventListener("submit", async function (ev) {
    ev.preventDefault();
    var btn = $("btn"); btn.disabled = true; $("err").textContent = "";
    try {
      var res = await fetch(base + "api/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: $("username").value.trim(), password: $("password").value }) });
      var r = await res.json().catch(function () { return { ok: false, error: "Server error (" + res.status + ")" }; });
      if (!r.ok) { $("err").textContent = typeof r.error === "string" ? r.error : "Wrong username or password."; btn.disabled = false; return; }
      if (r.role === "technician") {
        localStorage.setItem("gitech.techToken", r.token);
        localStorage.setItem("gitech.techName", r.name || "");
      } else localStorage.setItem("gitech.token", r.token);
      location.href = root + (HOME[r.role] || "");
    } catch (e) { $("err").textContent = "Could not reach the office."; btn.disabled = false; }
  });
})();
</script>
</body>
</html>
`;
