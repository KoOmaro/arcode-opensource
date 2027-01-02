/*
 * arcode-testing-addons/widechat.js
 * "Wide Chat" addon: widens the message column and composer to a readable
 * max-width (or full width) so long answers breathe. Pure CSS layer on
 * <html data-at-widechat="on">. State in localStorage["arcode:testing:widechat"].
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var STORE = "arcode:testing:widechat";
  var STYLE_ID = "at-style-widechat";
  var on = false, full = false;
  try {
    var raw = JSON.parse(localStorage.getItem(STORE) || "{}");
    if (raw && typeof raw === "object") { on = !!raw.on; full = !!raw.full; }
  } catch (e) {}

  function css() {
    var w = full ? "96vw" : "1120px";
    var q = 'html[data-at-widechat="on"] ';
    return q + 'main .max-w-\\[880px\\]{max-width:' + w + ' !important}' +
      q + 'main [class*="max-w-"]{max-width:' + w + ' !important}' +
      q + '[data-component="composer"]{max-width:' + w + ' !important}' +
      q + '.at-addon-surface{max-width:100%}' +
      '.at-wc-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:6px}';
  }
  function ensureStyle() {
    var el = document.getElementById(STYLE_ID);
    if (!el) { el = document.createElement("style"); el.id = STYLE_ID; (document.head || document.documentElement).appendChild(el); }
    el.textContent = css();
  }
  function save() { try { localStorage.setItem(STORE, JSON.stringify({ on: on, full: full })); } catch (e) {} }
  function apply() {
    if (on) document.documentElement.setAttribute("data-at-widechat", "on"); else document.documentElement.removeAttribute("data-at-widechat");
    ensureStyle(); save(); repaint();
  }
  function repaint() { var b = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="widechat"]'); if (b) render(b); }
  function set(v) { on = !!v; apply(); return on; }
  function setFull(v) { full = !!v; apply(); return full; }

  ensureStyle();
  if (on) document.documentElement.setAttribute("data-at-widechat", "on");

  function render(box) {
    box.innerHTML =
      '<div class="at-wc">' +
        '<div class="at-row at-row-gap"><b>Wide Chat</b>' +
          '<span class="at-chip" data-tone="' + (on ? "ok" : "muted") + '" data-at-wc-chip>' + (on ? (full ? "full width" : "1120px") : "off") + '</span>' +
          '<span style="flex:1 1 auto"></span>' +
          '<label class="at-switch" title="Widen the chat column"><input type="checkbox" aria-label="Widen the chat column" data-at-wc-on' + (on ? " checked" : "") + ' /><span class="at-switch-track" aria-hidden="true"></span></label>' +
        '</div>' +
        '<div class="at-wc-row">' +
          '<label class="at-check"><input type="checkbox" aria-label="full width (96vw)" data-at-wc-full' + (full ? " checked" : "") + ' /> full width (96vw)</label>' +
        '</div>' +
        '<div class="at-addon-desc">Widens the message column and composer to 1120px — or full width — for long answers.</div>' +
      '</div>';
    var cb = box.querySelector("[data-at-wc-on]");
    if (cb) cb.addEventListener("change", function () { set(!!cb.checked); AT.toast("Wide Chat " + (on ? "on" : "off")); });
    var fb = box.querySelector("[data-at-wc-full]");
    if (fb) fb.addEventListener("change", function () { setFull(fb.checked); AT.toast("Wide Chat: " + (full ? "full width" : "1120px")); });
  }

  var palette = [
    { id: "widechat.toggle", title: "Wide Chat: Toggle wide column", subtitle: "Widen messages and composer to 1120px", keywords: "wide chat layout column width composer", icon: "WC", run: function () { set(!on); AT.toast("Wide Chat " + (on ? "on" : "off")); } },
    { id: "widechat.full", title: "Wide Chat: Toggle full width", subtitle: "Stretch the column to 96vw", keywords: "wide chat full width layout", icon: "WC", run: function () { setFull(!full); AT.toast("Wide Chat " + (full ? "full width" : "1120px")); } }
  ];

  AT.widechat = { set: set, setFull: setFull, state: function () { return { on: on, full: full }; }, enabled: function () { return on; }, toggle: function () { return set(!on); } };

  AT.addons.register({
    id: "widechat", name: "Wide Chat", version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () { palette.length = 0; document.documentElement.removeAttribute("data-at-widechat"); var el = document.getElementById(STYLE_ID); if (el) el.remove(); }
  });
})();
