// Settings as a full window page, laid out like the ChatGPT desktop app's: a left column with "返回应用",
// search and the pages; on the right a title, a subtitle and rows (name + description on the left, the control
// on the right). Searching shows the matching rows of every page.
import { createContext, useContext, useEffect, useState } from "react";
import { formatNotes, parseNotes } from "../shared/notes";
import { shortcutSymbols } from "../shared/shortcut";
import { REALTIME_MODEL_CANDIDATES, VOICE_CANDIDATES, type AppState, type ModelOption, type Settings } from "../shared/types";
import { Icon } from "./components/Icon";
import { previewVoice } from "./live/voicePreview";

const api = window.azureLive;

type PageId = "general" | "voice" | "codex" | "skydive" | "safety" | "privacy";
const PAGES: { group: string; items: { id: PageId; label: string; icon: string; subtitle: string }[] }[] = [
  {
    group: "应用",
    items: [
      { id: "general", label: "通用", icon: "sliders", subtitle: "连接、诊断和 Codex 程序" },
      { id: "voice", label: "语音", icon: "waveform", subtitle: "实时对话用的 Azure GPT-Live 部署和音色" },
      { id: "codex", label: "后台", icon: "edit", subtitle: "交给 Codex 或 Claude 的任务：交给谁、用哪个模型、能做什么" },
    ],
  },
  {
    group: "Skydive",
    items: [
      { id: "skydive", label: "Skydive", icon: "cursor", subtitle: "用语音直接操作电脑：快捷键、操作方式和模型" },
      { id: "safety", label: "安全与备注", icon: "hand", subtitle: "撤不回的操作、急停和每个应用的备注" },
    ],
  },
  {
    group: "数据与隐私",
    items: [{ id: "privacy", label: "数据与隐私", icon: "monitor", subtitle: "哪些内容会发给 Azure，哪些留在本机" }],
  },
];
const ALL = PAGES.flatMap((g) => g.items);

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

const MODE_DESC: Record<Settings["skydiveActMode"], string> = {
  background: "在你说的应用里操作，不把它切到前台，不动你的鼠标。Live 看画面点坐标在这个模式下不可用。",
  drive: "把应用切到前台，可以用真实的鼠标和键盘；你一动鼠标或键盘，正在执行的步骤就停下。",
  dryRun: "只显示会做哪些步骤，什么都不执行，也不交给 Codex。",
  guide: "只在屏幕上标出要点的位置并讲解，从不替你点击或输入。",
};
const ROUTE_DESC: Record<Settings["skydiveRoute"], string> = {
  auto: "有辅助功能名单时静默操作，没有时 Live 看画面指点，复杂的交给 Codex。",
  live: "总是由 Live 看画面说出坐标，由应用点击。",
  codex: "总是交给 Codex 用它自己的电脑操作工具完成，每步约 5 秒以上。",
};
const SHORTCUTS: { id: string; note: string }[] = [
  { id: "Control+Space", note: "与 Codex 相同；也是 macOS 切换输入法的快捷键" },
  { id: "Control+Option+Command+Space", note: "不和系统默认快捷键冲突；左右修饰键都会触发" },
  { id: "Command+Option+Space", note: "会占用访达搜索窗口的快捷键" },
  { id: "Control+Option+Space", note: "" },
  { id: "Command+Shift+Space", note: "" },
];

export function SettingsPage({ s, save, model, skyModel, inCall, onClose, onToast }: Props) {
  const [page, setPage] = useState<PageId>("general");
  const [q, setQ] = useState("");
  const [previewing, setPreviewing] = useState(false);
  const [rtCheck, setRtCheck] = useState<string | null>(null);
  const [rtCustom, setRtCustom] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const st = s.settings;
  const pages: Record<PageId, React.ReactNode> = {
    general: (
      <>
        <Section title="连接">
          <Row title="Azure 端点" desc="来自 ~/.codex/config.toml 的 model_provider"><span className="sval">{s.env.azureHost ?? "未配置"}</span></Row>
          <Row title="密钥" desc="从登录 shell 的环境变量读取，不保存在应用里"><span className="sval">{s.env.hasAzureKey ? `已从 ${s.env.azureKeyEnv} 读取` : `缺少 ${s.env.azureKeyEnv}`}</span></Row>
        </Section>
        <Section title="Codex 程序">
          <Row title="codex 路径" desc="留空时自动查找">
            <input className="sinput" value={st.codexPath} placeholder={s.env.codexPath ?? ""} onChange={(e) => save({ codexPath: e.target.value })} />
          </Row>
          <Row title="版本" desc="当前使用的 codex app-server"><span className="sval">{s.env.codexVersion ?? "—"}</span></Row>
          <Row title="重启 Codex" desc="后台卡住或改了 Codex 配置之后使用">
            <button className="btn" onClick={() => void api.restartCodex()}>重启</button>
          </Row>
        </Section>
        <Section title="诊断">
          <Row title="日志" desc="~/Library/Logs/Azure Live for Codex/main.log；不含密钥，也不记录输入的文字" />
        </Section>
      </>
    ),
    voice: (
      <>
        <Section title="部署">
          <Row title="Live 部署" desc="看、听、说用的 Azure 部署；通话中不能更换">
            <input className="sinput" value={st.liveModel} disabled={inCall} onChange={(e) => save({ liveModel: e.target.value })} />
          </Row>
          <Row title="纯语音备用部署" desc="视频会话建立不了时，可以改用这个部署只说话">
            <input className="sinput" value={st.fallbackLiveModel} disabled={inCall} onChange={(e) => save({ fallbackLiveModel: e.target.value })} />
          </Row>
        </Section>
        <Section title="音色">
          <Row title="音色" desc={`共 ${VOICE_CANDIDATES.length} 个，都在你的 Azure 部署上验证过能出声；说中文各有口音，试听后选择。通话中不能更换。`}>
            <div className="row nowrap">
              <select className="sselect" value={st.voice} disabled={inCall} onChange={(e) => save({ voice: e.target.value })}>
                {VOICE_CANDIDATES.map((v) => <option key={v.id} value={v.id}>{v.label}{v.note ? ` — ${v.note}` : ""}</option>)}
              </select>
              <button className="btn" disabled={inCall || previewing} title="用这个音色说一句中文" onClick={async () => {
                setPreviewing(true);
                const r = await previewVoice(api, st.voice);
                setPreviewing(false);
                if (!r.ok) onToast(`试听失败：${r.error}`);
              }}>{previewing ? "播放中…" : "试听"}</button>
            </div>
          </Row>
        </Section>
      </>
    ),
    codex: (
      <>
        <Section title="交给谁">
          <Row title="后台" desc={st.backend === "claude" ? "都交给 Claude（Claude Code）" : st.backend === "codex" ? "都交给 Codex" : "自动：做 PPT、Excel、Word、报告这类文档交给 Claude，代码和项目交给 Codex；说“让 Claude / 用 Codex”时按你说的"}>
            <select className="sselect" value={st.backend ?? "auto"} onChange={(e) => save({ backend: e.target.value as Settings["backend"] })}>
              <option value="auto">自动（推荐）</option>
              <option value="codex">总是 Codex</option>
              <option value="claude">总是 Claude</option>
            </select>
          </Row>
        </Section>
        <Section title="模型">
          <Row title="推理模型" desc="后台任务用的模型，和实时对话的模型分开选">
            <select className="sselect" value={st.codexModel} onChange={(e) => save({ codexModel: e.target.value, effort: "auto" })}>
              <option value="">Codex 默认{s.codex.models.find((m) => m.isDefault) ? `（${s.codex.models.find((m) => m.isDefault)!.displayName}）` : ""}</option>
              {s.codex.models.map((m) => <option key={m.id} value={m.model}>{m.displayName}</option>)}
            </select>
          </Row>
          <Row title="推理强度" desc="Auto 按任务选择这个模型支持的强度">
            <select className="sselect" value={st.effort} onChange={(e) => save({ effort: e.target.value })}>
              <option value="auto">Auto</option>
              {(model?.efforts ?? []).map((e) => <option key={e} value={e}>{e}</option>)}
            </select>
          </Row>
        </Section>
        <Section title="权限">
          <Row title="文件权限" desc={st.sandbox === "readOnly" ? "只读检查，不改文件" : "可以修改工作目录里的文件"}>
            <select className="sselect" value={st.sandbox} onChange={(e) => save({ sandbox: e.target.value as Settings["sandbox"] })}>
              <option value="readOnly">只读</option>
              <option value="workspaceWrite">可修改工作目录</option>
            </select>
          </Row>
          <Row title="附上画面截图" desc="委派任务时附上当前共享画面的一张截图"><Switch label="附上画面截图" checked={st.sendKeyframes} onChange={(v) => save({ sendKeyframes: v })} /></Row>
          <Row title="允许 Codex 操作电脑上的应用" desc="使用 Codex 自带的电脑操作工具；每类操作都需要你确认"><Switch label="允许 Codex 操作电脑" checked={st.allowComputerUse} onChange={(v) => save({ allowComputerUse: v })} /></Row>
        </Section>
      </>
    ),
    skydive: (
      <>
        <Section title="开始和停止">
          <Row title="快捷键" desc={`${st.skydiveShortcut}${SHORTCUTS.find((x) => x.id === st.skydiveShortcut)?.note ? "：" + SHORTCUTS.find((x) => x.id === st.skydiveShortcut)!.note : ""}。开始或停止 Skydive；胶囊上的停止键也可以`}>
            <select className="sselect" value={st.skydiveShortcut} onChange={(e) => save({ skydiveShortcut: e.target.value })}>
              {SHORTCUTS.map((x) => <option key={x.id} value={x.id}>{shortcutSymbols(x.id)}</option>)}
            </select>
          </Row>
        </Section>
        <Section title="操作方式">
          <Row title="操作方式" desc={MODE_DESC[st.skydiveActMode ?? "background"]}>
            <select className="sselect" value={st.skydiveActMode ?? "background"} onChange={(e) => save({ skydiveActMode: e.target.value as Settings["skydiveActMode"] })}>
              <option value="background">后台（默认）</option>
              <option value="drive">前台</option>
              <option value="dryRun">演练</option>
              <option value="guide">引导</option>
            </select>
          </Row>
          <Row title="走哪条路" desc={ROUTE_DESC[st.skydiveRoute]}>
            <select className="sselect" value={st.skydiveRoute} onChange={(e) => save({ skydiveRoute: e.target.value as Settings["skydiveRoute"] })}>
              <option value="auto">自动（推荐）</option>
              <option value="live">总是 Live 看画面</option>
              <option value="codex">总是交给 Codex</option>
            </select>
          </Row>
          <Row title="快速操作" desc="需要“辅助功能”权限：应用直接点击和输入，不经过 Codex"><Switch label="快速操作" checked={st.skydiveDirectClick} onChange={(v) => save({ skydiveDirectClick: v })} /></Row>
          <Row title="移动鼠标时暂停 Codex 的操作" desc="实验性：分不清是你还是 Codex 的工具在移动指针，可能误停"><Switch label="移动鼠标时暂停" checked={st.skydiveMouseTakeover} onChange={(v) => save({ skydiveMouseTakeover: v })} /></Row>
        </Section>
        <Section title="静默操作">
          {(() => {
            const cur = st.skydiveRealtimeModel;
            const known = REALTIME_MODEL_CANDIDATES.some((c) => c.id === cur);
            const sel = !cur ? "" : known && !rtCustom ? cur : "__custom__";
            return (
              <>
                <Row title="静默操作模型" desc="读当前应用的辅助功能名单，直接给出要按的元素和要输入的文字（Azure 上的 gpt-realtime 部署）">
                  <select className="sselect" value={sel} onChange={(e) => { setRtCheck(null); const v = e.target.value; if (v === "__custom__") setRtCustom(true); else { setRtCustom(false); save({ skydiveRealtimeModel: v }); } }}>
                    {REALTIME_MODEL_CANDIDATES.map((c) => <option key={c.id} value={c.id}>{c.id}</option>)}
                    <option value="__custom__">自定义部署名…</option>
                    <option value="">关闭</option>
                  </select>
                </Row>
                {sel === "__custom__" && (
                  <Row title="部署名" desc="你在 Azure 上给 gpt-realtime 起的部署名">
                    <input className="sinput" value={cur} placeholder="例如 my-realtime" onChange={(e) => { setRtCheck(null); save({ skydiveRealtimeModel: e.target.value.trim() }); }} />
                  </Row>
                )}
                {cur && (
                  <Row title="测试连接" desc={rtCheck ?? "建立一次会话，看部署是否可用"}>
                    <button className="btn" onClick={async () => { setRtCheck("正在连接…"); const r = await api.checkRealtime(cur); setRtCheck(r.ok ? `可用（${r.ms} ms 建立会话）` : `不可用：${r.error}`); }}>测试</button>
                  </Row>
                )}
              </>
            );
          })()}
        </Section>
        <Section title="Codex 执行">
          <Row title="执行模型" desc={st.skydiveModel && s.codex.models.length > 0 && !skyModel ? `当前 Codex 没有 ${st.skydiveModel}，会改用后台推理模型（${model?.displayName ?? "Codex 默认"}）` : "复杂的操作交给预热好的 Codex 线程"}>
            <select className="sselect" value={skyModel?.model ?? model?.model ?? ""} onChange={(e) => save({ skydiveModel: e.target.value })}>
              {s.codex.models.map((m) => <option key={m.id} value={m.model}>{m.displayName}</option>)}
            </select>
          </Row>
          <Row title="执行推理强度" desc="默认 low：每步更快">
            <select className="sselect" value={st.skydiveEffort} onChange={(e) => save({ skydiveEffort: e.target.value })}>
              {((skyModel ?? model)?.efforts?.length ? (skyModel ?? model)!.efforts : ["low"]).map((e) => <option key={e} value={e}>{e}{e === "low" ? "（默认）" : ""}</option>)}
            </select>
          </Row>
        </Section>
      </>
    ),
    safety: (
      <>
        <Section title="由应用把关">
          <Row title="撤不回的操作先确认" desc="发送、删除、付款、提交、退出、关闭等，执行前在胶囊上等你点“执行”或说“确认”；30 秒不确认就取消，从不自动执行" />
          <Row title="密码" desc="从不替你输入密码；密码框不读取内容，也不往里输入" />
          <Row title="急停" desc="一秒内连按两次 Esc：停下正在做的步骤、待确认的操作、Live 的语音和后台任务；Skydive 保持开启" />
        </Section>
        <Section title="应用备注">
          <Row wide title="每个应用的备注" desc="每行一条，写成“应用名：备注”；只在操作这个应用时发给模型，不能取消确认。每个应用最多 5 条。">
            <textarea className="stextarea" rows={4} defaultValue={formatNotes(st.skydiveAppNotes ?? {})} placeholder={"微信：回复要简短\nCalculator：用科学模式"} onBlur={(e) => save({ skydiveAppNotes: parseNotes(e.target.value) })} />
          </Row>
        </Section>
      </>
    ),
    privacy: (
      <>
        <Section title="发给 Azure 的内容">
          <Row title="GPT-Live" desc="通话时的麦克风声音；共享时的画面（整个桌面、一个窗口或摄像头），共享期间一直在发" />
          <Row title="gpt-realtime（静默操作）" desc="你的请求文字、当前应用的按钮和输入框名字（不含密码框内容）、该应用的备注" />
          <Row title="Codex" desc="交给后台的请求、开了截图时的一张画面截图，以及 Codex 自己读取的文件和界面" />
        </Section>
        <Section title="留在本机">
          <Row title="涂黑密码管理器" desc="共享整个桌面时，把 1Password、Bitwarden、KeePassXC、钥匙串访问、“密码”等窗口和系统的密码对话框涂黑，不发给 Live 和 Codex">
            <Switch label="涂黑密码管理器" checked={st.maskPasswordApps ?? true} onChange={(v) => save({ maskPasswordApps: v })} />
          </Row>
          <Row title="日志" desc="不记录输入的文字，只记长度；不含密钥" />
        </Section>
      </>
    ),
  };

  const cur = ALL.find((p) => p.id === page)!;
  return (
    <div className="settings">
      <nav className="settings-nav">
        <button className="nav-item back" onClick={onClose}><Icon name="back" />返回应用</button>
        <label className="settings-search">
          <Icon name="search" size={16} />
          <input value={q} placeholder="搜索" onChange={(e) => setQ(e.target.value)} />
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
                <h1>搜索“{q}”</h1>
                {ALL.map((p) => (
                  <div key={p.id} className="settings-page">
                    <div className="settings-page-name">{p.label}</div>
                    {pages[p.id]}
                  </div>
                ))}
                <p className="srow-desc settings-none">没有匹配的设置。</p>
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
