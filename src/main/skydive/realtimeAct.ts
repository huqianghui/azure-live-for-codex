// Silent acting for Skydive: gpt-realtime-2.1 (text output only) picks one of the tools route() allows,
// given the frontmost app's accessibility list and the user's request. Same instructions and the same
// one-session-per-request flow as spike S11 (docs/MODEL-CHOICE.md §6), where this scored 309/310.
//
// The session is opened as soon as the user starts speaking (prepare), so the connection time hides
// behind the speech; the request is sent when the utterance has settled (ask).

import { notesLine } from "../../shared/notes";
import { tr } from "../../shared/i18n";

export interface AxElement {
  name: string;
  role: string;
  /** A password field: nothing is typed into it. */
  secure?: boolean;
  /** Global screen points (top-left origin), for guide mode. */
  x?: number;
  y?: number;
  w?: number;
  h?: number;
}

export interface AxList {
  app: string;
  pid: number;
  window: string;
  /** The front window's file (AXDocument), as a path, when the app says. */
  document?: string;
  focusedEditable: boolean;
  /** The focus is in a password field. */
  focusedSecure?: boolean;
  /** The user's notes for this app (N1), added to the instructions. */
  notes?: string[];
  /** The app's menu commands ("Insert > Table...") from its own menu bar. */
  menus?: { path: string; shortcut?: string }[];
  /** How this app is used (appSkills.ts). */
  skill?: string;
  elements: AxElement[];
}

/** wss URL of the Realtime API on the same Azure resource Codex uses (`base_url` ends in /openai/v1). */
export function realtimeUrl(baseUrl: string, deployment: string): string {
  return `${baseUrl.replace(/\/+$/, "").replace(/^https:/, "wss:")}/realtime?model=${encodeURIComponent(deployment)}`;
}

/** The instructions S11 measured, verbatim in meaning: names in 「」, copy them exactly, never do half. */
export function actInstructions(list: AxList): string {
  return (
    `你是桌面操作助手，正在帮用户操作 macOS 上的「${list.app}」（当前窗口：${list.window || "无标题"}）。` +
    `界面上能直接操作的元素：${list.elements.map((e) => `「${e.name}」(${e.secure ? "密码框" : e.role.replace(/^AX/, "")})`).join(" ")}。` +
    "根据用户的话调用一个工具：能用名单里的元素完整做完，就用 act 按顺序给出步骤（press 只填书名号「」里的文字，原样照抄，不带括号里的类型；输入文字用 type）；" +
    "名字里带“(You)”或“（你）”的是用户自己（“给自己发”就是它）；" +
    "带 … 或 ... 的菜单命令会打开对话框：写到这条 menu 就停，应用会读对话框后让你接着做；" +
    "要按的按钮不在名单里、但名单里有明显通向它的页面或标签（例如 Teams 的 Meet now 在 Calendar 页）：先 press 那个页面，再写要按的按钮名，应用会切过去后接着做；" +
    "要找的人不在名单里（以前没聊过）：press 搜索框、type 名字、pick 这个人的名字（在搜索建议里点他），再接着做；" +
    "要在下拉框（AXPopUpButton）里选一项：用 choose 填那一项、in 填下拉框的名字，不要先 press 下拉框；" +
    "在聊天里发消息：先 press 那个人的聊天行（或用上面的搜索找到他），再 press 输入框、type 内容，最后用 key return 发送，不要 press Send 按钮（网页聊天应用不响应它）；" +
    "用户说的东西属于另一个应用（提到别的应用名，或当前应用没有的东西，例如在浏览器里说“单元格”“幻灯片”“邮件”），不要用 act，用 handoff；" +
    "要在输入框里写字：先 press 这个输入框，再 type；要把输入框的内容改成别的（“改成”“换成”“填成”），type 时加 replace: true。只 press 输入框而不 type，不算做完；" +
    "名单里的元素只能做完一部分（例如要拖动滑块、但名单里没有滑块），不要只做一半；" +
    "用户要调节或修改某个值（亮度、音量、大小、时间等）、而名单里没有能直接改它的控件时，即使能先打开对应的页面，也不要用 act，用 handoff；" +
    "要操作的东西不在名单里、但看画面能找到，用 point_visually；需要读文件、跑命令、跨应用或要先判断再操作，用 handoff；" +
    "不是操作请求（提问、闲聊），用 not_an_action。用户问的是这个应用里的内容（几点、在哪、有几个、谁发的）：答案在名单的文字里，就用 not_an_action 并在 reply 里写答案；名单里看不到答案（要翻页、打开别的东西才看得到），用 handoff。不要输出文字。" +
    (list.skill ? `这个应用的用法：${list.skill}` : "") +
    (list.menus?.length ? `菜单命令（用 menu 执行，路径原样照抄；能用菜单完成的功能优先用菜单）：${list.menus.map((m) => m.path).join("；").slice(0, 14000)}。` : "") +
    (list.notes?.length ? notesLine(list.app, list.notes) : "")
  );
}

type WsLike = {
  readyState: number;
  send(data: string): void;
  close(): void;
  onopen: ((ev: unknown) => void) | null;
  onmessage: ((ev: { data: unknown }) => void) | null;
  onerror: ((ev: unknown) => void) | null;
  onclose: ((ev: unknown) => void) | null;
};
export type WsFactory = (url: string, apiKey: string) => WsLike;

export interface ActCall {
  name: string;
  arguments: string;
}

export interface ActResult {
  call: ActCall | null;
  /** From sending the request to the complete tool call. */
  ms: number | null;
  error?: string;
}

/** One prepared realtime session for one request. */
export class ActSession {
  private queue: any[] = [];
  private wake: (() => void) | null = null;
  private ready: Promise<string | null>;
  private closed = false;

  constructor(
    private readonly ws: WsLike,
    list: AxList,
    tools: object[],
    private readonly now: () => number = () => performance.now(),
    /** Opening + session.update must finish within this; a socket that neither opens nor fails stalled a whole test run for 35 min. */
    connectTimeoutMs = 8000,
  ) {
    ws.onmessage = (m) => {
      try {
        this.queue.push(JSON.parse(String(m.data)));
      } catch {
        /* ignore */
      }
      this.wake?.();
    };
    ws.onclose = () => {
      this.closed = true;
      this.wake?.();
    };
    this.ready = new Promise<string | null>((resolve) => {
      const timer = setTimeout(() => resolve(tr("连接 gpt-realtime 超时", "Connecting to gpt-realtime timed out")), connectTimeoutMs);
      const settle = (v: string | null) => { clearTimeout(timer); resolve(v); };
      ws.onerror = () => settle(tr("连接 gpt-realtime 失败", "Could not connect to gpt-realtime"));
      ws.onopen = () => {
        ws.send(JSON.stringify({
          type: "session.update",
          session: { type: "realtime", output_modalities: ["text"], instructions: actInstructions(list), tools, tool_choice: "required", audio: { input: { turn_detection: null } } },
        }));
        void this.until((ev) => ev.type === "session.updated" || ev.type === "error", connectTimeoutMs).then((ev) =>
          settle(!ev ? tr("gpt-realtime 没有响应", "gpt-realtime did not respond") : ev.type === "error" ? String(ev.error?.message ?? tr("gpt-realtime 报错", "gpt-realtime error")) : null),
        );
      };
    });
  }

  private async next(deadline: number): Promise<any | null> {
    while (!this.queue.length) {
      if (this.closed || this.now() > deadline) return null;
      await new Promise<void>((r) => {
        this.wake = r;
        setTimeout(r, 100);
      });
    }
    return this.queue.shift();
  }

  private async until(match: (ev: any) => boolean, ms: number): Promise<any | null> {
    const deadline = this.now() + ms;
    for (let ev; (ev = await this.next(deadline)); ) if (match(ev)) return ev;
    return null;
  }

  /** Send the request and wait for gpt-realtime's tool call. Closes the session afterwards. */
  async ask(request: string, timeoutMs = 15000): Promise<ActResult> {
    try {
      const err = await this.ready;
      if (err) return { call: null, ms: null, error: err };
      this.ws.send(JSON.stringify({ type: "conversation.item.create", item: { type: "message", role: "user", content: [{ type: "input_text", text: request }] } }));
      const t0 = this.now();
      this.ws.send(JSON.stringify({ type: "response.create" }));
      let call: ActCall | null = null;
      let ms: number | null = null;
      const deadline = this.now() + timeoutMs;
      for (let ev; (ev = await this.next(deadline)); ) {
        if (ev.type === "error") return { call: null, ms: null, error: String(ev.error?.message ?? tr("gpt-realtime 报错", "gpt-realtime error")) };
        if (ev.type === "response.function_call_arguments.done" && !call) {
          call = { name: String(ev.name), arguments: String(ev.arguments ?? "") };
          ms = Math.round(this.now() - t0);
        }
        if (ev.type === "response.done") break;
      }
      return call ? { call, ms } : { call: null, ms: null, error: tr("gpt-realtime 没有给出操作", "gpt-realtime gave no action") };
    } finally {
      this.close();
    }
  }

  close(): void {
    if (this.ws.readyState <= 1) this.ws.close();
  }
}

/** Does the deployment exist and accept a text-only realtime session? (Settings' 测试连接 button.) */
export function checkDeployment(ws: WsLike, timeoutMs = 10000, now: () => number = () => performance.now()): Promise<{ ok: boolean; ms?: number; error?: string }> {
  const t0 = now();
  return new Promise((resolve) => {
    const done = (r: { ok: boolean; ms?: number; error?: string }) => {
      clearTimeout(timer);
      if (ws.readyState <= 1) ws.close();
      resolve(r);
    };
    const timer = setTimeout(() => done({ ok: false, error: tr("连接超时", "Connection timed out") }), timeoutMs);
    ws.onerror = () => done({ ok: false, error: tr("连接失败（部署名或网络）", "Connection failed (deployment name or network)") });
    ws.onclose = () => done({ ok: false, error: tr("连接被关闭（部署名可能不存在）", "Connection closed (the deployment may not exist)") });
    ws.onopen = () => ws.send(JSON.stringify({ type: "session.update", session: { type: "realtime", output_modalities: ["text"] } }));
    ws.onmessage = (m) => {
      let ev: any = null;
      try {
        ev = JSON.parse(String(m.data));
      } catch {
        return;
      }
      if (ev?.type === "session.updated") done({ ok: true, ms: Math.round(now() - t0) });
      if (ev?.type === "error") done({ ok: false, error: String(ev.error?.message ?? tr("报错", "error")) });
    };
  });
}

/** Node / Electron main: the global WebSocket with the api-key header (undici accepts `headers`). */
export const nodeWs: WsFactory = (url, apiKey) =>
  new (globalThis as any).WebSocket(url, { headers: { "api-key": apiKey } }) as WsLike;
