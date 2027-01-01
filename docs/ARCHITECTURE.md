# 架构与路由

从 README 挪过来的细节：组件、每种情况走哪条路、一个语音任务的完整时序、测试脚本清单。

## 组件

![Azure Live for Codex 总览](images/architecture.svg)

![决策图：一句话交给谁、怎么做](images/decisions.svg)

每个场景一张完整的图（README 里也有，可点开）：最上面是模型链，然后是主流程、所有分支、前提和依赖。

### 1. 问问题

![1. 问问题](images/scene-ask.svg)

### 2. 一次做完（gpt-realtime 静默操作）

![2. 一次做完](images/scene-realtime.svg)

### 3. 在应用里做事（SkyLive）

![3. 在应用里做事（SkyLive）](images/scene-act.svg)

### 4. 撤不回的事

![4. 撤不回的事](images/scene-risky.svg)

### 5. 本机的重活（Codex）

![5. 本机的重活（Codex）](images/scene-codex.svg)

## 不同情况下走哪条路

交给谁是一开始就定下的（`actSilently`，`src/main/main.ts`；路由器 `src/main/skydive/router.ts`）。开着 SkyLive 时按这个顺序，先对上哪条就按哪条：

1. 正在等确认时说“是 / 不”：当作那一步的回答。
2. 说了“交给后台 / 批量 / 直接做好”：交给 Codex。
3. 要用密码登录：先问；只填用户名，密码用户自己输。
4. 固定说法：即时指令，不用模型。
5. 路由器的规则（`HEAVY`：代码、测试、脚本、git、上网）：交给 Codex。
6. 决策模型五选一（choice 题，3 秒超时；默认 Microsoft-Decision-1.1，在你的 Foundry 资源上，出错或超时问 TypeSafe 的 Jev；`src/main/skydive/decider.ts`，设置 → SkyLive 选来源）：answer → gpt-live；realtime → gpt-realtime 一次做完；planner → `gpt-6.1-terra` 做简单操作；strong → 设置里“难一点的请求用”（默认 `gpt-6.3-astra`）；codex → Codex。两个都没有、都出错，或打字时没有通话却选了 answer：交给 terra。设置 `skydiveRouter: "planner"` 时跳过路由器，全部交给 terra。

做不完往下交：gpt-realtime → terra；terra / astra 写 handoff 或到上限（12 轮 / 110 秒，总上限 125 秒）→ Codex。完成检查：依次问（设置 → SkyLive →“检查做完了吗，依次问”，`doneDecide` / `chainDecide`）——默认 Jev 看文字（应用里约 0.5 秒），p ≥ 0.65 算做完、≤ 0.35 算没做完；拿不准时 gpt-6-luna 看截图；Jev 没回答时由决策模型看文字顶上；都拿不准时由正在做的模型看截图判断，它确认做完就算数。

![你说一句话，应用走哪条路](images/routing.svg)

> 两张图是带动画的 SVG（数据包沿连线流动；路线图里的小光点按各条路线的真实速度在跑）。系统开启“减少动态效果”时动画自动关闭。图由 `python3 -I scripts/make-diagrams.py` 生成（总览图和 5 个场景图都有中英文两版，README 里用的就是它们），改完用 `rsvg-convert` 转成 PNG 看一遍。

| 情况 | 应用的处理 | 代码位置 |
|---|---|---|
| 普通提问、问画面内容 | Live 直接回答，不经过 Codex | `src/main/live/liveSession.ts`（Live 指令） |
| 需要读代码 / 跑命令 | 委派 → 等转写稳定（静默 0.6 秒，最多 3 秒）→ `turn/start`；先发空的 `thinking.append` 压住自动应答 | `src/main/bridge/delegationBridge.ts` |
| 任务进行中插话 | `turn/steer`（带 `expectedTurnId`），不新建任务；没有新内容的重复委托直接合并 | 同上 |
| 取消 | `turn/interrupt`，并说明“已执行的操作不会回滚” | 同上 |
| 共享时委派 | 附上共享画面的高清截图（实时视频会被压缩，小字和数字以截图为准）；密码管理器的区域涂黑 | `captureKeyframe`（`src/main/main.ts`） |
| SkyLive 在应用里操作时 | 发给 GPT-Live 的画面整张是黑的，直到应用给出结果（它看小画面容易看错、编内容）；胶囊预览仍显示真实画面，变暗并注明“这段时间画面不发给 GPT-Live” | `updateMasks` → `sharePause`（`src/main/main.ts`），`VideoMixer.setPaused` |
| 审批 | 命令 / 改文件 / 权限 / MCP 表单确认进审批框；“本次会话都允许”对 MCP 用 `_meta.persist=session`。Codex 的电脑操作（设置里允许时）：读屏幕永远不问，标成高风险的只在请求本身是发送 / 删除 / 付款 / 登录时才问（`computerUseAutoAccept`），每次都记进日志 `codex.elicitation`。文件权限设成“完全访问”时，Codex 用 danger-full-access 沙盒，跑命令、改文件不再审批 | `onServerRequest`（`src/main/main.ts`）、`src/main/skydive/gate.ts` |
| SkyLive：整句是即时指令 | 不经过模型，直接执行 | `src/main/skydive/instant.ts` |
| SkyLive：不是即时指令 | 路由器：先看规则（`HEAVY`：项目、测试、脚本、git、上网……直接交 Codex），再问决策模型（默认 `Microsoft-Decision-1.1`，choice 题，五选一：answer / realtime / planner / strong / codex，超时 3 秒；它出错时问 `jev-latest`）；都没有或都出错就走边看边做。设置 `skydiveRouter: "planner"` 时不路由，全部走边看边做。日志 `skydive.router`、`skydive.router.escalate` | `src/main/skydive/router.ts`、`actSilently`（`src/main/main.ts`） |
| SkyLive：路由器选“几步” | 边看边做：每一轮截图 + 编号元素交给 `gpt-6.1-terra`，写一行执行一行，过安全关，界面稳定后看结果 | `src/main/planner/loop.ts`、`prompt.ts`、`gate.ts` |
| SkyLive：路由器选“难的几步”（strong） | 同一个边看边做的循环，模型换成设置里的“难一点的请求用”（默认 `gpt-6.3-astra`）：找到邮件再用上、跨两个应用、一次处理几个文件、改项目里的文件；完成检查也用它 | `src/main/skydive/router.ts`、`plannerPath`（`src/main/main.ts`） |
| SkyLive：terra / astra 写了 done | 完成检查：Jev 先看文字（p ≥ 0.65 算做完，< 0.35 算没做完）；拿不准时 gpt-6-luna 看截图；Jev 没回答时由决策模型顶上；其余情况（包括给出 < 0.35）由正在做的模型看截图判断，它确认做完就算数；没做完就带着“缺了什么”回去补，最多两次，第三次标“检查没能确认” | `src/main/planner/checker.ts`、`src/main/skydive/decider.ts` |
| SkyLive：路由器选“一次做完” | `gpt-realtime-2.1` 一次回复给出全部步骤（按下、输入、菜单、按键），只能从允许的工具里选；返回的每个元素名都必须在名单里，按下前再核对一次；不在名单里、不是点击、执行失败或界面没变化，就往上交给边看边做 | `src/main/skydive/route.ts`、`realtimeAct.ts` |
| SkyLive：撤不回的操作 | 按下的元素名和请求里有发送、删除、付款、提交、退出、关闭等字样：胶囊显示“执行 / 取消”，超时取消 | `src/main/skydive/gate.ts` |
| SkyLive：名单里没有、但画面上看得见（前台模式） | Live 说“点击 x, y”→ 换算回屏幕坐标 → 先确认那个位置属于目标应用，再点 | `src/main/skydive/directClick.ts`、`native/alc-input.swift` |
| SkyLive：边看边做做不完 / 跨应用 / 要读文件 | 交给预热好的临时执行线程（不进“最近”列表），附截图和打开的文件 | `src/main/skydive/controller.ts` |
| SkyLive：急停、你接管 | 连按两次 Esc 全部停下；前台模式下你一动鼠标或键盘，正在执行的步骤就停 | `src/main/skydive/stopWatch.ts` |
| 桌面被其他代理占用 | 胶囊显示占用者，不开语音、不共享 | `src/main/skydive/lease.ts` |
| 视频协商失败 | 提示原因，可改用纯语音备用部署（`gpt-live-1`） | `src/renderer/App.tsx` |
| 共享画面是黑的 | 连续 3 秒黑屏 → 界面提示，并告诉 Live “看不到，不要猜” | `src/renderer/live/VideoMixer.ts` |
| Azure 限流（429）/ 部署名写错 / 密钥被拒 | 中文说明原因，限流时提示“请 N 秒后再试” | `createLiveSession` |
| 网络短暂断开 | WebRTC `disconnected` 给 6 秒恢复时间 | `src/renderer/live/LiveClient.ts` |
| `codex app-server` 崩溃 | 自动重启，下一个任务照常执行 | `src/main/codex/appServer.ts` |

### gpt-realtime 一次做完时（路由器选中，或关掉边看边做），谁来决定走哪条路

**代码先划范围，模型只在范围里选，代码再核对。** `route()` 只看确定的信号——是否在 SkyLive 里、输入是语音还是打字、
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
完整数据、对照组和执行规则见 [`docs/MODEL-CHOICE.md`](MODEL-CHOICE.md)。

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


> 2026-12-27 起（0.2.5.0），SkyLive 不是即时指令的请求默认交给**边看边做**（`src/main/planner`）；0.2.10.0 起前面加了路由器（`src/main/skydive/router.ts`）：一步就完的交给 `gpt-realtime-2.1`，几步的交给边看边做，重活直接交 Codex，只要回答的由 gpt-live 答；上面单步静默操作的路由也用于关闭边看边做（`skydivePlanner: false`）时。0.2.8.0 起边看边做写 done 之前先过完成检查（`src/main/planner/checker.ts`，决策模型 + 正在做的模型），实测见 [`docs/TEST-RESULTS.md`](TEST-RESULTS.md) 的 “Failure review and fixes — 0.2.8.0”。

## 测试脚本

| 脚本 | 覆盖 | 用到什么 |
|---|---|---|
| `scripts/e2e-fixture.mjs [--drive]` | 小助手对测试应用：后台按下 / 输入 / 替换 / 回车 / 按键 / 滚动不激活也不抢前台、拒绝密码框、拒绝过期元素、中途停止、按中文名找应用、后台打开；`--drive` 加上前台模式和你接管 | 测试应用，不需要 Azure（17/17） |
| `scripts/e2e-skydive-modes.mjs` | 已安装的 app：后台打开测试应用、静默按下、改内容、发送先确认、删除后取消、拒绝密码、即时滚动、演练、引导、真实按键连按两次 Esc、密码窗口涂黑 | 真实 Azure + 测试应用（12/12） |
| `scripts/e2e-skydive-scenarios.mjs [轮数]` | S11 的 31 个场景逐条打字发送，核对各应用自己的状态 | 真实 Azure + 计算器、系统设置、访达、Safari、文本编辑（最新 2 轮 58/60） |
| `scripts/e2e-skydive-act.mjs` | 一段录音里 4 句话，各走一条路（两道算式静默完成、提问、交给 Codex） | 真实 Azure + Codex + 计算器 |
| `scripts/e2e-live.mjs` | 语音 → Codex 任务 → 插话 → 截图 → 结论说回 → 停止共享不再发帧 → 正常结束 | 真实 Azure + Codex（需要先把项目设成测试目录） |
| `scripts/e2e-share.mjs` | 单窗口（系统选择器）、整个桌面、中途切换；用像素颜色核对实际发出的画面 | 真实 Azure |
| `scripts/e2e-extra.mjs` | 设置持久化、Codex 崩溃恢复、取消、只读、纯语音、配置错误、静音、恢复线程、桌面被占用 | 真实 Azure + Codex |
| `scripts/e2e-computer-use.mjs` · `e2e-skydive.mjs` · `e2e-skydive-cleanup.mjs` | Codex 自带的电脑操作、经 Codex 的 SkyLive、用完就关 | 真实 Azure + Codex + 计算器 |
| `scripts/check-voices.mjs` | 逐个试听 30 个音色，必须真的出声才算通过 | 真实 Azure |
| `scripts/timing-report.mjs` | 从日志按路径列出“说完话 → 路由 → 执行 → 核对 → 合计”的中位数和 p95 | 本机日志 |

测试尽量只用测试应用 `alc-fixture`（从不激活自己、每个动作写进事件文件）；用到真实应用的测试开始前记下正在运行的应用，结束时关掉测试打开的应用、窗口、标签页，删掉临时文件（`scripts/lib/desktop.mjs`），并**删除**测试新建的 Codex 线程（不只是归档；`scripts/lib/codex-threads.mjs`，只删测试期间新建、且名字带“Azure Live：”或工作目录在 /tmp 测试目录下的线程）。
最新结果见 [`docs/TEST-REPORT.md`](TEST-REPORT.md)，详细过程见 [`docs/VERIFICATION.md`](VERIFICATION.md)。

