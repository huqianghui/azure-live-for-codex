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
  | { do: "notes.find"; text: string }
  | { do: "notes.read"; title: string }
  | { do: "file.tail"; path: string; lines?: number }
  | { do: "screenshot.folder"; path: string }
  | { do: "finder.list"; path: string }
  | { do: "mail.flag"; subject: string; flagged?: boolean }
  | { do: "mail.read"; subject: string; read?: boolean }
  | { do: "mail.move"; subject: string; mailbox: string }
  | { do: "mail.reply"; subject: string; text: string; all?: boolean }
  | { do: "mail.find"; text: string }
  | { do: "finder.newFolder"; in: string; name: string }
  | { do: "finder.duplicate"; path: string }
  | { do: "finder.move"; path: string; to: string; create?: boolean }
  | { do: "finder.copy"; path: string; to: string; create?: boolean }
  | { do: "finder.rename"; path: string; to: string }
  | { do: "finder.reveal"; path: string }
  | { do: "finder.open"; path: string }
  | { do: "excel.set"; cells: Record<string, string | number>; replace?: boolean }
  | { do: "file.create"; path: string; text: string }
  | { do: "file.append"; path: string; text: string }
  | { do: "file.replace"; path: string; find: string; with?: string }
  | { do: "file.removeLines"; path: string; contains: string };

export const ACTION_HELP = `script {"do":"calendar.add","title":"…","calendar":"Home","start":"YYYY-MM-DD HH:MM","minutes":30}
script {"do":"calendar.move","title":"…","start":"YYYY-MM-DD HH:MM"}      (keeps its length)
script {"do":"calendar.rename","title":"…","to":"…"}
script {"do":"calendar.find","title":"…"}                                  (lists matching events of the next 30 days)
script {"do":"notes.add","title":"…","body":"…"}   script {"do":"notes.rename","title":"…","to":"…"}   script {"do":"notes.append","title":"…","text":"…"}
script {"do":"notes.find","text":"tea"}   script {"do":"notes.read","title":"…"}   (read-only: titles that mention it / a note's text)
script {"do":"file.tail","path":"~/Documents/report.txt","lines":5}      (read-only: a file's last lines, to see whether another program finished it)
script {"do":"finder.list","path":"~/Downloads"}                         (read-only: first line "N items: F files, D folders", then the names, folders end with /; e.g. find the photos, then finder.move each)
script {"do":"screenshot.folder","path":"~/Documents"}                   (where screenshots are saved; the folder must exist)
script {"do":"mail.flag","subject":"…"}   script {"do":"mail.read","subject":"…","read":true}   script {"do":"mail.move","subject":"…","mailbox":"Receipts"}
script {"do":"mail.find","text":"kickoff"}                              (read-only: up to 5 emails whose subject or sender has it — sender, date, mailbox, the start of the text)
script {"do":"mail.reply","subject":"Lunch","text":"Friday works"}       (a reply draft, saved and open in its window, NOT sent; "all":true replies to all)
script {"do":"finder.newFolder","in":"~/Documents","name":"Taxes"}   script {"do":"finder.duplicate","path":"~/Downloads/budget.csv"}
script {"do":"finder.move","path":"~/Downloads/a.txt","to":"~/Documents","create":true}   script {"do":"finder.copy","path":"~/Documents/report.txt","to":"~/Desktop"}   script {"do":"finder.rename","path":"~/Desktop/a.txt","to":"b.txt"}
script {"do":"finder.reveal","path":"~/Projects/web/a.txt"}              (open its folder in Finder with it selected)
script {"do":"finder.open","path":"~/Projects/web"}                      (a Finder window showing that folder; also "Go to Folder")
script {"do":"file.create","path":"~/Projects/hello/utils.py","text":"def add(a, b):\n    return a + b\n"}   (a NEW file with this text; refused if it exists)
script {"do":"file.append","path":"~/Projects/hello/README.md","text":"Run it with python main.py"}   (adds the text as the file's last line)
script {"do":"file.replace","path":"~/Projects/hello/main.py","find":"Hello","with":"Hi"}   (every exact match; says how many)
script {"do":"file.removeLines","path":"~/Projects/hello/notes.md","contains":"TODO"}   (deletes each line that has it)
  For files: prefer these to typing into a code editor (typing there often fails); an editor showing the file reloads it.
script {"do":"excel.set","cells":{"A1":"客户","B1":"金额","A2":"张三","B2":300}}   (Excel's active sheet, all cells in one line; numbers as numbers, "=SUM(B2:B3)" as a formula; a cell that is not empty is kept unless "replace":true — use it when the task says to change or overwrite)
- Paths start with ~/ (the user's home). Several files: one line each.
- Prefer these over clicking in Calendar, Notes, Mail and Finder: one line, exact, fast. Titles and subjects as the user or the screen gives them (a part is enough).
- They never delete or send: for that use the app's own controls (the user is asked first). To reply and send: mail.reply, then press the reply window's Send.`;

/** AppleScript lines that set `ns` to the notes matching `cond`, outside "Recently Deleted" (deleted notes stay there for
 * 30 days and would otherwise be found first; Notes returns one list per folder, so they are joined). */
const liveNotes = (cond: string): string[] => ["set ns to {}", 'repeat with f in (every folder whose name is not "Recently Deleted" and name is not "最近删除")',
  `set ns to ns & (every note of f whose ${cond})`, "end repeat"];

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

/** A path under the user's home as an absolute POSIX path for `home`, or null (outside it, or with ..). */
export function homePath(p: string, home: string): string | null {
  const t = String(p ?? "").trim();
  if (!t.startsWith("~/") && t !== "~") return null;
  const parts = t.slice(1).split("/").filter(Boolean);
  if (parts.some((x) => x === ".." || x === ".")) return null;
  return [home.replace(/\/$/, ""), ...parts].join("/");
}

/** The script for an action, or an error to show the model. */
export function scriptFor(a: AppleAction, home = "/Users/me"): { lines: string[] } | { error: string } {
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
      return { lines: ['tell application "Notes"', ...liveNotes(`name is ${asStr(a.title)}`), "if ns is {} then", ...liveNotes(`name contains ${asStr(a.title)}`), "end if", 'if ns is {} then error "no note named " & ' + asStr(a.title), "set n to item 1 of ns",
        "set b to body of n", `set i to offset of "</div>" in b`, `if i > 0 then set body of n to "<div>" & ${asStr(htmlEsc(a.to))} & (text i thru -1 of b)`, `set name of n to ${asStr(a.to)}`, "end tell", 'return "renamed"'] };
    }
    case "notes.append": {
      const miss = need("title", a.title) ?? need("text", a.text);
      if (miss) return { error: miss };
      return { lines: ['tell application "Notes"', ...liveNotes(`name contains ${asStr(a.title)}`), 'if ns is {} then error "no note named " & ' + asStr(a.title), "set n to item 1 of ns",
        `set body of n to (body of n) & "<div>" & ${asStr(htmlEsc(a.text))} & "</div>"`, "end tell", 'return "appended"'] };
    }
    case "notes.find": {
      const miss = need("text", a.text);
      if (miss) return { error: miss };
      return { lines: ['tell application "Notes"', ...liveNotes(`plaintext contains ${asStr(a.text)}`), "set out to {}", "repeat with n in ns", "set end of out to name of n", "end repeat", "end tell", "set AppleScript's text item delimiters to linefeed", "return out as text"] };
    }
    case "notes.read": {
      const miss = need("title", a.title);
      if (miss) return { error: miss };
      return { lines: ['tell application "Notes"', ...liveNotes(`name is ${asStr(a.title)}`), "if ns is {} then", ...liveNotes(`name contains ${asStr(a.title)}`), "end if", 'if ns is {} then error "no note named " & ' + asStr(a.title), "return plaintext of item 1 of ns", "end tell"] };
    }
    case "finder.list": {
      const p = homePath(a.path, home);
      if (!p) return { error: 'paths must start with ~/ (inside the home folder, no ..)' };
      // Counts first, then the names (folders end with /, at most 200; hidden files left out): the result reaches the
      // model cut at 600 characters, so "How many files are in Downloads?" could not be counted from a long folder and
      // the planner clicked around until its time ran out (finder-012, 2026-12-28). Lines joined with linefeed.
      return { lines: [`set r to do shell script "cd " & quoted form of ${asStr(p)} & " && n=$(ls -1p | wc -l | tr -d ' ') && d=$(ls -1p | grep -c '/$' || true) && echo \\"$n items: $((n - d)) files, $d folders\\" && ls -1p | head -200"`, "set AppleScript's text item delimiters to return", "set ps to text items of r", "set AppleScript's text item delimiters to linefeed", "return ps as text"] };
    }
    case "screenshot.folder": {
      const p = homePath(a.path, home);
      if (!p) return { error: 'paths must start with ~/ (inside the home folder, no ..)' };
      return { lines: [`set p to ${asStr(p)}`, 'do shell script "test -d " & quoted form of p', 'do shell script "defaults write com.apple.screencapture location -string " & quoted form of p & "; killall SystemUIServer"', 'return "screenshots now save to " & p'] };
    }
    case "file.tail": {
      const p = homePath(a.path, home);
      if (!p) return { error: 'paths must start with ~/ (inside the home folder, no ..)' };
      const n = Math.max(1, Math.min(50, Math.round(Number(a.lines ?? 5))));
      return { lines: [`return do shell script "tail -n ${n} " & quoted form of ${asStr(p)}`] };
    }
    case "mail.find": {
      // Reading an email without the Mail window: "What time is the kickoff, according to Bob's email?" clicked around the
      // list for 12 turns (mail-012, round 6, 2026-12-28). Subject or sender, every mailbox, at most 5, the start of each.
      const miss = need("text", a.text);
      if (miss) return { error: miss };
      const q = asStr(a.text);
      const scan = (mbs: string) => [`repeat with mb in (${mbs})`, "try",
        `set ms to (every message of mb whose subject contains ${q} or sender contains ${q})`,
        "repeat with m in ms", "if (count of out) < 5 then",
        'set end of out to "From: " & (sender of m) & " | Subject: " & (subject of m) & " | " & ((date received of m) as string) & " | Mailbox: " & (name of mb) & linefeed & (text 1 thru (my min(600, length of (content of m as string))) of (content of m as string))',
        "end if", "end repeat", "end try", "end repeat"];
      return { lines: ["on min(a, b)", "if a < b then return a", "return b", "end min", 'tell application "Mail"', "with timeout of 25 seconds", "set out to {}", ...scan("every mailbox"),
        "if (count of out) < 5 then", "repeat with acc in accounts", ...scan("every mailbox of acc"), "end repeat", "end if", "end timeout", "end tell",
        `if out is {} then error "no email about " & ${q}`, "set AppleScript's text item delimiters to (linefeed & \"---\" & linefeed)", "return out as text"] };
    }
    case "mail.flag":
    case "mail.read":
    case "mail.move":
    case "mail.reply": {
      const miss = need("subject", a.subject) ?? (a.do === "mail.move" ? need("mailbox", a.mailbox) : a.do === "mail.reply" ? need("text", a.text) : null);
      if (miss) return { error: miss };
      // A reply opens its own window (the user sees it) and is saved to Drafts; sending stays the user's click.
      const set = a.do === "mail.flag" ? `set flagged status of m to ${a.flagged === false ? "false" : "true"}`
        : a.do === "mail.read" ? `set read status of m to ${a.read === false ? "false" : "true"}`
        : a.do === "mail.move" ? `move m to mailbox ${asStr(a.mailbox)}`
        : [`set r to reply m with opening window${a.all ? " and reply to all" : ""}`, "delay 0.5", `set content of r to ${asStr(a.text)}`, "save r"].join("\n");
      return { lines: ['tell application "Mail"', "set found to missing value", "repeat with mb in (every mailbox)", "try",
        `set ms to (every message of mb whose subject contains ${asStr(a.subject)})`, "if ms is not {} then", "set found to item 1 of ms", "exit repeat", "end if", "end try", "end repeat",
        "if found is missing value then", "repeat with acc in accounts", "repeat with mb in (every mailbox of acc)", "try",
        `set ms to (every message of mb whose subject contains ${asStr(a.subject)})`, "if ms is not {} then", "set found to item 1 of ms", "exit repeat", "end if", "end try", "end repeat",
        "if found is not missing value then exit repeat", "end repeat", "end if",
        'if found is missing value then error "no message about " & ' + asStr(a.subject), "set m to found", ...set.split("\n"), "end tell", a.do === "mail.reply" ? 'return "reply drafted (not sent): " & (subject of m)' : 'return "ok"'] };
    }
    case "finder.newFolder":
    case "finder.duplicate":
    case "finder.move":
    case "finder.copy":
    case "finder.rename":
    case "finder.reveal":
    case "finder.open": {
      const src = homePath(a.do === "finder.newFolder" ? a.in : a.path, home);
      if (!src) return { error: 'paths must start with ~/ (inside the home folder, no ..)' };
      const item = (p: string) => `(POSIX file ${asStr(p)} as alias)`;
      if (a.do === "finder.newFolder") return a.name?.trim() && !a.name.includes("/") ? { lines: ['tell application "Finder"', `make new folder at ${item(src)} with properties {name:${asStr(a.name)}}`, "end tell", 'return "made"'] } : { error: "finder.newFolder needs a name without /" };
      if (a.do === "finder.duplicate") return { lines: ['tell application "Finder"', `set d to duplicate ${item(src)}`, "end tell", 'return "duplicated: " & (name of d)'] };
      if (a.do === "finder.open") return { lines: ['tell application "Finder"', `open ${item(src)}`, "activate", "end tell", 'return "opened"'] };
      if (a.do === "finder.reveal") return { lines: ['tell application "Finder"', `reveal ${item(src)}`, "activate", "end tell", 'return "shown"'] };
      if (a.do === "finder.rename") return a.to?.trim() && !a.to.includes("/") ? { lines: ['tell application "Finder"', `set name of ${item(src)} to ${asStr(a.to)}`, "end tell", 'return "renamed"'] } : { error: "finder.rename needs a new name without /" };
      const dst = homePath(a.to, home);
      if (!dst) return { error: 'paths must start with ~/ (inside the home folder, no ..)' };
      const verb = a.do === "finder.copy" ? "duplicate" : "move";
      return { lines: [...(a.create ? [`do shell script "mkdir -p " & quoted form of ${asStr(dst)}`] : []), 'tell application "Finder"', `${verb} ${item(src)} to ${item(dst)}`, "end tell", a.do === "finder.copy" ? 'return "copied"' : 'return "moved"'] };
    }
    case "file.replace":
    case "file.removeLines": {
      // Editing inside a text file without the editor: typing into VS Code failed ("no focused element") and
      // "Remove the TODO line from notes.md" ran out of time (editor-009, 2026-12-28). perl is on every Mac; the texts go
      // in through the environment, so nothing in them is read as code. Refused when nothing matches.
      const p = homePath(a.path, home);
      if (!p) return { error: 'paths must start with ~/ (inside the home folder, no ..)' };
      if (/\.(app|command|sh|zsh|bash|tool|pkg|plist|scpt|applescript|workflow)$/i.test(p) || /\/\.[^/]+(\/|$)/.test(p)) return { error: `${a.do}: not for programs, scripts or hidden files` };
      const needle = a.do === "file.replace" ? a.find : a.contains;
      if (typeof needle !== "string" || !needle) return { error: a.do === "file.replace" ? 'file.replace needs "find"' : 'file.removeLines needs "contains"' };
      const f = `quoted form of ${asStr(p)}`;
      const env = `"F=" & quoted form of (${asStr(needle)}) & " W=" & quoted form of (${asStr(a.do === "file.replace" ? String(a.with ?? "") : "")}) & " "`;
      const count = a.do === "file.replace" ? "my $n = () = /\\\\Q$ENV{F}\\\\E/g; print $n" : "my $n = () = /^.*\\\\Q$ENV{F}\\\\E.*$/mg; print $n";
      const edit = a.do === "file.replace" ? "s/\\\\Q$ENV{F}\\\\E/$ENV{W}/g" : "s/^.*\\\\Q$ENV{F}\\\\E.*(\\\\n|$)//mg";
      return { lines: [`set f to ${f}`,
        `set n to do shell script "test -f " & f & " || { echo 'no such file' >&2; exit 3; }; " & ${env} & "perl -0ne '${count}' " & f`,
        'if n is "0" then error "no match in the file"',
        `do shell script ${env} & "perl -0pi -e '${edit}' " & f`,
        a.do === "file.replace" ? 'return "replaced " & n' : 'return "removed " & n & " line(s)"'] };
    }
    case "file.create":
    case "file.append": {
      // Plain text files under home, written by the shell: typing into VS Code's editor failed every time ("the box does
      // not show the text", editor-005/006, 2026-12-28) and the hand-off to Codex could not write there. Never
      // overwrites (create refuses an existing file) and never deletes.
      const p = homePath(a.path, home);
      if (!p) return { error: 'paths must start with ~/ (inside the home folder, no ..)' };
      if (typeof a.text !== "string") return { error: `${a.do} needs "text"` };
      if (/\.(app|command|sh|zsh|bash|tool|pkg|plist|scpt|applescript|workflow)$/i.test(p) || /\/\.[^/]+(\/|$)/.test(p)) return { error: `${a.do}: not for programs, scripts or hidden files` };
      const f = `quoted form of ${asStr(p)}`;
      const t = `quoted form of (${asStr(a.text)})`; // the parentheses: a text with line breaks is several joined strings
      const dir = `quoted form of ${asStr(p.slice(0, p.lastIndexOf("/")) || "/")}`;
      if (a.do === "file.create") {
        return { lines: [`set f to ${f}`, `do shell script "test ! -e " & f & " || { echo exists >&2; exit 3; }; mkdir -p " & ${dir} & " && printf '%s' " & ${t} & " > " & f`, 'return "created"'] };
      }
      // A file whose last byte is not a newline gets one first, so the text is a line of its own.
      return { lines: [`set f to ${f}`, `do shell script "test -f " & f & " || { echo 'no such file' >&2; exit 3; }; if [ -s " & f & " ] && [ $(tail -c 1 " & f & " | wc -l) -eq 0 ]; then printf '\\\\n' >> " & f & "; fi; printf '%s\\\\n' " & ${t} & " >> " & f`, 'return "appended"'] };
    }
    case "excel.set": {
      // Six cells by name, one line, instead of the Go To dialog once per cell (11 turns and a row left out, 2026-12-27).
      const cells = a.cells && typeof a.cells === "object" ? Object.entries(a.cells) : [];
      if (!cells.length) return { error: 'excel.set needs "cells": {"A1": "…"}' };
      if (cells.length > 200) return { error: "excel.set takes at most 200 cells" };
      const lines = ['tell application "Microsoft Excel"', "set sh to active sheet", 'set done to ""', 'set kept to ""'];
      for (const [ref, v] of cells) {
        const r = ref.trim().toUpperCase();
        if (!/^[A-Z]{1,3}[1-9]\d{0,6}$/.test(r)) return { error: `excel.set: "${ref}" is not a cell like A1` };
        const val = typeof v === "number" && Number.isFinite(v) ? String(v) : typeof v === "string" && /^-?\d+(\.\d+)?$/.test(v.trim()) ? v.trim() : null;
        const set = typeof v === "string" && v.startsWith("=") ? `set formula of c to ${asStr(v)}` : `set value of c to ${val ?? asStr(String(v ?? ""))}`;
        lines.push(`set c to range ${asStr(r)} of sh`,
          a.replace ? `${set}` : `if (formula of c as string) is "" then`, ...(a.replace ? [] : [set]),
          ...(a.replace ? [`set done to done & ${asStr(r + " ")}`] : [`set done to done & ${asStr(r + " ")}`, "else", `set kept to kept & ${asStr(r + " = ")} & (formula of c as string) & "; "`, "end if"]));
      }
      lines.push("end tell", 'if kept is "" then return "set: " & done', 'return "set: " & done & "— kept, not empty (replace:true overwrites): " & kept');
      return { lines };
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
