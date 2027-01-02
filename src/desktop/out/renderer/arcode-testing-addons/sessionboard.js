/*
 * arcode-testing-addons/sessionboard.js
 * "Session Board" addon: a floating kanban board of the Prompt Queue —
 * columns for To do / Doing / Done — with Run next and Clear done actions.
 * Refreshes once a second while open. State in localStorage["arcode:testing:sessionboard"].
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var STORE = "arcode:testing:sessionboard";
  var STYLE_ID = "at-style-sessionboard";
  var ROOT_ID = "at-sessionboard";
  var COLS = [
    { id: "todo", label: "To do" },
    { id: "doing", label: "Doing" },
    { id: "done", label: "Done" }
  ];
  var on = false;
  try { if (localStorage.getItem(STORE) === "on") on = true; } catch (e) {}
  var root = null, poll = 0;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  }
  function css() {
    return '#' + ROOT_ID + '{position:fixed;left:10px;top:90px;width:min(560px,70vw);z-index:54;' +
        'background:rgba(10,14,22,.93);border:1px solid rgba(160,190,255,.2);border-radius:12px;padding:10px 12px;' +
        'color:#c9d6ee;font:11px/1.4 "Segoe UI",Roboto,sans-serif;box-shadow:0 16px 44px rgba(0,0,0,.5);backdrop-filter:blur(10px)}' +
      '#' + ROOT_ID + ' h4{margin:0 0 8px;font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:#8ea3c4;display:flex;align-items:center;gap:8px}' +
      '#' + ROOT_ID + ' .sb-cols{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}' +
      '#' + ROOT_ID + ' .sb-col{background:rgba(18,24,38,.75);border:1px solid rgba(160,190,255,.12);border-radius:8px;padding:6px;min-height:70px}' +
      '#' + ROOT_ID + ' .sb-col h5{margin:0 0 5px;font-size:9px;letter-spacing:.12em;text-transform:uppercase;color:#7f95b8;display:flex;justify-content:space-between}' +
      '#' + ROOT_ID + ' .sb-card{border:1px solid rgba(160,190,255,.14);border-radius:6px;padding:4px 6px;margin-bottom:4px;background:rgba(12,17,28,.85);word-break:break-word}' +
      '#' + ROOT_ID + ' .sb-card[data-s="done"]{opacity:.55;border-color:rgba(111,242,193,.3)}' +
      '#' + ROOT_ID + ' .sb-card[data-s="doing"]{border-color:rgba(255,204,77,.45)}' +
      '#' + ROOT_ID + ' .sb-empty{color:#5d7394;font-size:10px;padding:4px 2px}' +
      '#' + ROOT_ID + ' .sb-btn{border:1px solid rgba(160,190,255,.25);background:rgba(20,28,44,.85);color:#c9d6ee;border-radius:5px;padding:1px 7px;font:10px/1.4 inherit;cursor:pointer}' +
      '#' + ROOT_ID + ' .sb-btn:hover{border-color:rgba(160,190,255,.6)}' +
      '.at-sb-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:6px}';
  }
  function ensureStyle() {
    var el = document.getElementById(STYLE_ID);
    if (!el) { el = document.createElement("style"); el.id = STYLE_ID; (document.head || document.documentElement).appendChild(el); }
    el.textContent = css();
  }
  function save() { try { localStorage.setItem(STORE, on ? "on" : "off"); } catch (e) {} }
  function repaint() { var b = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="sessionboard"]'); if (b) render(b); }

  function columnOf(it) {
    var st = String((it && it.status) || "").toLowerCase();
    if (st === "done" || st === "error" || st === "failed") return "done";
    if (st === "running" || st === "active" || st === "doing") return "doing";
    if (AT.state && AT.state().queueRunning && !st) return "doing";
    return "todo";
  }

  function paint() {
    if (!root) return;
    var items = [];
    try { items = AT.queue && AT.queue.list ? AT.queue.list() : []; } catch (e) { items = []; }
    var doing = false;
    try { doing = !!(AT.state && AT.state().queueRunning); } catch (e) {}
    var groups = { todo: [], doing: [], done: [] };
    for (var i = 0; i < items.length; i++) {
      var c = columnOf(items[i]);
      if (c === "todo" && doing && i === 0) c = "doing";
      groups[c].push(items[i]);
    }
    var cols = root.querySelector("[data-sb-cols]");
    if (!cols) return;
    cols.innerHTML = COLS.map(function (col) {
      var list = groups[col.id];
      return '<div class="sb-col" data-sb-col="' + col.id + '"><h5><span>' + col.label + '</span><span>' + list.length + '</span></h5>' +
        (list.length ? list.map(function (it) {
          return '<div class="sb-card" data-s="' + col.id + '">' + esc(String(it.text || "").slice(0, 90)) + '</div>';
        }).join("") : '<div class="sb-empty">empty</div>') +
        '</div>';
    }).join("");
  }

  function build() {
    ensureStyle();
    if (root) return root;
    root = document.createElement("div");
    root.id = ROOT_ID;
    root.setAttribute("aria-label", "Session Board");
    root.innerHTML =
      '<h4><span>Session Board</span><span style="flex:1 1 auto"></span>' +
        '<button type="button" class="sb-btn" data-sb-run>Run next</button>' +
        '<button type="button" class="sb-btn" data-sb-clear>Clear done</button>' +
        '<button type="button" class="sb-btn" data-sb-close>hide</button></h4>' +
      '<div class="sb-cols" data-sb-cols></div>';
    document.body.appendChild(root);
    root.addEventListener("click", function (e) {
      var b = e.target && e.target.closest ? e.target.closest("button") : null;
      if (!b) return;
      if (b.hasAttribute("data-sb-run")) { try { AT.queue.runNext(); } catch (err) {} }
      else if (b.hasAttribute("data-sb-clear")) { try { AT.queue.clearDone(); } catch (err) {} }
      else if (b.hasAttribute("data-sb-close")) { set(false); }
      paint();
    });
    return root;
  }

  function start() { if (!poll) { poll = setInterval(function () { if (on) paint(); }, 1000); } paint(); }
  function stop() { if (poll) { clearInterval(poll); poll = 0; } }

  function set(v) {
    on = !!v;
    save();
    if (on) { build(); root.hidden = false; start(); }
    else { stop(); if (root) root.hidden = true; }
    repaint();
    return on;
  }

  ensureStyle();

  function render(box) {
    var n = 0;
    try { n = AT.queue.list().length; } catch (e) {}
    box.innerHTML =
      '<div class="at-sb">' +
        '<div class="at-row at-row-gap"><b>Session Board</b>' +
          '<span class="at-chip" data-tone="' + (on ? "ok" : "muted") + '" data-at-sb-chip>' + (on ? "shown" : "hidden") + '</span>' +
          '<span class="at-chip" data-tone="muted"><span data-at-sb-count>' + n + '</span> queued</span>' +
          '<span style="flex:1 1 auto"></span>' +
          '<label class="at-switch" title="Floating kanban board"><input type="checkbox" aria-label="Floating kanban board" data-at-sb-on' + (on ? " checked" : "") + ' /><span class="at-switch-track" aria-hidden="true"></span></label>' +
        '</div>' +
        '<div class="at-sb-row"><span class="at-chip" data-tone="muted">To do</span><span class="at-chip" data-tone="muted">Doing</span><span class="at-chip" data-tone="muted">Done</span></div>' +
        '<div class="at-addon-desc">Kanban board of the Prompt Queue: To do / Doing / Done, with Run next and Clear done. Refreshes once a second.</div>' +
      '</div>';
    var cb = box.querySelector("[data-at-sb-on]");
    if (cb) cb.addEventListener("change", function () { set(!!cb.checked); AT.toast("Session Board " + (on ? "on" : "off")); });
  }

  var palette = [
    { id: "sessionboard.toggle", title: "Session Board: Toggle kanban", subtitle: "Floating To do / Doing / Done board of the queue", keywords: "session board kanban queue todo doing done tasks", icon: "SB", run: function () { set(!on); AT.toast("Session Board " + (on ? "on" : "off")); } }
  ];

  AT.sessionboard = { set: set, enabled: function () { return on; }, isOpen: function () { return !!(on && root && !root.hidden); }, refresh: paint, toggle: function () { return set(!on); } };

  AT.addons.register({
    id: "sessionboard", name: "Session Board", version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () {
      palette.length = 0; stop();
      if (root) { root.remove(); root = null; }
      var el = document.getElementById(STYLE_ID); if (el) el.remove();
    }
  });
})();
