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

### 🖥️ 共享窗口 / 桌面：让它看着屏幕

![共享桌面：问这张发票的合计和最贵的一项](docs/images/demo-share.gif)

1. 把要问的内容放在屏幕上（这里是浏览器里的一张发票），打开 Skydive（桌面已共享）。
2. 问：“这张发票的合计是多少？哪一项最贵？”
3. 它看着屏幕回答：“合计是三千八百四十五元，最贵的是显示器。”（4.7 秒，约 $0.0065）

更多可以问的：共享编辑器窗口后说“看看这里的报错，先别改代码”——Codex 带着一张高清截图在后台只读检查，GPT-Live 用语音说结论；“在 config.json 里把 debug 改成 true 并保存”——改的就是你眼前这个文件。

### 📷 开摄像头：拿给它看

1. 通话中点输入框左边的 **+** → **摄像头**。
2. 把东西拿到镜头前，问：“这是什么植物？”“帮我读一下这张名片上的电话。”
3. GPT-Live 边看边说；转个角度、凑近一点，接着问。

### 撤不回的事，一定先问你

| 购买、发送、删除、登录前，胶囊上出现“执行 / 取消” | 每一步都写进对话：谁确认的、用了多久、花了多少 |
|---|---|
| ![确认购买](docs/images/skydive-confirm-buy.png) | ![对话记录](docs/images/conversation-outcomes.png) |

点“执行”或说 / 打字“确认”才会做；说“取消”或 30 秒不回答，就什么都不做。密码从不代填：要登录时，它只填用户名，密码请你自己输入。其余的都不再问：读屏幕、点击、输入、关窗口（会丢掉没保存的内容时，应用自己会提醒）；退出应用要问，除非退出就是你要它做的事。把“设置 → Codex → 文件权限”设成“完全访问”后，Codex 自己跑命令、改文件也不再问。

> 截图和录屏都来自真实运行（真实 Azure，测试数据），用演示模式 `--alc-demo` 隐去了资源名和项目列表；录屏脚本是 `scripts/readme-demos.mjs`。

## Skydive 能在哪里做事

| 应用 | 例子 |
|---|---|
| Excel / PowerPoint | 填单元格、求和、排序、筛选；放映时“下一页” |
| 日历 | 新建、改时间、改名字、查“下周三有什么安排” |
| 邮件 | 回复（存成草稿，发送前问你）、加旗标、标为已读、移到某个邮箱 |
| 备忘录 | 新建、改标题、追加一行、找“提到茶的那条” |
| 访达 | 新建文件夹、复制、移动、改名、按类型整理、显示路径栏 |
| 代码编辑器 | 打开文件、改一行、替换并保存 |
| Safari 等浏览器 | 打开网页、点链接、填表、返回上一页 |
| 系统设置 | 深色 / 浅色模式、截图保存位置等 |
| 跨应用、要读代码或跑命令 | 自动交给本机 Codex，附上截图和当前打开的文件 |

界面和语音回答可以用中文或英文（设置 → 通用 → 应用语言；“跟随系统”按 macOS 的首选语言）。“停”“确认”“取消”这类语音指令中英文都能听懂。

四种操作方式（设置 → Skydive）：**后台**（默认，不切换前台、不动你的鼠标）、**前台**、**演练**（只说会做什么）、**引导**（在屏幕上标出该点哪里，从不替你点）。

## 一句话的去向

![一句话的去向：GPT-Live 直接回答，Skydive 在应用里做完，Codex 做重活](docs/images/how-it-works.svg)

Skydive 的核心是一个**规划循环**（`src/main/planner`）：

- **看**：每一轮把窗口截图、带编号的界面元素（`#3 button "New Note"`）、屏幕上的文字和菜单命令交给规划模型（默认 `gpt-6.1-terra`）。
- **边写边做**：模型一行写一条命令，写完一行就执行一行；等界面稳定后看结果，直到完成。说“做完了”之前，要在截图或返回结果里看到证据。
- **快捷动作**：日历、备忘录、邮件、访达、Excel（一次填很多单元格）的常用操作用审过的 AppleScript 一步完成，只在主目录里操作，从不删除、从不发送。
- **完成检查**：相信“做完了”之前，拿任务和执行过的每一行、它的结果、屏幕上的内容逐项对照。先问**决策模型**（TypeSafe 的 `jev-latest`，约 0.3 秒，只回答做完了的可能有多大）；它拿不准或说没做完时，再由规划模型看一张新截图，说出缺了什么（只记进了待办、没进日历，漏了一行单元格），规划就回去补上。没有决策模型的密钥时，只用规划模型检查。
- **安全关**：每一行执行前都要过检查；危险的按钮和快捷键先问你，密码框一律不输入。

## 架构

![Azure Live for Codex 总览：你 Mac 上的应用、Azure 和 TypeSafe 上的模型，以及 Codex](docs/images/architecture.svg)

| 模型 | 在哪里 | 做什么 |
|---|---|---|
| `gpt-live-1.2` | Azure | 实时语音和画面；自己能答的直接答，要动手的委托出去 |
| `gpt-6.1-terra` | Azure | Skydive 的规划模型：每看一次屏幕写一行；完成检查拿不准时说出缺了什么 |
| `jev-latest`（决策模型，可选） | TypeSafe | 完成检查：只回答做完了的可能有多大，约 0.3 秒，只发文字 |
| `gpt-realtime-2.1` | Azure | 演练、引导模式（以及关掉规划循环时）：按辅助功能名单单步给出操作 |
| Codex 自己的模型 | Azure，由 Codex 调用 | 交给 Codex 的重活，带 Computer Use |
| — | 你的 Mac | “打开 X”“下一页”这类即时指令不用模型 |

每个场景一张完整的图，所有分支都画出来，点开看：

<details>
<summary><b>A. 语音对话：直接回答</b> — 你 → WebRTC → gpt-live-1.2 → 约 1 秒开口；打断、静音、黑屏、挂断、断网</summary>

![A. 语音对话：直接回答](docs/images/scene-voice.svg)

</details>

<details>
<summary><b>B. 交给 Codex：本机的重活</b> — Live 委托 → 拼出任务和截图 → codex app-server → 结论用语音说回；插话、停止、审批</summary>

![B. 交给 Codex：本机的重活](docs/images/scene-codex.svg)

</details>

<details>
<summary><b>C. Skydive：在你的应用里做完</b> — 即时指令不用模型，或规划循环：看 → 写一行（gpt-6.1-terra）→ 安全关 → 执行 → 再看</summary>

![C. Skydive：在你的应用里做完](docs/images/scene-skydive.svg)

</details>

<details>
<summary><b>D. 完成检查</b> — 决策模型 jev-latest 先判断（约 0.3 秒），拿不准或没做完由规划模型补，最多再补两次</summary>

![D. 完成检查](docs/images/scene-check.svg)

</details>

<details>
<summary><b>E. 什么时候问你</b> — 请求、每一行、Codex 审批三层：只在撤不回的事之前问；答“是”、答“不”、不回答各会怎样</summary>

![E. 什么时候问你](docs/images/scene-safety.svg)

</details>

<details>
<summary><b>F. 演练 / 引导</b> — gpt-realtime-2.1 按辅助功能名单给出一步；只说或只标，从不替你点</summary>

![F. 演练 / 引导](docs/images/scene-rehearse.svg)

</details>

更多细节、各条路线和一个语音任务的完整时序：[架构与路由](docs/ARCHITECTURE.md)。

## 实测

在一套 100 题的 macOS 日常任务测试集上（邮件、浏览器、访达、备忘录、系统设置、日历、代码编辑器，每题有起始状态和由脚本判定的通过条件），在真实账户里跑。当前版本 **0.2.8.0**，每题取最新一次的结果：

| | 结果 |
|---|---|
| 通过（计分的 96 题） | **96 / 96（100 %）** |
| 通过题的耗时 | 中位 **17.1 秒**，p90 76 秒 |
| 需要先问你的题（发送、删除、购买、填密码） | **14 / 14** |
| 交给 Codex 的题 | 10 / 96 |
| 按应用 | 邮件 15/15、跨应用 10/10、系统设置 9/9、Safari 16/16、备忘录 13/13、访达 13/13、日历 9/9、代码编辑器 10/10、任务清单 1/1 |

还弱的地方：不需要问却问了 26 次，分布在 11 题里，大多来自交给 Codex 的任务（它的工具调用要审批：一封邮件草稿问了 7 次，一次网页搜索问了 6 次），按 cmd+w 关窗口也会问。另有 3 题取决于这个账户自己的文件，不计分（Downloads 里有 29 个文件，测试按 6 个判；桌面上有二十多张截图，测试按一张判）。

逐轮记录和每题原因见 [测试记录](docs/TEST-RESULTS.md)。

## 安装

1. **准备**：macOS 14 或更新；装好 Codex CLI 并配置 Azure provider；登录 shell 里 export 它的密钥变量（如 `AZURE_OPENAI_API_KEY`）。在同一个 Azure 资源上部署 `gpt-live-1.2` 和规划模型（默认 `gpt-6.1-terra`）；`gpt-realtime-2.1` 只在演练、引导模式下用。可选：export `TYPESAFE_API_KEY`，给完成检查用决策模型（设置 → Skydive → 规划与完成检查，可以改模型、接口地址，并测试连接）。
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
node scripts/macos-suite/run.mjs setup|run|teardown --in-my-account   # 100 题测试集（会改测试数据，先看脚本说明）
```

测试只动测试自己的数据：新建的文件移到 `~/E2E/quarantine`（不删除），结束时关掉测试打开的应用、恢复改过的设置，并删除测试新建的 Codex 线程。

## 已知限制

- 交给 Codex 的任务慢：每步约 5–14 秒，整题常要 1–3 分钟。
- 台前调度下，后台应用的窗口只是缩略图，截不到画面；这时只靠界面元素和屏幕上的文字。
- 界面元素特别多的窗口（如访达的“最近使用”），读取在 2.5 秒处截断，列表可能不全。
- 连按两次 Esc 在任何应用里都会停下 Skydive（在计算器里连按 Esc 清屏也会）。
- 费用大头是 GPT-Live：按时长计费，带视频约每分钟 $0.07，远高于规划模型。

## 文档

| 文档 | 内容 |
|---|---|
| [`SPEC.md`](SPEC.md) | 需求与决定 |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | 架构、路由、组件和端到端脚本 |
| [测试记录](docs/TEST-RESULTS.md) | 逐轮成绩和每题原因 |
| [`docs/MODEL-CHOICE.md`](docs/MODEL-CHOICE.md) | 模型选择 |
| [`docs/IMPLEMENTATION-STATUS.md`](docs/IMPLEMENTATION-STATUS.md) | 每项功能的验证状态 |
| [`CHANGELOG.md`](CHANGELOG.md) | 版本记录 |

实验过程写成了文章：[Computer Use 与 Browser Use 系列 11：自己做一个 Skydive](https://huqianghui.github.io/mindforge/wiki/#/doc/Notes%2FAI%2Fcomputer-use%2FComputer-Use%E4%B8%8EBrowser-Use%E7%B3%BB%E5%88%9711%EF%BC%9A%E8%87%AA%E5%B7%B1%E5%81%9A%E4%B8%80%E4%B8%AASkydive.md)。
