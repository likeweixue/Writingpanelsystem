// ========== 应用主入口 ==========

function init() {
    loadAllData();
    loadBookViewMode();
    var viewModeBtn = document.getElementById('viewModeBtn');
    if (viewModeBtn) {
        viewModeBtn.onclick = function() {
            setBookViewMode(bookViewMode === 'list' ? 'grid' : 'list');
        };
    }
    updateViewModeBtn();
    initBookSizeSlider();
    bindMenuEvents();
    initNavCollapse();
    bindButtons();
    renderTabs();
    renderBooks();
    switchToTab('home');
    // loadSettings();  // 注释掉
    initEditorToolbar();
    
    // ===== 检查数据页面是否需要渲染 =====
    // 如果数据页面已经存在（在 index.html 中），渲染它
    var statsPage = document.querySelector('.page[data-page="stats"]');
    if (statsPage) {
        // 但 stats 页面默认不是 active，我们不需要立即渲染
        console.log('📊 数据页面已存在');
    }
    
    // ===== 检查 statsContainer 是否已经有内容 =====
    var statsContainer = document.getElementById('statsContainer');
    if (statsContainer && statsContainer.innerHTML.trim() === '') {
        // 如果 statsContainer 存在但为空，但页面不是 active，先不渲染
        console.log('📊 statsContainer 为空，等待用户点击');
    }
}


function loadAllData() {
    var raw = localStorage.getItem('wps_data');
    if (!raw) {
        var sampleChapter = new Chapter(Date.now(), '第一章', '<p>这里是一个开始...</p>');
        var sampleVolume = new Volume(Date.now(), '第一卷', [sampleChapter]);
        var sampleBook = new Book(Date.now(), '我的作品', [sampleVolume]);
        books = [sampleBook];
        saveAllData();
    } else {
        try {
            var d = JSON.parse(raw);
            books = d.books || [];
            if (books.length === 0) {
                var sampleChapter = new Chapter(Date.now(), '第一章', '<p>开始写作...</p>');
                var sampleVolume = new Volume(Date.now(), '第一卷', [sampleChapter]);
                var sampleBook = new Book(Date.now(), '我的作品', [sampleVolume]);
                books = [sampleBook];
                saveAllData();
            }
        } catch(e) { console.error(e); }
    }
    loadGroups();
    loadTrash();
    cleanupLegacyEmojiPrefix();
    var savedTheme = localStorage.getItem('app_theme');
    if (savedTheme) applyTheme(savedTheme);
    // 自定义背景在启动时也要恢复，否则要等用户点一次「主题」才会出现
    restoreCustomBackground();
}

function restoreCustomBackground() {
    var image = localStorage.getItem('custom_bg_image');
    if (!image) return;
    // 在主题面板里点了「隐藏」就不再显示，图片本身仍然留着
    if (localStorage.getItem('custom_bg_hidden') === '1') return;
    var opacity = parseInt(localStorage.getItem('custom_bg_opacity') || '30', 10);
    if (isNaN(opacity)) opacity = 30;
    if (typeof applyCustomBackground === 'function') {
        applyCustomBackground(image, opacity);
    }
}

// 清理旧数据里大纲/笔记/设定内容开头的 ✍️ 标记
function cleanupLegacyEmojiPrefix() {
    var prefixes = ['openwrite_outline_', 'openwrite_note_', 'openwrite_setting_', 'openwrite_character_'];
    var keys = [];
    for (var i = 0; i < localStorage.length; i++) {
        var key = localStorage.key(i);
        if (!key) continue;
        for (var p = 0; p < prefixes.length; p++) {
            if (key.indexOf(prefixes[p]) === 0) { keys.push(key); break; }
        }
    }
    keys.forEach(function(key) {
        var raw = localStorage.getItem(key);
        if (!raw || raw.indexOf('"content":"✍️') === -1) return;
        localStorage.setItem(key, raw.replace(/"content":"✍️\s*/g, '"content":"'));
    });
}

function bindMenuEvents() {
    var menuItems = document.querySelectorAll('.menu-item');
    for (var i = 0; i < menuItems.length; i++) {
        menuItems[i].onclick = function() {
            var page = this.getAttribute('data-page');
            if (page === 'books') {
                switchToTab('home');
            } else {
                switchPage(page);
            }
        };
    }
}

// ========== 左侧菜单栏折叠 / 展开 ==========
// 折叠状态持久化到 localStorage：wps_nav_collapsed = '1' 折叠 / '0' 展开
var NAV_COLLAPSE_KEY = 'wps_nav_collapsed';

function initNavCollapse() {
    var sidebar = document.getElementById('sidebarMenu');
    var btn = document.getElementById('navCollapseBtn');
    if (!sidebar || !btn) return;

    var collapsed = false;
    try { collapsed = localStorage.getItem(NAV_COLLAPSE_KEY) === '1'; } catch (e) {}

    function labelOf(item) {
        var label = item.querySelector('.menu-label');
        return label ? (label.textContent || '').replace(/^\s+|\s+$/g, '') : '';
    }

    function apply(isCollapsed) {
        // 折叠后宽度收到 56px（CSS 里 .sidebar-menu.nav-collapsed），内容区在 flex 布局里自动让位
        sidebar.classList.toggle('nav-collapsed', isCollapsed);
        var text = isCollapsed ? '展开菜单栏' : '收起菜单栏';
        btn.setAttribute('title', text);
        btn.setAttribute('aria-label', text);
        btn.setAttribute('aria-expanded', isCollapsed ? 'false' : 'true');

        // 折叠后文字隐藏，用 title 补上菜单名；展开后去掉，避免多余的悬浮提示
        var items = sidebar.querySelectorAll('.menu-item');
        for (var i = 0; i < items.length; i++) {
            if (isCollapsed) items[i].setAttribute('title', labelOf(items[i]));
            else items[i].removeAttribute('title');
        }
    }

    apply(collapsed);

    btn.onclick = function () {
        collapsed = !collapsed;
        apply(collapsed);
        try { localStorage.setItem(NAV_COLLAPSE_KEY, collapsed ? '1' : '0'); } catch (e) {}
    };
}

function bindButtons() {
    // 新建书籍/分组按钮由 index.html 内联脚本绑定到 V2 滑出面板（openNewBookPanelV2 等）
    var trashBtn = document.getElementById('trashBtn');
    if (trashBtn) trashBtn.onclick = function() { openTrashTab(); };
}

function openTrashTab() {
    var tabId = 'trash';
    // 检查是否已经打开了回收站标签页
    for (var i = 0; i < openTabs.length; i++) {
        if (openTabs[i].id === tabId) { 
            switchToTab(tabId); 
            // 如果已经打开，重新刷新回收站内容
            renderTrashList();
            return; 
        }
    }
    openTabs.push({ id: tabId, title: '回收站', type: 'trash' });
    renderTabs();
    var pagesContainer = document.getElementById('pagesContainer');
    var pageDiv = document.createElement('div');
    pageDiv.className = 'page';
    pageDiv.setAttribute('data-page', tabId);
    pageDiv.innerHTML = '<div style="padding:20px;"><h2>回收站</h2><div id="trashList"></div></div>';
    pagesContainer.appendChild(pageDiv);
    renderTrashList();
    switchToTab(tabId);
}

function renderTrashList() {
    var container = document.getElementById('trashList');
    if (!container) return;
    
    // 确保 trashBooks 是最新的（从 localStorage 重新加载）
    loadTrash();
    
    if (!trashBooks || trashBooks.length === 0) {
        container.innerHTML = '<div style="text-align:center;padding:40px;">回收站为空</div>';
        return;
    }
    
    var html = '<div class="books-grid">';
    var defaultCoverIcon = (typeof WPS !== 'undefined' && WPS.icon) ? WPS.icon('book-open') : '📖';
    for (var i = 0; i < trashBooks.length; i++) {
        var book = trashBooks[i];
        var deleteDate = book.deletedTime ? new Date(book.deletedTime).toLocaleDateString() : '未知时间';
        // 与书籍列表一致：左侧书脊（封面延展）+ 正面封面 + 投影
        var spineClass = 'book-spine';
        var spineStyle = '';
        var coverHtml = '';
        if (book.cover) {
            var safeCover = escapeHtml(book.cover);
            coverHtml = '<img src="' + safeCover + '" style="width:100%;height:100%;object-fit:cover;position:absolute;top:0;left:0;z-index:2;">';
            spineClass += ' has-cover';
            spineStyle = ' style="background-image:url(' + safeCover + ');"';
        }
        html += '<div class="book-card trash-book-card" data-id="' + book.id + '">' +
            '<span class="' + spineClass + '" aria-hidden="true"' + spineStyle + '><span class="book-spine-text">' + escapeHtml(book.title) + '</span></span>' +
            '<div class="book-cover" style="background:#e0e0e0;height:100%;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;padding:20px;position:relative;">' +
            coverHtml +
            '<div class="book-cover-watermark">' + defaultCoverIcon + '</div>' +
            '<h4 style="position:relative;z-index:1;">' + escapeHtml(book.title) + '</h4>' +
            '<p style="position:relative;z-index:1;">删除于 ' + deleteDate + '</p>' +
            '<div class="trash-card-actions">' +
            '<button class="restore-book" data-id="' + book.id + '">恢复</button>' +
            '<button class="permanent-delete" data-id="' + book.id + '">永久删除</button>' +
            '</div>' +
            '</div></div>';
    }
    html += '</div>';
    container.innerHTML = html;
    
    // 绑定恢复按钮事件
    var restoreBtns = container.querySelectorAll('.restore-book');
    for (var i = 0; i < restoreBtns.length; i++) {
        restoreBtns[i].onclick = function() {
            var id = parseInt(this.getAttribute('data-id'));
            var restored = restoreFromTrash(id);
            if (restored) { 
                renderBooks(); 
                renderTrashList(); 
                alert('书籍已恢复'); 
            } else {
                alert('恢复失败');
            }
        };
    }
    
    // 绑定永久删除按钮事件
    var deleteBtns = container.querySelectorAll('.permanent-delete');
    for (var i = 0; i < deleteBtns.length; i++) {
        deleteBtns[i].onclick = function() {
            if (confirm('确定永久删除吗？此操作不可恢复！')) {
                var id = parseInt(this.getAttribute('data-id'));
                permanentDeleteBook(id);
                renderTrashList();
                alert('已永久删除');
            }
        };
    }
}

function initEditorToolbar() {}

function updateToolbarForPage() {
    var toolbar = document.getElementById('mainToolbar');
    if (!toolbar) return;
    var bookPages = document.querySelectorAll('.page[data-page^="book_"]');
    var hasBookEditor = false;
    for (var i = 0; i < bookPages.length; i++) {
        if (bookPages[i].classList.contains('active')) {
            hasBookEditor = true;
            break;
        }
    }
    if (hasBookEditor) {
        toolbar.classList.add('visible');
    } else {
        toolbar.classList.remove('visible');
    }
}

setTimeout(updateToolbarForPage, 500);

function renderJianghuContent() {
    var container = document.getElementById('jianghuContainer');
    if (!container) return;
    container.innerHTML = '<div style="padding:20px;"><h2>江湖</h2><p>加载中...</p></div>';
    if (typeof loadJianghuPageContent === 'function') {
        loadJianghuPageContent();
    }
}

function renderXuefuContent() {
    var container = document.getElementById('xuefuContainer');
    if (!container) return;
    if (typeof loadXuefuPage === 'function') {
        loadXuefuPage();
    } else {
        container.innerHTML = '<div style="padding:20px;"><h2>学府</h2><p>加载中...</p></div>';
    }
}

function updateStats() {
    var today = 0, week = 0, month = 0, total = 0;
    var now = new Date();
    var todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    var weekStart = todayStart - 6 * 86400000;
    var monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    for (var i = 0; i < books.length; i++) {
        var book = books[i];
        if (book && book.volumes) {
            for (var j = 0; j < book.volumes.length; j++) {
                var vol = book.volumes[j];
                if (vol && vol.chapters) {
                    for (var k = 0; k < vol.chapters.length; k++) {
                        var ch = vol.chapters[k];
                        if (ch && ch.content) {
                            var words = ch.content.replace(/<[^>]*>/g, '').length;
                            var t = new Date(ch.updatedTime || ch.createdTime).getTime();
                            total += words;
                            if (t >= todayStart) today += words;
                            if (t >= weekStart) week += words;
                            if (t >= monthStart) month += words;
                        }
                    }
                }
            }
        }
    }
    var todayEl = document.getElementById('todayWords');
    var weekEl = document.getElementById('weekWords');
    var monthEl = document.getElementById('monthWords');
    var totalEl = document.getElementById('totalWords');
    if (todayEl) todayEl.innerText = today;
    if (weekEl) weekEl.innerText = week;
    if (monthEl) monthEl.innerText = month;
    if (totalEl) totalEl.innerText = total;
}

// ========== 全屏面板数据同步（不刷新主窗口） ==========
function applyPanelDataChange(message) {
    if (!message || !message.tool || !message.data) return;
    var msgBook = String(message.bookId || 'global');
    var curBook = String(currentBookId || 'global');
    // 面板属于另一本书时，数据已经由面板自己写进对应 localStorage，主窗口无需处理
    if (msgBook !== curBook) {
        console.log('📥 面板数据属于其它书籍，跳过同步:', msgBook);
        return;
    }

    var data = message.data;
    switch (message.tool) {
        case 'outline':
            if (typeof outlineData === 'undefined') return;
            outlineData.nodes = data.nodes || outlineData.nodes;
            outlineData.selectedId = data.selectedId;
            outlineData.nextId = data.nextId || outlineData.nextId;
            saveOutlineData();
            if (document.getElementById('outlineTree')) {
                renderOutlineTree();
                updateOutlineEditor();
            }
            if (document.getElementById('compactOutlineTree')) {
                renderCompactOutlineTree();
                updateCompactEditor();
            }
            break;

        case 'characters':
            if (typeof characterData === 'undefined') return;
            characterData.nodes = data.nodes || characterData.nodes;
            characterData.selectedId = data.selectedId;
            characterData.nextId = data.nextId || characterData.nextId;
            saveCharacterData();
            if (document.getElementById('characterTree')) {
                renderCharacterTree();
                updateCharacterEditor();
            }
            if (document.getElementById('compactCharacterTree')) {
                renderCompactCharacterTree();
                updateCompactCharacterEditor();
            }
            break;

        case 'dictionary':
            if (typeof dictionaryData === 'undefined') return;
            dictionaryData.entries = data.entries || dictionaryData.entries;
            dictionaryData.categories = data.categories || dictionaryData.categories;
            dictionaryData.selectedId = data.selectedId;
            dictionaryData.nextId = data.nextId || dictionaryData.nextId;
            saveDictionaryData();
            if (document.getElementById('dictionaryTree')) {
                renderDictionaryTree();
                updateDictionaryEditor();
            }
            if (document.getElementById('compactDictionaryTree')) {
                renderCompactDictionaryTree();
                updateCompactDictionaryEditor();
                renderCompactDictionaryStats();
            }
            break;

        case 'notes':
            if (typeof noteData === 'undefined') return;
            noteData.nodes = data.nodes || noteData.nodes;
            noteData.selectedId = data.selectedId;
            noteData.nextId = data.nextId || noteData.nextId;
            saveNoteData();
            if (document.getElementById('noteTree')) {
                renderNoteTree();
                updateNoteEditor();
            }
            if (document.getElementById('compactNoteTree')) {
                renderCompactNoteTree();
                updateCompactNoteEditor();
            }
            break;

        case 'relation':
            if (typeof relationData === 'undefined') return;
            relationData.entities = data.entities || relationData.entities;
            relationData.relations = data.relations || relationData.relations;
            relationData.selectedId = data.selectedId;
            relationData.nextId = data.nextId || relationData.nextId;
            saveRelationData();
            if (document.getElementById('relationEntities')) {
                renderRelationEntities();
                renderRelationList();
                renderRelationCanvas();
            }
            if (document.getElementById('compactRelationEntityList')) {
                renderCompactRelationEntities();
                renderCompactRelationList();
                setTimeout(function() {
                    if (typeof initCompactRelationCanvas === 'function') initCompactRelationCanvas();
                    if (typeof renderCompactRelationCanvas === 'function') renderCompactRelationCanvas();
                }, 50);
            }
            break;

        case 'setting':
            if (typeof settingData === 'undefined') return;
            settingData.nodes = data.nodes || settingData.nodes;
            settingData.selectedId = data.selectedId;
            settingData.nextId = data.nextId || settingData.nextId;
            saveSettingData();
            if (document.getElementById('settingTree')) {
                renderSettingTree();
                updateSettingEditor();
            }
            if (document.getElementById('compactSettingTree')) {
                renderCompactSettingTree();
                updateCompactSettingEditor();
            }
            break;

        case 'timeline':
            if (typeof timelineData === 'undefined') return;
            timelineData.nodes = data.nodes || timelineData.nodes;
            timelineData.selectedId = data.selectedId;
            timelineData.nextId = data.nextId || timelineData.nextId;
            saveTimelineData();
            if (document.getElementById('timelineTree')) {
                renderTimelineTree();
                updateTimelineEditor();
            }
            if (document.getElementById('compactTimelineTree')) {
                renderCompactTimelineTree();
                updateCompactTimelineEditor();
            }
            break;

        case 'whiteboard':
            if (typeof whiteboardData === 'undefined') return;
            whiteboardData.cards = data.cards || whiteboardData.cards;
            whiteboardData.connections = data.connections || whiteboardData.connections;
            whiteboardData.nextId = data.nextId || whiteboardData.nextId;
            saveWhiteboardData();
            if (document.getElementById('compactWbCards')) {
                renderCompactWhiteboardCards();
                renderCompactWhiteboardLines();
            }
            break;

        case 'namegen':
            if (typeof nameGenData === 'undefined') return;
            nameGenData = data;
            saveNameGenSettings();
            if (document.getElementById('nameGenFavoriteList')) {
                renderCompactNameGenFavorites();
            }
            break;
    }
    console.log('📥 已同步面板数据:', message.tool);
}
window.applyPanelDataChange = applyPanelDataChange;

init();
initWindowControls();

// ========== 无边框窗口：顶部标签栏即标题栏，右侧自绘窗口按钮 ==========
function initWindowControls() {
    var platform = (window.electron && window.electron.platform) || 'web';
    document.body.classList.add('platform-' + platform);

    var controls = window.electron && window.electron.windowControls;
    var minBtn = document.getElementById('winMinBtn');
    var maxBtn = document.getElementById('winMaxBtn');
    var closeBtn = document.getElementById('winCloseBtn');
    if (!minBtn || !maxBtn || !closeBtn) return;

    // 关闭按钮不依赖 electron 也要绑定：浏览器预览下同样能走退出确认流程
    // 不再直接退出：先弹「保存进度 + 备份」确认框（闭关时仍走原拦截逻辑）
    closeBtn.onclick = function () {
        if (quitting) { quitWindowNow(); return; }
        // 闭关中：保持原样，交给主进程拦截并提示「闭关中不能关闭窗口」
        if (typeof seclusionActive !== 'undefined' && seclusionActive && controls && controls.close) {
            controls.close();
            return;
        }
        openQuitConfirm();
    };

    // 最小化 / 最大化依赖主进程，没有 electron 时不绑定
    if (!controls) return;

    minBtn.onclick = function () { controls.minimize(); };
    maxBtn.onclick = function () { controls.toggleMaximize(); };

    function applyMaximized(maximized) {
        maxBtn.classList.toggle('is-max', !!maximized);
        maxBtn.title = maximized ? '向下还原' : '最大化';
    }

    controls.isMaximized().then(applyMaximized);
    controls.onMaximizedChange(applyMaximized);
}

// ========== 退出确认框：保存进度 → 备份数据 → 成功动画 ==========
// 模块级标志：true 表示用户已确认退出，用于绕过本拦截逻辑直接关窗
var quitting = false;
var quitRunning = false;      // 保存/备份是否还在进行
var quitPendingExit = false;  // 进度未完成时用户就点了「退出」，等进度跑完再关
var quitState = { save: 'idle', backup: 'idle' };  // idle / running / done / fail / skip
var quitMsg = { save: '', backup: '' };

// 真正执行关窗：Electron 下调 windowControls.close，浏览器里降级为 window.close
function quitWindowNow() {
    quitting = true;
    removeQuitConfirm();
    var controls = window.electron && window.electron.windowControls;
    if (controls && controls.close) { controls.close(); return; }
    try { window.close(); } catch (e) {}
}

// 绘制一个小对勾（自绘 SVG，不依赖 emoji / 贴图）
function quitCheckSvg() {
    return '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">' +
        '<path d="M4.5 12.5l5 5 10-11" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
}

// 成功动效：蓝色圆圈 + 对勾，靠 stroke-dasharray / dashoffset 动画画出来
function quitSuccessSvg() {
    return '<svg class="quit-success-svg" viewBox="0 0 72 72" width="72" height="72" aria-hidden="true">' +
        '<circle class="quit-success-ring" cx="36" cy="36" r="31" fill="none" stroke-width="3" stroke-linecap="round"/>' +
        '<path class="quit-success-check" d="M22 37.5l11 10.5 17-20" fill="none" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>' +
        '</svg>';
}

function quitStepHtml(key, label) {
    return '<div class="quit-step" id="quitStep-' + key + '">' +
        '<span class="quit-step-label">' + label + '</span>' +
        '<span class="quit-step-status" id="quitStatus-' + key + '">未开始</span>' +
        '<span class="quit-step-check" id="quitCheck-' + key + '">' + quitCheckSvg() + '</span>' +
        '</div>';
}

// 更新某一步的状态（同时写状态表，便于弹窗关掉再打开时还原）
function setQuitStepState(key, status, msg) {
    quitState[key] = status;
    quitMsg[key] = msg || '';
    var step = document.getElementById('quitStep-' + key);
    var statusEl = document.getElementById('quitStatus-' + key);
    if (!step || !statusEl) return;
    step.className = 'quit-step is-' + status;
    if (status === 'running') statusEl.textContent = '进行中…';
    else if (status === 'done') statusEl.textContent = '已完成';
    else if (status === 'fail') statusEl.textContent = '失败：' + (msg || '未知错误');
    else if (status === 'skip') statusEl.textContent = msg || '已跳过';
    else statusEl.textContent = '未开始';
}

function openQuitConfirm() {
    if (document.getElementById('quitMask')) return;

    var html = '<div class="quit-card" role="dialog" aria-modal="true" aria-label="退出确认">' +
        '<div class="quit-head">确定要退出写作面板系统吗？</div>' +
        '<div class="quit-body">' +
            '<div class="quit-steps">' +
                quitStepHtml('save', '保存进度') +
                quitStepHtml('backup', '备份数据') +
            '</div>' +
            '<div class="quit-anim">' + quitSuccessSvg() + '</div>' +
        '</div>' +
        '<div class="quit-tip" id="quitTip"></div>' +
        '<div class="quit-foot">' +
            '<button type="button" class="quit-btn" id="quitCancelBtn">取消</button>' +
            '<button type="button" class="quit-btn is-primary" id="quitExitBtn">退出</button>' +
        '</div>' +
        '</div>';

    var mask = document.createElement('div');
    mask.className = 'quit-mask';
    mask.id = 'quitMask';
    mask.innerHTML = html;
    document.body.appendChild(mask);

    document.getElementById('quitCancelBtn').onclick = function () { removeQuitConfirm(); };
    document.getElementById('quitExitBtn').onclick = function () { onQuitExitClick(this); };

    // 还原已完成的状态：弹窗关掉再打开时不再重复跑一遍
    setQuitStepState('save', quitState.save, quitMsg.save);
    setQuitStepState('backup', quitState.backup, quitMsg.backup);
    if (quitState.save === 'done' && quitState.backup !== 'fail' && quitState.backup !== 'running') {
        mask.className = 'quit-mask is-done';
    }
    if (quitRunning) {
        document.getElementById('quitTip').textContent = '正在保存并备份，请稍候…';
        return;
    }
    if (quitState.save === 'idle') runQuitProgress();
}

function removeQuitConfirm() {
    var mask = document.getElementById('quitMask');
    if (mask) mask.parentNode.removeChild(mask);
}

// 串行：先保存进度，再备份数据；每步都更新状态
function runQuitProgress() {
    quitRunning = true;
    quitPendingExit = false;
    setQuitStepState('save', 'running');
    // 先让「进行中」渲染出来，再执行同步的保存
    setTimeout(function () {
        var saveErr = doQuitSave();
        setQuitStepState('save', saveErr ? 'fail' : 'done', saveErr);
        setQuitStepState('backup', 'running');
        setTimeout(function () {
            doQuitBackup().then(function (r) {
                if (r.skipped) setQuitStepState('backup', 'skip', r.reason);
                else if (!r.success) setQuitStepState('backup', 'fail', r.error);
                else setQuitStepState('backup', 'done');
                finishQuitProgress();
            });
        }, 120);
    }, 80);
}

// 第一步：保存当前章节 / 数据（复用现有保存函数）
function doQuitSave() {
    var err = null;
    try {
        if (typeof saveCurrentChapter === 'function') saveCurrentChapter();
    } catch (e) {
        err = (e && e.message) || '保存出错';
    }
    try {
        if (typeof saveAllData === 'function') saveAllData();
    } catch (e2) {
        if (!err) err = (e2 && e2.message) || '保存出错';
    }
    return err;
}

// 第二步：备份（payload 与 js/settings.js 里 performBackup 一致，参数尽量复用现有函数）
function doQuitBackup() {
    var runBackup = window.electron && window.electron.runBackup;
    if (!runBackup) {
        return Promise.resolve({ skipped: true, reason: '浏览器预览不支持备份' });
    }
    var cfg = (typeof appSettings !== 'undefined' && appSettings.backup) ? appSettings.backup : {};
    var rootPath = (cfg.path || '').trim();
    if (!rootPath && typeof getDefaultBackupPath === 'function') {
        try { rootPath = getDefaultBackupPath(); } catch (e) {}
    }
    if (!rootPath) { rootPath = './备份'; }
    var options;
    if (typeof backupOptions === 'function') {
        try { options = backupOptions(); } catch (e2) {}
    }
    if (!options) options = { encrypt: !!cfg.encrypt, password: cfg.password || '', git: !!cfg.git };
    var extras = [];
    if (typeof collectBackupExtras === 'function') {
        try { extras = collectBackupExtras(); } catch (e3) { extras = []; }
    }
    var payload = {
        rootPath: rootPath,
        books: (typeof books !== 'undefined' && books) ? books : [],
        extras: extras,
        options: options
    };
    return runBackup(payload).then(function (res) {
        if (!res || !res.success) {
            return { success: false, error: (res && res.error) || '未知错误' };
        }
        try { localStorage.setItem('last_backup_time', new Date().toISOString()); } catch (e4) {}
        return { success: true };
    }).catch(function (err) {
        return { success: false, error: (err && err.message) || '备份出错' };
    });
}

function finishQuitProgress() {
    quitRunning = false;
    var failed = quitState.save === 'fail' || quitState.backup === 'fail';
    var mask = document.getElementById('quitMask');
    if (mask && !failed) mask.className = 'quit-mask is-done';
    var tip = document.getElementById('quitTip');
    if (tip) {
        tip.className = 'quit-tip' + (failed ? ' is-warn' : '');
        tip.textContent = failed ? '数据可能未保存 / 未备份，仍要退出请点「退出」' : '保存与备份已完成';
    }
    if (failed && typeof wpsToast === 'function') {
        wpsToast('退出前的保存或备份未完成，数据可能未保存', 'error');
    }
    // 进度没跑完时用户就点了「退出」：现在进度结束了，直接关窗
    if (quitPendingExit) quitWindowNow();
}

function onQuitExitClick(btn) {
    if (quitRunning) {
        quitPendingExit = true;
        if (btn) { btn.disabled = true; btn.textContent = '请稍候…'; }
        var tip = document.getElementById('quitTip');
        if (tip) {
            tip.className = 'quit-tip';
            tip.textContent = '正在保存并备份，请稍候…';
        }
        return;
    }
    quitWindowNow();
}

// ========== 快捷键系统 ==========

var shortcutKeys = {
    // 全局
    'Ctrl+N': function() { openNewBookPanelV2(); },
    'Ctrl+T': function(e) { e.preventDefault(); switchToTab('home'); },
    'Ctrl+O': function() { switchToTab('home'); },
    'Ctrl+W': function() { 
        if (activeTabId && activeTabId !== 'home') {
            closeTab(activeTabId);
        }
    },
    'Ctrl+Tab': function(e) { 
        e.preventDefault();
        switchToNextTab();
    },
    'Ctrl+Shift+Tab': function(e) { 
        e.preventDefault();
        switchToPrevTab();
    },
    // 编辑器
    'Ctrl+S': function(e) { 
        e.preventDefault();
        if (typeof saveCurrentChapter === 'function') {
            saveCurrentChapter();
            showShortcutToast('💾 已保存');
        }
    },
    'Ctrl+F': function(e) { 
        e.preventDefault();
        // 检查是否在书籍编辑页面
        var activePage = document.querySelector('.page.active');
        if (activePage && activePage.getAttribute('data-page') && activePage.getAttribute('data-page').indexOf('book_') === 0) {
            // 优先聚焦章节搜索框
            var searchInput = document.getElementById('chapterSearchInput');
            if (searchInput) {
                searchInput.focus();
                searchInput.select();
                showShortcutToast('🔍 搜索章节');
                return;
            }
        }
        openFindReplacePanel();
    },
    'Ctrl+H': function(e) { 
        e.preventDefault();
        openFindReplacePanel();
        var replaceInput = document.getElementById('replaceTextFloat');
        if (replaceInput) {
            setTimeout(function() { replaceInput.focus(); }, 100);
        }
    },
    'Ctrl+Z': function(e) { 
        e.preventDefault();
        if (typeof undo === 'function') {
            undo();
        }
    },
    'Ctrl+Y': function(e) { 
        e.preventDefault();
        if (typeof redo === 'function') {
            redo();
        }
    },
    // 工具快捷键
    'Ctrl+Shift+O': function(e) { 
        e.preventDefault();
        toggleTool('outline', openOutlineSidebar, closeOutlineFloatingPanel);
    },
    'Ctrl+Shift+T': function(e) { 
        e.preventDefault();
        toggleTool('timeline', openTimelineSidebar, closeTimelineFloatingPanel);
    },
    'Ctrl+Shift+R': function(e) { 
        e.preventDefault();
        toggleTool('characters', openCharacterSidebar, closeCharacterFloatingPanel);
    },
    'Ctrl+Shift+E': function(e) { 
        e.preventDefault();
        toggleTool('setting', openSettingSidebar, closeSettingFloatingPanel);
    },
    'Ctrl+Shift+G': function(e) { 
        e.preventDefault();
        toggleTool('relation', openRelationSidebar, closeRelationFloatingPanel);
    },
    'Ctrl+Shift+W': function(e) { 
        e.preventDefault();
        toggleTool('whiteboard', openWhiteboardSidebar, closeWhiteboardFloatingPanel);
    },
    'Ctrl+Shift+N': function(e) { 
        e.preventDefault();
        toggleTool('namegen', openNameGenSidebar, closeNameGenFloatingPanel);
    },
    'Ctrl+Shift+M': function(e) { 
        e.preventDefault();
        toggleTool('notes', openNoteSidebar, closeNoteFloatingPanel);
    },
    'Ctrl+Shift+D': function(e) { 
        e.preventDefault();
        toggleTool('dictionary', openDictionarySidebar, closeDictionaryFloatingPanel);
    },
    // 视图
    'F11': function(e) { 
        e.preventDefault();
        toggleFullscreen();
    },
    'Ctrl+Shift+L': function(e) { 
        e.preventDefault();
        toggleDualMode();
    },
    // 关闭面板
    'Escape': function(e) {
        var panel = document.getElementById('floatingToolPanel');
        if (panel) {
            if (typeof closeFloatingPanel === 'function') {
                closeFloatingPanel();
                showShortcutToast('已关闭面板');
            }
        }
        // 如果有搜索框聚焦，清空搜索
        var searchInput = document.getElementById('chapterSearchInput');
        if (searchInput && document.activeElement === searchInput) {
            searchInput.value = '';
            searchInput.oninput();
            searchInput.blur();
        }
    }
};

// 切换工具（打开/关闭）
function toggleTool(tool, openFn, closeFn) {
    var panel = document.getElementById('floatingToolPanel');
    if (panel) {
        var panelTool = panel.getAttribute('data-tool');
        if (panelTool === tool) {
            if (typeof closeFn === 'function') {
                closeFn();
                showShortcutToast('已关闭 ' + getToolName(tool));
            }
            return;
        } else {
            // 关闭当前面板，打开新的
            if (typeof closeFloatingPanel === 'function') {
                closeFloatingPanel();
            }
        }
    }
    if (typeof openFn === 'function') {
        openFn();
        showShortcutToast('已打开 ' + getToolName(tool));
    }
}

function getToolName(tool) {
    var names = {
        'outline': '大纲',
        'timeline': '时间线',
        'characters': '角色',
        'setting': '设定',
        'relation': '关系图',
        'whiteboard': '无边记',
        'namegen': '起名',
        'notes': '笔记',
        'dictionary': '词典'
    };
    return names[tool] || tool;
}

// 切换标签页
function switchToNextTab() {
    if (openTabs.length <= 1) return;
    var currentIndex = -1;
    for (var i = 0; i < openTabs.length; i++) {
        if (openTabs[i].id === activeTabId) {
            currentIndex = i;
            break;
        }
    }
    if (currentIndex === -1) return;
    var nextIndex = (currentIndex + 1) % openTabs.length;
    switchToTab(openTabs[nextIndex].id);
}

function switchToPrevTab() {
    if (openTabs.length <= 1) return;
    var currentIndex = -1;
    for (var i = 0; i < openTabs.length; i++) {
        if (openTabs[i].id === activeTabId) {
            currentIndex = i;
            break;
        }
    }
    if (currentIndex === -1) return;
    var prevIndex = (currentIndex - 1 + openTabs.length) % openTabs.length;
    switchToTab(openTabs[prevIndex].id);
}

// 显示快捷键提示
function showShortcutToast(message) {
    var existing = document.getElementById('shortcutToast');
    if (existing) {
        existing.remove();
    }
    var toast = document.createElement('div');
    toast.id = 'shortcutToast';
    toast.style.cssText = 'position:fixed;bottom:80px;left:50%;transform:translateX(-50%);background:rgba(0,0,0,0.8);color:white;padding:8px 20px;border-radius:20px;font-size:14px;z-index:99999;pointer-events:none;transition:opacity 0.3s;backdrop-filter:blur(10px);';
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(function() {
        toast.style.opacity = '0';
        setTimeout(function() {
            if (toast.parentNode) toast.remove();
        }, 300);
    }, 1200);
}

// ========== 快捷键事件监听 ==========

document.addEventListener('keydown', function(e) {
    // 如果输入框或文本区获得焦点，不触发快捷键（除了特定的组合）
    var activeElement = document.activeElement;
    var isInputFocused = activeElement && (
        activeElement.tagName === 'INPUT' || 
        activeElement.tagName === 'TEXTAREA' || 
        activeElement.tagName === 'SELECT' ||
        activeElement.getAttribute('contenteditable') === 'true'
    );
    
    // 构建快捷键字符串
    var key = '';
    var ctrl = e.ctrlKey || e.metaKey;
    var shift = e.shiftKey;
    var alt = e.altKey;
    
    if (ctrl) key += 'Ctrl+';
    if (shift) key += 'Shift+';
    key += e.key;
    
    // 特殊处理 F11（没有 Ctrl 前缀）
    if (e.key === 'F11') {
        key = 'F11';
    }
    
    // 特殊处理 Escape
    if (e.key === 'Escape') {
        key = 'Escape';
    }
    
    // 特殊处理 Ctrl+Tab 和 Ctrl+Shift+Tab
    if (ctrl && e.key === 'Tab' && !shift) {
        key = 'Ctrl+Tab';
    }
    if (ctrl && e.key === 'Tab' && shift) {
        key = 'Ctrl+Shift+Tab';
    }
    
    // 查找快捷键
    var handler = shortcutKeys[key];
    if (handler) {
        // 对于编辑器快捷键，即使在输入框中也可以触发
        var editorShortcuts = ['Ctrl+S', 'Ctrl+F', 'Ctrl+H', 'Ctrl+Z', 'Ctrl+Y', 'Ctrl+B', 'Ctrl+I', 'Ctrl+U', 'Ctrl+Shift+F', 'Ctrl+Shift+C', 'Ctrl+Shift+P'];
        var globalShortcuts = ['Ctrl+N', 'Ctrl+T', 'Ctrl+O', 'Ctrl+W', 'Ctrl+Tab', 'Ctrl+Shift+Tab', 'F11', 'Escape', 'Ctrl+Shift+L'];
        var toolShortcuts = ['Ctrl+Shift+O', 'Ctrl+Shift+T', 'Ctrl+Shift+R', 'Ctrl+Shift+E', 'Ctrl+Shift+G', 'Ctrl+Shift+W', 'Ctrl+Shift+N', 'Ctrl+Shift+M', 'Ctrl+Shift+D'];
        
        // 如果是编辑器快捷键，即使在输入框中也可以触发（Ctrl+S 等）
        if (editorShortcuts.indexOf(key) !== -1 || toolShortcuts.indexOf(key) !== -1 || globalShortcuts.indexOf(key) !== -1) {
            handler(e);
            return;
        }
        
        // 如果是在输入框中，不触发其他快捷键
        if (isInputFocused) {
            return;
        }
        
        handler(e);
    }
});

// ========== 快捷键帮助面板 ==========

function showShortcutHelp() {
    var existing = document.getElementById('shortcutHelpPanel');
    if (existing) {
        existing.remove();
        return;
    }
    
    var panel = document.createElement('div');
    panel.id = 'shortcutHelpPanel';
    panel.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);width:600px;max-height:80vh;overflow-y:auto;background:rgba(255,255,255,0.98);backdrop-filter:blur(20px);border-radius:20px;box-shadow:0 20px 60px rgba(0,0,0,0.3);z-index:100000;padding:24px;';
    
    var html = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:20px;">
            <h2 style="margin:0;">⌨️ 快捷键</h2>
            <button onclick="this.closest('#shortcutHelpPanel').remove()" style="background:none;border:none;font-size:24px;cursor:pointer;">✕</button>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;">
            <div>
                <h4 style="margin:0 0 8px 0;color:#9b784e;">📁 全局</h4>
                <div style="font-size:13px;line-height:2;">
                    <div><kbd style="background:#f0f0f0;padding:2px 8px;border-radius:4px;font-size:12px;">Ctrl+N</kbd> 新建书籍</div>
                    <div><kbd style="background:#f0f0f0;padding:2px 8px;border-radius:4px;font-size:12px;">Ctrl+O</kbd> 打开首页</div>
                    <div><kbd style="background:#f0f0f0;padding:2px 8px;border-radius:4px;font-size:12px;">Ctrl+W</kbd> 关闭标签页</div>
                    <div><kbd style="background:#f0f0f0;padding:2px 8px;border-radius:4px;font-size:12px;">Ctrl+Tab</kbd> 切换标签页</div>
                    <div><kbd style="background:#f0f0f0;padding:2px 8px;border-radius:4px;font-size:12px;">Esc</kbd> 关闭面板/清空搜索</div>
                </div>
            </div>
            <div>
                <h4 style="margin:0 0 8px 0;color:#9b784e;">✏️ 编辑器</h4>
                <div style="font-size:13px;line-height:2;">
                    <div><kbd style="background:#f0f0f0;padding:2px 8px;border-radius:4px;font-size:12px;">Ctrl+S</kbd> 保存章节</div>
                    <div><kbd style="background:#f0f0f0;padding:2px 8px;border-radius:4px;font-size:12px;">Ctrl+F</kbd> 查找替换</div>
                    <div><kbd style="background:#f0f0f0;padding:2px 8px;border-radius:4px;font-size:12px;">Ctrl+Z</kbd> 撤销</div>
                    <div><kbd style="background:#f0f0f0;padding:2px 8px;border-radius:4px;font-size:12px;">Ctrl+Y</kbd> 恢复</div>
                    <div><kbd style="background:#f0f0f0;padding:2px 8px;border-radius:4px;font-size:12px;">Ctrl+Shift+F</kbd> 排版</div>
                    <div><kbd style="background:#f0f0f0;padding:2px 8px;border-radius:4px;font-size:12px;">Ctrl+Shift+C</kbd> 清理</div>
                </div>
            </div>
            <div>
                <h4 style="margin:0 0 8px 0;color:#9b784e;">🛠️ 工具</h4>
                <div style="font-size:13px;line-height:2;">
                    <div><kbd style="background:#f0f0f0;padding:2px 8px;border-radius:4px;font-size:12px;">Ctrl+Shift+O</kbd> 大纲</div>
                    <div><kbd style="background:#f0f0f0;padding:2px 8px;border-radius:4px;font-size:12px;">Ctrl+Shift+T</kbd> 时间线</div>
                    <div><kbd style="background:#f0f0f0;padding:2px 8px;border-radius:4px;font-size:12px;">Ctrl+Shift+R</kbd> 角色</div>
                    <div><kbd style="background:#f0f0f0;padding:2px 8px;border-radius:4px;font-size:12px;">Ctrl+Shift+E</kbd> 设定</div>
                    <div><kbd style="background:#f0f0f0;padding:2px 8px;border-radius:4px;font-size:12px;">Ctrl+Shift+G</kbd> 关系图</div>
                    <div><kbd style="background:#f0f0f0;padding:2px 8px;border-radius:4px;font-size:12px;">Ctrl+Shift+W</kbd> 无边记</div>
                    <div><kbd style="background:#f0f0f0;padding:2px 8px;border-radius:4px;font-size:12px;">Ctrl+Shift+N</kbd> 起名</div>
                    <div><kbd style="background:#f0f0f0;padding:2px 8px;border-radius:4px;font-size:12px;">Ctrl+Shift+M</kbd> 笔记</div>
                    <div><kbd style="background:#f0f0f0;padding:2px 8px;border-radius:4px;font-size:12px;">Ctrl+Shift+D</kbd> 词典</div>
                </div>
            </div>
            <div>
                <h4 style="margin:0 0 8px 0;color:#9b784e;">👁️ 视图</h4>
                <div style="font-size:13px;line-height:2;">
                    <div><kbd style="background:#f0f0f0;padding:2px 8px;border-radius:4px;font-size:12px;">F11</kbd> 全屏</div>
                    <div><kbd style="background:#f0f0f0;padding:2px 8px;border-radius:4px;font-size:12px;">Ctrl+Shift+L</kbd> 双栏模式</div>
                </div>
                <h4 style="margin:16px 0 8px 0;color:#9b784e;">📖 章节</h4>
                <div style="font-size:13px;line-height:2;">
                    <div><kbd style="background:#f0f0f0;padding:2px 8px;border-radius:4px;font-size:12px;">Ctrl+F</kbd> 搜索章节</div>
                </div>
            </div>
        </div>
        <div style="margin-top:16px;padding-top:16px;border-top:1px solid #eee;text-align:center;font-size:12px;color:#888;">
            💡 按 <kbd style="background:#f0f0f0;padding:2px 8px;border-radius:4px;font-size:12px;">Esc</kbd> 关闭此面板
        </div>
    `;
    
    panel.innerHTML = html;
    document.body.appendChild(panel);
    
    // 点击外部关闭
    panel.addEventListener('click', function(e) {
        if (e.target === panel) {
            panel.remove();
        }
    });
    
    // Esc 关闭
    document.addEventListener('keydown', function closeHelp(e) {
        if (e.key === 'Escape') {
            var helpPanel = document.getElementById('shortcutHelpPanel');
            if (helpPanel) {
                helpPanel.remove();
                document.removeEventListener('keydown', closeHelp);
            }
        }
    });
}

// 添加快捷键帮助的触发（Ctrl+/ 或 Cmd+/）
document.addEventListener('keydown', function(e) {
    if ((e.ctrlKey || e.metaKey) && e.key === '/') {
        e.preventDefault();
        showShortcutHelp();
    }
});

console.log('⌨️ 快捷键系统已加载');
// ========== 首页书籍封面大小（缩放滑条） ==========
function applyBookSize(size) {
    var container = document.getElementById('booksContainer');
    if (container) container.style.setProperty('--book-card-min', parseInt(size, 10) + 'px');
}

function initBookSizeSlider() {
    var slider = document.getElementById('bookSizeSlider');
    if (!slider) return;
    var saved = parseInt(localStorage.getItem('book_card_size'), 10);
    if (saved >= 110 && saved <= 260) slider.value = saved;
    applyBookSize(slider.value);
    slider.oninput = function() {
        applyBookSize(this.value);
        localStorage.setItem('book_card_size', this.value);
    };
}
