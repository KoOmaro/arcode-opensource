/*
 * arcode-testing-addons/chains.js
 * "Prompt Chains" addon: named multi-step prompt chains. One palette entry
 * per chain pushes every step into the Prompt Queue (and can run it).
 * State in localStorage["arcode:testing:chains"].
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var STORE = "arcode:testing:chains";
  var DEFAULTS = [
    {
      id: "chain-ship",
      name: "Ship checklist",
      steps: [
        "Summarize the current state of this repo in five bullets",
        "List the top three risks or bugs you can see",
        "Propose the single smallest next change"
      ]
    },
    {
      id: "chain-review",
      name: "Review pass",
      steps: [
        "Review the last commit for bugs and regressions",
        "Suggest concrete fixes with file paths"
      ]
    }
  ];

  function uid() { return "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  }
  function cleanSteps(steps) {
    if (Array.isArray(steps)) return steps.map(function (s) { return String(s || "").trim(); }).filter(Boolean);
    return String(steps || "").split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean);
  }
  function load() {
    var raw = null;
    try { raw = JSON.parse(localStorage.getItem(STORE) || "null"); } catch (e) { raw = null; }
    if (!Array.isArray(raw) || !raw.length) {
      raw = DEFAULTS.map(function (c) { return { id: c.id, name: c.name, steps: c.steps.slice() }; });
    }
    return raw.filter(function (c) { return c && typeof c.name === "string"; }).map(function (c) {
      return { id: typeof c.id === "string" && c.id ? c.id : uid(), name: c.name, steps: cleanSteps(c.steps) };
    }).filter(function (c) { return c.steps.length > 0; });
  }
  var chains = load();
  function save() { try { localStorage.setItem(STORE, JSON.stringify(chains)); } catch (e) {} }
  save();

  function byId(id) {
    for (var i = 0; i < chains.length; i++) if (chains[i].id === id) return i;
    return -1;
  }
  function upsert(name, steps, editId) {
    var n = String(name || "").trim().slice(0, 60);
    var st = cleanSteps(steps);
    if (!st.length) return { ok: false, reason: "empty-steps" };
    if (!n) n = "Chain " + (chains.length + 1);
    if (editId) {
      var i = byId(editId);
      if (i >= 0) { chains[i].name = n; chains[i].steps = st; save(); rebuildPalette(); return { ok: true, id: chains[i].id, updated: true }; }
    }
    for (var j = 0; j < chains.length; j++) {
      if (chains[j].name.toLowerCase() === n.toLowerCase()) {
        chains[j].steps = st; save(); rebuildPalette(); return { ok: true, id: chains[j].id, updated: true };
      }
    }
    var id = uid();
    chains.push({ id: id, name: n, steps: st });
    save();
    rebuildPalette();
    return { ok: true, id: id };
  }
  function remove(id) {
    var i = byId(id);
    if (i < 0) return false;
    chains.splice(i, 1);
    save();
    rebuildPalette();
    return true;
  }
  async function queueChain(id) {
    var i = byId(id);
    if (i < 0) return 0;
    var chain = chains[i];
    var added = 0;
    for (var s = 0; s < chain.steps.length; s++) {
      var item = await AT.queue.add(chain.steps[s]);
      if (item) added++;
    }
    AT.toast("Queued " + added + " steps from " + chain.name);
    return added;
  }
  async function runChain(id) {
    var added = await queueChain(id);
    if (added > 0 && AT.queue && typeof AT.queue.runAll === "function") AT.queue.runAll();
    return added;
  }

  function paintList(box) {
    if (!box) return;
    var list = box.querySelector("[data-at-ch-list]");
    if (!list) return;
    if (!chains.length) { list.innerHTML = '<div class="at-empty">No chains yet. Name one and add steps above.</div>'; return; }
    list.innerHTML = chains.map(function (c) {
      return '<div class="at-ch-item" data-at-ch-item="' + esc(c.id) + '">' +
        '<div class="at-ch-main"><b>' + esc(c.name) + '</b><span>' + c.steps.length + ' step' + (c.steps.length === 1 ? "" : "s") + ' · ' + esc(c.steps.join(" → ").slice(0, 120)) + '</span></div>' +
        '<span class="at-ch-actions">' +
          '<button type="button" class="at-btn at-btn-s" data-at-ch-queue="' + esc(c.id) + '">Queue</button>' +
          '<button type="button" class="at-btn at-btn-s" data-at-ch-run="' + esc(c.id) + '">Run</button>' +
          '<button type="button" class="at-btn at-btn-s at-btn-ghost" data-at-ch-edit="' + esc(c.id) + '">Edit</button>' +
          '<button type="button" class="at-mini" data-at-ch-del="' + esc(c.id) + '" title="Delete chain" aria-label="Delete chain">×</button>' +
        '</span>' +
      '</div>';
    }).join("");
  }

  function render(box) {
    box.innerHTML =
      '<div class="at-ch">' +
        '<div class="at-row at-row-gap"><b>Prompt Chains</b>' +
          '<span class="at-chip" data-tone="ok" data-at-ch-count>' + chains.length + ' chains</span>' +
        '</div>' +
        '<div class="at-row at-row-gap">' +
          '<input type="text" class="at-snip-input" data-at-ch-name placeholder="Chain name" maxlength="60" autocomplete="off" spellcheck="false" />' +
        '</div>' +
        '<textarea class="at-ch-steps" data-at-ch-steps rows="3" placeholder="One step per line"></textarea>' +
        '<div class="at-row at-row-gap">' +
          '<button type="button" class="at-btn at-btn-s at-btn-primary" data-at-ch-save>Save chain</button>' +
          '<span class="at-addon-desc" data-at-ch-status>Steps are queued as separate prompts.</span>' +
        '</div>' +
        '<div class="at-ch-list" data-at-ch-list></div>' +
      '</div>';

    var nameEl = box.querySelector("[data-at-ch-name]");
    var stepsEl = box.querySelector("[data-at-ch-steps]");
    var saveBtn = box.querySelector("[data-at-ch-save]");
    var status = box.querySelector("[data-at-ch-status]");
    var list = box.querySelector("[data-at-ch-list]");
    var editingId = null;

    function refreshCount() {
      var c = box.querySelector("[data-at-ch-count]");
      if (c) c.textContent = chains.length + " chains";
    }
    saveBtn.addEventListener("click", function () {
      var r = upsert(nameEl.value, stepsEl.value, editingId);
      if (!r.ok) { AT.toast("Add at least one step"); return; }
      AT.toast(r.updated ? "Chain updated" : "Chain saved");
      editingId = null;
      nameEl.value = "";
      stepsEl.value = "";
      if (status) status.textContent = r.updated ? "Updated chain." : "Saved chain.";
      paintList(box);
      refreshCount();
    });
    list.addEventListener("click", function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var q = t.closest("[data-at-ch-queue]");
      if (q) { queueChain(q.getAttribute("data-at-ch-queue")); return; }
      var r = t.closest("[data-at-ch-run]");
      if (r) { runChain(r.getAttribute("data-at-ch-run")); return; }
      var ed = t.closest("[data-at-ch-edit]");
      if (ed) {
        var id = ed.getAttribute("data-at-ch-edit");
        var i = byId(id);
        if (i >= 0) {
          editingId = id;
          nameEl.value = chains[i].name;
          stepsEl.value = chains[i].steps.join("\n");
          if (status) status.textContent = "Editing " + chains[i].name + " — save to apply.";
          nameEl.focus();
        }
        return;
      }
      var del = t.closest("[data-at-ch-del]");
      if (del) {
        if (remove(del.getAttribute("data-at-ch-del"))) {
          AT.toast("Chain deleted");
          paintList(box);
          refreshCount();
        }
      }
    });
    paintList(box);
  }

  var palette = [];
  function rebuildPalette() {
    palette.length = 0;
    palette.push({
      id: "chains.open",
      title: "Chains: Open Prompt Chains",
      subtitle: "Create and run named multi-step prompt chains",
      keywords: "chains prompts steps sequence playbook queue",
      icon: "CH",
      run: function () { AT.openAddons(); }
    });
    for (var i = 0; i < chains.length; i++) {
      (function (c) {
        palette.push({
          id: "chains.queue." + c.id,
          title: "Chain: Queue " + c.name,
          subtitle: c.steps.length + " steps → Prompt Queue",
          keywords: "chain queue steps " + c.name,
          icon: "CH",
          run: function () { queueChain(c.id); }
        });
        palette.push({
          id: "chains.run." + c.id,
          title: "Chain: Run " + c.name,
          subtitle: "Queue the " + c.steps.length + " steps and run them",
          keywords: "chain run steps " + c.name,
          icon: "CH",
          run: function () { runChain(c.id); }
        });
      })(chains[i]);
    }
  }
  rebuildPalette();

  try {
    AT.chains = {
      list: function () { return chains.map(function (c) { return { id: c.id, name: c.name, steps: c.steps.slice() }; }); },
      add: upsert,
      remove: remove,
      queueChain: queueChain,
      runChain: runChain
    };
  } catch (e) {}

  AT.addons.register({
    id: "chains",
    name: "Prompt Chains",
    version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () { palette.length = 0; }
  });
})();
