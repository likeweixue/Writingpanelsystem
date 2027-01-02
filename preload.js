const { contextBridge, ipcRenderer, shell } = require('electron');
const path = require('path');
const os = require('os');
const fs = require('fs');

// 安装引导里选的备份目录（Windows 安装器写在 %APPDATA%\WritingPanelSystem）
function readInstallerBackupPath() {
    try {
        const candidates = [];
        if (process.env.APPDATA) {
            candidates.push(path.join(process.env.APPDATA, 'WritingPanelSystem', 'installer-backup-path.txt'));
        }
        candidates.push(path.join(os.homedir(), 'Library', 'Application Support', 'WritingPanelSystem', 'installer-backup-path.txt'));
        for (let i = 0; i < candidates.length; i++) {
            if (fs.existsSync(candidates[i])) {
                const value = fs.readFileSync(candidates[i], 'utf8').trim();
                if (value) return value;
            }
        }
    } catch (e) {
        console.warn('读取安装引导的备份路径失败:', e);
    }
    return '';
}

contextBridge.exposeInMainWorld('electron', {
    // 备份（统一入口，目录结构/加密/增量在 backup.js）
    runBackup: (payload) => ipcRenderer.invoke('run-backup', payload),
    readBackupLog: (rootPath) => ipcRenderer.invoke('read-backup-log', { rootPath }),
    decryptBackupFolder: (dirPath, password) => ipcRenderer.invoke('decrypt-backup-folder', { dirPath, password }),
    openBackupFolder: (dirPath) => ipcRenderer.invoke('open-backup-folder', { dirPath }),
    openDirectoryDialog: () => ipcRenderer.invoke('open-directory-dialog'),

    // 邮件（SMTP 发信：找回密码验证码 / 定时备份邮件）
    sendMail: (payload) => ipcRenderer.invoke('send-mail', payload),

    // 闭关模式（全屏 + 软件内禁止退出）
    setSeclusion: (active) => ipcRenderer.invoke('set-seclusion', { active }),
    onSeclusionBlocked: (callback) => {
        ipcRenderer.on('seclusion-blocked', () => callback());
    },

    // 版本检测 / 下载更新
    checkUpdate: () => ipcRenderer.invoke('check-update'),
    downloadUpdate: (url, fileName) => ipcRenderer.invoke('download-update', { url, fileName }),
    revealPath: (target) => ipcRenderer.invoke('reveal-path', { target }),
    
    // 保存图片
    saveImage: (imageData, fileName) => ipcRenderer.invoke('save-image', { imageData, fileName }),
    
    // 保存文件对话框
    saveFile: (fileName, content, type) => ipcRenderer.invoke('save-file-dialog', { fileName, content, type }),
    
    // 保存 ZIP 文件
    saveZipFile: (fileName, data) => ipcRenderer.invoke('save-zip-file', { fileName, data }),

    // 保存二进制文件（CHM 电子书等）：content 为 Base64
    saveBinaryFile: (fileName, base64, type) => ipcRenderer.invoke('save-binary-file', { fileName, base64, type }),
    
    platform: process.platform,

    // ===== 无边框窗口的自绘窗口按钮（最小化 / 最大化还原 / 关闭）=====
    windowControls: {
        minimize: () => ipcRenderer.send('window-minimize'),
        toggleMaximize: () => ipcRenderer.send('window-toggle-maximize'),
        close: () => ipcRenderer.send('window-close'),
        isMaximized: () => ipcRenderer.invoke('window-is-maximized'),
        onMaximizedChange: (callback) => {
            ipcRenderer.on('window-maximized', (event, maximized) => callback(maximized));
        }
    },

    // 默认备份目录（优先用安装引导里选的，其次是与 main.js 一致的 Documents 目录）
    defaultBackupPath: readInstallerBackupPath() || path.join(os.homedir(), 'Documents', '写作面板系统备份'),

    // 版本号唯一真源：package.json，渲染进程直接读取，避免各处硬编码漂移
    appVersion: require('./package.json').version,

    // ===== 全屏面板窗口：把 HTML 写入用户数据目录，返回 file:// 地址 =====
    writePanelFile: (name, html) => ipcRenderer.invoke('write-panel-file', { name, html }),
    
    // ===== 打开新窗口（内部页面） =====
    openWindow: (url, options) => {
        console.log('🔗 Electron openWindow 被调用:', url);
        if (url && (url.startsWith('http://') || url.startsWith('https://'))) {
            shell.openExternal(url);
        } else {
            // 使用 window.open 打开新窗口
            window.open(url, '_blank', options || 'width=1200,height=800,resizable=yes');
        }
    },
    
    // ===== 显示提示框 =====
    showAlert: (message) => {
        return ipcRenderer.invoke('show-alert', { message });
    },

    // ===== 素材：读取任意绝对路径的二进制文件（.chm / .txt），返回 Base64 =====
    readBinaryFile: (filePath) => ipcRenderer.invoke('read-binary-file', { filePath }),

    // ===== 素材：系统文件选择框挑 .chm / .txt，返回 { success, filePath, fileName, size } =====
    openChmDialog: () => ipcRenderer.invoke('open-chm-dialog'),

    // ===== 素材：把文件复制进软件数据目录（userData/materials），返回 { success, filePath, fileName, size, savedToApp, copied } =====
    importMaterial: (srcPath) => ipcRenderer.invoke('import-material', { srcPath })
});

console.log('preload.js 已加载，electron API 已暴露');