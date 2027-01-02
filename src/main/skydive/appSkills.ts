// How each everyday app is used, for the model that picks the steps (silent acting) and for Codex: where things are,
// how a person finds a contact, sends, opens a cell. Each line was seen in the owner's apps (2026-12-24/25) unless it
// says otherwise; menus come from the app itself (alc-input "menus"), so commands are not listed here.
export interface AppSkill {
  /** Shown app names (English and Chinese, as macOS reports them). */
  names: string[];
  text: string;
}

export const APP_SKILLS: AppSkill[] = [
  {
    // Seen in Claude desktop (2027-01-02, daily-copilot-002): the deck it made stayed in its own outputs folder
    // (~/Library/Application Support/Claude*/local-agent-mode-sessions/…/outputs/), not where the person asked.
    names: ["Claude"],
    text: [
      "Claude：新对话 press New（侧栏收起时先 press Show sidebar）。提示词 type 到 Write your prompt to Claude，再 press Send message：这是给 Claude 的提示，不是发给人的消息。",
      "要 Claude 用别的应用里的资料（比如 Copilot 的回答）：先读出那段文字，把要点写进给 Claude 的提示里。",
      // Owner, 2027-01-02: Claude's skills belong in the making — a deck is prepared with /presentation-prep, then made with /pptx.
      // Owner, 2027-01-02: all three, by the request — made from what was given, prepared together, or quick.
      "让 Claude 做 PPT，按请求分三种：①给了内容、要做出来（默认）：一条提示先用 /presentation-prep，把目的、听众、页数、要点都写进去，并写明“不用逐步提问，直接给出大纲”，它给出大纲后再用 /pptx 做成文件；②用户说“帮我理一下 / 准备一下 / 讨论一下这个 PPT”：只用 /presentation-prep，它的提问不要替用户回答，用 say 把它问的告诉用户，然后停下；③用户说“快速 / 简单 / 直接做一个”：直接用 /pptx。在输入框 type /，会弹出技能列表，pick 那一项，再接着 type 要求。做文档、表格也先用对应的技能（/docx、/xlsx）。",
      "Claude 做 PPT、文档要一两分钟：wait，直到右侧出现那个文件的标签（Close tab 文件名）再继续。",
      "它做的文件在它自己的 outputs 文件夹，不在桌面。要放到桌面：在文件标签上 press Show in Finder，访达会打开那个文件夹；再 script finder.copy 把文件复制到 ~/Desktop。",
    ].join("\n"),
  },
  {
    names: ["Microsoft Teams", "Teams"],
    text: [
      "Teams：左侧应用栏有 Activity、Calendar、Calls、Chat 等，点一下切换页面。",
      "即时会议 Meet now 在 Calendar 页右上角（先 press Calendar，再 press Meet now）。",
      "找人或群（包括没聊过的）：press 搜索框 Search or ask Copilot，type 名字，pick 建议里的这个人；左侧列表里有的聊天直接 press 那一行（名字前带 Chat）。",
      "发消息：press 输入框 Type a message，type 内容，key return 发送（不要 press Send）。@某人：在输入框里 type @名字，再 pick 建议里的人。",
      "名字带 (You) 的聊天是用户自己。",
      "加入会议：Calendar 页里 press 那个会议，再 press Join；会议窗口里的 Mute、Share、Leave 等按钮按名字 press（会议中的按钮名称以名单为准）。",
    ].join(""),
  },
  {
    // Seen in Obsidian 1.16 (2026-12-31): with the Electron groups and file-tree rows listed (alc-input collect), a
    // row press opens a note in ~0.2 s; menu shortcuts read from the app (alc-input menus). The person's own vault,
    // diary folder and name format come from appProfile.ts.
    names: ["Obsidian"],
    text: [
      "Obsidian：名单里有左侧的 Files / Search / Bookmarks、New note、New folder、标签页，以及文件列表的每一行（文件夹和笔记，按名字 press 就打开或展开）；笔记正文在屏幕文字里。",
      "按名字或日期打开笔记：按键 cmd+o 打开快速切换，type 笔记名，按键 return；按内容找：按键 cmd+shift+f 全库搜索，type 关键词，点结果。",
      "日记在哪个文件夹、文件名是什么格式，看下面“用户的 Obsidian”那一句（今天、昨天的文件名已经算好），不要自己猜。",
      "在指定文件夹里新建笔记（包括日记）：按键 cmd+o，type 完整路径（例如 文件夹/文件名），按键 shift+return 按这个路径新建（新建的是空笔记，不套日记模板；今天的日记用左侧的 Open today's daily note，会套模板）；cmd+n 只会建在默认位置。",
      "在笔记末尾加内容：点进正文，按键 cmd+down 到末尾，按键 return 换行再 type。切换编辑 / 阅读：cmd+e。窗口标题是当前笔记名，用来确认打开的是哪一篇。",
    ].join(""),
  },
  {
    names: ["Microsoft Outlook", "Outlook"],
    text: [
      "Outlook：新建邮件 press New Mail（或菜单里的新建邮件），新窗口里有 To、Cc、Subject 和正文。",
      "收件人：press To，type 地址或名字，key return 选中；抄送同理用 Cc。附件用菜单里插入文件的命令。",
      "发送：press Send。回复 menu Message > Reply，全部回复 Message > Reply All，转发 Message > Forward（先选中那封邮件）。",
      "整理：移动 menu Message > Move > Choose Folder...；Flag 旗标、Mark as Read/Unread、Delete 按名单里的按钮；日历 menu View > Go To > Calendar。",
    ].join(""),
  },
  {
    names: ["Microsoft Word", "Word"],
    text: [
      "Word：功能优先用菜单命令（插入表格、批注、修订、样式、字体、段落都在菜单里）。",
      "在正文写字：press 正文区域（Page 1 content 之类），type 内容。改某一段：先用菜单里的查找定位，或 key 移动光标。",
      "插入表格：menu Insert > Table...，在对话框里填列数和行数再 press OK。",
      "标题样式：先把光标放在那一段（或全选），menu Format > Style...，在对话框里选 Heading 1（标题 1）再 press OK / Apply。",
      "修订：menu Tools > Track Changes > Highlight Changes...，在对话框里勾选 Track changes while editing 再 press OK。",
      "批注：menu Insert > Comment，type 批注内容，再 press Post comment（不按它批注不会添加）。",
      "对话框打开着时，先把它做完或 press Cancel，再做别的。",
    ].join(""),
  },
  {
    names: ["Microsoft Excel", "Excel"],
    text: [
      "Excel：跳到单元格或选中区域用 goto 步骤（goto A2、goto A1:B3），每个要写的单元格前都 goto 一次；然后 type 内容，key return 写入（下移）或 key tab（右移）。不要用名称框 name box（按下去光标进不去）。",
      "函数直接 type，如 =SUM(A2:A3)、=AVERAGE(B2:B3)。",
      "排序：goto A1:B3 选中区域，menu Data > Sort...；对话框里 choose 列名 in 「Sort by」后面那个下拉框（如 Sort by #2），choose Smallest to Largest（从小到大）或 Largest to Smallest（从大到小）in 顺序下拉框（名字是它现在的值，如 A to Z），再 press OK。",
      "筛选：menu Data > AutoFilter（再执行一次关闭）；清除筛选 Data > Clear Filters。透视表：选中区域后 menu Data > Summarize with PivotTable。",
      "插入行列：Insert > Rows / Insert > Columns；新工作表：Insert > Sheet > Insert Sheet；图表：Insert > Chart > Column 等；冻结窗格：Window > Freeze Panes。",
    ].join(""),
  },
  {
    names: ["Microsoft PowerPoint", "PowerPoint"],
    text: [
      "PowerPoint：新建幻灯片 menu Insert > New Slide；从当前页放映 Slide Show > Play from Current Slide，从头放映 Slide Show > Play from Start；图表 Insert > Chart > …。",
      "幻灯片里的标题框、正文框不在名单里，用键盘：key escape、key escape（取消选中），key tab 选中第 1 个框（标题），再 key tab 是第 2 个（正文）；选中后 key return 进入编辑，type 内容，key escape 退出编辑（框仍选中，再 key tab 到下一个）。正文多条要点：每条之间 key return。不要交给后台。",
      "放映中：下一页 / 上一页 / 结束放映由应用直接按键完成。",
    ].join(""),
  },
];

// Apple's own apps (freefall's suite, 2026-12-26). The planner's script actions do these exactly in one line.
APP_SKILLS.push(
  {
    names: ["Calendar", "日历"],
    text: "日历：加日程、改时间、改名、查日程一律用 script calendar.add / calendar.move / calendar.rename / calendar.find（不要在界面里点“+”或输入快速日程，那样常常输进了搜索框）。没说日历就不填 calendar。加完用 calendar.find 核对一次再 done。删除日程：选中后 press delete（会先问用户）。",
  },
  {
    names: ["Notes", "备忘录"],
    text: "Notes（备忘录）：优先用 script notes.add / notes.rename / notes.append。用界面时：新建：press New Note（或 menu File > New Note），新备忘录已经获得焦点，直接 type 标题，key return，再 type 正文；不要再 press 列表里的备忘录行（列表已经变了）。改标题：标题就是正文的第一行，没有单独的标题框——press 那条备忘录的行，再 focus 正文（textarea），press cmd+up 到开头，press shift+cmd+right 选中第一行，type 新标题（会替换选中的字）。往备忘录里加一行：focus 正文，press cmd+down 到末尾，press return，type 内容。",
  },
  {
    names: ["Finder", "访达"],
    text: "访达：优先用 script finder.newFolder / duplicate / copy / move / rename / open（路径以 ~/ 开头）。按类型整理（照片、PDF、截图）：先 script finder.list 看这个文件夹里有哪些文件，按扩展名挑出来（照片：jpg、jpeg、png、heic、gif），再每个文件一行 script finder.move；不要用访达的搜索框找。用界面时：复制一份：选中文件后 menu File > Duplicate；新建文件夹 menu File > New Folder，再 type 名字、key return；重命名：选中后 key return，type 新名字，key return；移到废纸篓 menu File > Move to Trash（要确认）。显示路径栏 View > Show Path Bar。",
  },
  {
    names: ["Safari"],
    text: "Safari：打开网页里的链接：press 页面里那个链接的名字；填表：press 输入框再 type；网址栏：menu File > Open Location…，type 网址，key return。返回上一页：press cmd+[；Back 按钮是灰的（这个标签页没有上一页）而上一页在别的标签页里时，上一页就是那个标签页：press ctrl+shift+tab 切过去，看网址确认。",
  },
);

APP_SKILLS.push({
  names: ["Mail", "邮件"],
  text: "邮件：加旗标、标为已读 / 未读、移到某个邮箱用 script mail.flag / mail.read / mail.move（按主题找信）。回复：script mail.reply（按主题找信，写好正文，存成草稿并打开回复窗口，不发送）；要发送时再 press 回复窗口里的 Send（会先问用户）。转发、新邮件用界面：选中那封信，menu Message > Forward / File > New Message，填好收件人和正文；发送会先问用户。",
});

export function skillFor(app: string | null | undefined): string {
  if (!app) return "";
  const a = app.toLowerCase();
  return APP_SKILLS.find((s) => s.names.some((n) => a === n.toLowerCase() || a.includes(n.toLowerCase())))?.text ?? "";
}
