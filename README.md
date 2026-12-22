# Azure Live for Codex

在 Mac 上用**你自己的 Azure GPT-Live 部署**实时语音对话、共享摄像头 / 窗口 / 整个桌面，
需要读代码、跑命令、操作应用时，交给**本机的 Codex**在后台完成；还有一个照 Codex 桌面版做的
**Skydive 模式**，用语音直接操作电脑。

- 实时模型：Azure `gpt-live-1.2`（WebRTC，语音 + 视频，client delegation）
- 后台执行：你已安装的 `codex app-server`，复用 `~/.codex/config.toml` 里的 Azure provider、MCP、Skills 和线程
- 技术栈：Electron + Electron Forge（Vite）+ TypeScript + React，与 Codex 桌面版相同

![Live Agent：语音提出任务，Codex 在后台执行](docs/images/live-agent-running.png)

| 任务完成，Live 用语音说出结论 | 设置：38 个音色可试听，推理模型和强度可选 |
|---|---|
| ![任务完成](docs/images/live-agent-done.png) | ![设置](docs/images/settings.png) |

Skydive 的悬浮胶囊（屏幕顶部居中，不会被录进共享画面）：

![Skydive 胶囊](docs/images/skydive-capsule.png)

> 截图来自真实运行（真实 Azure + 真实 Codex），用演示模式 `--alc-demo` 隐藏了资源名，项目是一个演示目录。

## 功能

| 能力 | 说明 |
|---|---|
| 实时语音 | 中文全双工对话，可随时打断；静音时发送静音帧保持会话 |
| 实时视频 | 摄像头、单个窗口（macOS 系统选择器，支持台前调度）、整个桌面；固定 1280×800 合成轨，切换来源不卡旧画面；黑屏检测 |
| Live Agent | 需要本机能力的请求委派给 Codex：一个请求一个任务，插话用 `turn/steer` 并入正在执行的任务，可取消，结果压缩到 500 token 内由 Live 说出 |
| 审批 | 命令、改文件、权限、MCP 工具确认；拒绝 / 允许一次 / 本次会话都允许 |
| 后台模型 | 推理模型和强度与实时模型独立选择，Auto 按任务选强度 |
| 线程 | 按项目（工作目录）分组，与 ChatGPT / Codex 桌面版共享，可恢复旧线程 |
| computer use | 复用 Codex 自带的 `@oai/sky`（Skydive 背后的服务）操作应用 |
| Skydive 模式 | `Control+Space` 开关；自动开语音 + 共享桌面；整个会话只登记一次桌面租约；预热专用执行线程（`gpt-6.1-terra`）；简单点击走快速通道 |
| 音色 | 38 个音色全部在 Azure 上验证可用，设置里可试听 |
| 诊断 | `~/Library/Logs/Azure Live for Codex/main.log`（不含密钥）；Azure 400 / 401 / 429 用中文说明 |

## 架构

```mermaid
flowchart LR
  subgraph Mac["你的 Mac"]
    subgraph App["Azure Live for Codex（Electron）"]
      R["渲染进程<br/>界面 · WebRTC · 视频合成器"]
      M["主进程<br/>凭据 · 会话创建 · 委托桥接<br/>Skydive 控制器"]
      C["Skydive 胶囊<br/>（置顶小窗）"]
      X["alc-input<br/>（点击执行器，Swift）"]
    end
    AS["codex app-server<br/>（应用自己的子进程）"]
    SKY["@oai/sky<br/>Codex Computer Use"]
    L["桌面租约协调器<br/>（可选）"]
  end
  subgraph Azure["你的 Azure OpenAI 资源"]
    GL["gpt-live-1.2<br/>听 · 说 · 看"]
    RM["gpt-6.3-astra / gpt-6.1-terra<br/>推理 · 执行"]
  end
  R <-- "麦克风 · 视频 · 语音（WebRTC 直连）" --> GL
  R <-- "IPC（固定接口）" --> M
  C <-- IPC --> M
  M -- "POST /openai/v1/live/sessions<br/>（密钥只在主进程）" --> GL
  M <-- "JSON-RPC over stdio" --> AS
  AS -- "Responses API" --> RM
  AS -- "node_repl / cua_repl MCP" --> SKY
  M -- "快速点击" --> X
  M -. "一次登记 / 释放" .-> L
```

- **密钥不出主进程**：渲染进程只负责 SDP 和媒体；`contextIsolation`、沙箱化 preload、固定 IPC 接口。
- **从 Finder 启动也能工作**：启动时读取登录 shell 的环境变量，自动找到真正的 `codex` 和 `AZURE_OPENAI_API_KEY`。
- **只管理自己的子进程**：退出时只停自己启动的 `codex app-server`，不碰机器上其他 Codex 进程。

## 不同情况下走哪条路

```mermaid
flowchart TD
  U["你说了一句话"] --> T["GPT-Live 实时转写"]
  T --> S{"Skydive 模式？"}
  S -- 否 --> D{"Live 是否委派？"}
  D -- "否：闲聊、看画面就能回答" --> A1["Live 直接回答"]
  D -- "是" --> B{"有正在执行的任务？"}
  B -- 否 --> N["新建 Codex 任务<br/>turn/start（附共享画面截图）"]
  B -- 是 --> ST["并入当前任务<br/>turn/steer"]
  S -- 是 --> F{"画面里一眼可见的<br/>单个点击目标？"}
  F -- "是，且已授权辅助功能" --> FC["Live 说“点击 x, y”<br/>→ 坐标映射 → alc-input 点击（约 2 秒）"]
  F -- 否 --> SK["交给预热的 Skydive 执行线程<br/>Codex + @oai/sky（每步约 6–15 秒）"]
  N --> AP{"需要审批？"}
  ST --> AP
  SK --> AP
  AP -- 是 --> DLG["界面 / 胶囊弹出审批<br/>拒绝 · 允许一次 · 本次会话都允许"]
  AP -- 否 --> RES["结果压缩后由 Live 说出"]
  DLG --> RES
```

| 情况 | 应用的处理 | 代码位置 |
|---|---|---|
| 普通提问、问画面内容 | Live 直接回答，不经过 Codex | `src/main/live/liveSession.ts`（Live 指令） |
| 需要读代码 / 跑命令 | 委派 → 等转写稳定（静默 0.6 秒，最多 3 秒）→ `turn/start`；先发空的 `thinking.append` 压住自动应答 | `src/main/bridge/delegationBridge.ts` |
| 任务进行中插话 | `turn/steer`（带 `expectedTurnId`），不新建任务；没有新内容的重复委托直接合并 | 同上 |
| 取消 | `turn/interrupt`，并说明“已执行的操作不会回滚” | 同上 |
| 共享时委派 | 附上共享画面的高清截图（实时视频会被压缩，小字和数字以截图为准） | `captureKeyframe`（`src/main/main.ts`） |
| 审批 | 命令 / 改文件 / 权限 / MCP 表单确认进审批框；“本次会话都允许”对 MCP 用 `_meta.persist=session`，排队中的同类请求一起放行 | `onServerRequest`（`src/main/main.ts`） |
| 让 Codex 操作应用 | Codex 用自带的 `@oai/sky`；可在设置里关闭 | `src/main/bridge/text.ts`（任务模板） |
| Skydive：单个可见目标 | Live 说“点击 x, y”（1280×800 画面坐标）→ 换算回屏幕坐标（考虑黑边）→ `alc-input` 点击；同一句话不会再交给 Codex | `src/main/skydive/directClick.ts`、`native/alc-input.swift` |
| Skydive：多步任务 / 目标不在画面里 | 交给预热好的临时执行线程（不进“最近”列表），每句话都由应用转交，不依赖 Live 是否委派 | `src/main/skydive/controller.ts` |
| 桌面被其他代理占用 | 胶囊显示占用者，不开语音、不共享 | `src/main/skydive/lease.ts` |
| 视频协商失败 | 提示原因，可改用纯语音备用部署（`gpt-live-1`） | `src/renderer/App.tsx` |
| 切换窗口 / 桌面 / 摄像头 | 同一条 1280×800 合成轨，只换画布上的内容；悄悄告诉 Live 画面变了 | `src/renderer/live/VideoMixer.ts` |
| 共享画面是黑的 | 连续 3 秒黑屏 → 界面提示，并告诉 Live “看不到，不要猜” | 同上 |
| Azure 限流（429） | 提示“请 N 秒后再试”（S0 档位约每分钟 10 次新会话） | `createLiveSession` |
| 部署名写错 / 密钥被拒 | 中文说明原因 | 同上 |
| 网络短暂断开 | WebRTC `disconnected` 给 6 秒恢复时间 | `src/renderer/live/LiveClient.ts` |
| `codex app-server` 崩溃 | 自动重启，下一个任务照常执行 | `src/main/codex/appServer.ts` |

一个语音任务的完整时序：

```mermaid
sequenceDiagram
  participant 你
  participant Live as gpt-live-1.2
  participant App as 应用（主进程）
  participant Codex as codex app-server
  你->>Live: “看看这里的报错，帮我检查当前项目，先不要改代码”
  Live-->>App: input_transcript.delta …
  Live-->>App: session.delegation.created（只有 id）
  App->>Live: thinking.append（空，压住自动应答）
  App->>Codex: thread/start + turn/start（转写 + 截图 + 只读约束）
  Live-->>你: “好，我先只检查，不改代码”
  你->>Live: “等一下，先查 API 版本”
  Live-->>App: delegation.created
  App->>Codex: turn/steer（expectedTurnId）
  Codex-->>App: item/* 进度 · turn/completed
  App->>Live: commentary.append（结论，≤500 token）
  Live-->>你: “查到了，client.js 第 3 行用的是 2023-05-15……”
```

## 安装和使用

1. 前提：macOS 14+；装好 Codex CLI 并配置了 Azure provider；登录 shell 里 export 了 provider 的密钥变量（如 `AZURE_OPENAI_API_KEY`）。
2. 构建：`npm install && npm run make`，把 `out/` 下的 `Azure Live for Codex.app` 拖进“应用程序”（或用 `out/make/` 里的 `.dmg`）。
3. 首次使用的权限（各一次）：麦克风、摄像头、屏幕与系统录音（共享窗口 / 桌面）、辅助功能（Skydive 快速点击）。
   建议先运行一次 `scripts/setup-signing.sh`：用固定的本机签名打包，以后重新构建不会丢失这些授权。
4. 左侧“项目”里点 **+** 选工作目录（在对话框里选中，macOS 才会授权访问“文稿 / 下载 / 桌面”里的目录）。
5. 点右下角语音按钮开始通话；`+` 里共享摄像头 / 窗口 / 桌面；`Control+Space` 开关 Skydive；连按两次 Esc 停止。

## 开发和测试

```bash
npm install
npm run check        # 类型检查 + 单元测试（44 个）
npm run dev          # 开发模式运行
npm run make         # 打包 .app / .zip / .dmg（含 Swift 点击执行器）
```

端到端测试都跑在**已安装的应用**上，连接真实 Azure 和真实 Codex（会产生少量费用）：

| 脚本 | 覆盖 |
|---|---|
| `scripts/e2e-live.mjs` | 语音 → Codex 任务 → 插话 → 截图 → 结论说回 → 停止共享不再发帧 → 正常结束 |
| `scripts/e2e-share.mjs` | 单窗口（系统选择器）、整个桌面、中途切换；用像素颜色核对实际发出的画面 |
| `scripts/e2e-computer-use.mjs` | 语音让 Codex 操作计算器，核对真的按了键 |
| `scripts/e2e-skydive.mjs` | Skydive 三步语音操作计算器，租约登记与释放 |
| `scripts/e2e-extra.mjs` | 设置持久化、Codex 崩溃恢复、取消、只读、纯语音、配置错误、静音、恢复线程、桌面被占用 |
| `scripts/check-voices.mjs` | 逐个验证 38 个音色 |

最新结果见 [`docs/TEST-REPORT.md`](docs/TEST-REPORT.md)，详细过程见 [`docs/VERIFICATION.md`](docs/VERIFICATION.md)。

## 已知限制

- Codex 自带 computer use 偶尔读不到屏幕（5 次中 2 次，都发生在其他程序同时录屏 / 操作桌面时），原因未查实；Skydive 通道运行稳定。
- 经由 Codex 的每一步至少约 5 秒（Codex 每轮的固定开销）；快速点击通道约 2 秒，但只适合画面里一眼可见的单个目标。
- “移动鼠标即暂停”暂时分不清是你还是工具在移动指针，默认关闭。
- GPT-Live 没有普通话专用音色；实时视频里的小字和数字可能看错，精确值以截图 / Codex 为准。
- Azure S0 档位约每分钟 10 次新建实时会话。

## 文档

- [`SPEC.md`](SPEC.md)：需求与架构决定
- [`docs/SPIKE-live-and-codex.md`](docs/SPIKE-live-and-codex.md)：接口验证（GPT-Live、Codex app-server）
- [`docs/SPIKE-direct-action.md`](docs/SPIKE-direct-action.md)：Live 自己定位点击目标（快速通道的依据）
- [`docs/TEST-REPORT.md`](docs/TEST-REPORT.md) · [`docs/VERIFICATION.md`](docs/VERIFICATION.md) · [`docs/IMPLEMENTATION-STATUS.md`](docs/IMPLEMENTATION-STATUS.md)
- [`CHANGELOG.md`](CHANGELOG.md)
