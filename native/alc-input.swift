// alc-input: the app's minimal input executor for Skydive's fast channel.
// Reads one JSON command per line on stdin, writes one JSON result per line on stdout.
//   {"op":"trusted","prompt":true}                 -> {"ok":true,"trusted":false}
//   {"op":"click","x":640,"y":400,"count":1,"button":"left"}   (global screen points)
//   {"op":"type","text":"hello"}
//   {"op":"key","key":"return","mods":["cmd"]}
//   {"op":"cursor"}                                -> {"ok":true,"x":..,"y":..}
// Uses CGEvent only; macOS requires the Accessibility permission for the app that launched it.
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
  default:
    reply(["ok": false, "error": "unknown op"])
  }
}
