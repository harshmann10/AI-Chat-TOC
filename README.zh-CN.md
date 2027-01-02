<p align="center">
  <img src="./img.png" width="96" height="96" alt="AI Chat TOC Logo" style="border-radius: 20%;" />
</p>

<h1 align="center">AI Chat TOC</h1>

<p align="center">
  <strong>用轻量、实时的目录侧边栏轻松浏览长篇 AI 对话。</strong><br>
  支持 <strong>ChatGPT</strong>、<strong>Claude</strong>、<strong>Gemini</strong> 和 <strong>Grok</strong>。
</p>

<p align="center">
  <a href="./README.md">English</a> &nbsp;|&nbsp; <strong>简体中文</strong>
</p>

<p align="center">
  <a href="https://github.com/harshmann10/AI-Chat-TOC/releases/latest"><img src="https://img.shields.io/github/v/release/harshmann10/AI-Chat-TOC?color=3b82f6&style=flat-square" alt="Version" /></a>
  <a href="https://chromewebstore.google.com/detail/ai-chat-toc/ainbhafdpkbgbkcomkhkilokelolnnpn?utm_source=github.com&amp;utm_medium=readme"><img src="https://img.shields.io/chrome-web-store/users/ainbhafdpkbgbkcomkhkilokelolnnpn?style=flat-square&color=4285F4&logo=googlechrome&logoColor=white&label=Chrome" alt="Chrome Web Store" /></a>
  <a href="https://addons.mozilla.org/firefox/addon/ai-chat-toc/?utm_source=github.com&amp;utm_medium=readme"><img src="https://img.shields.io/amo/users/ai-chat-toc?style=flat-square&color=FF7139&logo=firefox&logoColor=white&label=Firefox" alt="Firefox" /></a>
  <a href="https://microsoftedge.microsoft.com/addons/detail/ai-chat-toc/ciclciocehhjmkknjhnpaaligmffmpcb?utm_source=github.com&amp;utm_medium=readme"><img src="https://img.shields.io/badge/dynamic/xml?url=https%3A%2F%2Fbadgen.net%2Fedge-addons%2Fusers%2Fciclciocehhjmkknjhnpaaligmffmpcb&query=%2F%2F*%5Blocal-name()%3D'text'%5D%5Blast()%5D&label=Edge&style=flat-square&color=0078D7" alt="Edge Add-ons" /></a>
  <a href="https://github.com/harshmann10/AI-Chat-TOC/stargazers"><img src="https://img.shields.io/github/stars/harshmann10/AI-Chat-TOC?style=flat-square&color=blue" alt="GitHub Stars" /></a>
  <a href="https://opensource.org/licenses/MIT"><img src="https://img.shields.io/badge/License-MIT-green.svg?style=flat-square" alt="License: MIT" /></a>
  <a href="https://github.com/sponsors/harshmann10"><img src="https://img.shields.io/badge/Sponsor-%E2%9D%A4-ea4aaa?style=flat-square&logo=githubsponsors&logoColor=white" alt="Sponsor" /></a>
</p>

<p align="center">
  <a href="https://ai-chat-toc.pages.dev/"><strong>官网与在线演示</strong></a> &nbsp;•&nbsp;
  <a href="https://ai-chat-toc.pages.dev/docs/">文档</a> &nbsp;•&nbsp;
  <a href="https://ai-chat-toc.pages.dev/privacy/">隐私政策</a> &nbsp;•&nbsp;
  <a href="https://ai-chat-toc.pages.dev/changelog/">更新日志</a>
</p>

<p align="center">
  <a href="#-截图预览">截图</a> &nbsp;•&nbsp;
  <a href="#-支持平台">平台</a> &nbsp;•&nbsp;
  <a href="#-核心功能">功能</a> &nbsp;•&nbsp;
  <a href="#-安装方式">安装</a> &nbsp;•&nbsp;
  <a href="#%EF%B8%8F-快捷键">快捷键</a> &nbsp;•&nbsp;
  <a href="#-导出选项">导出</a> &nbsp;•&nbsp;
  <a href="#-多语言">语言</a> &nbsp;•&nbsp;
  <a href="#-支持与赞助">赞助</a>
</p>

---

## 📸 截图预览

<p align="center">
  <img src="./screenshots/01-hero-outline.png" alt="AI Chat TOC 实时对话目录" width="100%" />
</p>

<table>
  <tr>
    <td width="50%" align="center">
      <img src="./screenshots/02-sticky-answers.png" alt="贴边停靠模式" width="100%" /><br />
      <sub><strong>贴边 / 停靠模式</strong></sub>
    </td>
    <td width="50%" align="center">
      <img src="./screenshots/03-search-export.png" alt="实时搜索与一键导出" width="100%" /><br />
      <sub><strong>实时搜索与一键导出</strong></sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="./screenshots/04-themes-popup.png" alt="自定义主题与深色模式" width="100%" /><br />
      <sub><strong>自定义主题与深色模式</strong></sub>
    </td>
    <td width="50%" align="center">
      <img src="./screenshots/05-all-platforms.png" alt="支持四大主流 AI 平台" width="100%" /><br />
      <sub><strong>多平台支持（ChatGPT、Claude、Gemini、Grok）</strong></sub>
    </td>
  </tr>
</table>

---

## 🌐 支持平台

| 平台 | 网址 | 默认强调色 | 状态 |
| :--- | :--- | :--- | :--- |
| **ChatGPT** | `chatgpt.com` | 翡翠绿 (`#10a37f`) | ✅ 完全支持（虚拟滚动、历史分页与无关方向滚动） |
| **Claude** | `claude.ai` | 日落橙 (`#ea580c`) | ✅ 完全支持（虚拟滚动与 LRU 本地缓存） |
| **Gemini** | `gemini.google.com` | 宝石蓝 (`#4285f4`) | ✅ 完全支持（同时支持 Angular 与新版 React UI） |
| **Grok** | `grok.com` | 岩灰 (`#0f172a` / `#f8fafc`) | ✅ 完全支持（虚拟滚动与 LRU 本地缓存） |

---

## ✨ 核心功能

- **精准目录与远距离跳转**：列出全部提问并支持一键跳转与落地高亮；支持 ChatGPT 虚拟列表与历史分页加载。
- **贴边 / 停靠模式与可拖动抽屉标签**：点击固定按钮或按 <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>D</kbd> 固定到屏幕左右边缘；按 <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>F</kbd> 收起为侧边细条拉手，拉手支持上下拖动调整位置（按站点记住），隐藏/展开状态跨对话与平台同步记忆。
- **滚动高亮（当前位置指示）**：阅读对话时自动高亮当前所在提问条目（`.toc-active`）。
- **本地 LRU 大纲缓存**：ChatGPT、Claude、Grok 对话大纲本地缓存，刷新即开（最多 50 个对话），弹窗内可随时查看占用与一键清除。
- **实时搜索与 AI 回答预览**：支持按提问与回答内容实时筛选并显示匹配计数（如 `3 / 15 条提问`）。
- **主题定制与跟随系统**：支持浅色 / 深色 / 跟随系统（实时响应系统切换），内置 7 套配色与内联自定义 `#HEX` 取色器。
- **快捷导出**：支持复制或下载纯文本（`.txt`）与 Markdown（`.md`）。

---

## 🆕 v2.1 更新内容

- **📌 停靠抽屉与可拖动拉手** — 停靠模式下可按 <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>F</kbd> 或点击标题栏箭头收起为边缘拉手，支持上下拖动定位并在跨对话、跨网站间记忆隐藏状态；<kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>D</kbd> 取消固定时保留标题栏固定按钮。
- **📍 滚动同步高亮** — 自动高亮当前视图中的提问条目。
- **🌐 平台全面升级** — 重构 **Grok** 与 **Claude** 提取及虚拟滚动并启用 LRU 缓存；**Gemini** 同时兼容旧版 Angular 与新版 React 界面并支持分批加载；聚焦四大主力平台。
- **🌓 实时系统主题与多语言** — 自动跟随系统深浅色切换；新增 **English** 与 **简体中文 (`zh_CN`)** 界面本地化。

---

## 📥 安装方式

- [Chrome 网上应用店](https://chromewebstore.google.com/detail/ai-chat-toc/ainbhafdpkbgbkcomkhkilokelolnnpn?utm_source=github.com&utm_medium=readme)
- [Firefox 附加组件](https://addons.mozilla.org/firefox/addon/ai-chat-toc/?utm_source=github.com&utm_medium=readme)
- [Microsoft Edge 加载项](https://microsoftedge.microsoft.com/addons/detail/ai-chat-toc/ciclciocehhjmkknjhnpaaligmffmpcb?utm_source=github.com&utm_medium=readme)
- 或前往 [GitHub Releases](https://github.com/harshmann10/AI-Chat-TOC/releases) 下载 `chrome.zip` / `firefox.zip` 手动加载。

---

## ⌨️ 快捷键

| 操作 | Windows / Linux | macOS | 可自定义 |
| :--- | :--- | :--- | :--- |
| **切换目录显示** | <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>F</kbd> | <kbd>Control</kbd> + <kbd>Shift</kbd> + <kbd>F</kbd> | ✅ 是 |
| **切换停靠模式** | <kbd>Alt</kbd> + <kbd>Shift</kbd> + <kbd>D</kbd> | <kbd>Option</kbd> + <kbd>Shift</kbd> + <kbd>D</kbd> | ✅ 是 |
| **清除搜索 / 关闭菜单** | <kbd>Escape</kbd> | <kbd>Escape</kbd> | — |

可在 `chrome://extensions/shortcuts`（Chrome / Edge）或 `about:addons` → 管理扩展快捷键（Firefox）中自定义。

---

## 📤 导出选项

点击目录标题栏导出按钮（**↓**）即可：
- 复制为纯文本 / Markdown
- 下载为 `.txt` / `.md`

---

## 🌍 多语言

扩展界面自动跟随浏览器语言：
- **English (`en`)** — [README.md](./README.md)
- **简体中文 (`zh_CN`)** — [README.zh-CN.md](./README.zh-CN.md)

---

## 🔒 隐私与权限

- **100% 本地运行**：无外部服务器、无统计追踪、无数据上报。
- **`storage` 权限**：仅用于保存主题/布局偏好及可选本地 LRU 目录缓存（`toc_chat_*`，弹窗内可随时清除）。
- **网站权限**：仅限 `chatgpt.com`、`gemini.google.com`、`claude.ai` 和 `grok.com`。

---

## ❓ 常见问题

- **安装或更新后未显示目录？** 请刷新一次已打开的 AI 对话标签页；新建空白对话会在发出第一条提问后自动显示。
- **快捷键无响应或与浏览器冲突？** 请先点击页面空白处，或在 `chrome://extensions/shortcuts`（Chrome / Edge）/ `about:addons` → 管理扩展快捷键（Firefox）中重新绑定。
- **停靠模式下能否先隐藏而不取消固定？** 可以，按 <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>F</kbd> 或点击标题栏箭头即可收起为可上下拖动的边缘拉手。

---

## 📄 开源协议

基于 [MIT License](LICENSE) 开源。

---

## 💖 支持与赞助

如果 **AI Chat TOC** 对你有帮助，欢迎通过 [GitHub Sponsors](https://github.com/sponsors/harshmann10) 支持后续维护与新平台适配！
