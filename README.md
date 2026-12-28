# 日迹 · Riji

> 高颜值、毫秒呼出、AI MCP 原生接入的 uTools 时间与专注伴侣 —— 万年历黄历、待办清单、番茄钟白噪音、多任务倒计时与农历/发薪倒数日五合一。

「日迹」把**待办清单**、**万年历 / 黄历宜忌 / 节气休班**、**专注热力图**、**番茄专注 + 离线白噪音**、**多任务短时倒计时**与**倒数纪念日**收进一个清爽克制的窗口：左侧 54px 极简窄图标栏 + 纯白大留白画布，支持浅色 / 深色双主题实时跟随 uTools，以及**克莱因蓝 / 翡翠森绿 / 珊瑚落日 / 极简石墨** 4 套强调色一键换肤（含无边框迷你悬浮胶囊同步变色）。所有数据保存在 `utools.db`，支持多端云同步、JSON 备份迁移与原生 AI MCP 协议。

## 核心功能亮点

- **待办清单（首页首位）**：今日 / 最近 7 天 / 全部 / 已完成四档筛选，支持即时搜索、逾期待办**一键全部顺延到今天**、完成打勾动效与轻音效、一键「以此待办开启番茄专注」；双击万年历任意日期或待办空白区即弹出快捷待办卡片。
- **自然语言待办**：在 uTools 主输入框输入 `待办 明天 下午评审`、`todo 周五 交周报`、`记事 1月15日 体检`，自动解析相对日期、星期、月日与完整日期并写入对应日期。
- **全宽万年历 / 黄历宜忌 / 节气调休**：1901–2099 年完整农历、干支、节气、传统节日、法定节假日「休 / 班」与传统黄历**「宜 / 忌」**；支持**年 / 月 / 日三视图**自由切换、苹果风吸附滚轮日期选择器、滚轮方向性切月/切年与毛玻璃月份浮标、任意两日期间隔计算。
- **悬停左右双浮卡 + 双栏详情弹窗 + 右键菜单**：月历常驻 100% 全宽不挤压；鼠标悬停任意日期智能避边弹出**左黄历宜忌 + 右当日 Todo 清单**双磨砂浮卡；单击弹出居中双栏详情弹窗；右键直达「快速记待办 / 设为倒数纪念日 / 计算距今天数 / 开启番茄专注」。
- **日历标记 + 专注热力图**：每格单行清爽呈现待办胶囊与 `+N` 角标；完成的番茄自动点亮翡翠绿 4 档专注热力底色，一眼看清整月自律轨迹。
- **番茄专注 + 0KB 离线白噪音 + 灵动悬浮胶囊**：左右双栏极简布局（支持一键收起进入纯净专注模式），96 刻度放射圆环表盘 + 流动呼吸光晕 + 专注完成微粒子礼花；内置柔雨声 / 粉红噪音 / 轻柔微风纯 Web Audio 离线白噪音；隐藏主窗时自动在屏幕角落浮出无边框置顶迷你悬浮胶囊（记忆拖动位置，关闭按钮清晰可点，后台保活防回收）。
- **多任务短时倒计时**：3m / 5m / 15m / 30m 快捷一键启动 + 自定义分秒多任务并行卡片，支持暂停、重置与独立悬浮提醒。
- **倒数纪念日（4 种循环）+ 下个法定假期自动卡**：大留白纯白画廊卡片，首位自动展示离今天最近的国务院法定假期；支持 **不循环 / 每月（发薪日） / 每年公历 / 每年农历（农历生日精准换算）** 与智能「天 / 月+天 / 周+天」展示。
- **uTools 深度原生集成**：支持 `onMainPush` 搜索框免回车动态预览今日状态、顶部原生子输入框（`setSubInput`）全局快搜待办/倒数日与日期直跳、正则指令直达、`utools.db` 云同步与一键 JSON 合并/覆盖备份。
- **uTools 8.0+ 原生 AI / MCP 集成**：内置 5 个标准化 MCP Tool，支持 Claude Code、Codex、WorkBuddy 等外部大模型直接增删查改「日迹」待办与倒数日。

## uTools 快捷指令速查

| 输入 | 行为 |
| --- | --- |
| `日迹` / `日历` / `万年历` / `黄历` / `农历` | 打开日迹万年历；uTools 搜索框动态预览今日农历、待办/番茄数与下个法定假期 |
| `待办` / `待办事项` / `日程` / `清单` / `todo` | 打开日迹待办清单首页 |
| `待办 明天 下午评审` / `todo 周五 交周报` | 自动解析自然语言日期并创建待办 |
| `番茄钟` / `番茄专注` / `专注` / `白噪音` / `pomodoro` | 打开番茄专注视图 |
| `番茄 25` / `番茄 45 写作` | 直接开启指定分钟与标签的番茄专注 |
| `倒计时` / `计时器` / `闹钟` / `timer` | 打开多任务短时倒计时视图 |
| `倒计时 15m 开会` / `timer 90s` | 直接创建并启动对应倒计时 |
| `倒数日` / `纪念日` / `倒数纪念日` / `放假倒计时` / `发薪日` | 打开倒数纪念日视图 |

> 正则指令完整写法以 `public/plugin.json` 内的 `cmds` 配置为准；自然语言待办支持 `今天 / 明天 / 后天 / 大后天`、`周X / 下周X`、`X月X日` 与 `YYYY-MM-DD`。

## AI / MCP 集成

「日迹」通过 uTools 内置 MCP Server 向外部 AI Agent（如 Claude Code、Codex、WorkBuddy）暴露 5 个 MCP Tool，工具声明位于 `public/plugin.json` 的 `tools` 字段，执行逻辑位于 `src/services/mcpTools.ts`，并在 `src/main.tsx` 启动时通过 `utools.registerTool()` 注册。

| 工具名 | 说明 | 主要参数 |
| --- | --- | --- |
| `add_todo` | 在指定日期（默认今天）新增一条待办 | `title`（必填）、`date`、`note`、`emoji`、`color` |
| `list_todos` | 按日期、日期区间、完成状态或关键词筛选待办 | `date`、`startDate`、`endDate`、`status`、`keyword` |
| `complete_todo` | 按 id 或标题标记待办完成 / 取消完成 | `id` / `title`、`date`、`done` |
| `delete_todo` | 按 id 与可选日期删除待办 | `id`（必填）、`date` |
| `add_countdown` | 创建倒数日 / 纪念日，支持每年公历与农历循环 | `title`（必填）、`targetDate`、`repeatType`、`lunarMonth`、`lunarDay`、`emoji`、`pinned` |

### 开启步骤

1. 在 uTools 中安装并启用「日迹」插件应用。
2. 打开「uTools 设置 → AI 设置 → MCP 服务」，开启本地 MCP 服务。
3. 将 uTools MCP Server 地址配置到你的 AI Agent（如 Claude Code、Codex）后，即可发现并调用上述 5 个工具；调用时会自动启动「日迹」并注册工具处理器。

## 快捷键速查

| 快捷键 | 作用范围 | 行为 |
| --- | --- | --- |
| `Cmd/Ctrl + 1~5` | 全局 | 切换一级页面：待办 / 万年历 / 番茄专注 / 短时倒计时 / 倒数纪念日 |
| `Cmd/Ctrl + ,` | 全局 | 打开 / 关闭设置与备份面板 |
| `Space` | 番茄专注 | 开始 / 暂停当前计时（输入框或弹窗聚焦时不触发） |
| `←` / `→` / `↑` / `↓` | 万年历 | 前后移动一天 / 一周 |
| `PageUp` / `PageDown` | 万年历 | 切换上一周期 / 下一周期（年 / 月 / 日随当前视图） |
| `T` | 万年历 | 一键回到今天 |
| `Esc` | 全局 / 万年历 | 关闭弹窗、滚轮选择器、退出算间隔或关闭当日详情抽屉 |
| 鼠标滚轮 | 万年历 / 滚轮选择器 | 月视图切月、年视图切年；选择器内逐列滚动选年 / 选月 / 选日 |
| 双击日期 | 万年历 / 年视图 | 弹出快捷待办卡片，立即记录该日待办 |

## 技术栈

- **React 19** + **TypeScript**（`strict` 严格模式）
- **Vite 8** + `@vitejs/plugin-react`
- **Tailwind CSS v4**（`@tailwindcss/vite` 零配置接入，`@theme` 语义化双主题 + 4 套强调色 tokens，`@custom-variant dark` 跟随 `data-theme`，`data-accent` 实时换肤）
- **lunar-javascript**（农历、干支、节气、节日与节假日数据）
- **lucide-react**（线性图标）
- **uTools 插件运行时**：`public/plugin.json`、`public/preload.js`、`public/float.html`、`public/float_preload.js`

## 本地开发与打包

```bash
# 1. 安装依赖
npm install

# 2. 启动 Vite 开发服务器（浏览器内预览 UI）
npm run dev

# 3. 严格类型检查
npm run typecheck

# 4. 生产构建（产物位于 dist/）
npm run build
```

### 导入 uTools 开发者工具

1. 执行 `npm run build`，确认 `dist/` 中包含 `plugin.json`、`index.html`、`preload.js`、`float.html`、`float_preload.js`、`logo.png` 与 `assets/`。
2. 打开 [uTools 开发者工具](https://u.tools/docs/developer/welcome.html)，选择**接入插件应用**。
3. 选择 `dist/plugin.json`（若需长期调试，也可将项目 `public/plugin.json` 指向构建产物，或直接将 `dist` 作为插件目录接入）。
4. 在 uTools 主输入框输入 `日迹`、`待办`、`日历`、`番茄钟`、`倒计时`、`倒数日` 或正则 / 自然语言指令即可体验；开发完成后在开发者工具中执行打包上架。

## 项目结构

```text
日迹/
├─ public/                 # uTools 插件声明、preload 桥接与迷你悬浮窗页面
│  ├─ plugin.json          # features / cmds / mainPush 声明
│  ├─ preload.js           # uTools API 桥接
│  ├─ float.html           # 迷你悬浮胶囊页面
│  └─ float_preload.js
├─ src/
│  ├─ components/          # SideRail / SettingsModal / CompactDetachBar / QuickTodoModal
│  │  ├─ TodoView/         # 待办清单（首页首位）
│  │  ├─ CalendarView/     # index / YearView / DayView / DayDetailPanel / WheelDatePicker
│  │  ├─ PomodoroView/     # 番茄专注 + 环境白噪音
│  │  ├─ TimerView/        # 短时倒计时
│  │  └─ CountdownView/    # 倒数纪念日
│  ├─ context/             # AppContext 全局状态、持久化流转与 onMainPush 预览
│  ├─ platform/            # 平台抽象层（uTools / 桌面端 / Web 回退）
│  ├─ services/            # calendarEngine 日历引擎、db 数据库适配、sound 提示音与白噪音
│  ├─ types/               # riji.ts 全局类型定义
│  ├─ utils/               # date 日期工具、commandParser 快捷指令与自然语言解析
│  ├─ main.css             # Tailwind CSS v4 入口、双主题与 4 套强调色 tokens
│  └─ App.tsx              # 应用壳层、主题同步与全局快捷键
├─ LICENSE
└─ README.md
```

## Roadmap

- **v1.0（当前）**：uTools 插件版上线 —— 待办清单与自然语言待办、万年历年 / 月 / 日三视图、滚轮日期选择器、日历标记与专注热力图、番茄专注与白噪音、短时倒计时、长时倒数日与下个法定假期、4 套主题换肤、onMainPush 动态预览、云同步与 JSON 备份。
- **v2.0（规划）**：基于 **Rust + Tauri 2** 提供轻量跨平台桌面版（`.exe` / `.dmg`），复用现有 `src/platform/` 平台抽象层与同一套 React 界面，带来更低内存占用与系统级托盘 / 悬浮窗体验。

## License

[MIT](./LICENSE) © 2026
