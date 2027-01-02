// The person's web apps (owner, 2027-01-02: "OneDrive through the browser"): an app they use as a web page, named
// with its address in settings.json "webApps" ({"OneDrive": "https://…"}) on this Mac only — the addresses carry
// their tenant and account, never this public repository. A request that names one is told where it is.

/** The task with a line for each web app it names: open that address in the browser, then work in the page. */
export function withWebApps(task: string, apps: Record<string, string> | undefined): string {
  const lines: string[] = [];
  for (const [name, url] of Object.entries(apps ?? {})) {
    if (!name || !/^https:\/\//i.test(url)) continue;
    if (!task.toLowerCase().includes(name.toLowerCase())) continue;
    lines.push(`${name} is a web app here: open "${url}" (it opens in the browser) and work in that page; do not look for a ${name} app or folder.`);
  }
  return lines.length ? `${task}\n(${lines.join(" ")})` : task;
}
