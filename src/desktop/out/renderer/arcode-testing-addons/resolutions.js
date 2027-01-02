/*
 * arcode-testing-addons/resolutions.js
 * "Resolution Tracker" addon: three editable New Year resolutions with
 * daily check-ins, per-resolution streak counters and a "Day N of <year>"
 * header. State lives in localStorage["arcode:testing:resolutions"].
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var STORE = "arcode:testing:resolutions";
  var DEFAULTS = [
    "Ship something real every week",
    "Read the source before the docs",
    "Close the laptop before midnight"
  ];

  function uid() { return "r" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function dayKey(d) {
    d = d || new Date();
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }
  function shiftDay(key, delta) {
    var p = String(key).split("-").map(Number);
    var d = new Date(p[0], p[1] - 1, p[2]);
    d.setDate(d.getDate() + delta);
    return dayKey(d);
  }
  function targetYear(d) {
    d = d || new Date();
    return d.getMonth() === 11 ? d.getFullYear() + 1 : d.getFullYear();
  }
  function dayInfo(d) {
    d = d || new Date();
    var year = targetYear(d);
    var start = new Date(year, 0, 1);
    var today = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    var n = Math.round((today.getTime() - start.getTime()) / 86400000) + 1;
    if (n >= 1) return { year: year, started: true, day: n };
    return { year: year, started: false, inDays: 1 - n, day: n };
  }

  function defaultDoc() {
    return {
      year: targetYear(),
      items: DEFAULTS.map(function (text) { return { id: uid(), text: text, days: {} }; })
    };
  }
  function load() {
    var doc = null;
    try { doc = JSON.parse(localStorage.getItem(STORE) || "null"); } catch (e) { doc = null; }
    if (!doc || typeof doc !== "object" || !Array.isArray(doc.items)) doc = defaultDoc();
    var items = doc.items.filter(function (it) { return it && typeof it.text === "string"; }).map(function (it) {
      return {
        id: typeof it.id === "string" && it.id ? it.id : uid(),
        text: it.text,
        days: it.days && typeof it.days === "object" ? it.days : {}
      };
    });
    return { year: targetYear(), items: items };
  }
  var doc = load();
  function save() {
    doc.year = targetYear();
    try { localStorage.setItem(STORE, JSON.stringify(doc)); } catch (e) {}
  }
  save();

  function streak(days) {
    var today = dayKey();
    var cur = today;
    if (!days[today]) {
      var yesterday = shiftDay(today, -1);
      if (!days[yesterday]) return 0;
      cur = yesterday;
    }
    var n = 0;
    while (days[cur]) {
      n++;
      cur = shiftDay(cur, -1);
      if (n > 4000) break;
    }
    return n;
  }
  function findItem(id) {
    for (var i = 0; i < doc.items.length; i++) if (doc.items[i].id === id) return doc.items[i];
    return null;
  }
  function toggle(id, on) {
    var it = findItem(id);
    if (!it) return false;
    var key = dayKey();
    if (on) it.days[key] = true; else delete it.days[key];
    save();
    return true;
  }
  function checkAll() {
    var key = dayKey();
    doc.items.forEach(function (it) { it.days[key] = true; });
    save();
  }
  function clearToday() {
    var key = dayKey();
    doc.items.forEach(function (it) { delete it.days[key]; });
    save();
  }
  function add(text) {
    var t = String(text || "").trim();
    if (!t) return null;
    var it = { id: uid(), text: t.slice(0, 120), days: {} };
    doc.items.push(it);
    save();
    return it;
  }
  function remove(id) {
    doc.items = doc.items.filter(function (it) { return it.id !== id; });
    save();
  }

  function headerText() {
    var info = dayInfo();
    if (info.started) return "Day " + info.day + " of " + info.year;
    return info.year + " starts in " + info.inDays + (info.inDays === 1 ? " day" : " days");
  }

  function paint() {
    var box = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="resolutions"]');
    if (!box) return;
    var dayEl = box.querySelector("[data-at-rs-day]");
    if (dayEl) dayEl.textContent = headerText();
    var list = box.querySelector("[data-at-rs-list]");
    if (!list) return;
    var key = dayKey();
    if (!doc.items.length) {
      list.innerHTML = '<div class="at-empty">No resolutions yet. Add one below.</div>';
      return;
    }
    list.innerHTML = doc.items.map(function (it) {
      var st = streak(it.days);
      return '<div class="at-rs-item" data-at-rs-item="' + esc(it.id) + '">' +
        '<input type="checkbox" aria-label="Done today" data-at-rs-check="' + esc(it.id) + '"' + (it.days[key] ? " checked" : "") + ' title="Done today" />' +
        '<input type="text" class="at-rs-text" data-at-rs-text="' + esc(it.id) + '" value="' + esc(it.text) + '" maxlength="120" />' +
        '<span class="at-chip" data-tone="' + (st > 0 ? "ok" : "muted") + '" data-at-rs-streak="' + esc(it.id) + '">' + st + 'd streak</span>' +
        '<button type="button" class="at-mini" data-at-rs-del="' + esc(it.id) + '" title="Delete resolution" aria-label="Delete resolution">×</button>' +
      '</div>';
    }).join("");
  }

  function render(box) {
    box.innerHTML =
      '<div class="at-rs">' +
        '<div class="at-row at-row-gap"><b>Resolution Tracker</b>' +
          '<span class="at-chip" data-tone="ok" data-at-rs-day>' + esc(headerText()) + '</span>' +
          '<span style="flex:1 1 auto"></span>' +
          '<button type="button" class="at-btn at-btn-s" data-at-rs-all>Check in all</button>' +
        '</div>' +
        '<div class="at-rs-list" data-at-rs-list></div>' +
        '<div class="at-row at-row-gap">' +
          '<input type="text" class="at-snip-input" data-at-rs-new placeholder="New resolution" maxlength="120" />' +
          '<button type="button" class="at-btn at-btn-s at-btn-primary" data-at-rs-add>Add</button>' +
        '</div>' +
      '</div>';

    var list = box.querySelector("[data-at-rs-list]");
    function bindList() {
      if (!list) return;
      list.onchange = function (e) {
        var cb = e.target && e.target.closest ? e.target.closest("[data-at-rs-check]") : null;
        if (cb) {
          toggle(cb.getAttribute("data-at-rs-check"), !!cb.checked);
          paint();
          return;
        }
        var tx = e.target && e.target.closest ? e.target.closest("[data-at-rs-text]") : null;
        if (tx) {
          var it = findItem(tx.getAttribute("data-at-rs-text"));
          if (it) { it.text = (tx.value || "").trim().slice(0, 120) || it.text; save(); }
        }
      };
      list.onclick = function (e) {
        var del = e.target && e.target.closest ? e.target.closest("[data-at-rs-del]") : null;
        if (!del) return;
        remove(del.getAttribute("data-at-rs-del"));
        paint();
        AT.toast("Resolution removed");
      };
    }
    bindList();

    var allBtn = box.querySelector("[data-at-rs-all]");
    if (allBtn) allBtn.addEventListener("click", function () {
      checkAll();
      paint();
      AT.toast("Checked in for " + dayKey());
    });
    var addBtn = box.querySelector("[data-at-rs-add]");
    var newInput = box.querySelector("[data-at-rs-new]");
    function addFromInput() {
      if (!newInput || !newInput.value.trim()) { AT.toast("Type a resolution first"); return; }
      add(newInput.value);
      newInput.value = "";
      save();
      paint();
      AT.toast("Resolution added");
    }
    if (addBtn) addBtn.addEventListener("click", addFromInput);
    if (newInput) newInput.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); addFromInput(); }
    });
    paint();
  }

  var palette = [
    {
      id: "resolutions.open",
      title: "Resolutions: Open tracker",
      subtitle: "Show the Resolution Tracker surface",
      keywords: "resolutions new year goals tracker streak",
      icon: "RS",
      run: function () { AT.openAddons(); AT.toast(headerText()); }
    },
    {
      id: "resolutions.checkall",
      title: "Resolutions: Check in all today",
      subtitle: "Mark every resolution done for today",
      keywords: "resolutions check in today done goals streak",
      icon: "RS",
      run: function () { checkAll(); paint(); AT.toast("All resolutions checked for today"); }
    },
    {
      id: "resolutions.clear",
      title: "Resolutions: Clear today's check-ins",
      subtitle: "Undo today's check-ins",
      keywords: "resolutions clear today undo check-in",
      icon: "RS",
      run: function () { clearToday(); paint(); AT.toast("Today's check-ins cleared"); }
    }
  ];

  try {
    AT.resolutions = {
      state: function () { return JSON.parse(JSON.stringify(doc)); },
      todayKey: dayKey,
      streak: streak,
      toggle: toggle,
      checkAll: checkAll,
      clearToday: clearToday,
      add: add
    };
  } catch (e) {}

  AT.addons.register({
    id: "resolutions",
    name: "Resolution Tracker",
    version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () { palette.length = 0; }
  });
})();
