// Accessibility helper for spike S11. Acts on elements, never on screen points: S10c showed that a
// press by position lands on whatever window is on top once the target window moves or closes.
//
//   ax list [app]          JSON: frontmost (or named) app, focused window title, actionable named elements
//   ax press <name> [app]  press the element with that name (AXPress, or select a row / pick a cell)
//   ax type <text>         type into the focused element (unicode keyboard events)
//   ax key <return|tab|escape>
//   ax menu <menu> <item>  press a menu-bar item (used to close the harness's own Safari tabs)
//   ax front               JSON: frontmost app and its focused window title
//
// Names are what a person would read: title, else description, else short value, else identifier;
// duplicates get " #2", " #3". The same rule is used by list and press, so names round-trip.
import ApplicationServices
import AppKit
import Foundation

func attr(_ e: AXUIElement, _ k: String) -> CFTypeRef? { var v: CFTypeRef?; return AXUIElementCopyAttributeValue(e, k as CFString, &v) == .success ? v : nil }
func str(_ e: AXUIElement, _ k: String) -> String { (attr(e, k) as? String)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? "" }
func kids(_ e: AXUIElement) -> [AXUIElement] { (attr(e, "AXChildren") as? [AXUIElement]) ?? [] }
func actions(_ e: AXUIElement) -> [String] { var n: CFArray?; AXUIElementCopyActionNames(e, &n); return (n as? [String]) ?? [] }
func settable(_ e: AXUIElement, _ k: String) -> Bool { var b = DarwinBoolean(false); return AXUIElementIsAttributeSettable(e, k as CFString, &b) == .success && b.boolValue }
func frame(_ e: AXUIElement) -> [Int] {
  var p = CGPoint.zero, s = CGSize.zero
  if let v = attr(e, "AXPosition") { AXValueGetValue(v as! AXValue, .cgPoint, &p) }
  if let v = attr(e, "AXSize") { AXValueGetValue(v as! AXValue, .cgSize, &s) }
  return [Int(p.x), Int(p.y), Int(s.width), Int(s.height)]
}

let ROLES: Set<String> = ["AXButton", "AXRadioButton", "AXCheckBox", "AXLink", "AXMenuButton", "AXPopUpButton", "AXRow", "AXCell", "AXTab", "AXMenuItem", "AXTextField", "AXTextArea", "AXComboBox", "AXSwitch", "AXDisclosureTriangle", "AXImage", "AXStaticText"]

func label(_ e: AXUIElement, _ role: String) -> String {
  for k in ["AXTitle", "AXDescription"] { let s = str(e, k); if !s.isEmpty { return s } }
  if role == "AXRow" || role == "AXCell" {  // a row's name is the text inside it
    for c in kids(e) { for k in ["AXTitle", "AXDescription", "AXValue"] { let s = str(c, k); if !s.isEmpty && s.count <= 60 { return s } }
      for g in kids(c) { for k in ["AXTitle", "AXDescription", "AXValue"] { let s = str(g, k); if !s.isEmpty && s.count <= 60 { return s } } } }
  }
  if role != "AXTextArea" && role != "AXTextField" { let v = str(e, "AXValue"); if !v.isEmpty && v.count <= 40 { return v } }
  let id = str(e, "AXIdentifier"); if !id.isEmpty && !id.hasPrefix("_NS:") { return id }
  return ""
}

func actionable(_ e: AXUIElement, _ role: String) -> Bool {
  let a = actions(e)
  if a.contains("AXPress") || a.contains("AXPick") || a.contains("AXConfirm") { return true }
  if role == "AXRow" || role == "AXCell" { return settable(e, "AXSelected") }
  if role == "AXTextField" || role == "AXTextArea" || role == "AXComboBox" { return settable(e, "AXFocused") }
  return false
}

struct Item { let name: String; let role: String; let el: AXUIElement; let frame: [Int] }

func appElement(_ name: String?) -> (AXUIElement, String)? {
  let apps = NSWorkspace.shared.runningApplications
  let app = name.flatMap { n in apps.first { $0.localizedName == n } } ?? NSWorkspace.shared.frontmostApplication
  guard let a = app else { return nil }
  return (AXUIElementCreateApplication(a.processIdentifier), a.localizedName ?? "")
}

func collect(_ root: AXUIElement) -> [Item] {
  var out: [Item] = [], seen: [String: Int] = [:], visited = 0
  func walk(_ e: AXUIElement, _ d: Int) {
    visited += 1
    if d > 40 || visited > 6000 { return }
    let role = str(e, "AXRole")
    if ROLES.contains(role) && actionable(e, role) {
      var n = label(e, role)
      if !n.isEmpty {
        let f = frame(e)
        if f[2] > 0 && f[3] > 0 {
          seen[n, default: 0] += 1
          if seen[n]! > 1 { n += " #\(seen[n]!)" }
          out.append(Item(name: n, role: role, el: e, frame: f))
        }
      }
    }
    for c in kids(e) { walk(c, d + 1) }
  }
  // Only the focused/main window and the menu-less parts: the menu bar would add hundreds of items.
  let wins = (attr(root, "AXWindows") as? [AXUIElement]) ?? []
  let main = (attr(root, "AXFocusedWindow") as! AXUIElement?) ?? wins.first
  if let w = main { walk(w, 0) }
  return out
}

func json(_ o: Any) { print(String(data: try! JSONSerialization.data(withJSONObject: o, options: [.sortedKeys]), encoding: .utf8)!) }
/// Rows (Finder sidebar) often ignore AXSelected; click their centre, but only after a hit-test shows the
/// point really belongs to this row, so a moved or covered window cannot receive the click.
func onScreen(_ f: [Int]) -> Bool {
  let cx = CGFloat(f[0] + f[2] / 2), cy = CGFloat(f[1] + f[3] / 2)
  // visibleFrame: the Dock strip is not clickable (pointing there reveals an auto-hidden Dock).
  return NSScreen.screens.contains { s in let h = NSScreen.screens[0].frame.height
    let r = CGRect(x: s.visibleFrame.minX, y: h - s.visibleFrame.maxY, width: s.visibleFrame.width, height: s.visibleFrame.height)  // top-left origin, as AX uses
    return r.insetBy(dx: 2, dy: 2).contains(CGPoint(x: cx, y: cy)) }
}

func scrollIntoView(_ e: AXUIElement) {
  // The row itself, or the first child that can (System Settings rows scroll through their cell).
  for x in [e] + kids(e) + kids(e).flatMap(kids) where actions(x).contains("AXScrollToVisible") {
    AXUIElementPerformAction(x, "AXScrollToVisible" as CFString); usleep(300000); return
  }
}

func clickVerified(_ e: AXUIElement) -> Bool {
  // Off-screen, or covered (a long sidebar running under the Dock): scroll it into view, then hit-test.
  if !onScreen(frame(e)) { scrollIntoView(e) }
  if hitClick(e) { return true }
  scrollIntoView(e)
  return hitClick(e)
}

func hitClick(_ e: AXUIElement) -> Bool {
  guard onScreen(frame(e)) else { return false }
  let f = frame(e); let pt = CGPoint(x: f[0] + f[2] / 2, y: f[1] + f[3] / 2)
  var hit: AXUIElement?
  guard AXUIElementCopyElementAtPosition(AXUIElementCreateSystemWide(), Float(pt.x), Float(pt.y), &hit) == .success, var cur = hit else { return false }
  var inside = false
  for _ in 0..<6 { if CFEqual(cur, e) { inside = true; break }; guard let p = attr(cur, "AXParent") else { break }; cur = p as! AXUIElement }
  guard inside else { return false }
  let src = CGEventSource(stateID: .hidSystemState)
  for t in [CGEventType.leftMouseDown, .leftMouseUp] { CGEvent(mouseEventSource: src, mouseType: t, mouseCursorPosition: pt, mouseButton: .left)!.post(tap: .cghidEventTap); usleep(30000) }
  return true
}

func focusedEditable(_ root: AXUIElement) -> Bool {
  guard let f = attr(root, "AXFocusedUIElement") else { return false }
  let e = f as! AXUIElement, role = str(e, "AXRole")
  return ["AXTextArea", "AXTextField", "AXComboBox", "AXSearchField"].contains(role) || settable(e, "AXValue") && role != "AXSlider"
}

func windowTitle(_ root: AXUIElement) -> String { ((attr(root, "AXFocusedWindow") as! AXUIElement?)).map { str($0, "AXTitle") } ?? "" }

let args = CommandLine.arguments
guard AXIsProcessTrusted() else { json(["error": "not trusted for Accessibility"]); exit(3) }
switch args.count > 1 ? args[1] : "" {
case "list":
  guard let (root, name) = appElement(args.count > 2 ? args[2] : nil) else { json(["error": "no app"]); exit(1) }
  let t0 = Date()
  let items = collect(root)
  json(["app": name, "window": windowTitle(root), "ms": Int(Date().timeIntervalSince(t0) * 1000), "focusedEditable": focusedEditable(root),
        "elements": items.map { ["name": $0.name, "role": $0.role, "frame": $0.frame] }])
case "press":
  guard args.count > 2, let (root, _) = appElement(args.count > 3 ? args[3] : nil) else { exit(2) }
  guard let it = collect(root).first(where: { $0.name == args[2] }) else { json(["ok": false, "why": "no element named \(args[2])"]); exit(1) }
  let a = actions(it.el)
  var r: AXError = .actionUnsupported
  let editable = ["AXTextField", "AXTextArea", "AXComboBox"].contains(it.role)
  if editable && settable(it.el, "AXFocused") {  // "press" on a text field means: put the caret there
    r = AXUIElementSetAttributeValue(it.el, "AXFocused" as CFString, kCFBooleanTrue)
  } else if a.contains("AXPress") { r = AXUIElementPerformAction(it.el, "AXPress" as CFString) }
  else if a.contains("AXPick") { r = AXUIElementPerformAction(it.el, "AXPick" as CFString) }
  else if a.contains("AXConfirm") { r = AXUIElementPerformAction(it.el, "AXConfirm" as CFString) }
  else if it.role == "AXRow", let b = (kids(it.el) + kids(it.el).flatMap(kids)).first(where: { str($0, "AXRole") == "AXButton" && actions($0).contains("AXPress") }) {
    // Only a real button: a folder row's disclosure triangle would expand the folder instead of selecting it.
    r = AXUIElementPerformAction(b, "AXPress" as CFString)  // a row's own button (System Settings): no pointer needed
  }
  else if it.role == "AXRow" && clickVerified(it.el) { r = .success }
  else if settable(it.el, "AXSelected") { r = AXUIElementSetAttributeValue(it.el, "AXSelected" as CFString, kCFBooleanTrue) }
  else if settable(it.el, "AXFocused") { r = AXUIElementSetAttributeValue(it.el, "AXFocused" as CFString, kCFBooleanTrue) }
  json(["ok": r == .success, "role": it.role, "name": it.name])
  exit(r == .success ? 0 : 1)
case "type":
  guard args.count > 2 else { exit(2) }
  // Insert at the caret of the focused element (no synthetic keystrokes, which the system can drop).
  // Single-line fields (web inputs in Safari ignore AXSelectedText): append to the value.
  if let (root, _) = appElement(nil), let f = attr(root, "AXFocusedUIElement"), str(f as! AXUIElement, "AXRole") == "AXTextField", settable(f as! AXUIElement, "AXValue") {
    let el = f as! AXUIElement
    let r = AXUIElementSetAttributeValue(el, "AXValue" as CFString, (str(el, "AXValue") + args[2]) as CFString)
    json(["ok": r == .success && str(el, "AXValue").hasSuffix(args[2]), "via": "AXValue"]); exit(r == .success ? 0 : 1)
  }
  if let (root, _) = appElement(nil), let f = attr(root, "AXFocusedUIElement"), settable(f as! AXUIElement, "AXSelectedText") {
    let r = AXUIElementSetAttributeValue(f as! AXUIElement, "AXSelectedText" as CFString, args[2] as CFString)
    json(["ok": r == .success, "via": "AXSelectedText"]); exit(r == .success ? 0 : 1)
  }
  let src = CGEventSource(stateID: .hidSystemState)
  for ch in args[2].utf16 {
    var c = ch
    for down in [true, false] {
      let ev = CGEvent(keyboardEventSource: src, virtualKey: 0, keyDown: down)!
      ev.keyboardSetUnicodeString(stringLength: 1, unicodeString: &c)
      ev.post(tap: .cghidEventTap)
    }
    usleep(4000)
  }
  json(["ok": true])
case "key":
  // Return inside a text area is a newline: insert it like typed text.
  if args.count > 2, args[2] == "return", let (root, _) = appElement(nil), let f = attr(root, "AXFocusedUIElement"),
     str(f as! AXUIElement, "AXRole") == "AXTextArea", settable(f as! AXUIElement, "AXSelectedText") {
    let r = AXUIElementSetAttributeValue(f as! AXUIElement, "AXSelectedText" as CFString, "\n" as CFString)
    json(["ok": r == .success, "via": "AXSelectedText"]); exit(r == .success ? 0 : 1)
  }
  let codes: [String: CGKeyCode] = ["return": 36, "tab": 48, "escape": 53, "closetab": 13]
  guard args.count > 2, let code = codes[args[2]] else { exit(2) }
  let src = CGEventSource(stateID: .hidSystemState)
  for down in [true, false] {
    let ev = CGEvent(keyboardEventSource: src, virtualKey: code, keyDown: down)!
    if args[2] == "closetab" { ev.flags = .maskCommand }  // ⌘W, used by the harness to close its own tab
    ev.post(tap: .cghidEventTap)
  }
  json(["ok": true])
case "menu":  // ax menu <menu> <item>: press a menu-bar item through accessibility (no keystrokes)
  guard args.count > 3, let (root, _) = appElement(nil), let bar = attr(root, "AXMenuBar") else { exit(2) }
  var done = false
  for m in kids(bar as! AXUIElement) where str(m, "AXTitle") == args[2] {
    for menu in kids(m) { for item in kids(menu) where str(item, "AXTitle") == args[3] {
      done = AXUIElementPerformAction(item, "AXPress" as CFString) == .success } }
  }
  json(["ok": done]); exit(done ? 0 : 1)
case "front":
  guard let (root, name) = appElement(nil) else { exit(1) }
  json(["app": name, "window": windowTitle(root)])
default:
  print("usage: ax list|press|type|key|front"); exit(2)
}
