// alc-input: the app's minimal input executor for Skydive's fast channel.
// Reads one JSON command per line on stdin, writes one JSON result per line on stdout.
//   {"op":"trusted","prompt":true}                 -> {"ok":true,"trusted":false}
//   {"op":"click","x":640,"y":400,"count":1,"button":"left"}   (global screen points)
//   {"op":"type","text":"hello"}
//   {"op":"key","key":"return","mods":["cmd"]}
//   {"op":"cursor"}                                -> {"ok":true,"x":..,"y":..}
//   {"op":"axlist","skipPid":123,"pid":456}        -> {"ok":true,"app":..,"pid":..,"window":..,"focusedEditable":..,"focusedSecure":..,
//                                                      "frame":[x,y,w,h],"elements":[{"name","role","secure"?,"x","y","w","h"}],"ms":..}
//                                                     (pid: list that app instead of the one the user works in; tests use it)
//   {"op":"axact","steps":[{"press":"7"},{"type":"hi","replace":true},{"key":"return","mods":[]},{"scroll":"down"}],
//    "activate":false}                              -> {"ok":true,"done":4,"changed":true,"moved"?:"space"}
//     moved: the app's window was on another desktop (or minimized) and was brought here before acting.
//     activate false = background: the app is not brought to the front, the real pointer is never used, keys go to
//     that app only. A step on an element that changed since the list, or typing into a password field, is refused.
//   {"op":"apps"}                                  -> {"ok":true,"apps":[{"pid","name","bundle"}]}  (regular GUI apps)
//   {"op":"quit","pid":123}                        -> {"ok":true}  (a normal quit: the app may ask to save)
// axlist/axact act on accessibility elements, never on screen points (S10c/S11 in docs/MODEL-CHOICE.md);
// the elements of the last axlist are cached here, so axact does not walk the tree again.
// macOS requires the Accessibility permission for the app that launched this helper.
import AppKit
import ScreenCaptureKit
import Carbon
import ApplicationServices
import Foundation

let outLock = NSLock()
func reply(_ obj: [String: Any]) {
  if let data = try? JSONSerialization.data(withJSONObject: obj), let s = String(data: data, encoding: .utf8) {
    outLock.lock(); defer { outLock.unlock() }
    FileHandle.standardOutput.write((s + "\n").data(using: .utf8)!)
  }
}

// ---- E1: emergency stop and "the user took over" (listen-only, never blocks or changes an event) ------
//   {"op":"watch"} -> {"ok":true,"watching":true}; afterwards unsolicited lines:
//   {"event":"esc"}        the user pressed Esc (the app decides what "twice within a second" is: stopWatch.ts)
//   {"event":"user"}       the user moved, clicked or typed (at most one per second)
// Only these two facts leave the watcher: never which key, never any text.
// Events this helper posts carry MARK in eventSourceUserData and are ignored.
let MARK: Int64 = 0x41_4C_43  // "ALC"
var stopRequested = false      // set by the watcher, checked by axAct between steps
var lastUserInput: TimeInterval = 0
var lastUserEvent: TimeInterval = 0
var watching = false
var watchTap: CFMachPort? = nil

func mark(_ e: CGEvent?) { e?.setIntegerValueField(.eventSourceUserData, value: MARK) }

func startWatch() -> Bool {
  if watching { return true }
  let mask: CGEventMask = [CGEventType.keyDown, .leftMouseDown, .rightMouseDown, .mouseMoved, .leftMouseDragged, .scrollWheel]
    .reduce(0) { $0 | (1 << $1.rawValue) }
  let cb: CGEventTapCallBack = { _, type, event, _ in
    // The system disables a tap it thinks is slow: switch it straight back on, or the watcher goes deaf.
    if type == .tapDisabledByTimeout || type == .tapDisabledByUserInput { if let t = watchTap { CGEvent.tapEnable(tap: t, enable: true) }; return Unmanaged.passUnretained(event) }
    if event.getIntegerValueField(.eventSourceUserData) == MARK { return Unmanaged.passUnretained(event) }
    let now = Date().timeIntervalSince1970
    lastUserInput = now
    if type == .keyDown && event.getIntegerValueField(.keyboardEventKeycode) == 53 && event.getIntegerValueField(.keyboardEventAutorepeat) == 0 {
      reply(["event": "esc"])
    }
    if now - lastUserEvent > 1.0 { lastUserEvent = now; reply(["event": "user"]) }
    return Unmanaged.passUnretained(event)
  }
  guard let tap = CGEvent.tapCreate(tap: .cgSessionEventTap, place: .tailAppendEventTap, options: .listenOnly, eventsOfInterest: mask, callback: cb, userInfo: nil) else { return false }
  watchTap = tap
  let src = CFMachPortCreateRunLoopSource(nil, tap, 0)
  let t = Thread {
    CFRunLoopAddSource(CFRunLoopGetCurrent(), src, .commonModes)
    CGEvent.tapEnable(tap: tap, enable: true)
    CFRunLoopRun()
  }
  t.start()
  watching = true
  return true
}

// Every key name of freefall's macOS table (clients/brain/lines/src/keys.rs, MIT): "d" was missing, so Finder's
// Cmd+D (Duplicate) failed every time (2026-12-26).
let keyCodes: [String: CGKeyCode] = [
  "a": 0, "s": 1, "d": 2, "f": 3, "h": 4, "g": 5, "z": 6, "x": 7, "c": 8, "v": 9, "b": 11, "q": 12, "w": 13, "e": 14, "r": 15, "y": 16, "t": 17, "o": 31, "u": 32, "i": 34, "p": 35, "l": 37, "j": 38, "k": 40, "n": 45, "m": 46, "1": 18, "2": 19, "3": 20, "4": 21, "6": 22, "5": 23, "9": 25, "7": 26, "8": 28, "0": 29, "=": 24, "+": 24, "-": 27, "]": 30, "[": 33, "'": 39, ";": 41, "\\": 42, ",": 43, "/": 44, ".": 47, "`": 50, "return": 36, "tab": 48, "space": 49, "delete": 51, "escape": 53, "forwarddelete": 117, "home": 115, "end": 119, "pageup": 116, "pagedown": 121, "left": 123, "right": 124, "down": 125, "up": 126, "help": 114, "capslock": 57, "f1": 122, "f2": 120, "f3": 99, "f4": 118, "f5": 96, "f6": 97, "f7": 98, "f8": 100, "f9": 101, "f10": 109, "f11": 103, "f12": 111, "volumeup": 72, "volumedown": 73, "mute": 74,
  "enter": 36, "esc": 53, "backspace": 51, "plus": 24, "minus": 27,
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
  let mv = CGEvent(mouseEventSource: src, mouseType: .mouseMoved, mouseCursorPosition: p, mouseButton: button); mark(mv); mv?.post(tap: .cghidEventTap)
  usleep(20_000)
  for i in 1...max(1, count) {
    let d = CGEvent(mouseEventSource: src, mouseType: down, mouseCursorPosition: p, mouseButton: button)
    d?.setIntegerValueField(.mouseEventClickState, value: Int64(i))
    mark(d); d?.post(tap: .cghidEventTap)
    usleep(15_000)
    let u = CGEvent(mouseEventSource: src, mouseType: up, mouseCursorPosition: p, mouseButton: button)
    u?.setIntegerValueField(.mouseEventClickState, value: Int64(i))
    mark(u); u?.post(tap: .cghidEventTap)
    usleep(30_000)
  }
}

func typeText(_ text: String) {
  useKeyboardLayout(); defer { restoreInput() }
  let src = CGEventSource(stateID: .hidSystemState)
  for scalar in text.unicodeScalars {
    var u = Array(String(scalar).utf16)
    let d = CGEvent(keyboardEventSource: src, virtualKey: 0, keyDown: true)
    d?.keyboardSetUnicodeString(stringLength: u.count, unicodeString: &u)
    mark(d); d?.post(tap: .cghidEventTap)
    let up = CGEvent(keyboardEventSource: src, virtualKey: 0, keyDown: false)
    up?.keyboardSetUnicodeString(stringLength: u.count, unicodeString: &u)
    mark(up); up?.post(tap: .cghidEventTap)
    usleep(8_000)
  }
}

func pressKey(_ key: String, _ mods: [String]) -> Bool {
  guard let code = keyCodes[key.lowercased()] else { return false }
  useKeyboardLayout()
  let src = CGEventSource(stateID: .hidSystemState)
  let f = flags(mods)
  let d = CGEvent(keyboardEventSource: src, virtualKey: code, keyDown: true); d?.flags = f; mark(d); d?.post(tap: .cghidEventTap)
  let u = CGEvent(keyboardEventSource: src, virtualKey: code, keyDown: false); u?.flags = f; mark(u); u?.post(tap: .cghidEventTap)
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

// Busy and progress indicators too (freefall's settle): the planner sees "loading", and the loop waits for them.
let ROLES: Set<String> = ["AXBusyIndicator", "AXProgressIndicator", "AXButton", "AXRadioButton", "AXCheckBox", "AXLink", "AXMenuButton", "AXPopUpButton", "AXRow", "AXCell", "AXTab", "AXMenuItem", "AXTextField", "AXTextArea", "AXComboBox", "AXSwitch", "AXDisclosureTriangle", "AXImage", "AXStaticText"]
let EDITABLE: Set<String> = ["AXTextField", "AXTextArea", "AXComboBox"]

/// What a person would read: title, description, short value, identifier. A row is named by the text inside it.
func label(_ e: AXUIElement, _ role: String) -> String {
  for k in ["AXTitle", "AXDescription"] { let s = str(e, k); if !s.isEmpty { return s } }
  if role == "AXRow" || role == "AXCell" {
    for c in kids(e) { for g in [c] + kids(c) { for k in ["AXTitle", "AXDescription", "AXValue"] { let s = str(g, k); if !s.isEmpty && s.count <= 60 { return s } } } }
  }
  if !EDITABLE.contains(role) && !isSecure(e) { let v = str(e, "AXValue"); if !v.isEmpty && v.count <= 40 { return v } }
  let id = str(e, "AXIdentifier"); if !id.isEmpty && !id.hasPrefix("_NS:") { return id }
  // A box known only by its hint (Teams' search: "Search or ask Copilot (⌘ E)").
  if EDITABLE.contains(role) { let ph = str(e, "AXPlaceholderValue"); if !ph.isEmpty && ph.count <= 60 { return ph } }
  // A field named by the label next to it (Word's Insert Table: "Number of columns:" — 2026-12-26).
  if EDITABLE.contains(role) || role == "AXIncrementor" || role == "AXPopUpButton" {
    if let t = attr(e, "AXTitleUIElement") { let tl = t as! AXUIElement; let s = str(tl, "AXValue").isEmpty ? str(tl, "AXTitle") : str(tl, "AXValue"); if !s.isEmpty && s.count <= 60 { return s } }
    if let p = attr(e, "AXParent") {
      let sib = kids(p as! AXUIElement)
      if let i = sib.firstIndex(where: { CFEqual($0, e) }) {
        for j in stride(from: i - 1, through: max(0, i - 3), by: -1) where str(sib[j], "AXRole") == "AXStaticText" {
          let s = str(sib[j], "AXValue"); if !s.isEmpty && s.count <= 60 { return s }
        }
      }
    }
  }
  return ""
}

/// Controls that web-based apps (Teams) expose with a name and focus but without declaring AXPress:
/// they are pressed by focusing them and pressing Space / Return (AX probe of Teams, 2026-12-24: 0 → 201 elements).
let FOCUS_PRESS: Set<String> = ["AXButton", "AXRadioButton", "AXCheckBox", "AXLink", "AXMenuButton", "AXPopUpButton", "AXTab", "AXRow", "AXCell", "AXSwitch", "AXMenuItem"]

func actionable(_ e: AXUIElement, _ role: String) -> Bool {
  let a = actions(e)
  if a.contains("AXPress") || a.contains("AXPick") || a.contains("AXConfirm") { return true }
  if (role == "AXRow" || role == "AXCell") && settable(e, "AXSelected") { return true }
  if EDITABLE.contains(role) { return settable(e, "AXFocused") }
  return FOCUS_PRESS.contains(role) && settable(e, "AXFocused")
}

let MAX_ITEMS = 400
var cache: [String: (el: AXUIElement, role: String)] = [:]
var cachePid: pid_t = 0

/// The app the user is working in: the frontmost app, unless that is us (the main window was just clicked);
/// then the top-most on-screen window that is not ours. Window order alone picked the wrong app when
/// Stage Manager kept another app's window on top (verification test, 2026-12-23).
/// The front app as LaunchServices knows it NOW. NSWorkspace.frontmostApplication goes stale in this long-running,
/// window-less helper (it stayed at Firefox while Teams, Word, Excel and Outlook were brought forward — 2026-12-24),
/// so ask `lsappinfo` each time (~10 ms).
/// NSRunningApplication(processIdentifier:) came back nil on the worker thread for Excel's pid, alive and in front,
/// after its dialog closed (2026-12-26, "no target app" / "no element list"): look it up in the workspace's list too.
func runningApp(_ pid: pid_t) -> NSRunningApplication? {
  if let a = NSRunningApplication(processIdentifier: pid) { return a }
  let find = { NSWorkspace.shared.runningApplications.first { $0.processIdentifier == pid } }
  return Thread.isMainThread ? find() : DispatchQueue.main.sync(execute: find)
}

func frontPid() -> pid_t? {
  func run(_ args: [String]) -> String {
    let p = Process(); p.executableURL = URL(fileURLWithPath: "/usr/bin/lsappinfo"); p.arguments = args
    let pipe = Pipe(); p.standardOutput = pipe; p.standardError = FileHandle.nullDevice
    do { try p.run() } catch { return "" }
    let data = pipe.fileHandleForReading.readDataToEndOfFile(); p.waitUntilExit()
    return String(data: data, encoding: .utf8) ?? ""
  }
  let asn = run(["front"]).trimmingCharacters(in: .whitespacesAndNewlines)
  guard asn.hasPrefix("ASN:") else { return nil }
  let info = run(["info", "-only", "pid", asn])
  guard let r = info.range(of: #"=\s*(\d+)"#, options: .regularExpression) else { return nil }
  return pid_t(info[r].filter { $0.isNumber })
}

/// How the last targetApp() chose: "frontmost" (LaunchServices now), "axfocus", "windows" (top-most window), or "none".
var targetVia = "none"

/// A utility that LaunchServices reports in front with only a status strip or panel (Typeless' "Status" window,
/// 2026-12-26) is not the app the person works in: it needs a standard window to be the target.
func hasStandardWindow(_ pid: pid_t) -> Bool {
  let root = AXUIElementCreateApplication(pid)
  var wins = (attr(root, "AXWindows") as? [AXUIElement]) ?? []
  if let f = attr(root, "AXFocusedWindow") { wins.append(f as! AXUIElement) }
  if wins.isEmpty { return true }  // no window at all (Finder on the desktop): still the app in front
  // A dialog counts when it is a real one: Typeless' "Status" is a 1×1 AXDialog.
  return wins.contains { w in
    let sub = str(w, "AXSubrole"), f = frame(w)
    return sub == "AXStandardWindow" || (sub == "AXDialog" && f.width >= 200 && f.height >= 60)
  }
}

func targetApp(skip: pid_t) -> NSRunningApplication? {
  // 1. NSWorkspace's frontmost app: current now that the main thread runs a run loop (it used to stay at its first
  //    value). The AX question below returned nothing in the helper (2026-12-24), and the window-order guess then
  //    picked Firefox while the owner worked in Teams.
  if let p = frontPid(), p != skip, p != getpid(), let f = runningApp(p), f.activationPolicy == .regular, hasStandardWindow(p) {
    targetVia = "frontmost"; return f
  }
  var pid: pid_t = 0
  if let fa = attr(AXUIElementCreateSystemWide(), "AXFocusedApplication") { AXUIElementGetPid(fa as! AXUIElement, &pid) }
  if pid != 0, pid != skip, pid != getpid(), let f = runningApp(pid), f.activationPolicy == .regular { targetVia = "axfocus"; return f }
  // 3. The front app is this app (its window was just clicked): the top-most window of another app.
  let info = (CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]]) ?? []
  for w in info where (w[kCGWindowLayer as String] as? Int) == 0 {
    guard let pid = w[kCGWindowOwnerPID as String] as? pid_t, pid != skip, pid != getpid(),
          let app = runningApp(pid), app.activationPolicy == .regular else { continue }
    targetVia = "windows"; return app
  }
  targetVia = "none"
  return nil
}

/// The walk stops after `budget` seconds with what it has: a Finder "Recents" window (a live Spotlight query, hundreds
/// of rows) took ~25 s to list, and commands run one at a time, so a menu press queued behind it timed out.
/// Electron apps (Obsidian, and the same way of building Teams, VS Code, Claude) give most of what a person clicks as a
/// pressable AXGroup, not a button: Obsidian's New note / New folder / Sort, the sidebar's Files / Search, each tab,
/// and every row of the file tree (its name in the text right under it). Only 7 of its 39 pressable elements were
/// listed (2026-12-31). The name: the group's own title or description, else the first text directly under it.
func groupLabel(_ e: AXUIElement) -> String {
  for k in ["AXTitle", "AXDescription"] { let s = str(e, k); if !s.isEmpty && s.count <= 80 { return s } }
  for c in kids(e) where str(c, "AXRole") == "AXStaticText" {
    let v = str(c, "AXValue").replacingOccurrences(of: "\u{200B}", with: "").trimmingCharacters(in: .whitespaces)
    if !v.isEmpty && v.count <= 80 { return v }
  }
  return ""
}

/// A row of an Electron app's list that declares no action at all — Obsidian's file tree: each note is an unnamed
/// AXApplicationGroup, its name two levels down (row → group → text). Listed as an AXRow so pressElement clicks its
/// centre like a person (after a hit test), never a whole panel: row height only, name at most two levels down.
func listRowLabel(_ e: AXUIElement) -> String {
  guard str(e, "AXSubrole") == "AXApplicationGroup", str(e, "AXTitle").isEmpty, str(e, "AXDescription").isEmpty, !actions(e).contains("AXPress") else { return "" }
  let f = frame(e)
  guard f.height > 0, f.height <= 60 else { return "" }
  for c in kids(e) {
    for g in [c] + kids(c) where str(g, "AXRole") == "AXStaticText" {
      let v = str(g, "AXValue").replacingOccurrences(of: "\u{200B}", with: "").trimmingCharacters(in: .whitespaces)
      if !v.isEmpty && v.count <= 80 { return v }
    }
  }
  return ""
}

func collect(_ win: AXUIElement, budget: Double = 2.5, groups: Bool = false) -> (items: [(String, String, AXUIElement)], emptyWeb: Bool) {
  var out: [(String, String, AXUIElement)] = [], seen: [String: Int] = [:], visited = 0, sawWeb = false, webItems = 0
  let until = Date().addingTimeInterval(budget)
  func walk(_ e: AXUIElement, _ d: Int, _ inWeb: Bool) {
    visited += 1
    if d > 40 || visited > 6000 { return }
    if visited % 25 == 0 && Date() > until { visited = 6001; return }
    let role = str(e, "AXRole")
    let web = inWeb || role == "AXWebArea"
    if role == "AXWebArea" { sawWeb = true }
    let group = groups && role == "AXGroup" && actions(e).contains("AXPress")
    let row = groups && role == "AXGroup" && !group ? listRowLabel(e) : ""
    // An editable web area — Mail's message body, a rich editor in a native window — was in no list: the body could
    // not be pressed, and the planner tabbed about (24 of 77 typings in Mail failed). Writing Tools are offered on
    // editable text only, so that action marks it; listed as a text area, pressed like one (the caret goes in).
    let body = role == "AXWebArea" && actions(e).contains("AXShowWritingTools")
    if (ROLES.contains(role) && actionable(e, role)) || group || !row.isEmpty || body {
      var n = body ? (str(e, "AXDescription").isEmpty ? "body" : str(e, "AXDescription")) : !row.isEmpty ? row : group ? groupLabel(e) : label(e, role)
      let f = frame(e)
      if !n.isEmpty && f.width > 0 && f.height > 0 {
        seen[n, default: 0] += 1
        if seen[n]! > 1 { n += " #\(seen[n]!)" }
        out.append((n, body ? "AXTextArea" : row.isEmpty ? role : "AXRow", e))
        if web { webItems += 1 }
      }
    }
    for c in kids(e) { walk(c, d + 1, web) }
  }
  walk(win, 0, false)
  return (out, sawWeb && webItems == 0)
}

/// A password field: its value is never read, and nothing is typed into it.
func isSecure(_ e: AXUIElement) -> Bool { str(e, "AXSubrole") == "AXSecureTextField" || str(e, "AXRole") == "AXSecureTextField" }

func focusedSecure(_ root: AXUIElement) -> Bool {
  guard let f = attr(root, "AXFocusedUIElement") else { return false }
  return isSecure(f as! AXUIElement)
}

func focusedEditable(_ root: AXUIElement) -> Bool {
  guard let f = attr(root, "AXFocusedUIElement") else { return false }
  let e = f as! AXUIElement
  return EDITABLE.contains(str(e, "AXRole")) || ["AXSearchField"].contains(str(e, "AXRole"))
}

/// The pid owning the top-most element at a screen point, or nil.
func ownerPid(_ x: Double, _ y: Double) -> Int? {
  var hit: AXUIElement?
  guard AXUIElementCopyElementAtPosition(AXUIElementCreateSystemWide(), Float(x), Float(y), &hit) == .success, let h = hit else { return nil }
  var p: pid_t = 0
  AXUIElementGetPid(h, &p)
  return Int(p)
}

/// prefer + frontWas: an app opened in the background stays the target while the app in front is still the one
/// that was in front when it was opened; once the user switches apps, the app in front is the target again.
/// A window that sticks out past its display (a new Office window cascaded off the edge, Stage Manager pushing it
/// right, a display that became smaller) hides buttons from the person and from the list: move it back inside the
/// display's visible area, shrinking it only when it is larger than that. Full-screen and minimised windows are left
/// alone. Returns what changed, or nil.
func fitWindow(_ w: AXUIElement) -> [String: Any]? {
  if (attr(w, "AXFullScreen") as? Bool) == true || (attr(w, "AXMinimized") as? Bool) == true { return nil }
  let f = frame(w)
  guard f.width > 40, f.height > 40, let primary = NSScreen.screens.first else { return nil }
  let h = primary.frame.height
  // Visible areas in accessibility coordinates (top-left origin, y down).
  let areas = NSScreen.screens.map { s in CGRect(x: s.visibleFrame.minX, y: h - s.visibleFrame.maxY, width: s.visibleFrame.width, height: s.visibleFrame.height) }
  let full = NSScreen.screens.map { s in CGRect(x: s.frame.minX, y: h - s.frame.maxY, width: s.frame.width, height: s.frame.height) }
  // The display that holds most of the window.
  guard let i = full.indices.max(by: { full[$0].intersection(f).area < full[$1].intersection(f).area }) else { return nil }
  let a = areas[i]
  if a.insetBy(dx: -2, dy: -2).contains(f) { return nil }
  let size = CGSize(width: min(f.width, a.width), height: min(f.height, a.height))
  let origin = CGPoint(x: min(max(f.minX, a.minX), a.maxX - size.width), y: min(max(f.minY, a.minY), a.maxY - size.height))
  guard settable(w, "AXPosition") else { return nil }
  var o = origin, z = size
  // Move first (a window partly off the left edge may refuse to grow there), then size, then move again: some apps
  // keep the old origin after a resize.
  if let v = AXValueCreate(.cgPoint, &o) { AXUIElementSetAttributeValue(w, "AXPosition" as CFString, v) }
  if size != f.size, settable(w, "AXSize"), let v = AXValueCreate(.cgSize, &z) { AXUIElementSetAttributeValue(w, "AXSize" as CFString, v) }
  if let v = AXValueCreate(.cgPoint, &o) { AXUIElementSetAttributeValue(w, "AXPosition" as CFString, v) }
  let g = frame(w)
  let r: (CGRect) -> [Int] = { [Int($0.minX), Int($0.minY), Int($0.width), Int($0.height)] }
  return ["from": r(f), "to": r(g), "area": r(a), "inside": a.insetBy(dx: -2, dy: -2).contains(g)]
}

extension CGRect { var area: CGFloat { isNull ? 0 : width * height } }

/// fullscreen: the front window of app `pid` into (on) or out of macOS full screen, waiting for the animation (≤ 2.5 s).
/// SkyLive works in the app full screen by default (owner, 2026-12-30): what the person sees and what GPT-Live sees
/// are the same picture, with nothing else beside it, and the capsule floats above. `was` is the state before.
func setFullScreen(_ pid: pid_t, _ on: Bool) -> [String: Any] {
  let root = AXUIElementCreateApplication(pid)
  guard let wv = attr(root, "AXFocusedWindow") ?? (attr(root, "AXWindows") as? [AXUIElement])?.first.map({ $0 as CFTypeRef }) else { return ["ok": false, "error": "no window"] }
  let w = wv as! AXUIElement
  let was = (attr(w, "AXFullScreen") as? Bool) == true
  if was == on { return ["ok": true, "was": was, "now": was] }
  if (attr(w, "AXMinimized") as? Bool) == true { return ["ok": false, "error": "minimised", "was": was] }
  guard settable(w, "AXFullScreen") else { return ["ok": false, "error": "no full screen for this window", "was": was] }
  AXUIElementSetAttributeValue(w, "AXFullScreen" as CFString, (on ? kCFBooleanTrue : kCFBooleanFalse) as CFTypeRef)
  let until = Date().addingTimeInterval(2.5)
  while Date() < until {
    if ((attr(w, "AXFullScreen") as? Bool) == true) == on { break }
    Thread.sleep(forTimeInterval: 0.1)
  }
  let now = (attr(w, "AXFullScreen") as? Bool) == true
  return ["ok": now == on, "was": was, "now": now]
}

/// winframe: the front window of app `pid` set to `to` (accessibility points), or with `to` nil to the visible area
/// of the display that holds most of it (no full-screen Space, the menu bar and Dock left free). Before content is
/// zoomed to be read, so the zoomed content still fits (zoomed in a smaller window, an invoice's prices and total
/// were pushed out of view, 2026-12-30); `from` is what it was, to put it back. Full-screen and minimised windows
/// are left alone.
func setWindowFrame(_ pid: pid_t, _ to: CGRect?) -> [String: Any] {
  let root = AXUIElementCreateApplication(pid)
  guard let wv = attr(root, "AXFocusedWindow") ?? (attr(root, "AXWindows") as? [AXUIElement])?.first.map({ $0 as CFTypeRef }) else { return ["ok": false, "error": "no window"] }
  let w = wv as! AXUIElement
  if (attr(w, "AXFullScreen") as? Bool) == true || (attr(w, "AXMinimized") as? Bool) == true { return ["ok": false, "error": "full screen or minimised"] }
  guard settable(w, "AXPosition"), settable(w, "AXSize") else { return ["ok": false, "error": "not resizable"] }
  let f = frame(w)
  var target = to ?? .null
  if to == nil {
    guard let primary = NSScreen.screens.first else { return ["ok": false, "error": "no display"] }
    let h = primary.frame.height
    let areas = NSScreen.screens.map { s in CGRect(x: s.visibleFrame.minX, y: h - s.visibleFrame.maxY, width: s.visibleFrame.width, height: s.visibleFrame.height) }
    let full = NSScreen.screens.map { s in CGRect(x: s.frame.minX, y: h - s.frame.maxY, width: s.frame.width, height: s.frame.height) }
    guard let i = full.indices.max(by: { full[$0].intersection(f).area < full[$1].intersection(f).area }) else { return ["ok": false, "error": "no display"] }
    target = areas[i]
  }
  var o = target.origin, z = target.size
  if let v = AXValueCreate(.cgPoint, &o) { AXUIElementSetAttributeValue(w, "AXPosition" as CFString, v) }
  if let v = AXValueCreate(.cgSize, &z) { AXUIElementSetAttributeValue(w, "AXSize" as CFString, v) }
  if let v = AXValueCreate(.cgPoint, &o) { AXUIElementSetAttributeValue(w, "AXPosition" as CFString, v) }
  let r: (CGRect) -> [Int] = { [Int($0.minX), Int($0.minY), Int($0.width), Int($0.height)] }
  return ["ok": true, "from": r(f), "to": r(frame(w))]
}

/// The window the list was read from: a key that presses what has focus checks it is still the one in front.
var cacheWindow: (title: String, subrole: String) = ("", "")

/// freefall's dialog race: a dialog that opened after the list was read takes Return / Space as a press of its
/// default button ("Delete 3 items?"). The key is refused; the planner reads the dialog next turn.
func dialogOpenedSinceList() -> Bool {
  guard let w = attr(AXUIElementCreateApplication(cachePid), "AXFocusedWindow").map({ $0 as! AXUIElement }) else { return false }
  let sub = str(w, "AXSubrole"), title = str(w, "AXTitle")
  let isDialog = sub == "AXDialog" || sub == "AXSystemDialog" || str(w, "AXRole") == "AXSheet" || kids(w).contains { str($0, "AXRole") == "AXSheet" }
  return isDialog && (title != cacheWindow.title || sub != cacheWindow.subrole)
}

var electronAsked = Set<pid_t>()
/// Chromium inside: Electron apps (Obsidian, VS Code, Teams, Claude) and Chromium browsers (Chrome, Edge, Brave) —
/// each ships a "<Name> Framework.framework" (Electron Framework, Google Chrome Framework, Microsoft Edge Framework).
/// They build their accessibility tree only when asked, report web boxes, and drop text-carrying key events: Chrome
/// gave "no focused element" in a page's input while Electron apps were already handled (2026-12-31).
var chromiumCache: [String: Bool] = [:]
func isElectron(_ app: NSRunningApplication) -> Bool {
  guard let url = app.bundleURL else { return false }
  if let c = chromiumCache[url.path] { return c }
  let fw = url.appendingPathComponent("Contents/Frameworks")
  let names = (try? FileManager.default.contentsOfDirectory(atPath: fw.path)) ?? []
  let yes = names.contains { $0.hasSuffix(" Framework.framework") } || !webHelperPaths(url).isEmpty
  chromiumCache[url.path] = yes
  return yes
}

/// Helper apps inside the bundle that carry a Chromium engine: the new Teams draws its whole window in
/// "Microsoft Teams WebView.app" (Microsoft Edge Framework, in Contents/Helpers), while its own Frameworks hold only
/// MSWebView2.framework. Its window's "Web content" group was empty (0 elements, 2027-01-01) until that helper
/// process was asked for its accessibility tree; then 55 elements (the chat list, Audio call, Type a message, Send).
func webHelperPaths(_ url: URL) -> [String] {
  let dir = url.appendingPathComponent("Contents/Helpers")
  let apps = ((try? FileManager.default.contentsOfDirectory(atPath: dir.path)) ?? []).filter { $0.hasSuffix(".app") }
  return apps.map { dir.appendingPathComponent($0).path }.filter { p in
    let f = ((try? FileManager.default.contentsOfDirectory(atPath: p + "/Contents/Frameworks")) ?? [])
    return f.contains { $0.hasSuffix(" Framework.framework") }
  }
}

/// Ask an app's Chromium helper processes (webHelperPaths) to build their accessibility trees.
func askWebHelpers(_ app: NSRunningApplication) {
  guard let url = app.bundleURL else { return }
  let paths = webHelperPaths(url)
  if paths.isEmpty { return }
  for r in NSWorkspace.shared.runningApplications where paths.contains(where: { r.bundleURL?.path == $0 }) {
    let h = AXUIElementCreateApplication(r.processIdentifier)
    AXUIElementSetAttributeValue(h, "AXManualAccessibility" as CFString, kCFBooleanTrue)
    AXUIElementSetAttributeValue(h, "AXEnhancedUserInterface" as CFString, kCFBooleanTrue)
  }
}

/// The front window's file, from AXDocument (a file URL in most apps), as a plain path.
func documentPath(_ w: AXUIElement) -> String? {
  let d = str(w, "AXDocument")
  if d.isEmpty { return nil }
  if let u = URL(string: d), u.isFileURL { return u.path }
  return d.hasPrefix("/") ? d : nil
}

/// The target app's front window as a JPEG (the planner's screenshot, freefall's design): `screencapture -l` of that
/// window only (covered windows are captured as they are, nothing else on screen is), scaled to at most `maxW` px.
/// Returns the image size and the window's frame in screen points, so a point on the image maps back to the screen.
func sckWindowImage(_ id: CGWindowID, width: Int, height: Int) -> CGImage? {
  guard width > 0, height > 0 else { return nil }
  let sem = DispatchSemaphore(value: 0)
  var out: CGImage?
  SCShareableContent.getExcludingDesktopWindows(false, onScreenWindowsOnly: false) { content, _ in
    guard let w = content?.windows.first(where: { $0.windowID == id }) else { sem.signal(); return }
    let cfg = SCStreamConfiguration()
    cfg.width = width; cfg.height = height; cfg.showsCursor = false
    SCScreenshotManager.captureImage(contentFilter: SCContentFilter(desktopIndependentWindow: w), configuration: cfg) { img, _ in out = img; sem.signal() }
  }
  _ = sem.wait(timeout: .now() + 3)
  return out
}

func windowShot(_ pid: pid_t, maxW: Int) -> [String: Any] {
  // All windows, not only those on screen: with Stage Manager an app behind is a thumbnail at the side and its window
  // is "off screen", yet screencapture -l still reads its own buffer (the fixture behind Firefox, 2026-12-27).
  let info = (CGWindowListCopyWindowInfo([.optionAll, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]]) ?? []
  // The app's main window: the largest of its normal windows (the first in the list can be a 32 pt toolbar strip).
  let area: ([String: Any]) -> Double = { d in let b = d[kCGWindowBounds as String] as? [String: Any]; return ((b?["Width"] as? Double) ?? 0) * ((b?["Height"] as? Double) ?? 0) }
  let mine = info.filter { ($0[kCGWindowOwnerPID as String] as? pid_t) == pid && ($0[kCGWindowLayer as String] as? Int) == 0 }
  // The window the person sees for this app: the one named like its focused window, else the largest; a Stage
  // Manager thumbnail (99×99) or an empty helper window gives no useful picture, so none is sent.
  let axTitle = attr(AXUIElementCreateApplication(pid), "AXFocusedWindow").map { str($0 as! AXUIElement, "AXTitle") } ?? ""
  let named = axTitle.isEmpty ? [] : mine.filter { ($0[kCGWindowName as String] as? String) == axTitle }
  let bigEnough: ([String: Any]) -> Bool = { d in let b = d[kCGWindowBounds as String] as? [String: Any]; return ((b?["Width"] as? Double) ?? 0) >= 200 && ((b?["Height"] as? Double) ?? 0) >= 150 }
  guard let w = (named.isEmpty ? mine : named).filter(bigEnough).max(by: { area($0) < area($1) }),
        let num = w[kCGWindowNumber as String] as? Int,
        let b = w[kCGWindowBounds as String] as? [String: Any] else { return ["ok": false, "error": "no window"] }
  let frame = CGRect(x: (b["X"] as? Double) ?? 0, y: (b["Y"] as? Double) ?? 0, width: (b["Width"] as? Double) ?? 0, height: (b["Height"] as? Double) ?? 0)
  // ScreenCaptureKit, in process and already at the size sent: ~0.2 s, where screencapture + PNG decode + redraw
  // took ~2.8 s a turn. screencapture stays as the fallback.
  if let cg = sckWindowImage(CGWindowID(num), width: min(maxW, Int(frame.width * 2)), height: Int(Double(min(maxW, Int(frame.width * 2))) * frame.height / max(1, frame.width))) {
    let bmp = NSBitmapImageRep(cgImage: cg)
    if let jpg = bmp.representation(using: .jpeg, properties: [.compressionFactor: 0.72]) {
      return ["ok": true, "w": cg.width, "h": cg.height, "x": Int(frame.minX), "y": Int(frame.minY), "sw": Int(frame.width), "sh": Int(frame.height), "jpeg": jpg.base64EncodedString(), "via": "sck"]
    }
  }
  let file = NSTemporaryDirectory() + "alc-shot-\(getpid())-\(num).png"
  let p = Process(); p.executableURL = URL(fileURLWithPath: "/usr/sbin/screencapture"); p.arguments = ["-x", "-o", "-l", String(num), file]
  do { try p.run() } catch { return ["ok": false, "error": "screencapture: \(error)"] }
  p.waitUntilExit()
  defer { try? FileManager.default.removeItem(atPath: file) }
  guard let img = NSImage(contentsOfFile: file), let rep = img.representations.first else { return ["ok": false, "error": "no image (screen recording permission?)"] }
  let srcW = rep.pixelsWide, srcH = rep.pixelsHigh
  let scale = min(1.0, Double(maxW) / Double(max(1, srcW)))
  let outW = max(1, Int(Double(srcW) * scale)), outH = max(1, Int(Double(srcH) * scale))
  guard let bmp = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: outW, pixelsHigh: outH, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0) else { return ["ok": false, "error": "bitmap"] }
  NSGraphicsContext.saveGraphicsState()
  NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: bmp)
  img.draw(in: NSRect(x: 0, y: 0, width: outW, height: outH))
  NSGraphicsContext.restoreGraphicsState()
  guard let jpg = bmp.representation(using: .jpeg, properties: [.compressionFactor: 0.72]) else { return ["ok": false, "error": "jpeg"] }
  return ["ok": true, "w": outW, "h": outH, "x": Int(frame.minX), "y": Int(frame.minY), "sw": Int(frame.width), "sh": Int(frame.height), "jpeg": jpg.base64EncodedString()]
}

/// The window's static text (labels, values of read-only fields), for the planner's "Text on screen": what a
/// question is answered from when there is no usable screenshot (Stage Manager thumbnails).
/// Only what is inside the window's frame (a long page's text scrolled away is not on screen), and a repeated text
/// is kept unless it is at the same place (an invoice's "$200" price and "$200" amount are two cells, 2026-12-30).
func screenTexts(_ win: AXUIElement, max: Int = 60) -> [[String: Any]] {
  var out: [[String: Any]] = [], visited = 0, seen = Set<String>()
  let until = Date().addingTimeInterval(1.0)
  let wf = frame(win)
  func walk(_ e: AXUIElement, _ d: Int) {
    visited += 1
    if d > 30 || visited > 1500 || out.count >= max { return }
    if visited % 25 == 0 && Date() > until { visited = 1501; return }
    let role = str(e, "AXRole")
    if role == "AXStaticText" || role == "AXHeading" {
      let t = str(e, "AXValue").isEmpty ? str(e, "AXTitle") : str(e, "AXValue")
      let f = frame(e)
      let key = "\(t)@\(Int(f.minX)),\(Int(f.minY))"
      let visible = wf.width <= 0 || f.intersects(wf)
      if !t.isEmpty && t.count <= 300 && !seen.contains(key) && f.width > 0 && visible { seen.insert(key); out.append(["text": t, "x": Int(f.minX), "y": Int(f.minY)]) }
    }
    for c in kids(e) { walk(c, d + 1) }
  }
  walk(win, 0)
  return out
}

func axList(skip: pid_t, pid: pid_t, prefer: pid_t = 0, frontWas: pid_t = 0, texts: Bool = false) -> [String: Any] {
  guard AXIsProcessTrusted() else { return ["ok": false, "error": "not trusted"] }
  let t0 = Date()
  var chosen: NSRunningApplication? = pid != 0 ? runningApp(pid) : targetApp(skip: skip)
  if pid == 0, prefer != 0, let front = chosen, front.processIdentifier == frontWas || front.processIdentifier == prefer,
     let p = runningApp(prefer), !p.isTerminated { chosen = p }
  guard let app = chosen else { return ["ok": false, "error": "no target app"] }
  let root = AXUIElementCreateApplication(app.processIdentifier)
  // Electron apps (VS Code, Slack, Teams' desktop app) build their accessibility tree only when a client asks for
  // it: VS Code listed 0 elements, so every editor request went to Codex (2026-12-26, freefall's suite).
  // WebKit views in native apps do the same: Mail's message body was in no list until a client asked (26 elements
  // before, 27 with "message body" after, 2026-12-31). Every app is asked once; only Chromium ones are waited for.
  if !electronAsked.contains(app.processIdentifier) {
    electronAsked.insert(app.processIdentifier)
    AXUIElementSetAttributeValue(root, "AXManualAccessibility" as CFString, kCFBooleanTrue)
    if isElectron(app) {
      AXUIElementSetAttributeValue(root, "AXEnhancedUserInterface" as CFString, kCFBooleanTrue)
      askWebHelpers(app)
      usleep(600_000)
    } else {
      usleep(300_000)  // Mail's body came on the second read only: the tree is built just after the ask
    }
  }
  let win = (attr(root, "AXFocusedWindow").map { $0 as! AXUIElement }) ?? ((attr(root, "AXWindows") as? [AXUIElement])?.first)
  guard let w = win else { return ["ok": true, "app": app.localizedName ?? "", "pid": app.processIdentifier, "window": "", "focusedEditable": false, "elements": [], "ms": 0] }
  let fitted = fitWindow(w)
  if fitted != nil { usleep(250_000) }
  let toolbar = (attr(w, "AXFullScreen") as? Bool) == true ? setFullScreenToolbar(app.processIdentifier, on: true) : nil
  if toolbar != nil { usleep(400_000) }  // the toolbar slides in; its elements are listed after
  let groups = isElectron(app)
  var r = collect(w, groups: groups)
  // Asked once per process, an Electron app that had only just started never built its tree: every turn of
  // daily-obsidian-001 listed 0 elements, the later cases (Obsidian already up) 39 (2026-12-31). Empty: ask again.
  // Claude desktop listed nothing on the first reads for a few seconds after it came up (2027-01-02): up to 3 tries.
  var tries = 0
  while groups && r.items.isEmpty && tries < 3 {
    tries += 1
    AXUIElementSetAttributeValue(root, "AXManualAccessibility" as CFString, kCFBooleanTrue)
    askWebHelpers(app)
    usleep(800_000)
    r = collect(w, groups: groups)
  }
  // Web engines build their accessibility tree on the first request (Safari, WKWebView): read once more.
  if r.items.isEmpty { usleep(500_000); r = collect(w, groups: groups) }
  // A web area with nothing listed in it yet (Mail's body just after the app started): read again, up to 1.2 s more.
  for _ in 0..<3 where r.emptyWeb { usleep(400_000); r = collect(w, groups: groups) }
  // A very long list (Outlook: 1290) slows the model down: keep what is on screen first, at most MAX_ITEMS.
  if r.items.count > MAX_ITEMS {
    let on = r.items.filter { onScreen(frame($0.2)) || EDITABLE.contains($0.1) }
    let off = r.items.filter { !(onScreen(frame($0.2)) || EDITABLE.contains($0.1)) }
    r.items = Array((on + off).prefix(MAX_ITEMS))
  }
  cache = [:]; cachePid = app.processIdentifier; lastEditable = nil
  cacheWindow = (title: str(w, "AXTitle"), subrole: str(w, "AXSubrole"))
  for (n, role, e) in r.items { cache[n] = (e, role) }
  let elements: [[String: Any]] = r.items.map { (n, role, e) in
    let f = frame(e)
    var o: [String: Any] = ["name": n, "role": role, "x": Int(f.minX), "y": Int(f.minY), "w": Int(f.width), "h": Int(f.height)]
    if isSecure(e) { o["secure"] = true }
    return o
  }
  let wf = frame(w)
  return ["ok": true, "app": app.localizedName ?? "", "pid": app.processIdentifier, "window": str(w, "AXTitle"), "via": pid != 0 ? "pid" : targetVia,
          "frame": [Int(wf.origin.x), Int(wf.origin.y), Int(wf.width), Int(wf.height)],
          "focusedEditable": focusedEditable(root), "focusedSecure": focusedSecure(root), "elements": elements,
          "ms": Int(Date().timeIntervalSince(t0) * 1000)].merging(fitted.map { ["fitted": $0] } ?? [:]) { a, _ in a }
    .merging(toolbar.map { ["toolbarShown": $0] } ?? [:]) { a, _ in a }
    .merging(documentPath(w).map { ["document": $0] } ?? [:]) { a, _ in a }
    .merging(texts ? ["texts": screenTexts(w)] : [:]) { a, _ in a }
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
/// Background mode: never move the real pointer or post input to the frontmost app.
var background = false

func hitClick(_ e: AXUIElement) -> Bool {
  if background { return false }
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

/// The text field / box the last step put the caret in: an app that is not in front has no "focused element", so
/// typing goes here instead (web fixture, 2026-12-24: "no focused element" in background mode).
var lastEditable: AXUIElement? = nil
/// How the last row was opened (press / focus+return / pointer), reported with axact so the faster way can be chosen.
var openedBy = ""

func pressElement(_ el: AXUIElement, _ role: String) -> Bool {
  let a = actions(el)
  if EDITABLE.contains(role) { lastEditable = el }
  if EDITABLE.contains(role) && settable(el, "AXFocused") {  // "press" on a text field: put the caret there
    if AXUIElementSetAttributeValue(el, "AXFocused" as CFString, kCFBooleanTrue) == .success { return true }
    // A web field sometimes refuses focus while the page settles (1 in 5 in the app run): press, then click it.
    if a.contains("AXPress"), AXUIElementPerformAction(el, "AXPress" as CFString) == .success { return true }
    return hitClick(el)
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
  // A control in a web page that declares no action (Teams' Calls / Chat / Calendar): click it like a person. A press
  // or a focused Space "changed" something (hover, focus ring) without navigating, so it looked done (2026-12-24).
  if inWeb(el) && FOCUS_PRESS.contains(role) && role != "AXRow" && role != "AXCell" { return pointerClick(el) }
  // No declared action (web content in Teams): try AXPress anyway — but Teams' Send button returns success and does
  // nothing (2026-12-24), so only count it when the window changed; otherwise focus it and press the key a person would.
  let before = fingerprint(cachePid)
  if AXUIElementPerformAction(el, "AXPress" as CFString) == .success {
    usleep(350_000)
    if fingerprint(cachePid) != before { return true }
  }
  if settable(el, "AXFocused"), AXUIElementSetAttributeValue(el, "AXFocused" as CFString, kCFBooleanTrue) == .success {
    usleep(80_000)
    // Only press a key when the focus really is on this element: in Teams the focus stayed elsewhere and Return
    // opened another person's chat (2026-12-24).
    guard (attr(el, "AXFocused") as? Bool) == true else { lastError = "could not focus \(label(el, role))"; return pointerClick(el) }
    let key = (role == "AXRow" || role == "AXCell" || role == "AXLink") ? "return" : "space"
    // Count the key only when the window changed: Teams' Calls button took the focus and ignored Space (2026-12-24).
    if sendKey(key, []) {
      for _ in 0..<5 { usleep(120_000); if fingerprint(cachePid) != before { return true } }
    }
  }
  return pointerClick(el)
}

/// Rows in web apps that open only on a real pointer press (Teams' chat list). Owner's choice: bring the app to the
/// front, click the element's centre (hit-tested: it must be that element), and put the pointer back where it was.
func pointerClick(_ el: AXUIElement) -> Bool {
  guard inWeb(el) || !background else { return false }
  guard ensureFront() else { lastError = "the app did not come to the front"; return false }
  if !onScreen(frame(el)) { scrollIntoView(el) }
  let back = CGEvent(source: nil)?.location ?? .zero
  // The point must be inside the element and belong to the target app (web rows nest deeper than hitClick's check).
  let f = frame(el)
  guard f.width > 0, onScreen(f) else { lastError = "not on screen"; return false }
  let p = CGPoint(x: f.midX, y: f.midY)
  guard ownerPid(Double(p.x), Double(p.y)) == Int(cachePid) else { lastError = "something covers it"; return false }
  click(x: Double(p.x), y: Double(p.y), count: 1, right: false)
  let ok = true
  usleep(60_000)
  let mv = CGEvent(mouseEventSource: nil, mouseType: .mouseMoved, mouseCursorPosition: back, mouseButton: .left); mark(mv); mv?.post(tap: .cghidEventTap)
  return ok
}

/// Text goes straight into the focused element (synthetic keystrokes were silently dropped in S11).
var lastError = ""

/// Web editors (Teams) take text and Return only as real key presses while their app is in front (web fixture,
/// 2026-12-24: in the background, and through accessibility writes, the page saw nothing). Owner's decision (A): bring
/// the app forward for typing, check that it really is in front, and send the keys to that app's process only — a key
/// must never land in another app (a Return once reached the terminal).
func ensureFront() -> Bool {
  if frontPid() == cachePid { return true }
  guard let app = runningApp(cachePid) else { return false }
  bringToFront(app)
  for _ in 0..<15 { usleep(100_000); if frontPid() == cachePid { usleep(150_000); return true } }
  return false
}

/// Real key presses pass through the current input method first: with Sogou Pinyin selected the letters became a
/// pinyin composition and never reached Excel's cell or name box (2026-12-26), while Return still did. While this
/// helper types, it switches to the ASCII keyboard layout and switches back to the person's input method afterwards.
var savedInput: TISInputSource? = nil

func useKeyboardLayout() { DispatchQueue.main.sync { selectLayout() } }

func selectLayout() {
  if savedInput != nil { return }
  guard let cur = TISCopyCurrentKeyboardInputSource()?.takeRetainedValue() else { return }
  let type = TISGetInputSourceProperty(cur, kTISPropertyInputSourceType).map { Unmanaged<CFString>.fromOpaque($0).takeUnretainedValue() as String } ?? ""
  if type == (kTISTypeKeyboardLayout as String) { return }
  guard let ascii = TISCopyCurrentASCIICapableKeyboardLayoutInputSource()?.takeRetainedValue(), TISSelectInputSource(ascii) == noErr else { return }
  savedInput = cur
  usleep(120_000)
}

func restoreInput() {
  guard savedInput != nil else { return }
  usleep(80_000)  // the app handles the last keys under the layout they were typed in
  DispatchQueue.main.sync { if let s = savedInput { TISSelectInputSource(s) }; savedInput = nil }
}

/// The current input source's id, for tests.
func inputSourceID() -> String {
  guard let cur = TISCopyCurrentKeyboardInputSource()?.takeRetainedValue(), let p = TISGetInputSourceProperty(cur, kTISPropertyInputSourceID) else { return "" }
  return Unmanaged<CFString>.fromOpaque(p).takeUnretainedValue() as String
}

func keyToApp(_ code: CGKeyCode, _ f: CGEventFlags = []) {
  useKeyboardLayout()
  let src = CGEventSource(stateID: .hidSystemState)
  let d = CGEvent(keyboardEventSource: src, virtualKey: code, keyDown: true); d?.flags = f; mark(d); d?.postToPid(cachePid)
  let u = CGEvent(keyboardEventSource: src, virtualKey: code, keyDown: false); u?.flags = f; mark(u); u?.postToPid(cachePid)
}

/// US-layout characters typed with Shift, by the key they are on.
let SHIFTED: [Character: String] = ["!": "1", "@": "2", "#": "3", "$": "4", "%": "5", "^": "6", "&": "7", "*": "8", "(": "9", ")": "0",
  "_": "-", "+": "=", "{": "[", "}": "]", "|": "\\", ":": ";", "\"": "'", "<": ",", ">": ".", "?": "/", "~": "`"]

/// The key (and Shift) for a character on the ASCII layout, or nil (Chinese, emoji, accented letters).
func keyFor(_ ch: Character) -> (CGKeyCode, Bool)? {
  if ch == " " { return (49, false) }
  if ch == "\n" { return (36, false) }
  if ch == "\t" { return (48, false) }
  let s = String(ch)
  if ch != "+", s.count == 1, let c = keyCodes[s], s.unicodeScalars.first!.isASCII { return (c, false) }
  if ch.isUppercase, ch.isASCII, let c = keyCodes[s.lowercased()] { return (c, true) }
  if let b = SHIFTED[ch], let c = keyCodes[b] { return (c, true) }
  return nil
}

/// Electron apps (Obsidian's quick switcher, its editor) drop the key events that carry text with key code 0: "abc
/// 2027" typed into the open quick switcher left it empty, while the same letters as real keys arrived (2026-12-31,
/// Sogou Pinyin selected — the layout switch is still made). So: real keys for what the ASCII layout has, and the rest
/// (Chinese) pasted — the person's clipboard saved first, every item and type, and put back. The app is in front
/// (every caller made sure), so the keys go through the system's event stream, as a person's do.
/// Paste a text into the app in front (it must be in front: every caller made sure), the person's clipboard saved —
/// every item, every type — and put back. No key presses for the text: an input method (Sogou Pinyin) cannot catch
/// it, an Electron or web editor cannot drop it, and any language goes in.
func pasteText(_ text: String) {
  guard !text.isEmpty else { return }
  let saved: [[NSPasteboard.PasteboardType: Data]] = DispatchQueue.main.sync {
    let pb = NSPasteboard.general
    let items = (pb.pasteboardItems ?? []).map { it in Dictionary(uniqueKeysWithValues: it.types.compactMap { t in it.data(forType: t).map { (t, $0) } }) }
    pb.clearContents(); pb.setString(text, forType: .string)
    return items
  }
  let src = CGEventSource(stateID: .hidSystemState)
  let d = CGEvent(keyboardEventSource: src, virtualKey: 9, keyDown: true); d?.flags = .maskCommand; mark(d); d?.post(tap: .cghidEventTap)
  let u = CGEvent(keyboardEventSource: src, virtualKey: 9, keyDown: false); u?.flags = .maskCommand; mark(u); u?.post(tap: .cghidEventTap)
  usleep(250_000)  // the app reads the clipboard before it is put back
  DispatchQueue.main.sync {
    let pb = NSPasteboard.general
    pb.clearContents()
    let items = saved.map { d -> NSPasteboardItem in let it = NSPasteboardItem(); for (t, v) in d { it.setData(v, forType: t) }; return it }
    if !items.isEmpty { pb.writeObjects(items) }
  }
}

/// Electron apps drop key events that carry text with key code 0; kept for typeToApp's callers.
func typeElectron(_ text: String) { pasteText(text) }

/// Text as key presses, to the target app's process only.
func typeToApp(_ text: String) {
  if let a = runningApp(cachePid), isElectron(a) { typeElectron(text); return }
  useKeyboardLayout()
  let src = CGEventSource(stateID: .hidSystemState)
  for scalar in text.unicodeScalars {
    var u = Array(String(scalar).utf16)
    let d = CGEvent(keyboardEventSource: src, virtualKey: 0, keyDown: true); d?.keyboardSetUnicodeString(stringLength: u.count, unicodeString: &u); mark(d); d?.postToPid(cachePid)
    let up = CGEvent(keyboardEventSource: src, virtualKey: 0, keyDown: false); up?.keyboardSetUnicodeString(stringLength: u.count, unicodeString: &u); mark(up); up?.postToPid(cachePid)
    usleep(12_000)
  }
}

/// Real key presses with the text, to the target app only in background mode (marked as ours for the watcher).
func typeKeys(_ text: String) {
  useKeyboardLayout()
  let src = CGEventSource(stateID: .hidSystemState)
  for scalar in text.unicodeScalars {
    var u = Array(String(scalar).utf16)
    let d = CGEvent(keyboardEventSource: src, virtualKey: 0, keyDown: true); d?.keyboardSetUnicodeString(stringLength: u.count, unicodeString: &u); mark(d)
    let up = CGEvent(keyboardEventSource: src, virtualKey: 0, keyDown: false); up?.keyboardSetUnicodeString(stringLength: u.count, unicodeString: &u); mark(up)
    if background { d?.postToPid(cachePid); up?.postToPid(cachePid) } else { d?.post(tap: .cghidEventTap); up?.post(tap: .cghidEventTap) }
    usleep(12_000)
  }
}

/// replace: the field's whole content becomes `text` (otherwise it is inserted at the caret / appended).
/// Web editors (Teams' message box) ignore a value set through accessibility — the page never sees an input event,
/// so nothing could be sent (2026-12-24). When the field does not show the text afterwards, real key presses type it.
/// The window's visible text in one string (for checking what typing did where a box reports no value).
func windowText(_ root: AXUIElement) -> String {
  guard let w = (attr(root, "AXFocusedWindow").map { $0 as! AXUIElement }) ?? ((attr(root, "AXWindows") as? [AXUIElement])?.first) else { return "" }
  return screenTexts(w, max: 400).compactMap { $0["text"] as? String }.joined(separator: "\n")
}

/// Set when the last typing could not be seen anywhere (reported, not failed).
var lastTypeUnconfirmed = false

/// How a text gets into the app (2026-12-31). One order for every app instead of a branch per app: of 58 typings in
/// VS Code 36 "failed", of 77 in Mail 24, nearly all "the box does not show the text" — a web or Electron editor
/// reports no value, so text that had arrived counted as missing and the planner went round.
///  1. A native text box (not in a web view, not Office, not an Electron app): the accessibility write, read back.
///  2. Everything else, and a native box that refused: pasted (pasteText) — no key presses for text.
///  3. Checked by what shows: the box's value, else the window's text, else anything that changed. Seen nowhere:
///     typed but unconfirmed (lastTypeUnconfirmed), not failed.
func insertText(_ text: String, replace replaceAsked: Bool = false) -> Bool {
  lastTypeUnconfirmed = false
  let root = AXUIElementCreateApplication(cachePid)
  let focused = attr(root, "AXFocusedUIElement").map { $0 as! AXUIElement }
  // Return: as before — a multi-line area takes the newline as text; otherwise the caller presses the key.
  if text == "\n" {
    guard let el = focused ?? lastEditable else { lastError = "no focused element"; return false }
    return setText(el, text, replace: false)
  }
  let el = focused ?? lastEditable
  if let e = el, isSecure(e) { lastError = "secure field"; return false }
  // A combo box holds one value (Excel's name box): typed over, never appended ("A1" became "A1C3", 2026-12-26).
  // Excel reports its window as focused while the caret is in the name box: the box pressed last counts.
  let box: AXUIElement? = el.flatMap { EDITABLE.contains(str($0, "AXRole")) ? $0 : nil } ?? lastEditable ?? el
  let replace = replaceAsked || (box.map { str($0, "AXRole") == "AXComboBox" } ?? false)
  let electron = runningApp(cachePid).map(isElectron) ?? false
  if let b = box, EDITABLE.contains(str(b, "AXRole")), !inWeb(b), !officeApp(), !electron {
    let before = str(b, "AXValue")
    if setText(b, text, replace: replace) {
      for _ in 0..<5 { usleep(60_000); let v = str(b, "AXValue"); if v.contains(text) || v != before { return true } }
    }
    // The write was refused, or accepted and nothing shows (Word's page, Excel's formula bar): pasted, once.
    if str(b, "AXValue") != before { return true }
  }
  guard el != nil || electron else { lastError = "no focused element"; return false }
  guard ensureFront() else { lastError = "the app did not come to the front"; return false }
  // A web box pressed last gets the focus back first (the page may have moved it).
  if let b = box, inWeb(b) { _ = AXUIElementSetAttributeValue(b, "AXFocused" as CFString, kCFBooleanTrue); usleep(120_000) }
  let target = attr(root, "AXFocusedUIElement").map { $0 as! AXUIElement } ?? box
  let beforeValue = target.map { str($0, "AXValue") } ?? ""
  let probe = String(text.trimmingCharacters(in: .whitespacesAndNewlines).prefix(24))
  let beforeText = windowText(root)
  if replace { _ = pressKey("a", ["cmd"]); usleep(60_000); _ = pressKey("delete", []); usleep(60_000) }
  pasteText(text)
  for i in 0..<10 {
    usleep(100_000)
    let v = target.map { str($0, "AXValue") } ?? ""
    if v.contains(text) || v != beforeValue { return true }
    if i % 3 == 2 {
      let now = windowText(root)
      if (!probe.isEmpty && now.contains(probe) && !beforeText.contains(probe)) || now != beforeText { return true }
    }
  }
  lastTypeUnconfirmed = true
  return true
}

func officeApp() -> Bool {
  let b = runningApp(cachePid)?.bundleIdentifier ?? ""
  return ["com.microsoft.Excel", "com.microsoft.Word", "com.microsoft.Powerpoint", "com.microsoft.Outlook"].contains(b)
}

func setText(_ el: AXUIElement, _ text: String, replace: Bool) -> Bool {
  if str(el, "AXRole") == "AXTextField" && settable(el, "AXValue") {  // web inputs ignore AXSelectedText
    let v = replace ? text : str(el, "AXValue") + text
    return AXUIElementSetAttributeValue(el, "AXValue" as CFString, v as CFString) == .success
  }
  if replace, settable(el, "AXValue") { return AXUIElementSetAttributeValue(el, "AXValue" as CFString, text as CFString) == .success }
  // No settable value (Excel's name box): select everything in it, then the typed text replaces the selection.
  if replace, settable(el, "AXSelectedTextRange"), settable(el, "AXSelectedText") {
    var all = CFRange(location: 0, length: (str(el, "AXValue") as NSString).length)
    if let r = AXValueCreate(.cfRange, &all), AXUIElementSetAttributeValue(el, "AXSelectedTextRange" as CFString, r) == .success {
      return AXUIElementSetAttributeValue(el, "AXSelectedText" as CFString, text as CFString) == .success
    }
  }
  if settable(el, "AXSelectedText") { return AXUIElementSetAttributeValue(el, "AXSelectedText" as CFString, text as CFString) == .success }
  return false
}

/// Return in the focused element. A single-line field submits (AXConfirm, else the key); writing "\n" into its
/// value only appended a newline (fixture test, 2026-12-24). A multi-line area takes the newline as text, as before
/// (synthetic keystrokes were dropped there in S11).
/// Inside a web page (Teams' message box is a web editor): accessibility values do not reach the page.
func inWeb(_ e: AXUIElement) -> Bool {
  var cur: AXUIElement? = e
  for _ in 0..<40 {
    guard let c = cur else { return false }
    if str(c, "AXRole") == "AXWebArea" { return true }
    cur = attr(c, "AXParent").map { $0 as! AXUIElement }
  }
  return false
}

func pressReturn() -> Bool {
  let root = AXUIElementCreateApplication(cachePid)
  if let el = (attr(root, "AXFocusedUIElement").map { $0 as! AXUIElement }) ?? lastEditable {
    let role = str(el, "AXRole")
    // A web editor or a grid (Excel): a real Return key, to the target app only, in front (Teams sends on Return).
    // Office's text boxes report AXConfirm as done and do nothing (Excel's Go To stayed open, 2026-12-26).
    if inWeb(el) || officeApp() || (!EDITABLE.contains(role) && role != "AXSearchField") {
      guard ensureFront() else { lastError = "the app did not come to the front"; return false }
      keyToApp(36)
      return true
    }
    if role == "AXTextField" || role == "AXComboBox" || str(el, "AXSubrole") == "AXSearchField" {
      if actions(el).contains("AXConfirm"), AXUIElementPerformAction(el, "AXConfirm" as CFString) == .success { return true }
      return sendKey("return", [])
    }
  }
  return insertText("\n") || sendKey("return", [])
}

/// The element called `name` (same role) in the target window as it is now, if exactly one matches.
func refind(_ name: String, _ role: String) -> AXUIElement? {
  let root = AXUIElementCreateApplication(cachePid)
  guard let wv = attr(root, "AXFocusedWindow") ?? (attr(root, "AXWindows") as? [AXUIElement])?.first.map({ $0 as CFTypeRef }) else { return nil }
  let base = name.replacingOccurrences(of: #" #\d+$"#, with: "", options: .regularExpression)
  let items = collect(wv as! AXUIElement, groups: runningApp(cachePid).map(isElectron) ?? false).items.filter { $0.1 == role && $0.0.replacingOccurrences(of: #" #\d+$"#, with: "", options: .regularExpression) == base }
  return items.count == 1 ? items[0].2 : nil
}

/// A suggestion list under the box we just typed in (Teams' search): click the entry that names `want`. Only entries
/// below the box and overlapping it horizontally count, so the chat list's row with the same name is never taken.
/// ↓ + Return picked the "Messages" filter chip instead (2026-12-24).
func pickSuggestion(_ want: String) -> Bool {
  guard let box = lastEditable else { lastError = "no search box"; return false }
  let bf = frame(box)
  let root = AXUIElementCreateApplication(cachePid)
  for _ in 0..<20 {
    guard let wv = attr(root, "AXFocusedWindow") ?? (attr(root, "AXWindows") as? [AXUIElement])?.first.map({ $0 as CFTypeRef }) else { break }
    var best: (AXUIElement, CGRect)? = nil, visited = 0
    func walk(_ e: AXUIElement, _ d: Int) {
      visited += 1; if visited > 8000 || d > 60 { return }
      let f = frame(e)
      if f.width > 0, f.height > 0, f.height < 120, f.minY >= bf.maxY - 2, f.midX >= bf.minX, f.midX <= bf.maxX, onScreen(f) {
        let t = [str(e, "AXTitle"), str(e, "AXDescription"), str(e, "AXValue")].first { !$0.isEmpty } ?? ""
        if t.contains(want), best == nil || f.minY < best!.1.minY || (f.minY == best!.1.minY && f.width > best!.1.width) { best = (e, f) }
      }
      for c in kids(e) { walk(c, d + 1) }
    }
    walk(wv as! AXUIElement, 0)
    if let (el, _) = best { return pointerClick(el) }
    usleep(150_000)
  }
  lastError = "no suggestion called \(want)"
  return false
}

// ---- menu commands: every command an app has, by its menu path (Word 337, Excel 322, Teams 132 — 2026-12-25) ----

/// The app's menu bar as "Insert > Table…" paths with their shortcuts, and the elements to press.
var menuCache: [pid_t: [(path: String, shortcut: String, el: AXUIElement)]] = [:]
func menuItems(_ pid: pid_t) -> [(path: String, shortcut: String, el: AXUIElement)] {
  if let c = menuCache[pid] { return c }
  var out: [(String, String, AXUIElement)] = []
  guard let bar = attr(AXUIElementCreateApplication(pid), "AXMenuBar") else { return [] }
  func walk(_ e: AXUIElement, _ path: [String], _ d: Int) {
    if d > 5 || out.count > 800 { return }
    for c in kids(e) {
      let role = str(c, "AXRole"), t = str(c, "AXTitle")
      if role == "AXMenuBarItem" || role == "AXMenu" { if t != "Apple" { walk(c, t.isEmpty ? path : path + [t], d + 1) }; continue }
      guard role == "AXMenuItem", !t.isEmpty else { continue }
      if kids(c).contains(where: { str($0, "AXRole") == "AXMenu" }) { walk(c, path + [t], d + 1); continue }
      let ch = str(c, "AXMenuItemCmdChar"), mods = (attr(c, "AXMenuItemCmdModifiers") as? Int) ?? 0
      var sc = ""
      if !ch.isEmpty { if mods & 4 != 0 { sc += "⌃" }; if mods & 2 != 0 { sc += "⌥" }; if mods & 1 != 0 { sc += "⇧" }; if mods & 8 == 0 { sc += "⌘" }; sc += ch }
      out.append(((path + [t]).joined(separator: " > "), sc, c))
    }
  }
  walk(bar as! AXUIElement, [], 0)
  menuCache[pid] = out
  return out
}

/// Some apps hide their toolbar in a full-screen window (Safari, Chrome: the address bar is gone, for the person
/// watching and from the element list). SkyLive shows it while it works there (owner, 2026-12-30) with the app's own
/// "Always Show Toolbar in Full Screen"; the path is returned when it changed, so it can be turned off again after.
/// The Chinese title is matched by its words (not checked against a Chinese system yet).
func isFullScreenToolbarItem(_ title: String) -> Bool {
  let t = title.lowercased()
  return (t.contains("toolbar") && t.contains("full screen")) || (title.contains("工具栏") && title.contains("全屏"))
}
func setFullScreenToolbar(_ pid: pid_t, on: Bool) -> String? {
  guard let it = menuItems(pid).first(where: { isFullScreenToolbarItem($0.path.components(separatedBy: " > ").last ?? "") }) else { return nil }
  if !str(it.el, "AXMenuItemMarkChar").isEmpty == on { return nil }
  return AXUIElementPerformAction(it.el, "AXPress" as CFString) == .success ? it.path : nil
}

/// Run one menu command by its path (pressing a menu item works without opening its menu in most apps).
func runMenu(_ path: String) -> Bool {
  guard let it = menuItems(cachePid).first(where: { $0.path == path }) else { lastError = "no menu command \(path)"; return false }
  if (attr(it.el, "AXEnabled") as? Bool) == false {
    // Most often a dialog is still open (Excel's Sort dialog left behind greyed out every menu, 2026-12-26): say so.
    let root = AXUIElementCreateApplication(cachePid)
    if let w = attr(root, "AXFocusedWindow").map({ $0 as! AXUIElement }), str(w, "AXSubrole") == "AXDialog" || str(w, "AXRole") == "AXSheet" {
      lastError = "menu command is disabled while the dialog \"\(str(w, "AXTitle"))\" is open: \(path)"
    } else { lastError = "menu command is disabled: \(path)" }
    return false
  }
  return AXUIElementPerformAction(it.el, "AXPress" as CFString) == .success
}

/// Excel: go to a cell or select a range the way a person does without the mouse — Edit > Find > Go To..., the
/// address in Reference, Return. The name box takes no keyboard focus from accessibility, and leaving the steps to
/// the model reopened nothing for the second cell (2026-12-26).
/// Choose an entry of a pop-up button or combo box: open it, press the menu item with that title. The pop-up keeps
/// its element while its title follows the value (Excel's Sort order "A to Z" turns into "Smallest to Largest"
/// once a number column is chosen), so the element from the list is used as it is.
let SAME_CHOICE: [[String]] = [["A to Z", "Smallest to Largest", "Oldest to Newest", "升序"], ["Z to A", "Largest to Smallest", "Newest to Oldest", "降序"]]
func choose(_ want: String, in name: String) -> Bool {
  guard let it = cache[name] else { lastError = "unknown element \(name)"; return false }
  let p = it.el
  func items() -> [AXUIElement] {
    var out: [AXUIElement] = []
    func w(_ x: AXUIElement, _ d: Int) { if str(x, "AXRole") == "AXMenuItem" { out.append(x) }; if d < 4 { kids(x).forEach { w($0, d + 1) } } }
    w(p, 0); return out
  }
  guard AXUIElementPerformAction(p, "AXPress" as CFString) == .success || AXUIElementPerformAction(p, "AXShowMenu" as CFString) == .success else { lastError = "could not open \(name)"; return false }
  var list: [AXUIElement] = []
  for _ in 0..<10 { usleep(80_000); list = items(); if !list.isEmpty { break } }
  let titles = list.map { str($0, "AXTitle") }
  let lw = want.lowercased()
  var idx = titles.firstIndex { $0.lowercased() == lw }
  if idx == nil, let group = SAME_CHOICE.first(where: { $0.contains { $0.lowercased() == lw } }) { idx = titles.firstIndex { t in group.contains { $0.lowercased() == t.lowercased() } } }
  if idx == nil { let m = titles.indices.filter { titles[$0].lowercased().contains(lw) }; if m.count == 1 { idx = m[0] } }
  guard let i = idx else {
    AXUIElementPerformAction(p, "AXCancel" as CFString); usleep(150_000)
    if !items().isEmpty, frontPid() == cachePid { keyToApp(53) }
    lastError = "no entry \(want) in \(name) (has: \(titles.prefix(12).joined(separator: ", ")))"; return false
  }
  return AXUIElementPerformAction(list[i], "AXPress" as CFString) == .success
}

func excelGoTo(_ addr: String) -> Bool {
  guard runningApp(cachePid)?.bundleIdentifier == "com.microsoft.Excel" else { lastError = "goto is for Excel"; return false }
  let a = addr.trimmingCharacters(in: .whitespaces).uppercased()
  guard a.range(of: #"^(('[^']+'|[A-Z0-9_]+)!)?\$?[A-Z]{1,3}\$?[0-9]{1,7}(:\$?[A-Z]{1,3}\$?[0-9]{1,7})?$"#, options: .regularExpression) != nil else { lastError = "not a cell address: \(addr)"; return false }
  let root = AXUIElementCreateApplication(cachePid)
  let win = { attr(root, "AXFocusedWindow").map { $0 as! AXUIElement } }
  // While a cell is being edited (text typed, no Return yet) Go To is greyed out: a person presses Return first.
  if !runMenu("Edit > Find > Go To...") {
    guard lastError == "menu command is disabled: Edit > Find > Go To...", ensureFront() else { return false }
    keyToApp(36)
    var opened = false
    for _ in 0..<12 { usleep(150_000); if runMenu("Edit > Find > Go To...") { opened = true; break } }  // menus update late
    guard opened else { return false }
  }
  var dialog: AXUIElement? = nil
  for _ in 0..<25 { if let w = win(), str(w, "AXTitle") == "Go To" { dialog = w; break }; usleep(80_000) }
  guard let d = dialog else { lastError = "Go To did not open"; return false }
  func field(_ e: AXUIElement, _ depth: Int) -> AXUIElement? {
    if str(e, "AXRole") == "AXTextField" { return e }
    if depth > 6 { return nil }
    for k in kids(e) { if let f = field(k, depth + 1) { return f } }
    return nil
  }
  guard let ref = field(d, 0) else { lastError = "no Reference box in Go To"; return false }
  AXUIElementSetAttributeValue(ref, "AXFocused" as CFString, kCFBooleanTrue)
  usleep(100_000)
  guard ensureFront() else { lastError = "the app did not come to the front"; return false }
  keyToApp(0, .maskCommand); usleep(50_000); keyToApp(51); usleep(50_000)
  typeToApp(a); usleep(120_000)
  keyToApp(36)
  for _ in 0..<25 { usleep(80_000); if let w = win(), str(w, "AXTitle") != "Go To" { return true } }
  // Still open ("Reference isn't valid" on top, or the box missed the text): close the alert and Go To, report.
  for _ in 0..<3 {
    guard let w = win(), str(w, "AXTitle") == "Go To" || str(w, "AXSubrole") == "AXDialog" else { break }
    keyToApp(53); usleep(250_000)
  }
  lastError = "Go To did not take \(a)"
  return false
}

/// The target window's title or a heading names `text` (which chat / contact is open).
func windowShows(_ text: String) -> Bool {
  let root = AXUIElementCreateApplication(cachePid)
  guard let wv = attr(root, "AXFocusedWindow") ?? (attr(root, "AXWindows") as? [AXUIElement])?.first.map({ $0 as CFTypeRef }) else { return false }
  let win = wv as! AXUIElement
  if str(win, "AXTitle").contains(text) { return true }
  var found = false, visited = 0
  func walk(_ e: AXUIElement, _ d: Int) {
    visited += 1; if found || d > 30 || visited > 4000 { return }
    if str(e, "AXRole") == "AXHeading" && (str(e, "AXTitle") + str(e, "AXDescription") + str(e, "AXValue")).contains(text) { found = true; return }
    for c in kids(e) { walk(c, d + 1) }
  }
  walk(win, 0)
  return found
}

/// The element is still the one the list named: it answers, and its role and name did not change.
func stillSame(_ name: String, _ it: (el: AXUIElement, role: String)) -> Bool {
  let role = str(it.el, "AXRole")
  guard role == it.role else { return false }
  let base = name.replacingOccurrences(of: #" #\d+$"#, with: "", options: .regularExpression)
  return label(it.el, role) == base
}

/// Keys go to the target app only in background mode (the frontmost app may be another one).
func sendKey(_ key: String, _ mods: [String]) -> Bool {
  guard let code = keyCodes[key.lowercased()] else { lastError = "unknown key \(key)"; return false }
  if !background { return pressKey(key, mods) }
  let src = CGEventSource(stateID: .hidSystemState)
  let f = flags(mods)
  let d = CGEvent(keyboardEventSource: src, virtualKey: code, keyDown: true); d?.flags = f; mark(d); d?.postToPid(cachePid)
  let u = CGEvent(keyboardEventSource: src, virtualKey: code, keyDown: false); u?.flags = f; mark(u); u?.postToPid(cachePid)
  return true
}

/// Scroll the largest scroll area of the window through its scroll bar (no pointer, works in background).
func scrollStep(_ dir: String, _ amount: Double) -> Bool {
  let root = AXUIElementCreateApplication(cachePid)
  guard let wv = attr(root, "AXFocusedWindow") ?? (attr(root, "AXWindows") as? [AXUIElement])?.first.map({ $0 as CFTypeRef }) else { lastError = "no window"; return false }
  var best: (AXUIElement, CGFloat)? = nil, visited = 0
  func walk(_ e: AXUIElement, _ d: Int) {
    visited += 1
    if d > 30 || visited > 3000 { return }
    if str(e, "AXRole") == "AXScrollArea" { let f = frame(e); if f.width * f.height > (best?.1 ?? 0) { best = (e, f.width * f.height) } }
    for c in kids(e) { walk(c, d + 1) }
  }
  walk(wv as! AXUIElement, 0)
  guard let area = best?.0 else { lastError = "no scroll area"; return false }
  let horizontal = dir == "left" || dir == "right"
  let bar = attr(area, horizontal ? "AXHorizontalScrollBar" : "AXVerticalScrollBar").map { $0 as! AXUIElement }
  guard let b = bar, let cur = attr(b, "AXValue") as? Double else { lastError = "no scroll bar"; return false }
  let sign: Double = (dir == "down" || dir == "right") ? 1 : -1
  let v = min(1, max(0, cur + sign * amount))
  return AXUIElementSetAttributeValue(b, "AXValue" as CFString, NSNumber(value: v)) == .success
}

/// What a person would notice changing in the window: title, texts, values, checked and selected states.
/// Compared before and after an action so a step that "succeeded" without any effect is not reported as done
/// (S11 guard test: a covered Finder sidebar row fell back to AXSelected and nothing navigated).
func fingerprint(_ pid: pid_t) -> String {
  let root = AXUIElementCreateApplication(pid)
  guard let wv = attr(root, "AXFocusedWindow") ?? (attr(root, "AXWindows") as? [AXUIElement])?.first.map({ $0 as CFTypeRef }) else { return "" }
  let win = wv as! AXUIElement
  var parts: [String] = [str(win, "AXTitle")], visited = 0
  func walk(_ e: AXUIElement, _ d: Int) {
    visited += 1
    if d > 40 || visited > 3000 { return }
    let role = str(e, "AXRole")
    switch role {
    case "AXStaticText", "AXTextField", "AXTextArea", "AXComboBox", "AXHeading":
      if isSecure(e) { parts.append("secure") }
      else if let v = attr(e, "AXValue") as? String { parts.append(String(v.prefix(400))) }
    case "AXCheckBox", "AXSwitch", "AXRadioButton", "AXSlider":
      if let v = attr(e, "AXValue") { parts.append("\(role)=\(v)") }
    case "AXRow", "AXCell", "AXTab":
      if (attr(e, "AXSelected") as? Bool) == true { parts.append("sel:" + label(e, role)) }
    default: break
    }
    for c in kids(e) { walk(c, d + 1) }
  }
  walk(win, 0)
  return parts.joined(separator: "\u{1}")
}

/// verify false: skip the post-action change check (instant commands: a scroll or zoom changes nothing it sees,
/// and waiting for it cost 1.5 s per command, timing log 2026-12-24).
/// NSRunningApplication.activate() from this background helper is ignored on macOS 14+ (cooperative activation;
/// fixture test 2026-12-24: the app never came forward). Accessibility can: AXFrontmost on the app, AXRaise its window.
func bringToFront(_ app: NSRunningApplication) {
  app.activate()
  let el = AXUIElementCreateApplication(app.processIdentifier)
  AXUIElementSetAttributeValue(el, "AXFrontmost" as CFString, kCFBooleanTrue)
  if let w = attr(el, "AXMainWindow") ?? (attr(el, "AXWindows") as? [AXUIElement])?.first.map({ $0 as CFTypeRef }) {
    AXUIElementPerformAction(w as! AXUIElement, "AXRaise" as CFString)
  }
}

/// The title of the app's focused window when it is a dialog / sheet, else nil.
func openDialog(_ pid: pid_t) -> String? {
  guard let w = attr(AXUIElementCreateApplication(pid), "AXFocusedWindow").map({ $0 as! AXUIElement }) else { return nil }
  let sub = str(w, "AXSubrole"), role = str(w, "AXRole")
  return sub == "AXDialog" || sub == "AXFloatingWindow" || role == "AXSheet" ? str(w, "AXTitle") : nil
}

/// A failed request must not leave behind a dialog it opened: every menu greys out under it, and closing the
/// document beneath Excel's Sort dialog later crashed Excel (2026-12-26). Cancel it, as a person would.
func closeNewDialog(_ before: String?) {
  guard before == nil, let t = openDialog(cachePid) else { return }
  let w = attr(AXUIElementCreateApplication(cachePid), "AXFocusedWindow").map { $0 as! AXUIElement }
  if let w, let b = kids(w).first(where: { str($0, "AXRole") == "AXButton" && ["Cancel", "取消"].contains(str($0, "AXTitle")) }) {
    AXUIElementPerformAction(b, "AXPress" as CFString)
  } else if frontPid() == cachePid { keyToApp(53) }
  usleep(250_000)
  _ = t
}

func axAct(_ steps: [[String: Any]], activate: Bool, pid: pid_t, verify: Bool = true) -> [String: Any] {
  guard AXIsProcessTrusted() else { return ["ok": false, "error": "not trusted"] }
  guard cachePid != 0, let app = runningApp(cachePid) else { return ["ok": false, "error": "no element list"] }
  lastMove = bringToView(pid != 0 ? pid : app.processIdentifier)
  // The steps were chosen for that app's list; a newer list of another app (same button names) must not get them.
  // The list in hand is of another app (the app's periodic refresh read the front app while the planner works in a
  // background one, 2026-12-26): read that app's own list now. The names in the steps are still checked against it,
  // so steps meant for one app can never land in another.
  if pid != 0 && pid != cachePid {
    _ = axList(skip: 0, pid: pid)
    if pid != cachePid { return ["ok": false, "done": 0, "error": "list is of another app", "refused": "changed"] }
  }
  defer { restoreInput() }
  background = !activate
  if activate { bringToFront(app); usleep(120_000) }
  let before = verify ? fingerprint(cachePid) : ""
  let dialogBefore = openDialog(cachePid)
  var done = 0
  stopRequested = false
  openedBy = ""
  let started = Date().timeIntervalSince1970
  for st in steps {
    // Esc twice stops in every mode; in the foreground the user's own input also stops (they took over).
    if stopRequested { return ["ok": false, "done": done, "error": "stopped", "refused": "stopped"] }
    if activate && lastUserInput > started { return ["ok": false, "done": done, "error": "user took over", "refused": "user"] }
    if let n = st["press"] as? String {
      guard let it = cache[n] else { return ["ok": false, "done": done, "error": "unknown element \(n)"] }
      if !stillSame(n, it) {
        // An earlier step re-drew the window (Teams: switching chats rebuilt the Send button). Look the element up
        // again by the same name and role in the window as it is now; refuse only if it is gone or ambiguous.
        guard let fresh = refind(n, it.role) else { return ["ok": false, "done": done, "error": "element changed \(n)", "refused": "changed"] }
        cache[n] = (fresh, it.role)
      }
    }
    lastError = ""
    // Opening a chat / contact row with typing still to come: "done" means the window shows that name — not that
    // something changed (in Teams a press only moved the focus, 2026-12-24). Each way is checked before the next.
    let opensForTyping: String? = {
      guard let n = st["press"] as? String, let it = cache[n], it.role == "AXRow" || it.role == "AXCell",
            steps.dropFirst(done + 1).contains(where: { $0["type"] != nil || $0["key"] != nil }) else { return nil }
      return n.replacingOccurrences(of: #" #\d+$"#, with: "", options: .regularExpression).replacingOccurrences(of: #"^(Chat|聊天)\s+"#, with: "", options: .regularExpression)
    }()
    func run() -> Bool {
      if let want = opensForTyping, let n = st["press"] as? String, let it = cache[n] {
        let shows = { () -> Bool in for _ in 0..<12 { if windowShows(want) { return true }; usleep(100_000) }; return false }
        if AXUIElementPerformAction(it.el, "AXPress" as CFString) == .success, shows() { openedBy = "press"; return true }
        if settable(it.el, "AXFocused"), AXUIElementSetAttributeValue(it.el, "AXFocused" as CFString, kCFBooleanTrue) == .success,
           (attr(it.el, "AXFocused") as? Bool) == true, sendKey("return", []), shows() { openedBy = "focus+return"; return true }
        if pointerClick(it.el), shows() { openedBy = "pointer"; return true }
        lastError = "opened something else than \(want)"
        return false
      }
      if let n = st["press"] as? String, let it = cache[n] { return pressElement(it.el, it.role) }
      if let t = st["type"] as? String { return insertText(t, replace: (st["replace"] as? Bool) ?? false) }
      if let k = st["key"] as? String {
        let mods = (st["mods"] as? [String]) ?? []
        if mods.isEmpty && (k == "return" || k == "space") && dialogOpenedSinceList() { lastError = "a dialog opened since the list was read"; return false }
        if mods.isEmpty && k == "return" { return pressReturn() }
        return sendKey(k, mods)
      }
      if let d = st["scroll"] as? String { return scrollStep(d, (st["amount"] as? Double) ?? 0.15) }
      if let want = st["pick"] as? String { return pickSuggestion(want) }
      if let path = st["menu"] as? String { return runMenu(path) }
      if let a = st["goto"] as? String { return excelGoTo(a) }
      if let w = st["choose"] as? String, let n = st["in"] as? String { return choose(w, in: n) }
      if let want = st["expect"] as? String {  // a check, not an action: the window must now show `want`
        for _ in 0..<20 { if windowShows(want) { return true }; usleep(100_000) }
        lastError = "opened something else than \(want)"; return false
      }
      return false
    }
    var ok = run()
    if !ok && lastError.hasPrefix("opened something else") { return ["ok": false, "done": done, "error": lastError, "refused": "wrong-target"] }
    if lastError == "secure field" { return ["ok": false, "done": done, "error": "secure field", "refused": "secure"] }
    if !ok { usleep(250_000); ok = run() }  // one retry: transient refusals while a UI settles
    if !ok {
      closeNewDialog(dialogBefore)
      var r: [String: Any] = ["ok": false, "done": done, "error": "step \(done + 1) failed" + (lastError.isEmpty ? "" : ": \(lastError)")]
      if lastError.contains("front") { r["refused"] = "front" }
      if lastError.hasPrefix("opened something else") { r["refused"] = "wrong-target" }
      return r
    }

    done += 1
    usleep(40_000)
  }
  let actMs = Int((Date().timeIntervalSince1970 - started) * 1000)
  if !verify { return ["ok": true, "done": done, "openedBy": openedBy, "actMs": actMs, "verifyMs": 0] }
  usleep(300_000)
  var changed = fingerprint(cachePid) != before
  // Slow UIs: Finder once needed > 0.9 s to navigate, Teams ~2–3 s to switch to Calls (2026-12-24). Up to ~3.5 s.
  for _ in 0..<5 where !changed { usleep(600_000); changed = fingerprint(cachePid) != before }
  return ["ok": true, "done": done, "changed": changed, "openedBy": openedBy, "actMs": actMs, "verifyMs": Int((Date().timeIntervalSince1970 - started) * 1000) - actMs]
    .merging(lastTypeUnconfirmed ? ["typed": "unconfirmed"] : [:]) { a, _ in a }
}

// ---- I1: open an app by its name (file name, localized name, or bundle id) ------------------------
//   {"op":"open","name":"计算器","activate":false} -> {"ok":true,"app":"Calculator","pid":..}
// Several apps matching at the same level open nothing (say the exact name). activate false: opened behind.
/// The names an app is shown under in Chinese and English, whatever the system language is: the owner's Mac
/// runs in English but asks for "计算器" (2026-12-24). Read from InfoPlist.loctable or the lproj strings.
var nameCache: [String: [String]] = [:]
func shownNames(_ path: String) -> [String] {
  if let c = nameCache[path] { return c }
  var out: [String] = [FileManager.default.displayName(atPath: path).replacingOccurrences(of: ".app", with: "")]
  let res = path + "/Contents/Resources"
  let keys = ["CFBundleDisplayName", "CFBundleName"]
  if let table = NSDictionary(contentsOfFile: res + "/InfoPlist.loctable") as? [String: Any] {
    for (loc, v) in table where loc.hasPrefix("zh") || loc.hasPrefix("en") {
      if let d = v as? [String: Any] { for k in keys { if let n = d[k] as? String { out.append(n) } } }
    }
  }
  for loc in ["zh_CN", "zh-Hans", "zh_TW", "zh-Hant", "zh_HK", "en", "English", "Base"] {
    if let d = NSDictionary(contentsOfFile: res + "/\(loc).lproj/InfoPlist.strings") as? [String: Any] {
      for k in keys { if let n = d[k] as? String { out.append(n) } }
    }
  }
  let names = Array(Set(out.map { $0.lowercased() }.filter { !$0.isEmpty }))
  nameCache[path] = names
  return names
}

func findApp(_ name: String) -> (url: URL?, error: String?) {
  if name.hasPrefix("/") && name.hasSuffix(".app") { return FileManager.default.fileExists(atPath: name) ? (URL(fileURLWithPath: name), nil) : (nil, "no app at \(name)") }  // tests
  let want = name.lowercased().trimmingCharacters(in: .whitespaces)
  if want.contains("."), let u = NSWorkspace.shared.urlForApplication(withBundleIdentifier: name) { return (u, nil) }
  let fm = FileManager.default
  var dirs = ["/Applications", "/System/Applications", "/System/Applications/Utilities", "/Applications/Utilities", NSHomeDirectory() + "/Applications"]
  if let extra = ProcessInfo.processInfo.environment["ALC_E2E_APP_DIR"], !extra.isEmpty { dirs.append(extra) }  // tests: the fixture bundle
  var byFile: [URL] = [], byLocal: [URL] = []
  for d in dirs {
    guard let items = try? fm.contentsOfDirectory(atPath: d) else { continue }
    for it in items where it.hasSuffix(".app") {
      let path = d + "/" + it
      let file = String(it.dropLast(4)).lowercased()
      if file == want { byFile.append(URL(fileURLWithPath: path)) } else if shownNames(path).contains(want) { byLocal.append(URL(fileURLWithPath: path)) }
    }
  }
  // Finder lives outside the application folders.
  let finder = "/System/Library/CoreServices/Finder.app"
  if want == "finder" { byFile.append(URL(fileURLWithPath: finder)) } else if shownNames(finder).contains(want) { byLocal.append(URL(fileURLWithPath: finder)) }
  for level in [byFile, byLocal] where !level.isEmpty {
    let unique = Array(Set(level.map { $0.resolvingSymlinksInPath().path }))
    if unique.count == 1 { return (URL(fileURLWithPath: unique[0]), nil) }
    return (nil, "several apps are called \(name)")
  }
  return (nil, "no app called \(name)")
}

/// Where an app's main window is: on this desktop (on screen), or somewhere the person cannot see it — another
/// desktop (Space), minimized, another Stage Manager group. `exists` false: it has no window of a useful size.
func mainWindowPlace(_ pid: pid_t) -> (onScreen: Bool, exists: Bool) {
  let big: ([String: Any]) -> Bool = { d in
    guard (d[kCGWindowOwnerPID as String] as? pid_t) == pid, (d[kCGWindowLayer as String] as? Int) == 0,
          let b = d[kCGWindowBounds as String] as? [String: Any] else { return false }
    return ((b["Width"] as? Double) ?? 0) >= 200 && ((b["Height"] as? Double) ?? 0) >= 150
  }
  let on = (CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]]) ?? []
  if on.contains(where: big) { return (true, true) }
  let all = (CGWindowListCopyWindowInfo([.optionAll, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]]) ?? []
  return (false, all.contains(where: big))
}

/// What SkyLive does in an app happens where the person sees it, and GPT-Live sees it too (owner, 2026-12-29: "the
/// three must be one"): an app whose window is on another desktop, minimized or in another group is brought here —
/// activated with its windows, which makes macOS switch to that desktop — before anything is pressed or typed.
/// Returns "space" when it moved the person there, nil when the window was already in view (or there is none).
func bringToView(_ pid: pid_t) -> String? {
  let place = mainWindowPlace(pid)
  if place.onScreen || !place.exists { return nil }
  guard let app = runningApp(pid) else { return nil }
  let root = AXUIElementCreateApplication(pid)
  if let w = attr(root, "AXMainWindow") ?? attr(root, "AXFocusedWindow") {
    let win = w as! AXUIElement
    AXUIElementSetAttributeValue(win, "AXMinimized" as CFString, kCFBooleanFalse)
    AXUIElementPerformAction(win, kAXRaiseAction as CFString)
  }
  app.activate(options: [.activateAllWindows])
  for _ in 0..<20 { usleep(100_000); if mainWindowPlace(pid).onScreen { return "space" } }
  return "space-pending"
}

/// The last axact or open that had to bring its app into view (sent back with the reply, the capsule says so).
var lastMove: String? = nil

func openApp(_ name: String, activate: Bool, args: [String] = []) -> [String: Any] {
  let found = findApp(name)
  guard let url = found.url else { return ["ok": false, "error": found.error ?? "not found"] }
  let cfg = NSWorkspace.OpenConfiguration()
  cfg.activates = activate
  if !args.isEmpty { cfg.arguments = args; cfg.createsNewApplicationInstance = true }
  let sem = DispatchSemaphore(value: 0)
  var result: [String: Any] = ["ok": false, "error": "timeout"]
  NSWorkspace.shared.openApplication(at: url, configuration: cfg) { app, err in
    if let a = app { result = ["ok": true, "app": a.localizedName ?? url.deletingPathExtension().lastPathComponent, "pid": Int(a.processIdentifier)] }
    else { result = ["ok": false, "error": err?.localizedDescription ?? "could not open"] }
    sem.signal()
  }
  _ = sem.wait(timeout: .now() + 10)
  // Opened in the background, but its window is on another desktop: bring it here (see bringToView).
  if let p = result["pid"] as? Int, let m = bringToView(pid_t(p)) { result["moved"] = m }
  return result
}

// Commands run one at a time on a worker queue, in order, one reply each. "stopnow" is the exception: it is
// handled on the reading thread at once (no reply), so it reaches an axact that is still running.
// Stdin is read on its own thread so the main thread can run a run loop: NSWorkspace (frontmost app) only stays
// current with one. End of input ends the helper once the queued commands are done.
let worker = DispatchQueue(label: "alc-input.worker")
// One accessibility call to an app that is busy waits 6 s by default; 3 s keeps one stuck app from holding the queue.
AXUIElementSetMessagingTimeout(AXUIElementCreateSystemWide(), 3.0)
Thread {
  while let line = readLine() {
    guard let data = line.data(using: .utf8), let cmd = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any], let op = cmd["op"] as? String else {
      worker.async { reply(["ok": false, "error": "bad command"]) }; continue
    }
    if op == "stopnow" { stopRequested = true; continue }
    worker.async { handle(op, cmd) }
  }
  worker.sync {}
  exit(0)
}.start()
RunLoop.main.run()

func handle(_ op: String, _ cmd: [String: Any]) {
  switch op {
  case "trusted":
    let prompt = (cmd["prompt"] as? Bool) ?? false
    let opts = [kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String: prompt] as CFDictionary
    reply(["ok": true, "trusted": AXIsProcessTrustedWithOptions(opts)])
  case "cursor":
    let p = CGEvent(source: nil)?.location ?? .zero
    reply(["ok": true, "x": p.x, "y": p.y])
  case "click":
    guard AXIsProcessTrusted() else { reply(["ok": false, "error": "not trusted"]); return }
    guard let x = cmd["x"] as? Double, let y = cmd["y"] as? Double else { reply(["ok": false, "error": "x/y required"]); return }
    // Never click into the given app (ours): hit-test what is actually on top at that point. A bounds check is
    // wrong here: our large main window sat behind Calculator and every Calculator point was refused.
    let owner = ownerPid(x, y)
    if let avoid = cmd["avoidPid"] as? Int, owner == avoid { reply(["ok": false, "refused": "own", "error": "point is on our own window"]); return }
    // Only into the app the user works in: GPT-Live once pointed at desktop widgets and Calendar / Photos opened.
    if (cmd["onlyTarget"] as? Bool) == true, let t = targetApp(skip: pid_t((cmd["avoidPid"] as? Int) ?? 0)), owner != Int(t.processIdentifier) {
      reply(["ok": false, "refused": "other", "error": "point is not on \(t.localizedName ?? "the target app")"]); return
    }
    click(x: x, y: y, count: (cmd["count"] as? Int) ?? 1, right: (cmd["button"] as? String) == "right")
    reply(["ok": true])
  case "type":
    guard AXIsProcessTrusted() else { reply(["ok": false, "error": "not trusted"]); return }
    typeText((cmd["text"] as? String) ?? "")
    reply(["ok": true])
  case "key":
    guard AXIsProcessTrusted() else { reply(["ok": false, "error": "not trusted"]); return }
    let ok = pressKey((cmd["key"] as? String) ?? "", (cmd["mods"] as? [String]) ?? []); restoreInput()
    reply(ok ? ["ok": true] : ["ok": false, "error": "unknown key"])
  case "shot":  // the planner's screenshot of the target app's front window
    reply(windowShot(pid_t((cmd["pid"] as? Int) ?? Int(cachePid)), maxW: (cmd["maxW"] as? Int) ?? 1280))
  case "inputsource":  // read-only, for tests: the selected input source
    reply(["ok": true, "id": DispatchQueue.main.sync { inputSourceID() }])
  case "apps":
    // Fresh per-pid lookups (NSWorkspace's cached lists go stale in this run-loop-less helper).
    var n = proc_listallpids(nil, 0)
    var pids = [pid_t](repeating: 0, count: Int(max(n, 0)) + 64)
    n = proc_listallpids(&pids, Int32(pids.count * MemoryLayout<pid_t>.size))
    var apps: [[String: Any]] = []
    for p in pids.prefix(Int(max(n, 0))) where p > 0 {
      guard let a = runningApp(p), a.activationPolicy == .regular, let url = a.bundleURL else { continue }
      apps.append(["pid": Int(p), "name": a.localizedName ?? url.deletingPathExtension().lastPathComponent, "bundle": url.path])
    }
    reply(["ok": true, "apps": apps])
  case "quit":
    guard let p = cmd["pid"] as? Int, let a = runningApp(pid_t(p)) else { reply(["ok": false, "error": "no such app"]); return }
    reply(["ok": a.terminate()])
  case "hittest":  // read-only: which app owns what is on top at this point (no click)
    guard let x = cmd["x"] as? Double, let y = cmd["y"] as? Double else { reply(["ok": false, "error": "x/y required"]); return }
    reply(["ok": true, "pid": ownerPid(x, y) ?? 0])
  case "axlist":
    reply(axList(skip: pid_t((cmd["skipPid"] as? Int) ?? 0), pid: pid_t((cmd["pid"] as? Int) ?? 0),
                 prefer: pid_t((cmd["prefer"] as? Int) ?? 0), frontWas: pid_t((cmd["frontWas"] as? Int) ?? 0), texts: (cmd["texts"] as? Bool) ?? false))
  case "open":
    reply(openApp((cmd["name"] as? String) ?? "", activate: (cmd["activate"] as? Bool) ?? false, args: (cmd["args"] as? [String]) ?? []))
  case "findapp":  // read-only, for tests: which app a name resolves to
    let f = findApp((cmd["name"] as? String) ?? "")
    reply(f.url != nil ? ["ok": true, "path": f.url!.path] : ["ok": false, "error": f.error ?? ""])
  case "maskrects":  // P2: on-screen windows of the given apps (bundle ids or process names), in global points
    let bundles = Set((cmd["bundles"] as? [String]) ?? []), names = Set((cmd["names"] as? [String]) ?? [])
    let info = (CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]]) ?? []
    var rects: [[String: Int]] = []
    for w in info {
      guard let pid = w[kCGWindowOwnerPID as String] as? pid_t, let b = w[kCGWindowBounds as String] as? [String: Any],
            let r = CGRect(dictionaryRepresentation: b as CFDictionary), r.width > 1, r.height > 1 else { continue }
      let owner = (w[kCGWindowOwnerName as String] as? String) ?? ""
      let bundle = runningApp(pid)?.bundleIdentifier ?? ""
      let layer = (w[kCGWindowLayer as String] as? Int) ?? 0
      let id = (w[kCGWindowNumber as String] as? Int) ?? 0
      if bundles.contains(bundle) || names.contains(owner) { rects.append(["x": Int(r.minX), "y": Int(r.minY), "w": Int(r.width), "h": Int(r.height), "id": id, "layer": layer]) }
    }
    reply(["ok": true, "rects": rects])
  case "menus":  // the app's menu commands: [{path, shortcut}]
    guard let p = cmd["pid"] as? Int else { reply(["ok": false, "error": "pid required"]); return }
    if (cmd["fresh"] as? Bool) == true { menuCache[pid_t(p)] = nil }
    reply(["ok": true, "menus": menuItems(pid_t(p)).map { ["path": $0.path, "shortcut": $0.shortcut] }])
  case "fstoolbar":  // {pid, on}: the app's "Always Show Toolbar in Full Screen" set; the path when it changed
    guard let p = cmd["pid"] as? Int else { reply(["ok": false, "error": "pid required"]); return }
    let changed = setFullScreenToolbar(pid_t(p), on: (cmd["on"] as? Bool) ?? true)
    reply(["ok": true].merging(changed.map { ["changed": $0] } ?? [:]) { a, _ in a })
  case "watch":
    reply(["ok": true, "watching": startWatch()])
  case "nudge":  // tests: unmarked pointer events (look like the user; the pointer ends where it was)
    // A move to the same point is dropped by the window server: 1 px over and back (the pointer ends where it was).
    let p = CGEvent(source: nil)?.location ?? .zero
    CGEvent(mouseEventSource: nil, mouseType: .mouseMoved, mouseCursorPosition: CGPoint(x: p.x + 1, y: p.y), mouseButton: .left)?.post(tap: .cghidEventTap)
    usleep(20_000)
    CGEvent(mouseEventSource: nil, mouseType: .mouseMoved, mouseCursorPosition: p, mouseButton: .left)?.post(tap: .cghidEventTap)
    reply(["ok": true])
  case "userkey":  // tests: a real (unmarked) key press at the HID level — only while app `pid` is frontmost
    // Checked by a freshly started helper (NSWorkspace is current at launch), so the key cannot land in a terminal.
    guard let p = cmd["pid"] as? Int, let key = cmd["key"] as? String, let code = keyCodes[key] else { reply(["ok": false, "error": "pid/key required"]); return }
    guard NSWorkspace.shared.frontmostApplication?.processIdentifier == pid_t(p) else { reply(["ok": false, "error": "not frontmost", "refused": "front"]); return }
    CGEvent(keyboardEventSource: nil, virtualKey: code, keyDown: true)?.post(tap: .cghidEventTap)
    CGEvent(keyboardEventSource: nil, virtualKey: code, keyDown: false)?.post(tap: .cghidEventTap)
    reply(["ok": true])
  case "testesc":  // tests: an unmarked Esc sent to one app only (pid), as if the user pressed it there
    guard let p = cmd["pid"] as? Int else { reply(["ok": false, "error": "pid required"]); return }
    let d = CGEvent(keyboardEventSource: nil, virtualKey: 53, keyDown: true), u = CGEvent(keyboardEventSource: nil, virtualKey: 53, keyDown: false)
    d?.postToPid(pid_t(p)); u?.postToPid(pid_t(p))
    reply(["ok": true])
  case "axact":
    lastMove = nil
    var r = axAct((cmd["steps"] as? [[String: Any]]) ?? [], activate: (cmd["activate"] as? Bool) ?? true, pid: pid_t((cmd["pid"] as? Int) ?? 0), verify: (cmd["verify"] as? Bool) ?? true)
    if let m = lastMove { r["moved"] = m }
    reply(r)
  case "fullscreen":  // {pid, on}: the front window into / out of full screen; {was, now}
    reply(setFullScreen(pid_t((cmd["pid"] as? Int) ?? 0), (cmd["on"] as? Bool) ?? true))
  case "winframe":  // {pid, to?:[x,y,w,h]}: the front window set to `to`, or to its display's visible area; {from, to}
    let t = (cmd["to"] as? [Int]).flatMap { $0.count == 4 ? CGRect(x: $0[0], y: $0[1], width: $0[2], height: $0[3]) : nil }
    reply(DispatchQueue.main.sync { setWindowFrame(pid_t((cmd["pid"] as? Int) ?? 0), t) })
  case "frontmost":  // read-only, for tests: which app has the focus now
    var p: pid_t = 0
    if let fa = attr(AXUIElementCreateSystemWide(), "AXFocusedApplication") { AXUIElementGetPid(fa as! AXUIElement, &p) }
    reply(["ok": true, "pid": Int(p), "name": runningApp(p)?.localizedName ?? ""])
  default:
    reply(["ok": false, "error": "unknown op"])
  }
}
