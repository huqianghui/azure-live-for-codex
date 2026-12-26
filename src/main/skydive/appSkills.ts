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
    names: ["Microsoft Outlook", "Outlook"],
    text: [
      "Outlook：新建邮件 press New Mail（或菜单里的新建邮件），新窗口里有 To、Cc、Subject 和正文。",
      "收件人：press To，type 地址或名字，key return 选中；抄送同理用 Cc。附件用菜单里插入文件的命令。",
      "发送：press Send。回复 Reply、全部回复 Reply All、转发 Forward 都在打开的邮件上方。",
      "整理：Flag 旗标、Mark as Read/Unread、Move 移动、Delete 删除；日历在左侧 Calendar。",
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
      "Excel：跳到单元格：press 名称框 name box，type 地址（如 A1），key return；然后 type 内容，key return 写入并下移。",
      "函数直接 type，如 =SUM(A2:A3)。排序、筛选、插入行列、图表、数据透视表优先用菜单命令。",
    ].join(""),
  },
  {
    names: ["Microsoft PowerPoint", "PowerPoint"],
    text: [
      "PowerPoint：新建幻灯片、版式、插入图片、放映都在菜单命令里。",
      "在幻灯片标题或正文写字：press 那个占位框，type 内容。放映中翻页：key return 或 key escape 结束。",
    ].join(""),
  },
];

export function skillFor(app: string | null | undefined): string {
  if (!app) return "";
  const a = app.toLowerCase();
  return APP_SKILLS.find((s) => s.names.some((n) => a === n.toLowerCase() || a.includes(n.toLowerCase())))?.text ?? "";
}
