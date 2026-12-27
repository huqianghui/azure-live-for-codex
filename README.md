# Azure Live for Codex

[![CI](https://github.com/huqianghui/azure-live-for-codex/actions/workflows/ci.yml/badge.svg)](https://github.com/huqianghui/azure-live-for-codex/actions/workflows/ci.yml)
![macOS 14+](https://img.shields.io/badge/macOS-14%2B-black)
![Electron](https://img.shields.io/badge/Electron-TypeScript-2f6fdf)

**对着 Mac 说一句话，它就替你在应用里做完。**

一个 macOS 桌面应用，用**你自己的 Azure 部署**：GPT-Live 负责实时听、看、说；Skydive 在 Excel、日历、邮件、访达、代码编辑器里直接动手；读代码、跑命令这类重活交给**本机的 Codex**。撤不回的操作每一步都先问你，密码从不代填。

![Skydive 在 Excel 里填表：胶囊显示正在做什么，对话里记下结果、耗时和费用](docs/images/skydive-excel.png)

## 四种用法

| | 怎么开始 | 适合 |
|---|---|---|
| 🎙️ **说话** | 右下角开始通话 | 手不离键盘、边做边说，随时可以打断 |
| ⌨️ **打字** | 在对话框里输入 | 安静的环境、长一点的指令、分步骤的清单 |
| 🖥️ **共享窗口 / 桌面** | 通话中选“窗口”或“桌面” | 让它看着你的屏幕回答、检查、动手 |
| 📷 **开摄像头** | 通话中选“摄像头” | 拿手边的东西给它看 |

### 🎙️ 说话：像和同事说一样

> “在 A1 输入客户，B1 输入金额”“张三 300，李四 120”“在 B4 求和”

GPT-Live 实时听懂中文，Skydive 在 Excel 里逐格填写、求和、排序，胶囊上显示进度，做完用语音说出结果（上图：7 个单元格加求和，28 秒，约 $0.018）。

> “把明天的站会改到 10:00”“我的牙医预约是几点？”“好，停一下”

日历直接改好，问题直接答，时间照屏幕上的原样说。说话途中可以随时打断它；说“停”或连按两次 Esc，正在做的事马上停下。

### ⌨️ 打字：安静地交代任务

> “回复 Alice 的午饭邮件，说周五可以”
>
> “1. 在文稿里新建 Taxes 文件夹　2. 把下载里的 budget.csv 复制进去”

打字的请求立刻开始做，胶囊上马上显示“在做”。分步骤的清单按顺序执行；哪一步失败就停在那里，并告诉你哪些步骤没做。需要确认时，直接打“确认”或“取消”。

### 🖥️ 共享窗口 / 桌面：让它看着屏幕

> 共享编辑器窗口后：“看看这里的报错，先别改代码”

Codex 带着一张高清截图在后台只读检查，GPT-Live 用语音说结论。

> 共享桌面后：“这页上的合计是多少？”“在 config.json 里把 debug 改成 true 并保存”

看得见就直接回答；要动手的，Skydive 在你正在用的应用里做，改的就是你眼前这个文件。

### 📷 开摄像头：拿给它看

> “这是什么植物？”“帮我读一下这张名片上的电话”

GPT-Live 边看边说，你可以把东西转个角度、凑近一点，接着问。

### 撤不回的事，一定先问你

| 购买、发送、删除、登录前，胶囊上出现“执行 / 取消” | 每一步都写进对话：谁确认的、用了多久、花了多少 |
|---|---|
| ![确认购买](docs/images/skydive-confirm-buy.png) | ![对话记录](docs/images/conversation-outcomes.png) |

点“执行”或说 / 打字“确认”才会做；说“取消”或 30 秒不回答，就什么都不做。密码从不代填：要登录时，它只填用户名，密码请你自己输入。

> 截图来自真实运行（真实 Azure，测试数据），资源名用演示模式 `--alc-demo` 隐去了。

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

四种操作方式（设置 → Skydive）：**后台**（默认，不切换前台、不动你的鼠标）、**前台**、**演练**（只说会做什么）、**引导**（在屏幕上标出该点哪里，从不替你点）。

## 一句话的去向

![一句话的去向：GPT-Live 直接回答，Skydive 在应用里做完，Codex 做重活](docs/images/how-it-works.svg)

Skydive 的核心是一个**规划循环**（`src/main/planner`）：

- **看**：每一轮把窗口截图、带编号的界面元素（`#3 button "New Note"`）、屏幕上的文字和菜单命令交给规划模型（默认 `gpt-6.1-terra`）。
- **边写边做**：模型一行写一条命令，写完一行就执行一行；等界面稳定后看结果，直到完成。说“做完了”之前，要在截图或返回结果里看到证据。
- **快捷动作**：日历、备忘录、邮件、访达的常用操作用审过的 AppleScript 一步完成，只在主目录里操作，从不删除、从不发送。
- **安全关**：每一行执行前都要过检查；危险的按钮和快捷键先问你，密码框一律不输入。

## 实测

在一套 100 题的 macOS 日常任务测试集上（邮件、浏览器、访达、备忘录、系统设置、日历、代码编辑器，每题有起始状态和由脚本判定的通过条件），在真实账户里跑：

| | 0.2.4.2 | 0.2.5.0 第一次完整运行 | 0.2.6.0 逐题修复后 |
|---|---|---|---|
| 通过（计分的 96 题） | 共同跑到的 64 题中 30 题 | **79 / 96** | 失败的 17 题里又有 15 题复跑通过 |
| 通过题的中位耗时 | 约 52 秒 | **14.4 秒** | 访达类每题 29 秒 → 15–19 秒 |
| 规划模型费用 | — | 每题平均 $0.0088 | — |

完整的新一轮还没跑完。逐轮记录和每题原因见 [测试记录](docs/TEST-RESULTS.md)。

## 安装

1. **准备**：macOS 14 或更新；装好 Codex CLI 并配置 Azure provider；登录 shell 里 export 它的密钥变量（如 `AZURE_OPENAI_API_KEY`）。在同一个 Azure 资源上部署 `gpt-live-1.2` 和规划模型（默认 `gpt-6.1-terra`）。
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
