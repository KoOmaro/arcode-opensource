/*
 * arcode-testing-addons/codeenhancer.js
 * "Code Enhancer" addon: per-codeblock toolbar (language chip, line numbers
 * toggle, wrap toggle, copy) on every <pre> in the chat and composer.
 * Repaints via MutationObserver with a debounce.
 * State in localStorage["arcode:testing:codeenhancer"] = { on, wrap, lines }.
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var STORE = "arcode:testing:codeenhancer";
  var STYLE_ID = "at-style-codeenhancer";
  var cfg = { on: true, wrap: false, lines: true };
  try {
    var raw = JSON.parse(localStorage.getItem(STORE) || "{}");
    if (raw && typeof raw === "object") {
      if (typeof raw.on === "boolean") cfg.on = raw.on;
      if (typeof raw.wrap === "boolean") cfg.wrap = raw.wrap;
      if (typeof raw.lines === "boolean") cfg.lines = raw.lines;
    }
  } catch (e) {}
  var obs = null;
  var timer = 0;

  function css() {
    return 'html[data-at-codeenhancer="on"] pre.at-ce-pre{position:relative;padding-top:26px !important}' +
      '.at-ce-bar{position:absolute;top:4px;left:6px;right:6px;display:flex;gap:6px;align-items:center;font:10px/1.4 ui-monospace,Consolas,monospace;color:#9fb4d6;pointer-events:auto}' +
      '.at-ce-bar .at-ce-lang{padding:1px 6px;border:1px solid rgba(160,190,255,.25);border-radius:5px;background:rgba(12,18,30,.8);text-transform:uppercase;letter-spacing:.06em}' +
      '.at-ce-bar .at-ce-grow{flex:1 1 auto}' +
      '.at-ce-bar button{border:1px solid rgba(160,190,255,.25);background:rgba(12,18,30,.8);color:#c9d6ee;border-radius:5px;padding:1px 6px;font:inherit;cursor:pointer}' +
      '.at-ce-bar button:hover{border-color:rgba(160,190,255,.6)}' +
      'html[data-at-ce-wrap="on"] pre.at-ce-pre,html[data-at-ce-wrap="on"] pre.at-ce-pre code{white-space:pre-wrap !important;word-break:break-word}' +
      'html[data-at-ce-lines="on"] pre.at-ce-pre code{display:block;counter-reset:at-ce-line}' +
      'html[data-at-ce-lines="on"] pre.at-ce-pre code>span.at-ce-ln{display:block}' +
      'html[data-at-ce-lines="on"] pre.at-ce-pre code>span.at-ce-ln::before{counter-increment:at-ce-line;content:counter(at-ce-line);display:inline-block;width:2.1em;margin-right:10px;text-align:right;color:#5a7599;user-select:none}' +
      '.at-ce-row{display:flex;gap:12px;flex-wrap:wrap;align-items:center;margin-top:6px}';
  }
  function ensureStyle() {
    var el = document.getElementById(STYLE_ID);
    if (!el) { el = document.createElement("style"); el.id = STYLE_ID; (document.head || document.documentElement).appendChild(el); }
    el.textContent = css();
  }
  function save() { try { localStorage.setItem(STORE, JSON.stringify(cfg)); } catch (e) {} }
  function repaint() { var b = document.querySelector('#at-addons-surfaces .at-addon-surface[data-addon="codeenhancer"]'); if (b) render(b); }

  function langOf(pre) {
    var code = pre.querySelector("code");
    var cls = (code && code.className) || pre.className || "";
    var m = /language-([a-z0-9+#_-]+)/i.exec(cls);
    if (m) return m[1].toLowerCase();
    var t = (code || pre).textContent || "";
    if (/^\s*(import|export|const|let|function|=>)/m.test(t)) return "js";
    if (/^\s*(def |class ).*:/m.test(t)) return "py";
    if (/^\s*#include/m.test(t)) return "cpp";
    if (/^\s*(\$ |PS |npm |node )/m.test(t)) return "sh";
    return "code";
  }

  function wrapLines(code) {
    if (!cfg.lines) return;
    if (code.getAttribute("data-at-ce-wrapped") === "1") return;
    var text = code.textContent || "";
    if (!text) return;
    if (/<[a-z][\s\S]*>/i.test(text)) return; // already markup — skip re-splitting
    var parts = text.split(/\n/);
    var frag = document.createDocumentFragment();
    for (var i = 0; i < parts.length; i++) {
      var s = document.createElement("span");
      s.className = "at-ce-ln";
      s.textContent = parts[i] || " ";
      frag.appendChild(s);
      if (i < parts.length - 1) frag.appendChild(document.createTextNode("\n"));
    }
    code.textContent = "";
    code.appendChild(frag);
    code.setAttribute("data-at-ce-wrapped", "1");
  }

  function decorate(pre) {
    if (!pre || pre.closest("#at-addons") || pre.closest("#at-palette-wrap") || pre.closest("#" + "at-wp")) return;
    if (pre.querySelector(":scope > .at-ce-bar")) return;
    pre.classList.add("at-ce-pre");
    var bar = document.createElement("div");
    bar.className = "at-ce-bar";
    bar.innerHTML = '<span class="at-ce-lang">' + langOf(pre) + '</span><span class="at-ce-grow"></span>' +
      '<button type="button" data-at-ce-wrap-btn title="Toggle wrap">wrap</button>' +
      '<button type="button" data-at-ce-lines-btn title="Toggle line numbers">123</button>' +
      '<button type="button" data-at-ce-copy-btn title="Copy code">copy</button>';
    pre.insertBefore(bar, pre.firstChild);
    var code = pre.querySelector("code");
    if (cfg.lines && code) wrapLines(code);
    bar.addEventListener("click", function (e) {
      var b = e.target && e.target.closest ? e.target.closest("button") : null;
      if (!b) return;
      if (b.hasAttribute("data-at-ce-copy-btn")) {
        var text = (code || pre).textContent || "";
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text);
          else { var ta = document.createElement("textarea"); ta.value = text; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove(); }
        } catch (err) {}
        AT.toast("Code copied");
      } else if (b.hasAttribute("data-at-ce-wrap-btn")) {
        setFlag("wrap", !cfg.wrap);
      } else if (b.hasAttribute("data-at-ce-lines-btn")) {
        setFlag("lines", !cfg.lines);
      }
    });
  }

  function scan() {
    if (!cfg.on) return 0;
    var pres = document.querySelectorAll("main pre, [data-component='session-turn'] pre, [data-component='composer'] pre");
    var n = 0;
    for (var i = 0; i < pres.length; i++) { decorate(pres[i]); n++; }
    return n;
  }
  function schedule() { if (timer) return; timer = setTimeout(function () { timer = 0; scan(); }, 350); }

  function applyFlags() {
    if (cfg.on) document.documentElement.setAttribute("data-at-codeenhancer", "on"); else document.documentElement.removeAttribute("data-at-codeenhancer");
    document.documentElement.setAttribute("data-at-ce-wrap", cfg.wrap ? "on" : "off");
    document.documentElement.setAttribute("data-at-ce-lines", cfg.lines ? "on" : "off");
  }

  function setFlag(k, v) {
    cfg[k] = !!v; save(); applyFlags();
    if (k === "lines") {
      var codes = document.querySelectorAll("pre.at-ce-pre code");
      for (var i = 0; i < codes.length; i++) { if (cfg.lines) wrapLines(codes[i]); }
    }
    repaint();
    return cfg[k];
  }
  function set(v) {
    cfg.on = !!v; save(); applyFlags();
    if (cfg.on) { observe(); scan(); } else { stopObserve(); }
    repaint();
    return cfg.on;
  }
  function observe() {
    if (obs) return;
    var main = document.querySelector("main");
    if (!main) return;
    obs = new MutationObserver(schedule);
    obs.observe(main, { childList: true, subtree: true });
  }
  function stopObserve() { if (obs) { try { obs.disconnect(); } catch (e) {} obs = null; } }

  ensureStyle(); applyFlags();
  if (cfg.on) { observe(); scan(); }

  function render(box) {
    box.innerHTML =
      '<div class="at-ce">' +
        '<div class="at-row at-row-gap"><b>Code Enhancer</b>' +
          '<span class="at-chip" data-tone="' + (cfg.on ? "ok" : "muted") + '" data-at-ce-chip>' + (cfg.on ? "on" : "off") + '</span>' +
          '<span style="flex:1 1 auto"></span>' +
          '<button type="button" class="at-btn at-btn-s" data-at-ce-rescan>Rescan</button>' +
          '<label class="at-switch" title="Per-codeblock toolbar"><input type="checkbox" aria-label="Per-codeblock toolbar" data-at-ce-on' + (cfg.on ? " checked" : "") + ' /><span class="at-switch-track" aria-hidden="true"></span></label>' +
        '</div>' +
        '<div class="at-ce-row">' +
          '<label class="at-check"><input type="checkbox" aria-label="wrap lines" data-at-ce-wrap' + (cfg.wrap ? " checked" : "") + ' /> wrap lines</label>' +
          '<label class="at-check"><input type="checkbox" aria-label="line numbers" data-at-ce-lines' + (cfg.lines ? " checked" : "") + ' /> line numbers</label>' +
        '</div>' +
        '<div class="at-addon-desc">Per-codeblock toolbar: language chip, wrap toggle, line numbers, copy. Updates as new blocks render.</div>' +
      '</div>';
    var cb = box.querySelector("[data-at-ce-on]");
    if (cb) cb.addEventListener("change", function () { set(!!cb.checked); AT.toast("Code Enhancer " + (cfg.on ? "on" : "off")); });
    var wp = box.querySelector("[data-at-ce-wrap]");
    if (wp) wp.addEventListener("change", function () { setFlag("wrap", wp.checked); });
    var ln = box.querySelector("[data-at-ce-lines]");
    if (ln) ln.addEventListener("change", function () { setFlag("lines", ln.checked); });
    var rs = box.querySelector("[data-at-ce-rescan]");
    if (rs) rs.addEventListener("click", function () { var n = scan(); AT.toast("Code blocks: " + n); });
  }

  var palette = [
    { id: "codeenhancer.toggle", title: "Code Enhancer: Toggle block toolbar", subtitle: "Language chip, wrap, line numbers, copy", keywords: "code block pre toolbar wrap lines copy", icon: "CE", run: function () { set(!cfg.on); AT.toast("Code Enhancer " + (cfg.on ? "on" : "off")); } },
    { id: "codeenhancer.wrap", title: "Code Enhancer: Toggle wrap", subtitle: "Wrap long code lines", keywords: "code wrap long lines", icon: "CE", run: function () { setFlag("wrap", !cfg.wrap); AT.toast("Code wrap " + (cfg.wrap ? "on" : "off")); } },
    { id: "codeenhancer.lines", title: "Code Enhancer: Toggle line numbers", subtitle: "Gutter line numbers on code blocks", keywords: "code line numbers gutter", icon: "CE", run: function () { setFlag("lines", !cfg.lines); AT.toast("Line numbers " + (cfg.lines ? "on" : "off")); } }
  ];

  AT.codeenhancer = { set: set, setFlag: setFlag, scan: scan, state: function () { return { on: cfg.on, wrap: cfg.wrap, lines: cfg.lines, blocks: document.querySelectorAll("pre.at-ce-pre").length }; } };

  AT.addons.register({
    id: "codeenhancer", name: "Code Enhancer", version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () {
      palette.length = 0; stopObserve();
      document.documentElement.removeAttribute("data-at-codeenhancer");
      document.documentElement.removeAttribute("data-at-ce-wrap");
      document.documentElement.removeAttribute("data-at-ce-lines");
      var bars = document.querySelectorAll(".at-ce-bar"); for (var i = 0; i < bars.length; i++) bars[i].remove();
      var pres = document.querySelectorAll("pre.at-ce-pre"); for (var j = 0; j < pres.length; j++) pres[j].classList.remove("at-ce-pre");
      var el = document.getElementById(STYLE_ID); if (el) el.remove();
    }
  });
})();
