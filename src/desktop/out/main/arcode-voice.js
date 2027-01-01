// Arcode: Windows speech-to-text bridge for the Voice Type addon.
// Spawns a hidden PowerShell 5.1 worker that runs System.Speech freeform
// dictation, then streams interim/final results to the renderer as
// "arcode:voice-event" messages. Lazy: nothing starts until the renderer asks.
import { app, BrowserWindow, ipcMain } from "electron";
import { spawn } from "node:child_process";

const READY_TIMEOUT_MS = 25000;

const WORKER_SCRIPT = String.raw`
$ProgressPreference = 'SilentlyContinue'
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
[Console]::InputEncoding  = New-Object System.Text.UTF8Encoding($false)
Add-Type -AssemblyName System.Speech
$code = @'
using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Globalization;
using System.Speech.Recognition;
using System.Text;
using System.Threading;

public static class ArcodeVoiceWorker {
  static readonly object outLock = new object();
  static readonly ConcurrentQueue<string> queue = new ConcurrentQueue<string>();
  static SpeechRecognitionEngine engine;
  static Timer pump;
  static DateTime lastLevel = DateTime.MinValue;

  static string Q(string s) {
    if (s == null) s = "";
    StringBuilder sb = new StringBuilder();
    sb.Append('"');
    foreach (char c in s) {
      switch (c) {
        case '"': sb.Append("\\\""); break;
        case '\\': sb.Append("\\\\"); break;
        case '\n': sb.Append("\\n"); break;
        case '\r': sb.Append("\\r"); break;
        case '\t': sb.Append("\\t"); break;
        default:
          if (c < 32) sb.Append("\\u" + ((int)c).ToString("x4")); else sb.Append(c);
          break;
      }
    }
    sb.Append('"');
    return sb.ToString();
  }

  public static void Emit(string json) {
    lock (outLock) {
      Console.Out.WriteLine(json);
      Console.Out.Flush();
    }
  }

  public static string ReadyJson() {
    List<string> langs = new List<string>();
    try {
      foreach (RecognizerInfo ri in SpeechRecognitionEngine.InstalledRecognizers()) langs.Add(Q(ri.Culture.Name));
    } catch (Exception ex) {
      return "{\"type\":\"ready\",\"langs\":[],\"error\":" + Q(ex.Message) + "}";
    }
    return "{\"type\":\"ready\",\"langs\":[" + string.Join(",", langs.ToArray()) + "]}";
  }

  static string Fmt(double d) { return d.ToString("0.###", CultureInfo.InvariantCulture); }

  static void Enqueue(string s) { queue.Enqueue(s); }

  static void OnHypothesized(object sender, SpeechHypothesizedEventArgs e) {
    if (e.Result == null) return;
    Enqueue("{\"type\":\"interim\",\"text\":" + Q(e.Result.Text) + ",\"confidence\":" + Fmt(e.Result.Confidence) + "}");
  }

  static void OnRecognized(object sender, SpeechRecognizedEventArgs e) {
    if (e.Result == null) return;
    Enqueue("{\"type\":\"final\",\"text\":" + Q(e.Result.Text) + ",\"confidence\":" + Fmt(e.Result.Confidence) + "}");
  }

  static void OnRejected(object sender, SpeechRecognitionRejectedEventArgs e) {
    Enqueue("{\"type\":\"rejected\"}");
  }

  static void OnLevel(object sender, AudioLevelUpdatedEventArgs e) {
    DateTime now = DateTime.UtcNow;
    if (lastLevel != DateTime.MinValue && (now - lastLevel).TotalMilliseconds < 70) return;
    lastLevel = now;
    Enqueue("{\"type\":\"level\",\"level\":" + e.AudioLevel.ToString(CultureInfo.InvariantCulture) + "}");
  }

  static void OnCompleted(object sender, RecognizeCompletedEventArgs e) {
    if (e.Error != null) Enqueue("{\"type\":\"error\",\"message\":" + Q(e.Error.Message) + "}");
    else if (e.Cancelled) Enqueue("{\"type\":\"stopped\"}");
    else Enqueue("{\"type\":\"completed\"}");
  }

  static void PumpTick(object state) {
    string line;
    while (queue.TryDequeue(out line)) { Emit(line); }
  }

  static void StopInternal() {
    try {
      if (engine != null) {
        engine.SpeechHypothesized -= OnHypothesized;
        engine.SpeechRecognized -= OnRecognized;
        engine.SpeechRecognitionRejected -= OnRejected;
        engine.AudioLevelUpdated -= OnLevel;
        engine.RecognizeCompleted -= OnCompleted;
        try { engine.RecognizeAsyncCancel(); } catch {}
        try { engine.Dispose(); } catch {}
        engine = null;
      }
    } catch {}
    try { if (pump != null) { pump.Dispose(); pump = null; } } catch {}
  }

  public static void Start(string culture) {
    try {
      StopInternal();
      string stale;
      while (queue.TryDequeue(out stale)) {}
      RecognizerInfo ri = null;
      CultureInfo want = null;
      if (!string.IsNullOrEmpty(culture)) {
        try { want = new CultureInfo(culture); } catch { want = null; }
      }
      foreach (RecognizerInfo x in SpeechRecognitionEngine.InstalledRecognizers()) {
        if (want != null && string.Equals(x.Culture.Name, want.Name, StringComparison.OrdinalIgnoreCase)) { ri = x; break; }
        if (want == null && ri == null) ri = x;
      }
      if (ri == null) {
        foreach (RecognizerInfo x in SpeechRecognitionEngine.InstalledRecognizers()) { if (ri == null) ri = x; }
      }
      if (ri == null) {
        Emit("{\"type\":\"error\",\"message\":\"No Windows speech recognizer is installed. Add a speech language pack in Windows Settings.\"}");
        return;
      }
      engine = new SpeechRecognitionEngine(ri);
      engine.LoadGrammar(new DictationGrammar());
      engine.SetInputToDefaultAudioDevice();
      engine.SpeechHypothesized += OnHypothesized;
      engine.SpeechRecognized += OnRecognized;
      engine.SpeechRecognitionRejected += OnRejected;
      engine.AudioLevelUpdated += OnLevel;
      engine.RecognizeCompleted += OnCompleted;
      pump = new Timer(PumpTick, null, 0, 40);
      engine.RecognizeAsync(RecognizeMode.Multiple);
      Emit("{\"type\":\"started\",\"lang\":" + Q(ri.Culture.Name) + "}");
    } catch (Exception ex) {
      StopInternal();
      Emit("{\"type\":\"error\",\"message\":" + Q(ex.Message) + "}");
    }
  }

  public static void Stop() {
    StopInternal();
    string stale;
    while (queue.TryDequeue(out stale)) {}
    Emit("{\"type\":\"stopped\"}");
  }
}
'@
try {
  Add-Type -TypeDefinition $code -ReferencedAssemblies 'System.Speech'
} catch {
  $msg = ($_.Exception.Message -replace '\\', '/' -replace '"', "'" -replace '[\r\n]+', ' ')
  [Console]::Out.WriteLine('{"type":"error","message":"Speech worker compile failed: ' + $msg + '"}')
  [Console]::Out.Flush()
  exit 1
}
[ArcodeVoiceWorker]::Emit([ArcodeVoiceWorker]::ReadyJson())
while ($true) {
  $line = [Console]::In.ReadLine()
  if ($null -eq $line) { break }
  $line = $line.Trim()
  if ($line.Length -eq 0) { continue }
  if ($line -eq 'quit') { [ArcodeVoiceWorker]::Stop(); break }
  if ($line -eq 'stop') { [ArcodeVoiceWorker]::Stop(); continue }
  if ($line.StartsWith('start')) {
    $lang = ''
    if ($line.Length -gt 5) { $lang = $line.Substring(5).Trim() }
    [ArcodeVoiceWorker]::Start($lang)
    continue
  }
  [ArcodeVoiceWorker]::Emit('{"type":"error","message":"unknown worker command"}')
}
`;

let worker = null;
let workerReady = false;
let listening = false;
let lastStart = "en-US";
let lastStderr = "";
let readyLangs = [];
let waiters = [];

function settleWaiters(err) {
  const list = waiters;
  waiters = [];
  for (const w of list) {
    clearTimeout(w.timer);
    if (err) w.reject(err);
    else w.resolve(readyLangs.slice());
  }
}

function broadcast(payload) {
  try {
    for (const win of BrowserWindow.getAllWindows()) {
      if (win && !win.isDestroyed()) {
        try { win.webContents.send("arcode:voice-event", payload); } catch {}
      }
    }
  } catch {}
}

function handleLine(line) {
  const s = String(line || "").trim();
  if (!s) return;
  let msg = null;
  try { msg = JSON.parse(s); } catch { return; }
  if (!msg || typeof msg !== "object") return;
  if (msg.type === "ready") {
    workerReady = true;
    if (Array.isArray(msg.langs)) readyLangs = msg.langs.filter((x) => typeof x === "string" && x);
    settleWaiters(null);
  } else if (msg.type === "started") {
    listening = true;
  } else if (msg.type === "stopped" || msg.type === "completed") {
    listening = false;
  } else if (msg.type === "error") {
    listening = false;
  }
  broadcast(msg);
}

function startWorker() {
  lastStderr = "";
  const encoded = Buffer.from(WORKER_SCRIPT, "utf16le").toString("base64");
  let child = null;
  try {
    child = spawn("powershell.exe", [
      "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", encoded
    ], { windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
  } catch (err) {
    const message = "Could not start PowerShell: " + String((err && err.message) || err);
    settleWaiters(new Error(message));
    broadcast({ type: "error", message });
    return;
  }
  worker = child;
  workerReady = false;
  listening = false;
  let buf = "";
  child.stdout.on("data", (chunk) => {
    buf += chunk.toString("utf8");
    let idx = -1;
    while ((idx = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, idx).replace(/\r$/, "");
      buf = buf.slice(idx + 1);
      handleLine(line);
    }
    if (buf.length > 400000) buf = "";
  });
  child.stderr.on("data", (chunk) => {
    const s = chunk.toString("utf8").trim();
    if (s) lastStderr = s.slice(0, 500);
  });
  child.on("error", (err) => {
    if (worker === child) worker = null;
    workerReady = false;
    listening = false;
    const message = "Speech worker failed: " + String((err && err.message) || err);
    settleWaiters(new Error(message));
    broadcast({ type: "error", message });
  });
  child.on("exit", (code) => {
    if (worker !== child) return;
    worker = null;
    workerReady = false;
    listening = false;
    const message = lastStderr || ("Speech worker exited" + (code != null ? " (" + code + ")" : ""));
    lastStderr = "";
    settleWaiters(new Error(message));
    broadcast({ type: "worker-exit", code: code == null ? -1 : code, message });
  });
}

function ensureWorker() {
  if (worker && workerReady && worker.exitCode === null) return Promise.resolve(readyLangs.slice());
  if (!worker || worker.exitCode !== null) startWorker();
  return new Promise((resolve, reject) => {
    const waiter = { resolve, reject, timer: null };
    waiter.timer = setTimeout(() => {
      waiters = waiters.filter((w) => w !== waiter);
      try { if (worker) worker.kill(); } catch {}
      reject(new Error(lastStderr || "Speech recognizer did not start in time"));
    }, READY_TIMEOUT_MS);
    waiters.push(waiter);
  });
}

function writeCmd(cmd) {
  if (!worker || !worker.stdin || worker.stdin.destroyed) return false;
  try { worker.stdin.write(cmd + "\n"); return true; } catch { return false; }
}

ipcMain.handle("arcode:voice-start", async (_evt, opts) => {
  if (process.platform !== "win32") return { ok: false, error: "Voice typing is only available on Windows." };
  const reqLang = opts && typeof opts.lang === "string" && opts.lang.trim() ? opts.lang.trim().slice(0, 32) : lastStart;
  lastStart = reqLang || "en-US";
  try {
    const langs = await ensureWorker();
    if (!writeCmd("start " + lastStart)) throw new Error("Speech worker is not accepting commands");
    return { ok: true, lang: lastStart, langs };
  } catch (err) {
    const message = String((err && err.message) || err || "Speech bridge failed");
    broadcast({ type: "error", message });
    return { ok: false, error: message };
  }
});

ipcMain.handle("arcode:voice-stop", async () => {
  if (worker && workerReady) writeCmd("stop");
  listening = false;
  return { ok: true };
});

ipcMain.handle("arcode:voice-status", async () => ({
  ok: true,
  platform: process.platform,
  worker: !!(worker && worker.exitCode === null),
  ready: workerReady,
  listening,
  langs: readyLangs.slice(),
  lastLang: lastStart
}));

app.on("will-quit", () => {
  try {
    if (worker) {
      try { worker.stdin.write("quit\n"); worker.stdin.end(); } catch {}
      try { worker.kill(); } catch {}
      worker = null;
    }
  } catch {}
});
