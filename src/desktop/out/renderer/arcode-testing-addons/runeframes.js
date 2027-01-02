/*
 * arcode-testing-addons/runeframes.js
 * "Rune Frames" addon: gilded double frames on panels, cards, palette and
 * addon surfaces as a pure CSS layer on <html data-at-runeframes="on">.
 * State in localStorage["arcode:testing:runeframes"].
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var STORE = "arcode:testing:runeframes";
  var STYLE_ID = "at-style-runeframes";
  var on = true;
  try { if (localStorage.getItem(STORE) === "off") on = false; } catch (e) {}

  function css() {
    var q = 'html[data-at-runeframes="on"] ';
    return q + '.at-panel,' + q + '.at-addon-surface,' + q + '.at-card,' + q + '#at-palette-wrap{' +
        'box-shadow:0 0 0 1px rgba(214,170,80,.85),0 0 0 5px rgba(12,9,6,.92),0 0 0 6px rgba(214,170,80,.35),0 18px 48px rgba(0,0,0,.45) !important;' +
      '}' +
      q + '.at-panel,' + q + '.at-addon-surface,' + q + '.at-card,' + q + '#at-palette-wrap{position:relative}' +
      q + '.at-panel::before,' + q + '.at-addon-surface::before{' +
        'content:"";position:absolute;inset:3px;border:1px solid rgba(214,170,80,.22);border-radius:inherit;pointer-events:none;' +
      '}' +
      q + '.at-addon-surface{padding:10px 12px}' +
      '.at-rf-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:6px}' +
      '.at-rf-box{padding:6px 10px;border:1px solid var(--at-border-soft);border-radius:6px;font-size:12px}';
  }

  function ensureStyle() {
    var el = document.getElementById(STYLE_ID);
    if (!el) {
      el = document.createElement("style");
      el.id = STYLE_ID;
      (document.head || document.documentElement).appendChild(el);
    }
    el.textContent = css();
  }

  function save() { try { localStorage.setItem(STORE, on ? "on" : "off"); } catch (e) {} }

  function repaint() {
    var b = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="runeframes"]');
    if (b) render(b);
  }

  function set(v) {
    on = !!v;
    if (on) document.documentElement.setAttribute("data-at-runeframes", "on");
    else document.documentElement.removeAttribute("data-at-runeframes");
    ensureStyle();
    save();
    repaint();
    return on;
  }

  ensureStyle();
  if (on) document.documentElement.setAttribute("data-at-runeframes", "on");

  function render(box) {
    box.innerHTML =
      '<div class="at-rf">' +
        '<div class="at-row at-row-gap"><b>Rune Frames</b>' +
          '<span class="at-chip" data-tone="' + (on ? "ok" : "muted") + '" data-at-rf-chip>' + (on ? "on" : "off") + '</span>' +
          '<span style="flex:1 1 auto"></span>' +
          '<label class="at-switch" title="Gilded double frames"><input type="checkbox" aria-label="Gilded double frames" data-at-rf-on' + (on ? " checked" : "") + ' /><span class="at-switch-track" aria-hidden="true"></span></label>' +
        '</div>' +
        '<div class="at-rf-row"><span class="at-rf-box">Gilded outer ring</span><span class="at-rf-box">Inner hairline</span><span class="at-rf-box">Corner bevel</span></div>' +
        '<div class="at-addon-desc">Double gold frame on panels, surfaces, cards and the Command Center.</div>' +
      '</div>';
    var cb = box.querySelector("[data-at-rf-on]");
    if (cb) cb.addEventListener("change", function () {
      set(!!cb.checked);
      AT.toast("Rune Frames " + (on ? "on" : "off"));
    });
  }

  var palette = [
    {
      id: "runeframes.toggle",
      title: "Rune Frames: Toggle gilded frames",
      subtitle: "Gilded double frames on panels and cards",
      keywords: "rune frame gilded border panel ornament skin",
      icon: "RF",
      run: function () { set(!on); AT.toast("Rune Frames " + (on ? "on" : "off")); }
    }
  ];

  AT.runeframes = { set: set, enabled: function () { return on; }, toggle: function () { return set(!on); } };

  AT.addons.register({
    id: "runeframes",
    name: "Rune Frames",
    version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () {
      palette.length = 0;
      document.documentElement.removeAttribute("data-at-runeframes");
      var el = document.getElementById(STYLE_ID);
      if (el) el.remove();
    }
  });
})();
