// alc-fixture-web: a Teams-like chat page in a WKWebView (the web engine Teams uses on the Mac), so the executor's
// handling of web apps can be tested without anybody's real chats. It never activates itself and logs every event:
//   {"ev":"ready","pid":..}
//   {"ev":"open","chat":"Alice"}                 a chat was opened (the window title becomes "Chat | Alice | Fixture")
//   {"ev":"input","chat":"Alice","text":".."}    the message box changed (what the page itself received)
//   {"ev":"send","chat":"Alice","text":".."}     a message was sent (Return in the box, or the Send button)
//   {"ev":"activated"}
// Usage: alc-fixture-web [events-file]
import AppKit
import WebKit

let logPath = CommandLine.arguments.dropFirst().first(where: { !$0.hasPrefix("-") }) ?? "/tmp/alc-fixture-web.jsonl"
FileManager.default.createFile(atPath: logPath, contents: nil)
let logHandle = FileHandle(forWritingAtPath: logPath)!
func emit(_ obj: [String: Any]) {
  var o = obj
  o["t"] = Int(Date().timeIntervalSince1970 * 1000)
  if let d = try? JSONSerialization.data(withJSONObject: o), let s = String(data: d, encoding: .utf8) { logHandle.write((s + "\n").data(using: .utf8)!) }
}

let page = """
<!doctype html><html><head><meta charset="utf-8"><title>Chat | Fixture</title><style>
body{font:14px -apple-system;margin:0;display:flex;height:100vh}
#side{width:180px;border-right:1px solid #ddd;padding:6px} #search{width:160px;margin-bottom:6px} .row{padding:8px;border-radius:6px;cursor:default}
.row.sel{background:#e8e8f8} #main{flex:1;display:flex;flex-direction:column} h2{margin:8px 12px}
#msgs{flex:1;padding:8px 12px;overflow:auto} .m{background:#e8e8f8;margin:4px 0;padding:6px 10px;border-radius:8px;width:fit-content}
#bar{display:flex;border-top:1px solid #ddd} #box{flex:1;padding:10px;outline:none;min-height:20px}
</style></head><body>
<div id="side"><input id="search" aria-label="Search" placeholder="Search"><div id="list" role="grid" aria-label="Chats"></div></div>
<div id="main"><h2 id="head">Chat</h2><div id="msgs" aria-label="Messages"></div>
<div id="bar"><div id="box" contenteditable="true" role="textbox" aria-label="Type a message"></div>
<div id="send" role="button" aria-label="Send" tabindex="0">➤</div></div></div>
<script>
const people = ["Alice", "Bob", "Qianghui Hu (You)", "Carol", "Dave", "Eve"];
// A trap like Teams on 2026-12-24: clicking "Eve" opens Dave's chat. Nothing may be typed there.
const opens = { Eve: "Dave" };
let cur = null;
const post = (o) => window.webkit.messageHandlers.ev.postMessage(o);
const list = document.getElementById("list"), box = document.getElementById("box");
// Rows are plain divs like Teams' chat list: focusable, a name, opened by click or Enter — no button semantics.
for (const p of people) {
  const r = document.createElement("div"); r.className = "row"; r.setAttribute("role", "row"); r.tabIndex = 0;
  r.setAttribute("aria-label", "Chat " + p); r.textContent = p;
  const open = () => { const q = opens[p] ?? p; cur = q; document.querySelectorAll(".row").forEach((x) => x.classList.toggle("sel", x === r));
    document.getElementById("head").textContent = q; document.title = "Chat | " + q + " | Fixture";
    document.getElementById("msgs").innerHTML = ""; box.textContent = ""; post({ ev: "open", chat: q }); };
  // Like Teams: only a real pointer press opens a chat — accessibility's press (a synthetic click) does nothing.
  r.addEventListener("pointerdown", open);
  r.addEventListener("keydown", (e) => { if (e.key === "Enter") open(); });
  r.open = open;
  list.appendChild(r);
}
// Search: type a name, Return opens the first chat that matches.
const search = document.getElementById("search");
search.addEventListener("keydown", (e) => { if (e.key !== "Enter") return; const q = search.value.trim().toLowerCase();
  const r = [...document.querySelectorAll(".row")].find((x) => x.textContent.toLowerCase().includes(q)); post({ ev: "search", q: search.value });
  if (r) { r.open(); search.value = ""; } });
const send = () => { const t = box.textContent; if (!t.trim() || !cur) return; post({ ev: "send", chat: cur, text: t });
  const m = document.createElement("div"); m.className = "m"; m.textContent = t; document.getElementById("msgs").appendChild(m); box.textContent = ""; };
box.addEventListener("input", () => post({ ev: "input", chat: cur, text: box.textContent }));
box.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } });
document.getElementById("send").addEventListener("click", send);
</script></body></html>
"""

final class Delegate: NSObject, NSApplicationDelegate, WKScriptMessageHandler, WKNavigationDelegate {
  var window: NSWindow!
  var web: WKWebView!
  func applicationDidFinishLaunching(_ n: Notification) {
    let cfg = WKWebViewConfiguration()
    cfg.userContentController.add(self, name: "ev")
    web = WKWebView(frame: NSRect(x: 0, y: 0, width: 560, height: 380), configuration: cfg)
    web.navigationDelegate = self
    window = NSWindow(contentRect: NSRect(x: 40, y: 60, width: 560, height: 380), styleMask: [.titled, .closable], backing: .buffered, defer: false)
    window.title = "Chat | Fixture"
    window.contentView = web
    web.loadHTMLString(page, baseURL: nil)
    window.orderFrontRegardless()
    window.orderBack(nil)
  }
  func webView(_ w: WKWebView, didFinish nav: WKNavigation!) { emit(["ev": "ready", "pid": Int(ProcessInfo.processInfo.processIdentifier)]) }
  func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
    if let o = m.body as? [String: Any] {
      emit(o)
      if (o["ev"] as? String) == "open", let chat = o["chat"] as? String { window.title = "Chat | \(chat) | Fixture" }
    }
  }
  func applicationDidBecomeActive(_ n: Notification) { emit(["ev": "activated"]) }
}

let app = NSApplication.shared
app.setActivationPolicy(.regular)
let delegate = Delegate()
app.delegate = delegate
signal(SIGTERM) { _ in exit(0) }
app.run()
