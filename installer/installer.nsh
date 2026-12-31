; ============================================================
; 写作面板系统 —— 安装引导（electron-builder NSIS 自定义页面）
;
; 页面顺序：
;   1. 介绍        （customWelcomePage 里插入的第 1 页）
;   2. MIT 许可证  （customWelcomePage 里插入的第 2 页）
;   3. 安装位置    （由 allowToChangeInstallationDirectory 提供）
;   4. 备份位置    （customPageAfterChangeDir）
;   5. 安装 / 完成
;
; 注意：这里的 Function 是在 include 时立即编译的，那时 MUI2 可能还没
; 被 electron-builder 引入，所以不能在这里用 MUI_HEADER_TEXT 之类的 MUI 宏，
; 页面标题改成自绘的 label。
;
; 备份位置会写到 %APPDATA%\WritingPanelSystem\installer-backup-path.txt，
; 首次启动时 preload.js 读取它作为默认备份目录。
; ============================================================

!include "nsDialogs.nsh"
!include "LogicLib.nsh"



; 安装前先准备好默认备份目录（用户没改就落到「我的文档」）
!macro customInit
  StrCpy $WpsBackupDir "$DOCUMENTS\写作面板系统备份"
!macroend

!macro customWelcomePage
  Page custom WpsIntroPageCreate WpsIntroPageLeave
  Page custom WpsLicensePageCreate WpsLicensePageLeave
!macroend

; ---------- 第 4 页：备份位置 ----------
!macro customPageAfterChangeDir
  Page custom WpsBackupPageCreate WpsBackupPageLeave
!macroend

; electron-builder 会先带 -DBUILD_UNINSTALLER 编一遍卸载器，
; 那一次不会插入上面这些页面，函数就成了「未引用」→ 警告被当成错误。
; 所以 installer 专用的页面函数全部包在这个判断里。
!ifndef BUILD_UNINSTALLER

; 变量也声明在 installer 分支里，否则卸载器那次编译会报「变量未使用」的警告
Var WpsBackupDir

; ---------- 第 1 页：介绍 ----------
Function WpsIntroPageCreate
  nsDialogs::Create 1018
  Pop $0
  ${If} $0 == error
    Abort
  ${EndIf}

  ${NSD_CreateLabel} 0 0 100% 10u "写作面板系统 WritingPanelSystem  ·  免费 · 开源 · 自由的写作软件"
  Pop $1

  ${NSD_CreateLabel} 0 16u 100% 130u "接下来会依次确认：$\r$\n    1. 软件介绍（本页）$\r$\n    2. MIT 开源许可证$\r$\n    3. 安装位置$\r$\n    4. 备份文件夹$\r$\n$\r$\n本地优先的中文写作软件：书籍 / 分卷 / 章节管理，配套大纲、设定、角色、时间线、词典、笔记、双开对照、闭关专注、自动备份与加密备份。$\r$\n$\r$\n· 所有数据保存在你自己的电脑上，不联网、不上传$\r$\n· 免费开源（MIT 许可），可自由使用、修改与分发"
  Pop $2

  nsDialogs::Show
FunctionEnd

Function WpsIntroPageLeave
FunctionEnd

; ---------- 第 2 页：MIT 许可证 ----------
Function WpsLicensePageCreate
  nsDialogs::Create 1018
  Pop $0
  ${If} $0 == error
    Abort
  ${EndIf}

  ${NSD_CreateLabel} 0 0 100% 10u "MIT 许可证  ·  继续安装表示你已阅读并同意以下条款"
  Pop $1

  ${NSD_CreateLabel} 0 16u 100% 120u "版权所有 (c) 2026 麻昌生$\r$\n$\r$\n特此免费授予任何获得本软件及相关文档文件（以下称「软件」）副本的人不受限制地处置该软件的权利，包括不受限制地使用、复制、修改、合并、发布、分发、再许可和/或出售该软件的副本，并允许获得该软件副本的人这样做，但须满足以下条件：$\r$\n$\r$\n上述版权声明和本许可声明应包含在该软件的所有副本或主要部分中。$\r$\n$\r$\n本软件按「原样」提供，不附带任何明示或暗示的保证，包括但不限于适销性、特定用途适用性和非侵权性的保证。在任何情况下，作者或版权持有人均不对任何索赔、损害或其他责任负责，无论是因合同、侵权或其他原因引起的，还是与本软件或本软件的使用或其他交易有关的。"
  Pop $2

  ${NSD_CreateLabel} 0 140u 100% 10u "完整英文原文见安装目录下的 LICENSE 文件，或 GitHub 仓库。"
  Pop $3

  nsDialogs::Show
FunctionEnd

Function WpsLicensePageLeave
FunctionEnd

; ---------- 第 4 页：备份位置页面 ----------
Function WpsBackupPageCreate
  nsDialogs::Create 1018
  Pop $0
  ${If} $0 == error
    Abort
  ${EndIf}

  ${If} $WpsBackupDir == ""
    StrCpy $WpsBackupDir "$DOCUMENTS\写作面板系统备份"
  ${EndIf}

  ${NSD_CreateLabel} 0 0 100% 10u "备份位置  ·  自动备份保存到哪个文件夹（装好后也能在软件设置里修改）"
  Pop $1

  ${NSD_CreateDirRequest} 0 16u 78% 12u "$WpsBackupDir"
  Pop $2

  ${NSD_CreateBrowseButton} 80% 16u 20% 12u "浏览…"
  Pop $3
  ${NSD_OnClick} $3 WpsBrowseBackupDir

  ${NSD_CreateLabel} 0 38u 100% 60u "每次备份会在该文件夹下按「书名 / 大纲·设定·词典… / 日期 / 时间」生成 txt 文件。$\r$\n开启「加密备份」后，备份文件会被加密，需要密码才能打开。$\r$\n留空则使用默认：我的文档\写作面板系统备份。"
  Pop $4

  nsDialogs::Show
FunctionEnd

Function WpsBrowseBackupDir
  ${NSD_GetText} $2 $WpsBackupDir
  nsDialogs::SelectFolderDialog "选择备份文件夹" "$WpsBackupDir"
  Pop $0
  ${If} $0 != "error"
    ${NSD_SetText} $2 "$0"
  ${EndIf}
FunctionEnd

Function WpsBackupPageLeave
  ${NSD_GetText} $2 $WpsBackupDir
  ${If} $WpsBackupDir == ""
    StrCpy $WpsBackupDir "$DOCUMENTS\写作面板系统备份"
  ${EndIf}
FunctionEnd

!endif ; BUILD_UNINSTALLER

; ---------- 安装时落地配置 ----------
!macro customInstall
  StrCpy $0 "$APPDATA\WritingPanelSystem"
  CreateDirectory "$0"
  FileOpen $1 "$0\installer-backup-path.txt" w
  FileWrite $1 "$WpsBackupDir"
  FileClose $1
  DetailPrint "默认备份位置：$WpsBackupDir"
!macroend
