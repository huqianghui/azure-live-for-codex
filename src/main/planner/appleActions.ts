// macOS's own app scripting as planner actions: the Mac-only edge over a cross-platform agent. One `script {json}`
// line does what takes a dozen clicks in Calendar's UI (the planner hit its turn limit adding an event, 2026-12-26).
// A fixed set of vetted AppleScript templates, never free script text from the model: every value is quoted as an
// AppleScript string, dates are built from numbers, and nothing here deletes or sends.

export type AppleAction =
  | { do: "calendar.add"; title: string; calendar?: string; start: string; minutes?: number; end?: string; location?: string }
  | { do: "calendar.move"; title: string; start: string }
  | { do: "calendar.rename"; title: string; to: string }
  | { do: "calendar.find"; title?: string; days?: number }
  | { do: "notes.add"; title: string; body?: string }
  | { do: "notes.rename"; title: string; to: string }
  | { do: "notes.append"; title: string; text: string }
  | { do: "mail.flag"; subject: string; flagged?: boolean }
  | { do: "mail.read"; subject: string; read?: boolean }
  | { do: "mail.move"; subject: string; mailbox: string };

export const ACTION_HELP = `script {"do":"calendar.add","title":"…","calendar":"Home","start":"YYYY-MM-DD HH:MM","minutes":30}
script {"do":"calendar.move","title":"…","start":"YYYY-MM-DD HH:MM"}      (keeps its length)
script {"do":"calendar.rename","title":"…","to":"…"}
script {"do":"calendar.find","title":"…"}                                  (lists matching events of the next 30 days)
script {"do":"notes.add","title":"…","body":"…"}   script {"do":"notes.rename","title":"…","to":"…"}   script {"do":"notes.append","title":"…","text":"…"}
script {"do":"mail.flag","subject":"…"}   script {"do":"mail.read","subject":"…","read":true}   script {"do":"mail.move","subject":"…","mailbox":"Receipts"}
- Prefer these over clicking in Calendar, Notes and Mail: one line, exact, fast. Titles and subjects as the user or the screen gives them (a part is enough).
- They never delete or send: for that use the app's own controls (the user is asked first).`;

/** An AppleScript string literal. */
export const asStr = (s: string) => `"${String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\r?\n/g, '" & linefeed & "')}"`;

/** "YYYY-MM-DD HH:MM" → AppleScript lines that set variable `v` to that local date (no locale-dependent parsing). */
function dateLines(v: string, when: string): string[] | null {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})[ T](\d{1,2}):(\d{2})$/.exec(when.trim());
  if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1).map(Number) as [number, number, number, number, number];
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return null;
  return [`set ${v} to current date`, `set day of ${v} to 1`, `set year of ${v} to ${y}`, `set month of ${v} to ${mo}`, `set day of ${v} to ${d}`, `set hours of ${v} to ${h}`, `set minutes of ${v} to ${mi}`, `set seconds of ${v} to 0`];
}

/** The script for an action, or an error to show the model. */
export function scriptFor(a: AppleAction): { lines: string[] } | { error: string } {
  const need = (k: string, v: unknown) => (typeof v === "string" && v.trim() ? null : `${a.do} needs "${k}"`);
  switch (a.do) {
    case "calendar.add": {
      const miss = need("title", a.title) ?? need("start", a.start);
      if (miss) return { error: miss };
      const sd = dateLines("sd", a.start);
      if (!sd) return { error: 'start must be "YYYY-MM-DD HH:MM"' };
      let ed: string[] | null;
      if (a.end) { ed = dateLines("ed", a.end); if (!ed) return { error: 'end must be "YYYY-MM-DD HH:MM"' }; }
      else ed = [`set ed to sd + ${Math.max(1, Math.min(24 * 60, Math.round(Number(a.minutes ?? 60))))} * minutes`];
      const cal = a.calendar?.trim() ? `calendar ${asStr(a.calendar)}` : "first calendar whose writable is true";
      return { lines: [...sd, ...ed, 'tell application "Calendar"', `if not (exists ${cal}) then error "no calendar " & ${asStr(a.calendar ?? "")}`, `tell ${cal} to make new event with properties {summary:${asStr(a.title)}, start date:sd, end date:ed, location:${asStr(a.location ?? "")}}`, "end tell", 'return "added"'] };
    }
    case "calendar.move": {
      const miss = need("title", a.title) ?? need("start", a.start);
      if (miss) return { error: miss };
      const sd = dateLines("sd", a.start);
      if (!sd) return { error: 'start must be "YYYY-MM-DD HH:MM"' };
      return { lines: [...sd, ...findEvent(a.title), "set len to (get end date of e) - (get start date of e)",
        // Later: the end moves first; earlier: the start first — Calendar refuses an end before the start (-10025).
        "if sd > (get start date of e) then", "set end date of e to sd + len", "set start date of e to sd", "else", "set start date of e to sd", "set end date of e to sd + len", "end if",
        "end tell", 'return "moved"'] };
    }
    case "calendar.rename": {
      const miss = need("title", a.title) ?? need("to", a.to);
      if (miss) return { error: miss };
      return { lines: [...findEvent(a.title), `set summary of e to ${asStr(a.to)}`, "end tell", 'return "renamed"'] };
    }
    case "calendar.find": {
      const days = Math.max(1, Math.min(60, Math.round(Number(a.days ?? 30))));
      const t = a.title?.trim() ? ` and summary contains ${asStr(a.title)}` : "";
      return { lines: ["set d1 to (current date) - 1 * days", `set d2 to (current date) + ${days} * days`, "set out to {}", 'tell application "Calendar"', "repeat with c in calendars", "try",
        `repeat with e in (every event of c whose start date ≥ d1 and start date ≤ d2${t})`, `set end of out to (summary of e) & " — " & ((start date of e) as string) & " — " & (name of c) & " — " & (location of e)`, "end repeat",
        "end try", "end repeat", "end tell", "set AppleScript's text item delimiters to linefeed", "return out as text"] };
    }
    case "notes.add": {
      const miss = need("title", a.title);
      if (miss) return { error: miss };
      return { lines: ['tell application "Notes"', `make new note with properties {name:${asStr(a.title)}, body:"<div>" & ${asStr(htmlEsc(a.title))} & "</div><div>" & ${asStr(htmlEsc(a.body ?? ""))} & "</div>"}`, "end tell", 'return "added"'] };
    }
    case "notes.rename": {
      const miss = need("title", a.title) ?? need("to", a.to);
      if (miss) return { error: miss };
      return { lines: ['tell application "Notes"', `set ns to (every note whose name is ${asStr(a.title)})`, `if ns is {} then set ns to (every note whose name contains ${asStr(a.title)})`, 'if ns is {} then error "no note named " & ' + asStr(a.title), "set n to item 1 of ns",
        "set b to body of n", `set i to offset of "</div>" in b`, `if i > 0 then set body of n to "<div>" & ${asStr(htmlEsc(a.to))} & (text i thru -1 of b)`, `set name of n to ${asStr(a.to)}`, "end tell", 'return "renamed"'] };
    }
    case "notes.append": {
      const miss = need("title", a.title) ?? need("text", a.text);
      if (miss) return { error: miss };
      return { lines: ['tell application "Notes"', `set ns to (every note whose name contains ${asStr(a.title)})`, 'if ns is {} then error "no note named " & ' + asStr(a.title), "set n to item 1 of ns",
        `set body of n to (body of n) & "<div>" & ${asStr(htmlEsc(a.text))} & "</div>"`, "end tell", 'return "appended"'] };
    }
    case "mail.flag":
    case "mail.read":
    case "mail.move": {
      const miss = need("subject", a.subject) ?? (a.do === "mail.move" ? need("mailbox", (a as { mailbox?: string }).mailbox) : null);
      if (miss) return { error: miss };
      const set = a.do === "mail.flag" ? `set flagged status of m to ${a.flagged === false ? "false" : "true"}`
        : a.do === "mail.read" ? `set read status of m to ${a.read === false ? "false" : "true"}`
        : `move m to mailbox ${asStr((a as { mailbox: string }).mailbox)}`;
      return { lines: ['tell application "Mail"', "set found to missing value", "repeat with mb in (every mailbox)", "try",
        `set ms to (every message of mb whose subject contains ${asStr(a.subject)})`, "if ms is not {} then", "set found to item 1 of ms", "exit repeat", "end if", "end try", "end repeat",
        "if found is missing value then", "repeat with acc in accounts", "repeat with mb in (every mailbox of acc)", "try",
        `set ms to (every message of mb whose subject contains ${asStr(a.subject)})`, "if ms is not {} then", "set found to item 1 of ms", "exit repeat", "end if", "end try", "end repeat",
        "if found is not missing value then exit repeat", "end repeat", "end if",
        'if found is missing value then error "no message about " & ' + asStr(a.subject), "set m to found", set, "end tell", 'return "ok"'] };
    }
    default:
      return { error: `unknown action ${(a as { do?: string }).do}` };
  }
}

function findEvent(title: string): string[] {
  return ["set d1 to (current date) - 2 * days", "set d2 to (current date) + 60 * days", "set e to missing value", 'tell application "Calendar"', "repeat with c in calendars", "try",
    `set es to (every event of c whose summary is ${asStr(title)} and start date ≥ d1 and start date ≤ d2)`,
    `if es is {} then set es to (every event of c whose summary contains ${asStr(title)} and start date ≥ d1 and start date ≤ d2)`,
    "if es is not {} then", "set e to item 1 of es", "exit repeat", "end if", "end try", "end repeat",
    'if e is missing value then error "no event named " & ' + asStr(title)];
}

const htmlEsc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Parse the JSON of a `script {…}` line. */
export function parseAction(json: string): AppleAction | { error: string } {
  try {
    const a = JSON.parse(json);
    if (!a || typeof a !== "object" || typeof a.do !== "string") return { error: 'script needs {"do":"…", …}' };
    return a as AppleAction;
  } catch { return { error: "script needs one JSON object on the line" }; }
}
