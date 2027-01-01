// ========== 右键菜单系统 ==========

console.log('🖱️ 右键菜单系统开始加载...');

// ========== 预设颜色 ==========

var markColors = [
    { name: '红色', color: '#ff4757', bg: 'rgba(255, 71, 87, 0.25)' },
    { name: '橙色', color: '#ff6b35', bg: 'rgba(255, 107, 53, 0.25)' },
    { name: '黄色', color: '#ffd93d', bg: 'rgba(255, 217, 61, 0.25)' },
    { name: '绿色', color: '#2ed573', bg: 'rgba(46, 213, 115, 0.25)' },
    { name: '青色', color: '#1e90ff', bg: 'rgba(30, 144, 255, 0.25)' },
    { name: '蓝色', color: '#3742fa', bg: 'rgba(55, 66, 250, 0.25)' },
    { name: '紫色', color: '#a29bfe', bg: 'rgba(162, 155, 254, 0.25)' },
    { name: '粉色', color: '#ff6b81', bg: 'rgba(255, 107, 129, 0.25)' },
    { name: '灰色', color: '#747d8c', bg: 'rgba(116, 125, 140, 0.25)' }
];

var customColor = '#ff6b35';

// ========== 获取选中文本 ==========

function getSelectedText() {
    var selection = window.getSelection();
    if (!selection || selection.isCollapsed) return '';
    var text = selection.toString().trim();
    var editor = document.getElementById('editor');
    if (editor && editor.contains(selection.anchorNode)) {
        return text;
    }
    return '';
}

function getSelectedRange() {
    var selection = window.getSelection();
    if (!selection || selection.isCollapsed) return null;
    var editor = document.getElementById('editor');
    if (editor && editor.contains(selection.anchorNode)) {
        return selection.getRangeAt(0);
    }
    return null;
}

// ========== 颜色工具函数 ==========

function hexToRgba(hex, alpha) {
    // 色板传进来的可能是 rgb(46, 213, 115) / #2ed573 / rgba(...) 三种格式，都要认，
    // 否则会一律退回到橘色兜底色 —— 那就是「标什么颜色都变黄/橘」的根因。
    var str = String(hex || '').trim();
    var m = str.match(/rgba?\(([^)]+)\)/i);
    if (m) {
        var parts = m[1].split(',');
        var pr = parseFloat(parts[0]), pg = parseFloat(parts[1]), pb = parseFloat(parts[2]);
        if (!isNaN(pr) && !isNaN(pg) && !isNaN(pb)) {
            return 'rgba(' + pr + ', ' + pg + ', ' + pb + ', ' + alpha + ')';
        }
    }
    var hexStr = str.replace('#', '');
    if (hexStr.length === 3) {
        hexStr = hexStr[0] + hexStr[0] + hexStr[1] + hexStr[1] + hexStr[2] + hexStr[2];
    }
    if (hexStr.length === 6) {
        var r2 = parseInt(hexStr.slice(0, 2), 16);
        var g2 = parseInt(hexStr.slice(2, 4), 16);
        var b2 = parseInt(hexStr.slice(4, 6), 16);
        if (!isNaN(r2) && !isNaN(g2) && !isNaN(b2)) {
            return 'rgba(' + r2 + ', ' + g2 + ', ' + b2 + ', ' + alpha + ')';
        }
    }
    return 'rgba(255, 107, 53, ' + alpha + ')';
}

// 修复历史数据的标色：底色按 data-color 重新算，并去掉右侧那个 3px 左侧色块与内边距
function repairTextMarkerColors(editor) {
    if (!editor) return;
    var markers = editor.querySelectorAll('.text-marker[data-color]');
    for (var i = 0; i < markers.length; i++) {
        var marker = markers[i];
        var color = marker.getAttribute('data-color');
        if (!color) continue;
        marker.style.background = hexToRgba(color, 0.25);
        marker.style.borderLeft = 'none';
        marker.style.padding = '0';
    }
}

// 回车会跑到标色范围里，把 <br> 一并吞进 .text-marker，导致下一行也带底色。
// 这里把标记内的换行拆到标记外面，保证「回车后的新行没有颜色」。
function splitMarkerAtLineBreak(editor) {
    if (!editor) return;
    var markers = editor.querySelectorAll('.text-marker');
    for (var i = 0; i < markers.length; i++) {
        var marker = markers[i];
        // 只处理标记直接子节点里的换行，嵌套结构保持原样
        var children = Array.prototype.slice.call(marker.childNodes);
        var cutIndex = -1;
        for (var j = 0; j < children.length; j++) {
            if (children[j].nodeName === 'BR') { cutIndex = j; break; }
        }
        if (cutIndex === -1) continue;

        var anchor = marker;
        var tail = children.slice(cutIndex);
        for (var k = 0; k < tail.length; k++) {
            var node = tail[k];
            var after = anchor.nextSibling;
            if (after) marker.parentNode.insertBefore(node, after);
            else marker.parentNode.appendChild(node);
            anchor = node;
        }
        // 前半段已经空了（比如只剩一个换行）就把标记删掉
        if (!marker.textContent.trim() && marker.querySelectorAll('br').length === 0) {
            marker.parentNode.removeChild(marker);
        }
    }
}

function getColorFromBg(bgColor) {    // 从背景色中提取颜色值
    if (!bgColor) return '#ff6b35';
    // 如果是 rgba 格式，提取 rgb 值
    var match = bgColor.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    if (match) {
        var r = parseInt(match[1]);
        var g = parseInt(match[2]);
        var b = parseInt(match[3]);
        return '#' + [r, g, b].map(function(c) {
            var hex = c.toString(16);
            return hex.length === 1 ? '0' + hex : hex;
        }).join('');
    }
    return '#ff6b35';
}

// ========== 标记颜色功能 ==========

function applyMarkColor(colorHex) {
    var editor = document.getElementById('editor');
    if (!editor) return;
    var selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) {
        showContextToast('⚠️ 请先选中文字');
        return;
    }
    var range = selection.getRangeAt(0);
    if (range.collapsed || !selection.toString().trim()) {
        showContextToast('⚠️ 请先选中文字');
        return;
    }
    if (!editor.contains(range.commonAncestorContainer)) {
        showContextToast('⚠️ 请在正文里选中文字');
        return;
    }

    var bg = hexToRgba(colorHex, 0.25);
    var markerStyle = 'background:' + bg + ';display:inline;';

    // 选区里已有的高亮直接「改色」，而不是再套一层，
    // 否则旧的底色（标色 / 对话高亮 / 角色高亮）会透出来，看起来就像只有开头变了颜色。
    var HIGHLIGHT_SELECTOR = '.text-marker, .dialogue-content, .character-highlight, .setting-highlight';
    var existing = editor.querySelectorAll(HIGHLIGHT_SELECTOR);
    var recolored = 0;
    for (var m = 0; m < existing.length; m++) {
        var marker = existing[m];
        try {
            if (!range.intersectsNode(marker)) continue;
        } catch (e) { continue; }
        if (marker.classList.contains('text-marker')) {
            marker.style.cssText = markerStyle;
        } else {
            // 对话 / 角色 / 设定高亮：保留自己的内边距与圆角，只换底色
            marker.style.background = bg;
            marker.style.borderLeft = 'none';
        }
        marker.setAttribute('data-color', colorHex);
        recolored++;
    }

    // 按文本节点逐段包裹：整段选区都会变色，不会只染开头一小截
    var startContainer = range.startContainer;
    var endContainer = range.endContainer;
    var startOffset = range.startOffset;
    var endOffset = range.endOffset;

    var walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT, null);
    var targets = [];
    var node;
    while ((node = walker.nextNode())) {
        if (!range.intersectsNode(node)) continue;
        if (!node.nodeValue || !node.nodeValue.length) continue;
        // 已经被上面「改色」覆盖到的文字不再重复包裹
        if (node.parentNode && node.parentNode.closest && node.parentNode.closest(HIGHLIGHT_SELECTOR)) continue;
        targets.push(node);
    }

    var wrapped = [];
    targets.forEach(function(textNode) {
        var from = textNode === startContainer ? startOffset : 0;
        var to = textNode === endContainer ? endOffset : textNode.nodeValue.length;
        if (from >= to) return;
        var middle = textNode;
        if (from > 0) middle = middle.splitText(from);
        var middleLength = to - from;
        if (middleLength < middle.nodeValue.length) middle.splitText(middleLength);
        if (!middle.nodeValue.length) return;

        var mark = document.createElement('span');
        mark.className = 'text-marker';
        mark.style.cssText = markerStyle;
        mark.setAttribute('data-color', colorHex);
        middle.parentNode.insertBefore(mark, middle);
        mark.appendChild(middle);
        wrapped.push(mark);
    });

    if (!wrapped.length && !recolored) {
        showContextToast('⚠️ 没有可标记的文字');
        return;
    }

    // 选中刚标记的整段，方便连续操作
    try {
        var newRange = document.createRange();
        newRange.setStartBefore(wrapped[0]);
        newRange.setEndAfter(wrapped[wrapped.length - 1]);
        selection.removeAllRanges();
        selection.addRange(newRange);
    } catch (e) {}

    if (typeof saveCurrentChapter === 'function') {
        saveCurrentChapter();
    }

    showContextToast('✅ 已标记文字');
}

function clearMark() {
    var range = getSelectedRange();
    if (!range) {
        showContextToast('⚠️ 请先选中已标记的文字');
        return;
    }
    
    var editor = document.getElementById('editor');
    if (!editor) return;
    
    var selection = window.getSelection();
    var text = selection.toString();
    if (!text) {
        showContextToast('⚠️ 请先选中已标记的文字');
        return;
    }
    
    var container = range.commonAncestorContainer;
    var markElement = null;
    
    // 查找是否在标记元素内
    if (container.nodeType === Node.TEXT_NODE) {
        var parent = container.parentNode;
        if (parent && parent.classList && parent.classList.contains('text-marker')) {
            markElement = parent;
        }
    } else if (container.nodeType === Node.ELEMENT_NODE) {
        if (container.classList && container.classList.contains('text-marker')) {
            markElement = container;
        } else {
            // 检查子元素
            var children = container.querySelectorAll('.text-marker');
            if (children.length > 0) {
                markElement = children[0];
            }
        }
    }
    
    if (markElement) {
        var textNode = document.createTextNode(markElement.textContent);
        markElement.parentNode.replaceChild(textNode, markElement);
        // 选中替换后的文本
        var newRange = document.createRange();
        newRange.selectNodeContents(textNode);
        selection.removeAllRanges();
        selection.addRange(newRange);
        
        if (typeof saveCurrentChapter === 'function') {
            saveCurrentChapter();
        }
        showContextToast('✅ 已清除标记');
    } else {
        // 尝试查找选中范围内是否有标记
        var markers = editor.querySelectorAll('.text-marker');
        var found = false;
        for (var i = 0; i < markers.length; i++) {
            var marker = markers[i];
            if (marker.textContent === text) {
                var textNode = document.createTextNode(marker.textContent);
                marker.parentNode.replaceChild(textNode, marker);
                found = true;
                break;
            }
        }
        if (found) {
            if (typeof saveCurrentChapter === 'function') {
                saveCurrentChapter();
            }
            showContextToast('✅ 已清除标记');
        } else {
            showContextToast('⚠️ 未找到标记');
        }
    }
}

// ========== 自定义颜色选择器 ==========

function openCustomColorPicker(e) {
    if (e) e.stopPropagation();

    // 打开系统调色盘会抢走选区，先把当前选中的文字记下来
    var sel = window.getSelection();
    var savedRange = (sel && sel.rangeCount > 0) ? sel.getRangeAt(0).cloneRange() : null;
    var anchorX = (e && typeof e.clientX === 'number') ? e.clientX : 20;
    var anchorY = (e && typeof e.clientY === 'number') ? e.clientY : 20;

    var input = document.createElement('input');
    input.type = 'color';
    input.value = customColor;
    // 必须真的在视口里、且不设 pointer-events:none，Chromium 才肯弹出调色盘
    input.style.cssText = 'position:fixed;left:' + anchorX + 'px;top:' + anchorY + 'px;' +
        'width:1px;height:1px;padding:0;border:0;opacity:0.01;z-index:2147483647;';
    document.body.appendChild(input);

    var removed = false;

    function cleanup() {
        if (!removed && input.parentNode) {
            input.remove();
            removed = true;
        }
    }

    function restoreSelection() {
        if (!savedRange) return;
        try {
            var s = window.getSelection();
            s.removeAllRanges();
            s.addRange(savedRange);
        } catch (err) {}
    }

    input.onchange = function() {
        customColor = this.value;
        restoreSelection();
        applyMarkColor(customColor);
        cleanup();
        var menu = document.getElementById('customContextMenu');
        if (menu) menu.remove();
    };

    input.addEventListener('cancel', cleanup);

    // 新版 Chromium 用 showPicker()，老版本退回 click()
    var opened = false;
    if (typeof input.showPicker === 'function') {
        try { input.showPicker(); opened = true; } catch (err) { opened = false; }
    }
    if (!opened) {
        try { input.click(); } catch (err) {}
    }
    
    // 安全清理：如果用户没有选择颜色，5秒后自动清理
    setTimeout(function() {
        if (input.parentNode) {
            input.remove();
            removed = true;
        }
    }, 5000);
}

// ========== 新建功能 ==========

function createFromSelectedText(type) {
    var text = getSelectedText();
    if (!text) {
        showContextToast('⚠️ 请先选中文字');
        return;
    }
    
    switch(type) {
        case 'chapter':
            var book = getCurrentBook();
            if (!book) { showContextToast('⚠️ 请先打开一本书籍'); return; }
            var vol = getCurrentVolume();
            if (!vol) { showContextToast('⚠️ 请先选择一个分卷'); return; }
            var newChapter = new Chapter(Date.now(), text, '<p>' + text + '</p>');
            vol.chapters.push(newChapter);
            if (typeof saveAllData === 'function') saveAllData();
            if (typeof renderVolumeList === 'function') renderVolumeList();
            if (typeof renderCurrentChapter === 'function') renderCurrentChapter();
            showContextToast('✅ 已新建章节: ' + text);
            break;
            
        case 'character':
            if (typeof getCharacterData === 'function') {
                getCharacterData();
            }
            var existingPanel = document.getElementById('floatingToolPanel');
            if (existingPanel && existingPanel.getAttribute('data-tool') === 'characters') {
                addCharacterFromContext(text);
            } else {
                if (typeof openCharacterSidebar === 'function') {
                    openCharacterSidebar('characters');
                    setTimeout(function() {
                        addCharacterFromContext(text);
                    }, 400);
                } else {
                    showContextToast('⚠️ 角色功能未加载');
                }
            }
            break;
            
        case 'setting':
            if (typeof getSettingData === 'function') {
                getSettingData();
            }
            var existingPanel = document.getElementById('floatingToolPanel');
            if (existingPanel && existingPanel.getAttribute('data-tool') === 'setting') {
                addSettingFromContext(text);
            } else {
                if (typeof openSettingSidebar === 'function') {
                    openSettingSidebar('setting');
                    setTimeout(function() {
                        addSettingFromContext(text);
                    }, 400);
                } else {
                    showContextToast('⚠️ 设定功能未加载');
                }
            }
            break;
            
        case 'dictionary':
            if (typeof openDictionarySidebar === 'function') {
                openDictionarySidebar('dictionary');
                setTimeout(function() {
                    if (typeof addDictionaryEntry === 'function') {
                        var entry = addDictionaryEntry(text, '术语概念', '', '');
                        if (entry && typeof selectDictionaryEntry === 'function') {
                            selectDictionaryEntry(entry.id);
                        }
                        showContextToast('✅ 已新建词条: ' + text);
                    }
                }, 400);
            }
            break;
    }
}

// ========== 从上下文添加角色 ==========

function addCharacterFromContext(text) {
    try {
        var roots = characterData.nodes.filter(function(n) { return n.parentId === null; });
        if (roots.length === 0) {
            var newRoot = {
                id: genCharacterId(),
                parentId: null,
                type: 'folder',
                name: '📁 角色分类',
                order: 0,
                content: '角色分类'
            };
            characterData.nodes.push(newRoot);
            roots = [newRoot];
        }
        
        var parentId = roots[0].id;
        var children = getCharacterChildren(parentId);
        var newNode = {
            id: genCharacterId(),
            parentId: parentId,
            type: 'character',
            name: text,
            order: children.length,
            content: '【姓名】' + text + '\n【性别】\n【年龄】\n【外貌】\n【性格】\n【背景】\n【势力】\n【等级】\n【功法】\n【其他】'
        };
        characterData.nodes.push(newNode);
        characterData.selectedId = newNode.id;
        saveCharacterData();
        
        if (document.getElementById('characterTree')) {
            renderCharacterTree();
            updateCharacterEditor();
        }
        if (document.getElementById('compactCharacterTree')) {
            renderCompactCharacterTree();
            updateCompactCharacterEditor();
        }
        showContextToast('✅ 已新建角色: ' + text);
    } catch(e) {
        console.error('添加角色失败:', e);
        showContextToast('⚠️ 添加角色失败');
    }
}

// ========== 从上下文添加设定 ==========

function addSettingFromContext(text) {
    try {
        var roots = settingData.nodes.filter(function(n) { return n.parentId === null; });
        if (roots.length === 0) {
            var newRoot = {
                id: genSettingId(),
                parentId: null,
                type: 'folder',
                name: '📁 设定分类',
                icon: '📁',
                order: 0,
                content: '设定分类'
            };
            settingData.nodes.push(newRoot);
            roots = [newRoot];
        }
        
        var parentId = roots[0].id;
        var children = getSettingChildren(parentId);
        var newNode = {
            id: genSettingId(),
            parentId: parentId,
            type: 'setting',
            name: text,
            icon: '📄',
            order: children.length,
            content: text + '\n\n【描述】\n【类型】\n【详情】'
        };
        settingData.nodes.push(newNode);
        settingData.selectedId = newNode.id;
        saveSettingData();
        
        if (document.getElementById('settingTree')) {
            renderSettingTree();
            updateSettingEditor();
        }
        if (document.getElementById('compactSettingTree')) {
            renderCompactSettingTree();
            updateCompactSettingEditor();
        }
        showContextToast('✅ 已新建设定: ' + text);
    } catch(e) {
        console.error('添加设定失败:', e);
        showContextToast('⚠️ 添加设定失败');
    }
}

// ========== 全书搜索 ==========

function searchInBook() {
    var text = getSelectedText();
    if (!text) {
        showContextToast('⚠️ 请先选中文字');
        return;
    }
    
    if (typeof openFindReplacePanel === 'function') {
        openFindReplacePanel();
        setTimeout(function() {
            var findInput = document.getElementById('findTextFloat');
            if (findInput) {
                findInput.value = text;
                var countBtn = document.getElementById('findCountBtn');
                if (countBtn) countBtn.click();
            }
        }, 300);
    }
}

// ========== 创建右键菜单 ==========

function createContextMenu(e) {
    var existing = document.getElementById('customContextMenu');
    if (existing) existing.remove();
    
    var editor = document.getElementById('editor');
    if (!editor) return;
    if (!editor.contains(e.target)) return;
    
    e.preventDefault();
    
    var selectedText = getSelectedText();
    var hasSelection = selectedText.length > 0;
    
    var menu = document.createElement('div');
    menu.id = 'customContextMenu';
    menu.style.cssText = 'position:fixed;background:var(--panel-bg, rgba(255,255,255,0.98));backdrop-filter:blur(20px);border-radius:12px;padding:4px 0;box-shadow:0 8px 30px rgba(0,0,0,0.2);z-index:100000;min-width:200px;max-height:80vh;overflow-y:auto;border:1px solid var(--border-color, rgba(0,0,0,0.06));';
    
    var x = e.clientX;
    var y = e.clientY;
    var menuWidth = 220;
    var menuHeight = 450;
    if (x + menuWidth > window.innerWidth) x = window.innerWidth - menuWidth - 10;
    if (y + menuHeight > window.innerHeight) y = window.innerHeight - menuHeight - 10;
    if (x < 10) x = 10;
    if (y < 10) y = 10;
    menu.style.left = x + 'px';
    menu.style.top = y + 'px';
    
    // 构建菜单项
    var items = [];
    
    // 基础功能
    items.push({ label: '✂️ 剪切', action: function() { document.execCommand('cut'); } });
    items.push({ label: '📋 复制', action: function() { document.execCommand('copy'); } });
    items.push({ label: '📝 粘贴', action: function() { document.execCommand('paste'); } });
    items.push({ label: '📌 全选', action: function() { document.execCommand('selectAll'); } });
    items.push({ type: 'divider' });
    
    // 标记颜色 - 横向颜色选择器
    if (hasSelection) {
        items.push({
            type: 'colorPicker'
        });
        items.push({ type: 'divider' });
        items.push({ label: '🔗 插入链接', action: function() { if (typeof openInsertLinkDialog === 'function') openInsertLinkDialog(); } });
        items.push({ type: 'divider' });
        items.push({ label: '📖 新建章节', action: function() { createFromSelectedText('chapter'); } });
        items.push({ label: '👤 新建角色', action: function() { createFromSelectedText('character'); } });
        items.push({ label: '⚙️ 新建设定', action: function() { createFromSelectedText('setting'); } });
        items.push({ label: '📚 新建词条', action: function() { createFromSelectedText('dictionary'); } });
        items.push({ type: 'divider' });
        items.push({ label: '🔍 全书搜索', action: searchInBook });
        items.push({ label: '📊 字数统计', action: function() { 
            var text = getSelectedText();
            if (text) {
                var count = text.length;
                var chars = text.replace(/\s/g, '').length;
                showContextToast('📊 选中文字: ' + count + ' 字符 (不含空格: ' + chars + ')');
            }
        }});
    }
    
    // 渲染菜单
    function renderItems(items, parent) {
        for (var i = 0; i < items.length; i++) {
            var item = items[i];
            
            if (item.type === 'divider') {
                var divider = document.createElement('div');
                divider.style.cssText = 'height:1px;background:var(--border-color, rgba(0,0,0,0.06));margin:4px 8px;';
                parent.appendChild(divider);
                continue;
            }
            
            if (item.type === 'colorPicker') {
    // 横向颜色选择器 - 缩小按钮
    var colorContainer = document.createElement('div');
    colorContainer.style.cssText = 'padding:4px 8px;display:flex;align-items:center;gap:3px;overflow-x:auto;max-width:220px;';
    colorContainer.style.overflowX = 'auto';
    colorContainer.style.whiteSpace = 'nowrap';
    
    // 颜色按钮 - 缩小到 16px
    for (var j = 0; j < markColors.length; j++) {
        var c = markColors[j];
        var colorBtn = document.createElement('button');
        colorBtn.style.cssText = 'width:16px;height:16px;border-radius:50%;border:1.5px solid rgba(0,0,0,0.08);cursor:pointer;flex-shrink:0;background:' + c.color + ';transition:all 0.15s;outline:none;';
        colorBtn.title = c.name;
        colorBtn.onmouseenter = function() { this.style.transform = 'scale(1.2)'; this.style.borderColor = 'rgba(0,0,0,0.3)'; };
        colorBtn.onmouseleave = function() { this.style.transform = 'scale(1)'; this.style.borderColor = 'rgba(0,0,0,0.08)'; };
        colorBtn.onclick = function(e) {
            e.stopPropagation();
            var color = this.style.background;
            applyMarkColor(color);
            var menu = document.getElementById('customContextMenu');
            if (menu) menu.remove();
        };
        colorContainer.appendChild(colorBtn);
    }
    
    // 自定义颜色按钮 - 彩虹渐变
    var customBtn = document.createElement('button');
    customBtn.className = 'custom-color-btn';
    customBtn.style.cssText = 'width:16px;height:16px;border-radius:50%;border:1.5px solid rgba(0,0,0,0.08);cursor:pointer;flex-shrink:0;background:conic-gradient(from 0deg, #ff0000, #ff8800, #ffff00, #00ff00, #0088ff, #8800ff, #ff00ff, #ff0000);transition:all 0.15s;outline:none;';
    customBtn.title = '自定义颜色';
    customBtn.onmouseenter = function() { 
        this.style.transform = 'scale(1.2)'; 
        this.style.borderColor = 'rgba(0,0,0,0.3)'; 
        this.style.boxShadow = '0 0 8px rgba(0,0,0,0.2)';
    };
    customBtn.onmouseleave = function() { 
        this.style.transform = 'scale(1)'; 
        this.style.borderColor = 'rgba(0,0,0,0.08)';
        this.style.boxShadow = 'none';
    };
    customBtn.onclick = function(e) {
        e.stopPropagation();
        openCustomColorPicker(e);
    };
    colorContainer.appendChild(customBtn);
    
    // 清除标记按钮 - 缩小到 16px
    var clearBtn = document.createElement('button');
    clearBtn.style.cssText = 'width:16px;height:16px;border-radius:50%;border:1.5px solid rgba(0,0,0,0.08);cursor:pointer;flex-shrink:0;background:#f5f5f5;font-size:8px;display:flex;align-items:center;justify-content:center;transition:all 0.15s;outline:none;color:#999;';
    clearBtn.innerHTML = '✕';
    clearBtn.title = '清除标记';
    clearBtn.onmouseenter = function() { this.style.transform = 'scale(1.2)'; this.style.borderColor = '#dc3545'; this.style.color = '#dc3545'; };
    clearBtn.onmouseleave = function() { this.style.transform = 'scale(1)'; this.style.borderColor = 'rgba(0,0,0,0.08)'; this.style.color = '#999'; };
    clearBtn.onclick = function(e) {
        e.stopPropagation();
        clearMark();
        var menu = document.getElementById('customContextMenu');
        if (menu) menu.remove();
    };
    colorContainer.appendChild(clearBtn);
    
    parent.appendChild(colorContainer);
    continue;
}
            
            var div = document.createElement('div');
            div.style.cssText = 'padding:6px 16px;cursor:pointer;font-size:13px;color:var(--text-color, #333);transition:background 0.15s;';
            div.textContent = item.label;
            div.onmouseenter = function() { this.style.background = 'rgba(0,0,0,0.05)'; };
            div.onmouseleave = function() { this.style.background = ''; };
            div.onclick = function(e) {
                e.stopPropagation();
                if (this._action) this._action();
                var menu = document.getElementById('customContextMenu');
                if (menu) menu.remove();
            };
            div._action = item.action;
            parent.appendChild(div);
        }
    }
    
    renderItems(items, menu);
    document.body.appendChild(menu);
    
    setTimeout(function() {
        document.addEventListener('click', function closeMenu(e) {
            if (!menu.contains(e.target)) {
                menu.remove();
                document.removeEventListener('click', closeMenu);
            }
        });
    }, 10);
    
    document.addEventListener('keydown', function closeMenuEsc(e) {
        if (e.key === 'Escape') {
            if (document.getElementById('customContextMenu')) {
                document.getElementById('customContextMenu').remove();
                document.removeEventListener('keydown', closeMenuEsc);
            }
        }
    });
}

// ========== Toast 提示 ==========

function showContextToast(message) {
    var existing = document.getElementById('contextToast');
    if (existing) existing.remove();
    var toast = document.createElement('div');
    toast.id = 'contextToast';
    toast.style.cssText = 'position:fixed;bottom:100px;left:50%;transform:translateX(-50%);background:rgba(0,0,0,0.8);color:white;padding:8px 20px;border-radius:20px;font-size:14px;z-index:99999;pointer-events:none;backdrop-filter:blur(10px);';
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(function() {
        toast.style.opacity = '0';
        setTimeout(function() { if (toast.parentNode) toast.remove(); }, 300);
    }, 1500);
}

// ========== 初始化 ==========

function initContextMenu() {
    document.addEventListener('contextmenu', createContextMenu);
    console.log('🖱️ 右键菜单系统已初始化');
}

document.addEventListener('DOMContentLoaded', function() {
    setTimeout(initContextMenu, 500);
});

window.showContextToast = showContextToast;
window.applyMarkColor = applyMarkColor;
window.clearMark = clearMark;

console.log('🖱️ 右键菜单系统加载完成');