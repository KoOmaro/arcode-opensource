/*
 * arcode-testing-addons/zenchat.js
 * "Zen Chat" addon: while the composer is focused, the sidebar and toolbars
 * fade out; blur brings them back. Pure CSS on <html data-at-zenchat="on">
 * plus a class on <body> toggled by focus events.
 * State in localStorage["arcode:testing:zenchat"].
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var STORE = "arcode:testing:zenchat";
  var STYLE_ID = "at-style-zenchat";
  var on = true;
  try { if (localStorage.getItem(STORE) === "off") on = false; } catch (e) {}

  function css() {
    var q = 'html[data-at-zenchat="on"] ';
    return q + 'body.at-zen-focus aside,' + q + 'body.at-zen-focus nav,' + q + 'body.at-zen-focus header,' +
        q + 'body.at-zen-focus #at-bar{' +
        'opacity:.08;transition:opacity .25s ease;pointer-events:none;' +
      '}' +
      q + 'aside,' + q + 'nav,' + q + 'header,' + q + '#at-bar{transition:opacity .25s ease}' +
      q + 'body.at-zen-focus [data-component="composer"]{box-shadow:0 0 0 1px rgba(95,212,255,.35),0 10px 40px rgba(0,0,0,.35)}' +
      '@media (prefers-reduced-motion: reduce){' + q + 'aside,' + q + 'nav,' + q + 'header,' + q + '#at-bar{transition:none}}';
  }
  function ensureStyle() {
    var el = document.getElementById(STYLE_ID);
    if (!el) { el = document.createElement("style"); el.id = STYLE_ID; (document.head || document.documentElement).appendChild(el); }
    el.textContent = css();
  }
  function save() { try { localStorage.setItem(STORE, on ? "on" : "off"); } catch (e) {} }
  function focused() {
    var a = document.activeElement;
    return !!(a && a.closest && a.closest('[data-component="composer"]'));
  }
  function apply() {
    if (!document.body) return;
    document.body.classList.toggle("at-zen-focus", !!(on && focused()));
  }
  function onFocusIn() { apply(); }
  function onFocusOut() { setTimeout(apply, 0); }
  function set(v) {
    on = !!v; save();
    if (on) document.documentElement.setAttribute("data-at-zenchat", "on"); else document.documentElement.removeAttribute("data-at-zenchat");
    apply(); repaint();
    return on;
  }
  function repaint() { var b = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="zenchat"]'); if (b) render(b); }

  ensureStyle();
  document.addEventListener("focusin", onFocusIn, true);
  document.addEventListener("focusout", onFocusOut, true);
  if (on) document.documentElement.setAttribute("data-at-zenchat", "on");

  function render(box) {
    box.innerHTML =
      '<div class="at-zen">' +
        '<div class="at-row at-row-gap"><b>Zen Chat</b>' +
          '<span class="at-chip" data-tone="' + (on ? "ok" : "muted") + '" data-at-zen-chip>' + (on ? "on" : "off") + '</span>' +
          '<span style="flex:1 1 auto"></span>' +
          '<label class="at-switch" title="Fade chrome while typing"><input type="checkbox" aria-label="Fade chrome while typing" data-at-zen-on' + (on ? " checked" : "") + ' /><span class="at-switch-track" aria-hidden="true"></span></label>' +
        '</div>' +
        '<div class="at-addon-desc">While the composer is focused, sidebar, toolbars and header fade to 8%. Blur restores them.</div>' +
      '</div>';
    var cb = box.querySelector("[data-at-zen-on]");
    if (cb) cb.addEventListener("change", function () { set(!!cb.checked); AT.toast("Zen Chat " + (on ? "on" : "off")); });
  }

  var palette = [
    { id: "zenchat.toggle", title: "Zen Chat: Toggle focus fade", subtitle: "Fade chrome while typing in the composer", keywords: "zen focus distraction free hide sidebar chrome", icon: "ZN", run: function () { set(!on); AT.toast("Zen Chat " + (on ? "on" : "off")); } }
  ];

  AT.zenchat = { set: set, enabled: function () { return on; }, isFocused: function () { return document.body && document.body.classList.contains("at-zen-focus"); }, toggle: function () { return set(!on); } };

  AT.addons.register({
    id: "zenchat", name: "Zen Chat", version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () {
      palette.length = 0;
      document.removeEventListener("focusin", onFocusIn, true);
      document.removeEventListener("focusout", onFocusOut, true);
      document.documentElement.removeAttribute("data-at-zenchat");
      if (document.body) document.body.classList.remove("at-zen-focus");
      var el = document.getElementById(STYLE_ID); if (el) el.remove();
    }
  });
})();
