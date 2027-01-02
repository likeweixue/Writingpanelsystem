// ========== 书籍管理 ==========

function getBookById(bookId) {
    for (var i = 0; i < books.length; i++) {
        if (books[i].id == bookId) return books[i];
    }
    return null;
}

function getCurrentBook() {
    return getBookById(currentBookId);
}

function getCurrentVolume() {
    var book = getCurrentBook();
    if (!book || !book.volumes) return null;
    for (var i = 0; i < book.volumes.length; i++) {
        if (book.volumes[i].id === currentVolumeId) return book.volumes[i];
    }
    return null;
}

function getCurrentChapter() {
    var vol = getCurrentVolume();
    if (!vol || !vol.chapters) return null;
    for (var i = 0; i < vol.chapters.length; i++) {
        if (vol.chapters[i].id === currentChapterId) return vol.chapters[i];
    }
    return null;
}

function numberToChinese(num) {
    var chineseNum = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
    if (num <= 10) return chineseNum[num];
    if (num < 20) return '十' + (num === 10 ? '' : chineseNum[num - 10]);
    if (num < 100) {
        var tens = Math.floor(num / 10);
        var ones = num % 10;
        return chineseNum[tens] + '十' + (ones === 0 ? '' : chineseNum[ones]);
    }
    return num.toString();
}

// 中文数字（一~九百九十九）转阿拉伯数字
function chineseNumToArabic(str) {
    var digits = { '零': 0, '一': 1, '二': 2, '两': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9 };
    var total = 0, number = 0;
    for (var i = 0; i < str.length; i++) {
        var ch = str.charAt(i);
        if (digits[ch] !== undefined) {
            number = digits[ch];
        } else if (ch === '十') {
            total += (number === 0 ? 1 : number) * 10;
            number = 0;
        } else if (ch === '百') {
            total += (number === 0 ? 1 : number) * 100;
            number = 0;
        } else {
            return '';
        }
    }
    total += number;
    return total > 0 ? String(total) : '';
}

// 章节标题统一用阿拉伯数字：第一章 -> 第1章
function formatChapterTitle(title) {
    if (!title) return title || '';
    return String(title).replace(/第([零一二两三四五六七八九十百]+)章/g, function(match, num) {
        var arabic = chineseNumToArabic(num);
        return arabic ? '第' + arabic + '章' : match;
    });
}

function formatBookDate(iso, withTime) {
    if (!iso) return withTime ? '' : '—';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return withTime ? '' : '—';
    var pad = function(n) { return n < 10 ? '0' + n : '' + n; };
    var date = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    return withTime ? date + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) : date;
}

// 列表视图所需的衍生信息：创建/修改时间、字数、章节、状态（完结/更新/断更）
function getBookDisplayMeta(book, updatedAt) {
    var last = updatedAt || '';
    if (!last && book.updatedAt) last = book.updatedAt;
    if (!last) last = book.createdAt || '';
    var status = book.status;
    var statusCls = 'status-ongoing';
    if (status === '完结' || status === 'completed') {
        status = '完结'; statusCls = 'status-completed';
    } else if (status === '断更' || status === 'paused') {
        status = '断更'; statusCls = 'status-paused';
    } else if (status === '更新' || status === 'ongoing') {
        status = '更新'; statusCls = 'status-ongoing';
    } else {
        var days = last ? (Date.now() - new Date(last).getTime()) / 86400000 : 0;
        status = days > 7 ? '断更' : '更新';
        statusCls = days > 7 ? 'status-paused' : 'status-ongoing';
    }
    return {
        createdText: formatBookDate(book.createdAt, false),
        createdFull: formatBookDate(book.createdAt, true),
        updatedText: formatBookDate(last, false),
        updatedFull: formatBookDate(last, true),
        statusText: status,
        statusCls: statusCls
    };
}

function setBookViewMode(mode) {
    bookViewMode = mode === 'list' ? 'list' : 'grid';
    saveBookViewMode();
    updateViewModeBtn();
    renderBooks();
}

function updateViewModeBtn() {
    var btn = document.getElementById('viewModeBtn');
    if (!btn) return;
    var nextIcon = bookViewMode === 'list' ? 'grid-2x2' : 'list';
    btn.innerHTML = (typeof WPS !== 'undefined' && WPS.icon)
        ? WPS.icon(nextIcon)
        : (bookViewMode === 'list' ? '▦' : '☰');
    btn.title = bookViewMode === 'list' ? '当前：列表视图，点击切换为大图视图' : '当前：大图视图，点击切换为列表视图';
    btn.setAttribute('aria-label', btn.title);
}

function showBookStatusMenu(bookId, btn) {
    var book = getBookById(bookId);
    if (!book) return;
    var menu = document.createElement('div');
    menu.className = 'book-popup-menu';
    menu.style.cssText = 'position:fixed;background:#fff;border-radius:4px;padding:4px 0;box-shadow:0 2px 8px rgba(0,0,0,0.15);z-index:1000;min-width:0;width:max-content;';
    var opts = [
        { value: '更新', label: '✏️ 更新' },
        { value: '完结', label: '✅ 完结' },
        { value: '断更', label: '⏸ 断更' },
        { value: '', label: '↺ 自动判断' }
    ];
    menu.innerHTML = opts.map(function(o) {
        return '<button type="button" data-status="' + o.value + '" style="display:block;width:100%;padding:6px 12px;border:none;background:none;cursor:pointer;text-align:left;white-space:nowrap;">' + o.label + '</button>';
    }).join('');
    document.body.appendChild(menu);
    positionPopupMenu(menu, btn);
    menu.onclick = function(e) {
        var target = e.target.closest ? e.target.closest('button[data-status]') : null;
        if (!target) return;
        book.status = target.getAttribute('data-status') || '';
        saveAllData();
        renderBooks();
        menu.remove();
    };
    setTimeout(function() {
        document.addEventListener('click', function closeMenu(e) {
            if (!menu.contains(e.target)) { menu.remove(); document.removeEventListener('click', closeMenu); }
        });
    }, 100);
}

function renderBooks() {
    var container = document.getElementById('booksContainer');
    if (!container) return;
    updateViewModeBtn();

    // 确保加载最新的 groups
    loadGroups();
    
    if (!books || books.length === 0) {
        container.style.overflowX = '';
        container.innerHTML = '<div style="padding:40px;text-align:center;color:#888;">暂无书籍，点击"新建书籍"开始创作</div>';
        return;
    }
    container.innerHTML = '';
    container.style.overflowX = bookViewMode === 'list' ? 'auto' : '';
    if (bookViewMode === 'list') {
        container.innerHTML = '<div class="book-list-header"><span>书名</span><span>创建时间</span><span>修改时间</span><span>字数</span><span>章节</span><span>状态</span><span></span></div>';
    }
    
    // 确保至少有一个默认分组
    if (!groups || groups.length === 0) {
        groups = [{ id: 'default', name: '默认分组' }];
        saveGroups();
    }
    
    for (var g = 0; g < groups.length; g++) {
        var group = groups[g];
        var groupBooks = books.filter(function(b) { 
            return b.groupId === group.id || (!b.groupId && group.id === 'default'); 
        });
        
        // 即使没有书籍也显示分组（可选）
        var groupDiv = document.createElement('div');
        groupDiv.className = 'group-section';
        groupDiv.setAttribute('data-group-id', group.id);
        var groupIcon = (typeof WPS !== 'undefined' && WPS.icon) ? WPS.icon('folder') : '';
        groupDiv.innerHTML = '<div class="group-header"><h3><span class="group-icon">' + groupIcon + '</span>' + escapeHtml(group.name) + ' <span style="font-size:12px;opacity:0.6;">(' + groupBooks.length + '本)</span></h3><button class="group-menu-btn" data-id="' + group.id + '" style="background:none;border:none;font-size:18px;cursor:pointer;">⋯</button></div><div class="books-grid' + (bookViewMode === 'list' ? ' is-list' : '') + '" data-group="' + group.id + '"></div>';
        var grid = groupDiv.querySelector('.books-grid');
        
        for (var i = 0; i < groupBooks.length; i++) {
            var book = groupBooks[i];
            var totalWords = 0, totalChapters = 0, lastUpdatedAt = '';
            if (book.volumes) {
                for (var v = 0; v < book.volumes.length; v++) {
                    var vol = book.volumes[v];
                    if (vol && vol.chapters) {
                        totalChapters += vol.chapters.length;
                        for (var c = 0; c < vol.chapters.length; c++) {
                            var chapter = vol.chapters[c];
                            if (chapter && chapter.content) {
                                totalWords += chapter.content.replace(/<[^>]*>/g, '').length;
                            }
                            var chapterTime = chapter && (chapter.updatedTime || chapter.createdTime);
                            if (chapterTime && chapterTime > lastUpdatedAt) lastUpdatedAt = chapterTime;
                        }
                    }
                }
            }

            if (bookViewMode === 'list') {
                var meta = getBookDisplayMeta(book, lastUpdatedAt);
                var row = document.createElement('div');
                row.className = 'book-row';
                row.setAttribute('data-id', book.id);
                row.setAttribute('draggable', 'true');
                var thumbHtml = book.cover
                    ? '<span class="book-row-thumb has-cover" style="background-image:url(' + escapeHtml(book.cover) + ')"></span>'
                    : '<span class="book-row-thumb">' + ((typeof WPS !== 'undefined' && WPS.icon) ? WPS.icon('book-open') : '📖') + '</span>';
                row.innerHTML = '<div class="book-row-name">' + thumbHtml +
                    '<span class="book-row-title" title="' + escapeHtml(book.title) + '">' + escapeHtml(book.title) + '</span></div>' +
                    '<div class="book-row-cell book-row-muted" title="' + escapeHtml(meta.createdFull) + '">' + meta.createdText + '</div>' +
                    '<div class="book-row-cell book-row-muted" title="' + escapeHtml(meta.updatedFull) + '">' + meta.updatedText + '</div>' +
                    '<div class="book-row-cell">' + totalWords.toLocaleString() + ' 字</div>' +
                    '<div class="book-row-cell">' + totalChapters + ' 章</div>' +
                    '<div class="book-row-cell"><span class="book-status-badge ' + meta.statusCls + '" data-id="' + book.id + '" title="点击设置状态">' + meta.statusText + '</span></div>' +
                    '<div class="book-menu" data-id="' + book.id + '" title="更多" style="position:static;background:rgba(0,0,0,0.5);border-radius:50%;width:24px;height:24px;display:flex;align-items:center;justify-content:center;cursor:pointer;color:white;">⋯</div>';
                row.onclick = (function(id) {
                    return function(e) {
                        if (e.target.closest && (e.target.closest('.book-menu') || e.target.closest('.book-status-badge'))) return;
                        openBookTab(id);
                    };
                })(book.id);
                row.ondragstart = function(e) {
                    e.dataTransfer.setData('text/plain', this.getAttribute('data-id'));
                    e.dataTransfer.effectAllowed = 'move';
                    this.style.opacity = '0.5';
                };
                row.ondragend = function(e) { this.style.opacity = '1'; };
                grid.appendChild(row);
                continue;
            }
            
            var card = document.createElement('div');
            card.className = 'book-card';
            card.setAttribute('data-id', book.id);
            card.setAttribute('draggable', 'true');
            
            // 如果有封面图片就显示封面，否则显示默认图标
            var coverHtml = '';
            var spineClass = 'book-spine';
            var spineStyle = '';
            if (book.cover) {
                var safeCover = escapeHtml(book.cover);
                coverHtml = '<img src="' + safeCover + '" style="width:100%; height:100%; object-fit:cover; position:absolute; top:0; left:0; z-index:2; border-radius:0;">';
                // 封面延展到书脊侧面，再叠一层浅灰遮罩形成厚度感
                spineClass += ' has-cover';
                spineStyle = ' style="background-image:url(' + safeCover + ');"';
            }
            
            card.innerHTML = '<div class="book-menu" data-id="' + book.id + '" style="position:absolute; top:8px; right:8px; background:rgba(0,0,0,0.5); border-radius:50%; width:28px; height:28px; display:flex; align-items:center; justify-content:center; cursor:pointer; color:white; z-index:10;">⋯</div>' +
                '<span class="' + spineClass + '" aria-hidden="true"' + spineStyle + '><span class="book-spine-text">' + escapeHtml(book.title) + '</span></span>' +
                '<div class="book-cover" style="background: #e0e0e0; height:100%; display:flex; flex-direction:column; justify-content:center; align-items:center; text-align:center; padding:20px; position:relative;">' +
                coverHtml +
                '<div class="book-cover-watermark">' + ((typeof WPS !== 'undefined' && WPS.icon) ? WPS.icon('book-open') : '') + '</div>' +
                '<h4 style="position:relative; z-index:1;">' + escapeHtml(book.title) + '</h4>' +
                '<p style="position:relative; z-index:1;">' + (book.volumes ? book.volumes.length : 0) + '卷 · ' + totalChapters + '章 · ' + totalWords + '字</p>' +
                '</div>';
            
            card.onclick = (function(id) {
                return function(e) {
                    if (e.target.classList && e.target.classList.contains('book-menu')) return;
                    openBookTab(id);
                };
            })(book.id);
            
            card.ondragstart = function(e) {
                e.dataTransfer.setData('text/plain', this.getAttribute('data-id'));
                e.dataTransfer.effectAllowed = 'move';
                this.style.opacity = '0.5';
            };
            card.ondragend = function(e) { this.style.opacity = '1'; };
            grid.appendChild(card);
        }
        container.appendChild(groupDiv);
    }
    bindBookMenus();
    bindGroupMenus();
    enableGroupDrop();
    var statusBadges = container.querySelectorAll('.book-status-badge');
    for (var s = 0; s < statusBadges.length; s++) {
        statusBadges[s].onclick = (function(el) {
            return function(e) {
                e.stopPropagation();
                showBookStatusMenu(parseInt(el.getAttribute('data-id')), el);
            };
        })(statusBadges[s]);
    }
}

function enableGroupDrop() {
    var groupsDiv = document.querySelectorAll('.group-section');
    for (var i = 0; i < groupsDiv.length; i++) {
        var groupDiv = groupsDiv[i];
        groupDiv.ondragover = function(e) {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            this.style.backgroundColor = 'rgba(0,122,255,0.05)';
        };
        groupDiv.ondragleave = function(e) {
            this.style.backgroundColor = '';
        };
        groupDiv.ondrop = function(e) {
            e.preventDefault();
            this.style.backgroundColor = '';
            var bookId = parseInt(e.dataTransfer.getData('text/plain'));
            var targetGroupId = this.getAttribute('data-group-id');
            var book = books.find(function(b) { return b.id === bookId; });
            if (book) {
                book.groupId = targetGroupId;
                saveAllData();
                renderBooks();
            }
        };
    }
}

function bindBookMenus() {
    var menus = document.querySelectorAll('.book-menu');
    for (var i = 0; i < menus.length; i++) {
        menus[i].onclick = function(e) {
            e.stopPropagation();
            var bookId = parseInt(this.getAttribute('data-id'));
            showBookMenu(bookId, this);
        };
    }
}

function bindGroupMenus() {
    var menus = document.querySelectorAll('.group-menu-btn');
    for (var i = 0; i < menus.length; i++) {
        menus[i].onclick = function(e) {
            e.stopPropagation();
            var groupId = this.getAttribute('data-id');
            showGroupMenu(groupId, this);
        };
    }
}

// 弹出菜单定位：
// align='right'（默认）菜单右边缘与按钮右边缘对齐，适合靠右的分组 ⋯；
// align='beside' 菜单放在按钮右侧、顶部与按钮齐平，右侧空间不足时翻到按钮左侧；
// 两种模式都钳制在视口内
function positionPopupMenu(menu, btn, align) {
    var target = btn || (typeof event !== 'undefined' && event && event.target);
    var rect = (target && target.getBoundingClientRect)
        ? target.getBoundingClientRect()
        : { left: window.innerWidth - 140, right: window.innerWidth, top: 80, bottom: 80 };
    var mw = menu.offsetWidth;
    var mh = menu.offsetHeight;
    var margin = 8;
    var gap = 4;
    var left, top;
    if (align === 'beside') {
        left = rect.right + gap;
        if (left + mw > window.innerWidth - margin) {
            left = rect.left - mw - gap;
        }
        top = rect.top;
    } else {
        left = Math.min(rect.left, rect.right - mw);
        top = rect.bottom + 4;
        if (top + mh > window.innerHeight - margin) {
            top = rect.top - mh - 4;
        }
    }
    left = Math.max(margin, Math.min(left, window.innerWidth - mw - margin));
    top = Math.max(margin, Math.min(top, window.innerHeight - mh - margin));
    menu.style.left = left + 'px';
    menu.style.top = top + 'px';
}

function showBookMenu(bookId, btn) {
    var book = getBookById(bookId);
    if (!book) return;
    var menu = document.createElement('div');
    menu.className = 'book-popup-menu';
    menu.style.cssText = 'position:fixed;background:#fff;border-radius:4px;padding:4px 0;box-shadow:0 2px 8px rgba(0,0,0,0.15);z-index:1000;min-width:0;width:max-content;';
    menu.innerHTML = '<button class="edit-book" style="display:block;width:100%;padding:6px 12px;border:none;background:none;cursor:pointer;text-align:left;white-space:nowrap;">✏️ 编辑</button><button class="rename-book" style="display:block;width:100%;padding:6px 12px;border:none;background:none;cursor:pointer;text-align:left;white-space:nowrap;">📝 重命名</button><button class="delete-book" style="display:block;width:100%;padding:6px 12px;border:none;background:none;cursor:pointer;text-align:left;white-space:nowrap;">🗑 删除</button>';
    document.body.appendChild(menu);
    positionPopupMenu(menu, btn, 'beside');
    
    // 编辑按钮
    menu.querySelector('.edit-book').onclick = function() {
        openBookEditPanel(bookId);
        menu.remove();
    };
    
    // 重命名按钮
    menu.querySelector('.rename-book').onclick = function() {
        var newName = prompt('请输入新名称', book.title);
        if (newName && newName.trim()) {
            book.title = newName.trim();
            saveAllData();
            renderBooks();
            var tabId = 'book_' + bookId;
            for (var i = 0; i < openTabs.length; i++) {
                if (openTabs[i].id === tabId) {
                    openTabs[i].title = newName;
                    renderTabs();
                    break;
                }
            }
        }
        menu.remove();
    };
    
    // 删除按钮
    menu.querySelector('.delete-book').onclick = function() {
        if (confirm('确定要删除这本书吗？')) {
            moveToTrash(book);
            books = books.filter(function(b) { return b.id !== bookId; });
            saveAllData();
            renderBooks();
            var tabId = 'book_' + bookId;
            for (var i = 0; i < openTabs.length; i++) {
                if (openTabs[i].id === tabId) {
                    closeTab(tabId);
                    break;
                }
            }
        }
        menu.remove();
    };
    
    setTimeout(function() {
        document.addEventListener('click', function closeMenu(e) {
            if (!menu.contains(e.target)) { menu.remove(); document.removeEventListener('click', closeMenu); }
        });
    }, 100);
}

function showGroupMenu(groupId, btn) {
    var group = groups.find(function(g) { return g.id == groupId; });
    if (!group || group.name === '默认分组') { alert('默认分组不能操作'); return; }
    var menu = document.createElement('div');
    menu.style.cssText = 'position:fixed;background:#fff;border-radius:8px;padding:4px 0;box-shadow:0 2px 8px rgba(0,0,0,0.15);z-index:1000;min-width:120px;';
    menu.innerHTML = '<button class="rename-group" style="display:block;width:100%;padding:8px 16px;border:none;background:none;cursor:pointer;">重命名</button><button class="delete-group" style="display:block;width:100%;padding:8px 16px;border:none;background:none;cursor:pointer;">删除分组</button>';
    document.body.appendChild(menu);
    positionPopupMenu(menu, btn);
    menu.querySelector('.rename-group').onclick = function() {
        var newName = prompt('请输入新名称', group.name);
        if (newName && newName.trim()) {
            group.name = newName.trim();
            saveGroups();
            renderBooks();
        }
        menu.remove();
    };
    menu.querySelector('.delete-group').onclick = function() {
        if (confirm('确定删除分组吗？书籍将移到默认分组')) {
            var defaultGroup = groups.find(function(g) { return g.name === '默认分组'; });
            for (var i = 0; i < books.length; i++) {
                if (books[i].groupId == groupId) books[i].groupId = defaultGroup.id;
            }
            groups = groups.filter(function(g) { return g.id != groupId; });
            saveGroups();
            saveAllData();
            renderBooks();
        }
        menu.remove();
    };
    setTimeout(function() {
        document.addEventListener('click', function closeMenu(e) {
            if (!menu.contains(e.target)) { menu.remove(); document.removeEventListener('click', closeMenu); }
        });
    }, 100);
}

function openBookTab(bookId) {
    var book = getBookById(bookId);
    if (!book) return;
    var tabId = 'book_' + bookId;
    for (var i = 0; i < openTabs.length; i++) {
        if (openTabs[i].id === tabId) { switchToTab(tabId); return; }
    }
    openTabs.push({ id: tabId, title: book.title, type: 'book', bookId: bookId, icon: 'book-open' });
    renderTabs();
    switchToTab(tabId);
}

/**
 * 书籍编辑器只保留一份页面 DOM。
 * 以前打开两本书会生成两个都包含 #editor / #chapterTitle 的页面，
 * document.getElementById 永远拿到第一份，保存时就会把 B 的内容写进 A。
 * 现在切换书籍时先保存当前书，再复用同一个 .page 重建编辑器。
 */
function ensureBookPage(tab) {
    if (!tab || !tab.bookId) return null;
    var pagesContainer = document.getElementById('pagesContainer');
    if (!pagesContainer) return null;

    var existing = document.querySelector('.page[data-page^="book_"]');
    var samePage = existing && existing.getAttribute('data-page') === tab.id && String(currentBookId) === String(tab.bookId);
    if (samePage) return existing;

    if (existing && currentBookId) {
        try { saveCurrentChapter(); } catch (e) { console.warn('切换书籍前保存失败:', e); }
    }

    var pageDiv = existing || document.createElement('div');
    pageDiv.className = 'page';
    pageDiv.setAttribute('data-page', tab.id);
    pageDiv.innerHTML = renderBookEditor(tab.bookId);
    if (!existing) pagesContainer.appendChild(pageDiv);

    initBookEditor(tab.id, tab.bookId);
    return pageDiv;
}

// ========== 双开小窗（浮动面板，样式与大纲一致） ==========
// 小窗当前浏览到的分卷/章节
var dualPanelTarget = null;

function openDualSidebar(volId, chId, force) {
    dualPanelTarget = { volId: volId, chId: chId };
    if (typeof openToolSidebar !== 'function') return;
    // force = true：从标签页 / 浮窗「切换」过来时使用
    // 侧栏里可能已经留着一个双开面板（例如从侧栏点「独立面板」展开的浮窗），
    // 此时再调 openToolSidebar('dual') 会被当成「再点一次＝收起」，表现成只关不开，
    // 所以先移除旧面板，保证这次是真的打开侧栏小窗
    if (force) {
        var oldPanel = document.getElementById('floatingToolPanel');
        if (oldPanel && oldPanel.getAttribute('data-tool') === 'dual') oldPanel.remove();
    }
    openToolSidebar('dual');
}

// 供 openToolSidebar('dual') 调用
function renderDualCompactPanel(panel) {
    if (!panel) return;
    var book = getCurrentBook();
    if (!book || !book.volumes || !book.volumes.length) {
        panel.innerHTML = '<div style="padding:20px;text-align:center;color:#888;">请先打开一本书籍</div>';
        return;
    }
    var target = dualPanelTarget || { volId: currentVolumeId, chId: currentChapterId };
    panel.innerHTML =
        '<div style="display:flex;flex-direction:column;height:100%;width:100%;">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 14px;border-bottom:1px solid var(--border-color, rgba(0,0,0,0.08));flex-shrink:0;">' +
        '<span style="font-weight:600;font-size:14px;">双开</span>' +
        '<div style="display:flex;gap:4px;">' +
        '<button id="dualCompactTabBtn" title="在标签页中打开" style="background:none;border:none;cursor:pointer;font-size:13px;padding:2px 8px;border-radius:4px;display:inline-flex;align-items:center;">▤</button>' +
        '<button id="dualCompactExpandBtn" title="独立面板（新窗口打开）" style="background:none;border:none;cursor:pointer;font-size:14px;padding:2px 8px;border-radius:4px;">⤢</button>' +
        '<button id="dualCompactCloseBtn" title="关闭面板" style="background:none;border:none;cursor:pointer;font-size:14px;padding:2px 8px;border-radius:4px;">✕</button>' +
        '</div>' +
        '</div>' +
        '<div style="display:flex;flex:1;overflow:hidden;">' +
        '<div id="dualCompactTree" style="width:38%;min-width:100px;max-width:170px;border-right:1px solid var(--border-color, rgba(0,0,0,0.08));overflow-y:auto;padding:4px 2px;"></div>' +
        '<div style="flex:1;display:flex;flex-direction:column;overflow:hidden;min-width:0;">' +
        '<div style="padding:6px 12px;border-bottom:1px solid var(--border-color, rgba(0,0,0,0.08));display:flex;justify-content:space-between;gap:6px;align-items:center;flex-shrink:0;">' +
        '<span id="dualCompactTitle" style="font-size:13px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"></span>' +
        '<span id="dualCompactWords" style="font-size:10px;color:#888;flex-shrink:0;"></span>' +
        '</div>' +
        '<div id="dualCompactBody" style="flex:1;overflow-y:auto;padding:10px 12px;font-size:13px;line-height:1.8;color:var(--text-color, #333);"></div>' +
        '</div>' +
        '</div>' +
        '</div>';

    // 标签页：切换成整页双开标签页，并保持当前浏览的章节
    var tabBtn = panel.querySelector('#dualCompactTabBtn');
    if (tabBtn) {
        // 与其他工具面板的「标签页」按钮保持一致：使用同一枚内联 SVG 图标
        if (typeof WPS !== 'undefined' && WPS.icon) tabBtn.innerHTML = WPS.icon('layout-panel-left');
        tabBtn.onclick = function() {
            var activeCh = panel.querySelector('.dual-compact-ch.active');
            openDualReaderTab(book.id,
                activeCh ? activeCh.getAttribute('data-vol-id') : target.volId,
                activeCh ? activeCh.getAttribute('data-chapter-id') : target.chId);
        };
    }
    // 独立面板：在新窗口打开双开阅读器
    var expandBtn = panel.querySelector('#dualCompactExpandBtn');
    if (expandBtn) expandBtn.addEventListener('click', function() {
        var activeCh = panel.querySelector('.dual-compact-ch.active');
        console.log('[双开] 点击独立面板按钮');
        openDualInNewWindow(
            activeCh ? activeCh.getAttribute('data-vol-id') : target.volId,
            activeCh ? activeCh.getAttribute('data-chapter-id') : target.chId);
    });
    var closeBtn = panel.querySelector('#dualCompactCloseBtn');
    if (closeBtn) closeBtn.onclick = function() {
        if (typeof closeFloatingPanel === 'function') closeFloatingPanel();
    };

    renderDualCompactContent(panel, book, target.volId, target.chId);
}

// 小窗内容：左侧目录 + 右侧只读正文
function renderDualCompactContent(panel, book, volId, chId) {
    if (!panel || !book || !book.volumes || !book.volumes.length) return;
    var vol = null;
    for (var i = 0; i < book.volumes.length; i++) {
        if (book.volumes[i].id == volId) { vol = book.volumes[i]; break; }
    }
    if (!vol) vol = book.volumes[0];

    var chapters = vol.chapters || [];
    var ch = null;
    for (var j = 0; j < chapters.length; j++) {
        if (chapters[j].id == chId) { ch = chapters[j]; break; }
    }
    if (!ch && chapters.length) ch = chapters[0];

    var tree = panel.querySelector('#dualCompactTree');
    if (tree) {
        var html = '';
        for (var v = 0; v < book.volumes.length; v++) {
            var volItem = book.volumes[v];
            var list = volItem.chapters || [];
            html += '<div class="dual-compact-vol">' +
                '<div class="dual-compact-vol-head">' + escapeHtml(volItem.name) + '</div>';
            for (var c = 0; c < list.length; c++) {
                var item = list[c];
                html += '<div class="dual-compact-ch' + (ch && item.id == ch.id ? ' active' : '') + '" data-vol-id="' + volItem.id + '" data-chapter-id="' + item.id + '">' +
                    '<span class="dual-compact-ch-name">' + escapeHtml(formatChapterTitle(item.title)) + '</span>' +
                    '</div>';
            }
            html += '</div>';
        }
        tree.innerHTML = html;
        var chEls = tree.querySelectorAll('.dual-compact-ch');
        for (var k = 0; k < chEls.length; k++) {
            chEls[k].onclick = function() {
                renderDualCompactContent(panel, book, this.getAttribute('data-vol-id'), this.getAttribute('data-chapter-id'));
            };
        }
    }

    var titleEl = panel.querySelector('#dualCompactTitle');
    var wordsEl = panel.querySelector('#dualCompactWords');
    var bodyEl = panel.querySelector('#dualCompactBody');
    if (titleEl) titleEl.textContent = ch ? formatChapterTitle(ch.title || '未命名章节') : '未选择章节';
    if (wordsEl) wordsEl.textContent = ch ? formatChapterWordCount(ch.content) : '';
    if (bodyEl) {
        bodyEl.innerHTML = (ch && ch.content) ? ch.content : '<p style="color:#999;">本章暂无内容</p>';
        bodyEl.scrollTop = 0;
    }
}

// ========== 双开阅读：左侧目录 + 右侧内容 ==========
function openDualReaderTab(bookId, volId, chId) {
    if (!bookId) bookId = currentBookId;
    var book = getBookById(bookId);
    if (!book) { alert('请先打开一本书籍'); return; }
    var tabId = 'dual_' + bookId;
    if (!getTabById(tabId)) {
        openTabs.push({ id: tabId, title: '双开 · ' + book.title, type: 'dual', bookId: bookId, icon: 'columns-2' });
        renderTabs();
    }
    var page = document.querySelector('.page[data-page="' + tabId + '"]');
    if (!page) {
        page = document.createElement('div');
        page.className = 'page dual-reader-page';
        page.setAttribute('data-page', tabId);
        // 工具栏右侧按钮图标（与浮窗头部同一套 sprite 图标）
        var btnIcon = function(name, fallback) {
            return (typeof WPS !== 'undefined' && WPS.icon) ? WPS.icon(name) : fallback;
        };
        page.innerHTML =
            '<div class="dual-reader">' +
            '<div class="dual-reader-catalog">' +
            '<div class="dual-reader-catalog-head">目录</div>' +
            '<div class="dual-reader-tree"></div>' +
            '</div>' +
            '<div class="dual-reader-main">' +
            '<div class="dual-reader-toolbar">' +
            '<span class="dual-reader-title" style="flex:1;min-width:0;"></span>' +
            '<span class="dual-reader-words"></span>' +
            '<span class="dual-reader-actions" style="display:flex;gap:2px;align-items:center;flex-shrink:0;">' +
            '<button type="button" class="wps-panel-btn dual-reader-to-sidebar" title="折叠为侧栏小窗">' + btnIcon('panel-right', '▥') + '</button>' +
            '<button type="button" class="wps-panel-btn dual-reader-close" title="关闭">' + btnIcon('x', '✕') + '</button>' +
            '</span>' +
            '</div>' +
            '<div class="dual-reader-body"></div>' +
            '</div>' +
            '</div>';
        document.getElementById('pagesContainer').appendChild(page);
    }
    switchToTab(tabId);
    renderDualReader(page, bookId, volId, chId);
}

// 渲染双开页面（目录树 + 只读正文）
function renderDualReader(page, bookId, volId, chId) {
    var book = getBookById(bookId);
    if (!page || !book || !book.volumes || !book.volumes.length) return;

    var vol = null;
    for (var i = 0; i < book.volumes.length; i++) {
        if (book.volumes[i].id == volId) { vol = book.volumes[i]; break; }
    }
    if (!vol) vol = book.volumes[0];

    var ch = null;
    var chapters = vol.chapters || [];
    for (var j = 0; j < chapters.length; j++) {
        if (chapters[j].id == chId) { ch = chapters[j]; break; }
    }
    if (!ch && chapters.length) ch = chapters[0];

    // 目录树
    var tree = page.querySelector('.dual-reader-tree');
    var html = '';
    for (var v = 0; v < book.volumes.length; v++) {
        var volItem = book.volumes[v];
        var volChapters = volItem.chapters || [];
        html += '<div class="dual-reader-vol" data-vol-id="' + volItem.id + '">' +
            '<div class="dual-reader-vol-head"><span class="dual-reader-vol-name">' + escapeHtml(volItem.name) + '</span></div>' +
            '<div class="dual-reader-vol-chapters">';
        for (var c = 0; c < volChapters.length; c++) {
            var item = volChapters[c];
            html += '<div class="dual-reader-ch' + (ch && item.id == ch.id ? ' active' : '') + '" data-vol-id="' + volItem.id + '" data-chapter-id="' + item.id + '">' +
                '<span class="dual-reader-ch-title">' + escapeHtml(formatChapterTitle(item.title)) + '</span>' +
                '<span class="dual-reader-ch-words">' + formatChapterWordCount(item.content) + '</span>' +
                '</div>';
        }
        html += '</div></div>';
    }
    tree.innerHTML = html;

    // 章节点击切换
    var chapterEls = tree.querySelectorAll('.dual-reader-ch');
    for (var k = 0; k < chapterEls.length; k++) {
        chapterEls[k].onclick = function() {
            renderDualReader(page, bookId, this.getAttribute('data-vol-id'), this.getAttribute('data-chapter-id'));
        };
    }
    // 分卷标题折叠/展开
    var volHeads = tree.querySelectorAll('.dual-reader-vol-head');
    for (var h = 0; h < volHeads.length; h++) {
        volHeads[h].onclick = function() {
            var list = this.parentElement.querySelector('.dual-reader-vol-chapters');
            if (list) list.style.display = list.style.display === 'none' ? 'block' : 'none';
        };
    }

    // 右侧正文（只读）
    var titleEl = page.querySelector('.dual-reader-title');
    var wordsEl = page.querySelector('.dual-reader-words');
    var bodyEl = page.querySelector('.dual-reader-body');
    if (titleEl) titleEl.textContent = ch ? formatChapterTitle(ch.title || '未命名章节') : '未选择章节';
    if (wordsEl) wordsEl.textContent = ch ? formatChapterWordCount(ch.content) : '';
    if (bodyEl) {
        bodyEl.innerHTML = (ch && ch.content)
            ? ch.content
            : '<p style="color:#999;">本章暂无内容</p>';
        bodyEl.scrollTop = 0;
    }

    // 记录当前浏览位置，切回标签页时保持
    page.setAttribute('data-vol-id', vol.id);
    page.setAttribute('data-chapter-id', ch ? ch.id : '');

    // 工具栏右侧按钮：折叠为侧栏小窗 / 关闭（只有整页标签页里才有这组按钮）
    var toSideBtn = page.querySelector('.dual-reader-to-sidebar');
    if (toSideBtn) toSideBtn.onclick = function() {
        var tabId = page.getAttribute('data-page');
        if (typeof closeTab === 'function') closeTab(tabId);
        // 等标签页切走后再打开侧栏小窗，并把当前浏览的卷 / 章带过去
        setTimeout(function() { openDualSidebar(vol.id, ch ? ch.id : '', true); }, 60);
    };
    var dualCloseBtn = page.querySelector('.dual-reader-close');
    if (dualCloseBtn) dualCloseBtn.onclick = function() {
        if (typeof closeTab === 'function') closeTab(page.getAttribute('data-page'));
    };
}

// 独立面板：在新窗口打开双开阅读器
function openDualInNewWindow(volId, chId) {
    var book = getCurrentBook();
    if (!book || !book.volumes || !book.volumes.length) { alert('请先打开一本书籍'); return; }
    var target = dualPanelTarget || { volId: currentVolumeId, chId: currentChapterId };
    if (volId == null) volId = target.volId;
    if (chId == null) chId = target.chId;
    console.log('[双开] 打开独立面板', volId, chId);
    var data = { title: book.title || '', volumes: [], volId: volId, chId: chId };
    for (var i = 0; i < book.volumes.length; i++) {
        var v = book.volumes[i];
        var chapters = [];
        var list = v.chapters || [];
        for (var j = 0; j < list.length; j++) {
            chapters.push({
                id: list[j].id,
                title: formatChapterTitle(list[j].title),
                content: list[j].content || ''
            });
        }
        data.volumes.push({ id: v.id, name: v.name, chapters: chapters });
    }
    // 防止内容里的 </script> 提前闭合
    var json = JSON.stringify(data).replace(/<\//g, '<\\/');

    var html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<title>双开 - ${escapeHtml(book.title || '')}</title>
<style>
* { margin: 0; padding: 0; box-sizing: border-box; }
body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; height: 100vh; overflow: hidden; background: #fff; color: #333; }
.dual { display: flex; height: 100vh; }
.catalog { flex: 0 0 220px; width: 220px; border-right: 1px solid rgba(0,0,0,0.08); overflow-y: auto; padding: 8px 4px; background: rgba(0,0,0,0.02); }
.vol { padding: 4px 8px; font-size: 12px; font-weight: 600; color: #888; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ch { display: flex; gap: 6px; padding: 4px 8px 4px 16px; font-size: 12px; cursor: pointer; border-radius: 4px; }
.ch:hover { background: rgba(0,0,0,0.05); }
.ch.active { background: rgba(0,122,255,0.12); color: #007aff; font-weight: 500; }
.ch-name { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ch-words { flex: 0 0 auto; font-size: 10px; color: #999; }
.main { flex: 1; display: flex; flex-direction: column; min-width: 0; }
.bar { display: flex; justify-content: space-between; gap: 12px; padding: 10px 20px; border-bottom: 1px solid rgba(0,0,0,0.06); align-items: center; }
.title { font-size: 15px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.words { font-size: 11px; color: #999; flex-shrink: 0; }
.body { flex: 1; overflow-y: auto; padding: 20px 28px; line-height: 1.8; font-size: 14px; }
.body p { margin: 0 0 0.8em; }
</style>
</head>
<body>
<div class="dual">
<div class="catalog" id="catalog"></div>
<div class="main">
<div class="bar"><span class="title" id="title"></span><span class="words" id="words"></span></div>
<div class="body" id="body"></div>
</div>
</div>
<script>
var DATA = ${json};
function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function wc(html) {
    var t = String(html || '').replace(/<[^>]*>/g, '').replace(/\s/g, '');
    return t.length >= 10000 ? (t.length / 10000).toFixed(1) + '万字' : t.length + '字';
}
function render(volId, chId) {
    var vol = null, ch = null, i, j, vs = DATA.volumes;
    for (i = 0; i < vs.length; i++) { if (String(vs[i].id) === String(volId)) { vol = vs[i]; break; } }
    if (!vol) vol = vs[0];
    var cs = vol.chapters || [];
    for (j = 0; j < cs.length; j++) { if (String(cs[j].id) === String(chId)) { ch = cs[j]; break; } }
    if (!ch && cs.length) ch = cs[0];
    var html = '';
    for (i = 0; i < vs.length; i++) {
        var v = vs[i], list = v.chapters || [];
        html += '<div class="vol">' + esc(v.name) + '</div>';
        for (j = 0; j < list.length; j++) {
            var c = list[j];
            html += '<div class="ch' + (ch && String(c.id) === String(ch.id) ? ' active' : '') + '" data-vol="' + v.id + '" data-ch="' + c.id + '"><span class="ch-name">' + esc(c.title) + '</span><span class="ch-words">' + wc(c.content) + '</span></div>';
        }
    }
    var cat = document.getElementById('catalog');
    cat.innerHTML = html;
    var rows = cat.querySelectorAll('.ch');
    for (i = 0; i < rows.length; i++) {
        rows[i].onclick = function () { render(this.getAttribute('data-vol'), this.getAttribute('data-ch')); };
    }
    document.getElementById('title').textContent = ch ? ch.title : '未选择章节';
    document.getElementById('words').textContent = ch ? wc(ch.content) : '';
    document.getElementById('body').innerHTML = ch && ch.content ? ch.content : '<p style="color:#999;">本章暂无内容</p>';
    document.getElementById('body').scrollTop = 0;
}
render(DATA.volId, DATA.chId);
</script>
</body>
</html>`;

    // 开窗策略：Electron 先写文件再用 file:// 打开（真独立窗口）；
// 浏览器里弹窗常被拦截（表现为点了没反应），改为在当前窗口内弹出一个独立浮窗。
    var features = 'width=1100,height=800,resizable=yes,scrollbars=yes';

    // 独立窗口是无边框的，标题栏自己画：[在标签页中打开][折叠为侧栏][最小化][最大化][关闭]
    if (typeof buildPanelChrome === 'function') {
        html = buildPanelChrome(html, { name: 'dual', title: '双开' });
    }

    function fallbackOverlay() {
        console.warn('[双开] 独立窗口打开失败，改为窗口内独立浮窗');
        openDualFloatingWindow(book.id, volId, chId);
    }

    if (window.electron && typeof window.electron.writePanelFile === 'function') {
        window.electron.writePanelFile('dual_' + Date.now(), html).then(function(res) {
            if (!res || !res.success || !res.url) { fallbackOverlay(); return; }
            var win = window.open(res.url, '_blank', features);
            if (win) {
                try { win.focus(); } catch (e) {}
            } else {
                fallbackOverlay();
            }
        }).catch(function(err) {
            console.error('[双开] 写入独立面板文件失败：', err);
            fallbackOverlay();
        });
        return;
    }

    openDualFloatingWindow(book.id, volId, chId);
}

// 窗口内的「独立面板」浮窗：左侧目录 + 右侧内容，可自由关闭
function openDualFloatingWindow(bookId, volId, chId) {
    var book = getBookById(bookId);
    if (!book) return;
    var old = document.getElementById('dualFloatingWin');
    if (old) old.remove();

    var win = document.createElement('div');
    win.id = 'dualFloatingWin';
    win.className = 'dual-float-window';
    var dualIcon = function (name, fallback) {
        return (typeof WPS !== 'undefined' && WPS.icon) ? WPS.icon(name) : fallback;
    };
    win.innerHTML =
        '<div class="dual-float-header">' +
        '<span class="dual-float-title">双开 · ' + escapeHtml(book.title || '') + '</span>' +
        '<div style="display:flex;gap:2px;align-items:center;">' +
        '<button type="button" class="wps-panel-btn dual-float-to-tab" title="在标签页中打开">' + dualIcon('layout-panel-left', '▤') + '</button>' +
        '<button type="button" class="wps-panel-btn dual-float-to-sidebar" title="折叠为侧栏小窗">' + dualIcon('panel-right', '▥') + '</button>' +
        '<button type="button" class="wps-panel-btn dual-float-close" title="关闭">' + dualIcon('x', '✕') + '</button>' +
        '</div>' +
        '</div>' +
        '<div class="dual-float-content">' +
        '<div class="dual-reader">' +
        '<div class="dual-reader-catalog">' +
        '<div class="dual-reader-catalog-head">目录</div>' +
        '<div class="dual-reader-tree"></div>' +
        '</div>' +
        '<div class="dual-reader-main">' +
        '<div class="dual-reader-toolbar"><span class="dual-reader-title"></span><span class="dual-reader-words"></span></div>' +
        '<div class="dual-reader-body"></div>' +
        '</div>' +
        '</div>' +
        '</div>';
    document.body.appendChild(win);

    var closeBtn = win.querySelector('.dual-float-close');
    if (closeBtn) closeBtn.onclick = function() { win.remove(); };

    // 浮窗内浏览到的分卷 / 章节（renderDualReader 会写在 data-* 上）
    var currentTarget = function () {
        return {
            volId: win.getAttribute('data-vol-id') || volId,
            chId: win.getAttribute('data-chapter-id') || chId
        };
    };
    var toTabBtn = win.querySelector('.dual-float-to-tab');
    if (toTabBtn) toTabBtn.onclick = function() {
        var t = currentTarget();
        win.remove();
        openDualReaderTab(book.id, t.volId, t.chId);
    };
    var toSideBtn = win.querySelector('.dual-float-to-sidebar');
    if (toSideBtn) toSideBtn.onclick = function() {
        var t = currentTarget();
        win.remove();
        // force=true：浮窗多半是从侧栏「独立面板」展开来的，侧栏里还留着双开面板，
        // 不强制重开就会被当成「再点一次＝收起」，表现成只关不开
        openDualSidebar(t.volId, t.chId, true);
    };

    renderDualReader(win, bookId, volId, chId);
    makeDualFloatDraggable(win);
}

// 让独立浮窗可以按住标题栏拖动（限制在窗口内，至少留一部分可见）
function makeDualFloatDraggable(win) {
    var header = win.querySelector('.dual-float-header');
    if (!header) return;
    header.style.cursor = 'move';

    var dragging = false, startX = 0, startY = 0, startLeft = 0, startTop = 0;

    header.addEventListener('mousedown', function(e) {
        if (e.target.closest && e.target.closest('.dual-float-header button')) return;
        var rect = win.getBoundingClientRect();
        // 首次拖动前把居中定位换算成 left/top，避免跳一下
        win.style.transform = 'none';
        win.style.left = rect.left + 'px';
        win.style.top = rect.top + 'px';
        dragging = true;
        startX = e.clientX;
        startY = e.clientY;
        startLeft = rect.left;
        startTop = rect.top;
        document.body.style.userSelect = 'none';
        e.preventDefault();
    });

    function onMove(e) {
        if (!dragging) return;
        var left = startLeft + (e.clientX - startX);
        var top = startTop + (e.clientY - startY);
        // 至少保留 60px 在窗口内，避免拖丢
        var minLeft = -win.offsetWidth + 60;
        var maxLeft = window.innerWidth - 60;
        var minTop = 0;
        var maxTop = window.innerHeight - 36;
        if (left < minLeft) left = minLeft;
        if (left > maxLeft) left = maxLeft;
        if (top < minTop) top = minTop;
        if (top > maxTop) top = maxTop;
        win.style.left = left + 'px';
        win.style.top = top + 'px';
    }

    function onUp() {
        if (!dragging) return;
        dragging = false;
        document.body.style.userSelect = '';
    }

    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
}

function renderBookEditor(bookId) {
    return '<div class="book-detail-page" data-book-id="' + bookId + '">' +
        '<div class="detail-main">' +
        '<div class="icon-sidebar" id="iconSidebar">' +
        '<div class="icon-sidebar-content">' +
        '<div class="icon-sidebar-item" data-target="chapters" title="章节">' +
'<div class="icon-sidebar-icon"><img src="icons/list.svg" width="24" height="24" alt="章节"></div>' +
'</div>' +
// 书库
'<div class="icon-sidebar-item" data-target="library" title="书库">' +
'<div class="icon-sidebar-icon"><img src="icons/library.svg" width="24" height="24" alt="书库"></div>' +
'</div>' +
// 历史
'<div class="icon-sidebar-item" data-target="history" title="历史">' +
'<div class="icon-sidebar-icon"><img src="icons/history.svg" width="24" height="24" alt="历史"></div>' +
        '</div>' +
        '</div>' +
        '</div>' +
        '<div class="left-sidebar" id="leftSidebar" style="width:280px;">' +
        '<div class="left-sidebar-header" style="display:flex; align-items:center; justify-content:space-between; padding:8px 12px; background: var(--panel-bg, rgba(255, 255, 255, 0.95)); border-bottom:1px solid var(--border-color, rgba(0,0,0,0.06)); flex-shrink:0; gap:8px;">' +
    '<div style="flex:1; position:relative; min-width:60px;">' +
        '<input type="text" id="chapterSearchInput" placeholder="搜索章节..." style="width:100%; padding:7px 8px 7px 28px; border:1px solid var(--border-color, rgba(0,0,0,0.08)); border-radius:6px; font-size:12px; background:var(--input-bg, rgba(255,255,255,0.6)) url(\'icons/search.svg\') no-repeat 6px center; background-size:14px 14px; outline:none; color:var(--text-color, #333); transition:border-color 0.2s;">' +
    '</div>' +
    '<button class="header-trash-btn" id="trashBtnHeader" title="回收站" style="background:none; border:none; cursor:pointer; font-size:16px; padding:4px 6px; border-radius:4px; color:var(--text-color, #666); flex-shrink:0;">🗑</button>' +
        '</div>' +
        '<div class="left-sidebar-content" id="leftSidebarContent">' +
        '<div class="chapters-header">' +
        // 第一行：分卷 / 章节（回收站已移到头部搜索框右侧）
        '<div class="top-actions">' +
        '<button id="addVolumeBtn">新建卷</button>' +
        '<button id="addChapterBtn">新建章</button>' +
        '</div>' +
        // 第二行：批量操作（用容器占位，由 addBatchActionButtons 填充）
        '<div id="batchActionsContainer" style="margin-top:6px;"></div>' +
        '</div>' +  // 结束 chapters-header
        '<div id="volumeList" class="volume-list"></div>' +
        '</div>' +  // 结束 left-sidebar-content
        '</div>' +  // 结束 left-sidebar
        // 书库面板（初始隐藏）
        '<div class="library-sidebar" id="librarySidebar" style="display:none; width:280px;">' +
        '<div class="library-sidebar-header">' +
        '<span>📚 书库</span>' +
        '<button id="closeLibraryBtn" style="background:none; border:none; font-size:16px; cursor:pointer;">✕</button>' +
        '</div>' +
        '<div id="libraryContent" class="library-sidebar-content" style="flex:1; overflow-y:auto; padding:12px 0;">' +
        '<div style="text-align:center; padding:20px; color:#888;">加载中...</div>' +
        '</div>' +
        '</div>' +
        // 编辑器
        '<div class="detail-editor">' +
        '<input type="text" id="chapterTitle" placeholder="章节标题" class="title-input">' +
        '<div id="editor" contenteditable="true" class="editor-content"><p>开始写作...</p></div>' +
        '<div class="status-bar">' +
        '<div style="display:flex; gap:14px; align-items:center; flex-wrap:nowrap; height:100%;">' +
'<span>' +
'<span id="wordCount">0</span> 字' +
'</span>' +
'<span style="position:relative;display:inline-flex;align-items:center;">' +
'<span id="saveStatus">已保存</span>' +
'<span id="saveStatusDot" class="status-dot" title="已保存"></span>' +
'</span>' +
'<span>' +
'<span id="currentTime">--:--:--</span>' +
'</span>' +
'<span style="position:relative;display:inline-flex;align-items:center;">' +
'<span id="backupStatus">备份待命</span>' +
'<span id="backupStatusDot" class="status-dot is-unsaved" title="未备份"></span>' +
'</span>' +
        '</div>' +
        '</div>' +  // 结束 detail-editor
        // 在 renderBookEditor 函数中，找到右侧边栏部分
// 在 renderBookEditor 函数中，右侧边栏部分
'<div class="right-sidebar" id="rightSidebar">' +
'<div class="right-sidebar-header">' +
'</div>' +
'<div class="right-sidebar-content">' +
// 大纲
'<div class="sidebar-tool-item" data-tool="outline">' +
'<div class="sidebar-tool-icon"><img src="icons/outline.svg" width="24" height="24" alt="大纲"></div>' +
'<div class="sidebar-tool-label">大纲</div>' +
'<button class="tool-expand-btn" data-tool="outline" title="在新标签页打开" style="background:none; border:none; cursor:pointer; font-size:12px; opacity:0.4; margin-left:auto;">⤢</button>' +
'</div>' +
// 双开：左侧目录 + 右侧内容，便于写当前章时翻阅其他章节
'<div class="sidebar-tool-item" data-tool="dual" title="双开：左侧目录 + 右侧内容">' +
'<div class="sidebar-tool-icon"><img src="icons/doublecolumn.svg" width="24" height="24" alt="双开"></div>' +
'<div class="sidebar-tool-label">双开</div>' +
'</div>' +
// 时间线
'<div class="sidebar-tool-item" data-tool="history" title="历史：当前章节的修改记录与版本对比">' +
'<div class="sidebar-tool-icon"><svg class="wps-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false" role="img" aria-label="历史" style="width: 24px; height: 24px; vertical-align: middle;"><use href="#wps-i-history"></use></svg></div>' +
'<div class="sidebar-tool-label">历史</div>' +
'</div>' +
'<div class="sidebar-tool-item" data-tool="timeline">' +
'<div class="sidebar-tool-icon"><img src="icons/timeline.svg" width="24" height="24" alt="时间线"></div>' +
'<div class="sidebar-tool-label">时间线</div>' +
'<button class="tool-expand-btn" data-tool="timeline" title="在新标签页打开" style="background:none; border:none; cursor:pointer; font-size:12px; opacity:0.4; margin-left:auto;">⤢</button>' +
'</div>' +
// 角色
'<div class="sidebar-tool-item" data-tool="characters">' +
'<div class="sidebar-tool-icon"><img src="icons/user.svg" width="24" height="24" alt="角色"></div>' +
'<div class="sidebar-tool-label">角色</div>' +
'<button class="tool-expand-btn" data-tool="characters" title="在新标签页打开" style="background:none; border:none; cursor:pointer; font-size:12px; opacity:0.4; margin-left:auto;">⤢</button>' +
'</div>' +
// 设定
'<div class="sidebar-tool-item" data-tool="setting">' +
'<div class="sidebar-tool-icon"><img src="icons/settings.svg" width="24" height="24" alt="设定"></div>' +
'<div class="sidebar-tool-label">设定</div>' +
'<button class="tool-expand-btn" data-tool="setting" title="在新标签页打开" style="background:none; border:none; cursor:pointer; font-size:12px; opacity:0.4; margin-left:auto;">⤢</button>' +
'</div>' +
// 关系图
'<div class="sidebar-tool-item" data-tool="relation">' +
'<div class="sidebar-tool-icon"><img src="icons/relationship.svg" width="24" height="24" alt="关系图"></div>' +
'<div class="sidebar-tool-label">关系图</div>' +
'<button class="tool-expand-btn" data-tool="relation" title="在新标签页打开" style="background:none; border:none; cursor:pointer; font-size:12px; opacity:0.4; margin-left:auto;">⤢</button>' +
'</div>' +
// 无边记
'<div class="sidebar-tool-item" data-tool="whiteboard">' +
'<div class="sidebar-tool-icon"><img src="icons/mindmap.svg" width="24" height="24" alt="无边记"></div>' +
'<div class="sidebar-tool-label">无边记</div>' +
'<button class="tool-expand-btn" data-tool="whiteboard" title="在新标签页打开" style="background:none; border:none; cursor:pointer; font-size:12px; opacity:0.4; margin-left:auto;">⤢</button>' +
'</div>' +
// 起名
'<div class="sidebar-tool-item" data-tool="namegen">' +
'<div class="sidebar-tool-icon"><img src="icons/name.svg" width="24" height="24" alt="起名"></div>' +
'<div class="sidebar-tool-label">起名</div>' +
'<button class="tool-expand-btn" data-tool="namegen" title="在新标签页打开" style="background:none; border:none; cursor:pointer; font-size:12px; opacity:0.4; margin-left:auto;">⤢</button>' +
'</div>' +
// 画师
'<div class="sidebar-tool-item" data-tool="painter">' +
'<div class="sidebar-tool-icon"><img src="icons/topic.svg" width="24" height="24" alt="画师"></div>' +
'<div class="sidebar-tool-label">画师</div>' +
'<button class="tool-expand-btn" data-tool="painter" title="在新标签页打开" style="background:none; border:none; cursor:pointer; font-size:12px; opacity:0.4; margin-left:auto;">⤢</button>' +
'</div>' +
'<div class="sidebar-tool-item" data-tool="notes">' +
'<div class="sidebar-tool-icon"><img src="icons/notes.svg" width="24" height="24" alt="笔记"></div>' +
'<div class="sidebar-tool-label">笔记</div>' +
'<button class="tool-expand-btn" data-tool="notes" title="在新标签页打开" style="background:none; border:none; cursor:pointer; font-size:12px; opacity:0.4; margin-left:auto;">⤢</button>' +
'</div>' +
// 词典
'<div class="sidebar-tool-item" data-tool="dictionary">' +
'<div class="sidebar-tool-icon"><img src="icons/library.svg" width="24" height="24" alt="词典"></div>' +
'<div class="sidebar-tool-label">词典</div>' +
'<button class="tool-expand-btn" data-tool="dictionary" title="在新标签页打开" style="background:none; border:none; cursor:pointer; font-size:12px; opacity:0.4; margin-left:auto;">⤢</button>' +
'</div>' +

// ===== 对话高亮 =====
'<div class="sidebar-tool-item" data-tool="dialogue">' +
'<div class="sidebar-tool-icon">💬</div>' +
'<div class="sidebar-tool-label">对话高亮</div>' +
'<button class="tool-expand-btn" data-tool="dialogue" title="在新窗口打开" style="background:none; border:none; cursor:pointer; font-size:12px; opacity:0.4; margin-left:auto;">⤢</button>' +
'</div>'

'</div>' +  // 结束 right-sidebar-content
'</div>' +  // 结束 right-sidebar
'</div>' +  // 结束 detail-main
'</div>';   // 结束 book-detail-page
}

function initBookEditor(tabId, bookId) {
    currentBookId = bookId;
    var book = getCurrentBook();
    if (book && book.volumes && book.volumes.length > 0) {
        currentVolumeId = book.volumes[0].id;
        if (book.volumes[0].chapters && book.volumes[0].chapters.length > 0) {
            currentChapterId = book.volumes[0].chapters[0].id;
        }
    }
    renderVolumeList();
    renderCurrentChapter();
    bindEditorEvents();
    // 初始化章节搜索
    initChapterSearch();
    loadEditorSettings();
    initRightSidebar();
    setTimeout(ensureRightSidebarPosition, 200);
    
    var trashBtn = document.getElementById('trashBtnHeader');
    if (trashBtn) trashBtn.onclick = function() { openTrashPanel(); };

    // 双击右侧边栏头部切换展开/收起
var sidebarHeader = document.querySelector('.right-sidebar-header');
if (sidebarHeader) {
    sidebarHeader.ondblclick = function() {
        var sidebar = document.getElementById('rightSidebar');
        if (sidebar) {
            sidebar.classList.toggle('expanded');
            localStorage.setItem('rightSidebar_expanded', sidebar.classList.contains('expanded'));
        }
    };
}

    // 在 initBookEditor 函数末尾添加
setTimeout(function() {
    addBatchActionButtons();
    bindCheckboxEvents();
}, 200);

// 添加可调节的拖动条 - 完全修复版
function addResizeHandle() {
    var chaptersPanel = document.getElementById('leftSidebar');
    if (!chaptersPanel) {
        console.log('leftSidebar not found');
        return;
    }
    
    // 如果已经有拖动条，先移除
    var existingHandle = document.getElementById('resizeHandle');
    if (existingHandle) {
        existingHandle.remove();
    }
    
    // 确保父元素有相对定位
    chaptersPanel.style.position = 'relative';
    chaptersPanel.style.overflow = 'visible';
    
    var handle = document.createElement('div');
    handle.id = 'resizeHandle';
    handle.style.cssText = 'position: absolute; right: -3px; top: 0; width: 6px; height: 100%; cursor: ew-resize; background: transparent; z-index: 10000; transition: background 0.2s;';
    
    chaptersPanel.appendChild(handle);
    
    var isResizing = false;
    var startX = 0;
    var startWidth = 0;
    
    handle.addEventListener('mouseenter', function() {
        this.style.background = 'rgba(0, 122, 255, 0.5)';
    });
    
    handle.addEventListener('mouseleave', function() {
        if (!isResizing) {
            this.style.background = 'transparent';
        }
    });
    
    handle.addEventListener('mousedown', function(e) {
        e.preventDefault();
        e.stopPropagation();
        isResizing = true;
        startX = e.clientX;
        startWidth = chaptersPanel.offsetWidth;
        
        document.body.style.cursor = 'ew-resize';
        document.body.classList.add('resizing');
        
        function onMouseMove(e) {
            if (!isResizing) return;
            var deltaX = e.clientX - startX;
            var newWidth = startWidth + deltaX;
            // 限制宽度范围
            if (newWidth < 180) newWidth = 180;
            if (newWidth > 500) newWidth = 500;
            chaptersPanel.style.width = newWidth + 'px';
            chaptersPanel.style.flex = '0 0 ' + newWidth + 'px';
            chaptersPanel.style.minWidth = newWidth + 'px';
            // 保存宽度
            localStorage.setItem('chapters_width', newWidth);
        }
        
        function onMouseUp() {
            isResizing = false;
            document.removeEventListener('mousemove', onMouseMove);
            document.removeEventListener('mouseup', onMouseUp);
            document.body.style.cursor = '';
            document.body.classList.remove('resizing');
            handle.style.background = 'transparent';
        }
        
        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
    });
    
    // 恢复保存的宽度
    var savedWidth = localStorage.getItem('chapters_width');
    if (savedWidth) {
        var width = parseInt(savedWidth);
        if (width >= 180 && width <= 500) {
            chaptersPanel.style.width = width + 'px';
            chaptersPanel.style.flex = '0 0 ' + width + 'px';
            chaptersPanel.style.minWidth = width + 'px';
        }
    }
    
    console.log('resizeHandle 已添加并绑定事件');
}
    
    // 恢复保存的宽度
    function restoreChaptersWidth() {
        var chaptersPanel = document.getElementById('chaptersPanel') || document.getElementById('leftSidebar');
        if (!chaptersPanel) return;
        var savedWidth = localStorage.getItem('chapters_width');
        if (savedWidth) {
            var width = parseInt(savedWidth);
            if (width >= 180 && width <= 500) {
                chaptersPanel.style.width = width + 'px';
            }
        }
    }
    // 添加拖动条和恢复宽度
    setTimeout(function() {
        addResizeHandle();
        restoreChaptersWidth();
    }, 200);

    // 书库面板功能
        // 书库面板功能
    function initLibraryPanel() {
        var librarySidebar = document.getElementById('librarySidebar');
        var leftSidebar = document.getElementById('leftSidebar');
        var closeBtn = document.getElementById('closeLibraryBtn');
        
        if (!librarySidebar) return;
        
        // 关闭按钮 - 直接关闭书库面板，不打开章节面板
        if (closeBtn) {
            closeBtn.onclick = function(e) {
                e.stopPropagation();
                librarySidebar.style.display = 'none';
                // 不自动打开章节面板，保持干净
                console.log('书库面板已关闭');
            };
        }
        
        // 添加拖动条
        addLibraryResizeHandle();
        
        // 渲染书籍列表
        renderLibraryList();
    }
    
    function addLibraryResizeHandle() {
    var librarySidebar = document.getElementById('librarySidebar');
    if (!librarySidebar) {
        console.log('librarySidebar not found');
        return;
    }
    
    // 如果已经有拖动条，先移除
    var existingHandle = document.getElementById('libraryResizeHandle');
    if (existingHandle) {
        existingHandle.remove();
    }
    
    // 确保父元素有相对定位，并且 overflow 为 visible
    librarySidebar.style.position = 'relative';
    librarySidebar.style.overflow = 'visible';
    
    var handle = document.createElement('div');
    handle.id = 'libraryResizeHandle';
    handle.style.cssText = 'position: absolute; right: -3px; top: 0; width: 6px; height: 100%; cursor: ew-resize; background: transparent; z-index: 10000; transition: background 0.2s;';
    
    librarySidebar.appendChild(handle);
    
    var isResizing = false;
    var startX = 0;
    var startWidth = 0;
    
    handle.addEventListener('mouseenter', function() {
        this.style.background = 'rgba(0, 122, 255, 0.5)';
    });
    
    handle.addEventListener('mouseleave', function() {
        if (!isResizing) {
            this.style.background = 'transparent';
        }
    });
    
    handle.addEventListener('mousedown', function(e) {
        e.preventDefault();
        e.stopPropagation();
        isResizing = true;
        startX = e.clientX;
        startWidth = librarySidebar.offsetWidth;
        
        document.body.style.cursor = 'ew-resize';
        document.body.classList.add('resizing');
        
        function onMouseMove(e) {
            if (!isResizing) return;
            var deltaX = e.clientX - startX;
            var newWidth = startWidth + deltaX;
            // 限制宽度范围
            if (newWidth < 180) newWidth = 180;
            if (newWidth > 500) newWidth = 500;
            librarySidebar.style.width = newWidth + 'px';
            librarySidebar.style.flex = '0 0 ' + newWidth + 'px';
            librarySidebar.style.minWidth = newWidth + 'px';
            // 保存宽度
            localStorage.setItem('library_width', newWidth);
        }
        
        function onMouseUp() {
            isResizing = false;
            document.removeEventListener('mousemove', onMouseMove);
            document.removeEventListener('mouseup', onMouseUp);
            document.body.style.cursor = '';
            document.body.classList.remove('resizing');
            handle.style.background = 'transparent';
        }
        
        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
    });
    
    // 恢复保存的宽度
    var savedWidth = localStorage.getItem('library_width');
    if (savedWidth) {
        var width = parseInt(savedWidth);
        if (width >= 180 && width <= 500) {
            librarySidebar.style.width = width + 'px';
            librarySidebar.style.flex = '0 0 ' + width + 'px';
            librarySidebar.style.minWidth = width + 'px';
        }
    }
    
    console.log('libraryResizeHandle 已添加并绑定事件');
}
    
    function renderLibraryList() {
        var container = document.getElementById('libraryContent');
        if (!container) return;
        
        if (!books || books.length === 0) {
            container.innerHTML = '<div style="text-align:center; padding:20px; color:#888;">暂无书籍，点击"新建书籍"开始创作</div>';
            return;
        }
        
        var html = '';
        for (var i = 0; i < books.length; i++) {
            var book = books[i];
            var totalChapters = 0;
            if (book.volumes) {
                for (var v = 0; v < book.volumes.length; v++) {
                    if (book.volumes[v].chapters) {
                        totalChapters += book.volumes[v].chapters.length;
                    }
                }
            }
            
            var isActive = (currentBookId === book.id);
            // 有封面显示封面，没有封面显示默认书籍占位
            var defaultCoverIcon = (typeof WPS !== 'undefined' && WPS.icon) ? WPS.icon('book-open') : '📖';
            var coverHtml = book.cover
                ? '<div class="library-book-cover" style="width:38px;height:50px;flex-shrink:0;border-radius:2px;background-image:url(' + escapeHtml(book.cover) + ');background-size:cover;background-position:center;border:1px solid rgba(0,0,0,0.1);"></div>'
                : '<div class="library-book-cover" style="width:38px;height:50px;flex-shrink:0;border-radius:2px;background:rgba(0,0,0,0.05);border:1px solid rgba(0,0,0,0.1);box-shadow:inset 3px 0 0 rgba(0,0,0,0.08);display:flex;align-items:center;justify-content:center;font-size:16px;color:#999;">' + defaultCoverIcon + '</div>';
            html += '<div class="library-book-item' + (isActive ? ' active' : '') + '" data-book-id="' + book.id + '" style="' +
                (isActive ? 'background:rgba(0,122,255,0.1);border-left:3px solid #007aff;' : 'background:transparent;border-left:3px solid transparent;') +
                'margin:2px 0;padding:8px 12px 8px 9px;cursor:pointer;transition:background 0.2s;">' +
                '<div style="display:flex; align-items:center; gap:10px;">' +
                coverHtml +
                '<div style="flex:1; min-width:0;">' +
                '<div style="font-weight:500; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">' + escapeHtml(book.title) + '</div>' +
                '<div style="font-size:11px; color:#888;">' + (book.volumes ? book.volumes.length : 0) + '卷 · ' + totalChapters + '章</div>' +
                '</div>' +
                (isActive ? '<div style="background:#007aff; color:white; border-radius:12px; padding:2px 8px; font-size:10px; flex-shrink:0;">当前</div>' : '') +
                '</div>' +
                '</div>';
        }
        container.innerHTML = html;
        
        // 绑定点击事件
        var bookItems = document.querySelectorAll('.library-book-item');
        for (var i = 0; i < bookItems.length; i++) {
            bookItems[i].onclick = function() {
                var bookId = parseInt(this.getAttribute('data-book-id'));
                if (bookId !== currentBookId) {
                    openBookTab(bookId);
                }
                // 关闭书库面板，显示章节面板
                // 在 initBookEditor 函数末尾，initLibraryPanel(); 和 bindIconSidebarEvents(); 之后添加
                // 确保章节面板初始显示，书库面板隐藏
                var leftSidebar = document.getElementById('leftSidebar');
                var librarySidebar = document.getElementById('librarySidebar');
                if (leftSidebar) leftSidebar.style.display = 'flex';
                if (librarySidebar) librarySidebar.style.display = 'none';
            };
            bookItems[i].onmouseenter = function() {
                if (!this.classList.contains('active')) this.style.background = 'rgba(0,0,0,0.04)';
            };
            bookItems[i].onmouseleave = function() {
                if (!this.classList.contains('active')) this.style.background = 'transparent';
            };
        }
    }
        // 图标边栏切换事件（简化版）
    function bindIconSidebarEvents() {
        var chapterIcon = document.querySelector('.icon-sidebar-item[data-target="chapters"]');
        var libraryIcon = document.querySelector('.icon-sidebar-item[data-target="library"]');
        
        if (chapterIcon) {
            chapterIcon.onclick = function() {
                var leftSidebar = document.getElementById('leftSidebar');
                var librarySidebar = document.getElementById('librarySidebar');
                var toggleBtn = document.getElementById('toggleLeftSidebarBtn');
                
                // 关闭书库面板
                if (librarySidebar) librarySidebar.style.display = 'none';
                
                // 已展开则收起，已收起则展开
                if (leftSidebar) {
                    var isCollapsed = localStorage.getItem('leftSidebar_collapsed') === 'true'
                        || leftSidebar.offsetWidth <= 2;
                    if (isCollapsed) {
                        leftSidebar.style.display = 'flex';
                        leftSidebar.style.setProperty('width', '280px', 'important');
                        leftSidebar.style.setProperty('min-width', '280px', 'important');
                        leftSidebar.style.setProperty('flex', '0 0 280px', 'important');
                        leftSidebar.style.overflow = 'visible';
                        if (toggleBtn) { toggleBtn.innerHTML = '◀'; toggleBtn.title = '收起章节栏'; }
                        localStorage.setItem('leftSidebar_collapsed', 'false');
                    } else {
                        leftSidebar.style.setProperty('width', '0', 'important');
                        leftSidebar.style.setProperty('min-width', '0', 'important');
                        leftSidebar.style.setProperty('flex', '0 0 0', 'important');
                        leftSidebar.style.overflow = 'hidden';
                        if (toggleBtn) { toggleBtn.innerHTML = '▶'; toggleBtn.title = '展开章节栏'; }
                        localStorage.setItem('leftSidebar_collapsed', 'true');
                    }
                }
            };
        }
        
        if (libraryIcon) {
            libraryIcon.onclick = function() {
                var leftSidebar = document.getElementById('leftSidebar');
                var librarySidebar = document.getElementById('librarySidebar');
                var historyPanel = document.getElementById('historySidebar');
                var toggleBtn = document.getElementById('toggleLeftSidebarBtn');
                
                // 已经展开则再次点击收起
                if (librarySidebar && librarySidebar.style.display === 'flex') {
                    librarySidebar.style.display = 'none';
                    return;
                }
                
                // 隐藏历史面板（同一位置只显示一个面板）
                if (historyPanel && historyPanel.style.display === 'flex' && typeof closeHistoryPanel === 'function') {
                    closeHistoryPanel();
                }
                
                // 关闭章节面板
                if (leftSidebar) {
                    leftSidebar.style.setProperty('width', '0', 'important');
                    leftSidebar.style.setProperty('min-width', '0', 'important');
                    leftSidebar.style.setProperty('flex', '0 0 0', 'important');
                    leftSidebar.style.overflow = 'hidden';
                    if (toggleBtn) toggleBtn.innerHTML = '▶';
                    localStorage.setItem('leftSidebar_collapsed', 'true');
                }
                
                // 打开书库面板
                if (librarySidebar) {
                    librarySidebar.style.display = 'flex';
                    if (typeof renderLibraryList === 'function') renderLibraryList();
                }
            };
        }
    }
    // 初始化历史面板
    initHistoryPanel();
     // 初始化书库
    initLibraryPanel();
    bindIconSidebarEvents();
    
    // 确保章节面板显示，书库面板隐藏
    var leftPanel = document.getElementById('leftSidebar');
    var libraryPanel = document.getElementById('librarySidebar');
    if (leftPanel) leftPanel.style.display = 'flex';
    if (libraryPanel) libraryPanel.style.display = 'none';
    
        // 左面板切换功能（收起/展开）- 使用内联样式
    var leftSidebar = document.getElementById('leftSidebar');
    var toggleLeftBtn = document.getElementById('toggleLeftSidebarBtn');
    // 章节栏默认收起，把正文区域让出来；用户手动展开后按保存的状态恢复
    var leftCollapsed = localStorage.getItem('leftSidebar_collapsed');
    if (leftCollapsed === null) leftCollapsed = 'true';
    leftCollapsed = leftCollapsed === 'true';
    if (leftSidebar) {
        if (leftCollapsed) {
            leftSidebar.style.setProperty('width', '0', 'important');
            leftSidebar.style.setProperty('min-width', '0', 'important');
            leftSidebar.style.setProperty('flex', '0 0 0', 'important');
            leftSidebar.style.overflow = 'hidden';
            if (toggleLeftBtn) {
                toggleLeftBtn.innerHTML = '▶';
                toggleLeftBtn.title = '展开章节栏';
            }
        } else {
            leftSidebar.style.setProperty('width', '280px', 'important');
            leftSidebar.style.setProperty('min-width', '280px', 'important');
            leftSidebar.style.setProperty('flex', '0 0 280px', 'important');
            leftSidebar.style.overflow = 'visible';
            if (toggleLeftBtn) {
                toggleLeftBtn.innerHTML = '◀';
                toggleLeftBtn.title = '收起章节栏';
            }
        }
    }
    if (leftSidebar && toggleLeftBtn) {
        // 绑定点击事件
        toggleLeftBtn.onclick = function(e) {
            e.stopPropagation();
            var isCollapsed = leftSidebar.offsetWidth === 0;
            if (isCollapsed) {
                // 展开
                leftSidebar.style.setProperty('width', '280px', 'important');
                leftSidebar.style.setProperty('min-width', '280px', 'important');
                leftSidebar.style.setProperty('flex', '0 0 280px', 'important');
                leftSidebar.style.overflow = 'visible';
                toggleLeftBtn.innerHTML = '◀';
                toggleLeftBtn.title = '收起章节栏';
            } else {
                // 收起
                leftSidebar.style.setProperty('width', '0', 'important');
                leftSidebar.style.setProperty('min-width', '0', 'important');
                leftSidebar.style.setProperty('flex', '0 0 0', 'important');
                leftSidebar.style.overflow = 'hidden';
                toggleLeftBtn.innerHTML = '▶';
                toggleLeftBtn.title = '展开章节栏';
            }
            localStorage.setItem('leftSidebar_collapsed', leftSidebar.offsetWidth === 0);
        };
    }

    // 右面板切换功能
    var rightSidebar = document.getElementById('rightSidebar');
    var toggleRightBtn = document.getElementById('toggleRightSidebarBtn');
    if (rightSidebar && toggleRightBtn) {
        var rightCollapsed = localStorage.getItem('rightSidebar_collapsed') === 'true';
        if (rightCollapsed) {
            rightSidebar.classList.add('collapsed');
            toggleRightBtn.innerHTML = '◀';
            toggleRightBtn.title = '展开工具';
        } else {
            toggleRightBtn.innerHTML = '▶';
        }
        toggleRightBtn.onclick = function() {
            rightSidebar.classList.toggle('collapsed');
            var isCollapsed = rightSidebar.classList.contains('collapsed');
            if (isCollapsed) {
                toggleRightBtn.innerHTML = '◀';
                toggleRightBtn.title = '展开工具';
            } else {
                toggleRightBtn.innerHTML = '▶';
                toggleRightBtn.title = '收起工具';
            }
            localStorage.setItem('rightSidebar_collapsed', isCollapsed);
        };
    }

// ========== 在 initBookEditor 函数中，替换工具绑定部分 ==========
setTimeout(function() {
    // 初始化对话高亮 - 使用更可靠的方式
    if (typeof bindDialogueToolEntry === 'function') {
        bindDialogueToolEntry();
    } else if (typeof initDialogueHighlight === 'function') {
        initDialogueHighlight();
    }
    
    // 额外的保障：直接绑定事件
    var dialogueBtn = document.querySelector('.sidebar-tool-item[data-tool="dialogue"]');
    if (dialogueBtn && !dialogueBtn._bound) {
        dialogueBtn._bound = true;
        dialogueBtn.onclick = function(e) {
            if (e.target.closest && e.target.closest('.tool-expand-btn')) return;
            var existingPanel = document.getElementById('floatingToolPanel');
            if (existingPanel) {
                var panelTool = existingPanel.getAttribute('data-tool');
                if (panelTool === 'dialogue') {
                    if (typeof closeDialogueFloatingPanel === 'function') {
                        closeDialogueFloatingPanel();
                    }
                    this.style.background = '';
                    this.style.borderRadius = '';
                    this.style.color = '';
                    return;
                } else {
                    if (typeof closeFloatingPanel === 'function') {
                        closeFloatingPanel();
                    } else {
                        existingPanel.remove();
                    }
                }
            }
            if (typeof openDialogueSidebar === 'function') {
                openDialogueSidebar('dialogue');
                this.style.background = 'rgba(0,122,255,0.15)';
                this.style.borderRadius = '8px';
                this.style.color = '#007aff';
            }
        };
        console.log('✅ 对话高亮按钮已永久绑定');
    }
}, 500);
// ---- 工具面板统一管理 ----
// 工具 -> 侧边栏打开函数映射
var toolSidebarMap = {
    outline: window.openOutlineSidebar || function() { console.warn('大纲侧边栏未加载'); },
    timeline: window.openTimelineSidebar || function() { console.warn('时间线侧边栏未加载'); },
    characters: window.openCharacterSidebar || function() { console.warn('角色侧边栏未加载'); },
    setting: window.openSettingSidebar || function() { console.warn('设定侧边栏未加载'); },
    relation: window.openRelationSidebar || function() { console.warn('关系图侧边栏未加载'); },
    whiteboard: window.openWhiteboardSidebar || function() { console.warn('白板侧边栏未加载'); },
    namegen: window.openNameGenSidebar || function() { console.warn('起名侧边栏未加载'); },
    painter: window.openPainterSidebar || function() { console.warn('画师侧边栏未加载'); },
    notes: window.openNoteSidebar || function() { console.warn('笔记侧边栏未加载'); },
    dictionary: window.openDictionarySidebar || function() { console.warn('词典侧边栏未加载'); },
    // 双开默认先开小窗（与大纲一致的浮动面板），需要整页时再点面板上的展开
    dual: function() { openDualSidebar(currentVolumeId, currentChapterId); },
    // 章节历史（文章版本对比，走「大纲 / 双开」同款浮动面板，面板内可切「标签页 / 独立面板」）
    history: function() {
        if (typeof openToolSidebar === 'function') openToolSidebar('history');
        window.__chvLastHandledAt = Date.now();
    }
};

// 工具 -> 新窗口打开函数映射（各模块的 openXxxInNewWindow 均已定义，直接引用）
var toolNewWindowMap = {
    outline: window.openOutlineInNewWindow,
    timeline: window.openTimelineInNewWindow,
    characters: window.openCharacterInNewWindow,
    setting: window.openSettingInNewWindow,
    relation: window.openRelationInNewWindow,
    whiteboard: window.openWhiteboardInNewWindow,
    namegen: window.openNameGenInNewWindow,
    painter: window.openPainterInNewWindow,
    notes: window.openNoteInNewWindow,
    dictionary: window.openDictionaryInNewWindow
};

// ---- 全局关闭浮动面板函数 ----
window.closeFloatingPanel = function() {
    var panel = document.getElementById('floatingToolPanel');
    if (panel) {
        var tool = panel.getAttribute('data-tool');
        panel.remove();
        // 取消高亮
        var toolItems = document.querySelectorAll('.sidebar-tool-item');
        toolItems.forEach(function(item) {
            if (item.getAttribute('data-tool') === tool) {
                item.style.background = '';
                item.style.borderRadius = '';
                item.style.color = '';
            }
        });
    }
    var rightSidebar = document.getElementById('rightSidebar');
    if (rightSidebar) {
        rightSidebar.style.width = '60px';
        rightSidebar.style.minWidth = '60px';
        rightSidebar.style.display = 'flex';
    }
    localStorage.setItem('rightSidebar_collapsed', 'false');
};

// ---- 绑定工具点击事件 ----
// 先移除所有旧的事件监听（避免重复绑定）
var tools = document.querySelectorAll('.sidebar-tool-item');
for (var i = 0; i < tools.length; i++) {
    var item = tools[i];
    // 移除旧的 onclick 事件
    item.onclick = null;
    
    // 设置新的事件
    item.onclick = function(e) {
        // 如果点击的是展开按钮，不触发
        if (e.target.closest && e.target.closest('.tool-expand-btn')) return;
        
        var tool = this.getAttribute('data-tool');
        var openFn = toolSidebarMap[tool];
        
        if (typeof openFn !== 'function') {
            console.warn('未找到工具侧边栏函数:', tool);
            return;
        }
        
        // 检查是否已经有浮动面板
        var existingPanel = document.getElementById('floatingToolPanel');
        if (existingPanel) {
            var panelTool = existingPanel.getAttribute('data-tool');
            if (panelTool === tool) {
                // 同一个工具，关闭面板
                closeFloatingPanel();
                return;
            } else {
                // 不同工具，先关闭再打开新的
                closeFloatingPanel();
            }
        }
        
        // 打开侧边栏
        try {
            openFn();
        } catch(err) {
            console.error('打开侧边栏失败:', err);
            // 降级：尝试用新窗口打开
            var newWindowFn = toolNewWindowMap[tool];
            if (typeof newWindowFn === 'function') {
                newWindowFn();
            }
        }
        
        // 高亮当前工具
        var toolItems = document.querySelectorAll('.sidebar-tool-item');
        toolItems.forEach(function(ti) {
            ti.style.background = '';
            ti.style.borderRadius = '';
            ti.style.color = '';
        });
        this.style.background = 'rgba(0,122,255,0.15)';
        this.style.borderRadius = '8px';
        this.style.color = '#007aff';
    };
    
    // 绑定展开按钮（点击后在新窗口打开）
    var expandBtn = item.querySelector('.tool-expand-btn');
    if (expandBtn) {
        // 移除旧的 onclick
        expandBtn.onclick = null;
        expandBtn.onclick = function(e) {
            e.stopPropagation();
            var tool = this.getAttribute('data-tool');
            // 关闭已有的浮动面板
            closeFloatingPanel();
            // 在新窗口打开
            var openFn = toolNewWindowMap[tool];
            if (typeof openFn === 'function') {
                try {
                    openFn();
                } catch(err) {
                    console.error('打开新窗口失败:', err);
                    alert('打开「' + tool + '」失败，请重试');
                }
            } else {
                // 双开、章节历史这类工具没有独立窗口实现，退回浮动面板，不打扰用户
                var sidebarFn = toolSidebarMap[tool];
                if (typeof sidebarFn === 'function') sidebarFn();
            }
        };
    }
}

    // 启动状态栏定时器
    startStatusBarTimers();
}

function loadEditorSettings() {
    var savedFont = localStorage.getItem('editor_font_family');
    var savedSize = localStorage.getItem('editor_font_size');
    var savedLineHeight = localStorage.getItem('editor_line_height');
    var editor = document.getElementById('editor');
    if (editor) {
        if (savedFont) editor.style.fontFamily = savedFont;
        if (savedSize) editor.style.fontSize = savedSize + 'px';
        if (savedLineHeight) editor.style.lineHeight = savedLineHeight;
    }
    // 网格线高度跟随当前行高
    if (typeof syncEditorGridMetrics === 'function') setTimeout(syncEditorGridMetrics, 0);
}

// 在 renderVolumeList 函数中，找到章节渲染的部分，替换为以下代码：

function renderVolumeList() {
    var container = document.getElementById('volumeList');
    var book = getCurrentBook();
    if (!container || !book) return;
    container.innerHTML = '';
    if (!book.volumes || book.volumes.length === 0) {
        container.innerHTML = '<div style="padding:20px;text-align:center;opacity:0.6;">暂无分卷，点击"分卷"创建</div>';
        return;
    }
    
    for (var v = 0; v < book.volumes.length; v++) {
        var vol = book.volumes[v];
        var volDiv = document.createElement('div');
        volDiv.className = 'volume-item';
        volDiv.setAttribute('data-vol-id', vol.id);
        volDiv.setAttribute('data-vol-order', v);
        volDiv.setAttribute('draggable', 'true');
        
        // 分卷头部（带按钮）
        volDiv.innerHTML = '<div class="volume-header" style="display:flex; align-items:center; justify-content:space-between; padding:8px 12px; background:rgba(0,0,0,0.03); border-radius:8px; margin-bottom:4px;">' +
            '<span class="volume-title" style="font-weight:600; cursor:pointer;">' + escapeHtml(vol.name) + ' <span style="font-size:11px; font-weight:normal;">(' + (vol.chapters ? vol.chapters.length : 0) + '章)</span></span>' +
            '<div class="volume-actions" style="display:flex; gap:4px; opacity:0.6; transition:opacity 0.2s;">' +
'<button class="volume-move-up" title="上移" style="background:none; border:none; cursor:pointer; font-size:14px; padding:2px 6px; border-radius:4px;">' +
'<img src="icons/up.svg" width="14" height="14" alt="上移">' +
'</button>' +
'<button class="volume-move-down" title="下移" style="background:none; border:none; cursor:pointer; font-size:14px; padding:2px 6px; border-radius:4px;">' +
'<img src="icons/down.svg" width="14" height="14" alt="下移">' +
'</button>' +
'<button class="volume-rename" title="重命名" style="background:none; border:none; cursor:pointer; font-size:14px; padding:2px 6px; border-radius:4px;">' +
'<img src="icons/rename.svg" width="14" height="14" alt="重命名">' +
'</button>' +
'<button class="volume-delete" title="删除分卷" style="background:none; border:none; cursor:pointer; font-size:14px; padding:2px 6px; border-radius:4px; color:#999;">' +
'<img src="icons/delete.svg" width="14" height="14" alt="删除分卷">' +
'</button>' +
'</div>' +
            '</div>' +
            '<div class="chapter-list" data-volume="' + vol.id + '"></div>';
        
        var chapterContainer = volDiv.querySelector('.chapter-list');
        
        // 渲染章节（带复选框）
        if (vol.chapters && vol.chapters.length > 0) {
            for (var c = 0; c < vol.chapters.length; c++) {
                var ch = vol.chapters[c];
                var chDiv = document.createElement('div');
                chDiv.className = 'chapter-item' + (ch.id === currentChapterId && vol.id === currentVolumeId ? ' active' : '');
                chDiv.setAttribute('data-chapter-id', ch.id);
                chDiv.setAttribute('data-vol-id', vol.id);
                chDiv.setAttribute('data-chapter-order', c);
                chDiv.setAttribute('draggable', 'true');
                
                // 添加复选框、状态灯、章节标题、字数（默认）/操作按钮（悬停）
                var chDirty = !!chapterDirtyMap[ch.id];
                chDiv.innerHTML = 
                    '<input type="checkbox" class="chapter-checkbox" data-chapter-id="' + ch.id + '" data-vol-id="' + vol.id + '" style="margin-right: 8px; cursor: pointer;">' +
                    '<span class="chapter-status-dot' + (chDirty ? ' is-dirty' : '') + '" title="' + (chDirty ? '未保存' : '已保存') + '"></span>' +
                    '<span class="chapter-title" style="flex:1; cursor:pointer;">' + escapeHtml(formatChapterTitle(ch.title)) + '</span>' +
                    '<span class="chapter-wordcount">' + formatChapterWordCount(ch.content) + '</span>' +
                    // 章节操作按钮
'<div class="chapter-actions" style="display:flex; gap:4px;">' +
'<button class="chapter-move-up" title="上移" style="background:none; border:none; cursor:pointer; font-size:14px;">' +
'<img src="icons/up.svg" width="16" height="16" alt="上移">' +
'</button>' +
'<button class="chapter-move-down" title="下移" style="background:none; border:none; cursor:pointer; font-size:14px;">' +
'<img src="icons/down.svg" width="16" height="16" alt="下移">' +
'</button>' +
'<button class="chapter-rename" title="重命名" style="background:none; border:none; cursor:pointer; font-size:14px;">' +
'<img src="icons/rename.svg" width="16" height="16" alt="重命名">' +
'</button>' +
'<button class="delete-chapter" title="删除" style="background:none; border:none; cursor:pointer; font-size:14px; color:#999;">' +
'<img src="icons/delete.svg" width="16" height="16" alt="删除">' +
'</button>' +
'</div>';
                
                // 章节标题点击
                chDiv.querySelector('.chapter-title').onclick = (function(volId, chId) {
                    return function() { 
                        currentVolumeId = volId; 
                        currentChapterId = chId; 
                        renderVolumeList(); 
                        renderCurrentChapter(); 
                    };
                })(vol.id, ch.id);
                
                // 章节右键菜单：重命名 / 移动 / 双开 / 删除
                chDiv.oncontextmenu = (function(volId, chId) {
                    return function(e) {
                        e.preventDefault();
                        e.stopPropagation();
                        showChapterContextMenu(e, volId, chId);
                    };
                })(vol.id, ch.id);
                
                // 章节上移
                chDiv.querySelector('.chapter-move-up').onclick = (function(volId, chId, idx) {
                    return function(e) {
                        e.stopPropagation();
                        moveChapter(volId, chId, idx, 'up');
                    };
                })(vol.id, ch.id, c);
                
                // 章节下移
                chDiv.querySelector('.chapter-move-down').onclick = (function(volId, chId, idx) {
                    return function(e) {
                        e.stopPropagation();
                        moveChapter(volId, chId, idx, 'down');
                    };
                })(vol.id, ch.id, c);
                
                // 章节重命名
                chDiv.querySelector('.chapter-rename').onclick = (function(ch) {
                    return function(e) {
                        e.stopPropagation();
                        // Electron 不支持 window.prompt，改用自建输入框
                        askText('重命名章节', formatChapterTitle(ch.title), function(newName) {
                            ch.title = formatChapterTitle(newName.trim());
                            saveAllData();
                            renderVolumeList();
                            renderCurrentChapter();
                            renderBooks();
                        });
                    };
                })(ch);
                
                // 章节删除
                chDiv.querySelector('.delete-chapter').onclick = (function(volId, chId, chTitle) {
                    return function(e) {
                        e.stopPropagation();
                        if (confirm('确定删除章节 "' + chTitle + '" 吗？')) {
                            var vol = getCurrentVolume();
                            if (vol && vol.chapters.length === 1) {
                                alert('每个分卷至少保留一个章节');
                                return;
                            }
                            // 回收站里要能预览正文，这里把章节内容一起带过去
                            var trashBook = getCurrentBook();
                            var trashVol = null;
                            if (trashBook && trashBook.volumes) {
                                for (var tv = 0; tv < trashBook.volumes.length; tv++) {
                                    if (trashBook.volumes[tv].id == volId) { trashVol = trashBook.volumes[tv]; break; }
                                }
                            }
                            var trashCh = null;
                            if (trashVol && trashVol.chapters) {
                                for (var tc = 0; tc < trashVol.chapters.length; tc++) {
                                    if (trashVol.chapters[tc].id == chId) { trashCh = trashVol.chapters[tc]; break; }
                                }
                            }
                            moveChapterToTrash(volId, chId, chTitle, trashCh ? (trashCh.content || '') : '');
                            vol.chapters = vol.chapters.filter(function(c) { return c.id !== chId; });
                            if (currentChapterId === chId && currentVolumeId === volId) {
                                currentChapterId = vol.chapters[0] ? vol.chapters[0].id : null;
                            }
                            saveAllData();
                            renderVolumeList();
                            renderCurrentChapter();
                            renderBooks();
                            alert('已移至回收站');
                        }
                    };
                })(vol.id, ch.id, ch.title);
                
                chapterContainer.appendChild(chDiv);
            }
        }
        
        // 分卷标题点击（展开/折叠）
        volDiv.querySelector('.volume-title').onclick = function() {
            var chapterList = this.closest('.volume-item').querySelector('.chapter-list');
            if (chapterList) {
                if (chapterList.style.display === 'none') {
                    chapterList.style.display = 'block';
                } else {
                    chapterList.style.display = 'none';
                }
            }
        };
        
        // 分卷上移
        volDiv.querySelector('.volume-move-up').onclick = (function(volId, idx) {
            return function(e) {
                e.stopPropagation();
                moveVolume(volId, idx, 'up');
            };
        })(vol.id, v);
        
        // 分卷下移
        volDiv.querySelector('.volume-move-down').onclick = (function(volId, idx) {
            return function(e) {
                e.stopPropagation();
                moveVolume(volId, idx, 'down');
            };
        })(vol.id, v);
        
        // 分卷重命名
        volDiv.querySelector('.volume-rename').onclick = (function(vol) {
            return function(e) {
                e.stopPropagation();
                // Electron 不支持 window.prompt，改用自建输入框
                askText('重命名分卷', vol.name, function(newName) {
                    vol.name = newName.trim();
                    saveAllData();
                    renderVolumeList();
                    renderBooks();
                });
            };
        })(vol);
        
        // 分卷删除
        volDiv.querySelector('.volume-delete').onclick = (function(volId, volName, volIndex) {
            return function(e) {
                e.stopPropagation();
                var book = getCurrentBook();
                if (book.volumes.length === 1) {
                    alert('至少保留一个分卷');
                    return;
                }
                if (confirm('确定删除分卷 "' + volName + '" 吗？其中的章节也会被删除！')) {
                    var vol = book.volumes[volIndex];
                    if (vol && vol.chapters) {
                        for (var i = 0; i < vol.chapters.length; i++) {
                            var ch = vol.chapters[i];
                            moveChapterToTrash(volId, ch.id, ch.title, ch.content);
                        }
                    }
                    book.volumes.splice(volIndex, 1);
                    if (currentVolumeId == volId) {
                        currentVolumeId = book.volumes[0] ? book.volumes[0].id : null;
                        currentChapterId = (book.volumes[0] && book.volumes[0].chapters && book.volumes[0].chapters[0]) ? book.volumes[0].chapters[0].id : null;
                    }
                    saveAllData();
                    renderVolumeList();
                    renderCurrentChapter();
                    renderBooks();
                    alert('分卷已删除');
                }
            };
        })(vol.id, vol.name, v);
        
        container.appendChild(volDiv);
    }
    
        // 初始化拖拽排序
    initVolumeDragAndDrop();
    initChapterDragAndDrop();
    
    // 注意：批量操作按钮已经在 initBookEditor 中通过 addBatchActionButtons() 添加
    // 这里不需要重复添加，否则会重复
    // addBatchActionButtons();  // 注释掉这行
}

// ========== 章节辅助：字数 / 状态灯 / 右键菜单 ==========
// 章节未保存标记（key: 章节 id，value: true 表示有未保存改动）
var chapterDirtyMap = {};

function formatChapterWordCount(content) {
    var text = (content || '').replace(/<[^>]*>/g, '').replace(/\s/g, '');
    if (text.length >= 10000) return (text.length / 10000).toFixed(1) + '万字';
    return text.length + '字';
}

// 只更新某个章节的状态灯，避免整列表重绘
function updateChapterStatusDot(chId) {
    if (chId == null) return;
    var dot = document.querySelector('.chapter-item[data-chapter-id="' + chId + '"] .chapter-status-dot');
    if (!dot) return;
    var dirty = !!chapterDirtyMap[chId];
    dot.classList.toggle('is-dirty', dirty);
    dot.title = dirty ? '未保存' : '已保存';
}

// 章节右键菜单：重命名 / 移动 / 双开 / 删除
function showChapterContextMenu(e, volId, chId) {
    var old = document.getElementById('chapterCtxMenu');
    if (old) old.remove();
    var menu = document.createElement('div');
    menu.id = 'chapterCtxMenu';
    menu.className = 'chapter-ctx-menu';
    var icon = function(name) { return (typeof WPS !== 'undefined' && WPS.icon) ? WPS.icon(name) : ''; };
    menu.innerHTML =
        '<button type="button" data-act="rename">' + icon('square-pen') + '重命名</button>' +
        '<button type="button" data-act="move">' + icon('folder') + '移动</button>' +
        '<button type="button" data-act="dual">' + icon('columns-2') + '双开</button>' +
        '<button type="button" data-act="delete">' + icon('trash-2') + '删除</button>';
    document.body.appendChild(menu);

    // 定位并保证不超出窗口
    var x = e.clientX, y = e.clientY;
    var rect = menu.getBoundingClientRect();
    if (x + rect.width > window.innerWidth - 8) x = window.innerWidth - rect.width - 8;
    if (y + rect.height > window.innerHeight - 8) y = window.innerHeight - rect.height - 8;
    menu.style.left = Math.max(8, x) + 'px';
    menu.style.top = Math.max(8, y) + 'px';

    menu.onclick = function(ev) {
        var btn = ev.target.closest ? ev.target.closest('button[data-act]') : null;
        if (!btn) return;
        // 不能冒泡到 document 的「点外面就关菜单」监听，否则「移动」的二级菜单会被立刻关掉
        ev.stopPropagation();
        var act = btn.getAttribute('data-act');
        if (act === 'move') { renderMoveVolumeMenu(menu, volId, chId); return; }
        menu.remove();
        runChapterMenuAction(act, volId, chId);
    };
    setTimeout(function() {
        document.addEventListener('click', function closeMenu(ev) {
            if (!menu.contains(ev.target)) { menu.remove(); document.removeEventListener('click', closeMenu); }
        });
    }, 10);
}

// 右键菜单「移动」二级菜单：选择目标分卷
function renderMoveVolumeMenu(menu, volId, chId) {
    var book = getCurrentBook();
    if (!book || !book.volumes) { menu.remove(); return; }
    var html = '<div class="chapter-ctx-title">移动到分卷</div>';
    var count = 0;
    for (var i = 0; i < book.volumes.length; i++) {
        var v = book.volumes[i];
        if (v.id == volId) continue;
        count++;
        html += '<button type="button" data-move-to="' + v.id + '">' + escapeHtml(v.name) + '</button>';
    }
    if (!count) html += '<div class="chapter-ctx-empty">没有其他分卷</div>';
    menu.innerHTML = html;
    menu.onclick = function(ev) {
        var btn = ev.target.closest ? ev.target.closest('button[data-move-to]') : null;
        if (!btn) return;
        ev.stopPropagation();
        var targetVolId = btn.getAttribute('data-move-to');
        menu.remove();
        moveChapterToVolume(volId, chId, targetVolId);
    };
}

// 复用列表里已有的重命名/删除逻辑
function runChapterMenuAction(act, volId, chId) {
    if (act === 'dual') {
        // 与工具栏一致：先打开双开小窗，需要整页时在面板上点展开
        openDualSidebar(volId, chId);
        return;
    }
    var row = document.querySelector('.chapter-item[data-chapter-id="' + chId + '"]');
    if (!row) return;
    if (act === 'rename') {
        var renameBtn = row.querySelector('.chapter-rename');
        if (renameBtn) renameBtn.click();
    } else if (act === 'delete') {
        var delBtn = row.querySelector('.delete-chapter');
        if (delBtn) delBtn.click();
    }
}

// 把章节移动到另一个分卷
function moveChapterToVolume(volId, chId, targetVolId) {
    var book = getCurrentBook();
    if (!book || !book.volumes) return;
    var from = null, to = null;
    for (var i = 0; i < book.volumes.length; i++) {
        if (book.volumes[i].id == volId) from = book.volumes[i];
        if (book.volumes[i].id == targetVolId) to = book.volumes[i];
    }
    if (!from || !to || from === to || !from.chapters) return;
    var idx = -1;
    for (var j = 0; j < from.chapters.length; j++) {
        if (from.chapters[j].id == chId) { idx = j; break; }
    }
    if (idx < 0) return;
    var ch = from.chapters.splice(idx, 1)[0];
    if (!to.chapters) to.chapters = [];
    to.chapters.push(ch);
    // 移走的是当前章节时，同步当前上下文
    if (currentChapterId == chId) currentVolumeId = to.id;
    saveAllData();
    renderVolumeList();
    renderCurrentChapter();
    renderBooks();
    if (typeof showContextToast === 'function') showContextToast('已移动到「' + to.name + '」');
}

// 移动分卷
function moveVolume(volId, currentIndex, direction) {
    var book = getCurrentBook();
    if (!book.volumes) return;
    
    var newIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
    if (newIndex < 0 || newIndex >= book.volumes.length) return;
    
    // 交换位置
    var temp = book.volumes[currentIndex];
    book.volumes[currentIndex] = book.volumes[newIndex];
    book.volumes[newIndex] = temp;
    
    saveAllData();
    renderVolumeList();
    renderBooks();
}

// 初始化分卷拖拽排序
function initVolumeDragAndDrop() {
    var volumeItems = document.querySelectorAll('.volume-item');
    var dragSource = null;
    
    volumeItems.forEach(function(item) {
        item.setAttribute('draggable', 'true');
        
        item.addEventListener('dragstart', function(e) {
            dragSource = this;
            this.style.opacity = '0.5';
            e.dataTransfer.setData('text/plain', this.getAttribute('data-vol-id'));
            e.dataTransfer.effectAllowed = 'move';
        });
        
        item.addEventListener('dragend', function(e) {
            this.style.opacity = '1';
            dragSource = null;
        });
        
        item.addEventListener('dragover', function(e) {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            this.style.borderTop = '2px solid #007aff';
        });
        
        item.addEventListener('dragleave', function(e) {
            this.style.borderTop = '';
        });
        
        item.addEventListener('drop', function(e) {
            e.preventDefault();
            this.style.borderTop = '';
            
            if (!dragSource || dragSource === this) return;
            
            var sourceVolId = parseInt(dragSource.getAttribute('data-vol-id'));
            var targetVolId = parseInt(this.getAttribute('data-vol-id'));
            
            var book = getCurrentBook();
            var sourceIndex = book.volumes.findIndex(function(v) { return v.id == sourceVolId; });
            var targetIndex = book.volumes.findIndex(function(v) { return v.id == targetVolId; });
            
            if (sourceIndex === -1 || targetIndex === -1) return;
            
            // 移动分卷
            var temp = book.volumes[sourceIndex];
            book.volumes.splice(sourceIndex, 1);
            book.volumes.splice(targetIndex, 0, temp);
            
            saveAllData();
            renderVolumeList();
            renderBooks();
        });
    });
}

// 移动章节
function moveChapter(volId, chapterId, currentIndex, direction) {
    var book = getCurrentBook();
    var vol = book.volumes.find(function(v) { return v.id == volId; });
    if (!vol || !vol.chapters) return;
    
    var newIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
    if (newIndex < 0 || newIndex >= vol.chapters.length) return;
    
    // 交换位置
    var temp = vol.chapters[currentIndex];
    vol.chapters[currentIndex] = vol.chapters[newIndex];
    vol.chapters[newIndex] = temp;
    
    saveAllData();
    renderVolumeList();
    renderCurrentChapter();
    renderBooks();
}

// 初始化章节拖拽排序
function initChapterDragAndDrop() {
    var chapterItems = document.querySelectorAll('.chapter-item');
    var dragSource = null;
    
    chapterItems.forEach(function(item) {
        item.setAttribute('draggable', 'true');
        
        item.addEventListener('dragstart', function(e) {
            dragSource = this;
            this.style.opacity = '0.5';
            e.dataTransfer.setData('text/plain', this.getAttribute('data-chapter-id'));
            e.dataTransfer.effectAllowed = 'move';
        });
        
        item.addEventListener('dragend', function(e) {
            this.style.opacity = '1';
            dragSource = null;
        });
        
        item.addEventListener('dragover', function(e) {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            this.style.borderTop = '2px solid #007aff';
        });
        
        item.addEventListener('dragleave', function(e) {
            this.style.borderTop = '';
        });
        
        item.addEventListener('drop', function(e) {
            e.preventDefault();
            this.style.borderTop = '';
            
            if (!dragSource || dragSource === this) return;
            
            var sourceVolId = parseInt(dragSource.getAttribute('data-vol-id'));
            var sourceChapterId = parseInt(dragSource.getAttribute('data-chapter-id'));
            var targetVolId = parseInt(this.getAttribute('data-vol-id'));
            var targetChapterId = parseInt(this.getAttribute('data-chapter-id'));
            
            if (sourceVolId !== targetVolId) {
                alert('不能跨分卷拖拽章节');
                return;
            }
            
            var book = getCurrentBook();
            var vol = book.volumes.find(function(v) { return v.id == sourceVolId; });
            if (!vol || !vol.chapters) return;
            
            var sourceIndex = vol.chapters.findIndex(function(c) { return c.id == sourceChapterId; });
            var targetIndex = vol.chapters.findIndex(function(c) { return c.id == targetChapterId; });
            
            if (sourceIndex === -1 || targetIndex === -1) return;
            
            // 移动章节
            var temp = vol.chapters[sourceIndex];
            vol.chapters.splice(sourceIndex, 1);
            vol.chapters.splice(targetIndex, 0, temp);
            
            saveAllData();
            renderVolumeList();
            renderCurrentChapter();
            renderBooks();
        });
    });
}

function bindDeleteChapterEvents() {
    var deleteBtns = document.querySelectorAll('.delete-chapter');
    for (var i = 0; i < deleteBtns.length; i++) {
        deleteBtns[i].onclick = function(e) {
            e.stopPropagation();
            var chapterId = parseInt(this.getAttribute('data-chapter-id'));
            var volId = parseInt(this.getAttribute('data-vol-id'));
            var book = getCurrentBook();
            var vol = book.volumes.find(function(v) { return v.id == volId; });
            if (vol && vol.chapters) {
                var ch = vol.chapters.find(function(c) { return c.id == chapterId; });
                if (ch) {
                    if (vol.chapters.length === 1) { alert('每个分卷至少保留一个章节'); return; }
                    if (confirm('确定删除章节 "' + ch.title + '" 吗？删除后可在回收站恢复')) {
                        moveChapterToTrash(volId, chapterId, ch.title, ch.content);
                        vol.chapters = vol.chapters.filter(function(c) { return c.id !== chapterId; });
                        if (currentChapterId === chapterId && currentVolumeId === volId) {
                            currentChapterId = vol.chapters[0] ? vol.chapters[0].id : null;
                        }
                        saveAllData();
                        renderVolumeList();
                        renderCurrentChapter();
                        renderBooks();
                        alert('已移至回收站');
                    }
                }
            }
        };
    }
}

function showVolumeMenu(volId) {
    var book = getCurrentBook();
    var vol = book.volumes.find(function(v) { return v.id == volId; });
    if (!vol) return;
    var menu = document.createElement('div');
    menu.style.cssText = 'position:fixed;background:#fff;border-radius:8px;padding:4px 0;box-shadow:0 2px 8px rgba(0,0,0,0.15);z-index:1000;min-width:100px;';
    menu.innerHTML = '<button class="rename-vol" style="display:block;width:100%;padding:8px 16px;border:none;background:none;cursor:pointer;">重命名</button><button class="delete-vol" style="display:block;width:100%;padding:8px 16px;border:none;background:none;cursor:pointer;">删除分卷</button>';
    document.body.appendChild(menu);
    var rect = event.target.getBoundingClientRect();
    menu.style.top = rect.bottom + 'px';
    menu.style.left = rect.left + 'px';
    menu.querySelector('.rename-vol').onclick = function() {
        if (vol) { var newName = prompt('请输入新名称', vol.name); if (newName) { vol.name = newName; saveAllData(); renderVolumeList(); renderBooks(); } }
        menu.remove();
    };
    menu.querySelector('.delete-vol').onclick = function() {
        if (book.volumes.length === 1) { alert('至少保留一个分卷'); menu.remove(); return; }
        book.volumes = book.volumes.filter(function(v) { return v.id != volId; });
        if (currentVolumeId == volId) {
            currentVolumeId = book.volumes[0] ? book.volumes[0].id : null;
            currentChapterId = (book.volumes[0] && book.volumes[0].chapters && book.volumes[0].chapters[0]) ? book.volumes[0].chapters[0].id : null;
        }
        saveAllData();
        renderVolumeList();
        renderCurrentChapter();
        renderBooks();
        menu.remove();
    };
    setTimeout(function() {
        document.addEventListener('click', function closeMenu(e) {
            if (!menu.contains(e.target)) { menu.remove(); document.removeEventListener('click', closeMenu); }
        });
    }, 100);
}

function renderCurrentChapter() {
    var ch = getCurrentChapter();
    var titleInput = document.getElementById('chapterTitle');
    var editor = document.getElementById('editor');
    if (!ch) {
        if (titleInput) titleInput.value = '';
        if (editor) editor.innerHTML = '<p>请选择一个章节</p>';
        updateWordCount();
        return;
    }
    if (titleInput) titleInput.value = formatChapterTitle(ch.title || '');
    if (editor) {
        editor.innerHTML = ch.content || '<p></p>';
        // 旧版本标色的底色算错了（一律变成橘色），这里按 data-color 重算一次底色
        if (typeof repairTextMarkerColors === 'function') repairTextMarkerColors(editor);
    }
    updateWordCount();
}

function updateWordCount() {
    var ch = getCurrentChapter();
    var text = ch ? (ch.content || '').replace(/<[^>]*>/g, '') : '';
    var wcSpan = document.getElementById('wordCount');
    if (wcSpan) wcSpan.innerText = text.length;
}

function saveCurrentChapter() {
    var ch = getCurrentChapter();
    if (!ch) return;
    var titleInput = document.getElementById('chapterTitle');
    var editor = document.getElementById('editor');
    if (titleInput) ch.title = formatChapterTitle(titleInput.value);
    if (editor) ch.content = editor.innerHTML;
    ch.updatedTime = new Date().toISOString();
    // 内容已落盘，清除该章节的未保存状态
    chapterDirtyMap[ch.id] = false;
    saveAllData();
    // 记录章节历史版本（供「历史」面板三栏对比）
    if (window.ChapterHistory && ch.content) {
        try { ChapterHistory.record(currentBookId, ch.id, ch.content, ch.title); } catch (err) {}
    }
    renderVolumeList();
    updateWordCount();
    renderBooks();
    var statusSpan = document.getElementById('saveStatus');
    if (statusSpan) { statusSpan.textContent = '已保存'; setSaveDotState(false); setTimeout(function() { if (statusSpan.textContent === '已保存') statusSpan.textContent = '已同步'; }, 2000); }
}

function bindEditorEvents() {
    var addVolumeBtn = document.getElementById('addVolumeBtn');
    var addChapterBtn = document.getElementById('addChapterBtn');
    var titleInput = document.getElementById('chapterTitle');
    var editor = document.getElementById('editor');
    if (addVolumeBtn) {
        addVolumeBtn.onclick = function() {
            var book = getCurrentBook();
            var newNumber = (book.volumes ? book.volumes.length : 0) + 1;
            var newVol = new Volume(Date.now(), '第' + numberToChinese(newNumber) + '卷', [new Chapter(Date.now(), '第1章', '<p></p>')]);
            if (!book.volumes) book.volumes = [];
            book.volumes.push(newVol);
            currentVolumeId = newVol.id;
            currentChapterId = newVol.chapters[0].id;
            saveAllData();
            renderVolumeList();
            renderCurrentChapter();
            renderBooks();
        };
    }
    if (addChapterBtn) {
        addChapterBtn.onclick = function() {
            var vol = getCurrentVolume();
            if (!vol) { alert('请先创建分卷'); return; }
            var newNumber = (vol.chapters ? vol.chapters.length : 0) + 1;
            var newCh = new Chapter(Date.now(), '第' + newNumber + '章', '<p></p>');
            if (!vol.chapters) vol.chapters = [];
            vol.chapters.push(newCh);
            currentChapterId = newCh.id;
            saveAllData();
            renderVolumeList();
            renderCurrentChapter();
            renderBooks();
        };
    }
    if (titleInput) titleInput.oninput = function() { saveCurrentChapter(); };
    if (editor) {
        editor.oninput = function() {
            updateWordCount();
            clearTimeout(autoSaveTimer);
            autoSaveTimer = setTimeout(saveCurrentChapter, 1000);
        };
    }
}

// ========== 章节搜索功能 ==========
function initChapterSearch() {
    var searchInput = document.getElementById('chapterSearchInput');
    if (!searchInput) return;
    
    searchInput.oninput = function() {
        var keyword = this.value.trim().toLowerCase();
        var chapterItems = document.querySelectorAll('.chapter-item');
        var volumeItems = document.querySelectorAll('.volume-item');
        
        if (!keyword) {
            // 显示所有章节和分卷
            chapterItems.forEach(function(item) {
                item.style.display = '';
            });
            volumeItems.forEach(function(item) {
                item.style.display = '';
                // 展开所有分卷
                var chapterList = item.querySelector('.chapter-list');
                if (chapterList) chapterList.style.display = 'block';
            });
            return;
        }
        
        // 遍历所有章节，检查是否匹配
        var matchedChapterIds = [];
        chapterItems.forEach(function(item) {
            var titleEl = item.querySelector('.chapter-title');
            var title = titleEl ? titleEl.textContent.toLowerCase() : '';
            var isMatch = title.indexOf(keyword) !== -1;
            
            if (isMatch) {
                item.style.display = '';
                var chapterId = item.getAttribute('data-chapter-id');
                if (chapterId) matchedChapterIds.push(chapterId);
            } else {
                item.style.display = 'none';
            }
        });
        
        // 处理分卷显示：如果分卷下有匹配的章节，显示该分卷
        volumeItems.forEach(function(item) {
            var hasMatch = false;
            var chapters = item.querySelectorAll('.chapter-item');
            chapters.forEach(function(ch) {
                if (ch.style.display !== 'none') {
                    hasMatch = true;
                }
            });
            
            if (hasMatch) {
                item.style.display = '';
                // 展开匹配的分卷
                var chapterList = item.querySelector('.chapter-list');
                if (chapterList) chapterList.style.display = 'block';
            } else {
                item.style.display = 'none';
            }
        });
    };
    
    // 搜索框获得焦点时自动清空提示
    searchInput.onfocus = function() {
        if (this.value === '') {
            this.placeholder = '输入章节名搜索...';
        }
    };
    searchInput.onblur = function() {
        if (this.value === '') {
            this.placeholder = '搜索章节...';
        }
    };
    
    // 键盘快捷键：Ctrl+F 聚焦搜索框
    document.addEventListener('keydown', function(e) {
        if ((e.ctrlKey || e.metaKey) && e.key === 'f') {
            // 检查是否在书籍编辑页面
            var activePage = document.querySelector('.page.active');
            if (activePage && activePage.getAttribute('data-page') && activePage.getAttribute('data-page').indexOf('book_') === 0) {
                e.preventDefault();
                if (searchInput) {
                    searchInput.focus();
                    searchInput.select();
                }
            }
        }
        // ESC 键清空搜索
        if (e.key === 'Escape' && document.activeElement === searchInput) {
            searchInput.value = '';
            searchInput.oninput();
            searchInput.blur();
        }
    });
}

// 在 initBookEditor 函数中调用
// 在 bindEditorEvents(); 之后添加
initChapterSearch();

function initRightSidebar() {
    // 右侧工具栏已经包含在 renderBookEditor() 的模板里，这里只做存在性检查。
    // 旧版本会在这里再插入一份 #rightSidebar，导致重复 id 与两套工具图标。
    if (!document.getElementById('rightSidebar')) {
        console.warn('右侧工具栏未找到，请检查 renderBookEditor 模板');
    }
}

var chapterTrash = [];

function loadChapterTrash() {
    var saved = localStorage.getItem('chapter_trash');
    if (saved) { try { chapterTrash = JSON.parse(saved); } catch(e) {} }
    if (!chapterTrash) chapterTrash = [];
}

function saveChapterTrash() {
    localStorage.setItem('chapter_trash', JSON.stringify(chapterTrash));
}

function moveChapterToTrash(volId, chapterId, chapterTitle, chapterContent) {
    chapterTrash.unshift({ id: Date.now(), volId: volId, chapterId: chapterId, title: chapterTitle, content: chapterContent, deletedTime: new Date().toLocaleString() });
    if (chapterTrash.length > 50) chapterTrash.pop();
    saveChapterTrash();
}

function restoreChapterFromTrash(trashId) {
    var item = chapterTrash.find(function(t) { return t.id === trashId; });
    if (item) {
        var book = getCurrentBook();
        var vol = book.volumes.find(function(v) { return v.id == item.volId; });
        if (vol) {
            var newChapter = new Chapter(item.chapterId, item.title, item.content);
            if (!vol.chapters) vol.chapters = [];
            vol.chapters.push(newChapter);
            saveAllData();
            renderVolumeList();
            renderCurrentChapter();
        }
        chapterTrash = chapterTrash.filter(function(t) { return t.id !== trashId; });
        saveChapterTrash();
        if (typeof renderTrashPanel === 'function') renderTrashPanel();
        alert('已恢复章节: ' + item.title);
    }
}

function permanentDeleteChapter(trashId) {
    chapterTrash = chapterTrash.filter(function(t) { return t.id !== trashId; });
    saveChapterTrash();
    if (typeof renderTrashPanel === 'function') renderTrashPanel();
}

function openTrashPanel() {
    var panel = document.getElementById('chapterTrashPanel');
    if (panel) {
        panel.classList.toggle('open');
        if (panel.classList.contains('open')) {
            positionChapterTrashPanel(panel);
            renderTrashPanel();
        }
        return;
    }
    // 左边预览正文、右边删除列表；面板加宽才能放下预览
    var html = '<div id="chapterTrashPanel" class="right-slide-panel" style="width:640px;">' +
        '<div class="right-slide-panel-header"><h3>章节回收站</h3><button class="right-slide-panel-close" onclick="document.getElementById(\'chapterTrashPanel\').classList.remove(\'open\')">✕</button></div>' +
        '<div class="right-slide-panel-content" style="display:flex;gap:0;padding:0;overflow:hidden;">' +
        '<div id="trashPreview" style="flex:1;min-width:0;overflow-y:auto;padding:16px 20px;"></div>' +
        '<div id="trashContentList" style="width:280px;flex:0 0 280px;overflow-y:auto;border-left:1px solid var(--border-color, rgba(0,0,0,0.08));"><div style="text-align:center; color:#888; padding:20px;">暂无删除的章节</div></div>' +
        '</div></div>';
    document.body.insertAdjacentHTML('beforeend', html);
    panel = document.getElementById('chapterTrashPanel');
    positionChapterTrashPanel(panel);
    renderTrashPanel();
    panel.classList.add('open');
}

// 章节回收站：上沿贴住工具栏下沿，下沿贴住窗口底部
function positionChapterTrashPanel(panel) {
    if (!panel) return;
    var bottom = 0;
    var tabs = document.querySelector('.tabs-container');
    if (tabs) bottom = Math.max(bottom, tabs.getBoundingClientRect().bottom);
    var toolbar = document.getElementById('mainToolbar');
    // offsetParent 为 null 表示工具栏当前是隐藏的
    if (toolbar && toolbar.offsetParent !== null) {
        bottom = Math.max(bottom, toolbar.getBoundingClientRect().bottom);
    }
    var topPos = bottom > 0 ? Math.round(bottom) : 80;
    panel.style.top = topPos + 'px';
    panel.style.height = 'calc(100vh - ' + topPos + 'px)';
}

// 回收站左侧预览：点右侧列表任意一条，这里显示它的正文
function renderTrashPreview(trashId) {
    var box = document.getElementById('trashPreview');
    if (!box) return;
    var item = null;
    for (var i = 0; i < chapterTrash.length; i++) {
        if (chapterTrash[i].id === trashId) { item = chapterTrash[i]; break; }
    }
    if (!item) {
        box.innerHTML = '<div style="height:100%;display:flex;align-items:center;justify-content:center;color:#999;font-size:13px;text-align:center;line-height:1.9;">点击右侧的章节<br>在这里预览内容</div>';
        return;
    }
    var plain = String(item.content || '').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ');
    box.innerHTML = '<div style="font-size:16px;font-weight:600;margin-bottom:6px;">' + escapeHtml(item.title) + '</div>' +
        '<div style="font-size:11.5px;color:#888;margin-bottom:16px;">删除于 ' + item.deletedTime + ' · ' + plain.replace(/\s/g, '').length + ' 字</div>' +
        '<div style="font-size:14px;line-height:1.9;word-break:break-word;">' +
        (item.content ? item.content : '<span style="color:#999;">（这一章没有内容）</span>') + '</div>';
}

function renderTrashPanel() {
    var container = document.getElementById('trashContentList');
    if (!container) return;
    if (chapterTrash.length === 0) {
        container.innerHTML = '<div style="text-align:center; color:#888; padding:20px;">暂无删除的章节</div>';
        renderTrashPreview(null);
        return;
    }
    var html = '';
    for (var i = 0; i < chapterTrash.length; i++) {
        var item = chapterTrash[i];
        html += '<div class="chapter-trash-item" data-id="' + item.id + '" style="flex-direction:column;align-items:stretch;gap:6px;">' +
            '<div><div class="chapter-trash-title">' + escapeHtml(item.title) + '</div><div class="chapter-trash-time">删除于: ' + item.deletedTime + '</div></div>' +
            '<div style="display:flex;gap:6px;justify-content:flex-end;align-items:center;">' +
            '<button class="restore-chapter-btn" data-id="' + item.id + '">恢复</button>' +
            '<button class="delete-chapter-permanent-btn" data-id="' + item.id + '">永久删除</button></div>' +
            '</div>';
    }
    container.innerHTML = html;

    // 点某一条 → 高亮并在左侧预览
    var rows = container.querySelectorAll('.chapter-trash-item');
    for (var r = 0; r < rows.length; r++) {
        rows[r].onclick = function() {
            var id = parseInt(this.getAttribute('data-id'));
            var all = container.querySelectorAll('.chapter-trash-item');
            for (var j = 0; j < all.length; j++) {
                all[j].classList.toggle('is-active', all[j] === this);
            }
            renderTrashPreview(id);
        };
    }
    if (rows.length) {
        rows[0].classList.add('is-active');
        renderTrashPreview(chapterTrash[0].id);
    }

    var restoreBtns = container.querySelectorAll('.restore-chapter-btn');
    for (var i = 0; i < restoreBtns.length; i++) {
        restoreBtns[i].onclick = function(e) {
            e.stopPropagation();
            var id = parseInt(this.getAttribute('data-id'));
            restoreChapterFromTrash(id);
        };
    }
    var deleteBtns = container.querySelectorAll('.delete-chapter-permanent-btn');
    for (var i = 0; i < deleteBtns.length; i++) {
        deleteBtns[i].onclick = function(e) {
            e.stopPropagation();
            if (confirm('永久删除后无法恢复，确定吗？')) {
                var id = parseInt(this.getAttribute('data-id'));
                permanentDeleteChapter(id);
            }
        };
    }
}

loadChapterTrash();
window.saveCurrentChapter = saveCurrentChapter;
window.openBookTab = openBookTab;

// 确保右侧边栏只在书籍编辑页面显示，并且和编辑器拼接
function ensureRightSidebarPosition() {
    var rightSidebar = document.getElementById('rightSidebar');
    var detailEditor = document.querySelector('.detail-editor');
    var detailMain = document.querySelector('.detail-main');
    
    if (!rightSidebar || !detailMain) return;
    
    // 检查右侧边栏是否已经在 detail-main 内部
    if (rightSidebar.parentElement !== detailMain) {
        // 将右侧边栏移动到 detail-main 内部，放在 detail-editor 后面
        detailMain.appendChild(rightSidebar);
    }
    
    // 确保样式正确
    rightSidebar.style.display = 'flex';
}

// 重写 initRightSidebar 函数
var originalInitRightSidebar = initRightSidebar;
initRightSidebar = function() {
    if (document.getElementById('rightSidebar')) return;
    originalInitRightSidebar();
    setTimeout(ensureRightSidebarPosition, 100);
};
// ========== 状态栏功能 ==========

// 更新时间显示
function updateTimeDisplay() {
    var timeSpan = document.getElementById('currentTime');
    if (timeSpan) {
        var now = new Date();
        var year = now.getFullYear();
        var month = now.getMonth() + 1;
        var day = now.getDate();
        var hours = now.getHours().toString().padStart(2, '0');
        var minutes = now.getMinutes().toString().padStart(2, '0');
        var seconds = now.getSeconds().toString().padStart(2, '0');
        var timeStr = year + '年 ' + month + '月 ' + day + '日  ' + hours + ':' + minutes + ':' + seconds;
        timeSpan.textContent = timeStr;
    }
}

// 备份状态：右上角小圆点（红色闪烁=有改动没备份，绿色常亮=已备份）
function setBackupDotState(notBackedUp) {
    var dot = document.getElementById('backupStatusDot');
    if (!dot) return;
    if (notBackedUp) {
        dot.classList.add('is-unsaved');
        dot.title = '未备份';
    } else {
        dot.classList.remove('is-unsaved');
        dot.title = '已备份';
    }
}

// 更新备份状态显示
function updateBackupStatus(message, isSuccess) {
    var backupSpan = document.getElementById('backupStatus');
    if (backupSpan) {
        backupSpan.textContent = message || (isSuccess ? '已备份' : '备份失败');
        backupSpan.style.color = isSuccess ? '#28a745' : '#dc3545';
    }
    setBackupDotState(!isSuccess);
}

// 更新保存状态显示
function updateSaveStatus(message, isAuto) {
    var saveSpan = document.getElementById('saveStatus');
    if (saveSpan) {
        saveSpan.textContent = message || (isAuto ? '自动保存中...' : '已保存');
        setSaveDotState(!message || message.indexOf('保存中') !== -1 || message.indexOf('未保存') !== -1);
        if (!isAuto) {
            setTimeout(function() {
                if (saveSpan && saveSpan.textContent.indexOf('已保存') !== -1) {
                    saveSpan.textContent = '已同步';
                }
            }, 2000);
        }
    }
}

// 未保存提示
var hasUnsavedChanges = false;
function markUnsaved() {
    hasUnsavedChanges = true;
    // 记录当前章节未保存，状态灯转红闪烁
    var ch = (typeof getCurrentChapter === 'function') ? getCurrentChapter() : null;
    if (ch) {
        chapterDirtyMap[ch.id] = true;
        updateChapterStatusDot(ch.id);
    }
    var saveSpan = document.getElementById('saveStatus');
    if (saveSpan) {
        saveSpan.textContent = '未保存';
        saveSpan.style.color = '#ff9800';
    }
    setSaveDotState(true);
    // 有新改动，说明当前内容还没进备份，圆点转红闪烁
    setBackupDotState(true);
}

// 状态栏右键的上方小圆点：绿灯常亮=已保存，红灯闪烁=未保存
function setSaveDotState(unsaved) {
    var dot = document.getElementById('saveStatusDot');
    if (!dot) return;
    if (unsaved) {
        dot.classList.add('is-unsaved');
        dot.title = '未保存';
    } else {
        dot.classList.remove('is-unsaved');
        dot.title = '已保存';
    }
}

function clearUnsavedMark() {
    hasUnsavedChanges = false;
    var ch = (typeof getCurrentChapter === 'function') ? getCurrentChapter() : null;
    if (ch) {
        chapterDirtyMap[ch.id] = false;
        updateChapterStatusDot(ch.id);
    }
    var saveSpan = document.getElementById('saveStatus');
    if (saveSpan) {
        saveSpan.textContent = '已保存';
        saveSpan.style.color = '';
    }
    setSaveDotState(false);
}

// 修改 saveCurrentChapter 函数，添加标记清除
var originalSaveCurrentChapter = saveCurrentChapter;
if (originalSaveCurrentChapter) {
    saveCurrentChapter = function() {
        originalSaveCurrentChapter();
        clearUnsavedMark();
        updateSaveStatus('✅ 已保存', false);
    };
}

// 启动定时器
function startStatusBarTimers() {
    // 每秒更新时间
    setInterval(updateTimeDisplay, 1000);

    // 备份圆点：上次备份过就是绿的，从没备份过就是红的
    setBackupDotState(!localStorage.getItem('last_backup_time'));

    // 监听编辑器输入事件，标记未保存
    var editor = document.getElementById('editor');
    if (editor) {
        editor.addEventListener('input', function() {
            // 回车把 <br> 塞进标色范围时，立刻把换行拆到标色外面（新行不带颜色）
            if (typeof splitMarkerAtLineBreak === 'function') splitMarkerAtLineBreak(editor);
            markUnsaved();
        });
    }
}
// ========== 书籍编辑面板 ==========
var currentEditBookId = null;

function openBookEditPanel(bookId) {
    currentEditBookId = bookId;
    var book = getBookById(bookId);
    if (!book) return;
    
    var panel = document.getElementById('bookEditSlidePanel');
    if (!panel) {
        var html = '<div id="bookEditSlidePanel" class="right-slide-panel" style="position:fixed; right:0; top:0; width:360px; height:100vh; border-radius:0; background:rgba(255,255,255,0.95); backdrop-filter:blur(8px); box-shadow:-2px 0 12px rgba(0,0,0,0.15); transform:translateX(100%); transition:transform 0.3s ease; z-index:1000; display:flex; flex-direction:column;">' +
            '<div class="right-slide-panel-header" style="display:flex; justify-content:space-between; align-items:center; padding:16px; border-bottom:1px solid rgba(0,0,0,0.1);">' +
            '<h3 style="margin:0;">编辑书籍</h3>' +
            '<button class="right-slide-panel-close" style="background:none; border:none; font-size:20px; cursor:pointer;">✕</button>' +
            '</div>' +
            '<div class="right-slide-panel-content" style="flex:1; overflow-y:auto; padding:20px;">' +
            '<input type="text" id="editBookName" placeholder="书籍名称" style="width:100%; padding:12px; margin-bottom:16px; border:1px solid #ddd; border-radius:8px; box-sizing:border-box;">' +
            '<textarea id="editBookDesc" rows="4" placeholder="书籍简介" style="width:100%; padding:12px; margin-bottom:16px; border:1px solid #ddd; border-radius:8px; resize:vertical; box-sizing:border-box;"></textarea>' +
            '<div style="margin-bottom:16px;">' +
'<label style="display:block; margin-bottom:8px;">书籍封面</label>' +
'<input type="file" id="editBookCover" accept="image/*" class="cover-file-input">' +
'<label for="editBookCover" class="cover-upload-box"><span class="cover-upload-plus">+</span><span class="cover-upload-text" id="editBookCoverLabel">上传封面</span></label>' +
'<div style="display:flex; gap:8px; margin-bottom:8px;">' +
'<button id="deleteCoverBtn" style="flex:1; padding:6px; background:#dc3545; color:white; border:none; border-radius:6px; cursor:pointer;">🗑️ 删除封面</button>' +
'</div>' +
'<div id="editBookCoverPreview" style="width:100%; height:120px; background:#f5f5f5; border-radius:8px; background-size:cover; background-position:center; border:1px solid #ddd;"></div>' +
'</div>' +
            '<button id="saveBookEditBtn" class="btn-primary" style="width:100%; padding:12px; margin-bottom:12px; background:#9b784e; color:white; border:none; border-radius:8px; cursor:pointer;">保存修改</button>' +
            '<button id="deleteBookEditBtn" class="btn-danger" style="width:100%; padding:12px; background:#dc3545; color:white; border:none; border-radius:8px; cursor:pointer;">删除书籍</button>' +
            '</div>' +
            '</div>';
        document.body.insertAdjacentHTML('beforeend', html);
        panel = document.getElementById('bookEditSlidePanel');
        
        document.querySelector('#bookEditSlidePanel .right-slide-panel-close').onclick = function() { closeBookEditPanel(); };
        document.getElementById('saveBookEditBtn').onclick = saveBookEdit;
        document.getElementById('deleteBookEditBtn').onclick = deleteBookFromEdit;
        document.getElementById('editBookCover').onchange = function(e) {
            var file = e.target.files[0];
            var label = document.getElementById('editBookCoverLabel');
            if (label) label.textContent = file ? file.name : '上传封面';
            if (file) {
                var reader = new FileReader();
                reader.onload = function(ev) {
                    document.getElementById('editBookCoverPreview').style.backgroundImage = 'url(' + ev.target.result + ')';
                };
                reader.readAsDataURL(file);
            }
        };
    }
    
    // 填充数据
    document.getElementById('editBookName').value = book.title || '';
    document.getElementById('editBookDesc').value = book.desc || '';
    if (book.cover) {
        document.getElementById('editBookCoverPreview').style.backgroundImage = 'url(' + book.cover + ')';
    } else {
        document.getElementById('editBookCoverPreview').style.backgroundImage = '';
    }
    document.getElementById('editBookCover').value = '';
    var editCoverLabel = document.getElementById('editBookCoverLabel');
    if (editCoverLabel) editCoverLabel.textContent = '上传封面';
    // 删除封面按钮事件
    var deleteCoverBtn = document.getElementById('deleteCoverBtn');
    if (deleteCoverBtn) {
        // 移除旧事件避免重复
        var newDeleteBtn = deleteCoverBtn.cloneNode(true);
        deleteCoverBtn.parentNode.replaceChild(newDeleteBtn, deleteCoverBtn);
        deleteCoverBtn = newDeleteBtn;
        
        deleteCoverBtn.onclick = function(e) {
            e.preventDefault();
            e.stopPropagation();
            if (confirm('确定要删除书籍封面吗？')) {
                book.cover = null;
                document.getElementById('editBookCoverPreview').style.backgroundImage = '';
                // 立即保存
                saveAllData();
                renderBooks();
                // 更新标签页标题（如果需要）
                var tabId = 'book_' + bookId;
                for (var i = 0; i < openTabs.length; i++) {
                    if (openTabs[i].id === tabId) {
                        openTabs[i].title = book.title;
                        renderTabs();
                        break;
                    }
                }
                alert('封面已删除');
            }
        };
    }
    panel.classList.add('open');
    panel.style.transform = 'translateX(0)';
}

function closeBookEditPanel() {
    var panel = document.getElementById('bookEditSlidePanel');
    if (panel) {
        panel.style.transform = 'translateX(100%)';
        setTimeout(function() {
            panel.classList.remove('open');
        }, 300);
    }
    currentEditBookId = null;
}

function saveBookEdit() {
    var book = getBookById(currentEditBookId);
    if (!book) return;
    
    var newName = document.getElementById('editBookName').value.trim();
    if (!newName) { alert('请输入书籍名称'); return; }
    var newDesc = document.getElementById('editBookDesc').value;
    var coverFile = document.getElementById('editBookCover').files[0];
    
    // 使用压缩函数
    compressAndSaveBook(currentEditBookId, newName, newDesc, coverFile);
}

function saveBookWithCover(bookId, name, desc, coverDataUrl) {
    var book = getBookById(bookId);
    if (!book) return;
    
    book.title = name;
    book.desc = desc;
    if (coverDataUrl) {
        book.cover = coverDataUrl;
    }
    
    saveAllData();
    renderBooks();
    
    // 更新标签页标题
    var tabId = 'book_' + bookId;
    for (var i = 0; i < openTabs.length; i++) {
        if (openTabs[i].id === tabId) {
            openTabs[i].title = name;
            renderTabs();
            break;
        }
    }
    
    closeBookEditPanel();
    alert('书籍已更新');
}

function deleteBookFromEdit() {
    if (confirm('确定要删除这本书吗？书籍将移入回收站')) {
        var book = getBookById(currentEditBookId);
        if (book) {
            moveToTrash(book);
            books = books.filter(function(b) { return b.id !== currentEditBookId; });
            saveAllData();
            renderBooks();
            var tabId = 'book_' + currentEditBookId;
            for (var i = 0; i < openTabs.length; i++) {
                if (openTabs[i].id === tabId) {
                    closeTab(tabId);
                    break;
                }
            }
            closeBookEditPanel();
            alert('书籍已移入回收站');
        }
    }
}

// ========== 历史记录功能 ==========

var historyRecords = [];        // 历史记录数组
var historyIndex = -1;          // 当前所在位置
var maxHistorySize = 50;        // 最大历史记录数
var isUndoRedoAction = false;   // 防止操作时重复记录

// 历史记录类型
var HistoryTypes = {
    EDIT: 'edit',           // 编辑内容
    FORMAT: 'format',       // 排版
    CLEAN: 'clean',         // 清理
    SAVE: 'save',           // 保存
    DELETE_CHAPTER: 'delete_chapter',  // 删除章节
    ADD_CHAPTER: 'add_chapter',        // 添加章节
    RENAME_CHAPTER: 'rename_chapter',  // 重命名章节
    DELETE_VOLUME: 'delete_volume',    // 删除分卷
    ADD_VOLUME: 'add_volume',          // 添加分卷
    RENAME_VOLUME: 'rename_volume'     // 重命名分卷
};

// 添加历史记录
function addHistoryRecord(type, description, data) {
    if (isUndoRedoAction) return;
    
    // 如果当前不在最新位置，删除后面的记录
    if (historyIndex < historyRecords.length - 1) {
        historyRecords = historyRecords.slice(0, historyIndex + 1);
    }
    
    var record = {
        id: Date.now(),
        type: type,
        description: description,
        data: data ? JSON.parse(JSON.stringify(data)) : null,
        timestamp: new Date().toLocaleString(),
        bookId: currentBookId,
        chapterId: currentChapterId,
        volumeId: currentVolumeId
    };
    
    historyRecords.push(record);
    
    // 限制记录数量
    if (historyRecords.length > maxHistorySize) {
        historyRecords.shift();
    }
    
    historyIndex = historyRecords.length - 1;
    
    // 更新历史面板
    renderHistoryList();
    
    // 保存到 localStorage
    saveHistoryToLocal();
}

// 撤销
function undo() {
    if (historyIndex <= 0) {
        alert('没有可以撤销的操作');
        return;
    }
    
    isUndoRedoAction = true;
    historyIndex--;
    restoreFromHistory(historyRecords[historyIndex]);
    isUndoRedoAction = false;
    
    renderHistoryList();
}

// 恢复
function redo() {
    if (historyIndex >= historyRecords.length - 1) {
        alert('没有可以恢复的操作');
        return;
    }
    
    isUndoRedoAction = true;
    historyIndex++;
    restoreFromHistory(historyRecords[historyIndex]);
    isUndoRedoAction = false;
    
    renderHistoryList();
}

// 从历史记录恢复
function restoreFromHistory(record) {
    if (!record) return;
    
    var editor = document.getElementById('editor');
    var titleInput = document.getElementById('chapterTitle');
    
    switch (record.type) {
        case HistoryTypes.EDIT:
        case HistoryTypes.FORMAT:
        case HistoryTypes.CLEAN:
            if (editor && record.data && record.data.content !== undefined) {
                editor.innerHTML = record.data.content;
                if (titleInput && record.data.title) {
                    titleInput.value = record.data.title;
                }
                if (typeof saveCurrentChapter === 'function') {
                    saveCurrentChapter();
                }
            }
            break;
        case HistoryTypes.SAVE:
            // 保存操作通常不需要恢复
            break;
        default:
            // 其他操作需要重新加载书籍数据
            if (typeof renderVolumeList === 'function') {
                renderVolumeList();
            }
            if (typeof renderCurrentChapter === 'function') {
                renderCurrentChapter();
            }
            break;
    }
    
    // 更新字数统计
    if (typeof updateWordCount === 'function') {
        updateWordCount();
    }
}

// 清空历史记录
function clearHistory() {
    if (confirm('确定清空所有历史记录吗？')) {
        historyRecords = [];
        historyIndex = -1;
        renderHistoryList();
        saveHistoryToLocal();
        alert('历史记录已清空');
    }
}

// 保存历史记录到 localStorage
function saveHistoryToLocal() {
    var toSave = {
        records: historyRecords,
        index: historyIndex,
        bookId: currentBookId
    };
    localStorage.setItem('history_records_' + currentBookId, JSON.stringify(toSave));
}

// 加载历史记录
function loadHistoryFromLocal() {
    var saved = localStorage.getItem('history_records_' + currentBookId);
    if (saved) {
        try {
            var data = JSON.parse(saved);
            historyRecords = data.records || [];
            historyIndex = data.index !== undefined ? data.index : (historyRecords.length - 1);
            renderHistoryList();
        } catch(e) {
            console.error('加载历史记录失败', e);
        }
    }
}

// 渲染历史面板
function renderHistoryList() {
    var container = document.getElementById('historyList');
    if (!container) return;
    
    if (historyRecords.length === 0) {
        container.innerHTML = '<div style="text-align:center; padding:40px; color:#888;">暂无历史记录<br><span style="font-size:12px;">排版、编辑、保存等操作会被记录</span></div>';
        return;
    }
    
    var html = '';
    for (var i = historyRecords.length - 1; i >= 0; i--) {
        var record = historyRecords[i];
        var isCurrent = (i === historyIndex);
        var icon = getHistoryIcon(record.type);
        
        html += '<div class="history-item' + (isCurrent ? ' history-current' : '') + '" data-index="' + i + '" style="' +
            'padding: 12px; ' +
            'margin: 8px 0; ' +
            'background: ' + (isCurrent ? 'rgba(0,122,255,0.1)' : 'rgba(255,255,255,0.8)') + '; ' +
            'border-radius: 12px; ' +
            'cursor: pointer; ' +
            'transition: all 0.2s; ' +
            '">' +
            '<div style="display: flex; align-items: center; gap: 8px; margin-bottom: 4px;">' +
            '<span style="font-size: 16px;">' + icon + '</span>' +
            '<span style="font-weight: 500; flex:1;">' + escapeHtml(record.description) + '</span>' +
            '<span style="font-size: 10px; color: #888;">' + record.timestamp + '</span>' +
            '</div>' +
            '<div style="font-size: 11px; color: #666; word-break: break-all;">' + 
            (record.data && record.data.preview ? escapeHtml(record.data.preview.substring(0, 50)) : '') + 
            '</div>' +
            '</div>';
    }
    container.innerHTML = html;
    
    // 绑定点击事件
    var items = container.querySelectorAll('.history-item');
    for (var i = 0; i < items.length; i++) {
        items[i].onclick = (function(idx) {
            return function() {
                var targetIndex = parseInt(this.getAttribute('data-index'));
                if (targetIndex !== historyIndex) {
                    if (confirm('恢复到这条记录？当前未保存的更改可能会丢失。')) {
                        historyIndex = targetIndex;
                        restoreFromHistory(historyRecords[historyIndex]);
                        renderHistoryList();
                        saveHistoryToLocal();
                    }
                }
            };
        })(i);
    }
}

function getHistoryIcon(type) {
    var icons = {
        'edit': '✏️',
        'format': '🧾',
        'clean': '🗑️',
        'save': '💾',
        'delete_chapter': '❌',
        'add_chapter': '➕',
        'rename_chapter': '📝',
        'delete_volume': '📂❌',
        'add_volume': '📂➕',
        'rename_volume': '📂✏️'
    };
    return icons[type] || '📋';
}

// 初始化历史面板
function initHistoryPanel() {
    var historyIcon = document.querySelector('.icon-sidebar-item[data-target="history"]');
    if (!historyIcon) return;
    
    historyIcon.onclick = function() {
        // 隐藏书库面板（同一位置只显示一个面板）
        var librarySidebar = document.getElementById('librarySidebar');
        if (librarySidebar && librarySidebar.style.display === 'flex') {
            librarySidebar.style.display = 'none';
        }
        toggleHistoryPanel();
    };
    
    // 创建历史面板
    createHistoryPanel();
    
    // 加载历史记录
    loadHistoryFromLocal();
    
    // 监听编辑器内容变化（自动记录编辑）
    var editor = document.getElementById('editor');
    var titleInput = document.getElementById('chapterTitle');
    var lastContent = '';
    var lastTitle = '';
    var saveTimer = null;
    
    if (editor) {
        editor.addEventListener('input', function() {
            if (saveTimer) clearTimeout(saveTimer);
            saveTimer = setTimeout(function() {
                var currentContent = editor.innerHTML;
                var currentTitle = titleInput ? titleInput.value : '';
                if (currentContent !== lastContent || currentTitle !== lastTitle) {
                    addHistoryRecord(HistoryTypes.EDIT, '编辑内容', {
                        content: lastContent,
                        title: lastTitle,
                        preview: currentContent.substring(0, 100)
                    });
                    lastContent = currentContent;
                    lastTitle = currentTitle;
                }
            }, 3000);
        });
    }
}

// 创建历史面板
function createHistoryPanel() {
    // 检查是否已存在
    if (document.getElementById('historySidebar')) return;
    
    var detailMain = document.querySelector('.detail-main');
    if (!detailMain) return;
    
    var historyPanel = document.createElement('div');
    historyPanel.id = 'historySidebar';
    historyPanel.className = 'history-sidebar';
    historyPanel.style.cssText = 'width: 0; min-width: 0; max-width: 400px; background: rgba(255,255,255,0.95); backdrop-filter: blur(8px); border-right: 1px solid rgba(0,0,0,0.08); display: none; flex-direction: column; flex-shrink: 0; position: relative; overflow: visible; transition: width 0.2s ease;';
    
    historyPanel.innerHTML = 
        '<div class="history-sidebar-header" style="display: flex; justify-content: space-between; align-items: center; padding: 12px 16px; background: rgba(0,0,0,0.03); border-bottom: 1px solid rgba(0,0,0,0.08);">' +
        '<span style="font-weight: 600;">⏱️ 历史记录</span>' +
        '<div style="display: flex; gap: 8px;">' +
        '<button id="undoBtn" title="撤销 (Ctrl+Z)" style="background: none; border: none; cursor: pointer; font-size: 16px; padding: 4px 8px;">↩️</button>' +
        '<button id="redoBtn" title="恢复 (Ctrl+Y)" style="background: none; border: none; cursor: pointer; font-size: 16px; padding: 4px 8px;">↪️</button>' +
        '<button id="clearHistoryBtn" title="清空历史" style="background: none; border: none; cursor: pointer; font-size: 16px; padding: 4px 8px;">🗑️</button>' +
        '<button class="history-close-btn" style="background: none; border: none; cursor: pointer; font-size: 16px; padding: 4px 8px;">✕</button>' +
        '</div>' +
        '</div>' +
        '<div id="historyList" class="history-sidebar-content" style="flex: 1; overflow-y: auto; padding: 12px;"></div>';
    
    // 插入到编辑器左侧
    var iconSidebar = document.querySelector('.icon-sidebar');
    if (iconSidebar && iconSidebar.nextSibling) {
        detailMain.insertBefore(historyPanel, iconSidebar.nextSibling);
    } else {
        detailMain.insertBefore(historyPanel, detailMain.firstChild);
    }
    
    // 添加拖动条
    addHistoryResizeHandle();
    
    // 绑定按钮事件
    document.getElementById('undoBtn').onclick = undo;
    document.getElementById('redoBtn').onclick = redo;
    document.getElementById('clearHistoryBtn').onclick = clearHistory;
    var historyCloseBtn = document.querySelector('.history-close-btn');
    if (historyCloseBtn) historyCloseBtn.onclick = closeHistoryPanel;
    
    // 键盘快捷键
    document.addEventListener('keydown', function(e) {
        if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
            e.preventDefault();
            undo();
        } else if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.shiftKey && e.key === 'Z'))) {
            e.preventDefault();
            redo();
        }
    });
}

// 切换历史面板
function toggleHistoryPanel() {
    var historyPanel = document.getElementById('historySidebar');
    if (!historyPanel) {
        createHistoryPanel();
        historyPanel = document.getElementById('historySidebar');
    }
    
    if (historyPanel.style.display === 'flex') {
        closeHistoryPanel();
    } else {
        openHistoryPanel();
    }
}

function openHistoryPanel() {
    var historyPanel = document.getElementById('historySidebar');
    if (!historyPanel) return;
    
    var savedWidth = localStorage.getItem('history_width');
    var width = savedWidth ? parseInt(savedWidth) : 280;
    
    historyPanel.style.display = 'flex';
    historyPanel.style.width = width + 'px';
    historyPanel.style.minWidth = width + 'px';
    
    renderHistoryList();
}

function closeHistoryPanel() {
    var historyPanel = document.getElementById('historySidebar');
    if (!historyPanel) return;
    
    historyPanel.style.display = 'none';
    historyPanel.style.width = '0';
    historyPanel.style.minWidth = '0';
}

// 添加历史面板拖动条
function addHistoryResizeHandle() {
    var historyPanel = document.getElementById('historySidebar');
    if (!historyPanel) return;
    
    var existingHandle = document.getElementById('historyResizeHandle');
    if (existingHandle) existingHandle.remove();
    
    historyPanel.style.position = 'relative';
    historyPanel.style.overflow = 'visible';
    
    var handle = document.createElement('div');
    handle.id = 'historyResizeHandle';
    handle.style.cssText = 'position: absolute; right: -4px; top: 0; width: 6px; height: 100%; cursor: ew-resize; background: transparent; z-index: 10000; transition: background 0.2s;';
    
    historyPanel.appendChild(handle);
    
    var isResizing = false;
    var startX = 0;
    var startWidth = 0;
    
    handle.addEventListener('mouseenter', function() {
        this.style.background = 'rgba(0, 122, 255, 0.5)';
    });
    
    handle.addEventListener('mouseleave', function() {
        if (!isResizing) this.style.background = 'transparent';
    });
    
    handle.addEventListener('mousedown', function(e) {
        e.preventDefault();
        e.stopPropagation();
        isResizing = true;
        startX = e.clientX;
        startWidth = historyPanel.offsetWidth;
        
        document.body.style.cursor = 'ew-resize';
        document.body.classList.add('resizing');
        
        function onMouseMove(e) {
            if (!isResizing) return;
            var deltaX = e.clientX - startX;
            var newWidth = startWidth + deltaX;
            if (newWidth < 180) newWidth = 180;
            if (newWidth > 400) newWidth = 400;
            historyPanel.style.width = newWidth + 'px';
            historyPanel.style.minWidth = newWidth + 'px';
            localStorage.setItem('history_width', newWidth);
        }
        
        function onMouseUp() {
            isResizing = false;
            document.removeEventListener('mousemove', onMouseMove);
            document.removeEventListener('mouseup', onMouseUp);
            document.body.style.cursor = '';
            document.body.classList.remove('resizing');
            handle.style.background = 'transparent';
        }
        
        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
    });
}
// ========== 批量操作功能 ==========

// 添加批量操作按钮到章节栏头部
// 添加批量操作按钮到章节栏头部
function addBatchActionButtons() {
    var container = document.getElementById('batchActionsContainer');
    if (!container) return;
    
    // 检查是否已经添加
    if (container.querySelector('.batch-actions')) return;
    
    var batchDiv = document.createElement('div');
    batchDiv.className = 'batch-actions is-hidden';
    batchDiv.style.cssText = 'gap:4px; flex-wrap:wrap; align-items:center;';
    
    batchDiv.innerHTML = `
        <button id="selectAllChaptersBtn" style="padding: 2px 8px; font-size: 11px; background: #6c757d; color: white; border: none; border-radius: 3px; cursor: pointer; white-space: nowrap;">☑ 全选</button>
        <button id="deselectAllChaptersBtn" style="padding: 2px 8px; font-size: 11px; background: #6c757d; color: white; border: none; border-radius: 3px; cursor: pointer; white-space: nowrap;">☐ 取消</button>
        <button id="batchDeleteChaptersBtn" style="padding: 2px 8px; font-size: 11px; background: #dc3545; color: white; border: none; border-radius: 3px; cursor: pointer; white-space: nowrap;"> 删除</button>
        <button id="batchMoveChaptersBtn" style="padding: 2px 8px; font-size: 11px; background: #007aff; color: white; border: none; border-radius: 3px; cursor: pointer; white-space: nowrap;"> 移动</button>
    `;
    
    container.appendChild(batchDiv);
    
    document.getElementById('selectAllChaptersBtn').onclick = selectAllChapters;
    document.getElementById('deselectAllChaptersBtn').onclick = deselectAllChapters;
    document.getElementById('batchDeleteChaptersBtn').onclick = batchDeleteChapters;
    document.getElementById('batchMoveChaptersBtn').onclick = batchMoveChapters;
}

// 获取所有选中的章节
function getSelectedChapters() {
    var checkboxes = document.querySelectorAll('.chapter-checkbox:checked');
    var selected = [];
    for (var i = 0; i < checkboxes.length; i++) {
        var cb = checkboxes[i];
        selected.push({
            chapterId: parseInt(cb.getAttribute('data-chapter-id')),
            volumeId: parseInt(cb.getAttribute('data-vol-id'))
        });
    }
    return selected;
}

// 全选章节
function selectAllChapters() {
    var checkboxes = document.querySelectorAll('.chapter-checkbox');
    for (var i = 0; i < checkboxes.length; i++) {
        checkboxes[i].checked = true;
    }
    updateBatchButtonState();
}

// 取消全选
function deselectAllChapters() {
    var checkboxes = document.querySelectorAll('.chapter-checkbox');
    for (var i = 0; i < checkboxes.length; i++) {
        checkboxes[i].checked = false;
    }
    updateBatchButtonState();
}

// 更新批量按钮状态（显示选中数量）
function updateBatchButtonState() {
    var selected = getSelectedChapters();
    var batchDeleteBtn = document.getElementById('batchDeleteChaptersBtn');
    var batchMoveBtn = document.getElementById('batchMoveChaptersBtn');
    
    // 勾选章节后才显示批量操作按钮
    var batchDivs = document.querySelectorAll('.batch-actions');
    for (var i = 0; i < batchDivs.length; i++) {
        if (selected.length > 0) {
            batchDivs[i].classList.remove('is-hidden');
        } else {
            batchDivs[i].classList.add('is-hidden');
        }
    }
    
    if (batchDeleteBtn) {
        if (selected.length > 0) {
            batchDeleteBtn.innerHTML = '批量删除 (' + selected.length + ')';
            batchMoveBtn.innerHTML = '批量移动 (' + selected.length + ')';
        } else {
            batchDeleteBtn.innerHTML = '批量删除';
            batchMoveBtn.innerHTML = '批量移动';
        }
    }
}

// 批量删除章节
function batchDeleteChapters() {
    var selected = getSelectedChapters();
    if (selected.length === 0) {
        alert('请先选择要删除的章节');
        return;
    }
    
    if (confirm('确定要删除选中的 ' + selected.length + ' 个章节吗？\n\n删除后可以在回收站恢复。')) {
        var book = getCurrentBook();
        var deletedCount = 0;
        
        for (var i = 0; i < selected.length; i++) {
            var sel = selected[i];
            var vol = book.volumes.find(function(v) { return v.id === sel.volumeId; });
            if (vol && vol.chapters) {
                var chIndex = vol.chapters.findIndex(function(c) { return c.id === sel.chapterId; });
                if (chIndex !== -1) {
                    var ch = vol.chapters[chIndex];
                    // 检查是否是分卷的最后一个章节
                    if (vol.chapters.length === 1) {
                        alert('分卷 "' + vol.name + '" 至少保留一个章节，跳过删除');
                        continue;
                    }
                    moveChapterToTrash(sel.volumeId, sel.chapterId, ch.title, ch.content);
                    vol.chapters.splice(chIndex, 1);
                    deletedCount++;
                }
            }
        }
        
        if (deletedCount > 0) {
            // 如果当前章节被删除，重新设置当前章节
            var currentStillExists = false;
            for (var v = 0; v < book.volumes.length; v++) {
                var vol = book.volumes[v];
                if (vol.chapters) {
                    for (var c = 0; c < vol.chapters.length; c++) {
                        if (vol.chapters[c].id === currentChapterId && vol.id === currentVolumeId) {
                            currentStillExists = true;
                            break;
                        }
                    }
                }
            }
            if (!currentStillExists) {
                // 找到第一个可用的章节
                var firstChapter = null;
                for (var v = 0; v < book.volumes.length; v++) {
                    var vol = book.volumes[v];
                    if (vol.chapters && vol.chapters.length > 0) {
                        firstChapter = { volId: vol.id, chId: vol.chapters[0].id };
                        break;
                    }
                }
                if (firstChapter) {
                    currentVolumeId = firstChapter.volId;
                    currentChapterId = firstChapter.chId;
                } else {
                    currentVolumeId = null;
                    currentChapterId = null;
                }
            }
            
            saveAllData();
            renderVolumeList();
            renderCurrentChapter();
            renderBooks();
            alert('已删除 ' + deletedCount + ' 个章节，可到回收站恢复');
        } else {
            alert('没有章节被删除（可能是每个分卷都需要保留至少一个章节）');
        }
    }
}

// 批量移动章节
function batchMoveChapters() {
    var selected = getSelectedChapters();
    if (selected.length === 0) {
        alert('请先选择要移动的章节');
        return;
    }
    
    var book = getCurrentBook();
    // 获取所有分卷列表
    var volumeOptions = '';
    for (var i = 0; i < book.volumes.length; i++) {
        var vol = book.volumes[i];
        volumeOptions += '<option value="' + vol.id + '">' + escapeHtml(vol.name) + '</option>';
    }
    
    // 创建选择对话框
    var modal = document.createElement('div');
    modal.style.cssText = 'position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.5); z-index: 20000; display: flex; align-items: center; justify-content: center;';
    modal.innerHTML = 
        '<div style="background: #fff; border-radius: 0; padding: 24px; width: 320px; box-shadow: 0 4px 20px rgba(0,0,0,0.2);">' +
        '<h3 style="margin: 0 0 16px 0;">移动选中章节</h3>' +
        '<p style="margin-bottom: 12px; color: #666;">共选中 ' + selected.length + ' 个章节</p>' +
        '<label style="display: block; margin-bottom: 8px;">目标分卷：</label>' +
        '<select id="targetVolumeSelect" style="width: 100%; padding: 8px; border-radius: 6px; border: 1px solid #ddd; margin-bottom: 20px;">' + volumeOptions + '</select>' +
        '<div style="display: flex; gap: 12px; justify-content: flex-end;">' +
        '<button id="cancelMoveBtn" style="padding: 8px 16px; background: #6c757d; color: white; border: none; border-radius: 6px; cursor: pointer;">取消</button>' +
        '<button id="confirmMoveBtn" style="padding: 8px 16px; background: #007aff; color: white; border: none; border-radius: 6px; cursor: pointer;">确认移动</button>' +
        '</div>' +
        '</div>';
    
    document.body.appendChild(modal);
    
    document.getElementById('cancelMoveBtn').onclick = function() { modal.remove(); };
    document.getElementById('confirmMoveBtn').onclick = function() {
        var targetVolId = parseInt(document.getElementById('targetVolumeSelect').value);
        var targetVol = book.volumes.find(function(v) { return v.id === targetVolId; });
        
        if (!targetVol) {
            alert('目标分卷不存在');
            modal.remove();
            return;
        }
        
        // 按原顺序移动章节
        var chaptersToMove = [];
        for (var i = 0; i < selected.length; i++) {
            var sel = selected[i];
            var sourceVol = book.volumes.find(function(v) { return v.id === sel.volumeId; });
            if (sourceVol) {
                var ch = sourceVol.chapters.find(function(c) { return c.id === sel.chapterId; });
                if (ch) {
                    chaptersToMove.push({
                        chapter: ch,
                        sourceVolId: sel.volumeId
                    });
                }
            }
        }
        
        // 从原分卷中删除并添加到目标分卷
        for (var i = 0; i < chaptersToMove.length; i++) {
            var item = chaptersToMove[i];
            var sourceVol = book.volumes.find(function(v) { return v.id === item.sourceVolId; });
            if (sourceVol) {
                // 从原分卷删除
                var chIndex = sourceVol.chapters.findIndex(function(c) { return c.id === item.chapter.id; });
                if (chIndex !== -1) {
                    sourceVol.chapters.splice(chIndex, 1);
                }
            }
            // 添加到目标分卷
            targetVol.chapters.push(item.chapter);
        }
        
        // 重新排序目标分卷的章节
        for (var i = 0; i < targetVol.chapters.length; i++) {
            targetVol.chapters[i].order = i;
        }
        
        // 清理空分卷
        for (var i = book.volumes.length - 1; i >= 0; i--) {
            var vol = book.volumes[i];
            if (vol.chapters.length === 0 && book.volumes.length > 1) {
                if (confirm('分卷 "' + vol.name + '" 已为空，是否删除？')) {
                    book.volumes.splice(i, 1);
                }
            }
        }
        
        saveAllData();
        renderVolumeList();
        renderCurrentChapter();
        renderBooks();
        modal.remove();
        alert('已移动 ' + chaptersToMove.length + ' 个章节');
    };
}

// 监听复选框变化，更新按钮状态
function bindCheckboxEvents() {
    var checkboxes = document.querySelectorAll('.chapter-checkbox');
    for (var i = 0; i < checkboxes.length; i++) {
        checkboxes[i].onchange = function() {
            updateBatchButtonState();
        };
    }
}

// 在 renderVolumeList 调用后重新绑定复选框事件
var originalRenderVolumeList = renderVolumeList;
renderVolumeList = function() {
    originalRenderVolumeList();
    setTimeout(function() {
        bindCheckboxEvents();
        updateBatchButtonState();
    }, 100);
};
// ========== 稿费计算和显示 ==========

// 计算当前书籍的总字数
function calculateTotalWords(book) {
    var total = 0;
    if (book && book.volumes) {
        for (var v = 0; v < book.volumes.length; v++) {
            var vol = book.volumes[v];
            if (vol && vol.chapters) {
                for (var c = 0; c < vol.chapters.length; c++) {
                    var ch = vol.chapters[c];
                    if (ch && ch.content) {
                        total += ch.content.replace(/<[^>]*>/g, '').length;
                    }
                }
            }
        }
    }
    return total;
}

// 获取当前书籍的稿费设置
function getBookRateSettings(book) {
    if (!book) return { ratePerThousand: 10, targetWords: 200000 };
    return {
        ratePerThousand: book.ratePerThousand !== undefined ? book.ratePerThousand : 10,
        targetWords: book.targetWords !== undefined ? book.targetWords : 200000
    };
}

// 计算当前章节稿费
function calculateChapterFee(book, chapterWords) {
    var settings = getBookRateSettings(book);
    var fee = (chapterWords / 1000) * settings.ratePerThousand;
    return Math.round(fee * 100) / 100;
}

// 计算全书稿费
function calculateTotalFee(book, totalWords) {
    var settings = getBookRateSettings(book);
    var fee = (totalWords / 1000) * settings.ratePerThousand;
    return Math.round(fee * 100) / 100;
}

// 更新状态栏的稿费显示
function updateFeeDisplay() {
    var book = getCurrentBook();
    if (!book) return;
    
    var totalWords = calculateTotalWords(book);
    var settings = getBookRateSettings(book);
    var targetWords = settings.targetWords;
    var ratePerThousand = settings.ratePerThousand;
    
    var currentChapter = getCurrentChapter();
    var currentChapterWords = currentChapter ? currentChapter.content.replace(/<[^>]*>/g, '').length : 0;
    
    var chapterFee = calculateChapterFee(book, currentChapterWords);
    var totalFee = calculateTotalFee(book, totalWords);
    
    var progressPercent = Math.min(100, Math.floor((totalWords / targetWords) * 100));
    var remainingWords = Math.max(0, targetWords - totalWords);
    var remainingFee = Math.round((remainingWords / 1000) * ratePerThousand * 100) / 100;
    
    // 获取或创建稿费显示区域
    var statusBar = document.querySelector('.status-bar > div');
    if (statusBar) {
        // 检查是否已有稿费显示
        var existingFeeSpan = document.getElementById('feeDisplay');
        if (existingFeeSpan) {
            existingFeeSpan.remove();
        }
        
        // 创建稿费显示
        var feeSpan = document.createElement('span');
        feeSpan.id = 'feeDisplay';
        feeSpan.style.cssText = 'background: linear-gradient(135deg, #fefefe00, #ecd9c000); padding: 4px 12px; border-radius: 20px; font-weight: 500; color: #9b784e;';
        
        // 根据进度显示不同表情
        var emoji = '';
        if (progressPercent >= 100) {
            emoji = '🏆';
        } else if (progressPercent >= 75) {
            emoji = '🚀';
        } else if (progressPercent >= 50) {
            emoji = '📈';
        } else if (progressPercent >= 25) {
            emoji = '✍️';
        } else {
            emoji = '';
        }
        
        feeSpan.innerHTML = `${emoji} 本章稿费: ¥${chapterFee} | 全书稿费: ¥${totalFee} | 目标: ${(targetWords/10000).toFixed(0)}万字 (${progressPercent}%) | 剩余稿费: ¥${remainingFee}`;
        
        // 闭关提示固定在稿费右边：每次重绘稿费时插到它前面
        var hudSpan = document.getElementById('seclusionHud');
        if (hudSpan && hudSpan.parentNode === statusBar) {
            statusBar.insertBefore(feeSpan, hudSpan);
        } else {
            statusBar.appendChild(feeSpan);
        }
    }
}

// 修改 updateWordCount 函数，添加稿费更新
var originalUpdateWordCount = updateWordCount;
if (typeof originalUpdateWordCount === 'function') {
    updateWordCount = function() {
        originalUpdateWordCount();
        updateFeeDisplay();
    };
} else {
    // 如果 updateWordCount 还没定义，先定义
    function updateWordCount() {
        var ch = getCurrentChapter();
        var text = ch ? (ch.content || '').replace(/<[^>]*>/g, '') : '';
        var wcSpan = document.getElementById('wordCount');
        if (wcSpan) wcSpan.innerText = text.length;
        updateFeeDisplay();
    }
}

// 在章节切换时也更新稿费显示
var originalRenderCurrentChapter = renderCurrentChapter;
if (typeof originalRenderCurrentChapter === 'function') {
    renderCurrentChapter = function() {
        originalRenderCurrentChapter();
        setTimeout(updateFeeDisplay, 100);
    };
}

// 在保存章节时更新稿费
var originalSaveCurrentChapterForFee = saveCurrentChapter;
if (typeof originalSaveCurrentChapterForFee === 'function') {
    saveCurrentChapter = function() {
        originalSaveCurrentChapterForFee();
        updateFeeDisplay();
    };
}
// ========== 自建文本输入框 ==========
// Electron（和 Android WebView）都不实现 window.prompt，
// 所有「重命名 / 新建」流程都改成这个回调式输入框。
function askText(title, defaultValue, onOk) {
    var mask = document.createElement('div');
    mask.style.cssText = 'position:fixed;inset:0;z-index:21000;background:rgba(0,0,0,0.28);display:flex;align-items:center;justify-content:center;';
    mask.innerHTML =
        '<div style="width:340px;background:#fff;border-radius:0;padding:18px;box-shadow:0 12px 32px rgba(0,0,0,0.22);">' +
        '<div style="font-size:14px;font-weight:600;color:#333;margin-bottom:12px;">' + escapeHtml(title) + '</div>' +
        '<input id="wpsAskInput" type="text" style="width:100%;box-sizing:border-box;padding:9px 12px;border:1px solid #ddd;border-radius:4px;font-size:14px;outline:none;color:#333;background:#fff;">' +
        '<div style="display:flex;gap:10px;justify-content:flex-end;margin-top:16px;">' +
        '<button type="button" id="wpsAskCancel" style="padding:7px 16px;border:1px solid #ddd;background:#fff;border-radius:4px;font-size:13px;cursor:pointer;color:#666;">取消</button>' +
        '<button type="button" id="wpsAskOk" style="padding:7px 16px;border:none;background:#007aff;color:#fff;border-radius:4px;font-size:13px;cursor:pointer;">确定</button>' +
        '</div></div>';
    document.body.appendChild(mask);

    var input = mask.querySelector('#wpsAskInput');
    input.value = (defaultValue === undefined || defaultValue === null) ? '' : defaultValue;

    function close() {
        if (mask.parentNode) mask.parentNode.removeChild(mask);
        document.removeEventListener('keydown', onKey, true);
    }
    function ok() {
        var value = input.value;
        close();
        if (value && value.trim()) onOk(value);
    }
    function onKey(e) {
        if (e.key === 'Escape') { e.stopPropagation(); close(); }
    }
    mask.querySelector('#wpsAskCancel').onclick = close;
    mask.querySelector('#wpsAskOk').onclick = ok;
    input.addEventListener('keydown', function(e) {
        if (e.key === 'Enter') { e.preventDefault(); ok(); }
    });
    mask.addEventListener('click', function(e) { if (e.target === mask) close(); });
    document.addEventListener('keydown', onKey, true);
    setTimeout(function() { input.focus(); input.select(); }, 30);
}
