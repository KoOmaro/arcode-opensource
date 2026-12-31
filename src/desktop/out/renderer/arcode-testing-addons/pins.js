/*
 * arcode-testing-addons/pins.js
 * "Pinned Turns" addon: pin a visible chat turn, jump back to it from the
 * Addon Loader surface or Command Center (scrolls into view + flashes it).
 * State in localStorage["arcode:testing:pins"].
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var STORE = "arcode:testing:pins";
  var STYLE_ID = "at-style-pins";
  var TURN_SEL = '[data-component="user-message"], [data-component="session-turn"]';

  function uid() { return "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  }
  function oneLine(s, max) { return String(s || "").replace(/\s+/g, " ").trim().slice(0, max); }
  function load() {
    var raw = null;
    try { raw = JSON.parse(localStorage.getItem(STORE) || "[]"); } catch (e) { raw = []; }
    if (!Array.isArray(raw)) raw = [];
    return raw.filter(function (p) { return p && typeof p.snippet === "string"; }).map(function (p) {
      return {
        id: typeof p.id === "string" && p.id ? p.id : uid(),
        idx: Number(p.idx) || 0,
        label: typeof p.label === "string" ? p.label : "Turn",
        snippet: p.snippet,
        createdAt: Number(p.createdAt) || Date.now()
      };
    });
  }
  var pins = load();
  function save() { try { localStorage.setItem(STORE, JSON.stringify(pins)); } catch (e) {} }
  save();

  function ensureStyle() {
    if (document.getElementById(STYLE_ID)) return;
    var st = document.createElement("style");
    st.id = STYLE_ID;
    st.textContent =
      ".at-pin-hit{outline:2px solid #ffd76a !important;outline-offset:3px;border-radius:10px;" +
      "box-shadow:0 0 0 6px rgba(255,215,106,.22) !important;transition:box-shadow .3s ease,outline-color .3s ease}" +
      ".at-pin-fade{outline-color:transparent !important;box-shadow:0 0 0 14px rgba(255,215,106,0) !important}";
    (document.head || document.documentElement).appendChild(st);
  }
  ensureStyle();

  function turns() { return Array.prototype.slice.call(document.querySelectorAll(TURN_SEL)); }
  function labelFor(el, index) {
    var role = el.getAttribute("data-component") === "user-message" ? "You" : "Agent";
    var txt = oneLine(el.textContent, 44);
    return role + " · turn " + (index + 1) + (txt ? " · " + txt : "");
  }
  function pinLast() {
    var list = turns();
    if (!list.length) { AT.toast("No chat turns on screen to pin"); return null; }
    var el = list[list.length - 1];
    var idx = list.length - 1;
    var pin = {
      id: uid(), idx: idx, label: labelFor(el, idx),
      snippet: oneLine(el.textContent, 160), createdAt: Date.now()
    };
    pins.unshift(pin);
    if (pins.length > 30) pins.length = 30;
    save();
    rebuildPalette();
    paint();
    AT.toast("Pinned: " + pin.label.slice(0, 48));
    return pin;
  }
  function jump(id) {
    var pin = null;
    for (var i = 0; i < pins.length; i++) if (pins[i].id === id) { pin = pins[i]; break; }
    if (!pin) return false;
    var list = turns();
    var el = null;
    var needle = pin.snippet.slice(0, 48);
    if (pin.idx >= 0 && pin.idx < list.length && (!needle || oneLine(list[pin.idx].textContent, 160).indexOf(needle) === 0)) el = list[pin.idx];
    if (!el && needle) {
      for (var j = 0; j < list.length; j++) {
        if (oneLine(list[j].textContent, 160).indexOf(needle) >= 0) { el = list[j]; break; }
      }
    }
    if (!el) { AT.toast("That turn is no longer on screen"); return false; }
    try { el.scrollIntoView({ behavior: "smooth", block: "center" }); } catch (e) { try { el.scrollIntoView(); } catch (e2) {} }
    el.classList.add("at-pin-hit");
    setTimeout(function () { el.classList.add("at-pin-fade"); }, 1300);
    setTimeout(function () { el.classList.remove("at-pin-hit"); el.classList.remove("at-pin-fade"); }, 2200);
    return true;
  }
  function removePin(id) {
    var before = pins.length;
    pins = pins.filter(function (p) { return p.id !== id; });
    if (pins.length === before) return false;
    save();
    rebuildPalette();
    paint();
    return true;
  }

  function paint() {
    var box = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="pins"]');
    if (!box) return;
    var cnt = box.querySelector("[data-at-pin-count]");
    if (cnt) cnt.textContent = pins.length + (pins.length === 1 ? " pin" : " pins");
    var list = box.querySelector("[data-at-pin-list]");
    if (!list) return;
    if (!pins.length) { list.innerHTML = '<div class="at-empty">No pins yet. Pin the last visible chat turn above.</div>'; return; }
    list.innerHTML = pins.map(function (p) {
      return '<div class="at-pin-item" data-at-pin-item="' + esc(p.id) + '">' +
        '<div class="at-pin-main"><b>' + esc(p.label) + '</b><span>' + esc(oneLine(p.snippet, 90)) + '</span></div>' +
        '<span class="at-pin-actions">' +
          '<button type="button" class="at-btn at-btn-s" data-at-pin-jump="' + esc(p.id) + '">Jump</button>' +
          '<button type="button" class="at-mini" data-at-pin-del="' + esc(p.id) + '" title="Unpin" aria-label="Unpin">×</button>' +
        '</span>' +
      '</div>';
    }).join("");
  }

  function render(box) {
    box.innerHTML =
      '<div class="at-pin">' +
        '<div class="at-row at-row-gap"><b>Pinned Turns</b>' +
          '<span class="at-chip" data-tone="ok" data-at-pin-count></span>' +
          '<span style="flex:1 1 auto"></span>' +
          '<button type="button" class="at-btn at-btn-s at-btn-primary" data-at-pin-last>Pin last turn</button>' +
        '</div>' +
        '<div class="at-pin-list" data-at-pin-list></div>' +
      '</div>';

    var lastBtn = box.querySelector("[data-at-pin-last]");
    if (lastBtn) lastBtn.addEventListener("click", function () { pinLast(); });
    var list = box.querySelector("[data-at-pin-list]");
    if (list) list.addEventListener("click", function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var j = t.closest("[data-at-pin-jump]");
      if (j) { jump(j.getAttribute("data-at-pin-jump")); return; }
      var d = t.closest("[data-at-pin-del]");
      if (d) { if (removePin(d.getAttribute("data-at-pin-del"))) { AT.toast("Pin removed"); paint(); } }
    });
    paint();
  }

  var palette = [];
  function rebuildPalette() {
    palette.length = 0;
    palette.push({
      id: "pins.pin-last",
      title: "Pins: Pin last visible turn",
      subtitle: "Bookmark the newest chat turn on screen",
      keywords: "pins chat turn bookmark remember jump scroll",
      icon: "PN",
      run: function () { pinLast(); }
    });
    palette.push({
      id: "pins.open",
      title: "Pins: Open pinned turns",
      subtitle: "Show pinned chat turns",
      keywords: "pins open pinned turns list",
      icon: "PN",
      run: function () { AT.openAddons(); }
    });
    for (var i = 0; i < pins.length && i < 12; i++) {
      (function (p) {
        palette.push({
          id: "pins.jump." + p.id,
          title: "Pin: Jump to " + p.label.slice(0, 36),
          subtitle: "Scroll to this pinned turn",
          keywords: "pin jump scroll turn " + p.label,
          icon: "PN",
          run: function () { jump(p.id); }
        });
      })(pins[i]);
    }
  }
  rebuildPalette();

  try {
    AT.pins = {
      list: function () { return pins.map(function (p) { return { id: p.id, idx: p.idx, label: p.label, snippet: p.snippet }; }); },
      pinLast: pinLast,
      jump: jump,
      remove: removePin,
      turns: function () { return turns().length; }
    };
  } catch (e) {}

  AT.addons.register({
    id: "pins",
    name: "Pinned Turns",
    version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () {
      palette.length = 0;
      var st = document.getElementById(STYLE_ID);
      if (st) st.remove();
    }
  });
})();
