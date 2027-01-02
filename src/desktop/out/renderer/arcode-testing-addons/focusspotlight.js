/*
 * arcode-testing-addons/focusspotlight.js
 * "Focus Spotlight" addon: while the composer has focus, dim and blur the
 * rest of the interface so the act of typing owns the screen. Blur on blur.
 * Pure CSS layer on <html data-at-focusspotlight="on">.
 * State in localStorage["arcode:testing:focusspotlight"].
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var STORE = "arcode:testing:focusspotlight";
  var STYLE_ID = "at-style-focusspotlight";
  var on = true, dim = 0.55;
  try {
    var raw = JSON.parse(localStorage.getItem(STORE) || "{}");
    if (raw && typeof raw === "object") { if (typeof raw.on === "boolean") on = raw.on; if (typeof raw.dim === "number") dim = Math.max(0.2, Math.min(0.8, raw.dim)); }
  } catch (e) {}
  var active = false;

  function css() {
    var q = 'html[data-at-focusspotlight="on"] ';
    return q + 'body.at-fs-typing #root{filter:blur(2px) brightness(' + (1 - dim).toFixed(2) + ');transition:filter .2s ease}' +
      q + 'body.at-fs-typing [data-component="composer"]{filter:none;position:relative;z-index:80}' +
      '@media (prefers-reduced-motion: reduce){' + q + 'body.at-fs-typing #root{transition:none}}' +
      '.at-fs-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:6px}';
  }
  function ensureStyle() {
    var el = document.getElementById(STYLE_ID);
    if (!el) { el = document.createElement("style"); el.id = STYLE_ID; (document.head || document.documentElement).appendChild(el); }
    el.textContent = css();
  }
  function save() { try { localStorage.setItem(STORE, JSON.stringify({ on: on, dim: dim })); } catch (e) {} }
  function repaint() { var b = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="focusspotlight"]'); if (b) render(b); }

  function apply() {
    var body = document.body;
    if (!body) return;
    body.classList.toggle("at-fs-typing", !!(on && active));
  }
  function onFocusIn(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    if (t.closest('[data-component="composer"]')) { active = true; apply(); }
  }
  function onFocusOut(e) {
    var t = e.target;
    if (t && t.closest && t.closest('[data-component="composer"]')) {
      if (!document.activeElement || !document.activeElement.closest('[data-component="composer"]')) { active = false; apply(); }
    }
  }
  function set(v) { on = !!v; ensureStyle(); save(); apply(); repaint(); return on; }
  function setDim(n) { dim = Math.max(0.2, Math.min(0.8, Number(n) || 0.55)); ensureStyle(); save(); repaint(); return dim; }

  ensureStyle();
  document.addEventListener("focusin", onFocusIn, true);
  document.addEventListener("focusout", onFocusOut, true);
  if (on) document.documentElement.setAttribute("data-at-focusspotlight", "on");

  function render(box) {
    box.innerHTML =
      '<div class="at-fs">' +
        '<div class="at-row at-row-gap"><b>Focus Spotlight</b>' +
          '<span class="at-chip" data-tone="' + (on ? "ok" : "muted") + '" data-at-fs-chip>' + (on ? "on" : "off") + '</span>' +
          '<span style="flex:1 1 auto"></span>' +
          '<label class="at-switch" title="Dim while typing"><input type="checkbox" aria-label="Dim while typing" data-at-fs-on' + (on ? " checked" : "") + ' /><span class="at-switch-track" aria-hidden="true"></span></label>' +
        '</div>' +
        '<div class="at-fs-row"><span class="at-hint">dim</span><input type="range" min="20" max="80" step="5" value="' + Math.round(dim * 100) + '" data-at-fs-dim style="flex:1 1 120px" /><span class="at-hint" data-at-fs-dimv>' + Math.round(dim * 100) + '%</span></div>' +
        '<div class="at-addon-desc">While the composer is focused, the rest of the UI dims and blurs. Blur restores on blur.</div>' +
      '</div>';
    var cb = box.querySelector("[data-at-fs-on]");
    if (cb) cb.addEventListener("change", function () { set(!!cb.checked); AT.toast("Focus Spotlight " + (on ? "on" : "off")); });
    var rg = box.querySelector("[data-at-fs-dim]");
    if (rg) rg.addEventListener("input", function () { setDim(Number(rg.value) / 100); var v = box.querySelector("[data-at-fs-dimv]"); if (v) v.textContent = Math.round(dim * 100) + "%"; });
  }

  var palette = [
    { id: "focusspotlight.toggle", title: "Focus Spotlight: Toggle", subtitle: "Dim the UI while typing in the composer", keywords: "focus spotlight dim blur typing composer", icon: "FS", run: function () { set(!on); AT.toast("Focus Spotlight " + (on ? "on" : "off")); } }
  ];

  AT.focusspotlight = { set: set, setDim: setDim, enabled: function () { return on; }, dim: function () { return dim; }, isActive: function () { return !!(on && active); }, toggle: function () { return set(!on); } };

  AT.addons.register({
    id: "focusspotlight", name: "Focus Spotlight", version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () {
      palette.length = 0;
      document.removeEventListener("focusin", onFocusIn, true);
      document.removeEventListener("focusout", onFocusOut, true);
      document.documentElement.removeAttribute("data-at-focusspotlight");
      if (document.body) document.body.classList.remove("at-fs-typing");
      var el = document.getElementById(STYLE_ID); if (el) el.remove();
    }
  });
})();
