import { execFileSync } from "node:child_process";
export const sh = (c, a) => execFileSync(c, a, { encoding: "utf8" }).trim();
export const osa = (s) => { try { return sh("osascript", ["-e", s]); } catch (e) { return `ERR ${String(e.stderr ?? e.message).slice(0, 100)}`; } };
