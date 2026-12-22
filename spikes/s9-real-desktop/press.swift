// Usage: press <x> <y>   (global screen points). Finds the accessibility element at that point
// and performs AXPress on it (or its nearest pressable ancestor). Prints the element's identifier.
// Used instead of synthetic mouse events, which Calculator ignored on this machine.
import ApplicationServices
import Foundation
let a = CommandLine.arguments
guard a.count == 3, let x = Float(a[1]), let y = Float(a[2]) else { exit(2) }
var el: AXUIElement?
guard AXUIElementCopyElementAtPosition(AXUIElementCreateSystemWide(), x, y, &el) == .success, var cur = el else { print("none"); exit(1) }
func str(_ e: AXUIElement, _ k: String) -> String { var v: CFTypeRef?; AXUIElementCopyAttributeValue(e, k as CFString, &v); return (v as? String) ?? "" }
for _ in 0..<4 {
  var names: CFArray?; AXUIElementCopyActionNames(cur, &names)
  if let n = names as? [String], n.contains("AXPress") {
    let r = AXUIElementPerformAction(cur, "AXPress" as CFString)
    print(str(cur, "AXIdentifier"), r == .success ? "pressed" : "failed")
    exit(r == .success ? 0 : 1)
  }
  var p: CFTypeRef?; guard AXUIElementCopyAttributeValue(cur, "AXParent" as CFString, &p) == .success, let par = p else { break }
  cur = par as! AXUIElement
}
print("not-pressable", str(el!, "AXRole")); exit(1)
