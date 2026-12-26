// ========== 正文图片：选中框 + 拖拽缩放 + 浮于文字上方/下方 ==========
// 图片统一用 <img class="wps-editor-img">，由这里接管点击、缩放与层级。

var WPSImageEditor = (function () {
    var overlay = null;
    var menu = null;
    var currentImg = null;
    var dragState = null;

    function ensureOverlay() {
        if (overlay) return overlay;
        overlay = document.createElement('div');
        overlay.id = 'wpsImageOverlay';
        overlay.style.cssText = 'position:fixed; display:none; z-index:99990; border:1.5px solid #2a8de8; border-radius:4px; pointer-events:none;';
        var handles = ['nw', 'ne', 'sw', 'se'];
        handles.forEach(function (pos) {
            var h = document.createElement('div');
            h.className = 'wps-img-handle';
            h.setAttribute('data-pos', pos);
            var base = 'position:absolute; width:10px; height:10px; background:#fff; border:1.5px solid #2a8de8; border-radius:2px; pointer-events:auto;';
            var map = {
                nw: 'left:-6px; top:-6px; cursor:nwse-resize;',
                ne: 'right:-6px; top:-6px; cursor:nesw-resize;',
                sw: 'left:-6px; bottom:-6px; cursor:nesw-resize;',
                se: 'right:-6px; bottom:-6px; cursor:nwse-resize;'
            };
            h.style.cssText = base + map[pos];
            overlay.appendChild(h);
        });
        // 右上角「三个点」按钮
        var more = document.createElement('button');
        more.id = 'wpsImgMoreBtn';
        more.type = 'button';
        more.title = '图片选项';
        more.textContent = '⋮';
        more.style.cssText = 'position:absolute; right:-14px; top:-28px; width:26px; height:22px; border:1px solid rgba(0,0,0,0.12); border-radius:6px; background:#fff; color:#333; font-size:15px; line-height:1; cursor:pointer; pointer-events:auto; box-shadow:0 2px 8px rgba(15,23,42,0.18);';
        overlay.appendChild(more);
        document.body.appendChild(overlay);

        more.onclick = function (e) {
            e.preventDefault();
            e.stopPropagation();
            toggleMenu();
        };

        handles.forEach(function (h) {
            h.addEventListener('mousedown', function (e) {
                if (!currentImg) return;
                e.preventDefault();
                e.stopPropagation();
                dragState = {
                    startX: e.clientX,
                    startY: e.clientY,
                    startWidth: currentImg.getBoundingClientRect().width,
                    pos: h.getAttribute('data-pos')
                };
            });
        });

        document.addEventListener('mousemove', function (e) {
            if (!dragState || !currentImg) return;
            var delta = e.clientX - dragState.startX;
            if (dragState.pos === 'nw' || dragState.pos === 'sw') delta = -delta;
            var width = Math.max(40, Math.round(dragState.startWidth + delta));
            currentImg.style.width = width + 'px';
            currentImg.style.height = 'auto';
            currentImg.style.maxWidth = 'none';
            positionOverlay();
        });
        document.addEventListener('mouseup', function () {
            if (!dragState) return;
            dragState = null;
            if (typeof saveCurrentChapter === 'function') saveCurrentChapter();
        });

        return overlay;
    }

    function toggleMenu() {
        if (menu) { menu.remove(); menu = null; return; }
        if (!currentImg) return;
        var floating = currentImg.getAttribute('data-float') || 'above';
        var rect = currentImg.getBoundingClientRect();
        menu = document.createElement('div');
        menu.id = 'wpsImgMenu';
        menu.style.cssText = 'position:fixed; z-index:99995; min-width:150px; padding:5px; border-radius:10px; background:#fff; box-shadow:0 12px 32px rgba(15,23,42,0.24); border:1px solid rgba(0,0,0,0.08); font-size:13px;';
        menu.style.left = Math.min(window.innerWidth - 170, Math.max(8, rect.right - 150)) + 'px';
        menu.style.top = Math.min(window.innerHeight - 130, rect.top + 6) + 'px';
        var items = [
            { key: 'above', label: '浮于文字上方', active: floating === 'above' },
            { key: 'behind', label: '浮于文字下方', active: floating === 'behind' },
            { key: 'delete', label: '删除图片', danger: true }
        ];
        items.forEach(function (item) {
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.textContent = (item.danger ? '🗑️ ' : (item.active ? '✓ ' : '')) + item.label;
            btn.style.cssText = 'display:block; width:100%; padding:7px 10px; border:0; border-radius:6px; background:transparent; text-align:left; cursor:pointer; color:' + (item.danger ? '#c62828' : '#1f2937') + ';';
            btn.onmouseenter = function () { btn.style.background = item.danger ? 'rgba(198,40,40,0.1)' : 'rgba(42,141,232,0.1)'; };
            btn.onmouseleave = function () { btn.style.background = 'transparent'; };
            btn.onclick = function (e) {
                e.preventDefault();
                e.stopPropagation();
                if (item.key === 'delete') {
                    removeImage(currentImg);
                } else {
                    setFloat(currentImg, item.key);
                }
                if (menu) { menu.remove(); menu = null; }
            };
            menu.appendChild(btn);
        });
        document.body.appendChild(menu);
    }

    function setFloat(img, mode) {
        img.setAttribute('data-float', mode);
        var wrap = img.closest ? img.closest('.wps-img-wrap') : null;
        if (mode === 'behind') {
            img.style.position = 'absolute';
            img.style.left = '0';
            img.style.top = '0';
            img.style.zIndex = '0';
            img.style.opacity = '0.92';
            img.style.margin = '0';
            if (wrap) {
                wrap.style.position = 'relative';
                wrap.style.display = 'block';
                wrap.style.height = '0';
                wrap.style.margin = '0 0 8px 0';
            }
        } else {
            img.style.position = 'static';
            img.style.left = '';
            img.style.top = '';
            img.style.zIndex = '';
            img.style.opacity = '';
            img.style.margin = '8px 0';
            if (wrap) {
                wrap.style.position = 'relative';
                wrap.style.display = 'inline-block';
                wrap.style.height = '';
                wrap.style.margin = '12px 0';
            }
        }
        positionOverlay();
        if (typeof saveCurrentChapter === 'function') saveCurrentChapter();
    }

    function removeImage(img) {
        var wrap = img.closest ? img.closest('.wps-img-wrap') : null;
        (wrap || img).remove();
        hide();
        if (typeof saveCurrentChapter === 'function') saveCurrentChapter();
        if (typeof updateWordCount === 'function') updateWordCount();
    }

    function positionOverlay() {
        if (!overlay || !currentImg || !document.body.contains(currentImg)) return;
        var rect = currentImg.getBoundingClientRect();
        overlay.style.display = 'block';
        overlay.style.left = rect.left + 'px';
        overlay.style.top = rect.top + 'px';
        overlay.style.width = rect.width + 'px';
        overlay.style.height = rect.height + 'px';
    }

    function select(img) {
        currentImg = img;
        ensureOverlay();
        positionOverlay();
    }

    function hide() {
        currentImg = null;
        if (overlay) overlay.style.display = 'none';
        if (menu) { menu.remove(); menu = null; }
    }

    function init() {
        // 用事件委托绑在 document 上：编辑器在打开书籍时会重建 DOM，绑在 #editor 上会失效
        document.addEventListener('click', function (e) {
            var target = e.target;
            if (!target || !target.closest) return;
            var img = target.closest('img.wps-editor-img');
            if (img) {
                e.preventDefault();
                select(img);
                return;
            }
            if (target.closest('#wpsImageOverlay') || target.closest('#wpsImgMenu')) return;
            hide();
        }, true);

        document.addEventListener('scroll', positionOverlay, true);
        window.addEventListener('resize', positionOverlay);
        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape') hide();
        });
    }

    return { init: init, hide: hide, setFloat: setFloat };
})();

document.addEventListener('DOMContentLoaded', function () {
    WPSImageEditor.init();
});
window.WPSImageEditor = WPSImageEditor;