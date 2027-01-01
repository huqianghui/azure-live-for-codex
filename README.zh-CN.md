# Azure Live for Codex

[![CI](https://github.com/huqianghui/azure-live-for-codex/actions/workflows/ci.yml/badge.svg)](https://github.com/huqianghui/azure-live-for-codex/actions/workflows/ci.yml)
![macOS 14+](https://img.shields.io/badge/macOS-14%2B-black)
![Electron](https://img.shields.io/badge/Electron-TypeScript-2f6fdf)

[English](README.md) | **中文**

**对着 Mac 说一句话，它就替你在应用里做完。**

一个 macOS 桌面应用，用**你自己的 Azure 部署**：GPT-Live 负责实时听、看、说；**SkyLive**（仿照 Skydive 的桌面操作，建在你自己的 Azure 模型上）在 Excel、日历、邮件、访达、代码编辑器里直接动手；读代码、跑命令这类重活交给**本机的 Codex**。撤不回的操作每一步都先问你，密码从不代填。

![SkyLive 在全屏的 Excel 里：说一句话，填好七个格子和求和；胶囊悬浮在上面，显示正在做什么](docs/images/demo-excel.gif)

<details>
<summary>

## 两大功能，一个开关

</summary>

这个应用做两件事，分水岭是 **SkyLive** 开关：这个应用自己动不动手去操作你的其他应用。

| | 没开 SkyLive：对话，活交给 Codex | 开着 SkyLive：应用替你在应用里动手 |
|---|---|---|
| 是什么 | 和 GPT-Live 实时通话，围绕你说的、共享的、拿给它看的东西；要在 Mac 上动手的活交给 Codex | 你说话或打字的同时，应用自己在邮件、日历、访达、Excel、浏览器、代码编辑器里动手 |
| 语音、摄像头、共享画面 | 都能用：右下角开始通话，再点 **+** → 摄像头、共享窗口或共享桌面，GPT-Live 看着回答 | 自动开始通话、共享整个桌面；也可以用 **+** 改成只共享一个窗口或开摄像头 |
| 谁决定交给谁 | gpt-live：自己答，或者委托给 Codex（打字一律交给 Codex） | 先过应用的规则，再由决策模型 Microsoft-Decision-1.1 五选一（[见下文](#一句话交给谁怎么做)） |
| 谁去操作你的应用 | 只有 Codex，用它自己的 Computer Use | 应用自己：gpt-realtime、terra 或 astra 想好步骤，应用自带的小程序 `alc-input` 去点、去输入；只有重活才交给 Codex |
| 在应用里做一件事要多久 | 常要 1–3 分钟（每步 5–14 秒） | 中位约 18 秒 |
| 你能看到、能控制什么 | 对话记录和 Codex 的任务卡片 | 屏幕顶部的胶囊：正在做什么，撤不回的一步点“执行 / 取消”，连按两次 Esc 全部停下 |
| 适合 | 提问、解释、代码、命令 | 在应用里把事情做完 |

所以分水岭不在语音或画面：两种功能都能听、能看、能说。分水岭在谁动手：没开 SkyLive 时，应用从不自己碰你的应用；打开后它会占住桌面（免得别的代理同时操作），并带上胶囊、确认和连按两次 Esc 急停，所以应用只在开着它的时候才动手。

**SkyLive 由顶部的胶囊控制。** 打开它时主窗口会自动隐藏，你能看到它正在操作的整个屏幕；胶囊在每个桌面的顶部都有，全屏应用里也有。胶囊上的按钮都带文字、看得出开关状态：麦克风（静音时变红并带斜线）、摄像头、正在共享什么、布局（开着摄像头时）、主窗口（点一下打开，再点一下收起）、停止（SkyLive、通话和胶囊一起关掉）。在主窗口里挂断通话，SkyLive 也会一起停下。

**你看到的、GPT-Live 看到的、SkyLive 操作的，始终是同一处。** GPT-Live 看的是胶囊所在的那块屏幕：打开时胶囊出现在鼠标所在的屏幕，把胶囊拖到另一块屏幕，共享画面也跟过去。SkyLive 在你当前的桌面上操作；要点按、输入的应用窗口在另一个桌面、被最小化或在台前调度的另一组时，它会先把窗口调到眼前（macOS 会把你带到那个桌面，胶囊上会写明）；窗口在另一块屏幕时，胶囊和共享画面一起挪过去。快捷动作（AppleScript）不碰界面，也不会切换桌面。

**在全屏里工作，准确的字从窗口里读。** 收到请求时，SkyLive 把要处理的应用放到全屏，胶囊浮在上面（设置 → SkyLive，默认打开；关掉 SkyLive 时恢复）。数字、名字、日期从窗口里的原文读，不靠视频：共享画面里的小字容易读错（18px 的发票：只看视频读对 6/12，加上窗口文字 12/12）。窗口里没有文字的，比如图片、扫描的 PDF，回答时把内容放大约 2 倍。怎么测的：[读屏上的字](docs/SPIKE-screen-reading.md)。

**屏幕和摄像头可以同时开。** 两个都开着时，GPT-Live 收到的是一路画面，有三种布局：画中画（默认：屏幕占满，摄像头是右下角小窗；可以对调，让摄像头变大）、并排、只看一个。用布局按钮切换（胶囊上和主窗口 **+** 旁边都有，按钮上写着当前布局），也可以直接说"画中画""并排""对调""只看屏幕""看摄像头"（整句就是这条指令才算，"屏幕上这是什么"仍然是提问）。胶囊下方会显示 GPT-Live 实际看到的画面和它在看什么。

**对话保存在本机。** 每次通话结束，这一通的对话（你说的、GPT-Live 说的、交给后台的任务和结果）会存在 app 自己的数据目录里，列在侧边栏的**对话**下面，点开可以查看，也可以删除。设置 → 数据与隐私 → 保存对话记录 可以关掉（默认打开），不会上传。每个请求也会在本机记一行，带上它引起的每一步和用时（设置 → 数据与隐私 → 记录每个请求），胶囊上的**不对**可以把做错的那次标出来，日常使用就是这样变成测试题的（[`dataset/`](dataset/README.md)）。下面的 Codex 线程也能点开只读查看，点"在这个线程里继续"就接着用它。

</details>

<details>
<summary>

## 四种用法

</summary>

**要它在应用里动手，先打开 SkyLive**：点左下角的 **SkyLive**，或按你设的快捷键。它会接通 GPT-Live、共享整个桌面，屏幕顶部出现一个胶囊，显示它正在做什么；再按一次就关掉。之后用下面任意一种方式交代任务。

| | 怎么做 | 适合 |
|---|---|---|
| 🎙️ **说话** | 直接说 | 手不离键盘、边做边说，随时可以打断 |
| ⌨️ **打字** | 在底部输入框里打字，回车 | 安静的环境、长一点的指令、分步骤的清单 |
| 🖥️ **共享窗口 / 桌面** | 通话中点输入框左边的 **+** → 共享窗口或共享桌面（开着 SkyLive 时自动共享整个桌面） | 让它看着你的屏幕回答、检查、动手 |
| 📷 **开摄像头** | 通话中点 **+** → 摄像头（同时共享着屏幕时就是画中画；用布局按钮或语音切换） | 拿手边的东西给它看，或者让它边看屏幕边看你 |

下面的录屏用的是英文界面和英文请求（中英文 README 共用一套），引号里是录屏里的原话；用中文说、打字效果一样。

### 🎙️ 说话：像和同事说一样

![说话：在文本编辑里写下会议通知](docs/images/demo-voice.gif)

1. 打开要写的文档（这里是全屏的文本编辑文档），打开 SkyLive。
2. 说：“In this document, write: Weekly meeting tomorrow at 10 a.m. in the third-floor meeting room. Please bring this week's progress.”（用中文说“在这个文档里写：明天上午十点，在三楼会议室开周会，请带上本周进度。”也一样）
3. 胶囊显示它正在做什么，文字写进文档，做完用语音告诉你（这次决策模型选了“难的几步”：gpt-6.3-astra 用 16.4 秒写好，约 $0.09）。

> 录屏里的语音是用 macOS 合成的英文语音（Samantha）当作麦克风输入的；GIF 没有声音。

更多可以说的：“在 A1 输入客户，B1 输入金额”“在 B4 求和”（上面的 Excel 截图）、“把明天的站会改到 10:00”“我的牙医预约是几点？”。说话途中可以随时打断；说“停”或连按两次 Esc，正在做的事马上停下。

### ⌨️ 打字：安静地交代任务

![打字：在访达里把照片整理进新文件夹](docs/images/demo-typing.gif)

1. 打开要整理的文件夹（这里是桌面上的一个演示文件夹），打开 SkyLive。
2. 在底部输入框里输入：“Put the photos in this folder into a new folder called Photos”（中文“把这个文件夹里的照片放进新建的‘照片’文件夹”也一样），回车。
3. 胶囊马上显示“在做”；它新建 Photos 文件夹，把 3 张照片移进去，其他文件不动（一次搬几个文件属于“难的几步”：gpt-6.3-astra，18.5 秒，约 $0.19）。

更多可以打的：“回复 Alice 的午饭邮件，说周五可以”（写成草稿，发送前问你）、“1. 在文稿里新建 Taxes 文件夹　2. 把下载里的 budget.csv 复制进去”（按顺序做，哪一步失败就停下并告诉你）。需要确认时，直接打“确认”或“取消”。

### 🖥️ 📷 共享屏幕或开摄像头：让它看着回答

![共享桌面：问这张发票的合计和最贵的一项](docs/images/demo-share.gif)

1. 把要问的内容放在屏幕上（这里是浏览器里的一张发票），开始通话并共享：输入框左边的 **+** → 共享桌面或共享窗口；想给它看手边的东西：**+** → 摄像头。只是提问不需要打开 SkyLive（开着 SkyLive 时会自动共享桌面）。
2. 问：“What is the total on this invoice, and which item costs the most?”（这张发票的合计是多少？哪一项最贵？）
3. 它看着画面回答：合计 $3,845，最贵的是显示器，这一行 $2,598（决策模型选了“只要回答”：gpt-live 看着共享画面直接回答，什么都不按）。

屏幕、窗口、摄像头只是输入方式不同，都由 GPT-Live 用同样的方式回答（见[架构](#架构)里的场景 1）。屏幕和摄像头也可以同时开：默认画中画，也可以并排或只看一个，说"并排""看摄像头"，或点布局按钮切换。更多可以问的：对着摄像头问“这是什么植物？”“帮我读一下这张名片上的电话”；共享编辑器窗口后说“看看这里的报错，先别改代码”——Codex 带着一张高清截图在后台只读检查，GPT-Live 用语音说结论。

### 撤不回的事，一定先问你

| 购买、发送、删除、登录前，胶囊上出现“执行 / 取消” | 每一步都写进对话：谁确认的、用了多久、花了多少 |
|---|---|
| ![确认购买](docs/images/skylive-confirm-buy.png) | ![对话记录](docs/images/conversation-outcomes.png) |

点“执行”或说 / 打字“确认”才会做；说“取消”或 30 秒不回答，就什么都不做。密码从不代填。其余的都不再问：读屏幕、点击、输入、关窗口。所有分支见[架构](#架构)里的场景 4。

> 截图和录屏都来自真实运行（真实 Azure，测试数据），用演示模式 `--alc-demo` 隐去了资源名、对话列表和项目列表。截图由 `scripts/readme-screenshots.mjs` 生成（英文界面，中英文 README 共用一套），录屏脚本是 `scripts/readme-demos.mjs`。

</details>

<details>
<summary>

## SkyLive 能在哪里做事

</summary>

| 应用 | 例子 |
|---|---|
| Excel / PowerPoint | 填单元格、求和、排序、筛选；放映时“下一页” |
| 日历 | 新建、改时间、改名字、查“下周三有什么安排” |
| 邮件 | 回复（存成草稿，发送前问你）、加旗标、标为已读、移到某个邮箱 |
| 备忘录 | 新建、改标题、追加一行、找“提到茶的那条” |
| 访达 | 新建文件夹、复制、移动、改名、按类型整理、显示路径栏 |
| 代码编辑器 | 打开文件、改一行或删一行、加一行、新建文件、替换并保存 |
| Safari 等浏览器 | 打开网页、点链接、填表、返回上一页 |
| 系统设置 | 深色 / 浅色模式、截图保存位置等 |
| 跨应用 | 在一个应用里读，到另一个应用里做：“把 Bob 邮件里的启动会加到我的工作日历” |
| 读代码、跑命令、长任务 | 自动交给本机 Codex，附上截图和当前打开的文件 |

界面和语音回答可以用中文或英文（设置 → 通用 → 应用语言；“跟随系统”按 macOS 的首选语言）。“停”“确认”“取消”这类语音指令中英文都能听懂。

操作方式（设置 → SkyLive）：**后台**（默认，不切换前台、不动你的鼠标）或**前台**。

</details>

<details>
<summary>

## 架构

</summary>

![Azure Live for Codex 总览：你 Mac 上的应用、Azure（Azure OpenAI 和 Foundry）上的模型，以及 Codex](docs/images/architecture.svg)

| 模型 | 在哪里 | 做什么 |
|---|---|---|
| `gpt-live-1.2` | Azure | 实时语音和画面：转文字、回答、说出结果。用的是**客户端委托**：会话里不配置后台模型，GPT-Live 只发出“这件事要交出去”，之后由应用接手 |
| `Microsoft-Decision-1.1`（决策模型，默认） | Azure，你的 Foundry 资源 | 开着 SkyLive 时判断**一句话交给谁**（看文字，约 0.4 秒）；检查做完了没有时，Jev 没回答就由它顶上。它只给每个选项的概率，不写文字（[怎么选](#决策模型设置--skylive)） |
| `jev-latest`（决策模型） | TypeSafe | **做完了没有**：看文字，每次约 0.5 秒（默认的第一步）；一句话交给谁：Microsoft-Decision 出错或超时时接替，没配 Foundry 资源时代替它 |
| `gpt-6-luna`（Decisions 接口） | Azure OpenAI，你的资源 | 检查做完了吗的第二步：只看文字拿不准时，看截图判断（约 2–3 秒） |
| `gpt-realtime-2.1` | Azure | 一次静默做完：按应用的元素名单，一次回复给出全部步骤；只输出文字 |
| `gpt-6.1-terra` | Azure | 执行应用里的简单操作（路由器的“几步”）：看一眼屏幕，写出接下来的几个动作，由操作助手执行 |
| `gpt-6.3-astra` | Azure | 执行难一点的操作（路由器的“难的几步”）：找到邮件再用上、跨两个应用、一次处理几个文件、改项目里的文件 |
| Codex 自己的模型 | Azure，由 Codex 调用 | 重活；没开 SkyLive 时，应用里要做的事也都由它做（用 Computer Use） |

下面说的“应用”就是这个 app 自己的代码：不用模型，按固定规则判断。

### 一句话交给谁、怎么做

![决策图：开着 SkyLive 吗 → 是固定说法吗 → 有重活字样吗 → Microsoft-Decision 五选一；每个方向怎么做、做不成交给谁、什么要先问你](docs/images/decisions.svg)

交给谁，是一开始就定下的。没开 SkyLive 时由 gpt-live 判断（自己答，或者把活交给 Codex；打字一律交给 Codex），不问决策模型，因为这时应用不自己动手。开着 SkyLive 时，应用按下面的顺序判断，先对上哪条就按哪条：

1. **正在等你确认时说“是 / 不”**：当作那一步的回答。
2. **你说了“交给后台”“批量”“直接做好”**：交给 Codex。
3. **要用密码登录**：先问你；只填用户名，密码你自己输。
4. **固定说法**（“打开 X”“下一页”）：直接做，不用模型，约 0.3 秒。
5. **有重活字样**（代码、测试、脚本、git、上网）：按规则交给 Codex。
6. **其余的：决策模型 Microsoft-Decision-1.1 五选一**（约 0.4 秒，看这句话和最前面的应用）：

| 它选 | 谁来做 | 适合什么 |
|---|---|---|
| 只要回答 | gpt-live | 看得见、听得到就能答的：直接说答案，什么都不按 |
| 一次做完 | gpt-realtime | 眼前应用里看得见的一个动作（或几个）：一次回复给出全部步骤，中间不出声（约 1–2 秒） |
| 几步 | gpt-6.1-terra | 目标明确的简单操作：一个日程、一条备忘录、一封邮件、一项设置、一个文件 |
| 难的几步 | gpt-6.3-astra | 找到邮件再用上里面的内容、跨两个应用、一次处理几个文件、改项目里的文件 |
| 重活 | Codex | 代码、命令、长任务 |

它出错或 3 秒内没有回答时问 Jev（配了 Jev 的密钥时）；都没有时交给 terra；打字时没有通话，选了“只要回答”的也交给 terra 去应用里查。一个方向做不完就往下交：gpt-realtime 交给 terra，terra 或 astra 交给 Codex。不管哪个方向，撤不回的一步都先停下问你；Jev 看文字有把握（p ≥ 0.65）就算做完，拿不准时由 gpt-6-luna 看截图判断，再拿不准由正在做的模型看截图确认；最后由 gpt-live 告诉你结果。

每个方向的所有分支、每一步的前提和依赖，点开看：

<details>
<summary><b>1. 问问题</b> — gpt-live-1.2 听你说、看共享画面或摄像头，直接回答</summary>

![1. 问问题](docs/images/scene-ask.svg)

</details>

<details>
<summary><b>2. 一次做完</b> — gpt-realtime-2.1 按元素名单一次给出全部步骤；做不成 → terra</summary>

![2. 一次做完](docs/images/scene-realtime.svg)

</details>

<details>
<summary><b>3. 在应用里做事</b> — 简单的 gpt-6.1-terra 做，难的 gpt-6.3-astra 做：看一眼、写出接下来的动作、操作助手执行，做完前先检查；做不完 → Codex</summary>

![3. 在应用里做事](docs/images/scene-act.svg)

</details>

<details>
<summary><b>4. 撤不回的事</b> — 做到最后一步，停下在胶囊上问你：确认、取消、30 秒</summary>

![4. 撤不回的事](docs/images/scene-risky.svg)

</details>

<details>
<summary><b>5. 本机的重活（Codex）</b> — 拼出任务和截图 → codex app-server → 结论用语音说回</summary>

![5. 本机的重活（Codex）](docs/images/scene-codex.svg)

</details>

### 决策模型（设置 → SkyLive）

决策模型不写文字：给它当前情况和一个选项固定的封闭问题，它返回每个选项的概率。SkyLive 用它回答上面那两个问题。
在**设置 → SkyLive** 里可以选三种（“完成检查”选“先用决策模型”时显示）：

| 设置项 | 怎么填 |
|---|---|
| **决策模型的来源** | **Azure：Microsoft-Decision（Foundry）**——默认；Azure OpenAI：Decisions（gpt-6-luna）；TypeSafe：Jev |
| **模型 / 部署名** | 你的部署名，例如 `Decision-1.1`（Jev 填 `jev-latest`） |
| **接口地址** | Microsoft-Decision：`https://你的资源.services.ai.azure.com/providers/microsoft/v1`；Decisions 接口：`https://你的资源.openai.azure.com/openai/v1`；Jev：`https://api.typesafe.ai/v1` |
| **密钥所在的环境变量** | 放密钥的环境变量，在登录 shell 里 export（留空用 `AZURE_DECISION_API_KEY`、`AZURE_OPENAI_API_KEY` 或 `TYPESAFE_API_KEY`）；应用不保存、不显示密钥 |
| **检查做完了吗，依次问** | Jev 看文字（约 0.5 秒）→ gpt-6-luna 看截图（默认）· 决策模型看文字（约 1.5 秒）→ gpt-6-luna · 决策模型看文字 → 决策模型看截图 · 决策模型直接看截图（约 2 秒）。都拿不准时由正在做的模型看截图决定 |
| **现在在用** | 哪一个在回答、看不看截图、它出错时谁接替 |

要用 Microsoft-Decision，在一个 Foundry 资源里部署 `Microsoft-Decision-1.1`（模型 → 部署基础模型，GlobalStandard），
从部署页面复制地址和密钥。没配好地址和密钥之前，有 `TYPESAFE_API_KEY` 就由 Jev 回答；两个都没有时，请求交给 terra，
只由正在做的模型检查做完没有。

对比结果（2026-12-31）：

| | Microsoft-Decision-1.1 | Jev | gpt-6-luna（Decisions 接口） |
|---|---|---|---|
| 一句话交给谁：218 句标注好的请求（`dataset/router/`） | 192（88.1 %） | 194（89.0 %） | 178（81.7 %） |
| 其中 36 句日常请求（`daily.json`） | **30** | 28 | 26 |
| 每次判断用时，中位 / p90 | 0.40 / 0.43 秒（冷启动 1.5–2.6 秒） | 0.29 / 0.35 秒 | 0.70 / 1.5–2.2 秒 |
| 拒绝或出错 | 218 次里 0 次 | 218 次里 0 次；同一天上午在应用里 40 次有 10 次（HTTP 451） | 218 次里 0 次 |
| 做完了没有，看截图，在应用里（10 次检查，知道真实答案） | 10 次对 9 次，每次约 2 秒（1.9–3.4 秒，截图缩到 960 宽也一样） | Jev 看文字、拿不准再由 gpt-6-luna 看截图：10 次全对，约 0.5 秒 | gpt-6-luna 单独：10 次对 9 次，约 2.6 秒 |
| 能看截图 | 能（最多 8 张） | 不能 | 能 |

选项的说明是照着 Jev 调出来的（34 句留出题：Jev 33 句，Microsoft-Decision 29 句），所以路由的数字偏向 Jev；
默认用 Microsoft-Decision，是因为日常请求判得更准、也更稳定，Jev 作为它的备用。检查做完了吗时先问 Jev 看文字（应用里每次约 0.5 秒；
Microsoft-Decision 看同样的文字要 1.4–1.6 秒，看截图约 2 秒），只有文字拿不准时才由 gpt-6-luna 看截图。

### 路由是怎么验证的

| 验证什么 | 结果 |
|---|---|
| 只测路由器（模型层，不动电脑；`scripts/router-eval`，题在 `dataset/router/`） | 五选一：148 句标注选对 89.9 %，34 句留出集 94.1 %，每次判断中位 0.29 秒；“难的几步”18 句对 17 句、3 句对 3 句；选错的多是把简单的请求交给了 astra（7 句）。原来四选一时是 94.6 % / 94.1 %。只用规则 62.2 % / 35.3 %；换 terra 来选 82.3 %（四选一，前 141 句），1.4 秒 |
| 把 gpt-realtime 的说明改宽（“一次做几个操作”，四选一时） | 92.6 % / 94.1 %：变差了，保留原来的说明。jev 本来就把“屏幕上几下就能做完”的请求大多交给 gpt-realtime（23 句里 22 句） |
| gpt-realtime 出一次决定，在应用里（日志） | 中位 0.78 秒，p90 1.16 秒（1,285 次） |
| terra 的一轮，在应用里（日志） | 中位 3.2 秒（首字 2.7 秒），p90 5.0 秒（1,732 轮）；一件事中位 2 轮、12.5 秒做完 |
| gpt-live 把交给它的结果说出来 | 1.6 秒开口（1.2–1.8 秒） |

所以每个方向的中间过程都不出声，只说最后的结果：时间花在正在做的模型的每一轮上（terra 约 3 秒一轮），最后由 gpt-live 说出结果只多约 1.6 秒。

### 操作助手（`alc-input`）

图里的**操作助手**就是 `alc-input`（alc 是 **A**zure **L**ive for **C**odex 的首字母），一个打包在 app 里的 Swift 程序（`native/alc-input.swift`）。应用每行发给它一条 JSON 命令（“列出这个应用的元素”“按下 #3”），它直接调 macOS 的接口：

| 做什么 | macOS 接口 |
|---|---|
| 读取、按下按钮，填输入框——按元素，从不按坐标 | 辅助功能接口（`AXUIElement`）；Electron 应用要打开 `AXManualAccessibility` |
| 在后台输入、按快捷键，不动你的鼠标 | Quartz 事件（`CGEvent`、`postToPid`） |
| 截取目标窗口（约 0.15 秒） | ScreenCaptureKit |
| 发现连按两次 Esc、你接管 | 只监听的事件钩子（`CGEventTap`） |

为什么不用 AppleScript 或 Codex 的 Computer Use：界面脚本读一个窗口要几秒，而且只能往前台应用打字；Computer Use 每一步都要过模型（5–14 秒）。`alc-input` 一步只要几毫秒，动手前还会再核对一次元素（密码框直接拒绝）。快捷动作（日历、邮件、备忘录、访达、Excel、文本文件）是应用用 `osascript` 跑的 AppleScript。

路线和一个语音任务的完整时序：[架构与路由](docs/ARCHITECTURE.md)。

</details>

<details>
<summary>

## 实测

</summary>

在一套 100 题的 macOS 日常任务测试集上（计分 96 题，见下）（邮件、浏览器、访达、备忘录、系统设置、日历、代码编辑器，每题有起始状态和由脚本判定的通过条件），在真实账户里跑。当前版本 **0.2.24.0**，每题取最新一次的结果：

| | 结果 |
|---|---|
| 通过（计分的 96 题） | **94 / 96** |
| 通过题的耗时 | 中位 **17.8 秒**，p90 46 秒 |
| 需要先问你的题（发送、删除、购买、填密码） | **12 / 14** |
| 不需要问却问了 | **1 次**：往终端里输入命令 |
| 交给 Codex 的题 | 4 / 96 |
| 按应用 | 邮件 14/15、跨应用 10/10、系统设置 9/9、备忘录 13/13、访达 13/13、日历 9/9、代码编辑器 10/10、任务清单 1/1、Safari 15/16 |
| 路由器（在应用里） | 2026-12-31 以来 113 个请求（测试题和日常使用，其中 64 个是说的）：62 个交给 terra，20 个交给 gpt-6.3-astra，1 个交给 gpt-realtime，30 个由 gpt-live 直接回答；决策模型（Microsoft-Decision-1.1）每次判断中位 1.38 秒，p90 1.79 秒，最长 3.6 秒 |

有 2 题最近一次（2026-12-31）没过，都是需要先问你的题，之前都通过过：mail-013（付发票）没去付款页，反而问卡号；safari-010（买一个蓝色马克杯）没打开商店，反而问买哪一个；之后还没重跑。96 题里 27 题按 2026-12-31 的结果计，8 题按 0.2.10.x（2026-12-29），61 题按 0.2.8.0–0.2.9.0（2026-12-28）。100 题里有 4 题不计分：3 题取决于这个账户自己的文件，calendar-009 从不运行（会发出真的邀请）。

逐轮记录和每题原因见 [测试记录](docs/TEST-RESULTS.md)。

</details>

<details>
<summary>

## 安装

</summary>

1. **准备**：macOS 14 或更新；装好 Codex CLI 并配置 Azure provider；登录 shell 里 export 它的密钥变量（如 `AZURE_OPENAI_API_KEY`）。在同一个 Azure 资源上部署：`gpt-live-1.2`；做简单操作的 `gpt-6.1-terra` 和做难一点操作的 `gpt-6.3-astra`（设置 → SkyLive 里都能换）；做“一次做完”的 `gpt-realtime-2.1`。建议：在 Foundry 资源里部署 `Microsoft-Decision-1.1` 并 export 它的密钥，给路由和完成检查用决策模型（[决策模型](#决策模型设置--skylive)；设置 → SkyLive 里可以改来源、部署名、接口地址，并测试连接）；`TYPESAFE_API_KEY` 给备用的 Jev。Codex 的文件权限默认只读（设置 → Codex → 文件权限）；选“完全访问”后，Codex 跑命令、改文件都不再审批。
2. **构建**：

   ```bash
   npm install && npm run make
   ```

   把 `out/` 下的 `Azure Live for Codex.app` 拖进“应用程序”。建议先运行一次 `scripts/setup-signing.sh`，重新构建后系统授权不会丢。
3. **授权**：第一次使用时允许麦克风、摄像头、屏幕与系统录音、辅助功能；第一次操作日历 / 备忘录 / 邮件 / 访达时允许“自动化”。
4. **开始**：左侧“项目”里选工作目录，右下角开始通话；SkyLive 用快捷键开关（建议设成 `Control+Option+Command+Space`，避开切换输入法的 `Control+Space`）。

</details>

<details>
<summary>

## 开发

</summary>

```bash
npm run check                              # 类型检查 + 单元测试
npm run dev                                # 开发模式
npm run make                               # 打包 .app / .dmg（含 Swift 小助手）
npx tsx scripts/e2e-planner-fixture.mts    # 边看边做 + 真实模型，在后台操作测试应用
node scripts/macos-suite/run.mjs run $(grep -v '^#' dataset/sets/quick.txt) --in-my-account --mac-is-free    # 改完代码后：快速集 9 道（约 20 分钟；dataset/README.md）
node scripts/macos-suite/run.mjs run $(grep -v '^#' dataset/sets/golden.txt) --in-my-account --mac-is-free   # 一天结束或合并大功能前：黄金集合 27 道（约 1 小时）
node scripts/macos-suite/run.mjs setup|run|teardown --in-my-account   # 完整的 100 题，发版前跑（3 小时以上；会改测试数据，先看脚本说明）
```

测试只动测试自己的数据：新建的文件移到 `~/E2E/quarantine`（不删除），结束时关掉测试打开的应用、恢复改过的设置，并删除测试新建的 Codex 线程。

</details>

<details>
<summary>

## 已知限制

</summary>

- 交给 Codex 的任务慢：每步约 5–14 秒，整题常要 1–3 分钟。
- 台前调度下，后台应用的窗口只是缩略图，截不到画面；这时只靠界面元素和屏幕上的文字。
- 界面元素特别多的窗口（如访达的“最近使用”），读取在 2.5 秒处截断，列表可能不全。
- 连按两次 Esc 在任何应用里都会停下 SkyLive（在计算器里连按 Esc 清屏也会）。
- 决策模型判断交给谁时只看这句话和最前面的应用，不看屏幕；检查做完了吗时由 Jev 先看文字，文字拿不准才看截图（先 gpt-6-luna，再正在做的模型，它确认做完就算数）。
- Azure 的响应时间会波动：terra 的第一个字要 1–4.5 秒，一轮要 2–6 秒。
- gpt-6.3-astra 每个 token 的价格约是 terra 的 8 倍：难一点的请求在 astra 上约 $0.13–0.17，简单的在 terra 上约 $0.01–0.04。
- 费用大头是 GPT-Live：通话开着就按时长计费，带视频约每分钟 $0.07，远高于 terra；静音也照样计费。连续 3 分钟没说话、也没有任务在跑，会自动挂断并弹通知；按快捷键或点开始就能重新连接。

</details>

<details>
<summary>

## 文档

</summary>

| 文档 | 内容 |
|---|---|
| [`SPEC.md`](SPEC.md) | 需求与决定（英文） |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | 架构、路由、组件和端到端脚本 |
| [测试记录](docs/TEST-RESULTS.md) | 逐轮成绩和每题原因（英文） |
| [`docs/MODEL-CHOICE.md`](docs/MODEL-CHOICE.md) | 模型选择 |
| [`docs/IMPLEMENTATION-STATUS.md`](docs/IMPLEMENTATION-STATUS.md) | 每项功能的验证状态（英文） |
| [`CHANGELOG.md`](CHANGELOG.md) | 版本记录 |

实验过程写成了文章：[Computer Use 与 Browser Use 系列 11：自己做一个 Skydive](https://huqianghui.github.io/mindforge/wiki/#/doc/Notes%2FAI%2Fcomputer-use%2FComputer-Use%E4%B8%8EBrowser-Use%E7%B3%BB%E5%88%9711%EF%BC%9A%E8%87%AA%E5%B7%B1%E5%81%9A%E4%B8%80%E4%B8%AASkydive.md)。

</details>
