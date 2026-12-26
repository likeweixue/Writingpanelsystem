// ========== 导航面板：所有功能一览，点一下直达并高亮定位 ==========
(function () {

    function clickSidebarTool(tool) {
        var item = document.querySelector('.sidebar-tool-item[data-tool="' + tool + '"]');
        if (item) { item.click(); return true; }
        return false;
    }

    function clickToolbarAction(action) {
        if (typeof handleToolbarAction === 'function') { handleToolbarAction(action); return true; }
        return false;
    }

    function switchMainPage(pageId) {
        if (typeof switchPage === 'function') { switchPage(pageId); return true; }
        return false;
    }

    // 打开后把对应面板「亮一下」，提示用户它在哪里
    function flashPanel() {
        setTimeout(function () {
            var targets = document.querySelectorAll('#floatingToolPanel, .right-slide-panel, .page.active, #historySidebar, #findReplaceFloatWin');
            var el = null;
            for (var i = targets.length - 1; i >= 0; i--) {
                var t = targets[i];
                if (t && t.offsetParent !== null) { el = t; break; }
            }
            if (!el) return;
            el.classList.remove('wps-panel-flash');
            void el.offsetWidth;
            el.classList.add('wps-panel-flash');
            setTimeout(function () { el.classList.remove('wps-panel-flash'); }, 1600);
        }, 120);
    }

    var ITEMS = [
        { icon: '📚', title: '书籍管理', desc: '书库、分组、回收站、封面与稿费设置', run: function () { switchMainPage('books'); } },
        { icon: '✍️', title: '写作编辑器', desc: '章节树、自动保存、字数与状态灯', run: function () { switchMainPage('books'); if (typeof closeEditor === 'function') {} } },
        { icon: '🪟', title: '双开阅读', desc: '左边目录右边正文，边写边翻其他章节', run: function () { clickSidebarTool('dual'); } },
        { icon: '📋', title: '大纲', desc: '树形目录 + 横轴/纵轴/鱼骨导图', run: function () { clickSidebarTool('outline'); } },
        { icon: '⏱️', title: '时间线', desc: '按时代整理故事事件线', run: function () { clickSidebarTool('timeline'); } },
        { icon: '👥', title: '角色', desc: '角色目录 + 详细设定模板', run: function () { clickSidebarTool('characters'); } },
        { icon: '⚙️', title: '设定', desc: '世界观、修炼、地理、法宝等设定库', run: function () { clickSidebarTool('setting'); } },
        { icon: '🔗', title: '关系图', desc: 'Canvas 人物关系图，可缩放拖拽连线', run: function () { clickSidebarTool('relation'); } },
        { icon: '📝', title: '无边记', desc: '卡片白板，卡片之间可连箭头', run: function () { clickSidebarTool('whiteboard'); } },
        { icon: '✏️', title: '起名', desc: '随机生成人名/地名，可收藏', run: function () { clickSidebarTool('namegen'); } },
        { icon: '🎨', title: '画师', desc: 'AI 文生图与角色外貌描写', run: function () { clickSidebarTool('painter'); } },
        { icon: '📓', title: '笔记', desc: '灵感记录与分类管理', run: function () { clickSidebarTool('notes'); } },
        { icon: '📖', title: '词典', desc: '词条管理，支持 CSV 导入导出', run: function () { clickSidebarTool('dictionary'); } },
        { icon: '🔍', title: '查找替换', desc: '当前章节或全书，支持正则', run: function () { clickToolbarAction('find'); } },
        { icon: '🎨', title: '主题', desc: '5 套预设主题 + 自定义背景与 CSS', run: function () { clickToolbarAction('theme'); } },
        { icon: '🔤', title: '字体与排版', desc: '字体、字号、行高、缩进、回车空行', run: function () { clickToolbarAction('font'); } },
        { icon: '📤', title: '导出', desc: '导出 TXT / DOCX，全书按分卷打包', run: function () { clickToolbarAction('export'); } },
        { icon: '🧘', title: '闭关修炼', desc: '全屏专注，软件内不能退出', run: function () { clickToolbarAction('seclusion'); } },
        { icon: '🕘', title: '历史记录', desc: '撤销/恢复与历史版本差异对比', run: function () {
            var icon = document.querySelector('.icon-sidebar-item[data-target="history"]');
            if (icon) icon.click();
        } },
        { icon: '📊', title: '数据统计', desc: '字数、码字趋势与目标完成度', run: function () { switchMainPage('stats'); } },
        { icon: '💾', title: '备份', desc: '自动备份、增量备份、加密与备份历史', run: function () {
            switchMainPage('settings');
            setTimeout(function () {
                if (typeof switchSettingsTab === 'function') switchSettingsTab('backup');
                flashPanel();
            }, 80);
        } },
        { icon: '⚙️', title: '设置', desc: '安全、主题、备份等全局设置', run: function () { switchMainPage('settings'); } },
        { icon: 'ℹ️', title: '关于与更新', desc: '版本信息、检查新版本、社区', run: function () { switchMainPage('about'); } }
    ];

    function renderCards(keyword) {
        var kw = (keyword || '').trim();
        var list = ITEMS.filter(function (item) {
            if (!kw) return true;
            return (item.title + item.desc).indexOf(kw) !== -1;
        });
        if (!list.length) {
            return '<div style="padding:32px; text-align:center; color:#888; font-size:13px;">没找到相关功能</div>';
        }
        return list.map(function (item, index) {
            return '<button class="wps-nav-card" data-index="' + ITEMS.indexOf(item) + '" style="display:flex; gap:10px; align-items:flex-start; text-align:left; padding:12px 14px; border-radius:12px; border:1px solid rgba(0,0,0,0.07); background:#fff; cursor:pointer; transition:all .15s;">' +
                '<span style="font-size:20px; line-height:1.1;">' + item.icon + '</span>' +
                '<span style="min-width:0;">' +
                '<span style="display:block; font-size:13.5px; font-weight:600; color:#1f2937; margin-bottom:2px;">' + item.title + '</span>' +
                '<span style="display:block; font-size:11.5px; color:#6b7280; line-height:1.5;">' + item.desc + '</span>' +
                '</span></button>';
        }).join('');
    }

    function openNavigatorPanel() {
        var existing = document.getElementById('wpsNavigatorModal');
        if (existing) { existing.remove(); return; }

        var html = '<div id="wpsNavigatorModal" style="position:fixed; inset:0; background:rgba(15,23,42,0.38); z-index:100003; display:flex; align-items:flex-start; justify-content:center; padding-top:8vh;">' +
            '<div style="width:min(860px, 94vw); max-height:80vh; background:#f7f8fa; border-radius:16px; box-shadow:0 28px 70px rgba(15,23,42,0.32); display:flex; flex-direction:column; overflow:hidden;">' +
            '<div style="display:flex; align-items:center; gap:12px; padding:16px 20px; border-bottom:1px solid rgba(0,0,0,0.08); background:#fff;">' +
            '<strong style="font-size:15px; white-space:nowrap;">🧭 功能导航</strong>' +
            '<input id="wpsNavSearch" type="text" placeholder="搜索功能，例如：大纲、备份、排版…" style="flex:1; padding:8px 12px; border-radius:8px; border:1px solid rgba(0,0,0,0.1); font-size:13px; outline:none;">' +
            '<button id="wpsNavClose" style="background:none; border:none; font-size:18px; cursor:pointer; color:#6b7280;">✕</button>' +
            '</div>' +
            '<div id="wpsNavGrid" style="flex:1; overflow-y:auto; padding:16px 18px; display:grid; grid-template-columns:repeat(auto-fill, minmax(240px, 1fr)); gap:10px;">' + renderCards('') + '</div>' +
            '<div style="padding:10px 20px; font-size:11.5px; color:#9aa3af; background:#fff; border-top:1px solid rgba(0,0,0,0.06);">点一下卡片就会打开对应面板，并闪一下提示位置</div>' +
            '</div></div>';

        document.body.insertAdjacentHTML('beforeend', html);
        var modal = document.getElementById('wpsNavigatorModal');
        var grid = document.getElementById('wpsNavGrid');
        var search = document.getElementById('wpsNavSearch');

        function bindCards() {
            var cards = grid.querySelectorAll('.wps-nav-card');
            for (var i = 0; i < cards.length; i++) {
                cards[i].onmouseenter = function () { this.style.borderColor = 'rgba(42,141,232,0.5)'; this.style.background = '#fff'; this.style.transform = 'translateY(-1px)'; };
                cards[i].onmouseleave = function () { this.style.borderColor = 'rgba(0,0,0,0.07)'; this.style.transform = 'none'; };
                cards[i].onclick = function () {
                    var item = ITEMS[parseInt(this.getAttribute('data-index'), 10)];
                    modal.remove();
                    if (item && typeof item.run === 'function') {
                        item.run();
                        flashPanel();
                    }
                };
            }
        }
        bindCards();

        search.oninput = function () {
            grid.innerHTML = renderCards(this.value);
            bindCards();
        };
        search.focus();

        document.getElementById('wpsNavClose').onclick = function () { modal.remove(); };
        modal.addEventListener('click', function (e) { if (e.target === modal) modal.remove(); });
        document.addEventListener('keydown', function esc(e) {
            if (e.key === 'Escape') { modal.remove(); document.removeEventListener('keydown', esc); }
        });
    }

    window.openNavigatorPanel = openNavigatorPanel;
})();