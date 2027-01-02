// ========== 设置界面 ==========
var settingsInitialized = false;
// ========== 设置数据存储 ==========

var appSettings = {
    // 安全设置
    security: {
        enabled: false,
        password: '',
        questions: [
            { id: 1, question: '', answer: '' },
            { id: 2, question: '', answer: '' },
            { id: 3, question: '', answer: '' }
        ]
    },
    // 主题设置
    theme: {
        customCss: ''
    },
    // 备份设置
    backup: {
        autoBackup: true,
        interval: 5, // 分钟
        path: '', // 备份路径
        encrypt: false,   // 备份加密
        password: '',     // 备份加密密码
        git: false        // 增量备份（类 git，省空间）
    },
    // 界面显示（关掉的元素直接用 CSS 隐藏，布局自适应）
    ui: {
        menuBooks: true,
        menuStats: true,
        menuOutside: true,
        menuTemplates: true,
        menuMaterials: true,
        menuAbout: true,
        toolbar: true,      // 写作界面工具栏（导出 / 主题 / 字体那栏）
        leftSidebar: true,  // 左侧章节栏
        rightSidebar: true  // 右侧大纲栏
    },
    // 邮箱（SMTP 发信，可用于找回密码 / 定时收取备份）
    mail: {
        enabled: false,
        host: '',
        port: 465,
        secure: true,
        user: '',
        pass: '',
        senderName: '',
        receive: '',
        rescue: false,       // 允许在锁屏用邮箱验证码解锁
        backupMail: false,   // 定时把备份发到邮箱
        backupInterval: 24,  // 小时
        lastMailTime: ''
    }
};

// ========== 加载/保存设置 ==========

function loadAppSettings() {
    var saved = localStorage.getItem('app_settings_v2');
    if (saved) {
        try {
            var data = JSON.parse(saved);
            // 合并默认值，确保所有字段存在
            for (var key in appSettings) {
                if (data[key]) {
                    for (var subKey in appSettings[key]) {
                        if (data[key][subKey] !== undefined) {
                            appSettings[key][subKey] = data[key][subKey];
                        }
                    }
                }
            }
        } catch(e) {
            console.error('加载设置失败:', e);
        }
    }
    // 如果没有设置路径，使用默认路径（即使取默认路径失败也不能影响设置页渲染）
    if (!appSettings.backup.path) {
        try {
            appSettings.backup.path = getDefaultBackupPath();
        } catch (e) {
            console.warn('获取默认备份路径失败:', e);
            appSettings.backup.path = './备份';
        }
    }
    return appSettings;
}

function saveAppSettings() {
    localStorage.setItem('app_settings_v2', JSON.stringify(appSettings));
    // 应用设置
    applySettings();
}

function getDefaultBackupPath() {
    // Electron 下由 preload 提供真实用户目录；浏览器预览时退回通用路径。
    // 注意：渲染进程没有 Node 的 process，不能再用 process.env.USERNAME，
    // 否则 Windows 打包后这里会直接抛 ReferenceError，整页设置都渲染不出来。
    if (window.electron && window.electron.defaultBackupPath) {
        return window.electron.defaultBackupPath;
    }
    var platform = (window.electron && window.electron.platform) || navigator.platform || '';
    if (/^win|win32|windows/i.test(platform)) return '%USERPROFILE%\\Documents\\写作面板系统备份';
    if (/darwin|mac/i.test(platform)) return '~/Documents/写作面板系统备份';
    return './备份';
}

// ========== 应用设置 ==========

function applySettings() {
    // 应用自定义 CSS
    applyCustomCss(appSettings.theme.customCss);
    // 应用密码保护
    applyPasswordProtection();
    // 应用备份设置
    applyBackupSettings();
    // 应用界面显示开关
    applyUiVisibility();
    // 应用邮箱定时备份
    if (typeof restartMailBackup === 'function') restartMailBackup();
}

// 把「界面」里的开关落到 body 类上，实际显隐由 css/tabs.css 里的 !important 规则控制
function applyUiVisibility() {
    if (!document.body) return;
    var ui = appSettings.ui || {};
    var body = document.body;
    body.classList.toggle('wps-hide-toolbar', ui.toolbar === false);
    body.classList.toggle('wps-hide-left', ui.leftSidebar === false);
    body.classList.toggle('wps-hide-right', ui.rightSidebar === false);
    var menus = ['books', 'stats', 'outside', 'templates', 'materials', 'about'];
    for (var i = 0; i < menus.length; i++) {
        var page = menus[i];
        var key = 'menu' + page.charAt(0).toUpperCase() + page.slice(1);
        body.classList.toggle('wps-hide-menu-' + page, ui[key] === false);
    }
}

function applyCustomCss(css) {
    var oldStyle = document.getElementById('user-custom-css');
    if (oldStyle) oldStyle.remove();
    if (css && css.trim()) {
        var style = document.createElement('style');
        style.id = 'user-custom-css';
        style.textContent = css;
        document.head.appendChild(style);
    }
}

function applyPasswordProtection() {
    // 密码保护在打开软件时检查，这里只是保存设置
    if (appSettings.security.enabled) {
        // 标记已启用
        localStorage.setItem('password_enabled', 'true');
    } else {
        localStorage.removeItem('password_enabled');
    }
}

function applyBackupSettings() {
    // 备份设置在 main.js 中处理，这里保存
    if (appSettings.backup.autoBackup) {
        localStorage.setItem('auto_backup_enabled', 'true');
        localStorage.setItem('auto_backup_interval', appSettings.backup.interval);
    } else {
        localStorage.removeItem('auto_backup_enabled');
    }
    // 启动 / 重启自动备份定时器
    if (typeof restartAutoBackup === 'function') restartAutoBackup();
}

// ========== 密码验证 ==========

// 验证密码是否正确（空密码不算通过）
function verifyPassword(input) {
    var saved = appSettings.security.password;
    return typeof input === 'string' && !!saved && input.trim() === saved;
}

// 启动锁屏：遮罩不可取消，密码错误或取消/关闭都停留在锁屏，验证通过才移除
var wpsLockOverlay = null;
// 锁屏邮箱验证码：只放内存，刷新即失效
var passwordResetCode = { code: '', exp: 0 };

function showLockScreen() {
    if (!appSettings.security.enabled || !appSettings.security.password) return;
    if (wpsLockOverlay && wpsLockOverlay.parentNode) return;

    var questions = (appSettings.security.questions || []).filter(function(q) {
        return q && q.question && q.answer;
    });

    // 邮箱找回：必须开启邮箱功能、打开找回开关，并且 SMTP 配置齐全
    var mailCanRescue = !!(appSettings.mail && appSettings.mail.enabled && appSettings.mail.rescue && mailReady());

    var overlay = document.createElement('div');
    overlay.id = 'wpsLockScreen';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;color:#333;font-family:system-ui,-apple-system,"PingFang SC",sans-serif;';
    overlay.innerHTML =
        // 2:1 白色浮起卡片，左介绍 / 右登录；高度由 aspect-ratio 保证，密保内容在右栏内滚动
        '<div class="wps-lock-card" style="width:min(760px,92vw,150vh);aspect-ratio:2/1;display:flex;box-sizing:border-box;border-radius:0;background:#fff;box-shadow:0 18px 48px rgba(0,0,0,0.18),0 4px 12px rgba(0,0,0,0.08);overflow:hidden;">' +
        '<div class="wps-lock-intro" style="flex:1;min-width:0;display:flex;flex-direction:column;align-items:flex-start;justify-content:center;padding:40px;">' +
        '<div style="display:flex;align-items:center;gap:12px;">' +
        '<img src="icon.svg" alt="写作面板系统" style="width:44px;height:44px;object-fit:contain;flex:0 0 44px;">' +
        '<div style="font-size:30px;font-weight:700;letter-spacing:1px;color:#222;line-height:1.3;">写作面板系统</div>' +
        '</div>' +
        '<div style="font-size:16px;color:#888;margin-top:10px;letter-spacing:0.5px;">WritingPanelSystem</div>' +
        '<div style="font-size:12px;color:#aaa;margin-top:26px;">免费 · 开源 · 自由的写作软件</div>' +
        '</div>' +
        '<div class="wps-lock-form" style="flex:1;min-width:0;display:flex;flex-direction:column;justify-content:center;padding:40px;overflow-y:auto;scrollbar-width:none;">' +
        '<h2 style="font-size:18px;margin:0 0 6px;">欢迎回来</h2>' +
        '<p style="font-size:12px;color:#888;margin:0 0 20px;">请输入启动密码后继续使用</p>' +
        '<input type="password" id="wpsLockPassword" autocomplete="off" placeholder="请输入密码" style="width:100%;box-sizing:border-box;padding:10px 12px;border:1px solid #ddd;border-radius:6px;font-size:14px;outline:none;">' +
        '<div id="wpsLockError" style="min-height:18px;margin-top:8px;font-size:12px;color:#dc3545;text-align:left;"></div>' +
        '<button id="wpsLockSubmit" style="width:100%;padding:10px;border:none;border-radius:6px;background:#007aff;color:#fff;font-size:14px;cursor:pointer;">确定</button>' +
        (questions.length ? '<button id="wpsLockForgot" type="button" style="margin-top:12px;border:none;background:none;color:#007aff;font-size:12px;cursor:pointer;">忘记密码？使用密保问题</button>' : '') +
        '<div id="wpsLockQuestions" style="display:none;margin-top:16px;text-align:left;"></div>' +
        (mailCanRescue ? '<button id="wpsLockMailBtn" type="button" style="margin-top:6px;border:none;background:none;color:#007aff;font-size:12px;cursor:pointer;">忘记密码？用邮箱验证码解锁</button>' : '') +
        '<div id="wpsLockMailBox" style="display:none;margin-top:12px;text-align:left;"></div>' +
        '</div>' +
        '</div>';
    document.body.appendChild(overlay);
    wpsLockOverlay = overlay;
    document.body.style.overflow = 'hidden';

    var input = overlay.querySelector('#wpsLockPassword');
    var errorEl = overlay.querySelector('#wpsLockError');
    var submit = overlay.querySelector('#wpsLockSubmit');

    function unlock() {
        if (wpsLockOverlay && wpsLockOverlay.parentNode) {
            wpsLockOverlay.parentNode.removeChild(wpsLockOverlay);
        }
        wpsLockOverlay = null;
        document.body.style.overflow = '';
    }
    function fail(msg) {
        errorEl.textContent = msg;
        input.value = '';
        input.focus();
    }
    function answersMatch(answers) {
        for (var i = 0; i < questions.length; i++) {
            if (answers[i] !== questions[i].answer) return false;
        }
        return true;
    }

    submit.onclick = function() {
        if (verifyPassword(input.value)) unlock();
        else fail('密码错误，请重新输入');
    };
    input.onkeydown = function(e) {
        if (e.key === 'Enter') { e.preventDefault(); submit.click(); }
    };
    // 点击遮罩空白处不关闭，只重新聚焦输入框；Esc 也不能关闭
    overlay.onclick = function(e) { if (e.target === overlay) input.focus(); };
    overlay.addEventListener('keydown', function(e) {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); }
    });

    // 锁屏期间拦截落在遮罩外的键盘事件，避免触发背景界面的快捷键
    function blockOutsideKeys(e) {
        if (!wpsLockOverlay) {
            window.removeEventListener('keydown', blockOutsideKeys, true);
            return;
        }
        if (wpsLockOverlay.contains(e.target)) return;
        e.preventDefault();
        e.stopPropagation();
    }
    window.addEventListener('keydown', blockOutsideKeys, true);

    var forgot = overlay.querySelector('#wpsLockForgot');
    var qBox = overlay.querySelector('#wpsLockQuestions');
    if (forgot && qBox) {
        forgot.onclick = function() {
            if (qBox.style.display === 'none') {
                qBox.innerHTML = questions.map(function(q, i) {
                    return '<div style="margin-bottom:10px;"><div style="font-size:12px;margin-bottom:4px;">' + escapeHtml(q.question) + '</div>' +
                        '<input type="text" data-qi="' + i + '" placeholder="请输入答案" style="width:100%;box-sizing:border-box;padding:8px 10px;border:1px solid #ddd;border-radius:6px;font-size:13px;"></div>';
                }).join('') +
                '<button id="wpsLockVerify" style="width:100%;padding:8px;border:none;border-radius:6px;background:#28a745;color:#fff;font-size:13px;cursor:pointer;">验证并进入</button>';
                qBox.style.display = 'block';
                qBox.querySelector('#wpsLockVerify').onclick = function() {
                    var answers = Array.prototype.map.call(qBox.querySelectorAll('input[data-qi]'), function(el) {
                        return el.value.trim();
                    });
                    if (answersMatch(answers)) unlock();
                    else errorEl.textContent = '密保答案不正确';
                };
            } else {
                qBox.style.display = 'none';
            }
        };
    }

    // 邮箱验证码找回：把 6 位码发到收件邮箱，10 分钟内有效
    var mailBtn = overlay.querySelector('#wpsLockMailBtn');
    var mailBox = overlay.querySelector('#wpsLockMailBox');
    if (mailBtn && mailBox) {
        mailBtn.onclick = function() {
            if (mailBox.style.display === 'block') {
                mailBox.style.display = 'none';
                return;
            }
            mailBox.style.display = 'block';
            var code = String(Math.floor(100000 + Math.random() * 900000));
            passwordResetCode = { code: code, exp: Date.now() + 10 * 60 * 1000 };
            mailBox.innerHTML =
                '<div id="wpsLockMailTip" style="font-size:12px;color:#888;margin-bottom:6px;">正在发送验证码到 ' + escAttr(appSettings.mail.receive) + '…</div>' +
                '<input type="text" id="wpsLockMailCode" inputmode="numeric" maxlength="6" placeholder="请输入 6 位验证码" style="width:100%;box-sizing:border-box;padding:8px 10px;border:1px solid #ddd;border-radius:6px;font-size:13px;">' +
                '<button id="wpsLockMailVerify" type="button" style="width:100%;margin-top:8px;padding:8px;border:none;border-radius:6px;background:#28a745;color:#fff;font-size:13px;cursor:pointer;">验证并进入</button>';
            var tip = mailBox.querySelector('#wpsLockMailTip');
            sendMailViaElectron({
                subject: '写作面板系统 · 解锁验证码',
                text: '你正在解锁「写作面板系统」，验证码：' + code + '\n10 分钟内有效。\n如果不是你本人操作，请忽略这封邮件。'
            }).then(function(res) {
                if (res && res.success) tip.textContent = '验证码已发送到 ' + appSettings.mail.receive + '，10 分钟内有效';
                else tip.textContent = '发送失败：' + ((res && res.error) || '未知错误');
            });
            mailBox.querySelector('#wpsLockMailVerify').onclick = function() {
                var value = (mailBox.querySelector('#wpsLockMailCode').value || '').trim();
                if (!passwordResetCode.code || Date.now() > passwordResetCode.exp) {
                    errorEl.textContent = '验证码已过期，请重新获取';
                    return;
                }
                if (value !== passwordResetCode.code) {
                    errorEl.textContent = '验证码不正确';
                    return;
                }
                passwordResetCode = { code: '', exp: 0 };
                unlock();
            };
        };
    }

    setTimeout(function() { try { input.focus(); } catch (e) {} }, 0);
}

// 验证密保答案
function verifySecurityAnswers(answers) {
    var questions = appSettings.security.questions;
    for (var i = 0; i < questions.length; i++) {
        if (questions[i].question && questions[i].answer) {
            if (answers[i] !== questions[i].answer) {
                return false;
            }
        }
    }
    return true;
}

// ========== 渲染设置页面 ==========


function renderSettingsPage() {
    // 防止重复渲染
    if (settingsInitialized) return;

    var container = document.getElementById('settingsContainer');
    if (!container) return;

    // ===== 设置父容器高度 =====
    var parentPage = container.closest('.page');
    if (parentPage) {
        parentPage.style.height = '100%';
        parentPage.style.display = 'block';
        parentPage.style.position = 'absolute';
        parentPage.style.top = '0';
        parentPage.style.left = '0';
        parentPage.style.right = '0';
        parentPage.style.bottom = '0';
        parentPage.style.overflow = 'hidden';
        parentPage.style.padding = '0';
    }

    // 确保容器有高度
    container.style.height = '100%';
    container.style.minHeight = '400px';
    container.style.display = 'block';
    container.style.overflow = 'hidden';
    container.style.position = 'relative';
    container.style.background = 'var(--panel-bg, rgba(255,255,255,0.95))';

    // 加载设置数据
    loadAppSettings();

    // 清空容器
    container.innerHTML = '';

    try {
        var tabItem = 'display:flex; align-items:center; gap:8px; padding:6px 14px; cursor:pointer;';
        container.innerHTML =
            '<div style="display:flex; flex-direction:column; height:100%; min-height:400px; width:100%;">' +
                '<!-- 顶部横向菜单：灰底条，选中项白底（与 Wordpowered 后台一致） -->' +
                '<div class="settings-tabbar" style="display:flex; align-items:center; gap:4px; padding:4px 8px; border-bottom:1px solid var(--wps-card-border, rgba(0,0,0,0.06)); flex-shrink:0; overflow-x:auto;">' +
                    '<div class="settings-menu-item active" data-tab="security" style="' + tabItem + '">' +
                        '<img src="icons/Fingerprint.svg" width="18" height="18" style="flex-shrink:0;" alt="安全">' +
                        '<span style="font-size:13.5px; font-weight:500;">安全</span></div>' +
                    '<div class="settings-menu-item" data-tab="theme" style="' + tabItem + '">' +
                        '<img src="icons/topic.svg" width="18" height="18" style="flex-shrink:0;" alt="主题">' +
                        '<span style="font-size:13.5px; font-weight:500;">主题</span></div>' +
                    '<div class="settings-menu-item" data-tab="backup" style="' + tabItem + '">' +
                        '<img src="icons/toolbar.svg" width="18" height="18" style="flex-shrink:0;" alt="备份">' +
                        '<span style="font-size:13.5px; font-weight:500;">备份</span></div>' +
                    '<div class="settings-menu-item" data-tab="ui" style="' + tabItem + '">' +
                        '<img src="icons/layout.svg" width="18" height="18" style="flex-shrink:0;" alt="界面">' +
                        '<span style="font-size:13.5px; font-weight:500;">界面</span></div>' +
                    '<div class="settings-menu-item" data-tab="mail" style="' + tabItem + '">' +
                        '<img src="icons/mail.svg" width="18" height="18" style="flex-shrink:0;" alt="邮箱">' +
                        '<span style="font-size:13.5px; font-weight:500;">邮箱</span></div>' +
                '</div>' +
                '<!-- 下方内容区：由 JavaScript 渲染卡片 -->' +
                '<div id="settingsContent" style="flex:1; min-height:0; overflow-y:auto;">' +
                    '<div class="wps-sheet wps-sheet-wide"><div class="wps-card"><p class="wps-paragraph">加载中…</p></div></div>' +
                '</div>' +
            '</div>';

        // 绑定菜单切换事件
        var menuItems = container.querySelectorAll('.settings-menu-item');
        for (var i = 0; i < menuItems.length; i++) {
            menuItems[i].onclick = function () {
                switchSettingsTab(this.getAttribute('data-tab'));
            };
        }

        settingsInitialized = true;

        // 默认显示安全设置
        switchSettingsTab('security');
    } catch(e) {
        console.error('renderSettingsPage 错误:', e);
        container.innerHTML = '<div style="padding:40px; text-align:center; color:#dc3545;">设置面板加载失败: ' + e.message + '</div>';
    }
}

// ========== 切换设置标签页 ==========

function switchSettingsTab(tab) {
    // 更新菜单高亮（底色由 CSS 控制：灰底条上的白底卡片）
    var menuItems = document.querySelectorAll('#settingsContainer .settings-menu-item');
    for (var i = 0; i < menuItems.length; i++) {
        var item = menuItems[i];
        if (item.getAttribute('data-tab') === tab) item.classList.add('active');
        else item.classList.remove('active');
    }

    var content = document.getElementById('settingsContent');
    if (!content) return;

    switch(tab) {
        case 'security':
            content.innerHTML = renderSecurityTab();
            bindSecurityEvents();
            break;
        case 'theme':
            content.innerHTML = renderThemeTab();
            bindThemeEvents();
            break;
        case 'backup':
            content.innerHTML = renderBackupTab();
            bindBackupEvents();
            break;
        case 'ui':
            content.innerHTML = renderUiTab();
            bindUiEvents();
            break;
        case 'mail':
            content.innerHTML = renderMailTab();
            bindMailEvents();
            break;
        default:
            content.innerHTML = '<div class="wps-sheet wps-sheet-wide"><div class="wps-card"><p class="wps-paragraph">页面建设中</p></div></div>';
    }
}

// ============================================================
// ========== 安全设置 ==========
// ============================================================

function renderSecurityTab() {
    var sec = appSettings.security;

    // 生成密保问题输入框（问题 / 答案 两列）
    var questionsHtml = '';
    var questionLabels = ['密保问题 1', '密保问题 2', '密保问题 3'];
    for (var i = 0; i < 3; i++) {
        var q = sec.questions[i] || { question: '', answer: '' };
        questionsHtml +=
            '<div class="wps-field-row">' +
                '<div class="wps-field">' +
                    '<label>' + questionLabels[i] + '</label>' +
                    '<input type="text" class="sec-question" data-index="' + i + '" value="' + escapeHtml(q.question) + '" placeholder="请输入密保问题…">' +
                '</div>' +
                '<div class="wps-field">' +
                    '<label>答案 ' + (i + 1) + '</label>' +
                    '<input type="text" class="sec-answer" data-index="' + i + '" value="' + escapeHtml(q.answer) + '" placeholder="请输入答案…">' +
                '</div>' +
            '</div>';
    }

    return `
        <div class="wps-sheet wps-sheet-wide">
            <div class="wps-card">
                <div class="wps-card-head">安全<span class="wps-card-head-note">启动密码与密保问题，保护你的写作数据</span></div>

                <div class="wps-switch-row">
                    <div class="wps-switch-text">
                        <strong>启用启动密码</strong>
                        <span>开启后每次打开软件都需要输入密码</span>
                    </div>
                    <label class="wps-switch">
                        <input type="checkbox" id="secEnabled" ${sec.enabled ? 'checked' : ''}>
                        <span class="wps-switch-track"></span>
                    </label>
                </div>
                <div id="passwordSettingsDiv" style="${sec.enabled ? '' : 'display:none;'}">
                    <div class="wps-field-row">
                        <div class="wps-field">
                            <label>设置密码</label>
                            <input type="password" id="secPassword" value="${escapeHtml(sec.password)}" placeholder="请输入密码…">
                            <div class="wps-hint">密码长度至少 4 位</div>
                        </div>
                        <div class="wps-field">
                            <label>确认密码</label>
                            <input type="password" id="secPasswordConfirm" value="" placeholder="请再次输入密码确认…">
                            <div class="wps-hint">保存时必须再输入一次相同的密码，防止手快按错</div>
                        </div>
                    </div>
                </div>

                <div class="wps-block">
                    <div class="wps-block-title">密保问题</div>
                    <div class="wps-block-desc">忘记密码时用于验证身份，至少设置 2 个</div>
                    ${questionsHtml}
                </div>

                <div class="wps-card-actions">
                    <button id="saveSecurityBtn" class="wps-btn wps-btn-primary">保存安全设置</button>
                </div>
            </div>
        </div>
    `;
}

function bindSecurityEvents() {
    var enabledCheckbox = document.getElementById('secEnabled');
    var passwordDiv = document.getElementById('passwordSettingsDiv');
    
    if (enabledCheckbox) {
        enabledCheckbox.onchange = function() {
            var isChecked = this.checked;
            passwordDiv.style.display = isChecked ? 'block' : 'none';
            // 关闭开关立即生效并清除已保存密码，避免「拨了开关但没点保存」导致刷新后密码仍在
            if (!isChecked) {
                appSettings.security.enabled = false;
                appSettings.security.password = '';
                saveAppSettings();
            } else {
                var pwdInput = document.getElementById('secPassword');
                if (pwdInput) setTimeout(function() { pwdInput.focus(); }, 0);
            }
        };
    }
    
    var saveBtn = document.getElementById('saveSecurityBtn');
    if (saveBtn) {
        saveBtn.onclick = function() {
            saveSecuritySettings();
        };
    }
}

function saveSecuritySettings() {
    var enabled = document.getElementById('secEnabled').checked;
    var password = document.getElementById('secPassword').value.trim();
    var passwordConfirm = document.getElementById('secPasswordConfirm').value.trim();
    
    // 如果启用密码，验证密码
    if (enabled) {
        if (!password || password.length < 4) {
            wpsToast('密码至少需要 4 位字符', 'error');
            return;
        }
        if (!passwordConfirm) {
            wpsToast('请再输入一次密码确认后再保存', 'warn');
            var confirmInput = document.getElementById('secPasswordConfirm');
            if (confirmInput) confirmInput.focus();
            return;
        }
        if (password !== passwordConfirm) {
            wpsToast('两次输入的密码不一致', 'error');
            return;
        }
    }
    
    // 收集密保问题
    var questionInputs = document.querySelectorAll('.sec-question');
    var answerInputs = document.querySelectorAll('.sec-answer');
    var questions = [];
    var validCount = 0;
    
    for (var i = 0; i < 3; i++) {
        var q = questionInputs[i] ? questionInputs[i].value.trim() : '';
        var a = answerInputs[i] ? answerInputs[i].value.trim() : '';
        questions.push({ id: i + 1, question: q, answer: a });
        if (q && a) validCount++;
    }
    
    if (enabled && validCount < 2) {
        wpsToast('启用密码时，至少需要设置 2 个密保问题', 'error');
        return;
    }
    
    // 保存设置（关闭时清空密码，不保留旧凭据）
    appSettings.security.enabled = enabled;
    appSettings.security.password = enabled ? password : '';
    appSettings.security.questions = questions;
    
    saveAppSettings();
    var confirmInput = document.getElementById('secPasswordConfirm');
    if (confirmInput) confirmInput.value = '';
    wpsToast(enabled ? '安全设置已保存，启动密码已生效' : '安全设置已保存，已关闭启动密码');
}

// ============================================================
// ========== 主题设置 ==========
// ============================================================

function renderThemeTab() {
    var customCss = appSettings.theme.customCss || '';
    var cur = getCurrentTheme();
    var presets = [
        { id: 'default', label: '默认白', bg: '#f5f5f5', color: '#333333' },
        { id: 'eye', label: '护眼绿', bg: '#d4e6d1', color: '#2c3e2f' },
        { id: 'warm', label: '经典黄', bg: '#efe5cd', color: '#4a3b2c' },
        { id: 'dark', label: '暗夜黑', bg: '#2a2a3a', color: '#e0e0e0' },
        { id: 'open', label: 'Open圆润', bg: '#f5f5f7', color: '#333333' }
    ];
    var chipsHtml = presets.map(function (p) {
        return '<button type="button" class="wps-theme-chip theme-quick-btn' + (cur === p.id ? ' is-active' : '') + '" data-theme="' + p.id + '" ' +
            'style="background:' + p.bg + '; color:' + p.color + ';">' + p.label + '</button>';
    }).join('');

    return `
        <div class="wps-sheet wps-sheet-wide">
            <div class="wps-card">
                <div class="wps-card-head">主题<span class="wps-card-head-note">切换界面主题，或在已有主题上追加自定义样式</span></div>

                <div class="wps-theme-chips">${chipsHtml}</div>
                <div class="wps-hint">点击立即生效，无需保存</div>

                <div class="wps-block">
                    <div class="wps-block-title">自定义 CSS</div>
                    <div class="wps-field">
                        <textarea id="customCssInput" class="wps-textarea" style="height:200px; font-family:monospace;" placeholder="/* 在这里输入自定义 CSS */&#10;&#10;/* 示例：修改书籍标题颜色 */&#10;.book-cover h4 { color: #9b784e; }">${escapeHtml(customCss)}</textarea>
                        <div class="wps-hint">修改后点击「保存主题设置」生效</div>
                    </div>
                </div>

                <div class="wps-card-actions">
                    <button id="saveThemeBtn" class="wps-btn wps-btn-primary">保存主题设置</button>
                </div>
            </div>
        </div>
    `;
}

function getCurrentTheme() {
    return localStorage.getItem('app_theme') || 'default';
}

function bindThemeEvents() {
    // 快速切换主题
    var themeBtns = document.querySelectorAll('.theme-quick-btn');
    for (var i = 0; i < themeBtns.length; i++) {
        themeBtns[i].onclick = function() {
            applyTheme(this.getAttribute('data-theme'));
            // 更新选中态
            var allBtns = document.querySelectorAll('.theme-quick-btn');
            for (var j = 0; j < allBtns.length; j++) allBtns[j].classList.remove('is-active');
            this.classList.add('is-active');
        };
    }
    
    var saveBtn = document.getElementById('saveThemeBtn');
    if (saveBtn) {
        saveBtn.onclick = function() {
            var css = document.getElementById('customCssInput').value;
            appSettings.theme.customCss = css;
            saveAppSettings();
            wpsToast('主题设置已保存并生效');
        };
    }
}

function applyTheme(theme) {
    var link = document.getElementById('themeStyle');
    if (link) {
        link.href = 'themes/' + theme + '.css';
    }
    document.body.classList.remove('theme-default', 'theme-eye', 'theme-warm', 'theme-dark', 'theme-open');
    document.body.classList.add('theme-' + theme);
    localStorage.setItem('app_theme', theme);
    // 重新应用自定义 CSS
    applyCustomCss(appSettings.theme.customCss);
    // 主题底色变了，自定义背景的标签页贴图要跟着重算
    if (typeof restoreCustomBackground === 'function') restoreCustomBackground();
}

// ============================================================
// ========== 备份设置 ==========
// ============================================================

function renderBackupTab() {
    var backup = appSettings.backup;
    var mail = appSettings.mail;
    var encrypted = !!backup.encrypt;
    var gitMode = !!backup.git;

    return `
        <div class="wps-sheet wps-sheet-wide">
            <div class="wps-card">
                <div class="wps-card-head">备份<span class="wps-card-head-note">自动 / 手动备份、增量与加密，保护你的写作成果</span></div>

                <div class="wps-switch-row">
                    <div class="wps-switch-text">
                        <strong>按间隔自动备份</strong>
                        <span>按设定间隔自动备份全部书籍与创作资料</span>
                    </div>
                    <label class="wps-switch">
                        <input type="checkbox" id="backupAuto" ${backup.autoBackup ? 'checked' : ''}>
                        <span class="wps-switch-track"></span>
                    </label>
                </div>
                <div id="backupIntervalDiv" class="wps-field" style="${backup.autoBackup ? '' : 'display:none;'}">
                    <label>备份间隔</label>
                    <select id="backupInterval" class="wps-select">
                        <option value="1" ${backup.interval === 1 ? 'selected' : ''}>1 分钟</option>
                        <option value="3" ${backup.interval === 3 ? 'selected' : ''}>3 分钟</option>
                        <option value="5" ${backup.interval === 5 ? 'selected' : ''}>5 分钟</option>
                        <option value="10" ${backup.interval === 10 ? 'selected' : ''}>10 分钟</option>
                        <option value="15" ${backup.interval === 15 ? 'selected' : ''}>15 分钟</option>
                        <option value="30" ${backup.interval === 30 ? 'selected' : ''}>30 分钟</option>
                        <option value="60" ${backup.interval === 60 ? 'selected' : ''}>60 分钟</option>
                    </select>
                    <div class="wps-hint">每次备份会生成「书名 / 年月日 / 年月日时分秒」目录，一个章节一个 TXT</div>                </div>

                <div class="wps-block">
                    <div class="wps-block-title">备份位置</div>
                    <div class="wps-field">
                        <div style="display:flex; gap:8px; align-items:center;">
                            <input type="text" id="backupPath" value="${escapeHtml(backup.path)}" placeholder="备份文件夹路径…" style="flex:1; min-width:0;">
                            <button id="browseBackupPath" type="button" class="wps-btn">浏览</button>
                            <button id="openBackupPath" type="button" class="wps-btn">打开</button>
                        </div>
                        <div class="wps-hint">每本书一个文件夹：章节 TXT + 这本书自己的大纲 / 设定 / 词典 / 角色 / 时间线 / 笔记</div>
                    </div>
                </div>

                <div class="wps-block">
                    <div class="wps-block-title">手动备份</div>
                    <div class="wps-block-desc" id="lastBackupTip">手动执行一次完整备份</div>
                    <div class="wps-btn-row">
                        <button id="manualBackupBtn" type="button" class="wps-btn wps-btn-primary">立即备份</button>
                    </div>
                </div>

                <div class="wps-block">
                    <div class="wps-block-title">增量备份</div>
                    <div class="wps-block-desc">类 Git，只保存改动的内容，省空间</div>
                    <div class="wps-switch-row">
                        <div class="wps-switch-text">
                            <strong>只保存改动的内容</strong>
                            <span>记录每次备份的新增 / 删除行数；当前版本目录只保留最新文本</span>
                        </div>
                        <label class="wps-switch">
                            <input type="checkbox" id="backupGit" ${gitMode ? 'checked' : ''}>
                            <span class="wps-switch-track"></span>
                        </label>
                    </div>
                    <div class="wps-btn-row" style="margin-top:12px;">
                        <button id="viewBackupLogBtn" type="button" class="wps-btn">查看备份历史</button>
                    </div>
                </div>

                <div class="wps-block">
                    <div class="wps-block-title">备份加密</div>
                    <div class="wps-switch-row">
                        <div class="wps-switch-text">
                            <strong>加密备份文件</strong>
                            <span>把每个 TXT 加密成密文，打开需要密码</span>
                        </div>
                        <label class="wps-switch">
                            <input type="checkbox" id="backupEncrypt" ${encrypted ? 'checked' : ''}>
                            <span class="wps-switch-track"></span>
                        </label>
                    </div>
                    <div id="backupPasswordDiv" style="${encrypted ? '' : 'display:none;'}">
                        <div class="wps-field">
                            <label>备份密码</label>
                            <input type="password" id="backupPassword" value="${escapeHtml(backup.password || '')}" placeholder="备份加密密码（至少 4 位）">
                            <div class="wps-hint">密码只保存在本机设置里，忘记密码将无法解密备份，请自己记牢</div>
                        </div>
                    </div>
                    <div class="wps-btn-row" style="margin-top:12px;">
                        <button id="decryptBackupBtn" type="button" class="wps-btn">解密某个备份文件夹</button>
                    </div>
                </div>

                <div class="wps-block">
                    <div class="wps-block-title">邮件备份</div>
                    <div class="wps-block-desc">把全部书籍打包成 ZIP，定时发到「邮箱」里设置的收件地址（不用自己开电脑找文件夹）</div>
                    <div class="wps-switch-row">
                        <div class="wps-switch-text">
                            <strong>定时把备份发到邮箱</strong>
                            <span>${mailReady() ? '发到 ' + escAttr(appSettings.mail.receive) : '还没配置 SMTP，请先到「邮箱」里填好'}</span>
                        </div>
                        <label class="wps-switch">
                            <input type="checkbox" id="backupMail" ${mail.backupMail ? 'checked' : ''}>
                            <span class="wps-switch-track"></span>
                        </label>
                    </div>
                    <div id="backupMailDiv" style="${mail.backupMail ? '' : 'display:none;'}">
                        <div class="wps-field">
                            <label>发送频率</label>
                            <select id="backupMailInterval" class="wps-select">
                                <option value="6" ${mail.backupInterval === 6 ? 'selected' : ''}>每 6 小时</option>
                                <option value="12" ${mail.backupInterval === 12 ? 'selected' : ''}>每 12 小时</option>
                                <option value="24" ${mail.backupInterval === 24 ? 'selected' : ''}>每天</option>
                                <option value="72" ${mail.backupInterval === 72 ? 'selected' : ''}>每 3 天</option>
                                <option value="168" ${mail.backupInterval === 168 ? 'selected' : ''}>每周</option>
                            </select>
                            <div class="wps-hint" id="lastMailTip">上次发送：${mail.lastMailTime ? escAttr(new Date(mail.lastMailTime).toLocaleString()) : '还没发送过'}</div>
                        </div>
                    </div>
                    <div class="wps-btn-row" style="margin-top:12px;">
                        <button id="sendBackupMailBtn" type="button" class="wps-btn">立即发送备份邮件</button>
                    </div>
                </div>

                <div class="wps-card-actions">
                    <button id="saveBackupBtn" class="wps-btn wps-btn-primary">保存备份设置</button>
                </div>
            </div>
        </div>
    `;
}

// 收集大纲 / 时间线 / 角色 / 设定 / 笔记 / 词典（都存在 openwrite_* 键里）
// 备份结构：<备份根>/<书名>/<类型>/<日期>/<时间>/xxx.txt，每本书的资料互相独立
function collectBackupExtras() {
    var prefixMap = {
        'openwrite_outline_': '大纲',
        'openwrite_timeline_': '时间线',
        'openwrite_character_': '角色',
        'openwrite_setting_': '设定',
        'openwrite_note_': '笔记',
        'openwrite_dictionary_': '词典'
    };

    // 书 id -> 书名，用来把每本书的资料放进它自己的文件夹
    var bookTitles = {};
    var bookList = (typeof books !== 'undefined' && books) ? books : [];
    for (var b = 0; b < bookList.length; b++) {
        bookTitles[String(bookList[b].id)] = bookList[b].title || '未命名书籍';
    }

    var buckets = {};   // { 书名: { 类型: [ {name, content} ] } }
    for (var i = 0; i < localStorage.length; i++) {
        var key = localStorage.key(i);
        if (!key) continue;
        var prefix = null;
        var folder = null;
        for (var p in prefixMap) {
            if (key.indexOf(p) === 0) { prefix = p; folder = prefixMap[p]; break; }
        }
        if (!folder) continue;

        var bookId = key.slice(prefix.length) || 'global';
        var bookTitle = bookTitles[bookId] || '其他';
        var raw = localStorage.getItem(key) || '';
        var content = raw;
        try { content = JSON.stringify(JSON.parse(raw), null, 2); } catch (e) {}

        if (!buckets[bookTitle]) buckets[bookTitle] = {};
        if (!buckets[bookTitle][folder]) buckets[bookTitle][folder] = [];
        buckets[bookTitle][folder].push({ name: bookId, content: content });
    }

    var extras = [];
    for (var title in buckets) {
        for (var type in buckets[title]) {
            extras.push({ book: title, folder: type, files: buckets[title][type] });
        }
    }
    return extras;
}

function backupOptions() {
    var b = appSettings.backup;
    return {
        encrypt: !!b.encrypt,
        password: b.password || '',
        git: !!b.git
    };
}

// 执行一次备份；mode = 'manual' | 'auto'
function performBackup(mode) {
    if (!(window.electron && window.electron.runBackup)) {
        wpsToast('备份仅在桌面应用中可用', 'error');
        return Promise.resolve({ success: false });
    }
    var path = (appSettings.backup.path || '').trim() || getDefaultBackupPath();
    appSettings.backup.path = path;
    var payload = {
        rootPath: path,
        books: (typeof books !== 'undefined' && books) ? books : [],
        extras: collectBackupExtras(),
        options: backupOptions()
    };
    return window.electron.runBackup(payload).then(function (res) {
        if (!res || !res.success) {
            if (typeof updateBackupStatus === 'function') updateBackupStatus('备份失败', false);
            wpsToast('备份失败：' + ((res && res.error) || '未知错误'), 'error');
            return res || { success: false };
        }
        var tip = document.getElementById('lastBackupTip');
        if (tip) {
            tip.textContent = '上次备份：' + new Date().toLocaleString() + '（' + res.files + ' 个文件' + (res.mode === 'git' ? '，增量' : '') + (res.encrypted ? '，已加密' : '') + '）';
        }
        localStorage.setItem('last_backup_time', new Date().toISOString());
        if (typeof updateBackupStatus === 'function') {
            updateBackupStatus('已备份 ' + new Date().toLocaleTimeString(), true);
        }
        if (mode === 'manual') {
            wpsToast('备份完成：' + res.files + ' 个文件');
        }
        return res;
    }).catch(function (err) {
        if (typeof updateBackupStatus === 'function') updateBackupStatus('备份失败', false);
        wpsToast('备份失败：' + err.message, 'error');
        return { success: false, error: err.message };
    });
}

// 自动备份定时器
var autoBackupTimer = null;
function restartAutoBackup() {
    if (autoBackupTimer) { clearInterval(autoBackupTimer); autoBackupTimer = null; }
    var b = appSettings.backup;
    if (!b.autoBackup) return;
    var ms = Math.max(1, parseInt(b.interval, 10) || 5) * 60 * 1000;
    autoBackupTimer = setInterval(function () { performBackup('auto'); }, ms);
}

// ============================================================
// 备份历史 · 版本对比面板
// 入口仍是设置 → 备份 →「查看备份历史」（showBackupLog），面板改成三栏：
//   左：记录列表（每条带「下载」）  中：该版本相对上一版本的真实差异  右：上一版本（原版本）全文
// 内容来源见 collectChapterVersionRecords / collectGitBackupRecords
// ============================================================

// 图标统一用项目自绘 SVG（WPS.icon），没有图标系统时退回纯文字
function backupLogIcon(name, fallback) {
    if (typeof WPS !== 'undefined' && WPS.icon) {
        try { return WPS.icon(name); } catch (e) {}
    }
    return fallback || '';
}

// 章节历史快照存的是 HTML，比对 / 下载前先转成纯文本
function backupLogHtmlToText(html) {
    var raw = String(html == null ? '' : html);
    if (!raw) return '';
    if (typeof ChapterHistory !== 'undefined' && ChapterHistory.htmlToText) {
        try { return ChapterHistory.htmlToText(raw); } catch (e) {}
    }
    // 兜底：简单去标签
    var div = document.createElement('div');
    div.innerHTML = raw.replace(/<\s*br\s*\/?>/gi, '\n');
    var blocks = div.querySelectorAll('p,div,h1,h2,h3,li');
    for (var i = 0; i < blocks.length; i++) blocks[i].appendChild(document.createTextNode('\n'));
    return (div.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
}

// 真实的行级 diff（LCS），返回 [{ type: 'same' | 'add' | 'del', text }]
// 文本过大时退化成「整段替换」，避免 DP 把界面算卡死
function diffBackupLines(oldText, newText) {
    var a = String(oldText == null ? '' : oldText).split('\n');
    var b = String(newText == null ? '' : newText).split('\n');
    var ops = [];

    // 先掐掉公共前缀 / 后缀，DP 只算中间真正变了的部分
    var start = 0;
    while (start < a.length && start < b.length && a[start] === b[start]) start++;
    var endA = a.length, endB = b.length;
    while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) { endA--; endB--; }

    for (var s = 0; s < start; s++) ops.push({ type: 'same', text: a[s] });

    var midA = a.slice(start, endA);
    var midB = b.slice(start, endB);
    var n = midA.length, m = midB.length;

    if (n * m > 4000000) {
        // 太大：整段删除 + 整段新增，仍然是真实比对结果
        if (n) ops.push({ type: 'del', text: midA.join('\n') });
        if (m) ops.push({ type: 'add', text: midB.join('\n') });
    } else {
        var i, j;
        var dp = [];
        for (i = 0; i <= n; i++) dp.push(new Uint32Array(m + 1));
        for (i = n - 1; i >= 0; i--) {
            for (j = m - 1; j >= 0; j--) {
                dp[i][j] = midA[i] === midB[j]
                    ? dp[i + 1][j + 1] + 1
                    : Math.max(dp[i + 1][j], dp[i][j + 1]);
            }
        }
        i = 0; j = 0;
        while (i < n && j < m) {
            if (midA[i] === midB[j]) { ops.push({ type: 'same', text: midA[i] }); i++; j++; }
            else if (dp[i + 1][j] >= dp[i][j + 1]) { ops.push({ type: 'del', text: midA[i] }); i++; }
            else { ops.push({ type: 'add', text: midB[j] }); j++; }
        }
        while (i < n) { ops.push({ type: 'del', text: midA[i] }); i++; }
        while (j < m) { ops.push({ type: 'add', text: midB[j] }); j++; }
    }

    for (var e = endA; e < a.length; e++) ops.push({ type: 'same', text: a[e] });
    return ops;
}

// 把连续的同类行合成一块，减少 DOM 节点
function groupBackupDiff(ops) {
    var groups = [];
    for (var i = 0; i < ops.length; i++) {
        var last = groups[groups.length - 1];
        if (last && last.type === ops[i].type) last.lines.push(ops[i].text);
        else groups.push({ type: ops[i].type, lines: [ops[i].text] });
    }
    return groups;
}

// 左栏记录来源 1：localStorage 里的章节历史快照 chapter_versions_<书>_<章>
// 每章按时间升序连成链，prev 指向上一条，即「上一版本」
function collectChapterVersionRecords(records) {
    var prefix = 'chapter_versions_';
    var bookNames = {};
    var chapterNames = {};
    if (typeof books !== 'undefined' && books) {
        for (var i = 0; i < books.length; i++) {
            var bk = books[i];
            var bid = String(bk.id);
            bookNames[bid] = bk.title || '未命名书籍';
            var vols = bk.volumes || [];
            for (var v = 0; v < vols.length; v++) {
                var chs = vols[v].chapters || [];
                for (var c = 0; c < chs.length; c++) {
                    chapterNames[bid + '|' + String(chs[c].id)] = chs[c].title || '未命名章节';
                }
            }
        }
    }

    var keys = [];
    for (var k = 0; k < localStorage.length; k++) {
        var key = localStorage.key(k);
        if (key && key.indexOf(prefix) === 0) keys.push(key);
    }

    for (var ki = 0; ki < keys.length; ki++) {
        var rest = keys[ki].slice(prefix.length);
        var sep = rest.indexOf('_');
        var bookId = sep >= 0 ? rest.slice(0, sep) : rest;
        var chapterId = sep >= 0 ? rest.slice(sep + 1) : '';
        var list = null;
        try { list = JSON.parse(localStorage.getItem(keys[ki]) || '[]'); } catch (e) { list = null; }
        if (!list || !list.length) continue;

        var vers = list.slice().sort(function (x, y) { return (x.t || 0) - (y.t || 0); });
        var prevRec = null;
        for (var vi = 0; vi < vers.length; vi++) {
            var item = vers[vi];
            var text = backupLogHtmlToText(item.content);
            var rec = {
                source: 'chapter',
                t: item.t || 0,
                timeText: item.time || (item.t ? new Date(item.t).toLocaleString() : ''),
                bookTitle: bookNames[bookId] || '其他',
                title: item.title || chapterNames[bookId + '|' + chapterId] || '未命名章节',
                text: text,
                words: item.words || text.replace(/\s/g, '').length,
                prev: prevRec
            };
            records.push(rec);
            prevRec = rec;
        }
    }
}

// 左栏记录来源 2：增量备份日志（<备份根>/.wpsgit/log.json）
// 日志里只有每个文件的新增 / 删除行数，没有全文，因此 text 置 null 走降级展示
function collectGitBackupRecords(entries, records) {
    if (!entries || !entries.length) return;
    var list = entries.slice().sort(function (x, y) {
        return new Date(x.time || 0).getTime() - new Date(y.time || 0).getTime();
    });
    var prevRec = null;
    for (var i = 0; i < list.length; i++) {
        var e = list[i];
        var timeText = e.label || (e.time ? new Date(e.time).toLocaleString() : '');
        var rec = {
            source: 'git',
            t: new Date(e.time || 0).getTime() || 0,
            timeText: timeText,
            title: '增量备份',
            bookTitle: '',
            text: null,
            files: e.files || 0,
            books: e.books || 0,
            added: e.added || 0,
            removed: e.removed || 0,
            changes: e.changes || [],
            prev: prevRec
        };
        records.push(rec);
        prevRec = rec;
    }
}

// 下载该版本全文：Blob + 临时 <a download>
function backupVersionFileName(rec) {
    var base = (rec.title || '未命名') + '_' + (rec.timeText || '');
    base = base.replace(/[\\/:*?"<>|\r\n\t]/g, '-').replace(/\s+/g, ' ').trim();
    if (base.length > 80) base = base.slice(0, 80);
    return base + '.txt';
}

function downloadBackupVersionText(rec) {
    if (!rec || typeof rec.text !== 'string') {
        if (typeof wpsToast === 'function') wpsToast('这条备份记录没有保存全文，无法下载', 'warn');
        return;
    }
    var blob = new Blob([rec.text], { type: 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = backupVersionFileName(rec);
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    setTimeout(function () {
        URL.revokeObjectURL(url);
        if (link.parentNode) link.parentNode.removeChild(link);
    }, 500);
}

// 入口：设置 → 备份 →「查看备份历史」
function showBackupLog() {
    var records = [];
    collectChapterVersionRecords(records);

    function done(gitEntries) {
        collectGitBackupRecords(gitEntries || [], records);
        renderBackupLogPanel(records);
    }

    if (window.electron && window.electron.readBackupLog) {
        window.electron.readBackupLog(appSettings.backup.path).then(function (res) {
            done((res && res.entries) || []);
        }).catch(function () { done([]); });
    } else {
        done([]);
    }
}

function renderBackupLogPanel(records) {
    var old = document.getElementById('backupLogModal');
    if (old) old.remove();

    records.sort(function (x, y) { return y.t - x.t; });
    var total = records.length;
    if (records.length > 400) records = records.slice(0, 400); // 只渲染最近的 400 条，避免一次铺几千行

    var rows = records.map(function (r, i) {
        var tag = r.source === 'git' ? '备份记录' : '章节版本';
        var desc = r.source === 'git'
            ? (r.files || 0) + ' 个文件 · +' + r.added + ' / -' + r.removed
            : r.bookTitle + ' · ' + r.words + ' 字';
        var action = (typeof r.text === 'string')
            ? '<button type="button" class="wps-bk-dl" data-idx="' + i + '">下载</button>'
            : '<span class="wps-bk-nodl">无全文</span>';
        return '<div class="wps-bk-row" data-idx="' + i + '">' +
            '<div class="wps-bk-row-main">' +
            '<div class="wps-bk-row-time">' + escapeHtml(r.timeText || '时间未知') +
            '<span class="wps-bk-tag">' + tag + '</span></div>' +
            '<div class="wps-bk-row-desc">' + escapeHtml(desc) + '</div>' +
            '</div>' + action + '</div>';
    }).join('');

    var emptyHtml = '<div class="wps-bk-empty">还没有备份 / 版本记录。<br>' +
        '开启「增量备份」并备份一次，或在编辑器里保存章节（会自动记录章节历史快照）后，这里就会出现可对比的记录。</div>';

    var html = '<div id="backupLogModal" class="wps-bk-modal">' +
        '<div class="wps-bk-panel">' +
        '<div class="wps-bk-head">' +
        '<div class="wps-bk-title">' + backupLogIcon('history') + '备份历史 · 版本对比' +
        '<span class="wps-bk-note">共 ' + total + ' 条记录' + (total > records.length ? '（只显示最近 ' + records.length + ' 条）' : '') + '</span></div>' +
        '<button type="button" class="wps-bk-close" id="backupLogClose">' + backupLogIcon('x') + '</button>' +
        '</div>' +
        '<div class="wps-bk-cols">' +
        '<div class="wps-bk-col wps-bk-col-list">' +
        '<div class="wps-bk-col-head"><span>记录</span><span class="wps-bk-col-extra">' + records.length + '</span></div>' +
        '<div class="wps-bk-col-body"><div class="wps-bk-list">' + (rows || emptyHtml) + '</div></div>' +
        '</div>' +
        '<div class="wps-bk-col wps-bk-col-mid">' +
        '<div class="wps-bk-col-head wps-bk-mid-head"><span>差异</span><span class="wps-bk-col-extra">相对上一版本</span></div>' +
        '<div class="wps-bk-col-body wps-bk-text wps-bk-mid-body">' +
        '<div class="wps-bk-hint">左侧选一条记录，这里显示它相对上一版本的真实差异：绿色背景是新增，红色删除线是删除。</div></div>' +
        '</div>' +
        '<div class="wps-bk-col wps-bk-col-right">' +
        '<div class="wps-bk-col-head wps-bk-right-head"><span>原版本</span><span class="wps-bk-col-extra"></span></div>' +
        '<div class="wps-bk-col-body wps-bk-text wps-bk-right-body">' +
        '<div class="wps-bk-hint">这里显示上一版本的原文，用来对照。</div></div>' +
        '</div>' +
        '</div></div></div>';

    document.body.insertAdjacentHTML('beforeend', html);

    var modal = document.getElementById('backupLogModal');
    var closeBtn = document.getElementById('backupLogClose');
    modal.addEventListener('click', function (e) { if (e.target === modal) modal.remove(); });
    if (closeBtn) closeBtn.onclick = function () { modal.remove(); };

    bindBackupLogPanel(modal, records);
}

function bindBackupLogPanel(panel, records) {
    if (!panel) return;
    var listEl = panel.querySelector('.wps-bk-list');
    var midHead = panel.querySelector('.wps-bk-mid-head');
    var midBody = panel.querySelector('.wps-bk-mid-body');
    var rightHead = panel.querySelector('.wps-bk-right-head');
    var rightBody = panel.querySelector('.wps-bk-right-body');

    function setHead(el, label, extra) {
        if (!el) return;
        el.innerHTML = '<span>' + escapeHtml(label) + '</span>' +
            '<span class="wps-bk-col-extra">' + escapeHtml(extra || '') + '</span>';
    }

    function select(index) {
        var rec = records[index];
        if (!rec) return;
        var rows = listEl.querySelectorAll('.wps-bk-row');
        for (var i = 0; i < rows.length; i++) {
            if (i === index) rows[i].classList.add('active');
            else rows[i].classList.remove('active');
        }

        var prev = rec.prev || null;

        // 增量备份记录：只有增删行数统计，没有全文 → 明确说明并降级
        if (rec.source === 'git') {
            setHead(midHead, '差异', '增量备份记录');
            var changeRows = (rec.changes || []).slice(0, 80).map(function (c) {
                return '<div class="wps-bk-change">' + escapeHtml(c.file || '') +
                    ' <span class="wps-bk-plus">+' + (c.added || 0) + '</span>' +
                    ' <span class="wps-bk-minus">-' + (c.removed || 0) + '</span></div>';
            }).join('');
            midBody.innerHTML = '<div class="wps-bk-hint">增量备份日志只保存每个文件的新增 / 删除行数，没有保存全文，所以无法逐字比对。 ' +
                '合计新增 ' + rec.added + ' 行、删除 ' + rec.removed + ' 行。</div>' +
                (changeRows || '<div class="wps-bk-hint">这次备份没有记录到具体文件的改动。</div>');
            setHead(rightHead, '原版本', rec.prev ? rec.prev.timeText : '无');
            rightBody.innerHTML = '<div class="wps-bk-hint">这条记录没有保存全文，右栏没有可对照的原文。</div>';
            return;
        }

        // 章节版本：与同章节的上一条快照做真实行级 diff
        var prevText = prev ? (prev.text || '') : '';
        var ops = diffBackupLines(prevText, rec.text || '');
        var addedLines = 0, removedLines = 0;
        for (var o = 0; o < ops.length; o++) {
            if (ops[o].type === 'add') addedLines++;
            else if (ops[o].type === 'del') removedLines++;
        }

        setHead(midHead, '差异', '+' + addedLines + ' / -' + removedLines + ' 行');

        var hint = prev
            ? ''
            : '<div class="wps-bk-hint">这是该「' + escapeHtml(rec.title) + '」保存的最早版本，没有更早的版本可以对比，下面全部按新增显示。</div>';

        if (addedLines === 0 && removedLines === 0) {
            midBody.innerHTML = hint + '<div class="wps-bk-hint">这条记录与上一版本内容完全一样，没有改动。</div>';
        } else {
            var groups = groupBackupDiff(ops);
            var html = '';
            var rendered = 0;
            for (var g = 0; g < groups.length; g++) {
                var cls = groups[g].type === 'add' ? 'wps-bk-diff-add'
                    : (groups[g].type === 'del' ? 'wps-bk-diff-del' : 'wps-bk-diff-same');
                var text = groups[g].lines.join('\n');
                if (rendered > 20000) { html += '<div class="wps-bk-hint">内容过长，后面的部分没有展开。</div>'; break; }
                html += '<div class="' + cls + '">' + escapeHtml(text) + '</div>';
                rendered += groups[g].lines.length;
            }
            midBody.innerHTML = hint + html;
        }

        if (prev) {
            setHead(rightHead, '原版本', (prev.timeText || '') + ' · ' + (prev.words || 0) + ' 字');
            rightBody.innerHTML = '<div class="wps-bk-prev">' +
                (prev.text ? escapeHtml(prev.text) : '<span class="wps-bk-hint-inline">上一版本内容为空</span>') + '</div>';
        } else {
            setHead(rightHead, '原版本', '无');
            rightBody.innerHTML = '<div class="wps-bk-hint">没有上一版本，右栏没有可对照的原文。</div>';
        }
    }

    if (listEl) {
        // 事件委托：点「下载」只下载，不触发整行选中
        listEl.addEventListener('click', function (e) {
            var target = e.target;
            if (!target || !target.closest) return;
            var dl = target.closest('.wps-bk-dl');
            if (dl) {
                e.stopPropagation();
                var di = parseInt(dl.getAttribute('data-idx'), 10);
                downloadBackupVersionText(records[di]);
                return;
            }
            var row = target.closest('.wps-bk-row');
            if (!row) return;
            select(parseInt(row.getAttribute('data-idx'), 10));
        });
    }

    if (records.length) select(0);
}

function decryptBackupFolderFlow() {
    if (!(window.electron && window.electron.openDirectoryDialog)) return;
    window.electron.openDirectoryDialog().then(function (result) {
        if (!result || !result.filePaths || !result.filePaths[0]) return;
        var dir = result.filePaths[0];
        var pwd = prompt('请输入该备份的加密密码：');
        if (!pwd) return;
        window.electron.decryptBackupFolder(dir, pwd).then(function (res) {
            if (res && res.success) {
                wpsToast('已解密 ' + res.count + ' 个文件到：' + res.path);
            } else {
                wpsToast('解密失败：' + ((res && res.error) || '未知错误'), 'error');
            }
        });
    });
}

function bindBackupEvents() {
    var autoCheckbox = document.getElementById('backupAuto');
    var intervalDiv = document.getElementById('backupIntervalDiv');

    if (autoCheckbox) {
        autoCheckbox.onchange = function () {
            intervalDiv.style.display = this.checked ? 'block' : 'none';
        };
    }

    var encryptCheckbox = document.getElementById('backupEncrypt');
    if (encryptCheckbox) {
        encryptCheckbox.onchange = function () {
            var div = document.getElementById('backupPasswordDiv');
            if (div) div.style.display = this.checked ? 'block' : 'none';
        };
    }

    var browseBtn = document.getElementById('browseBackupPath');
    if (browseBtn) {
        browseBtn.onclick = function () {
            if (window.electron && window.electron.openDirectoryDialog) {
                window.electron.openDirectoryDialog().then(function (result) {
                    if (result && result.filePaths && result.filePaths[0]) {
                        document.getElementById('backupPath').value = result.filePaths[0];
                    }
                });
            } else {
                wpsToast('浏览器预览模式请手动输入路径', 'warn');
            }
        };
    }

    var openBtn = document.getElementById('openBackupPath');
    if (openBtn) {
        openBtn.onclick = function () {
            var p = (document.getElementById('backupPath').value || '').trim() || getDefaultBackupPath();
            if (window.electron && window.electron.openBackupFolder) {
                window.electron.openBackupFolder(p).then(function (res) {
                    if (!res || !res.success) wpsToast('打开失败：' + ((res && res.error) || '未知错误'), 'error');
                });
            } else {
                wpsToast('浏览器预览模式无法打开文件夹', 'warn');
            }
        };
    }

    var manualBtn = document.getElementById('manualBackupBtn');
    if (manualBtn) {
        manualBtn.onclick = function () {
            var btn = this;
            var oldText = btn.textContent;
            btn.disabled = true;
            btn.textContent = '备份中…';
            // 先把当前路径存进设置，避免立即备份与保存按钮不一致
            appSettings.backup.path = (document.getElementById('backupPath').value || '').trim() || getDefaultBackupPath();
            performBackup('manual').then(function () {
                btn.disabled = false;
                btn.textContent = oldText;
            });
        };
    }

    var logBtn = document.getElementById('viewBackupLogBtn');
    if (logBtn) logBtn.onclick = showBackupLog;

    var mailCheckbox = document.getElementById('backupMail');
    var mailDiv = document.getElementById('backupMailDiv');
    if (mailCheckbox && mailDiv) {
        mailCheckbox.onchange = function () {
            mailDiv.style.display = this.checked ? 'block' : 'none';
        };
    }

    var sendMailBtn = document.getElementById('sendBackupMailBtn');
    if (sendMailBtn) {
        sendMailBtn.onclick = function () {
            var btn = this;
            var oldText = btn.textContent;
            btn.disabled = true;
            btn.textContent = '打包发送中…';
            sendBackupMail(true).then(function () {
                btn.disabled = false;
                btn.textContent = oldText;
            });
        };
    }

    var decBtn = document.getElementById('decryptBackupBtn');
    if (decBtn) decBtn.onclick = decryptBackupFolderFlow;

    var saveBtn = document.getElementById('saveBackupBtn');
    if (saveBtn) {
        saveBtn.onclick = function () {
            var auto = document.getElementById('backupAuto').checked;
            var interval = parseInt(document.getElementById('backupInterval').value) || 5;
            var pathValue = (document.getElementById('backupPath').value || '').trim() || getDefaultBackupPath();
            var encrypt = document.getElementById('backupEncrypt').checked;
            var password = (document.getElementById('backupPassword').value || '').trim();
            var git = document.getElementById('backupGit').checked;

            if (encrypt && password.length < 4) {
                wpsToast('开启加密时，备份密码至少 4 位', 'error');
                return;
            }

            var mailOn = document.getElementById('backupMail').checked;
            var mailInterval = parseInt(document.getElementById('backupMailInterval').value, 10) || 24;
            if (mailOn && !mailReady()) {
                wpsToast('请先到「邮箱」里填好 SMTP 配置和收件邮箱', 'error');
                return;
            }

            appSettings.backup.autoBackup = auto;
            appSettings.backup.interval = interval;
            appSettings.backup.path = pathValue;
            appSettings.backup.encrypt = encrypt;
            appSettings.backup.password = encrypt ? password : '';
            appSettings.backup.git = git;
            appSettings.mail.backupMail = mailOn;
            appSettings.mail.backupInterval = mailInterval;

            saveAppSettings();
            restartAutoBackup();
            restartMailBackup();
            wpsToast('备份设置已保存' + (auto ? '，每 ' + interval + ' 分钟自动备份' : ''));
        };
    }
}

// ============================================================
// ========== 界面显示 ==========
// ============================================================

function uiSwitchRow(key, title, desc, locked) {
    var ui = appSettings.ui || {};
    var on = locked ? true : ui[key] !== false;
    return '<div class="wps-switch-row' + (locked ? ' is-locked' : '') + '">' +
        '<div class="wps-switch-text">' +
            '<strong>' + title + '</strong>' +
            '<span>' + desc + '</span>' +
        '</div>' +
        '<label class="wps-switch">' +
            '<input type="checkbox" data-ui="' + key + '"' + (on ? ' checked' : '') + (locked ? ' disabled' : '') + '>' +
            '<span class="wps-switch-track"></span>' +
        '</label>' +
    '</div>';
}

function renderUiTab() {
    return `
        <div class="wps-sheet wps-sheet-wide">
            <div class="wps-card">
                <div class="wps-card-head">主页菜单栏<span class="wps-card-head-note">不想看到的菜单直接关掉，布局会自动收紧（设置不能关闭）</span></div>
                ${uiSwitchRow('menuBooks', '书籍', '主页左侧菜单里的「书籍」入口')}
                ${uiSwitchRow('menuStats', '数据', '字数统计与写作数据')}
                ${uiSwitchRow('menuSettings', '设置', '设置入口，为了保证随时能改回来，始终显示', true)}
                ${uiSwitchRow('menuOutside', '外面', '外面页面')}
                ${uiSwitchRow('menuTemplates', '模板', '人物、情节、世界观、结构模板库')}
                ${uiSwitchRow('menuMaterials', '素材', '打开并阅读 .chm 素材文件')}
                ${uiSwitchRow('menuAbout', '关于', '关于本软件')}
            </div>

            <div class="wps-card">
                <div class="wps-card-head">写作界面<span class="wps-card-head-note">打开书籍后看到的工具栏与左右侧边栏</span></div>
                ${uiSwitchRow('toolbar', '顶部工具栏', '导出、主题、字体、保存这些按钮所在的那一栏')}
                ${uiSwitchRow('leftSidebar', '左侧边栏', '章节、书库、历史记录')}
                ${uiSwitchRow('rightSidebar', '右侧边栏', '大纲、设定、历史、双开这些按钮所在的那一栏')}
            </div>
        </div>
    `;
}

function bindUiEvents() {
    var labels = {
        menuBooks: '书籍', menuStats: '数据', menuOutside: '外面', menuTemplates: '模板', menuMaterials: '素材', menuAbout: '关于',
        toolbar: '顶部工具栏', leftSidebar: '左侧边栏', rightSidebar: '右侧边栏'
    };
    var inputs = document.querySelectorAll('#settingsContent input[data-ui]');
    for (var i = 0; i < inputs.length; i++) {
        inputs[i].onchange = function () {
            var key = this.getAttribute('data-ui');
            if (!appSettings.ui) appSettings.ui = {};
            appSettings.ui[key] = this.checked;
            // 立即生效：勾掉马上就能看到界面变化
            saveAppSettings();
            wpsToast((this.checked ? '已显示：' : '已隐藏：') + (labels[key] || key));
        };
    }
}

// ============================================================
// ========== 邮箱设置 ==========
// ============================================================

function mailConfig() {
    var m = appSettings.mail || {};
    return {
        host: (m.host || '').trim(),
        port: parseInt(m.port, 10) || 465,
        secure: m.secure !== false,
        user: (m.user || '').trim(),
        pass: m.pass || '',
        fromName: (m.senderName || '').trim(),
        to: (m.receive || '').trim()
    };
}

// SMTP 必填项是否齐全
function mailReady() {
    var c = mailConfig();
    return !!(c.host && c.user && c.pass && c.to);
}

// 渲染端统一出口：把当前 SMTP 配置 + 邮件内容交给主进程发送
function sendMailViaElectron(msg) {
    if (!(window.electron && window.electron.sendMail)) {
        return Promise.resolve({ success: false, error: '邮件功能仅在桌面应用中可用' });
    }
    var c = mailConfig();
    return window.electron.sendMail({
        host: c.host,
        port: c.port,
        secure: c.secure,
        user: c.user,
        pass: c.pass,
        fromName: c.fromName,
        to: msg.to || c.to,
        subject: msg.subject || '写作面板系统',
        text: msg.text || '',
        attachments: msg.attachments || []
    }).then(function (res) {
        return res || { success: false, error: '未知错误' };
    }).catch(function (err) {
        return { success: false, error: err.message };
    });
}

function renderMailTab() {
    var m = appSettings.mail;
    return `
        <div class="wps-sheet wps-sheet-wide">
            <div class="wps-card">
                <div class="wps-card-head">邮箱<span class="wps-card-head-note">配置 SMTP 发信；忘记启动密码时可用邮箱验证码解锁</span></div>

                <div class="wps-switch-row">
                    <div class="wps-switch-text">
                        <strong>启用邮箱功能</strong>
                        <span>开启后可用邮箱验证码找回密码、定时把备份发到邮箱</span>
                    </div>
                    <label class="wps-switch">
                        <input type="checkbox" id="mailEnabled" ${m.enabled ? 'checked' : ''}>
                        <span class="wps-switch-track"></span>
                    </label>
                </div>

                <div class="wps-block">
                    <div class="wps-block-title">SMTP 服务器</div>
                    <div class="wps-block-desc">QQ 邮箱 / 163 邮箱这里的「密码」要填授权码，不是登录密码</div>
                    <div class="wps-field-row">
                        <div class="wps-field">
                            <label>SMTP 服务器</label>
                            <input type="text" id="mailHost" value="${escAttr(m.host)}" placeholder="smtp.qq.com">
                        </div>
                        <div class="wps-field">
                            <label>端口</label>
                            <input type="text" id="mailPort" value="${escAttr(m.port)}" placeholder="465">
                        </div>
                        <div class="wps-field">
                            <label>加密方式</label>
                            <select id="mailSecure" class="wps-select">
                                <option value="ssl" ${m.secure ? 'selected' : ''}>SSL（一般 465）</option>
                                <option value="starttls" ${m.secure ? '' : 'selected'}>STARTTLS（一般 587）</option>
                            </select>
                        </div>
                    </div>
                    <div class="wps-field-row">
                        <div class="wps-field">
                            <label>邮箱账号</label>
                            <input type="text" id="mailUser" value="${escAttr(m.user)}" placeholder="your@qq.com">
                        </div>
                        <div class="wps-field">
                            <label>密码 / 授权码</label>
                            <input type="password" id="mailPass" value="${escAttr(m.pass)}" placeholder="邮箱授权码">
                        </div>
                    </div>
                    <div class="wps-field-row">
                        <div class="wps-field">
                            <label>发件人名称</label>
                            <input type="text" id="mailSenderName" value="${escAttr(m.senderName)}" placeholder="写作面板系统">
                        </div>
                        <div class="wps-field">
                            <label>收件邮箱</label>
                            <input type="text" id="mailReceive" value="${escAttr(m.receive)}" placeholder="验证码与备份都发到这里">
                            <div class="wps-hint">可以填自己同一个邮箱，等于「发给自己」</div>
                        </div>
                    </div>
                </div>

                <div class="wps-block">
                    <div class="wps-block-title">用邮箱找回密码</div>
                    <div class="wps-switch-row">
                        <div class="wps-switch-text">
                            <strong>允许邮箱验证码解锁</strong>
                            <span>锁屏界面会出现「用邮箱验证码解锁」，6 位验证码 10 分钟内有效</span>
                        </div>
                        <label class="wps-switch">
                            <input type="checkbox" id="mailRescue" ${m.rescue ? 'checked' : ''}>
                            <span class="wps-switch-track"></span>
                        </label>
                    </div>
                </div>

                <div class="wps-card-actions">
                    <button id="mailTestBtn" type="button" class="wps-btn">发送测试邮件</button>
                    <button id="saveMailBtn" type="button" class="wps-btn wps-btn-primary">保存邮箱设置</button>
                </div>
            </div>
        </div>
    `;
}

// 读取邮箱表单（测试邮件 / 保存都用它，避免两边取值不一致）
function readMailFields() {
    function val(id) {
        var el = document.getElementById(id);
        return el ? String(el.value || '').trim() : '';
    }
    var secureEl = document.getElementById('mailSecure');
    var enabledEl = document.getElementById('mailEnabled');
    var rescueEl = document.getElementById('mailRescue');
    return {
        enabled: !!(enabledEl && enabledEl.checked),
        host: val('mailHost'),
        port: parseInt(val('mailPort'), 10) || 465,
        secure: !secureEl || secureEl.value !== 'starttls',
        user: val('mailUser'),
        pass: val('mailPass'),
        senderName: val('mailSenderName'),
        receive: val('mailReceive'),
        rescue: !!(rescueEl && rescueEl.checked)
    };
}

function bindMailEvents() {
    var testBtn = document.getElementById('mailTestBtn');
    if (testBtn) {
        testBtn.onclick = function () {
            // 先把表单值写进内存，没保存也能测试
            var fields = readMailFields();
            for (var k in fields) appSettings.mail[k] = fields[k];
            var c = mailConfig();
            if (!c.host || !c.user || !c.pass || !c.to) {
                wpsToast('请先填完整服务器、账号、密码和收件邮箱', 'error');
                return;
            }
            var btn = this;
            btn.disabled = true;
            btn.textContent = '发送中…';
            sendMailViaElectron({
                subject: '写作面板系统 · 测试邮件',
                text: '这是一封测试邮件。\n收到它说明 SMTP 配置可用。\n\n发送时间：' + new Date().toLocaleString()
            }).then(function (res) {
                btn.disabled = false;
                btn.textContent = '发送测试邮件';
                if (res && res.success) wpsToast('测试邮件已发送，请查收 ' + c.to);
                else wpsToast('发送失败：' + ((res && res.error) || '未知错误'), 'error');
            });
        };
    }

    var saveBtn = document.getElementById('saveMailBtn');
    if (saveBtn) {
        saveBtn.onclick = function () {
            var fields = readMailFields();
            for (var k in fields) appSettings.mail[k] = fields[k];
            saveAppSettings();
            if (typeof restartMailBackup === 'function') restartMailBackup();
            wpsToast('邮箱设置已保存');
        };
    }
}

// ============================================================
// ========== 定时备份邮件 ==========
// ============================================================

var mailBackupTimer = null;

function mailSafeName(name) {
    return String(name === undefined || name === null || name === '' ? '未命名' : name)
        .replace(/[\\/:*?"<>|\r\n]/g, '_')
        .slice(0, 60);
}

// 把当前全部书籍 + 大纲 / 设定等打包成 ZIP（base64），作为邮件附件
function buildBackupZipBase64() {
    if (typeof JSZip === 'undefined') return Promise.reject(new Error('JSZip 未加载'));
    var zip = new JSZip();
    var list = (typeof books !== 'undefined' && books) ? books : [];
    for (var i = 0; i < list.length; i++) {
        var book = list[i] || {};
        var bookName = mailSafeName(book.title);
        var volumes = book.volumes || [];
        for (var v = 0; v < volumes.length; v++) {
            var vol = volumes[v] || {};
            var chapters = vol.chapters || [];
            for (var c = 0; c < chapters.length; c++) {
                var ch = chapters[c] || {};
                var text = String(ch.content || '').replace(/<[^>]*>/g, '');
                zip.file(bookName + '/' + mailSafeName(vol.name) + '/' + mailSafeName(ch.title) + '.txt', text);
            }
        }
    }
    var extras = collectBackupExtras();
    for (var e = 0; e < extras.length; e++) {
        var group = extras[e];
        var prefix = (group.book ? mailSafeName(group.book) + '/' : '') + group.folder + '/';
        for (var f = 0; f < group.files.length; f++) {
            zip.file(prefix + mailSafeName(group.files[f].name) + '.txt', group.files[f].content);
        }
    }
    return zip.generateAsync({ type: 'base64' });
}

// 发送一次备份邮件；manual = true 时给出更详细的提示
function sendBackupMail(manual) {
    var m = appSettings.mail;
    if (!(window.electron && window.electron.sendMail)) {
        if (manual) wpsToast('邮件功能仅在桌面应用中可用', 'error');
        return Promise.resolve({ success: false });
    }
    if (!mailReady()) {
        if (manual) wpsToast('请先在「邮箱」里填好 SMTP 配置和收件邮箱', 'error');
        return Promise.resolve({ success: false });
    }
    var stamp = new Date();
    var pad = function (n) { return n < 10 ? '0' + n : '' + n; };
    var fileName = '写作面板系统备份-' + stamp.getFullYear() + pad(stamp.getMonth() + 1) + pad(stamp.getDate()) +
        '-' + pad(stamp.getHours()) + pad(stamp.getMinutes()) + '.zip';
    return buildBackupZipBase64().then(function (base64) {
        return sendMailViaElectron({
            subject: '写作面板系统 · 备份 ' + stamp.toLocaleDateString(),
            text: '这是「写作面板系统」的自动备份，附件为全部书籍与创作资料。\n\n备份时间：' + stamp.toLocaleString(),
            attachments: [{ name: fileName, content: base64 }]
        });
    }).then(function (res) {
        if (res && res.success) {
            appSettings.mail.lastMailTime = new Date().toISOString();
            localStorage.setItem('app_settings_v2', JSON.stringify(appSettings));
            var tip = document.getElementById('lastMailTip');
            if (tip) tip.textContent = '上次发送：' + new Date().toLocaleString();
            if (manual) wpsToast('备份邮件已发送到 ' + mailConfig().to);
        } else if (manual) {
            wpsToast('发送失败：' + ((res && res.error) || '未知错误'), 'error');
        }
        return res;
    }).catch(function (err) {
        if (manual) wpsToast('发送失败：' + err.message, 'error');
        return { success: false, error: err.message };
    });
}

// 到点就发：每 60 秒检查一次，启动 8 秒后也检查一次
function checkMailBackup() {
    var m = appSettings.mail;
    if (!m.enabled || !m.backupMail) return;
    if (!mailReady()) return;
    var hours = Math.max(1, parseInt(m.backupInterval, 10) || 24);
    var last = m.lastMailTime ? new Date(m.lastMailTime).getTime() : 0;
    if (last && (Date.now() - last) < hours * 3600 * 1000) return;
    sendBackupMail(false);
}

function restartMailBackup() {
    if (mailBackupTimer) { clearInterval(mailBackupTimer); mailBackupTimer = null; }
    var m = appSettings.mail;
    if (!m.enabled || !m.backupMail) return;
    mailBackupTimer = setInterval(checkMailBackup, 60 * 1000);
    setTimeout(checkMailBackup, 8000);
}

// ============================================================
// ========== 工具函数 ==========
// ============================================================

function escapeHtml(str) {
    if (!str) return '';
    var div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

// 属性值专用：escapeHtml 不处理引号，放进 value="" 里会截断
function escAttr(str) {
    return String(str === undefined || str === null ? '' : str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

// ============================================================
// ========== 初始化 ==========
// ============================================================

// 加载设置并应用。任何一条设置损坏都不应该阻断设置页的渲染。
try {
    loadAppSettings();
    applySettings();
} catch (e) {
    console.error('初始化设置失败:', e);
}

// 暴露到全局
window.renderSettingsPage = renderSettingsPage;
window.switchSettingsTab = switchSettingsTab;
window.loadAppSettings = loadAppSettings;
window.saveAppSettings = saveAppSettings;
window.appSettings = appSettings;
window.performBackup = performBackup;
window.restartAutoBackup = restartAutoBackup;

// ===== 移除自动初始化，让 switchPage 来控制 =====
// 不再自动渲染设置面板

// 启动密码锁屏（每次打开页面时执行）：验证通过前界面始终被遮罩覆盖，
// 取消、关闭或密码错误都不会放行
try {
    showLockScreen();
} catch (e) {
    console.error('启动密码锁屏失败:', e);
}

console.log('⚙️ 设置面板已加载完成');
console.log('⚙️ settingsInitialized:', settingsInitialized);