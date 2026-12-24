<div align="center">
  <img src="icon.svg" alt="写作面板系统" width="96" height="96">
  <h1>写作面板系统 · WritingPanelSystem</h1>
  <p><strong>免费 · 开源 · 自由的写作软件</strong></p>

[![GitHub license](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![GitHub release](https://img.shields.io/badge/release-v1.15.4-brightgreen.svg)](https://github.com/likeweixue/Writingpanelsystem/releases)
[![Electron](https://img.shields.io/badge/Electron-28.0.0-47848f.svg)](https://electronjs.org)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)

</div>

**写作面板系统**是一款面向小说作者的桌面写作软件，基于 Electron + 原生 HTML/CSS/JS 构建。数据全部保存在本地，不联网也能完整写作；内置大纲、角色、设定、时间线、关系图、无边记、笔记、词典、画师等创作工具，覆盖从灵感到成稿的全流程。

---

## 📸 界面预览

<div align="center">
  <img src="https://img.seedvault.cn/i/2026/06/21/QQ20260621-1523476a3791b06542a264.png" alt="主界面" width="32%">
  <img src="https://img.seedvault.cn/i/2026/06/21/QQ20260621-1526266a37923650b0f264.png" alt="写作界面" width="32%">
  <img src="https://img.seedvault.cn/i/2026/06/21/d2ee4e3a75282b003cdc56d6da289d2b6a378cdd82e44264.png" alt="自定义背景" width="32%">
</div>

---

## ✨ 功能亮点

### 📖 书籍管理
- 多书籍 + 分组管理，封面图片上传（自动压缩）
- 立体书封面与书脊，首页可拖动滑条调整封面大小
- 回收站软删除，可恢复 / 永久删除
- 稿费设置（每千字稿费 + 目标字数），实时显示本章 / 全书稿费

### ✍️ 写作编辑器
- 富文本编辑，自动保存（防抖），历史记录撤销 / 恢复
- 章节树：拖拽排序、右键菜单（重命名 / 移动 / 双开 / 删除）、未保存状态灯
- 章节行悬停切换「字数 ↔ 操作按钮」，不占额外空间
- 双栏对照、备忘录、闭关模式
- 可拖拽的书写网格线（实线 / 虚线 / 点线），线高随字号与行高变化

### 🪟 双开阅读
- 右侧工具栏「双开」或章节右键「双开」，小窗显示「左侧目录 + 右侧正文」，写当前章时可随时翻阅其他章节
- 支持标签页、独立面板、页面内浮窗三种形态

### 🛠️ 十大写作工具（三种形态）
每个工具都支持：**侧边栏小窗** · **标签页** · **独立面板**

| 工具 | 功能 |
|------|------|
| 📋 大纲 | 树形目录 + 横轴导图 / 纵轴导图 / 鱼骨图，目录与图形可拖拽分栏 |
| ⏱️ 时间线 | 按时代分类的事件线 |
| 👥 角色 | 角色目录 + 详细设定模板 |
| ⚙️ 设定 | 世界观 / 修炼 / 地理 / 法宝等 |
| 🔗 关系图 | Canvas 关系图，滚轮缩放、空格拖拽平移、拖拽连线 |
| 📝 无边记 | 卡片白板，可缩放卡片、卡片之间连箭头 |
| ✏️ 起名 | 随机生成人名 / 地名，支持收藏 |
| 🎨 画师 | 调用 OpenAI 兼容接口做「文生图」与角色外貌描写 |
| 📓 笔记 | 灵感记录，分类管理 |
| 📚 词典 | 词条管理，支持 CSV 导入导出 |

> 面板保存按钮统一为「已保存 / 未保存」状态灯：绿点常亮表示已落盘，红灯闪烁提示未保存。

### 🔗 超链接系统
- **章节链接**：`[[第一章]]` 跳转到对应章节
- **词典链接**：`[[御剑境]]` 打开词典并选中词条
- **锚点链接**：`[[#伏笔1]]` 跳转到锚点位置
- 可视化插入链接对话框；`Ctrl+Shift+L` 插入链接，`Ctrl+Shift+A` 添加锚点

### 🖱️ 右键菜单
选中文字后右键：剪切 / 复制 / 粘贴 / 全选、标记颜色（9 种预设 + 自定义）、插入链接、从选中文字新建章节 / 角色 / 设定 / 词条、全书搜索、字数统计。

### 🔍 查找替换
支持当前章节与全书，正则表达式、区分大小写、全字匹配，带匹配统计与预览。

### 📤 导入导出
- 导入：TXT（自动分章）、图片（自动压缩）
- 导出：TXT / DOCX（单章或全书），全书按「书名 / 分卷 / 章节」打包 ZIP

### 🎨 主题系统
- 5 种预设主题：默认白 · 护眼绿 · 经典黄 · 暗夜黑 · Open 圆润
- 自定义背景图片 + 透明度调节，面板自动毛玻璃透明
- 全局文字颜色、自定义 CSS

### ⌨️ 快捷键
| 快捷键 | 功能 |
|--------|------|
| `Ctrl+N` | 新建书籍 |
| `Ctrl+W` | 关闭标签页 |
| `Ctrl+Tab` | 切换标签页 |
| `Ctrl+S` | 保存章节 |
| `Ctrl+F` | 查找替换 |
| `Ctrl+Z` / `Ctrl+Y` | 撤销 / 恢复 |
| `Ctrl+Shift+O/T/R/E/G/W/N/M/D` | 快速打开工具 |
| `Ctrl+/` | 快捷键帮助 |
| `F11` | 全屏 |

---

## 🚀 快速开始

### 下载安装包（推荐）

前往 [Releases](https://github.com/likeweixue/Writingpanelsystem/releases) 下载对应平台安装包：

| 平台 | 文件 |
|------|------|
| Windows | `WritingPanelSystem.Setup.<版本>.exe` |
| macOS（Intel） | `WritingPanelSystem-<版本>.dmg` |
| macOS（Apple Silicon） | `WritingPanelSystem-<版本>-arm64.dmg` |

### 从源码运行

```bash
# 克隆项目
git clone https://github.com/likeweixue/Writingpanelsystem.git
cd Writingpanelsystem

# 安装依赖
npm install

# 启动应用
npm start
```

### 打包应用

```bash
# Windows
npm run build-win

# macOS
npm run build-mac
```

---

## 🗂️ 项目结构

```
Writingpanelsystem/
├── index.html          # 主界面入口
├── main.js             # Electron 主进程
├── preload.js          # 预加载脚本（安全 API）
├── package.json        # 项目配置
├── icon.svg            # 应用图标
├── css/
│   └── style.css       # 主样式表
├── js/                 # JavaScript 模块
│   ├── app.js          # 应用主入口
│   ├── data.js         # 数据模型
│   ├── books.js        # 书籍管理 / 编辑器 / 双开
│   ├── toolbar.js      # 工具栏功能
│   ├── outline.js      # 大纲工具
│   ├── characters.js   # 角色工具
│   ├── setting.js      # 设定工具
│   ├── timeline.js     # 时间线工具
│   ├── relation.js     # 关系图工具
│   ├── whiteboard.js   # 无边记工具
│   ├── namegen.js      # 起名工具
│   ├── painter.js      # 画师（AI 文生图 / 外貌描写）
│   ├── notes.js        # 笔记工具
│   ├── dictionary.js   # 词典工具
│   ├── links.js        # 超链接系统
│   └── contextmenu.js  # 右键菜单
├── themes/             # 主题样式
│   ├── default.css
│   ├── eye.css
│   ├── warm.css
│   ├── dark.css
│   └── open.css
└── icons/              # 图标资源
```

---

## 🔒 数据说明

- 所有书籍、章节、大纲、设定等数据保存在本机（localStorage / 本地文件），不上传服务器。
- 画师功能需要自行填写第三方 API 地址与 Key，仅在你点击生成时向该接口发起请求。
- 建议定期使用「导出 / 备份」功能保存一份副本。

---

## 🤝 社区与致谢

- 社区 QQ 群：**1095036654**
- 感谢以下作者的支持与反馈：风吹屁屁凉 · 泽墨川 · 长兮常相忆 · 岚音，以及所有读者和作者朋友

欢迎提交 Issue 与 PR，一起把写作面板打磨得更好用。

---

## 💡 寄语

> “想法一开始并不是完美的，没有人一开始就会，都是在做的过程中不断遇到与解决问题，我们要做的是迈出第一步。所以，开始书写故事吧！”

—— 马克·扎克伯格

**开始书写你的故事吧！**