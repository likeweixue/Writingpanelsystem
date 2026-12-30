// ========== 浏览器风格标签页 & 页面切换 ==========

var TOOL_TYPE_ICONS = {
    book: 'book-open', character: 'users', dictionary: 'library', namegen: 'pen-line',
    note: 'notebook', outline: 'list-tree', relation: 'network', setting: 'wrench',
    timeline: 'clock', whiteboard: 'grid-2x2', dialogue: 'message-circle', trash: 'trash-2'
};

var WORKSPACE_TYPES = ['book', 'dual', 'character', 'characters', 'dictionary', 'namegen', 'note', 'notes', 'outline',
    'relation', 'setting', 'timeline', 'whiteboard', 'dialogue', 'painter', 'chapterHistory'];

var PAGE_META = {
    stats: { title: '数据', icon: 'chart-no-axes-column' },
    settings: { title: '设置', icon: 'settings' },
    outside: { title: '外面', icon: 'globe' },
    about: { title: '关于', icon: 'info' },
    jianghu: { title: '江湖', icon: 'compass' },
    xuefu: { title: '学府', icon: 'graduation-cap' }
};

function getTabById(tabId) {
    for (var i = 0; i < openTabs.length; i++) {
        if (openTabs[i].id === tabId) return openTabs[i];
    }
    return null;
}

function getTabIconName(tab) {
    if (!tab) return 'house';
    if (tab.icon) return tab.icon;
    if (tab.type === 'book') return 'book-open';
    if (TOOL_TYPE_ICONS[tab.type]) return TOOL_TYPE_ICONS[tab.type];
    if (tab.type === 'home') return 'house';
    if (tab.pageId && PAGE_META[tab.pageId]) return PAGE_META[tab.pageId].icon;
    return 'file-text';
}

function cleanTabTitle(title) {
    var text = String(title == null ? '' : title);
    // 标签页已经用图标表达类型，不再需要标题开头的 Emoji
    text = text.replace(/^[\s\u2190-\u21FF\u2300-\u27BF\u2B00-\u2BFF\uFE0F\u200D\u{1F000}-\u{1FAFF}]+/u, '');
    return text.trim() || '未命名';
}

function iconHtml(name) {
    return (typeof WPS !== 'undefined' && WPS.icon) ? WPS.icon(name) : '';
}

function renderTabs() {
    var container = document.getElementById('tabsContainer');
    if (!container) return;
    var scrollLeft = container.scrollLeft;

    container.innerHTML = '';
    container.setAttribute('role', 'tablist');

    for (var i = 0; i < openTabs.length; i++) {
        var tab = openTabs[i];
        var tabEl = document.createElement('div');
        tabEl.className = 'tab' + (tab.id === activeTabId ? ' active' : '');
        tabEl.setAttribute('data-tab', tab.id);
        tabEl.setAttribute('role', 'tab');
        tabEl.setAttribute('aria-selected', tab.id === activeTabId ? 'true' : 'false');
        tabEl.setAttribute('title', tab.title || '');
        tabEl.setAttribute('draggable', 'true');

        if (tab.id === activeTabId) {
            // 浏览器标签底部向外翻的圆弧（左右各一个）
            var flareLeft = document.createElement('span');
            flareLeft.className = 'tab-flare tab-flare-left';
            flareLeft.setAttribute('aria-hidden', 'true');
            tabEl.appendChild(flareLeft);
            var flareRight = document.createElement('span');
            flareRight.className = 'tab-flare tab-flare-right';
            flareRight.setAttribute('aria-hidden', 'true');
            tabEl.appendChild(flareRight);
        }

        var icon = document.createElement('span');
        icon.className = 'tab-icon';
        icon.innerHTML = iconHtml(getTabIconName(tab));
        tabEl.appendChild(icon);

        var title = document.createElement('span');
        title.className = 'tab-title';
        title.textContent = cleanTabTitle(tab.title);
        tabEl.appendChild(title);

        if (tab.type !== 'home') {
            var closeSpan = document.createElement('span');
            closeSpan.className = 'tab-close';
            closeSpan.setAttribute('data-id', tab.id);
            closeSpan.setAttribute('role', 'button');
            closeSpan.setAttribute('aria-label', '关闭标签页');
            closeSpan.innerHTML = iconHtml('x');
            closeSpan.onclick = function (e) {
                e.stopPropagation();
                closeTab(this.getAttribute('data-id'));
            };
            tabEl.appendChild(closeSpan);
        }

        tabEl.onclick = function (e) {
            if (e.target.closest && e.target.closest('.tab-close')) return;
            switchToTab(this.getAttribute('data-tab'));
        };
        tabEl.onauxclick = function (e) {
            if (e.button !== 1) return;
            e.preventDefault();
            closeTab(this.getAttribute('data-tab'));
        };
        tabEl.oncontextmenu = function (e) {
            e.preventDefault();
            e.stopPropagation();
            showTabMenu(this.getAttribute('data-tab'), e.clientX, e.clientY);
        };
        bindTabDrag(tabEl);
        container.appendChild(tabEl);
    }

    var newBtn = document.createElement('button');
    newBtn.className = 'new-tab-btn';
    newBtn.id = 'newTabBtn';
    newBtn.type = 'button';
    newBtn.title = '新建标签页';
    newBtn.innerHTML = iconHtml('plus');
    newBtn.onclick = function () { switchToTab('home'); };
    container.appendChild(newBtn);

    var filler = document.createElement('div');
    filler.className = 'tab-strip-filler';
    container.appendChild(filler);

    container.scrollLeft = scrollLeft;
    var activeEl = container.querySelector('.tab.active');
    if (activeEl) {
        activeEl.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
}

// ========== 拖动排序 ==========

var tabDragId = null;

function bindTabDrag(tabEl) {
    tabEl.ondragstart = function (e) {
        tabDragId = this.getAttribute('data-tab');
        e.dataTransfer.effectAllowed = 'move';
        try { e.dataTransfer.setData('text/plain', tabDragId); } catch (err) {}
        this.classList.add('dragging');
    };
    tabEl.ondragend = function () {
        tabDragId = null;
        var tabs = document.querySelectorAll('.tab');
        for (var i = 0; i < tabs.length; i++) {
            tabs[i].classList.remove('dragging', 'drag-over-left', 'drag-over-right');
        }
    };
    tabEl.ondragover = function (e) {
        if (!tabDragId || tabDragId === this.getAttribute('data-tab')) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        var rect = this.getBoundingClientRect();
        var after = (e.clientX - rect.left) > rect.width / 2;
        this.classList.toggle('drag-over-left', !after);
        this.classList.toggle('drag-over-right', after);
    };
    tabEl.ondragleave = function () {
        this.classList.remove('drag-over-left', 'drag-over-right');
    };
    tabEl.ondrop = function (e) {
        e.preventDefault();
        var targetId = this.getAttribute('data-tab');
        var sourceId = tabDragId || e.dataTransfer.getData('text/plain');
        var rect = this.getBoundingClientRect();
        var after = (e.clientX - rect.left) > rect.width / 2;
        this.classList.remove('drag-over-left', 'drag-over-right');
        moveTab(sourceId, targetId, after);
    };
}

function moveTab(sourceId, targetId, after) {
    if (!sourceId || !targetId || sourceId === targetId) return;
    var sourceIndex = -1;
    var targetIndex = -1;
    for (var i = 0; i < openTabs.length; i++) {
        if (openTabs[i].id === sourceId) sourceIndex = i;
        if (openTabs[i].id === targetId) targetIndex = i;
    }
    if (sourceIndex < 0 || targetIndex < 0) return;
    var moved = openTabs.splice(sourceIndex, 1)[0];
    targetIndex = -1;
    for (var j = 0; j < openTabs.length; j++) {
        if (openTabs[j].id === targetId) { targetIndex = j; break; }
    }
    if (targetIndex < 0) targetIndex = openTabs.length;
    openTabs.splice(after ? targetIndex + 1 : targetIndex, 0, moved);
    renderTabs();
}

// ========== 标签页右键菜单 ==========

function closeTabMenu() {
    var menu = document.getElementById('wpsTabMenu');
    if (menu) menu.remove();
}

function showTabMenu(tabId, x, y) {
    closeTabMenu();
    var tab = getTabById(tabId);
    if (!tab) return;
    var menu = document.createElement('div');
    menu.id = 'wpsTabMenu';
    menu.className = 'wps-tab-menu';
    menu.style.left = Math.min(x, window.innerWidth - 170) + 'px';
    menu.style.top = Math.min(y, window.innerHeight - 120) + 'px';

    var items = [];
    if (tab.type !== 'home') items.push({ label: '关闭标签页', icon: 'x', action: function () { closeTab(tabId); } });
    items.push({ label: '关闭其他标签页', icon: 'panel-right', action: function () { closeOtherTabs(tabId); } });
    items.push({ label: '关闭右侧标签页', icon: 'chevron-right', action: function () { closeTabsToRight(tabId); } });

    items.forEach(function (item) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.innerHTML = iconHtml(item.icon) + '<span>' + item.label + '</span>';
        btn.onclick = function () {
            closeTabMenu();
            item.action();
        };
        menu.appendChild(btn);
    });
    document.body.appendChild(menu);
    setTimeout(function () {
        document.addEventListener('click', closeTabMenu, { once: true });
    }, 0);
}

function closeOtherTabs(keepId) {
    var keep = getTabById(keepId);
    if (!keep) return;
    var doomed = openTabs.filter(function (t) { return t.id !== keepId && t.type !== 'home'; });
    doomed.forEach(removeTabDom);
    openTabs = openTabs.filter(function (t) { return t.id === keepId || t.type === 'home'; });
    if (activeTabId !== keepId && !getTabById(activeTabId)) activeTabId = keepId;
    switchToTab(activeTabId);
}

function closeTabsToRight(tabId) {
    var index = -1;
    for (var i = 0; i < openTabs.length; i++) {
        if (openTabs[i].id === tabId) { index = i; break; }
    }
    if (index < 0) return;
    var doomed = openTabs.slice(index + 1);
    doomed.forEach(removeTabDom);
    openTabs = openTabs.slice(0, index + 1);
    if (!getTabById(activeTabId)) activeTabId = tabId;
    switchToTab(activeTabId);
}

function removeTabDom(tab) {
    var page = document.querySelector('.page[data-page="' + tab.id + '"]');
    if (page) page.remove();
}

// ========== 切换 / 关闭 ==========

function switchToTab(tabId) {
    var tab = getTabById(tabId);
    if (!tab) {
        tab = getTabById('home');
        tabId = 'home';
    }
    if (!tab) return;

    // 离开书籍编辑器前先把当前章节落盘，避免刚输入就切标签导致丢字
    if (tab.id !== activeTabId) {
        var activePage = document.querySelector('.page.active');
        if (activePage && String(activePage.getAttribute('data-page') || '').indexOf('book_') === 0 &&
            typeof saveCurrentChapter === 'function') {
            try { saveCurrentChapter(); } catch (e) { console.warn('切换标签前保存失败:', e); }
        }
    }

    // 书籍编辑器只保留一个页面 DOM；切换到另一本书时先保存再重建，避免重复 id 串数据
    if (tab.type === 'book' && typeof ensureBookPage === 'function') {
        try {
            ensureBookPage(tab);
        } catch (e) {
            console.error('打开书籍页面失败:', e);
        }
    } else if (tab.bookId) {
        // 工具标签页记录了自己所属的书籍，切回来时恢复上下文
        currentBookId = tab.bookId;
    }

    activeTabId = tabId;
    var pages = document.querySelectorAll('.page');
    for (var i = 0; i < pages.length; i++) {
        var page = pages[i];
        var isActive = page.getAttribute('data-page') === tabId;
        page.classList.toggle('active', isActive);
        // 兼容旧代码留下的内联 display:none，避免页面被永久隐藏
        if (page.style.display) page.style.display = '';
    }

    renderTabs();
    updateSidebarVisibility();
    updateMenuState();
    if (typeof updateToolbarForPage === 'function') updateToolbarForPage();

    // 切换标签时关闭浮层，但不隐藏编辑器右侧工具栏
    if (typeof closeFloatingPanel === 'function' && document.getElementById('floatingToolPanel')) {
        closeFloatingPanel();
    }
    var slidePanels = document.querySelectorAll('.right-slide-panel.open');
    for (var s = 0; s < slidePanels.length; s++) slidePanels[s].classList.remove('open');
}

function closeTab(tabId) {
    if (!tabId || tabId === 'home') return;
    var index = -1;
    for (var i = 0; i < openTabs.length; i++) {
        if (openTabs[i].id === tabId) { index = i; break; }
    }
    if (index < 0) return;

    var tab = openTabs[index];
    var wasActive = activeTabId === tabId;
    var page = document.querySelector('.page[data-page="' + tabId + '"]');
    if (page && wasActive) {
        if (tab.type === 'book' && typeof saveCurrentChapter === 'function') {
            try { saveCurrentChapter(); } catch (e) { console.warn('关闭标签前保存失败:', e); }
        }
        page.remove();
    }

    openTabs.splice(index, 1);
    if (wasActive) {
        var next = openTabs[index] || openTabs[index - 1] || openTabs[0];
        switchToTab(next ? next.id : 'home');
    } else {
        renderTabs();
    }
}

// ========== 页面 / 侧边栏状态 ==========

function updateSidebarVisibility() {
    var sidebar = document.querySelector('.sidebar-menu');
    if (!sidebar) return;
    var tab = getTabById(activeTabId);
    var isWorkspace = !!(tab && WORKSPACE_TYPES.indexOf(tab.type) !== -1);
    sidebar.style.display = isWorkspace ? 'none' : 'flex';
}

function updateMenuState() {
    var tab = getTabById(activeTabId);
    var page = '';
    if (activeTabId === 'home' || (tab && (tab.type === 'book' || tab.bookId || tab.type === 'trash'))) page = 'books';
    else if (tab && tab.pageId) page = tab.pageId;
    else if (activeTabId.indexOf('page_') === 0) page = activeTabId.slice(5);

    var items = document.querySelectorAll('.menu-item');
    for (var i = 0; i < items.length; i++) {
        var isActive = items[i].getAttribute('data-page') === page;
        items[i].classList.toggle('active', isActive);
    }
}

// ========== 打开页面标签 ==========

function switchPage(pageId) {
    var meta = PAGE_META[pageId] || { title: pageId, icon: 'file-text' };
    var tabId = 'page_' + pageId;
    var existing = getTabById(tabId);

    if (existing) {
        switchToTab(tabId);
        refreshPageTab(pageId);
        return;
    }

    openTabs.push({
        id: tabId,
        title: meta.title,
        icon: meta.icon,
        type: 'page',
        pageId: pageId
    });
    renderTabs();

    var pagesContainer = document.getElementById('pagesContainer');
    var pageDiv = document.createElement('div');
    pageDiv.className = 'page';
    pageDiv.setAttribute('data-page', tabId);

    if (pageId === 'stats') {
        pageDiv.style.padding = '0';
        pageDiv.style.background = 'var(--panel-bg, rgba(255,255,255,0.95))';
        pageDiv.innerHTML = '<div id="statsContainer" style="height:100%; overflow:auto;"></div>';
        pagesContainer.appendChild(pageDiv);
        switchToTab(tabId);
        setTimeout(function () {
            if (typeof renderStatsPage === 'function') renderStatsPage();
        }, 50);
        return;
    }

    if (pageId === 'settings') {
        pageDiv.style.padding = '0';
        pageDiv.innerHTML = '<div id="settingsContainer" style="height:100%; overflow:auto;"></div>';
        pagesContainer.appendChild(pageDiv);
        switchToTab(tabId);
        setTimeout(function () {
            settingsInitialized = false;
            if (typeof renderSettingsPage === 'function') renderSettingsPage();
        }, 30);
        return;
    }

    if (pageId === 'about') {
        pageDiv.innerHTML = renderAboutPage();
        pagesContainer.appendChild(pageDiv);
        switchToTab(tabId);
        setTimeout(function () { if (typeof initAboutPage === 'function') initAboutPage(); }, 50);
        return;
    }

    if (pageId === 'outside') {
        pageDiv.style.padding = '0';
        pageDiv.innerHTML = '<div id="outsideContainer" style="height:100%; overflow:auto;"></div>';
        pagesContainer.appendChild(pageDiv);
        switchToTab(tabId);
        setTimeout(function () {
            if (typeof renderOutsidePage === 'function') renderOutsidePage();
        }, 30);
        return;
    }

    if (pageId === 'jianghu') {
        pageDiv.innerHTML = '<div id="jianghuContainer" style="height:100%; overflow:auto;"></div>';
        pagesContainer.appendChild(pageDiv);
        switchToTab(tabId);
        setTimeout(function () {
            if (typeof loadJianghuPageContent === 'function') loadJianghuPageContent();
        }, 50);
        return;
    }

    if (pageId === 'xuefu') {
        pageDiv.innerHTML = '<div id="xuefuContainer" style="height:100%; overflow:auto;"></div>';
        pagesContainer.appendChild(pageDiv);
        switchToTab(tabId);
        setTimeout(function () {
            if (typeof loadXuefuPage === 'function') loadXuefuPage();
        }, 50);
        return;
    }

    pageDiv.innerHTML = '<div style="padding:40px; text-align:center; color:#888;">页面不存在</div>';
    pagesContainer.appendChild(pageDiv);
    switchToTab(tabId);
}

function refreshPageTab(pageId) {
    if (pageId === 'stats') {
        setTimeout(function () {
            if (typeof renderStatsPage === 'function') renderStatsPage();
        }, 30);
    } else if (pageId === 'settings') {
        setTimeout(function () {
            settingsInitialized = false;
            if (typeof renderSettingsPage === 'function') renderSettingsPage();
        }, 30);
    }
}

// ========== 外面：写作软件 / 输入法 / 文学论坛 导航 ==========
var OUTSIDE_LINKS = [
    {
        title: '写作软件',
        icon: 'pen-line',
        desc: '同类的码字工具，挑一个顺手的',
        items: [
            { name: '锦鲤写作', url: 'https://zhouji.online/#write' },
            { name: '云云写作', url: 'https://gitee.com/YYMDXW/cute-write-out/releases' },
            { name: '大神码字', url: 'http://www.dashenmazi.com/dashenmazi.html' },
            { name: 'white-write', url: 'https://gitee.com/yaogedahuoji/white-write' },
            { name: '写作天下', url: 'https://web.writerfly.cn' },
            { name: '纹钰笔墨阁', url: 'https://gitee.com/kuwen820/wenyu' },
            { name: '我要（51）码字', url: 'https://www.51mazi.com' },
            { name: '笔落写作', url: 'https://www.pendown.cn' },
            { name: '好好码字', url: 'https://haohaomazi.com' },
            { name: '小密圈写作', url: 'https://gitee.com/jeasonchen/small-dense-circle-writing' },
            { name: '橙瓜码字', url: 'https://mz.chenggua.com' },
            { name: '作家助手', url: 'https://mz.chenggua.com' }
        ]
    },
    {
        title: '输入法',
        icon: 'keyboard',
        desc: '写小说顺手的中文输入法',
        items: [
            { name: '手心输入法', url: 'https://www.xinshuru.com' },
            { name: '微信输入法', url: 'https://z.weixin.qq.com' },
            { name: '豆包输入法', url: 'https://shurufa.doubao.com' },
            { name: '水杉输入法', url: 'https://msime.app' },
            { name: '清风输入法', url: 'https://windinput.com' },
            { name: '影子输入法', url: 'https://github.com/Gental-King/-' },
            { name: '万象拼音', url: 'https://github.com/amzxyz/rime-wanxiang' },
            { name: '雾凇拼音', url: 'https://github.com/iDvel/rime-ice' },
            { name: '青简输入法', url: 'https://qingjian.app' },
            { name: '知意输入法', url: 'https://github.com/dd1000001000/zhiyi_ime' },
            { name: '云朵输入法', url: 'https://github.com/WhiteCloud-OuO/CloudInputMethodEditor' }
        ]
    },
    {
        title: '文学论坛',
        icon: 'messages-square',
        desc: '找同好、聊写作、蹲征文',
        items: [
            { name: '龙的天空', url: 'https://www.lkong.com' },
            { name: '云深不知处', url: 'https://bbs.ysbzc.cn' },
            { name: '百花深处', url: 'https://www.baihua365.com' },
            { name: '百合会', url: 'https://bbs.yamibo.com' },
            { name: '东篱雅苑', url: 'https://dlbbs.com' },
            { name: '慕雪阁', url: 'https://muxuege.org' },
            { name: '水云间', url: 'https://www.ishuiyunjian.com' },
            { name: '晋江文学城', url: 'https://bbs.jjwxc.net' },
            { name: '花开忘忧', url: 'http://fengruhua.cn' },
            { name: '转角论坛', url: 'http://bbs.zjiao.net' },
            { name: '阡陌居', url: 'https://www.1000qm.vip' },
            { name: '书香门第', url: 'http://www.txtnovel.vip' },
            { name: '河洛网', url: 'https://www.horou.com' }
        ]
    }
];

function renderOutsidePage() {
    var container = document.getElementById('outsideContainer');
    if (!container) return;

    var html = '<div style="padding:26px 30px 40px; max-width:1080px; margin:0 auto;">' +
        '<h2 style="font-size:20px; margin-bottom:6px;">外面</h2>' +
        '<p style="font-size:12.5px; opacity:.6; margin-bottom:22px;">写作软件、输入法与文学论坛，点击任意一项会用系统浏览器打开。</p>';

    OUTSIDE_LINKS.forEach(function (group) {
        html += '<div style="margin-bottom:26px;">' +
            '<div style="display:flex; align-items:baseline; gap:10px; margin-bottom:12px;">' +
            '<h3 style="font-size:15px; margin:0;">' + group.title + '</h3>' +
            '<span style="font-size:12px; opacity:.55;">' + group.desc + '</span>' +
            '</div>' +
            '<div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(210px, 1fr)); gap:10px;">';

        group.items.forEach(function (item) {
            var host = String(item.url).replace(/^https?:\/\//, '').replace(/\/.*$/, '');
            html += '<a class="outside-link" href="' + item.url + '" target="_blank" rel="noopener noreferrer" ' +
                'style="display:block; padding:12px 14px; border-radius:10px; text-decoration:none; color:inherit; ' +
                'background:var(--panel-bg, rgba(255,255,255,0.55)); border:1px solid var(--border-color, rgba(0,0,0,0.08)); transition:transform .15s ease, box-shadow .15s ease;">' +
                '<div style="font-size:13.5px; font-weight:600;">' + item.name + '</div>' +
                '<div style="font-size:11.5px; opacity:.55; margin-top:4px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">' + host + '</div>' +
                '</a>';
        });

        html += '</div></div>';
    });

    html += '</div>';
    container.innerHTML = html;
}

function renderAboutPage() {
    var itemStyle = 'display:flex; align-items:center; gap:8px; padding:6px 14px; border-radius:0; cursor:pointer; transition:all 0.2s;';
    return '<div style="display:flex; flex-direction:column; height:100%; padding-top:10px;">' +
        '<div class="settings-tabbar" style="display:flex; align-items:center; gap:4px; padding:4px 8px; border-bottom:1px solid var(--border-color, rgba(0,0,0,0.06)); flex-shrink:0; overflow-x:auto;">' +
        '<div class="settings-menu-item active" data-about-tab="intro" style="' + itemStyle + '">' +
        '<span style="font-size:14px;">📘</span><span style="font-size:13.5px; font-weight:500;">介绍</span></div>' +
        '<div class="settings-menu-item" data-about-tab="message" style="' + itemStyle + '">' +
        '<span style="font-size:14px;">💬</span><span style="font-size:13.5px; font-weight:500;">寄语</span></div>' +
        '<div class="settings-menu-item" data-about-tab="thanks" style="' + itemStyle + '">' +
        '<span style="font-size:14px;">❤️</span><span style="font-size:13.5px; font-weight:500;">感谢</span></div>' +
        '</div>' +
        '<div id="aboutContent" class="about-content" style="flex:1; overflow-y:auto; padding:32px 40px; max-width:none; margin:0; background:transparent; border-radius:0; text-align:left;"></div>' +
        '</div>';
}

function renderAboutIntro() {
    var version = (window.electron && window.electron.appVersion) || '1.15.7';
    var cardStyle = 'background:rgba(255,255,255,0.6); border-radius:12px; padding:20px; border:1px solid var(--border-color, rgba(0,0,0,0.06)); margin-bottom:20px;';
    var lineStyle = 'color:#888; margin-bottom:6px; font-size:13px;';
    return '<div style="max-width:600px; margin:0 auto; text-align:left;">' +
        '<div style="display:flex; align-items:center; gap:10px; margin-bottom:4px;">' +
        '<h3 style="font-size:18px; margin:0;">写作面板系统 WritingPanelSystem</h3></div>' +
        '<p style="font-size:13px; color:#888; margin-bottom:24px;">免费、开源、自由的写作软件</p>' +
        '<div style="' + cardStyle + '">' +
        '<p style="' + lineStyle + '">版本 v' + version + ' 正式版</p>' +
        '<p style="' + lineStyle + '">软件官网 WritingPanelSystem.com</p>' +
        '<p style="' + lineStyle + '">官网地址 <a href="https://wpsoffice.org" target="_blank" rel="noopener" style="color:#007aff; text-decoration:none;">wpsoffice.org</a></p>' +
        '<p style="' + lineStyle + '">GitHub: <a href="https://github.com/likeweixue/Writingpanelsystem" target="_blank" rel="noopener" style="color:#007aff; text-decoration:none;">likeweixue/Writingpanelsystem</a></p>' +
        '<p style="' + lineStyle + '">开发者 麻昌生 · DeepSeek · WorkBuddy · Trae</p>' +
        '<p style="color:#888; margin:0; font-size:13px;">社区 QQ 群 1095036654</p>' +
        '</div>' +
        '<div id="updateCard" style="margin-bottom:20px; padding:16px 18px; border-radius:12px; background:rgba(42,141,232,0.06); border:1px solid rgba(42,141,232,0.2);">' +
        '<div style="display:flex; align-items:center; justify-content:space-between; gap:12px;">' +
        '<div><div style="font-weight:600; font-size:14px;">🔄 版本更新</div>' +
        '<div id="updateStatus" style="font-size:12px; color:#6b7280; margin-top:4px;">当前版本 v' + version + '，打开本页会自动检查新版本</div></div>' +
        '<button id="checkUpdateBtn" style="padding:8px 16px; border:none; border-radius:8px; background:#2a8de8; color:#fff; cursor:pointer; font-size:13px; white-space:nowrap;">检查更新</button>' +
        '</div>' +
        '<div id="updateResult" style="display:none; margin-top:12px; font-size:13px;"></div>' +
        '</div>' +
        '</div>';
}

function renderAboutMessage() {
    var cardStyle = 'background:rgba(255,255,255,0.6); border-radius:12px; padding:20px; border:1px solid var(--border-color, rgba(0,0,0,0.06)); margin-bottom:20px;';
    return '<div style="max-width:600px; margin:0 auto; text-align:left;">' +
        '<div style="display:flex; align-items:center; gap:10px; margin-bottom:4px;">' +
        '<h3 style="font-size:18px; margin:0;">写作面板系统寄语</h3></div>' +
        '<p style="font-size:13px; color:#888; margin-bottom:24px;">开始书写故事吧</p>' +
        '<div style="' + cardStyle + '">' +
        '<p style="font-size:14px; line-height:1.9; color:#555; margin:0;">这里借用马克·扎克伯格（Facebook 创始人）的话：想法一开始并不是完美的，没有人一开始就会，都是在做的过程中不断遇到与解决问题，我们要做的是迈出第一步——所以，开始书写故事吧！</p>' +
        '</div>' +
        '</div>';
}

function renderAboutThanks() {
    var cardStyle = 'background:rgba(255,255,255,0.6); border-radius:12px; padding:20px; border:1px solid var(--border-color, rgba(0,0,0,0.06)); margin-bottom:20px;';
    return '<div style="max-width:600px; margin:0 auto; text-align:left;">' +
        '<div style="display:flex; align-items:center; gap:10px; margin-bottom:4px;">' +
        '<h3 style="font-size:18px; margin:0;">感谢名单</h3></div>' +
        '<p style="font-size:13px; color:#888; margin-bottom:24px;">感谢以下作者对本项目的支持</p>' +
        '<div style="' + cardStyle + '">' +
        '<p style="font-size:14px; line-height:1.9; color:#555; margin:0;">风吹屁屁凉，泽墨川，【女频写手】长兮常相忆，读者读者读者读者读者读者读者作者男生，岚音</p>' +
        '</div>' +
        '</div>';
}

function switchAboutTab(tab) {
    var items = document.querySelectorAll('[data-about-tab]');
    for (var i = 0; i < items.length; i++) {
        if (items[i].getAttribute('data-about-tab') === tab) items[i].classList.add('active');
        else items[i].classList.remove('active');
    }
    var box = document.getElementById('aboutContent');
    if (!box) return;
    if (tab === 'message') {
        box.innerHTML = renderAboutMessage();
    } else if (tab === 'thanks') {
        box.innerHTML = renderAboutThanks();
    } else {
        box.innerHTML = renderAboutIntro();
        if (typeof initAboutUpdateCard === 'function') initAboutUpdateCard();
    }
}

function initAboutPage() {
    var items = document.querySelectorAll('[data-about-tab]');
    for (var i = 0; i < items.length; i++) {
        items[i].onclick = function () { switchAboutTab(this.getAttribute('data-about-tab')); };
    }
    switchAboutTab('intro');
}

// ========== 紧凑面板拖拽（大纲 / 时间线 / 角色 / 设定 / 笔记 / 词典 / 关系图共用） ==========

// 为节点行绑定拖拽：拖到文件夹上高亮（放入内部），拖到普通节点上显示插入线
function enableCompactNodeDrag(handle, options) {
    var nodeId = options.id;
    var baseBg = handle.style.background || '';
    function resetStyle() {
        handle.style.opacity = '1';
        handle.style.borderTop = '';
        handle.style.background = baseBg;
    }
    handle.setAttribute('draggable', 'true');
    handle.addEventListener('dragstart', function(e) {
        e.stopPropagation();
        e.dataTransfer.setData('text/plain', nodeId);
        e.dataTransfer.effectAllowed = 'move';
        handle.style.opacity = '0.4';
    });
    handle.addEventListener('dragend', resetStyle);
    handle.addEventListener('dragover', function(e) {
        e.preventDefault();
        e.stopPropagation();
        e.dataTransfer.dropEffect = 'move';
        if (options.canDropInside && options.canDropInside()) {
            handle.style.background = 'rgba(0,122,255,0.25)';
        } else {
            handle.style.borderTop = '2px solid #007aff';
        }
    });
    handle.addEventListener('dragleave', function() {
        handle.style.borderTop = '';
        handle.style.background = baseBg;
    });
    handle.addEventListener('drop', function(e) {
        e.preventDefault();
        e.stopPropagation();
        resetStyle();
        var sourceId = e.dataTransfer.getData('text/plain');
        if (!sourceId || sourceId === nodeId) return;
        options.onDrop(sourceId, nodeId);
    });
}

// 树形节点移动：拖到文件夹上成为其子节点，拖到普通节点上插入到该节点之前
function moveCompactTreeNode(config, sourceId, targetId) {
    var source = config.getNode(sourceId);
    var target = config.getNode(targetId);
    if (!source || !target || sourceId === targetId) return;

    // 不允许移动到自身或自身的子孙节点下
    var ancestorId = target.parentId;
    while (ancestorId !== null && ancestorId !== undefined) {
        if (ancestorId === sourceId) {
            alert('不能移动到自己的子节点中');
            return;
        }
        var ancestor = config.getNode(ancestorId);
        if (!ancestor) break;
        ancestorId = ancestor.parentId;
    }

    var newParentId = target.type === 'folder' ? target.id : target.parentId;

    var oldSiblings = config.getChildren(source.parentId).filter(function(n) { return n.id !== sourceId; });
    oldSiblings.forEach(function(n, idx) { n.order = idx; });

    source.parentId = newParentId;
    var newSiblings = config.getChildren(newParentId).filter(function(n) { return n.id !== sourceId; });
    var insertIndex = newSiblings.length;
    if (target.type !== 'folder') {
        insertIndex = newSiblings.findIndex(function(n) { return n.id === targetId; });
        if (insertIndex === -1) insertIndex = newSiblings.length;
    }
    newSiblings.splice(insertIndex, 0, source);
    newSiblings.forEach(function(n, idx) { n.order = idx; });

    if (newParentId !== null && newParentId !== undefined && config.expandKey) {
        localStorage.setItem(config.expandKey + newParentId, 'true');
    }

    config.save();
    config.render();
}


// ========== 版本检测与更新（无官网，直接用 GitHub Release） ==========
function compareVersion(a, b) {
    var pa = String(a || '').replace(/^v/, '').split('.').map(function (n) { return parseInt(n, 10) || 0; });
    var pb = String(b || '').replace(/^v/, '').split('.').map(function (n) { return parseInt(n, 10) || 0; });
    for (var i = 0; i < Math.max(pa.length, pb.length); i++) {
        var x = pa[i] || 0, y = pb[i] || 0;
        if (x > y) return 1;
        if (x < y) return -1;
    }
    return 0;
}

function currentAppVersion() {
    return (window.electron && window.electron.appVersion) || '1.15.7';
}

function initAboutUpdateCard() {
    var btn = document.getElementById('checkUpdateBtn');
    if (!btn) return;
    btn.onclick = function () { runVersionCheck(true); };
    if (!(window.electron && window.electron.checkUpdate)) {
        var status = document.getElementById('updateStatus');
        if (status) status.textContent = '网页预览模式无法检查更新，请在桌面端使用';
        btn.disabled = true;
        btn.style.opacity = '0.5';
        return;
    }
    runVersionCheck(false);
}

function runVersionCheck(manual) {
    var status = document.getElementById('updateStatus');
    var result = document.getElementById('updateResult');
    var btn = document.getElementById('checkUpdateBtn');
    if (status) status.textContent = '正在检查更新…';
    if (btn) { btn.disabled = true; btn.textContent = '检查中…'; }

    window.electron.checkUpdate().then(function (res) {
        if (btn) { btn.disabled = false; btn.textContent = '检查更新'; }
        if (!res || !res.success) {
            if (status) status.textContent = '检查失败：' + ((res && res.error) || '网络异常');
            return;
        }
        var current = currentAppVersion();
        var newer = compareVersion(res.latest, current) > 0;
        window.__latestRelease = res;

        if (!newer) {
            if (status) status.textContent = '当前 v' + current + ' 已是最新版本';
            if (result) result.style.display = 'none';
            if (manual) wpsToast('已是最新版本 v' + current);
            return;
        }

        if (status) status.textContent = '发现新版本 v' + res.latest + '（当前 v' + current + '）';
        if (!result) return;
        result.style.display = 'block';
        result.innerHTML = '<div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">' +
            '<span style="color:#1f7a3f; font-weight:600;">发现新版本 v' + res.latest + '</span>' +
            '<button id="viewUpdateNotesBtn" style="padding:6px 14px; border:1px solid rgba(42,141,232,0.5); background:#fff; color:#2a8de8; border-radius:8px; cursor:pointer; font-size:12.5px;">查看更新说明</button>' +
            '<button id="downloadUpdateBtn" style="padding:6px 14px; border:none; background:#2a8de8; color:#fff; border-radius:8px; cursor:pointer; font-size:12.5px;">下载并更新</button>' +
            '</div>' +
            '<div style="margin-top:8px; font-size:11.5px; color:#6b7280; line-height:1.6;">更新方式：下载安装包后覆盖安装即可，本地书籍与设置保存在本机，会原样保留（无损更新）。</div>';

        var notesBtn = document.getElementById('viewUpdateNotesBtn');
        if (notesBtn) notesBtn.onclick = function () { openUpdateNotesTab(res); };
        var dlBtn = document.getElementById('downloadUpdateBtn');
        if (dlBtn) dlBtn.onclick = function () { downloadLatestUpdate(dlBtn); };
        if (manual) wpsToast('发现新版本 v' + res.latest);
    }).catch(function (err) {
        if (btn) { btn.disabled = false; btn.textContent = '检查更新'; }
        if (status) status.textContent = '检查失败：' + err.message;
    });
}

function markdownLiteToHtml(md) {
    var text = String(md || '');
    var esc = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    esc = esc.replace(/^###### (.*)$/gm, '<h5>$1</h5>')
        .replace(/^##### (.*)$/gm, '<h5>$1</h5>')
        .replace(/^#### (.*)$/gm, '<h4>$1</h4>')
        .replace(/^### (.*)$/gm, '<h3>$1</h3>')
        .replace(/^## (.*)$/gm, '<h2>$1</h2>')
        .replace(/^# (.*)$/gm, '<h2>$1</h2>')
        .replace(/^\s*[-*] (.*)$/gm, '<li>$1</li>')
        .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
        .replace(/`([^`]+)`/g, '<code>$1</code>')
        .replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
        .replace(/(<li>[\s\S]*?<\/li>)/g, '<ul>$1</ul>')
        .replace(/\n{2,}/g, '</p><p>');
    return '<p>' + esc + '</p>';
}

function openUpdateNotesTab(info) {
    var tabId = 'update-notes';
    var pagesContainer = document.getElementById('pagesContainer');
    if (!pagesContainer) return;
    var pageDiv = document.querySelector('.page[data-page="update-notes"]');
    if (!pageDiv) {
        pageDiv = document.createElement('div');
        pageDiv.className = 'page';
        pageDiv.setAttribute('data-page', 'update-notes');
        pagesContainer.appendChild(pageDiv);
    }
    pageDiv.innerHTML = '<div style="max-width:760px; margin:0 auto; padding:32px 28px; line-height:1.8;">' +
        '<h2 style="font-size:22px; margin-bottom:6px;">' + (info.name || ('新版本 v' + info.latest)) + '</h2>' +
        '<div style="font-size:12.5px; color:#888; margin-bottom:18px;">版本 v' + info.latest + (info.publishedAt ? ' · 发布于 ' + String(info.publishedAt).slice(0, 10) : '') + '</div>' +
        '<div style="font-size:14.5px;">' + markdownLiteToHtml(info.notes) + '</div>' +
        '<div style="margin-top:24px; display:flex; gap:12px;">' +
        '<button id="notesDownloadBtn" style="padding:10px 20px; border:none; border-radius:10px; background:#2a8de8; color:#fff; cursor:pointer; font-size:14px;">下载并更新</button>' +
        '<a href="' + (info.url || '') + '" target="_blank" rel="noopener" style="padding:10px 20px; border:1px solid rgba(0,0,0,0.12); border-radius:10px; color:#374151; text-decoration:none; font-size:14px;">在 GitHub 查看</a>' +
        '</div></div>';

    if (!getTabById(tabId)) {
        openTabs.push({ id: tabId, title: '新版本 v' + info.latest, type: 'page', pageId: tabId });
    } else {
        var t = getTabById(tabId);
        if (t) t.title = '新版本 v' + info.latest;
    }
    renderTabs();
    switchToTab(tabId);
    var btn = document.getElementById('notesDownloadBtn');
    if (btn) btn.onclick = function () { downloadLatestUpdate(btn); };
}

function pickUpdateAsset(info) {
    var assets = (info && info.assets) || [];
    var platform = (window.electron && window.electron.platform) || '';
    function find(re) { for (var i = 0; i < assets.length; i++) { if (re.test(assets[i].name)) return assets[i]; } return null; }
    if (platform === 'win32') return find(/\.exe$/i);
    if (platform === 'darwin') {
        var arm = find(/arm64.*\.dmg$/i) || find(/\.dmg$/i);
        return arm;
    }
    return find(/\.dmg$/i) || find(/\.exe$/i);
}

function downloadLatestUpdate(btn) {
    var info = window.__latestRelease;
    if (!info) { wpsToast('请先检查更新', 'warn'); return; }
    var asset = pickUpdateAsset(info);
    if (!asset) { wpsToast('这个版本没有找到适合当前系统的安装包', 'error'); return; }
    var oldText = btn.textContent;
    btn.disabled = true;
    btn.textContent = '下载中…';
    window.electron.downloadUpdate(asset.url, asset.name).then(function (res) {
        btn.disabled = false;
        btn.textContent = oldText;
        if (res && res.redirect) {
            window.electron.downloadUpdate(res.redirect, asset.name).then(function (res2) {
                if (res2 && res2.success) {
                    wpsToast('安装包已下载，打开即可覆盖安装');
                    if (window.electron.revealPath) window.electron.revealPath(res2.path);
                } else {
                    wpsToast('下载失败：' + ((res2 && res2.error) || '未知错误'), 'error');
                }
            });
            return;
        }
        if (res && res.success) {
            wpsToast('安装包已下载到「下载」文件夹，打开即可覆盖安装');
            if (window.electron.revealPath) window.electron.revealPath(res.path);
        } else {
            wpsToast('下载失败：' + ((res && res.error) || '未知错误'), 'error');
        }
    });
}

window.initAboutUpdateCard = initAboutUpdateCard;
window.openUpdateNotesTab = openUpdateNotesTab;
