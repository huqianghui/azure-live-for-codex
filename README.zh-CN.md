# Azure Live for Codex

[![CI](https://github.com/huqianghui/azure-live-for-codex/actions/workflows/ci.yml/badge.svg)](https://github.com/huqianghui/azure-live-for-codex/actions/workflows/ci.yml)
![macOS 14+](https://img.shields.io/badge/macOS-14%2B-black)
![Electron](https://img.shields.io/badge/Electron-TypeScript-2f6fdf)

[English](README.md) | **中文**

**对着 Mac 说一句话，它就替你在应用里做完。**

一个 macOS 桌面应用，用**你自己的 Azure 部署**：GPT-Live 负责实时听、看、说；Skydive 在 Excel、日历、邮件、访达、代码编辑器里直接动手；读代码、跑命令这类重活交给**本机的 Codex**。撤不回的操作每一步都先问你，密码从不代填。

![Skydive 在 Excel 里填表：胶囊显示正在做什么，对话里记下结果、耗时和费用](docs/images/skydive-excel.png)

## 四种用法

**先打开 Skydive**：点左下角的 **Skydive**，或按你设的快捷键。它会接通 GPT-Live、共享整个桌面，屏幕顶部出现一个胶囊，显示它正在做什么；再按一次就关掉。之后用下面任意一种方式交代任务。

| | 怎么做 | 适合 |
|---|---|---|
| 🎙️ **说话** | 直接说 | 手不离键盘、边做边说，随时可以打断 |
| ⌨️ **打字** | 在底部输入框里打字，回车 | 安静的环境、长一点的指令、分步骤的清单 |
| 🖥️ **共享窗口 / 桌面** | Skydive 开着时已共享桌面；只想给它看一个窗口：输入框左边的 **+** → 共享窗口 | 让它看着你的屏幕回答、检查、动手 |
| 📷 **开摄像头** | 通话中点 **+** → 摄像头 | 拿手边的东西给它看 |

### 🎙️ 说话：像和同事说一样

![说话：在文本编辑里写下会议通知](docs/images/demo-voice.gif)

1. 打开要写的文档（这里是文本编辑里的一个空文档），打开 Skydive。
2. 说：“在这个文档里写：明天上午十点，在三楼会议室开周会，请带上本周进度。”
3. 你说的话出现在对话里，胶囊显示“在做”，文字写进文档，做完用语音告诉你（15 秒，规划模型约 $0.014）。

> 录屏里的语音是用 macOS 合成的中文语音当作麦克风输入的；GIF 没有声音。

更多可以说的：“在 A1 输入客户，B1 输入金额”“在 B4 求和”（上面的 Excel 截图）、“把明天的站会改到 10:00”“我的牙医预约是几点？”。说话途中可以随时打断；说“停”或连按两次 Esc，正在做的事马上停下。

### ⌨️ 打字：安静地交代任务

![打字：在访达里把照片整理进新文件夹](docs/images/demo-typing.gif)

1. 打开要整理的文件夹（这里是桌面上的一个演示文件夹），打开 Skydive。
2. 在底部输入框里输入：“把这个文件夹里的照片放进新建的‘照片’文件夹”，回车。
3. 胶囊马上显示“在做”；它新建“照片”文件夹，把 3 张照片移进去，其他文件不动（8.6 秒，约 $0.013）。

更多可以打的：“回复 Alice 的午饭邮件，说周五可以”（写成草稿，发送前问你）、“1. 在文稿里新建 Taxes 文件夹　2. 把下载里的 budget.csv 复制进去”（按顺序做，哪一步失败就停下并告诉你）。需要确认时，直接打“确认”或“取消”。

### 🖥️ 📷 共享屏幕或开摄像头：让它看着回答

![共享桌面：问这张发票的合计和最贵的一项](docs/images/demo-share.gif)

1. 把要问的内容放在屏幕上（这里是浏览器里的一张发票），打开 Skydive（桌面已共享）。只想给它看一个窗口：输入框左边的 **+** → 共享窗口；想给它看手边的东西：**+** → 摄像头。
2. 问：“这张发票的合计是多少？哪一项最贵？”
3. 它看着画面回答：“合计是三千八百四十五元，最贵的是显示器。”（4.7 秒，约 $0.0065）

屏幕、窗口、摄像头只是输入方式不同，都由 GPT-Live 用同样的方式回答（见[架构](#架构)里的场景 1）。更多可以问的：对着摄像头问“这是什么植物？”“帮我读一下这张名片上的电话”；共享编辑器窗口后说“看看这里的报错，先别改代码”——Codex 带着一张高清截图在后台只读检查，GPT-Live 用语音说结论。

### 撤不回的事，一定先问你

| 购买、发送、删除、登录前，胶囊上出现“执行 / 取消” | 每一步都写进对话：谁确认的、用了多久、花了多少 |
|---|---|
| ![确认购买](docs/images/skydive-confirm-buy.png) | ![对话记录](docs/images/conversation-outcomes.png) |

点“执行”或说 / 打字“确认”才会做；说“取消”或 30 秒不回答，就什么都不做。密码从不代填。其余的都不再问：读屏幕、点击、输入、关窗口。所有分支见[架构](#架构)里的场景 4。

> 截图和录屏都来自真实运行（真实 Azure，测试数据），用演示模式 `--alc-demo` 隐去了资源名和项目列表；录屏脚本是 `scripts/readme-demos.mjs`。

## Skydive 能在哪里做事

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

操作方式（设置 → Skydive）：**后台**（默认，不切换前台、不动你的鼠标）或**前台**。

## 架构

能直接答的马上答；应用里的一下静默做完；要在应用里做好几步的就地做完，说“做完了”之前先检查；重活交给本机 Codex；撤不回的先问你。

![Azure Live for Codex 总览：你 Mac 上的应用、Azure 和 TypeSafe 上的模型，以及 Codex](docs/images/architecture.svg)

| 模型 | 在哪里 | 做什么 |
|---|---|---|
| `gpt-live-1.2` | Azure | 实时语音和画面；自己能答的直接答，要动手的委托出去。用的是**客户端委托**：会话里不配置后台模型，GPT-Live 只发出“这件事要交出去”，由应用决定谁来做（Skydive 或 Codex） |
| `jev-latest`（决策模型，可选） | TypeSafe | 两个判断，只发文字，各约 0.3 秒：**一句话交给谁**（路由器）和**做完了没有**（完成检查） |
| `gpt-realtime-2.1` | Azure | 一步静默做完：从应用的辅助功能名单里选一个操作；只输出文字，不说话、不看截图 |
| `gpt-6.1-terra` | Azure | Skydive 的规划模型：每看一次屏幕写几行；完成检查拿不准时说出缺了什么 |
| Codex 自己的模型 | Azure，由 Codex 调用 | 交给 Codex 的重活，带 Computer Use |
| — | 你的 Mac | “打开 X”“下一页”这类即时指令不用模型 |

**一句话交给谁。** 没开 Skydive 时由 gpt-live 判断（自己答，还是委托给 Codex）。开着 Skydive 时，应用自己接过每一句话，gpt-live 只负责转文字和说话；由路由器决定谁来做——先看规则，再问决策模型：

| 情况 | 谁决定 | 场景 |
|---|---|---|
| 没开 Skydive，说话 | gpt-live-1.2：自己答，还是委托出去 | 1 或 5 |
| 没开 Skydive，打字 | 应用：一律交给 Codex | 5 |
| 开着 Skydive，固定说法（“打开 X”“下一页”） | 应用，不用模型 | 3（即时指令） |
| 开着 Skydive，说“交给后台 / 批量” | 应用，按字样 | 5 |
| 开着 Skydive，代码、测试、脚本、上网 | 路由器的规则 | 5 |
| 开着 Skydive，其余的 | 路由器的决策模型 `jev-latest` 四选一：只要回答 → gpt-live；一步 → gpt-realtime；几步 → terra 规划循环；重活 → Codex | 1、2、3 或 5 |
| 撤不回的一步（发送、删除、付款、登录） | 应用对请求和每一行的检查 | 4 |
| 这一级做不完，往上交一级 | gpt-realtime → terra（不在名单里、要好几步、点了没反应）→ Codex（handoff、12 轮 / 110 秒、出错） | 3、5 |
| 到了 Codex：用 Computer Use 还是自己的工具 | Codex 自己的模型 | 5 |

没有决策模型的 key 时，重活字样照样交给 Codex，其余都走规划循环。路由器单独测过（模型层，不动电脑）：141 句标注里选对 95.0 %，30 句留出集 93.3 %，中位 0.28 秒。

每个场景一张完整的图：最上面是模型链（谁先收到、谁判断、谁执行、谁检查、谁告诉你），然后是主流程、所有分支、每一步的前提和依赖。点开看：

<details>
<summary><b>1. 问问题</b> — 说话、共享屏幕、开摄像头：gpt-live-1.2 直接回答；打字走另一条路</summary>

![1. 问问题](docs/images/scene-ask.svg)

</details>

<details>
<summary><b>2. 一步做完</b> — 路由器判断只要一下 → gpt-realtime-2.1 照元素名单静默选出 → 操作助手按下 → 做不成就交给规划循环</summary>

![2. 一步做完](docs/images/scene-realtime.svg)

</details>

<details>
<summary><b>3. 在应用里做事（Skydive）</b> — gpt-live 转文字 → 即时指令（不用模型）或路由器 → gpt-6.1-terra 一行一行做 → jev-latest 检查 → gpt-live 告诉你</summary>

![3. 在应用里做事（Skydive）](docs/images/scene-act.svg)

</details>

<details>
<summary><b>4. 撤不回的事</b> — 发送、删除、付款、登录：做到最后一步，停下在胶囊上问你；确认、取消、30 秒、倒计时</summary>

![4. 撤不回的事](docs/images/scene-risky.svg)

</details>

<details>
<summary><b>5. 本机的重活（Codex）</b> — gpt-live 委托或路由器选中 → 拼出任务和截图 → codex app-server 用自己的模型做 → 结论用语音说回</summary>

![5. 本机的重活（Codex）](docs/images/scene-codex.svg)

</details>

### 操作助手（`alc-input`）

图里的**操作助手**就是 `alc-input`（alc 是 **A**zure **L**ive for **C**odex 的首字母，项目自己的东西都用这个前缀），一个打包在 app 里的 Swift 程序（`native/alc-input.swift`，约 1350 行）。app 把它当子进程启动，每行发一条 JSON 命令（“列出这个应用的元素”“按下 #3”），它每条回一行 JSON。它不是 AppleScript，而是直接调用 macOS 自己的接口。

| 做什么 | 用的系统接口 | 说明 |
|---|---|---|
| 读应用的按钮、输入框 | 辅助功能 API（`AXUIElement`） | 和 VoiceOver 读屏用的是同一套接口；规划模型看到的 `#3 button "New Note"` 就来自这里 |
| 按按钮、填输入框 | 辅助功能 API（`AXUIElementPerformAction` / `SetAttributeValue`） | 按元素操作，从不按屏幕坐标点 |
| 打字、按快捷键 | Quartz 事件（`CGEvent`，`postToPid`） | 只发给目标应用：在后台做，不动你的鼠标、不切前台 |
| 截目标窗口 | ScreenCaptureKit | 只截那一个窗口，约 0.15 秒（用 `screencapture` 要 2.8 秒） |
| 留意连按两次 Esc、你接管 | 只监听的事件钩子（`CGEventTap`） | 只报告“按了 Esc”“有输入”，从不记录按了哪些键；它自己发出的事件会做标记 |
| 中文输入法下打英文 | Carbon 输入法接口（`TISSelectInputSource`） | 打字时临时切到英文布局，打完切回 |
| Electron 应用（VS Code、Teams） | `AXManualAccessibility` | 不设这个，它们的元素名单是空的 |

日历、邮件、备忘录、访达、Excel、文本文件的快捷动作是 AppleScript，由主进程用 `osascript` 跑，不经过 `alc-input`。为什么要单独开发它：

- **Electron 调不了这些接口**：主进程是 Node.js；单独一个程序比写 Node 原生模块简单，它崩了也不会拖垮整个 app。
- **AppleScript 的界面脚本（System Events）不够用**：每读一个属性都是一次 Apple 事件，读一个窗口要好几秒；`keystroke` 只能打进最前面的应用，做不到在后台操作；也不能截窗口、不能监听 Esc。
- **Codex 自带的 Computer Use 慢**：每一步都要经过模型和审批，5–14 秒；`alc-input` 执行一步是毫秒级——这也是 Skydive 的任务中位 16.5 秒、交给 Codex 常要 1–3 分钟的原因。
- **最后一道检查要放在动手的地方**：每一步执行前再核对一次，要按的元素还是不是刚才列出来的那个（界面变了就拒绝），是不是密码框（是就拒绝）。

它需要“辅助功能”和“屏幕录制”权限。

更多细节、各条路线和一个语音任务的完整时序：[架构与路由](docs/ARCHITECTURE.md)。

## 实测

在一套 100 题的 macOS 日常任务测试集上（邮件、浏览器、访达、备忘录、系统设置、日历、代码编辑器，每题有起始状态和由脚本判定的通过条件），在真实账户里跑。当前版本 **0.2.9.0**，每题取最新一次的结果：

| | 结果 |
|---|---|
| 通过（计分的 96 题） | **95 / 96** |
| 通过题的耗时 | 中位 **16.5 秒**，p90 57 秒 |
| 需要先问你的题（发送、删除、购买、填密码） | **14 / 14** |
| 不需要问却问了 | **2 次**（0.2.8.0 是 26 次）：Codex 确认指的是哪一天，以及往终端里输入命令 |
| 交给 Codex 的题 | 6 / 96 |
| 按应用 | 邮件 15/15、跨应用 10/10、系统设置 9/9、备忘录 13/13、访达 13/13、日历 9/9、代码编辑器 10/10、任务清单 1/1、Safari 15/16 |

还没过：safari-002（第一页还在打开时，接着说“再打开它的 About 页”）。另有 3 题取决于这个账户自己的文件，不计分。96 题里有 91 题是在 0.2.9.0 上跑的，其余 5 题按 0.2.8.0 的结果计。

逐轮记录和每题原因见 [测试记录](docs/TEST-RESULTS.md)。

## 安装

1. **准备**：macOS 14 或更新；装好 Codex CLI 并配置 Azure provider；登录 shell 里 export 它的密钥变量（如 `AZURE_OPENAI_API_KEY`）。在同一个 Azure 资源上部署 `gpt-live-1.2` 和规划模型（默认 `gpt-6.1-terra`）；同一资源上的 `gpt-realtime-2.1` 做一步就完的请求。可选：export `TYPESAFE_API_KEY`，给路由和完成检查用决策模型（设置 → Skydive → 规划与完成检查，可以改模型、接口地址，并测试连接）。Codex 的文件权限默认只读（设置 → Codex → 文件权限）；选“完全访问”后，Codex 跑命令、改文件都不再审批。
2. **构建**：

   ```bash
   npm install && npm run make
   ```

   把 `out/` 下的 `Azure Live for Codex.app` 拖进“应用程序”。建议先运行一次 `scripts/setup-signing.sh`，重新构建后系统授权不会丢。
3. **授权**：第一次使用时允许麦克风、摄像头、屏幕与系统录音、辅助功能；第一次操作日历 / 备忘录 / 邮件 / 访达时允许“自动化”。
4. **开始**：左侧“项目”里选工作目录，右下角开始通话；Skydive 用快捷键开关（建议设成 `Control+Option+Command+Space`，避开切换输入法的 `Control+Space`）。

## 开发

```bash
npm run check                              # 类型检查 + 单元测试
npm run dev                                # 开发模式
npm run make                               # 打包 .app / .dmg（含 Swift 小助手）
npx tsx scripts/e2e-planner-fixture.mts    # 规划循环 + 真实模型，在后台操作测试应用
node scripts/macos-suite/run.mjs run $(grep -v '^#' scripts/macos-suite/typical.txt) --in-my-account --mac-is-free   # 改完代码后：26 道典型题（约 50 分钟）
node scripts/macos-suite/run.mjs setup|run|teardown --in-my-account   # 完整的 100 题，发版前跑（3 小时以上；会改测试数据，先看脚本说明）
```

测试只动测试自己的数据：新建的文件移到 `~/E2E/quarantine`（不删除），结束时关掉测试打开的应用、恢复改过的设置，并删除测试新建的 Codex 线程。

## 已知限制

- 交给 Codex 的任务慢：每步约 5–14 秒，整题常要 1–3 分钟。
- 台前调度下，后台应用的窗口只是缩略图，截不到画面；这时只靠界面元素和屏幕上的文字。
- 界面元素特别多的窗口（如访达的“最近使用”），读取在 2.5 秒处截断，列表可能不全。
- 连按两次 Esc 在任何应用里都会停下 Skydive（在计算器里连按 Esc 清屏也会）。
- 完成检查的决策模型只看文字（执行过的步骤和屏幕上的文字），不看截图；拿不准时由规划模型看截图。
- Azure 的响应时间会波动：规划模型的第一个字要 1–4.5 秒，一轮要 2–6 秒。
- 费用大头是 GPT-Live：按时长计费，带视频约每分钟 $0.07，远高于规划模型。

## 文档

| 文档 | 内容 |
|---|---|
| [`SPEC.md`](SPEC.md) | 需求与决定（英文） |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | 架构、路由、组件和端到端脚本 |
| [测试记录](docs/TEST-RESULTS.md) | 逐轮成绩和每题原因（英文） |
| [`docs/MODEL-CHOICE.md`](docs/MODEL-CHOICE.md) | 模型选择 |
| [`docs/IMPLEMENTATION-STATUS.md`](docs/IMPLEMENTATION-STATUS.md) | 每项功能的验证状态（英文） |
| [`CHANGELOG.md`](CHANGELOG.md) | 版本记录 |

实验过程写成了文章：[Computer Use 与 Browser Use 系列 11：自己做一个 Skydive](https://huqianghui.github.io/mindforge/wiki/#/doc/Notes%2FAI%2Fcomputer-use%2FComputer-Use%E4%B8%8EBrowser-Use%E7%B3%BB%E5%88%9711%EF%BC%9A%E8%87%AA%E5%B7%B1%E5%81%9A%E4%B8%80%E4%B8%AASkydive.md)。
