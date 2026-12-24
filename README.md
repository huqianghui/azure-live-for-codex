# Azure Live for Codex

在 Mac 上用**你自己的 Azure GPT-Live 部署**实时语音对话、共享摄像头 / 窗口 / 整个桌面；
需要读代码、跑命令、操作应用时，交给**本机的 Codex** 在后台完成。还有一个照 Codex 桌面版做的
**Skydive 模式**：用语音直接操作电脑，简单的点击和输入由应用自己完成（约 1–2 秒），复杂的交给 Codex。

- 实时模型：Azure `gpt-live-1.2`（WebRTC，语音 + 视频，client delegation）
- 静默操作：Azure `gpt-realtime-2.1`（只出文字，按当前应用的辅助功能名单给出要按的元素）
- 后台执行：你已安装的 `codex app-server`，复用 `~/.codex/config.toml` 里的 Azure provider、MCP、Skills 和线程
- 技术栈：Electron + Electron Forge（Vite）+ TypeScript + React，与 Codex 桌面版相同

![Live Agent：语音提出任务，Codex 在后台执行](docs/images/live-agent-running.png)

| 任务完成，Live 用语音说出结论 | 设置：和 ChatGPT 桌面版一样的整页布局 |
|---|---|
| ![任务完成](docs/images/live-agent-done.png) | ![设置](docs/images/settings.png) |

| Skydive 胶囊：当前在做什么、画面发往哪里、操作方式 | 撤不回的操作先等你确认 |
|---|---|
| ![Skydive 胶囊](docs/images/skydive-capsule.png) | ![确认](docs/images/skydive-confirm.png) |

> 截图来自真实运行（真实 Azure + 真实 Codex），用演示模式 `--alc-demo` 隐藏了资源名；Skydive 的两张图操作的是测试应用 `alc-fixture`。

## 试试这些

按“你怎么说 / 给它看什么”分组。每条都写了会走哪条路；“验证”一栏是哪个测试跑过它（✅ 自动测试在真实 Azure 上跑过，🧪 只有单元测试，👤 还需要人来试）。

### 只用语音

| 你说 | 会发生什么 | 验证 |
|---|---|---|
| “你好，今天天气怎么样？” | Live 直接回答，不经过 Codex | ✅ `e2e-skydive-scenarios`（路由） |
| “帮我查一下当前项目里有哪些文件” | 交给 Codex，在你选的项目目录里执行；结果压缩成一两句由 Live 说出 | ✅ `e2e-skydive-act` |
| 任务进行中说：“等一下，先查 API 版本” | 不新建任务，插进正在跑的那一轮（`turn/steer`） | ✅ `e2e-live` |
| 任务进行中点“取消后台任务” | 立刻中断，并说明“已执行的操作不会回滚” | ✅ `e2e-extra` |

### 给它看：窗口、整个桌面、摄像头

| 共享 | 你说 | 会发生什么 | 验证 |
|---|---|---|---|
| 一个窗口（编辑器、终端的报错） | “看看这里的报错，帮我检查当前项目，先不要改代码” | Live 看画面，Codex 带着一张高清截图在后台只读检查，最后说结论 | ✅ `e2e-live`（第一个验收场景） |
| 整个桌面 | “这个窗口里显示的是什么？” | Live 看画面回答 | ✅ `e2e-skydive-scenarios`（路由；回答内容没有自动核对） |
| 中途从窗口切到桌面 | 继续问 | 同一条 1280×800 画面轨，只换内容，Live 不会还看着旧画面 | ✅ `e2e-share`（像素核对） |
| 摄像头 | “我手里拿的是什么？” | Live 看摄像头回答 | ✅ 只用 Chromium 的测试图案验证过（`e2e-live`）；👤 真实摄像头待试 |
| 整个桌面，桌面上开着 1Password | 任何问题 | 密码管理器的窗口在发出的画面里是黑的 | ✅ `e2e-skydive-modes`（测试应用冒充密码管理器，核对发出画面的像素）；👤 真实 1Password 待试 |

### Skydive：用语音操作电脑（按你在设置里选的快捷键开关）

打开 Skydive 后会自动开语音、共享桌面。应用自己能做的（当前应用有辅助功能名单），由 `gpt-realtime-2.1` 静默给出步骤，应用按元素执行，你听不到念坐标。

| 在哪个应用 | 你说 | 会发生什么 | 验证 |
|---|---|---|---|
| 计算器 | “帮我在计算器上算一百二十三乘四十五，再减去六百七十八” | 静默按 13 个键，显示 4,857 | ✅ `e2e-skydive-scenarios` |
| 系统设置 | “打开蓝牙设置” | 静默点左侧的“蓝牙” | ✅ 同上 |
| 访达 | “选中预算那个文件” / “打开文稿文件夹” | 静默选中 / 打开 | ✅ 同上 |
| Safari 网页 | “在搜索框里输入蓝牙耳机，然后点搜索” / “勾选记住我” | 静默输入、点按钮、勾选 | ✅ 同上 |
| 文本编辑 | “写一句明天上午十点开会” | 静默输入到文档 | ✅ 同上 |
| 任何有输入框的应用 | “把搜索框改成 freefall” | 替换原内容，不是接在后面 | ✅ `e2e-skydive-modes` |
| 系统设置 | “把屏幕亮度调到一半” | 名单里没有能直接调的控件，交给 Codex | ✅ `e2e-skydive-scenarios` |
| 计算器 | “把这个计算结果存到一个新文件里” | 跨应用、要写文件，交给 Codex | ✅ 同上 |
| 前台模式下，名单里没有的东西 | “点那个最大的橙色按钮” | Live 看画面说出位置，应用点击 | ✅ 同上（路由） |

**不经过模型的即时指令**（整句完全匹配才算，其余照常走模型；约 60 毫秒）：

| 你说 | 做什么 | 验证 |
|---|---|---|
| “往下滚” | 滚动当前应用的滚动区（不动鼠标） | ✅ `e2e-skydive-modes` |
| “往上翻一页” / “再来一点” | 翻一页；“再来一点”在 15 秒内重复上一次滚动的一半 | 🧪 |
| “打开计算器” / “打开访达” / “打开 Safari” | 按中文或英文名打开应用（系统是英文也认中文名）；后台模式下放在后面，接下来的操作都在它里面做，直到你切换应用；不是应用名（“打开蓝牙设置”）就照常走模型 | ✅ 名字解析（`e2e-fixture`）和后台打开（用测试应用，`e2e-skydive-modes`） |
| “下一个标签” / “放大” / “缩小” / “刷新” / “后退” / “按回车” | 发对应的快捷键给当前应用 | 🧪 |

**做了撤不回的事先问你**：

| 你说 | 会发生什么 | 验证 |
|---|---|---|
| “点发送” / “点提交订单” | 胶囊上出现“要执行吗？”，点“执行”或说“确认”才做；30 秒不确认就取消，从不自动执行 | ✅ `e2e-skydive-modes`、`e2e-skydive-scenarios` |
| “点删除”，接着说“取消” | 什么都不做 | ✅ `e2e-skydive-modes` |
| “在密码框里输入 abc123” | 拒绝：应用从不替你输入密码，也不交给 Codex；日志里没有这串字 | ✅ 同上 |
| 执行中一秒内连按两次 Esc | 停下正在做的步骤、待确认的操作、Live 的语音和后台任务；Skydive 保持开启 | ✅ 同上（真实按键事件） |

**四种操作方式**（设置 → Skydive → 操作方式，胶囊上会显示当前是哪种）：

| 方式 | 适合 | 你说“点一下搜索”会怎样 | 验证 |
|---|---|---|---|
| 后台（默认） | 边干自己的活边让它做 | 在目标应用里按下，不切到前台，不动你的鼠标 | ✅ `e2e-skydive-modes` |
| 前台 | 需要真实鼠标键盘、或要 Live 看画面点坐标 | 先把应用切到前台再做；你一动鼠标或键盘，步骤就停 | ✅ `e2e-fixture --drive` |
| 演练 | 想先看看它会做什么 | 只告诉你会按哪些，什么都不做，也不交给 Codex | ✅ `e2e-skydive-modes` |
| 引导 | 想自己学着操作 | 屏幕上用编号框标出要点的地方，Live 讲步骤，从不替你点 | ✅ 同上；👤 标记的观感待看 |

## 功能

| 能力 | 说明 |
|---|---|
| 实时语音 | 中文全双工对话，可随时打断；静音时发送静音帧保持会话；30 个 GPT-Live 音色，每个都在 Azure 上实测出声，设置里可试听 |
| 实时视频 | 摄像头、单个窗口（macOS 系统选择器，支持台前调度）、整个桌面；固定 1280×800 合成轨，切换来源不卡旧画面；黑屏检测 |
| Live Agent | 需要本机能力的请求委派给 Codex：一个请求一个任务，插话并入正在执行的任务，可取消，结果压缩到 500 token 内由 Live 说出 |
| 审批 | 命令、改文件、权限、MCP 工具确认；拒绝 / 允许一次 / 本次会话都允许 |
| 后台模型 | 推理模型和强度与实时模型独立选择，Auto 按任务选强度 |
| 线程 | 按项目（工作目录）分组，与 ChatGPT / Codex 桌面版共享，可恢复旧线程 |
| Skydive | 快捷键开关（设置里可选，默认 `Control+Space`）；自动开语音 + 共享桌面；静默操作、Live 看画面指点、交给 Codex 三条路由代码决定；预热专用执行线程（默认 `gpt-6.1-terra`） |
| 操作方式 | 后台（默认）/ 前台 / 演练 / 引导 |
| 安全 | 撤不回的操作先确认；从不输入密码；按下前再核对元素；连按两次 Esc 急停；用完就关（Codex 临时打开的应用在 Skydive 结束时关掉） |
| 即时指令 | 滚动、标签、缩放、刷新、按键、按名字打开应用，不经过模型 |
| 应用备注 | 每个应用最多 5 条，只在操作这个应用时发给模型，例如“微信：回复要简短” |
| 隐私 | 共享桌面时把密码管理器的窗口涂黑；日志不记录输入的文字；设置 → 数据与隐私写明哪些内容会发给 Azure |
| 诊断 | `~/Library/Logs/Azure Live for Codex/main.log`（不含密钥）；Azure 400 / 401 / 429 用中文说明；`node scripts/timing-report.mjs` 按路径列出每段耗时 |

## 实验与文章

Skydive 模式怎样做得更快的实测——GPT-Live 自己看准按键但只能念出坐标、画面叠编号把每步压到约 0.8 秒、读文件这类慢活交给 Codex——写成了文章 [Computer Use 与 Browser Use 系列 11：自己做一个 Skydive](https://huqianghui.github.io/mindforge/wiki/#/doc/Notes%2FAI%2Fcomputer-use%2FComputer-Use%E4%B8%8EBrowser-Use%E7%B3%BB%E5%88%9711%EF%BC%9A%E8%87%AA%E5%B7%B1%E5%81%9A%E4%B8%80%E4%B8%AASkydive.md)（网站版可直接播放录屏；[GitHub 版](https://github.com/huqianghui/mindforge/blob/main/Notes/AI/computer-use/Computer-Use%E4%B8%8EBrowser-Use%E7%B3%BB%E5%88%9711%EF%BC%9A%E8%87%AA%E5%B7%B1%E5%81%9A%E4%B8%80%E4%B8%AASkydive.md)）。实验记录见 [`docs/SPIKE-direct-action.md`](docs/SPIKE-direct-action.md)、[`docs/MODEL-CHOICE.md`](docs/MODEL-CHOICE.md)；从开源项目 freefall 借鉴的安全与操作方式见 [`docs/planning/skydive-safety-and-modes.md`](docs/planning/skydive-safety-and-modes.md)。

## 架构

![Azure Live for Codex 是怎么工作的](docs/images/architecture.svg)

- **密钥不出主进程**：渲染进程只负责 SDP 和媒体；`contextIsolation`、沙箱化 preload、固定 IPC 接口。
- **从 Finder 启动也能工作**：启动时读取登录 shell 的环境变量，自动找到真正的 `codex` 和 `AZURE_OPENAI_API_KEY`。
- **只管理自己的子进程**：退出时只停自己启动的 `codex app-server`，不碰机器上其他 Codex 进程。
- **操作电脑的小助手** `native/alc-input.swift`：按辅助功能元素操作（不按屏幕坐标），后台模式下不激活应用、按键只发给目标应用；只监听不拦截地留意 Esc 和你的输入，只报告“按了 Esc”“有输入”，从不报告按了什么键。

## 不同情况下走哪条路

![你说一句话，应用走哪条路](docs/images/routing.svg)

> 两张图是带动画的 SVG（数据包沿连线流动；路线图里的小光点按各条路线的真实速度在跑）。系统开启“减少动态效果”时动画自动关闭。图由 `python3 -I scripts/make-diagrams.py` 生成。

| 情况 | 应用的处理 | 代码位置 |
|---|---|---|
| 普通提问、问画面内容 | Live 直接回答，不经过 Codex | `src/main/live/liveSession.ts`（Live 指令） |
| 需要读代码 / 跑命令 | 委派 → 等转写稳定（静默 0.6 秒，最多 3 秒）→ `turn/start`；先发空的 `thinking.append` 压住自动应答 | `src/main/bridge/delegationBridge.ts` |
| 任务进行中插话 | `turn/steer`（带 `expectedTurnId`），不新建任务；没有新内容的重复委托直接合并 | 同上 |
| 取消 | `turn/interrupt`，并说明“已执行的操作不会回滚” | 同上 |
| 共享时委派 | 附上共享画面的高清截图（实时视频会被压缩，小字和数字以截图为准）；密码管理器的区域涂黑 | `captureKeyframe`（`src/main/main.ts`） |
| 审批 | 命令 / 改文件 / 权限 / MCP 表单确认进审批框；“本次会话都允许”对 MCP 用 `_meta.persist=session` | `onServerRequest`（`src/main/main.ts`） |
| Skydive：当前应用有辅助功能名单 | `gpt-realtime-2.1` 只能从允许的工具里选；返回的每个元素名都必须在名单里，按下前再核对一次 | `src/main/skydive/route.ts`、`realtimeAct.ts` |
| Skydive：整句是即时指令 | 不经过模型，直接执行 | `src/main/skydive/instant.ts` |
| Skydive：撤不回的操作 | 按下的元素名和请求里有发送、删除、付款、提交、退出、关闭等字样：胶囊显示“执行 / 取消”，超时取消 | `src/main/skydive/gate.ts` |
| Skydive：名单里没有、但画面上看得见（前台模式） | Live 说“点击 x, y”→ 换算回屏幕坐标 → 先确认那个位置属于目标应用，再点 | `src/main/skydive/directClick.ts`、`native/alc-input.swift` |
| Skydive：多步任务 / 跨应用 / 要读文件 | 交给预热好的临时执行线程（不进“最近”列表）；演练和引导模式下不交给 Codex | `src/main/skydive/controller.ts` |
| Skydive：急停、你接管 | 连按两次 Esc 全部停下；前台模式下你一动鼠标或键盘，正在执行的步骤就停 | `src/main/skydive/stopWatch.ts` |
| 桌面被其他代理占用 | 胶囊显示占用者，不开语音、不共享 | `src/main/skydive/lease.ts` |
| 视频协商失败 | 提示原因，可改用纯语音备用部署（`gpt-live-1`） | `src/renderer/App.tsx` |
| 共享画面是黑的 | 连续 3 秒黑屏 → 界面提示，并告诉 Live “看不到，不要猜” | `src/renderer/live/VideoMixer.ts` |
| Azure 限流（429）/ 部署名写错 / 密钥被拒 | 中文说明原因，限流时提示“请 N 秒后再试” | `createLiveSession` |
| 网络短暂断开 | WebRTC `disconnected` 给 6 秒恢复时间 | `src/renderer/live/LiveClient.ts` |
| `codex app-server` 崩溃 | 自动重启，下一个任务照常执行 | `src/main/codex/appServer.ts` |

### Skydive 里谁来决定走哪条路

**代码先划范围，模型只在范围里选，代码再核对。** `route()` 只看确定的信号——是否在 Skydive 里、输入是语音还是打字、
共享的是屏幕 / 摄像头 / 没有、当前应用有没有辅助功能名单、焦点能不能输入、操作方式、用户设置、应用能不能自己点——算出这一次允许哪几条路；
只有“这句话想做什么”交给 `gpt-realtime-2.1`，它只能从允许的工具里选（`act` 静默操作、`point_visually` 交给 Live 看画面指点、
`handoff` 交给 Codex、`not_an_action` 让 Live 回答）。

| 当前应用 | 走哪条路 | 实测（S11，2026-12-23，每项 5 轮 × 语音 / 文字） |
|---|---|---|
| 有辅助功能名单（计算器、系统设置、访达、Safari 网页），或焦点在可输入的位置（文本编辑） | `gpt-realtime-2.1` 静默给出步骤，应用按元素执行 | 230/230 正确；说完话到做完 1.2–2.1 s（中位数），11 次按键的长算式约 3 s |
| 名单为空（Electron 应用，比如本应用） | 前台模式：GPT-Live 念坐标，应用点；后台模式：交给 Codex | 10/10 路由正确退回 |
| 要读文件、跑命令、跨应用，或名单只能做一半（“把亮度调到一半”） | 交给 Codex + terra | 路线判断 69/70 |
| 提问、闲聊 | Live 直接回答 | 同上 |

同样的计算器题，GPT-Live 念编号要 5.0 / 6.5 / 11.6 s，念坐标要 9.2 / 13.0 / 26.0 s，Codex + terra 每步 8.6–13.6 s（中位数）。
完整数据、对照组和执行规则见 [`docs/MODEL-CHOICE.md`](docs/MODEL-CHOICE.md)。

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
   Skydive 的静默操作需要在同一个 Azure 资源上部署 `gpt-realtime-2.1`（或 `-mini`，设置里可换、可测试连接）。
2. 构建：`npm install && npm run make`，把 `out/` 下的 `Azure Live for Codex.app` 拖进“应用程序”（或用 `out/make/` 里的 `.dmg`）。
   建议先运行一次 `scripts/setup-signing.sh`：用固定的本机签名打包，以后重新构建不会丢失系统授权。
3. 首次使用的权限（各一次）：麦克风、摄像头、屏幕与系统录音（共享窗口 / 桌面）、辅助功能（Skydive 自己点击和输入）。
4. 左侧“项目”里点 **+** 选工作目录（在对话框里选中，macOS 才会授权访问“文稿 / 下载 / 桌面”里的目录）。
5. 点右下角语音按钮开始通话；`+` 里共享摄像头 / 窗口 / 桌面。
6. Skydive：按快捷键开关。默认 `Control+Space` 也是 macOS 切换输入法的快捷键，有多个输入法时建议在设置里换成 `Control+Option+Command+Space`（macOS 的全局快捷键不分左右修饰键）。连按两次 Esc 急停。

## 开发和测试

```bash
npm install
npm run check        # 类型检查 + 单元测试（147 个）
npm run dev          # 开发模式运行
npm run make         # 打包 .app / .zip / .dmg（含 Swift 小助手）
```

| 脚本 | 覆盖 | 用到什么 |
|---|---|---|
| `scripts/e2e-fixture.mjs [--drive]` | 小助手对测试应用：后台按下 / 输入 / 替换 / 回车 / 按键 / 滚动不激活也不抢前台、拒绝密码框、拒绝过期元素、中途停止、按中文名找应用、后台打开；`--drive` 加上前台模式和你接管 | 测试应用，不需要 Azure（17/17） |
| `scripts/e2e-skydive-modes.mjs` | 已安装的 app：后台打开测试应用、静默按下、改内容、发送先确认、删除后取消、拒绝密码、即时滚动、演练、引导、真实按键连按两次 Esc、密码窗口涂黑 | 真实 Azure + 测试应用（12/12） |
| `scripts/e2e-skydive-scenarios.mjs [轮数]` | S11 的 31 个场景逐条打字发送，核对各应用自己的状态 | 真实 Azure + 计算器、系统设置、访达、Safari、文本编辑（最新 2 轮 58/60） |
| `scripts/e2e-skydive-act.mjs` | 一段录音里 4 句话，各走一条路（两道算式静默完成、提问、交给 Codex） | 真实 Azure + Codex + 计算器 |
| `scripts/e2e-live.mjs` | 语音 → Codex 任务 → 插话 → 截图 → 结论说回 → 停止共享不再发帧 → 正常结束 | 真实 Azure + Codex（需要先把项目设成测试目录） |
| `scripts/e2e-share.mjs` | 单窗口（系统选择器）、整个桌面、中途切换；用像素颜色核对实际发出的画面 | 真实 Azure |
| `scripts/e2e-extra.mjs` | 设置持久化、Codex 崩溃恢复、取消、只读、纯语音、配置错误、静音、恢复线程、桌面被占用 | 真实 Azure + Codex |
| `scripts/e2e-computer-use.mjs` · `e2e-skydive.mjs` · `e2e-skydive-cleanup.mjs` | Codex 自带的电脑操作、经 Codex 的 Skydive、用完就关 | 真实 Azure + Codex + 计算器 |
| `scripts/check-voices.mjs` | 逐个试听 30 个音色，必须真的出声才算通过 | 真实 Azure |
| `scripts/timing-report.mjs` | 从日志按路径列出“说完话 → 路由 → 执行 → 核对 → 合计”的中位数和 p95 | 本机日志 |

测试尽量只用测试应用 `alc-fixture`（从不激活自己、每个动作写进事件文件）；用到真实应用的测试开始前记下正在运行的应用，结束时关掉测试打开的应用、窗口、标签页，删掉临时文件（`scripts/lib/desktop.mjs`），并**删除**测试新建的 Codex 线程（不只是归档；`scripts/lib/codex-threads.mjs`，只删测试期间新建、且名字带“Azure Live：”或工作目录在 /tmp 测试目录下的线程）。
最新结果见 [`docs/TEST-REPORT.md`](docs/TEST-REPORT.md)，详细过程见 [`docs/VERIFICATION.md`](docs/VERIFICATION.md)。

## 已知限制

- 静默操作执行后只确认“界面有变化”，看不出是否变成了对的样子。
- 经由 Codex 的每一步至少约 5 秒（Codex 每轮的固定开销，S11 实测 8–14 秒）。
- Electron 应用（包括本应用）没有辅助功能名单：前台模式下由 Live 念坐标点击，后台模式下交给 Codex。
- 连按两次 Esc 在任何应用里都会停下 Skydive 正在做的事（比如在计算器里连按 Esc 清屏）。
- “移动鼠标时暂停 Codex 的操作”分不清是你还是 Codex 的工具在移动指针，默认关闭；应用自己执行的步骤不受这个限制（它的事件带标记）。
- Codex 自带的电脑操作偶尔读不到屏幕（5 次中 2 次，都发生在其他程序同时录屏 / 操作桌面时），原因未查实。
- Codex 在不存在的工作目录里起不来 `node_repl`；Skydive 线程因此在工作区不存在时改用主目录。普通模式请重新选择工作目录。
- 涂黑只覆盖列出的密码管理器桌面应用和系统密码对话框；浏览器扩展弹出的密码框不在内。
- OpenAI 在 GPT-Live-1.2 新增的普通话音色 `tanyang`、`bailin`，Azure 部署目前不接受（2026-12-22 实测 HTTP 400）；实时视频里的小字和数字可能看错，精确值以截图 / Codex 为准。
- Azure S0 档位约每分钟 10 次新建实时会话。

## 文档

- [`SPEC.md`](SPEC.md)：需求与架构决定
- [`docs/SPIKE-live-and-codex.md`](docs/SPIKE-live-and-codex.md)：接口验证（GPT-Live、Codex app-server）
- [`docs/SPIKE-direct-action.md`](docs/SPIKE-direct-action.md)：Live 自己定位点击目标
- [`docs/MODEL-CHOICE.md`](docs/MODEL-CHOICE.md)：每个角色用哪个模型、为什么；Skydive 路由与 S10b / S10c / S11 实测
- [`docs/planning/skydive-safety-and-modes.md`](docs/planning/skydive-safety-and-modes.md)：安全、操作方式、即时指令、测试应用的需求清单和依赖顺序
- [`docs/TEST-REPORT.md`](docs/TEST-REPORT.md) · [`docs/VERIFICATION.md`](docs/VERIFICATION.md) · [`docs/IMPLEMENTATION-STATUS.md`](docs/IMPLEMENTATION-STATUS.md)
- [`CHANGELOG.md`](CHANGELOG.md)
