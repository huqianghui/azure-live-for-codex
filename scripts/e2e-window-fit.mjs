// Background check of the window fit: a test workbook pushed past the right / bottom / left edge is moved back
// inside the display when its list is read. Only the workbook this run creates is touched; Excel is not activated.
import { Helper } from "./lib/fixture.mjs";
import { osa, sh } from "./lib/osa.mjs";
const X = (s) => osa(`tell application "Microsoft Excel" to ${s}`);
const before = X("get name of every workbook").split(", ");
X("make new workbook"); await new Promise((r) => setTimeout(r, 1200));
const mine = X("get name of every workbook").split(", ").find((n) => !before.includes(n));
if (!mine) { console.log("STOP: no test workbook"); process.exit(1); }
const pid = Number(sh("pgrep", ["-x", "Microsoft Excel"]).split("\n")[0]);
const h = new Helper();
const W = Number(osa('tell application "Finder" to get item 3 of (get bounds of window of desktop)')), H = Number(osa('tell application "Finder" to get item 4 of (get bounds of window of desktop)'));
const cases = { right: `{400, 120, ${W + 250}, 900}`, bottom: `{200, 400, 1400, ${H + 200}}`, left: "{-300, 120, 900, 900}", huge: `{-100, 30, ${W + 400}, ${H + 300}}`, inside: "{200, 150, 1300, 900}" };
let pass = 0;
for (const [k, b] of Object.entries(cases)) {
  X(`set bounds of window "${mine}" to ${b}`); await new Promise((r) => setTimeout(r, 600));
  const got = X(`get bounds of window "${mine}"`);
  // axlist reads the focused window of Excel: make ours the front one inside Excel (does not activate Excel).
  X(`activate object workbook "${mine}"`); await new Promise((r) => setTimeout(r, 400));
  const r = await h.send({ op: "axlist", pid });
  const after = X(`get bounds of window "${mine}"`).split(", ").map(Number);
  const ok = after[0] >= 0 && after[2] <= W && after[1] >= 0 && after[3] <= H && (k !== "inside" || !r.fitted);
  pass += ok;
  console.log(ok ? "PASS" : "FAIL", k, "set", b, "was", got, "→", after.join(","), "window:", r.window, JSON.stringify(r.fitted ?? null));
}
console.log("front app:", sh("lsappinfo", ["info", "-only", "bundleid", sh("lsappinfo", ["front"])]).split("\n")[0]);
X(`close workbook "${mine}" saving no`);
console.log(`${pass}/${Object.keys(cases).length}`, "workbooks now:", X("get name of every workbook"));
h.close(); process.exit(0);
