# Azure Live for Codex

在 Mac 上用**你自己的 Azure GPT-Live 部署**实时语音对话、共享摄像头 / 窗口 / 整个桌面，
需要读代码、跑命令、操作应用时，交给**本机的 Codex**在后台完成；还有一个照 Codex 桌面版做的
**Skydive 模式**，用语音直接操作电脑。

- 实时模型：Azure `gpt-live-1.2`（WebRTC，语音 + 视频，client delegation）
- 后台执行：你已安装的 `codex app-server`，复用 `~/.codex/config.toml` 里的 Azure provider、MCP、Skills 和线程
- 技术栈：Electron + Electron Forge（Vite）+ TypeScript + React，与 Codex 桌面版相同

![Live Agent：语音提出任务，Codex 在后台执行](docs/images/live-agent-running.png)

| 任务完成，Live 用语音说出结论 | 设置：30 个 GPT-Live 音色可试听，推理模型和强度可选 |
|---|---|
| ![任务完成](docs/images/live-agent-done.png) | ![设置](docs/images/settings.png) |

Skydive 的悬浮胶囊（屏幕顶部居中，不会被录进共享画面）：

![Skydive 胶囊](docs/images/skydive-capsule.png)

> 截图来自真实运行（真实 Azure + 真实 Codex），用演示模式 `--alc-demo` 隐藏了资源名，项目是一个演示目录。

## 实验与文章

Skydive 模式怎样做得更快的实测——GPT-Live 自己看准按键但只能念出坐标、画面叠编号把每步压到约 0.8 秒、读文件这类慢活交给 Codex——写成了文章 [Computer Use 与 Browser Use 系列 11：自己做一个 Skydive](https://huqianghui.github.io/mindforge/wiki/#/doc/Notes%2FAI%2Fcomputer-use%2FComputer-Use%E4%B8%8EBrowser-Use%E7%B3%BB%E5%88%9711%EF%BC%9A%E8%87%AA%E5%B7%B1%E5%81%9A%E4%B8%80%E4%B8%AASkydive.md)（网站版可直接播放录屏；[GitHub 版](https://github.com/huqianghui/mindforge/blob/main/Notes/AI/computer-use/Computer-Use%E4%B8%8EBrowser-Use%E7%B3%BB%E5%88%9711%EF%BC%9A%E8%87%AA%E5%B7%B1%E5%81%9A%E4%B8%80%E4%B8%AASkydive.md)）。实验记录见 [`docs/SPIKE-direct-action.md`](docs/SPIKE-direct-action.md)，需求与实现交接见 [`docs/planning/live-direct-action.md`](docs/planning/live-direct-action.md)。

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
| 用完就关 | Codex 为完成任务临时打开的应用，Skydive 结束时关掉；用户要求打开的、需要确认或展示结果的保留 |
| Skydive 模式 | `Control+Space` 开关；自动开语音 + 共享桌面；整个会话只登记一次桌面租约；预热专用执行线程（默认 `gpt-6.1-terra`，模型和推理强度可在设置里改，列表与 Codex 共用）；简单点击走快速通道 |
| 操作方式 | 后台（默认：不把应用切到前台、不动你的鼠标）/ 前台 / 演练（只显示步骤）/ 引导（在屏幕上标出位置，从不替你操作） |
| 撤不回的操作先确认 | 发送、删除、付款、提交、退出、关闭等在胶囊上等你说“确认”或点“执行”，30 秒不确认就取消；从不替你输入密码 |
| 急停 | 一秒内连按两次 Esc：停下正在做的步骤、待确认、Live 的语音和后台任务 |
| 即时指令 | “往下滚”“下一个标签”“放大”“打开计算器”“再来一点”等不经过模型，直接执行 |
| 隐私 | 共享桌面时把密码管理器的窗口涂黑；日志不记录输入的文字；设置里写明哪些内容会发给 Azure |
| 音色 | 30 个 GPT-Live 音色，每个都在 Azure 上实测出声（解码后的音频有音量、转写有内容），设置里可试听 |
| 诊断 | `~/Library/Logs/Azure Live for Codex/main.log`（不含密钥）；Azure 400 / 401 / 429 用中文说明 |

## 架构

![Azure Live for Codex 是怎么工作的](docs/images/architecture.svg)

- **密钥不出主进程**：渲染进程只负责 SDP 和媒体；`contextIsolation`、沙箱化 preload、固定 IPC 接口。
- **从 Finder 启动也能工作**：启动时读取登录 shell 的环境变量，自动找到真正的 `codex` 和 `AZURE_OPENAI_API_KEY`。
- **只管理自己的子进程**：退出时只停自己启动的 `codex app-server`，不碰机器上其他 Codex 进程。

## 不同情况下走哪条路

![你说一句话，应用走哪条路](docs/images/routing.svg)

> 两张图是带动画的 SVG（数据包沿连线流动；路线图里的小光点按各条路线的真实速度在跑）。系统开启“减少动态效果”时动画自动关闭。图由 `python3 -I scripts/make-diagrams.py` 生成。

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
| Skydive：撤不回的操作 | 代码判断（按下的元素名和请求里的发送、删除、付款……），胶囊显示“执行 / 取消”，超时取消 | `src/main/skydive/gate.ts` |
| Skydive：急停、用户接管 | helper 只监听不拦截，只报告“按了 Esc”和“用户有输入”；连按两次 Esc 的判断在 TypeScript 里 | `src/main/skydive/stopWatch.ts`、`native/alc-input.swift` |
| 测试不占用你的应用 | 测试应用 `alc-fixture` 从不激活自己；`scripts/e2e-fixture.mjs`（helper）和 `scripts/e2e-skydive-modes.mjs`（已安装的应用）都只操作它 | `native/alc-fixture.swift` |
| 视频协商失败 | 提示原因，可改用纯语音备用部署（`gpt-live-1`） | `src/renderer/App.tsx` |
| 切换窗口 / 桌面 / 摄像头 | 同一条 1280×800 合成轨，只换画布上的内容；悄悄告诉 Live 画面变了 | `src/renderer/live/VideoMixer.ts` |
| 共享画面是黑的 | 连续 3 秒黑屏 → 界面提示，并告诉 Live “看不到，不要猜” | 同上 |
| Azure 限流（429） | 提示“请 N 秒后再试”（S0 档位约每分钟 10 次新会话） | `createLiveSession` |
| 部署名写错 / 密钥被拒 | 中文说明原因 | 同上 |
| 网络短暂断开 | WebRTC `disconnected` 给 6 秒恢复时间 | `src/renderer/live/LiveClient.ts` |
| `codex app-server` 崩溃 | 自动重启，下一个任务照常执行 | `src/main/codex/appServer.ts` |

### Skydive 里谁来决定走哪条路

**代码先划范围，模型只在范围里选，代码再核对。** `src/main/skydive/route.ts` 只看确定的信号——是否在 Skydive 里、输入是语音还是打字、
共享的是屏幕 / 摄像头 / 没有、前台应用有没有辅助功能名单、焦点能不能输入、用户设置、app 能不能自己点——算出这一次允许哪几条路；
只有"这句话想做什么"交给 `gpt-realtime-2.1`，它只能从允许的工具里选（`act` 静默操作、`point_visually` 交给 Live 看画面指点、
`handoff` 交给 Codex、`not_an_action` 让 Live 回答）；返回的每个元素名都必须在名单里，否则一步也不执行。

| 前台情况 | 走哪条路 | 实测（S11，2026-12-23，每项 5 轮 × 语音 / 文字） |
|---|---|---|
| 有辅助功能名单（计算器、系统设置、访达、Safari 网页），或焦点在可输入的位置（文本编辑） | `gpt-realtime-2.1` 静默给出步骤，app 按元素执行 | 230/230 正确；说完话到做完 1.2–2.1 s（中位数），11 次按键的长算式约 3 s |
| 名单为空（Electron 应用，比如本应用） | GPT-Live 念坐标，`alc-input` 点 | 10/10 路由正确退回 |
| 要读文件、跑命令、跨应用，或名单只能做一半（"把亮度调到一半"） | 交给 Codex + terra | 路线判断 69/70 |
| 提问、闲聊 | Live 直接回答 | 同上 |

同样的计算器题，GPT-Live 念编号要 5.0 / 6.5 / 11.6 s，念坐标要 9.2 / 13.0 / 26.0 s，Codex + terra 每步 8.6–13.6 s（中位数）。
已接入 app（0.2.1.0）：设置里可选"走哪条路"（自动 / 总是 Live 念坐标 / 总是 Codex）和"静默操作模型"（`gpt-realtime-2.1`、`gpt-realtime-2.1-mini`、自定义部署名、关闭，带"测试连接"）。
已安装的 app 里端到端 4 次 10/10，说完话到按完：4 次按键约 2 s，13 次按键约 3 s。
完整数据、对照组、执行规则和还没做的部分见 [`docs/MODEL-CHOICE.md`](docs/MODEL-CHOICE.md)。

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
5. 点右下角语音按钮开始通话；`+` 里共享摄像头 / 窗口 / 桌面；`Control+Space` 开关 Skydive（它也是 macOS 切换输入法的快捷键；设置里可换成 `Control+Option+Command+Space` 等不冲突的组合，macOS 的全局快捷键不分左右修饰键）；连按两次 Esc 停止。

## 开发和测试

```bash
npm install
npm run check        # 类型检查 + 单元测试（102 个）
npm run dev          # 开发模式运行
npm run make         # 打包 .app / .zip / .dmg（含 Swift 点击执行器）
```

端到端测试都跑在**已安装的应用**上，连接真实 Azure 和真实 Codex（会产生少量费用）：

| 脚本 | 覆盖 |
|---|---|
| `scripts/e2e-live.mjs` | 语音 → Codex 任务 → 插话 → 截图 → 结论说回 → 停止共享不再发帧 → 正常结束 |
| `scripts/e2e-share.mjs` | 单窗口（系统选择器）、整个桌面、中途切换；用像素颜色核对实际发出的画面 |
| `scripts/e2e-computer-use.mjs` | 语音让 Codex 操作计算器，核对真的按了键 |
| `scripts/e2e-skydive.mjs` | Skydive 三步语音操作计算器（经 Codex），租约登记与释放 |
| `scripts/e2e-skydive-act.mjs` | Skydive 静默操作：一段录音里 4 句话，各走一条路（两道算式静默完成并核对显示屏、提问、交给 Codex） |
| `scripts/e2e-skydive-scenarios.mjs` | S11 的 31 个场景在已安装的 app 里逐条打字发送，核对各应用自己的状态（最新 5 轮 150/150） |
| `scripts/e2e-skydive-cleanup.mjs` | "用完就关"：只是中间用到的计算器结束后被关掉，用户要求打开的计算器保留 |

所有桌面测试开始前记下正在运行的应用，结束时关掉测试打开的应用、窗口、标签页，删掉临时文件（`scripts/lib/desktop.mjs`）。
| `scripts/e2e-extra.mjs` | 设置持久化、Codex 崩溃恢复、取消、只读、纯语音、配置错误、静音、恢复线程、桌面被占用 |
| `scripts/check-voices.mjs` | 逐个试听 30 个音色，必须真的出声才算通过 |

最新结果见 [`docs/TEST-REPORT.md`](docs/TEST-REPORT.md)，详细过程见 [`docs/VERIFICATION.md`](docs/VERIFICATION.md)。

模型选择的实验（直接连 Azure，不经过 app）：`spikes/s10b-realtime-marks/`（合成按键盘）、`spikes/s10c-realtime-calculator/`（真实计算器）、
`spikes/s11-scenarios/`（6 类真实应用 + 路线判断 + 对照组；`node spikes/s11-scenarios/run.mjs voice 5`，需要辅助功能权限和桌面租约）。

## 已知限制

- Codex 自带 computer use 偶尔读不到屏幕（5 次中 2 次，都发生在其他程序同时录屏 / 操作桌面时），原因未查实；Skydive 通道运行稳定。
- 经由 Codex 的每一步至少约 5 秒（Codex 每轮的固定开销，S11 实测 8–14 秒）；快速点击通道约 2 秒，但只适合画面里一眼可见的单个目标。
- 静默操作需要给本应用"辅助功能"权限（本系统上叫 Privacy & Security → System & App Protection Override）；Electron 应用默认没有辅助功能名单，只能走 GPT-Live 念坐标。
- 静默操作执行后只确认"界面有变化"，看不出是否变成了对的样子。
- Skydive 结束时只关掉 Codex 步骤里打开、且没说要保留的应用；普通模式的 Codex 任务只靠指令里的"用完就关"。
- Codex 在不存在的工作目录里起不来 `node_repl`（computer use 就没有工具）；Skydive 线程因此在工作区不存在时改用主目录。普通模式的工作区被删时，任务会提示"工作目录不存在"，请重新选择。
- “移动鼠标即暂停”暂时分不清是你还是工具在移动指针，默认关闭。
- OpenAI 在 GPT-Live-1.2 新增了普通话音色 `tanyang`、`bailin`，但 Azure 部署目前不接受（2026-12-22 实测 HTTP 400），所以列表里没有；实时视频里的小字和数字可能看错，精确值以截图 / Codex 为准。
- Azure S0 档位约每分钟 10 次新建实时会话。

## 文档

- [`SPEC.md`](SPEC.md)：需求与架构决定
- [`docs/SPIKE-live-and-codex.md`](docs/SPIKE-live-and-codex.md)：接口验证（GPT-Live、Codex app-server）
- [`docs/SPIKE-direct-action.md`](docs/SPIKE-direct-action.md)：Live 自己定位点击目标（快速通道的依据）
- [`docs/MODEL-CHOICE.md`](docs/MODEL-CHOICE.md)：每个角色用哪个模型、为什么；gpt-realtime 与 GPT-Live 对照；Skydive 路由与 S10b / S10c / S11 实测
- [`docs/TEST-REPORT.md`](docs/TEST-REPORT.md) · [`docs/VERIFICATION.md`](docs/VERIFICATION.md) · [`docs/IMPLEMENTATION-STATUS.md`](docs/IMPLEMENTATION-STATUS.md)
- [`CHANGELOG.md`](CHANGELOG.md)
