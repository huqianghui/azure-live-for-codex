// P2: password manager windows are blacked out of the desktop frames sent to GPT-Live (and of keyframes).
// The helper reports their on-screen bounds in global points; here they become fractions of the shared
// display, which the renderer's fixed-size mixer maps onto whatever it draws.
export interface MaskRect { x: number; y: number; w: number; h: number }

/** Apps whose windows never leave the Mac in a desktop share (bundle ids; system password prompts by process name). */
export const PASSWORD_APP_BUNDLES = [
  "com.1password.1password", "com.agilebits.onepassword7", "com.agilebits.onepassword-osx", "com.bitwarden.desktop",
  "org.keepassxc.keepassxc", "com.lastpass.LastPass", "me.proton.pass.electron", "com.dashlane.dashlanephonefinal",
  "com.apple.keychainaccess", "com.apple.Passwords",
];
export const PASSWORD_PROCESS_NAMES = ["SecurityAgent", "coreautha", "1Password", "Bitwarden", "KeePassXC", "Passwords", "Keychain Access"];

/** Global-point rects → fractions of `display`, clipped; rects fully outside are dropped. A small margin covers shadows. */
export function maskFractions(rects: MaskRect[], display: { x: number; y: number; width: number; height: number }, margin = 4): MaskRect[] {
  const out: MaskRect[] = [];
  for (const r of rects) {
    const x0 = Math.max(display.x, r.x - margin), y0 = Math.max(display.y, r.y - margin);
    const x1 = Math.min(display.x + display.width, r.x + r.w + margin), y1 = Math.min(display.y + display.height, r.y + r.h + margin);
    if (x1 <= x0 || y1 <= y0) continue;
    out.push({ x: (x0 - display.x) / display.width, y: (y0 - display.y) / display.height, w: (x1 - x0) / display.width, h: (y1 - y0) / display.height });
  }
  return out;
}

export function sameMasks(a: MaskRect[], b: MaskRect[]): boolean {
  return a.length === b.length && a.every((r, i) => ["x", "y", "w", "h"].every((k) => Math.abs((r as any)[k] - (b[i] as any)[k]) < 1e-3));
}
