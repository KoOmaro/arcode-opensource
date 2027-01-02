/*
 * arcode-testing-addons/cheatsheet.js
 * "Cheatsheet" addon: a keyboard shortcut reference overlay (Ctrl+K palette,
 * Alt+F fuel, Alt+Q queue, Alt+A addons, Ctrl+F chat find, Esc close) plus the
 * ArcodeTesting API surface. Esc or a click on the backdrop closes it.
 * State in localStorage["arcode:testing:cheatsheet"].
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var STORE = "arcode:testing:cheatsheet";
  var STYLE_ID = "at-style-cheatsheet";
  var ROOT_ID = "at-cheatsheet";
  var on = true;
  try { if (localStorage.getItem(STORE) === "off") on = false; } catch (e) {}
  var root = null, open = false;

  var ROWS = [
    ["Ctrl + K", "Command Center (palette)"],
    ["Alt + F", "Fuel Gauge HUD"],
    ["Alt + Q", "Prompt Queue"],
    ["Alt + A", "Addon Loader"],
    ["Ctrl + F", "Chat Find (when not typing)"],
    ["Esc", "Close the topmost panel"],
    ["Alt + R", "Radial Menu (when enabled)"],
    ["Alt + H", "Cheatsheet (this overlay)"]
  ];

  function css() {
    return '#' + ROOT_ID + '{position:fixed;inset:0;z-index:80;display:flex;align-items:center;justify-content:center;background:rgba(4,6,10,.62);backdrop-filter:blur(4px)}' +
      '#' + ROOT_ID + ' .cs-card{width:min(520px,92vw);max-height:82vh;overflow:auto;border-radius:14px;padding:18px 20px;' +
        'background:rgba(12,16,26,.97);border:1px solid rgba(160,190,255,.24);box-shadow:0 24px 70px rgba(0,0,0,.6);' +
        'color:#dbe6f8;font:12px/1.5 "Segoe UI",Roboto,sans-serif}' +
      '#' + ROOT_ID + ' h3{margin:0 0 2px;font-size:14px;letter-spacing:.08em;text-transform:uppercase;color:#eef3ff;display:flex;align-items:center;justify-content:space-between}' +
      '#' + ROOT_ID + ' .cs-sub{color:#8ea3c4;font-size:11px;margin-bottom:12px}' +
      '#' + ROOT_ID + ' .cs-row{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:6px 0;border-bottom:1px dashed rgba(160,190,255,.12)}' +
      '#' + ROOT_ID + ' .cs-row:last-child{border-bottom:0}' +
      '#' + ROOT_ID + ' .cs-keys{display:flex;gap:4px;flex-wrap:wrap}' +
      '#' + ROOT_ID + ' .cs-key{padding:2px 7px;border-radius:5px;background:rgba(30,40,60,.9);border:1px solid rgba(160,190,255,.28);' +
        'border-bottom-width:3px;font:11px/1.4 ui-monospace,Consolas,monospace;color:#e9eef8;white-space:nowrap}' +
      '#' + ROOT_ID + ' .cs-desc{color:#b8c7e4;text-align:right}' +
      '#' + ROOT_ID + ' .cs-close{border:1px solid rgba(160,190,255,.28);background:rgba(20,28,44,.8);color:#c9d6ee;border-radius:6px;padding:2px 8px;font-size:11px;cursor:pointer}' +
      '.at-cs-row{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}';
  }
  function ensureStyle() {
    var el = document.getElementById(STYLE_ID);
    if (!el) { el = document.createElement("style"); el.id = STYLE_ID; (document.head || document.documentElement).appendChild(el); }
    el.textContent = css();
  }
  function save() { try { localStorage.setItem(STORE, on ? "on" : "off"); } catch (e) {} }
  function repaint() { var b = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="cheatsheet"]'); if (b) render(b); }

  function close() {
    if (root) { root.remove(); root = null; }
    open = false;
    window.removeEventListener("keydown", onKey, true);
  }
  function onKey(e) {
    if (e.key === "Escape" && open) { e.preventDefault(); e.stopPropagation(); close(); }
  }
  function show() {
    if (!on) return false;
    close();
    ensureStyle();
    root = document.createElement("div");
    root.id = ROOT_ID;
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-label", "Keyboard cheatsheet");
    root.innerHTML =
      '<div class="cs-card">' +
        '<h3><span>Cheatsheet</span><button type="button" class="cs-close" data-cs-close>Esc</button></h3>' +
        '<div class="cs-sub">Shortcuts, then the ArcodeTesting hooks the addons read.</div>' +
        ROWS.map(function (r) {
          return '<div class="cs-row"><span class="cs-keys">' +
            r[0].split(" + ").map(function (k) { return '<span class="cs-key">' + k + '</span>'; }).join("") +
            '</span><span class="cs-desc">' + r[1] + '</span></div>';
        }).join("") +
        '<div class="cs-sub" style="margin-top:12px">API: ArcodeTesting.queue, getFuel, composer, actions.run, toast, addons</div>' +
      '</div>';
    document.body.appendChild(root);
    root.addEventListener("click", function (e) {
      if (e.target === root || (e.target && e.target.hasAttribute && e.target.hasAttribute("data-cs-close"))) close();
    });
    window.addEventListener("keydown", onKey, true);
    open = true;
    return true;
  }
  function set(v) { on = !!v; if (!on) close(); save(); repaint(); return on; }
  function onKeyAlt(e) {
    if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && String(e.key).toLowerCase() === "h") {
      e.preventDefault(); e.stopPropagation();
      if (open) close(); else show();
    }
  }

  ensureStyle();
  window.addEventListener("keydown", onKeyAlt, true);

  function render(box) {
    box.innerHTML =
      '<div class="at-cs">' +
        '<div class="at-row at-row-gap"><b>Cheatsheet</b>' +
          '<span class="at-chip" data-tone="' + (on ? "ok" : "muted") + '" data-at-cs-chip>' + (on ? "on" : "off") + '</span>' +
          '<span style="flex:1 1 auto"></span>' +
          '<button type="button" class="at-btn at-btn-s" data-at-cs-show>Show</button>' +
          '<label class="at-switch" title="Cheatsheet overlay"><input type="checkbox" aria-label="Cheatsheet overlay" data-at-cs-on' + (on ? " checked" : "") + ' /><span class="at-switch-track" aria-hidden="true"></span></label>' +
        '</div>' +
        '<div class="at-cs-row">' + ROWS.slice(0, 5).map(function (r) { return '<span class="at-chip" data-tone="muted"><span class="at-kbd">' + r[0] + '</span> ' + r[1] + '</span>'; }).join("") + '</div>' +
        '<div class="at-addon-desc">Shortcut reference overlay. Alt+H toggles it; Esc or a backdrop click closes it.</div>' +
      '</div>';
    var cb = box.querySelector("[data-at-cs-on]");
    if (cb) cb.addEventListener("change", function () { set(!!cb.checked); AT.toast("Cheatsheet " + (on ? "on" : "off")); });
    var sb = box.querySelector("[data-at-cs-show]");
    if (sb) sb.addEventListener("click", function () { show(); });
  }

  var palette = [
    { id: "cheatsheet.show", title: "Cheatsheet: Show shortcuts", subtitle: "Keyboard shortcut reference overlay", keywords: "cheatsheet shortcuts keys help reference hotkeys", icon: "CS", run: function () { if (!on) set(true); show(); } },
    { id: "cheatsheet.toggle", title: "Cheatsheet: Toggle", subtitle: "Enable or disable the cheatsheet overlay", keywords: "cheatsheet toggle help keys", icon: "CS", run: function () { set(!on); AT.toast("Cheatsheet " + (on ? "on" : "off")); } }
  ];

  AT.cheatsheet = { show: show, hide: close, set: set, enabled: function () { return on; }, isOpen: function () { return open; }, rows: ROWS.length, toggle: function () { return set(!on); } };

  AT.addons.register({
    id: "cheatsheet", name: "Cheatsheet", version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () {
      palette.length = 0; close();
      window.removeEventListener("keydown", onKeyAlt, true);
      var el = document.getElementById(STYLE_ID); if (el) el.remove();
    }
  });
})();
