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
    function openAsFloatingWindow(name, html) {
        if (!document.getElementById('pagesContainer')) return false;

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
        iframe.srcdoc = html;

        var closeBtn = win.querySelector('.dual-float-close');
        if (closeBtn) closeBtn.onclick = function () { win.remove(); };

        // 「在标签页中打开」：把浮窗内容转成整页标签
        var toTabBtn = win.querySelector('.wps-float-to-tab');
        if (toTabBtn) {
            toTabBtn.onclick = function () {
                var htmlCopy = html;
                win.remove();
                openAsTabPage(name, htmlCopy);
            };
        }

        // 「折叠为侧栏小窗」：收起浮窗，回到右侧栏面板
        var toSidebarBtn = win.querySelector('.wps-float-to-sidebar');
        if (toSidebarBtn) {
            toSidebarBtn.onclick = function () {
                win.remove();
                var sidePanel = document.getElementById('floatingToolPanel');
                if (!sidePanel || sidePanel.getAttribute('data-tool') !== meta.tool) {
                    if (typeof openToolSidebar === 'function') openToolSidebar(meta.tool);
                }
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
    function openAsTabPage(name, html) {
        var pagesContainer = document.getElementById('pagesContainer');
        if (!pagesContainer || typeof openTabs === 'undefined' || typeof switchToTab !== 'function') return false;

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
        iframe.srcdoc = html;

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
                var htmlCopy = html;
                if (typeof closeTab === 'function') closeTab(tabId);
                // 真正的系统窗口：可以拖到软件窗口外面 / 另一块屏幕
                setTimeout(function () { openPanelWindow({ name: name, html: htmlCopy }); }, 60);
            };
        }
        return true;
    }

    /**
     * 统一入口
     * @param {Object} opts { html, name, width, height, inApp }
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

        // 默认开「真正的系统窗口」：和双开独立面板一样，可以拖到软件窗口外面、拖到另一块屏幕。
        // 只有显式 opts.inApp === true 才用应用内浮窗 / 标签页。
        if (opts.inApp === true) {
            var opened = opts.tab ? openAsTabPage(name, html) : openAsFloatingWindow(name, html);
            if (opened) return Promise.resolve(true);
        }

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

    // ===================== 导出 =====================

    global.PanelWindow = {
        open: openPanelWindow,
        themeColors: THEME_COLORS,
        getThemeColors: function (name) { return THEME_COLORS[name] || THEME_COLORS['default']; },
        getPanelTheme: getPanelTheme
    };
    global.openPanelWindow = openPanelWindow;
    global.getPanelTheme = getPanelTheme;
})(window);
