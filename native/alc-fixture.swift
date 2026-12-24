// alc-fixture: a small test app for Skydive's executor, so tests do not use the owner's own apps.
// It never activates itself, opens one small window in the bottom-left corner behind other windows,
// and writes every event to a JSON-lines file, so a test can tell exactly what happened:
//   {"ev":"ready","pid":..}            the window is up
//   {"ev":"activated"}                 the app was brought to the front (background mode must never cause this)
//   {"ev":"press","name":"发送"}        a button was pressed
//   {"ev":"submit","value":".."}        return in the search field
//   {"ev":"search","value":".."}        the field's text changed (debounced by AppKit: one per edit)
//   {"ev":"password","len":3}           the password field changed (length only)
//   {"ev":"key","key":"..","mods":[..]} a key reached the window
//   {"ev":"scroll","y":..}              the long text scrolled
// Usage: alc-fixture [events-file] [--visible]
import AppKit

let logPath = CommandLine.arguments.dropFirst().first(where: { !$0.hasPrefix("--") && !$0.hasPrefix("-psn") }) ?? "/tmp/alc-fixture-events.jsonl"
FileManager.default.createFile(atPath: logPath, contents: nil)
let logHandle = FileHandle(forWritingAtPath: logPath)!

func emit(_ obj: [String: Any]) {
  var o = obj
  o["t"] = Int(Date().timeIntervalSince1970 * 1000)
  if let d = try? JSONSerialization.data(withJSONObject: o), let s = String(data: d, encoding: .utf8) {
    logHandle.write((s + "\n").data(using: .utf8)!)
  }
}

final class Delegate: NSObject, NSApplicationDelegate {
  var window: NSWindow!
  var search: NSTextField!
  var password: NSSecureTextField!
  var status: NSTextField!
  var confirm: NSButton!
  var scroll: NSScrollView!

  func button(_ title: String, _ x: CGFloat, _ y: CGFloat) -> NSButton {
    let b = NSButton(title: title, target: self, action: #selector(pressed(_:)))
    b.frame = NSRect(x: x, y: y, width: 96, height: 28)
    window.contentView!.addSubview(b)
    return b
  }

  func applicationDidFinishLaunching(_ n: Notification) {
    window = NSWindow(contentRect: NSRect(x: 16, y: 40, width: 420, height: 300), styleMask: [.titled, .closable], backing: .buffered, defer: false)
    window.title = "ALC 测试应用"
    let v = window.contentView!

    search = NSTextField(frame: NSRect(x: 16, y: 252, width: 280, height: 24))
    search.stringValue = "旧内容"
    search.setAccessibilityLabel("搜索框")
        search.target = self
    search.action = #selector(submitted)
    v.addSubview(search)
    _ = button("搜索", 304, 250)

    password = NSSecureTextField(frame: NSRect(x: 16, y: 216, width: 280, height: 24))
    password.setAccessibilityLabel("密码")
        v.addSubview(password)

    _ = button("发送", 16, 176)
    _ = button("删除", 120, 176)
    confirm = button("确定", 224, 176)
    _ = button("移除确定", 16, 140)
    _ = button("下一步", 120, 140)

    status = NSTextField(labelWithString: "状态：空闲")
    status.frame = NSRect(x: 16, y: 112, width: 380, height: 20)
    v.addSubview(status)

    scroll = NSScrollView(frame: NSRect(x: 16, y: 12, width: 388, height: 92))
    scroll.hasVerticalScroller = true
    scroll.setAccessibilityLabel("长文本")
    let text = NSTextView(frame: NSRect(x: 0, y: 0, width: 370, height: 2000))
    text.string = (1...120).map { "第 \($0) 行" }.joined(separator: "\n")
    text.isEditable = false
    scroll.documentView = text
    v.addSubview(scroll)
    scroll.contentView.postsBoundsChangedNotifications = true
    NotificationCenter.default.addObserver(forName: NSView.boundsDidChangeNotification, object: scroll.contentView, queue: .main) { [weak self] _ in
      guard let self else { return }
      emit(["ev": "scroll", "y": Int(self.scroll.contentView.bounds.origin.y)])
    }

    NSEvent.addLocalMonitorForEvents(matching: .keyDown) { e in
      var mods: [String] = []
      if e.modifierFlags.contains(.command) { mods.append("cmd") }
      if e.modifierFlags.contains(.shift) { mods.append("shift") }
      if e.modifierFlags.contains(.control) { mods.append("ctrl") }
      if e.modifierFlags.contains(.option) { mods.append("alt") }
      emit(["ev": "key", "code": Int(e.keyCode), "chars": e.charactersIgnoringModifiers ?? "", "mods": mods])
      return e
    }

    // Shown without activating, behind the windows the user works with.
    // orderBack alone leaves a never-shown window off screen (no accessibility windows): show, then send back.
    window.orderFrontRegardless()
    // --visible: stay on screen (the mask test needs a real on-screen window); otherwise out of the way.
    // (Stage Manager keeps an inactive app's normal windows off the stage: float it, like the app's capsule.)
    if CommandLine.arguments.contains("--visible") {
      window.level = .floating
      window.collectionBehavior = [.canJoinAllSpaces, .stationary, .fullScreenAuxiliary]
      window.orderFrontRegardless()
    } else { window.orderBack(nil) }
    watchValues()
    emit(["ev": "ready", "pid": Int(ProcessInfo.processInfo.processIdentifier)])
  }

  func applicationDidBecomeActive(_ n: Notification) { emit(["ev": "activated"]) }

  @objc func pressed(_ b: NSButton) {
    emit(["ev": "press", "name": b.title])
    status.stringValue = "状态：按下了\(b.title)"
    if b.title == "移除确定" { confirm.removeFromSuperview() }
    if b.title == "搜索" { status.stringValue = "结果：\(search.stringValue)" }
  }

  @objc func submitted() { emit(["ev": "submit", "value": search.stringValue]) }

  // Values set through accessibility do not reach the delegate: watch them instead.
  var lastSearch = "旧内容", lastPassLen = 0
  func watchValues() {
    Timer.scheduledTimer(withTimeInterval: 0.1, repeats: true) { [weak self] _ in
      guard let self else { return }
      if self.search.stringValue != self.lastSearch { self.lastSearch = self.search.stringValue; emit(["ev": "search", "value": self.lastSearch]) }
      if self.password.stringValue.count != self.lastPassLen { self.lastPassLen = self.password.stringValue.count; emit(["ev": "password", "len": self.lastPassLen]) }
    }
  }
}

let app = NSApplication.shared
// --visible floats over a full-screen Space, which needs an accessory app (as Electron does for visibleOnFullScreen).
app.setActivationPolicy(CommandLine.arguments.contains("--visible") ? .accessory : .regular)
let delegate = Delegate()
app.delegate = delegate
signal(SIGTERM) { _ in exit(0) }
app.run()
