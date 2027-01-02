/*
 * arcode-testing-addons/voicetype.js
 * "Voice Type" addon: speak and the words land in the composer. Uses the
 * Windows System.Speech recognizer through the desktop bridge
 * (window.electron.voiceStart / voiceStop / onVoiceEvent) - same engine
 * family skydive's voice mode drives. A floating mic orb toggles dictation
 * (click) and moves anywhere (drag). Alt+V starts/stops from the keyboard.
 * Interim text shows in a bubble; final phrases are inserted into the
 * composer at the caret end. State in localStorage["arcode:testing:voicetype"].
 */
(function () {
  "use strict";
  var AT = window.ArcodeTesting;
  if (!AT || !AT.addons || typeof AT.addons.register !== "function") return;

  var STORE = "arcode:testing:voicetype";
  var LANG_STORE = "arcode:testing:voicetype.lang";
  var POS_STORE = "arcode:testing:voicetype.pos";
  var STYLE_ID = "at-style-voicetype";
  var ORB_ID = "at-voicetype";
  var ICON = '<svg viewBox="0 0 24 24" width="19" height="19" fill="currentColor" aria-hidden="true">' +
    '<path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2z"/></svg>';

  var on = true;
  try { if (localStorage.getItem(STORE) === "off") on = false; } catch (e) {}
  var lang = "en-US";
  try { lang = localStorage.getItem(LANG_STORE) || "en-US"; } catch (e) {}

  var orb = null;
  var listening = false;
  var starting = false;
  var wantListening = false;
  var interim = "";
  var errText = "";
  var langs = [];
  var bubbleTimer = 0;
  var startTimer = 0;
  var unsubVoice = null;
  var drag = null;
  var suppressClick = false;
  var keyListener = null;
  var resizeListener = null;

  // ------------------------------------------------------------------- css
  function css() {
    return '#' + ORB_ID + '{position:fixed;right:16px;bottom:calc(98px + var(--at-rh-h,0px));width:44px;height:44px;border-radius:50%;' +
        'display:flex;align-items:center;justify-content:center;padding:0;margin:0;cursor:grab;touch-action:none;' +
        'background:rgba(10,14,22,.9);border:1px solid rgba(160,190,255,.3);color:#cfe0ff;' +
        'box-shadow:0 8px 26px rgba(0,0,0,.45);backdrop-filter:blur(10px);z-index:57;' +
        'transition:border-color .18s ease,color .18s ease,box-shadow .18s ease,background-color .18s ease}' +
      '#' + ORB_ID + ':hover{border-color:rgba(160,190,255,.6);color:#fff}' +
      '#' + ORB_ID + ':active{cursor:grabbing}' +
      '#' + ORB_ID + ' .vt-ico{display:flex;align-items:center;justify-content:center;pointer-events:none}' +
      '#' + ORB_ID + '.at-vt-live{border-color:#ff6b7d;color:#fff;background:rgba(48,10,16,.92);' +
        'box-shadow:0 0 0 4px rgba(255,107,125,.18),0 8px 26px rgba(0,0,0,.5)}' +
      '#' + ORB_ID + '.at-vt-live::after{content:"";position:absolute;inset:-6px;border-radius:50%;' +
        'border:1px solid rgba(255,107,125,.55);animation:at-vt-pulse 1.4s ease-out infinite;pointer-events:none}' +
      '#' + ORB_ID + '.at-vt-starting{border-color:#ffcc4d;color:#ffe2a1}' +
      '#' + ORB_ID + '.at-vt-starting::after{content:"";position:absolute;inset:-4px;border-radius:50%;' +
        'border:1px solid rgba(255,204,77,.5);animation:at-vt-pulse 1s ease-out infinite;pointer-events:none}' +
      '@keyframes at-vt-pulse{0%{transform:scale(.92);opacity:.9}100%{transform:scale(1.28);opacity:0}}' +
      '#' + ORB_ID + '.at-vt-err{border-color:#ff6b7d;color:#ffd0d6}' +
      '#' + ORB_ID + ' .vt-bubble{position:absolute;right:52px;top:50%;transform:translateY(-50%);max-width:280px;width:max-content;' +
        'padding:6px 10px;border-radius:10px;background:rgba(10,14,22,.94);border:1px solid rgba(160,190,255,.25);color:#e6edf7;' +
        'font:12px/1.35 "Segoe UI",Roboto,sans-serif;text-align:left;white-space:normal;' +
        'opacity:0;visibility:hidden;transition:opacity .15s ease;pointer-events:none;z-index:2}' +
      '#' + ORB_ID + ' .vt-bubble.on{opacity:1;visibility:visible}' +
      '#' + ORB_ID + ' .vt-bubble[data-kind="error"]{border-color:rgba(255,107,125,.55);color:#ffd0d6}' +
      '#' + ORB_ID + '.at-vt-flip .vt-bubble{right:auto;left:52px}' +
      '.at-vt-row{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:6px}' +
      '.at-vt-btn{height:28px;padding:0 10px;border-radius:8px;border:1px solid var(--at-border-soft);' +
        'background:color-mix(in srgb,var(--at-bg) 72%,transparent);color:var(--at-text);font:inherit;font-size:12px;cursor:pointer}' +
      '.at-vt-btn:hover{border-color:var(--at-border);background:color-mix(in srgb,var(--at-bg-2) 88%,transparent)}' +
      '.at-vt-sel{height:28px;padding:0 8px;border-radius:8px;border:1px solid var(--at-border-soft);' +
        'background:var(--at-bg-solid);color:var(--at-text);font:inherit;font-size:12px}';
  }
  function ensureStyle() {
    var el = document.getElementById(STYLE_ID);
    if (!el) { el = document.createElement("style"); el.id = STYLE_ID; (document.head || document.documentElement).appendChild(el); }
    el.textContent = css();
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function bridge() {
    var el = window.electron;
    if (el && typeof el.voiceStart === "function") return el;
    var nested = el && el.arcode;
    return nested && typeof nested.voiceStart === "function" ? nested : null;
  }
  function save() { try { localStorage.setItem(STORE, on ? "on" : "off"); } catch (e) {} }
  function saveLang() { try { localStorage.setItem(LANG_STORE, lang); } catch (e) {} }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  // ------------------------------------------------------------------ bubble
  function bubbleEl() { return orb ? orb.querySelector(".vt-bubble") : null; }
  function showBubble(text, kind) {
    var b = bubbleEl();
    if (!b) return;
    clearTimeout(bubbleTimer);
    b.textContent = String(text == null ? "" : text);
    b.setAttribute("data-kind", kind || "info");
    if (!b.textContent) { b.classList.remove("on"); return; }
    b.classList.add("on");
    if (orb) orb.classList.toggle("at-vt-flip", orb.getBoundingClientRect().left < 320);
    if (kind === "interim") return;
    var len = b.textContent.length;
    var ms = kind === "error" ? clamp(len * 110, 3500, 9000) : clamp(len * 70, 1400, 4000);
    bubbleTimer = setTimeout(function () { b.classList.remove("on"); }, ms);
  }
  function clearBubbleSoon(ms) {
    var b = bubbleEl();
    if (!b) return;
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(function () { b.classList.remove("on"); }, ms || 700);
  }
  function clearBubbleNow() {
    clearTimeout(bubbleTimer);
    var b = bubbleEl();
    if (b) b.classList.remove("on");
  }

  // ------------------------------------------------------------------ orb
  function loadPos() {
    try {
      var raw = localStorage.getItem(POS_STORE);
      if (!raw) return null;
      var p = JSON.parse(raw);
      if (p && typeof p.x === "number" && typeof p.y === "number") return p;
    } catch (e) {}
    return null;
  }
  function savePos() {
    if (!orb) return;
    var r = orb.getBoundingClientRect();
    try { localStorage.setItem(POS_STORE, JSON.stringify({ x: Math.round(r.left), y: Math.round(r.top) })); } catch (e) {}
  }
  function applySavedPos() {
    if (!orb) return;
    var p = loadPos();
    if (!p) return;
    var size = orb.offsetWidth || 44;
    var x = clamp(p.x, 6, Math.max(6, window.innerWidth - size - 6));
    var y = clamp(p.y, 6, Math.max(6, window.innerHeight - size - 6));
    orb.style.left = x + "px";
    orb.style.top = y + "px";
    orb.style.right = "auto";
    orb.style.bottom = "auto";
    orb.classList.toggle("at-vt-flip", x < 320);
  }
  function placeAt(x, y) {
    if (!orb) return;
    var size = orb.offsetWidth || 44;
    x = clamp(x, 6, Math.max(6, window.innerWidth - size - 6));
    y = clamp(y, 6, Math.max(6, window.innerHeight - size - 6));
    orb.style.left = x + "px";
    orb.style.top = y + "px";
    orb.style.right = "auto";
    orb.style.bottom = "auto";
    orb.classList.toggle("at-vt-flip", x < 320);
  }
  function onPointerDown(e) {
    if (e.button !== 0 || !orb) return;
    var r = orb.getBoundingClientRect();
    drag = { id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top, moved: false, sx: e.clientX, sy: e.clientY };
    try { orb.setPointerCapture(e.pointerId); } catch (err) {}
  }
  function onPointerMove(e) {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved && Math.abs(e.clientX - drag.sx) + Math.abs(e.clientY - drag.sy) < 5) return;
    drag.moved = true;
    placeAt(e.clientX - drag.dx, e.clientY - drag.dy);
  }
  function onPointerUp(e) {
    if (!drag || e.pointerId !== drag.id) return;
    if (drag.moved) {
      savePos();
      suppressClick = true;
      setTimeout(function () { suppressClick = false; }, 60);
    }
    drag = null;
  }
  function onResize() {
    if (!orb) return;
    if (orb.style.left && orb.style.top) {
      var r = orb.getBoundingClientRect();
      placeAt(r.left, r.top);
    }
  }

  function buildOrb() {
    if (orb || !on || !document.body) return;
    ensureStyle();
    orb = document.createElement("button");
    orb.type = "button";
    orb.id = ORB_ID;
    orb.setAttribute("aria-label", "Voice type: start dictation");
    orb.title = "Voice type — click to dictate, drag to move (Alt+V)";
    orb.innerHTML = '<span class="vt-ico">' + ICON + '</span><span class="vt-bubble" aria-live="polite"></span>';
    document.body.appendChild(orb);
    orb.addEventListener("click", function () { if (suppressClick) return; toggleDictation(); });
    orb.addEventListener("pointerdown", onPointerDown);
    orb.addEventListener("pointermove", onPointerMove);
    orb.addEventListener("pointerup", onPointerUp);
    orb.addEventListener("pointercancel", onPointerUp);
    applySavedPos();
    refreshOrb();
  }
  function destroyOrb() {
    clearTimeout(bubbleTimer);
    if (orb) { orb.remove(); orb = null; }
  }
  function refreshOrb() {
    if (!orb) return;
    orb.classList.toggle("at-vt-live", listening);
    orb.classList.toggle("at-vt-starting", starting && !listening);
    orb.classList.toggle("at-vt-err", !listening && !starting && !!errText);
    orb.setAttribute("data-state", listening ? "listening" : starting ? "starting" : errText ? "error" : "idle");
    orb.setAttribute("aria-label", listening ? "Voice type: stop dictation" : "Voice type: start dictation");
  }

  // ------------------------------------------------------------------ status
  function langList() {
    var out = [];
    for (var i = 0; i < langs.length; i++) if (langs[i] && out.indexOf(langs[i]) < 0) out.push(langs[i]);
    if (lang && out.indexOf(lang) < 0) out.push(lang);
    if (!out.length) out.push("en-US");
    return out;
  }
  function statusText() {
    if (!on) return "Off. Toggle on to bring the mic orb back.";
    if (listening) return "Listening (" + lang + ") — speak; final phrases drop into the composer.";
    if (starting) return "Starting the Windows speech recognizer…";
    if (errText) return "Error: " + errText;
    return "Idle — click the mic orb, the Start button, or press Alt+V.";
  }
  function syncLangOptions() {
    var list = langList();
    var sels = document.querySelectorAll('select[data-at-vt-lang]');
    for (var i = 0; i < sels.length; i++) {
      var sel = sels[i];
      var html = "";
      for (var j = 0; j < list.length; j++) {
        html += '<option value="' + esc(list[j]) + '"' + (list[j] === lang ? " selected" : "") + '>' + esc(list[j]) + '</option>';
      }
      sel.innerHTML = html;
      sel.value = lang;
    }
  }
  function refreshUi() {
    refreshOrb();
    var chip = document.querySelector('#at-addons-surfaces [data-at-vt-chip]');
    if (chip) {
      chip.textContent = listening ? "listening" : starting ? "starting" : errText ? "error" : on ? "ready" : "off";
      chip.setAttribute("data-tone", listening ? "ok" : errText ? "bad" : "muted");
    }
    var st = document.querySelector('#at-addons-surfaces [data-at-vt-status]');
    if (st) st.textContent = statusText();
    var btn = document.querySelector('#at-addons-surfaces [data-at-vt-btn]');
    if (btn) btn.textContent = (listening || starting) ? "Stop dictation" : "Start dictation";
    var cb = document.querySelector('#at-addons-surfaces [data-at-vt-on]');
    if (cb && cb.checked !== !!on) cb.checked = !!on;
    syncLangOptions();
  }
  function probeStatus() {
    var el = bridge();
    if (!el || typeof el.voiceStatus !== "function") return;
    try {
      Promise.resolve(el.voiceStatus()).then(function (st) {
        if (!st) return;
        if (Array.isArray(st.langs) && st.langs.length) { langs = st.langs.slice(); syncLangOptions(); }
      }).catch(function () {});
    } catch (e) {}
  }

  // ------------------------------------------------------------------ dictation
  function cleanTranscript(raw) {
    return String(raw == null ? "" : raw).replace(/\s+/g, " ").trim();
  }
  function appendToComposer(text) {
    try {
      if (!AT.composer || typeof AT.composer.insert !== "function") return;
      var cur = typeof AT.composer.text === "function" ? (AT.composer.text() || "") : "";
      var sep = cur && !/\s$/.test(cur) ? " " : "";
      AT.composer.insert(sep + text);
    } catch (e) {}
  }
  function clearStartTimer() { if (startTimer) { clearTimeout(startTimer); startTimer = 0; } }
  function failStart(message) {
    clearStartTimer();
    wantListening = false;
    starting = false;
    listening = false;
    errText = String(message || "Speech recognizer failed");
    showBubble(errText, "error");
    try { AT.toast("Voice Type: " + errText); } catch (e) {}
    refreshUi();
  }
  function clearErr() {
    if (!errText) return;
    errText = "";
    refreshUi();
  }

  function startDictation() {
    if (!on) { try { AT.toast("Voice Type is off"); } catch (e) {} return false; }
    if (listening || starting) return true;
    var el = bridge();
    if (!el) {
      errText = "Voice bridge not loaded (desktop bridge missing)";
      showBubble(errText, "error");
      try { AT.toast("Voice Type: " + errText); } catch (e) {}
      refreshUi();
      return false;
    }
    clearErr();
    wantListening = true;
    starting = true;
    interim = "";
    showBubble("Starting microphone…", "info");
    refreshUi();
    clearStartTimer();
    startTimer = setTimeout(function () {
      if (starting && !listening) failStart("Recognizer timed out — no answer from the speech worker");
    }, 10000);
    try {
      Promise.resolve(el.voiceStart({ lang: lang })).then(function (res) {
        if (res && Array.isArray(res.langs) && res.langs.length) { langs = res.langs.slice(); syncLangOptions(); }
        if (res && res.ok === false) { failStart(res.error || "Speech recognizer failed"); return; }
        if (!res || res.ok !== true) { failStart("Speech bridge did not answer"); }
      }).catch(function (err) {
        failStart(String((err && err.message) || err || "Speech bridge failed"));
      });
    } catch (err) {
      failStart(String((err && err.message) || err));
    }
    return true;
  }

  function stopDictation() {
    wantListening = false;
    clearStartTimer();
    var el = bridge();
    if (el && typeof el.voiceStop === "function") {
      try { Promise.resolve(el.voiceStop()).catch(function () {}); } catch (e) {}
    }
    var wasActive = listening || starting;
    starting = false;
    listening = false;
    interim = "";
    clearBubbleNow();
    refreshUi();
    return wasActive;
  }

  function toggleDictation() {
    if (listening || starting) { stopDictation(); return false; }
    startDictation();
    return true;
  }

  function onEvent(msg) {
    if (!msg || typeof msg !== "object") return;
    switch (msg.type) {
      case "ready":
        if (Array.isArray(msg.langs) && msg.langs.length) { langs = msg.langs.slice(); syncLangOptions(); }
        break;
      case "started":
        clearStartTimer();
        starting = false;
        listening = true;
        wantListening = true;
        interim = "";
        if (msg.lang) { lang = String(msg.lang); saveLang(); }
        errText = "";
        showBubble("Listening…", "interim");
        refreshUi();
        break;
      case "interim":
        if (!listening && !starting) break;
        interim = String(msg.text || "");
        showBubble(interim || "Listening…", "interim");
        break;
      case "final": {
        var text = cleanTranscript(msg.text);
        if (text) appendToComposer(text);
        interim = "";
        showBubble(listening ? "Listening…" : text || "Listening…", "interim");
        if (!listening) clearBubbleSoon(800);
        break;
      }
      case "rejected":
        break;
      case "level":
        if (orb && listening) {
          var lv = clamp(Number(msg.level) || 0, 0, 100);
          orb.style.setProperty("--vt-level", String(lv));
        }
        break;
      case "completed":
        listening = false;
        starting = false;
        interim = "";
        if (wantListening && on) {
          clearBubbleSoon(400);
          setTimeout(function () {
            if (wantListening && on && !listening && !starting) {
              starting = true;
              refreshUi();
              var el = bridge();
              if (el) {
                try { Promise.resolve(el.voiceStart({ lang: lang })).catch(function () {}); } catch (e) {}
              }
            }
          }, 250);
        } else {
          clearBubbleNow();
          refreshUi();
        }
        break;
      case "stopped":
        clearStartTimer();
        listening = false;
        starting = false;
        interim = "";
        if (!wantListening) clearBubbleNow();
        refreshUi();
        break;
      case "error":
        failStart(msg.message || "Speech recognizer error");
        break;
      case "worker-exit":
        if (listening || starting || wantListening) {
          failStart(msg.message || ("Speech worker exited" + (msg.code != null ? " (" + msg.code + ")" : "")));
        }
        refreshUi();
        break;
      default:
        break;
    }
  }

  // ------------------------------------------------------------------ panel
  function render(box) {
    var chipText = listening ? "listening" : starting ? "starting" : errText ? "error" : on ? "ready" : "off";
    var opts = "";
    var list = langList();
    for (var i = 0; i < list.length; i++) {
      opts += '<option value="' + esc(list[i]) + '"' + (list[i] === lang ? " selected" : "") + '>' + esc(list[i]) + '</option>';
    }
    box.innerHTML =
      '<div class="at-vt">' +
        '<div class="at-row at-row-gap"><b>Voice Type</b>' +
          '<span class="at-chip" data-tone="' + (listening ? "ok" : errText ? "bad" : "muted") + '" data-at-vt-chip>' + chipText + '</span>' +
          '<span style="flex:1 1 auto"></span>' +
          '<label class="at-switch" title="Show the mic orb"><input type="checkbox" aria-label="Show the mic orb" data-at-vt-on' + (on ? " checked" : "") + ' /><span class="at-switch-track" aria-hidden="true"></span></label>' +
        '</div>' +
        '<div class="at-vt-row">' +
          '<button type="button" class="at-vt-btn" data-at-vt-btn>' + ((listening || starting) ? "Stop dictation" : "Start dictation") + '</button>' +
          '<select class="at-vt-sel" data-at-vt-lang title="Windows recognizer language">' + opts + '</select>' +
          '<button type="button" class="at-vt-btn" data-at-vt-reset title="Snap the mic orb back to the default corner">Reset orb position</button>' +
        '</div>' +
        '<div class="at-addon-desc" data-at-vt-status>' + esc(statusText()) + '</div>' +
        '<div class="at-addon-desc">Speak and the words land in the composer. Windows System.Speech dictation via the desktop bridge; interim text shows in the bubble beside the orb, final phrases insert into the prompt box. Click the orb to start or stop, drag it anywhere, Alt+V toggles from the keyboard.</div>' +
      '</div>';
    var cb = box.querySelector("[data-at-vt-on]");
    if (cb) cb.addEventListener("change", function () { set(!!cb.checked); AT.toast("Voice Type " + (on ? "on" : "off")); });
    var btn = box.querySelector("[data-at-vt-btn]");
    if (btn) btn.addEventListener("click", function () { toggleDictation(); });
    var sel = box.querySelector("[data-at-vt-lang]");
    if (sel) sel.addEventListener("change", function () {
      lang = sel.value || "en-US";
      saveLang();
      syncLangOptions();
      refreshUi();
      AT.toast("Voice language: " + lang);
      if (listening || starting) {
        stopDictation();
        setTimeout(function () { if (on) startDictation(); }, 220);
      }
    });
    var reset = box.querySelector("[data-at-vt-reset]");
    if (reset) reset.addEventListener("click", function () {
      try { localStorage.removeItem(POS_STORE); } catch (e) {}
      if (orb) {
        orb.style.left = ""; orb.style.top = ""; orb.style.right = ""; orb.style.bottom = "";
        orb.classList.remove("at-vt-flip");
      }
      AT.toast("Mic orb reset");
    });
    probeStatus();
    syncLangOptions();
  }

  // ------------------------------------------------------------------ lifecycle
  function set(v) {
    on = !!v;
    save();
    if (on) {
      ensureStyle();
      buildOrb();
      probeStatus();
    } else {
      wantListening = false;
      stopDictation();
      errText = "";
      destroyOrb();
    }
    refreshUi();
    return on;
  }

  function onKeyDown(e) {
    if (!on || !e || e.ctrlKey || e.metaKey || e.shiftKey || !e.altKey) return;
    if (e.code === "KeyV" || String(e.key).toLowerCase() === "v") {
      e.preventDefault();
      e.stopPropagation();
      toggleDictation();
    }
  }

  function init() {
    ensureStyle();
    if (on) buildOrb();
    var el = bridge();
    if (el && typeof el.onVoiceEvent === "function") {
      try { unsubVoice = el.onVoiceEvent(onEvent); } catch (e) { unsubVoice = null; }
    }
    keyListener = onKeyDown;
    window.addEventListener("keydown", keyListener, true);
    resizeListener = function () { onResize(); };
    window.addEventListener("resize", resizeListener);
    probeStatus();
  }

  var palette = [
    { id: "voicetype.toggle", title: "Voice Type: Start or stop dictation", subtitle: "Speak and the words drop into the composer", keywords: "voice type dictation speech microphone mic transcribe talk speak listen type by voice", icon: "VT", run: function () { if (!on) { set(true); AT.toast("Voice Type on"); } toggleDictation(); } },
    { id: "voicetype.lang", title: "Voice Type: Cycle language", subtitle: "Switch the Windows recognizer language", keywords: "voice language locale dialect speech recognizer", icon: "VT", run: function () {
        var list = langList();
        if (list.length < 2) { AT.toast("Voice Type language: " + lang + " (only one installed)"); return; }
        var i = list.indexOf(lang);
        lang = list[(i + 1) % list.length];
        saveLang();
        syncLangOptions();
        refreshUi();
        AT.toast("Voice language: " + lang);
        if (listening || starting) { stopDictation(); setTimeout(function () { if (on) startDictation(); }, 220); }
      }
    }
  ];

  AT.voicetype = {
    set: set,
    enabled: function () { return on; },
    toggle: function () { return set(!on); },
    start: startDictation,
    stop: stopDictation,
    toggleDictation: toggleDictation,
    listening: function () { return listening; },
    lang: function () { return lang; },
    langs: langList,
    state: function () { return { on: on, listening: listening, starting: starting, lang: lang, langs: langList(), interim: interim, error: errText }; }
  };

  init();

  AT.addons.register({
    id: "voicetype", name: "Voice Type", version: "1.0.0",
    slots: { render: render, palette: palette },
    dispose: function () {
      palette.length = 0;
      try { if (unsubVoice) unsubVoice(); } catch (e) {}
      unsubVoice = null;
      if (keyListener) { window.removeEventListener("keydown", keyListener, true); keyListener = null; }
      if (resizeListener) { window.removeEventListener("resize", resizeListener); resizeListener = null; }
      wantListening = false;
      var el = bridge();
      if (el && typeof el.voiceStop === "function" && (listening || starting)) {
        try { Promise.resolve(el.voiceStop()).catch(function () {}); } catch (e) {}
      }
      listening = false; starting = false;
      clearStartTimer();
      destroyOrb();
      var st = document.getElementById(STYLE_ID); if (st) st.remove();
    }
  });
})();
