// The List / Grid switch shared by the office pages. A page marks each screen
// that shows data with data-viewable="list" or "grid" (its starting view); the
// switch appears in the top bar while such a screen is open and remembers the
// choice per screen on this device. Tables become cards in Grid, and the
// dashboard's cards become rows in List.

export const VIEW_SWITCH_HTML = String.raw`<style>
  .viewswitch { display:flex; gap:2px; padding:3px; border:1px solid var(--line); border-radius:10px; background:#fff; }
  .viewswitch[hidden] { display:none; }
  body .top .viewswitch button, .viewswitch button { display:flex; align-items:center; gap:6px; border:0; border-radius:7px; padding:6px 10px; background:transparent; color:var(--muted); font-size:12px; font-weight:550; box-shadow:none; cursor:pointer; }
  body .top .viewswitch button.on, .viewswitch button.on { background:var(--ink); color:#fff; }
  .viewswitch svg { width:15px; height:15px; fill:none; stroke:currentColor; stroke-width:2; stroke-linecap:round; }
  @media (max-width:760px) { .viewswitch button span { display:none; } }

  [data-mode=grid] table:not(.kv) { display:block; background:transparent; }
  [data-mode=grid] table:not(.kv) thead { display:none; }
  [data-mode=grid] table:not(.kv) thead:has(input) { display:block; margin-bottom:8px; }
  [data-mode=grid] table:not(.kv) thead:has(input) tr { display:block; }
  [data-mode=grid] table:not(.kv) thead:has(input) th { display:none; border:0; background:transparent; padding:4px 2px; }
  [data-mode=grid] table:not(.kv) thead:has(input) th:has(input) { display:block; }
  [data-mode=grid] table:not(.kv) thead:has(input) th:has(input)::after { content:" Select all"; }
  [data-mode=grid] table:not(.kv) tbody { display:grid; grid-template-columns:repeat(auto-fill, minmax(min(270px, 100%), 1fr)); gap:12px; align-items:stretch; }
  [data-mode=grid] table:not(.kv) tbody tr { display:block; min-width:0; padding:8px 14px 12px; background:#fff; border:1px solid var(--line); border-radius:14px; box-shadow:var(--shadow); }
  [data-mode=grid] table:not(.kv) tbody td { display:block; width:auto; padding:7px 0 0; border:0; text-align:left; white-space:normal; overflow-wrap:anywhere; background:transparent; }
  [data-mode=grid] table:not(.kv) tbody td[data-label]::before { content:attr(data-label); display:block; margin-bottom:2px; font-family:system-ui, -apple-system, "Segoe UI", sans-serif; font-size:10.5px; font-weight:500; color:var(--muted); }
  [data-mode=grid] table:not(.kv) tbody td:empty { display:none; }
  [data-mode=grid] table:not(.kv) tbody tr:has(> td[colspan]) { grid-column:1 / -1; }
  [data-mode=grid] .box:has(> table), [data-mode=grid] .box:has(> .tablewrap), [data-mode=grid] .tablewrap { background:transparent; border:0; box-shadow:none; overflow:visible; }
  [data-mode=grid] section.box:has(> .tablewrap) { padding-left:0; padding-right:0; }

  [data-mode=list] .cards { grid-template-columns:minmax(0, 1fr); }
  [data-mode=list] .cards > .card { flex-direction:row; align-items:center; gap:16px; border-top-width:1px; border-top-color:var(--line); border-left:4px solid #d9dbea; }
  [data-mode=list] .cards > .card:hover { transform:none; }
  [data-mode=list] .cards > .card > div:first-child { flex:1; min-width:0; }
  [data-mode=list] .cards > .card.e-red { border-left-color:var(--crit); }
  [data-mode=list] .cards > .card.e-amber { border-left-color:var(--warn); }
  [data-mode=list] .cards > .card.e-green { border-left-color:var(--good); }
  [data-mode=list] .cards > .card.e-blue { border-left-color:var(--brand-2); }
  [data-mode=list] .cards > .card .side2 { flex-direction:column; align-items:flex-end; gap:6px; margin-top:0; white-space:nowrap; }

  [data-mode=grid] #contractRows { display:grid; grid-template-columns:repeat(auto-fill, minmax(min(340px, 100%), 1fr)); gap:14px; align-items:start; }
  [data-mode=grid] #contractRows .pcard { margin-bottom:0; min-width:0; }
  [data-mode=grid] #contractRows .loose { grid-column:1 / -1; margin:10px 0 0; }
  [data-mode=grid] #contractRows .pcard:has(> .nothing) { grid-column:1 / -1; }
  [data-mode=grid] #contractRows .phead { flex-wrap:wrap; gap:8px 12px; }
  [data-mode=grid] #contractRows .phead .who { flex-basis:100%; order:1; }
  [data-mode=grid] #contractRows .phead .no { flex:1; }
  [data-mode=grid] #contractRows .phead .go { display:none; }
  [data-mode=grid] #contractRows .crow { grid-template-columns:1fr 1fr; gap:8px 12px; }
  [data-mode=grid] #contractRows .crow.lab { display:none; }
  [data-mode=grid] #contractRows .crow .what { grid-column:1 / -1; }
  [data-mode=grid] #contractRows .crow > :nth-child(3) { text-align:right; }
  [data-mode=grid] #contractRows .crow > :nth-child(4) { text-align:left; }
</style>
<script>
(function () {
  var screens = Array.prototype.slice.call(document.querySelectorAll("[data-viewable]"));
  var bar = document.querySelector("header.top"), before = bar && bar.querySelector(".menuwrap");
  if (!screens.length || !before) return;
  function key(el) { return "gitech.view." + el.id; }
  function saved(el) { try { var v = localStorage.getItem(key(el)); return v === "grid" || v === "list" ? v : null; } catch (e) { return null; } }
  screens.forEach(function (el) { el.setAttribute("data-mode", saved(el) || el.getAttribute("data-viewable")); });
  var box = document.createElement("div");
  box.className = "viewswitch";
  box.setAttribute("role", "group");
  box.setAttribute("aria-label", "Change the view");
  box.hidden = true;
  box.innerHTML = '<button type="button" data-set-view="list" title="List view"><svg viewBox="0 0 24 24"><path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/></svg><span>List</span></button>' +
    '<button type="button" data-set-view="grid" title="Grid view"><svg viewBox="0 0 24 24"><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/></svg><span>Grid</span></button>';
  bar.insertBefore(box, before);
  function open() { return screens.find(function (el) { return el.getClientRects().length > 0; }); }
  function sync() {
    var el = open();
    if (box.hidden !== !el) box.hidden = !el;
    Array.prototype.forEach.call(box.children, function (b) {
      var on = Boolean(el) && el.getAttribute("data-mode") === b.getAttribute("data-set-view");
      if (b.classList.contains("on") !== on) b.classList.toggle("on", on);
      b.setAttribute("aria-pressed", String(on));
    });
    // In Grid every value carries its column's name.
    screens.forEach(function (s) {
      s.querySelectorAll("table:not(.kv)").forEach(function (t) {
        var heads = t.querySelectorAll("thead th");
        t.querySelectorAll("tbody tr").forEach(function (tr) {
          Array.prototype.forEach.call(tr.children, function (td, i) {
            var label = !td.hasAttribute("colspan") && heads[i] ? heads[i].textContent.trim() : "";
            if (label) { if (td.getAttribute("data-label") !== label) td.setAttribute("data-label", label); }
          });
        });
      });
    });
  }
  box.addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-set-view]"), el = open();
    if (!b || !el) return;
    el.setAttribute("data-mode", b.getAttribute("data-set-view"));
    try { localStorage.setItem(key(el), b.getAttribute("data-set-view")); } catch (e) {}
    sync();
  });
  var waiting = false;
  new MutationObserver(function () {
    if (waiting) return;
    waiting = true;
    setTimeout(function () { waiting = false; sync(); }, 30);
  }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["hidden", "class"] });
  sync();
})();
</script>`;
