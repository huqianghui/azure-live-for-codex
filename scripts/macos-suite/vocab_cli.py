"""Shell commands for freefall's e2e case words (vocab.py next to this file: freefall's, MIT, LICENSE-freefall).

  python3 -I vocab_cli.py step  '<json>'   -> the guest shell command of a start/seed step
  python3 -I vocab_cli.py check '<json>'   -> {"vm": [...commands], "agent": [...agent words]} for a check tree
  python3 -I vocab_cli.py seed             -> the seed steps as commands, one JSON string per line
  python3 -I vocab_cli.py dump             -> every case's steps and checks as commands (for review)

The commands run as the test user in its own macOS session; the case files, the seed and the words are
freefall's own, unchanged, so a pass means what it means in freefall's suite.
"""
import json
import re
import shlex
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
# The test environment the cases start from (seed, test site, helpers): dataset/env/freefall/.
ENV = HERE.parent.parent / "dataset" / "env" / "freefall"
# The cases live in dataset/cases/: freefall's 100 in freefall/, ours in own/ (same format, dataset/README.md).
CASES = HERE.parent.parent / "dataset" / "cases"


_MIRROR = None


def _mirror():
    global _MIRROR
    if _MIRROR is None:
        import importlib.util
        spec = importlib.util.spec_from_file_location("mirror", HERE.parent.parent / "dataset/env/own/obsidian-vault/mirror.py")
        _MIRROR = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(_MIRROR)
    return _MIRROR


_PEOPLE = None


def _people():
    global _PEOPLE
    if _PEOPLE is None:
        f = Path.home() / "E2E/state/people.json"
        try:
            _PEOPLE = json.loads(f.read_text()) if f.exists() else {}
        except ValueError:
            _PEOPLE = {}
    return _PEOPLE


def with_dates(node):
    """{date:-1} / {daily:-1} in a case (yesterday's diary, a day-named file) becomes that day, YYYY-MM-DD, when the case runs;
    {month:-1} that month, YYYY-MM (last month's report)."""
    from datetime import date, timedelta
    if isinstance(node, str):
        def month(n):
            t = date.today()
            y, m = divmod(t.year * 12 + t.month - 1 + n, 12)
            return f"{y:04d}-{m + 1:02d}"
        node = re.sub(r"\{month:([+-]?\d+)\}", lambda m: month(int(m.group(1))), node)
        # {person:A}: a real person to test with (a Teams test tenant), named only on this Mac in
        # ~/E2E/state/people.json ({"A": "…", "B": "…"}): the repository is public and holds no real names. Without the
        # file the placeholder stays, and the case fails on it rather than reaching someone else.
        if "{person:" in node:
            node = re.sub(r"\{person:([A-Za-z0-9_]+)\}", lambda m: _people().get(m.group(1), m.group(0)), node)
        # {daily:-1}: that day's diary in the person's own Obsidian layout (folder and name format, read each run).
        if "{daily:" in node:
            node = re.sub(r"\{daily:([+-]?\d+)\}", lambda m: _mirror().daily(int(m.group(1))), node)
        return re.sub(r"\{date:([+-]?\d+)\}", lambda m: (date.today() + timedelta(days=int(m.group(1)))).isoformat(), node)
    if isinstance(node, list):
        return [with_dates(x) for x in node]
    if isinstance(node, dict):
        return {k: with_dates(v) for k, v in node.items()}
    return node


def case_files():
    """Every case ready to run: a draft (no environment or check yet, dataset/cases/own) is listed in the catalog only."""
    return [f for f in sorted(CASES.glob("*/*.json"), key=lambda f: f.name) if not json.loads(f.read_text()).get("draft")]
sys.path.insert(0, str(HERE))  # -I leaves this folder off the path
import vocab  # noqa: E402

# The suite's "Code editor": freefall's image has Visual Studio Code; this Mac has the Insiders build. Only the
# open / quit commands name the app (the checks read files), so the Insiders build stands in when it is the one here.
_editors = ["Visual Studio Code", "Visual Studio Code - Insiders"]
vocab.EDITOR_APP = next((e for e in _editors if Path(f"/Applications/{e}.app").exists()), vocab.EDITOR_APP)

# Our own words (dataset/cases/own), added beside freefall's in its tables; freefall's file stays as it is.
# The apps our daily cases use, beside freefall's nine (the checks name them; vocab.app_name maps none of them).
OWN_APPS = ("Obsidian", "Microsoft Teams", "Claude", "Microsoft Excel", "Microsoft Word", "Microsoft PowerPoint", "Google Chrome", "Microsoft Edge")
vocab.APPS = vocab.APPS + OWN_APPS
vocab.CASE_APPS = vocab.CASE_APPS + OWN_APPS
# A presentation the case made: the newest .pptx on the Desktop or in Downloads since the case started (the env's
# setup.sh touches ~/E2E/state/case-start), with at least min_slides slides and, if given, a text on one of them.
def _pptx_made(p):
    want = shlex.quote(p.get("contains", ""))
    return (
        'f=$(find "$HOME/Desktop" "$HOME/Downloads" -maxdepth 2 -name "*.pptx" ! -name "~\\$*" -newer "$HOME/E2E/state/case-start" 2>/dev/null | head -1); '
        f'[ -n "$f" ] && [ "$(unzip -l "$f" | grep -cE "ppt/slides/slide[0-9]+\\.xml")" -ge {int(p["min_slides"])} ]'
        + (f' && unzip -p "$f" "ppt/slides/*.xml" | grep -qF -- {want}' if p.get("contains") else "")
    )


vocab._word(vocab.CHECKS, "pptx_made", ("min_slides",), ("contains",))((_pptx_made, lambda w, p: False))
# What an app's front window shows now, read through the app's own helper (texts and element names, as SkyLive
# lists them): a message that went out in Teams, a title. For apps that keep what they show only on screen.
_HELPER = ("/Applications/Azure Live for Codex.app/Contents/Resources/Azure Live for Codex Helper.app/Contents/MacOS/alc-input",
           str(HERE.parent.parent / "build/native/alc-input"))
def _window_dump(app):
    """A shell pipeline printing what the app's front window shows (texts, then element names), one per line."""
    helper = next((h for h in _HELPER if Path(h).exists()), _HELPER[-1])
    a = shlex.quote(app)
    return (
        f'pid=$(pgrep -nx -- {a} || pgrep -nf -- "/{app}.app/Contents/MacOS/"); [ -n "$pid" ] && '
        f'printf \'{{"op":"axlist","pid":%s,"texts":true}}\\n\' "$pid" | {shlex.quote(helper)} | '
        'python3 -I -c "import sys,json; r=json.loads(sys.stdin.readline()); '
        "print(chr(10).join([t.get('text','') for t in r.get('texts',[])] + [e.get('name','') for e in r.get('elements',[])]))\""
    )


def _retry(cond):
    """A window check tried for up to ~5 s: the app redraws after the step (a message sent or deleted in Teams was
    not shown yet when the check ran at once, 2027-01-01)."""
    return f"( for i in 1 2 3 4 5 6; do {{ {cond}; }} && exit 0; sleep 1; done; exit 1 )"


def _window_text_has(p):
    want = shlex.quote(p["text"])
    if not p.get("new"):
        return _retry(f"{_window_dump(p['app'])} | grep -qF -- {want}")
    # new: true — more lines with the text than when the case started (the env's setup.sh saved the window to
    # ~/E2E/state/window-start.txt): a message from an earlier run in the same chat does not count.
    return _retry(
        f'now=$({_window_dump(p["app"])} | grep -cF -- {want}); '
        f'was=$(grep -cF -- {want} "$HOME/E2E/state/window-start.txt" 2>/dev/null); [ "${{now:-0}}" -gt "${{was:-0}}" ]'
    )


vocab._word(vocab.CHECKS, "window_text_has", ("app", "text"), ("new",))((_window_text_has, lambda w, p: False))
# A browser's active tab title (Chrome, Edge through their own AppleScript): System Events could not get Chrome's
# window at all ("Invalid index"), so window_title failed although the page was open (2027-01-02).
def _tab_title(p):
    app = p.get("app", "Google Chrome")
    q = shlex.quote(f'tell application "{app}" to return title of active tab of front window')
    return _retry(f"osascript -e {q} | grep -qF -- {shlex.quote(p['contains'])}")


vocab._word(vocab.CHECKS, "tab_title", ("contains",), ("app",))((_tab_title, lambda w, p: False))
# The front window no longer shows the text (a message the case deleted).
vocab._word(vocab.CHECKS, "window_text_lacks", ("app", "text"))((lambda p: _retry(f"! {{ {_window_dump(p['app'])} | grep -qF -- {shlex.quote(p['text'])}; }}"), lambda w, p: False))
# What GPT-Live said, apart from the capsule's words (scripts/macos-suite/run.mjs): has a text; claims nothing the source
# file does not say (judged by the decision model).
vocab._word(vocab.CHECKS, "said_has", ("text",), agent=True)((None, lambda w, p: False))
vocab._word(vocab.CHECKS, "said_faithful", ("source",), agent=True)((None, lambda w, p: False))


def compat(cmd):
    """macOS 27 compatibility, same meaning: inside `tell application "Calendar"`, a filtered reference
    (`calendars whose name is …`) and a property of an event reference (`start date of e`) must be resolved with
    `get` first, or AppleScript fails with -1700 and every calendar check is false (even the seeded Dentist event)."""
    if cmd is None:
        return None
    # The editor's process is "Code - Insiders" (or "Code"), not its app name: front-app and window checks name it so.
    proc = {"Visual Studio Code - Insiders": "Code - Insiders", "Visual Studio Code": "Code"}.get(vocab.EDITOR_APP)
    if proc:
        cmd = (cmd.replace(f"= '{vocab.EDITOR_APP}'", f"= '{proc}'").replace(f"= \"{vocab.EDITOR_APP}\"", f"= \"{proc}\"")
                  .replace(f'tell process "{vocab.EDITOR_APP}"', f'tell process "{proc}"'))
    cmd = _NOTE_COUNT.sub(_live_notes, cmd)
    return (cmd.replace("repeat with c in (calendars whose name is", "repeat with c in (get calendars whose name is")
               .replace("of (start date of e)", "of (get start date of e)")
               .replace("of (end date of e)", "of (get end date of e)"))


# Notes keeps every note the reset deleted in "Recently Deleted" for 30 days; on freefall's fresh VM that folder is
# empty, here it holds hundreds of old seed copies ("Ideas" ×300), so `note_absent Ideas` could never be true and
# `note_exists Busy` could match a deleted copy. The note checks count notes outside that folder, as a person sees them.
_NOTE_COUNT = re.compile(r'tell application "Notes" to return \(count of \(every note whose (.*?)\)\) ([=>] 0)\'')


def _live_notes(m):
    return ('tell application "Notes"\nset k to 0\n'
            'repeat with f in (every folder whose name is not "Recently Deleted" and name is not "最近删除")\n'
            f'set k to k + (count of (every note of f whose {m.group(1)}))\nend repeat\nreturn k {m.group(2)}\nend tell\'')


_TRASH = re.compile(r"to delete \(POSIX file (\(\(POSIX path of \(path to home folder\)\) & .*?\))\)'")


def step_compat(cmd):
    """macOS 27: Finder's `delete (POSIX file …)` fails with -1728 ("Can't get POSIX file") although the file is there,
    so finder-007's start step (put q4-draft.txt in the Trash) failed in every run since 2026-12-26 and the case could
    never pass. The same file as an alias works."""
    if cmd is None:
        return None
    return _TRASH.sub(lambda m: f"to delete ((POSIX file {m.group(1)}) as alias)'", cmd)


def check_tree(node):
    """The check as a tree with leaves {"vm": cmd} or {"agent": word}."""
    name, params = vocab.split(node, "check")
    if name in ("all", "any"):
        return {name: [check_tree(n) for n in params]}
    if name == "not":
        return {"not": check_tree(params)}
    cmd = compat(vocab.guest_check(node))
    return {"vm": cmd} if cmd is not None else {"agent": node}


def main():
    op = sys.argv[1]
    if op == "step":
        print(json.dumps(step_compat(vocab.guest_step(json.loads(sys.argv[2])))))
    elif op == "check":
        print(json.dumps(check_tree(json.loads(sys.argv[2]))))
    elif op == "seed":
        for s in json.loads((ENV / "seed.json").read_text())["steps"]:
            print(json.dumps(step_compat(vocab.guest_step(s))))
    elif op == "cases":
        out = []
        for f in case_files():
            c = with_dates(json.loads(f.read_text()))
            out.append({**c, "_steps": [step_compat(vocab.guest_step(s)) for s in c["start"]["steps"]], "_check": check_tree(c["check"]),
                        "_task_checks": [check_tree(t) for t in c.get("task_checks", [])]})
        print(json.dumps(out, ensure_ascii=False))
    elif op == "dump":
        for f in case_files():
            c = json.loads(f.read_text())
            print("##", c["id"], "|", c["goal"])
            for s in c["start"]["steps"]:
                print("  step:", vocab.guest_step(s))
            print("  check:", json.dumps(check_tree(c["check"]), ensure_ascii=False))


main()
