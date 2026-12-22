// Usage: click <x> <y>   (global screen points). Posts one left click with click state 1.
import CoreGraphics
import Foundation
let a = CommandLine.arguments
guard a.count == 3, let x = Double(a[1]), let y = Double(a[2]) else { exit(2) }
let p = CGPoint(x: x, y: y)
let src = CGEventSource(stateID: .hidSystemState)
func post(_ t: CGEventType) {
  guard let e = CGEvent(mouseEventSource: src, mouseType: t, mouseCursorPosition: p, mouseButton: .left) else { return }
  if t != .mouseMoved { e.setIntegerValueField(.mouseEventClickState, value: 1) }
  e.post(tap: .cgSessionEventTap)
}
post(.mouseMoved); usleep(30000)
post(.leftMouseDown); usleep(60000)
post(.leftMouseUp)
