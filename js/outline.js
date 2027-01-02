// ========== 大纲工具 - 完整版 ==========

var outlineData = {
    nodes: [],
    selectedId: null,
    nextId: 1
};

// ========== 数据操作 ==========

function getOutlineData() {
    var bookId = currentBookId || 'global';
    var key = 'openwrite_outline_' + bookId;
    var saved = localStorage.getItem(key);
    if (saved) {
        try {
            var data = JSON.parse(saved);
            outlineData.nodes = data.nodes || [];
            // 老数据里的节点名可能带 📌 / 📚 之类的前缀，加载时统一清掉
            outlineData.nodes.forEach(function (n) { if (n) n.name = stripOutlineEmoji(n.name); });
            outlineData.selectedId = data.selectedId || null;
            outlineData.nextId = data.nextId || 1;
            return;
        } catch(e) {}
    }
    setDefaultOutlineData();
}

// 去掉节点名开头的 Emoji 前缀（项目规范：界面不用 Emoji 当图标）
function stripOutlineEmoji(name) {
    return String(name == null ? '' : name).replace(/^(?:[\u2600-\u27BF\u2B00-\u2BFF\uFE0F]|[\uD800-\uDBFF][\uDC00-\uDFFF])+\s*/, '');
}

function setDefaultOutlineData() {
    outlineData.nodes = [
        { id: 'root_1', parentId: null, type: 'folder', name: '总纲', order: 0, content: '小说总纲：世界观设定、主线脉络、人物图谱……' },
        { id: 'root_2', parentId: null, type: 'folder', name: '卷章集', order: 1, content: '各卷章目录' },
        { id: 'ch_1', parentId: 'root_2', type: 'chapter', name: '第一卷·风云初动', order: 0, content: '第一卷大纲内容...' },
        { id: 'ch_2', parentId: 'ch_1', type: 'chapter', name: '第一章 启程', order: 0, content: '第一章具体大纲...' },
        { id: 'ch_3', parentId: 'ch_1', type: 'chapter', name: '第二章 暗流', order: 1, content: '第二章具体大纲...' },
    ];
    outlineData.selectedId = 'root_1';
    outlineData.nextId = 100;
    saveOutlineData();
}

function saveOutlineData() {
    var bookId = currentBookId || 'global';
    var key = 'openwrite_outline_' + bookId;
    var data = {
        nodes: outlineData.nodes,
        selectedId: outlineData.selectedId,
        nextId: outlineData.nextId
    };
    localStorage.setItem(key, JSON.stringify(data));
}

function getOutlineChildren(parentId) {
    return outlineData.nodes.filter(function(n) { return n.parentId === parentId; }).sort(function(a, b) { return (a.order || 0) - (b.order || 0); });
}

function getOutlineNode(id) {
    return outlineData.nodes.find(function(n) { return n.id === id; });
}

function genOutlineId() {
    return 'node_' + (outlineData.nextId++);
}

function getAllDescendants(parentId) {
    var result = [];
    var children = getOutlineChildren(parentId);
    children.forEach(function(child) {
        result.push(child.id);
        result = result.concat(getAllDescendants(child.id));
    });
    return result;
}

// 数字转中文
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

// ========== 全屏模式渲染 ==========

function renderOutlineTree() {
    var container = document.getElementById('outlineTree');
    if (!container) return;
    container.innerHTML = '';
    var roots = outlineData.nodes.filter(function(n) { return n.parentId === null; }).sort(function(a, b) { return (a.order || 0) - (b.order || 0); });
    if (roots.length === 0) {
        container.innerHTML = '<div style="padding:20px;text-align:center;color:#888;font-size:13px;">暂无大纲节点<br><button onclick="addOutlineRoot()" style="margin-top:10px;padding:6px 16px;background:#9b784e;color:white;border:none;border-radius:6px;cursor:pointer;">📌 创建总纲</button></div>';
        return;
    }
    roots.forEach(function(root) {
        container.appendChild(createOutlineNodeElement(root, 0));
    });
}

function createOutlineNodeElement(node, depth) {
    var div = document.createElement('div');
    div.className = 'outline-tree-node';
    div.setAttribute('data-id', node.id);
    div.style.marginBottom = '2px';
    var header = document.createElement('div');
    header.className = 'outline-tree-header';
    header.style.cssText = 'display:flex;align-items:center;gap:6px;padding:6px 8px;border-radius:6px;cursor:pointer;transition:background 0.15s;padding-left:' + (depth * 16 + 8) + 'px;';
    if (outlineData.selectedId === node.id) {
        header.style.background = 'rgba(0,122,255,0.12)';
        header.style.fontWeight = '500';
    }
    header.setAttribute('data-id', node.id);
    var hasChildren = getOutlineChildren(node.id).length > 0;
    var toggle = document.createElement('span');
    toggle.style.cssText = 'font-size:10px;width:16px;text-align:center;cursor:pointer;color:#888;flex-shrink:0;';
    if (hasChildren) {
        var isExpanded = localStorage.getItem('outline_expanded_' + node.id) !== 'false';
        toggle.textContent = isExpanded ? '▾' : '▸';
        toggle.onclick = function(e) {
            e.stopPropagation();
            toggleOutlineFolder(node.id);
        };
    } else {
        toggle.textContent = '·';
        toggle.style.color = '#ccc';
    }
    header.appendChild(toggle);
    var icon = document.createElement('span');
    icon.style.fontSize = '16px';
    icon.style.flexShrink = '0';
    icon.textContent = node.type === 'folder' ? '📁' : '📄';
    header.appendChild(icon);
    var nameSpan = document.createElement('span');
    nameSpan.style.cssText = 'flex:1;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--text-color, #333);';
    nameSpan.textContent = node.name || '未命名';
    header.appendChild(nameSpan);
    header.onclick = function(e) {
        if (toggle.contains(e.target)) return;
        selectOutlineNode(node.id);
    };
    header.ondblclick = function(e) {
        e.stopPropagation();
        renameOutlineNode(node.id);
    };
    header.draggable = true;
    header.ondragstart = function(e) {
        e.dataTransfer.setData('text/plain', node.id);
        e.dataTransfer.effectAllowed = 'move';
        this.style.opacity = '0.5';
    };
    header.ondragend = function(e) {
        this.style.opacity = '1';
    };
    header.ondragover = function(e) {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        this.style.borderTop = '2px solid #007aff';
    };
    header.ondragleave = function(e) {
        this.style.borderTop = '';
    };
    header.ondrop = function(e) {
        e.preventDefault();
        this.style.borderTop = '';
        var sourceId = e.dataTransfer.getData('text/plain');
        if (sourceId === node.id) return;
        moveOutlineNode(sourceId, node.id);
    };
    header.oncontextmenu = function(e) {
        e.preventDefault();
        e.stopPropagation();
        showOutlineContextMenu(e.clientX, e.clientY, node.id);
    };
    div.appendChild(header);
    var children = getOutlineChildren(node.id);
    if (children.length > 0) {
        var childrenDiv = document.createElement('div');
        childrenDiv.className = 'outline-tree-children';
        var isExpanded = localStorage.getItem('outline_expanded_' + node.id) !== 'false';
        childrenDiv.style.display = isExpanded ? 'block' : 'none';
        children.forEach(function(child) {
            childrenDiv.appendChild(createOutlineNodeElement(child, depth + 1));
        });
        div.appendChild(childrenDiv);
    }
    return div;
}

function toggleOutlineFolder(nodeId) {
    var current = localStorage.getItem('outline_expanded_' + nodeId);
    var newState = current === 'false' ? 'true' : 'false';
    localStorage.setItem('outline_expanded_' + nodeId, newState);
    renderOutlineTree();
}

function selectOutlineNode(id) {
    outlineData.selectedId = id;
    saveOutlineData();
    if (document.getElementById('outlineTree')) {
        renderOutlineTree();
        updateOutlineEditor();
    }
    if (document.getElementById('compactOutlineTree')) {
        renderCompactOutlineTree();
        updateCompactEditor();
    }
}

function renameOutlineNode(id) {
    var node = getOutlineNode(id);
    if (!node) return;
    var newName = prompt('重命名：', node.name);
    if (newName && newName.trim()) {
        node.name = newName.trim();
        saveOutlineData();
        renderOutlineTree();
        updateOutlineEditor();
        updateCompactEditor();
        renderCompactOutlineTree();
    }
}

function moveOutlineNode(sourceId, targetId) {
    var source = getOutlineNode(sourceId);
    var target = getOutlineNode(targetId);
    if (!source || !target) return;
    if (source.type === 'folder') {
        var descendants = getAllDescendants(source.id);
        if (descendants.indexOf(target.id) !== -1) {
            alert('不能将文件夹移动到自己的子节点中');
            return;
        }
    }
    var newParentId = target.type === 'folder' ? target.id : target.parentId;
    if (newParentId === source.id) return;
    var oldParentId = source.parentId;
    var oldSiblings = getOutlineChildren(oldParentId);
    oldSiblings.forEach(function(s, idx) {
        if (s.id === sourceId) {
            oldSiblings.splice(idx, 1);
        }
    });
    oldSiblings.forEach(function(s, idx) { s.order = idx; });
    source.parentId = newParentId;
    var newSiblings = getOutlineChildren(newParentId);
    source.order = newSiblings.length;
    newSiblings.push(source);
    newSiblings.forEach(function(s, idx) { s.order = idx; });
    if (target.type !== 'folder') {
        var targetIndex = newSiblings.indexOf(target);
        if (targetIndex !== -1) {
            newSiblings.splice(targetIndex, 0, newSiblings.splice(newSiblings.length - 1, 1)[0]);
            newSiblings.forEach(function(s, idx) { s.order = idx; });
        }
    }
    saveOutlineData();
    renderOutlineTree();
    updateOutlineEditor();
    renderCompactOutlineTree();
    updateCompactEditor();
}

function addOutlineRoot() {
    var name = prompt('请输入总纲名称：', '总纲');
    if (!name || !name.trim()) return;
    var roots = outlineData.nodes.filter(function(n) { return n.parentId === null; });
    var newNode = {
        id: genOutlineId(),
        parentId: null,
        type: 'folder',
        name: name.trim(),
        order: roots.length,
        content: '在此撰写总纲内容...'
    };
    outlineData.nodes.push(newNode);
    outlineData.selectedId = newNode.id;
    saveOutlineData();
    renderOutlineTree();
    updateOutlineEditor();
    renderCompactOutlineTree();
    updateCompactEditor();
}

function addOutlineChild(parentId) {
    var parent = getOutlineNode(parentId);
    if (!parent) {
        alert('请先选择一个父节点');
        return;
    }
    var name = prompt('请输入新章节名称：', '新章节');
    if (!name || !name.trim()) return;
    var children = getOutlineChildren(parentId);
    var newNode = {
        id: genOutlineId(),
        parentId: parentId,
        type: 'chapter',
        name: name.trim(),
        order: children.length,
        content: '在此撰写章节细纲...'
    };
    outlineData.nodes.push(newNode);
    outlineData.selectedId = newNode.id;
    saveOutlineData();
    renderOutlineTree();
    updateOutlineEditor();
    renderCompactOutlineTree();
    updateCompactEditor();
    localStorage.setItem('outline_expanded_' + parentId, 'true');
}

function deleteOutlineNode() {
    var node = getOutlineNode(outlineData.selectedId);
    if (!node) return;
    if (outlineData.nodes.filter(function(n) { return n.parentId === null; }).length === 1 && node.parentId === null) {
        alert('至少保留一个根节点');
        return;
    }
    if (confirm('确定删除「' + node.name + '」及其所有子节点吗？')) {
        var toDelete = [node.id];
        function collectChildren(pid) {
            outlineData.nodes.filter(function(n) { return n.parentId === pid; }).forEach(function(child) {
                toDelete.push(child.id);
                collectChildren(child.id);
            });
        }
        collectChildren(node.id);
        outlineData.nodes = outlineData.nodes.filter(function(n) { return toDelete.indexOf(n.id) === -1; });
        var siblings = getOutlineChildren(node.parentId);
        siblings.forEach(function(s, idx) { s.order = idx; });
        outlineData.selectedId = outlineData.nodes.length > 0 ? outlineData.nodes[0].id : null;
        saveOutlineData();
        renderOutlineTree();
        updateOutlineEditor();
        renderCompactOutlineTree();
        updateCompactEditor();
        alert('已删除');
    }
}

function showOutlineContextMenu(x, y, nodeId) {
    var oldMenu = document.getElementById('outlineContextMenu');
    if (oldMenu) oldMenu.remove();
    var node = getOutlineNode(nodeId);
    if (!node) return;
    var menu = document.createElement('div');
    menu.id = 'outlineContextMenu';
    menu.style.cssText = 'position:fixed;background:#fff;border-radius:8px;padding:4px 0;box-shadow:0 2px 12px rgba(0,0,0,0.15);z-index:10000;min-width:140px;';
    menu.style.left = x + 'px';
    menu.style.top = y + 'px';
    var isRoot = node.parentId === null;
    var menuHtml =
        '<button data-action="add" style="display:block;width:100%;padding:8px 16px;border:none;background:none;cursor:pointer;text-align:left;font-size:13px;color:#333;">➕ 新增子节点</button>' +
        '<button data-action="rename" style="display:block;width:100%;padding:8px 16px;border:none;background:none;cursor:pointer;text-align:left;font-size:13px;color:#333;">✏️ 重命名</button>' +
        (outlineData.nodes.filter(function(n) { return n.parentId === null; }).length > 1 || !isRoot ?
            '<button data-action="delete" style="display:block;width:100%;padding:8px 16px;border:none;background:none;cursor:pointer;text-align:left;font-size:13px;color:#dc3545;">🗑 删除</button>' : '');
    menu.innerHTML = menuHtml;
    document.body.appendChild(menu);
    menu.querySelectorAll('button').forEach(function(btn) {
        btn.onclick = function(e) {
            e.stopPropagation();
            var action = this.getAttribute('data-action');
            if (action === 'add') {
                addOutlineChild(nodeId);
            } else if (action === 'rename') {
                renameOutlineNode(nodeId);
            } else if (action === 'delete') {
                deleteOutlineNode();
            }
            menu.remove();
        };
    });
    setTimeout(function() {
        document.addEventListener('click', function closeMenu(e) {
            if (!menu.contains(e.target)) { menu.remove(); document.removeEventListener('click', closeMenu); }
        });
    }, 10);
}

function updateOutlineEditor() {
    var titleInput = document.getElementById('outlineEditorTitle');
    var contentArea = document.getElementById('outlineEditorContent');
    var wordCount = document.getElementById('outlineWordCount');
    var statusEl = document.getElementById('outlineStatus');
    if (!titleInput || !contentArea) {
        return;
    }
    var node = getOutlineNode(outlineData.selectedId);
    if (node) {
        titleInput.value = node.name || '';
        contentArea.value = node.content || '';
        if (wordCount) wordCount.textContent = (node.content || '').length + ' 字';
        if (statusEl) statusEl.textContent = '已选择：' + node.name;
        var deleteBtn = document.getElementById('outlineDeleteBtn');
        if (deleteBtn) deleteBtn.style.display = 'inline-block';
    } else {
        titleInput.value = '';
        contentArea.value = '';
        if (wordCount) wordCount.textContent = '0 字';
        if (statusEl) statusEl.textContent = '请选择一个节点';
        var deleteBtn = document.getElementById('outlineDeleteBtn');
        if (deleteBtn) deleteBtn.style.display = 'none';
    }
}

function saveOutlineNode() {
    var node = getOutlineNode(outlineData.selectedId);
    if (!node) {
        alert('请先选择一个节点');
        return;
    }
    var title = document.getElementById('outlineEditorTitle').value.trim();
    var content = document.getElementById('outlineEditorContent').value;
    if (title) node.name = title;
    node.content = content;
    saveOutlineData();
    renderOutlineTree();
    updateOutlineEditor();
    renderCompactOutlineTree();
    updateCompactEditor();
    document.getElementById('outlineStatus').textContent = '✅ 已保存';
    setTimeout(function() {
        document.getElementById('outlineStatus').textContent = '已保存';
    }, 1500);
}

function searchOutlineNodes() {
    var keyword = document.getElementById('outlineSearchInput').value.trim().toLowerCase();
    var container = document.getElementById('outlineTree');
    if (!keyword) { renderOutlineTree(); return; }
    var allNodes = outlineData.nodes;
    var matchedIds = [];
    allNodes.forEach(function(n) {
        if (n.name.toLowerCase().indexOf(keyword) !== -1 || (n.content && n.content.toLowerCase().indexOf(keyword) !== -1)) {
            matchedIds.push(n.id);
        }
    });
    var items = container.querySelectorAll('.outline-tree-header');
    items.forEach(function(item) {
        var id = item.getAttribute('data-id');
        if (matchedIds.indexOf(id) !== -1) {
            item.style.background = 'rgba(255,193,7,0.3)';
            item.style.borderRadius = '4px';
        } else {
            if (outlineData.selectedId === id) {
                item.style.background = 'rgba(0,122,255,0.12)';
            } else {
                item.style.background = '';
            }
        }
    });
}

// ========== 全屏模式打开/关闭 ==========

function openOutlinePanel() {
    var existingPage = document.querySelector('.page[data-page="outline_panel"]');
    if (existingPage) {
        switchToTab('outline_panel');
        return;
    }
    var bookId = currentBookId || 'global';
    var tabId = 'outline_panel';
    openTabs.push({ id: tabId, title: '📖 大纲', type: 'outline', bookId: bookId });
    renderTabs();
    var pagesContainer = document.getElementById('pagesContainer');
    var pageDiv = document.createElement('div');
    pageDiv.className = 'page';
    pageDiv.setAttribute('data-page', tabId);
    pageDiv.innerHTML = renderOutlinePage();
    pagesContainer.appendChild(pageDiv);
    getOutlineData();
    renderOutlineTree();
    updateOutlineEditor();
    initOutlineEvents();
    switchToTab(tabId);
    var sidebar = document.querySelector('.sidebar-menu');
    if (sidebar) sidebar.style.display = 'none';
}

function closeOutlinePanel() {
    closeTab('outline_panel');
    var sidebar = document.querySelector('.sidebar-menu');
    if (sidebar) {
        var activePage = document.querySelector('.page.active');
        if (activePage && activePage.getAttribute('data-page') && activePage.getAttribute('data-page').indexOf('book_') === 0) {
            sidebar.style.display = 'none';
        } else {
            sidebar.style.display = 'flex';
        }
    }
}

function renderOutlinePage() {
    return `
        <div class="outline-container" style="display:flex;height:100%;width:100%;">
            <div class="outline-sidebar" style="width:280px;min-width:200px;max-width:400px;background:var(--panel-bg, rgba(255,255,255,0.95));backdrop-filter:blur(8px);border-right:1px solid var(--border-color, rgba(0,0,0,0.08));display:flex;flex-direction:column;flex-shrink:0;position:relative;overflow:visible;">
                <div class="outline-sidebar-header" style="display:flex;justify-content:space-between;align-items:center;padding:12px 16px;background:rgba(0,0,0,0.03);border-bottom:1px solid var(--border-color, rgba(0,0,0,0.08));flex-shrink:0;">
                    <span style="font-weight:600;">大纲目录</span>
                    <div style="display:flex;gap:6px;">
                        <button id="outlineAddRootBtn" title="新增根节点" style="background:none;border:none;cursor:pointer;font-size:16px;">
                            <img src="icons/folder.svg" width="16" height="16" alt="新增根节点">
                        </button>
                        <button id="outlineRefreshBtn" title="刷新" style="background:none;border:none;cursor:pointer;font-size:16px;">
                            <img src="icons/refresh.svg" width="16" height="16" alt="刷新">
                        </button>
                        <button id="outlineCloseBtn" title="关闭" style="background:none;border:none;cursor:pointer;font-size:16px;">
                            <img src="icons/close.svg" width="16" height="16" alt="关闭">
                        </button>
                    </div>
                </div>
                <div style="padding:8px 12px;flex-shrink:0;">
                    <input type="text" id="outlineSearchInput" placeholder="搜索大纲..." style="width:100%;padding:6px 10px 6px 32px;border:1px solid var(--border-color, #ddd);border-radius:6px;font-size:12px;background:var(--input-bg, #f8f8f8) url('icons/search.svg') no-repeat 8px center;background-size:16px 16px;color:var(--text-color, #333);">
                </div>
                <div style="display:flex;gap:6px;padding:0 12px 8px 12px;flex-shrink:0;">
                    <button id="outlineAddChapterBtn" title="新增章节" style="flex:1;background:#28a745;color:white;border:none;border-radius:4px;cursor:pointer;font-size:12px;padding:5px 0;font-weight:500;">+ 章节</button>
                    <button id="outlineAddFolderBtn" title="新增文件夹" style="flex:1;background:#9b784e;color:white;border:none;border-radius:4px;cursor:pointer;font-size:12px;padding:5px 0;font-weight:500;">
                        <img src="icons/folder.svg" width="14" height="14" alt="分卷" style="vertical-align:middle; margin-right:4px;"> 分卷
                    </button>
                </div>
                <div id="outlineTree" class="outline-tree-container" style="flex:1;overflow-y:auto;padding:8px 4px;"></div>
                <div style="padding:8px 12px;border-top:1px solid var(--border-color, rgba(0,0,0,0.08));font-size:11px;color:#888;display:flex;justify-content:space-between;flex-shrink:0;">
                    <span>节点: <span id="outlineNodeCount">0</span></span>
                    <span>💡 双击重命名 · 拖拽移动</span>
                </div>
                <div id="outlineResizeHandle" style="position:absolute;right:-4px;top:0;width:6px;height:100%;cursor:ew-resize;background:transparent;z-index:10;transition:background 0.2s;"></div>
            </div>
            <div class="outline-editor" style="flex:1;display:flex;flex-direction:column;background:var(--panel-bg, rgba(255,255,255,0.9));overflow:hidden;">
                <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 20px;border-bottom:1px solid var(--border-color, rgba(0,0,0,0.08));flex-shrink:0;">
                    <input type="text" id="outlineEditorTitle" placeholder="大纲标题" style="font-size:18px;font-weight:600;border:none;background:transparent;outline:none;flex:1;color:var(--text-color, #333);">
                    <div style="display:flex;gap:8px;">
                        <button id="outlinePinBtn" title="收起为侧边栏" style="padding:6px 12px;background:#6c757d;color:white;border:none;border-radius:6px;cursor:pointer;font-size:13px;">
                            <img src="icons/label.svg" width="14" height="14" alt="缩起" style="vertical-align:middle; margin-right:4px;"> 缩起
                        </button>
                        <button id="outlineSaveBtn" style="padding:6px 16px;background:#9b784e;color:white;border:none;border-radius:6px;cursor:pointer;">
                            <img src="icons/toolbar.svg" width="14" height="14" alt="保存" style="vertical-align:middle; margin-right:4px;"> 保存
                        </button>
                        <button id="outlineDeleteBtn" style="padding:6px 16px;background:#dc3545;color:white;border:none;border-radius:6px;cursor:pointer;">
                            <img src="icons/trash.svg" width="14" height="14" alt="删除" style="vertical-align:middle; margin-right:4px;"> 删除
                        </button>
                    </div>
                </div>
                <textarea id="outlineEditorContent" style="flex:1;padding:20px;border:none;outline:none;resize:none;font-size:14px;line-height:1.8;background:transparent;color:var(--text-color, #333);font-family:inherit;" placeholder="在此撰写大纲内容..."></textarea>
                <div class="outline-status-bar" style="padding:8px 20px;border-top:1px solid var(--border-color, rgba(0,0,0,0.08));display:flex;justify-content:space-between;font-size:12px;color:#888;flex-shrink:0;">
                    <span id="outlineWordCount">0 字</span>
                    <span id="outlineStatus">已就绪</span>
                </div>
            </div>
        </div>
    `;
}

function initOutlineEvents() {
    var closeBtn = document.getElementById('outlineCloseBtn');
    if (closeBtn) closeBtn.onclick = closeOutlinePanel;
    var saveBtn = document.getElementById('outlineSaveBtn');
    if (saveBtn) saveBtn.onclick = saveOutlineNode;
    var deleteBtn = document.getElementById('outlineDeleteBtn');
    if (deleteBtn) deleteBtn.onclick = deleteOutlineNode;
    var addRootBtn = document.getElementById('outlineAddRootBtn');
    if (addRootBtn) addRootBtn.onclick = addOutlineRoot;
    
    var addChildBtn = document.getElementById('outlineAddChildBtn');
    if (addChildBtn) {
        addChildBtn.onclick = function() {
            if (outlineData.selectedId) {
                var parent = getOutlineNode(outlineData.selectedId);
                if (parent) {
                    var children = getOutlineChildren(outlineData.selectedId);
                    var newNumber = children.length + 1;
                    var defaultName = '第' + numberToChinese(newNumber) + '章';
                    var newNode = {
                        id: genOutlineId(),
                        parentId: outlineData.selectedId,
                        type: 'chapter',
                        name: defaultName,
                        order: children.length,
                        content: '在此撰写章节细纲...'
                    };
                    outlineData.nodes.push(newNode);
                    outlineData.selectedId = newNode.id;
                    localStorage.setItem('outline_expanded_' + outlineData.selectedId, 'true');
                    saveOutlineData();
                    renderOutlineTree();
                    updateOutlineEditor();
                    renderCompactOutlineTree();
                    updateCompactEditor();
                }
            } else {
                var roots = outlineData.nodes.filter(function(n) { return n.parentId === null; });
                var newNumber = roots.length + 1;
                var defaultName = '总纲 ' + newNumber;
                var newNode = {
                    id: genOutlineId(),
                    parentId: null,
                    type: 'folder',
                    name: defaultName,
                    order: roots.length,
                    content: '在此撰写总纲内容...'
                };
                outlineData.nodes.push(newNode);
                outlineData.selectedId = newNode.id;
                saveOutlineData();
                renderOutlineTree();
                updateOutlineEditor();
                renderCompactOutlineTree();
                updateCompactEditor();
            }
        };
    }
    
    var outlineAddChapterBtn = document.getElementById('outlineAddChapterBtn');
    if (outlineAddChapterBtn) {
        outlineAddChapterBtn.onclick = function() {
            if (outlineData.selectedId) {
                var parent = getOutlineNode(outlineData.selectedId);
                if (parent) {
                    var children = getOutlineChildren(outlineData.selectedId);
                    var newNumber = children.length + 1;
                    var defaultName = '第' + numberToChinese(newNumber) + '章';
                    var newNode = {
                        id: genOutlineId(),
                        parentId: outlineData.selectedId,
                        type: 'chapter',
                        name: defaultName,
                        order: children.length,
                        content: '在此撰写章节细纲...'
                    };
                    outlineData.nodes.push(newNode);
                    outlineData.selectedId = newNode.id;
                    localStorage.setItem('outline_expanded_' + outlineData.selectedId, 'true');
                    saveOutlineData();
                    renderOutlineTree();
                    updateOutlineEditor();
                    renderCompactOutlineTree();
                    updateCompactEditor();
                }
            } else {
                var roots = outlineData.nodes.filter(function(n) { return n.parentId === null; });
                var newNumber = roots.length + 1;
                var defaultName = '总纲 ' + newNumber;
                var newNode = {
                    id: genOutlineId(),
                    parentId: null,
                    type: 'folder',
                    name: defaultName,
                    order: roots.length,
                    content: '在此撰写总纲内容...'
                };
                outlineData.nodes.push(newNode);
                outlineData.selectedId = newNode.id;
                saveOutlineData();
                renderOutlineTree();
                updateOutlineEditor();
                renderCompactOutlineTree();
                updateCompactEditor();
            }
        };
    }
    
    var outlineAddFolderBtn = document.getElementById('outlineAddFolderBtn');
    if (outlineAddFolderBtn) {
        outlineAddFolderBtn.onclick = function() {
            if (outlineData.selectedId) {
                var parent = getOutlineNode(outlineData.selectedId);
                if (parent) {
                    var children = getOutlineChildren(outlineData.selectedId);
                    var newNumber = children.length + 1;
                    var defaultName = '分卷 ' + newNumber;
                    var newNode = {
                        id: genOutlineId(),
                        parentId: outlineData.selectedId,
                        type: 'folder',
                        name: defaultName,
                        order: children.length,
                        content: '📁 文件夹内容'
                    };
                    outlineData.nodes.push(newNode);
                    outlineData.selectedId = newNode.id;
                    localStorage.setItem('outline_expanded_' + outlineData.selectedId, 'true');
                    saveOutlineData();
                    renderOutlineTree();
                    updateOutlineEditor();
                    renderCompactOutlineTree();
                    updateCompactEditor();
                }
            } else {
                var roots = outlineData.nodes.filter(function(n) { return n.parentId === null; });
                var newNumber = roots.length + 1;
                var defaultName = '📁 总纲 ' + newNumber;
                var newNode = {
                    id: genOutlineId(),
                    parentId: null,
                    type: 'folder',
                    name: defaultName,
                    order: roots.length,
                    content: '📁 文件夹内容'
                };
                outlineData.nodes.push(newNode);
                outlineData.selectedId = newNode.id;
                saveOutlineData();
                renderOutlineTree();
                updateOutlineEditor();
                renderCompactOutlineTree();
                updateCompactEditor();
            }
        };
    }
    
    var refreshBtn = document.getElementById('outlineRefreshBtn');
    if (refreshBtn) {
        refreshBtn.onclick = function() {
            getOutlineData();
            renderOutlineTree();
            updateOutlineEditor();
            renderCompactOutlineTree();
            updateCompactEditor();
        };
    }
    var searchInput = document.getElementById('outlineSearchInput');
    if (searchInput) searchInput.oninput = searchOutlineNodes;
    var pinBtn = document.getElementById('outlinePinBtn');
    if (pinBtn) {
        pinBtn.onclick = function() {
            closeOutlinePanel();
            setTimeout(function() {
                openToolSidebar('outline');
            }, 150);
        };
    }
    var contentArea = document.getElementById('outlineEditorContent');
    var titleInput = document.getElementById('outlineEditorTitle');
    var saveTimer = null;
    if (contentArea) {
        contentArea.oninput = function() {
            var node = getOutlineNode(outlineData.selectedId);
            if (node) {
                node.content = this.value;
                document.getElementById('outlineWordCount').textContent = this.value.length + ' 字';
                document.getElementById('outlineStatus').textContent = '✏️ 未保存';
                clearTimeout(saveTimer);
                saveTimer = setTimeout(function() {
                    saveOutlineData();
                    document.getElementById('outlineStatus').textContent = '✅ 已保存';
                    setTimeout(function() {
                        document.getElementById('outlineStatus').textContent = '已保存';
                    }, 1000);
                }, 500);
            }
        };
    }
    if (titleInput) {
        titleInput.oninput = function() {
            var node = getOutlineNode(outlineData.selectedId);
            if (node && this.value.trim()) {
                node.name = this.value.trim();
                saveOutlineData();
                renderOutlineTree();
                renderCompactOutlineTree();
            }
        };
    }
    var handle = document.getElementById('outlineResizeHandle');
    var sidebar = document.querySelector('.outline-sidebar');
    if (handle && sidebar) {
        var isResizing = false;
        var startX = 0;
        var startWidth = 0;
        handle.onmousedown = function(e) {
            e.preventDefault();
            isResizing = true;
            startX = e.clientX;
            startWidth = sidebar.offsetWidth;
            document.body.style.cursor = 'ew-resize';
            document.onmousemove = function(ev) {
                if (!isResizing) return;
                var newWidth = startWidth + (ev.clientX - startX);
                if (newWidth < 150) newWidth = 150;
                if (newWidth > 400) newWidth = 400;
                sidebar.style.width = newWidth + 'px';
                sidebar.style.minWidth = newWidth + 'px';
            };
            document.onmouseup = function() {
                isResizing = false;
                document.body.style.cursor = '';
                document.onmousemove = null;
                document.onmouseup = null;
            };
        };
        handle.onmouseenter = function() { this.style.background = 'rgba(0,122,255,0.4)'; };
        handle.onmouseleave = function() { this.style.background = 'transparent'; };
    }
    updateNodeCount();
}

function updateNodeCount() {
    var count = outlineData.nodes.length;
    var el = document.getElementById('outlineNodeCount');
    if (el) el.textContent = count;
}

// ========== 通用侧边栏打开函数 ==========

function openToolSidebar(tool) {
    // 再点一次同一个工具 = 收起面板（和右侧 X 等效）
    var currentPanel = document.getElementById('floatingToolPanel');
    if (currentPanel && tool && currentPanel.getAttribute('data-tool') === tool) {
        currentPanel.remove();
        var rightBar = document.getElementById('rightSidebar');
        if (rightBar) {
            rightBar.style.width = '60px';
            rightBar.style.minWidth = '60px';
        }
        if (typeof updateSidebarVisibility === 'function') updateSidebarVisibility();
        return;
    }

    // 该工具若已经以标签页方式打开，直接切回那个标签页
    if (tool) {
        var tabPage = document.querySelector('.page[data-page="tool_' + tool + '"]');
        if (tabPage) {
            var pinPanel = document.getElementById('floatingToolPanel');
            if (pinPanel) pinPanel.remove();
            if (typeof switchToTab === 'function') switchToTab('tool_' + tool);
            return;
        }
    }
    var sidebar = document.querySelector('.sidebar-menu');
    if (sidebar) { sidebar.style.display = 'none'; }
    var existingPanel = document.getElementById('floatingToolPanel');
    if (existingPanel) { existingPanel.remove(); }
    var rightSidebar = document.getElementById('rightSidebar');
    if (rightSidebar) {
        rightSidebar.classList.remove('collapsed');
        rightSidebar.style.display = 'flex';
        rightSidebar.style.width = '60px';
        rightSidebar.style.minWidth = '60px';
        localStorage.setItem('rightSidebar_collapsed', 'false');
    }
    var detailMain = document.querySelector('.detail-main');
    if (!detailMain) {
        return;
    }
    var panel = document.createElement('div');
    panel.id = 'floatingToolPanel';
    panel.setAttribute('data-tool', tool);
    panel.style.cssText = 'width:420px;min-width:350px;max-width:550px;height:100%;background:var(--panel-bg, rgba(255,255,255,0.98));backdrop-filter:blur(12px);border-left:1px solid var(--border-color, rgba(0,0,0,0.08));border-right:1px solid var(--border-color, rgba(0,0,0,0.08));display:flex;flex-direction:column;flex-shrink:0;overflow:hidden;z-index:10;transition:width 0.2s ease;box-shadow:-2px 0 12px rgba(0,0,0,0.08);';
    var editor = document.querySelector('.detail-editor');
    if (editor && editor.nextSibling) {
        detailMain.insertBefore(panel, editor.nextSibling);
    } else {
        detailMain.appendChild(panel);
    }
    switch(tool) {
        case 'outline':
            panel.innerHTML = renderCompactOutlinePanel();
            getOutlineData();
            renderCompactOutlineTree();
            updateCompactEditor();
            renderCompactOutlineGraphArea();
            bindCompactOutlineEvents();
            break;
        case 'timeline':
            panel.innerHTML = renderCompactTimelinePanel();
            getTimelineData();
            renderCompactTimelineTree();
            updateCompactTimelineEditor();
            bindCompactTimelineEvents();
            break;
        case 'characters':
            panel.innerHTML = renderCompactCharacterPanel();
            getCharacterData();
            renderCompactCharacterTree();
            updateCompactCharacterEditor();
            bindCompactCharacterEvents();
            break;
        case 'setting':
            panel.innerHTML = renderCompactSettingPanel();
            getSettingData();
            renderCompactSettingTree();
            updateCompactSettingEditor();
            bindCompactSettingEvents();
            break;
        case 'relation':
            panel.innerHTML = renderCompactRelationPanel();
            getRelationData();
            renderCompactRelationEntities();
            renderCompactRelationList();
            setTimeout(function() {
                initCompactRelationCanvas();
            }, 200);
            bindCompactRelationEvents();
            break;
        case 'whiteboard':
            try {
                panel.innerHTML = renderCompactWhiteboardPanel();
                getWhiteboardData();
                renderCompactWhiteboardCards();
                renderCompactWhiteboardLines();
                bindCompactWhiteboardEvents();
            } catch(e) {
                panel.innerHTML = '<div style="padding:20px;text-align:center;color:#888;">白板加载失败，请刷新后重试</div>';
            }
            break;
        case 'namegen':
            try {
                panel.innerHTML = renderCompactNameGenPanel();
                loadNameGenSettings();
                renderCompactNameGenFavorites();
                bindCompactNameGenEvents();
            } catch(e) {
                panel.innerHTML = '<div style="padding:20px;text-align:center;color:#888;">起名生成器加载失败，请刷新后重试</div>';
            }
            break;
        case 'painter':
            try {
                panel.innerHTML = renderCompactPainterPanel();
                bindCompactPainterEvents();
            } catch (e) {
                panel.innerHTML = '<div style="padding:20px;text-align:center;color:#888;">画师加载失败，请刷新后重试</div>';
            }
            break;
        case 'notes':
            panel.innerHTML = renderCompactNotePanel();
            getNoteData();
            renderCompactNoteTree();
            updateCompactNoteEditor();
            bindCompactNoteEvents();
            break;
        case 'dictionary':
            try {
                panel.innerHTML = renderCompactDictionaryPanel();
                getDictionaryData();
                setTimeout(function() {
                    renderCompactDictionaryTree();
                    updateCompactDictionaryEditor();
                    bindCompactDictionaryEvents();
                    renderCompactDictionaryStats();
                }, 50);
            } catch(e) {
                panel.innerHTML = '<div style="padding:20px;text-align:center;color:#888;">词典加载失败，请刷新后重试</div>';
            }
            break;
        case 'dialogue':
    panel.innerHTML = renderDialoguePanel();
    getDialogueData();
    bindDialogueEvents();
    break;
        case 'history':
            // 章节历史：三栏对比，与大纲/双开同款浮动面板
            if (typeof window.renderChapterHistoryCompactPanel === 'function') {
                panel.style.width = '660px';
                panel.style.maxWidth = '860px';
                panel.innerHTML = window.renderChapterHistoryCompactPanel();
                if (typeof window.bindChapterHistoryCompactEvents === 'function') {
                    window.bindChapterHistoryCompactEvents(panel);
                }
            } else {
                panel.innerHTML = '<div style="padding:20px;text-align:center;color:#888;">历史加载失败，请刷新后重试</div>';
            }
            break;
        case 'dual':
            // 双开：小窗形式，由 books.js 渲染
            if (typeof window.renderDualCompactPanel === 'function') {
                window.renderDualCompactPanel(panel);
            } else {
                panel.innerHTML = '<div style="padding:20px;text-align:center;color:#888;">双开加载失败，请刷新后重试</div>';
            }
            break;
        default:
            panel.innerHTML = '<div style="padding:20px;text-align:center;color:#888;">工具加载中...</div>';
    }
    // 头部加「标签页」按钮（双开/历史自身已有整页入口，跳过）
    if (tool !== 'dual' && tool !== 'history') bindFloatingPanelTabButton(panel, tool);
    // 保存按钮统一改成「已保存 / 未保存」状态灯
    autoAttachSaveStatusChip(panel);
    hookPanelSaveFunctions();
    setTimeout(function() {
        var toolItems = document.querySelectorAll('.sidebar-tool-item');
        toolItems.forEach(function(item) {
            if (item.getAttribute('data-tool') === tool) {
                item.style.background = 'rgba(0,122,255,0.15)';
                item.style.borderRadius = '8px';
                item.style.color = '#007aff';
            } else {
                item.style.background = '';
                item.style.borderRadius = '';
                item.style.color = '';
            }
        });
    }, 200);
}

function closeFloatingPanel() {
    var panel = document.getElementById('floatingToolPanel');
    if (panel) { panel.remove(); }
    var rightSidebar = document.getElementById('rightSidebar');
    if (rightSidebar) {
        rightSidebar.style.width = '60px';
        rightSidebar.style.minWidth = '60px';
    }
}

// ========== 工具面板 -> 标签页 ==========
// 标签页模式下：标题与图标（key 与 openToolSidebar 的 tool 一致）
var TOOL_TAB_META = {
    outline: { title: '大纲', icon: 'list-tree' },
    timeline: { title: '时间线', icon: 'clock' },
    characters: { title: '角色', icon: 'users' },
    setting: { title: '设定', icon: 'wrench' },
    relation: { title: '关系图', icon: 'network' },
    whiteboard: { title: '无边记', icon: 'grid-2x2' },
    namegen: { title: '起名', icon: 'pen-line' },
    painter: { title: '画师', icon: 'palette' },
    notes: { title: '笔记', icon: 'notebook' },
    dictionary: { title: '词典', icon: 'library' },
    dialogue: { title: '对话高亮', icon: 'message-circle' }
};

// 在面板头部的展开按钮左侧插入「标签页」按钮
function bindFloatingPanelTabButton(panel, tool) {
    if (!panel) return;
    var expandBtn = panel.querySelector('[id$="ExpandBtn"]');
    if (!expandBtn || !expandBtn.parentElement) return;
    if (panel.querySelector('#floatingPanelToTabBtn')) return;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'floatingPanelToTabBtn';
    btn.className = 'wps-panel-btn';
    btn.title = '在标签页中打开';
    btn.innerHTML = (typeof WPS !== 'undefined' && WPS.icon) ? WPS.icon('layout-panel-left') : '▤';
    btn.onclick = function(e) {
        e.stopPropagation();
        moveFloatingPanelToTab(tool, panel);
    };
    expandBtn.parentElement.insertBefore(btn, expandBtn);
}

// 把浮动面板整体挪进一个标签页（单屏用户可以在标签间切换）
function moveFloatingPanelToTab(tool, panel) {
    if (!tool || !panel) return;
    var meta = TOOL_TAB_META[tool] || { title: tool, icon: 'layout-panel-left' };
    var tabId = 'tool_' + tool;

    var existPage = document.querySelector('.page[data-page="' + tabId + '"]');
    if (existPage) {
        if (typeof switchToTab === 'function') switchToTab(tabId);
        return;
    }

    // 面板不再是浮动面板，改为整页内容
    panel.removeAttribute('id');
    panel.setAttribute('data-tool-tab', tool);
    panel.style.cssText = 'width:100%;height:100%;display:flex;flex-direction:column;overflow:hidden;background:var(--panel-bg, rgba(255,255,255,0.95));border:none;box-shadow:none;';

    var pageDiv = document.createElement('div');
    pageDiv.className = 'page tool-panel-page';
    pageDiv.setAttribute('data-page', tabId);
    pageDiv.appendChild(panel);
    document.getElementById('pagesContainer').appendChild(pageDiv);

    openTabs.push({ id: tabId, title: meta.title, type: tool, icon: meta.icon });
    renderTabs();

    // 标签页模式下，面板上的关闭按钮改为关闭该标签页
    var closeBtn = panel.querySelector('[id$="CloseBtn"]');
    if (closeBtn) {
        closeBtn.onclick = function() {
            if (typeof closeTab === 'function') closeTab(tabId);
        };
    }

    // 已经在这个标签页里了，头部第一个按钮改成「折叠为侧栏小窗」
    var toTabBtn = panel.querySelector('#floatingPanelToTabBtn');
    if (toTabBtn) {
        toTabBtn.id = 'floatingPanelToSidebarBtn';
        toTabBtn.title = '折叠为侧栏小窗';
        toTabBtn.innerHTML = (typeof WPS !== 'undefined' && WPS.icon) ? WPS.icon('panel-right') : '▥';
        toTabBtn.onclick = function() {
            if (typeof closeTab === 'function') closeTab(tabId);
            setTimeout(function() {
                if (typeof openToolSidebar === 'function') openToolSidebar(tool);
            }, 60);
        };
    }

    // 复位右侧工具栏（面板已不在浮动状态）
    if (typeof closeFloatingPanel === 'function') closeFloatingPanel();
    if (typeof switchToTab === 'function') switchToTab(tabId);
}

window.moveFloatingPanelToTab = moveFloatingPanelToTab;

// 面板头部的展开按钮 -> 工具名（用于自动补「标签页」按钮）
var EXPAND_BTN_TOOL = {
    compactOutlineExpandBtn: 'outline',
    compactTimelineExpandBtn: 'timeline',
    compactCharacterExpandBtn: 'characters',
    compactSettingExpandBtn: 'setting',
    compactRelationExpandBtn: 'relation',
    compactWbExpandBtn: 'whiteboard',
    compactNameGenExpandBtn: 'namegen',
    compactPainterExpandBtn: 'painter',
    compactNoteExpandBtn: 'notes',
    compactDictExpandBtn: 'dictionary'
};

function autoAttachTabButton(panel) {
    if (!panel || panel.getAttribute('data-tool-tab')) return;
    var expandBtn = panel.querySelector('[id$="ExpandBtn"]');
    if (!expandBtn) return;
    var tool = EXPAND_BTN_TOOL[expandBtn.id];
    if (tool) bindFloatingPanelTabButton(panel, tool);
}

// ===== 面板保存状态灯：把「保存」按钮换成「已保存 / 未保存」 =====
function autoAttachSaveStatusChip(panel) {
    if (!panel || panel.getAttribute('data-save-chip') === '1') return;
    var btn = panel.querySelector('button[id$="SaveBtn"][title="保存"]');
    if (!btn) return;
    panel.setAttribute('data-save-chip', '1');
    btn.style.display = 'none';
    var chip = document.createElement('span');
    chip.className = 'panel-save-chip is-saved';
    chip.setAttribute('role', 'button');
    chip.title = '已保存';
    chip.innerHTML = '<span class="panel-save-chip-text">已保存</span><span class="panel-save-dot"></span>';
    btn.parentNode.insertBefore(chip, btn.nextSibling);
    var setState = function(saved) {
        chip.classList.toggle('is-unsaved', !saved);
        var txt = chip.querySelector('.panel-save-chip-text');
        if (txt) txt.textContent = saved ? '已保存' : '未保存';
        chip.title = saved ? '已保存' : '有未保存改动，点击保存';
    };
    chip.addEventListener('click', function() {
        btn.click();
        setTimeout(function() { setState(true); }, 0);
    });
    panel.addEventListener('input', function() { setState(false); }, true);
    panel.addEventListener('change', function() { setState(false); }, true);
    panel.__setSaveState = setState;
}

function markOpenPanelSaved() {
    var panel = document.getElementById('floatingToolPanel');
    if (panel && typeof panel.__setSaveState === 'function') panel.__setSaveState(true);
}

// 模块自身的保存函数执行后，把状态灯转绿
function hookPanelSaveFunctions() {
    ['saveOutlineData', 'saveTimelineData', 'saveCharacterData', 'saveSettingData',
     'saveNoteData', 'saveDictionaryData', 'saveRelationData', 'saveWhiteboardData'].forEach(function(name) {
        var fn = window[name];
        if (typeof fn !== 'function' || fn.__statusHooked) return;
        var wrapped = function() {
            var result = fn.apply(this, arguments);
            markOpenPanelSaved();
            return result;
        };
        wrapped.__statusHooked = true;
        window[name] = wrapped;
    });
}

// 各工具的浮动面板由各自模块插入 DOM，这里统一监听并补上「标签页」按钮
(function watchFloatingPanels() {
    if (typeof MutationObserver !== 'function' || !document.body) return;
    var observer = new MutationObserver(function(list) {
        for (var i = 0; i < list.length; i++) {
            var nodes = list[i].addedNodes;
            for (var j = 0; j < nodes.length; j++) {
                var node = nodes[j];
                if (!node || node.nodeType !== 1) continue;
                if (node.id === 'floatingToolPanel') {
                    autoAttachTabButton(node);
                    autoAttachSaveStatusChip(node);
                } else if (node.querySelector && node.querySelector('#floatingToolPanel')) {
                    var found = node.querySelector('#floatingToolPanel');
                    autoAttachTabButton(found);
                    autoAttachSaveStatusChip(found);
                }
                hookPanelSaveFunctions();
            }
        }
    });
    observer.observe(document.body, { childList: true, subtree: true });
})();

function renderCompactOutlinePanel() {
    return `
        <div style="display:flex;flex-direction:column;height:100%;width:100%;">
            <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 14px;border-bottom:1px solid var(--border-color, rgba(0,0,0,0.08));flex-shrink:0;">
                <span style="font-weight:600;font-size:14px;">大纲</span>
                <div style="display:flex;gap:4px;">
                    <button id="compactOutlineExpandBtn" title="新窗口打开" style="background:none;border:none;cursor:pointer;font-size:14px;padding:2px 8px;border-radius:4px;">⤢</button>
                    <button id="compactOutlineCloseBtn" title="关闭面板" style="background:none;border:none;cursor:pointer;font-size:14px;padding:2px 8px;border-radius:4px;">✕</button>
                </div>
            </div>
            <div style="display:flex;flex:1;overflow:hidden;">
                <div id="compactOutlineTreeCol" style="width:150px;min-width:110px;max-width:280px;flex:0 0 auto;border-right:1px solid var(--border-color, rgba(0,0,0,0.08));display:flex;flex-direction:column;overflow:hidden;">
                    <div style="padding:4px 8px;flex-shrink:0;">
                        <input type="text" id="outlineSearchInput" placeholder="搜索..." style="width:100%;padding:6px 10px 6px 32px;border:1px solid var(--border-color, #ddd);border-radius:6px;font-size:12px;background:var(--input-bg, #f8f8f8) url('icons/search.svg') no-repeat 8px center;background-size:16px 16px;color:var(--text-color, #333);">
                    </div>
                    <div style="display:flex;gap:6px;padding:4px 8px 6px 8px;flex-shrink:0;">
                        <button id="compactOutlineAddBtn" title="新增章节" style="flex:1;background:#28a745;color:white;border:none;border-radius:4px;cursor:pointer;font-size:12px;padding:4px 0;font-weight:500;">新章节</button>
                        <button id="compactOutlineAddFolderBtn" title="新增文件夹" style="flex:1;background:#9b784e;color:white;border:none;border-radius:4px;cursor:pointer;font-size:12px;padding:4px 0;font-weight:500;">新分卷</button>
                    </div>
                    <div id="compactOutlineTree" style="flex:1;overflow-y:auto;padding:4px 4px;"></div>
                    <div style="padding:3px 10px;border-top:1px solid var(--border-color, rgba(0,0,0,0.08));font-size:10px;color:#888;flex-shrink:0;display:flex;justify-content:space-between;">
                        <span>节点: <span id="compactNodeCount">0</span></span>
                        <span>📌 点击选择</span>
                    </div>
                </div>
                <div class="outline-col-splitter" data-col="left" title="拖拽调整宽度"></div>
                <div id="compactOutlineGraphWrap" style="display:none;flex:1;min-width:0;border-right:1px solid var(--border-color, rgba(0,0,0,0.08));flex-direction:column;overflow:hidden;">
                    <div style="padding:4px 10px;border-bottom:1px solid var(--border-color, rgba(0,0,0,0.08));font-size:11px;color:#888;flex-shrink:0;display:flex;justify-content:space-between;align-items:center;">
                        <span>图形预览</span>
                        <span style="font-size:10px;">点击节点可选中</span>
                    </div>
                    <div id="compactOutlineGraph" style="flex:1;overflow:auto;min-height:0;"></div>
                </div>
                <div id="compactOutlineEditorSplitter" class="outline-col-splitter" data-col="editor" title="拖拽调整宽度"></div>
                <div id="compactOutlineEditorCol" style="flex:1;display:flex;flex-direction:column;overflow:hidden;min-width:0;">
                    <div style="padding:6px 12px;border-bottom:1px solid var(--border-color, rgba(0,0,0,0.08));flex-shrink:0;display:flex;gap:6px;align-items:center;">
                        <span id="compactOutlinePin" title="总纲" style="display:none;align-items:center;flex-shrink:0;color:#9b784e;"></span>
                        <input type="text" id="compactOutlineTitle" placeholder="标题" style="flex:1;min-width:0;font-size:15px;font-weight:600;border:none;background:transparent;outline:none;color:var(--text-color, #333);">
                        <button id="compactOutlineViewBtn" title="切换视图：文本 / 横轴导图 / 纵轴导图 / 鱼骨图" style="background:none;border:none;cursor:pointer;font-size:11px;padding:2px 6px;border-radius:4px;color:#666;flex-shrink:0;">${({ text: '文本', h: '横轴', v: '纵轴', fishbone: '鱼骨' })[compactOutlineViewMode] || '文本'} ▾</button>
                        <button id="compactOutlineSaveBtn" title="保存" style="background:#9b784e;color:white;border:none;border-radius:4px;cursor:pointer;font-size:11px;padding:2px 10px;">💾</button>
                    </div>
                    <textarea id="compactOutlineContent" style="flex:1;padding:10px 12px;border:none;outline:none;resize:none;font-size:13px;line-height:1.8;background:transparent;color:var(--text-color, #333);font-family:inherit;" placeholder="在此撰写大纲内容..."></textarea>
                    <div style="padding:3px 12px;border-top:1px solid var(--border-color, rgba(0,0,0,0.08));font-size:10px;color:#888;display:flex;justify-content:space-between;flex-shrink:0;">
                        <span style="display:inline-flex;align-items:center;gap:6px;"><span id="compactWordCount">0 字</span><span style="position:relative;display:inline-flex;align-items:center;"><span id="compactOutlineSaveState">已保存</span><span id="compactOutlineSaveDot" class="status-dot" title="已保存"></span></span></span>
                        <span id="compactStatus">已就绪</span>
                    </div>
                </div>
            </div>
        </div>
    `;
}

// ===== 大纲视图：文本 / 横轴导图 / 纵轴导图 / 鱼骨图 =====
var compactOutlineViewMode = localStorage.getItem('outline_view_mode') || 'text';

function outlineNodeLabel(node) {
    return (node.name || '未命名').replace(/^[📌📁📄]\s*/, '');
}

function selectOutlineNode(id) {
    outlineData.selectedId = id;
    if (typeof saveOutlineData === 'function') saveOutlineData();
    renderCompactOutlineTree();
    updateCompactEditor();
    renderCompactOutlineGraphArea();
}

// 三栏宽度（可拖拽调整，记住上次的位置）
var outlineLeftWidth = parseInt(localStorage.getItem('outline_col_left'), 10) || 150;
var outlineEditorWidth = parseInt(localStorage.getItem('outline_col_editor'), 10) || 200;

function applyOutlineColumnWidths() {
    var treeCol = document.getElementById('compactOutlineTreeCol');
    var editorCol = document.getElementById('compactOutlineEditorCol');
    var isGraph = compactOutlineViewMode && compactOutlineViewMode !== 'text';
    if (treeCol) treeCol.style.width = outlineLeftWidth + 'px';
    if (editorCol && isGraph) editorCol.style.flex = '0 0 ' + outlineEditorWidth + 'px';
}

// 鼠标拖动栏目之间的分隔条调整宽度
function bindOutlineColumnResize() {
    var splitters = document.querySelectorAll('.outline-col-splitter');
    for (var i = 0; i < splitters.length; i++) {
        (function(sp) {
            sp.onmousedown = function(e) {
                e.preventDefault();
                var col = sp.getAttribute('data-col');
                var treeCol = document.getElementById('compactOutlineTreeCol');
                var editorCol = document.getElementById('compactOutlineEditorCol');
                var startX = e.clientX;
                var startLeft = treeCol ? treeCol.offsetWidth : 150;
                var startEditor = editorCol ? editorCol.offsetWidth : 200;
                var hostW = sp.parentElement ? sp.parentElement.clientWidth : 600;
                document.body.style.cursor = 'col-resize';

                function onMove(ev) {
                    var dx = ev.clientX - startX;
                    if (col === 'left') {
                        outlineLeftWidth = Math.max(110, Math.min(280, startLeft + dx));
                        if (treeCol) treeCol.style.width = outlineLeftWidth + 'px';
                    } else {
                        outlineEditorWidth = Math.max(150, Math.min(hostW - 200, startEditor - dx));
                        if (editorCol) editorCol.style.flex = '0 0 ' + outlineEditorWidth + 'px';
                    }
                }

                function onUp() {
                    document.removeEventListener('mousemove', onMove);
                    document.removeEventListener('mouseup', onUp);
                    document.body.style.cursor = '';
                    localStorage.setItem('outline_col_left', outlineLeftWidth);
                    localStorage.setItem('outline_col_editor', outlineEditorWidth);
                }

                document.addEventListener('mousemove', onMove);
                document.addEventListener('mouseup', onUp);
            };
        })(splitters[i]);
    }
}

// 图形区域：仅在切换到导图/鱼骨时显示，目录列表始终保持原样
function renderCompactOutlineGraphArea() {
    var wrap = document.getElementById('compactOutlineGraphWrap');
    var graph = document.getElementById('compactOutlineGraph');
    var editorCol = document.getElementById('compactOutlineEditorCol');
    var panel = document.getElementById('floatingToolPanel');
    var isGraph = compactOutlineViewMode && compactOutlineViewMode !== 'text';
    if (wrap) wrap.style.display = isGraph ? 'flex' : 'none';
    var editorSplitter = document.getElementById('compactOutlineEditorSplitter');
    if (editorSplitter) editorSplitter.style.display = isGraph ? 'block' : 'none';
    if (editorCol) editorCol.style.flex = isGraph ? '0 0 200px' : '1';
    applyOutlineColumnWidths();
    if (panel) {
        if (isGraph) {
            // 宽度按可用空间计算，避免三栏把右侧按钮挤出可视区
            var host = panel.parentElement;
            var avail = host ? host.clientWidth : window.innerWidth;
            var target = Math.max(480, Math.min(860, avail - 180));
            panel.style.width = target + 'px';
            panel.style.maxWidth = 'none';
        } else {
            panel.style.width = '420px';
            panel.style.maxWidth = '550px';
        }
    }
    if (!isGraph || !graph) return;
    graph.innerHTML = '';
    renderCompactOutlineGraph(graph);
}

function createOutlineGraphNode(node, orientation) {
    var row = document.createElement('div');
    row.className = orientation === 'h' ? 'o-hrow' : 'o-vrow';
    var box = document.createElement('div');
    box.className = 'o-gnode' + (node.id === outlineData.selectedId ? ' is-active' : '');
    box.textContent = outlineNodeLabel(node);
    box.title = node.name || '';
    box.onclick = function(e) {
        e.stopPropagation();
        selectOutlineNode(node.id);
    };
    row.appendChild(box);
    var children = getOutlineChildren(node.id).sort(function(a, b) { return (a.order || 0) - (b.order || 0); });
    if (children.length > 0) {
        var kids = document.createElement('div');
        kids.className = orientation === 'h' ? 'o-hchildren' : 'o-vchildren';
        children.forEach(function(child) {
            kids.appendChild(createOutlineGraphNode(child, orientation));
        });
        row.appendChild(kids);
    }
    return row;
}

function renderOutlineFishbone(container, roots) {
    var ns = 'http://www.w3.org/2000/svg';
    var width = Math.max(container.clientWidth || 320, 340);
    var height = Math.max(container.clientHeight || 300, 240);
    var midY = height / 2;
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', width);
    svg.setAttribute('height', height);
    svg.style.display = 'block';
    svg.style.minWidth = width + 'px';

    function addLine(x1, y1, x2, y2, color) {
        var l = document.createElementNS(ns, 'line');
        l.setAttribute('x1', x1); l.setAttribute('y1', y1);
        l.setAttribute('x2', x2); l.setAttribute('y2', y2);
        l.setAttribute('stroke', color || 'rgba(0,0,0,0.35)');
        l.setAttribute('stroke-width', '1.2');
        svg.appendChild(l);
        return l;
    }

    function addText(x, y, str, color, anchor) {
        var t = document.createElementNS(ns, 'text');
        t.setAttribute('x', x);
        t.setAttribute('y', y);
        t.setAttribute('font-size', '10');
        t.setAttribute('fill', color || '#333');
        t.setAttribute('text-anchor', anchor || 'middle');
        t.textContent = str;
        svg.appendChild(t);
        return t;
    }

    var spineStart = 14;
    var headW = 74;
    var spineEnd = width - headW - 14;
    addLine(spineStart, midY, spineEnd, midY);

    var head = document.createElementNS(ns, 'rect');
    head.setAttribute('x', spineEnd);
    head.setAttribute('y', midY - 16);
    head.setAttribute('width', headW);
    head.setAttribute('height', 32);
    head.setAttribute('rx', 4);
    head.setAttribute('fill', '#9b784e');
    svg.appendChild(head);
    addText(spineEnd + headW / 2, midY + 4, '大纲', '#fff');

    var span = (spineEnd - spineStart - 16) / Math.max(roots.length, 1);
    roots.forEach(function(root, i) {
        var bx = spineStart + 10 + i * span;
        var dir = i % 2 === 0 ? -1 : 1;
        var tipX = bx + Math.min(52, span * 0.55);
        var tipY = midY + dir * 58;
        addLine(bx, midY, tipX, tipY);
        var label = outlineNodeLabel(root);
        if (label.length > 9) label = label.slice(0, 9) + '…';
        var t = addText(tipX, tipY + dir * 9, label, '#333', 'middle');
        t.style.cursor = 'pointer';
        t.onclick = function() { selectOutlineNode(root.id); };
        var children = getOutlineChildren(root.id);
        children.forEach(function(child, j) {
            var ratio = (j + 1) / (children.length + 1);
            var px = bx + (tipX - bx) * ratio;
            var py = midY + (tipY - midY) * ratio;
            var cx = px + 22;
            var cy = py + dir * 12;
            addLine(px, py, cx, cy, 'rgba(0,0,0,0.22)');
            var clabel = outlineNodeLabel(child);
            if (clabel.length > 7) clabel = clabel.slice(0, 7) + '…';
            var ct = addText(cx + 2, cy + dir * 8, clabel, '#666', 'start');
            ct.style.cursor = 'pointer';
            ct.onclick = function() { selectOutlineNode(child.id); };
        });
    });

    container.appendChild(svg);
}

function renderCompactOutlineGraph(container) {
    var roots = outlineData.nodes.filter(function(n) { return n.parentId === null; }).sort(function(a, b) { return (a.order || 0) - (b.order || 0); });
    if (roots.length === 0) {
        container.innerHTML = '<div style="padding:12px;text-align:center;color:#888;font-size:12px;">暂无大纲节点</div>';
        return;
    }
    if (compactOutlineViewMode === 'fishbone') {
        renderOutlineFishbone(container, roots);
        return;
    }
    var orientation = compactOutlineViewMode === 'h' ? 'h' : 'v';
    var wrap = document.createElement('div');
    wrap.className = orientation === 'h' ? 'o-graph-h' : 'o-graph-v';
    roots.forEach(function(root) {
        wrap.appendChild(createOutlineGraphNode(root, orientation));
    });
    container.appendChild(wrap);
}

function showOutlineViewMenu(btn) {
    var old = document.getElementById('outlineViewMenu');
    if (old) old.remove();
    var menu = document.createElement('div');
    menu.id = 'outlineViewMenu';
    menu.className = 'outline-view-menu';
    var opts = [
        { key: 'text', label: '文本模式' },
        { key: 'h', label: '横轴导图' },
        { key: 'v', label: '纵轴导图' },
        { key: 'fishbone', label: '鱼骨图' }
    ];
    menu.innerHTML = opts.map(function(o) {
        return '<button type="button" data-view="' + o.key + '" class="' + (compactOutlineViewMode === o.key ? 'is-active' : '') + '">' + o.label + '</button>';
    }).join('');
    var rect = btn.getBoundingClientRect();
    menu.style.cssText = 'position:fixed;left:' + rect.left + 'px;top:' + (rect.bottom + 2) + 'px;background:#fff;border-radius:4px;padding:2px 0;box-shadow:0 4px 14px rgba(0,0,0,0.15);z-index:6000;min-width:96px;';
    document.body.appendChild(menu);
    menu.onclick = function(e) {
        var target = e.target.closest ? e.target.closest('button[data-view]') : null;
        if (!target) return;
        compactOutlineViewMode = target.getAttribute('data-view');
        localStorage.setItem('outline_view_mode', compactOutlineViewMode);
        if (btn) {
            btn.textContent = ({ text: '文本', h: '横轴', v: '纵轴', fishbone: '鱼骨' })[compactOutlineViewMode] + ' ▾';
        }
        menu.remove();
        renderCompactOutlineGraphArea();
    };
    setTimeout(function() {
        document.addEventListener('click', function closeMenu(e) {
            if (!menu.contains(e.target) && e.target !== btn) {
                menu.remove();
                document.removeEventListener('click', closeMenu);
            }
        });
    }, 50);
}

function renderCompactOutlineTree() {
    var container = document.getElementById('compactOutlineTree');
    if (!container) return;
    container.innerHTML = '';
    // 目录列表始终是文本树；图形显示在中间独立区域
    var roots = outlineData.nodes.filter(function(n) { return n.parentId === null; }).sort(function(a, b) { return (a.order || 0) - (b.order || 0); });
    if (roots.length === 0) {
        container.innerHTML = '<div style="padding:12px;text-align:center;color:#888;font-size:12px;">暂无大纲节点</div>';
        return;
    }
    roots.forEach(function(root) {
        container.appendChild(createCompactOutlineNode(root, 0));
    });
    var countEl = document.getElementById('compactNodeCount');
    if (countEl) countEl.textContent = outlineData.nodes.length;
}

function createCompactOutlineNode(node, depth) {
    var div = document.createElement('div');
    div.className = 'compact-outline-node';
    div.setAttribute('data-id', node.id);
    div.style.marginBottom = '1px';
    var header = document.createElement('div');
    header.className = 'compact-outline-header';
    header.style.cssText = 'display:flex;align-items:center;gap:4px;padding:3px 6px;border-radius:4px;cursor:pointer;transition:background 0.15s;padding-left:' + (depth * 12 + 4) + 'px;font-size:12px;';
    if (outlineData.selectedId === node.id) {
        header.style.background = 'rgba(0,122,255,0.12)';
        header.style.fontWeight = '500';
    }
    header.setAttribute('data-id', node.id);
    var hasChildren = getOutlineChildren(node.id).length > 0;
    var toggle = document.createElement('span');
    toggle.style.cssText = 'font-size:8px;width:12px;text-align:center;cursor:pointer;color:#888;flex-shrink:0;';
    if (hasChildren) {
        var isExpanded = localStorage.getItem('outline_expanded_' + node.id) !== 'false';
        toggle.textContent = isExpanded ? '▾' : '▸';
        toggle.onclick = function(e) {
            e.stopPropagation();
            e.preventDefault();
            var current = localStorage.getItem('outline_expanded_' + node.id);
            var newState = current === 'false' ? 'true' : 'false';
            localStorage.setItem('outline_expanded_' + node.id, newState);
            renderCompactOutlineTree();
        };
    } else {
        toggle.textContent = '·';
        toggle.style.color = '#ccc';
    }
    header.appendChild(toggle);
    var icon = document.createElement('span');
    icon.style.fontSize = '12px';
    icon.style.flexShrink = '0';
    icon.textContent = node.type === 'folder' ? '📁' : '📄';
    header.appendChild(icon);
    var nameSpan = document.createElement('span');
    nameSpan.style.cssText = 'flex:1;font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--text-color, #333);';
    nameSpan.textContent = node.name || '未命名';
    header.appendChild(nameSpan);
    // 每行最右边的删除：红色文字，鼠标移上去才显示，避免列表太挤
    var rowDelete = document.createElement('span');
    rowDelete.className = 'compact-outline-delete';
    rowDelete.textContent = '删除';
    rowDelete.style.cssText = 'font-size:10px;color:#dc3545;flex-shrink:0;margin-left:6px;cursor:pointer;display:none;';
    rowDelete.onclick = function(e) {
        e.stopPropagation();
        if (node.parentId === null && outlineData.nodes.filter(function(n) { return n.parentId === null; }).length === 1) {
            alert('至少保留一个根节点');
            return;
        }
        if (!confirm('确定删除「' + (node.name || '未命名') + '」及其子项吗？')) return;
        var removeIds = [node.id];
        (function collect(pid) {
            outlineData.nodes.forEach(function(n) {
                if (n.parentId === pid) { removeIds.push(n.id); collect(n.id); }
            });
        })(node.id);
        outlineData.nodes = outlineData.nodes.filter(function(n) { return removeIds.indexOf(n.id) === -1; });
        var siblings = getOutlineChildren(node.parentId);
        siblings.forEach(function(s, idx) { s.order = idx; });
        if (removeIds.indexOf(outlineData.selectedId) !== -1) outlineData.selectedId = null;
        saveOutlineData();
        renderCompactOutlineTree();
        updateCompactEditor();
        renderCompactOutlineGraphArea();
        if (document.getElementById('outlineTree')) {
            renderOutlineTree();
            updateOutlineEditor();
        }
    };
    header.appendChild(rowDelete);
    header.addEventListener('mouseenter', function() { rowDelete.style.display = 'inline'; });
    header.addEventListener('mouseleave', function() { rowDelete.style.display = 'none'; });
    header.onclick = function(e) {
        if (toggle.contains(e.target)) return;
        outlineData.selectedId = node.id;
        saveOutlineData();
        renderCompactOutlineTree();
        updateCompactEditor();
        if (document.getElementById('outlineTree')) {
            renderOutlineTree();
            updateOutlineEditor();
        }
    };
    enableCompactNodeDrag(header, {
        id: node.id,
        canDropInside: function() { return node.type === 'folder'; },
        onDrop: function(sourceId, targetId) { moveOutlineNode(sourceId, targetId); }
    });
    div.appendChild(header);
    var children = getOutlineChildren(node.id);
    if (children.length > 0) {
        var childrenDiv = document.createElement('div');
        childrenDiv.className = 'compact-outline-children';
        var isExpanded = localStorage.getItem('outline_expanded_' + node.id) !== 'false';
        childrenDiv.style.display = isExpanded ? 'block' : 'none';
        children.forEach(function(child) {
            childrenDiv.appendChild(createCompactOutlineNode(child, depth + 1));
        });
        div.appendChild(childrenDiv);
    }
    return div;
}

function updateCompactEditor() {
    var node = getOutlineNode(outlineData.selectedId);
    var titleInput = document.getElementById('compactOutlineTitle');
    var contentArea = document.getElementById('compactOutlineContent');
    var wordCount = document.getElementById('compactWordCount');
    var statusEl = document.getElementById('compactStatus');
    if (node) {
        // 标题输入框里不显示 emoji 图钉，改用左侧自绘的 pin 图标
        var rawName = node.name || '';
        var isPinned = /^📌/.test(rawName) || node.parentId === null;
        if (titleInput) titleInput.value = rawName.replace(/^📌\s*/, '');
        var pinEl = document.getElementById('compactOutlinePin');
        if (pinEl) {
            if (!pinEl.innerHTML && typeof WPS !== 'undefined' && WPS.icon) pinEl.innerHTML = WPS.icon('pin');
            pinEl.style.display = isPinned ? 'inline-flex' : 'none';
        }
        if (contentArea) contentArea.value = node.content || '';
        if (wordCount) wordCount.textContent = (node.content || '').length + ' 字';
        if (statusEl) statusEl.textContent = '已选择：' + rawName.replace(/^📌\s*/, '');
        // 打开某条数据时，保存状态回到「已保存」
        setCompactOutlineSaveState(true);
    } else {
        if (titleInput) titleInput.value = '';
        var pinEl2 = document.getElementById('compactOutlinePin');
        if (pinEl2) pinEl2.style.display = 'none';
        if (contentArea) contentArea.value = '';
        if (wordCount) wordCount.textContent = '0 字';
        if (statusEl) statusEl.textContent = '请选择一个节点';
    }
}

// compact 面板的保存状态：已保存（绿点）/ 未保存（红点）
function setCompactOutlineSaveState(saved) {
    var label = document.getElementById('compactOutlineSaveState');
    var dot = document.getElementById('compactOutlineSaveDot');
    if (label) label.textContent = saved ? '已保存' : '未保存';
    if (dot) {
        if (saved) dot.classList.remove('is-unsaved');
        else dot.classList.add('is-unsaved');
        dot.title = saved ? '已保存' : '未保存';
    }
}

function bindCompactOutlineEvents() {
    bindOutlineColumnResize();
    var viewBtn = document.getElementById('compactOutlineViewBtn');
    if (viewBtn) {
        viewBtn.onclick = function(e) {
            e.stopPropagation();
            showOutlineViewMenu(viewBtn);
        };
    }
    var addBtn = document.getElementById('compactOutlineAddBtn');
    if (addBtn) {
        addBtn.onclick = function() {
            if (outlineData.selectedId) {
                var parent = getOutlineNode(outlineData.selectedId);
                if (parent) {
                    var children = getOutlineChildren(outlineData.selectedId);
                    var newNumber = children.length + 1;
                    var defaultName = '第' + numberToChinese(newNumber) + '章';
                    var newNode = {
                        id: genOutlineId(),
                        parentId: outlineData.selectedId,
                        type: 'chapter',
                        name: defaultName,
                        order: children.length,
                        content: '在此撰写章节细纲...'
                    };
                    outlineData.nodes.push(newNode);
                    outlineData.selectedId = newNode.id;
                    localStorage.setItem('outline_expanded_' + outlineData.selectedId, 'true');
                    saveOutlineData();
                    renderOutlineTree();
                    updateOutlineEditor();
                    renderCompactOutlineTree();
                    updateCompactEditor();
                }
            } else {
                var roots = outlineData.nodes.filter(function(n) { return n.parentId === null; });
                var newNumber = roots.length + 1;
                var defaultName = '总纲 ' + newNumber;
                var newNode = {
                    id: genOutlineId(),
                    parentId: null,
                    type: 'folder',
                    name: defaultName,
                    order: roots.length,
                    content: '在此撰写总纲内容...'
                };
                outlineData.nodes.push(newNode);
                outlineData.selectedId = newNode.id;
                saveOutlineData();
                renderOutlineTree();
                updateOutlineEditor();
                renderCompactOutlineTree();
                updateCompactEditor();
            }
        };
    }
    
    var addFolderBtn = document.getElementById('compactOutlineAddFolderBtn');
    if (addFolderBtn) {
        addFolderBtn.onclick = function() {
            if (outlineData.selectedId) {
                var parent = getOutlineNode(outlineData.selectedId);
                if (parent) {
                    var children = getOutlineChildren(outlineData.selectedId);
                    var newNumber = children.length + 1;
                    var defaultName = '分卷 ' + newNumber;
                    var newNode = {
                        id: genOutlineId(),
                        parentId: outlineData.selectedId,
                        type: 'folder',
                        name: defaultName,
                        order: children.length,
                        content: '📁 文件夹内容'
                    };
                    outlineData.nodes.push(newNode);
                    outlineData.selectedId = newNode.id;
                    localStorage.setItem('outline_expanded_' + outlineData.selectedId, 'true');
                    saveOutlineData();
                    renderOutlineTree();
                    updateOutlineEditor();
                    renderCompactOutlineTree();
                    updateCompactEditor();
                }
            } else {
                var roots = outlineData.nodes.filter(function(n) { return n.parentId === null; });
                var newNumber = roots.length + 1;
                var defaultName = '📁 总纲 ' + newNumber;
                var newNode = {
                    id: genOutlineId(),
                    parentId: null,
                    type: 'folder',
                    name: defaultName,
                    order: roots.length,
                    content: '📁 文件夹内容'
                };
                outlineData.nodes.push(newNode);
                outlineData.selectedId = newNode.id;
                saveOutlineData();
                renderOutlineTree();
                updateOutlineEditor();
                renderCompactOutlineTree();
                updateCompactEditor();
            }
        };
    }

    var expandBtn = document.getElementById('compactOutlineExpandBtn');
    if (expandBtn) {
        expandBtn.onclick = function() {
            openOutlineInNewWindow();
        };
    }
    var closeBtn = document.getElementById('compactOutlineCloseBtn');
    if (closeBtn) {
        closeBtn.onclick = function() {
            closeFloatingPanel();
            var rightSidebar = document.getElementById('rightSidebar');
            if (rightSidebar) {
                rightSidebar.style.width = '60px';
                rightSidebar.style.minWidth = '60px';
            }
            var toolItems = document.querySelectorAll('.sidebar-tool-item');
            toolItems.forEach(function(item) {
                if (item.getAttribute('data-tool') === 'outline') {
                    item.style.background = '';
                }
            });
        };
    }
    var saveBtn = document.getElementById('compactOutlineSaveBtn');
    if (saveBtn) {
        saveBtn.onclick = function() {
            var node = getOutlineNode(outlineData.selectedId);
            if (!node) { alert('请先选择一个节点'); return; }
            var title = document.getElementById('compactOutlineTitle').value.trim();
            var content = document.getElementById('compactOutlineContent').value;
            if (title) {
                // 总纲类节点保留 📌 前缀（树上显示自绘 pin 图标），输入框里不显示 emoji
                var keepPin = /^📌/.test(node.name || '') || node.parentId === null;
                node.name = (keepPin ? '📌 ' : '') + title.replace(/^📌\s*/, '');
            }
            node.content = content;
            saveOutlineData();
            renderOutlineTree();
            updateOutlineEditor();
            renderCompactOutlineTree();
            updateCompactEditor();
            document.getElementById('compactStatus').textContent = '✅ 已保存';
            setCompactOutlineSaveState(true);
            setTimeout(function() {
                document.getElementById('compactStatus').textContent = '已就绪';
            }, 1500);
        };
    }
    var searchInput = document.getElementById('outlineSearchInput');
    if (searchInput) {
        searchInput.oninput = function() {
            var keyword = this.value.trim().toLowerCase();
            var container = document.getElementById('compactOutlineTree');
            if (!keyword) { renderCompactOutlineTree(); return; }
            var items = container.querySelectorAll('.compact-outline-header');
            items.forEach(function(item) {
                var id = item.getAttribute('data-id');
                var node = getOutlineNode(id);
                if (node && (node.name.toLowerCase().indexOf(keyword) !== -1 || (node.content && node.content.toLowerCase().indexOf(keyword) !== -1))) {
                    item.style.background = 'rgba(255,193,7,0.3)';
                } else {
                    if (outlineData.selectedId === id) {
                        item.style.background = 'rgba(0,122,255,0.12)';
                    } else {
                        item.style.background = '';
                    }
                }
            });
        };
    }
    var titleInput = document.getElementById('compactOutlineTitle');
    var contentArea = document.getElementById('compactOutlineContent');
    var saveTimer = null;
    if (contentArea) {
        contentArea.oninput = function() {
            var node = getOutlineNode(outlineData.selectedId);
            if (node) {
                node.content = this.value;
                document.getElementById('compactWordCount').textContent = this.value.length + ' 字';
                setCompactOutlineSaveState(false);
                clearTimeout(saveTimer);
                saveTimer = setTimeout(function() {
                    saveOutlineData();
                    setCompactOutlineSaveState(true);
                }, 400);
            }
        };
    }
    if (titleInput) {
        titleInput.oninput = function() {
            var node = getOutlineNode(outlineData.selectedId);
            if (node && this.value.trim()) {
                node.name = this.value.trim();
                setCompactOutlineSaveState(false);
                clearTimeout(saveTimer);
                saveTimer = setTimeout(function() {
                    saveOutlineData();
                    renderCompactOutlineTree();
                    setCompactOutlineSaveState(true);
                }, 400);
            }
        };
    }
    var treeContainer = document.getElementById('compactOutlineTree');
    if (treeContainer) {
        treeContainer.addEventListener('contextmenu', function(e) {
            var target = e.target.closest('.compact-outline-header');
            if (target) {
                e.preventDefault();
                var nodeId = target.getAttribute('data-id');
                showCompactContextMenu(e.clientX, e.clientY, nodeId);
            }
        });
    }
}

function showCompactContextMenu(x, y, nodeId) {
    var oldMenu = document.getElementById('compactContextMenu');
    if (oldMenu) oldMenu.remove();
    var node = getOutlineNode(nodeId);
    if (!node) return;
    var menu = document.createElement('div');
    menu.id = 'compactContextMenu';
    menu.style.cssText = 'position:fixed;background:#fff;border-radius:8px;padding:4px 0;box-shadow:0 2px 12px rgba(0,0,0,0.15);z-index:10001;min-width:120px;';
    menu.style.left = Math.min(x, window.innerWidth - 140) + 'px';
    menu.style.top = Math.min(y, window.innerHeight - 120) + 'px';
    var menuHtml =
        '<button data-action="addChapter" style="display:block;width:100%;padding:6px 14px;border:none;background:none;cursor:pointer;text-align:left;font-size:12px;color:#333;">➕ 新增章节</button>' +
        '<button data-action="addFolder" style="display:block;width:100%;padding:6px 14px;border:none;background:none;cursor:pointer;text-align:left;font-size:12px;color:#333;">📁 新增文件夹</button>' +
        '<button data-action="rename" style="display:block;width:100%;padding:6px 14px;border:none;background:none;cursor:pointer;text-align:left;font-size:12px;color:#333;">✏️ 重命名</button>' +
        (outlineData.nodes.filter(function(n) { return n.parentId === null; }).length > 1 || node.parentId !== null ?
            '<button data-action="delete" style="display:block;width:100%;padding:6px 14px;border:none;background:none;cursor:pointer;text-align:left;font-size:12px;color:#dc3545;">🗑 删除</button>' : '');
    menu.innerHTML = menuHtml;
    document.body.appendChild(menu);
    menu.querySelectorAll('button').forEach(function(btn) {
        btn.onclick = function(e) {
            e.stopPropagation();
            var action = this.getAttribute('data-action');
            if (action === 'addChapter') {
                addOutlineChild(nodeId);
                renderCompactOutlineTree();
                updateCompactEditor();
            } else if (action === 'addFolder') {
                var name = prompt('请输入新文件夹名称：', '新文件夹');
                if (name && name.trim()) {
                    var children = getOutlineChildren(nodeId);
                    var newNode = {
                        id: genOutlineId(),
                        parentId: nodeId,
                        type: 'folder',
                        name: name.trim(),
                        order: children.length,
                        content: '📁 文件夹内容'
                    };
                    outlineData.nodes.push(newNode);
                    outlineData.selectedId = newNode.id;
                    localStorage.setItem('outline_expanded_' + nodeId, 'true');
                    saveOutlineData();
                    renderOutlineTree();
                    updateOutlineEditor();
                    renderCompactOutlineTree();
                    updateCompactEditor();
                }
            } else if (action === 'rename') {
                renameOutlineNode(nodeId);
            } else if (action === 'delete') {
                deleteOutlineNode();
            }
            menu.remove();
        };
    });
    setTimeout(function() {
        document.addEventListener('click', function closeMenu(e) {
            if (!menu.contains(e.target)) { menu.remove(); document.removeEventListener('click', closeMenu); }
        });
    }, 10);
}

// ========== 新窗口打开全屏大纲 ==========

function openOutlineInNewWindow() {
    closeFloatingPanel();
    // 全屏窗口使用当前书的数据；如果还没加载过，先读一次
    if (!outlineData.nodes || outlineData.nodes.length === 0) {
        getOutlineData();
    }
    
    // ===== 主题 + 自定义背景（统一由 js/panel-window.js 提供，9 个模块共用） =====
    var panelTheme = getPanelTheme();
    var currentTheme = panelTheme.name;
    var customBgImage = panelTheme.customBgImage;
    var customBgOpacity = panelTheme.customBgOpacity;
    var c = panelTheme.colors;
    var isDark = panelTheme.isDark;
    var isOpen = panelTheme.isOpen;
    var hasCustomBg = panelTheme.hasCustomBg;
    var bgStyle = panelTheme.bgStyle;
    
    var html = `<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>📖 大纲 - 全屏编辑</title>
    <style>
        * { margin:0; padding:0; box-sizing:border-box; }
        body { 
            font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif; 
            ${hasCustomBg ? bgStyle : 'background:' + c.bg + ';'}
            height:100vh; 
            overflow:hidden; 
            color:${c.text};
            position:relative;
        }
        ${hasCustomBg ? `
        body::before {
            content: '';
            position: fixed;
            top: 0;
            left: 0;
            right: 0;
            bottom: 0;
            background: rgba(0,0,0,0.3);
            z-index: 0;
            pointer-events: none;
        }
        .outline-container {
            position: relative;
            z-index: 1;
        }
        ` : ''}
        .outline-container { display:flex; height:100vh; width:100%; ${isOpen ? 'gap:12px;padding:12px;' : ''} }
        .outline-sidebar { 
            width:300px; min-width:220px; max-width:450px; 
            background:${hasCustomBg ? 'rgba(0,0,0,0.5)' : c.panel}; 
            backdrop-filter:blur(20px); 
            border-right:1px solid ${c.border}; 
            display:flex; flex-direction:column; flex-shrink:0; overflow:hidden; 
            ${isOpen ? 'border-radius:20px;border:1px solid rgba(255,255,255,0.15);margin:0;' : ''}
        }
        ${hasCustomBg && isDark ? `
        .outline-sidebar { background:rgba(0,0,0,0.6); }
        .outline-editor { background:rgba(0,0,0,0.5); }
        ` : ''}
        .outline-sidebar-header { 
            display:flex; justify-content:space-between; align-items:center; 
            padding:12px 16px; 
            background:${c.headerBg}; 
            border-bottom:1px solid ${c.border}; 
            flex-shrink:0; 
        }
        .outline-sidebar-header span { font-weight:600; font-size:15px; color:${c.text}; }
        .outline-sidebar-header button { background:none; border:none; cursor:pointer; font-size:16px; padding:0 4px; color:${c.textSecondary}; }
        .outline-search { padding:8px 12px; flex-shrink:0; }
        .outline-search input { 
            width:100%; padding:6px 10px; 
            border:1px solid ${c.border}; 
            border-radius:6px; font-size:13px; 
            background:${hasCustomBg ? 'rgba(255,255,255,0.15)' : 'rgba(255,255,255,0.5)'}; 
            color:${c.text};
        }
        .outline-search input::placeholder { color:${hasCustomBg ? 'rgba(255,255,255,0.6)' : c.textSecondary}; }
        .outline-add-buttons { display:flex; gap:6px; padding:0 12px 8px 12px; flex-shrink:0; }
        .outline-add-buttons button { 
            flex:1; border:none; border-radius:4px; cursor:pointer; 
            font-size:12px; padding:5px 0; font-weight:500; color:white; 
        }
        .outline-add-buttons .add-chapter { background:#28a745; }
        .outline-add-buttons .add-folder { background:#9b784e; }
        #outlineTree { flex:1; overflow-y:auto; padding:8px 4px; }
        .outline-status { 
            padding:6px 12px; 
            border-top:1px solid ${c.border}; 
            font-size:11px; color:${c.textSecondary}; 
            display:flex; justify-content:space-between; flex-shrink:0; 
        }
        .outline-editor { 
            flex:1; display:flex; flex-direction:column; 
            background:${hasCustomBg ? 'rgba(0,0,0,0.4)' : c.panel}; 
            backdrop-filter:blur(16px);
            overflow:hidden; 
            ${isOpen ? 'border-radius:20px;border:1px solid rgba(255,255,255,0.15);' : ''}
        }
        .outline-editor-header { 
            display:flex; justify-content:space-between; align-items:center; 
            padding:12px 20px; 
            border-bottom:1px solid ${c.border}; 
            flex-shrink:0; 
        }
        .outline-editor-header input { 
            font-size:18px; font-weight:600; border:none; 
            background:transparent; outline:none; flex:1; 
            color:${c.text}; 
        }
        .outline-editor-header button { 
            padding:6px 16px; border:none; border-radius:6px; 
            cursor:pointer; font-size:13px; 
        }
        .outline-editor-header .save-btn { background:#9b784e; color:white; }
        .outline-editor-header .delete-btn { background:#dc3545; color:white; }
        .outline-editor-content { 
            flex:1; padding:20px; border:none; outline:none; resize:none; 
            font-size:14px; line-height:1.8; 
            background:transparent; 
            color:${c.text}; 
            font-family:inherit; 
        }
        .outline-status-bar { 
            padding:8px 20px; 
            border-top:1px solid ${c.border}; 
            display:flex; justify-content:space-between; 
            font-size:12px; color:${c.textSecondary}; 
            flex-shrink:0; 
        }
        ::-webkit-scrollbar { width:6px; height:6px; }
        ::-webkit-scrollbar-thumb { background:${isDark ? 'rgba(255,255,255,0.2)' : 'rgba(136,136,136,0.4)'}; border-radius:3px; }
        ::-webkit-scrollbar-track { background:transparent; }
        .outline-tree-node { margin-bottom:2px; }
        .outline-tree-header { 
            display:flex; align-items:center; gap:6px; 
            padding:5px 8px; border-radius:6px; 
            cursor:pointer; transition:background 0.15s; 
            font-size:13px; color:${c.text}; 
        }
        .outline-tree-header:hover { background:${isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)'}; }
        .outline-tree-header.active { background:rgba(0,122,255,0.2); font-weight:500; }
        .outline-tree-children { margin-left:16px; }
        .outline-tree-header .toggle { 
            font-size:9px; width:14px; text-align:center; 
            color:${c.textSecondary}; flex-shrink:0; cursor:pointer; 
        }
        .outline-tree-header .icon { font-size:14px; flex-shrink:0; }
        .outline-tree-header .name { flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
        ${hasCustomBg ? `
        .outline-tree-header:hover { background:rgba(255,255,255,0.12); }
        .outline-tree-header.active { background:rgba(0,122,255,0.3); }
        .outline-sidebar-header { background:rgba(0,0,0,0.2); }
        .outline-status { color:rgba(255,255,255,0.7); }
        .outline-status-bar { color:rgba(255,255,255,0.7); }
        .outline-editor-header input { color:#fff; }
        .outline-editor-header input::placeholder { color:rgba(255,255,255,0.5); }
        .outline-editor-content { color:#fff; }
        .outline-editor-content::placeholder { color:rgba(255,255,255,0.5); }
        .outline-sidebar-header button { color:rgba(255,255,255,0.7); }
        .outline-sidebar-header span { color:#fff; }
        .outline-search input { color:#fff; border-color:rgba(255,255,255,0.2); }
        .outline-search input::placeholder { color:rgba(255,255,255,0.5); }
        ` : ''}
    </style>
</head>
<body>
<div class="outline-container">
<div class="outline-sidebar">
<div class="outline-sidebar-header">
<span>大纲目录</span>
<div>
<button id="winAddRoot" title="新增根节点">📂</button>
<button id="winRefresh" title="刷新">🔄</button>
</div>
</div>
<div class="outline-search"><input type="text" id="winSearch" placeholder="🔍 搜索大纲..."></div>
<div class="outline-add-buttons">
    <button class="add-chapter" id="winAddChapterBtn">新章节</button>
    <button class="add-folder" id="winAddFolderBtn">新分卷</button>
</div>
<div id="outlineTree"></div>
<div class="outline-status"><span>节点: <span id="winNodeCount">0</span></span><span>💡 双击重命名 · 右键菜单</span></div>
</div>
<div class="outline-editor">
<div class="outline-editor-header">
<input type="text" id="winTitle" placeholder="大纲标题">
</div>
<textarea id="winContent" class="outline-editor-content" placeholder="在此撰写大纲内容..."></textarea>
<div class="outline-status-bar"><span id="winWordCount">0 字</span><span style="position:relative;display:inline-flex;align-items:center;"><span id="winStatus">已保存</span><span id="winSaveDot" class="status-dot" title="已保存"></span></span></div>
</div>
</div>
<script>
var outlineData = ${JSON.stringify(outlineData)};
var currentBookId = ${JSON.stringify(currentBookId || null)};
var selectedId = ${outlineData.selectedId ? JSON.stringify(outlineData.selectedId) : 'null'};

// 兜底：如果嵌入的数据为空，从主窗口取当前大纲
if ((!outlineData || !outlineData.nodes || outlineData.nodes.length === 0) && window.opener) {
    try {
        var openerData = window.opener.outlineData;
        if (openerData && openerData.nodes && openerData.nodes.length) {
            outlineData = { nodes: openerData.nodes, selectedId: openerData.selectedId, nextId: openerData.nextId };
            currentBookId = window.opener.currentBookId || currentBookId;
        }
    } catch (e) {}
}
if (!outlineData || !Array.isArray(outlineData.nodes)) {
    outlineData = { nodes: [], selectedId: null, nextId: 100 };
}
if (!selectedId && outlineData.selectedId) selectedId = outlineData.selectedId;

// 全屏窗口在 Electron 的临时 file:// 环境里可能无法访问 localStorage。
// 用内存兜底保证树照常渲染，保存时仍通过 postMessage / WPSPanel 同步回主窗口。
var store = (function () {
    try {
        var ls = window['localStorage'];
        var probe = '__wps_outline_probe__';
        ls.setItem(probe, '1');
        ls.removeItem(probe);
        return {
            getItem: function (k) { return ls.getItem(k); },
            setItem: function (k, v) { ls.setItem(k, v); },
            removeItem: function (k) { ls.removeItem(k); }
        };
    } catch (e) {
        var memory = {};
        return {
            getItem: function (k) { return Object.prototype.hasOwnProperty.call(memory, k) ? memory[k] : null; },
            setItem: function (k, v) { memory[k] = String(v); },
            removeItem: function (k) { delete memory[k]; }
        };
    }
})();

function notifyParent() {
    var payload = { nodes: outlineData.nodes, selectedId: selectedId, nextId: outlineData.nextId || 100 };
    if (window.WPSPanel && typeof window.WPSPanel.notify === 'function') {
        try { if (window.WPSPanel.notify('outline', payload)) return; } catch (e) {}
    }
    try {
        if (window.opener && !window.opener.closed) {
            window.opener.postMessage({
                source: 'wps-panel',
                type: 'data-changed',
                tool: 'outline',
                data: payload,
                bookId: currentBookId || 'global',
                at: Date.now()
            }, '*');
        }
    } catch (e) {}
}

function getOutlineChildren(parentId) {
    return outlineData.nodes.filter(function(n) { return n.parentId === parentId; }).sort(function(a,b) { return (a.order||0)-(b.order||0); });
}
function getOutlineNode(id) {
    return outlineData.nodes.find(function(n) { return n.id === id; });
}
// ===== 数字转中文（独立窗口需要） =====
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
function saveOutlineData() {
    var key = 'openwrite_outline_' + (currentBookId || 'global');
    var data = { nodes: outlineData.nodes, selectedId: selectedId, nextId: outlineData.nextId || 100 };
    try { store.setItem(key, JSON.stringify(data)); } catch (e) {}
    notifyParent();
}
function selectNode(id) { selectedId = id; renderTree(); updateEditor(); saveOutlineData(); }
function renderTree() {
    var container = document.getElementById('outlineTree');
    if (!container) return;
    container.innerHTML = '';
    var countEl = document.getElementById('winNodeCount');
    if (countEl) countEl.textContent = outlineData.nodes.length;
    var roots = outlineData.nodes.filter(function(n) { return n.parentId === null; }).sort(function(a,b) { return (a.order||0)-(b.order||0); });
    if (roots.length === 0) { container.innerHTML = '<div style="padding:20px;text-align:center;color:#888;font-size:13px;">暂无大纲节点</div>'; return; }
    roots.forEach(function(root) { container.appendChild(createNodeElement(root, 0)); });
}
function createNodeElement(node, depth) {
    var div = document.createElement('div');
    div.className = 'outline-tree-node';
    div.setAttribute('data-id', node.id);
    var header = document.createElement('div');
    header.className = 'outline-tree-header';
    if (selectedId === node.id) header.classList.add('active');
    header.style.paddingLeft = (depth * 16 + 8) + 'px';
    header.setAttribute('data-id', node.id);
    var hasChildren = getOutlineChildren(node.id).length > 0;
    var toggle = document.createElement('span');
    toggle.className = 'toggle';
    if (hasChildren) {
        var isExpanded = store.getItem('outline_expanded_' + node.id) !== 'false';
        toggle.textContent = isExpanded ? '▾' : '▸';
        toggle.onclick = function(e) { e.stopPropagation();
            var current = store.getItem('outline_expanded_' + node.id);
            var newState = current === 'false' ? 'true' : 'false';
            store.setItem('outline_expanded_' + node.id, newState);
            renderTree();
        };
    } else { toggle.textContent = '·'; toggle.style.color = '#ccc'; }
    header.appendChild(toggle);
    var icon = document.createElement('span');
    icon.className = 'icon';
    icon.textContent = node.type === 'folder' ? '📁' : '📄';
    header.appendChild(icon);
    var nameSpan = document.createElement('span');
    nameSpan.className = 'name';
    nameSpan.textContent = node.name || '未命名';
    header.appendChild(nameSpan);
    // 每行最右边的删除：红色文字，鼠标移上去才显示
    var rowDelete = document.createElement('span');
    rowDelete.textContent = '删除';
    rowDelete.style.cssText = 'font-size:10px;color:#dc3545;flex-shrink:0;margin-left:6px;cursor:pointer;display:none;';
    rowDelete.onclick = function(e) {
        e.stopPropagation();
        if (node.parentId === null && outlineData.nodes.filter(function(n) { return n.parentId === null; }).length === 1) {
            alert('至少保留一个根节点');
            return;
        }
        if (!confirm('确定删除「' + (node.name || '未命名') + '」及其子项吗？')) return;
        var removeIds = [node.id];
        (function collect(pid) {
            outlineData.nodes.forEach(function(n) {
                if (n.parentId === pid) { removeIds.push(n.id); collect(n.id); }
            });
        })(node.id);
        outlineData.nodes = outlineData.nodes.filter(function(n) { return removeIds.indexOf(n.id) === -1; });
        var siblings = getOutlineChildren(node.parentId);
        siblings.forEach(function(s, idx) { s.order = idx; });
        if (removeIds.indexOf(selectedId) !== -1) selectedId = null;
        saveOutlineData();
        renderTree();
        updateEditor();
    };
    header.appendChild(rowDelete);
    header.addEventListener('mouseenter', function() { rowDelete.style.display = 'inline'; });
    header.addEventListener('mouseleave', function() { rowDelete.style.display = 'none'; });
    header.onclick = function(e) { if (toggle.contains(e.target)) return; selectNode(node.id); };
    header.ondblclick = function(e) { e.stopPropagation(); var newName = prompt('重命名：', node.name); if (newName && newName.trim()) { node.name = newName.trim(); saveOutlineData(); renderTree(); updateEditor(); } };
    header.oncontextmenu = function(e) { e.preventDefault(); e.stopPropagation();
        var menu = document.createElement('div');
        menu.style.cssText = 'position:fixed;background:#fff;border-radius:8px;padding:4px 0;box-shadow:0 2px 12px rgba(0,0,0,0.15);z-index:10000;min-width:120px;';
        menu.style.left = Math.min(e.clientX, window.innerWidth - 140) + 'px';
        menu.style.top = Math.min(e.clientY, window.innerHeight - 120) + 'px';
        var isRoot = node.parentId === null;
        menu.innerHTML =
            '<button data-action="addChapter" style="display:block;width:100%;padding:6px 14px;border:none;background:none;cursor:pointer;text-align:left;font-size:12px;">➕ 新增章节</button>' +
            '<button data-action="addFolder" style="display:block;width:100%;padding:6px 14px;border:none;background:none;cursor:pointer;text-align:left;font-size:12px;">📁 新增文件夹</button>' +
            '<button data-action="rename" style="display:block;width:100%;padding:6px 14px;border:none;background:none;cursor:pointer;text-align:left;font-size:12px;">✏️ 重命名</button>' +
            (outlineData.nodes.filter(function(n) { return n.parentId === null; }).length > 1 || !isRoot ?
                '<button data-action="delete" style="display:block;width:100%;padding:6px 14px;border:none;background:none;cursor:pointer;text-align:left;font-size:12px;color:#dc3545;">🗑 删除</button>' : '');
        document.body.appendChild(menu);
        menu.querySelectorAll('button').forEach(function(btn) {
            btn.onclick = function() {
                var action = this.getAttribute('data-action');
                if (action === 'addChapter' || action === 'addFolder') {
                    var type = action === 'addChapter' ? 'chapter' : 'folder';
                    var typeName = type === 'chapter' ? '章节' : '文件夹';
                    var name = prompt('请输入新' + typeName + '名称：', type === 'chapter' ? '新章节' : '新文件夹');
                    if (name && name.trim()) {
                        var children = getOutlineChildren(node.id);
                        var newNode = { id: 'node_' + (outlineData.nextId || 100), parentId: node.id, type: type, name: name.trim(), order: children.length, content: type === 'chapter' ? '在此撰写章节细纲...' : '📁 文件夹内容' };
                        outlineData.nextId = (outlineData.nextId || 100) + 1;
                        outlineData.nodes.push(newNode);
                        selectedId = newNode.id;
                        store.setItem('outline_expanded_' + node.id, 'true');
                        saveOutlineData();
                        renderTree();
                        updateEditor();
                    }
                } else if (action === 'rename') {
                    var newName = prompt('重命名：', node.name);
                    if (newName && newName.trim()) { node.name = newName.trim(); saveOutlineData(); renderTree(); updateEditor(); }
                } else if (action === 'delete') {
                    if (confirm('确定删除「' + node.name + '」及其所有子节点吗？')) {
                        var toDelete = [node.id];
                        function collectChildren(pid) {
                            outlineData.nodes.filter(function(n) { return n.parentId === pid; }).forEach(function(child) {
                                toDelete.push(child.id);
                                collectChildren(child.id);
                            });
                        }
                        collectChildren(node.id);
                        outlineData.nodes = outlineData.nodes.filter(function(n) { return toDelete.indexOf(n.id) === -1; });
                        var siblings = getOutlineChildren(node.parentId);
                        siblings.forEach(function(s, idx) { s.order = idx; });
                        selectedId = outlineData.nodes.length > 0 ? outlineData.nodes[0].id : null;
                        saveOutlineData();
                        renderTree();
                        updateEditor();
                    }
                }
                menu.remove();
            };
        });
        setTimeout(function() {
            document.addEventListener('click', function closeMenu(e) {
                if (!menu.contains(e.target)) { menu.remove(); document.removeEventListener('click', closeMenu); }
            });
        }, 10);
    };
    div.appendChild(header);
    var children = getOutlineChildren(node.id);
    if (children.length > 0) {
        var childrenDiv = document.createElement('div');
        childrenDiv.className = 'outline-tree-children';
        var isExpanded = store.getItem('outline_expanded_' + node.id) !== 'false';
        childrenDiv.style.display = isExpanded ? 'block' : 'none';
        children.forEach(function(child) { childrenDiv.appendChild(createNodeElement(child, depth + 1)); });
        div.appendChild(childrenDiv);
    }
    return div;
}
function updateEditor() {
    var node = getOutlineNode(selectedId);
    var titleInput = document.getElementById('winTitle');
    var contentArea = document.getElementById('winContent');
    var wordCount = document.getElementById('winWordCount');
    var statusEl = document.getElementById('winStatus');
    if (node) {
        titleInput.value = node.name || '';
        contentArea.value = node.content || '';
        wordCount.textContent = (node.content || '').length + ' 字';
        statusEl.textContent = '已选择：' + node.name;
    } else {
        titleInput.value = '';
        contentArea.value = '';
        wordCount.textContent = '0 字';
        statusEl.textContent = '请选择一个节点';
    }
}
function saveNode() {
    var node = getOutlineNode(selectedId);
    if (!node) { alert('请先选择一个节点'); return; }
    var title = document.getElementById('winTitle').value.trim();
    var content = document.getElementById('winContent').value;
    if (title) node.name = title;
    node.content = content;
    saveOutlineData();
    renderTree();
    updateEditor();
    document.getElementById('winStatus').textContent = '✅ 已保存';
    setTimeout(function() { document.getElementById('winStatus').textContent = '已保存'; }, 1500);
}
function deleteNode() {
    var node = getOutlineNode(selectedId);
    if (!node) return;
    if (outlineData.nodes.filter(function(n) { return n.parentId === null; }).length === 1 && node.parentId === null) {
        alert('至少保留一个根节点');
        return;
    }
    if (confirm('确定删除「' + node.name + '」及其所有子节点吗？')) {
        var toDelete = [node.id];
        function collectChildren(pid) {
            outlineData.nodes.filter(function(n) { return n.parentId === pid; }).forEach(function(child) {
                toDelete.push(child.id);
                collectChildren(child.id);
            });
        }
        collectChildren(node.id);
        outlineData.nodes = outlineData.nodes.filter(function(n) { return toDelete.indexOf(n.id) === -1; });
        var siblings = getOutlineChildren(node.parentId);
        siblings.forEach(function(s, idx) { s.order = idx; });
        selectedId = outlineData.nodes.length > 0 ? outlineData.nodes[0].id : null;
        saveOutlineData();
        renderTree();
        updateEditor();
        alert('已删除');
    }
}

// ========== 独立窗口的章节和分卷按钮（直接创建，无需输入） ==========
document.getElementById('winAddChapterBtn').onclick = function() {
    if (selectedId) {
        var node = getOutlineNode(selectedId);
        if (node) {
            var children = getOutlineChildren(selectedId);
            var newNumber = children.length + 1;
            var defaultName = '第' + numberToChinese(newNumber) + '章';
            
            var newNode = {
                id: 'node_' + (outlineData.nextId || 100),
                parentId: selectedId,
                type: 'chapter',
                name: defaultName,
                order: children.length,
                content: '在此撰写章节细纲...'
            };
            outlineData.nextId = (outlineData.nextId || 100) + 1;
            outlineData.nodes.push(newNode);
            selectedId = newNode.id;
            store.setItem('outline_expanded_' + selectedId, 'true');
            saveOutlineData();
            renderTree();
            updateEditor();
        }
    } else {
        var roots = outlineData.nodes.filter(function(n) { return n.parentId === null; });
        var newNumber = roots.length + 1;
        var defaultName = '总纲 ' + newNumber;
        var newNode = {
            id: 'node_' + (outlineData.nextId || 100),
            parentId: null,
            type: 'folder',
            name: defaultName,
            order: roots.length,
            content: '在此撰写总纲内容...'
        };
        outlineData.nextId = (outlineData.nextId || 100) + 1;
        outlineData.nodes.push(newNode);
        selectedId = newNode.id;
        saveOutlineData();
        renderTree();
        updateEditor();
    }
};

document.getElementById('winAddFolderBtn').onclick = function() {
    if (selectedId) {
        var node = getOutlineNode(selectedId);
        if (node) {
            var children = getOutlineChildren(selectedId);
            var newNumber = children.length + 1;
            var defaultName = '分卷 ' + newNumber;
            
            var newNode = {
                id: 'node_' + (outlineData.nextId || 100),
                parentId: selectedId,
                type: 'folder',
                name: defaultName,
                order: children.length,
                content: '📁 文件夹内容'
            };
            outlineData.nextId = (outlineData.nextId || 100) + 1;
            outlineData.nodes.push(newNode);
            selectedId = newNode.id;
            store.setItem('outline_expanded_' + selectedId, 'true');
            saveOutlineData();
            renderTree();
            updateEditor();
        }
    } else {
        var roots = outlineData.nodes.filter(function(n) { return n.parentId === null; });
        var newNumber = roots.length + 1;
        var defaultName = '📁 总纲 ' + newNumber;
        var newNode = {
            id: 'node_' + (outlineData.nextId || 100),
            parentId: null,
            type: 'folder',
            name: defaultName,
            order: roots.length,
            content: '📁 文件夹内容'
        };
        outlineData.nextId = (outlineData.nextId || 100) + 1;
        outlineData.nodes.push(newNode);
        selectedId = newNode.id;
        saveOutlineData();
        renderTree();
        updateEditor();
    }
};

document.getElementById('winAddRoot').onclick = function() {
    var name = prompt('请输入总纲名称：', '总纲');
    if (name && name.trim()) {
        var roots = outlineData.nodes.filter(function(n) { return n.parentId === null; });
        var newNode = { id: 'node_' + (outlineData.nextId || 100), parentId: null, type: 'folder', name: name.trim(), order: roots.length, content: '在此撰写总纲内容...' };
        outlineData.nextId = (outlineData.nextId || 100) + 1;
        outlineData.nodes.push(newNode);
        selectedId = newNode.id;
        saveOutlineData();
        renderTree();
        updateEditor();
    }
};
document.getElementById('winRefresh').onclick = function() { renderTree(); updateEditor(); };
document.getElementById('winSearch').oninput = function() {
    var keyword = this.value.trim().toLowerCase();
    var container = document.getElementById('outlineTree');
    if (!keyword) { renderTree(); return; }
    var items = container.querySelectorAll('.outline-tree-header');
    items.forEach(function(item) {
        var id = item.getAttribute('data-id');
        var node = getOutlineNode(id);
        if (node && (node.name.toLowerCase().indexOf(keyword) !== -1 || (node.content && node.content.toLowerCase().indexOf(keyword) !== -1))) {
            item.style.background = 'rgba(255,193,7,0.3)';
        } else {
            if (selectedId === id) { item.style.background = 'rgba(0,122,255,0.12)'; }
            else { item.style.background = ''; }
        }
    });
};
// ===== 实时保存：标题 / 正文改动后自动保存，状态栏显示已保存 / 未保存 =====
(function bindOutlineAutoSave() {
    var timer = null;
    function setState(saved) {
        var label = document.getElementById('winStatus');
        var dot = document.getElementById('winSaveDot');
        if (label) label.textContent = saved ? '已保存' : '未保存';
        if (dot) {
            if (saved) dot.classList.remove('is-unsaved');
            else dot.classList.add('is-unsaved');
            dot.title = saved ? '已保存' : '未保存';
        }
    }
    function scheduleSave() {
        if (!selectedId) return;
        setState(false);
        if (timer) clearTimeout(timer);
        timer = setTimeout(function() { saveNode(); setState(true); }, 400);
    }
    var titleEl = document.getElementById('winTitle');
    if (titleEl) titleEl.addEventListener('input', scheduleSave);
    var contentEl = document.getElementById('winContent');
    if (contentEl) {
        contentEl.addEventListener('input', function() {
            var wc = document.getElementById('winWordCount');
            if (wc) wc.textContent = contentEl.value.length + ' 字';
            scheduleSave();
        });
    }
})();
document.addEventListener('keydown', function(e) {
    if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); saveNode(); }
});
try {
    renderTree();
    updateEditor();
} catch (err) {
    console.error('大纲窗口初始化失败：', err);
    var tree = document.getElementById('outlineTree');
    if (tree) tree.innerHTML = '<div style="padding:20px;text-align:center;color:#c0392b;font-size:13px;">大纲加载失败：' + (err && err.message ? err.message : err) + '</div>';
}
console.log('大纲窗口已打开');
</script>
</body>
</html>`;
    
    openPanelWindow({ name: 'outline', html: html, width: 1200, height: 800 });
}

// ========== 右侧边栏入口绑定 ==========

function bindOutlineToolEntry() {
    var outlineTool = document.querySelector('.sidebar-tool-item[data-tool="outline"]');
    if (outlineTool) {
        outlineTool.onclick = function() {
            var existingPanel = document.getElementById('floatingToolPanel');
            if (existingPanel) {
                closeFloatingPanel();
                var toolItems = document.querySelectorAll('.sidebar-tool-item');
                toolItems.forEach(function(item) {
                    if (item.getAttribute('data-tool') === 'outline') {
                        item.style.background = '';
                    }
                });
            } else {
                openToolSidebar('outline');
            }
        };
    }
}

// ========== 导出 ==========

window.openOutlinePanel = openOutlinePanel;
window.closeOutlinePanel = closeOutlinePanel;
window.openToolSidebar = openToolSidebar;
window.closeFloatingPanel = closeFloatingPanel;
window.openOutlineInNewWindow = openOutlineInNewWindow;
window.outlineData = outlineData;
window.getOutlineData = getOutlineData;
window.saveOutlineData = saveOutlineData;
window.renderOutlineTree = renderOutlineTree;
window.updateOutlineEditor = updateOutlineEditor;
window.addOutlineRoot = addOutlineRoot;
window.addOutlineChild = addOutlineChild;
window.deleteOutlineNode = deleteOutlineNode;
window.renameOutlineNode = renameOutlineNode;
window.selectOutlineNode = selectOutlineNode;
window.getOutlineNode = getOutlineNode;
window.getOutlineChildren = getOutlineChildren;
window.renderCompactOutlineTree = renderCompactOutlineTree;
window.updateCompactEditor = updateCompactEditor;
window.bindOutlineToolEntry = bindOutlineToolEntry;

console.log('大纲工具已加载');
document.addEventListener('DOMContentLoaded', function() {
    setTimeout(bindOutlineToolEntry, 500);
});

function openOutlineSidebar() {
    if (typeof openToolSidebar === 'function') {
        openToolSidebar('outline');
    } else {
        window.open('html/outline.html', '_blank', 'width=1200,height=800,resizable=yes');
    }
}

window.openOutlineSidebar = openOutlineSidebar;
window.openOutlineInNewWindow = openOutlineInNewWindow;