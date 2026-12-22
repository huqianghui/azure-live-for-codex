// alc-input: the app's minimal input executor for Skydive's fast channel.
// Reads one JSON command per line on stdin, writes one JSON result per line on stdout.
//   {"op":"trusted","prompt":true}                 -> {"ok":true,"trusted":false}
//   {"op":"click","x":640,"y":400,"count":1,"button":"left"}   (global screen points)
//   {"op":"type","text":"hello"}
//   {"op":"key","key":"return","mods":["cmd"]}
//   {"op":"cursor"}                                -> {"ok":true,"x":..,"y":..}
//   {"op":"axlist","skipPid":123}                  -> {"ok":true,"app":..,"pid":..,"window":..,"focusedEditable":..,"elements":[{"name","role"}],"ms":..}
//   {"op":"axact","steps":[{"press":"7"},{"type":"hi"},{"key":"return"}]}  -> {"ok":true,"done":3}
// axlist/axact act on accessibility elements, never on screen points (S10c/S11 in docs/MODEL-CHOICE.md);
// the elements of the last axlist are cached here, so axact does not walk the tree again.
// macOS requires the Accessibility permission for the app that launched this helper.
import AppKit
import ApplicationServices
import Foundation

func reply(_ obj: [String: Any]) {
  if let data = try? JSONSerialization.data(withJSONObject: obj), let s = String(data: data, encoding: .utf8) {
    FileHandle.standardOutput.write((s + "\n").data(using: .utf8)!)
  }
}

let keyCodes: [String: CGKeyCode] = [
  "return": 36, "enter": 36, "tab": 48, "space": 49, "delete": 51, "backspace": 51, "escape": 53, "esc": 53,
  "left": 123, "right": 124, "down": 125, "up": 126, "home": 115, "end": 119, "pageup": 116, "pagedown": 121,
  "a": 0, "c": 8, "v": 9, "x": 7, "z": 6, "s": 1, "f": 3, "w": 13, "q": 12, "n": 45, "t": 17, "l": 37, "r": 15,
]

func flags(_ mods: [String]) -> CGEventFlags {
  var f = CGEventFlags()
  for m in mods {
    switch m.lowercased() {
    case "cmd", "command": f.insert(.maskCommand)
    case "shift": f.insert(.maskShift)
    case "alt", "option": f.insert(.maskAlternate)
    case "ctrl", "control": f.insert(.maskControl)
    default: break
    }
  }
  return f
}

func click(x: Double, y: Double, count: Int, right: Bool) {
  let p = CGPoint(x: x, y: y)
  let src = CGEventSource(stateID: .hidSystemState)
  let down: CGEventType = right ? .rightMouseDown : .leftMouseDown
  let up: CGEventType = right ? .rightMouseUp : .leftMouseUp
  let button: CGMouseButton = right ? .right : .left
  CGEvent(mouseEventSource: src, mouseType: .mouseMoved, mouseCursorPosition: p, mouseButton: button)?.post(tap: .cghidEventTap)
  usleep(20_000)
  for i in 1...max(1, count) {
    let d = CGEvent(mouseEventSource: src, mouseType: down, mouseCursorPosition: p, mouseButton: button)
    d?.setIntegerValueField(.mouseEventClickState, value: Int64(i))
    d?.post(tap: .cghidEventTap)
    usleep(15_000)
    let u = CGEvent(mouseEventSource: src, mouseType: up, mouseCursorPosition: p, mouseButton: button)
    u?.setIntegerValueField(.mouseEventClickState, value: Int64(i))
    u?.post(tap: .cghidEventTap)
    usleep(30_000)
  }
}

func typeText(_ text: String) {
  let src = CGEventSource(stateID: .hidSystemState)
  for scalar in text.unicodeScalars {
    var u = Array(String(scalar).utf16)
    let d = CGEvent(keyboardEventSource: src, virtualKey: 0, keyDown: true)
    d?.keyboardSetUnicodeString(stringLength: u.count, unicodeString: &u)
    d?.post(tap: .cghidEventTap)
    let up = CGEvent(keyboardEventSource: src, virtualKey: 0, keyDown: false)
    up?.keyboardSetUnicodeString(stringLength: u.count, unicodeString: &u)
    up?.post(tap: .cghidEventTap)
    usleep(8_000)
  }
}

func pressKey(_ key: String, _ mods: [String]) -> Bool {
  guard let code = keyCodes[key.lowercased()] else { return false }
  let src = CGEventSource(stateID: .hidSystemState)
  let f = flags(mods)
  let d = CGEvent(keyboardEventSource: src, virtualKey: code, keyDown: true); d?.flags = f; d?.post(tap: .cghidEventTap)
  let u = CGEvent(keyboardEventSource: src, virtualKey: code, keyDown: false); u?.flags = f; u?.post(tap: .cghidEventTap)
  return true
}

// ---- accessibility: list and act (rules from S11, docs/MODEL-CHOICE.md §6) ----------------------

func attr(_ e: AXUIElement, _ k: String) -> CFTypeRef? { var v: CFTypeRef?; return AXUIElementCopyAttributeValue(e, k as CFString, &v) == .success ? v : nil }
func str(_ e: AXUIElement, _ k: String) -> String { (attr(e, k) as? String)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? "" }
func kids(_ e: AXUIElement) -> [AXUIElement] { (attr(e, "AXChildren") as? [AXUIElement]) ?? [] }
func actions(_ e: AXUIElement) -> [String] { var n: CFArray?; AXUIElementCopyActionNames(e, &n); return (n as? [String]) ?? [] }
func settable(_ e: AXUIElement, _ k: String) -> Bool { var b = DarwinBoolean(false); return AXUIElementIsAttributeSettable(e, k as CFString, &b) == .success && b.boolValue }
func frame(_ e: AXUIElement) -> CGRect {
  var p = CGPoint.zero, z = CGSize.zero
  if let v = attr(e, "AXPosition") { AXValueGetValue(v as! AXValue, .cgPoint, &p) }
  if let v = attr(e, "AXSize") { AXValueGetValue(v as! AXValue, .cgSize, &z) }
  return CGRect(origin: p, size: z)
}

let ROLES: Set<String> = ["AXButton", "AXRadioButton", "AXCheckBox", "AXLink", "AXMenuButton", "AXPopUpButton", "AXRow", "AXCell", "AXTab", "AXMenuItem", "AXTextField", "AXTextArea", "AXComboBox", "AXSwitch", "AXDisclosureTriangle", "AXImage", "AXStaticText"]
let EDITABLE: Set<String> = ["AXTextField", "AXTextArea", "AXComboBox"]

/// What a person would read: title, description, short value, identifier. A row is named by the text inside it.
func label(_ e: AXUIElement, _ role: String) -> String {
  for k in ["AXTitle", "AXDescription"] { let s = str(e, k); if !s.isEmpty { return s } }
  if role == "AXRow" || role == "AXCell" {
    for c in kids(e) { for g in [c] + kids(c) { for k in ["AXTitle", "AXDescription", "AXValue"] { let s = str(g, k); if !s.isEmpty && s.count <= 60 { return s } } } }
  }
  if !EDITABLE.contains(role) { let v = str(e, "AXValue"); if !v.isEmpty && v.count <= 40 { return v } }
  let id = str(e, "AXIdentifier"); if !id.isEmpty && !id.hasPrefix("_NS:") { return id }
  return ""
}

func actionable(_ e: AXUIElement, _ role: String) -> Bool {
  let a = actions(e)
  if a.contains("AXPress") || a.contains("AXPick") || a.contains("AXConfirm") { return true }
  if role == "AXRow" || role == "AXCell" { return settable(e, "AXSelected") }
  if EDITABLE.contains(role) { return settable(e, "AXFocused") }
  return false
}

var cache: [String: (el: AXUIElement, role: String)] = [:]
var cachePid: pid_t = 0

/// The app the user is working in: the front-most on-screen window that is not ours (the capsule / main window).
func targetApp(skip: pid_t) -> NSRunningApplication? {
  let info = (CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]]) ?? []
  for w in info where (w[kCGWindowLayer as String] as? Int) == 0 {
    guard let pid = w[kCGWindowOwnerPID as String] as? pid_t, pid != skip, pid != getpid(),
          let app = NSRunningApplication(processIdentifier: pid), app.activationPolicy == .regular else { continue }
    return app
  }
  return nil
}

func collect(_ win: AXUIElement) -> (items: [(String, String, AXUIElement)], emptyWeb: Bool) {
  var out: [(String, String, AXUIElement)] = [], seen: [String: Int] = [:], visited = 0, sawWeb = false, webItems = 0
  func walk(_ e: AXUIElement, _ d: Int, _ inWeb: Bool) {
    visited += 1
    if d > 40 || visited > 6000 { return }
    let role = str(e, "AXRole")
    let web = inWeb || role == "AXWebArea"
    if role == "AXWebArea" { sawWeb = true }
    if ROLES.contains(role) && actionable(e, role) {
      var n = label(e, role)
      let f = frame(e)
      if !n.isEmpty && f.width > 0 && f.height > 0 {
        seen[n, default: 0] += 1
        if seen[n]! > 1 { n += " #\(seen[n]!)" }
        out.append((n, role, e))
        if web { webItems += 1 }
      }
    }
    for c in kids(e) { walk(c, d + 1, web) }
  }
  walk(win, 0, false)
  return (out, sawWeb && webItems == 0)
}

func focusedEditable(_ root: AXUIElement) -> Bool {
  guard let f = attr(root, "AXFocusedUIElement") else { return false }
  let e = f as! AXUIElement
  return EDITABLE.contains(str(e, "AXRole")) || ["AXSearchField"].contains(str(e, "AXRole"))
}

func axList(skip: pid_t) -> [String: Any] {
  guard AXIsProcessTrusted() else { return ["ok": false, "error": "not trusted"] }
  let t0 = Date()
  guard let app = targetApp(skip: skip) else { return ["ok": false, "error": "no target app"] }
  let root = AXUIElementCreateApplication(app.processIdentifier)
  let win = (attr(root, "AXFocusedWindow").map { $0 as! AXUIElement }) ?? ((attr(root, "AXWindows") as? [AXUIElement])?.first)
  guard let w = win else { return ["ok": true, "app": app.localizedName ?? "", "pid": app.processIdentifier, "window": "", "focusedEditable": false, "elements": [], "ms": 0] }
  var r = collect(w)
  // Safari exposes page content only after a first accessibility request: read once more.
  if r.emptyWeb { usleep(400_000); r = collect(w) }
  cache = [:]; cachePid = app.processIdentifier
  for (n, role, e) in r.items { cache[n] = (e, role) }
  return ["ok": true, "app": app.localizedName ?? "", "pid": app.processIdentifier, "window": str(w, "AXTitle"),
          "focusedEditable": focusedEditable(root), "elements": r.items.map { ["name": $0.0, "role": $0.1] },
          "ms": Int(Date().timeIntervalSince(t0) * 1000)]
}

func onScreen(_ f: CGRect) -> Bool {
  // visibleFrame: the Dock strip is not clickable (pointing there reveals an auto-hidden Dock).
  let h = NSScreen.screens.first?.frame.height ?? 0
  return NSScreen.screens.contains { s in
    CGRect(x: s.visibleFrame.minX, y: h - s.visibleFrame.maxY, width: s.visibleFrame.width, height: s.visibleFrame.height).insetBy(dx: 2, dy: 2).contains(CGPoint(x: f.midX, y: f.midY))
  }
}

func scrollIntoView(_ e: AXUIElement) {
  for x in [e] + kids(e) + kids(e).flatMap(kids) where actions(x).contains("AXScrollToVisible") {
    AXUIElementPerformAction(x, "AXScrollToVisible" as CFString); usleep(300_000); return
  }
}

/// Click a row's centre only if a hit-test shows the point belongs to it (a covered or moved window gets nothing).
func hitClick(_ e: AXUIElement) -> Bool {
  let f = frame(e)
  guard onScreen(f) else { return false }
  var hit: AXUIElement?
  guard AXUIElementCopyElementAtPosition(AXUIElementCreateSystemWide(), Float(f.midX), Float(f.midY), &hit) == .success, var cur = hit else { return false }
  var inside = false
  for _ in 0..<6 { if CFEqual(cur, e) { inside = true; break }; guard let p = attr(cur, "AXParent") else { break }; cur = p as! AXUIElement }
  guard inside else { return false }
  click(x: Double(f.midX), y: Double(f.midY), count: 1, right: false)
  return true
}

func pressElement(_ el: AXUIElement, _ role: String) -> Bool {
  let a = actions(el)
  if EDITABLE.contains(role) && settable(el, "AXFocused") {  // "press" on a text field: put the caret there
    return AXUIElementSetAttributeValue(el, "AXFocused" as CFString, kCFBooleanTrue) == .success
  }
  for act in ["AXPress", "AXPick", "AXConfirm"] where a.contains(act) { return AXUIElementPerformAction(el, act as CFString) == .success }
  if role == "AXRow" {
    // A row's own button (System Settings); never a disclosure triangle (it would expand a Finder folder).
    if let b = (kids(el) + kids(el).flatMap(kids)).first(where: { str($0, "AXRole") == "AXButton" && actions($0).contains("AXPress") }) {
      return AXUIElementPerformAction(b, "AXPress" as CFString) == .success
    }
    if !onScreen(frame(el)) { scrollIntoView(el) }
    if hitClick(el) { return true }
    scrollIntoView(el)
    if hitClick(el) { return true }
  }
  if settable(el, "AXSelected") { return AXUIElementSetAttributeValue(el, "AXSelected" as CFString, kCFBooleanTrue) == .success }
  return false
}

/// Text goes straight into the focused element (synthetic keystrokes were silently dropped in S11).
func insertText(_ text: String) -> Bool {
  let root = AXUIElementCreateApplication(cachePid)
  guard let f = attr(root, "AXFocusedUIElement") else { return false }
  let el = f as! AXUIElement
  if str(el, "AXRole") == "AXTextField" && settable(el, "AXValue") {  // web inputs ignore AXSelectedText
    return AXUIElementSetAttributeValue(el, "AXValue" as CFString, (str(el, "AXValue") + text) as CFString) == .success
  }
  if settable(el, "AXSelectedText") { return AXUIElementSetAttributeValue(el, "AXSelectedText" as CFString, text as CFString) == .success }
  return false
}

func axAct(_ steps: [[String: Any]]) -> [String: Any] {
  guard AXIsProcessTrusted() else { return ["ok": false, "error": "not trusted"] }
  guard cachePid != 0, let app = NSRunningApplication(processIdentifier: cachePid) else { return ["ok": false, "error": "no element list"] }
  app.activate()
  usleep(120_000)
  var done = 0
  for st in steps {
    var ok = false
    if let n = st["press"] as? String {
      guard let it = cache[n] else { return ["ok": false, "done": done, "error": "unknown element \(n)"] }
      ok = pressElement(it.el, it.role)
    } else if let t = st["type"] as? String {
      ok = insertText(t)
    } else if let k = st["key"] as? String {
      ok = k == "return" && insertText("\n") ? true : pressKey(k, [])
    }
    if !ok { return ["ok": false, "done": done, "error": "step \(done + 1) failed"] }
    done += 1
    usleep(40_000)
  }
  return ["ok": true, "done": done]
}

while let line = readLine() {
  guard let data = line.data(using: .utf8), let cmd = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any], let op = cmd["op"] as? String else {
    reply(["ok": false, "error": "bad command"]); continue
  }
  switch op {
  case "trusted":
    let prompt = (cmd["prompt"] as? Bool) ?? false
    let opts = [kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String: prompt] as CFDictionary
    reply(["ok": true, "trusted": AXIsProcessTrustedWithOptions(opts)])
  case "cursor":
    let p = CGEvent(source: nil)?.location ?? .zero
    reply(["ok": true, "x": p.x, "y": p.y])
  case "click":
    guard AXIsProcessTrusted() else { reply(["ok": false, "error": "not trusted"]); continue }
    guard let x = cmd["x"] as? Double, let y = cmd["y"] as? Double else { reply(["ok": false, "error": "x/y required"]); continue }
    click(x: x, y: y, count: (cmd["count"] as? Int) ?? 1, right: (cmd["button"] as? String) == "right")
    reply(["ok": true])
  case "type":
    guard AXIsProcessTrusted() else { reply(["ok": false, "error": "not trusted"]); continue }
    typeText((cmd["text"] as? String) ?? "")
    reply(["ok": true])
  case "key":
    guard AXIsProcessTrusted() else { reply(["ok": false, "error": "not trusted"]); continue }
    reply(pressKey((cmd["key"] as? String) ?? "", (cmd["mods"] as? [String]) ?? []) ? ["ok": true] : ["ok": false, "error": "unknown key"])
  case "axlist":
    reply(axList(skip: pid_t((cmd["skipPid"] as? Int) ?? 0)))
  case "axact":
    reply(axAct((cmd["steps"] as? [[String: Any]]) ?? []))
  default:
    reply(["ok": false, "error": "unknown op"])
  }
}
