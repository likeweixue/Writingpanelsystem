const { app, BrowserWindow, Menu, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const https = require('https');
const net = require('net');
const tls = require('tls');
const backupEngine = require('./backup');

let mainWindow;
let splashWindow;

const isMac = process.platform === 'darwin';

// 闭关模式：开启后主窗口拒绝关闭，直到页面里点「结束闭关」
let seclusionLock = false;

// 获取文档目录中的备份文件夹
const documentsPath = path.join(os.homedir(), 'Documents', '写作面板系统备份');

// 确保备份目录存在
function ensureBackupDir() {
    if (!fs.existsSync(documentsPath)) {
        fs.mkdirSync(documentsPath, { recursive: true });
        console.log('创建备份目录:', documentsPath);
    }
}

// 创建启动画面
function createSplashWindow() {
    splashWindow = new BrowserWindow({
        width: 500,
        height: 350,
        frame: false,
        transparent: true,
        alwaysOnTop: true,
        resizable: false,
        center: true,
        skipTaskbar: true,
        show: true,  // 确保显示
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true
        }
    });
    
    splashWindow.loadFile('splash.html', { query: { v: app.getVersion() } });
    
    // 不再使用 setTimeout 自动关闭，由主窗口 ready-to-show 控制
}

// 备份逻辑在 backup.js（主进程模块）里实现：目录结构 / 加密 / 增量去重
// 详见 backup.js 顶部注释

function createWindow() {
    // 先显示启动画面
    createSplashWindow();
    
    setTimeout(() => {
        mainWindow = new BrowserWindow({
            width: 1400,
            height: 900,
            minWidth: 800,
            minHeight: 600,
            show: false,  // 这里虽然是 false，但后面会调用 show()
            webPreferences: {
                nodeIntegration: false,
                contextIsolation: true,
                preload: path.join(__dirname, 'preload.js'),
                webSecurity: false,
                allowRunningInsecureContent: true,
                sandbox: false,
                additionalArguments: ['--allow-popups'],
                nativeWindowOpen: true
            },
            icon: path.join(__dirname, 'icon.icns'),
            title: '写作面板系统 WritingPanelSystem',
            // 顶部标签栏即窗口标题栏（浏览器 / WPS 布局）：
            // Windows / Linux 用无边框窗口 + 页面内自绘的最小化/最大化/关闭按钮；
            // macOS 保留原生红绿灯，只用 hiddenInset 把内容顶到窗口最上方。
            ...(isMac ? { titleBarStyle: 'hiddenInset' } : { frame: false }),
            // 原生菜单栏在无边框窗口里不再占据一条白条，Windows 上按 Alt 可临时唤出
            autoHideMenuBar: true
        });

        mainWindow.loadFile('index.html');
        
        // ===== 关键修复：页面加载完成后显示主窗口 =====
        mainWindow.once('ready-to-show', () => {
            // 关闭启动画面
            if (splashWindow && !splashWindow.isDestroyed()) {
                splashWindow.close();
                splashWindow = null;
            }
            // 显示主窗口
            mainWindow.show();
            mainWindow.focus();
        });
        
        // ===== 备用：如果 ready-to-show 没触发，5秒后强制显示 =====
        setTimeout(() => {
            if (mainWindow && !mainWindow.isVisible()) {
                console.log('⚠️ 强制显示主窗口（备用方案）');
                if (splashWindow && !splashWindow.isDestroyed()) {
                    splashWindow.close();
                    splashWindow = null;
                }
                mainWindow.show();
                mainWindow.focus();
            }
        }, 5000);
        
        // 设置窗口打开处理器
        // 内部页面（file:// / blob: / about:blank / 带 .html）一律允许，交给 Chromium 自己创建，
        // 这样 opener 关系和 localStorage 都能跟主窗口保持一致；外部链接交给浏览器打开。
        mainWindow.webContents.setWindowOpenHandler(({ url }) => {
            console.log('🔗 打开新窗口:', url);

            var isInternal = !url || url === 'about:blank' ||
                url.startsWith('file://') ||
                url.startsWith('blob:') ||
                url.startsWith('data:') ||
                url.startsWith('about:') ||
                /\.html?(\?|#|$)/.test(url) ||
                url.includes('__panel__');

            if (isInternal) {
                return {
                    action: 'allow',
                    overrideBrowserWindowOptions: {
                        width: 1200,
                        height: 800,
                        minWidth: 800,
                        minHeight: 600,
                        // 无边框：标题栏由面板自己注入（js/panel-window.js 的 buildPanelChrome），
                        // 右侧是「在标签页中打开 / 折叠为侧栏小窗 | 最小化 / 最大化 / 关闭」。
                        // thickFrame 保留 Windows 上系统级的可拖拽缩放边缘与窗口阴影。
                        frame: false,
                        thickFrame: true,
                        resizable: true,
                        title: '写作面板系统 WritingPanelSystem',
                        webPreferences: {
                            nodeIntegration: false,
                            contextIsolation: true,
                            preload: path.join(__dirname, 'preload.js'),
                            webSecurity: false,
                            allowRunningInsecureContent: true,
                            sandbox: false,
                            nativeWindowOpen: true
                        }
                    }
                };
            }

            try {
                if (url) shell.openExternal(url);
            } catch (e) {
                console.error('打开外部链接失败:', e);
            }
            return { action: 'deny' };
        });

        // 子窗口创建完成后统一登记（方便定位问题，也可在此加通用设置）
        mainWindow.webContents.on('did-create-window', (childWindow) => {
            console.log('✅ 面板窗口已创建');
            childWindow.on('closed', () => { console.log('面板窗口已关闭'); });
            // 面板窗口也是无边框的，同样要把最大化状态同步给页面里的自绘按钮（切换最大化/还原图标）
            bindMaximizedState(childWindow);
        });
        
        // 设置菜单
        const menuTemplate = [
            {
                label: '文件',
                submenu: [
                    { label: '新建窗口', click: () => { createWindow(); } },
                    { type: 'separator' },
                    { label: '退出', role: 'quit' }
                ]
            },
            {
                label: '编辑',
                submenu: [
                    { label: '撤销', role: 'undo' },
                    { label: '重做', role: 'redo' },
                    { type: 'separator' },
                    { label: '剪切', role: 'cut' },
                    { label: '复制', role: 'copy' },
                    { label: '粘贴', role: 'paste' }
                ]
            },
            {
                label: '视图',
                submenu: [
                    { label: '重新加载', role: 'reload' },
                    { label: '全屏', role: 'togglefullscreen' },
                    { label: '开发者工具', role: 'toggleDevTools' }
                ]
            },
            {
                label: '帮助',
                submenu: [
                    { 
                        label: '关于', 
                        click: () => {
                            dialog.showMessageBox(mainWindow, {
                                type: 'info',
                                title: '关于 写作面板系统 Writingpanelsystem',
                                message: `写作面板系统 Writingpanelsystem 版本 ${app.getVersion()}\n\n免费，开源，自由的写作软件\n开发者@麻昌生`,
                                detail: 'GitHub: https://github.com/likeweixue/Writingpanelsystem\n\n备份位置：~/Documents/写作面板系统备份/'
                            });
                        }
                    },
                    {
                        label: '打开备份文件夹',
                        click: () => {
                            if (fs.existsSync(documentsPath)) {
                                shell.openPath(documentsPath);
                            } else {
                                dialog.showMessageBox(mainWindow, {
                                    type: 'info',
                                    title: '提示',
                                    message: '备份文件夹尚未创建，请先执行一次备份'
                                });
                            }
                        }
                    }
                ]
            }
        ];
        
        const menu = Menu.buildFromTemplate(menuTemplate);
        Menu.setApplicationMenu(menu);
        
        mainWindow.on('closed', () => {
            mainWindow = null;
        });

        // 闭关模式：拦下关闭操作（任务管理器/关机不拦，用户明确说不用那么高级）
        mainWindow.on('close', (e) => {
            if (seclusionLock) {
                e.preventDefault();
                if (!mainWindow.isDestroyed()) mainWindow.focus();
                mainWindow.webContents.send('seclusion-blocked');
            }
        });

        // ===== 无边框窗口：把最大化状态同步给页面里的窗口按钮（切换还原图标）=====
        const bindMaximizedState = (win) => {
            const send = (maximized) => {
                if (!win.isDestroyed()) win.webContents.send('window-maximized', maximized);
            };
            win.on('maximize', () => send(true));
            win.on('unmaximize', () => send(false));
        };
        bindMaximizedState(mainWindow);
        
    }, 100);
}

// IPC 事件处理
// ===== 无边框窗口的自绘窗口按钮 =====
function windowOf(event) {
    return BrowserWindow.fromWebContents(event.sender);
}

ipcMain.on('window-minimize', (event) => {
    // 闭关中：最小化也要无效，否则等于变相退出专注
    if (seclusionLock) {
        const win = windowOf(event);
        if (win && !win.isDestroyed()) win.webContents.send('seclusion-blocked');
        return;
    }
    const win = windowOf(event);
    if (win) win.minimize();
});

ipcMain.on('window-toggle-maximize', (event) => {
    if (seclusionLock) {
        const win = windowOf(event);
        if (win && !win.isDestroyed()) win.webContents.send('seclusion-blocked');
        return;
    }
    const win = windowOf(event);
    if (!win) return;
    if (win.isMaximized()) win.unmaximize();
    else win.maximize();
});

ipcMain.on('window-close', (event) => {
    if (seclusionLock) {
        const win = windowOf(event);
        if (win && !win.isDestroyed()) {
            win.focus();
            win.webContents.send('seclusion-blocked');
        }
        return;
    }
    const win = windowOf(event);
    if (win) win.close();
});

ipcMain.handle('window-is-maximized', (event) => {
    const win = windowOf(event);
    return !!(win && win.isMaximized());
});

// ===== 备份：统一入口（备份目录结构 / 加密 / 增量去重都在 backup.js） =====
ipcMain.handle('run-backup', async (event, payload) => {
    try {
        const result = backupEngine.runBackup(payload || {});
        return result;
    } catch (err) {
        console.error('备份失败:', err);
        return { success: false, error: err.message };
    }
});

ipcMain.handle('read-backup-log', async (event, { rootPath }) => {
    try {
        return { success: true, entries: backupEngine.readBackupLog(rootPath || documentsPath) };
    } catch (err) {
        return { success: false, error: err.message, entries: [] };
    }
});

ipcMain.handle('decrypt-backup-folder', async (event, { dirPath, password }) => {
    try {
        return backupEngine.decryptDirectory(dirPath, password);
    } catch (err) {
        return { success: false, error: err.message };
    }
});

ipcMain.handle('open-backup-folder', async (event, { dirPath } = {}) => {
    const target = dirPath && String(dirPath).trim() ? String(dirPath).trim() : documentsPath;
    try {
        if (!fs.existsSync(target)) fs.mkdirSync(target, { recursive: true });
        const errMsg = await shell.openPath(target);
        if (errMsg) return { success: false, error: errMsg };
        return { success: true, path: target };
    } catch (err) {
        return { success: false, error: err.message };
    }
});

// 目录选择（备份路径用）
ipcMain.handle('open-directory-dialog', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
        title: '选择备份文件夹',
        properties: ['openDirectory', 'createDirectory']
    });
    return result;
});

// ===== 邮件：极简 SMTP 客户端（不引入第三方依赖）=====
// 支持 SSL（一般 465）与 STARTTLS（一般 587）、AUTH LOGIN 认证、base64 附件。

function smtpReadLoop(sock) {
    const conn = { sock, buf: '', lines: [], queue: [], waiters: [], closed: false };
    sock.setEncoding('utf8');
    const onData = (chunk) => {
        conn.buf += chunk;
        let idx;
        while ((idx = conn.buf.indexOf('\r\n')) !== -1) {
            const line = conn.buf.slice(0, idx);
            conn.buf = conn.buf.slice(idx + 2);
            conn.lines.push(line);
            // 多行响应：前几行是 "250-xxx"，最后一行是 "250 xxx"
            if (/^\d{3}(?: |$)/.test(line)) {
                const resp = { code: parseInt(line.slice(0, 3), 10), text: conn.lines.join('\n') };
                conn.lines = [];
                const waiter = conn.waiters.shift();
                if (waiter) waiter.resolve(resp);
                else conn.queue.push(resp);
            }
        }
    };
    const fail = (err) => {
        if (conn.closed) return;
        conn.closed = true;
        const error = err instanceof Error ? err : new Error(String(err));
        conn.waiters.splice(0).forEach((w) => w.reject(error));
    };
    sock.on('data', onData);
    sock.on('error', fail);
    sock.on('close', () => fail(new Error('SMTP 连接已断开')));
    sock.setTimeout(30000, () => {
        try { sock.destroy(); } catch (e) {}
        fail(new Error('SMTP 操作超时，请检查服务器 / 端口 / 加密方式'));
    });
    // STARTTLS 升级前要摘掉这些监听，否则原始 socket 会和 TLS 抢数据
    conn.detach = () => {
        sock.removeListener('data', onData);
        sock.removeAllListeners('close');
        sock.removeAllListeners('error');
        sock.removeAllListeners('timeout');
    };
    return conn;
}

function smtpRead(conn) {
    if (conn.queue.length) return Promise.resolve(conn.queue.shift());
    return new Promise((resolve, reject) => conn.waiters.push({ resolve, reject }));
}

async function smtpCmd(conn, line, expectCodes) {
    conn.sock.write(line + '\r\n');
    const resp = await smtpRead(conn);
    if (expectCodes && expectCodes.indexOf(resp.code) === -1) {
        throw new Error('SMTP ' + resp.code + '：' + resp.text.replace(/\n/g, ' '));
    }
    return resp;
}

function smtpConnect(host, port, secure) {
    return new Promise((resolve, reject) => {
        // SNI 不允许填 IP，直接连 IP 时就不带 servername
        const isIp = /^\d{1,3}(\.\d{1,3}){3}$/.test(host);
        const sock = secure
            ? tls.connect({ host, port, servername: isIp ? undefined : host, rejectUnauthorized: false })
            : net.connect({ host, port });
        let settled = false;
        const onError = (err) => {
            if (settled) return;
            settled = true;
            try { sock.destroy(); } catch (e) {}
            reject(err);
        };
        sock.once('error', onError);
        sock.setTimeout(20000, () => onError(new Error('连接 ' + host + ':' + port + ' 超时')));
        sock.once(secure ? 'secureConnect' : 'connect', () => {
            if (settled) return;
            settled = true;
            sock.removeListener('error', onError);
            resolve(sock);
        });
    });
}

function smtpStartTls(sock, host) {
    return new Promise((resolve, reject) => {
        const isIp = /^\d{1,3}(\.\d{1,3}){3}$/.test(host);
        const secureSock = tls.connect({ socket: sock, servername: isIp ? undefined : host, rejectUnauthorized: false }, () => {
            secureSock.removeListener('error', onError);
            resolve(secureSock);
        });
        const onError = (err) => reject(err);
        secureSock.once('error', onError);
    });
}

// base64 正文按 76 字符折行（RFC 2045）
function base64Lines(text) {
    const b64 = Buffer.from(String(text || ''), 'utf8').toString('base64');
    return b64.replace(/(.{76})/g, '$1\r\n');
}

function buildMailData(mail) {
    const boundary = 'wps_' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
    const fromName = mail.fromName
        ? '=?UTF-8?B?' + Buffer.from(String(mail.fromName), 'utf8').toString('base64') + '?= '
        : '';
    const subject = '=?UTF-8?B?' + Buffer.from(String(mail.subject || '写作面板系统'), 'utf8').toString('base64') + '?=';
    const attachments = Array.isArray(mail.attachments)
        ? mail.attachments.filter((a) => a && a.content)
        : [];
    const heads = [
        'From: ' + fromName + '<' + mail.user + '>',
        'To: <' + mail.to + '>',
        'Subject: ' + subject,
        'Date: ' + new Date().toUTCString(),
        'MIME-Version: 1.0'
    ];
    let parts;
    if (attachments.length) {
        heads.push('Content-Type: multipart/mixed; boundary="' + boundary + '"');
        parts = [
            '--' + boundary,
            'Content-Type: text/plain; charset="UTF-8"',
            'Content-Transfer-Encoding: base64',
            '',
            base64Lines(mail.text)
        ];
        attachments.forEach((a) => {
            const name = String(a.name || 'backup.zip');
            // 中文文件名走 RFC 2231，另给一个纯 ASCII 兜底名
            const asciiName = name.replace(/[^\x20-\x7e]/g, '_').replace(/"/g, '');
            const encodedName = encodeURIComponent(name).replace(/'/g, '%27');
            parts.push(
                '--' + boundary,
                'Content-Type: application/octet-stream; name="' + asciiName + '"',
                'Content-Transfer-Encoding: base64',
                'Content-Disposition: attachment; filename="' + asciiName + '"; filename*=UTF-8\'\'' + encodedName,
                '',
                String(a.content).replace(/(.{76})/g, '$1\r\n')
            );
        });
        parts.push('--' + boundary + '--');
    } else {
        heads.push('Content-Type: text/plain; charset="UTF-8"', 'Content-Transfer-Encoding: base64');
        parts = [base64Lines(mail.text)];
    }
    return heads.join('\r\n') + '\r\n\r\n' + parts.join('\r\n');
}

async function smtpSendMail(mail) {
    const host = String(mail.host || '').trim();
    if (!host) throw new Error('未填写 SMTP 服务器');
    if (!mail.to) throw new Error('未填写收件邮箱');
    if (!mail.user) throw new Error('未填写邮箱账号');

    const secure = mail.secure !== false;
    const port = parseInt(mail.port, 10) || (secure ? 465 : 587);
    const hello = 'EHLO ' + (os.hostname() || 'localhost');

    let sock = await smtpConnect(host, port, secure);
    let conn = smtpReadLoop(sock);
    const greeting = await smtpRead(conn);
    if (greeting.code !== 220) throw new Error('SMTP ' + greeting.code + '：' + greeting.text);

    await smtpCmd(conn, hello, [250]);

    if (!secure) {
        await smtpCmd(conn, 'STARTTLS', [220]);
        conn.detach();
        sock = await smtpStartTls(sock, host);
        conn = smtpReadLoop(sock);
        await smtpCmd(conn, hello, [250]);
    }

    if (mail.pass) {
        await smtpCmd(conn, 'AUTH LOGIN', [334]);
        await smtpCmd(conn, Buffer.from(String(mail.user), 'utf8').toString('base64'), [334]);
        await smtpCmd(conn, Buffer.from(String(mail.pass), 'utf8').toString('base64'), [235]);
    }

    await smtpCmd(conn, 'MAIL FROM:<' + mail.user + '>', [250]);
    await smtpCmd(conn, 'RCPT TO:<' + mail.to + '>', [250, 251]);
    await smtpCmd(conn, 'DATA', [354]);

    const data = buildMailData(mail);
    const stuffed = data.split('\r\n').map((l) => (l.charAt(0) === '.' ? '.' + l : l)).join('\r\n');
    sock.write(stuffed + '\r\n.\r\n');
    const accepted = await smtpRead(conn);
    if (accepted.code !== 250) throw new Error('SMTP ' + accepted.code + '：' + accepted.text.replace(/\n/g, ' '));

    try { await smtpCmd(conn, 'QUIT', [221]); } catch (e) {}
    try { sock.end(); } catch (e) {}
}

ipcMain.handle('send-mail', async (event, payload = {}) => {
    try {
        await smtpSendMail(payload || {});
        return { success: true };
    } catch (err) {
        console.error('发送邮件失败:', err);
        return { success: false, error: err.message || String(err) };
    }
});

// 闭关模式：全屏锁定 / 退出锁
ipcMain.handle('set-seclusion', async (event, { active } = {}) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    seclusionLock = !!active;
    if (win && !win.isDestroyed()) {
        win.setFullScreen(!!active);
        if (active) {
            win.setAlwaysOnTop(false);
            win.focus();
        }
    }
    return { success: true, active: seclusionLock };
});

// ===== 版本检测：读取 GitHub 最新 Release =====
function githubJson(url) {
    return new Promise((resolve, reject) => {
        const req = https.get(url, {
            headers: {
                'User-Agent': 'WritingPanelSystem-Updater',
                'Accept': 'application/vnd.github+json'
            }
        }, (res) => {
            let data = '';
            res.on('data', (chunk) => { data += chunk; });
            res.on('end', () => {
                try { resolve(JSON.parse(data)); }
                catch (e) { reject(new Error('解析版本信息失败')); }
            });
        });
        req.on('error', reject);
        req.setTimeout(15000, () => { req.destroy(new Error('连接 GitHub 超时')); });
    });
}

ipcMain.handle('check-update', async () => {
    try {
        const info = await githubJson('https://api.github.com/repos/likeweixue/Writingpanelsystem/releases/latest');
        if (!info || !info.tag_name) return { success: false, error: '未获取到版本信息' };
        return {
            success: true,
            latest: String(info.tag_name).replace(/^v/, ''),
            name: info.name || info.tag_name,
            notes: info.body || '',
            url: info.html_url || '',
            publishedAt: info.published_at || '',
            assets: (info.assets || []).map((a) => ({ name: a.name, size: a.size, url: a.browser_download_url }))
        };
    } catch (err) {
        return { success: false, error: err.message };
    }
});

// 下载指定安装包到「下载」目录，并返回路径（安装交给用户点击，避免静默覆盖）
ipcMain.handle('download-update', async (event, { url, fileName }) => {
    return new Promise((resolve) => {
        try {
            const dir = app.getPath('downloads');
            const target = path.join(dir, String(fileName || 'WritingPanelSystem-update.exe').replace(/[\\/:*?"<>|]/g, '_'));
            const file = fs.createWriteStream(target);
            const req = https.get(url, {
                headers: { 'User-Agent': 'WritingPanelSystem-Updater', 'Accept': 'application/octet-stream' }
            }, (res) => {
                if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
                    file.close();
                    fs.unlink(target, () => {});
                    resolve({ success: false, error: '需要跟随重定向', redirect: res.headers.location });
                    return;
                }
                res.pipe(file);
                file.on('finish', () => file.close(() => resolve({ success: true, path: target })));
            });
            req.on('error', (err) => { file.destroy(); resolve({ success: false, error: err.message }); });
            req.setTimeout(60000, () => { req.destroy(new Error('下载超时')); });
        } catch (err) {
            resolve({ success: false, error: err.message });
        }
    });
});

// 在文件管理器中定位文件
ipcMain.handle('reveal-path', async (event, { target }) => {
    try {
        if (!target) return { success: false };
        shell.showItemInFolder(target);
        return { success: true };
    } catch (err) {
        return { success: false, error: err.message };
    }
});

// 保存图片
ipcMain.handle('save-image', async (event, { imageData, fileName }) => {
    console.log('保存图片请求:', fileName);
    
    const userDataPath = app.getPath('userData');
    const imagesPath = path.join(userDataPath, 'assets', 'images');
    
    console.log('图片保存路径:', imagesPath);
    
    if (!fs.existsSync(imagesPath)) {
        fs.mkdirSync(imagesPath, { recursive: true });
        console.log('创建图片目录:', imagesPath);
    }
    
    let finalFileName = fileName;
    if (!finalFileName) {
        const timestamp = Date.now();
        const random = Math.random().toString(36).substring(2, 8);
        finalFileName = `img_${timestamp}_${random}.jpg`;
    }
    finalFileName = finalFileName.replace(/[\\/:*?"<>|]/g, '_');
    
    const filePath = path.join(imagesPath, finalFileName);
    console.log('完整文件路径:', filePath);
    
    try {
        const base64Data = imageData.replace(/^data:image\/\w+;base64,/, '');
        const buffer = Buffer.from(base64Data, 'base64');
        fs.writeFileSync(filePath, buffer);
        
        const fileUrl = `file://${filePath}`;
        console.log('图片保存成功，URL:', fileUrl);
        
        return { 
            success: true, 
            filePath: fileUrl,
            fullPath: filePath
        };
    } catch (err) {
        console.error('保存图片失败:', err);
        return { success: false, error: err.message };
    }
});

// 保存文件对话框
ipcMain.handle('save-file-dialog', async (event, { fileName, content, type }) => {
    const result = await dialog.showSaveDialog({
        title: '保存文件',
        defaultPath: path.join(app.getPath('downloads'), fileName),
        filters: [
            { name: type === 'docx' ? 'Word 文档' : '文本文件', extensions: [type === 'docx' ? 'docx' : 'txt'] },
            { name: '所有文件', extensions: ['*'] }
        ]
    });
    
    if (!result.canceled && result.filePath) {
        if (type === 'docx') {
            const buffer = Buffer.from(content, 'base64');
            fs.writeFileSync(result.filePath, buffer);
        } else {
            fs.writeFileSync(result.filePath, content, 'utf8');
        }
        return { success: true, filePath: result.filePath };
    }
    return { success: false, canceled: true };
});

// 保存二进制文件（CHM 电子书等，内容用 Base64 传输）
ipcMain.handle('save-binary-file', async (event, { fileName, base64, type } = {}) => {
    const kind = String(type || 'bin').toLowerCase();
    const filterMap = {
        chm: { name: 'CHM 电子书', extensions: ['chm'] }
    };
    const primary = filterMap[kind] || { name: '所有文件', extensions: ['*'] };
    const result = await dialog.showSaveDialog({
        title: '保存文件',
        defaultPath: path.join(app.getPath('downloads'), fileName || ('未命名.' + kind)),
        filters: [primary, { name: '所有文件', extensions: ['*'] }]
    });

    if (!result.canceled && result.filePath) {
        try {
            fs.writeFileSync(result.filePath, Buffer.from(String(base64 || ''), 'base64'));
            return { success: true, filePath: result.filePath };
        } catch (err) {
            console.error('保存二进制文件失败:', err);
            return { success: false, error: err.message };
        }
    }
    return { success: false, canceled: true };
});

// 保存 ZIP 文件
ipcMain.handle('save-zip-file', async (event, { fileName, data }) => {
    const result = await dialog.showSaveDialog({
        title: '保存压缩包',
        defaultPath: path.join(app.getPath('downloads'), fileName),
        filters: [
            { name: 'ZIP 压缩包', extensions: ['zip'] }
        ]
    });
    
    if (!result.canceled && result.filePath) {
        fs.writeFileSync(result.filePath, Buffer.from(data));
        return { success: true, filePath: result.filePath };
    }
    return { success: false, canceled: true };
});

// ===== 全屏面板窗口：把渲染进程生成的 HTML 写到用户数据目录，返回可打开的 file:// 地址 =====
// 为什么这么绕：Electron 打包后 window.open('') / data: / blob: 都可能被拦截，
// 写成真实文件再用 window.open 打开，既能绕过弹窗拦截，又能保留 opener 关系与同源 localStorage。
ipcMain.handle('write-panel-file', async (event, { name, html }) => {
    try {
        const panelsDir = path.join(app.getPath('userData'), 'panels');
        if (!fs.existsSync(panelsDir)) {
            fs.mkdirSync(panelsDir, { recursive: true });
        }
        const safeName = String(name || 'panel').replace(/[\\/:*?"<>|]/g, '_') + '.html';
        const filePath = path.join(panelsDir, safeName);
        fs.writeFileSync(filePath, html, 'utf8');
        return { success: true, url: require('url').pathToFileURL(filePath).href, filePath: filePath };
    } catch (err) {
        console.error('写入面板文件失败:', err);
        return { success: false, error: err.message };
    }
});

// ===== 素材页：读取本地二进制文件（.chm 素材）=====
// 渲染进程拿不到真实文件路径，这里按绝对路径读出内容，用 Base64 回传（跨进程结构化克隆最稳）
ipcMain.handle('read-binary-file', async (event, { filePath } = {}) => {
    try {
        if (!filePath) return { success: false, error: '没有提供文件路径' };
        if (typeof filePath !== 'string') return { success: false, error: '文件路径格式不正确' };
        const stat = fs.statSync(filePath);
        if (!stat.isFile()) return { success: false, error: '不是一个文件：' + filePath };
        const buf = fs.readFileSync(filePath);
        return {
            success: true,
            base64: buf.toString('base64'),
            size: buf.length,
            fileName: path.basename(filePath),
            filePath: filePath
        };
    } catch (err) {
        return { success: false, error: err.message || String(err) };
    }
});

// ===== 素材页：选择 .chm / .txt 文件（返回绝对路径，供「最近打开」持久化）=====
ipcMain.handle('open-chm-dialog', async () => {
    try {
        const result = await dialog.showOpenDialog(mainWindow, {
            title: '导入素材（.chm / .txt）',
            properties: ['openFile'],
            filters: [
                { name: '素材文件', extensions: ['chm', 'txt'] },
                { name: 'CHM 电子书', extensions: ['chm'] },
                { name: 'TXT 文本', extensions: ['txt'] },
                { name: '所有文件', extensions: ['*'] }
            ]
        });
        if (result.canceled || !result.filePaths || !result.filePaths.length) {
            return { success: false, canceled: true };
        }
        const filePath = result.filePaths[0];
        return {
            success: true,
            filePath: filePath,
            fileName: path.basename(filePath),
            size: (() => { try { return fs.statSync(filePath).size; } catch (e) { return 0; } })()
        };
    } catch (err) {
        return { success: false, error: err.message || String(err) };
    }
});

// ===== 素材页：把导入的文件复制进软件数据目录（userData/materials）=====
// 「保存到软件」用：复制后不再依赖原文件位置；已经是软件内副本的不重复复制
ipcMain.handle('import-material', async (event, { srcPath } = {}) => {
    try {
        if (!srcPath || typeof srcPath !== 'string') return { success: false, error: '没有提供源文件路径' };
        const stat = fs.statSync(srcPath);
        if (!stat.isFile()) return { success: false, error: '不是一个文件：' + srcPath };

        const materialsDir = path.join(app.getPath('userData'), 'materials');
        if (!fs.existsSync(materialsDir)) fs.mkdirSync(materialsDir, { recursive: true });

        const fileName = path.basename(srcPath);
        // 已经在素材目录里：直接复用
        if (path.resolve(path.dirname(srcPath)) === path.resolve(materialsDir)) {
            return {
                success: true,
                filePath: srcPath,
                fileName: fileName,
                size: stat.size,
                savedToApp: true,
                copied: false,
                materialsDir: materialsDir
            };
        }

        const ext = path.extname(fileName);
        const base = path.basename(fileName, ext);
        let target = path.join(materialsDir, fileName);
        let index = 2;
        while (fs.existsSync(target)) {
            // 同名同体积：视为之前已经复制过，直接复用（避免重复堆积副本）
            let sameSize = 0;
            try { sameSize = fs.statSync(target).size; } catch (e) { sameSize = -1; }
            if (sameSize === stat.size) {
                return {
                    success: true,
                    filePath: target,
                    fileName: path.basename(target),
                    size: sameSize,
                    savedToApp: true,
                    copied: false,
                    materialsDir: materialsDir
                };
            }
            if (index > 999) return { success: false, error: '素材目录里同名文件过多，请先清理' };
            target = path.join(materialsDir, base + ' (' + index + ')' + ext);
            index += 1;
        }

        fs.copyFileSync(srcPath, target);
        let size = stat.size;
        try { size = fs.statSync(target).size; } catch (e) { /* 用源文件体积兜底 */ }
        return {
            success: true,
            filePath: target,
            fileName: path.basename(target),
            size: size,
            savedToApp: true,
            copied: true,
            materialsDir: materialsDir
        };
    } catch (err) {
        return { success: false, error: err.message || String(err) };
    }
});

// ===== 新增：显示提示框（用于替代 alert） =====
ipcMain.handle('show-alert', async (event, { message }) => {
    await dialog.showMessageBox({
        type: 'info',
        title: '提示',
        message: message,
        buttons: ['确定']
    });
    return true;
});

app.whenReady().then(() => {
    createWindow();
    ensureBackupDir();
    
    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) {
            createWindow();
        }
    });
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit();
    }
});