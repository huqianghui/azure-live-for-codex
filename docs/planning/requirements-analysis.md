# 需求分析：Azure Live for Codex

**状态：** v0.2，已归档。§9 的问题已由负责人在 2026-12-22 决定（原生 macOS 应用，技术栈与 ChatGPT 桌面版相同即 Electron；公开仓库，流程同 AI-interview；以 Live Agent 为核心），结论见根目录 `SPEC.md`。
**日期：** 2026-12-22
**输入：** 你和 ChatGPT 的讨论（原文存档：[`chatgpt-discussion.txt`](chatgpt-discussion.txt)）+ 本机核实 + 公开资料调研
**参照流程：** AI-interview-vibe-coding

> v0.1 是在没读到你讨论内容时写的，把重心放在了“自己做鼠标键盘执行器”。读完讨论后重写：
> 核心是 **GPT-Live-1.2 负责实时听、说、看，Codex 负责想和做**，Skydive 式的直接操控电脑降为后续可选能力。

---

## 1. 一句话目标

做一个本机桌面应用 **Azure Live for Codex**：你开口说话、共享屏幕或摄像头，由你自己 Azure 上的
`gpt-live-1.2` 实时和你对话；需要读代码、跑命令、改文件、深度推理时，它把任务交给本机 Codex
（通过 `codex app-server`，底层用你 Azure 上的 `gpt-6.3-astra`，推理强度可调），你还能在任务执行中随时插话改方向。

```
          你（语音 / 摄像头 / 共享桌面或窗口）
                     │ WebRTC 音视频
                     ▼
         Azure gpt-live-1.2  ──────────── 实时听、说、看
                     │ client delegation 事件
                     ▼
      Azure Live for Codex（本机应用，负责协调）
       ├ 维护对话转写和上下文、截取高清关键帧
       ├ 把委托翻译成 Codex 任务，把结果压缩后回传
                     │ JSON-RPC（stdio）
                     ▼
        codex app-server（官方，已安装）
                     │ Responses API
                     ▼
         Azure gpt-6.3-astra（推理模型，可切换）
```

## 2. 讨论结论 × 本机核实

ChatGPT 的结论我逐条核对了一遍。“已核实”指我今天在你机器上或官方文档里亲眼看到。

| # | 讨论里的说法 | 核实结果 | 依据 |
|---|---|---|---|
| 1 | Codex CLI 0.179.0，已装 `codex app-server` | ✅ 已核实 | `codex --version`、`codex app-server --help` |
| 2 | `~/.codex/config.toml`：model `gpt-6.3-astra`，provider `azure`（Sweden Central），`wire_api = "responses"`，effort `ultra` | ✅ 已核实 | 读配置文件（没读密钥） |
| 3 | `AZURE_OPENAI_API_KEY` 环境变量已存在 | ✅ 已核实（只检查有没有，没打印值） | shell |
| 4 | App Server 有 `thread/start`、`thread/resume`、`thread/read`、`turn/start`、`turn/steer`、`turn/interrupt`、`model/list`、`item/agentMessage/delta`、`turn/completed` | ✅ 已核实，在**稳定**协议里 | `codex app-server generate-json-schema` |
| 5 | `thread/settings/update` 可以调模型和推理强度 | ⚠️ 存在，但属于**实验性**接口（加 `--experimental` 才生成）。替代方案：`turn/start` 本身就有 `model` 和 `effort` 参数，每轮都能指定 | 同上 |
| 6 | Codex 自带 `thread/realtime/start`、`appendAudio/Text/Speech`、`clientManagedHandoffs`、`backendReasoningStatus` | ⚠️ 存在，均为**实验性** | 同上，`--experimental` |
| 7 | 源码默认实时模型是 `gpt-live-1.1-codex` | ❓ 未核实（协议定义里没有，可能在源码里） | — |
| 8 | Codex Desktop 的语音按钮不能改连你的 Azure GPT-Live | ❓ 未核实（ChatGPT 说依据是源码，我没读源码） | — |
| 9 | GPT-Live client delegation：`session.delegation.created`（只有 id，**不含任务内容**）→ 用 `session.commentary.append`（让模型说出来）或 `session.thinking.append`（安静地补充上下文）回传 | ✅ 已核实，另有两条讨论里没提的限制：**每次回传最多 500 tokens**；委托方式在建会话时定死，换方式要新建会话 | MS Learn：Delegate work in GPT-Live |
| 10 | `acknowledgement_delay_ms` + 先发一个空的 `thinking.append`，可以压住模型“我去查一下”这类自动应答 | ✅ 已核实（讨论里没提） | OpenAI：GPT-Live delegation and tools |
| 11 | 视频只能走 WebRTC；`getDisplayMedia` 共享桌面/窗口，`replaceTrack` 切换摄像头和屏幕 | ✅ 文档如此；你的部署是否接受视频轨 ❓ 未实测 | MS 发布文、Learn WebRTC 页 |
| 12 | GPT-Live 不支持临时客户端密钥，会话必须由受信任的后端创建；旁路 `/live/sessions/<id>/attach` | ✅ 文档如此，❓ 未实测 | Learn：Use GPT-Live via WebRTC |
| 13 | 你的 endpoint 上部署了 `gpt-live-1.2` 和 `gpt-live-1` | ❓ 未实测（ChatGPT 自己也说只查了模型目录，没建过会话） | — |
| 14 | Electron 本机未安装；Node v25.9.0 | ✅ 已核实 | shell |

**两个影响设计的新发现：**

- **500 tokens 回传上限**：Codex 的输出往往很长（diff、日志），必须由协调层先压缩成“能说出口的结论”，详细内容放在界面上，不塞给 GPT-Live。
- **委托事件不带任务内容**：协调层必须自己维护语音转写，在委托到来时从最近的转写里拼出任务（官方示例：转写停止 0.6 秒、最多等 3 秒）。

## 3. 需求要点

### 3.1 用户与场景

用户是你自己：在 macOS 上用 Codex 开发，常用 Azure 门户、VS Code、浏览器。按讨论中的例子排序：

1. **看着屏幕讨论问题，再交给 Codex 查**：共享 Azure 门户，“为什么我的应用连不上？” → Live 边看边聊 → 委托 Codex 读配置、查日志 → 语音汇报。
2. **任务执行中改方向**：“等一下，先别改代码，看看 API version” → `turn/steer` 注入正在执行的 Codex 任务。
3. **按难度调推理强度**：“这个复杂，用最高强度” → 下一轮 `turn/start` 带 `effort: ultra`。
4. **纯语音聊天 / 看摄像头**：不委托，Live 直接回答。
5. （后续）**Skydive 式直接操作 GUI**：点击、输入、屏幕标注。见 §3.4。

### 3.2 三种工作模式（来自讨论）

| 模式 | 用途 | 组合 | 优先级 |
|---|---|---|---|
| Live Chat | 聊天、看屏幕、看摄像头 | gpt-live-1.2 单独工作 | P0（MVP 第一步） |
| Live Agent | 编程、跑命令、用 MCP/Skills | gpt-live-1.2 + client delegation + Codex App Server | **P0（核心）** |
| Live Reasoning | 只要深度推理，不碰本机 | gpt-live-1.2 + responses delegation → astra | P1（配置不同，要单独建会话） |

### 3.3 功能需求（初稿）

| 编号 | 功能 | 说明 | 优先级 |
|---|---|---|---|
| F1 | Live 会话 | 本机进程持有 Azure 凭据（key 或 Entra），代浏览器向 `/openai/v1/live/sessions` 交换 SDP；模型可选 1.2 / 1（备用） | P0 |
| F2 | 音视频输入 | 麦克风；摄像头；共享整个桌面或单个窗口；同一视频通道内切换；可停止；默认全部关闭，手动开启 | P0 |
| F3 | 实时界面 | 共享画面预览、双方转写、连接状态、会话时长与估算费用 | P0 |
| F4 | Codex 生命周期 | 启动时拉起 `codex app-server` 子进程，完成握手，读取 `model/list`；新建或恢复 thread；选择工作目录 | P0 |
| F5 | 委托桥接 | 收到 `session.delegation.created` → 从转写拼出任务 → `turn/start`；先发空的 `thinking.append` 压住自动应答；进度用 `thinking.append`，结论用 `commentary.append`（≤500 tokens） | P0 |
| F6 | 插话与中断 | 任务执行中的新指令 → `turn/steer`；“停” → `turn/interrupt`；界面上也有按钮 | P0 |
| F7 | 推理模型与强度 | 界面选择模型和强度（Auto/Low/…/Ultra，可选项来自 `model/list`）；Auto 按 §5 规则路由 | P0 |
| F8 | 关键帧 | 委托时截一张当前共享画面的高清图（加可得的页面文字）附给 Codex，避免实时视频压缩后看错小字 | P1 |
| F9 | 审批 | Codex 要执行命令或改文件时（`item/commandExecution/requestApproval` 等），界面弹出，并可语音“同意/拒绝” | P0 |
| F10 | 任务面板 | 展示 Codex 的步骤、命令输出、diff（来自 `item/*` 通知），长内容只在界面上展示 | P0 |
| F11 | 配置 | 独立的应用配置文件（讨论中的 YAML 结构），不改 Codex 自己的 `config.toml` | P0 |
| F12 | Live Reasoning 模式 | responses delegation，后端模型可选 | P1 |
| F13 | 延迟与费用记录 | 每次委托记录：说完 → 委托事件 → Codex 首个输出 → 回传 → 开口说话，本地 JSONL | P1 |
| F14 | 画中画 | 摄像头 + 桌面用 Canvas 合成一路视频 | P2 |
| F15 | GUI 操控 | 见 §3.4 | P2 |

### 3.4 Skydive 式直接操控电脑（后续，非 MVP）

Codex 擅长命令行、文件、MCP；直接点 GUI 不是它的强项。等 Live Agent 稳定后再评估两条路：
(a) 给 Codex 接一个电脑操作 MCP（AX 元素树 + CGEvent + 截图）；(b) 让 GPT-Live 直接通过函数调用驱动本机执行器。
两条路都必须有本机急停（动鼠标、连按 Esc）和敏感动作确认。v0.1 里的差距分析（坐标准确度、安全闸门、覆盖层）到时再用。

### 3.5 非功能需求

| 类别 | 目标（初值，等实测修正） |
|---|---|
| 延迟 | Live 首次应答 < 1 s；从委托到 Codex 开始干活 < 2 s；插话到 `turn/steer` 生效 < 1 s |
| 可靠 | app-server 崩溃能自动重启并恢复 thread；Live 断线重连（参考 AI-interview：Voice Live 900 s 空闲断开的教训） |
| 安全 | 凭据只放在本机主进程（环境变量或钥匙串），网页/渲染进程拿不到；屏幕上的文字只当数据，不当指令；Codex 审批策略不放宽 |
| 隐私 | 音视频直连 Azure 不落盘；本地只存转写和任务记录 |
| 成本 | 显示会话分钟数和估算费用；空闲自动断开或待机（价格按 OpenAI 公布：语音 $0.05/分钟、带视频 $0.07/分钟、待机 $0.02/分钟，Azure 价格待核实） |
| 质量门槛 | 沿用 AI-interview：lint + 类型检查 + 测试 + 构建全过；覆盖率起步 85% 只升不降；真实 Azure 测试单独标记、手动触发 |

## 4. 技术选型（讨论推荐 + 我的意见）

| 组件 | 讨论推荐 | 我的意见 |
|---|---|---|
| 桌面应用 | Electron + React + TypeScript | 同意。WebRTC 和屏幕采集现成，子进程管理方便；凭据放主进程，渲染进程只走 IPC |
| Agent 引擎 | 官方 `codex app-server`（stdio JSON-RPC） | 同意。**只用稳定接口**（`thread/*`、`turn/*`、`model/list`），实验性接口不进主路径，避免 Codex 升级时坏掉 |
| 协议类型 | — | 用 `codex app-server generate-ts` 生成 TypeScript 类型，固定 Codex 版本，CI 里检查协议有没有变 |
| 委托方式 | client delegation | 同意（Live Agent）；Live Reasoning 用 responses delegation |
| 认证 | 复用 `AZURE_OPENAI_API_KEY` | MVP 可以；后续加 Entra（`DefaultAzureCredential`），和 AI-interview 的“Entra 优先，key 后备”一致 |

**没采用的路线：** 用 Codex 自带的 `thread/realtime/start` 加模型覆盖，让 Codex 直接连 Azure GPT-Live。原因：全部是实验性接口；视频要走 WebRTC，这条路能不能带视频不确定；连接由 Codex 控制，我们插不进转写、关键帧、费用统计。可以作为一个 spike 试一下，不作为主线。

## 5. 推理强度自动路由（初稿，来自讨论）

| 场景 | 是否委托 | 强度 |
|---|---|---|
| 闲聊、解释当前画面 | 否 | — |
| 简单代码查询 | 是 | low |
| 技术问题分析 | 是 | medium |
| 重构、多文件修改 | 是 | high |
| 架构设计、研究 | 是 | ultra（以 `model/list` 返回为准） |
| 用户口头指定 | 是 | 按用户说的 |

## 6. 必须先做的验证（spike）

| # | 问题 | 方法 | 失败时的退路 |
|---|---|---|---|
| S1 | 你的部署能否建 Live 会话；1.2 是否接受屏幕视频轨（H.264） | 最小网页 + 本机服务，共享屏幕，问“屏幕上有什么” | 退到截图作为图片输入 |
| S2 | client delegation 真实时序：多久触发、转写是否来得及、空 `thinking.append` 能否压住自动应答 | 打点计时 20 次 | 调 `acknowledgement_delay_ms`，或用函数调用代替委托 |
| S3 | app-server 用 Azure provider 跑 `thread/start` → `turn/start` → `turn/steer` → `turn/interrupt` 全流程 | Node 脚本走 stdio | — |
| S4 | responses delegation 能否用 `gpt-6.3-astra` 作为后端 | 建会话实测 | 只用 client delegation |
| S5 | 旁路 `/attach` 在 Azure 上能否用（早先的 Azure Realtime API 不支持旁路） | 实测 | 事件全部走 WebRTC 数据通道，再经 IPC 到主进程 |
| S6 | Electron 里 `getDisplayMedia` 在 macOS 27 上的权限流程 | 最小 Electron 应用 | `desktopCapturer` + 自己做选择窗口 |

S1 和 S3 互不依赖，可以并行，两个都通了 MVP 就有底了。

## 7. 开发流程（沿用 AI-interview）

1. **立项**：`git init`；项目内安装 gstack（`.claude/skills/gstack/`）；写 `CLAUDE.md` / `AGENTS.md`（Tavily 搜索规则、规划文档入库规则、`/ship` 规模规则）；`.gitignore`（`.scratch/`、密钥、`.DS_Store`）；建 GitHub 仓库。
2. **讨论**：`/office-hours` → `docs/planning/design-office-hours.md`。
3. **规格**：`/spec` 初稿 → `/autoplan` 评审 → 根目录 `SPEC.md` 定稿。
4. **验证先行**：S1~S6，结论写进 `docs/SPIKE-*.md`。
5. **迭代**：每个功能一个分支 + PR；`/review`、`/qa`；`/ship` 时更新 `VERSION`、`CHANGELOG.md`、`docs/IMPLEMENTATION-STATUS.md`（标明是否在真实 Azure 上验证过）。
6. **CI**：GitHub Actions 跑 lint、类型检查、单测、构建；真实 Azure 测试手动触发。
7. **本地集成**：`npm run dev` 一条命令启动；打包成 `Azure Live for Codex.app`。

## 8. 里程碑（建议）

| 里程碑 | 内容 | 验收 |
|---|---|---|
| M0 | 立项 + S1、S3 | Live 能看见共享屏幕；脚本能驱动 Codex 跑完一轮任务 |
| M1 Live Chat | F1~F3、F11 | Electron 里语音聊天 + 共享屏幕/摄像头，转写和费用显示正常 |
| M2 Live Agent | F4~F7、F9、F10 | 讨论里的 Azure 门户例子从头到尾跑通，包括中途插话 |
| M3 打磨 | F8、F12、F13 | 关键帧、Live Reasoning 模式、延迟表 |
| M4 扩展 | F14、F15 | 画中画；GUI 操控评估 |

## 9. 需要你决定的问题

- **Q1** 这份 v0.2 的重心（Live Agent 为核心，GUI 操控放到后面）对吗？
- **Q2** 仓库公开还是私有？讨论原文里有你的 endpoint 名和本机路径，公开的话我先脱敏，或者不入库。
- **Q3** 技术栈是否就定 Electron + React + TypeScript（不用 AI-interview 的 Python 后端）？
- **Q4** 是否同意“只用 app-server 稳定接口”的原则（推理强度按轮次通过 `turn/start` 设置）？
- **Q5** 我现在能否建计费的 Live 会话做 S1（预计几分钟，几毛钱美元）？
