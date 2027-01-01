// Settings as a full window page, laid out like the ChatGPT desktop app's: a left column with "返回应用",
// search and the pages; on the right a title, a subtitle and rows (name + description on the left, the control
// on the right). Searching shows the matching rows of every page.
import { createContext, useContext, useEffect, useState } from "react";
import { formatNotes, parseNotes } from "../shared/notes";
import { shortcutSymbols } from "../shared/shortcut";
import { REALTIME_MODEL_CANDIDATES, VOICE_CANDIDATES, type AppState, type ModelOption, type Settings } from "../shared/types";
import { Icon } from "./components/Icon";
import { tr } from "../shared/i18n";
import { previewVoice } from "./live/voicePreview";

const api = window.azureLive;

type PageId = "general" | "voice" | "codex" | "skydive" | "safety" | "privacy";
const pagesNav = (): { group: string; items: { id: PageId; label: string; icon: string; subtitle: string }[] }[] => [
  {
    group: tr("应用", "App"),
    items: [
      { id: "general", label: tr("通用", "General"), icon: "sliders", subtitle: tr("语言、连接、诊断和 Codex 程序", "Language, connection, diagnostics and the Codex program") },
      { id: "voice", label: tr("语音", "Voice"), icon: "waveform", subtitle: tr("实时对话用的 Azure GPT-Live 部署和音色", "The Azure GPT-Live deployment and voice for live conversation") },
      { id: "codex", label: tr("后台", "Background"), icon: "edit", subtitle: tr("交给 Codex 或 Claude 的任务：交给谁、用哪个模型、能做什么", "Tasks handed to Codex or Claude: who gets them, which model, what it may do") },
    ],
  },
  {
    group: "SkyLive",
    items: [
      { id: "skydive", label: "SkyLive", icon: "cursor", subtitle: tr("用语音直接操作电脑：快捷键、操作方式和模型", "Operate your Mac by voice: shortcut, act mode and models") },
      { id: "safety", label: tr("安全与备注", "Safety & notes"), icon: "hand", subtitle: tr("撤不回的操作、急停和每个应用的备注", "Actions that can't be undone, emergency stop and per-app notes") },
    ],
  },
  {
    group: tr("数据与隐私", "Data & privacy"),
    items: [{ id: "privacy", label: tr("数据与隐私", "Data & privacy"), icon: "monitor", subtitle: tr("哪些内容会发给 Azure，哪些留在本机", "What is sent to Azure and what stays on your Mac") }],
  },
];

/** Voice notes are written in Chinese (src/shared/types.ts); in English they are translated word by word. */
const NOTE_EN: [string, string][] = [["默认", "default"], ["英语", "English"], ["葡萄牙语", "Portuguese"], ["西班牙语", "Spanish"], ["德语", "German"], ["法语", "French"], ["印地语", "Hindi"], ["日语", "Japanese"], ["韩语", "Korean"], ["澳大利亚", "Australia"], ["英国", "UK"], ["爱尔兰", "Ireland"], ["北美", "North America"], ["巴西", "Brazil"], ["菲律宾", "Philippines"], ["美国南部", "US South"], ["阿根廷", "Argentina"], ["墨西哥", "Mexico"], ["女声", "female"], ["男声", "male"], ["（合成）", " (synthetic)"]];
const voiceNote = (n: string): string => tr(n, NOTE_EN.reduce((s, [zh, en]) => s.split(zh).join(en), n));

const Query = createContext("");

/** One settings row; hidden while searching unless its words match. */
function Row({ title, desc, children, wide }: { title: string; desc?: React.ReactNode; children?: React.ReactNode; wide?: boolean }) {
  const q = useContext(Query).trim().toLowerCase();
  const text = `${title} ${typeof desc === "string" ? desc : ""}`.toLowerCase();
  if (q && !text.includes(q)) return null;
  return (
    <div className={`srow${wide ? " wide" : ""}`}>
      <div className="srow-text">
        <div className="srow-title">{title}</div>
        {desc && <div className="srow-desc">{desc}</div>}
      </div>
      {children && <div className="srow-control">{children}</div>}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="ssection">
      <h2>{title}</h2>
      {children}
    </section>
  );
}

function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button role="switch" aria-checked={checked} aria-label={label} className={`switch${checked ? " on" : ""}`} onClick={() => onChange(!checked)}><span /></button>;
}

interface Props {
  s: AppState;
  save: (patch: Partial<Settings>) => void;
  model: ModelOption | undefined;
  skyModel: ModelOption | undefined;
  inCall: boolean;
  onClose: () => void;
  onToast: (t: string) => void;
}

const modeDesc = (m: Settings["skydiveActMode"]): string => ({
  background: tr("在你说的应用里操作，不把它切到前台，不动你的鼠标。Live 看画面点坐标在这个模式下不可用。", "Works in the app you name without bringing it to the front or moving your mouse. Live pointing at the screen is not available in this mode."),
  drive: tr("把应用切到前台，可以用真实的鼠标和键盘；你一动鼠标或键盘，正在执行的步骤就停下。", "Brings the app to the front and may use the real mouse and keyboard; when you touch the mouse or keyboard, the running step stops."),
  dryRun: tr("只显示会做哪些步骤，什么都不执行，也不交给 Codex。", "Only shows the steps it would take; runs nothing and hands nothing to Codex."),
  guide: tr("只在屏幕上标出要点的位置并讲解，从不替你点击或输入。", "Only marks on screen where to click and explains; never clicks or types for you."),
})[m];
const routeDesc = (r: Settings["skydiveRoute"]): string => ({
  auto: tr("有辅助功能名单时静默操作，没有时 Live 看画面指点，复杂的交给 Codex。", "Acts silently when the accessibility list is available, otherwise Live points from the screen; complex work goes to Codex."),
  live: tr("总是由 Live 看画面说出坐标，由应用点击。", "Live always reads the screen and says where to click; the app clicks."),
  codex: tr("总是交给 Codex 用它自己的电脑操作工具完成，每步约 5 秒以上。", "Always handed to Codex and its own computer-use tools, 5 s or more per step."),
})[r];
const shortcuts = (): { id: string; note: string }[] => [
  { id: "Control+Space", note: tr("与 Codex 相同；也是 macOS 切换输入法的快捷键", "Same as Codex; also macOS's input-source switch") },
  { id: "Control+Option+Command+Space", note: tr("不和系统默认快捷键冲突；左右修饰键都会触发", "Clear of the system's default shortcuts; left and right modifier keys both work") },
  { id: "Command+Option+Space", note: tr("会占用访达搜索窗口的快捷键", "Takes over Finder's search window shortcut") },
  { id: "Control+Option+Space", note: "" },
  { id: "Command+Shift+Space", note: "" },
];

export function SettingsPage({ s, save, model, skyModel, inCall, onClose, onToast }: Props) {
  const [page, setPage] = useState<PageId>("general");
  const [q, setQ] = useState("");
  const [previewing, setPreviewing] = useState(false);
  const [rtCheck, setRtCheck] = useState<string | null>(null);
  const [rtCustom, setRtCustom] = useState(false);
  const [decCheck, setDecCheck] = useState<string | null>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const st = s.settings;
  const PAGES = pagesNav();
  const ALL = PAGES.flatMap((g) => g.items);
  const SHORTCUTS = shortcuts();
  const pages: Record<PageId, React.ReactNode> = {
    general: (
      <>
        <Section title={tr("语言", "Language")}>
          <Row title={tr("应用语言", "App language")} desc={tr("界面、对话里的消息和语音回答用的语言；“跟随系统”按 macOS 的首选语言。语音指令（如“停”“确认”）中英文都能听懂。", "The language of the interface, the messages in the conversation and spoken answers; \"System\" follows macOS's preferred language. Voice commands (such as \"stop\", \"confirm\") are understood in both languages.")}>
            <select className="sselect" value={st.language ?? "system"} onChange={(e) => save({ language: e.target.value as Settings["language"] })}>
              <option value="system">{tr("跟随系统", "System")}</option>
              <option value="zh">中文</option>
              <option value="en">English</option>
            </select>
          </Row>
        </Section>
        <Section title={tr("连接", "Connection")}>
          <Row title={tr("Azure 端点", "Azure endpoint")} desc={tr("来自 ~/.codex/config.toml 的 model_provider", "The model_provider in ~/.codex/config.toml")}><span className="sval">{s.env.azureHost ?? tr("未配置", "Not configured")}</span></Row>
          <Row title={tr("密钥", "Key")} desc={tr("从登录 shell 的环境变量读取，不保存在应用里", "Read from your login shell's environment; never stored in the app")}><span className="sval">{s.env.hasAzureKey ? tr(`已从 ${s.env.azureKeyEnv} 读取`, `Read from ${s.env.azureKeyEnv}`) : tr(`缺少 ${s.env.azureKeyEnv}`, `${s.env.azureKeyEnv} is missing`)}</span></Row>
        </Section>
        <Section title={tr("Codex 程序", "Codex program")}>
          <Row title={tr("codex 路径", "codex path")} desc={tr("留空时自动查找", "Leave empty to find it automatically")}>
            <input className="sinput" value={st.codexPath} placeholder={s.env.codexPath ?? ""} onChange={(e) => save({ codexPath: e.target.value })} />
          </Row>
          <Row title={tr("版本", "Version")} desc={tr("当前使用的 codex app-server", "The codex app-server in use")}><span className="sval">{s.env.codexVersion ?? "—"}</span></Row>
          <Row title={tr("重启 Codex", "Restart Codex")} desc={tr("后台卡住或改了 Codex 配置之后使用", "Use when the background is stuck or after changing the Codex configuration")}>
            <button className="btn" onClick={() => void api.restartCodex()}>{tr("重启", "Restart")}</button>
          </Row>
        </Section>
        <Section title={tr("诊断", "Diagnostics")}>
          <Row title={tr("日志", "Log")} desc={tr("~/Library/Logs/Azure Live for Codex/main.log：排查问题用，记下每一步做了什么、用了多久；里面会有你的请求文字（说的和打的），不含密钥。和“对话记录”是分开的两份", "~/Library/Logs/Azure Live for Codex/main.log: for tracing problems, what each step did and how long it took; it has the text of your requests (spoken and typed), no keys. Separate from the kept conversations")} />
        </Section>
      </>
    ),
    voice: (
      <>
        <Section title={tr("部署", "Deployments")}>
          <Row title={tr("Live 部署", "Live deployment")} desc={tr("看、听、说用的 Azure 部署；通话中不能更换", "The Azure deployment that sees, listens and talks; can't change during a call")}>
            <input className="sinput" value={st.liveModel} disabled={inCall} onChange={(e) => save({ liveModel: e.target.value })} />
          </Row>
          <Row title={tr("纯语音备用部署", "Voice-only fallback")} desc={tr("视频会话建立不了时，可以改用这个部署只说话", "When a video session can't be set up, use this deployment for voice only")}>
            <input className="sinput" value={st.fallbackLiveModel} disabled={inCall} onChange={(e) => save({ fallbackLiveModel: e.target.value })} />
          </Row>
        </Section>
        <Section title={tr("音色", "Voice")}>
          <Row title={tr("音色", "Voice")} desc={tr(`共 ${VOICE_CANDIDATES.length} 个，都在你的 Azure 部署上验证过能出声；说中文各有口音，试听后选择。通话中不能更换。`, `${VOICE_CANDIDATES.length} voices, each verified to speak on your Azure deployment; accents differ, so listen before choosing. Can't change during a call.`)}>
            <div className="row nowrap">
              <select className="sselect" value={st.voice} disabled={inCall} onChange={(e) => save({ voice: e.target.value })}>
                {VOICE_CANDIDATES.map((v) => <option key={v.id} value={v.id}>{v.label}{v.note ? ` — ${voiceNote(v.note)}` : ""}</option>)}
              </select>
              <button className="btn" disabled={inCall || previewing} title={tr("用这个音色说一句中文", "Say one sentence in this voice")} onClick={async () => {
                setPreviewing(true);
                const r = await previewVoice(api, st.voice);
                setPreviewing(false);
                if (!r.ok) onToast(tr(`试听失败：${r.error}`, `Preview failed: ${r.error}`));
              }}>{previewing ? tr("播放中…", "Playing…") : tr("试听", "Preview")}</button>
            </div>
          </Row>
        </Section>
      </>
    ),
    codex: (
      <>
        <Section title={tr("交给谁", "Who does it")}>
          <Row title={tr("后台", "Background")} desc={st.backend === "claude" ? tr("都交给 Claude（Claude Code）", "Everything goes to Claude (Claude Code)") : st.backend === "codex" ? tr("都交给 Codex", "Everything goes to Codex") : tr("自动：做 PPT、Excel、Word、报告这类文档交给 Claude，代码和项目交给 Codex；说“让 Claude / 用 Codex”时按你说的", "Auto: documents such as PowerPoint, Excel, Word and reports go to Claude, code and projects to Codex; saying \"use Claude / use Codex\" overrides it")}>
            <select className="sselect" value={st.backend ?? "auto"} onChange={(e) => save({ backend: e.target.value as Settings["backend"] })}>
              <option value="auto">{tr("自动（推荐）", "Auto (recommended)")}</option>
              <option value="codex">{tr("总是 Codex", "Always Codex")}</option>
              <option value="claude">{tr("总是 Claude", "Always Claude")}</option>
            </select>
          </Row>
        </Section>
        <Section title={tr("模型", "Models")}>
          <Row title={tr("推理模型", "Reasoning model")} desc={tr("后台任务用的模型，和实时对话的模型分开选", "The model for background tasks, chosen separately from the live conversation model")}>
            <select className="sselect" value={st.codexModel} onChange={(e) => save({ codexModel: e.target.value, effort: "auto" })}>
              <option value="">{tr("Codex 默认", "Codex default")}{s.codex.models.find((m) => m.isDefault) ? tr(`（${s.codex.models.find((m) => m.isDefault)!.displayName}）`, ` (${s.codex.models.find((m) => m.isDefault)!.displayName})`) : ""}</option>
              {s.codex.models.map((m) => <option key={m.id} value={m.model}>{m.displayName}</option>)}
            </select>
          </Row>
          <Row title={tr("推理强度", "Reasoning effort")} desc={tr("Auto 按任务选择这个模型支持的强度", "Auto picks, per task, an effort this model supports")}>
            <select className="sselect" value={st.effort} onChange={(e) => save({ effort: e.target.value })}>
              <option value="auto">Auto</option>
              {(model?.efforts ?? []).map((e) => <option key={e} value={e}>{e}</option>)}
            </select>
          </Row>
        </Section>
        <Section title={tr("权限", "Permissions")}>
          <Row title={tr("文件权限", "File access")} desc={st.sandbox === "readOnly" ? tr("只读检查，不改文件", "Read-only checks; files are not changed") : st.sandbox === "fullAccess" ? tr("完全访问：Codex 在任何地方读写文件、运行命令都不再问你；发送、删除、付款、登录仍由应用先问你", "Full access: Codex reads and writes files and runs commands anywhere without asking; sending, deleting, paying and logging in are still asked by the app first") : tr("可以修改工作目录里的文件", "May change files in the working folder")}>
            <select className="sselect" value={st.sandbox} onChange={(e) => save({ sandbox: e.target.value as Settings["sandbox"] })}>
              <option value="readOnly">{tr("只读", "Read-only")}</option>
              <option value="workspaceWrite">{tr("可修改工作目录", "Can change the working folder")}</option>
              <option value="fullAccess">{tr("完全访问", "Full access")}</option>
            </select>
          </Row>
          <Row title={tr("附上画面截图", "Attach a screenshot")} desc={tr("委派任务时附上当前共享画面的一张截图", "Attach one screenshot of what is being shared when handing off a task")}><Switch label={tr("附上画面截图", "Attach a screenshot")} checked={st.sendKeyframes} onChange={(v) => save({ sendKeyframes: v })} /></Row>
          <Row title={tr("允许 Codex 操作电脑上的应用", "Let Codex operate apps on this Mac")} desc={tr("使用 Codex 自带的电脑操作工具；读屏幕、点击、输入不再问你，只有你要求发送、删除、付款、登录时才问", "Uses Codex's own computer-use tools; reading the screen, clicks and typing run without asking; only a send, delete, payment or log-in you asked for is asked")}><Switch label={tr("允许 Codex 操作电脑", "Let Codex operate the computer")} checked={st.allowComputerUse} onChange={(v) => save({ allowComputerUse: v })} /></Row>
        </Section>
      </>
    ),
    skydive: (
      <>
        <Section title={tr("开始和停止", "Start and stop")}>
          <Row title={tr("快捷键", "Shortcut")} desc={`${st.skydiveShortcut}${SHORTCUTS.find((x) => x.id === st.skydiveShortcut)?.note ? tr("：", ": ") + SHORTCUTS.find((x) => x.id === st.skydiveShortcut)!.note : ""}${tr("。开始或停止 SkyLive；胶囊上的停止键也可以", ". Starts or stops SkyLive; the stop button on the capsule works too")}`}>
            <select className="sselect" value={st.skydiveShortcut} onChange={(e) => save({ skydiveShortcut: e.target.value })}>
              {SHORTCUTS.map((x) => <option key={x.id} value={x.id}>{shortcutSymbols(x.id)}</option>)}
            </select>
          </Row>
        </Section>
        <Section title={tr("操作方式", "Act mode")}>
          <Row title={tr("操作方式", "Act mode")} desc={modeDesc(st.skydiveActMode ?? "background")}>
            <select className="sselect" value={st.skydiveActMode ?? "background"} onChange={(e) => save({ skydiveActMode: e.target.value as Settings["skydiveActMode"] })}>
              <option value="background">{tr("后台（默认）", "Background (default)")}</option>
              <option value="drive">{tr("前台", "Foreground")}</option>
              <option value="dryRun">{tr("演练", "Rehearse")}</option>
              <option value="guide">{tr("引导", "Guide")}</option>
            </select>
          </Row>
          <Row title={tr("走哪条路", "Route")} desc={routeDesc(st.skydiveRoute)}>
            <select className="sselect" value={st.skydiveRoute} onChange={(e) => save({ skydiveRoute: e.target.value as Settings["skydiveRoute"] })}>
              <option value="auto">{tr("自动（推荐）", "Auto (recommended)")}</option>
              <option value="live">{tr("总是 Live 看画面", "Always Live pointing")}</option>
              <option value="codex">{tr("总是交给 Codex", "Always Codex")}</option>
            </select>
          </Row>
          <Row title={tr("快速操作", "Fast actions")} desc={tr("需要“辅助功能”权限：应用直接点击和输入，不经过 Codex", "Needs the Accessibility permission: the app clicks and types directly, without Codex")}><Switch label={tr("快速操作", "Fast actions")} checked={st.skydiveDirectClick} onChange={(v) => save({ skydiveDirectClick: v })} /></Row>
          <Row title={tr("处理时把应用放到全屏", "Work in the app full screen")} desc={tr("收到请求时，把要处理的应用放到全屏，胶囊浮在上面：你看到的和 GPT-Live 看到的是同一个画面。关掉 SkyLive 时恢复原样", "When a request comes, the app it works in goes full screen with the capsule above it: you and GPT-Live see the same picture. Put back when SkyLive stops")}><Switch label={tr("处理时把应用放到全屏", "Work in the app full screen")} checked={st.skydiveFullScreen} onChange={(v) => save({ skydiveFullScreen: v })} /></Row>
          <Row title={tr("移动鼠标时暂停 Codex 的操作", "Pause Codex when you move the mouse")} desc={tr("实验性：分不清是你还是 Codex 的工具在移动指针，可能误停", "Experimental: it can't tell whether you or Codex's tools moved the pointer, so it may stop by mistake")}><Switch label={tr("移动鼠标时暂停", "Pause on mouse move")} checked={st.skydiveMouseTakeover} onChange={(v) => save({ skydiveMouseTakeover: v })} /></Row>
        </Section>
        <Section title={tr("边看边做与完成检查", "Look and act, and the done check")}>
          <Row title={tr("简单操作用", "Simple steps use")} desc={tr("简单的几步由它边看边做：每一轮看截图和界面元素，写出接下来的几个动作（Azure 上的部署名，要支持图片）", "It does simple steps by looking and acting: each turn it looks at the screenshot and the elements and writes the next few actions (an Azure deployment name; it must take images)")}>
            <input className="sinput" value={st.skydivePlannerModel} placeholder="gpt-6.1-terra" onChange={(e) => save({ skydivePlannerModel: e.target.value.trim() })} />
          </Row>
          <Row title={tr("难一点的请求用", "Harder requests use")} desc={tr("路由器判断要多想几步的：读应用里的数据再动手、跨两个应用、一次处理几个文件、改项目里的文件（Azure 上的部署名，要支持图片）", "What the router sees needs more thought: reading an app's data and acting on it, two apps, several files, editing a project file (an Azure deployment name; it must take images)")}>
            <input className="sinput" value={st.skydiveStrongModel} placeholder="gpt-6.3-astra" onChange={(e) => save({ skydiveStrongModel: e.target.value.trim() })} />
          </Row>
          <Row title={tr("谁来接一句话", "Who takes a request")} desc={st.skydiveRouter === "planner"
            ? tr("每一句都交给 terra 边看边做", "Every request goes to terra, looking and acting")
            : !s.env.hasDeciderKey
              ? tr("没有找到决策模型的密钥：只用规则判断，其余都交给 terra", "No decision model key: rules only, the rest goes to terra")
              : tr("先用规则，再由决策模型五选一：gpt-live 回答 / gpt-realtime 一次做完 / terra 简单几步 / astra 难的几步 / Codex；做不完就往下交", "Rules, then the decision model picks one of five: gpt-live answers / gpt-realtime in one go / terra simple steps / astra harder steps / Codex; what can't be finished goes one level up")}>
            <select className="sselect" value={st.skydiveRouter ?? "auto"} onChange={(e) => save({ skydiveRouter: e.target.value as Settings["skydiveRouter"] })}>
              <option value="auto">{tr("自动（推荐）", "Auto (recommended)")}</option>
              <option value="planner">{tr("总是交给 terra", "Always terra")}</option>
            </select>
          </Row>
          <Row title={tr("完成检查", "Done check")} desc={st.skydiveDoneCheck === "off"
            ? tr("关闭：terra / astra 说做完了就算做完了", "Off: when terra or astra says done, it counts as done")
            : st.skydiveDoneCheck === "decider" && !s.env.hasDeciderKey
              ? tr("没有找到决策模型的密钥（环境变量 TYPESAFE_API_KEY），现在只用正在做的模型检查", "No decision model key found (the TYPESAFE_API_KEY environment variable): only the model doing it checks for now")
              : tr("说“做完了”之前，对照执行过的步骤、结果和屏幕再看一遍；缺了什么就回去补", "Before \"done\" is believed, the steps that ran, their results and the screen are checked again; anything missing is done next")}>
            <select className="sselect" value={st.skydiveDoneCheck} onChange={(e) => save({ skydiveDoneCheck: e.target.value as Settings["skydiveDoneCheck"] })}>
              <option value="decider">{tr("先用决策模型，拿不准再由正在做的模型看截图（推荐）", "Decision model first, then the model doing it looks when unclear (recommended)")}</option>
              <option value="model">{tr("只用正在做的模型", "The model doing it only")}</option>
              <option value="off">{tr("关闭", "Off")}</option>
            </select>
          </Row>
          {st.skydiveDoneCheck === "decider" && (
            <>
              <Row title={tr("检查做完了吗，依次问", "Is it done: ask in turn")} desc={tr("先看文字，拿不准再看截图；第一步没回答时由决策模型或 Jev 顶上；都拿不准时由正在做的模型看截图决定", "First from the text, then from the screenshot when not sure; the decision model or Jev stands in when the first gives no answer; when no one is sure, the model doing the task looks at the screenshot")}>
                <select className="sselect" value={st.skydiveDoneCheckChain ?? "jev-luna"} onChange={(e) => save({ skydiveDoneCheckChain: e.target.value as Settings["skydiveDoneCheckChain"] })}>
                  <option value="jev-luna">{tr("Jev 看文字（约 0.5 秒）→ gpt-6-luna 看截图（默认）", "Jev (text, ~0.5 s) → gpt-6-luna (screenshot) (default)")}</option>
                  <option value="decision-luna">{tr("决策模型看文字（约 1.5 秒）→ gpt-6-luna 看截图", "Decision model (text, ~1.5 s) → gpt-6-luna (screenshot)")}</option>
                  <option value="decision-decision">{tr("决策模型看文字 → 决策模型看截图", "Decision model (text) → decision model (screenshot)")}</option>
                  <option value="decision-image">{tr("决策模型直接看截图（约 2 秒）", "Decision model with the screenshot at once (~2 s)")}</option>
                </select>
              </Row>
              <Row title={tr("现在在用", "In use now")} desc={(() => {
                const u = s.env.deciderInUse;
                const name = (p: string) => ({ "azure-decision": "Microsoft-Decision", "azure-openai": "Azure OpenAI Decisions", typesafe: "TypeSafe Jev" } as Record<string, string>)[p] ?? p;
                if (!u) return tr("没有可用的决策模型：路由交给 terra，“做完了吗”只由正在做的模型检查", "No decision model available: requests go to terra, and only the model doing a task checks it");
                return tr(`${name(u.provider)}（${u.model}）${u.images ? "，判断“做完了吗”时看截图" : "，只看文字"}${u.fallback ? "；它出错或超时时由 TypeSafe Jev 接替" : ""}${u.provider !== (st.skydiveDeciderProvider ?? "azure-decision") ? "（选的来源还没配好地址或密钥，先用它）" : ""}`,
                  `${name(u.provider)} (${u.model})${u.images ? ", sees the screenshot when checking a task is done" : ", text only"}${u.fallback ? "; TypeSafe Jev steps in when it fails or times out" : ""}${u.provider !== (st.skydiveDeciderProvider ?? "azure-decision") ? " (the chosen one has no address or key yet, so this one is used)" : ""}`);
              })()} />
              <Row title={tr("决策模型的来源", "Decision model from")} desc={tr("Microsoft-Decision 和 Azure OpenAI Decisions 判断“做完了吗”时还能看截图；地址和密钥只在本机", "Microsoft-Decision and Azure OpenAI Decisions also see the screenshot when checking whether a task is done; the address and key stay on this Mac")}>
                <select className="sselect" value={st.skydiveDeciderProvider ?? "azure-decision"} onChange={(e) => {
                  setDecCheck(null);
                  const provider = e.target.value as Settings["skydiveDeciderProvider"];
                  // Keep what was filled in for this provider: choosing Microsoft-Decision again wiped its address and key
                  // variable, and the done check quietly went to Jev (2026-12-31). Only another provider's values are reset.
                  const d = { typesafe: { model: "jev-latest", base: "https://api.typesafe.ai/v1" }, "azure-decision": { model: "Decision-1.1", base: "" }, "azure-openai": { model: "gpt-6-luna", base: "" } }[provider];
                  const base = st.skydiveDeciderBaseUrl ?? "";
                  const fits = provider === "typesafe" ? /typesafe/i.test(base) : provider === "azure-decision" ? /services\.ai\.azure\.com|\/providers\/microsoft/i.test(base) : /openai\.azure\.com|\/openai\/v1/i.test(base);
                  const keyFits = provider !== "typesafe" && !!st.skydiveDeciderKeyEnv && !/TYPESAFE/i.test(st.skydiveDeciderKeyEnv);
                  save({ skydiveDeciderProvider: provider, skydiveDeciderModel: fits && st.skydiveDeciderModel ? st.skydiveDeciderModel : d.model, skydiveDeciderBaseUrl: fits ? base : d.base, skydiveDeciderKeyEnv: keyFits || (provider === "typesafe" && /TYPESAFE/i.test(st.skydiveDeciderKeyEnv ?? "")) ? st.skydiveDeciderKeyEnv : "" });
                }}>
                  <option value="azure-decision">{tr("Azure：Microsoft-Decision（Foundry）", "Azure: Microsoft-Decision (Foundry)")}</option>
                  <option value="azure-openai">{tr("Azure OpenAI：Decisions（gpt-6-luna）", "Azure OpenAI: Decisions (gpt-6-luna)")}</option>
                  <option value="typesafe">{tr("TypeSafe：Jev", "TypeSafe: Jev")}</option>
                </select>
              </Row>
              <Row title={tr("模型 / 部署名", "Model / deployment")} desc={(st.skydiveDeciderProvider ?? "azure-decision") === "typesafe" ? tr("TypeSafe 的模型名，默认 jev-latest", "TypeSafe's model name, default jev-latest") : tr("你在 Azure 上的部署名，例如 Decision-1.1、gpt-6-luna", "Your deployment's name on Azure, e.g. Decision-1.1, gpt-6-luna")}>
                <input className="sinput" value={st.skydiveDeciderModel} placeholder={(st.skydiveDeciderProvider ?? "azure-decision") === "typesafe" ? "jev-latest" : "Decision-1.1"} onChange={(e) => { setDecCheck(null); save({ skydiveDeciderModel: e.target.value.trim() }); }} />
              </Row>
              <Row title={tr("接口地址", "API base")} desc={{ typesafe: tr("默认 https://api.typesafe.ai/v1", "Default https://api.typesafe.ai/v1"), "azure-decision": tr("Foundry 资源地址加 /providers/microsoft/v1，例如 https://你的资源.services.ai.azure.com/providers/microsoft/v1", "The Foundry resource plus /providers/microsoft/v1, e.g. https://your-resource.services.ai.azure.com/providers/microsoft/v1"), "azure-openai": tr("Azure OpenAI 资源的 /openai/v1，例如 https://你的资源.openai.azure.com/openai/v1", "The Azure OpenAI resource's /openai/v1, e.g. https://your-resource.openai.azure.com/openai/v1") }[st.skydiveDeciderProvider ?? "azure-decision"]}>
                <input className="sinput" value={st.skydiveDeciderBaseUrl} placeholder={(st.skydiveDeciderProvider ?? "azure-decision") === "typesafe" ? "https://api.typesafe.ai/v1" : "https://…"} onChange={(e) => { setDecCheck(null); save({ skydiveDeciderBaseUrl: e.target.value.trim() }); }} />
              </Row>
              <Row title={tr("密钥所在的环境变量", "Key's environment variable")} desc={s.env.hasDeciderKey
                ? tr(`已从环境变量 ${s.env.deciderKeyEnv} 读到（应用不保存、不显示密钥）`, `Read from the ${s.env.deciderKeyEnv} environment variable (the app never stores or shows it)`)
                : tr(`没有找到。在 ~/.zshrc 里 export ${s.env.deciderKeyEnv}=…，然后重启应用；留空用默认变量名`, `Not found. export ${s.env.deciderKeyEnv}=… in ~/.zshrc, then restart the app; empty = the default name`)}>
                <input className="sinput" value={st.skydiveDeciderKeyEnv ?? ""} placeholder={s.env.deciderKeyEnv} onChange={(e) => { setDecCheck(null); save({ skydiveDeciderKeyEnv: e.target.value.trim() }); }} />
              </Row>
              <Row title={tr("测试连接", "Test connection")} desc={decCheck ?? tr("用一段编造的内容问一次，看模型、地址和密钥是否可用", "Asks once with made-up content to see whether the model, the address and the key work")}>
                <button className="btn" disabled={!s.env.hasDeciderKey} onClick={async () => { setDecCheck(tr("正在询问…", "Asking…")); const r = await api.checkDecider(); setDecCheck(r.ok ? tr(`可用（${r.ms} ms，p=${r.p?.toFixed(2)}）`, `Works (${r.ms} ms, p=${r.p?.toFixed(2)})`) : tr(`不可用：${r.error}`, `Not available: ${r.error}`)); }}>{tr("测试", "Test")}</button>
              </Row>
            </>
          )}
        </Section>
        <Section title={tr("静默操作", "Silent acting")}>
          {(() => {
            const cur = st.skydiveRealtimeModel;
            const known = REALTIME_MODEL_CANDIDATES.some((c) => c.id === cur);
            const sel = !cur ? "" : known && !rtCustom ? cur : "__custom__";
            return (
              <>
                <Row title={tr("静默操作模型", "Silent acting model")} desc={tr("读当前应用的辅助功能名单，直接给出要按的元素和要输入的文字（Azure 上的 gpt-realtime 部署）", "Reads the accessibility list of the app in use and gives the elements to press and the text to type (a gpt-realtime deployment on Azure)")}>
                  <select className="sselect" value={sel} onChange={(e) => { setRtCheck(null); const v = e.target.value; if (v === "__custom__") setRtCustom(true); else { setRtCustom(false); save({ skydiveRealtimeModel: v }); } }}>
                    {REALTIME_MODEL_CANDIDATES.map((c) => <option key={c.id} value={c.id}>{c.id}</option>)}
                    <option value="__custom__">{tr("自定义部署名…", "Custom deployment name…")}</option>
                    <option value="">{tr("关闭", "Off")}</option>
                  </select>
                </Row>
                {sel === "__custom__" && (
                  <Row title={tr("部署名", "Deployment name")} desc={tr("你在 Azure 上给 gpt-realtime 起的部署名", "The name you gave your gpt-realtime deployment on Azure")}>
                    <input className="sinput" value={cur} placeholder={tr("例如 my-realtime", "e.g. my-realtime")} onChange={(e) => { setRtCheck(null); save({ skydiveRealtimeModel: e.target.value.trim() }); }} />
                  </Row>
                )}
                {cur && (
                  <Row title={tr("测试连接", "Test connection")} desc={rtCheck ?? tr("建立一次会话，看部署是否可用", "Opens one session to see whether the deployment works")}>
                    <button className="btn" onClick={async () => { setRtCheck(tr("正在连接…", "Connecting…")); const r = await api.checkRealtime(cur); setRtCheck(r.ok ? tr(`可用（${r.ms} ms 建立会话）`, `Works (session set up in ${r.ms} ms)`) : tr(`不可用：${r.error}`, `Not available: ${r.error}`)); }}>{tr("测试", "Test")}</button>
                  </Row>
                )}
              </>
            );
          })()}
        </Section>
        <Section title={tr("Codex 执行", "Codex execution")}>
          <Row title={tr("执行模型", "Execution model")} desc={st.skydiveModel && s.codex.models.length > 0 && !skyModel ? tr(`当前 Codex 没有 ${st.skydiveModel}，会改用后台推理模型（${model?.displayName ?? "Codex 默认"}）`, `This Codex has no ${st.skydiveModel}; the background reasoning model (${model?.displayName ?? "Codex default"}) is used instead`) : tr("复杂的操作交给预热好的 Codex 线程", "Complex actions go to a warmed-up Codex thread")}>
            <select className="sselect" value={skyModel?.model ?? model?.model ?? ""} onChange={(e) => save({ skydiveModel: e.target.value })}>
              {s.codex.models.map((m) => <option key={m.id} value={m.model}>{m.displayName}</option>)}
            </select>
          </Row>
          <Row title={tr("执行推理强度", "Execution effort")} desc={tr("默认 low：每步更快", "Default low: faster steps")}>
            <select className="sselect" value={st.skydiveEffort} onChange={(e) => save({ skydiveEffort: e.target.value })}>
              {((skyModel ?? model)?.efforts?.length ? (skyModel ?? model)!.efforts : ["low"]).map((e) => <option key={e} value={e}>{e}{e === "low" ? tr("（默认）", " (default)") : ""}</option>)}
            </select>
          </Row>
        </Section>
      </>
    ),
    safety: (
      <>
        <Section title={tr("由应用把关", "Guarded by the app")}>
          <Row title={tr("撤不回的操作先确认", "Confirm actions that can't be undone")} desc={tr("发送、删除、付款、提交、登录，以及不是你要求的退出应用，执行前在胶囊上等你点“执行”或说“确认”；30 秒不确认就取消，从不自动执行。关窗口不再问（应用自己会提醒保存）", "Send, delete, pay, submit, log in, and quitting an app you did not ask to quit wait on the capsule for you to click \"Run\" or say \"confirm\"; with no confirmation in 30 s they are cancelled, never run automatically. Closing a window no longer asks (the app itself offers to save)")} />
          <Row title={tr("密码", "Passwords")} desc={tr("从不替你输入密码；密码框不读取内容，也不往里输入", "Never types a password for you; password fields are never read or typed into")} />
          <Row title={tr("急停", "Emergency stop")} desc={tr("一秒内连按两次 Esc：停下正在做的步骤、待确认的操作、Live 的语音和后台任务；SkyLive 保持开启", "Press Esc twice within a second: stops the running step, any pending confirmation, Live's speech and background tasks; SkyLive stays on")} />
        </Section>
        <Section title={tr("应用备注", "App notes")}>
          <Row wide title={tr("每个应用的备注", "Notes per app")} desc={tr("每行一条，写成“应用名：备注”；只在操作这个应用时发给模型，不能取消确认。每个应用最多 5 条。", "One per line, as \"App: note\"; sent to the model only while operating that app, and can't turn off confirmations. Up to 5 per app.")}>
            <textarea className="stextarea" rows={4} defaultValue={formatNotes(st.skydiveAppNotes ?? {})} placeholder={tr("微信：回复要简短\nCalculator：用科学模式", "Mail: keep replies short\nCalculator: use scientific mode")} onBlur={(e) => save({ skydiveAppNotes: parseNotes(e.target.value) })} />
          </Row>
        </Section>
      </>
    ),
    privacy: (
      <>
        <Section title={tr("留在本机的内容", "Kept on this Mac")}>
          <Row title={tr("保存对话记录", "Keep conversations")} desc={tr("每次通话结束后，把对话（你说的、GPT-Live 说的、交给后台的任务和结果）存在本机的应用数据目录里，侧边栏“对话”里可以查看和删除；只在本机，不上传", "When a call ends, keep its conversation (what you said, what GPT-Live said, the tasks handed off and their results) in the app's data folder on this Mac; see and delete them under Conversations in the sidebar. Only on this Mac, never uploaded")}><Switch label={tr("保存对话记录", "Keep conversations")} checked={st.saveConversations !== false} onChange={(v) => save({ saveConversations: v })} /></Row>
          <Row title={tr("记录每个请求", "Keep a line per request")} desc={tr("每个请求记一行：你说的话、当时最前面的应用、由谁来做、每一步用了多久、结果，以及你点过“不对”的请求；存在本机应用数据目录的 requests.jsonl，用来把日常操作整理成测试题。只在本机，不上传", "One line per request: what you said, the app in front, who took it, how long each step took, the result, and the requests you marked “Not right”; kept in requests.jsonl in the app's data folder to turn everyday use into test cases. Only on this Mac, never uploaded")}><Switch label={tr("记录每个请求", "Keep a line per request")} checked={st.saveRequests !== false} onChange={(v) => save({ saveRequests: v })} /></Row>
        </Section>
        <Section title={tr("发给 Azure 的内容", "Sent to Azure")}>
          <Row title="GPT-Live" desc={tr("通话时的麦克风声音；共享时的画面（整个桌面、一个窗口或摄像头），共享期间一直在发", "Your microphone during a call; while sharing, the picture (whole desktop, one window or the camera), sent the whole time")} />
          <Row title={tr("gpt-realtime（静默操作）", "gpt-realtime (silent acting)")} desc={tr("你的请求文字、当前应用的按钮和输入框名字（不含密码框内容）、该应用的备注", "The text of your request, the names of the buttons and fields of the app in use (never password field contents), that app's notes")} />
          <Row title={tr("terra / astra（SkyLive）", "terra / astra (SkyLive)")} desc={tr("你的请求文字、正在操作的应用窗口的截图、它的界面元素和屏幕文字（不含密码框内容）、该应用的备注；开了完成检查时，这些和执行过的步骤会再发一次", "The text of your request, a screenshot of the window being operated, its elements and on-screen text (never password field contents), that app's notes; with the done check on, these and the steps that ran are sent once more")} />
          <Row title="Codex" desc={tr("交给后台的请求、开了截图时的一张画面截图，以及 Codex 自己读取的文件和界面", "Requests handed to the background, one screenshot when that is on, and the files and screens Codex reads itself")} />
        </Section>
        <Section title={tr("发给 TypeSafe 的内容", "Sent to TypeSafe")}>
          <Row title={tr("决策模型（完成检查）", "Decision model (done check)")} desc={s.env.hasDeciderKey && (st.skydiveDoneCheck === "decider" || st.skydiveRouter !== "planner")
            ? tr("每句话选谁来接时：请求文字和前台应用名；完成检查时：请求文字、执行过的步骤和结果、应用名和窗口名、屏幕上的文字（都不发截图）", "When a request is routed: its text and the front app's name; at each done check: the request text, the steps that ran and their results, the app and window names, the on-screen text (never a screenshot)")
            : tr("现在不发：没有密钥，或者完成检查没有选决策模型", "Nothing for now: no key, or the done check is not set to the decision model")} />
        </Section>
        <Section title={tr("留在本机", "Stays on your Mac")}>
          <Row title={tr("涂黑密码管理器", "Black out password managers")} desc={tr("共享整个桌面时，把 1Password、Bitwarden、KeePassXC、钥匙串访问、“密码”等窗口和系统的密码对话框涂黑，不发给 Live 和 Codex", "When sharing the whole desktop, windows of 1Password, Bitwarden, KeePassXC, Keychain Access, Passwords and the system's password dialogs are blacked out and never sent to Live or Codex")}>
            <Switch label={tr("涂黑密码管理器", "Black out password managers")} checked={st.maskPasswordApps ?? true} onChange={(v) => save({ maskPasswordApps: v })} />
          </Row>
          <Row title={tr("日志", "Log")} desc={tr("本机的排查日志会记下请求文字（路由、执行的每个动作），不含密钥；对话记录另外存放，上面可以关掉", "The log on this Mac has the text of requests (routing, each action run), no keys; conversations are kept separately and can be turned off above")} />
        </Section>
      </>
    ),
  };

  const cur = ALL.find((p) => p.id === page)!;
  return (
    <div className="settings">
      <nav className="settings-nav">
        <button className="nav-item back" onClick={onClose}><Icon name="back" />{tr("返回应用", "Back to app")}</button>
        <label className="settings-search">
          <Icon name="search" size={16} />
          <input value={q} placeholder={tr("搜索", "Search")} onChange={(e) => setQ(e.target.value)} />
        </label>
        {PAGES.map((g) => (
          <div key={g.group} className="settings-group">
            <div className="settings-group-title">{g.group}</div>
            {g.items.map((p) => (
              <button key={p.id} className={`nav-item${!q && page === p.id ? " active" : ""}`} onClick={() => { setQ(""); setPage(p.id); }}>
                <Icon name={p.icon} />{p.label}
              </button>
            ))}
          </div>
        ))}
      </nav>
      <main className="settings-main">
        <Query.Provider value={q}>
          <div className="settings-content">
            {q ? (
              <>
                <h1>{tr(`搜索“${q}”`, `Search "${q}"`)}</h1>
                {ALL.map((p) => (
                  <div key={p.id} className="settings-page">
                    <div className="settings-page-name">{p.label}</div>
                    {pages[p.id]}
                  </div>
                ))}
                <p className="srow-desc settings-none">{tr("没有匹配的设置。", "No matching settings.")}</p>
              </>
            ) : (
              <>
                <h1>{cur.label}</h1>
                <p className="settings-sub">{cur.subtitle}</p>
                {pages[page]}
              </>
            )}
          </div>
        </Query.Provider>
      </main>
    </div>
  );
}
