/*!
 * materials.js —— 素材页：导入并阅读 .chm / .txt 素材
 *
 * 依赖 js/chm.js（window.WpsChm）：
 *   var h = WpsChm.open(arrayBuffer);
 *   h.error / h.files / h.getFile(path) / h.getText(path) / h.getIndex() / h.stats
 *
 * 设计要点：
 *   1. 阅读区是铺满窗口的直角大面板（.mat-panel，inset:12px），左侧菜单栏被自然盖住；
 *      面板内部仍是「左侧目录树 + 右侧正文」，两栏各自滚动，右上角自绘 SVG × 关闭。
 *   2. CHM 正文统一走 iframe + srcdoc + sandbox="allow-same-origin"（不开放 allow-scripts），
 *      CHM 自带的样式只作用于 iframe 内部，不会污染主界面，脚本一律不执行。
 *   3. CHM 正文在注入前会做清洗：删 script / iframe / object / 外链样式、去掉所有 on* 事件属性、
 *      把相对图片与 CSS 里的 url() 换成 blob: 地址（读取自 CHM 内部文件）。
 *   4. TXT 正文同样走 iframe srcdoc：按空行切成段落，每段一个 id，纯文本逐行转义后再拼 <br>，
 *      不做任何 innerHTML 直插，因此 <script> 之类只会当文字显示；目录用「第 N 段 · 预览」，
 *      点目录 / 搜索结果时在 iframe 内滚动定位，搜索命中用 <mark> 高亮。
 *   5. 导入时可选择「保存到软件」（复制到 userData/materials，不依赖原文件位置）或「只记路径」；
 *      Electron 下走 import-material / read-binary-file / open-chm-dialog 三个 IPC，
 *      浏览器下 savedToApp 一律 false，只在会话内记住文件对象，并提示无法保存到软件。
 *   6. 最近打开记录存 localStorage（wps_materials_recent，最多 12 条，按时间倒序）。
 */

(function (global) {
    'use strict';

    var LS_RECENT = 'wps_materials_recent';
    var LS_LAST = 'wps_materials_last';
    var MAX_RECENT = 12;
    var BIG_FILE = 50 * 1024 * 1024;   // CHM 超过这个体积给「正在解析…」提示
    var BIG_TXT = 20 * 1024 * 1024;    // TXT 超过这个体积给「正在读取…」提示
    var MAX_TXT_TREE = 1200;           // TXT 段落数超过这个值就不生成目录（只显示正文）

    var MIME = {
        jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif',
        bmp: 'image/bmp', webp: 'image/webp', svg: 'image/svg+xml', ico: 'image/x-icon',
        css: 'text/css', js: 'text/javascript', woff: 'font/woff', woff2: 'font/woff2',
        ttf: 'font/ttf', otf: 'font/otf', eot: 'application/vnd.ms-fontobject',
        mp3: 'audio/mpeg', wav: 'audio/wav', mp4: 'video/mp4'
    };

    var ICONS = {
        book: '<path d="M4 4.5h5.2l1.8 2h8.5a.5.5 0 0 1 .5.5v12a.5.5 0 0 1-.5.5H4a.5.5 0 0 1-.5-.5V5a.5.5 0 0 1 .5-.5Z"/><path d="M7.5 11h9"/><path d="M7.5 14.5h5.5"/>',
        file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M8.5 13h7"/><path d="M8.5 16.5h4.5"/>',
        search: '<circle cx="11" cy="11" r="7"/><path d="m20.5 20.5-4-4"/>',
        close: '<path d="M6 6l12 12"/><path d="M18 6 6 18"/>',
        chevron: '<path d="m9 6 6 6-6 6"/>',
        alert: '<path d="M12 9v5"/><path d="M12 17.5h.01"/><path d="M10.3 3.9 2.6 17a2 2 0 0 0 1.7 3h15.4a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/>',
        download: '<path d="M12 3.5v11"/><path d="m7.5 10 4.5 4.5 4.5-4.5"/><path d="M4.5 19.5h15"/>',
        trash: '<path d="M4.5 6.5h15"/><path d="M9.5 6.5V4.5h5v2"/><path d="M6.5 6.5 7.5 20h9l1-13.5"/><path d="M10.5 10v6"/><path d="M13.5 10v6"/>'
    };

    function icon(name, size) {
        var s = size || 16;
        return '<svg class="mat-svg" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" ' +
            'stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" ' +
            'aria-hidden="true" focusable="false">' + (ICONS[name] || '') + '</svg>';
    }

    function esc(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    /** 把一段纯文本里的关键词转成 <mark>，其余部分全部转义（不走正则，避免特殊字符出错） */
    function highlightText(raw, query) {
        var s = String(raw == null ? '' : raw);
        var q = String(query == null ? '' : query);
        if (!q) return esc(s);
        var lower = s.toLowerCase();
        var needle = q.toLowerCase();
        var out = '';
        var from = 0;
        var idx;
        while ((idx = lower.indexOf(needle, from)) >= 0) {
            out += esc(s.slice(from, idx)) + '<mark>' + esc(s.slice(idx, idx + needle.length)) + '</mark>';
            from = idx + needle.length;
        }
        return out + esc(s.slice(from));
    }

    function toast(msg, type) {
        if (typeof global.wpsToast === 'function') global.wpsToast(msg, type);
    }

    function fmtSize(bytes) {
        var n = Number(bytes) || 0;
        if (n < 1024) return n + ' B';
        if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
        return (n / 1024 / 1024).toFixed(1) + ' MB';
    }

    /** 按扩展名判断素材类型：只有 .txt 走文本通道，其余按 CHM 解析 */
    function kindOf(nameOrPath) {
        return /\.txt$/i.test(String(nameOrPath || '')) ? 'txt' : 'chm';
    }

    function baseName(p) {
        return String(p || '').split(/[\\\/]/).pop() || '';
    }

    function hasElectron() {
        var el = global.electron;
        return !!(el && typeof el.readBinaryFile === 'function');
    }

    /* ===== 页面状态 ===== */
    var st = {
        kind: '',            // '' | 'chm' | 'txt'
        handle: null,        // CHM：WpsChm.open() 的返回值
        txtReady: false,     // TXT：正文已就绪
        name: '',
        filePath: '',        // Electron 下的绝对路径（浏览器模式为空）
        size: 0,
        savedToApp: false,   // 是否已复制进软件素材目录
        tree: [],            // CHM：getIndex() 结果
        flat: [],            // 扁平化后的目录节点（chm 带 path，txt 带 para）
        flatById: {},
        collapsed: {},       // 折叠状态：id -> true（默认全部展开）
        pathMap: {},         // CHM：小写路径 -> 真实路径
        titleByPath: {},     // CHM：小写路径 -> 目录标题
        textCache: {},       // CHM：小写路径 -> 纯文本（搜索用）
        paras: [],           // TXT：段落原文
        txtChars: 0,         // TXT：非空白字符数
        current: '',         // CHM：当前文件路径；TXT：当前段落下标（字符串）
        activeNodeId: '',    // 目录里当前选中的节点（同路径多节点时只亮一个）
        blobs: [],           // 当前正文用到的 blob URL
        query: '',
        results: [],
        loading: false,
        loadingText: '',
        lastError: '',
        triedRestore: false
    };

    /* 浏览器模式下没有本地路径，会话内用这个表记住 File 对象，方便从历史记录再打开 */
    var browserFiles = {};

    /* ===================================================================
     * 一、本地记录（最近打开 / 上次阅读位置）
     * ================================================================= */

    function normRecent(item) {
        if (!item || (!item.path && !item.name)) return null;
        return {
            path: item.path || '',
            name: item.name || baseName(item.path) || '未命名素材',
            type: item.type === 'txt' ? 'txt' : (item.type === 'chm' ? 'chm' : kindOf(item.name || item.path)),
            size: Number(item.size) || 0,
            savedToApp: !!item.savedToApp,
            lastOpened: Number(item.lastOpened || item.time) || 0
        };
    }

    function recentKey(item) {
        if (!item) return '';
        return item.path ? 'p:' + item.path : 'n:' + (item.name || '');
    }

    function loadRecent() {
        try {
            var raw = localStorage.getItem(LS_RECENT);
            var list = raw ? JSON.parse(raw) : [];
            if (Object.prototype.toString.call(list) !== '[object Array]') return [];
            var out = [];
            for (var i = 0; i < list.length; i++) {
                var n = normRecent(list[i]);
                if (n) out.push(n);
            }
            out.sort(function (a, b) { return (b.lastOpened || 0) - (a.lastOpened || 0); });
            return out;
        } catch (e) { return []; }
    }

    function saveRecent(list) {
        try { localStorage.setItem(LS_RECENT, JSON.stringify(list.slice(0, MAX_RECENT))); } catch (e) { /* 忽略 */ }
    }

    function pushRecent(entry) {
        var item = normRecent(entry);
        if (!item) return;
        item.lastOpened = Date.now();
        var key = recentKey(item);
        var list = loadRecent().filter(function (x) { return recentKey(x) !== key; });
        list.unshift(item);
        saveRecent(list);
    }

    function removeRecent(key) {
        if (!key) return;
        saveRecent(loadRecent().filter(function (x) { return recentKey(x) !== key; }));
    }

    function loadLast() {
        try {
            var raw = localStorage.getItem(LS_LAST);
            return raw ? JSON.parse(raw) : null;
        } catch (e) { return null; }
    }

    function saveLast() {
        if (st.kind !== 'chm' || !st.handle) return;
        try {
            localStorage.setItem(LS_LAST, JSON.stringify({
                filePath: st.filePath || '',
                name: st.name,
                file: st.current || '',
                time: Date.now()
            }));
        } catch (e) { /* 忽略 */ }
    }

    /* ===================================================================
     * 二、路径解析 / blob 资源（CHM 专用）
     * ================================================================= */

    function dirOf(p) {
        if (!p) return '';
        return String(p).replace(/\\/g, '/').replace(/\/?[^\/]*$/, '');
    }

    /** 把 CHM 内部的相对路径（含 ../）解析成 CHM 里的真实文件路径，解析不出来返回 '' */
    function resolveChmPath(rel, basePath) {
        if (!rel) return '';
        var s = String(rel).trim();
        if (!s || s.charAt(0) === '#') return '';
        if (/^\s*(javascript|vbscript|data|mailto|tel|about|file):/i.test(s)) return '';
        if (/^[a-z][a-z0-9+.\-]*:\/\//i.test(s) || s.indexOf('//') === 0) return ''; // 外部地址
        s = s.split('#')[0].split('?')[0];
        try { s = decodeURIComponent(s); } catch (e) { /* 保留原样 */ }
        s = s.replace(/\\/g, '/');
        var parts = s.charAt(0) === '/' ? [] : (dirOf(basePath) ? dirOf(basePath).split('/') : []);
        var segs = s.replace(/^\/+/, '').split('/');
        for (var i = 0; i < segs.length; i++) {
            var seg = segs[i];
            if (!seg || seg === '.') continue;
            if (seg === '..') { if (parts.length) parts.pop(); continue; }
            parts.push(seg);
        }
        return st.pathMap[parts.join('/').toLowerCase()] || '';
    }

    function mimeOf(p) {
        var m = /\.([a-z0-9]+)$/i.exec(String(p || ''));
        return (m && MIME[m[1].toLowerCase()]) || 'application/octet-stream';
    }

    function blobUrlFor(chmPath, sink) {
        try {
            var bytes = st.handle && st.handle.getFile(chmPath);
            if (!bytes || !bytes.length) return '';
            var url = URL.createObjectURL(new Blob([bytes], { type: mimeOf(chmPath) }));
            if (sink) sink.push(url);
            return url;
        } catch (e) {
            return '';
        }
    }

    function revokeBlobs(list) {
        if (!list || !list.length) return;
        for (var i = 0; i < list.length; i++) {
            try { URL.revokeObjectURL(list[i]); } catch (e) { /* 忽略 */ }
        }
    }

    /* ===================================================================
     * 三、CHM 正文清洗
     * ================================================================= */

    /** 把 CSS 里的 url(...) 换成 blob，@import 直接丢弃（避免任何远程请求） */
    function rewriteCssUrls(css, basePath, sink) {
        if (!css) return '';
        var out = String(css).replace(/@import[^;]*;?/gi, '');
        out = out.replace(/url\(\s*(['"]?)([^'")]*)\1\s*\)/gi, function (m, q, u) {
            var raw = String(u || '').trim();
            if (!raw) return m;
            if (/^data:/i.test(raw)) return m;       // 内联数据：无请求，保留
            if (/^['"]?#/.test(raw)) return m;       // 文档内锚点
            var real = resolveChmPath(raw, basePath);
            if (!real) return 'none';                // 远程 / 找不到：清掉，避免外链请求
            var url = blobUrlFor(real, sink);
            return url ? 'url("' + url + '")' : 'none';
        });
        return out;
    }

    /**
     * 清洗一页 CHM HTML，返回可直接塞进 iframe srcdoc 的完整文档
     * @returns {{ html: string, blobs: string[] }}
     */
    function sanitizeChmHtml(html, basePath) {
        var blobs = [];
        var doc = null;
        try {
            doc = new DOMParser().parseFromString(String(html == null ? '' : html), 'text/html');
        } catch (e) { doc = null; }

        var head = '<meta charset="utf-8">';
        if (!doc || !doc.documentElement || !doc.body) {
            return { html: '<!DOCTYPE html><html><head>' + head + '</head><body></body></html>', blobs: blobs };
        }

        var styleBlocks = [];

        /* 1) 样式表：本地 <link> 内联进来（url() 相对 CSS 自己的位置解析），其余 link 一律删除 */
        var links = doc.querySelectorAll('link');
        for (var li = 0; li < links.length; li++) {
            var link = links[li];
            var rel = (link.getAttribute('rel') || '').toLowerCase();
            var href = link.getAttribute('href') || '';
            if (rel.indexOf('stylesheet') >= 0) {
                var cssPath = resolveChmPath(href, basePath);
                if (cssPath) {
                    var css = '';
                    try { css = st.handle ? st.handle.getText(cssPath) : ''; } catch (e) { css = ''; }
                    if (css) styleBlocks.push(rewriteCssUrls(css, cssPath, blobs));
                }
            }
            if (link.parentNode) link.parentNode.removeChild(link);
        }

        /* 2) 页面内已有的 <style>：同样改写 url() */
        var styles = doc.querySelectorAll('style');
        for (var si = 0; si < styles.length; si++) {
            styleBlocks.push(rewriteCssUrls(styles[si].textContent || '', basePath, blobs));
            if (styles[si].parentNode) styles[si].parentNode.removeChild(styles[si]);
        }

        /* 3) 删除会执行代码 / 拉远程资源的节点 */
        var killSel = 'script,iframe,frame,frameset,object,embed,applet,noscript,base,meta,portal';
        var kill = doc.querySelectorAll(killSel);
        for (var ki = 0; ki < kill.length; ki++) {
            if (kill[ki].parentNode) kill[ki].parentNode.removeChild(kill[ki]);
        }

        /* 4) 表单拆掉外壳（防止按回车触发导航），内容保留 */
        var forms = doc.querySelectorAll('form');
        for (var fi = 0; fi < forms.length; fi++) {
            var form = forms[fi];
            while (form.firstChild) form.parentNode.insertBefore(form.firstChild, form);
            if (form.parentNode) form.parentNode.removeChild(form);
        }

        /* 5) 全量属性清理：on* 事件、脚本伪协议、可能触发请求的属性 */
        var all = doc.querySelectorAll('*');
        for (var ai = 0; ai < all.length; ai++) {
            var el = all[ai];
            var attrs = [];
            for (var an = 0; an < el.attributes.length; an++) attrs.push(el.attributes[an]);
            for (var bi = 0; bi < attrs.length; bi++) {
                var name = String(attrs[bi].name || '').toLowerCase();
                var value = attrs[bi].value || '';
                if (name.indexOf('on') === 0) { el.removeAttribute(attrs[bi].name); continue; }
                if (name === 'srcset' || name === 'srcdoc' || name === 'formaction' ||
                    name === 'action' || name === 'ping' || name === 'manifest' ||
                    name === 'http-equiv' || name === 'nonce' || name === 'integrity') {
                    el.removeAttribute(attrs[bi].name);
                    continue;
                }
                if (name === 'href' || name === 'src' || name === 'data' || name === 'xlink:href') {
                    if (/^\s*(javascript|vbscript):/i.test(value)) el.removeAttribute(attrs[bi].name);
                }
            }
        }

        /* 6) 行内 style 里的 url() */
        var styled = doc.querySelectorAll('[style]');
        for (var ti = 0; ti < styled.length; ti++) {
            styled[ti].setAttribute('style', rewriteCssUrls(styled[ti].getAttribute('style') || '', basePath, blobs));
        }

        /* 7) 图片 / 媒体 / 背景图 -> blob */
        var media = doc.querySelectorAll('img[src],input[src],source[src],video[poster],audio[src]');
        for (var mi = 0; mi < media.length; mi++) {
            var node = media[mi];
            var srcAttr = node.hasAttribute('src') ? 'src' : 'poster';
            var srcVal = node.getAttribute(srcAttr) || '';
            var real = resolveChmPath(srcVal, basePath);
            if (real) {
                var url = blobUrlFor(real, blobs);
                if (url) node.setAttribute(srcAttr, url);
                else node.removeAttribute(srcAttr);
            } else {
                node.removeAttribute(srcAttr); // 远程图片：直接去掉，不发请求
            }
        }
        var bgNodes = doc.querySelectorAll('[background]');
        for (var pi = 0; pi < bgNodes.length; pi++) {
            var bgReal = resolveChmPath(bgNodes[pi].getAttribute('background'), basePath);
            if (bgReal) {
                var bgUrl = blobUrlFor(bgReal, blobs);
                if (bgUrl) bgNodes[pi].setAttribute('background', bgUrl);
                else bgNodes[pi].removeAttribute('background');
            } else {
                bgNodes[pi].removeAttribute('background');
            }
        }

        /* 8) 站内链接：去掉 href，改成 data-chm-link 交给外层接管；外部链接直接失效 */
        var anchors = doc.querySelectorAll('a[href]');
        for (var hi = 0; hi < anchors.length; hi++) {
            var a = anchors[hi];
            var ahref = a.getAttribute('href') || '';
            if (/^\s*#/.test(ahref)) continue; // 页内锚点保留
            var target = resolveChmPath(ahref, basePath);
            a.removeAttribute('href');
            if (target) {
                a.setAttribute('data-chm-link', target);
                a.setAttribute('class', ((a.getAttribute('class') || '') + ' mat-chm-link').trim());
            }
        }

        /* 9) body 的呈现属性（背景色 / 文字色 / class）保留，背景图换成 blob */
        var bodyAttrs = '';
        var keep = ['bgcolor', 'text', 'link', 'vlink', 'alink', 'class', 'id', 'leftmargin', 'topmargin', 'marginwidth', 'marginheight'];
        for (var k = 0; k < keep.length; k++) {
            if (doc.body.hasAttribute(keep[k])) {
                bodyAttrs += ' ' + keep[k] + '="' + esc(doc.body.getAttribute(keep[k])) + '"';
            }
        }
        if (doc.body.hasAttribute('background')) {
            var bodyBg = resolveChmPath(doc.body.getAttribute('background'), basePath);
            if (bodyBg) {
                var bodyBgUrl = blobUrlFor(bodyBg, blobs);
                if (bodyBgUrl) bodyAttrs += ' background="' + esc(bodyBgUrl) + '"';
            }
        }

        var baseCss = 'html{background:transparent}img{max-width:100%;height:auto}a.mat-chm-link{cursor:pointer}';
        if (!doc.body.hasAttribute('bgcolor') && !doc.body.hasAttribute('background')) {
            // 原文没指定底色时兜底白底黑字，避免深色主题下看不清
            baseCss += 'body{background:#ffffff;color:#111827}';
        }

        var out = '<!DOCTYPE html><html><head>' + head +
            '<style>' + baseCss + '</style>' +
            styleBlocks.map(function (css) { return '<style>' + css + '</style>'; }).join('') +
            '</head><body' + bodyAttrs + '>' + doc.body.innerHTML + '</body></html>';

        return { html: out, blobs: blobs };
    }

    /* ===================================================================
     * 四、目录树
     * ================================================================= */

    function buildFlat(nodes, depth, parentId, out) {
        for (var i = 0; i < nodes.length; i++) {
            var n = nodes[i] || {};
            var id = parentId + '-' + i;
            var kids = n.children || [];
            var node = {
                id: id,
                title: n.title || '(无标题)',
                path: st.pathMap[String(n.path || '').toLowerCase()] || n.path || '',
                depth: depth,
                parentId: parentId,
                hasKids: kids.length > 0
            };
            out.push(node);
            st.flatById[id] = node;
            if (node.path) {
                // 多个目录项可能指向同一个文件（如各卷共用 ListChm.htm），只保留第一个标题
                var pathKey = String(node.path).toLowerCase();
                if (!st.titleByPath[pathKey]) st.titleByPath[pathKey] = node.title;
            }
            if (node.hasKids) buildFlat(kids, depth + 1, id, out);
        }
        return out;
    }

    /** TXT：段落切成扁平目录；段落太多时返回空数组（阅读面板会隐藏目录栏） */
    function buildTxtFlat(paras) {
        st.flatById = {};
        if (!paras.length || paras.length > MAX_TXT_TREE) return [];
        var out = [];
        for (var i = 0; i < paras.length; i++) {
            var preview = String(paras[i]).replace(/\s+/g, ' ').trim();
            if (preview.length > 18) preview = preview.slice(0, 18) + '…';
            var node = {
                id: 'p' + i,
                title: '第 ' + (i + 1) + ' 段' + (preview ? ' · ' + preview : ''),
                para: i,
                path: '',
                depth: 0,
                parentId: '',
                hasKids: false
            };
            out.push(node);
            st.flatById[node.id] = node;
        }
        return out;
    }

    function isNodeVisible(node) {
        var p = node.parentId;
        var guard = 0;
        while (p && st.flatById[p] && guard++ < 64) {
            if (st.collapsed[p]) return false;
            p = st.flatById[p].parentId;
        }
        return true;
    }

    function isNodeActive(node) {
        // 目录里可能有多个节点指向同一个文件（如各卷共用 ListChm.htm），
        // 这时只认真正点中的那个节点，避免整列都亮起来
        if (st.activeNodeId) return node.id === st.activeNodeId;
        if (node.para != null) return st.current !== '' && String(node.para) === String(st.current);
        return !!(node.path && st.current && node.path === st.current);
    }

    function nodeIdOfPath(path) {
        var key = String(path || '').toLowerCase();
        for (var i = 0; i < st.flat.length; i++) {
            var node = st.flat[i];
            if (node.path && String(node.path).toLowerCase() === key) return node.id;
        }
        return '';
    }

    function renderTree() {
        var host = document.getElementById('matTree');
        if (!host) return;
        if (!st.flat.length) {
            host.innerHTML = '<div class="mat-tree-empty">' +
                (st.kind === 'txt' ? '这个 TXT 是空的' : '这个 CHM 里没有目录信息') + '</div>';
            return;
        }
        var rows = [];
        for (var i = 0; i < st.flat.length; i++) {
            var node = st.flat[i];
            if (!isNodeVisible(node)) continue;
            var collapsed = !!st.collapsed[node.id];
            var active = isNodeActive(node);
            rows.push(
                '<div class="mat-row' + (active ? ' is-active' : '') + '" data-node="' + node.id + '" ' +
                'style="padding-left:' + (8 + node.depth * 14) + 'px" title="' + esc(node.title) + '">' +
                '<span class="mat-caret' + (node.hasKids ? '' : ' is-empty') + (collapsed ? '' : ' is-open') + '">' +
                (node.hasKids ? icon('chevron', 13) : '') + '</span>' +
                '<span class="mat-row-title">' + esc(node.title) + '</span>' +
                '</div>'
            );
        }
        host.innerHTML = rows.join('');
    }

    /* ===================================================================
     * 五、CHM 正文渲染
     * ================================================================= */

    function showChapter(path, nodeId) {
        if (!st.handle || !path) return;
        var real = st.pathMap[String(path).toLowerCase()] || path;
        var frame = document.getElementById('matFrame');
        if (!frame) return;

        var rendered;
        try {
            var html = st.handle.getText(real);
            rendered = sanitizeChmHtml(html, real);
        } catch (e) {
            toast('这个文件读不出来：' + real, 'error');
            return;
        }

        var old = st.blobs;
        st.blobs = rendered.blobs || [];
        st.current = real;
        st.activeNodeId = nodeId || nodeIdOfPath(real);

        frame.onload = function () {
            try {
                var d = frame.contentDocument;
                if (!d || d.__matLinked) return;
                d.__matLinked = true;
                d.addEventListener('click', function (ev) {
                    var t = ev.target;
                    var a = t && t.closest ? t.closest('a[data-chm-link]') : null;
                    if (!a) return;
                    ev.preventDefault();
                    var target = a.getAttribute('data-chm-link');
                    if (target) showChapter(target);
                });
            } catch (e) { /* 拿不到 contentDocument 就只读展示 */ }
        };
        frame.srcdoc = rendered.html;

        // 新内容已经接管，回收上一页的 blob
        revokeBlobs(old);

        st.lastError = '';
        renderTree();
        updateContentHead();
        saveLast();
    }

    /* ===================================================================
     * 六、TXT 正文渲染
     * ================================================================= */

    /** 按空行切段：段内保留换行，连续空行算分隔，首尾空白丢掉 */
    function splitParagraphs(text) {
        var norm = String(text == null ? '' : text).replace(/\r\n?/g, '\n').replace(/^\uFEFF/, '');
        var lines = norm.split('\n');
        var out = [];
        var buf = [];
        for (var i = 0; i < lines.length; i++) {
            var line = lines[i];
            if (/^\s*$/.test(line)) {
                if (buf.length) { out.push(buf.join('\n')); buf = []; }
            } else {
                buf.push(line.replace(/[ \t]+$/, ''));
            }
        }
        if (buf.length) out.push(buf.join('\n'));
        return out;
    }

    /** 段落 -> 已转义的 HTML（逐行 <br>，命中词包 <mark>） */
    function paraHtml(text, query) {
        var lines = String(text == null ? '' : text).split('\n');
        var out = [];
        for (var i = 0; i < lines.length; i++) out.push(highlightText(lines[i], query));
        return out.join('<br>');
    }

    function buildTxtDoc(paras, query) {
        var css = [
            'html,body{margin:0;padding:0;background:#ffffff}',
            'body{color:#1f2937;font-size:15px;line-height:1.95;' +
                'font-family:"PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui,-apple-system,"Segoe UI",sans-serif}',
            '#matTxtRoot{max-width:840px;margin:0 auto;padding:22px 26px 64px}',
            'p.mat-para{margin:0 0 1.05em;white-space:pre-wrap;word-break:break-word}',
            'p.mat-para:last-child{margin-bottom:0}',
            'mark{background:rgba(37,99,235,.22);color:#1d4ed8;padding:0 1px}'
        ].join('');
        var body = [];
        if (!paras.length) {
            body.push('<p class="mat-para" style="color:#6b7280">（这个 TXT 里没有可显示的正文）</p>');
        } else {
            for (var i = 0; i < paras.length; i++) {
                body.push('<p class="mat-para" id="mat-p' + i + '">' + paraHtml(paras[i], query) + '</p>');
            }
        }
        return '<!DOCTYPE html><html><head><meta charset="utf-8"><style>' + css +
            '</style></head><body><div id="matTxtRoot">' + body.join('') + '</div></body></html>';
    }

    function frameDoc() {
        var frame = document.getElementById('matFrame');
        try { return frame && frame.contentDocument ? frame.contentDocument : null; } catch (e) { return null; }
    }

    function scrollPara(index) {
        var d = frameDoc();
        if (!d) return;
        var el = d.getElementById('mat-p' + index);
        if (!el) return;
        try { el.scrollIntoView({ block: 'start' }); } catch (e) {
            try { el.scrollIntoView(); } catch (e2) { /* 忽略 */ }
        }
    }

    function mountTxtDoc() {
        var frame = document.getElementById('matFrame');
        if (!frame) return;
        var target = st.current;
        frame.onload = function () {
            frame.onload = null;
            if (target !== '') scrollPara(Number(target));
        };
        frame.srcdoc = buildTxtDoc(st.paras, st.query);
    }

    /** 搜索后重新给段落上色（内容全部由 paraHtml 转义生成，安全） */
    function applyTxtHighlight(query) {
        var d = frameDoc();
        if (!d) return;
        for (var i = 0; i < st.paras.length; i++) {
            var el = d.getElementById('mat-p' + i);
            if (el) el.innerHTML = paraHtml(st.paras[i], query);
        }
    }

    function jumpToPara(index) {
        var n = Number(index);
        if (isNaN(n) || n < 0 || n >= st.paras.length) return;
        st.current = String(n);
        st.activeNodeId = 'p' + n;
        scrollPara(n);
        updateContentHead();
        renderTree();
    }

    /* ===================================================================
     * 七、正文标题栏
     * ================================================================= */

    function updateContentHead() {
        var headEl = document.getElementById('matContentTitle');
        if (!headEl) return;
        var sub = document.getElementById('matContentPath');

        if (st.kind === 'txt') {
            var total = st.paras.length;
            var n = st.current === '' ? 0 : Number(st.current) + 1;
            headEl.textContent = total ? ('第 ' + n + ' 段 / 共 ' + total + ' 段') : '正文';
            if (sub) sub.textContent = st.name || '';
            return;
        }

        var title = st.titleByPath[String(st.current).toLowerCase()] || '';
        headEl.textContent = st.current ? (title ? title : st.current) : '还没有选择章节';
        if (sub) sub.textContent = st.current || '';
    }

    /* ===================================================================
     * 八、全文搜索
     * ================================================================= */

    function plainTextOf(path) {
        var key = String(path).toLowerCase();
        if (st.textCache[key] != null) return st.textCache[key];
        var text = '';
        try {
            text = st.handle.getText(path) || '';
        } catch (e) { text = ''; }
        text = text
            .replace(/<script[\s\S]*?<\/script>/gi, ' ')
            .replace(/<style[\s\S]*?<\/style>/gi, ' ')
            .replace(/<[^>]*>/g, ' ')
            .replace(/&nbsp;/gi, ' ')
            .replace(/&lt;/gi, '<')
            .replace(/&gt;/gi, '>')
            .replace(/&amp;/gi, '&')
            .replace(/\s+/g, ' ')
            .trim();
        st.textCache[key] = text;
        return text;
    }

    function countHits(lower, needle) {
        var count = 0;
        var scan = 0;
        var next;
        while ((next = lower.indexOf(needle, scan)) >= 0 && count < 999) {
            count++;
            scan = next + needle.length;
        }
        return count;
    }

    function runSearch(query) {
        var q = String(query || '').trim();
        st.query = q;
        st.results = [];
        if (!q) {
            if (st.kind === 'txt' && st.txtReady) applyTxtHighlight('');
            renderSearchPanel();
            return;
        }
        if (st.kind === 'txt') {
            if (st.txtReady) {
                runTxtSearch(q);
                applyTxtHighlight(q);
            }
        } else if (st.handle) {
            runChmSearch(q);
        }
        renderSearchPanel();
    }

    function runTxtSearch(q) {
        var needle = q.toLowerCase();
        for (var i = 0; i < st.paras.length; i++) {
            var raw = st.paras[i];
            var lower = raw.toLowerCase();
            var idx = lower.indexOf(needle);
            if (idx < 0) continue;
            var from = Math.max(0, idx - 20);
            st.results.push({
                key: String(i),
                title: '第 ' + (i + 1) + ' 段',
                snippet: (from > 0 ? '…' : '') + raw.substr(from, 90).replace(/\s+/g, ' ') + '…',
                count: countHits(lower, needle)
            });
            if (st.results.length >= 80) break;
        }
    }

    function runChmSearch(q) {
        var needle = q.toLowerCase();
        var files = st.handle.files.filter(function (f) {
            return /\.(html?|txt|xml|hhc|hhk)$/i.test(f.path) && !/^#/.test(f.path);
        });
        var max = Math.min(files.length, 600);
        for (var i = 0; i < max; i++) {
            var f = files[i];
            var text = plainTextOf(f.path);
            if (!text) continue;
            var lower = text.toLowerCase();
            var idx = lower.indexOf(needle);
            if (idx < 0) continue;
            var from = Math.max(0, idx - 24);
            st.results.push({
                key: st.pathMap[String(f.path).toLowerCase()] || f.path,
                title: st.titleByPath[String(f.path).toLowerCase()] || f.path,
                snippet: (from > 0 ? '…' : '') + text.substr(from, 90) + '…',
                count: countHits(lower, needle)
            });
        }
        st.results.sort(function (a, b) { return b.count - a.count; });
        st.results = st.results.slice(0, 60);
    }

    function renderSearchPanel() {
        var panel = document.getElementById('matSearchPanel');
        if (!panel) return;
        if (!st.query) {
            panel.innerHTML = '';
            panel.classList.remove('is-open');
            return;
        }
        panel.classList.add('is-open');
        if (!st.results.length) {
            panel.innerHTML = '<div class="mat-result-empty">没有找到「' + esc(st.query) + '」</div>';
            return;
        }
        var unit = st.kind === 'txt' ? ' 处（段）' : ' 处';
        var html = ['<div class="mat-result-head">找到 ' + st.results.length +
            (st.kind === 'txt' ? ' 段命中' : ' 个文件命中') + '「' + esc(st.query) + '」</div>'];
        for (var i = 0; i < st.results.length; i++) {
            var r = st.results[i];
            html.push(
                '<button type="button" class="mat-result" data-key="' + esc(r.key) + '">' +
                '<span class="mat-result-title">' + esc(r.title) + '<em>' + r.count + unit + '</em></span>' +
                '<span class="mat-result-snippet">' + highlightText(r.snippet, st.query) + '</span>' +
                '</button>'
            );
        }
        panel.innerHTML = html.join('');
    }

    /* ===================================================================
     * 九、导入前的「是否保存到软件」确认弹窗
     * ================================================================= */

    /**
     * @param {{name:string, size:number}} info
     * @returns {Promise<'save'|'skip'|'cancel'>}
     */
    function askSaveToApp(info) {
        return new Promise(function (resolve) {
            var host = document.getElementById('matModalHost');
            if (!host) {
                host = document.createElement('div');
                host.id = 'matModalHost';
                document.body.appendChild(host);
            }
            var name = info && info.name ? info.name : '未命名素材';
            var size = info && info.size ? fmtSize(info.size) : '';

            host.innerHTML = '<div class="mat-modal" id="matModal">' +
                '<div class="mat-modal-card" role="dialog" aria-modal="true" aria-label="导入素材">' +
                '<div class="mat-modal-head">' +
                '<span>导入素材</span>' +
                '<button type="button" class="mat-panel-close" id="matModalClose" title="取消导入" aria-label="取消导入">' +
                icon('close', 15) + '</button>' +
                '</div>' +
                '<div class="mat-modal-body">' +
                '<div class="mat-modal-file">' + esc(name) + (size ? ' · ' + esc(size) : '') + '</div>' +
                '<div class="mat-modal-opt"><strong>保存到软件</strong>：把文件复制到软件的素材目录，' +
                '以后打开不再依赖原文件位置（原文件移动、删除都不影响）。已是软件内副本的文件不会重复复制。</div>' +
                '<div class="mat-modal-opt"><strong>不保存</strong>：只在历史记录里记下原文件路径，' +
                '原文件被移动或删除后，这条记录就打不开了。</div>' +
                '<div class="mat-modal-actions">' +
                '<button type="button" class="mat-btn" id="matModalSkip">不保存，只记路径</button>' +
                '<button type="button" class="mat-btn mat-btn-primary" id="matModalSave">保存到软件</button>' +
                '</div>' +
                '</div></div></div>';

            function done(value) {
                host.innerHTML = '';
                document.removeEventListener('keydown', onKey);
                resolve(value);
            }
            function onKey(ev) {
                if (ev.key === 'Escape') done('cancel');
            }
            document.addEventListener('keydown', onKey);

            host.querySelector('#matModalSave').onclick = function () { done('save'); };
            host.querySelector('#matModalSkip').onclick = function () { done('skip'); };
            host.querySelector('#matModalClose').onclick = function () { done('cancel'); };
            host.querySelector('#matModal').onclick = function (ev) {
                if (ev.target && ev.target.id === 'matModal') done('cancel');
            };
        });
    }

    /** 导入流程：确认是否保存 -> （可选）复制进软件 -> 读取并打开 */
    function importAndOpen(srcPath, fileName, size) {
        askSaveToApp({ name: fileName || baseName(srcPath), size: size }).then(function (choice) {
            if (choice === 'cancel') return;
            var el = global.electron;
            if (choice !== 'save' || !el || typeof el.importMaterial !== 'function') {
                openFromPath(srcPath, fileName, { savedToApp: false, size: size });
                return;
            }
            showLoading('正在复制到软件素材目录…');
            el.importMaterial(srcPath).then(function (res) {
                if (!res || !res.success) {
                    toast('保存到软件失败：' + ((res && res.error) || '未知错误') + '，改为直接打开原文件', 'warn');
                    openFromPath(srcPath, fileName, { savedToApp: false, size: size });
                    return;
                }
                if (res.copied) toast('已复制到软件素材目录');
                openFromPath(res.filePath || srcPath, res.fileName || fileName, {
                    savedToApp: true,
                    size: res.size || size
                });
            }).catch(function (err) {
                toast('保存到软件失败：' + (err && err.message ? err.message : err), 'warn');
                openFromPath(srcPath, fileName, { savedToApp: false, size: size });
            });
        });
    }

    /* ===================================================================
     * 十、打开 / 关闭
     * ================================================================= */

    function showLoading(text) {
        st.loading = true;
        st.loadingText = text || '正在解析…';
        renderMaterialsPage();
    }

    function base64ToBytes(b64) {
        var bin = atob(String(b64 || ''));
        var bytes = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return bytes;
    }

    /** 文本解码：先按 UTF-8，出现替换字符再退回 GBK（中文 TXT 常见编码） */
    function decodeBytes(bytes) {
        var text = '';
        try {
            text = new TextDecoder('utf-8').decode(bytes);
        } catch (e) {
            text = '';
            for (var i = 0; i < bytes.length; i++) text += String.fromCharCode(bytes[i]);
        }
        var bad = (text.match(/\uFFFD/g) || []).length;
        if (bad > 0) {
            try {
                var gbk = new TextDecoder('gbk').decode(bytes);
                if (gbk && (gbk.match(/\uFFFD/g) || []).length < bad) return gbk.replace(/^\uFEFF/, '');
            } catch (e) { /* 浏览器不支持 gbk 就用 UTF-8 结果 */ }
        }
        return text.replace(/^\uFEFF/, '');
    }

    /**
     * 打开一份 CHM（核心入口，接受 ArrayBuffer，方便在控制台里直接喂数据测试）
     * @param {ArrayBuffer|Uint8Array} buffer
     * @param {string} [name] 显示用的文件名
     * @param {string} [filePath] Electron 下的绝对路径（用于最近打开）
     * @param {{savedToApp?:boolean, size?:number}} [opts]
     */
    function openBuffer(buffer, name, filePath, opts) {
        opts = opts || {};
        if (!buffer) { toast('没有读到文件内容', 'error'); return; }
        if (!global.WpsChm || typeof global.WpsChm.open !== 'function') {
            toast('CHM 解析模块未加载', 'error');
            st.lastError = 'CHM 解析模块未加载，请检查 js/chm.js';
            renderMaterialsPage();
            return;
        }
        var total = opts.size || buffer.byteLength || (buffer.length || 0);
        var big = total > BIG_FILE;
        if (big) showLoading('正在解析 ' + fmtSize(total) + ' 的素材，请稍候…');
        setTimeout(function () {
            doOpen(buffer, name, filePath, total, !!opts.savedToApp);
        }, big ? 60 : 0);
    }

    function doOpen(buffer, name, filePath, total, savedToApp) {
        var h = null;
        try {
            h = global.WpsChm.open(buffer);
        } catch (e) {
            st.loading = false;
            st.handle = null;
            st.lastError = '解析失败：' + (e && e.message ? e.message : e);
            renderMaterialsPage();
            toast(st.lastError, 'error');
            return;
        }

        st.loading = false;

        if (!h || h.error) {
            st.kind = '';
            st.handle = null;
            st.current = '';
            st.tree = [];
            st.flat = [];
            st.flatById = {};
            st.lastError = '暂不支持该 CHM 版本或文件已损坏（' + ((h && h.error) || '未知错误') + '）';
            renderMaterialsPage();
            toast('无法打开这个 CHM', 'error');
            return;
        }

        st.kind = 'chm';
        st.txtReady = false;
        st.paras = [];
        st.txtChars = 0;
        st.handle = h;
        st.name = name || (filePath ? baseName(filePath) : '未命名素材');
        st.filePath = filePath || '';
        st.size = total || 0;
        st.savedToApp = !!savedToApp;
        st.lastError = '';
        st.query = '';
        st.results = [];
        st.collapsed = {};
        st.textCache = {};
        st.titleByPath = {};
        st.flatById = {};
        st.activeNodeId = '';
        revokeBlobs(st.blobs);
        st.blobs = [];

        st.pathMap = {};
        for (var i = 0; i < h.files.length; i++) {
            st.pathMap[String(h.files[i].path).toLowerCase()] = h.files[i].path;
        }

        try {
            st.tree = h.getIndex() || [];
        } catch (e) {
            st.tree = [];
        }
        st.flat = buildFlat(st.tree, 0, 'n', []);

        // 优先恢复上次阅读的章节
        var last = loadLast();
        var target = '';
        if (last && last.filePath === st.filePath && last.file) {
            target = st.pathMap[String(last.file).toLowerCase()] || '';
        }
        if (!target) target = firstReadablePath();

        st.current = '';
        renderMaterialsPage();
        if (target) showChapter(target);

        pushRecent({
            path: st.filePath,
            name: st.name,
            type: 'chm',
            size: st.size,
            savedToApp: st.savedToApp
        });
        toast('已打开《' + st.name + '》');
    }

    function firstReadablePath() {
        // 优先目录树里第一个有路径的节点
        for (var i = 0; i < st.flat.length; i++) {
            if (st.flat[i].path && /\.html?$/i.test(st.flat[i].path)) return st.flat[i].path;
        }
        for (var j = 0; j < st.handle.files.length; j++) {
            if (/\.html?$/i.test(st.handle.files[j].path)) return st.handle.files[j].path;
        }
        return '';
    }

    /** TXT：字节 -> 段落 -> 阅读面板；大文件先给「正在读取」提示 */
    function openTextBytes(bytes, name, filePath, size, savedToApp) {
        var total = Number(size) || (bytes && bytes.length) || 0;
        var big = total > BIG_TXT;
        if (big) showLoading('正在读取 ' + fmtSize(total) + ' 的文本，请稍候…');
        setTimeout(function () {
            doOpenText(bytes, name, filePath, total, !!savedToApp);
        }, big ? 60 : 0);
    }

    function doOpenText(bytes, name, filePath, total, savedToApp) {
        var text = '';
        try {
            text = decodeBytes(bytes);
        } catch (e) {
            st.loading = false;
            st.lastError = '读取文本失败：' + (e && e.message ? e.message : e);
            renderMaterialsPage();
            toast(st.lastError, 'error');
            return;
        }

        var paras = splitParagraphs(text);

        st.loading = false;
        st.kind = 'txt';
        st.handle = null;
        st.txtReady = true;
        st.paras = paras;
        st.txtChars = text.replace(/\s+/g, '').length;
        st.name = name || (filePath ? baseName(filePath) : '未命名素材');
        st.filePath = filePath || '';
        st.size = total || 0;
        st.savedToApp = !!savedToApp;
        st.lastError = '';
        st.query = '';
        st.results = [];
        st.collapsed = {};
        st.tree = [];
        revokeBlobs(st.blobs);
        st.blobs = [];
        st.flat = buildTxtFlat(paras);
        st.current = paras.length ? '0' : '';
        st.activeNodeId = paras.length ? 'p0' : '';

        renderMaterialsPage();

        pushRecent({
            path: st.filePath,
            name: st.name,
            type: 'txt',
            size: st.size,
            savedToApp: st.savedToApp
        });
        toast('已打开《' + st.name + '》');
    }

    function openFromPath(filePath, fileName, opts) {
        opts = opts || {};
        var el = global.electron;
        if (!el || typeof el.readBinaryFile !== 'function') return;
        var knownSize = Number(opts.size) || 0;
        showLoading(kindOf(fileName || filePath) === 'txt'
            ? ('正在读取' + (knownSize ? ' ' + fmtSize(knownSize) + ' 的' : '') + '文本…')
            : '正在读取文件…');
        el.readBinaryFile(filePath).then(function (res) {
            st.loading = false;
            if (!res || !res.success) {
                st.lastError = '读取文件失败：' + ((res && res.error) || '未知错误');
                renderMaterialsPage();
                toast(st.lastError, 'error');
                return;
            }
            var bytes = base64ToBytes(res.base64);
            var name = res.fileName || fileName || baseName(filePath);
            var size = res.size || bytes.length;
            if (kindOf(name) === 'txt') {
                openTextBytes(bytes, name, filePath, size, opts.savedToApp);
            } else {
                openBuffer(bytes.buffer, name, filePath, { savedToApp: opts.savedToApp, size: size });
            }
        }).catch(function (err) {
            st.loading = false;
            st.lastError = '读取文件失败：' + (err && err.message ? err.message : err);
            renderMaterialsPage();
            toast(st.lastError, 'error');
        });
    }

    function openWithDialog() {
        var el = global.electron;
        if (el && typeof el.openChmDialog === 'function' && typeof el.readBinaryFile === 'function') {
            el.openChmDialog().then(function (res) {
                if (!res || res.canceled || !res.success) return;
                if (!/\.(chm|txt)$/i.test(res.filePath || '')) {
                    toast('只支持 .chm 电子书与 .txt 文本', 'warn');
                    return;
                }
                importAndOpen(res.filePath, res.fileName, res.size);
            }).catch(function (err) {
                toast('打开文件失败：' + (err && err.message ? err.message : err), 'error');
            });
            return;
        }
        var input = document.getElementById('matFileInput');
        if (input) input.click();
    }

    function onFilePicked(input) {
        var file = input && input.files && input.files[0];
        if (!file) return;
        if (!/\.(chm|txt)$/i.test(file.name)) {
            toast('只支持 .chm 电子书与 .txt 文本', 'warn');
            input.value = '';
            return;
        }
        if (!hasElectron()) toast('浏览器预览无法保存到软件，本次仅在页面内预览', 'warn');
        openBrowserFile(file);
        input.value = '';
    }

    /** 浏览器 / 拖文件：直接用 File 对象读，savedToApp 一律 false */
    function openBrowserFile(file) {
        if (!file) return;
        browserFiles[file.name] = file;
        var isTxt = kindOf(file.name) === 'txt';
        showLoading('正在读取 ' + file.name + (file.size > BIG_TXT ? '（' + fmtSize(file.size) + '）' : '') + '…');
        var done = function (buf) {
            var bytes = new Uint8Array(buf);
            if (isTxt) openTextBytes(bytes, file.name, '', file.size, false);
            else openBuffer(bytes.buffer, file.name, '', { savedToApp: false, size: file.size });
        };
        try {
            if (typeof file.arrayBuffer === 'function') {
                file.arrayBuffer().then(done).catch(function (err) {
                    st.loading = false;
                    renderMaterialsPage();
                    toast('读取文件失败：' + (err && err.message ? err.message : err), 'error');
                });
            } else {
                var reader = new FileReader();
                reader.onload = function (ev) { done(ev.target.result); };
                reader.onerror = function () {
                    st.loading = false;
                    renderMaterialsPage();
                    toast('读取文件失败', 'error');
                };
                reader.readAsArrayBuffer(file);
            }
        } catch (e) {
            st.loading = false;
            renderMaterialsPage();
            toast('读取文件失败：' + (e && e.message ? e.message : e), 'error');
        }
    }

    function openRecentItem(key) {
        var list = loadRecent();
        var item = null;
        for (var i = 0; i < list.length; i++) {
            if (recentKey(list[i]) === key) { item = list[i]; break; }
        }
        if (!item) return;

        if (item.path && hasElectron()) {
            openFromPath(item.path, item.name, { savedToApp: item.savedToApp });
            return;
        }
        var cached = browserFiles[item.name];
        if (cached) {
            openBrowserFile(cached);
            return;
        }
        if (item.path && !hasElectron()) {
            toast('浏览器预览无法读取本地路径，请重新导入这个文件', 'warn');
            return;
        }
        toast('这条记录只有文件名，点右上角「导入」重新选择文件', 'warn');
    }

    function closeMaterials() {
        revokeBlobs(st.blobs);
        st.blobs = [];
        st.kind = '';
        st.handle = null;
        st.txtReady = false;
        st.paras = [];
        st.txtChars = 0;
        st.name = '';
        st.filePath = '';
        st.size = 0;
        st.savedToApp = false;
        st.tree = [];
        st.flat = [];
        st.flatById = {};
        st.pathMap = {};
        st.titleByPath = {};
        st.textCache = {};
        st.current = '';
        st.activeNodeId = '';
        st.query = '';
        st.results = [];
        st.lastError = '';
        st.loading = false;
        st.triedRestore = true; // 用户主动关掉后不再自动恢复
        try { localStorage.removeItem(LS_LAST); } catch (e) { /* 忽略 */ }
        renderMaterialsPage();
    }

    /* ===================================================================
     * 十一、页面渲染
     * ================================================================= */

    function readerOpen() {
        return (st.kind === 'chm' && !!st.handle) || (st.kind === 'txt' && st.txtReady);
    }

    function renderMaterialsPage() {
        var container = document.getElementById('materialsContainer');
        if (!container) return;

        // 重建 DOM 会丢掉 iframe 内容，重建后按需恢复当前章节 / 段落
        var reopen = readerOpen() ? st.current : '';

        if (!readerOpen() && !st.loading && !st.lastError) maybeRestore();

        if (st.loading) {
            container.innerHTML = '<div class="mat-page"><div class="mat-center">' +
                '<div class="mat-loading"><span class="mat-spinner"></span>' +
                '<span>' + esc(st.loadingText || '正在解析…') + '</span></div>' +
                '<p class="mat-hint">大体积素材首次读取需要一点时间，请稍候</p>' +
                '</div></div>';
            return;
        }

        if (!readerOpen()) {
            container.innerHTML = renderIdle();
            bindIdle(container);
            return;
        }

        container.innerHTML = renderReader();
        bindReader(container);
        renderTree();
        updateContentHead();
        renderSearchPanel();
        if (st.kind === 'chm') {
            if (reopen) showChapter(reopen);
        } else {
            mountTxtDoc();
        }
    }

    function maybeRestore() {
        if (st.triedRestore) return;
        st.triedRestore = true;
        var el = global.electron;
        if (!el || typeof el.readBinaryFile !== 'function') return;
        var last = loadLast();
        if (last && last.filePath) openFromPath(last.filePath, last.name);
    }

    function typeLabel(item) {
        return (item.type || kindOf(item.name || item.path)) === 'txt' ? 'TXT' : 'CHM';
    }

    function renderIdle() {
        var recent = loadRecent();
        var errorHtml = '';
        if (st.lastError) {
            errorHtml = '<div class="mat-error">' + icon('alert', 16) +
                '<span>' + esc(st.lastError) + '</span></div>';
        }

        var rows = [];
        for (var i = 0; i < recent.length; i++) {
            var item = recent[i];
            var metaBits = [typeLabel(item)];
            if (item.size) metaBits.push(fmtSize(item.size));
            metaBits.push(item.savedToApp ? '已存入软件' : '未存入软件');
            rows.push(
                '<div class="mat-hist-row" role="button" tabindex="0" data-key="' + esc(recentKey(item)) + '" ' +
                'title="' + esc(item.path || item.name) + '">' +
                '<span class="mat-hist-icon">' + icon(typeLabel(item) === 'TXT' ? 'file' : 'book', 16) + '</span>' +
                '<span class="mat-hist-main">' +
                '<span class="mat-hist-name">' + esc(item.name) + '</span>' +
                '<span class="mat-hist-meta">' + esc(metaBits.join(' · ')) + '</span>' +
                '</span>' +
                '<button type="button" class="mat-hist-del" data-del="' + esc(recentKey(item)) + '" ' +
                'title="从历史记录移除" aria-label="从历史记录移除">' + icon('trash', 14) + '</button>' +
                '</div>'
            );
        }

        var listHtml = rows.length
            ? rows.join('')
            : '<div class="mat-hist-empty">还没有打开过素材。点右上角「导入」，选择 .chm 电子书或 .txt 文本。</div>';

        var browserHint = hasElectron() ? '' :
            '<div class="mat-import-hint">浏览器预览无法保存到软件，历史记录只保留本次会话里的文件。</div>';

        return '<div class="mat-page">' +
            '<div class="mat-bar">' +
            '<div class="mat-file-info">' +
            '<strong class="mat-file-name">素材</strong>' +
            '<span class="mat-file-meta">支持 .chm 电子书与 .txt 文本，导入后可在这里阅读</span>' +
            '</div>' +
            '<button type="button" class="mat-btn mat-btn-primary" id="matImportBtn">' +
            icon('download', 15) + '导入</button>' +
            '<input type="file" id="matFileInput" accept=".chm,.txt" class="mat-file-input">' +
            '</div>' +
            '<div class="mat-center is-hist">' +
            errorHtml +
            '<div class="mat-hist">' +
            '<div class="mat-hist-head"><span>打开的历史记录</span>' +
            '<em>共 ' + recent.length + ' 条，最多保留 ' + MAX_RECENT + ' 条</em></div>' +
            listHtml +
            '</div>' +
            browserHint +
            '</div></div>';
    }

    function bindIdle(container) {
        var importBtn = container.querySelector('#matImportBtn');
        if (importBtn) importBtn.onclick = openWithDialog;

        var input = container.querySelector('#matFileInput');
        if (input) input.onchange = function () { onFilePicked(input); };

        var hist = container.querySelector('.mat-hist');
        if (hist) {
            var activate = function (target) {
                if (!target || !target.closest) return;
                var del = target.closest('.mat-hist-del');
                if (del) {
                    var key = del.getAttribute('data-del');
                    removeRecent(key);
                    renderMaterialsPage();
                    toast('已从历史记录移除（软件内副本没有删除）');
                    return;
                }
                var row = target.closest('.mat-hist-row');
                if (row) openRecentItem(row.getAttribute('data-key'));
            };
            hist.onclick = function (ev) { activate(ev.target); };
            hist.onkeydown = function (ev) {
                if (ev.key === 'Enter' || ev.key === ' ') {
                    var row = ev.target && ev.target.closest ? ev.target.closest('.mat-hist-row') : null;
                    if (row) { ev.preventDefault(); openRecentItem(row.getAttribute('data-key')); }
                }
            };
        }
    }

    function readerMeta() {
        var parts = [];
        if (st.kind === 'txt') {
            parts.push(st.paras.length + ' 段');
            parts.push(st.txtChars + ' 字');
        } else if (st.handle) {
            var fileCount = 0;
            for (var i = 0; i < st.handle.files.length; i++) {
                if (!/^#/.test(st.handle.files[i].path)) fileCount++;
            }
            var htmlCount = (st.handle.stats && st.handle.stats.htmlCount) || 0;
            parts.push(fileCount + ' 个文件');
            parts.push(htmlCount + ' 个章节');
        }
        if (st.size) parts.push(fmtSize(st.size));
        if (st.savedToApp) parts.push('已存入软件');
        return parts.join(' · ');
    }

    function renderReader() {
        var showTree = st.kind === 'chm' || st.flat.length > 0;
        var treeHtml = showTree
            ? '<div class="mat-tree-wrap"><div class="mat-tree" id="matTree"></div></div>'
            : '';
        var placeholder = st.kind === 'txt' ? '在全文里搜索关键词' : '在这个素材里搜索关键词';

        return '<div class="mat-page mat-panel" id="matPanel">' +
            '<div class="mat-bar">' +
            '<div class="mat-file-info">' +
            '<strong class="mat-file-name" title="' + esc(st.name) + '">' + esc(st.name) + '</strong>' +
            '<span class="mat-file-meta">' + esc(readerMeta()) + '</span>' +
            '</div>' +
            '<div class="mat-search">' +
            '<span class="mat-search-icon">' + icon('search', 15) + '</span>' +
            '<input type="text" id="matSearchInput" class="mat-search-input" placeholder="' + placeholder + '" ' +
            'value="' + esc(st.query) + '">' +
            '<div class="mat-search-panel" id="matSearchPanel"></div>' +
            '</div>' +
            '<button type="button" class="mat-panel-close" id="matCloseBtn" title="关闭阅读面板" ' +
            'aria-label="关闭阅读面板">' + icon('close', 15) + '</button>' +
            '</div>' +
            '<div class="mat-body">' +
            treeHtml +
            '<div class="mat-content">' +
            '<div class="mat-content-head">' +
            '<span class="mat-content-title" id="matContentTitle"></span>' +
            '<span class="mat-content-path" id="matContentPath"></span>' +
            '</div>' +
            '<iframe id="matFrame" class="mat-frame" sandbox="allow-same-origin" referrerpolicy="no-referrer" ' +
            'title="素材正文"></iframe>' +
            '</div>' +
            '</div>' +
            '</div>';
    }

    function bindReader(container) {
        var closeBtn = container.querySelector('#matCloseBtn');
        if (closeBtn) closeBtn.onclick = closeMaterials;

        var tree = container.querySelector('#matTree');
        if (tree) {
            tree.onclick = function (ev) {
                var row = ev.target && ev.target.closest ? ev.target.closest('.mat-row') : null;
                if (!row) return;
                var id = row.getAttribute('data-node');
                var node = st.flatById[id];
                if (!node) return;
                if (node.hasKids) {
                    st.collapsed[id] = !st.collapsed[id];
                    renderTree();
                    return;
                }
                if (node.para != null) jumpToPara(node.para);
                else if (node.path) showChapter(node.path, id);
            };
        }

        var input = container.querySelector('#matSearchInput');
        var timer = null;
        if (input) {
            input.oninput = function () {
                if (timer) clearTimeout(timer);
                var value = input.value;
                timer = setTimeout(function () { runSearch(value); }, 200);
            };
            input.onkeydown = function (ev) {
                if (ev.key === 'Escape') {
                    input.value = '';
                    runSearch('');
                }
            };
        }

        var panel = container.querySelector('#matSearchPanel');
        if (panel) {
            panel.onclick = function (ev) {
                var btn = ev.target && ev.target.closest ? ev.target.closest('.mat-result') : null;
                if (!btn) return;
                var key = btn.getAttribute('data-key');
                if (key == null) return;
                if (st.kind === 'txt') jumpToPara(key);
                else showChapter(key);
                panel.classList.remove('is-open');
            };
        }
    }

    /* ===================================================================
     * 十二、对外暴露
     * ================================================================= */

    global.renderMaterialsPage = renderMaterialsPage;
    global.WpsMaterials = {
        openBuffer: openBuffer,
        openText: function (text, name) {
            var bytes = new TextEncoder().encode(String(text == null ? '' : text));
            openTextBytes(bytes, name || '未命名文本', '', bytes.length, false);
        },
        openFromPath: openFromPath,
        openWithDialog: openWithDialog,
        close: closeMaterials,
        showChapter: showChapter,
        search: runSearch,
        sanitizeChmHtml: sanitizeChmHtml,
        resolveChmPath: resolveChmPath,
        state: st
    };

})(typeof window !== 'undefined' ? window : this);
