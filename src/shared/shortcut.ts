// The Skydive shortcut as macOS shows it: "Control+Option+Command+Space" → "⌃⌥⌘Space" (menu order ⌃⌥⇧⌘).
const SYMBOL: Record<string, string> = { control: "⌃", ctrl: "⌃", option: "⌥", alt: "⌥", shift: "⇧", command: "⌘", cmd: "⌘", commandorcontrol: "⌘", cmdorctrl: "⌘" };
const ORDER = ["⌃", "⌥", "⇧", "⌘"];

export function shortcutSymbols(accel: string | null | undefined): string {
  const parts = (accel || "Control+Space").split("+").map((p) => p.trim()).filter(Boolean);
  const mods = parts.filter((p) => SYMBOL[p.toLowerCase()]).map((p) => SYMBOL[p.toLowerCase()]!);
  const keys = parts.filter((p) => !SYMBOL[p.toLowerCase()]);
  return [...new Set(mods)].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)).join("") + keys.join("+");
}
