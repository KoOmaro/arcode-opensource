/*
 * arcode-testing-addons/chatfind.js
 * "Chat Find" addon: Ctrl+F inside the chat (when not typing) opens a find
 * bar — highlights hits across prompts and replies, shows n/total, Enter /
 * Shift+Enter or the buttons step through hits. Esc closes and clears marks.
 * State in localStorage["arcode:testing:chatfind"].
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var STORE = "arcode:testing:chatfind";
  var STYLE_ID = "at-style-chatfind";
  var BAR_ID = "at-chatfind";
  var SEL = '[data-component="user-message"], [data-component="session-turn"]';
  var on = true;
  try { if (localStorage.getItem(STORE) === "off") on = false; } catch (e) {}
  var bar = null, q = "", hits = [], idx = -1, open = false;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  }
  function css() {
    return '#' + BAR_ID + '{position:fixed;top:14px;right:18px;z-index:72;display:flex;align-items:center;gap:6px;padding:6px 8px;' +
        'border-radius:10px;background:rgba(10,14,22,.95);border:1px solid rgba(160,190,255,.26);box-shadow:0 12px 36px rgba(0,0,0,.5);' +
        'font:11px/1.4 "Segoe UI",Roboto,sans-serif;color:#c9d6ee;backdrop-filter:blur(10px)}' +
      '#' + BAR_ID + ' input{width:170px;background:rgba(20,28,44,.85);border:1px solid rgba(160,190,255,.25);border-radius:6px;' +
        'color:#eef3ff;padding:3px 7px;font:inherit;outline:none}' +
      '#' + BAR_ID + ' input:focus{border-color:var(--kit-accent,#d9a84e)}' +
      '#' + BAR_ID + ' .cf-count{min-width:44px;text-align:center;font:10px/1.4 ui-monospace,Consolas,monospace;color:#8ea3c4}' +
      '#' + BAR_ID + ' button{border:1px solid rgba(160,190,255,.25);background:rgba(20,28,44,.85);color:#c9d6ee;border-radius:5px;' +
        'padding:1px 6px;font:10px/1.5 inherit;cursor:pointer}' +
      '#' + BAR_ID + ' button:hover{border-color:rgba(160,190,255,.6)}' +
      'mark.at-cf-hit{background:rgba(217,168,78,.35);color:inherit;border-radius:2px;padding:0 1px}' +
      'mark.at-cf-hit.at-cf-cur{background:rgba(217,168,78,.85);color:#1a1408;box-shadow:0 0 0 1px rgba(217,168,78,.6)}' +
      '.at-cf-row{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:6px}';
  }
  function ensureStyle() {
    var el = document.getElementById(STYLE_ID);
    if (!el) { el = document.createElement("style"); el.id = STYLE_ID; (document.head || document.documentElement).appendChild(el); }
    el.textContent = css();
  }
  function save() { try { localStorage.setItem(STORE, on ? "on" : "off"); } catch (e) {} }
  function repaint() { var b = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="chatfind"]'); if (b) render(b); }

  function editable(el) {
    if (!el) return false;
    var tag = (el.tagName || "").toLowerCase();
    return tag === "input" || tag === "textarea" || tag === "select" || !!el.isContentEditable;
  }
  function roots() {
    var out = [];
    var els = document.querySelectorAll(SEL);
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (el.closest("#at-addons") || el.closest("#at-palette-wrap") || el.closest("#" + BAR_ID)) continue;
      out.push(el);
    }
    return out;
  }

  function clearMarks() {
    var marks = document.querySelectorAll("mark.at-cf-hit");
    for (var i = marks.length - 1; i >= 0; i--) {
      var m = marks[i];
      var p = m.parentNode;
      if (!p) continue;
      p.replaceChild(document.createTextNode(m.textContent || ""), m);
      try { p.normalize(); } catch (e) {}
    }
    hits = []; idx = -1;
  }

  function markIn(el, re) {
    var walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) {
        if (!n.nodeValue || !n.nodeValue.length) return NodeFilter.FILTER_REJECT;
        var p = n.parentNode;
        if (!p) return NodeFilter.FILTER_REJECT;
        var tag = (p.nodeName || "").toLowerCase();
        if (tag === "script" || tag === "style" || tag === "textarea" || tag === "mark") return NodeFilter.FILTER_REJECT;
        if (p.closest && (p.closest("#at-addons") || p.closest("#at-palette-wrap") || p.closest("#" + BAR_ID))) return NodeFilter.FILTER_REJECT;
        re.lastIndex = 0;
        return re.test(n.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      }
    });
    var nodes = [];
    var n;
    while ((n = walker.nextNode())) nodes.push(n);
    for (var k = 0; k < nodes.length; k++) {
      var node = nodes[k];
      var text = node.nodeValue;
      var frag = document.createDocumentFragment();
      var last = 0, m;
      re.lastIndex = 0;
      while ((m = re.exec(text))) {
        if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
        var mk = document.createElement("mark");
        mk.className = "at-cf-hit";
        mk.textContent = m[0];
        frag.appendChild(mk);
        hits.push(mk);
        last = m.index + m[0].length;
        if (m[0].length === 0) re.lastIndex++;
      }
      if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
      if (node.parentNode) node.parentNode.replaceChild(frag, node);
    }
  }

  function setCurrent(i) {
    if (!hits.length) { idx = -1; updateCount(); return; }
    if (idx >= 0 && hits[idx]) hits[idx].classList.remove("at-cf-cur");
    idx = ((i % hits.length) + hits.length) % hits.length;
    var h = hits[idx];
    if (h) {
      h.classList.add("at-cf-cur");
      try { h.scrollIntoView({ block: "center", behavior: "smooth" }); } catch (e) { try { h.scrollIntoView(); } catch (e2) {} }
    }
    updateCount();
  }
  function updateCount() {
    if (!bar) return;
    var c = bar.querySelector(".cf-count");
    if (c) c.textContent = hits.length ? (idx + 1) + "/" + hits.length : "0/0";
  }

  function runSearch(query) {
    q = String(query || "");
    clearMarks();
    if (q.length < 1) { updateCount(); return hits.length; }
    var safe = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    var re = new RegExp(safe, "gi");
    var rs = roots();
    for (var i = 0; i < rs.length; i++) markIn(rs[i], re);
    setCurrent(hits.length ? 0 : -1);
    return hits.length;
  }

  function ensureBar() {
    ensureStyle();
    if (bar) return bar;
    bar = document.createElement("div");
    bar.id = BAR_ID;
    bar.setAttribute("role", "search");
    bar.innerHTML = '<input type="search" spellcheck="false" placeholder="Find in chat…" aria-label="Find in chat" />' +
      '<span class="cf-count">0/0</span>' +
      '<button type="button" data-cf-prev title="Previous (Shift+Enter)">↑</button>' +
      '<button type="button" data-cf-next title="Next (Enter)">↓</button>' +
      '<button type="button" data-cf-close title="Close (Esc)">✕</button>';
    document.body.appendChild(bar);
    var input = bar.querySelector("input");
    input.addEventListener("input", function () { runSearch(input.value); });
    input.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); setCurrent(idx + (e.shiftKey ? -1 : 1)); }
      else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
    });
    bar.querySelector("[data-cf-next]").addEventListener("click", function () { setCurrent(idx + 1); });
    bar.querySelector("[data-cf-prev]").addEventListener("click", function () { setCurrent(idx - 1); });
    bar.querySelector("[data-cf-close]").addEventListener("click", function () { close(); });
    return bar;
  }

  function show() {
    if (!on) return false;
    ensureBar();
    bar.hidden = false;
    open = true;
    var input = bar.querySelector("input");
    try { input.focus(); input.select(); } catch (e) {}
    if (input && input.value) runSearch(input.value);
    return true;
  }
  function close() {
    if (bar) { bar.hidden = true; }
    open = false;
    clearMarks();
    updateCount();
    var input = bar ? bar.querySelector("input") : null;
    if (input && document.activeElement === input) { try { input.blur(); } catch (e) {} }
    return false;
  }

  function onKey(e) {
    var k = String(e.key || "").toLowerCase();
    var mod = e.ctrlKey || e.metaKey;
    if (mod && !e.shiftKey && !e.altKey && k === "f") {
      if (!on) return;
      if (editable(document.activeElement) && !(document.activeElement && document.activeElement.closest && document.activeElement.closest("#" + BAR_ID))) return;
      e.preventDefault(); e.stopPropagation();
      if (typeof e.stopImmediatePropagation === "function") e.stopImmediatePropagation();
      show();
      return;
    }
    if (k === "escape" && open) {
      var a = document.activeElement;
      if (a && a.closest && a.closest("#" + BAR_ID)) { e.preventDefault(); e.stopPropagation(); close(); }
    }
  }

  ensureStyle();
  window.addEventListener("keydown", onKey, true);

  function set(v) { on = !!v; if (!on) close(); save(); repaint(); return on; }

  function render(box) {
    box.innerHTML =
      '<div class="at-cf">' +
        '<div class="at-row at-row-gap"><b>Chat Find</b>' +
          '<span class="at-chip" data-tone="' + (on ? "ok" : "muted") + '" data-at-cf-chip>' + (on ? "on" : "off") + '</span>' +
          '<span style="flex:1 1 auto"></span>' +
          '<button type="button" class="at-btn at-btn-s" data-at-cf-open>Open find</button>' +
          '<label class="at-switch" title="Ctrl+F in chat"><input type="checkbox" aria-label="Ctrl+F in chat" data-at-cf-on' + (on ? " checked" : "") + ' /><span class="at-switch-track" aria-hidden="true"></span></label>' +
        '</div>' +
        '<div class="at-cf-row"><span class="at-chip" data-tone="muted"><span class="at-kbd">Ctrl</span> + <span class="at-kbd">F</span> find</span>' +
          '<span class="at-chip" data-tone="muted"><span class="at-kbd">Enter</span> next</span>' +
          '<span class="at-chip" data-tone="muted"><span class="at-kbd">Shift</span>+<span class="at-kbd">Enter</span> prev</span>' +
          '<span class="at-chip" data-tone="muted"><span class="at-kbd">Esc</span> close</span></div>' +
        '<div class="at-addon-desc">Find inside the chat: highlights every hit across prompts and replies, counts them, and steps through with Enter. Ignored while typing in a field.</div>' +
      '</div>';
    var cb = box.querySelector("[data-at-cf-on]");
    if (cb) cb.addEventListener("change", function () { set(!!cb.checked); AT.toast("Chat Find " + (on ? "on" : "off")); });
    var ob = box.querySelector("[data-at-cf-open]");
    if (ob) ob.addEventListener("click", function () { show(); });
  }

  var palette = [
    { id: "chatfind.open", title: "Chat Find: Open", subtitle: "Find text in the conversation (Ctrl+F)", keywords: "find search chat ctrl f highlight", icon: "CF", run: function () { show(); } },
    { id: "chatfind.toggle", title: "Chat Find: Toggle", subtitle: "Enable or disable Ctrl+F chat search", keywords: "find search toggle ctrl f", icon: "CF", run: function () { set(!on); AT.toast("Chat Find " + (on ? "on" : "off")); } }
  ];

  AT.chatfind = {
    open: show, close: close, search: runSearch, count: function () { return hits.length; }, index: function () { return idx; },
    next: function () { setCurrent(idx + 1); return idx; }, prev: function () { setCurrent(idx - 1); return idx; },
    enabled: function () { return on; }, isOpen: function () { return open; }, toggle: function () { return set(!on); }
  };

  AT.addons.register({
    id: "chatfind", name: "Chat Find", version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () {
      palette.length = 0; close();
      window.removeEventListener("keydown", onKey, true);
      if (bar) { bar.remove(); bar = null; }
      var el = document.getElementById(STYLE_ID); if (el) el.remove();
    }
  });
})();
