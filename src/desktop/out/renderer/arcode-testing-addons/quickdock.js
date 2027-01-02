/*
 * arcode-testing-addons/quickdock.js
 * "Quick Dock" addon: a floating bottom-centre dock of one-click buttons for
 * the Command Center, Fuel Gauge, Prompt Queue, Addon Loader, a new session
 * and a reset. Hidden by default. State in localStorage["arcode:testing:quickdock"].
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var STORE = "arcode:testing:quickdock";
  var STYLE_ID = "at-style-quickdock";
  var DOCK_ID = "at-quickdock";
  var on = true;
  try { if (localStorage.getItem(STORE) === "off") on = false; } catch (e) {}
  var dock = null;

  var ITEMS = [
    { id: "palette", label: "Palette", key: "Ctrl+K", run: function () { AT.togglePalette(); } },
    { id: "fuel", label: "Fuel", key: "Alt+F", run: function () { AT.toggleFuel(); } },
    { id: "queue", label: "Queue", key: "Alt+Q", run: function () { AT.toggleQueue(); } },
    { id: "addons", label: "Addons", key: "Alt+A", run: function () { AT.toggleAddons(); } },
    { id: "new", label: "New", key: "", run: function () { AT.actions.run("nav.new-session"); } },
    { id: "home", label: "Home", key: "", run: function () { AT.actions.run("nav.home"); } }
  ];

  function css() {
    return '#' + DOCK_ID + '{position:fixed;left:50%;bottom:calc(58px + var(--at-rh-h,0px));transform:translateX(-50%);display:flex;gap:4px;align-items:center;' +
        'padding:5px 7px;border-radius:999px;background:rgba(10,14,22,.88);border:1px solid rgba(160,190,255,.22);' +
        'box-shadow:0 10px 34px rgba(0,0,0,.45);backdrop-filter:blur(10px);z-index:58;font:11px/1 "Segoe UI",Roboto,sans-serif}' +
      '#' + DOCK_ID + ' button{border:0;background:none;color:#c9d6ee;padding:5px 10px;border-radius:999px;cursor:pointer;font:inherit;letter-spacing:.02em}' +
      '#' + DOCK_ID + ' button:hover{background:rgba(160,190,255,.14);color:#eef3ff}' +
      '#' + DOCK_ID + ' button b{display:inline-block;min-width:12px;text-align:center;color:var(--kit-accent,#d9a84e);margin-right:5px}' +
      '.at-qd-row{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}' +
      '.at-qd-row .at-kbd{font-size:10px}';
  }
  function ensureStyle() {
    var el = document.getElementById(STYLE_ID);
    if (!el) { el = document.createElement("style"); el.id = STYLE_ID; (document.head || document.documentElement).appendChild(el); }
    el.textContent = css();
  }
  function save() { try { localStorage.setItem(STORE, on ? "on" : "off"); } catch (e) {} }
  function repaint() { var b = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="quickdock"]'); if (b) render(b); }

  function build() {
    ensureStyle();
    if (dock) return dock;
    dock = document.createElement("div");
    dock.id = DOCK_ID;
    dock.setAttribute("role", "toolbar");
    dock.setAttribute("aria-label", "Quick Dock");
    dock.innerHTML = ITEMS.map(function (it, i) {
      return '<button type="button" data-qd="' + i + '" title="' + (it.label + (it.key ? " (" + it.key + ")" : "")) + '"><b>' + (i + 1) + '</b>' + it.label + '</button>';
    }).join("");
    document.body.appendChild(dock);
    dock.addEventListener("click", function (e) {
      var b = e.target && e.target.closest ? e.target.closest("[data-qd]") : null;
      if (!b) return;
      var it = ITEMS[Number(b.getAttribute("data-qd")) | 0];
      if (it) it.run();
    });
    return dock;
  }

  function apply() {
    if (on) { build(); dock.hidden = false; }
    else if (dock) dock.hidden = true;
    save();
  }
  function set(v) { on = !!v; apply(); repaint(); return on; }

  ensureStyle();
  apply();

  function render(box) {
    box.innerHTML =
      '<div class="at-qd">' +
        '<div class="at-row at-row-gap"><b>Quick Dock</b>' +
          '<span class="at-chip" data-tone="' + (on ? "ok" : "muted") + '" data-at-qd-chip>' + (on ? "on" : "off") + '</span>' +
          '<span style="flex:1 1 auto"></span>' +
          '<label class="at-switch" title="Floating quick dock"><input type="checkbox" aria-label="Floating quick dock" data-at-qd-on' + (on ? " checked" : "") + ' /><span class="at-switch-track" aria-hidden="true"></span></label>' +
        '</div>' +
        '<div class="at-qd-row">' + ITEMS.map(function (it) {
          return '<span class="at-chip" data-tone="muted">' + it.label + (it.key ? ' <span class="at-kbd">' + it.key + '</span>' : '') + '</span>';
        }).join("") + '</div>' +
        '<div class="at-addon-desc">Floating bottom dock with one click for Palette, Fuel, Queue, Addons, New session and Home.</div>' +
      '</div>';
    var cb = box.querySelector("[data-at-qd-on]");
    if (cb) cb.addEventListener("change", function () { set(!!cb.checked); AT.toast("Quick Dock " + (on ? "on" : "off")); });
  }

  var palette = [
    { id: "quickdock.toggle", title: "Quick Dock: Toggle dock", subtitle: "Floating bottom dock of quick buttons", keywords: "quick dock bar toolbar buttons floating shortcut", icon: "QD", run: function () { set(!on); AT.toast("Quick Dock " + (on ? "on" : "off")); } }
  ];

  AT.quickdock = { set: set, enabled: function () { return on; }, items: ITEMS.map(function (i) { return i.id; }), toggle: function () { return set(!on); } };

  AT.addons.register({
    id: "quickdock", name: "Quick Dock", version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () {
      palette.length = 0;
      if (dock) { dock.remove(); dock = null; }
      var el = document.getElementById(STYLE_ID); if (el) el.remove();
    }
  });
})();
