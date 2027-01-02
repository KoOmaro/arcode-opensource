/*
 * arcode-testing-addons/focuspeek.js
 * "Focus Peek" addon: hold Alt+` (backtick) for a translucent mini-map of the
 * conversation — prompts and reply snippets — release to drop back in.
 * State in localStorage["arcode:testing:focuspeek"].
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var STORE = "arcode:testing:focuspeek";
  var STYLE_ID = "at-style-focuspeek";
  var ROOT_ID = "at-focuspeek";
  var SEL = '[data-component="user-message"], [data-component="session-turn"]';
  var on = true;
  try { if (localStorage.getItem(STORE) === "off") on = false; } catch (e) {}
  var root = null, open = false;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  }
  function oneLine(s, n) { return String(s || "").replace(/\s+/g, " ").trim().slice(0, n || 110); }
  function css() {
    return '#' + ROOT_ID + '{position:fixed;inset:0;z-index:78;display:flex;align-items:center;justify-content:center;' +
        'background:rgba(4,6,10,.55);backdrop-filter:blur(3px)}' +
      '#' + ROOT_ID + ' .fp-card{width:min(640px,90vw);max-height:76vh;overflow:auto;border-radius:14px;padding:14px 16px;' +
        'background:rgba(12,16,26,.94);border:1px solid rgba(160,190,255,.22);box-shadow:0 24px 70px rgba(0,0,0,.6);' +
        'color:#dbe6f8;font:12px/1.45 "Segoe UI",Roboto,sans-serif}' +
      '#' + ROOT_ID + ' h4{margin:0 0 8px;font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:#8ea3c4;display:flex;justify-content:space-between}' +
      '#' + ROOT_ID + ' .fp-item{display:flex;gap:8px;padding:5px 0;border-bottom:1px dashed rgba(160,190,255,.12)}' +
      '#' + ROOT_ID + ' .fp-kind{flex:0 0 42px;font:10px/1.5 ui-monospace,Consolas,monospace;color:#7f95b8;text-transform:uppercase}' +
      '#' + ROOT_ID + ' .fp-item[data-k="user"] .fp-kind{color:#d9a84e}' +
      '#' + ROOT_ID + ' .fp-text{flex:1 1 auto;color:#b8c7e4}' +
      '#' + ROOT_ID + ' .fp-empty{color:#5d7394;padding:8px 0}' +
      '.at-fp-row{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:6px}';
  }
  function ensureStyle() {
    var el = document.getElementById(STYLE_ID);
    if (!el) { el = document.createElement("style"); el.id = STYLE_ID; (document.head || document.documentElement).appendChild(el); }
    el.textContent = css();
  }
  function save() { try { localStorage.setItem(STORE, on ? "on" : "off"); } catch (e) {} }
  function repaint() { var b = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="focuspeek"]'); if (b) render(b); }

  function turns() { return Array.prototype.slice.call(document.querySelectorAll(SEL)); }

  function show() {
    if (!on) return false;
    if (open) return true;
    ensureStyle();
    var ts = turns();
    var html = ts.length ? ts.map(function (el) {
      var k = (el.getAttribute("data-component") || "") === "user-message" ? "user" : "agent";
      return '<div class="fp-item" data-k="' + k + '"><span class="fp-kind">' + k + '</span><span class="fp-text">' +
        esc(oneLine(el.innerText || el.textContent || "", 150)) + '</span></div>';
    }).join("") : '<div class="fp-empty">Nothing to peek at yet — the conversation is empty.</div>';
    root = document.createElement("div");
    root.id = ROOT_ID;
    root.setAttribute("aria-hidden", "true");
    root.innerHTML = '<div class="fp-card"><h4><span>Focus Peek</span><span>' + ts.length + ' turns</span></h4>' + html + '</div>';
    document.body.appendChild(root);
    open = true;
    return true;
  }
  function hide() {
    if (root) { root.remove(); root = null; }
    open = false;
    return false;
  }
  function onKey(e) {
    var isPeek = e.altKey && (e.key === "`" || e.code === "Backquote");
    if (isPeek) {
      e.preventDefault(); e.stopPropagation();
      if (e.type === "keydown") show(); else hide();
      return;
    }
    if (e.type === "keyup" && (e.key === "Alt" || e.key === "`" || e.code === "Backquote") && open) { hide(); }
    if (e.type === "keydown" && e.key === "Escape" && open) { e.preventDefault(); e.stopPropagation(); hide(); }
  }

  ensureStyle();
  window.addEventListener("keydown", onKey, true);
  window.addEventListener("keyup", onKey, true);

  function set(v) { on = !!v; if (!on) hide(); save(); repaint(); return on; }

  function render(box) {
    box.innerHTML =
      '<div class="at-fp">' +
        '<div class="at-row at-row-gap"><b>Focus Peek</b>' +
          '<span class="at-chip" data-tone="' + (on ? "ok" : "muted") + '" data-at-fp-chip>' + (on ? "on" : "off") + '</span>' +
          '<span style="flex:1 1 auto"></span>' +
          '<label class="at-switch" title="Hold Alt+backtick for a mini-map"><input type="checkbox" aria-label="Hold Alt+backtick for a mini-map" data-at-fp-on' + (on ? " checked" : "") + ' /><span class="at-switch-track" aria-hidden="true"></span></label>' +
        '</div>' +
        '<div class="at-fp-row"><span class="at-chip" data-tone="muted"><span class="at-kbd">Alt</span> + <span class="at-kbd">`</span> peek</span>' +
          '<span class="at-chip" data-tone="muted">release to drop back</span></div>' +
        '<div class="at-addon-desc">Hold the key chord for a translucent mini-map of every prompt and reply. Release and you are back in the composer.</div>' +
      '</div>';
    var cb = box.querySelector("[data-at-fp-on]");
    if (cb) cb.addEventListener("change", function () { set(!!cb.checked); AT.toast("Focus Peek " + (on ? "on" : "off")); });
  }

  var palette = [
    { id: "focuspeek.show", title: "Focus Peek: Show mini-map", subtitle: "Hold Alt+backtick to peek at the conversation", keywords: "focus peek mini map hold overview conversation", icon: "FP", run: function () { show(); } },
    { id: "focuspeek.toggle", title: "Focus Peek: Toggle", subtitle: "Enable or disable the hold-to-peek overlay", keywords: "focus peek toggle hold keys", icon: "FP", run: function () { set(!on); AT.toast("Focus Peek " + (on ? "on" : "off")); } }
  ];

  AT.focuspeek = { show: show, hide: hide, set: set, enabled: function () { return on; }, isOpen: function () { return open; }, toggle: function () { return set(!on); } };

  AT.addons.register({
    id: "focuspeek", name: "Focus Peek", version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () {
      palette.length = 0; hide();
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("keyup", onKey, true);
      var el = document.getElementById(STYLE_ID); if (el) el.remove();
    }
  });
})();
