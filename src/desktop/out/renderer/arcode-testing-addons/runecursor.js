/*
 * arcode-testing-addons/runecursor.js
 * "Rune Cursor" addon: custom glyph cursors per skin style — arrow, sword,
 * key, quill — drawn inline as SVG data URIs on <html data-at-runecursor>.
 * State in localStorage["arcode:testing:runecursor"].
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var STORE = "arcode:testing:runecursor";
  var STYLE_ID = "at-style-runecursor";
  var ORDER = ["arrow", "sword", "key", "quill"];
  var STYLES = {
    arrow: {
      name: "Arrow", blurb: "Gold-edged pointer",
      def: "url(\"data:image/svg+xml,%3Csvg xmlns='http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg' width='24' height='24' viewBox='0 0 24 24'%3E%3Cpath d='M4 3l14 8-6 1.6L9.5 19z' fill='%23f0d48a' stroke='%233a2c12' stroke-width='1.4'/%3E%3C/svg%3E\") 4 3, auto",
      ptr: "url(\"data:image/svg+xml,%3Csvg xmlns='http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg' width='24' height='24' viewBox='0 0 24 24'%3E%3Cpath d='M4 3l14 8-6 1.6L9.5 19z' fill='%23f0d48a' stroke='%233a2c12' stroke-width='1.4'/%3E%3C/svg%3E\") 4 3, pointer"
    },
    sword: {
      name: "Sword", blurb: "Pointed blade cursor",
      def: "url(\"data:image/svg+xml,%3Csvg xmlns='http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg' width='24' height='24' viewBox='0 0 24 24'%3E%3Cpath d='M20 2l-5 1-9 9 2 2 9-9z' fill='%23dfe7f2' stroke='%23222' stroke-width='1'/%3E%3Cpath d='M5 13l6 6M3 19l2-2M6 16l2 2' stroke='%23d4a24a' stroke-width='2' fill='none'/%3E%3C/svg%3E\") 20 2, auto",
      ptr: "url(\"data:image/svg+xml,%3Csvg xmlns='http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg' width='24' height='24' viewBox='0 0 24 24'%3E%3Cpath d='M20 2l-5 1-9 9 2 2 9-9z' fill='%23dfe7f2' stroke='%23222' stroke-width='1'/%3E%3Cpath d='M5 13l6 6M3 19l2-2M6 16l2 2' stroke='%23d4a24a' stroke-width='2' fill='none'/%3E%3C/svg%3E\") 20 2, pointer"
    },
    key: {
      name: "Key", blurb: "Brass key cursor",
      def: "url(\"data:image/svg+xml,%3Csvg xmlns='http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg' width='24' height='24' viewBox='0 0 24 24'%3E%3Ccircle cx='7' cy='7' r='4' fill='none' stroke='%23e8c36a' stroke-width='2.2'/%3E%3Cpath d='M10 10l10 10M16 16l2-2M19 19l2-2' stroke='%23e8c36a' stroke-width='2.2' fill='none'/%3E%3C/svg%3E\") 7 7, auto",
      ptr: "url(\"data:image/svg+xml,%3Csvg xmlns='http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg' width='24' height='24' viewBox='0 0 24 24'%3E%3Ccircle cx='7' cy='7' r='4' fill='none' stroke='%23e8c36a' stroke-width='2.2'/%3E%3Cpath d='M10 10l10 10M16 16l2-2M19 19l2-2' stroke='%23e8c36a' stroke-width='2.2' fill='none'/%3E%3C/svg%3E\") 7 7, pointer"
    },
    quill: {
      name: "Quill", blurb: "Feather quill cursor",
      def: "url(\"data:image/svg+xml,%3Csvg xmlns='http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg' width='24' height='24' viewBox='0 0 24 24'%3E%3Cpath d='M21 3c-8 0-13 5-15 13l3-3c1-4 4-7 8-8-3 3-5 6-6 10l2 1c1-4 4-7 8-8-2 1-4 3-5 5z' fill='%23e9e2cf' stroke='%233a2c12' stroke-width='1'/%3E%3C/svg%3E\") 21 3, auto",
      ptr: "url(\"data:image/svg+xml,%3Csvg xmlns='http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg' width='24' height='24' viewBox='0 0 24 24'%3E%3Cpath d='M21 3c-8 0-13 5-15 13l3-3c1-4 4-7 8-8-3 3-5 6-6 10l2 1c1-4 4-7 8-8-2 1-4 3-5 5z' fill='%23e9e2cf' stroke='%233a2c12' stroke-width='1'/%3E%3C/svg%3E\") 21 3, pointer"
    }
  };
  var cur = "arrow";
  try { var v = localStorage.getItem(STORE); if (v && STYLES[v]) cur = v; } catch (e) {}

  function css() {
    var s = STYLES[cur];
    return 'html[data-at-runecursor="' + cur + '"],html[data-at-runecursor="' + cur + '"] *{cursor:' + s.def + ' !important}' +
      'html[data-at-runecursor="' + cur + '"] a,html[data-at-runecursor="' + cur + '"] button,html[data-at-runecursor="' + cur + '"] [role="button"],html[data-at-runecursor="' + cur + '"] input[type="checkbox"]{cursor:' + s.ptr + ' !important}' +
      '.at-rc-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:6px;margin-top:6px}' +
      '.at-rc-card{display:flex;flex-direction:column;gap:2px;padding:6px 8px;border:1px solid var(--at-border-soft);border-radius:8px;background:var(--at-bg-2);color:inherit;cursor:pointer;text-align:left}' +
      '.at-rc-card:hover{border-color:var(--at-border)}' +
      '.at-rc-on{border-color:var(--kit-accent,#d9a84e);box-shadow:0 0 0 1px var(--kit-accent,#d9a84e)}' +
      '.at-rc-name{font-size:12px}.at-rc-blurb{font-size:10px;color:var(--at-muted,#9aa4b2)}';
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

  function save() { try { localStorage.setItem(STORE, cur); } catch (e) {} }

  function apply(id) {
    cur = (id && STYLES[id]) ? id : "arrow";
    ensureStyle();
    document.documentElement.setAttribute("data-at-runecursor", cur);
    save();
    var b = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="runecursor"]');
    if (b) render(b);
    return cur;
  }

  function off() {
    document.documentElement.removeAttribute("data-at-runecursor");
    var b = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="runecursor"]');
    if (b) render(b);
    return null;
  }

  ensureStyle();
  document.documentElement.setAttribute("data-at-runecursor", cur);

  function render(box) {
    var active = document.documentElement.getAttribute("data-at-runecursor");
    box.innerHTML =
      '<div class="at-rc">' +
        '<div class="at-row at-row-gap"><b>Rune Cursor</b>' +
          '<span class="at-chip" data-tone="' + (active ? "ok" : "muted") + '" data-at-rc-chip>' + (active ? STYLES[active].name : "off") + '</span>' +
          '<span style="flex:1 1 auto"></span>' +
          '<button type="button" class="at-btn at-btn-s" data-at-rc-off>Off</button>' +
        '</div>' +
        '<div class="at-rc-grid">' +
          ORDER.map(function (id) {
            var s = STYLES[id];
            return '<button type="button" class="at-rc-card' + (active === id ? " at-rc-on" : "") + '" data-at-rc="' + id + '">' +
              '<span class="at-rc-name">' + s.name + '</span><span class="at-rc-blurb">' + s.blurb + '</span></button>';
          }).join("") +
        '</div>' +
        '<div class="at-addon-desc">Custom SVG glyph cursors: arrow, sword, key, quill. Covers default and pointer cursors only.</div>' +
      '</div>';
    var btns = box.querySelectorAll("[data-at-rc]");
    for (var i = 0; i < btns.length; i++) {
      (function (b) {
        b.addEventListener("click", function () { var id = b.getAttribute("data-at-rc"); apply(id); AT.toast("Cursor: " + STYLES[id].name); });
      })(btns[i]);
    }
    var offb = box.querySelector("[data-at-rc-off]");
    if (offb) offb.addEventListener("click", function () { off(); AT.toast("Cursor: default"); });
  }

  var palette = ORDER.map(function (id) {
    return {
      id: "runecursor." + id,
      title: "Rune Cursor: " + STYLES[id].name,
      subtitle: STYLES[id].blurb,
      keywords: "rune cursor pointer " + id + " skin",
      icon: "RC",
      run: function () { apply(id); AT.toast("Cursor: " + STYLES[id].name); }
    };
  });
  palette.push({
    id: "runecursor.off",
    title: "Rune Cursor: Off",
    subtitle: "Restore the default cursor",
    keywords: "rune cursor off default clear skin",
    icon: "RC",
    run: function () { off(); AT.toast("Cursor: default"); }
  });

  AT.runecursor = { styles: ORDER.slice(), current: function () { return document.documentElement.getAttribute("data-at-runecursor") || ""; }, apply: apply, off: off };

  AT.addons.register({
    id: "runecursor",
    name: "Rune Cursor",
    version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () {
      palette.length = 0;
      document.documentElement.removeAttribute("data-at-runecursor");
      var el = document.getElementById(STYLE_ID);
      if (el) el.remove();
    }
  });
})();
