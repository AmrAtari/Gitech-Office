// The page the client opens from the WhatsApp message (served by
// bot/channels/feedback.ts). Arabic + English, phone first. No build step;
// every value from the records is escaped.

export const RATING_HTML = String.raw`<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<meta name="theme-color" content="#1f4e8c">
<meta property="og:title" content="⭐ قيّم زيارة الصيانة · Rate your maintenance visit">
<meta property="og:description" content="اختر النجوم وأضف ملاحظة · Pick 1–5 stars and add a comment">
<title>GITECH — قيّم الزيارة · Rate the visit</title>
<style>
  :root { --brand:#1f4e8c; --brand-2:#3a7bd5; --ink:#1b2333; --muted:#667085; --line:#e4e7ec; --star:#f5a524; --bg:#eef2f7; }
  * { box-sizing:border-box; -webkit-tap-highlight-color:transparent; }
  body { margin:0; font:16px/1.5 "Segoe UI", system-ui, -apple-system, Tahoma, sans-serif; color:var(--ink); background:var(--bg); min-height:100vh; }
  .top { background:linear-gradient(135deg, var(--brand), var(--brand-2)); color:#fff; padding:22px 20px 64px; text-align:center; }
  .logo { display:inline-grid; place-items:center; width:52px; height:52px; border-radius:14px; background:rgba(255,255,255,.16); font-weight:800; font-size:20px; letter-spacing:.5px; }
  .top h1 { margin:10px 0 0; font-size:20px; }
  .top p { margin:2px 0 0; opacity:.9; font-size:14px; }
  main { max-width:480px; margin:-44px auto 24px; padding:0 14px; }
  .card { background:#fff; border-radius:20px; padding:20px 18px; box-shadow:0 10px 30px rgba(16,24,40,.08); }
  .visit { display:grid; grid-template-columns:auto 1fr; gap:6px 10px; font-size:14px; background:#f6f8fb; border-radius:12px; padding:12px 14px; margin-bottom:18px; }
  .visit span { color:var(--muted); }
  .visit b { font-weight:600; }
  h2 { margin:0; font-size:18px; text-align:center; }
  .en { direction:ltr; color:var(--muted); font-size:14px; text-align:center; margin:2px 0 0; }
  .stars { display:flex; justify-content:center; gap:4px; margin:16px 0 6px; direction:ltr; }
  .stars button { border:0; background:none; padding:2px; cursor:pointer; transition:transform .12s; }
  .stars svg { width:48px; height:48px; fill:#dfe3ea; transition:fill .15s; }
  .stars button.on svg { fill:var(--star); }
  .stars button:active { transform:scale(.88); }
  .mood { text-align:center; min-height:52px; }
  .mood .face { font-size:26px; line-height:1; }
  .mood .t { font-weight:600; } .mood .t small { color:var(--muted); font-weight:400; }
  .sec { margin-top:16px; font-weight:600; font-size:14.5px; }
  .sec small { color:var(--muted); font-weight:400; }
  .chips { display:flex; flex-wrap:wrap; gap:8px; margin-top:8px; }
  .chips button { border:1px solid var(--line); background:#fff; border-radius:999px; padding:7px 12px; font:inherit; font-size:13.5px; color:var(--ink); cursor:pointer; }
  .chips button.on { background:#e8f0fc; border-color:var(--brand-2); color:var(--brand); font-weight:600; }
  textarea { width:100%; min-height:90px; margin-top:8px; font:inherit; padding:12px; border:1px solid var(--line); border-radius:12px; resize:vertical; }
  textarea:focus { outline:2px solid #bcd3f5; border-color:var(--brand-2); }
  .count { text-align:left; color:var(--muted); font-size:12px; direction:ltr; }
  button.send { width:100%; margin-top:14px; background:var(--brand); color:#fff; border:0; border-radius:14px; padding:15px; font:inherit; font-weight:700; font-size:17px; cursor:pointer; }
  button.send:disabled { background:#b3c3da; cursor:default; }
  .hidden { display:none; }
  .msg { text-align:center; padding:18px 6px; }
  .msg .big { width:72px; height:72px; margin:0 auto 10px; border-radius:50%; background:#e7f6ec; color:#1a7f37; display:grid; place-items:center; font-size:38px; }
  .msg .gave { color:var(--star); font-size:26px; letter-spacing:2px; direction:ltr; }
  .err { color:#b42318; margin-top:10px; text-align:center; font-size:14px; }
  footer { text-align:center; color:var(--muted); font-size:12px; margin-top:14px; }
</style>
</head>
<body>
<div class="top"><div class="logo">GI</div><h1>صيانة GITECH</h1><p>GITECH Maintenance</p></div>
<main>
  <div class="card" id="card"><p class="en">جارٍ التحميل… · Loading…</p></div>
  <footer>شكراً لثقتكم · Thank you for choosing GITECH</footer>
</main>
<script>
(function () {
  var token = new URLSearchParams(location.search).get("t") || "";
  var base = location.pathname.replace(/\/?$/, "/");
  var card = document.getElementById("card");
  var rating = 0, picked = {};
  var STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.5l-5.9 3.1 1.2-6.5L2.5 9.5l6.6-.9z"/></svg>';
  var MOODS = [null,
    ["😞", "ضعيف جداً", "Very poor"], ["🙁", "ضعيف", "Poor"], ["😐", "مقبول", "Okay"], ["🙂", "جيد", "Good"], ["🤩", "ممتاز", "Excellent"]];
  var GOOD = [["في الموعد", "On time"], ["تم حل المشكلة", "Problem fixed"], ["عمل نظيف", "Clean work"], ["فني محترف", "Professional technician"], ["شرح واضح", "Clear explanation"]];
  var BAD = [["المشكلة لم تُحل", "Problem not fixed"], ["تأخر في الموعد", "Late arrival"], ["لم يترك المكان نظيفاً", "Left a mess"], ["لم يشرح ما تم", "No explanation"], ["تعامل غير لائق", "Poor attitude"]];
  function esc(v) { return String(v === null || v === undefined ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"); }
  function $(id) { return document.getElementById(id); }
  function done(ar, en, stars) {
    card.innerHTML = '<div class="msg"><div class="big">✓</div>' + (stars ? '<div class="gave">' + "★★★★★".slice(0, stars) + '<span style="color:#dfe3ea">' + "★★★★★".slice(stars) + "</span></div>" : "") +
      "<h2>" + ar + '</h2><p class="en">' + en + "</p></div>";
  }
  function fail(ar, en) { card.innerHTML = '<div class="msg"><h2>' + ar + '</h2><p class="en">' + en + "</p></div>"; }
  function chipsFor(r) {
    var list = r >= 4 ? GOOD : BAD;
    picked = {};
    $("chips").innerHTML = list.map(function (c, i) { return '<button type="button" data-i="' + i + '">' + c[0] + " · " + c[1] + "</button>"; }).join("");
    $("chipsWrap").classList.remove("hidden");
    $("chipsQ").innerHTML = r >= 4 ? 'ما الذي أعجبكم؟ <small>· What did you like?</small>' : 'ما الذي يمكن تحسينه؟ <small>· What went wrong?</small>';
    $("chips").list = list;
  }

  fetch(base + "api/info?t=" + encodeURIComponent(token)).then(function (r) { return r.json(); }).then(function (d) {
    if (!d.ok) { fail("هذا الرابط غير صالح", "This link is not valid."); return; }
    if (d.answered) { done("تم استلام تقييمكم، شكراً لكم", "We already have your rating. Thank you!"); return; }
    var stars = "";
    for (var i = 1; i <= 5; i++) stars += '<button type="button" data-r="' + i + '" aria-label="' + i + ' / 5">' + STAR + "</button>";
    card.innerHTML =
      '<div class="visit"><span>العميل</span><b>' + esc(d.clientName) + '</b><span>الموقع</span><b>' + esc(d.buildingName) + "</b>" +
      (d.technicianName ? "<span>الفني</span><b>" + esc(d.technicianName) + "</b>" : "") + '<span>التاريخ</span><b dir="ltr" style="text-align:right">' + esc(d.visitDate) + "</b></div>" +
      '<h2>كيف كانت زيارة الصيانة؟</h2><p class="en">How was our maintenance visit?</p>' +
      '<div class="stars" id="stars">' + stars + '</div><div class="mood" id="mood"><div class="t"><small>اضغط على النجوم · Tap the stars</small></div></div>' +
      '<div id="chipsWrap" class="hidden"><div class="sec" id="chipsQ"></div><div class="chips" id="chips"></div></div>' +
      '<div id="more" class="hidden"><div class="sec">ملاحظة <small>(اختياري) · Comment (optional)</small></div>' +
      '<textarea id="c" maxlength="800" placeholder="اكتب ملاحظتك هنا… · Write your comment…"></textarea><div class="count" id="count">0 / 800</div></div>' +
      '<button class="send" id="send" disabled>إرسال التقييم · Send rating</button><div class="err" id="err"></div>';

    $("stars").addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      var r = Number(b.getAttribute("data-r"));
      var flip = !rating || (rating >= 4) !== (r >= 4);
      rating = r;
      Array.prototype.forEach.call(this.children, function (x, i) { x.classList.toggle("on", i < rating); });
      var m = MOODS[rating];
      $("mood").innerHTML = '<div class="face">' + m[0] + '</div><div class="t">' + m[1] + " <small>· " + m[2] + "</small></div>";
      if (flip) chipsFor(rating);
      $("more").classList.remove("hidden");
      $("send").disabled = false;
    });
    $("chips").addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      var i = b.getAttribute("data-i");
      picked[i] = !picked[i];
      b.classList.toggle("on", picked[i]);
    });
    $("c").addEventListener("input", function () { $("count").textContent = this.value.length + " / 800"; });
    $("send").addEventListener("click", function () {
      var btn = this; btn.disabled = true; btn.textContent = "جارٍ الإرسال… · Sending…";
      var list = $("chips").list || [];
      var tags = Object.keys(picked).filter(function (k) { return picked[k]; }).map(function (k) { return list[k][1]; });
      var text = $("c").value.trim();
      var comment = (tags.length ? "[" + tags.join(", ") + "] " : "") + text;
      fetch(base + "api/rate", { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ t: token, rating: rating, comment: comment.trim() }) })
        .then(function (r) { return r.json(); })
        .then(function (res) {
          if (res.ok) done(rating >= 4 ? "شكراً لكم على تقييمكم!" : "شكراً لكم، سنتواصل معكم قريباً", rating >= 4 ? "Thank you for your feedback!" : "Thank you. Our team will follow up with you soon.", rating);
          else { $("err").textContent = res.error || "يرجى المحاولة مرة أخرى · Please try again."; btn.disabled = false; btn.textContent = "إرسال التقييم · Send rating"; }
        })
        .catch(function () { $("err").textContent = "لا يوجد اتصال، يرجى المحاولة مرة أخرى · No connection, please try again."; btn.disabled = false; btn.textContent = "إرسال التقييم · Send rating"; });
    });
  }).catch(function () { fail("يرجى المحاولة لاحقاً", "Please try again later."); });
})();
</script>
</body>
</html>
`;
