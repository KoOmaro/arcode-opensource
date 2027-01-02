/*
 * arcode-testing-features.js
 * Experimental Arcode testing addon: Command Center, Fuel Gauge HUD,
 * Prompt Queue and Addon Loader. Standalone file; loaded from index.html
 * by the lines marked "ARCODE TESTING ADDON". Nothing in the app bundle
 * is modified by this file.
 */
(function () {
  "use strict";
  if (window.__ARCODE_TESTING_FEATURES__) return;
  window.__ARCODE_TESTING_FEATURES__ = true;

  var VERSION = "1.1.0";
  var LS = {
    queue: "arcode:testing:queue",
    settings: "arcode:testing:settings",
    addons: "arcode:testing:addons",
    resets: "arcode:testing:reset-log",
    runepack: "arcode:testing:runepack"
  };
  var PANEL_IDS = ["palette", "fuel", "queue", "addons"];
  var ADDONS_BASE = "arcode-testing-addons/";
  var RESET_COOLDOWN_MS = 180000;
  var RUNE_PACK_ID = "rune-ui";
  var RUNE_PACK = ["runeskin", "runeframes", "runerarity", "runekeycaps", "runemotion", "runerunes", "runehud", "runeembers", "runecursor"];

  // ------------------------------------------------------------------ utils
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function nowIso() { return new Date().toISOString(); }
  function uid() { return "q" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function errMsg(e) { return e && e.message ? e.message : String(e); }
  function readJson(key, fallback) {
    try { var raw = localStorage.getItem(key); return raw == null ? fallback : JSON.parse(raw); } catch (e) { return fallback; }
  }
  function writeJson(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
  }
  function has(obj, key) { return Object.prototype.hasOwnProperty.call(obj, key); }

  // --------------------------------------------------------------- settings
  function getSettings() {
    var s = readJson(LS.settings, {});
    if (!s || typeof s !== "object") s = {};
    return { dryRun: !!s.dryRun };
  }
  function setSettings(patch) {
    var next = getSettings();
    if (patch && typeof patch === "object") {
      for (var k in patch) if (has(patch, k)) next[k] = patch[k];
    }
    writeJson(LS.settings, next);
    applySettingsToUi();
    return next;
  }
  function applySettingsToUi() {
    var dry = $("#at-queue-dry");
    if (dry) dry.checked = !!getSettings().dryRun;
  }

  // ------------------------------------------------------------------ toast
  var toastTimer = null;
  function toast(msg) {
    var box = $("#at-toast");
    if (!box) {
      box = document.createElement("div");
      box.id = "at-toast";
      box.className = "at-toast";
      box.setAttribute("role", "status");
      box.setAttribute("aria-live", "polite");
      document.body.appendChild(box);
    }
    box.textContent = String(msg == null ? "" : msg);
    box.classList.add("at-show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { box.classList.remove("at-show"); }, 2600);
  }

  // --------------------------------------------------------------- composer
  function composerEditor() { return $('[data-component="composer-editor"]'); }
  function composerSend() { return $('[data-component="composer"] button[aria-label="Send"]'); }

  function composerClear() {
    var ed = composerEditor();
    if (!ed) return false;
    ed.focus();
    var sel = window.getSelection();
    var range = document.createRange();
    range.selectNodeContents(ed);
    sel.removeAllRanges();
    sel.addRange(range);
    var ok = false;
    try { ok = document.execCommand("delete"); } catch (e) { ok = false; }
    try { ed.dispatchEvent(new Event("input", { bubbles: true })); } catch (e) {}
    return ok;
  }

  function composerInsert(text) {
    var ed = composerEditor();
    if (!ed) return false;
    var str = String(text == null ? "" : text);
    ed.focus();
    var sel = window.getSelection();
    var range = document.createRange();
    range.selectNodeContents(ed);
    range.collapse(false);
    sel.removeAllRanges();
    sel.addRange(range);
    var ok = false;
    try { ok = document.execCommand("insertText", false, str); } catch (e) { ok = false; }
    if (!ok) {
      ed.textContent = (ed.textContent || "") + str;
      try { ed.dispatchEvent(new Event("input", { bubbles: true })); } catch (e) {}
    }
    return true;
  }

  function composerFill(text) {
    var ed = composerEditor();
    if (!ed) return false;
    composerClear();
    return composerInsert(text);
  }

  function composerText() {
    var ed = composerEditor();
    return ed ? (ed.textContent || "") : "";
  }

  async function composerSubmit() {
    var btn = composerSend();
    if (!btn || btn.disabled) return false;
    btn.click();
    return true;
  }

  // Best-effort busy probe: the composer swaps to a stop/abort control while
  // the agent is streaming; if the Send control disappears we treat it as busy.
  function isBusy() {
    var form = $('[data-component="composer"]');
    if (!form) return false;
    if (form.querySelector('[data-state="streaming"], [data-state="busy"], [aria-label*="stop" i], [aria-label*="abort" i]')) return true;
    var send = form.querySelector('button[aria-label="Send"]');
    return !send;
  }

  // ---------------------------------------------------------- template vars
  async function expandVars(text) {
    var out = String(text == null ? "" : text);
    if (!/\{\{[a-z]+\}\}/.test(out)) return out;
    var project = "";
    var projEl = $('[data-slot="new-session-location-path"]');
    if (projEl) project = (projEl.textContent || "").trim();
    var branch = "";
    var branchEl = $('[data-slot*="branch"], [data-component*="branch"]');
    if (branchEl) branch = (branchEl.textContent || "").trim();
    var version = "";
    try {
      if (window.electron && typeof window.electron.getInfo === "function") {
        var info = await window.electron.getInfo();
        if (info && info.version) version = String(info.version);
      }
    } catch (e) {}
    if (out.indexOf("{{date}}") >= 0) out = out.replace(/\{\{date\}\}/g, new Date().toLocaleDateString());
    if (out.indexOf("{{project}}") >= 0) out = out.replace(/\{\{project\}\}/g, project || "(current project)");
    if (out.indexOf("{{branch}}") >= 0) out = out.replace(/\{\{branch\}\}/g, branch || "(current branch)");
    if (out.indexOf("{{version}}") >= 0) out = out.replace(/\{\{version\}\}/g, version || "unknown");
    if (out.indexOf("{{clipboard}}") >= 0) {
      var clip = "";
      try {
        if (navigator.clipboard && typeof navigator.clipboard.readText === "function") clip = await navigator.clipboard.readText();
      } catch (e) {}
      out = out.replace(/\{\{clipboard\}\}/g, clip || "");
    }
    return out;
  }

  var TEMPLATES = [
    { id: "explain", title: "Explain this codebase", keywords: "explain codebase overview architecture entry points", text: "Explore this project and explain its architecture, entry points and the most important files. End with the three things I should read first." },
    { id: "bugs", title: "Find bugs and risky code", keywords: "bugs review audit risks security", text: "Review the current changes for correctness bugs, edge cases and security risks. List each finding with file:line, why it fails, and a minimal fix." },
    { id: "tests", title: "Write and run tests", keywords: "tests verify coverage regression", text: "Find untested logic on the current branch, write focused tests for the riskiest paths, and run them. Report what passed and what failed." },
    { id: "refactor", title: "Refactor for clarity", keywords: "refactor clean simplify structure", text: "Refactor the current change for clarity without changing behaviour. Keep the diff small and explain each structural move." },
    { id: "status", title: "Summarize current work", keywords: "status summary progress next step", text: "Summarize what changed in this workspace, what is still open, and the next concrete step. Project: {{project}}." }
  ];

  // -------------------------------------------------------------- queue data
  var queue = readJson(LS.queue, []);
  if (!Array.isArray(queue)) queue = [];
  queue = queue.filter(function (q) {
    return q && typeof q === "object" && typeof q.text === "string" && q.text.trim();
  }).map(function (q) {
    return {
      id: typeof q.id === "string" && q.id ? q.id : uid(),
      text: q.text,
      status: q.status === "running" ? "pending" : (q.status || "pending"),
      addedAt: q.addedAt || Date.now(),
      startedAt: q.startedAt || null,
      finishedAt: q.finishedAt || null,
      note: q.note || ""
    };
  });

  var queueRunning = false;
  var queuePause = false;

  function saveQueue() { writeJson(LS.queue, queue); }

  async function queueAdd(text) {
    var expanded = (await expandVars(text)).trim();
    if (!expanded) return null;
    var item = { id: uid(), text: expanded, status: "pending", addedAt: Date.now(), startedAt: null, finishedAt: null, note: "" };
    queue.push(item);
    saveQueue();
    renderQueue();
    return item;
  }
  function queueRemove(id) {
    queue = queue.filter(function (q) { return q.id !== id; });
    saveQueue();
    renderQueue();
  }
  function queueMove(id, dir) {
    var i = -1;
    for (var n = 0; n < queue.length; n++) if (queue[n].id === id) { i = n; break; }
    if (i < 0) return false;
    var j = i + dir;
    if (j < 0 || j >= queue.length) return false;
    var it = queue.splice(i, 1)[0];
    queue.splice(j, 0, it);
    saveQueue();
    renderQueue();
    return true;
  }
  function queueClearDone() {
    var done = 0;
    for (var i = 0; i < queue.length; i++) if (queue[i].status !== "pending" && queue[i].status !== "running") done++;
    if (!done) { toast("Nothing to clear"); return false; }
    var ok = true;
    try { ok = window.confirm("Remove " + done + " finished queue item" + (done === 1 ? "" : "s") + "?"); } catch (e) { ok = true; }
    if (!ok) return false;
    queue = queue.filter(function (q) { return q.status === "pending" || q.status === "running"; });
    saveQueue();
    renderQueue();
    return true;
  }
  function queueClearAll() {
    if (!queue.length) { toast("Queue is already empty"); return false; }
    queue = [];
    queuePause = false;
    queueRunning = false;
    saveQueue();
    renderQueue();
    toast("Queue cleared");
    return true;
  }
  function queuePendingCount() {
    var n = 0;
    for (var i = 0; i < queue.length; i++) if (queue[i].status === "pending") n++;
    return n;
  }

  function updateQueueBadge() {
    var pending = queuePendingCount();
    var done = 0, failed = 0;
    for (var i = 0; i < queue.length; i++) {
      if (queue[i].status === "done" || queue[i].status === "staged") done++;
      else if (queue[i].status === "failed") failed++;
    }
    var c = $("#at-btn-queue-count");
    if (c) c.textContent = pending ? " " + pending : "";
    var c2 = $("#at-queue-count");
    if (c2) c2.textContent = queue.length ? queue.length + (pending ? " · " + pending + " pending" : "") + (done ? " · " + done + " done" : "") + (failed ? " · " + failed + " failed" : "") : "";
  }

  async function runQueueItem(item, opts) {
    opts = opts || {};
    var dry = opts.dryRun == null ? getSettings().dryRun : !!opts.dryRun;
    if (!item) return { ok: false, reason: "missing" };
    if (item.status === "running") return { ok: false, reason: "running" };
    if (isBusy()) { toast("Agent is busy — wait for it to finish"); return { ok: false, reason: "busy" }; }
    if (!composerFill(item.text)) { toast("Composer not found"); return { ok: false, reason: "no-composer" }; }
    if (dry) {
      item.status = "staged";
      item.note = "staged in composer (dry run)";
      item.finishedAt = Date.now();
      saveQueue();
      renderQueue();
      toast("Staged in composer (dry run)");
      return { ok: true, staged: true, id: item.id };
    }
    item.status = "running";
    item.startedAt = Date.now();
    item.note = "";
    saveQueue();
    renderQueue();
    await sleep(420);
    var sent = await composerSubmit();
    if (!sent) {
      item.status = "failed";
      item.note = "send button unavailable";
      item.finishedAt = Date.now();
      saveQueue();
      renderQueue();
      return { ok: false, reason: "send-unavailable", id: item.id };
    }
    item.status = "done";
    item.finishedAt = Date.now();
    saveQueue();
    renderQueue();
    return { ok: true, id: item.id };
  }

  async function queueRunNext(opts) {
    var next = null;
    for (var i = 0; i < queue.length; i++) if (queue[i].status === "pending") { next = queue[i]; break; }
    if (!next) { toast("Queue is empty"); return { ok: false, reason: "empty" }; }
    return runQueueItem(next, opts);
  }

  async function queueRunItemById(id) {
    var item = null;
    for (var i = 0; i < queue.length; i++) if (queue[i].id === id) { item = queue[i]; break; }
    if (!item) return { ok: false, reason: "missing" };
    if (item.status !== "pending") { toast("Only pending prompts can run"); return { ok: false, reason: "not-pending" }; }
    return runQueueItem(item);
  }

  async function queueRunAll() {
    if (queueRunning) return { ok: false, reason: "already-running" };
    queueRunning = true;
    queuePause = false;
    renderQueue();
    try {
      while (!queuePause && queuePendingCount() > 0) {
        var dry = getSettings().dryRun;
        var r = await queueRunNext({ dryRun: dry });
        if (!r.ok) break;
        if (r.staged) break;
        await sleep(600);
        var started = Date.now();
        var sawBusy = false;
        while (Date.now() - started < 30 * 60 * 1000) {
          if (queuePause) break;
          var busy = isBusy();
          if (busy) sawBusy = true;
          else if (sawBusy || Date.now() - started > 2500) break;
          await sleep(400);
        }
        await sleep(800);
      }
    } finally {
      queueRunning = false;
      renderQueue();
    }
    return { ok: true };
  }

  // ----------------------------------------------------------- panel manager
  var openPanels = { palette: false, fuel: false, queue: false, addons: false };
  var panelStack = [];
  var fuelTimer = null;

  function panelNode(name) {
    return document.getElementById(name === "palette" ? "at-palette-wrap" : "at-" + name);
  }

  function setPanel(name, open) {
    if (PANEL_IDS.indexOf(name) < 0) return;
    open = !!open;
    if (open) {
      for (var i = 0; i < PANEL_IDS.length; i++) {
        var other = PANEL_IDS[i];
        if (other !== name && openPanels[other]) setPanel(other, false);
      }
    }
    openPanels[name] = open;
    var stackAt = panelStack.indexOf(name);
    if (stackAt >= 0) panelStack.splice(stackAt, 1);
    if (open) panelStack.push(name);
    var node = panelNode(name);
    if (node) {
      node.hidden = !open;
      node.classList.toggle("at-open", open);
    }
    if (name === "palette") {
      if (open) openPaletteUi();
      else {
        var inp = $("#at-palette-input");
        if (inp) inp.blur();
      }
    }
    if (name === "fuel") {
      if (open) { refreshFuel(); startFuelTimer(); }
      else stopFuelTimer();
    }
    if (name === "queue" && open) renderQueue();
    if (name === "addons" && open) loadAddons(false);
  }

  function togglePanel(name) {
    setPanel(name, !openPanels[name]);
  }

  function startFuelTimer() {
    stopFuelTimer();
    fuelTimer = setInterval(function () {
      if (openPanels.fuel) refreshFuel();
    }, 12000);
  }
  function stopFuelTimer() {
    if (fuelTimer) { clearInterval(fuelTimer); fuelTimer = null; }
  }

  // ----------------------------------------------------------- Command Center
  var paletteItems = [];
  var paletteIndex = 0;
  var paletteQuery = "";

  function fuzzyScore(query, text) {
    if (!query) return 1;
    var q = query.toLowerCase();
    var t = text.toLowerCase();
    if (t === q) return 1000;
    if (t.indexOf(q) === 0) return 700;
    var at = t.indexOf(q);
    if (at >= 0) return 500 - Math.min(at, 100);
    var qi = 0, score = 0, streak = 0, last = -2;
    for (var i = 0; i < t.length && qi < q.length; i++) {
      if (t[i] === q[qi]) {
        qi++;
        streak = i === last + 1 ? streak + 1 : 1;
        last = i;
        score += 10 + streak * 4 - Math.min(i, 40) * 0.25;
      }
    }
    return qi === q.length ? Math.max(1, score) : 0;
  }

  function selectTheme(card) {
    return (async function () {
      if (!card) return false;
      var dialog = $(".oc-appearance");
      var wasOpen = !!(dialog && (dialog.open || dialog.getBoundingClientRect().width > 50));
      if (dialog && !wasOpen) {
        var trigger = $(".oc-theme-trigger") || $('[data-slot="arcode-theme-pill"]');
        if (trigger) trigger.click();
        await sleep(200);
      }
      card.click();
      await sleep(200);
      if (dialog && !wasOpen) {
        var close = dialog.querySelector(".oc-close");
        if (close) close.click();
      }
      return true;
    })();
  }

  function getActions() {
    var actions = [];
    function domClick(selector) {
      var b = $(selector);
      if (b) b.click();
      return !!b;
    }
    actions.push({ id: "addon.fuel", group: "Addons", title: "Open Fuel Gauge HUD", subtitle: "Quota, network, reset and update status", keywords: "fuel gauge quota usage network shield status hud", icon: "⛽", run: function () { setPanel("fuel", true); } });
    actions.push({ id: "addon.queue", group: "Addons", title: "Open Prompt Queue", subtitle: "Queue prompts and run them in order", keywords: "queue prompt playbook run later batch", icon: "≡", run: function () { setPanel("queue", true); } });
    actions.push({ id: "addon.addons", group: "Addons", title: "Open Addon Loader", subtitle: "Enable, disable and reload addons", keywords: "addons plugins loader extensions", icon: "＋", run: function () { setPanel("addons", true); } });
    actions.push({ id: "addon.reload", group: "Addons", title: "Reload Addons", subtitle: "Re-read addons.json and restart every enabled addon", keywords: "reload addons manifest dev refresh", icon: "↻", run: async function () { await reloadAddons(); } });
    actions.push({ id: "addon.runepack", group: "Addons", title: "Toggle Rune UI Pack", subtitle: "Turn every Rune addon (skins, frames, runes, HUD) on or off at once", keywords: "rune ui pack toggle skins frames hud glyph embers cursor", icon: "ᚱ", run: async function () { await setRunePack(!runePackState().active); } });

    actions.push({ id: "nav.home", group: "Navigate", title: "Go Home", subtitle: "Return to the new-session screen", keywords: "home start new", icon: "⌂", run: function () { domClick('button[aria-label="Home"]'); } });
    actions.push({ id: "nav.new-session", group: "Navigate", title: "New Session", subtitle: "Open a fresh session tab", keywords: "new session tab create", icon: "＋", run: function () { domClick('button[aria-label="New session"]'); } });
    actions.push({ id: "nav.search", group: "Navigate", title: "Search Sessions", subtitle: "Open the session search panel", keywords: "search sessions find history", icon: "⌕", run: function () { domClick('button[aria-label="Search sessions"]'); } });

    actions.push({ id: "toolbar.reset", group: "Toolbar", title: "Reset Usage Limit", subtitle: "Same as the Reset limit button", keywords: "reset limit quota usage rotate", icon: "↻", run: function () { domClick("#ui-btn-reset"); } });
    actions.push({ id: "toolbar.auto", group: "Toolbar", title: "Toggle Auto-rotate", subtitle: "Switch automatic reset on or off", keywords: "auto rotate reset toggle", icon: "⟳", run: function () { domClick("#ui-chk-auto"); } });
    actions.push({ id: "toolbar.update", group: "Toolbar", title: "Check for Updates", subtitle: "Run the toolbar update check", keywords: "update check version github", icon: "↑", run: function () { domClick("#ui-btn-update"); } });
    actions.push({ id: "toolbar.community", group: "Toolbar", title: "Open Community Panel", subtitle: "Discord server and developer links", keywords: "community discord links", icon: "◈", run: function () { domClick("#ui-btn-community"); } });
    actions.push({ id: "toolbar.shield", group: "Toolbar", title: "Open Network Shield", subtitle: "Egress method, exit location and rotation", keywords: "shield network egress warp vpn location", icon: "⛨", run: function () { domClick(".oc-egress-pill-main"); } });
    actions.push({ id: "toolbar.appearance", group: "Toolbar", title: "Open Appearance", subtitle: "Themes, motion and visuals", keywords: "appearance theme settings visuals", icon: "◐", run: function () { domClick(".oc-theme-trigger"); } });

    $$("[data-titlebar-tab]").forEach(function (tabEl, idx) {
      var title = (tabEl.textContent || "").replace(/\s+/g, " ").trim() || ("Session " + (idx + 1));
      actions.push({ id: "tab." + idx, group: "Tabs", title: "Switch: " + title, subtitle: "Open this session tab", keywords: "tab session switch " + title, icon: "▸", run: function () { tabEl.click(); } });
    });

    $$(".oc-theme-card").forEach(function (card) {
      var nameEl = card.querySelector(".oc-theme-caption strong");
      var tagEl = card.querySelector(".oc-theme-caption span");
      var name = nameEl ? (nameEl.textContent || "").trim() : "";
      if (!name) return;
      actions.push({
        id: "theme." + name.toLowerCase().replace(/\s+/g, "-"),
        group: "Themes",
        title: "Theme: " + name,
        subtitle: (tagEl && tagEl.textContent ? tagEl.textContent.trim() : "") || "Apply appearance theme",
        keywords: "theme appearance palette " + name,
        icon: "◐",
        run: function () { return selectTheme(card); }
      });
    });

    TEMPLATES.forEach(function (tpl) {
      actions.push({
        id: "tpl." + tpl.id,
        group: "Prompts",
        title: tpl.title,
        subtitle: tpl.text.slice(0, 66),
        keywords: "prompt template " + tpl.keywords,
        icon: "✎",
        run: async function () {
          var text = await expandVars(tpl.text);
          if (composerFill(text)) toast("Prompt inserted into composer");
          else toast("Composer not found");
        }
      });
    });

    try {
      var pairs = loadedAddonDefs();
      for (var p = 0; p < pairs.length; p++) {
        var def = pairs[p].def;
        var cmds = def && def.slots && Array.isArray(def.slots.palette) ? def.slots.palette : [];
        for (var c = 0; c < cmds.length; c++) {
          var cmd = cmds[c];
          if (!cmd || !cmd.title) continue;
          (function (cmd, def, name) {
            actions.push({
              id: cmd.id || (def.id + "." + name),
              group: "Addon",
              title: String(cmd.title),
              subtitle: cmd.subtitle || (def.name || def.id),
              keywords: [cmd.keywords || "", def.name || def.id, "addon"].join(" "),
              icon: cmd.icon || "◇",
              run: function () { return typeof cmd.run === "function" ? cmd.run() : null; }
            });
          })(cmd, def, "cmd" + c);
        }
      }
    } catch (e) {}

    return actions;
  }

  function refreshPalette() {
    var query = (paletteQuery || "").trim();
    var all = getActions();
    var scored;
    if (query) {
      scored = [];
      for (var i = 0; i < all.length; i++) {
        var a = all[i];
        var s = fuzzyScore(query, [a.title, a.subtitle || "", a.keywords || "", a.group || ""].join(" "));
        if (s > 0) scored.push({ a: a, s: s });
      }
      scored.sort(function (x, y) { return y.s - x.s; });
    } else {
      scored = all.map(function (a) { return { a: a, s: 1 }; });
    }
    paletteItems = scored.slice(0, 60).map(function (x) { return x.a; });
    if (paletteIndex >= paletteItems.length) paletteIndex = 0;
    if (paletteIndex < 0) paletteIndex = 0;
    renderPaletteList();
  }

  function renderPaletteList() {
    var list = $("#at-palette-list");
    if (!list) return;
    if (!paletteItems.length) {
      list.innerHTML = '<div class="at-pal-empty">No matches. Try “theme”, “queue”, “fuel” or “reset”.</div>';
      var inp0 = $("#at-palette-input");
      if (inp0) inp0.removeAttribute("aria-activedescendant");
      return;
    }
    var html = "";
    for (var i = 0; i < paletteItems.length; i++) {
      var a = paletteItems[i];
      var sel = i === paletteIndex;
      html += '<button type="button" role="option" id="at-pal-opt-' + i + '" class="at-pal-item' + (sel ? " at-selected" : "") + '" data-at-index="' + i + '" aria-selected="' + (sel ? "true" : "false") + '">' +
        '<span class="at-pal-icon" aria-hidden="true">' + esc(a.icon || "›") + '</span>' +
        '<span class="at-pal-text"><span class="at-pal-title">' + esc(a.title) + '</span>' +
        (a.subtitle ? '<span class="at-pal-sub">' + esc(a.subtitle) + '</span>' : "") + '</span>' +
        '<span class="at-pal-group">' + esc(a.group || "") + '</span>' +
        '</button>';
    }
    list.innerHTML = html;
    var inp = $("#at-palette-input");
    if (inp) inp.setAttribute("aria-activedescendant", "at-pal-opt-" + paletteIndex);
    var selected = list.querySelector(".at-selected");
    if (selected && selected.scrollIntoView) selected.scrollIntoView({ block: "nearest" });
  }

  function updatePaletteSelection() {
    var list = $("#at-palette-list");
    if (!list) return;
    var nodes = $$(".at-pal-item", list);
    for (var i = 0; i < nodes.length; i++) {
      var on = i === paletteIndex;
      nodes[i].classList.toggle("at-selected", on);
      nodes[i].setAttribute("aria-selected", on ? "true" : "false");
    }
    var inp = $("#at-palette-input");
    if (inp) inp.setAttribute("aria-activedescendant", "at-pal-opt-" + paletteIndex);
    var selected = list.querySelector(".at-selected");
    if (selected && selected.scrollIntoView) selected.scrollIntoView({ block: "nearest" });
  }

  function movePaletteSelection(delta) {
    if (!paletteItems.length) return;
    var n = paletteItems.length;
    paletteIndex = (paletteIndex + delta + n) % n;
    updatePaletteSelection();
  }

  async function runPaletteIndex(i) {
    var action = paletteItems[i];
    if (!action) return false;
    setPanel("palette", false);
    try {
      if (typeof action.run === "function") await action.run();
    } catch (e) {
      toast("Action failed: " + errMsg(e));
    }
    return true;
  }

  function openPaletteUi() {
    paletteQuery = "";
    paletteIndex = 0;
    var input = $("#at-palette-input");
    if (input) input.value = "";
    refreshPalette();
    setTimeout(function () {
      var inp = $("#at-palette-input");
      if (inp && openPanels.palette) inp.focus();
    }, 0);
  }

  // ----------------------------------------------------------- Fuel Gauge HUD
  var fuelData = { status: "idle", at: 0, network: {}, freebuff: {}, qoder: {}, reset: {}, update: {}, app: {}, backend: {}, errors: [] };
  var fuelRevealed = false;

  function maskIp(ip) {
    var s = String(ip || "");
    if (!s) return "unavailable";
    if (s.length <= 10) return s;
    return s.slice(0, 6) + "…" + s.slice(-4);
  }
  function maskEmail(email) {
    var s = String(email || "");
    var at = s.indexOf("@");
    if (at < 1) return s ? "•••" : "";
    return s.slice(0, Math.min(2, at)) + "***" + s.slice(at);
  }
  function formatDuration(ms) {
    var total = Math.max(0, Math.round(ms / 1000));
    var d = Math.floor(total / 86400);
    var h = Math.floor((total % 86400) / 3600);
    var m = Math.floor((total % 3600) / 60);
    var s = total % 60;
    if (d > 0) return d + "d " + h + "h";
    if (h > 0) return h + "h " + (m < 10 ? "0" : "") + m + "m";
    if (m > 0) return m + "m " + (s < 10 ? "0" : "") + s + "s";
    return s + "s";
  }
  function relativeTime(value) {
    var t = typeof value === "number" ? value : new Date(value).getTime();
    if (!t || isNaN(t)) return "—";
    var diff = Date.now() - t;
    if (diff < 0) return "in " + formatDuration(-diff);
    if (diff < 60000) return "just now";
    if (diff < 3600000) return Math.floor(diff / 60000) + "m ago";
    if (diff < 86400000) return Math.floor(diff / 3600000) + "h ago";
    return Math.floor(diff / 86400000) + "d ago";
  }
  function formatWhen(value) {
    var t = typeof value === "number" ? value : new Date(value).getTime();
    if (!t || isNaN(t)) return String(value || "—");
    var diff = t - Date.now();
    if (diff > 0 && diff < 86400000) return "in " + formatDuration(diff);
    return new Date(t).toLocaleString();
  }
  function prettyKey(k) {
    return String(k).replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").replace(/\b\w/g, function (c) { return c.toUpperCase(); });
  }
  function flattenUsage(obj) {
    var rows = [];
    var PRIORITY = /remain|left|used|limit|quota|reset|percent|total|plan|tier|status/i;
    for (var k in obj) {
      if (!has(obj, k)) continue;
      var v = obj[k];
      if (v === null || v === undefined) continue;
      if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") {
        rows.push({ key: k, label: prettyKey(k), value: String(v) });
      }
    }
    rows.sort(function (a, b) {
      var pa = PRIORITY.test(a.key) ? 0 : 1;
      var pb = PRIORITY.test(b.key) ? 0 : 1;
      return pa - pb || a.key.localeCompare(b.key);
    });
    return rows.map(function (r) { return [r.label, r.value]; });
  }

  function kv(label, value) {
    return '<div class="at-kv"><span>' + esc(label) + '</span><b>' + esc(value == null || value === "" ? "—" : String(value)) + '</b></div>';
  }
  function meterRemaining(remaining, limit) {
    if (remaining == null || !limit || limit <= 0) return "";
    var pct = Math.max(0, Math.min(100, (Number(remaining) / Number(limit)) * 100));
    return '<div class="at-meter" role="presentation"><span style="width:' + pct.toFixed(1) + '%"></span></div>';
  }
  function fuelCard(title, sub, bodyHtml, kind) {
    return '<section class="at-card" data-kind="' + esc(kind || "") + '">' +
      '<div class="at-card-head"><span class="at-card-title">' + esc(title) + '</span>' +
      (sub ? '<span class="at-card-sub">' + esc(sub) + '</span>' : "") + '</div>' +
      '<div class="at-card-body">' + bodyHtml + '</div></section>';
  }

  function renderFuel(d) {
    var body = $("#at-fuel-body");
    if (!body) return;
    d = d || fuelData;
    var reveal = fuelRevealed;
    var net = d.network || {};
    var ipText = net.ip ? (reveal ? net.ip : maskIp(net.ip)) : "unavailable";
    var netBody =
      kv("Shield", net.shield || "—") +
      kv("Location", (net.location || "—").replace(/^[^\w]+/, "")) +
      kv("IP", ipText) +
      kv("Hops", net.hops == null ? "—" : String(net.hops)) +
      kv("Rotating", net.rotating ? "yes" : "no") +
      kv("Auto-rotate", net.auto == null ? "—" : (net.auto ? "on" : "off"));

    var fb = d.freebuff || {};
    var fbBody = '<div class="at-empty">Backend not reachable from the renderer.</div>';
    if (fb && fb.connected) {
      var q = fb.quota || {};
      fbBody =
        kv("Account", fb.email ? (reveal ? fb.email : maskEmail(fb.email)) : "connected") +
        kv("Hours left", q.hoursRemaining != null ? q.hoursRemaining + " / " + (q.hoursLimit != null ? q.hoursLimit : "?") : "—") + meterRemaining(q.hoursRemaining, q.hoursLimit) +
        kv("Freebucks", q.freebucksRemaining != null ? q.freebucksRemaining + " / " + (q.freebucksLimit != null ? q.freebucksLimit : "?") : "—") + meterRemaining(q.freebucksRemaining, q.freebucksLimit) +
        kv("Resets", q.resetAt ? formatWhen(q.resetAt) : "—") +
        kv("Tier", q.accessTier || "—");
    } else if (fb && fb.connected === false) {
      fbBody = '<div class="at-empty">Freebuff not connected</div>';
    }

    var usage = d.qoder && d.qoder.usage;
    var qdBody = '<div class="at-empty">No Qoder usage returned</div>';
    if (usage && typeof usage === "object") {
      var rows = flattenUsage(usage).slice(0, 6);
      qdBody = rows.length ? rows.map(function (r) { return kv(r[0], r[1]); }).join("") : '<div class="at-empty">Qoder connected, no counters</div>';
    } else if (d.qoder && d.qoder.ok) {
      qdBody = '<div class="at-empty">Qoder signed out or usage unavailable</div>';
    }

    var rs = d.reset || {};
    var resetBody =
      kv("Last reset", rs.lastResetAt ? relativeTime(rs.lastResetAt) : "never") +
      kv("Cooldown", rs.cooldownMs > 0 ? formatDuration(rs.cooldownMs) + " left" : "ready") +
      kv("Resets tracked", String(rs.count || 0)) +
      kv("Auto-rotate", rs.autoRotate ? "on" : "off");

    var up = d.update || {};
    var upState = up.ready ? "ready to install" : up.downloading ? "downloading" : up.error ? "error" : "idle";
    var updateBody =
      kv("Current", up.currentVersion || (d.app && d.app.version) || "—") +
      kv("Latest", up.latest || "up to date") +
      kv("State", upState);

    var appBody =
      kv("Version", (d.app && d.app.version) || "—") +
      kv("Engine", d.backend && d.backend.ok ? "connected" : "offline") +
      (d.errors && d.errors.length ? '<div class="at-fuel-errors">' + d.errors.map(function (e) { return "<div>" + esc(e) + "</div>"; }).join("") + "</div>" : "");

    var at = d.at ? new Date(d.at).toLocaleTimeString() : "—";
    var stamp = "Updated " + at + (d.status === "loading" ? " · loading…" : d.status === "partial" ? " · partial" : "");

    body.innerHTML =
      '<div class="at-fuel-grid">' +
      fuelCard("Network", net.rotating ? "rotating" : (net.auto ? "auto" : ""), netBody, "net") +
      fuelCard("Freebuff", fb.connected ? "connected" : "offline", fbBody, "fb") +
      fuelCard("Qoder", usage ? "usage" : "idle", qdBody, "qd") +
      fuelCard("Reset", "", resetBody, "reset") +
      fuelCard("Update", upState, updateBody, "upd") +
      fuelCard("App", "", appBody, "app") +
      "</div>" +
      '<div class="at-fuel-foot"><span class="at-fuel-stamp">' + esc(stamp) + '</span><span class="at-row at-row-gap">' +
      '<button type="button" class="at-btn at-btn-ghost" data-at-act="fuel-reveal">' + (reveal ? "Hide sensitive" : "Reveal sensitive") + '</button>' +
      '<button type="button" class="at-btn" data-at-act="fuel-refresh">Refresh</button>' +
      '<button type="button" class="at-btn at-btn-primary" data-at-act="fuel-copy">Copy diagnostics</button>' +
      "</span></div>";
  }

  async function fetchJsonWithTimeout(url, timeoutMs) {
    var opts = {};
    try { opts.signal = AbortSignal.timeout(timeoutMs || 7000); } catch (e) {}
    var res = await fetch(url, opts);
    if (!res.ok) throw new Error("HTTP " + res.status);
    return res.json();
  }

  var fuelSeq = 0;

  async function refreshFuel() {
    var seq = ++fuelSeq;
    var errors = [];
    var data = { status: "loading", at: Date.now(), network: {}, freebuff: {}, qoder: {}, reset: {}, update: {}, app: {}, backend: {}, errors: errors };
    fuelData = data;
    renderFuel(data);

    var shieldEl = $(".oc-egress-pill-method");
    var metaEl = $(".oc-egress-pill-meta");
    data.network.shield = shieldEl ? (shieldEl.textContent || "").trim() : "";
    data.network.location = metaEl ? (metaEl.textContent || "").trim() : "";
    try {
      if (window.electron && typeof window.electron.infiniteStatus === "function") {
        var st = await window.electron.infiniteStatus();
        if (st) {
          data.network.ip = st.ip || "";
          data.network.hops = st.hops;
          data.network.lastHop = st.lastHop;
          data.network.rotating = !!st.rotating;
          data.network.auto = !!st.auto;
        }
      }
    } catch (e) { errors.push("network: " + errMsg(e)); }

    var lastReset = Number(localStorage.getItem("ui_toolbar_last_reset") || 0);
    var log = readJson(LS.resets, []);
    if (!Array.isArray(log)) log = [];
    data.reset = {
      lastResetAt: lastReset,
      count: log.length,
      cooldownMs: Math.max(0, RESET_COOLDOWN_MS - (Date.now() - lastReset)),
      autoRotate: localStorage.getItem("ui_toolbar_auto") !== "false"
    };

    try {
      if (window.electron && window.electron.arcode && typeof window.electron.arcode.updateStatus === "function") {
        var u = await window.electron.arcode.updateStatus();
        if (u) data.update = { currentVersion: u.currentVersion || "", latest: u.latest || "", ready: !!u.ready, downloading: !!u.downloading, error: u.error || "" };
      }
    } catch (e) { errors.push("update: " + errMsg(e)); }

    try {
      if (window.electron && typeof window.electron.getInfo === "function") {
        var info = await window.electron.getInfo();
        if (info) data.app = { version: info.version || "" };
      }
    } catch (e) { errors.push("app: " + errMsg(e)); }

    try {
      if (window.electron && typeof window.electron.arcodeBackend === "function") {
        var backend = await window.electron.arcodeBackend();
        data.backend = { ok: !!(backend && backend.ok) };
        if (backend && backend.ok && backend.url) {
          var base = backend.url;
          var results = await Promise.allSettled([
            fetchJsonWithTimeout(new URL("/_arcodeapp/freebuff", base).href, 7000),
            fetchJsonWithTimeout(new URL("/_arcodeapp/qoder/usage", base).href, 7000)
          ]);
          if (results[0] && results[0].status === "fulfilled") data.freebuff = results[0].value || {};
          else errors.push("freebuff: " + errMsg(results[0] && results[0].reason));
          if (results[1] && results[1].status === "fulfilled") data.qoder = results[1].value || {};
          else errors.push("qoder: " + errMsg(results[1] && results[1].reason));
        } else {
          errors.push("backend unavailable");
        }
      } else {
        errors.push("bridge unavailable");
      }
    } catch (e) { errors.push("backend: " + errMsg(e)); }

    data.status = errors.length ? "partial" : "ready";
    if (seq !== fuelSeq) return fuelData;
    fuelData = data;
    renderFuel(fuelData);
    return fuelData;
  }

  async function copyDiagnostics() {
    var d = fuelData || {};
    var summary = {
      generatedAt: nowIso(),
      addonVersion: VERSION,
      theme: document.documentElement.dataset.arcodeTheme || null,
      network: d.network || {},
      freebuff: d.freebuff || {},
      qoder: d.qoder || {},
      reset: d.reset || {},
      update: d.update || {},
      app: d.app || {},
      errors: d.errors || []
    };
    var text = JSON.stringify(summary, null, 2);
    var ok = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch (e) {}
    if (!ok) {
      try {
        var ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand("copy");
        ta.remove();
      } catch (e) {}
    }
    toast(ok ? "Diagnostics copied to clipboard" : "Clipboard unavailable");
    return ok;
  }

  // ------------------------------------------------------------- Addon Loader
  var addonsState = {
    manifest: [],
    status: "idle",
    error: "",
    defs: {},
    loaded: {},
    enabled: readJson(LS.addons, {})
  };
  if (!addonsState.enabled || typeof addonsState.enabled !== "object") addonsState.enabled = {};
  var addonsFilter = "";

  function addonIsEnabled(entry) {
    if (!entry || !entry.id) return false;
    var v = addonsState.enabled[entry.id];
    if (typeof v === "boolean") return v;
    return entry.enabledByDefault !== false;
  }

  function loadedAddonDefs() {
    var out = [];
    for (var i = 0; i < addonsState.manifest.length; i++) {
      var entry = addonsState.manifest[i];
      var loaded = addonsState.loaded[entry.id];
      if (!addonIsEnabled(entry)) continue;
      if (!loaded || !loaded.ok) continue;
      var def = addonsState.defs[entry.id];
      if (def) out.push({ entry: entry, def: def });
    }
    return out;
  }

  function addonRegister(def) {
    if (!def || !def.id) return false;
    addonsState.defs[def.id] = def;
    var cur = addonsState.loaded[def.id];
    if (cur) { cur.ok = true; cur.error = ""; }
    else addonsState.loaded[def.id] = { script: null, ok: true, error: "" };
    renderAddons();
    return true;
  }

  function loadAddonScript(entry, force) {
    return new Promise(function (resolve) {
      var id = entry.id;
      var existing = addonsState.loaded[id];
      if (existing && existing.ok && !force) { resolve(existing); return; }
      if (existing && existing.script) {
        try { existing.script.remove(); } catch (e) {}
      }
      var script = document.createElement("script");
      script.src = new URL(ADDONS_BASE + entry.entry, location.href).href + "?t=" + Date.now();
      script.async = true;
      script.setAttribute("data-at-addon", id);
      addonsState.loaded[id] = { script: script, ok: false, error: "loading" };
      script.onload = function () {
        var def = addonsState.defs[id];
        addonsState.loaded[id] = { script: script, ok: !!def, error: def ? "" : "script loaded but did not register" };
        resolve(addonsState.loaded[id]);
      };
      script.onerror = function () {
        addonsState.loaded[id] = { script: script, ok: false, error: "failed to load script" };
        resolve(addonsState.loaded[id]);
      };
      document.head.appendChild(script);
    });
  }

  function unloadAddon(id) {
    var def = addonsState.defs[id];
    if (def && typeof def.dispose === "function") {
      try { def.dispose(); } catch (e) {}
    }
    var loaded = addonsState.loaded[id];
    if (loaded && loaded.script) {
      try { loaded.script.remove(); } catch (e) {}
    }
    delete addonsState.loaded[id];
    delete addonsState.defs[id];
  }

  async function loadAddons(force) {
    if (addonsState.status === "loading") return addonsState;
    if (addonsState.status === "ready" && !force) {
      for (var i = 0; i < addonsState.manifest.length; i++) {
        var e0 = addonsState.manifest[i];
        var l0 = addonsState.loaded[e0.id];
        if (addonIsEnabled(e0) && !(l0 && l0.ok)) await loadAddonScript(e0, false);
      }
      renderAddons();
      return addonsState;
    }
    addonsState.status = "loading";
    addonsState.error = "";
    renderAddons();
    try {
      var url = new URL(ADDONS_BASE + "addons.json", location.href).href + "?t=" + Date.now();
      var res = await fetch(url, { cache: "no-store" });
      if (!res.ok) throw new Error("manifest HTTP " + res.status);
      var manifest = await res.json();
      var list = Array.isArray(manifest) ? manifest : (manifest && Array.isArray(manifest.addons) ? manifest.addons : []);
      addonsState.manifest = list.filter(function (a) { return a && a.id && a.entry; });
      addonsState.status = "ready";
    } catch (e) {
      addonsState.status = "error";
      addonsState.error = errMsg(e);
      addonsState.manifest = [];
    }
    if (addonsState.status === "ready") {
      renderAddons();
      for (var i = 0; i < addonsState.manifest.length; i++) {
        var entry = addonsState.manifest[i];
        if (addonIsEnabled(entry)) await loadAddonScript(entry, force);
      }
    }
    renderAddons();
    return addonsState;
  }

  function bootAddons() {
    // Enabled addons — and the manifest that backs the Rune UI pack button —
    // load at startup instead of waiting for the Addon Loader panel to open.
    loadAddons(false);
  }

  async function reloadAddons() {
    var ids = Object.keys(addonsState.loaded);
    for (var i = 0; i < ids.length; i++) unloadAddon(ids[i]);
    addonsState.status = "idle";
    await loadAddons(true);
    toast("Addons reloaded");
  }

  async function copyAddonId(id) {
    if (!id) return false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(id); toast("Copied " + id); return true; }
    } catch (e) {}
    try {
      var ta = document.createElement("textarea");
      ta.value = id; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove();
      toast("Copied " + id); return true;
    } catch (e2) { toast("Copy failed"); return false; }
  }

  async function setAddonEnabled(id, on) {
    addonsState.enabled[id] = !!on;
    writeJson(LS.addons, addonsState.enabled);
    var entry = null;
    for (var i = 0; i < addonsState.manifest.length; i++) if (addonsState.manifest[i].id === id) { entry = addonsState.manifest[i]; break; }
    if (on && entry) {
      var cur = addonsState.loaded[id];
      if (!(cur && cur.ok)) await loadAddonScript(entry, true);
    } else if (!on) {
      unloadAddon(id);
    }
    renderAddons();
    return on;
  }

  async function setAllAddons(on) {
    on = !!on;
    for (var i = 0; i < addonsState.manifest.length; i++) addonsState.enabled[addonsState.manifest[i].id] = on;
    writeJson(LS.addons, addonsState.enabled);
    if (on) {
      for (var k = 0; k < addonsState.manifest.length; k++) {
        var entry = addonsState.manifest[k];
        var cur = addonsState.loaded[entry.id];
        if (!(cur && cur.ok)) await loadAddonScript(entry, true);
      }
    } else {
      var loadedIds = Object.keys(addonsState.loaded);
      for (var j = 0; j < loadedIds.length; j++) unloadAddon(loadedIds[j]);
    }
    renderAddons();
    toast(on ? "All addons on" : "All addons off");
    return on;
  }

  // ------------------------------------------------------------ Rune UI pack
  function runePackIds() {
    var ids = [];
    var i;
    for (i = 0; i < RUNE_PACK.length; i++) ids.push(RUNE_PACK[i]);
    for (i = 0; i < addonsState.manifest.length; i++) {
      var m = addonsState.manifest[i];
      if (m.pack === RUNE_PACK_ID && ids.indexOf(m.id) < 0) ids.push(m.id);
    }
    return ids;
  }

  function manifestEntry(id) {
    for (var i = 0; i < addonsState.manifest.length; i++) if (addonsState.manifest[i].id === id) return addonsState.manifest[i];
    return null;
  }

  function runePackState() {
    var ids = runePackIds();
    var on = 0;
    for (var i = 0; i < ids.length; i++) {
      var entry = manifestEntry(ids[i]);
      if (entry) {
        if (addonIsEnabled(entry)) on++;
        continue;
      }
      // Manifest not loaded yet: only count an addon that is really loaded.
      // The old `|| { id }` fallback treated every rune id as default-on, so
      // a fresh boot showed "Rune 9/9" while zero rune addons were running.
      var cur = addonsState.loaded[ids[i]];
      if (addonsState.enabled[ids[i]] === true && cur && cur.ok) on++;
    }
    return { ids: ids, total: ids.length, on: on, active: on > 0, full: ids.length > 0 && on === ids.length };
  }

  async function ensureAddonManifest() {
    if (addonsState.status === "ready" && addonsState.manifest.length) return true;
    if (addonsState.status === "loading") {
      var t0 = Date.now();
      while (addonsState.status === "loading" && Date.now() - t0 < 15000) await sleep(100);
      if (addonsState.status === "ready" && addonsState.manifest.length) return true;
    }
    await loadAddons(true);
    return addonsState.status === "ready" && addonsState.manifest.length > 0;
  }

  async function setRunePack(on) {
    on = !!on;
    var ids = runePackIds();
    // The Rune button can be clicked before the Addon Loader was ever opened.
    // Without the manifest in memory every id resolves to a null manifest
    // entry, so the loop below would silently load nothing.
    var ready = on ? await ensureAddonManifest() : true;
    try { localStorage.setItem(LS.runepack, on ? "1" : "0"); } catch (e) {}
    for (var i = 0; i < ids.length; i++) addonsState.enabled[ids[i]] = on;
    writeJson(LS.addons, addonsState.enabled);
    if (!on) {
      for (var j = 0; j < ids.length; j++) unloadAddon(ids[j]);
    } else {
      for (var k = 0; k < ids.length; k++) {
        var entry = manifestEntry(ids[k]);
        var cur = addonsState.loaded[ids[k]];
        if (entry && !(cur && cur.ok)) await loadAddonScript(entry, true);
      }
    }
    renderAddons();
    if (!on) {
      toast("Rune UI pack off");
    } else if (!ready) {
      toast("Rune UI pack: addon manifest failed to load");
    } else {
      var st = runePackState();
      toast(st.full ? "Rune UI pack on" : "Rune UI pack on (" + st.on + "/" + st.total + ")");
    }
    return on;
  }

  function renderRunePack() {
    var st = runePackState();
    var host = $("#at-runepack");
    if (host) {
      var label = st.active ? (st.full ? "Rune UI pack: on" : "Rune UI pack: on (" + st.on + "/" + st.total + ")") : "Rune UI pack: off";
      host.innerHTML = '<div class="at-pack-row">' +
        '<div class="at-pack-meta">' +
        '<div class="at-pack-title">Rune UI pack</div>' +
        '<div class="at-pack-sub">' + st.on + ' of ' + st.total + ' rune addons on: skins, frames, rarity, keycaps, motion, runes, HUD, embers, cursor</div>' +
        '</div>' +
        '<button type="button" class="at-btn at-pack-toggle' + (st.active ? " is-on" : "") + '" id="at-runepack-toggle" data-at-act="runepack-toggle" aria-pressed="' + (st.active ? "true" : "false") + '">' + label + '</button>' +
        '</div>';
    }
    var b = $("#at-btn-runepack");
    if (b) {
      b.classList.toggle("at-on", st.active);
      b.setAttribute("aria-pressed", st.active ? "true" : "false");
      b.title = st.active ? "Rune UI pack is on — click to turn it off (Alt+R)" : "Rune UI pack is off — click to turn it on (Alt+R)";
      var c = $("#at-btn-runepack-count");
      if (c) c.textContent = st.active ? " " + st.on + "/" + st.total : "";
    }
  }

  function addonCounts() {
    var total = addonsState.manifest.length, enabled = 0, loaded = 0;
    for (var i = 0; i < total; i++) {
      var entry = addonsState.manifest[i];
      if (addonIsEnabled(entry)) enabled++;
      var l = addonsState.loaded[entry.id];
      if (l && l.ok) loaded++;
    }
    return { total: total, enabled: enabled, loaded: loaded };
  }

  function enhanceAddonControls() {
    var tools = $("#at-addons-tools");
    if (tools) {
      var cnt = tools.querySelector(".at-addons-count");
      if (cnt) { var n = addonCounts(); cnt.textContent = n.enabled + " of " + n.total + " on"; }
    }
    var bar = $("#at-btn-addons");
    if (bar && !$("#at-btn-addons-count")) {
      var b = document.createElement("span");
      b.id = "at-btn-addons-count";
      b.className = "at-bar-count";
      bar.appendChild(b);
    }
    var bc = $("#at-btn-addons-count");
    if (bc) { var n2 = addonCounts(); bc.textContent = n2.total ? " " + n2.enabled + "/" + n2.total : ""; }
  }

  function wireAddonsSearch() {
    var input = $("#at-addons-search");
    if (!input) return;
    input.addEventListener("input", function () {
      addonsFilter = input.value || "";
      renderAddons();
    });
  }

  function renderAddons() {
    renderRunePack();
    enhanceAddonControls();
    var body = $("#at-addons-body");
    var surf = $("#at-addons-surfaces");
    if (!body) return;
    if (addonsState.status === "idle") {
      body.innerHTML = '<div class="at-empty">Addon manifest not loaded yet.</div>';
    } else if (addonsState.status === "loading") {
      body.innerHTML = '<div class="at-empty">Loading addons…</div>';
    } else if (addonsState.status === "error") {
      body.innerHTML = '<div class="at-empty">Addon manifest failed: ' + esc(addonsState.error) + '</div>';
    } else if (!addonsState.manifest.length) {
      body.innerHTML = '<div class="at-empty">No addons listed in arcode-testing-addons/addons.json</div>';
    } else {
      var q = addonsFilter.trim().toLowerCase();
      var rows = addonsState.manifest.filter(function (entry) {
        if (!q) return true;
        return (String(entry.id || "") + " " + String(entry.name || "") + " " + String(entry.description || "")).toLowerCase().indexOf(q) >= 0;
      });
      body.innerHTML = rows.length ? rows.map(function (entry) {
        var enabled = addonIsEnabled(entry);
        var loaded = addonsState.loaded[entry.id];
        var ok = enabled && loaded && loaded.ok;
        var status = !enabled ? "disabled" : ok ? "loaded" : (loaded && loaded.error && loaded.error !== "loading" ? "error" : "loading");
        var tone = status === "loaded" ? "ok" : (status === "error" ? "bad" : "muted");
        return '<div class="at-addon" data-addon="' + esc(entry.id) + '" data-status="' + status + '">' +
          '<label class="at-switch" title="Enable or disable addon"><input type="checkbox" data-at-addon-toggle="' + esc(entry.id) + '" aria-label="Enable ' + esc(entry.name || entry.id) + '"' + (enabled ? " checked" : "") + ' /><span class="at-switch-track" aria-hidden="true"></span></label>' +
          '<div class="at-addon-main">' +
          '<div class="at-addon-name">' + esc(entry.name || entry.id) + ' <span class="at-addon-ver">v' + esc(entry.version || "0") + '</span> <span class="at-chip" data-tone="' + tone + '">' + status + '</span></div>' +
          '<div class="at-addon-desc">' + esc(entry.description || "") + '</div>' +
          (status === "error" && loaded && loaded.error ? '<div class="at-addon-err">' + esc(loaded.error) + '</div>' : "") +
          '</div>' +
          '<button type="button" class="at-mini at-addon-copy" data-at-act="addons-copy-id" data-at-addon-id="' + esc(entry.id) + '" title="Copy addon id" aria-label="Copy addon id">⧉</button></div>';
      }).join("") : '<div class="at-empty">No addons match "' + esc(addonsFilter.trim()) + '".</div>';
    }
    if (surf) {
      surf.innerHTML = "";
      var pairs = loadedAddonDefs();
      var rendered = 0;
      for (var i = 0; i < pairs.length; i++) {
        var def = pairs[i].def;
        if (!def.slots || typeof def.slots.render !== "function") continue;
        var box = document.createElement("div");
        box.className = "at-addon-surface";
        box.setAttribute("data-addon", def.id);
        surf.appendChild(box);
        rendered++;
        try { def.slots.render(box); }
        catch (e) { box.textContent = "Addon render failed: " + errMsg(e); }
      }
      if (!rendered) surf.innerHTML = '<div class="at-empty">Enable an addon to load its surfaces.</div>';
    }
  }

  // ---------------------------------------------------------- queue UI + add
  function renderQueue() {
    updateQueueBadge();
    var list = $("#at-queue-list");
    if (!list) return;
    var dry = getSettings().dryRun;
    var dryEl = $("#at-queue-dry");
    if (dryEl && dryEl.checked !== dry) dryEl.checked = dry;
    if (!queue.length) {
      list.innerHTML = '<div class="at-empty">Queue is empty. Add a prompt above.</div>';
    } else {
      list.innerHTML = queue.map(function (q, i) {
        var tone = (q.status === "done" || q.status === "staged") ? "ok" : q.status === "running" ? "warn" : q.status === "failed" ? "bad" : "muted";
        var label = q.status === "staged" ? "staged · dry run" : q.status;
        return '<div class="at-q-item" data-id="' + esc(q.id) + '" data-status="' + esc(q.status) + '">' +
          '<div class="at-q-main"><span class="at-q-idx">' + (i + 1) + '</span><span class="at-q-text">' + esc(q.text) + '</span></div>' +
          '<div class="at-q-meta"><span class="at-chip" data-tone="' + tone + '">' + esc(label) + '</span>' +
          '<span class="at-q-actions">' +
          '<button type="button" class="at-mini" data-at-act="queue-up" title="Move up" aria-label="Move up">↑</button>' +
          '<button type="button" class="at-mini" data-at-act="queue-down" title="Move down" aria-label="Move down">↓</button>' +
          (q.status === "pending" ? '<button type="button" class="at-mini" data-at-act="queue-run-one" title="Run this prompt" aria-label="Run this prompt">▶</button>' : "") +
          '<button type="button" class="at-mini" data-at-act="queue-remove" title="Remove" aria-label="Remove">✕</button>' +
          '</span></div></div>';
      }).join("");
    }
    var panel = $("#at-queue");
    if (panel) panel.classList.toggle("at-queue-running", queueRunning);
    var runAllBtn = document.querySelector('#at-queue [data-at-act="queue-run-all"]');
    if (runAllBtn) runAllBtn.textContent = queueRunning ? "Stop after current" : "Run all";
    var pauseBtn = document.querySelector('#at-queue [data-at-act="queue-pause"]');
    if (pauseBtn) {
      pauseBtn.disabled = !queueRunning;
      pauseBtn.textContent = queuePause ? "Paused" : "Pause";
    }
  }

  async function addFromInput() {
    var ta = $("#at-queue-input");
    if (!ta) return null;
    var text = ta.value.trim();
    if (!text) { toast("Nothing to queue"); return null; }
    ta.value = "";
    var item = await queueAdd(text);
    if (item) toast("Prompt queued");
    return item;
  }

  // --------------------------------------------------------------------- UI
  function uiHtml() {
    return `
<div id="at-palette-wrap" class="at-palette-wrap" hidden>
  <div class="at-scrim" data-at-panel-close="palette"></div>
  <div class="at-palette" role="dialog" aria-modal="true" aria-label="Command Center">
    <div class="at-palette-top">
      <span class="at-palette-glyph" aria-hidden="true">⌘</span>
      <input id="at-palette-input" class="at-palette-input" type="text" autocomplete="off" spellcheck="false"
        placeholder="Search actions, themes, prompts, tabs…" role="combobox" aria-expanded="true"
        aria-controls="at-palette-list" aria-autocomplete="list" />
      <kbd class="at-kbd">Esc</kbd>
    </div>
    <div id="at-palette-list" class="at-palette-list" role="listbox" aria-label="Actions"></div>
    <div class="at-palette-foot">
      <span><kbd class="at-kbd">↑</kbd><kbd class="at-kbd">↓</kbd> navigate</span>
      <span><kbd class="at-kbd">↵</kbd> run</span>
      <span><kbd class="at-kbd">Esc</kbd> close</span>
      <span class="at-pal-foot-right">Alt+F fuel · Alt+Q queue · Alt+A addons · Alt+R rune · Alt+H keys</span>
    </div>
  </div>
</div>

<aside id="at-fuel" class="at-panel at-fuel" hidden aria-label="Fuel Gauge HUD">
  <div class="at-panel-head">
    <div>
      <div class="at-panel-kicker">Testing addon</div>
      <div class="at-panel-title">Fuel Gauge <span class="at-panel-tag">HUD</span></div>
    </div>
    <button type="button" class="at-icon-btn" data-at-act="panel-close" data-at-panel="fuel" aria-label="Close Fuel Gauge">✕</button>
  </div>
  <div id="at-fuel-body" class="at-panel-body"></div>
</aside>

<aside id="at-queue" class="at-panel at-queue" hidden aria-label="Prompt Queue">
  <div class="at-panel-head">
    <div>
      <div class="at-panel-kicker">Testing addon</div>
      <div class="at-panel-title">Prompt Queue <span id="at-queue-count" class="at-panel-tag"></span></div>
    </div>
    <button type="button" class="at-icon-btn" data-at-act="panel-close" data-at-panel="queue" aria-label="Close Prompt Queue">✕</button>
  </div>
  <div class="at-panel-body">
    <textarea id="at-queue-input" class="at-textarea" rows="2"
      placeholder="Write a prompt, Enter to add. Vars: {{project}} {{branch}} {{date}} {{clipboard}}"></textarea>
    <div class="at-row at-row-gap at-queue-addrow">
      <button type="button" class="at-btn at-btn-primary" data-at-act="queue-add">Add to queue</button>
      <label class="at-check"><input type="checkbox" id="at-queue-dry" /><span>Dry run (stage in composer)</span></label>
    </div>
    <div id="at-queue-list" class="at-queue-list"></div>
    <div class="at-row at-row-gap at-queue-actions">
      <button type="button" class="at-btn" data-at-act="queue-run-next">Run next</button>
      <button type="button" class="at-btn" data-at-act="queue-run-all">Run all</button>
      <button type="button" class="at-btn" data-at-act="queue-pause" disabled>Pause</button>
      <button type="button" class="at-btn at-btn-ghost" data-at-act="queue-clear-done">Clear done</button>
      <button type="button" class="at-btn at-btn-ghost" data-at-act="queue-clear-all">Clear all</button>
    </div>
    <p class="at-hint">Run next sends the first pending prompt through the composer. Run all waits for the agent to go idle between prompts. Variables expand when a prompt is added.</p>
  </div>
</aside>

<aside id="at-addons" class="at-panel at-addons" hidden aria-label="Addon Loader">
  <div class="at-panel-head">
    <div>
      <div class="at-panel-kicker">Testing addon</div>
      <div class="at-panel-title">Addon Loader</div>
    </div>
    <button type="button" class="at-icon-btn" data-at-act="panel-close" data-at-panel="addons" aria-label="Close Addon Loader">✕</button>
  </div>
  <div class="at-panel-body">
    <div id="at-runepack" class="at-runepack"></div>
    <div id="at-addons-tools" class="at-addons-tools">
      <input id="at-addons-search" class="at-addons-search" type="search" placeholder="Filter addons…" aria-label="Filter addons" autocomplete="off" spellcheck="false" />
      <span class="at-addons-count"></span>
      <button type="button" class="at-mini" data-at-act="addons-all" data-at-value="on" title="Enable every addon">All on</button>
      <button type="button" class="at-mini" data-at-act="addons-all" data-at-value="off" title="Disable every addon">All off</button>
    </div>
    <div id="at-addons-body" class="at-addons-list"></div>
    <div class="at-addons-surfaces-head">
      <span>Surfaces</span>
      <button type="button" class="at-btn at-btn-ghost at-btn-s" data-at-act="addons-reload">Reload addons</button>
    </div>
    <div id="at-addons-surfaces" class="at-addons-surfaces"></div>
    <p class="at-hint">Addons live in <code>arcode-testing-addons/</code> next to index.html and are listed in <code>addons.json</code>. Turn one off to unload its script, surfaces and palette commands.</p>
  </div>
</aside>`;
  }

  function injectUi() {
    if (document.getElementById("at-palette-wrap")) return;
    document.body.insertAdjacentHTML("beforeend", uiHtml());
  }

  function ensureBarButtons() {
    var bar = document.getElementById("ui-bar");
    if (!bar) return false;
    if (document.getElementById("at-btn-palette")) return true;
    function mk(id, label, title, act) {
      var b = document.createElement("button");
      b.type = "button";
      b.id = id;
      b.className = "at-bar-btn";
      b.title = title;
      b.setAttribute("data-at-act", act);
      b.textContent = label;
      return b;
    }
    bar.appendChild(mk("at-btn-palette", "Commands", "Command Center (Ctrl+K)", "palette-toggle"));
    bar.appendChild(mk("at-btn-fuel", "Fuel", "Fuel Gauge HUD (Alt+F)", "fuel-toggle"));
    var qb = mk("at-btn-queue", "Queue", "Prompt Queue (Alt+Q)", "queue-toggle");
    var cnt = document.createElement("span");
    cnt.id = "at-btn-queue-count";
    cnt.className = "at-bar-count";
    qb.appendChild(cnt);
    bar.appendChild(qb);
    bar.appendChild(mk("at-btn-addons", "Addons", "Addon Loader (Alt+A)", "addons-toggle"));
    var rb = mk("at-btn-runepack", "Rune", "Toggle the Rune UI pack (Alt+R)", "runepack-toggle");
    var rcnt = document.createElement("span");
    rcnt.id = "at-btn-runepack-count";
    rcnt.className = "at-bar-count";
    rb.appendChild(rcnt);
    bar.appendChild(rb);
    updateQueueBadge();
    renderRunePack();
    return true;
  }

  function barRetry() {
    if (ensureBarButtons()) return;
    var tries = 0;
    var timer = setInterval(function () {
      tries++;
      if (ensureBarButtons() || tries > 40) clearInterval(timer);
    }, 250);
  }

  function wirePalette() {
    var input = $("#at-palette-input");
    var list = $("#at-palette-list");
    if (input) {
      input.addEventListener("input", function () {
        paletteQuery = input.value || "";
        paletteIndex = 0;
        refreshPalette();
      });
      input.addEventListener("keydown", function (e) {
        if (e.key === "ArrowDown") { e.preventDefault(); movePaletteSelection(1); }
        else if (e.key === "ArrowUp") { e.preventDefault(); movePaletteSelection(-1); }
        else if (e.key === "PageDown") { e.preventDefault(); movePaletteSelection(8); }
        else if (e.key === "PageUp") { e.preventDefault(); movePaletteSelection(-8); }
        else if (e.key === "Home") { e.preventDefault(); if (paletteItems.length) { paletteIndex = 0; updatePaletteSelection(); } }
        else if (e.key === "End") { e.preventDefault(); if (paletteItems.length) { paletteIndex = paletteItems.length - 1; updatePaletteSelection(); } }
        else if (e.key === "Enter") { e.preventDefault(); paletteIndex = Math.max(0, Math.min(paletteIndex, paletteItems.length - 1)); runPaletteIndex(paletteIndex); }
        else if (e.key === "Tab") { e.preventDefault(); movePaletteSelection(e.shiftKey ? -1 : 1); }
      });
    }
    if (list) {
      list.addEventListener("click", function (e) {
        var item = e.target && e.target.closest ? e.target.closest("[data-at-index]") : null;
        if (!item) return;
        var idx = Number(item.getAttribute("data-at-index"));
        paletteIndex = idx;
        runPaletteIndex(idx);
      });
      list.addEventListener("mousemove", function (e) {
        var item = e.target && e.target.closest ? e.target.closest("[data-at-index]") : null;
        if (!item) return;
        var idx = Number(item.getAttribute("data-at-index"));
        if (idx !== paletteIndex) { paletteIndex = idx; updatePaletteSelection(); }
      });
    }
  }

  function wireQueueInput() {
    var ta = $("#at-queue-input");
    if (!ta) return;
    ta.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        addFromInput();
      }
    });
  }

  function wireResetLog() {
    document.addEventListener("click", function (e) {
      var btn = e.target && e.target.closest ? e.target.closest("#ui-btn-reset") : null;
      if (!btn) return;
      setTimeout(function () {
        var last = Number(localStorage.getItem("ui_toolbar_last_reset") || 0);
        if (!last) return;
        var log = readJson(LS.resets, []);
        if (!Array.isArray(log)) log = [];
        var lastSeen = log.length ? log[log.length - 1] : 0;
        if (last !== lastSeen) {
          log.push(last);
          if (log.length > 50) log = log.slice(-50);
          writeJson(LS.resets, log);
          if (openPanels.fuel) refreshFuel();
        }
      }, 1500);
    });
  }

  function isEditableTarget(el) {
    if (!el || !el.tagName) return false;
    var tag = el.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable === true;
  }

  function onGlobalKeydown(e) {
    var key = String(e.key || "").toLowerCase();
    var mod = e.ctrlKey || e.metaKey;
    if (mod && !e.shiftKey && !e.altKey && key === "k") {
      e.preventDefault();
      e.stopPropagation();
      if (typeof e.stopImmediatePropagation === "function") e.stopImmediatePropagation();
      togglePanel("palette");
      return;
    }
    if (!isEditableTarget(e.target)) {
      if (e.altKey && !mod && !e.shiftKey && key === "f") { e.preventDefault(); e.stopPropagation(); togglePanel("fuel"); return; }
      if (e.altKey && !mod && !e.shiftKey && key === "q") { e.preventDefault(); e.stopPropagation(); togglePanel("queue"); return; }
      if (e.altKey && !mod && !e.shiftKey && key === "a") { e.preventDefault(); e.stopPropagation(); togglePanel("addons"); return; }
      if (e.altKey && !mod && !e.shiftKey && key === "r") { e.preventDefault(); e.stopPropagation(); setRunePack(!runePackState().active); return; }
    }
    if (key === "escape") {
      var top = panelStack.length ? panelStack[panelStack.length - 1] : null;
      if (top && openPanels[top]) {
        e.preventDefault();
        e.stopPropagation();
        setPanel(top, false);
      }
    }
  }

  async function handleAct(act, target, itemId) {
    switch (act) {
      case "palette-toggle": togglePanel("palette"); break;
      case "fuel-toggle": togglePanel("fuel"); break;
      case "queue-toggle": togglePanel("queue"); break;
      case "addons-toggle": togglePanel("addons"); break;
      case "runepack-toggle": await setRunePack(!runePackState().active); break;
      case "panel-close":
        setPanel(target.getAttribute("data-at-panel"), false);
        break;
      case "fuel-refresh":
        await refreshFuel();
        toast("Fuel gauge refreshed");
        break;
      case "fuel-reveal":
        fuelRevealed = !fuelRevealed;
        renderFuel(fuelData);
        break;
      case "fuel-copy":
        await copyDiagnostics();
        break;
      case "queue-add":
        await addFromInput();
        break;
      case "queue-run-next":
        await queueRunNext();
        break;
      case "queue-run-all":
        if (queueRunning) { queuePause = true; renderQueue(); }
        else queueRunAll();
        break;
      case "queue-pause":
        if (queueRunning) { queuePause = true; renderQueue(); }
        break;
      case "queue-clear-done":
        queueClearDone();
        break;
      case "queue-clear-all":
        queueClearAll();
        break;
      case "queue-up":
        if (itemId) queueMove(itemId, -1);
        break;
      case "queue-down":
        if (itemId) queueMove(itemId, 1);
        break;
      case "queue-run-one":
        if (itemId) await queueRunItemById(itemId);
        break;
      case "queue-remove":
        if (itemId) queueRemove(itemId);
        break;
      case "addons-reload":
        await reloadAddons();
        break;
      case "addons-copy-id":
        await copyAddonId(target.getAttribute("data-at-addon-id"));
        break;
      case "addons-all":
        await setAllAddons(target.getAttribute("data-at-value") === "on");
        break;
      default:
        break;
    }
  }

  function onClickDelegate(e) {
    var t = e.target && e.target.closest ? e.target.closest("[data-at-act], [data-at-panel-close]") : null;
    if (!t) return;
    if (t.hasAttribute("data-at-panel-close")) {
      setPanel(t.getAttribute("data-at-panel-close"), false);
      return;
    }
    var act = t.getAttribute("data-at-act");
    var itemEl = t.closest(".at-q-item");
    var itemId = itemEl ? itemEl.getAttribute("data-id") : null;
    handleAct(act, t, itemId);
  }

  async function onChangeDelegate(e) {
    var cb = e.target && e.target.closest ? e.target.closest("[data-at-addon-toggle]") : null;
    if (cb) {
      await setAddonEnabled(cb.getAttribute("data-at-addon-toggle"), !!cb.checked);
      return;
    }
    if (e.target && e.target.id === "at-queue-dry") setSettings({ dryRun: !!e.target.checked });
  }

  // -------------------------------------------------------------------- API
  var api = {
    version: VERSION,
    openPalette: function () { setPanel("palette", true); },
    closePalette: function () { setPanel("palette", false); },
    togglePalette: function () { togglePanel("palette"); },
    openFuel: function () { setPanel("fuel", true); },
    closeFuel: function () { setPanel("fuel", false); },
    toggleFuel: function () { togglePanel("fuel"); },
    openQueue: function () { setPanel("queue", true); },
    closeQueue: function () { setPanel("queue", false); },
    toggleQueue: function () { togglePanel("queue"); },
    openAddons: function () { setPanel("addons", true); },
    closeAddons: function () { setPanel("addons", false); },
    toggleAddons: function () { togglePanel("addons"); },
    closeAll: function () { for (var i = 0; i < PANEL_IDS.length; i++) setPanel(PANEL_IDS[i], false); },
    refreshFuel: refreshFuel,
    getFuel: function () { return fuelData; },
    copyDiagnostics: copyDiagnostics,
    toast: toast,
    queue: {
      list: function () { return queue.slice(); },
      add: queueAdd,
      remove: queueRemove,
      move: queueMove,
      clearDone: queueClearDone,
      runNext: queueRunNext,
      runAll: queueRunAll,
      runItem: queueRunItemById,
      clearDone: queueClearDone,
      clearAll: queueClearAll
    },
    addons: {
      state: function () { return addonsState; },
      list: function () { return addonsState.manifest.slice(); },
      load: function () { return loadAddons(true); },
      reload: reloadAddons,
      setEnabled: setAddonEnabled,
      register: addonRegister,
      setAll: setAllAddons,
      runePack: function () { return runePackState(); },
      setRunePack: setRunePack
    },
    toggleRunePack: function () { return setRunePack(!runePackState().active); },
    actions: {
      list: function () {
        return getActions().map(function (a) { return { id: a.id, title: a.title, group: a.group }; });
      },
      run: function (id) {
        var list = getActions();
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === id && typeof list[i].run === "function") { list[i].run(); return true; }
        }
        return false;
      }
    },
    settings: {
      get: getSettings,
      set: setSettings
    },
    composer: {
      text: composerText,
      insert: composerInsert,
      fill: composerFill,
      clear: composerClear,
      submit: composerSubmit
    },
    state: function () {
      return {
        version: VERSION,
        panels: { palette: openPanels.palette, fuel: openPanels.fuel, queue: openPanels.queue, addons: openPanels.addons },
        queue: queue.slice(),
        queueRunning: queueRunning,
        fuel: { status: fuelData.status, at: fuelData.at, errors: (fuelData.errors || []).slice() },
        addons: { status: addonsState.status, error: addonsState.error, manifest: addonsState.manifest.map(function (a) { return a.id; }), loaded: Object.keys(addonsState.defs) },
        runePack: (function () { var st = runePackState(); return { on: st.on, total: st.total, active: st.active, full: st.full }; })(),
        settings: getSettings()
      };
    }
  };

  // ------------------------------------------------------------------- init
  function init() {
    injectUi();
    applySettingsToUi();
    renderQueue();
    barRetry();
    wirePalette();
    wireQueueInput();
    wireAddonsSearch();
    wireResetLog();
    bootAddons();
    window.__atErrors = window.__atErrors || [];
    window.addEventListener("error", function (e) {
      try { window.__atErrors.push(String((e && (e.message || e.error)) || "error")); if (window.__atErrors.length > 20) window.__atErrors.shift(); } catch (_) {}
    });
    window.addEventListener("unhandledrejection", function (e) {
      try { window.__atErrors.push("rejection: " + String((e && e.reason) || "unknown")); if (window.__atErrors.length > 20) window.__atErrors.shift(); } catch (_) {}
    });
    window.addEventListener("keydown", onGlobalKeydown, true);
    document.addEventListener("click", onClickDelegate);
    document.addEventListener("change", onChangeDelegate);
    window.ArcodeTesting = api;
  }

  if (document.body) init();
  else window.addEventListener("DOMContentLoaded", init);
})();
