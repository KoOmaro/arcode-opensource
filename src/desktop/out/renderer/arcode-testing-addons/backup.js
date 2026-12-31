/*
 * arcode-testing-addons/backup.js
 * "State Backup" addon: dumps every arcode:testing:* localStorage key to a
 * JSON file and imports it back (with a confirm) so queue, snippets, prompt
 * library, ledger and addon toggles survive a reinstall.
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var PREFIX = "arcode:testing:";
  var META_KEY = "arcode:testing:backup:meta";

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  }
  function bytes(n) {
    if (n < 1024) return n + " B";
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + " KB";
    return (n / 1024 / 1024).toFixed(2) + " MB";
  }
  function collect() {
    var keys = {};
    var names = [];
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (!k || k.indexOf(PREFIX) !== 0 || k === META_KEY) continue;
        names.push(k);
      }
      names.sort();
      for (var j = 0; j < names.length; j++) keys[names[j]] = localStorage.getItem(names[j]);
    } catch (e) {}
    return keys;
  }
  function snapshot() {
    return {
      app: "arcode",
      kind: "state-backup",
      version: 1,
      exportedAt: new Date().toISOString(),
      keys: collect()
    };
  }
  function exportText() { return JSON.stringify(snapshot(), null, 2); }

  function setMeta(patch) {
    var meta = {};
    try { meta = JSON.parse(localStorage.getItem(META_KEY) || "{}") || {}; } catch (e) {}
    Object.keys(patch || {}).forEach(function (k) { meta[k] = patch[k]; });
    try { localStorage.setItem(META_KEY, JSON.stringify(meta)); } catch (e) {}
  }
  function getMeta() {
    try { return JSON.parse(localStorage.getItem(META_KEY) || "{}") || {}; } catch (e) { return {}; }
  }
  function baseName() {
    var d = new Date();
    function p(n) { return (n < 10 ? "0" : "") + n; }
    return "arcode-state-backup-" + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + "-" + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
  }

  function download() {
    var text = exportText();
    var blob = new Blob([text], { type: "application/json;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = baseName() + ".json";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      try { a.parentNode.removeChild(a); } catch (e) {}
      try { URL.revokeObjectURL(url); } catch (e) {}
    }, 250);
    var n = Object.keys(snapshot().keys).length;
    setMeta({ lastExportAt: Date.now(), lastExportKeys: n });
    AT.toast("Backup exported (" + n + " keys)");
    paintStatus("Exported " + n + " keys to " + a.download);
    return true;
  }

  function copy() {
    var text = exportText();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () {
        setMeta({ lastExportAt: Date.now() });
        AT.toast("Backup JSON copied");
        paintStatus("Copied backup JSON to clipboard");
        return true;
      }, function () { AT.toast("Clipboard unavailable"); return false; });
    }
    AT.toast("Clipboard unavailable");
    return Promise.resolve(false);
  }

  // opts.confirm === false skips window.confirm (used by scripts / tests).
  function importText(text, opts) {
    opts = opts || {};
    var doc = null;
    try { doc = JSON.parse(String(text || "")); } catch (e) {
      AT.toast("Backup parse failed");
      return { ok: false, reason: "parse" };
    }
    if (!doc || typeof doc !== "object" || !doc.keys || typeof doc.keys !== "object") {
      AT.toast("Not an Arcode state backup");
      return { ok: false, reason: "shape" };
    }
    var names = Object.keys(doc.keys).filter(function (k) { return k.indexOf(PREFIX) === 0 && typeof doc.keys[k] === "string"; });
    if (!names.length) {
      AT.toast("Backup has no arcode:testing:* keys");
      return { ok: false, reason: "empty" };
    }
    if (opts.confirm !== false) {
      var ok = false;
      try { ok = window.confirm("Import " + names.length + " keys and overwrite the current testing state?"); } catch (e) { ok = false; }
      if (!ok) { AT.toast("Import cancelled"); return { ok: false, reason: "cancelled" }; }
    }
    var written = 0;
    for (var i = 0; i < names.length; i++) {
      try { localStorage.setItem(names[i], doc.keys[names[i]]); written++; } catch (e) {}
    }
    setMeta({ lastImportAt: Date.now(), lastImportKeys: written });
    AT.toast("Imported " + written + " keys — restart to refresh the queue");
    paintStatus("Imported " + written + " keys (restart the app to reload in-memory state)");
    paintKeyCounts();
    return { ok: true, imported: written };
  }

  function importFromFile(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () { importText(String(reader.result || "")); };
    reader.onerror = function () { AT.toast("Could not read that file"); };
    reader.readAsText(file);
  }

  function surfaceBox() { return document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="backup"]'); }
  function paintStatus(msg) {
    var b = surfaceBox();
    var el = b && b.querySelector("[data-at-bk-status]");
    if (el) el.textContent = msg;
  }
  function paintKeyCounts() {
    var b = surfaceBox();
    if (!b) return;
    var keys = collect();
    var names = Object.keys(keys).sort();
    var total = 0;
    names.forEach(function (k) { total += (keys[k] || "").length; });
    var cnt = b.querySelector("[data-at-bk-count]");
    if (cnt) cnt.textContent = names.length + " keys · " + bytes(total);
    var list = b.querySelector("[data-at-bk-list]");
    if (list) {
      list.innerHTML = names.length ? names.map(function (k) {
        return '<div class="at-bk-item" data-at-bk-item="' + esc(k) + '"><span>' + esc(k) + '</span><span>' + bytes((keys[k] || "").length) + '</span></div>';
      }).join("") : '<div class="at-empty">No arcode:testing:* keys stored yet.</div>';
    }
  }

  function render(box) {
    box.innerHTML =
      '<div class="at-bk">' +
        '<div class="at-row at-row-gap"><b>State Backup</b>' +
          '<span class="at-chip" data-tone="ok" data-at-bk-count>0 keys</span>' +
          '<span style="flex:1 1 auto"></span>' +
          '<button type="button" class="at-btn at-btn-s" data-at-bk-copy>Copy JSON</button>' +
          '<button type="button" class="at-btn at-btn-s at-btn-primary" data-at-bk-export>Export .json</button>' +
          '<button type="button" class="at-btn at-btn-s" data-at-bk-import>Import…</button>' +
          '<input type="file" accept=".json,application/json" data-at-bk-file style="display:none" />' +
        '</div>' +
        '<div class="at-addon-desc" data-at-bk-status>Everything under arcode:testing:* — queue, snippets, prompt library, ledger, resolutions, addon toggles.</div>' +
        '<div class="at-bk-list" data-at-bk-list></div>' +
      '</div>';

    var file = box.querySelector("[data-at-bk-file]");
    function bindFile() {
      if (file) file.onchange = function () {
        if (file.files && file.files[0]) importFromFile(file.files[0]);
        file.value = "";
      };
    }
    bindFile();
    var ex = box.querySelector("[data-at-bk-export]");
    if (ex) ex.addEventListener("click", download);
    var cp = box.querySelector("[data-at-bk-copy]");
    if (cp) cp.addEventListener("click", copy);
    var im = box.querySelector("[data-at-bk-import]");
    if (im) im.addEventListener("click", function () { if (file) file.click(); });
    paintKeyCounts();
  }

  var palette = [
    {
      id: "backup.export",
      title: "Backup: Export state (.json)",
      subtitle: "Download every arcode:testing:* key as one JSON file",
      keywords: "backup export state json keys save restore",
      icon: "BK",
      run: function () { download(); }
    },
    {
      id: "backup.copy",
      title: "Backup: Copy state JSON",
      subtitle: "Put the full state backup on the clipboard",
      keywords: "backup copy state json clipboard",
      icon: "BK",
      run: function () { copy(); }
    },
    {
      id: "backup.import",
      title: "Backup: Import state",
      subtitle: "Open the Addon Loader and pick a backup file",
      keywords: "backup import restore state json file",
      icon: "BK",
      run: function () {
        AT.openAddons();
        setTimeout(function () {
          var f = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="backup"] [data-at-bk-file]');
          if (f) f.click();
        }, 180);
      }
    }
  ];

  try {
    AT.backup = {
      snapshot: snapshot,
      exportText: exportText,
      importText: importText,
      getMeta: getMeta,
      keys: collect
    };
  } catch (e) {}

  AT.addons.register({
    id: "backup",
    name: "State Backup",
    version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () { palette.length = 0; }
  });
})();
