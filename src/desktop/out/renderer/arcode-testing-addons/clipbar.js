/*
 * arcode-testing-addons/clipbar.js
 * "Clipboard History" addon: ring buffer of copied text (captures copy
 * events and navigator.clipboard.writeText while loaded), with insert /
 * copy / delete from the Addon Loader surface and the Command Center.
 * State in localStorage["arcode:testing:clipbar"].
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var STORE = "arcode:testing:clipbar";
  var MAX = 25;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  }
  function oneLine(s, max) { return String(s || "").replace(/\s+/g, " ").slice(0, max); }
  function clock(t) {
    try { return new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }); } catch (e) { return ""; }
  }
  function load() {
    var raw = null;
    try { raw = JSON.parse(localStorage.getItem(STORE) || "[]"); } catch (e) { raw = []; }
    if (!Array.isArray(raw)) raw = [];
    return raw.filter(function (x) { return x && typeof x.text === "string" && x.text; }).slice(0, MAX).map(function (x) {
      return { t: Number(x.t) || Date.now(), text: x.text };
    });
  }
  var items = load();
  function save() { try { localStorage.setItem(STORE, JSON.stringify(items)); } catch (e) {} }

  function add(text) {
    var str = String(text == null ? "" : text);
    if (!str.trim() || str.length > 20000) return false;
    // Drop an older identical entry so the newest copy moves to the top.
    items = items.filter(function (x) { return x.text !== str; });
    items.unshift({ t: Date.now(), text: str });
    if (items.length > MAX) items.length = MAX;
    save();
    paint();
    return true;
  }
  function removeAt(t) {
    items = items.filter(function (x) { return x.t !== t; });
    save();
    paint();
  }
  function clear() {
    items = [];
    save();
    paint();
    AT.toast("Clipboard history cleared");
  }
  function insert(text) {
    if (AT.composer && typeof AT.composer.insert === "function") {
      var ok = AT.composer.insert(text);
      AT.toast(ok ? "Inserted into composer" : "Composer not found");
      return ok;
    }
    return false;
  }

  // ---- clipboard capture ------------------------------------------------
  var origWrite = null;
  var wrapped = false;

  try {
    var clip = navigator.clipboard;
    if (clip && typeof clip.writeText === "function") {
      origWrite = clip.writeText.bind(clip);
      try {
        clip.writeText = function (text) {
          try { add(String(text)); } catch (e) {}
          return origWrite(text);
        };
        wrapped = true;
      } catch (e2) { wrapped = false; }
    }
  } catch (e) {}

  function onCopy() {
    var text = "";
    try {
      var ae = document.activeElement;
      if (ae && (ae.tagName === "TEXTAREA" || ae.tagName === "INPUT") && typeof ae.value === "string" && ae.selectionStart !== ae.selectionEnd) {
        text = ae.value.slice(ae.selectionStart, ae.selectionEnd);
      } else if (window.getSelection) {
        text = String(window.getSelection());
      }
    } catch (e) {}
    if (text) add(text);
  }
  document.addEventListener("copy", onCopy);

  function copyOut(text) {
    try {
      if (origWrite) { origWrite(text).catch(function () {}); return; }
      if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).catch(function () {}); return; }
    } catch (e) {}
  }

  function paint() {
    var box = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="clipbar"]');
    if (!box) return;
    var cnt = box.querySelector("[data-at-cb-count]");
    if (cnt) cnt.textContent = items.length + (items.length === 1 ? " item" : " items");
    var list = box.querySelector("[data-at-cb-list]");
    if (!list) return;
    if (!items.length) { list.innerHTML = '<div class="at-empty">Nothing captured yet. Copy some text or use “Snip composer”.</div>'; return; }
    list.innerHTML = items.map(function (x) {
      return '<div class="at-cb-item" data-at-cb-item="' + x.t + '">' +
        '<div class="at-cb-main"><b>' + esc(oneLine(x.text, 120)) + '</b><span>' + esc(clock(x.t)) + ' · ' + x.text.length + ' chars</span></div>' +
        '<span class="at-cb-actions">' +
          '<button type="button" class="at-btn at-btn-s" data-at-cb-insert="' + x.t + '" title="Insert into composer">Insert</button>' +
          '<button type="button" class="at-btn at-btn-s" data-at-cb-copy="' + x.t + '" title="Copy to clipboard">Copy</button>' +
          '<button type="button" class="at-mini" data-at-cb-del="' + x.t + '" title="Delete entry" aria-label="Delete entry">×</button>' +
        '</span>' +
      '</div>';
    }).join("");
  }

  function render(box) {
    box.innerHTML =
      '<div class="at-cb">' +
        '<div class="at-row at-row-gap"><b>Clipboard History</b>' +
          '<span class="at-chip" data-tone="ok" data-at-cb-count></span>' +
          '<span style="flex:1 1 auto"></span>' +
          '<button type="button" class="at-btn at-btn-s" data-at-cb-snip>Snip composer</button>' +
          '<button type="button" class="at-btn at-btn-s" data-at-cb-clear>Clear</button>' +
        '</div>' +
        '<div class="at-cb-list" data-at-cb-list></div>' +
      '</div>';

    var list = box.querySelector("[data-at-cb-list]");
    if (list) list.addEventListener("click", function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var ins = t.closest("[data-at-cb-insert]");
      if (ins) {
        var id1 = Number(ins.getAttribute("data-at-cb-insert"));
        for (var i = 0; i < items.length; i++) if (items[i].t === id1) { insert(items[i].text); return; }
        return;
      }
      var cp = t.closest("[data-at-cb-copy]");
      if (cp) {
        var id2 = Number(cp.getAttribute("data-at-cb-copy"));
        for (var j = 0; j < items.length; j++) if (items[j].t === id2) { copyOut(items[j].text); AT.toast("Copied to clipboard"); return; }
        return;
      }
      var del = t.closest("[data-at-cb-del]");
      if (del) { removeAt(Number(del.getAttribute("data-at-cb-del"))); return; }
    });
    var snip = box.querySelector("[data-at-cb-snip]");
    if (snip) snip.addEventListener("click", function () {
      var txt = (AT.composer.text() || "").trim();
      if (!txt) { AT.toast("Composer is empty"); return; }
      add(txt);
      AT.toast("Composer text captured");
    });
    var clr = box.querySelector("[data-at-cb-clear]");
    if (clr) clr.addEventListener("click", clear);
    paint();
  }

  var palette = [
    {
      id: "clipbar.insert-latest",
      title: "Clipbar: Insert latest into composer",
      subtitle: "Append the newest clipboard entry to the composer",
      keywords: "clipboard history paste insert latest composer clipbar",
      icon: "CB",
      run: function () {
        if (!items.length) { AT.toast("Clipboard history is empty"); return; }
        insert(items[0].text);
      }
    },
    {
      id: "clipbar.snip",
      title: "Clipbar: Capture composer text",
      subtitle: "Store the current composer prompt in clipboard history",
      keywords: "clipboard history capture composer snip",
      icon: "CB",
      run: function () {
        var txt = (AT.composer.text() || "").trim();
        if (!txt) { AT.toast("Composer is empty"); return; }
        add(txt);
        AT.toast("Composer text captured");
      }
    },
    {
      id: "clipbar.clear",
      title: "Clipbar: Clear history",
      subtitle: "Forget every captured clipboard entry",
      keywords: "clipboard history clear wipe forget",
      icon: "CB",
      run: function () { clear(); }
    },
    {
      id: "clipbar.open",
      title: "Clipbar: Open clipboard history",
      subtitle: "Show captured clipboard entries",
      keywords: "clipboard history open clipbar",
      icon: "CB",
      run: function () { AT.openAddons(); }
    }
  ];

  try {
    AT.clipbar = {
      list: function () { return items.map(function (x) { return { t: x.t, text: x.text }; }); },
      add: add,
      clear: clear,
      removeAt: removeAt
    };
  } catch (e) {}

  AT.addons.register({
    id: "clipbar",
    name: "Clipboard History",
    version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () {
      palette.length = 0;
      document.removeEventListener("copy", onCopy);
      if (wrapped && origWrite) {
        try { navigator.clipboard.writeText = origWrite; } catch (e) {}
      }
    }
  });
})();
