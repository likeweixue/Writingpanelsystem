// ========== 章节历史版本（文章正文的修改记录） ==========
// 与「历史记录」侧栏（操作记录：撤销/排版/保存等）不同，这里保存的是章节正文的多个历史快照，
// 用于三栏对比：左边版本列表 · 中间该版本内容 · 右边当前（最新）内容。

var ChapterHistory = (function () {
    var MAX_VERSIONS = 60;
    var MIN_INTERVAL = 20 * 1000; // 同一章节最快 20 秒存一个版本，避免刷屏

    function storageKey(bookId, chapterId) {
        return 'chapter_versions_' + (bookId || 'global') + '_' + (chapterId || 'none');
    }

    function readList(bookId, chapterId) {
        try {
            var raw = localStorage.getItem(storageKey(bookId, chapterId));
            var list = raw ? JSON.parse(raw) : [];
            return Array.isArray(list) ? list : [];
        } catch (e) { return []; }
    }

    function writeList(bookId, chapterId, list) {
        try {
            localStorage.setItem(storageKey(bookId, chapterId), JSON.stringify(list));
        } catch (e) {
            // 空间不足：砍掉一半旧版本再试一次
            try {
                localStorage.setItem(storageKey(bookId, chapterId), JSON.stringify(list.slice(-Math.floor(list.length / 2))));
            } catch (e2) {
                console.warn('保存章节历史失败：', e2);
            }
        }
    }

    function hash(text) {
        var h = 5381;
        for (var i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) & 0xffffffff;
        return String(h);
    }

    // 由 saveCurrentChapter 调用：内容有变化才记录
    function record(bookId, chapterId, html, chapterTitle) {
        if (!chapterId) return;
        var content = String(html || '');
        var list = readList(bookId, chapterId);
        var last = list[list.length - 1];
        var digest = hash(content);
        if (last && last.hash === digest) return;
        var now = Date.now();
        if (last && now - last.t < MIN_INTERVAL) {
            // 间隔太短就更新最后一条，而不是新增
            last.content = content;
            last.hash = digest;
            last.t = now;
            last.time = new Date().toLocaleString();
            last.words = plainWords(content);
            last.title = chapterTitle || last.title;
            writeList(bookId, chapterId, list);
            return;
        }
        list.push({
            t: now,
            time: new Date().toLocaleString(),
            hash: digest,
            words: plainWords(content),
            title: chapterTitle || '',
            content: content
        });
        if (list.length > MAX_VERSIONS) list = list.slice(list.length - MAX_VERSIONS);
        writeList(bookId, chapterId, list);
    }

    function plainWords(html) {
        return String(html || '').replace(/<[^>]*>/g, '').replace(/\s/g, '').length;
    }

    function htmlToText(html) {
        var div = document.createElement('div');
        div.innerHTML = String(html || '');
        div.querySelectorAll('br').forEach(function (b) { b.replaceWith('\n'); });
        div.querySelectorAll('p,div,h1,h2,h3,li').forEach(function (el) { el.appendChild(document.createTextNode('\n')); });
        return (div.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
    }

    return {
        readList: readList,
        record: record,
        htmlToText: htmlToText,
        plainWords: plainWords
    };
})();

// ---------- 逐句 / 逐字 diff（Git 风格：删除=删除线，新增=浅绿底） ----------
function chvEscape(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// 先按句子切段（句号 / 换行 / 分号），再对这些段做 LCS，速度够快也不会把段落搅乱
function chvSplitSegments(text) {
    var arr = [], buf = '';
    for (var i = 0; i < text.length; i++) {
        var ch = text.charAt(i);
        buf += ch;
        if ('。！？!?\n；;'.indexOf(ch) !== -1) { arr.push(buf); buf = ''; }
    }
    if (buf) arr.push(buf);
    return arr;
}

function chvLcsOps(a, b) {
    var n = a.length, m = b.length, i, j;
    if (!n) return m ? [{ op: 'ins', text: b.join('') }] : [];
    if (!m) return [{ op: 'del', text: a.join('') }];
    // 极端情况下放弃精细对比，整段当作重写，避免卡死界面
    if (n * m > 4000000) return [{ op: 'del', text: a.join('') }, { op: 'ins', text: b.join('') }];
    var dp = [];
    for (i = 0; i <= n; i++) dp.push(new Int32Array(m + 1));
    for (i = n - 1; i >= 0; i--) {
        for (j = m - 1; j >= 0; j--) {
            dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
        }
    }
    var ops = [], x = 0, y = 0;
    while (x < n && y < m) {
        if (a[x] === b[y]) { ops.push({ op: 'eq', text: a[x] }); x++; y++; }
        else if (dp[x + 1][y] >= dp[x][y + 1]) { ops.push({ op: 'del', text: a[x] }); x++; }
        else { ops.push({ op: 'ins', text: b[y] }); y++; }
    }
    while (x < n) { ops.push({ op: 'del', text: a[x] }); x++; }
    while (y < m) { ops.push({ op: 'ins', text: b[y] }); y++; }
    return ops;
}

function chvMergeOps(ops) {
    var out = [];
    for (var i = 0; i < ops.length; i++) {
        var last = out[out.length - 1];
        if (last && last.op === ops[i].op) last.text += ops[i].text;
        else out.push({ op: ops[i].op, text: ops[i].text });
    }
    return out;
}

function chvDiffOps(oldText, newText) {
    var ops = chvMergeOps(chvLcsOps(chvSplitSegments(oldText), chvSplitSegments(newText)));
    // 「删一段 + 增一段」视为改写，细化到字级，才看得出句子里到底改了哪几个字
    var refined = [];
    for (var i = 0; i < ops.length; i++) {
        var cur = ops[i], next = ops[i + 1];
        if (cur.op === 'del' && next && next.op === 'ins') {
            var ca = cur.text.split(''), cb = next.text.split('');
            if (ca.length * cb.length <= 200000) {
                var sub = chvMergeOps(chvLcsOps(ca, cb));
                for (var k = 0; k < sub.length; k++) refined.push(sub[k]);
                i++;
                continue;
            }
        }
        refined.push(cur);
    }
    return refined;
}

// 直接写内联样式：主窗口、标签页、独立面板三种形态都能显示，不依赖外部 CSS
var CHV_DEL_STYLE = 'text-decoration:line-through;background:rgba(220,53,69,0.14);border-radius:2px;';
var CHV_INS_STYLE = 'background:rgba(40,167,69,0.20);border-radius:2px;';

function chvRenderOld(ops) {
    var html = '';
    for (var i = 0; i < ops.length; i++) {
        var o = ops[i];
        if (o.op === 'ins') continue;
        html += o.op === 'del'
            ? '<span style="' + CHV_DEL_STYLE + '">' + chvEscape(o.text) + '</span>'
            : chvEscape(o.text);
    }
    return html;
}

function chvRenderNew(ops) {
    var html = '';
    for (var i = 0; i < ops.length; i++) {
        var o = ops[i];
        if (o.op === 'del') continue;
        html += o.op === 'ins'
            ? '<span style="' + CHV_INS_STYLE + '">' + chvEscape(o.text) + '</span>'
            : chvEscape(o.text);
    }
    return html;
}

// ---------- 三栏布局 ----------
function chapterHistoryColumnsHtml(bookId, chapterId, currentHtml) {
    var versions = ChapterHistory.readList(bookId, chapterId).slice().reverse();
    var currentText = ChapterHistory.htmlToText(currentHtml);
    var listHtml = versions.length ? versions.map(function (v, i) {
        return '<button class="chv-item" data-index="' + i + '" style="display:block;width:100%;text-align:left;padding:9px 10px;margin-bottom:6px;border:none;border-left:3px solid transparent;background:transparent;cursor:pointer;color:inherit;">' +
            '<div style="display:flex;justify-content:space-between;font-size:12px;font-weight:500;"><span>' + (v.time || '') + '</span><span style="opacity:.7;">' + (v.words || 0) + '字</span></div>' +
            '<div style="font-size:11px;opacity:.6;margin-top:3px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + (v.title || '') + '</div>' +
            '</button>';
    }).join('') : '<div style="padding:18px;font-size:12px;opacity:.6;text-align:center;">还没有历史版本<br>编辑并保存后会自动记录</div>';

    return '<div class="chv-wrap" style="display:flex;gap:0;height:100%;min-height:0;">' +
        '<div style="width:220px;flex:0 0 220px;border-right:1px solid var(--border-color, rgba(0,0,0,0.08));display:flex;flex-direction:column;min-height:0;">' +
        '<div style="padding:12px 14px;font-weight:600;font-size:13px;border-bottom:1px solid var(--border-color, rgba(0,0,0,0.08));">修改记录（' + versions.length + '）</div>' +
        '<div class="chv-list" style="flex:1;overflow-y:auto;padding:8px;">' + listHtml + '</div></div>' +
        '<div style="flex:1;min-width:0;display:flex;flex-direction:column;border-right:1px solid var(--border-color, rgba(0,0,0,0.08));min-height:0;">' +
        '<div class="chv-old-head" style="padding:12px 14px;font-weight:600;font-size:13px;border-bottom:1px solid var(--border-color, rgba(0,0,0,0.08));">历史版本</div>' +
        '<div class="chv-old-body" style="flex:1;overflow-y:auto;padding:16px 18px;font-size:14px;line-height:1.8;white-space:pre-wrap;">' +
        '<span style="opacity:.55;">左侧选一个版本，这里显示它当时的正文。</span></div></div>' +
        '<div style="flex:1;min-width:0;display:flex;flex-direction:column;min-height:0;">' +
        '<div style="padding:12px 14px;font-weight:600;font-size:13px;border-bottom:1px solid var(--border-color, rgba(0,0,0,0.08));display:flex;justify-content:space-between;align-items:center;">' +
        '<span>当前内容</span><span style="font-weight:400;font-size:11.5px;opacity:.6;">' + currentText.replace(/\s/g, '').length + ' 字</span></div>' +
        '<div class="chv-cur-body" style="flex:1;overflow-y:auto;padding:16px 18px;font-size:14px;line-height:1.8;white-space:pre-wrap;">' + (currentText || '<span style="opacity:.55;">当前章节还没有内容</span>') + '</div>' +
        '</div></div>';
}

function bindChapterHistoryColumns(container, bookId, chapterId, currentHtml, allowRestore) {
    var versions = ChapterHistory.readList(bookId, chapterId).slice().reverse();
    var items = container.querySelectorAll('.chv-item');
    var oldHead = container.querySelector('.chv-old-head');
    var oldBody = container.querySelector('.chv-old-body');
    var curBody = container.querySelector('.chv-cur-body');
    var curText = ChapterHistory.htmlToText(currentHtml);
    var emptyCur = '<span style="opacity:.55;">当前章节还没有内容</span>';

    function select(index) {
        var v = versions[index];
        if (!v || !oldBody) return;
        for (var i = 0; i < items.length; i++) {
            var on = i === index;
            items[i].style.background = on ? 'var(--wps-accent-soft, rgba(42,141,232,0.12))' : 'transparent';
            items[i].style.borderLeftColor = on ? 'var(--wps-accent, #2a8de8)' : 'transparent';
        }
        var text = ChapterHistory.htmlToText(v.content);
        if (oldHead) {
            oldHead.innerHTML = '历史版本 · ' + (v.time || '') + ' · ' + (v.words || 0) + ' 字' +
                (allowRestore ? '<button class="chv-restore" style="float:right;padding:4px 10px;border:none;border-radius:4px;background:var(--wps-accent, #2a8de8);color:#fff;cursor:pointer;font-size:12px;">恢复此版本</button>' : '');
        }
        // Git 风格对比：历史版本里被删掉的文字加删除线，当前内容里新增的文字加浅绿底
        var ops = chvDiffOps(text, curText);
        oldBody.innerHTML = text ? (chvRenderOld(ops) || '（该版本内容为空）') : '（该版本内容为空）';
        if (curBody) curBody.innerHTML = curText ? (chvRenderNew(ops) || emptyCur) : emptyCur;
        var restoreBtn = oldBody.parentNode.querySelector('.chv-restore');
        if (restoreBtn) {
            restoreBtn.onclick = function () {
                if (!confirm('用这个版本覆盖当前正文？当前内容会作为新版本保留在列表里。')) return;
                var editor = document.getElementById('editor');
                if (editor) {
                    ChapterHistory.record(bookId, chapterId, editor.innerHTML);
                    editor.innerHTML = v.content;
                    if (typeof saveCurrentChapter === 'function') saveCurrentChapter();
                    if (typeof updateWordCount === 'function') updateWordCount();
                    wpsToast('已恢复到 ' + (v.time || '所选版本'));
                    if (typeof closeFloatingPanel === 'function') closeFloatingPanel();
                }
            };
        }
    }

    for (var i = 0; i < items.length; i++) {
        items[i].onclick = (function (idx) { return function () { select(idx); }; })(i);
    }
    if (items.length) select(0);
}

// ---------- 三种形态 ----------
// 侧栏小窗：与「大纲 / 双开」同一套浮动面板（#floatingToolPanel）
function renderChapterHistoryCompactPanel() {
    var bookId = (typeof currentBookId !== 'undefined') ? currentBookId : null;
    var chapterId = (typeof currentChapterId !== 'undefined') ? currentChapterId : null;
    var editor = document.getElementById('editor');
    var currentHtml = editor ? editor.innerHTML : '';
    window.__chvContext = { bookId: bookId, chapterId: chapterId, currentHtml: currentHtml };

    return '<div style="display:flex;flex-direction:column;height:100%;width:100%;">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 14px;border-bottom:1px solid var(--border-color, rgba(0,0,0,0.08));flex-shrink:0;">' +
        '<span style="font-weight:600;font-size:14px;">历史</span>' +
        '<div style="display:flex;gap:2px;">' +
        '<button id="chvCompactTabBtn" class="wps-panel-btn" title="在标签页中打开">▤</button>' +
        '<button id="chvCompactExpandBtn" class="wps-panel-btn" title="独立面板（新窗口打开）">⤢</button>' +
        '<button id="chvCompactCloseBtn" class="wps-panel-btn" title="关闭面板">✕</button>' +
        '</div></div>' +
        '<div style="flex:1;min-height:0;overflow:hidden;">' +
        chapterHistoryColumnsHtml(bookId, chapterId, currentHtml) +
        '</div></div>';
}

function bindChapterHistoryCompactEvents(panel) {
    if (!panel) return;
    var ctx = window.__chvContext || {};
    bindChapterHistoryColumns(panel, ctx.bookId, ctx.chapterId, ctx.currentHtml, true);

    var tabBtn = panel.querySelector('#chvCompactTabBtn');
    if (tabBtn) {
        if (typeof WPS !== 'undefined' && WPS.icon) tabBtn.innerHTML = WPS.icon('layout-panel-left');
        tabBtn.onclick = function () {
            if (typeof closeFloatingPanel === 'function') closeFloatingPanel();
            openChapterHistoryTab();
        };
    }
    var expandBtn = panel.querySelector('#chvCompactExpandBtn');
    if (expandBtn) {
        if (typeof WPS !== 'undefined' && WPS.icon) expandBtn.innerHTML = WPS.icon('maximize-2');
        expandBtn.onclick = function () { openChapterHistoryWindow(); };
    }
    var closeBtn = panel.querySelector('#chvCompactCloseBtn');
    if (closeBtn) {
        if (typeof WPS !== 'undefined' && WPS.icon) closeBtn.innerHTML = WPS.icon('x');
        closeBtn.onclick = function () { if (typeof closeFloatingPanel === 'function') closeFloatingPanel(); };
    }
}

function openChapterHistoryFloat() {
    if (typeof openToolSidebar === 'function') {
        openToolSidebar('history');
    } else if (window.openChapterHistoryTab) {
        openChapterHistoryTab();
    }
}

function openChapterHistoryTab() {
    var tabId = 'chapter-history';
    var pagesContainer = document.getElementById('pagesContainer');
    if (!pagesContainer) { openChapterHistoryFloat(); return; }
    var bookId = (typeof currentBookId !== 'undefined') ? currentBookId : null;
    var chapterId = (typeof currentChapterId !== 'undefined') ? currentChapterId : null;
    var editor = document.getElementById('editor');
    var currentHtml = editor ? editor.innerHTML : '';

    // 跟随主题取色，按钮与边框不再写死白底
    var theme = (typeof getPanelTheme === 'function') ? getPanelTheme() : null;
    var c = (theme && theme.colors) ? theme.colors : { bg: '#f0f2f5', panel: '#fff', border: 'rgba(0,0,0,0.08)', text: '#333', textSecondary: '#888' };
    var icon = function (name, fallback) {
        return (typeof WPS !== 'undefined' && WPS.icon) ? WPS.icon(name) : fallback;
    };

    var pageDiv = document.querySelector('.page[data-page="' + tabId + '"]');
    if (!pageDiv) {
        pageDiv = document.createElement('div');
        pageDiv.className = 'page';
        pageDiv.setAttribute('data-page', tabId);
        pagesContainer.appendChild(pageDiv);
    }
    pageDiv.innerHTML = '<div style="height:100%;display:flex;flex-direction:column;padding:12px 16px;color:' + c.text + ';">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;gap:8px;">' +
        '<strong style="font-size:14px;">章节历史</strong>' +
        '<div style="display:flex;gap:2px;">' +
        '<button id="chvTabCollapseBtn" class="wps-panel-btn" title="折叠为侧栏小窗">' + icon('panel-right', '▤') + '</button>' +
        '<button id="chvTabOpenPanel" class="wps-panel-btn" title="独立面板打开">' + icon('maximize-2', '⤢') + '</button>' +
        '<button id="chvTabCloseBtn" class="wps-panel-btn" title="关闭">' + icon('x', '✕') + '</button>' +
        '</div>' +
        '</div><div style="flex:1;min-height:0;border:1px solid ' + c.border + ';background:' + c.panel + ';">' + chapterHistoryColumnsHtml(bookId, chapterId, currentHtml) + '</div></div>';

    // 工作区类型：打开该标签页时隐藏左侧菜单栏（与双开一致）
    var tab = (typeof getTabById === 'function') ? getTabById(tabId) : null;
    if (!tab) {
        openTabs.push({ id: tabId, title: '章节历史', type: 'chapterHistory', pageId: tabId });
    } else {
        tab.type = 'chapterHistory';
        tab.pageId = tabId;
    }
    if (typeof renderTabs === 'function') renderTabs();
    if (typeof switchToTab === 'function') switchToTab(tabId);
    bindChapterHistoryColumns(pageDiv, bookId, chapterId, currentHtml, true);

    var openPanelBtn = document.getElementById('chvTabOpenPanel');
    if (openPanelBtn) openPanelBtn.onclick = openChapterHistoryWindow;
    var collapseBtn = document.getElementById('chvTabCollapseBtn');
    if (collapseBtn) {
        collapseBtn.onclick = function () {
            if (typeof closeTab === 'function') closeTab(tabId);
            setTimeout(function () {
                if (typeof openToolSidebar === 'function') openToolSidebar('history');
            }, 60);
        };
    }
    var closeBtn = document.getElementById('chvTabCloseBtn');
    if (closeBtn) {
        closeBtn.onclick = function () { if (typeof closeTab === 'function') closeTab(tabId); };
    }
}

function openChapterHistoryWindow() {
    if (typeof openPanelWindow !== 'function') { wpsToast('当前环境无法打开独立面板', 'error'); return; }
    var bookId = (typeof currentBookId !== 'undefined') ? currentBookId : null;
    var chapterId = (typeof currentChapterId !== 'undefined') ? currentChapterId : null;
    var editor = document.getElementById('editor');
    var currentHtml = editor ? editor.innerHTML : '';
    var versions = ChapterHistory.readList(bookId, chapterId).slice().reverse().map(function (v) {
        return { time: v.time || '', words: v.words || 0, title: v.title || '', text: ChapterHistory.htmlToText(v.content) };
    });
    var currentText = ChapterHistory.htmlToText(currentHtml);
    var theme = (typeof getPanelTheme === 'function') ? getPanelTheme() : null;
    var c = (theme && theme.colors) ? theme.colors : { bg: '#f0f2f5', panel: '#fff', border: 'rgba(0,0,0,0.08)', text: '#333', textSecondary: '#888', headerBg: 'rgba(0,0,0,0.03)', accent: '#2a8de8', accentSoft: 'rgba(42,141,232,0.12)' };

    var html = '<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><title>章节历史</title><style>' +
        'body{margin:0;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;background:' + c.bg + ';color:' + c.text + ';height:100vh;overflow:hidden;}' +
        '.wrap{display:flex;height:100vh;}.col{display:flex;flex-direction:column;min-height:0;background:' + c.panel + ';}' +
        '.list{width:230px;flex:0 0 230px;border-right:1px solid ' + c.border + ';}' +
        '.list .head,.mid .head,.cur .head{padding:12px 14px;font-weight:600;font-size:13px;border-bottom:1px solid ' + c.border + ';background:' + c.headerBg + ';}' +
        '.list .items{flex:1;overflow-y:auto;padding:8px;}' +
        '.item{display:block;width:100%;text-align:left;padding:9px 10px;margin-bottom:6px;border:0;border-left:3px solid transparent;background:transparent;cursor:pointer;color:inherit;}' +
        '.item.active{background:' + c.accentSoft + ';border-left-color:' + c.accent + ';}' +
        '.item .t{display:flex;justify-content:space-between;font-size:12px;font-weight:500;}' +
        '.mid{flex:1;min-width:0;border-right:1px solid ' + c.border + ';}.cur{flex:1;min-width:0;}' +
        '.body{flex:1;overflow-y:auto;padding:16px 18px;font-size:14px;line-height:1.8;white-space:pre-wrap;background:' + c.bg + ';}' +
        '::-webkit-scrollbar{width:8px;height:8px;}::-webkit-scrollbar-thumb{background:' + c.border + ';border-radius:4px;}' +
        '</style></head><body><div class="wrap">' +
        '<div class="col list"><div class="head">修改记录（' + versions.length + '）</div><div class="items" id="items"></div></div>' +
        '<div class="col mid"><div class="head" id="midHead">历史版本</div><div class="body" id="midBody">左侧选一个版本</div></div>' +
        '<div class="col cur"><div class="head">当前内容（' + currentText.replace(/\s/g, '').length + ' 字）</div><div class="body">' + escapeHtml(currentText) + '</div></div>' +
        '</div><script>' +
        'var V=' + JSON.stringify(versions).replace(/</g, '\\u003c') + ';' +
        'var listEl=document.getElementById("items");' +
        'if(!V.length){listEl.innerHTML="<div style=\\"padding:18px;font-size:12px;opacity:.6;text-align:center;\\">还没有历史版本</div>";}' +
        'V.forEach(function(v,i){var b=document.createElement("button");b.className="item";' +
        'b.innerHTML="<div class=\\"t\\"><span>"+v.time+"</span><span>"+v.words+"字</span></div>";' +
        'b.onclick=function(){document.querySelectorAll(".item").forEach(function(x){x.classList.remove("active");});b.classList.add("active");' +
        'document.getElementById("midHead").textContent="历史版本 · "+v.time+" · "+v.words+" 字";' +
        'document.getElementById("midBody").textContent=v.text||"（空）";};' +
        'listEl.appendChild(b);});' +
        'if(V.length){listEl.firstChild.click();}' +
        '</script></body></html>';

    openPanelWindow({ name: 'chapter-history', html: html, width: 1180, height: 760 });
}

// 兜底：如果工具条是动态渲染、上面的 toolSidebarMap 绑定没挂上，这里用事件委托打开
document.addEventListener('click', function (e) {
    var item = e.target && e.target.closest ? e.target.closest('.sidebar-tool-item[data-tool="history"]') : null;
    if (!item) return;
    if (Date.now() - (window.__chvLastHandledAt || 0) < 500) return; // 已被 toolSidebarMap 处理，避免重复开/关
    var floatEl = document.getElementById('floatingToolPanel');
    if (floatEl && floatEl.getAttribute('data-tool') === 'history') { if (typeof closeFloatingPanel === 'function') closeFloatingPanel(); return; }
    openChapterHistoryFloat();
});

// 入口同时登记到 books.js 的工具映射（存在则优先走那边）
window.ChapterHistory = ChapterHistory;
window.openChapterHistoryFloat = openChapterHistoryFloat;
window.renderChapterHistoryCompactPanel = renderChapterHistoryCompactPanel;
window.bindChapterHistoryCompactEvents = bindChapterHistoryCompactEvents;
window.openChapterHistoryTab = openChapterHistoryTab;
window.openChapterHistoryWindow = openChapterHistoryWindow;