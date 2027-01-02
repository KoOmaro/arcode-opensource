/*
 * arcode-testing-addons/runekeycaps.js
 * "Rune Keycaps" addon: 3D keycap styling for kbd chips and the addon
 * panel's .at-kbd shortcuts. Pure CSS on <html data-at-runekeycaps="on">.
 * State in localStorage["arcode:testing:runekeycaps"].
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var STORE = "arcode:testing:runekeycaps";
  var STYLE_ID = "at-style-runekeycaps";
  var on = true;
  try { if (localStorage.getItem(STORE) === "off") on = false; } catch (e) {}

  function css() {
    var q = 'html[data-at-runekeycaps="on"] ';
    return q + 'kbd,' + q + '.at-kbd{' +
        'display:inline-block;min-width:18px;padding:1px 6px;border-radius:5px;' +
        'font:11px/1.5 ui-monospace,Consolas,monospace;text-align:center;' +
        'color:#e9e2cf;background:linear-gradient(#2b2620,#14110d);' +
        'border:1px solid #5a4c33;border-bottom-width:3px;' +
        'box-shadow:inset 0 1px 0 rgba(255,255,255,.14),0 1px 0 rgba(0,0,0,.5);' +
        'text-shadow:0 -1px 0 rgba(0,0,0,.6);vertical-align:middle;' +
      '}' +
      q + 'kbd:active,' + q + '.at-kbd:active{transform:translateY(1px);border-bottom-width:2px}' +
      '.at-kc-demo{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px}' +
      '.at-kc-demo span{font-size:12px;color:var(--at-muted,#9aa4b2)}';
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

  function set(v) {
    on = !!v;
    if (on) document.documentElement.setAttribute("data-at-runekeycaps", "on");
    else document.documentElement.removeAttribute("data-at-runekeycaps");
    ensureStyle();
    save();
    var b = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="runekeycaps"]');
    if (b) render(b);
    return on;
  }

  ensureStyle();
  if (on) document.documentElement.setAttribute("data-at-runekeycaps", "on");

  function render(box) {
    box.innerHTML =
      '<div class="at-kc">' +
        '<div class="at-row at-row-gap"><b>Rune Keycaps</b>' +
          '<span class="at-chip" data-tone="' + (on ? "ok" : "muted") + '" data-at-kc-chip>' + (on ? "on" : "off") + '</span>' +
          '<span style="flex:1 1 auto"></span>' +
          '<label class="at-switch" title="3D keycap styling"><input type="checkbox" aria-label="3D keycap styling" data-at-kc-on' + (on ? " checked" : "") + ' /><span class="at-switch-track" aria-hidden="true"></span></label>' +
        '</div>' +
        '<div class="at-kc-demo"><kbd>Ctrl</kbd><span>+</span><kbd>K</kbd><span>Command Center</span><kbd>Alt</kbd><span>+</span><kbd>A</kbd><span>Addons</span></div>' +
        '<div class="at-addon-desc">3D keycap chips for every kbd shortcut: top highlight, 3px base, press travel.</div>' +
      '</div>';
    var cb = box.querySelector("[data-at-kc-on]");
    if (cb) cb.addEventListener("change", function () { set(!!cb.checked); AT.toast("Rune Keycaps " + (on ? "on" : "off")); });
  }

  var palette = [
    {
      id: "runekeycaps.toggle",
      title: "Rune Keycaps: Toggle keycap styling",
      subtitle: "3D keycap chips for kbd shortcuts",
      keywords: "rune keycap kbd shortcut chip keyboard skin",
      icon: "KC",
      run: function () { set(!on); AT.toast("Rune Keycaps " + (on ? "on" : "off")); }
    }
  ];

  AT.runekeycaps = { set: set, enabled: function () { return on; }, toggle: function () { return set(!on); } };

  AT.addons.register({
    id: "runekeycaps",
    name: "Rune Keycaps",
    version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () {
      palette.length = 0;
      document.documentElement.removeAttribute("data-at-runekeycaps");
      var el = document.getElementById(STYLE_ID);
      if (el) el.remove();
    }
  });
})();
