/*
 * arcode-testing-addons/windowtitle.js
 * "Window Title" addon: keeps the window title honest — base title when idle,
 * "Arcode — working…" while the agent is busy, plus a dot count when the
 * prompt queue is running. Restores the original title on dispose.
 * State in localStorage["arcode:testing:windowtitle"].
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var STORE = "arcode:testing:windowtitle";
  var STYLE_ID = "at-style-windowtitle";
  var on = true;
  try { if (localStorage.getItem(STORE) === "off") on = false; } catch (e) {}
  var base = document.title || "Arcode";
  var poll = 0;
  var last = "";

  function css() {
    return '.at-wt-row{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:6px}' +
      '.at-wt-preview{font:11px/1.4 ui-monospace,Consolas,monospace;padding:3px 8px;border-radius:6px;background:var(--at-bg-solid,#0b0f18);border:1px solid var(--at-border-soft);color:var(--at-text,#e6edf7)}';
  }
  function ensureStyle() {
    var el = document.getElementById(STYLE_ID);
    if (!el) { el = document.createElement("style"); el.id = STYLE_ID; (document.head || document.documentElement).appendChild(el); }
    el.textContent = css();
  }
  function save() { try { localStorage.setItem(STORE, on ? "on" : "off"); } catch (e) {} }
  function repaint() { var b = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="windowtitle"]'); if (b) render(b); }

  function busyInfo() {
    var busy = false, running = false;
    try {
      var form = document.querySelector('[data-component="composer"]');
      if (form) busy = !form.querySelector('button[aria-label="Send"]');
    } catch (e) {}
    try { running = !!(AT.state && AT.state().queueRunning); } catch (e) {}
    return { busy: busy, running: running };
  }

  function titleFor(b) {
    if (!on) return base;
    if (b.busy) return base + " — working…";
    if (b.running) return base + " — queue running";
    return base;
  }

  function apply() {
    var b = busyInfo();
    var t = titleFor(b);
    if (t === last) return t;
    last = t;
    try { document.title = t; } catch (e) {}
    var pv = document.querySelector("#at-addons-surfaces .at-addon-surface[data-addon=\"windowtitle\"] [data-at-wt-preview]");
    if (pv) pv.textContent = t;
    return t;
  }

  function start() { if (!poll) poll = setInterval(apply, 1000); apply(); }
  function stop() { if (poll) { clearInterval(poll); poll = 0; } try { document.title = base; } catch (e) {} last = ""; }

  function set(v) { on = !!v; save(); if (on) start(); else stop(); repaint(); return on; }

  ensureStyle();
  if (on) start();

  function render(box) {
    box.innerHTML =
      '<div class="at-wt">' +
        '<div class="at-row at-row-gap"><b>Window Title</b>' +
          '<span class="at-chip" data-tone="' + (on ? "ok" : "muted") + '" data-at-wt-chip>' + (on ? "on" : "off") + '</span>' +
          '<span style="flex:1 1 auto"></span>' +
          '<label class="at-switch" title="Live window title"><input type="checkbox" aria-label="Live window title" data-at-wt-on' + (on ? " checked" : "") + ' /><span class="at-switch-track" aria-hidden="true"></span></label>' +
        '</div>' +
        '<div class="at-wt-row"><span class="at-hint">title</span><span class="at-wt-preview" data-at-wt-preview>' + (document.title || "Arcode").replace(/</g, "&lt;") + '</span></div>' +
        '<div class="at-addon-desc">Window title shows the live state: base when idle, “— working…” while the agent replies, “— queue running” during a queue run.</div>' +
      '</div>';
    var cb = box.querySelector("[data-at-wt-on]");
    if (cb) cb.addEventListener("change", function () { set(!!cb.checked); AT.toast("Window Title " + (on ? "on" : "off")); });
  }

  var palette = [
    { id: "windowtitle.toggle", title: "Window Title: Toggle live title", subtitle: "Show idle / working state in the window title", keywords: "window title document busy state live", icon: "WT", run: function () { set(!on); AT.toast("Window Title " + (on ? "on" : "off")); } }
  ];

  AT.windowtitle = {
    set: set, enabled: function () { return on; }, current: function () { return document.title; },
    base: function () { return base; }, busy: function () { return busyInfo(); }, apply: apply, toggle: function () { return set(!on); }
  };

  AT.addons.register({
    id: "windowtitle", name: "Window Title", version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () {
      palette.length = 0; stop();
      try { document.title = base; } catch (e) {}
      var el = document.getElementById(STYLE_ID); if (el) el.remove();
    }
  });
})();
