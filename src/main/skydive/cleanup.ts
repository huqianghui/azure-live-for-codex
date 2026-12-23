// Leave the desktop as we found it. Apps the executor opened only to get the work done are closed when
// Skydive ends; apps the user asked for, ones that need the user's confirmation or a decision, and ones that
// show the result stay (the executor names them on a "保留：" line). Owner's rule, 2026-12-23:
// "只是中间工作需要，工具的调用等，都可以关闭还原……除非需要让人确认，或者需要和人商量，或者最后结果的呈现".
//
// Attribution: an app counts as opened by the executor only if it appeared while a Codex Skydive step was
// running AND the step's own tool calls or reply name it. Appearing during a step is not enough: in the S11
// app run an app opened by someone else while a Codex task ran in the background was closed at the end.

/** The instruction both executors get (Skydive thread and normal-mode tasks that operate apps). */
export const CLEANUP_RULE =
  "为完成任务临时打开的应用、窗口、标签页、文件，用完就关闭或还原；只有用户要求打开的、需要用户确认或商量的、用来展示结果的才保留。" +
  "保留了应用时，在回报的最后单独写一行“保留：应用名”（多个用顿号分开）。";

export interface RunningApp {
  pid: number;
  name: string;
  bundle: string;
}

/** Names on the executor's "保留：A、B" line (full-width or ASCII colon, any list separator). */
export function parseKeep(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/保留[:：]\s*([^\n]+)/g)) {
    for (const n of m[1]!.split(/[、,，;；\s]+/)) {
      const t = n.replace(/[。.!！]+$/, "").trim();
      if (t) out.push(t);
    }
  }
  return out;
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Keep-names are what the executor wrote: the app's own name, its bundle name, or a common Chinese name. */
const ALIASES: Record<string, string[]> = {
  Calculator: ["计算器"], "System Settings": ["系统设置", "系统偏好设置"], TextEdit: ["文本编辑"], Safari: ["safari 浏览器", "苹果浏览器"],
  Notes: ["备忘录"], Preview: ["预览"], Finder: ["访达"], Terminal: ["终端"], Mail: ["邮件"], Calendar: ["日历"],
};

function namesOf(app: RunningApp): string[] {
  const base = app.bundle.split("/").pop()?.replace(/\.app$/, "") ?? "";
  return [app.name, base, ...(ALIASES[app.name] ?? [])].filter(Boolean);
}

function kept(app: RunningApp, keep: string[]): boolean {
  return keep.some((k) => namesOf(app).some((n) => same(n, k) || (k.length >= 2 && n.toLowerCase().includes(k.toLowerCase()))));
}

/** Did the step's tool calls / reply mention this app (by name, bundle name or Chinese name)? */
function mentioned(app: RunningApp, evidence: string): boolean {
  const e = evidence.toLowerCase();
  return namesOf(app).some((n) => n.length >= 2 && e.includes(n.toLowerCase()));
}

/** Never closed, whoever opened them. */
const NEVER = new Set(["Finder", "Dock", "SystemUIServer", "Azure Live for Codex"]);

export class AppLedger {
  private before = new Set<string>();
  private opened = new Map<string, RunningApp>();
  private keep: string[] = [];

  /** A Codex step starts: remember what is running now. */
  stepStarted(apps: RunningApp[]): void {
    this.before = new Set(apps.map((a) => a.bundle));
  }

  /** The step ended: new since stepStarted and named by the step's tool calls / reply = opened by the executor. */
  stepEnded(apps: RunningApp[], finalText: string, toolCode = ""): void {
    const evidence = `${toolCode}\n${finalText}`;
    for (const a of apps) if (!this.before.has(a.bundle) && !NEVER.has(a.name) && mentioned(a, evidence)) this.opened.set(a.bundle, a);
    this.keep.push(...parseKeep(finalText));
  }

  /** At the end of Skydive: executor-opened apps still running and not kept. */
  toClose(running: RunningApp[]): RunningApp[] {
    return running.filter((a) => this.opened.has(a.bundle) && !NEVER.has(a.name) && !kept(a, this.keep));
  }

  get keptNames(): string[] {
    return [...this.keep];
  }

  reset(): void {
    this.before.clear();
    this.opened.clear();
    this.keep = [];
  }
}
