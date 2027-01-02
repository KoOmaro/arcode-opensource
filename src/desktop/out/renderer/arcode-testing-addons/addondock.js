/*
 * arcode-testing-addons/addondock.js
 * "Addon Dock" addon: a slim vertical rail on the left edge with one icon per
 * core panel — Command Center, Fuel Gauge, Prompt Queue, Addon Loader — plus a
 * live badge for the queue depth. State in localStorage["arcode:testing:addondock"].
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var STORE = "arcode:testing:addondock";
  var STYLE_ID = "at-style-addondock";
  var RAIL_ID = "at-addondock";
  var on = true;
  try { if (localStorage.getItem(STORE) === "off") on = false; } catch (e) {}
  var rail = null, poll = 0;

  var ITEMS = [
    { id: "palette", glyph: "⌘", label: "Command Center", key: "Ctrl+K", run: function () { AT.togglePalette(); } },
    { id: "fuel", glyph: "%", label: "Fuel Gauge", key: "Alt+F", run: function () { AT.toggleFuel(); } },
    { id: "queue", glyph: "≡", label: "Prompt Queue", key: "Alt+Q", run: function () { AT.toggleQueue(); }, badge: true },
    { id: "addons", glyph: "◇", label: "Addon Loader", key: "Alt+A", run: function () { AT.toggleAddons(); } }
  ];

  function css() {
    return '#' + RAIL_ID + '{position:fixed;left:0;top:50%;transform:translateY(-50%);display:flex;flex-direction:column;gap:4px;' +
        'padding:6px 5px;border-radius:0 12px 12px 0;background:rgba(10,14,22,.86);border:1px solid rgba(160,190,255,.18);border-left:0;' +
        'z-index:52;backdrop-filter:blur(10px);box-shadow:6px 0 24px rgba(0,0,0,.32)}' +
      '#' + RAIL_ID + ' button{position:relative;width:30px;height:30px;border-radius:9px;border:1px solid transparent;background:none;' +
        'color:#9fb4d6;font:14px/1 "Segoe UI",Roboto,sans-serif;cursor:pointer;display:flex;align-items:center;justify-content:center}' +
      '#' + RAIL_ID + ' button:hover{background:rgba(160,190,255,.12);border-color:rgba(160,190,255,.3);color:#eef3ff}' +
      '#' + RAIL_ID + ' .ad-badge{position:absolute;top:-3px;right:-3px;min-width:14px;height:14px;border-radius:7px;background:var(--kit-accent,#d9a84e);' +
        'color:#10131c;font:9px/14px ui-monospace,Consolas,monospace;text-align:center;padding:0 3px;display:none}' +
      '#' + RAIL_ID + ' .ad-badge.on{display:block}' +
      '.at-ad-row{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}' +
        'body #at-opsdeck{left:60px}';
  }
  function ensureStyle() {
    var el = document.getElementById(STYLE_ID);
    if (!el) { el = document.createElement("style"); el.id = STYLE_ID; (document.head || document.documentElement).appendChild(el); }
    el.textContent = css();
  }
  function save() { try { localStorage.setItem(STORE, on ? "on" : "off"); } catch (e) {} }
  function repaint() { var b = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="addondock"]'); if (b) render(b); }

  function build() {
    ensureStyle();
    if (rail) return rail;
    rail = document.createElement("nav");
    rail.id = RAIL_ID;
    rail.setAttribute("aria-label", "Addon Dock");
    rail.innerHTML = ITEMS.map(function (it, i) {
      return '<button type="button" data-ad="' + i + '" title="' + it.label + ' (' + it.key + ')">' + it.glyph +
        (it.badge ? '<span class="ad-badge" data-ad-badge></span>' : '') + '</button>';
    }).join("");
    document.body.appendChild(rail);
    rail.addEventListener("click", function (e) {
      var b = e.target && e.target.closest ? e.target.closest("[data-ad]") : null;
      if (!b) return;
      var it = ITEMS[Number(b.getAttribute("data-ad")) | 0];
      if (it) it.run();
      paint();
    });
    return rail;
  }

  function paint() {
    if (!rail || !on) return;
    var n = 0;
    try { n = AT.queue && AT.queue.list ? AT.queue.list().length : 0; } catch (e) {}
    var badge = rail.querySelector("[data-ad-badge]");
    if (badge) { badge.textContent = String(n); badge.classList.toggle("on", n > 0); }
  }

  function start() { if (!poll) poll = setInterval(paint, 1200); paint(); }
  function stop() { if (poll) { clearInterval(poll); poll = 0; } }

  function set(v) {
    on = !!v; save();
    if (on) { build(); rail.hidden = false; start(); }
    else { stop(); if (rail) rail.hidden = true; }
    repaint(); return on;
  }

  ensureStyle();
  if (on) { build(); start(); }

  function render(box) {
    box.innerHTML =
      '<div class="at-ad">' +
        '<div class="at-row at-row-gap"><b>Addon Dock</b>' +
          '<span class="at-chip" data-tone="' + (on ? "ok" : "muted") + '" data-at-ad-chip>' + (on ? "on" : "off") + '</span>' +
          '<span style="flex:1 1 auto"></span>' +
          '<label class="at-switch" title="Left-edge panel rail"><input type="checkbox" aria-label="Left-edge panel rail" data-at-ad-on' + (on ? " checked" : "") + ' /><span class="at-switch-track" aria-hidden="true"></span></label>' +
        '</div>' +
        '<div class="at-ad-row">' + ITEMS.map(function (it) {
          return '<span class="at-chip" data-tone="muted">' + it.glyph + ' ' + it.label + '</span>';
        }).join("") + '</div>' +
        '<div class="at-addon-desc">Slim left-edge rail: one icon each for Command Center, Fuel Gauge, Prompt Queue (with depth badge) and Addon Loader.</div>' +
      '</div>';
    var cb = box.querySelector("[data-at-ad-on]");
    if (cb) cb.addEventListener("change", function () { set(!!cb.checked); AT.toast("Addon Dock " + (on ? "on" : "off")); });
  }

  var palette = [
    { id: "addondock.toggle", title: "Addon Dock: Toggle side rail", subtitle: "Left-edge icons for the core panels", keywords: "addon dock rail sidebar icons panels", icon: "AD", run: function () { set(!on); AT.toast("Addon Dock " + (on ? "on" : "off")); } }
  ];

  AT.addondock = { set: set, enabled: function () { return on; }, items: ITEMS.map(function (i) { return i.id; }), refresh: paint, toggle: function () { return set(!on); } };

  AT.addons.register({
    id: "addondock", name: "Addon Dock", version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () {
      palette.length = 0; stop();
      if (rail) { rail.remove(); rail = null; }
      var el = document.getElementById(STYLE_ID); if (el) el.remove();
    }
  });
})();
