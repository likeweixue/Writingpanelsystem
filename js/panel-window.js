/**
 * panel-window.js —— 全屏面板窗口统一工具
 *
 * 背景：
 *   以前每个模块的「放大面板」都自己写一遍：
 *     1) 一份 5 套主题色的 themeColors（9 个文件，一字不差地重复）
 *     2) window.open('', '_blank') + document.write(html)
 *   第二步在 Electron 打包后会直接失败：
 *     空 URL 走不到 main.js 的 setWindowOpenHandler 白名单（url 为空字符串是 falsy），
 *     于是被 deny → window.open 返回 null → 弹出 "请允许弹出窗口，或手动打开新窗口。"
 *
 * 现在统一由本文件提供：
 *   getPanelTheme()              统一读取主题 + 自定义背景（替代 9 份重复代码）
 *   openPanelWindow({...})       统一打开全屏面板窗口
 *     - Electron：先把 HTML 写到用户数据目录（IPC），再用 window.open 打开这个 file:// 文件
 *       这样既绕开了拦截，又保留了 opener 关系，localStorage 与主窗口同源共享
 *     - 浏览器：优先 Blob URL，失败再退回 document.write
 */

(function (global) {
    'use strict';

    // 面板头部按钮统一用图标：取不到图标运行时再退回字符
    function panelIcon(name, fallback) {
        return (global.WPS && typeof global.WPS.icon === 'function') ? global.WPS.icon(name) : fallback;
    }

    // ===================== 主题色（全项目唯一一份） =====================

    var THEME_COLORS = {
        'default': { bg: '#f0f2f5', panel: 'rgba(255,255,255,0.95)', border: 'rgba(0,0,0,0.08)', text: '#333', textSecondary: '#888', headerBg: 'rgba(0,0,0,0.03)', accent: '#2a8de8', accentSoft: 'rgba(42,141,232,0.12)' },
        'eye':     { bg: '#e8f0e5', panel: 'rgba(200,219,197,0.95)', border: 'rgba(44,62,47,0.12)', text: '#2c3e2f', textSecondary: '#5a7a5a', headerBg: 'rgba(44,62,47,0.06)', accent: '#4d8a57', accentSoft: 'rgba(77,138,87,0.14)' },
        'warm':    { bg: '#f5efe5', panel: 'rgba(223,213,189,0.95)', border: 'rgba(74,59,44,0.12)', text: '#4a3b2c', textSecondary: '#8a7a6a', headerBg: 'rgba(74,59,44,0.06)', accent: '#8a6a3a', accentSoft: 'rgba(138,106,58,0.14)' },
        'dark':    { bg: '#1a1a2e', panel: 'rgba(30,30,46,0.95)', border: 'rgba(255,255,255,0.08)', text: '#e0e0e0', textSecondary: '#8888aa', headerBg: 'rgba(255,255,255,0.05)', accent: '#7aa2f7', accentSoft: 'rgba(122,162,247,0.18)' },
        'open':    { bg: '#f0f2f5', panel: 'rgba(255,255,255,0.2)',  border: 'rgba(255,255,255,0.1)',  text: '#333', textSecondary: '#888', headerBg: 'rgba(255,255,255,0.08)', accent: '#2a8de8', accentSoft: 'rgba(42,141,232,0.12)' }
    };

    function safeStorageGet(key, fallback) {
        try {
            var v = localStorage.getItem(key);
            return v === null || v === undefined ? fallback : v;
        } catch (e) {
            return fallback;
        }
    }

    /**
     * 读取当前主题与自定义背景，供全屏面板模板使用
     * 返回 { name, colors, bgStyle, customBgImage, isDark, isOpen, hasCustomBg }
     */
    function getPanelTheme() {
        var name = safeStorageGet('app_theme', 'default') || 'default';
        var customBgImage = safeStorageGet('custom_bg_image', '') || '';
        var customBgOpacity = parseInt(safeStorageGet('custom_bg_opacity', '30'), 10);
        if (isNaN(customBgOpacity)) customBgOpacity = 30;

        var colors = THEME_COLORS[name] || THEME_COLORS['default'];
        var hasCustomBg = !!(customBgImage && customBgImage.length > 0);
        var bgStyle = hasCustomBg
            ? 'background-image: url(' + JSON.stringify(customBgImage) + '); background-size: cover; background-position: center; background-attachment: fixed; opacity: ' + (customBgOpacity / 100) + ';'
            : '';

        return {
            name: name,
            colors: colors,
            customBgImage: customBgImage,
            customBgOpacity: customBgOpacity,
            hasCustomBg: hasCustomBg,
            bgStyle: bgStyle,
            isDark: name === 'dark',
            isOpen: name === 'open'
        };
    }

    // ===================== 打开全屏面板窗口 =====================

    function buildFeatures(width, height) {
        return 'width=' + (width || 1200) + ',height=' + (height || 800) +
            ',resizable=yes,scrollbars=yes,menubar=no,toolbar=no,location=no,status=no';
    }

    function isElectronApp() {
        return !!(typeof window !== 'undefined' && window.electron && typeof window.electron.writePanelFile === 'function');
    }

    function uniqueName(name) {
        return (name || 'panel') + '_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
    }

    /** 方式一：把 HTML 交给主进程写成临时文件，再用 window.open 打开 file:// 地址 */
    function openViaFile(name, html, width, height) {
        return window.electron.writePanelFile(uniqueName(name), html).then(function (res) {
            if (!res || !res.success || !res.url) throw new Error((res && res.error) || '写入面板文件失败');
            var win = window.open(res.url, name, buildFeatures(width, height));
            if (win && typeof win.focus === 'function') { try { win.focus(); } catch (e) {} }
            // 返回是否真的开出了窗口，失败时调用方好退回应用内浮窗
            return !!win;
        });
    }

    /** 方式二：Blob URL（浏览器可用） */
    function openViaBlob(name, html, width, height) {
        try {
            var url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
            var win = window.open(url, name, buildFeatures(width, height));
            setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
            return !!win;
        } catch (e) {
            console.warn('[PanelWindow] Blob 方式打开失败：', e);
            return false;
        }
    }

    /** 方式三：about:blank + document.write（兜底） */
    function openViaDocumentWrite(name, html, width, height) {
        var win = window.open('', name, buildFeatures(width, height));
        if (!win) return false;
        try {
            win.document.write(html);
            win.document.close();
            win.focus();
            return true;
        } catch (e) {
            console.warn('[PanelWindow] document.write 方式打开失败：', e);
            return false;
        }
    }

    function notifyFailed() {
        var msg = '面板窗口打开失败，请检查是否被弹窗拦截后重试。';
        if (typeof global.alert === 'function') alert(msg);
        console.error('[PanelWindow] ' + msg);
    }

    // ===================== 无边框面板窗口：自绘标题栏 =====================
    // 面板窗口在 main.js 里是 frame:false（系统不再画标题栏），所以由这里给每份面板
    // HTML 注入一条可拖动的自绘标题栏：
    //   左侧：面板标题（文字）
    //   右侧：[在标签页中打开] [折叠为侧栏小窗] | [最小化] [最大化] [关闭]
    // 图标一律内联线性 SVG（项目规范：不用 Emoji 当图标；面板是独立文档，不依赖图标运行时）。

    function chromeSvg(inner) {
        return '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
            'stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + '</svg>';
    }

    var CHROME_ICON = {
        toTab: chromeSvg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18"/><path d="M7 4v5"/>'),
        sidebar: chromeSvg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/>'),
        minimize: chromeSvg('<path d="M5 12h14"/>'),
        maximize: chromeSvg('<rect x="5" y="5" width="14" height="14" rx="1.5"/>'),
        restore: chromeSvg('<rect x="4" y="9" width="11" height="11" rx="1.5"/><path d="M8 9V5.5A1.5 1.5 0 0 1 9.5 4h9A1.5 1.5 0 0 1 20 5.5v9A1.5 1.5 0 0 1 18.5 16H16"/>'),
        close: chromeSvg('<path d="M6 6l12 12"/><path d="M18 6 6 18"/>')
    };

    function escapeChrome(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    /** 面板 name → 友好中文标题（查不到就用 name 本身） */
    function panelTitleOf(name) {
        var meta = TOOL_META[name];
        return (meta && meta.title) ? meta.title : (name || '面板');
    }

    /**
     * 在面板 HTML 的 <body> 开头注入「标题栏 + 36px 占位 + 按钮脚本」
     * @param {String} html 完整面板 HTML
     * @param {Object} opts { title, name }
     * @returns {String} 注入后的 HTML
     */
    function buildPanelChrome(html, opts) {
        if (!html || typeof html !== 'string') return html;
        if (html.indexOf('wpsPanelChrome') !== -1) return html; // 幂等：已注入过就直接返回
        opts = opts || {};
        var name = opts.name || 'panel';
        var title = opts.title || panelTitleOf(name);
        var safeTitle = escapeChrome(title);

        var style = '<style id="wpsPanelChromeStyle">' +
            'html{height:100%;}' +
            // 内容不要被标题栏盖住；box-sizing 保证 100vh 的 body 不会被 padding 撑出滚动条
            'body{box-sizing:border-box !important;padding-top:36px !important;}' +
            // 面板内容常见 height:100vh，收到标题栏下方的剩余高度，避免底部被裁掉
            'body>*:not(#wpsPanelChrome){max-height:100% !important;}' +
            '#wpsPanelChrome{position:fixed;top:0;left:0;right:0;height:36px;display:flex;align-items:center;' +
            'justify-content:space-between;padding:0 8px 0 14px;background:#f7f8fa;' +
            'border-bottom:1px solid rgba(0,0,0,0.08);-webkit-app-region:drag;z-index:2147483647;' +
            "font-family:system-ui,-apple-system,'PingFang SC',sans-serif;user-select:none;}" +
            '#wpsPanelChrome .wps-chrome-title{font-size:12.5px;font-weight:600;color:#4b5563;' +
            'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding-right:12px;}' +
            '#wpsPanelChrome .wps-chrome-actions{-webkit-app-region:no-drag;display:flex;gap:2px;' +
            'align-items:center;flex-shrink:0;}' +
            '#wpsPanelChrome .wps-chrome-btn{background:none;border:none;cursor:pointer;padding:4px 8px;' +
            'border-radius:4px;display:inline-flex;align-items:center;color:#4b5563;line-height:0;}' +
            '#wpsPanelChrome .wps-chrome-btn:hover{background:rgba(0,0,0,0.06);}' +
            '#wpsPanelChrome .wps-chrome-sep{width:1px;height:16px;background:rgba(0,0,0,0.08);margin:0 4px;}' +
            '#wpsPanelChrome .wps-chrome-close:hover{background:#e81123;color:#fff;}' +
            '</style>';

        var bar = '<div id="wpsPanelChrome">' +
            '<span class="wps-chrome-title" title="' + safeTitle + '">' + safeTitle + '</span>' +
            '<div class="wps-chrome-actions">' +
            '<button type="button" id="wpsChromeToTab" class="wps-chrome-btn" title="在标签页中打开">' + CHROME_ICON.toTab + '</button>' +
            '<button type="button" id="wpsChromeToSidebar" class="wps-chrome-btn" title="折叠为侧栏小窗">' + CHROME_ICON.sidebar + '</button>' +
            '<span class="wps-chrome-sep"></span>' +
            '<button type="button" id="wpsChromeMin" class="wps-chrome-btn" title="最小化">' + CHROME_ICON.minimize + '</button>' +
            '<button type="button" id="wpsChromeMax" class="wps-chrome-btn" title="最大化">' + CHROME_ICON.maximize + '</button>' +
            '<button type="button" id="wpsChromeClose" class="wps-chrome-btn wps-chrome-close" title="关闭">' + CHROME_ICON.close + '</button>' +
            '</div></div>';

        var script = '<script>' + [
            '(function () {',
            '    "use strict";',
            '    var PANEL_NAME = ' + JSON.stringify(String(name)) + ';',
            '    var ICON_MAX = ' + JSON.stringify(CHROME_ICON.maximize) + ';',
            '    var ICON_RESTORE = ' + JSON.stringify(CHROME_ICON.restore) + ';',
            '    function ready(fn) {',
            '        if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fn);',
            '        else fn();',
            '    }',
            '    function ctl() {',
            '        return (window.electron && window.electron.windowControls) ? window.electron.windowControls : null;',
            '    }',
            '    ready(function () {',
            '        var bar = document.getElementById("wpsPanelChrome");',
            '        // 应用内标签页 / 浮窗里的面板是 iframe：不需要这条标题栏，摘掉并还原内容留白',
            '        if (window.top !== window.self) {',
            '            var st = document.getElementById("wpsPanelChromeStyle");',
            '            if (st && st.parentNode) st.parentNode.removeChild(st);',
            '            if (bar && bar.parentNode) bar.parentNode.removeChild(bar);',
            '            if (document.body) document.body.style.setProperty("padding-top", "0", "important");',
            '            return;',
            '        }',
            '        function click(id, fn) {',
            '            var el = document.getElementById(id);',
            '            if (el) el.addEventListener("click", function (e) { e.preventDefault(); fn(); });',
            '        }',
            '        function closeSelf() { try { window.close(); } catch (e) {} }',
            '        function post(type) {',
            '            if (!window.opener) return false;',
            '            try { window.opener.postMessage({ type: type, name: PANEL_NAME, url: location.href }, "*"); }',
            '            catch (e) { return false; }',
            '            return true;',
            '        }',
            // 最小化
            '        click("wpsChromeMin", function () { var w = ctl(); if (w && w.minimize) w.minimize(); });',
            // 最大化 / 还原：初始化图标 + 跟随主进程的状态广播切换
            '        var maxBtn = document.getElementById("wpsChromeMax");',
            '        function paintMax(maxed) {',
            '            if (!maxBtn) return;',
            '            maxBtn.innerHTML = maxed ? ICON_RESTORE : ICON_MAX;',
            '            maxBtn.title = maxed ? "还原" : "最大化";',
            '        }',
            '        click("wpsChromeMax", function () { var w = ctl(); if (w && w.toggleMaximize) w.toggleMaximize(); });',
            '        var w0 = ctl();',
            '        if (w0 && w0.isMaximized) {',
            '            try { var p = w0.isMaximized(); if (p && p.then) p.then(paintMax); } catch (e) {}',
            '        }',
            '        if (w0 && w0.onMaximizedChange) {',
            '            try { w0.onMaximizedChange(paintMax); } catch (e) {}',
            '        }',
            // 关闭
            '        click("wpsChromeClose", function () { var w = ctl(); if (w && w.close) w.close(); else closeSelf(); });',
            // 在标签页中打开：交给主窗口，然后自己关掉
            '        click("wpsChromeToTab", function () { if (post("wps-panel-to-tab")) closeSelf(); });',
            // 折叠为侧栏小窗：同上
            '        click("wpsChromeToSidebar", function () { if (post("wps-panel-to-sidebar")) closeSelf(); });',
            '    });',
            '})();',
            '</script>'
        ].join('\n');

        var block = style + bar + script;
        if (/<body[^>]*>/i.test(html)) {
            html = html.replace(/<body[^>]*>/i, function (m) { return m + block; });
        } else {
            html = block + html;
        }
        return html;
    }

    // ===== 应用内整页面板（与「双开」的独立面板一致，不再弹系统窗口） =====
    var TOOL_META = {
        outline: { title: '大纲', tool: 'outline', type: 'outline' },
        characters: { title: '角色', tool: 'characters', type: 'characters' },
        setting: { title: '设定', tool: 'setting', type: 'setting' },
        timeline: { title: '时间线', tool: 'timeline', type: 'timeline' },
        relation: { title: '关系图', tool: 'relation', type: 'relation' },
        whiteboard: { title: '无边记', tool: 'whiteboard', type: 'whiteboard' },
        notes: { title: '笔记', tool: 'notes', type: 'notes' },
        namegen: { title: '起名', tool: 'namegen', type: 'namegen' },
        dictionary: { title: '词典', tool: 'dictionary', type: 'dictionary' },
        painter: { title: '画师', tool: 'painter', type: 'painter' },
        'chapter-history': { title: '章节历史', tool: 'history', type: 'chapterHistory' }
    };

    // 「独立面板」= 双开同款的应用内浮窗：可拖动、可关闭，不是标签页、也不是系统窗口
    // opts.url：面板已经在独立窗口里跑（标题栏 postMessage 过来的 file:// 地址），
    //           此时用 iframe.src 直接加载那个地址，而不是 srcdoc 灌 HTML。
    function openAsFloatingWindow(name, html, opts) {
        if (!document.getElementById('pagesContainer')) return false;
        var pageUrl = (opts && opts.url) || '';

        var meta = TOOL_META[name] || { title: name, tool: name, type: name };
        var winId = 'toolFloatWin_' + name;
        var old = document.getElementById(winId);
        if (old) old.remove();

        var win = document.createElement('div');
        win.id = winId;
        win.className = 'dual-float-window wps-tool-float';
        win.setAttribute('data-tool', name);
        win.innerHTML =
            '<div class="dual-float-header">' +
            '<span class="dual-float-title">' + (meta.title || name) + '</span>' +
            '<div style="display:flex;gap:2px;align-items:center;">' +
            '<button type="button" class="wps-panel-btn wps-float-to-tab" title="在标签页中打开">' + panelIcon('layout-panel-left', '▤') + '</button>' +
            '<button type="button" class="wps-panel-btn wps-float-to-sidebar" title="折叠为侧栏小窗">' + panelIcon('panel-right', '▥') + '</button>' +
            '<button type="button" class="wps-panel-btn dual-float-close" title="关闭">' + panelIcon('x', '✕') + '</button>' +
            '</div></div>' +
            '<div class="dual-float-content" style="display:flex;flex-direction:column;">' +
            '<iframe class="wps-float-frame" style="flex:1;width:100%;min-height:0;border:0;display:block;background:transparent;"></iframe>' +
            '</div>';

        document.body.appendChild(win);

        var iframe = win.querySelector('.wps-float-frame');
        iframe.setAttribute('title', meta.title || name);
        // 面板里的保存依赖 window.opener + postMessage，同源 iframe 里手动接上桥
        iframe.addEventListener('load', function () {
            try {
                var childWin = iframe.contentWindow;
                if (!childWin) return;
                try { childWin.opener = window; } catch (e) {}
                if (childWin.WPSPanel) {
                    childWin.WPSPanel.notify = function (tool, data) {
                        window.postMessage({
                            source: 'wps-panel',
                            type: 'data-changed',
                            tool: tool,
                            data: data,
                            bookId: (typeof currentBookId !== 'undefined' ? currentBookId : 'global'),
                            at: Date.now()
                        }, '*');
                        return true;
                    };
                }
            } catch (e) {
                console.warn('[PanelWindow] 面板桥接失败：', e);
            }
        });
        if (pageUrl) iframe.src = pageUrl;
        else iframe.srcdoc = html;

        var closeBtn = win.querySelector('.dual-float-close');
        if (closeBtn) closeBtn.onclick = function () { win.remove(); };

        // 「在标签页中打开」：把浮窗内容转成整页标签
        var toTabBtn = win.querySelector('.wps-float-to-tab');
        if (toTabBtn) {
            toTabBtn.onclick = function () {
                var htmlCopy = pageUrl ? null : html;
                win.remove();
                // 与系统窗口标题栏一致：有原生标签页函数就用它，别再套 iframe
                if (openNativeTab(name)) return;
                openAsTabPage(name, htmlCopy, pageUrl ? { url: pageUrl } : null);
            };
        }

        // 「折叠为侧栏小窗」：收起浮窗，回到右侧栏面板
        var toSidebarBtn = win.querySelector('.wps-float-to-sidebar');
        if (toSidebarBtn) {
            toSidebarBtn.onclick = function () {
                win.remove();
                // 与系统窗口标题栏同一套规则：优先原生侧栏，开不出来就退回该工具的标签页
                if (openNativeSidebar(name)) return;
                if (openNativeTab(name)) return;
                if (typeof openToolSidebar === 'function') openToolSidebar(meta.tool);
            };
        }

        // 复用双开的拖动逻辑（books.js 里的全局函数）
        if (typeof makeDualFloatDraggable === 'function') {
            makeDualFloatDraggable(win);
        } else {
            win.querySelector('.dual-float-header').style.cursor = 'move';
        }
        return true;
    }

    // 标签页形态（所有工具共用）
    // opts.url：用 iframe.src 直接加载面板地址（标题栏 postMessage 过来的场景）
    function openAsTabPage(name, html, opts) {
        var pagesContainer = document.getElementById('pagesContainer');
        if (!pagesContainer || typeof openTabs === 'undefined' || typeof switchToTab !== 'function') return false;
        var pageUrl = (opts && opts.url) || '';

        var meta = TOOL_META[name] || { title: name, tool: name, type: name };
        var tabId = 'tool_full_' + name;
        var pageDiv = document.querySelector('.page[data-page="' + tabId + '"]');
        if (!pageDiv) {
            pageDiv = document.createElement('div');
            pageDiv.className = 'page';
            pageDiv.setAttribute('data-page', tabId);
            pagesContainer.appendChild(pageDiv);
        }

        var theme = (typeof getPanelTheme === 'function') ? getPanelTheme() : null;
        var c = (theme && theme.colors) ? theme.colors : { panel: '#fff', border: 'rgba(0,0,0,0.08)', text: '#333' };

        pageDiv.style.padding = '0';
        pageDiv.innerHTML =
            '<div style="height:100%;display:flex;flex-direction:column;">' +
            '<div style="display:flex;align-items:center;justify-content:space-between;padding:8px 14px;border-bottom:1px solid ' + c.border + ';flex-shrink:0;">' +
            '<strong style="font-size:14px;color:' + c.text + ';">' + (meta.title || name) + '</strong>' +
            '<div style="display:flex;gap:2px;">' +
            '<button class="wps-panel-btn wps-full-collapse" title="折叠为侧栏小窗">' + panelIcon('panel-right', '▤') + '</button>' +
            '<button class="wps-panel-btn wps-full-float" title="独立面板打开">' + panelIcon('maximize-2', '⤢') + '</button>' +
            '<button class="wps-panel-btn wps-full-close" title="关闭">' + panelIcon('x', '✕') + '</button>' +
            '</div></div>' +
            '<div class="wps-full-body" style="flex:1;min-height:0;"></div>' +
            '</div>';

        var iframe = document.createElement('iframe');
        iframe.style.cssText = 'width:100%;height:100%;border:0;display:block;background:transparent;';
        iframe.setAttribute('title', meta.title || name);
        iframe.addEventListener('load', function () {
            try {
                var childWin = iframe.contentWindow;
                if (!childWin) return;
                try { childWin.opener = window; } catch (e) {}
                if (childWin.WPSPanel) {
                    childWin.WPSPanel.notify = function (tool, data) {
                        window.postMessage({
                            source: 'wps-panel',
                            type: 'data-changed',
                            tool: tool,
                            data: data,
                            bookId: (typeof currentBookId !== 'undefined' ? currentBookId : 'global'),
                            at: Date.now()
                        }, '*');
                        return true;
                    };
                }
            } catch (e) {
                console.warn('[PanelWindow] 面板桥接失败：', e);
            }
        });
        pageDiv.querySelector('.wps-full-body').appendChild(iframe);
        if (pageUrl) iframe.src = pageUrl;
        else iframe.srcdoc = html;

        var tab = (typeof getTabById === 'function') ? getTabById(tabId) : null;
        if (!tab) {
            openTabs.push({ id: tabId, title: meta.title || name, type: meta.type || name, pageId: tabId });
        } else {
            tab.title = meta.title || name;
            tab.type = meta.type || name;
        }
        if (typeof renderTabs === 'function') renderTabs();
        switchToTab(tabId);

        var collapseBtn = pageDiv.querySelector('.wps-full-collapse');
        if (collapseBtn) {
            collapseBtn.onclick = function () {
                if (typeof closeTab === 'function') closeTab(tabId);
                setTimeout(function () {
                    if (typeof openToolSidebar === 'function') openToolSidebar(meta.tool);
                }, 60);
            };
        }
        var closeBtn = pageDiv.querySelector('.wps-full-close');
        if (closeBtn) {
            closeBtn.onclick = function () { if (typeof closeTab === 'function') closeTab(tabId); };
        }
        var floatBtn = pageDiv.querySelector('.wps-full-float');
        if (floatBtn) {
            floatBtn.onclick = function () {
                var htmlCopy = pageUrl ? null : html;
                if (typeof closeTab === 'function') closeTab(tabId);
                // 真正的系统窗口：可以拖到软件窗口外面 / 另一块屏幕
                setTimeout(function () {
                    if (pageUrl) { window.open(pageUrl, '_blank', buildFeatures(1200, 800)); return; }
                    openPanelWindow({ name: name, html: htmlCopy });
                }, 60);
            };
        }
        return true;
    }

    /**
     * 统一入口
     * @param {Object} opts { html, name, width, height, inApp, title }
     * @returns {Promise<boolean>}
     */
    function openPanelWindow(opts) {
        opts = opts || {};
        var html = opts.html || '';
        var name = opts.name || 'panel';
        var width = opts.width || 1200;
        var height = opts.height || 800;

        // 给面板统一补上图标运行时、数据同步桥和正确的相对路径基准。
        // （Electron 会把面板写到用户数据目录，不补 base 的话 icons/*.svg 会 404）
        if (global.WPS && typeof global.WPS.enhancePanelHtml === 'function') {
            html = global.WPS.enhancePanelHtml(html);
        }

        // 面板窗口是无边框的（main.js 里 frame:false），这里注入应用自绘的标题栏
        html = buildPanelChrome(html, { title: opts.title || panelTitleOf(name), name: name });

        // 默认开「真正的系统窗口」：和双开独立面板一样，可以拖到软件窗口外面、拖到另一块屏幕。
        // 只有显式 opts.inApp === true 才用应用内浮窗 / 标签页。
        if (opts.inApp === true) {
            var opened = opts.tab ? openAsTabPage(name, html) : openAsFloatingWindow(name, html);
            if (opened) return Promise.resolve(true);
        }

        // 系统窗口是无边框的，标题栏自己画：[在标签页中打开][折叠为侧栏][最小化][最大化][关闭]
        var promise;
        if (isElectronApp()) {
            promise = openViaFile(name, html, width, height).catch(function (err) {
                console.error('[PanelWindow] Electron 方式失败，回退到浏览器方式：', err);
                return openViaBlob(name, html, width, height) || openViaDocumentWrite(name, html, width, height);
            });
        } else {
            promise = Promise.resolve(openViaBlob(name, html, width, height) || openViaDocumentWrite(name, html, width, height));
        }

        return promise.then(function (ok) {
            // 系统窗口开不出来（被拦截 / 环境不支持）时退回应用内浮窗，保证功能可用
            if (!ok) ok = openAsFloatingWindow(name, html);
            if (!ok) notifyFailed();
            return !!ok;
        });
    }

    // ===================== 面板窗口 → 主窗口的消息 =====================
    // 面板名 → 它自己的「标签页」打开函数（名字不规律，只能显式列出来）
    // 命中就用该工具原生整页渲染；没登记的面板才退回 openAsTabPage 的 iframe 标签页。
    var TAB_OPENER = {
        namegen: 'openNameGenPanel',
        whiteboard: 'openWhiteboardPanel',
        'chapter-history': 'openChapterHistoryTab'
    };

    // 面板名 → 它自己的侧栏打开函数（名字不规律，只能显式列出来）
    var SIDEBAR_OPENER = {
        outline: 'openOutlineSidebar',
        characters: 'openCharacterSidebar',
        setting: 'openSettingSidebar',
        timeline: 'openTimelineSidebar',
        relation: 'openRelationSidebar',
        whiteboard: 'openWhiteboardSidebar',
        notes: 'openNoteSidebar',
        namegen: 'openNameGenSidebar',
        dictionary: 'openDictionarySidebar',
        painter: 'openPainterSidebar',
        // 章节历史没有独立的侧栏函数，它的侧栏就是 openToolSidebar('history') 的三栏紧凑面板
        'chapter-history': 'openChapterHistoryFloat'
    };

    /** 用该工具原生的标签页函数打开（整页渲染，不套 iframe）；没登记/失败返回 false */
    function openNativeTab(name) {
        var fnName = TAB_OPENER[name];
        if (!fnName || typeof global[fnName] !== 'function') return false;
        try {
            global[fnName]();
            return true;
        } catch (e) {
            console.warn('[PanelWindow] 打开原生标签页失败：', e);
            return false;
        }
    }

    /** 用该工具原生的侧栏函数打开；只有真的开出侧栏才返回 true */
    function openNativeSidebar(name) {
        // 双开比较特殊：openDualSidebar(volId, chId, force)，要带上当前浏览位置
        if (name === 'dual') {
            if (typeof global.openDualSidebar !== 'function') return false;
            try {
                global.openDualSidebar(
                    (typeof currentVolumeId !== 'undefined') ? currentVolumeId : null,
                    (typeof currentChapterId !== 'undefined') ? currentChapterId : null,
                    true
                );
                return true;
            } catch (e) {
                console.warn('[PanelWindow] 打开双开侧栏失败：', e);
                return false;
            }
        }

        var openerName = SIDEBAR_OPENER[name];
        if (!openerName || typeof global[openerName] !== 'function') return false;
        var meta = TOOL_META[name];
        var tool = (meta && meta.tool) ? meta.tool : name;

        // 各工具侧栏的容器并不统一（有的渲染到 #floatingToolPanel，有的直接渲染进右侧边栏），
        // 所以不再用 data-tool 回查判定成败 —— 那会让设定/角色/时间线/关系图/笔记误判失败，
        // 掉进 iframe 浮窗兜底，变成拖不出软件的旧面板。
        // 侧栏已经停在这个工具上时，原生入口是「再点一次收起」的语义，直接视为已展开
        var currentPanel = document.getElementById('floatingToolPanel');
        if (currentPanel && currentPanel.getAttribute('data-tool') === tool) return true;

        try {
            var fn = global[openerName];
            // openOutlineSidebar / openNameGenSidebar 等是无参函数，只认形参个数
            if (fn.length === 0) fn();
            else fn(tool);
        } catch (e) {
            console.warn('[PanelWindow] 打开原生侧栏失败：', e);
            return false;
        }
        return true;
    }

    /**
     * 面板窗口标题栏上的「在标签页中打开 / 折叠为侧栏小窗」会 postMessage 过来，
     * 协议：{ type: 'wps-panel-to-tab' | 'wps-panel-to-sidebar', name, url }
     */
    function onPanelMessage(ev) {
        var data = ev && ev.data;
        if (!data || typeof data !== 'object') return;
        if (data.type !== 'wps-panel-to-tab' && data.type !== 'wps-panel-to-sidebar') return;
        var url = (typeof data.url === 'string') ? data.url : '';
        if (!url) return;
        var name = data.name || 'panel';

        // 在标签页中打开：优先走该工具原生的标签页（正常整页），没有再退回 iframe 标签页
        if (data.type === 'wps-panel-to-tab') {
            if (openNativeTab(name)) return;
            openAsTabPage(name, null, { url: url });
            return;
        }

        // 折叠为侧栏小窗：回到这个工具原生的紧凑侧栏（不是把整页面板塞进小窗缩放）
        if (openNativeSidebar(name)) return;
        // 侧栏开不出来时不能「只关窗什么都不开」：先退回该工具的标签页，最后才用应用内浮窗
        if (openNativeTab(name)) return;
        openAsFloatingWindow(name, null, { url: url });
    }

    if (typeof global.addEventListener === 'function') {
        global.addEventListener('message', onPanelMessage);
    }

    // ===================== 导出 =====================

    global.PanelWindow = {
        open: openPanelWindow,
        buildChrome: buildPanelChrome,
        themeColors: THEME_COLORS,
        getThemeColors: function (name) { return THEME_COLORS[name] || THEME_COLORS['default']; },
        getPanelTheme: getPanelTheme
    };
    global.buildPanelChrome = buildPanelChrome;
    global.openPanelWindow = openPanelWindow;
    global.getPanelTheme = getPanelTheme;
})(window);
