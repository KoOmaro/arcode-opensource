/*
 * arcode-testing-addons/radialmenu.js
 * "Radial Menu" addon: a ring of eight quick commands that opens at the last
 * cursor position (centred on the viewport when the pointer is unknown).
 * Each wedge runs an ArcodeTesting action; Esc or a backdrop click closes.
 * State in localStorage["arcode:testing:radialmenu"].
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var STORE = "arcode:testing:radialmenu";
  var STYLE_ID = "at-style-radialmenu";
  var ROOT_ID = "at-radialmenu";
  var on = true;
  try { if (localStorage.getItem(STORE) === "off") on = false; } catch (e) {}
  var root = null, raf = 0, open = false;
  var mx = -1, my = -1;

  var ITEMS = [
    { label: "Palette", glyph: "⌘", run: function () { AT.openPalette(); } },
    { label: "Fuel", glyph: "%", run: function () { AT.openFuel(); } },
    { label: "Queue", glyph: "≡", run: function () { AT.openQueue(); } },
    { label: "Addons", glyph: "◇", run: function () { AT.openAddons(); } },
    { label: "New", glyph: "+", run: function () { AT.actions.run("nav.new-session"); } },
    { label: "Home", glyph: "⌂", run: function () { AT.actions.run("nav.home"); } },
    { label: "Theater", glyph: "▣", run: function () { if (AT.agenttheater) AT.agenttheater.toggle(); } },
    { label: "Skin next", glyph: "◈", run: function () { cycleSkin(); } }
  ];

  function cycleSkin() {
    if (!AT.runeskin) return;
    var all = AT.runeskin.presets().map(function (p) { return p.id; });
    var cur = AT.runeskin.current();
    var i = all.indexOf(cur);
    var next = all[(i + 1) % (all.length + 1)] || "";
    if (i + 1 >= all.length) next = "";
    // all.length + 1 lets the cycle land back on the default theme
    if (i + 1 === all.length) next = "";
    else next = all[i + 1];
    AT.runeskin.apply(next);
    AT.toast("Skin: " + (next || "default"));
  }

  function css() {
    return '#' + ROOT_ID + '{position:fixed;inset:0;z-index:75}' +
      '#' + ROOT_ID + ' .rm-back{position:absolute;inset:0;background:radial-gradient(closest-side at var(--rmx,50%) var(--rmy,50%),transparent 0 220px,rgba(4,6,10,.55) 320px)}' +
      '#' + ROOT_ID + ' .rm-ring{position:absolute;left:var(--rmx,50%);top:var(--rmy,50%);width:0;height:0}' +
      '#' + ROOT_ID + ' .rm-wedge{position:absolute;left:0;top:0;width:96px;height:96px;margin:-48px 0 0 -48px;border-radius:50%;' +
        'display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;cursor:pointer;' +
        'background:rgba(14,20,32,.94);border:1px solid rgba(160,190,255,.28);color:#dbe6f8;font:10px/1.2 "Segoe UI",Roboto,sans-serif;' +
        'box-shadow:0 8px 24px rgba(0,0,0,.45);transition:transform .12s ease,background .12s ease}' +
      '#' + ROOT_ID + ' .rm-wedge:hover{background:rgba(34,48,74,.98);border-color:var(--kit-accent,#d9a84e);transform:scale(1.06)}' +
      '#' + ROOT_ID + ' .rm-wedge b{font-size:17px;line-height:1;color:var(--kit-accent,#d9a84e)}' +
      '#' + ROOT_ID + ' .rm-core{position:absolute;left:var(--rmx,50%);top:var(--rmy,50%);width:34px;height:34px;margin:-17px 0 0 -17px;' +
        'border-radius:50%;background:rgba(8,12,20,.96);border:1px solid rgba(160,190,255,.35);color:#8ea3c4;' +
        'display:flex;align-items:center;justify-content:center;font:10px/1 ui-monospace,Consolas,monospace}' +
      '.at-rd-row{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}';
  }
  function ensureStyle() {
    var el = document.getElementById(STYLE_ID);
    if (!el) { el = document.createElement("style"); el.id = STYLE_ID; (document.head || document.documentElement).appendChild(el); }
    el.textContent = css();
  }
  function save() { try { localStorage.setItem(STORE, on ? "on" : "off"); } catch (e) {} }
  function repaint() { var b = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="radialmenu"]'); if (b) render(b); }

  function close() {
    if (root) { root.remove(); root = null; }
    open = false;
    window.removeEventListener("keydown", onKey, true);
  }
  function onKey(e) { if (e.key === "Escape" && open) { e.preventDefault(); e.stopPropagation(); close(); } }

  function openAt(x, y) {
    if (!on) return false;
    close();
    ensureStyle();
    var w = window.innerWidth || 1280, h = window.innerHeight || 720;
    var cx = Math.max(140, Math.min(w - 140, x >= 0 ? x : w / 2));
    var cy = Math.max(140, Math.min(h - 140, y >= 0 ? y : h / 2));
    root = document.createElement("div");
    root.id = ROOT_ID;
    root.style.setProperty("--rmx", cx + "px");
    root.style.setProperty("--rmy", cy + "px");
    var R = 112;
    var html = '<div class="rm-back"></div><div class="rm-ring"><div class="rm-core">ESC</div>';
    for (var i = 0; i < ITEMS.length; i++) {
      var a = (Math.PI * 2 * i) / ITEMS.length - Math.PI / 2;
      var dx = Math.round(Math.cos(a) * R), dy = Math.round(Math.sin(a) * R);
      html += '<button type="button" class="rm-wedge" data-rm="' + i + '" style="transform:translate(' + dx + 'px,' + dy + 'px)">' +
        '<b>' + ITEMS[i].glyph + '</b>' + ITEMS[i].label + '</button>';
    }
    html += '</div>';
    root.innerHTML = html;
    document.body.appendChild(root);
    root.querySelector(".rm-back").addEventListener("click", close);
    root.addEventListener("click", function (e) {
      var b = e.target && e.target.closest ? e.target.closest("[data-rm]") : null;
      if (!b) return;
      var it = ITEMS[Number(b.getAttribute("data-rm")) | 0];
      close();
      if (it) { try { it.run(); } catch (err) {} }
    });
    window.addEventListener("keydown", onKey, true);
    open = true;
    return true;
  }

  function set(v) { on = !!v; if (!on) close(); save(); repaint(); return on; }
  function onMove(e) { mx = e.clientX; my = e.clientY; }

  ensureStyle();
  window.addEventListener("pointermove", onMove, true);

  function render(box) {
    box.innerHTML =
      '<div class="at-rd">' +
        '<div class="at-row at-row-gap"><b>Radial Menu</b>' +
          '<span class="at-chip" data-tone="' + (on ? "ok" : "muted") + '" data-at-rd-chip>' + (on ? "on" : "off") + '</span>' +
          '<span style="flex:1 1 auto"></span>' +
          '<button type="button" class="at-btn at-btn-s" data-at-rd-open>Open</button>' +
          '<label class="at-switch" title="Radial command menu"><input type="checkbox" aria-label="Radial command menu" data-at-rd-on' + (on ? " checked" : "") + ' /><span class="at-switch-track" aria-hidden="true"></span></label>' +
        '</div>' +
        '<div class="at-rd-row">' + ITEMS.map(function (it) { return '<span class="at-chip" data-tone="muted">' + it.glyph + ' ' + it.label + '</span>'; }).join("") + '</div>' +
        '<div class="at-addon-desc">Eight-wedge radial menu at the last cursor position: Palette, Fuel, Queue, Addons, New, Home, Theater, Skin cycle.</div>' +
      '</div>';
    var cb = box.querySelector("[data-at-rd-on]");
    if (cb) cb.addEventListener("change", function () { set(!!cb.checked); AT.toast("Radial Menu " + (on ? "on" : "off")); });
    var ob = box.querySelector("[data-at-rd-open]");
    if (ob) ob.addEventListener("click", function () { openAt(mx, my); });
  }

  var palette = [
    { id: "radialmenu.open", title: "Radial Menu: Open", subtitle: "Ring of eight commands at the cursor", keywords: "radial menu wheel ring commands pie", icon: "RM", run: function () { openAt(mx, my); } },
    { id: "radialmenu.toggle", title: "Radial Menu: Toggle", subtitle: "Enable or disable the radial menu", keywords: "radial menu toggle enable disable", icon: "RM", run: function () { set(!on); AT.toast("Radial Menu " + (on ? "on" : "off")); } }
  ];

  AT.radialmenu = { open: openAt, close: close, set: set, enabled: function () { return on; }, isOpen: function () { return open; }, items: ITEMS.map(function (i) { return i.label; }), toggle: function () { return set(!on); } };

  AT.addons.register({
    id: "radialmenu", name: "Radial Menu", version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () {
      palette.length = 0; close();
      window.removeEventListener("pointermove", onMove, true);
      var el = document.getElementById(STYLE_ID); if (el) el.remove();
    }
  });
})();
