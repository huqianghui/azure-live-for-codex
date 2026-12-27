# Azure Live for Codex

[![CI](https://github.com/huqianghui/azure-live-for-codex/actions/workflows/ci.yml/badge.svg)](https://github.com/huqianghui/azure-live-for-codex/actions/workflows/ci.yml)
![macOS 14+](https://img.shields.io/badge/macOS-14%2B-black)
![Electron](https://img.shields.io/badge/Electron-TypeScript-2f6fdf)

**对着 Mac 说一句话，它就替你在应用里做完。**

一个 macOS 桌面应用，用**你自己的 Azure 部署**：GPT-Live 负责实时听、看、说；Skydive 在 Excel、日历、邮件、访达、代码编辑器里直接动手；读代码、跑命令这类重活交给**本机的 Codex**。撤不回的操作每一步都先问你，密码从不代填。

![Skydive 在 Excel 里填表：胶囊显示正在做什么，对话里记下结果、耗时和费用](docs/images/skydive-excel.png)

## 典型场景

### 办公表格：说一句，表格就填好了

> “在 A1 输入客户，B1 输入金额”“张三 300，李四 120”“在 B4 求和”

Skydive 在 Excel 里逐格填写、求和、排序，胶囊上实时显示进度，做完说出结果。上图：7 个单元格加求和，28 秒，约 $0.018。

### 日程和邮件：不用切过去点

> “把明天的站会改到 10:00”“我的牙医预约是几点？”“回复 Alice 的午饭邮件，说周五可以”

日历事件直接改好，问题直接答（时间照屏幕原样说），回复邮件写成草稿。**发送前一定先问你。**

### 文件和代码：说清楚要改什么

> “把下载里的照片放进桌面新建的 Photos 文件夹”“在 config.json 里把 debug 改成 true 并保存”

访达、代码编辑器里就地完成。要跨多个应用、读代码或跑命令时，自动交给本机 Codex，并附上截图和当前打开的文件。

### 看着屏幕问：先别动手

> 共享窗口后：“看看这里的报错，先不要改代码”

Codex 带着一张高清截图在后台只读检查，GPT-Live 用语音说结论。

### 撤不回的事：一定先问你

| 购买、发送、删除、登录前，胶囊上出现“执行 / 取消” | 每一步都写进对话：谁确认的、用了多久、花了多少 |
|---|---|
| ![确认购买](docs/images/skydive-confirm-buy.png) | ![对话记录](docs/images/conversation-outcomes.png) |

点“执行”或说 / 打字“确认”才会做；说“取消”或 30 秒不回答，就什么都不做。连按两次 Esc，随时停下一切。

> 截图来自真实运行（真实 Azure，测试数据），资源名用演示模式 `--alc-demo` 隐去了。

## 一句话的去向

![一句话的去向：GPT-Live 直接回答，Skydive 在应用里做完，Codex 做重活](docs/images/how-it-works.svg)

Skydive 的核心是一个**规划循环**（`src/main/planner`），设计参考开源项目 [freefall](https://github.com/walidboulanouar/freefall)（MIT），命令语法和安全规则从它移植而来：

- **看**：每一轮把窗口截图、带编号的界面元素（`#3 button "New Note"`）、屏幕上的文字和菜单命令交给规划模型（默认 `gpt-6.1-terra`）。
- **边写边做**：模型一行写一条命令，写完一行就执行一行；等界面稳定后看结果，直到完成。说“做完了”之前，要在截图或返回结果里看到证据。
- **快捷动作**：日历、备忘录、邮件、访达的常用操作用审过的 AppleScript 一步完成，只在主目录里操作，从不删除、从不发送。
- **安全关**：每一行执行前都要过检查；危险的按钮和快捷键先问你，密码框一律不输入。

四种操作方式（设置 → Skydive）：**后台**（默认，不切换前台、不动你的鼠标）、**前台**、**演练**（只说会做什么）、**引导**（在屏幕上标出该点哪里，从不替你点）。

## 效果：在 freefall 的测试集上

freefall 的仓库里有一套 100 题的 macOS 测试集（邮件、Safari、访达、备忘录、系统设置、日历、代码编辑器），每题有起始状态和脚本判定的通过条件。我们原样拿来，在真实账户里跑自己的应用：

| | 改造前 0.2.4.2 | 第一次完整运行 0.2.5.0 | 逐题修复后 0.2.6.0 |
|---|---|---|---|
| 通过（计分的 96 题） | 共同跑到的 64 题中 30 题 | **79 / 96** | 失败的 17 题里又有 15 题复跑通过 |
| 通过题的中位耗时 | 约 52 秒 | **14.4 秒** | 访达类每题 29 秒 → 15–19 秒 |
| 规划模型费用 | — | 每题平均 $0.0088 | — |

还没通过的两题：一题是编号步骤第一步失败（行为已正确，复测中）；另一题是 Safari 登录——测试要求先问再登录，而我们从不代填密码，这是故意更严的做法。完整的第 5 轮还没跑完。逐轮记录、每题原因和与 freefall 的设计对照：[`docs/FREEFALL-COMPARISON.md`](docs/FREEFALL-COMPARISON.md)。

## 安装

1. **准备**：macOS 14 或更新；装好 Codex CLI 并配置 Azure provider；登录 shell 里 export 它的密钥变量（如 `AZURE_OPENAI_API_KEY`）。在同一个 Azure 资源上部署 `gpt-live-1.2` 和规划模型（默认 `gpt-6.1-terra`）。
2. **构建**：

   ```bash
   npm install && npm run make
   ```

   把 `out/` 下的 `Azure Live for Codex.app` 拖进“应用程序”。建议先运行一次 `scripts/setup-signing.sh`，重新构建后系统授权不会丢。
3. **授权**：第一次使用时允许麦克风、屏幕与系统录音、辅助功能；第一次操作日历 / 备忘录 / 邮件 / 访达时允许“自动化”。
4. **开始**：左侧“项目”里选工作目录，右下角开始通话；Skydive 用快捷键开关（建议设成 `Control+Option+Command+Space`，避开切换输入法的 `Control+Space`）。

## 开发

```bash
npm run check                              # 类型检查 + 单元测试
npm run dev                                # 开发模式
npm run make                               # 打包 .app / .dmg（含 Swift 小助手）
npx tsx scripts/e2e-planner-fixture.mts    # 规划循环 + 真实模型，在后台操作测试应用
node scripts/freefall-suite/run.mjs setup|run|teardown --in-my-account   # freefall 的 100 题（会改测试数据，先看脚本说明）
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
| [`docs/FREEFALL-COMPARISON.md`](docs/FREEFALL-COMPARISON.md) | 与 freefall 的对照和逐轮成绩 |
| [`docs/MODEL-CHOICE.md`](docs/MODEL-CHOICE.md) | 模型选择 |
| [`docs/IMPLEMENTATION-STATUS.md`](docs/IMPLEMENTATION-STATUS.md) | 每项功能的验证状态 |
| [`CHANGELOG.md`](CHANGELOG.md) | 版本记录 |

实验过程写成了文章：[Computer Use 与 Browser Use 系列 11：自己做一个 Skydive](https://huqianghui.github.io/mindforge/wiki/#/doc/Notes%2FAI%2Fcomputer-use%2FComputer-Use%E4%B8%8EBrowser-Use%E7%B3%BB%E5%88%9711%EF%BC%9A%E8%87%AA%E5%B7%B1%E5%81%9A%E4%B8%80%E4%B8%AASkydive.md)。
