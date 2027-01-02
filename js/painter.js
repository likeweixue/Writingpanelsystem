// ========== 画师（AI 文生图 / 角色外貌描写） ==========

var PAINTER_SETTINGS_KEY = 'painter_settings';
var painterSettings = null;
var painterMode = 'image';

var PAINTER_DEFAULT_SETTINGS = {
    baseUrl: 'https://api.openai.com/v1',
    apiKey: '',
    imageModel: 'dall-e-3',
    textModel: 'gpt-4o-mini',
    size: '1024x1024'
};

function loadPainterSettings() {
    try {
        var raw = localStorage.getItem(PAINTER_SETTINGS_KEY);
        painterSettings = raw ? JSON.parse(raw) : {};
    } catch (e) {
        painterSettings = {};
    }
    Object.keys(PAINTER_DEFAULT_SETTINGS).forEach(function(k) {
        if (!painterSettings[k]) painterSettings[k] = PAINTER_DEFAULT_SETTINGS[k];
    });
    return painterSettings;
}

function savePainterSettingsToStorage() {
    try {
        localStorage.setItem(PAINTER_SETTINGS_KEY, JSON.stringify(painterSettings));
    } catch (e) {}
}

function painterEsc(str) {
    return String(str == null ? '' : str)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// 独立面板是另开的一个文档，用不到主页面的 #wps-i-* 图标雪碧图，
// 所以这里直接返回内联线性 SVG 字符串（项目规范：界面只用 SVG 图标，不用 emoji）
function svgIcon(name) {
    var ICONS = {
        // 齿轮：两个圆 + 一圈短线
        settings: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="7.5"/>' +
            '<path d="M12 2.5v2"/><path d="M12 19.5v2"/><path d="M2.5 12h2"/><path d="M19.5 12h2"/>' +
            '<path d="M5.3 5.3l1.4 1.4"/><path d="M17.3 17.3l1.4 1.4"/><path d="M18.7 5.3l-1.4 1.4"/><path d="M6.7 17.3l-1.4 1.4"/>',
        // 在标签页中打开
        'layout-panel-left': '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
        // 独立面板（新窗口打开）
        'maximize-2': '<path d="M15 3h6v6"/><path d="M9 21H3v-6"/><path d="M21 3l-7 7"/><path d="M3 21l7-7"/>',
        // 关闭
        'x': '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'
    };
    var inner = ICONS[name];
    if (!inner) return '';
    return '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
        'stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        inner + '</svg>';
}

function renderCompactPainterPanel() {
    loadPainterSettings();
    var s = painterSettings;
    return `
        <div style="display:flex;flex-direction:column;height:100%;width:100%;">
            <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 14px;border-bottom:1px solid var(--border-color, rgba(0,0,0,0.08));flex-shrink:0;">
                <span style="font-weight:600;font-size:14px;">🎨 画师</span>
                <div style="display:flex;gap:4px;align-items:center;">
                    <button id="painterSettingsToggle" title="API 设置" style="background:none;border:none;cursor:pointer;font-size:13px;padding:2px 8px;border-radius:4px;">⚙</button>
                    <button id="compactPainterExpandBtn" title="独立面板（新窗口打开）" style="background:none;border:none;cursor:pointer;font-size:14px;padding:2px 8px;border-radius:4px;">⤢</button>
                    <button id="compactPainterCloseBtn" title="关闭面板" style="background:none;border:none;cursor:pointer;font-size:14px;padding:2px 8px;border-radius:4px;">✕</button>
                </div>
            </div>
            <div id="painterSettings" style="display:none;padding:10px 12px;border-bottom:1px solid var(--border-color, rgba(0,0,0,0.08));background:rgba(0,0,0,0.02);flex-shrink:0;">
                <div style="font-size:11px;color:#888;margin-bottom:6px;">兼容 OpenAI 接口：填好地址与 Key 即可调用文生图 / 文本模型</div>
                <input id="painterBaseUrl" placeholder="接口地址，如 https://api.openai.com/v1" value="${painterEsc(s.baseUrl)}" style="width:100%;margin-bottom:6px;padding:5px 8px;border:1px solid var(--border-color, #ddd);border-radius:4px;font-size:11px;background:transparent;color:var(--text-color, #333);">
                <input id="painterApiKey" type="password" placeholder="API Key" value="${painterEsc(s.apiKey)}" style="width:100%;margin-bottom:6px;padding:5px 8px;border:1px solid var(--border-color, #ddd);border-radius:4px;font-size:11px;background:transparent;color:var(--text-color, #333);">
                <div style="display:flex;gap:6px;margin-bottom:6px;">
                    <input id="painterImageModel" placeholder="图像模型" value="${painterEsc(s.imageModel)}" style="flex:1;padding:5px 8px;border:1px solid var(--border-color, #ddd);border-radius:4px;font-size:11px;background:transparent;color:var(--text-color, #333);">
                    <input id="painterTextModel" placeholder="文本模型" value="${painterEsc(s.textModel)}" style="flex:1;padding:5px 8px;border:1px solid var(--border-color, #ddd);border-radius:4px;font-size:11px;background:transparent;color:var(--text-color, #333);">
                </div>
                <div style="display:flex;gap:6px;align-items:center;">
                    <select id="painterSize" style="flex:1;padding:5px 8px;border:1px solid var(--border-color, #ddd);border-radius:4px;font-size:11px;background:transparent;color:var(--text-color, #333);">
                        <option value="1024x1024"${s.size === '1024x1024' ? ' selected' : ''}>1024×1024（方图）</option>
                        <option value="1024x1792"${s.size === '1024x1792' ? ' selected' : ''}>1024×1792（竖图）</option>
                        <option value="1792x1024"${s.size === '1792x1024' ? ' selected' : ''}>1792×1024（横图）</option>
                        <option value="512x512"${s.size === '512x512' ? ' selected' : ''}>512×512（小图）</option>
                    </select>
                    <button id="painterSaveSettingsBtn" title="保存设置" style="background:#9b784e;color:#fff;border:none;border-radius:4px;cursor:pointer;font-size:11px;padding:4px 12px;">保存设置</button>
                </div>
            </div>
            <div style="display:flex;gap:6px;padding:8px 12px 0 12px;flex-shrink:0;">
                <button id="painterModeImage" style="flex:1 1 auto;min-width:max-content;white-space:nowrap;padding:5px 10px;border:none;border-radius:4px;cursor:pointer;font-size:12px;background:#9b784e;color:#fff;">文生图</button>
                <button id="painterModeDesc" style="flex:1 1 auto;min-width:max-content;white-space:nowrap;padding:5px 10px;border:none;border-radius:4px;cursor:pointer;font-size:12px;background:rgba(0,0,0,0.06);color:var(--text-color, #333);">外貌描写</button>
            </div>
            <div style="padding:8px 12px;flex-shrink:0;">
                <textarea id="painterPrompt" placeholder="例如：古风少女，白衣长剑，眉眼清冷，背景是落雪的山门……" style="width:100%;height:64px;resize:vertical;padding:6px 8px;border:1px solid var(--border-color, #ddd);border-radius:4px;font-size:12px;line-height:1.6;background:transparent;color:var(--text-color, #333);font-family:inherit;outline:none;"></textarea>
                <button id="painterGenerateBtn" style="margin-top:6px;width:100%;min-width:max-content;display:block;white-space:nowrap;padding:7px 0;background:#9b784e;color:#fff;border:none;border-radius:4px;cursor:pointer;font-size:12px;font-weight:600;">生成</button>
            </div>
            <div id="painterResult" style="flex:1;overflow-y:auto;padding:4px 12px 12px 12px;font-size:12px;line-height:1.7;color:var(--text-color, #333);">
                <span style="color:#888;">填写 API 设置后输入描述，点击「生成」。</span>
            </div>
        </div>
    `;
}

function painterSetResult(html) {
    var box = document.getElementById('painterResult');
    if (box) box.innerHTML = html;
}

function painterSetMode(mode) {
    painterMode = mode === 'desc' ? 'desc' : 'image';
    var imgBtn = document.getElementById('painterModeImage');
    var descBtn = document.getElementById('painterModeDesc');
    if (imgBtn && descBtn) {
        imgBtn.style.background = painterMode === 'image' ? '#9b784e' : 'rgba(0,0,0,0.06)';
        imgBtn.style.color = painterMode === 'image' ? '#fff' : 'var(--text-color, #333)';
        descBtn.style.background = painterMode === 'desc' ? '#9b784e' : 'rgba(0,0,0,0.06)';
        descBtn.style.color = painterMode === 'desc' ? '#fff' : 'var(--text-color, #333)';
    }
    var prompt = document.getElementById('painterPrompt');
    if (prompt) {
        prompt.placeholder = painterMode === 'image'
            ? '例如：古风少女，白衣长剑，眉眼清冷，背景是落雪的山门……'
            : '例如：男主角，二十岁，剑修，性格孤傲，左眉有一道旧疤……';
    }
}

function painterGenerate() {
    loadPainterSettings();
    var promptEl = document.getElementById('painterPrompt');
    var prompt = promptEl ? promptEl.value.trim() : '';
    if (!prompt) { painterSetResult('<span style="color:#dc3545;">请先输入描述</span>'); return; }
    if (!painterSettings.apiKey) {
        painterSetResult('<span style="color:#dc3545;">请先点右上角 ⚙ 填写 API Key</span>');
        return;
    }
    var base = (painterSettings.baseUrl || '').replace(/\/+$/, '');
    var headers = { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + painterSettings.apiKey };

    if (painterMode === 'image') {
        painterSetResult('<span style="color:#888;">正在生成图片，请稍候…</span>');
        fetch(base + '/images/generations', {
            method: 'POST',
            headers: headers,
            body: JSON.stringify({
                model: painterSettings.imageModel,
                prompt: prompt,
                n: 1,
                size: painterSettings.size
            })
        }).then(function(res) {
            return res.json().then(function(data) { return { ok: res.ok, data: data }; });
        }).then(function(result) {
            if (!result.ok) {
                var msg = result.data && result.data.error && result.data.error.message;
                throw new Error(msg || '接口请求失败');
            }
            var item = (result.data.data || [])[0] || {};
            var url = item.url || (item.b64_json ? 'data:image/png;base64,' + item.b64_json : '');
            if (!url) throw new Error('接口没有返回图片');
            painterSetResult('<img src="' + url + '" alt="生成结果" style="max-width:100%;border-radius:6px;display:block;">');
        }).catch(function(err) {
            painterSetResult('<span style="color:#dc3545;">' + painterEsc(err.message) + '</span>');
        });
        return;
    }

    painterSetResult('<span style="color:#888;">正在生成外貌描写…</span>');
    fetch(base + '/chat/completions', {
        method: 'POST',
        headers: headers,
        body: JSON.stringify({
            model: painterSettings.textModel,
            temperature: 0.8,
            messages: [
                { role: 'system', content: '你是一位小说角色外貌描写助手。请根据用户给出的角色信息，写 120-200 字的中文外貌描写，可直接写进小说，不要列表、不要解释。' },
                { role: 'user', content: prompt }
            ]
        })
    }).then(function(res) {
        return res.json().then(function(data) { return { ok: res.ok, data: data }; });
    }).then(function(result) {
        if (!result.ok) {
            var msg = result.data && result.data.error && result.data.error.message;
            throw new Error(msg || '接口请求失败');
        }
        var text = result.data.choices && result.data.choices[0] && result.data.choices[0].message
            ? result.data.choices[0].message.content : '';
        if (!text) throw new Error('接口没有返回文本');
        painterSetResult('<div id="painterDescText" style="white-space:pre-wrap;">' + painterEsc(text) + '</div>' +
            '<button id="painterCopyBtn" style="margin-top:8px;padding:3px 10px;border:1px solid rgba(0,0,0,0.15);border-radius:4px;background:none;cursor:pointer;font-size:11px;">复制</button>');
        var copyBtn = document.getElementById('painterCopyBtn');
        if (copyBtn) {
            copyBtn.onclick = function() {
                if (navigator.clipboard) navigator.clipboard.writeText(text);
                copyBtn.textContent = '已复制';
            };
        }
    }).catch(function(err) {
        painterSetResult('<span style="color:#dc3545;">' + painterEsc(err.message) + '</span>');
    });
}

function bindCompactPainterEvents() {
    var toggle = document.getElementById('painterSettingsToggle');
    var settings = document.getElementById('painterSettings');
    if (toggle && settings) {
        toggle.onclick = function() {
            settings.style.display = settings.style.display === 'none' ? 'block' : 'none';
        };
    }
    var saveSettings = document.getElementById('painterSaveSettingsBtn');
    if (saveSettings) {
        saveSettings.onclick = function() {
            loadPainterSettings();
            painterSettings.baseUrl = (document.getElementById('painterBaseUrl').value || '').trim() || PAINTER_DEFAULT_SETTINGS.baseUrl;
            painterSettings.apiKey = (document.getElementById('painterApiKey').value || '').trim();
            painterSettings.imageModel = (document.getElementById('painterImageModel').value || '').trim() || PAINTER_DEFAULT_SETTINGS.imageModel;
            painterSettings.textModel = (document.getElementById('painterTextModel').value || '').trim() || PAINTER_DEFAULT_SETTINGS.textModel;
            painterSettings.size = document.getElementById('painterSize').value || PAINTER_DEFAULT_SETTINGS.size;
            savePainterSettingsToStorage();
            saveSettings.textContent = '已保存';
            setTimeout(function() { saveSettings.textContent = '保存设置'; }, 1200);
        };
    }
    var imgBtn = document.getElementById('painterModeImage');
    var descBtn = document.getElementById('painterModeDesc');
    if (imgBtn) imgBtn.onclick = function() { painterSetMode('image'); };
    if (descBtn) descBtn.onclick = function() { painterSetMode('desc'); };
    var genBtn = document.getElementById('painterGenerateBtn');
    if (genBtn) genBtn.onclick = painterGenerate;
    var expandBtn = document.getElementById('compactPainterExpandBtn');
    if (expandBtn) expandBtn.onclick = openPainterInNewWindow;
    var closeBtn = document.getElementById('compactPainterCloseBtn');
    if (closeBtn) closeBtn.onclick = function() {
        if (typeof closeFloatingPanel === 'function') closeFloatingPanel();
    };
    painterSetMode(painterMode);
}

// ===== 独立面板：自包含页面（Electron 用真窗口，浏览器用页面内浮窗 + iframe） =====
function buildPainterStandaloneHtml() {
    loadPainterSettings();
    var s = painterSettings;
    return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<title>画师 · 独立面板</title>
<style>
* { margin: 0; padding: 0; box-sizing: border-box; }
body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #fff; color: #333; height: 100vh; display: flex; flex-direction: column; }
header { display: flex; align-items: center; justify-content: space-between; padding: 10px 14px; border-bottom: 1px solid rgba(0,0,0,0.08); font-weight: 600; font-size: 14px; flex-shrink: 0; }
main { flex: 1; overflow-y: auto; padding: 12px 14px; }
label { display: block; font-size: 11px; color: #888; margin: 8px 0 3px; }
input, select, textarea { width: 100%; padding: 6px 8px; border: 1px solid rgba(0,0,0,0.15); border-radius: 4px; font-size: 12px; font-family: inherit; outline: none; }
textarea { height: 84px; resize: vertical; }
.row { display: flex; gap: 8px; }
.row > * { flex: 1; }
button { padding: 7px 0; border: none; border-radius: 4px; background: #9b784e; color: #fff; cursor: pointer; font-size: 12px; font-weight: 600; }
/* header 里的工具条按钮：只做图标，不继承按钮的底色 */
.wps-panel-btn { background: none; color: #555; padding: 4px; line-height: 0; border-radius: 4px; font-weight: 400; }
.wps-panel-btn:hover { background: rgba(0,0,0,0.06); }
.wps-panel-btn[aria-expanded="true"] { background: rgba(155,120,78,0.14); color: #9b784e; }
.tabs { display: flex; gap: 8px; margin-bottom: 8px; }
.tabs { display: flex; gap: 8px; margin-bottom: 8px; align-items: stretch; }
.tabs button { background: rgba(0,0,0,0.06); color: #333; font-weight: 400; flex: 1 1 auto; min-width: max-content; padding: 7px 10px; white-space: nowrap; }
.tabs button.active { background: #9b784e; color: #fff; font-weight: 600; }
#generate { width: 100%; min-width: max-content; white-space: nowrap; padding: 7px 10px; }
#result { margin-top: 12px; font-size: 12px; line-height: 1.7; min-height: 60px; }
#result img { max-width: 100%; border-radius: 6px; }
</style>
</head>
<body>
<header>
    <div style="display:flex;align-items:baseline;gap:8px;">
        <span>画师</span>
        <span style="font-size:11px;color:#888;font-weight:400;">独立面板</span>
    </div>
    <div style="display:flex;gap:4px;align-items:center;">
        <button type="button" id="painterSettingsToggle" class="wps-panel-btn" title="API 设置">${svgIcon('settings')}</button>
        <button type="button" id="floatingPanelToTabBtn" class="wps-panel-btn" title="在标签页中打开">${svgIcon('layout-panel-left')}</button>
        <button type="button" id="compactPainterExpandBtn" class="wps-panel-btn" title="独立面板（新窗口打开）" style="display:none;">${svgIcon('maximize-2')}</button>
        <button type="button" id="compactPainterCloseBtn" class="wps-panel-btn" title="关闭面板">${svgIcon('x')}</button>
    </div>
</header>
<main>
    <div class="tabs">
        <button id="modeImage" class="active">文生图</button>
        <button id="modeDesc">外貌描写</button>
    </div>
    <label>描述</label>
    <textarea id="prompt" placeholder="描述你想要的画面或角色外貌…"></textarea>
    <div style="margin-top:10px;"><button id="generate">生成</button></div>
    <div id="result"><span style="color:#888;">输入描述后点击生成。</span></div>
    <details id="apiSettingsDetails" style="margin-top:16px;border-top:1px solid rgba(0,0,0,0.08);padding-top:10px;">
        <summary style="font-size:11px;color:#888;cursor:pointer;">API 设置</summary>
        <label>接口地址</label><input id="baseUrl" value="${painterEsc(s.baseUrl)}">
        <label>API Key</label><input id="apiKey" type="password" value="${painterEsc(s.apiKey)}">
        <div class="row"><div><label>图像模型</label><input id="imageModel" value="${painterEsc(s.imageModel)}"></div>
        <div><label>文本模型</label><input id="textModel" value="${painterEsc(s.textModel)}"></div></div>
        <label>尺寸</label>
        <select id="size">
            <option value="1024x1024">1024×1024</option>
            <option value="1024x1792">1024×1792</option>
            <option value="1792x1024">1792×1024</option>
            <option value="512x512">512×512</option>
        </select>
        <div style="margin-top:10px;"><button id="saveSettings">保存设置</button></div>
    </details>
</main>
<script>
var MODE = 'image';
function $(id) { return document.getElementById(id); }
function esc(v) { return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function setResult(html) { $('result').innerHTML = html; }
function setMode(m) {
    MODE = m;
    $('modeImage').className = m === 'image' ? 'active' : '';
    $('modeDesc').className = m === 'desc' ? 'active' : '';
}
$('modeImage').onclick = function() { setMode('image'); };
$('modeDesc').onclick = function() { setMode('desc'); };
$('saveSettings').onclick = function() {
    var data = {
        baseUrl: $('baseUrl').value.trim(), apiKey: $('apiKey').value.trim(),
        imageModel: $('imageModel').value.trim(), textModel: $('textModel').value.trim(),
        size: $('size').value
    };
    try { localStorage.setItem('painter_settings', JSON.stringify(data)); } catch (e) {}
    this.textContent = '已保存';
    var self = this;
    setTimeout(function() { self.textContent = '保存设置'; }, 1200);
};
$('generate').onclick = function() {
    var prompt = $('prompt').value.trim();
    if (!prompt) { setResult('<span style="color:#dc3545;">请先输入描述</span>'); return; }
    var baseUrl = $('baseUrl').value.trim().replace(/\\/+$/, '');
    var apiKey = $('apiKey').value.trim();
    if (!apiKey) { setResult('<span style="color:#dc3545;">请先填写 API Key</span>'); return; }
    var headers = { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + apiKey };
    if (MODE === 'image') {
        setResult('<span style="color:#888;">正在生成图片…</span>');
        fetch(baseUrl + '/images/generations', {
            method: 'POST', headers: headers,
            body: JSON.stringify({ model: $('imageModel').value.trim(), prompt: prompt, n: 1, size: $('size').value })
        }).then(function(r) { return r.json().then(function(d) { return { ok: r.ok, data: d }; }); })
        .then(function(res) {
            if (!res.ok) throw new Error((res.data.error && res.data.error.message) || '接口请求失败');
            var item = (res.data.data || [])[0] || {};
            var url = item.url || (item.b64_json ? 'data:image/png;base64,' + item.b64_json : '');
            if (!url) throw new Error('接口没有返回图片');
            setResult('<img src="' + url + '">');
        }).catch(function(err) { setResult('<span style="color:#dc3545;">' + esc(err.message) + '</span>'); });
        return;
    }
    setResult('<span style="color:#888;">正在生成外貌描写…</span>');
    fetch(baseUrl + '/chat/completions', {
        method: 'POST', headers: headers,
        body: JSON.stringify({
            model: $('textModel').value.trim(), temperature: 0.8,
            messages: [
                { role: 'system', content: '你是一位小说角色外貌描写助手。请根据用户给出的角色信息，写 120-200 字的中文外貌描写，可直接写进小说，不要列表、不要解释。' },
                { role: 'user', content: prompt }
            ]
        })
    }).then(function(r) { return r.json().then(function(d) { return { ok: r.ok, data: d }; }); })
    .then(function(res) {
        if (!res.ok) throw new Error((res.data.error && res.data.error.message) || '接口请求失败');
        var text = res.data.choices && res.data.choices[0] && res.data.choices[0].message ? res.data.choices[0].message.content : '';
        if (!text) throw new Error('接口没有返回文本');
        setResult('<div style="white-space:pre-wrap;">' + esc(text) + '</div>');
    }).catch(function(err) { setResult('<span style="color:#dc3545;">' + esc(err.message) + '</span>'); });
};

// ===== header 工具条 =====
// 设置：展开 / 收起 API 设置（details.open），并用 aria-expanded 表示状态
var settingsBtn = $('painterSettingsToggle');
var settingsBox = $('apiSettingsDetails');
function paintSettingsBtn() {
    if (settingsBtn && settingsBox) {
        settingsBtn.setAttribute('aria-expanded', settingsBox.open ? 'true' : 'false');
    }
}
if (settingsBtn && settingsBox) {
    paintSettingsBtn();
    settingsBtn.onclick = function() {
        settingsBox.open = !settingsBox.open;
        paintSettingsBtn();
    };
    settingsBox.addEventListener('toggle', paintSettingsBtn);
}
// 在标签页中打开：交给主窗口转成整页标签，然后关掉自己；没有 opener 时什么都不做
var toTabBtn = $('floatingPanelToTabBtn');
if (toTabBtn) {
    toTabBtn.onclick = function() {
        if (!window.opener) return;
        try {
            window.opener.postMessage({ type: 'wps-panel-to-tab', name: 'painter', url: location.href }, '*');
        } catch (e) {
            return;
        }
        window.close();
    };
}
// 独立面板：真窗口里本来就已经是独立面板，按钮隐藏（见 header 的 display:none）
// 关闭面板：优先走 Electron 的自绘标题栏控制，退回去 window.close()
var closeBtn = $('compactPainterCloseBtn');
if (closeBtn) {
    closeBtn.onclick = function() {
        if (window.electron && window.electron.windowControls && window.electron.windowControls.close) {
            window.electron.windowControls.close();
        } else {
            window.close();
        }
    };
}
</script>
</body>
</html>`;
}

function openPainterInNewWindow() {
    var html = buildPainterStandaloneHtml();
    // 默认走统一的「真系统窗口」入口：可以拖到软件外面、拖到另一块屏幕，
    // 并且自动注入自绘标题栏（在标签页中打开 / 折叠为侧栏 / 最小化 / 最大化 / 关闭）
    if (typeof openPanelWindow === 'function') {
        try {
            openPanelWindow({ name: 'painter', html: html, width: 760, height: 640 }).then(function(ok) {
                if (!ok) openPainterFloatWindow(html);
            }).catch(function() {
                openPainterFloatWindow(html);
            });
            return;
        } catch (e) {
            // openPanelWindow 不可用时退回应用内浮窗
            openPainterFloatWindow(html);
            return;
        }
    }
    openPainterFloatWindow(html);
}

function openPainterFloatWindow(html) {
    var old = document.getElementById('painterFloatWin');
    if (old) old.remove();
    var win = document.createElement('div');
    win.id = 'painterFloatWin';
    win.className = 'dual-float-window';
    win.style.cssText = 'width:min(760px,92vw);height:72vh;top:10vh;';
    win.innerHTML = '<div class="dual-float-header"><span class="dual-float-title">画师 · 独立面板</span>' +
        '<button type="button" class="dual-float-close" title="关闭">✕</button></div>' +
        '<div class="dual-float-content"><iframe style="width:100%;height:100%;border:none;background:#fff;"></iframe></div>';
    document.body.appendChild(win);
    win.querySelector('.dual-float-close').onclick = function() { win.remove(); };
    win.querySelector('iframe').srcdoc = html;
    if (typeof makeDualFloatDraggable === 'function') makeDualFloatDraggable(win);
}

function openPainterSidebar() {
    if (typeof openToolSidebar === 'function') openToolSidebar('painter');
}

window.openPainterSidebar = openPainterSidebar;
window.openPainterInNewWindow = openPainterInNewWindow;
window.renderCompactPainterPanel = renderCompactPainterPanel;
window.bindCompactPainterEvents = bindCompactPainterEvents;