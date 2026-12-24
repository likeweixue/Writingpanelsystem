const { contextBridge, ipcRenderer, shell } = require('electron');
const path = require('path');
const os = require('os');

contextBridge.exposeInMainWorld('electron', {
    // 备份相关
    backupBook: (book) => ipcRenderer.invoke('backup-book', { book }),
    backupAllBooks: (books) => ipcRenderer.invoke('backup-all-books', { books }),
    openBackupFolder: () => ipcRenderer.invoke('open-backup-folder'),
    
    // 保存图片
    saveImage: (imageData, fileName) => ipcRenderer.invoke('save-image', { imageData, fileName }),
    
    // 保存文件对话框
    saveFile: (fileName, content, type) => ipcRenderer.invoke('save-file-dialog', { fileName, content, type }),
    
    // 保存 ZIP 文件
    saveZipFile: (fileName, data) => ipcRenderer.invoke('save-zip-file', { fileName, data }),
    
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

    // 默认备份目录（与 main.js 中的 documentsPath 保持一致）
    defaultBackupPath: path.join(os.homedir(), 'Documents', '写作面板系统备份'),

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
    }
});

console.log('preload.js 已加载，electron API 已暴露');