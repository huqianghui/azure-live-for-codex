"""The test vault follows the person's own Obsidian settings, read each run (never copied into the repo):
which vault is theirs, where daily notes go and how they are named. Used by setup.sh (copy the settings, name the
made-up diaries) and by scripts/macos-suite/vocab_cli.py ({daily:N} in a case = that day's diary path).

  python3 -I mirror.py settings <test-vault>     copy the person's settings files into <test-vault>/.obsidian
  python3 -I mirror.py daily <offset>            the diary path for that day, relative to the vault (no .md)
"""
import json
import re
import shutil
import sys
from datetime import date, timedelta
from pathlib import Path

HOME = Path.home()
OBS = HOME / "Library/Application Support/obsidian/obsidian.json"
# Settings only: no workspace (what was open), no community-plugins.json (the plugins are not in the test vault and
# Obsidian would ask whether to trust them), never a note.
SETTINGS = ["appearance.json", "core-plugins.json", "daily-notes.json", "app.json", "hotkeys.json", "templates.json"]
WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
WEEK_LONG = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
MONTH_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]


def own_vault():
    """The person's vault with daily notes set up, the most recently used one; None if there is none."""
    try:
        vaults = json.loads(OBS.read_text()).get("vaults", {})
    except Exception:
        return None
    mine = [v for v in vaults.values() if isinstance(v, dict) and "/E2E/" not in v.get("path", "") and Path(v.get("path", "")).is_dir()]
    with_daily = [v for v in mine if (Path(v["path"]) / ".obsidian/daily-notes.json").exists()]
    pick = sorted(with_daily or mine, key=lambda v: v.get("ts", 0), reverse=True)
    return Path(pick[0]["path"]) if pick else None


def moment(d: date, fmt: str) -> str:
    tokens = {"YYYY": f"{d.year:04d}", "YY": f"{d.year % 100:02d}", "MMMM": MONTH_LONG[d.month - 1], "MMM": MONTH[d.month - 1],
              "MM": f"{d.month:02d}", "M": str(d.month), "DD": f"{d.day:02d}", "D": str(d.day),
              "dddd": WEEK_LONG[d.weekday()], "ddd": WEEK[d.weekday()]}
    return re.sub(r"\[([^\]]*)\]|YYYY|YY|MMMM|MMM|MM|M|DD|D|dddd|ddd", lambda m: m.group(1) if m.group(1) is not None else tokens[m.group(0)], fmt)


def daily_settings():
    v = own_vault()
    try:
        d = json.loads((v / ".obsidian/daily-notes.json").read_text()) if v else {}
    except Exception:
        d = {}
    return (d.get("folder") or "").strip("/"), d.get("format") or "YYYY-MM-DD", d.get("template") or ""


def daily(offset: int) -> str:
    folder, fmt, _ = daily_settings()
    name = moment(date.today() + timedelta(days=offset), fmt)
    return f"{folder}/{name}" if folder else name


def copy_settings(test_vault: Path) -> None:
    v = own_vault()
    dst = test_vault / ".obsidian"
    dst.mkdir(parents=True, exist_ok=True)
    if not v:
        return
    for f in SETTINGS:
        if (v / ".obsidian" / f).exists():
            shutil.copyfile(v / ".obsidian" / f, dst / f)


if __name__ == "__main__":
    op = sys.argv[1]
    if op == "settings":
        copy_settings(Path(sys.argv[2]))
    elif op == "daily":
        print(daily(int(sys.argv[2])))
    elif op == "template":
        print(daily_settings()[2])
