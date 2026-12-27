# Azure Live for Codex

在 Mac 上用**你自己的 Azure 部署**说话、给它看屏幕，让它**替你操作电脑**；读代码、跑命令这类重活交给**本机的 Codex**。

- **对话**：Azure GPT-Live 实时语音（中文、可打断），可以共享摄像头、单个窗口或整个桌面。
- **Skydive**：按快捷键开关，说一句“在 A1 输入客户”“把明天的站会改到 10 点”，它就在对应的应用里做完；撤不回的操作先问你。
- **Codex**：需要读文件、跑命令、跨多个应用时，交给你已安装的 `codex app-server`，复用 `~/.codex/config.toml` 里的 Azure provider、MCP 和线程。

![Skydive 在 Excel 里填表：胶囊显示正在做什么，对话里记下结果、耗时和费用](docs/images/skydive-excel.png)

| 撤不回的操作先问你（胶囊上点“执行”，或说 / 打字“确认”） | 每一步的结果写进对话：谁确认的、做完用了多久、花了多少 |
|---|---|
| ![确认购买](docs/images/skydive-confirm-buy.png) | ![对话记录](docs/images/conversation-outcomes.png) |

> 截图来自真实运行（真实 Azure，测试数据），用演示模式 `--alc-demo` 隐藏了资源名。

## 能做什么

| 你说（或打字） | 会发生什么 |
|---|---|
| “你好，今天天气怎么样？” | GPT-Live 直接回答 |
| 共享窗口后：“看看这里的报错，先不要改代码” | Codex 带着一张高清截图在后台只读检查，GPT-Live 说结论 |
| Skydive：“在 A1 输入客户，B1 输入金额”“在 B4 求和”“按金额从小到大排序” | 在 Excel 里直接做完（每条约 7–15 秒） |
| Skydive：“把明天的站会改到 10:00”“我的牙医预约是什么时候？” | 日历里改好 / 从屏幕上读出答案（3–10 秒） |
| Skydive：“把 budget.csv 复制一份”“在文稿里新建 Taxes 文件夹” | 访达里做完 |
| Skydive：“在 config.json 里把 debug 改成 true 并保存” | 在 VS Code 里改好 |
| Skydive：“点购买”“删除这封邮件” | 先问你；你说“取消”就什么都不做，30 秒不回答也不做 |
| Skydive：“在密码框里输入 …” | 拒绝：从不替你输入密码 |
| Skydive：“往下滚”“打开日历”“下一页（放映中）” | 即时指令，不经过模型 |
| Skydive：“把这个计算结果存到一个新文件里” | 跨应用、要写文件：交给 Codex |
| 任何时候连按两次 Esc | 停下正在做的一切；Skydive 保持开启 |

四种操作方式（设置 → Skydive）：**后台**（默认，不切换前台、不动你的鼠标）、**前台**、**演练**（只说会做什么）、**引导**（在屏幕上标出要点哪里，从不替你点）。

## Skydive 怎么工作

**规划循环**（`src/main/planner`，0.2.5.0 起）——设计借鉴开源项目 [freefall](https://github.com/walidboulanouar/freefall)（MIT），部分代码由它移植而来：

1. 每一轮把目标窗口的**截图**、带编号的**辅助功能元素**（`#3 button "New Note"`）和屏幕上的文字交给规划模型（默认 Azure `gpt-6.1-terra`，设置里可换）。
2. 模型一行写一条命令（`press #3`、`type #5 "客户"`、`press cmd+s`、`open "~/Projects/web"`…），**写完一行就执行一行**；执行后等界面稳定，下一轮看结果，直到写出 `done`。在同一轮里刚操作完就写的 `done`，会在下一张截图上再核对一次。
3. **macOS 专有的快速通道**：日历、备忘录、邮件、访达的常见操作用预先写好的 AppleScript 一步完成（`script {"do":"calendar.add",…}`），比在界面上点十几下快得多、也准得多；这些动作从不删除、从不发送。
4. 每一行先过**安全关**：名字是“发送 / 删除 / 付款 / 购买 / 登录”的按钮、删除文件 / 退出 / 关闭 / 发送的快捷键、在列表里按 Delete、带换行的输入，都要你确认；密码框一律不输入；确认后如果突然弹出对话框，回车不会按下去。
5. 需要读文件、跑命令或长时间工作时写 `handoff`，交给 **Codex**，并附上截图和当前打开的文件。

和 freefall 的对照、移植了哪些、在它的 100 题测试集上的逐轮成绩：[`docs/FREEFALL-COMPARISON.md`](docs/FREEFALL-COMPARISON.md)。

## 实测（freefall 的 macOS 测试集，在真实账户里跑）

| | 改造前（0.2.4.2） | 规划循环（0.2.5.x） |
|---|---|---|
| 通过（两轮都跑到的 34 题） | 11 / 34 | **25 / 34** |
| 日历 / 编辑器 | 1/9 · 0/10 | **9/9 · 7/10** |
| 通过题的中位耗时 | 51.9 秒 | **24.5 秒** |
| 规划模型费用（每个任务） | — | 约 $0.004（gpt-6.1-terra） |

完整 99 题的复跑在进行中，结果见对照文档。

## 安装和使用

1. 前提：macOS 14+；装好 Codex CLI 并配置了 Azure provider；登录 shell 里 export 了它的密钥变量（如 `AZURE_OPENAI_API_KEY`）。同一个 Azure 资源上部署 `gpt-live-1.2` 和规划模型（默认 `gpt-6.1-terra`）。
2. 构建：`npm install && npm run make`，把 `out/` 下的 `Azure Live for Codex.app` 拖进“应用程序”。建议先运行一次 `scripts/setup-signing.sh`，重新构建后不会丢失系统授权。
3. 首次使用会请求：麦克风、屏幕与系统录音、辅助功能，以及第一次操作日历 / 备忘录 / 邮件 / 访达时的“控制”权限。
4. 左侧“项目”里选工作目录；右下角开始通话；Skydive 用快捷键开关（建议在设置里选 `Control+Option+Command+Space`，避开切换输入法的 `Control+Space`）。

## 开发和测试

```bash
npm install
npm run check                              # 类型检查 + 单元测试
npm run dev                                # 开发模式
npm run make                               # 打包 .app / .dmg（含 Swift 小助手）
npx tsx scripts/e2e-planner-fixture.mts    # 规划循环 + 真实模型，在后台操作测试应用，不打扰前台
node scripts/freefall-suite/run.mjs setup|run|teardown --in-my-account   # freefall 的 100 题（会改测试数据，见脚本说明）
```

其余端到端脚本、路由细节和组件说明：[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)。测试只动测试自己的数据，结束时关掉测试打开的应用，并删除测试新建的 Codex 线程。

## 已知限制

- 台前调度下，后台应用的窗口是缩略图，截不到画面；这时规划模型只看元素和屏幕上的文字。
- 交给 Codex 的任务每步约 5–14 秒（Codex 每轮的固定开销）。
- 连按两次 Esc 在任何应用里都会停下 Skydive（比如在计算器里连按 Esc 清屏）。
- 密码管理器窗口的涂黑只覆盖列出的桌面应用和系统密码对话框。
- Azure 上 GPT-Live 按时长计费（带视频约每分钟 $0.07），比规划模型贵得多。

## 文档

[`SPEC.md`](SPEC.md) 需求与决定 · [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) 架构与路由 · [`docs/FREEFALL-COMPARISON.md`](docs/FREEFALL-COMPARISON.md) 与 freefall 的对照 · [`docs/MODEL-CHOICE.md`](docs/MODEL-CHOICE.md) 模型选择 · [`docs/IMPLEMENTATION-STATUS.md`](docs/IMPLEMENTATION-STATUS.md) 实现状态 · [`CHANGELOG.md`](CHANGELOG.md)

实验过程写成了文章：[Computer Use 与 Browser Use 系列 11：自己做一个 Skydive](https://huqianghui.github.io/mindforge/wiki/#/doc/Notes%2FAI%2Fcomputer-use%2FComputer-Use%E4%B8%8EBrowser-Use%E7%B3%BB%E5%88%9711%EF%BC%9A%E8%87%AA%E5%B7%B1%E5%81%9A%E4%B8%80%E4%B8%AASkydive.md)。
