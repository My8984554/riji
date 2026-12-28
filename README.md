# 日迹 · Riji

> 高颜值、毫秒呼出、模块联动的 uTools 万年历 + 专注番茄钟 + 倒计时工具。

「日迹」把**万年历 / 节气调休**、**日历标记 + 专注热力图**、**番茄钟**与**短时倒计时 + 长时倒数日**收进一个窗口：苹果日历的克制排版，配日系极简手账的纸感与色彩，浅色 / 深色双主题实时跟随 uTools。所有数据保存在 uTools 本地数据库，支持云同步与 JSON 备份迁移。

## 核心功能亮点

- **万年历 / 节气 / 调休**：1901–2099 年完整农历、干支、节气、节日与法定节假日「休 / 班」徽标，6×7 月历在 800×600 附着窗内完整呈现。
- **日历标记 + 专注热力图**：每天可添加带颜色与 Emoji 的短标记；完成的番茄自动点亮日历上的翡翠绿 4 档热力底色，4 档深浅柔和且不遮挡公历 / 农历。
- **当日详情面板**：右侧面板聚合当日农历、假期、倒数日命中、标记列表与番茄专注时间轴，面板内部独立滚动。
- **番茄钟**：SVG 双环表盘进度动画，专注 / 短休 / 长休三模式，自定义本次时长、专注标签、正则指令冲突确认条；支持无边框迷你悬浮胶囊（置顶悬浮窗）。
- **短时多任务 + 长时倒数日**：3m / 5m / 15m / 30m 快捷胶囊与自定义分秒倒计时，多任务并行；倒数日支持每年循环、置顶显示，并可在日历上以小旗标提示。
- **快捷正则指令**：在 uTools 主输入框直接输入 `倒计时 15m 开会`、`番茄 25` 即刻开始计时。
- **uTools 云同步 + JSON 备份**：依托 uTools 数据库同步能力；设置内可一键导出 / 导入 JSON 备份，支持「合并导入」与二次确认的「覆盖导入」。

## uTools 快捷指令速查

| 输入 | 行为 |
| --- | --- |
| `日迹` / `日历` | 打开日迹并进入万年历视图 |
| `番茄钟` | 打开并进入番茄钟视图 |
| `倒计时` | 打开并进入短时倒计时视图 |
| `倒数日` | 打开并进入长时倒数日视图 |
| `倒计时 15m 开会` | 直接创建一个 15 分钟、名为「开会」的倒计时并开始 |
| `番茄 25` / `番茄 25 写作` | 直接开启一轮 25 分钟专注番茄钟（可追加专注标签，也支持 `番茄钟 25 分钟 写作`） |

> 正则指令完整写法以 `public/plugin.json` 内的 `cmds` 配置为准。

## 技术栈

- **React 19** + **TypeScript**（`strict` 严格模式）
- **Vite 8** + `@vitejs/plugin-react`
- **Tailwind CSS v4**（`@tailwindcss/vite` 零配置接入，`@theme` 语义化双主题 tokens + `@custom-variant dark` 跟随 `data-theme`）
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
4. 在 uTools 主输入框输入 `日迹`、`日历`、`番茄钟`、`倒计时`、`倒数日` 或正则指令即可体验；开发完成后在开发者工具中执行打包上架。

## 项目结构

```text
日迹/
├─ public/                 # uTools 插件声明、preload 桥接与迷你悬浮窗页面
├─ src/
│  ├─ components/          # TopBar / CalendarView / PomodoroView / CountdownHubView / SettingsModal
│  ├─ context/             # AppContext 全局状态与持久化流转
│  ├─ platform/            # 平台抽象层（uTools / 桌面端 / Web 回退）
│  ├─ services/            # 日历引擎、数据库适配、提示音
│  ├─ utils/               # 日期工具、快捷指令解析
│  ├─ main.css             # Tailwind CSS v4 入口与双主题 tokens
│  └─ App.tsx              # 应用壳层与主题同步
├─ LICENSE
└─ README.md
```

## Roadmap

- **v1.0（当前）**：uTools 插件版上线 —— 万年历、标记、专注热力图、番茄钟、短时倒计时、长时倒数日、云同步与 JSON 备份，全部以 Tailwind CSS v4 重构样式。
- **v2.0（规划）**：基于 **Rust + Tauri 2** 提供轻量跨平台桌面版（`.exe` / `.dmg`），复用现有 `src/platform/` 平台抽象层与同一套 React 界面，带来更低内存占用与系统级托盘 / 悬浮窗体验。

## License

[MIT](./LICENSE) © 2026
