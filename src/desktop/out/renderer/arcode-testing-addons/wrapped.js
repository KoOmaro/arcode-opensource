/*
 * arcode-testing-addons/wrapped.js
 * "Arcode Wrapped" addon: year-in-review card built from the local
 * arcode:testing:* state (usage ledger samples, queue, snippets, prompt
 * library, addon toggles, resolutions). Exports the card as Markdown.
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  function readJson(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw == null ? fallback : JSON.parse(raw);
    } catch (e) { return fallback; }
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  }
  function wrappedYear(d) {
    d = d || new Date();
    // During January the year that just ended is the one being wrapped.
    return d.getMonth() === 0 ? d.getFullYear() - 1 : d.getFullYear();
  }
  function asArray(v) {
    if (Array.isArray(v)) return v;
    if (v && Array.isArray(v.samples)) return v.samples;
    if (v && Array.isArray(v.items)) return v.items;
    return [];
  }
  function fmtNum(v) {
    return typeof v === "number" && isFinite(v) ? (Math.round(v * 10) / 10).toString() : "—";
  }

  function stats() {
    var usage = asArray(readJson("arcode:testing:usage", []));
    var queue = asArray(readJson("arcode:testing:queue", []));
    var snippets = asArray(readJson("arcode:testing:snippets", []));
    var prompts = asArray(readJson("arcode:testing:promptlib", []));
    var resolutions = asArray(readJson("arcode:testing:resolutions", null));
    if (resolutions.length && resolutions[0] && Array.isArray(resolutions[0].items)) resolutions = resolutions[0].items;
    var resolutionsDoc = readJson("arcode:testing:resolutions", null);
    if (resolutionsDoc && Array.isArray(resolutionsDoc.items)) resolutions = resolutionsDoc.items;
    var enabledMap = readJson("arcode:testing:addons", {});
    var addonManifest = [];
    try { addonManifest = (AT.state && AT.state().addons.manifest) || []; } catch (e) {}
    var addonsOn = 0;
    if (enabledMap && typeof enabledMap === "object") {
      Object.keys(enabledMap).forEach(function (k) { if (enabledMap[k] === true) addonsOn++; });
    }
    var lastHours = null;
    var last = usage.length ? usage[usage.length - 1] : null;
    if (last && typeof last.hours === "number") lastHours = last.hours;
    var checks = 0;
    resolutions.forEach(function (r) {
      if (r && r.days && typeof r.days === "object") checks += Object.keys(r.days).length;
    });
    return {
      year: wrappedYear(),
      samples: usage.length,
      lastHours: lastHours,
      queue: queue.length,
      queueDone: queue.filter(function (q) { return q && q.status === "done"; }).length,
      snippets: snippets.length,
      prompts: prompts.length,
      addonsOn: addonsOn,
      addonsListed: addonManifest.length,
      resolutions: resolutions.length,
      checkins: checks
    };
  }

  function markdown() {
    var s = stats();
    return [
      "# Arcode Wrapped " + s.year,
      "",
      "- Usage samples recorded: " + s.samples,
      "- Hours remaining on the last sample: " + (s.lastHours == null ? "n/a" : fmtNum(s.lastHours) + "h"),
      "- Prompts queued: " + s.queue + " (" + s.queueDone + " completed)",
      "- Snippets saved: " + s.snippets,
      "- Prompt templates: " + s.prompts,
      "- Addons enabled: " + s.addonsOn + " of " + s.addonsListed,
      "- Resolutions tracked: " + s.resolutions + " (" + s.checkins + " check-ins)",
      "",
      "_Generated " + new Date().toISOString() + " from local Arcode state._"
    ].join("\n") + "\n";
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return false; });
    }
    return Promise.resolve(false);
  }

  function download() {
    try {
      var s = stats();
      var blob = new Blob([markdown()], { type: "text/markdown;charset=utf-8" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = "arcode-wrapped-" + s.year + ".md";
      document.body.appendChild(a);
      a.click();
      setTimeout(function () {
        try { a.parentNode.removeChild(a); } catch (e) {}
        try { URL.revokeObjectURL(url); } catch (e) {}
      }, 250);
      AT.toast("Wrapped Markdown downloaded");
      return true;
    } catch (e) {
      AT.toast("Download failed: " + (e && e.message ? e.message : e));
      return false;
    }
  }

  function render(box) {
    var s = stats();
    var rows = [
      ["samples", "Usage samples recorded", String(s.samples)],
      ["hours", "Hours left (last sample)", s.lastHours == null ? "—" : fmtNum(s.lastHours) + "h"],
      ["queue", "Prompts queued", s.queue + " (" + s.queueDone + " done)"],
      ["snippets", "Snippets saved", String(s.snippets)],
      ["prompts", "Prompt templates", String(s.prompts)],
      ["addons", "Addons enabled", s.addonsOn + " / " + s.addonsListed],
      ["resolutions", "Resolutions tracked", s.resolutions + " · " + s.checkins + " check-ins"]
    ];
    box.innerHTML =
      '<div class="at-wr">' +
        '<div class="at-row at-row-gap"><b>Arcode Wrapped ' + s.year + '</b>' +
          '<span class="at-chip" data-tone="ok">year in review</span>' +
          '<span style="flex:1 1 auto"></span>' +
          '<button type="button" class="at-btn at-btn-s" data-at-wr-refresh>Refresh</button>' +
        '</div>' +
        '<div class="at-wr-grid">' +
          rows.map(function (r) {
            return '<div class="at-wr-stat" data-at-wr-stat="' + r[0] + '"><b data-at-wr-value="' + r[0] + '">' + esc(r[2]) + '</b><span>' + esc(r[1]) + '</span></div>';
          }).join("") +
        '</div>' +
        '<div class="at-row at-row-gap">' +
          '<button type="button" class="at-btn at-btn-s at-btn-primary" data-at-wr-copy>Copy Markdown</button>' +
          '<button type="button" class="at-btn at-btn-s" data-at-wr-download>Download .md</button>' +
          '<span class="at-addon-desc" data-at-wr-status>Built from local arcode:testing:* keys only.</span>' +
        '</div>' +
        '<pre class="at-wr-md" data-at-wr-md>' + esc(markdown()) + '</pre>' +
      '</div>';

    function refresh() {
      var ns = stats();
      var vals = {
        samples: String(ns.samples),
        hours: ns.lastHours == null ? "—" : fmtNum(ns.lastHours) + "h",
        queue: ns.queue + " (" + ns.queueDone + " done)",
        snippets: String(ns.snippets),
        prompts: String(ns.prompts),
        addons: ns.addonsOn + " / " + ns.addonsListed,
        resolutions: ns.resolutions + " · " + ns.checkins + " check-ins"
      };
      Object.keys(vals).forEach(function (k) {
        var el = box.querySelector('[data-at-wr-value="' + k + '"]');
        if (el) el.textContent = vals[k];
      });
      var md = box.querySelector("[data-at-wr-md]");
      if (md) md.textContent = markdown();
      var st = box.querySelector("[data-at-wr-status]");
      if (st) st.textContent = "Refreshed " + new Date().toLocaleTimeString();
    }

    var rb = box.querySelector("[data-at-wr-refresh]");
    if (rb) rb.addEventListener("click", function () { refresh(); AT.toast("Wrapped refreshed"); });
    var cb = box.querySelector("[data-at-wr-copy]");
    if (cb) cb.addEventListener("click", function () {
      copyText(markdown()).then(function (ok) { AT.toast(ok ? "Wrapped Markdown copied" : "Clipboard unavailable"); });
    });
    var db = box.querySelector("[data-at-wr-download]");
    if (db) db.addEventListener("click", download);
  }

  var palette = [
    {
      id: "wrapped.copy",
      title: "Wrapped: Copy year-in-review Markdown",
      subtitle: "Copy the Arcode Wrapped card as Markdown",
      keywords: "wrapped year review stats markdown copy summary 2026",
      icon: "WR",
      run: function () {
        copyText(markdown()).then(function (ok) { AT.toast(ok ? "Wrapped Markdown copied" : "Clipboard unavailable"); });
      }
    },
    {
      id: "wrapped.download",
      title: "Wrapped: Download Markdown",
      subtitle: "Save arcode-wrapped-<year>.md",
      keywords: "wrapped year review stats markdown download export",
      icon: "WR",
      run: function () { download(); }
    },
    {
      id: "wrapped.open",
      title: "Wrapped: Open year in review",
      subtitle: "Show the Arcode Wrapped card in the Addon Loader",
      keywords: "wrapped year review card open",
      icon: "WR",
      run: function () { AT.openAddons(); AT.toast("Arcode Wrapped in the Addon Loader"); }
    }
  ];

  try {
    AT.wrapped = { stats: stats, markdown: markdown, download: download };
  } catch (e) {}

  AT.addons.register({
    id: "wrapped",
    name: "Arcode Wrapped",
    version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () { palette.length = 0; }
  });
})();
