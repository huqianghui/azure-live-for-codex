// Links for the planner's `open` line: which ones are refused before anything opens.
// Ported from freefall (MIT, github.com/walidboulanouar/freefall): clients/brain/lines/src/links.rs, a port of
// freefall/open_links.py. Only http(s) links and mailto drafts (subject / body fields only) open; no other scheme
// (vscode://, vbscript:, file:, x-apple…), no network share or device path, no program in a ~ path, no URL with a
// hidden character, a user@host, a bad port or a look-alike delimiter in its host.

export const REFUSED = "open_scheme_refused: use an HTTP or HTTPS link or a mailto draft";
export const INVALID = "open_invalid_url: check the address and encode spaces as %20";
export const PATH_REFUSED = "open_path_refused: open a folder on this computer, not a program, a network share or a device";

const PROGRAMS = "exe bat cmd ps1 lnk msi msp com scr pif vbs vbe js jse wsf wsh hta cpl msc reg url appref-ms".split(" ");
/** Python's str.isspace. */
export const isPySpace = (c: string) => /[\t\n\v\f\r \x1c-\x1f\x85\xa0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]/u.test(c);
/** Python's str.isprintable: no control, format, private, unassigned or separator character except the space. */
export const isPrintable = (s: string) => [...s].every((c) => c === " " || !/[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Cn}\p{Zl}\p{Zp}\p{Zs}]/u.test(c));
export const pyStrip = (s: string) => {
  const a = [...s];
  let i = 0, j = a.length;
  while (i < j && isPySpace(a[i]!)) i++;
  while (j > i && isPySpace(a[j - 1]!)) j--;
  return a.slice(i, j).join("");
};

function isProgram(name: string): boolean {
  const low = name.replace(/[. ]+$/, "").toLowerCase();
  return PROGRAMS.some((ext) => low.endsWith(ext) && low.slice(0, -ext.length).endsWith("."));
}

/** Why `open` refuses `name`, or null. A plain app or folder name (no `scheme:`) is resolved by the app. */
export function linkError(nameIn: string): string | null {
  const name = pyStrip(nameIn);
  if (name.length >= 2 && "\\/".includes(name[0]!) && "\\/".includes(name[1]!)) return PATH_REFUSED;
  if (name === "~" || name.startsWith("~/") || name.startsWith("~\\")) return isProgram(name) ? PATH_REFUSED : null;
  const m = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.exec(name);
  if (!m) return null;
  const colon = m[0].length - 1;
  const scheme = name.slice(0, colon).toLowerCase();
  if (!["http", "https", "mailto"].includes(scheme)) return REFUSED;
  if (hasBadChar(name) || !isPrintable(unquote(name))) return INVALID;
  return urlOk(name, colon, scheme) ? null : INVALID;
}

function hasBadChar(name: string): boolean {
  const c = [...name];
  return c.some((ch, i) => isPySpace(ch) || '\\"<>'.includes(ch) || (ch === "%" && !(/[0-9a-fA-F]/.test(c[i + 1] ?? "") && /[0-9a-fA-F]/.test(c[i + 2] ?? ""))));
}

/** urllib.parse.unquote (UTF-8, errors="replace"). */
function unquote(s: string): string {
  if (!s.includes("%")) return s;
  return s.replace(/[\x00-\x7f]+/g, (run) => {
    const bytes: number[] = [];
    const parts = run.split("%");
    for (const ch of Buffer.from(parts[0]!, "latin1")) bytes.push(ch);
    for (const item of parts.slice(1)) {
      const hi = parseInt(item[0] ?? "x", 16), lo = parseInt(item[1] ?? "x", 16);
      if (/^[0-9a-fA-F]{2}/.test(item)) { bytes.push((hi << 4) | lo); for (const ch of Buffer.from(item.slice(2), "latin1")) bytes.push(ch); }
      else { bytes.push(37); for (const ch of Buffer.from(item, "latin1")) bytes.push(ch); }
    }
    return Buffer.from(bytes).toString("utf8");
  });
}

/** A character whose NFKC form holds a URL delimiter (a full-width ／ or ＠ that would split the host). */
const nfkcDelimiter = (c: string) => !/[\x00-\x7f]/.test(c) && /[/?#@:]/.test(c.normalize("NFKC"));

function urlOk(name: string, colon: number, scheme: string): boolean {
  const rest = name.slice(colon + 1);
  let netloc = "", url = rest;
  if (rest.startsWith("//")) {
    const after = rest.slice(2);
    const ends = ["/", "?", "#"].map((d) => after.indexOf(d)).filter((i) => i >= 0);
    const end = ends.length ? Math.min(...ends) : after.length;
    netloc = after.slice(0, end);
    const open = netloc.includes("["), close = netloc.includes("]");
    if (open !== close || (open && !bracketedNetlocOk(netloc))) return false;
    url = after.slice(end);
  }
  const hash = url.indexOf("#");
  if (hash >= 0) url = url.slice(0, hash);
  let query = "";
  const qi = url.indexOf("?");
  if (qi >= 0) { query = url.slice(qi + 1); url = url.slice(0, qi); }
  if (/[^\x00-\x7f]/.test(netloc) && [...netloc].filter((c) => !"@:#?".includes(c)).some(nfkcDelimiter)) return false;
  if (scheme === "mailto") {
    if (name.slice(7).startsWith("//") || name.includes("#") || !/^[^@/:,;?&%]+@[\p{L}\p{N}_.-]+$/u.test(url)) return false;
    const badField = (f: string) => !["subject", "body"].includes((f.split("=")[0] ?? "").toLowerCase()) || !f.includes("=");
    return !query || !query.split("&").some(badField);
  }
  return hostOk(netloc);
}

function hostOk(netloc: string): boolean {
  if (netloc.includes("@") || netloc.includes("%") || netloc.endsWith(":")) return false;
  let hostname: string, port: string;
  const b = netloc.indexOf("[");
  if (b >= 0) {
    const bracketed = netloc.slice(b + 1);
    const e = bracketed.indexOf("]");
    hostname = e >= 0 ? bracketed.slice(0, e) : bracketed;
    const after = e >= 0 ? bracketed.slice(e + 1) : "";
    const c = after.indexOf(":");
    port = c >= 0 ? after.slice(c + 1) : "";
  } else {
    const c = netloc.indexOf(":");
    hostname = c >= 0 ? netloc.slice(0, c) : netloc;
    port = c >= 0 ? netloc.slice(c + 1) : "";
  }
  if (!hostname) return false;
  if (!port) return true;
  if (port.length > 4300 || !/^[0-9]+$/.test(port)) return false;
  const digits = port.replace(/^0+/, "");
  const value = digits.length > 5 ? Number.MAX_SAFE_INTEGER : Number(digits || "0");
  return value >= 1 && value <= 65535;
}

function bracketedNetlocOk(netloc: string): boolean {
  const at = netloc.lastIndexOf("@");
  const hostPort = at >= 0 ? netloc.slice(at + 1) : netloc;
  let hostname: string;
  const b = hostPort.indexOf("[");
  if (b >= 0) {
    if (hostPort.slice(0, b)) return false;
    const bracketed = hostPort.slice(b + 1);
    const e = bracketed.indexOf("]");
    hostname = e >= 0 ? bracketed.slice(0, e) : bracketed;
    const port = e >= 0 ? bracketed.slice(e + 1) : "";
    if (port && !port.startsWith(":")) return false;
  } else {
    const c = hostPort.indexOf(":");
    hostname = c >= 0 ? hostPort.slice(0, c) : hostPort;
  }
  if (/^[vV]/.test(hostname)) {
    const r = hostname.slice(1);
    const n = /^[0-9a-fA-F]*/.exec(r)![0].length;
    const t = r.slice(n);
    return n > 0 && t.startsWith(".") && t.length > 1 && !t.includes("\n");
  }
  return ipv4(hostname) === null && ipv6(hostname);
}

function ipv4(s: string): number | null {
  const o = s.split(".");
  if (o.length !== 4) return null;
  let acc = 0;
  for (const p of o) {
    if (!(p && p.length <= 3 && /^[0-9]+$/.test(p) && (p === "0" || !p.startsWith("0")))) return null;
    const v = Number(p);
    if (v > 255) return null;
    acc = acc * 256 + v;
  }
  return acc;
}

function ipv6(s: string): boolean {
  if (!s || s.includes("%")) return false;
  const parts = s.split(":");
  if (parts.length < 3) return false;
  if (parts[parts.length - 1]!.includes(".")) {
    const v4 = ipv4(parts.pop()!);
    if (v4 === null) return false;
    parts.push(((v4 >>> 16) & 0xffff).toString(16), (v4 & 0xffff).toString(16));
  }
  if (parts.length > 9) return false;
  let skip: number | null = null;
  for (let i = 1; i < parts.length - 1; i++) if (!parts[i]) { if (skip !== null) return false; skip = i; }
  let hi: number, lo: number;
  if (skip !== null) {
    hi = skip; lo = parts.length - skip - 1;
    if (!parts[0]) { hi--; if (hi > 0) return false; }
    if (!parts[parts.length - 1]) { lo--; if (lo > 0) return false; }
    if (8 < hi + lo + 1) return false;
  } else {
    if (parts.length !== 8 || !parts[0] || !parts[7]) return false;
    hi = 8; lo = 0;
  }
  const hextet = (p: string) => p.length > 0 && p.length <= 4 && /^[0-9a-fA-F]+$/.test(p);
  return parts.slice(0, hi).every(hextet) && parts.slice(parts.length - lo).every(hextet);
}
