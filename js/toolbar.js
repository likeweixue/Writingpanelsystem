// ========== 工具栏功能 ==========

function handleToolbarAction(action) {
    console.log('点击:', action);
    switch(action) {
        case 'navigator': if (typeof openNavigatorPanel === 'function') openNavigatorPanel(); break;
        case 'import': importFile(); break;
        case 'importImage': importImage(); break;
        case 'fullscreen': toggleFullscreen(); break;
        case 'theme': openThemePanel(); break;
        case 'font': openFontPanel(); break;
        case 'format': autoFormat(); break;
        case 'find': openFindReplacePanel(); break;
        case 'proofread': proofread(); break;
        case 'dual': toggleDualMode(); break;
        case 'seclusion': openSeclusionPanel(); break;
        case 'memo': toggleMemoMode(); break;
        case 'save': if (typeof saveCurrentChapter === 'function') { saveCurrentChapter(); alert('已保存'); } break;
        case 'export': openExportPanel(); break;
        case 'sidebar': if (typeof toggleRightSidebar === 'function') toggleRightSidebar(); break;
        case 'clean': quickClean(); break;
        default: console.log('未知:', action);
    }
}

function closePanel(panelId) {
    var panel = document.getElementById(panelId);
    if (panel) panel.remove();
}

// 导入 TXT 文件 - 修复版
function importFile() {
    var input = document.createElement('input');
    input.type = 'file';
    input.accept = '.txt,.md';
    input.onchange = function(e) {
        var file = e.target.files[0];
        if (!file) return;
        
        // 先用 readAsText 读取，如果乱码再尝试其他编码
        var reader = new FileReader();
        reader.onload = function(ev) {
            var content = ev.target.result;
            
            // 检查是否乱码（包含常见乱码字符）
            var isGarbled = /[\ufffd\u00a0\u3000]/.test(content) || 
                           content.indexOf('锟') !== -1 ||
                           content.indexOf('斤') !== -1;
            
            // 如果看起来是乱码，尝试用 GBK 解码
            if (isGarbled) {
                try {
                    // 重新以 ArrayBuffer 读取
                    var bufferReader = new FileReader();
                    bufferReader.onload = function(e) {
                        try {
                            var decoder = new TextDecoder('gbk');
                            var decoded = decoder.decode(e.target.result);
                            // 递归调用，但用解码后的内容
                            processImportedContent(decoded);
                        } catch(err) {
                            console.warn('GBK 解码失败，使用原始内容:', err);
                            processImportedContent(content);
                        }
                    };
                    bufferReader.readAsArrayBuffer(file);
                    return;
                } catch(err) {
                    console.warn('编码检测失败:', err);
                }
            }
            
            processImportedContent(content);
        };
        reader.onerror = function() {
            alert('读取文件失败');
        };
        reader.readAsText(file, 'UTF-8');
    };
    input.click();
}

// 处理导入的内容
function processImportedContent(content) {
    if (!content || typeof content !== 'string') {
        alert('文件内容无效');
        return;
    }
    
    // 检测章节
    var chapters = detectChapters(content);
    
    if (chapters.length > 1) {
        if (confirm('检测到 ' + chapters.length + ' 个章节，是否分章导入？\n\n点击"确定"分章导入，点击"取消"全部导入到当前章节')) {
            importMultipleChapters(chapters);
            return;
        }
    }
    
    // 导入到当前章节
    importToCurrentChapter(content);
}

// 检测章节
function detectChapters(content) {
    var chapters = [];
    var lines = content.split('\n');
    var currentChapter = null;
    var currentContent = [];
    
    // 章节匹配模式
    var chapterPatterns = [
        /^第[零一二三四五六七八九十百千万0-9]+章[：\s]/,
        /^第[零一二三四五六七八九十百千万0-9]+节[：\s]/,
        /^第[零一二三四五六七八九十百千万0-9]+卷[：\s]/,
        /^第[零一二三四五六七八九十百千万0-9]+部[：\s]/,
        /^第[零一二三四五六七八九十百千万0-9]+回[：\s]/,
        /^[0-9]+[.、）\s]+/,  // 数字开头如 "1. " 或 "1、"
        /^[\(（][0-9]+[\)）][：\s]*/,  // (1) 或（1）
        /^【[^】]+】/,  // 【第一章】
        /^\[[^\]]+\]/,  // [第一章]
        /^第[0-9]+章/,
        /^[A-Z][.、）\s]+/,  // A. B. C.
        /^第[一二三四五六七八九十]章/,
        /^Chapter\s+[0-9]+/i,
        /^Part\s+[0-9]+/i
    ];
    
    for (var i = 0; i < lines.length; i++) {
        var line = lines[i].trim();
        var isChapter = false;
        var chapterTitle = null;
        
        for (var p = 0; p < chapterPatterns.length; p++) {
            var match = line.match(chapterPatterns[p]);
            if (match) {
                isChapter = true;
                chapterTitle = line;
                break;
            }
        }
        
        // 也检测空行后的标题（如 "第一章" 单独一行）
        if (!isChapter && line.length < 20 && line.length > 1) {
            for (var p = 0; p < chapterPatterns.length; p++) {
                if (chapterPatterns[p].test(line)) {
                    isChapter = true;
                    chapterTitle = line;
                    break;
                }
            }
        }
        
        if (isChapter && chapterTitle) {
            if (currentChapter !== null) {
                chapters.push({
                    title: currentChapter,
                    content: currentContent.join('\n').trim()
                });
            }
            currentChapter = chapterTitle;
            currentContent = [];
        } else {
            if (currentChapter !== null) {
                currentContent.push(line);
            } else {
                // 如果还没有检测到章节，全部归入第一章
                if (currentContent.length === 0 && line.trim()) {
                    currentChapter = '第一章';
                }
                currentContent.push(line);
            }
        }
    }
    
    // 添加最后一章
    if (currentChapter !== null && currentContent.length > 0) {
        chapters.push({
            title: currentChapter,
            content: currentContent.join('\n').trim()
        });
    }
    
    // 如果没有检测到任何章节，返回空数组
    if (chapters.length === 0 && content.trim()) {
        chapters.push({
            title: '第一章',
            content: content.trim()
        });
    }
    
    return chapters;
}

// 导入到当前章节
function importToCurrentChapter(content) {
    var bookId = window.currentBookId;
    var volumeId = window.currentVolumeId;
    var chapterId = window.currentChapterId;
    
    if (!bookId || !volumeId || !chapterId) {
        alert('请先打开一本书籍，并选择一个章节');
        return;
    }
    
    var book = window.books.find(function(b) { return b.id === bookId; });
    if (!book) { alert('找不到当前书籍'); return; }
    
    var vol = book.volumes.find(function(v) { return v.id === volumeId; });
    if (!vol) { alert('找不到当前分卷'); return; }
    
    var ch = vol.chapters.find(function(c) { return c.id === chapterId; });
    if (!ch) { alert('找不到当前章节'); return; }
    
    // 设置内容
    var htmlContent = content.replace(/\n/g, '<br>');
    ch.content = '<p>' + htmlContent + '</p>';
    ch.updatedTime = new Date().toISOString();
    
    // 更新标题（取第一行）
    var lines = content.split('\n');
    if (lines.length > 0 && lines[0].trim() && lines[0].trim().length < 50) {
        ch.title = lines[0].trim();
    }
    
    window.saveAllData();
    window.renderVolumeList();
    window.renderCurrentChapter();
    window.updateWordCount();
    
    alert('导入成功！共 ' + content.length + ' 个字符');
}

// 导入多个章节
function importMultipleChapters(chapters) {
    var bookId = window.currentBookId;
    if (!bookId) {
        alert('请先打开一本书籍');
        return;
    }
    
    var book = window.books.find(function(b) { return b.id === bookId; });
    if (!book) { alert('找不到当前书籍'); return; }
    
    // 获取当前分卷
    var volumeId = window.currentVolumeId;
    var vol = book.volumes.find(function(v) { return v.id === volumeId; });
    if (!vol) { alert('找不到当前分卷'); return; }
    
    // 询问用户是否要创建新分卷
    var createNewVolume = confirm('是否创建新分卷来存放这些章节？\n\n点击"确定"创建新分卷，点击"取消"导入到当前分卷');
    
    var targetVol = vol;
    if (createNewVolume) {
        var volName = prompt('请输入新分卷名称：', '导入章节');
        if (!volName) return;
        var newVol = new window.Volume(Date.now(), volName, []);
        book.volumes.push(newVol);
        targetVol = newVol;
        window.saveAllData();
    }
    
    var importedCount = 0;
    for (var i = 0; i < chapters.length; i++) {
        var chData = chapters[i];
        var newChapter = new window.Chapter(Date.now(), chData.title || ('第' + (i + 1) + '章'), '');
        var htmlContent = chData.content.replace(/\n/g, '<br>');
        newChapter.content = '<p>' + htmlContent + '</p>';
        targetVol.chapters.push(newChapter);
        importedCount++;
    }
    
    // 更新当前选中的分卷和章节
    window.currentVolumeId = targetVol.id;
    if (targetVol.chapters.length > 0) {
        window.currentChapterId = targetVol.chapters[0].id;
    }
    
    window.saveAllData();
    window.renderVolumeList();
    window.renderCurrentChapter();
    window.updateWordCount();
    
    alert('导入成功！共 ' + importedCount + ' 个章节');
}

// 导入图片到编辑器（保存到本地 assets/images 文件夹）
function importImage() {
    var editor = document.getElementById('editor');
    if (!editor) {
        alert('请先打开一本书籍');
        return;
    }
    
    var input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.multiple = true;
    
    input.onchange = function(e) {
        var files = e.target.files;
        if (!files || files.length === 0) return;
        
        // 修复：安全获取光标位置
        var range = null;
        var insertAtCursor = false;
        
        try {
            var selection = window.getSelection();
            // 检查 selection 是否有效且有 rangeCount 方法
            if (selection && typeof selection.getRangeCount === 'function') {
                if (selection.getRangeCount() > 0) {
                    range = selection.getRangeAt(0);
                    // 确保 range 在编辑器内
                    if (range && editor.contains(range.commonAncestorContainer)) {
                        insertAtCursor = true;
                    } else {
                        range = null;
                    }
                }
            }
        } catch(err) {
            console.warn('获取光标位置失败:', err);
            range = null;
            insertAtCursor = false;
        }
        
        // 如果无法获取光标位置，在末尾插入
        if (!range) {
            range = document.createRange();
            range.selectNodeContents(editor);
            range.collapse(false); // 折叠到末尾
            insertAtCursor = false;
        }
        
        // 处理每张图片
        for (var i = 0; i < files.length; i++) {
            var file = files[i];
            
            if (file.size > 10 * 1024 * 1024) {
                alert('图片 "' + file.name + '" 超过10MB，请压缩后重试');
                continue;
            }
            
            if (!file.type.startsWith('image/')) {
                alert('文件 "' + file.name + '" 不是图片格式');
                continue;
            }
            
            // 压缩并保存图片
            compressAndSaveImage(file, editor, range, insertAtCursor);
        }
    };
    
    input.click();
}

function compressAndSaveImage(file, editor, originalRange, insertAtCursor) {
    var reader = new FileReader();
    reader.onload = function(ev) {
        var img = new Image();
        img.onload = function() {
            var maxWidth = 800;
            var maxHeight = 800;
            var width = img.width;
            var height = img.height;
            var ratio = 1;
            
            if (width > maxWidth) ratio = maxWidth / width;
            if (height * ratio > maxHeight) ratio = maxHeight / height;
            
            var newWidth = width * ratio;
            var newHeight = height * ratio;
            
            var canvas = document.createElement('canvas');
            canvas.width = newWidth;
            canvas.height = newHeight;
            var ctx = canvas.getContext('2d');
            
            // 清除背景为透明
            ctx.clearRect(0, 0, newWidth, newHeight);
            ctx.drawImage(img, 0, 0, newWidth, newHeight);
            
            // 检测图片是否有透明通道
            var hasAlpha = false;
            var imageData = ctx.getImageData(0, 0, newWidth, newHeight);
            var data = imageData.data;
            for (var i = 3; i < data.length; i += 4) {
                if (data[i] < 255) {
                    hasAlpha = true;
                    break;
                }
            }
            
            // 如果有透明通道，使用 PNG，否则使用 JPEG
            var mimeType = hasAlpha ? 'image/png' : 'image/jpeg';
            var quality = hasAlpha ? 1.0 : 0.8;
            var compressedDataUrl = canvas.toDataURL(mimeType, quality);
            
            var originalName = file.name.replace(/\.[^/.]+$/, '');
            var timestamp = Date.now();
            var random = Math.random().toString(36).substring(2, 6);
            var extension = hasAlpha ? 'png' : 'jpg';
            var fileName = originalName + '_' + timestamp + '_' + random + '.' + extension;
            
            console.log('开始保存图片:', fileName, '格式:', extension);
            
            if (window.electron && window.electron.saveImage) {
                window.electron.saveImage(compressedDataUrl, fileName).then(function(result) {
                    console.log('保存图片结果:', result);
                    if (result.success) {
                        insertImageIntoEditor(result.filePath || result.fullPath, file.name, editor, originalRange, insertAtCursor);
                    } else {
                        alert('保存图片失败：' + result.error);
                    }
                }).catch(function(err) {
                    console.error('保存图片异常:', err);
                    alert('保存图片失败：' + err.message);
                });
            } else {
                insertImageIntoEditor(compressedDataUrl, file.name, editor, originalRange, insertAtCursor);
                alert('当前为网页模式，图片已插入');
            }
        };
        img.src = ev.target.result;
    };
    reader.onerror = function() {
        alert('读取图片失败');
    };
    reader.readAsDataURL(file);
}

function insertImageIntoEditor(imagePath, originalName, editor, originalRange, insertAtCursor) {
    if (!editor) {
        editor = document.getElementById('editor');
    }
    if (!editor) {
        wpsToast('未找到编辑器，请先打开一个章节', 'error');
        return;
    }

    // 统一成可编辑状态：图片本身 contenteditable=false，外层包一层方便做浮动定位
    var wrap = document.createElement('span');
    wrap.className = 'wps-img-wrap';
    wrap.style.cssText = 'position:relative; display:inline-block; margin:12px 0;';
    wrap.setAttribute('contenteditable', 'false');

    var imgElement = document.createElement('img');
    var srcValue = imagePath || '';
    if (srcValue.startsWith('data:image') || srcValue.startsWith('file://') || srcValue.startsWith('http')) {
        imgElement.src = srcValue;
    } else if (window.electron && window.electron.platform) {
        imgElement.src = 'file://' + srcValue;
    } else {
        imgElement.src = srcValue;
    }
    imgElement.className = 'wps-editor-img';
    imgElement.setAttribute('data-float', 'above');
    imgElement.style.cssText = 'max-width:100%; height:auto; border-radius:8px; margin:0; box-shadow:0 2px 8px rgba(0,0,0,0.12); cursor:pointer;';
    imgElement.setAttribute('alt', originalName || '图片');
    wrap.appendChild(imgElement);

    // 插入位置：优先光标处，否则追加到末尾
    var inserted = false;
    try {
        if (insertAtCursor && originalRange && originalRange.commonAncestorContainer && editor.contains(originalRange.commonAncestorContainer)) {
            var insertRange = originalRange.cloneRange();
            insertRange.deleteContents();
            insertRange.insertNode(wrap);
            inserted = true;
        }
    } catch (err) {
        inserted = false;
    }
    if (!inserted) {
        editor.appendChild(wrap);
    }

    // 关键：图片后面补一个空段落并把光标放进去，否则插完图片会「输入不了」
    var after = document.createElement('p');
    after.innerHTML = '<br>';
    if (wrap.parentNode) {
        wrap.parentNode.insertBefore(after, wrap.nextSibling);
    } else {
        editor.appendChild(after);
    }

    try {
        var selection = window.getSelection();
        var caret = document.createRange();
        caret.setStart(after, 0);
        caret.collapse(true);
        selection.removeAllRanges();
        selection.addRange(caret);
        editor.focus();
    } catch (e) {}

    if (typeof window.saveCurrentChapter === 'function') {
        window.saveCurrentChapter();
    }
    if (typeof window.updateWordCount === 'function') {
        window.updateWordCount();
    }

    wpsToast('图片已插入：点一下图片可拖角缩放，右上角「⋮」可设浮于文字上方/下方');
}

function insertImageAsBase64(base64Data, originalName, editor, originalRange, insertAtCursor) {
    var caption = prompt('为图片添加说明（可选）：', originalName);
    
    var imgElement = document.createElement('img');
    imgElement.src = base64Data;
    imgElement.style.maxWidth = '100%';
    imgElement.style.height = 'auto';
    imgElement.style.borderRadius = '8px';
    imgElement.style.margin = '8px 0';
    
    var container = document.createElement('div');
    container.style.margin = '12px 0';
    container.style.textAlign = 'center';
    container.appendChild(imgElement);
    
    if (caption && caption.trim()) {
        var captionSpan = document.createElement('div');
        captionSpan.textContent = caption.trim();
        captionSpan.style.fontSize = '12px';
        captionSpan.style.color = '#888';
        container.appendChild(captionSpan);
    }
    
    if (insertAtCursor && originalRange) {
        originalRange.insertNode(container);
        var br = document.createElement('br');
        originalRange.setStartAfter(container);
        originalRange.insertNode(br);
        originalRange.setStartAfter(br);
    } else {
        editor.appendChild(container);
        editor.appendChild(document.createElement('br'));
    }
    
    if (typeof saveCurrentChapter === 'function') saveCurrentChapter();
}

function toggleFullscreen() {
    if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen();
    } else {
        document.exitFullscreen();
    }
}

function autoFormat() {
    var editor = document.getElementById('editor');
    if (!editor) {
        alert('请先打开一个章节');
        return;
    }
    
    // 获取排版设置
    var formatSettings = loadFormatSettingsFromLocal();
    
    // 保存当前内容用于历史记录
    var oldContent = editor.innerHTML;
    var oldTitle = document.getElementById('chapterTitle') ? document.getElementById('chapterTitle').value : '';
    
    // 获取纯文本内容
    var tempDiv = document.createElement('div');
    tempDiv.innerHTML = oldContent;
    var text = tempDiv.innerText;
    
    // 1. 根据句号、问号、感叹号等分割句子
    var parts = [];
    var currentPart = '';
    for (var i = 0; i < text.length; i++) {
        var char = text[i];
        currentPart += char;
        if ('。？！；：.!?;:'.indexOf(char) !== -1) {
            if (i + 1 < text.length && text[i + 1] === '”') {
                currentPart += '”';
                i++;
            }
            parts.push(currentPart.trim());
            currentPart = '';
        }
    }
    if (currentPart.trim()) {
        parts.push(currentPart.trim());
    }
    
    // 如果没有分割出多个部分（可能没有句号），则保持原样
    if (parts.length <= 1 && formatSettings.autoLineBreak) {
        parts = [text];
    }
    
    // 2. 处理每个句子
    var formattedLines = [];
    for (var p = 0; p < parts.length; p++) {
        var line = parts[p];
        line = line.trim();
        if (line === '') continue;
        
        var firstChar = line.charAt(0);
        var isPunctuation = ['，', '。', '！', '？', '；', '：', '”', '’', '》', '】', '、', ',', '.', '!', '?', ';', ':'].indexOf(firstChar) !== -1;
        
        // 首行缩进
        if (!isPunctuation && line.length > 0 && formatSettings.indentSize > 0) {
            var indent = '';
            for (var s = 0; s < formatSettings.indentSize; s++) {
                indent += '　';
            }
            line = indent + line;
        }
        
        formattedLines.push(line);
    }
    
    // 3. 重新组合 - 修复空行问题
    var formattedText = '';
    var spaceLinesCount = 1; // 默认1个空行
    
    if (formatSettings.autoLineBreak) {
        // 使用设置的空行数量
        spaceLinesCount = formatSettings.spaceLines && formatSettings.spaceLines > 0 ? formatSettings.spaceLines : 1;
        
        for (var i = 0; i < formattedLines.length; i++) {
            formattedText += formattedLines[i];
            if (i < formattedLines.length - 1) {
                // 添加指定数量的空行
                for (var s = 0; s < spaceLinesCount; s++) {
                    formattedText += '\n';
                }
            }
        }
    } else {
        formattedText = formattedLines.join('\n');
    }
    
    // 4. 转换为 HTML - 关键修复：保留多个空行
    var formattedHtml = '';
    var lines = formattedText.split('\n');
    
    for (var i = 0; i < lines.length; i++) {
        var line = lines[i];
        if (line === '') {
            // 空行转换为 <br>
            formattedHtml += '<br>';
        } else {
            // 非空行作为段落
            formattedHtml += '<p>' + line + '</p>';
        }
    }
    
    // 修复连续多个 <br> 的情况，确保空行效果
    formattedHtml = formattedHtml.replace(/(<br>\s*)+/g, function(match) {
        var count = match.match(/<br>/g).length;
        var result = '';
        for (var i = 0; i < count; i++) {
            result += '<br>';
        }
        return result;
    });
    
    // 清理多余的空段落
    formattedHtml = formattedHtml.replace(/<p><\/p>/g, '');
    
    editor.innerHTML = formattedHtml;
    
    // 添加历史记录
    if (typeof addHistoryRecord !== 'undefined') {
        addHistoryRecord('format', '排版操作', {
            content: oldContent,
            title: oldTitle,
            preview: formattedText.substring(0, 100)
        });
    }
    
    // 保存章节
    if (typeof saveCurrentChapter === 'function') {
        saveCurrentChapter();
    }
    
    // 更新字数统计
    if (typeof updateWordCount === 'function') {
        updateWordCount();
    }
    
    var indentMsg = formatSettings.indentSize > 0 ? '，首行缩进' + formatSettings.indentSize + '字符' : '，无缩进';
    var breakMsg = formatSettings.autoLineBreak ? '，句号自动换行' : '';
    var spaceMsg = (formatSettings.autoLineBreak && formatSettings.spaceLines > 1) ? '，段落间距' + formatSettings.spaceLines + '行' : '';
    alert('排版完成' + indentMsg + breakMsg + spaceMsg);
}

function quickClean() {
    var editor = document.getElementById('editor');
    if (!editor) {
        alert('请先打开一个章节');
        return;
    }
    
    var content = editor.innerHTML;
    var tempDiv = document.createElement('div');
    tempDiv.innerHTML = content;
    var text = tempDiv.innerText;
    
    text = text.replace(/\n{3,}/g, '\n\n');
    
    var lines = text.split('\n');
    for (var i = 0; i < lines.length; i++) {
        lines[i] = lines[i].trim();
    }
    text = lines.join('\n');
    
    var formattedHtml = text.replace(/\n/g, '<br>');
    formattedHtml = '<p>' + formattedHtml.replace(/<br><br>/g, '</p><p>') + '</p>';
    formattedHtml = formattedHtml.replace(/<p><\/p>/g, '');
    
    editor.innerHTML = formattedHtml;
    
    if (typeof saveCurrentChapter === 'function') saveCurrentChapter();
    alert('清理完成：已删除多余空格和空行');
}

// ========== 常见错别字词库 ==========
// 只收录「一眼就能确定是错」的固定词/成语，避免把正确用法改坏；
// 输入口误类（次饭 → 吃饭）也一起收，网文里最常见。
var proofreadDictionary = {
    // 口误 / 同音误打
    '次饭': '吃饭', '在见': '再见', '因该': '应该', '以经': '已经',
    '道底': '到底', '即然': '既然', '好象': '好像', '担误': '耽误',
    '对像': '对象', '象样的': '像样的', '照样子': '照样子',
    // 常见成语写错
    '按步就班': '按部就班', '迫不急待': '迫不及待', '一股作气': '一鼓作气',
    '不径而走': '不胫而走', '再接再励': '再接再厉', '一如继往': '一如既往',
    '言简意骇': '言简意赅', '甘败下风': '甘拜下风', '自抱自弃': '自暴自弃',
    '谈笑风声': '谈笑风生', '走头无路': '走投无路', '默守成规': '墨守成规',
    '不知所错': '不知所措', '相形见拙': '相形见绌', '穿流不息': '川流不息',
    '发人深醒': '发人深省', '兴高彩烈': '兴高采烈', '张灯结采': '张灯结彩',
    '层峦叠障': '层峦叠嶂', '再所不惜': '在所不惜', '应接不遐': '应接不暇',
    '鬼计多端': '诡计多端', '趋之若骛': '趋之若鹜', '一愁莫展': '一筹莫展',
    '半途而费': '半途而废', '遍体粼伤': '遍体鳞伤', '不记其数': '不计其数',
    '惨绝人环': '惨绝人寰', '草管人命': '草菅人命', '承前起后': '承前启后',
    '出类拔粹': '出类拔萃', '大声急呼': '大声疾呼', '独档一面': '独当一面',
    '断章取意': '断章取义', '飞扬拔扈': '飞扬跋扈', '分道扬镖': '分道扬镳',
    '风糜一时': '风靡一时', '负偶顽抗': '负隅顽抗', '各行其事': '各行其是',
    '鬼斧神功': '鬼斧神工', '和霭可亲': '和蔼可亲', '轰堂大笑': '哄堂大笑',
    '黄梁美梦': '黄粱美梦', '混身是胆': '浑身是胆', '及及可危': '岌岌可危',
    '坚如盘石': '坚如磐石', '娇揉造作': '矫揉造作', '揭杆而起': '揭竿而起',
    '竭泽而鱼': '竭泽而渔', '金榜提名': '金榜题名', '鞠躬尽粹': '鞠躬尽瘁',
    '举一返三': '举一反三', '开源截流': '开源节流', '滥芋充数': '滥竽充数',
    '老态龙肿': '老态龙钟', '礼上往来': '礼尚往来', '厉精图治': '励精图治',
    '良秀不齐': '良莠不齐', '廖廖无几': '寥寥无几', '淋漓尽至': '淋漓尽致',
    '伶牙利齿': '伶牙俐齿', '另辟溪径': '另辟蹊径', '满腹经伦': '满腹经纶',
    '毛骨耸然': '毛骨悚然', '美仑美奂': '美轮美奂', '迷天大谎': '弥天大谎',
    '名列前矛': '名列前茅', '明火执杖': '明火执仗', '磨拳擦掌': '摩拳擦掌',
    '莫明其妙': '莫名其妙', '披星带月': '披星戴月', '迫在眉捷': '迫在眉睫',
    '千锤百练': '千锤百炼', '前扑后继': '前仆后继', '黔驴计穷': '黔驴技穷',
    '轻歌慢舞': '轻歌曼舞', '人才倍出': '人才辈出', '如火如茶': '如火如荼',
    '弱不经风': '弱不禁风', '三翻五次': '三番五次', '舍生取意': '舍生取义',
    '世外桃园': '世外桃源', '势均力抵': '势均力敌', '手屈一指': '首屈一指',
    '首当其充': '首当其冲', '水乳交溶': '水乳交融', '死心踏地': '死心塌地',
    '随声附合': '随声附和', '天翻地复': '天翻地覆', '甜言密语': '甜言蜜语',
    '同仇敌慨': '同仇敌忾', '偷机取巧': '投机取巧', '图穷匕现': '图穷匕见',
    '完壁归赵': '完璧归赵', '万古常青': '万古长青', '妄费心机': '枉费心机',
    '望而怯步': '望而却步', '萎糜不振': '萎靡不振', '无所是从': '无所适从',
    '无原无故': '无缘无故', '五彩宾纷': '五彩缤纷', '喜笑眼开': '喜笑颜开',
    '消声匿迹': '销声匿迹', '心无旁鹜': '心无旁骛', '信口开合': '信口开河',
    '兴兴向荣': '欣欣向荣', '凶神恶刹': '凶神恶煞', '宣宾夺主': '喧宾夺主',
    '寻人启示': '寻人启事', '掩旗息鼓': '偃旗息鼓', '一番风顺': '一帆风顺',
    '一诺千斤': '一诺千金', '义不容词': '义不容辞', '优柔寡段': '优柔寡断',
    '有持无恐': '有恃无恐', '有条不絮': '有条不紊', '与日具增': '与日俱增',
    '原形必露': '原形毕露', '责无旁代': '责无旁贷', '沾轻怕重': '拈轻怕重',
    '直接了当': '直截了当', '置若惘闻': '置若罔闻', '众口烁金': '众口铄金',
    '专心至志': '专心致志', '卓而不群': '卓尔不群', '姿意妄为': '恣意妄为',
    '坐无虚席': '座无虚席', '桀傲不驯': '桀骜不驯', '消极殆工': '消极怠工',
    '按奈不住': '按捺不住', '心浮气燥': '心浮气躁', '不落巢臼': '不落窠臼',
    '处心集虑': '处心积虑', '出乎意表': '出人意表', '别出新裁': '别出心裁',
    '神彩奕奕': '神采奕奕', '无精打彩': '无精打采', '留恋忘返': '流连忘返',
    // 常用词写错
    '震憾': '震撼', '松驰': '松弛', '蜇伏': '蛰伏', '严竣': '严峻',
    '峻工': '竣工', '精萃': '精粹', '精减': '精简', '烦燥': '烦躁',
    '急燥': '急躁', '干躁': '干燥', '暴燥': '暴躁', '震奋': '振奋',
    '冒然': '贸然', '凑和': '凑合', '马糊': '马虎', '报歉': '抱歉',
    '名信片': '明信片', '关系融恰': '关系融洽', '恰如其份': '恰如其分',
    '出奇不意': '出其不意', '分岐': '分歧', '复盖': '覆盖', '希奇': '稀奇',
    '坐位': '座位', '眩耀': '炫耀', '慢长': '漫长', '另人': '令人',
    '录相': '录像', '记帐': '记账', '另人发指': '令人发指'
};

function checkCharacterContext(text, position) {
    var result = { fixed: false, newChar: null };
    if (position <= 0 || position >= text.length - 1) return result;
    
    var prevChar = text[position - 1];
    var currentChar = text[position];
    var nextChar = text[position + 1];
    
    if (prevChar === '吃' && currentChar === '翻') {
        result.fixed = true;
        result.newChar = '饭';
    } else if (prevChar === '去' && currentChar === '翻') {
        result.fixed = true;
        result.newChar = '饭';
    } else if (currentChar === '翻' && nextChar === '桌') {
        result.fixed = true;
        result.newChar = '饭';
    } else if (currentChar === '翻' && nextChar === '店') {
        result.fixed = true;
        result.newChar = '饭';
    } else if (currentChar === '翻' && nextChar === '馆') {
        result.fixed = true;
        result.newChar = '饭';
    }
    
    return result;
}

function smartProofread(text, showReport) {
    var changes = [];
    var fixedText = text;
    
    var doubleCharPatterns = [
        { from: '的的', to: '的' }, { from: '了了', to: '了' },
        { from: '那那', to: '那' }, { from: '这这', to: '这' },
        { from: '就就', to: '就' }, { from: '到到', to: '到' }
    ];
    
    for (var d = 0; d < doubleCharPatterns.length; d++) {
        var pattern = doubleCharPatterns[d];
        if (fixedText.indexOf(pattern.from) !== -1) {
            var regex = new RegExp(pattern.from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g');
            var matchCount = (fixedText.match(regex) || []).length;
            if (matchCount > 0) {
                changes.push({ original: pattern.from, corrected: pattern.to, count: matchCount, type: '重复字' });
                fixedText = fixedText.replace(regex, pattern.to);
            }
        }
    }
    
    for (var wrong in proofreadDictionary) {
        if (fixedText.indexOf(wrong) !== -1) {
            var correct = proofreadDictionary[wrong];
            var regex = new RegExp(wrong.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g');
            var matchCount = (fixedText.match(regex) || []).length;
            if (matchCount > 0) {
                changes.push({ original: wrong, corrected: correct, count: matchCount, type: '词汇' });
                fixedText = fixedText.replace(regex, correct);
            }
        }
    }
    
    for (var i = 0; i < fixedText.length; i++) {
        var contextCheck = checkCharacterContext(fixedText, i);
        if (contextCheck.fixed && contextCheck.newChar !== fixedText[i]) {
            fixedText = fixedText.substring(0, i) + contextCheck.newChar + fixedText.substring(i + 1);
        }
    }
    
    if (showReport) {
        return { text: fixedText, changes: changes };
    }
    return fixedText;
}

function proofread() {
    var editor = document.getElementById('editor');
    if (!editor) {
        alert('请先打开一个章节');
        return;
    }
    
    var text = editor.innerText;
    var result = smartProofread(text, true);
    
    if (result.changes.length === 0) {
        alert('✅ 校对完成！未发现明显错别字。');
        return;
    }
    
    var reportHtml = '<div style="max-height: 300px; overflow-y: auto;">';
    reportHtml += '<h4 style="margin: 0 0 12px 0;">📋 发现以下问题：</h4>';
    
    for (var i = 0; i < result.changes.length; i++) {
        var change = result.changes[i];
        reportHtml += '<div style="padding: 8px 0; border-bottom: 1px solid #eee;">';
        reportHtml += '<span style="color: #dc3545;">❌ ' + escapeHtml(change.original) + '</span>';
        reportHtml += ' → ';
        reportHtml += '<span style="color: #28a745;">✅ ' + escapeHtml(change.corrected) + '</span>';
        reportHtml += '<span style="margin-left: 12px; font-size: 12px; color: #888;">(共 ' + change.count + ' 处)</span>';
        reportHtml += '</div>';
    }
    reportHtml += '<div style="margin-top: 12px; padding-top: 12px; border-top: 1px solid #eee;">';
    reportHtml += '<button id="applyProofreadBtn" style="padding: 8px 20px; background: #007aff; color: white; border: none; border-radius: 8px; cursor: pointer;">🔧 一键修复</button>';
    reportHtml += '<button id="cancelProofreadBtn" style="margin-left: 12px; padding: 8px 20px; background: #6c757d; color: white; border: none; border-radius: 8px; cursor: pointer;">取消</button>';
    reportHtml += '</div></div>';
    
    var modal = document.createElement('div');
    modal.id = 'proofreadModal';
    modal.style.cssText = 'position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%); width: 400px; background: rgba(255,255,255,0.98); backdrop-filter: blur(20px); border-radius: 0; box-shadow: 0 20px 40px rgba(0,0,0,0.2); z-index: 20000; overflow: hidden;';
    modal.innerHTML = '<div style="padding: 16px; background: rgba(0,0,0,0.03); border-bottom: 1px solid #eee; display: flex; justify-content: space-between; align-items: center;"><h3 style="margin: 0;">🏥 校对结果</h3><button id="closeModalBtn" style="background: none; border: none; font-size: 20px; cursor: pointer;">✕</button></div><div style="padding: 20px;">' + reportHtml + '</div>';
    document.body.appendChild(modal);
    
    document.getElementById('applyProofreadBtn').onclick = function() {
        var fixedText = smartProofread(text, false);
        var tempDiv = document.createElement('div');
        tempDiv.innerHTML = editor.innerHTML;
        
        function replaceTextNodes(node) {
            if (node.nodeType === Node.TEXT_NODE) {
                node.textContent = smartProofread(node.textContent, false);
            } else if (node.nodeType === Node.ELEMENT_NODE) {
                for (var i = 0; i < node.childNodes.length; i++) {
                    replaceTextNodes(node.childNodes[i]);
                }
            }
        }
        replaceTextNodes(tempDiv);
        editor.innerHTML = tempDiv.innerHTML;
        if (typeof saveCurrentChapter === 'function') saveCurrentChapter();
        modal.remove();
        alert('✅ 已修复 ' + result.changes.length + ' 处错误！');
    };
    
    document.getElementById('cancelProofreadBtn').onclick = function() { modal.remove(); };
    document.getElementById('closeModalBtn').onclick = function() { modal.remove(); };
}

// ========== 主题面板 ==========
function openThemePanel() {
    var panel = document.getElementById('themeSlidePanel');
    if (panel) { panel.remove(); return; }
    
    // 与字体面板一致：从右侧滑入并覆盖右侧边栏，顶部紧贴主工具栏下沿
    var mainToolbar = document.getElementById('mainToolbar');
    var toolbarRect = mainToolbar && mainToolbar.classList.contains('visible')
        ? mainToolbar.getBoundingClientRect() : null;
    var topPos = toolbarRect && toolbarRect.height > 0 ? Math.round(toolbarRect.bottom) : 80;
    
    var currentBgImage = localStorage.getItem('custom_bg_image') || '';
    var currentBgOpacity = localStorage.getItem('custom_bg_opacity') || '30';
    
    var html = '<div id="themeSlidePanel" style="position: fixed; right: 0; top: ' + topPos + 'px; width: 340px; height: calc(100vh - ' + topPos + 'px); background: var(--panel-bg, rgba(255, 255, 255, 0.95)); backdrop-filter: blur(8px); border-radius: 0px; z-index: 1000; display: flex; flex-direction: column; animation: wpsSlideInRight 0.24s ease-out;">' +
        '<div class="right-slide-panel-header" style="padding: 16px; border-bottom: 1px solid var(--border-color, rgba(0,0,0,0.1)); display: flex; justify-content: space-between; align-items: center;"><h3 style="margin:0;">主题设置</h3><button class="right-slide-panel-close" style="background:none; border:none; font-size:20px; cursor:pointer; color: var(--text-color, #333);">✕</button></div>' +
        '<div class="right-slide-panel-content" style="flex:1; overflow-y:auto; padding: 20px;">' +
        '<h5 style="margin-bottom:12px;">🎨 预设主题</h5>' +
        '<div style="display:flex; gap:6px; flex-wrap:nowrap; margin-bottom:24px;">' +
        '<button data-theme="default" class="theme-preset-btn" style="flex:1 1 auto; min-width:0; padding:4px 6px; border-radius:999px; background:#f0f0f0; border:none; cursor:pointer; font-size:11px; white-space:nowrap;">默认白</button>' +
        '<button data-theme="eye" class="theme-preset-btn" style="flex:1 1 auto; min-width:0; padding:4px 6px; border-radius:999px; background:#C8DBC5; border:none; cursor:pointer; font-size:11px; white-space:nowrap;">护眼绿</button>' +
        '<button data-theme="warm" class="theme-preset-btn" style="flex:1 1 auto; min-width:0; padding:4px 6px; border-radius:999px; background:#DFD5BD; border:none; cursor:pointer; font-size:11px; white-space:nowrap;">经典黄</button>' +
        '<button data-theme="dark" class="theme-preset-btn" style="flex:1 1 auto; min-width:0; padding:4px 6px; border-radius:999px; background:#1e1e2e; color:white; border:none; cursor:pointer; font-size:11px; white-space:nowrap;">暗夜黑</button>' +
        '<button data-theme="open" class="theme-preset-btn" style="flex:1 1 auto; min-width:0; padding:4px 6px; border-radius:999px; background:#f5f5f7; border:none; cursor:pointer; font-size:11px; white-space:nowrap;">Open圆润</button>' +
        '</div>' +
        '<div style="height:1px; background:var(--border-color, #eee); margin:16px 0;"></div>' +
        '<h5 style="margin-bottom:12px;">网格线</h5>' +
        '<div id="gridStyleOptions" style="display:flex; gap:8px; margin-bottom:16px;">' +
        '<button data-grid="none" class="grid-style-btn">无</button>' +
        '<button data-grid="solid" class="grid-style-btn">实线</button>' +
        '<button data-grid="dashed" class="grid-style-btn">虚线</button>' +
        '<button data-grid="dotted" class="grid-style-btn">点线</button>' +
        '</div>' +
        '<div style="height:1px; background:var(--border-color, #eee); margin:16px 0;"></div>' +
        '<h5 style="margin-bottom:12px;">自定义背景图片</h5>' +
        '<input type="file" id="customBgUpload" accept="image/*" class="cover-file-input">' +
        '<div id="customBgPreview" class="custom-bg-preview">' +
        '<span id="customBgPlus" class="custom-bg-plus">+</span>' +
        '<button type="button" id="customBgMoreBtn" class="custom-bg-more" title="背景图片操作">⋯</button>' +
        '<div id="customBgMenu" class="custom-bg-menu">' +
        '<button type="button" data-bg-action="upload">上传</button>' +
        '<button type="button" data-bg-action="link">链接</button>' +
        '<button type="button" data-bg-action="hide">隐藏</button>' +
        '<button type="button" data-bg-action="delete">删除</button>' +
        '</div>' +
        '</div>' +
        '<div style="margin-bottom:16px;"><label style="display:flex; justify-content:space-between; margin-bottom:8px;"><span>🔆 背景透明度</span><span id="opacityValueDisplay" style="color:var(--text-color, #666);">' + currentBgOpacity + '%</span></label><input type="range" id="customBgOpacity" min="0" max="100" value="' + currentBgOpacity + '" style="width:100%; cursor:pointer;"></div>' +
        '<div style="height:1px; background:var(--border-color, #eee); margin:16px 0;"></div>' +
        '<div style="display:flex; align-items:center; justify-content:space-between;">' +
        '<h5 style="margin:0;">全局文字颜色</h5>' +
        '<input type="color" id="globalTextColorSlide" value="' + (localStorage.getItem('global_text_color') || '#333333') + '" title="点击设置文字颜色" style="width:24px; height:24px; padding:0; border:none; border-radius:50%; background:none; cursor:pointer; flex-shrink:0;">' +
        '</div>' +
        '</div></div>';
    
    document.body.insertAdjacentHTML('beforeend', html);
    var panelEl = document.getElementById('themeSlidePanel');
    panelEl.querySelector('.right-slide-panel-close').onclick = function() { panelEl.remove(); };
    
    panelEl.querySelectorAll('.theme-preset-btn').forEach(btn => {
        btn.onclick = function() {
            var theme = this.getAttribute('data-theme');
            var link = document.getElementById('themeStyle');
            if (link) link.href = 'themes/' + theme + '.css';
            document.body.classList.remove('theme-default', 'theme-eye', 'theme-warm', 'theme-dark', 'theme-open');
            document.body.classList.add('theme-' + theme);
            localStorage.setItem('app_theme', theme);
            clearCustomBackground();
            panelEl.remove();
        };
    });
    
    var savedGrid = localStorage.getItem('editor_grid_style') || 'none';
    panelEl.querySelectorAll('.grid-style-btn').forEach(function(btn) {
        btn.classList.toggle('is-active', btn.getAttribute('data-grid') === savedGrid);
        btn.onclick = function() {
            var gridStyle = this.getAttribute('data-grid');
            applyEditorGridStyle(gridStyle);
            localStorage.setItem('editor_grid_style', gridStyle);
            panelEl.querySelectorAll('.grid-style-btn').forEach(function(b) {
                b.classList.toggle('is-active', b === btn);
            });
        };
    });

    panelEl.querySelector('#globalTextColorSlide').onchange = function() {
        var style = document.getElementById('global-color-style');
        if (style) style.remove();
        var newStyle = document.createElement('style');
        newStyle.id = 'global-color-style';
        newStyle.textContent = '* { color: ' + this.value + ' !important; }';
        document.head.appendChild(newStyle);
        localStorage.setItem('global_text_color', this.value);
    };
    
    // ---------- 自定义背景：预览块 + 右上角「⋯」菜单（上传 / 链接 / 隐藏 / 删除） ----------
    var bgPreview = panelEl.querySelector('#customBgPreview');
    var bgPlus = panelEl.querySelector('#customBgPlus');
    var bgMoreBtn = panelEl.querySelector('#customBgMoreBtn');
    var bgMenu = panelEl.querySelector('#customBgMenu');
    var bgFileInput = panelEl.querySelector('#customBgUpload');
    var opacitySlider = panelEl.querySelector('#customBgOpacity');
    var opacityDisplay = panelEl.querySelector('#opacityValueDisplay');
    var bgHidden = localStorage.getItem('custom_bg_hidden') === '1';

    function getBgImage() { return localStorage.getItem('custom_bg_image') || ''; }

    function refreshBgPreview() {
        var image = getBgImage();
        var has = !!image;
        bgPreview.style.backgroundImage = has ? 'url(' + image + ')' : '';
        bgPreview.classList.toggle('has-image', has);
        bgPlus.style.display = has ? 'none' : 'block';
        bgMoreBtn.style.display = has ? 'block' : 'none';
        bgPreview.style.opacity = (has && bgHidden) ? '0.35' : '1';
        var hideBtn = bgMenu.querySelector('[data-bg-action="hide"]');
        var delBtn = bgMenu.querySelector('[data-bg-action="delete"]');
        hideBtn.style.display = has ? 'block' : 'none';
        hideBtn.textContent = bgHidden ? '显示' : '隐藏';
        delBtn.style.display = has ? 'block' : 'none';
    }

    // 按当前「隐藏」标记把背景真正应用到界面上
    function applyBg(image) {
        var image2 = image === undefined ? getBgImage() : image;
        var opacity = opacitySlider ? opacitySlider.value : currentBgOpacity;
        if (image2 && !bgHidden) applyCustomBackground(image2, opacity);
        else clearCustomBackground();
    }

    function setBgImage(image) {
        bgHidden = false;
        localStorage.setItem('custom_bg_hidden', '0');
        localStorage.setItem('custom_bg_image', image);
        refreshBgPreview();
        applyBg(image);
    }

    function askBgLink() {
        var run = function(url) {
            url = String(url || '').replace(/^\s+|\s+$/g, '');
            if (!/^https?:\/\//i.test(url)) { alert('请输入以 http:// 或 https:// 开头的图片链接'); return; }
            setBgImage(url);
        };
        if (typeof askText === 'function') askText('背景图片链接', getBgImage(), run);
        else { var v = window.prompt('背景图片链接', ''); if (v) run(v); }
    }

    function removeBg() {
        clearCustomBackground();
        localStorage.removeItem('custom_bg_image');
        localStorage.setItem('custom_bg_hidden', '0');
        bgHidden = false;
        if (opacitySlider) opacitySlider.value = '30';
        if (opacityDisplay) opacityDisplay.textContent = '30%';
        localStorage.setItem('custom_bg_opacity', '30');
        refreshBgPreview();
    }

    function closeBgMenu() { bgMenu.classList.remove('open'); }

    bgPreview.onclick = function(e) {
        if (e.target === bgMoreBtn) return;
        bgMenu.classList.toggle('open');
    };
    bgMoreBtn.onclick = function(e) { e.stopPropagation(); bgMenu.classList.toggle('open'); };
    panelEl.addEventListener('click', function(e) {
        if (!bgPreview.contains(e.target)) closeBgMenu();
    });

    var bgMenuBtns = bgMenu.querySelectorAll('[data-bg-action]');
    for (var b = 0; b < bgMenuBtns.length; b++) {
        bgMenuBtns[b].onclick = function(e) {
            e.stopPropagation();
            var action = this.getAttribute('data-bg-action');
            closeBgMenu();
            if (action === 'upload') bgFileInput.click();
            else if (action === 'link') askBgLink();
            else if (action === 'hide') {
                bgHidden = !bgHidden;
                localStorage.setItem('custom_bg_hidden', bgHidden ? '1' : '0');
                refreshBgPreview();
                applyBg();
            } else if (action === 'delete') removeBg();
        };
    }

    bgFileInput.onchange = function() {
        var file = this.files && this.files[0];
        if (!file) return;
        compressImageForBg(file, 1200, 800, 0.7, function(compressedDataUrl) {
            setBgImage(compressedDataUrl);
        });
        bgFileInput.value = '';
    };

    opacitySlider.oninput = function() {
        var val = this.value;
        opacityDisplay.textContent = val + '%';
        localStorage.setItem('custom_bg_opacity', val);
        applyBg();
    };

    refreshBgPreview();
    // 启动时恢复背景（已隐藏则保持不显示）
    if (getBgImage() && !bgHidden) applyCustomBackground(getBgImage(), opacitySlider.value);
    else if (bgHidden) clearCustomBackground();
}

function compressImageForBg(file, maxWidth, maxHeight, quality, callback) {
    var reader = new FileReader();
    reader.onload = function(e) {
        var img = new Image();
        img.onload = function() {
            var width = img.width, height = img.height, ratio = 1;
            if (width > maxWidth) ratio = maxWidth / width;
            if (height > maxHeight) { var ratio2 = maxHeight / height; if (ratio2 < ratio) ratio = ratio2; }
            var newWidth = width * ratio, newHeight = height * ratio;
            var canvas = document.createElement('canvas');
            canvas.width = newWidth; canvas.height = newHeight;
            var ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, newWidth, newHeight);
            callback(canvas.toDataURL('image/jpeg', quality));
        };
        img.src = e.target.result;
    };
    reader.readAsDataURL(file);
}

function applyCustomBackground(imageUrl, opacity) {
    var oldStyle = document.getElementById('custom-bg-style');
    if (oldStyle) oldStyle.remove();

    // 活动标签页 + 左右反圆弧也铺同一张背景图（固定定位，裁切与 body::before 完全一致），
    // 这样标签和下方正文就是同一块“纸”，不会出现深浅错位。
    var bodyBg = '#f0f2f5';
    try {
        var computed = window.getComputedStyle(document.body).backgroundColor || '';
        if (computed && computed !== 'transparent' && computed !== 'rgba(0, 0, 0, 0)') bodyBg = computed;
    } catch (e) { /* 取不到就用默认底色 */ }
    var veilAlpha = Math.max(0, Math.min(1, 1 - (Number(opacity) || 0) / 100));
    var veil = 'rgba(' + hexOrRgbToRgbaChannels(bodyBg) + ',' + veilAlpha + ')';

    var style = document.createElement('style');
    style.id = 'custom-bg-style';
    style.textContent =
        'body::before { content: ""; position: fixed; top: 0; left: 0; right: 0; bottom: 0; background-image: url(' + JSON.stringify(imageUrl) + '); background-size: cover; background-position: center; background-attachment: fixed; opacity: ' + (opacity / 100) + '; z-index: -1; pointer-events: none; } ' +
        '.app-container, .main-wrapper, .page, .sidebar-menu, .main-content, .book-detail-page, .detail-chapters, .detail-editor { background: transparent !important; }' +
        'body.has-custom-bg #tabsContainer .tab.active, body.has-custom-bg #tabsContainer .tab-flare {' +
        '  background-color: transparent !important;' +
        '  background-image: linear-gradient(' + veil + ', ' + veil + '), url(' + JSON.stringify(imageUrl) + ') !important;' +
        '  background-size: cover, cover !important;' +
        '  background-position: center, center !important;' +
        '  background-attachment: fixed, fixed !important;' +
        '  background-repeat: no-repeat, no-repeat !important;' +
        '}';
    document.head.appendChild(style);
    document.body.classList.add('has-custom-bg');
}

// 把 #rrggbb / rgb() 统一转成 "r,g,b"，供 rgba() 拼接
function hexOrRgbToRgbaChannels(color) {
    var value = String(color || '').trim();
    var match = value.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i);
    if (match) return match[1] + ',' + match[2] + ',' + match[3];
    if (value.charAt(0) === '#') {
        var hex = value.slice(1);
        if (hex.length === 3) hex = hex.charAt(0) + hex.charAt(0) + hex.charAt(1) + hex.charAt(1) + hex.charAt(2) + hex.charAt(2);
        var num = parseInt(hex, 16);
        if (!isNaN(num)) return ((num >> 16) & 255) + ',' + ((num >> 8) & 255) + ',' + (num & 255);
    }
    return '240,242,245';
}

function clearCustomBackground() {
    var oldStyle = document.getElementById('custom-bg-style');
    if (oldStyle) oldStyle.remove();
    document.body.classList.remove('has-custom-bg');
    var currentTheme = localStorage.getItem('app_theme') || 'default';
    var link = document.getElementById('themeStyle');
    if (link) link.href = 'themes/' + currentTheme + '.css';
    document.body.classList.remove('theme-default', 'theme-eye', 'theme-warm', 'theme-dark', 'theme-open');
    document.body.classList.add('theme-' + currentTheme);
    if (typeof applyTheme === 'function') applyTheme(currentTheme);
}

// ========== 字体面板 ==========
function loadFormatSettingsFromLocal() {
    var saved = localStorage.getItem('format_settings');
    if (saved) {
        try {
            var settings = JSON.parse(saved);
            // 确保所有字段都存在
            return {
                indentSize: settings.indentSize !== undefined ? settings.indentSize : 2,
                autoLineBreak: settings.autoLineBreak !== undefined ? settings.autoLineBreak : true,
                autoSpace: settings.autoSpace !== undefined ? settings.autoSpace : false,
                spaceLines: settings.spaceLines !== undefined ? settings.spaceLines : 1
            };
        } catch(e) {}
    }
    return {
        indentSize: 2,
        autoLineBreak: true,
        autoSpace: false,
        spaceLines: 1
    };
}

function saveFormatSettingsToLocal(settings) {
    localStorage.setItem('format_settings', JSON.stringify(settings));
}

function loadSystemFonts() {
    var container = document.getElementById('systemFontList');
    if (!container) return;
    
    var systemFonts = [
        { name: '苹方 (PingFang SC)', family: 'PingFang SC, system-ui' },
        { name: '微软雅黑 (Microsoft YaHei)', family: 'Microsoft YaHei, system-ui' },
        { name: '宋体 (SimSun)', family: 'SimSun, serif' },
        { name: '黑体 (SimHei)', family: 'SimHei, sans-serif' },
        { name: '楷体 (KaiTi)', family: 'KaiTi, serif' },
        { name: '仿宋 (FangSong)', family: 'FangSong, serif' },
        { name: '思源黑体 (Source Han Sans)', family: 'Source Han Sans, sans-serif' },
        { name: '思源宋体 (Source Han Serif)', family: 'Source Han Serif, serif' },
        { name: 'JetBrains Mono', family: 'JetBrains Mono, monospace' },
        { name: 'Fira Code', family: 'Fira Code, monospace' },
        { name: 'Consolas', family: 'Consolas, monospace' },
        { name: 'Arial', family: 'Arial, sans-serif' }
    ];
    
    var html = '<div style="padding:4px;">';
    for (var i = 0; i < systemFonts.length; i++) {
        var font = systemFonts[i];
        var escapedFamily = font.family.replace(/'/g, "\\'");
        html += '<div style="display:flex; justify-content:space-between; align-items:center; padding:8px; border-bottom:1px solid #eee; cursor:pointer;" onclick="applySystemFont(\'' + escapedFamily + '\', \'' + font.name.replace(/'/g, "\\'") + '\')">' +
            '<span style="font-family: \'' + font.family + '\';">' + font.name + '</span>' +
            '<span style="font-size:11px; color:#888;">预览</span>' +
            '</div>';
    }
    html += '</div>';
    container.innerHTML = html;
}

function applySystemFont(fontFamily, fontName) {
    var editor = document.getElementById('editor');
    if (editor) {
        editor.style.fontFamily = fontFamily;
        localStorage.setItem('editor_font_family', fontFamily);
        var fontSelect = document.getElementById('fontFamilySlide');
        if (fontSelect) fontSelect.value = fontFamily;
        alert('已应用字体：' + fontName);
    }
}
window.applySystemFont = applySystemFont;

function loadCustomFonts() {
    var container = document.getElementById('customFontList');
    if (!container) return;
    var fontList = localStorage.getItem('custom_fonts');
    var fonts = fontList ? JSON.parse(fontList) : [];
    if (fonts.length === 0) {
        container.innerHTML = '<div style="color:#888; padding:8px; text-align:center;">暂无安装的字体</div>';
        return;
    }
    var html = '';
    for (var i = 0; i < fonts.length; i++) {
        var fontName = fonts[i].name;
        html += '<div style="display:flex; justify-content:space-between; align-items:center; padding:8px; border-bottom:1px solid #eee;">' +
            '<span style="font-family:\'' + fontName + '\', system-ui;">' + fontName + '</span>' +
            '<div><button class="apply-font-btn" data-font="' + fontName + '" style="padding:2px 8px; background:#28a745; color:white; border:none; border-radius:4px; cursor:pointer; margin-right:4px;">应用</button>' +
            '<button class="delete-font-btn" data-font="' + fontName + '" style="padding:2px 8px; background:#dc3545; color:white; border:none; border-radius:4px; cursor:pointer;">删除</button></div></div>';
    }
    container.innerHTML = html;
    
    container.querySelectorAll('.apply-font-btn').forEach(btn => {
        btn.onclick = function(e) {
            e.stopPropagation();
            var fontName = this.getAttribute('data-font');
            var editor = document.getElementById('editor');
            if (editor) {
                editor.style.fontFamily = "'" + fontName + "', system-ui";
                localStorage.setItem('editor_font_family', "'" + fontName + "', system-ui");
                alert('已应用字体：' + fontName);
            }
        };
    });
    container.querySelectorAll('.delete-font-btn').forEach(btn => {
        btn.onclick = function(e) {
            e.stopPropagation();
            var fontName = this.getAttribute('data-font');
            if (confirm('确定删除字体 "' + fontName + '" 吗？')) {
                var styleId = 'custom_font_' + fontName.replace(/[^a-zA-Z0-9]/g, '_');
                var style = document.getElementById(styleId);
                if (style) style.remove();
                var fonts = JSON.parse(localStorage.getItem('custom_fonts') || '[]');
                fonts = fonts.filter(function(f) { return f.name !== fontName; });
                localStorage.setItem('custom_fonts', JSON.stringify(fonts));
                loadCustomFonts();
                var editor = document.getElementById('editor');
                if (editor && editor.style.fontFamily.indexOf(fontName) !== -1) {
                    editor.style.fontFamily = 'system-ui';
                    localStorage.setItem('editor_font_family', 'system-ui');
                }
                alert('字体已删除');
            }
        };
    });
}

function installCustomFont(file) {
    var reader = new FileReader();
    reader.onload = function(e) {
        var fontData = e.target.result;
        var fontName = file.name.replace(/\.(ttf|otf|woff|woff2)$/i, '');
        var styleId = 'custom_font_' + fontName.replace(/[^a-zA-Z0-9]/g, '_');
        var existingStyle = document.getElementById(styleId);
        if (existingStyle) existingStyle.remove();
        var fontFace = '@font-face { font-family: "' + fontName + '"; src: url(' + fontData + '); }';
        var style = document.createElement('style');
        style.id = styleId;
        style.textContent = fontFace;
        document.head.appendChild(style);
        var fonts = JSON.parse(localStorage.getItem('custom_fonts') || '[]');
        var exists = fonts.some(function(f) { return f.name === fontName; });
        if (!exists) { fonts.push({ name: fontName }); localStorage.setItem('custom_fonts', JSON.stringify(fonts)); }
        loadCustomFonts();
        alert('字体 "' + fontName + '" 安装成功！');
    };
    reader.readAsDataURL(file);
}

function openFontPanel() {
    var panel = document.getElementById('fontSlidePanel');
    if (panel) { panel.remove(); return; }
    
    // 从右侧滑入、覆盖在右侧边栏之上；顶部紧贴主工具栏下沿，不留缝隙也不越界
    var mainToolbar = document.getElementById('mainToolbar');
    var toolbarRect = mainToolbar && mainToolbar.classList.contains('visible')
        ? mainToolbar.getBoundingClientRect() : null;
    var topPos = toolbarRect && toolbarRect.height > 0 ? Math.round(toolbarRect.bottom) : 80;
    
    var formatSettings = loadFormatSettingsFromLocal();
    
    var html = '<div id="fontSlidePanel" style="position: fixed; right: 0; top: ' + topPos + 'px; width: 340px; height: calc(100vh - ' + topPos + 'px); background: var(--panel-bg, rgba(255, 255, 255, 0.95)); backdrop-filter: blur(8px); border-radius: 0px; z-index: 1000; display: flex; flex-direction: column; animation: wpsSlideInRight 0.24s ease-out;">' +
        '<div class="right-slide-panel-header" style="padding: 16px; border-bottom: 1px solid var(--border-color, rgba(0,0,0,0.1)); display: flex; justify-content: space-between; align-items: center;"><h3 style="margin:0;">字体设置</h3><button class="right-slide-panel-close" style="background:none; border:none; font-size:20px; cursor:pointer; color: var(--text-color, #333);">✕</button></div>' +
        '<div class="right-slide-panel-content" style="flex:1; overflow-y:auto; padding: 20px;">' +
        '<label style="display:block; margin-bottom:8px;">快速选择：</label>' +
        '<select id="fontFamilySlide" style="width:100%; margin-bottom:16px; padding:8px; border-radius:6px; border:1px solid #ddd;">' +
        '<option value="system-ui">系统默认</option><option value="Georgia, serif">宋体风格</option>' +
        '<option value="PingFang SC, Microsoft YaHei">苹方/雅黑</option><option value="KaiTi, serif">楷体</option>' +
        '<option value="Courier New, monospace">等宽字体</option></select>' +
        '<div style="margin-bottom:20px;"><label style="display:block; margin-bottom:8px;">系统字体：</label><div id="systemFontList" style="border:1px solid var(--border-color, #ddd); border-radius:6px; max-height:150px; overflow-y:auto;"><div style="padding:8px; text-align:center; color:#888;">加载中...</div></div></div>' +
        '<div style="margin-bottom:20px;"><label style="display:block; margin-bottom:8px;">自定义字体</label><input type="file" id="customFontUpload" accept=".ttf,.otf,.woff,.woff2" class="cover-file-input"><label for="customFontUpload" class="cover-upload-box"><span class="cover-upload-plus">+</span><span class="cover-upload-text" id="customFontUploadLabel">上传自定义字体</span></label><div id="customFontList" style="margin-top:8px; font-size:12px; max-height:100px; overflow-y:auto;"></div></div>' +
        '<div style="display:flex; align-items:center; gap:10px; margin-bottom:16px;"><label style="flex:0 0 auto; margin:0;">字号：</label><select id="fontSizeSlide" style="flex:1; min-width:0; padding:8px; border-radius:6px; border:1px solid #ddd;">' +
        '<option value="12">12px</option><option value="14" selected>14px</option><option value="16">16px</option><option value="18">18px</option><option value="20">20px</option><option value="24">24px</option><option value="28">28px</option>' +
        '<option value="32">32px</option><option value="36">36px</option><option value="42">42px</option><option value="48">48px</option><option value="56">56px</option><option value="64">64px</option><option value="72">72px</option><option value="84">84px</option><option value="100">100px</option></select></div>' +
        '<div style="display:flex; align-items:center; gap:10px; margin-bottom:20px;"><label style="flex:0 0 auto; margin:0;">行高：</label><select id="lineHeightSlide" style="flex:1; min-width:0; padding:8px; border-radius:6px; border:1px solid #ddd;">' +
        '<option value="1.2">1.2（紧凑）</option><option value="1.4">1.4</option><option value="1.6">1.6</option><option value="1.8" selected>1.8（舒适）</option>' +
        '<option value="2.0">2.0</option><option value="2.2">2.2</option><option value="2.5">2.5（宽松）</option></select></div>' +
        '<div style="height:1px; background:var(--border-color, #eee); margin:20px 0;"></div><h4 style="margin-bottom:12px;">排版设置</h4>' +
        '<div style="margin-bottom:16px;"><div style="display:flex; align-items:center; gap:10px;"><label style="flex:0 0 auto; margin:0;">首行缩进：</label><select id="indentSizeSlide" style="flex:1; min-width:0; padding:8px; border-radius:6px; border:1px solid #ddd;">' +
        '<option value="0" ' + (formatSettings.indentSize === 0 ? 'selected' : '') + '>不缩进</option><option value="1" ' + (formatSettings.indentSize === 1 ? 'selected' : '') + '>缩进1字符</option>' +
        '<option value="2" ' + (formatSettings.indentSize === 2 ? 'selected' : '') + '>缩进2字符（推荐）</option><option value="3" ' + (formatSettings.indentSize === 3 ? 'selected' : '') + '>缩进3字符</option>' +
        '<option value="4" ' + (formatSettings.indentSize === 4 ? 'selected' : '') + '>缩进4字符</option></select></div><div style="font-size:11px; color:#888; margin-top:4px;">💡 每个段落开头自动添加空格</div></div>' +
        '<div style="margin-bottom:16px;"><div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:8px;"><label>🔴 句号自动换行：</label><label style="display:flex; align-items:center; gap:8px;"><input type="checkbox" id="autoLineBreakSlide" ' + (formatSettings.autoLineBreak ? 'checked' : '') + '><span style="font-size:12px;">开启</span></label></div><div style="font-size:11px; color:#888;">💡 遇到句号（。）自动换行，每个句子单独成段</div></div>' +
        '<div style="margin-bottom:16px;"><div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:8px;"><label>⏎ 回车自动添加空行：</label><label style="display:flex; align-items:center; gap:8px;"><input type="checkbox" id="autoSpaceSlide" ' + (formatSettings.autoSpace ? 'checked' : '') + '><span style="font-size:12px;">开启</span></label></div><select id="spaceLinesSlide" style="width:100%; padding:8px; border-radius:6px; border:1px solid #ddd; margin-top:8px;" ' + (formatSettings.autoSpace ? '' : 'disabled') + '>' +
        '<option value="1" ' + (formatSettings.spaceLines === 1 ? 'selected' : '') + '>空1行</option><option value="2" ' + (formatSettings.spaceLines === 2 ? 'selected' : '') + '>空2行</option>' +
        '<option value="3" ' + (formatSettings.spaceLines === 3 ? 'selected' : '') + '>空3行</option><option value="4" ' + (formatSettings.spaceLines === 4 ? 'selected' : '') + '>空4行</option>' +
        '<option value="5" ' + (formatSettings.spaceLines === 5 ? 'selected' : '') + '>空5行</option></select><div style="font-size:11px; color:#888; margin-top:4px;">💡 按回车时自动添加空行，让段落间距更舒适</div></div>' +
        '<button id="saveFormatSettingsSlideBtn" style="width:100%; padding:10px; background:#ceb087; color:white; border:none; border-radius:8px; cursor:pointer; margin-top:8px;">💾 保存排版设置</button></div></div>';
    
    document.body.insertAdjacentHTML('beforeend', html);
    var panelEl = document.getElementById('fontSlidePanel');
    panelEl.querySelector('.right-slide-panel-close').onclick = function() { panelEl.remove(); };
    
    var editor = document.getElementById('editor');
    var fontSelect = document.getElementById('fontFamilySlide');
    var sizeSelect = document.getElementById('fontSizeSlide');
    var lineHeightSelect = document.getElementById('lineHeightSlide');
    
    if (fontSelect) fontSelect.onchange = function() { if (editor) editor.style.fontFamily = this.value; localStorage.setItem('editor_font_family', this.value); };
    if (sizeSelect) sizeSelect.onchange = function() { if (editor) editor.style.fontSize = this.value + 'px'; localStorage.setItem('editor_font_size', this.value); if (typeof syncEditorGridMetrics === 'function') syncEditorGridMetrics(); };
    if (lineHeightSelect) lineHeightSelect.onchange = function() { if (editor) editor.style.lineHeight = this.value; localStorage.setItem('editor_line_height', this.value); if (typeof syncEditorGridMetrics === 'function') syncEditorGridMetrics(); };
    
    var savedFont = localStorage.getItem('editor_font_family');
    var savedSize = localStorage.getItem('editor_font_size');
    var savedLine = localStorage.getItem('editor_line_height');
    if (savedFont && fontSelect) fontSelect.value = savedFont;
    if (savedSize && sizeSelect) sizeSelect.value = savedSize;
    if (savedLine && lineHeightSelect) lineHeightSelect.value = savedLine;
    if (editor) {
        if (savedFont) editor.style.fontFamily = savedFont;
        if (savedSize) editor.style.fontSize = savedSize + 'px';
        if (savedLine) editor.style.lineHeight = savedLine;
    }
    if (typeof syncEditorGridMetrics === 'function') setTimeout(syncEditorGridMetrics, 0);
    
    loadSystemFonts();
    loadCustomFonts();
    
    var fontUpload = document.getElementById('customFontUpload');
    if (fontUpload) fontUpload.onchange = function(e) {
        var file = e.target.files[0];
        var fontLabel = document.getElementById('customFontUploadLabel');
        if (fontLabel) fontLabel.textContent = file ? file.name : '上传自定义字体';
        if (file) installCustomFont(file);
        else alert('请选择有效的字体文件');
    };
    
    var indentSelect = document.getElementById('indentSizeSlide');
    var autoBreakCheckbox = document.getElementById('autoLineBreakSlide');
    var autoSpaceCheckbox = document.getElementById('autoSpaceSlide');
    var spaceLinesSelect = document.getElementById('spaceLinesSlide');
    
    if (autoSpaceCheckbox && spaceLinesSelect) {
        autoSpaceCheckbox.onchange = function() { spaceLinesSelect.disabled = !this.checked; };
        spaceLinesSelect.disabled = !autoSpaceCheckbox.checked;
    }
    
    var saveFormatBtn = document.getElementById('saveFormatSettingsSlideBtn');
    if (saveFormatBtn) {
        saveFormatBtn.onclick = function(e) {
            e.preventDefault();
            e.stopPropagation();
            var settings = {
                indentSize: indentSelect ? parseInt(indentSelect.value) : 2,
                autoLineBreak: autoBreakCheckbox ? autoBreakCheckbox.checked : true,
                autoSpace: autoSpaceCheckbox ? autoSpaceCheckbox.checked : false,
                spaceLines: spaceLinesSelect ? parseInt(spaceLinesSelect.value) : 2
            };
            saveFormatSettingsToLocal(settings);
            wpsToast('排版设置已保存并生效');
        };
    }
}

// ========== 导出面板 ==========
function openExportPanel() {
    var panel = document.getElementById('exportSlidePanel');
    if (panel) { panel.remove(); return; }
    
    // 与字体面板一致：从右侧滑入并覆盖右侧边栏，顶部紧贴主工具栏下沿
    var mainToolbar = document.getElementById('mainToolbar');
    var toolbarRect = mainToolbar && mainToolbar.classList.contains('visible')
        ? mainToolbar.getBoundingClientRect() : null;
    var topPos = toolbarRect && toolbarRect.height > 0 ? Math.round(toolbarRect.bottom) : 80;
    var currentBook = typeof getCurrentBook === 'function' ? getCurrentBook() : null;
    var defaultCoverTitle = currentBook && currentBook.title ? currentBook.title : '';
    
    var html = '<div id="exportSlidePanel" style="position: fixed; right: 0; top: ' + topPos + 'px; width: 340px; height: calc(100vh - ' + topPos + 'px); background: var(--panel-bg, rgba(255, 255, 255, 0.95)); backdrop-filter: blur(8px); border-radius: 0px; z-index: 1000; display: flex; flex-direction: column; animation: wpsSlideInRight 0.24s ease-out;">' +
        '<div class="right-slide-panel-header" style="padding: 16px; border-bottom: 1px solid var(--border-color, rgba(0,0,0,0.1)); display: flex; justify-content: space-between; align-items: center;"><h3 style="margin:0;">导出</h3><button class="right-slide-panel-close" style="background:none; border:none; font-size:20px; cursor:pointer; color: var(--text-color, #333);">✕</button></div>' +
        '<div class="right-slide-panel-content" style="flex:1; overflow-y:auto; padding: 20px;">' +
        '<div style="margin-bottom: 16px;"><label style="display: block; margin-bottom: 8px; font-weight: 500;">📄 导出格式：</label><select id="exportFormatSelect" style="width: 100%; padding: 10px; border-radius: 8px; border: 1px solid #ddd; background: #f8f8f8;">' +
        '<option value="txt">TXT 文本格式</option><option value="docx">DOCX 文档格式</option><option value="chm">CHM 电子书格式</option></select></div>' +
        buildChmSettingsHtml(defaultCoverTitle) +
        '<div style="height:1px; background:var(--border-color, #eee); margin:8px 0 16px 0;"></div>' +
        '<button id="exportChapterBtn" class="btn-primary" style="width:100%; padding:12px; margin-bottom:12px; background:#9b784e; color:white; border:none; border-radius:8px; cursor:pointer;">📄 导出本章</button>' +
        '<button id="exportBookBtn" class="btn-secondary" style="width:100%; padding:12px; background:#6c757d; color:white; border:none; border-radius:8px; cursor:pointer;">📚 导出全书</button>' +
        '<div style="font-size: 11px; color: #888; margin-top: 12px; text-align: center;">💡 导出全书会按「书名/分卷/章节」创建文件夹结构</div></div></div>';
    
    document.body.insertAdjacentHTML('beforeend', html);
    var panelEl = document.getElementById('exportSlidePanel');
    panelEl.querySelector('.right-slide-panel-close').onclick = function() { releaseChmPreviewUrl(); panelEl.remove(); };
    
    var formatSelect = panelEl.querySelector('#exportFormatSelect');
    var chmSettings = panelEl.querySelector('#chmExportSettings');
    var chapterBtn = panelEl.querySelector('#exportChapterBtn');
    var bookBtn = panelEl.querySelector('#exportBookBtn');
    
    // 选中 CHM 时显示专属设置，并隐藏只对 txt/docx 有意义的「导出本章」
    function syncExportFormatUi() {
        var isChm = formatSelect.value === 'chm';
        if (chmSettings) chmSettings.style.display = isChm ? 'block' : 'none';
        if (chapterBtn) chapterBtn.style.display = isChm ? 'none' : 'block';
        if (bookBtn) bookBtn.textContent = isChm ? '导出 CHM 电子书' : '📚 导出全书';
    }
    if (formatSelect) formatSelect.onchange = syncExportFormatUi;
    syncExportFormatUi();
    bindChmSettingsEvents(panelEl);
    
    if (chapterBtn) chapterBtn.onclick = function() {
        var format = formatSelect ? formatSelect.value : 'txt';
        if (format === 'chm') {
            var chmConfig = readChmExportConfig();
            releaseChmPreviewUrl();
            panelEl.remove();
            exportToChm(chmConfig);
            return;
        }
        exportChapter(format);
        panelEl.remove();
    };
    if (bookBtn) bookBtn.onclick = function() {
        var format = formatSelect ? formatSelect.value : 'txt';
        if (format === 'chm') {
            var chmConfig = readChmExportConfig();
            releaseChmPreviewUrl();
            panelEl.remove();
            exportToChm(chmConfig);
            return;
        }
        exportBookWithStructure(format);
        panelEl.remove();
    };
}

// ========== CHM 电子书导出 ==========
// 流程：面板设置 → 生成 index.html / ch_N.html / 背景图 → 交给 WpsChmWriter.build() 打包 → 存盘
var chmPreviewObjectUrl = null;   // 背景图预览的 blob 地址，关闭面板 / 换图 / 移除时回收

function releaseChmPreviewUrl() {
    if (chmPreviewObjectUrl) {
        try { URL.revokeObjectURL(chmPreviewObjectUrl); } catch (e) {}
        chmPreviewObjectUrl = null;
    }
}

// 选中「CHM 电子书格式」时显示的专属设置块（border-radius:0，跟随主题变量）
function buildChmSettingsHtml(defaultTitle) {
    var accent = 'var(--wps-accent, #2563eb)';
    var border = 'var(--wps-card-border, #e5e7eb)';
    var inputStyle = 'width:100%; box-sizing:border-box; padding:8px 10px; border-radius:0; border:1px solid ' + border + '; background:var(--wps-card-bg, #fff); color:var(--wps-text, #333); font-size:13px;';
    var labelStyle = 'display:block; font-size:12px; font-weight:600; margin-bottom:6px; color:var(--wps-text, #333);';
    var tipStyle = 'font-size:11px; color:var(--wps-text-muted, #888); margin-top:4px; line-height:1.5;';
    
    return '<div id="chmExportSettings" style="display:none; margin-bottom:16px; padding:12px; border-radius:0; border:1px solid ' + border + '; background:var(--wps-card-bg, #fff); color:var(--wps-text, #333);">' +
        '<div style="display:flex; align-items:center; gap:8px; margin-bottom:12px;">' +
        '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" style="flex-shrink:0;">' +
        '<path d="M2.2 2.6h4.1c.6 0 1.1.2 1.5.6.4-.4.9-.6 1.5-.6h4.5v10.3H9.3c-.5 0-.9.2-1.2.5-.3-.3-.7-.5-1.2-.5H2.2z" fill="none" stroke="' + accent + '" stroke-width="1.2" stroke-linejoin="round"/>' +
        '<path d="M7.8 3.5v9.4" stroke="' + accent + '" stroke-width="1.2"/>' +
        '</svg>' +
        '<span style="font-size:13px; font-weight:600;">CHM 电子书设置</span></div>' +
        '<label for="chmColumnsInput" style="' + labelStyle + '">每行章节数</label>' +
        '<input id="chmColumnsInput" type="number" min="1" max="8" step="1" value="3" style="' + inputStyle + '">' +
        '<div style="' + tipStyle + '">首页目录每行显示几个章节</div>' +
        '<label for="chmCoverTitleInput" style="' + labelStyle + ' margin-top:12px;">封面标题</label>' +
        '<input id="chmCoverTitleInput" type="text" value="' + escapeXml(defaultTitle || '') + '" placeholder="默认使用当前书名" style="' + inputStyle + '">' +
        '<div style="' + tipStyle + '">首页顶部显示的书名，留空则用当前书名</div>' +
        '<label for="chmBgInput" style="' + labelStyle + ' margin-top:12px;">首页背景图片</label>' +
        '<input id="chmBgInput" type="file" accept="image/*" style="width:100%; box-sizing:border-box; padding:6px; border-radius:0; border:1px solid ' + border + '; background:transparent; color:var(--wps-text-muted, #888); font-size:12px;">' +
        '<div id="chmBgPreviewWrap" style="display:none; align-items:center; gap:8px; margin-top:8px;">' +
        '<img id="chmBgPreview" alt="背景预览" style="display:block; width:56px; height:40px; object-fit:cover; border-radius:0; border:1px solid ' + border + '; background:var(--wps-card-bg, #fff);">' +
        '<button id="chmBgRemoveBtn" type="button" style="border-radius:0; border:1px solid ' + border + '; background:transparent; color:var(--wps-text, #333); font-size:12px; padding:4px 10px; cursor:pointer;">移除</button>' +
        '</div>' +
        '<div style="' + tipStyle + '">可不填；不填则首页使用纯色背景</div>' +
        '</div>';
}

// 背景图选择 / 预览 / 移除
function bindChmSettingsEvents(panelEl) {
    var bgInput = panelEl.querySelector('#chmBgInput');
    var previewWrap = panelEl.querySelector('#chmBgPreviewWrap');
    var previewImg = panelEl.querySelector('#chmBgPreview');
    var removeBtn = panelEl.querySelector('#chmBgRemoveBtn');
    if (bgInput) {
        bgInput.onchange = function() {
            var file = this.files && this.files.length ? this.files[0] : null;
            releaseChmPreviewUrl();
            if (!file) {
                if (previewWrap) previewWrap.style.display = 'none';
                if (previewImg) previewImg.removeAttribute('src');
                return;
            }
            if (!/^image\//i.test(file.type || '')) {
                if (typeof wpsToast === 'function') wpsToast('请选择图片文件作为首页背景', 'warn');
                bgInput.value = '';
                if (previewWrap) previewWrap.style.display = 'none';
                if (previewImg) previewImg.removeAttribute('src');
                return;
            }
            chmPreviewObjectUrl = URL.createObjectURL(file);
            if (previewImg) previewImg.src = chmPreviewObjectUrl;
            if (previewWrap) previewWrap.style.display = 'flex';
        };
    }
    if (removeBtn && bgInput) {
        removeBtn.onclick = function() {
            bgInput.value = '';
            releaseChmPreviewUrl();
            if (previewImg) previewImg.removeAttribute('src');
            if (previewWrap) previewWrap.style.display = 'none';
        };
    }
}

// 读取面板上的 CHM 设置（必须在面板被移除前同步调用）
function readChmExportConfig() {
    var columnsInput = document.getElementById('chmColumnsInput');
    var titleInput = document.getElementById('chmCoverTitleInput');
    var bgInput = document.getElementById('chmBgInput');
    var columns = 3;
    if (columnsInput) {
        columns = parseInt(columnsInput.value, 10);
        if (!(columns >= 1 && columns <= 8)) columns = 3;
    }
    return {
        columns: columns,
        coverTitle: titleInput ? String(titleInput.value || '').trim() : '',
        bgFile: bgInput && bgInput.files && bgInput.files.length ? bgInput.files[0] : null
    };
}

function chmEscapeHtml(value) {
    return String(value == null ? '' : value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

// 正文清洗：保留段落结构，去掉脚本 / 样式 / 图片 / 链接等 CHM 里不可用的引用
// （blob: / data: 一律不写进 CHM，图片替换成文字标记）
function sanitizeChmChapterContent(content) {
    var raw = String(content == null ? '' : content);
    if (raw.indexOf('<') === -1) {
        var lines = raw.split(/\r?\n/);
        var paragraphs = [];
        for (var i = 0; i < lines.length; i++) {
            var line = lines[i].replace(/^\s+|\s+$/g, '');
            if (line) paragraphs.push('<p>' + chmEscapeHtml(line) + '</p>');
        }
        return paragraphs.join('');
    }
    
    var wrap = document.createElement('div');
    wrap.innerHTML = raw;
    
    var junk = wrap.querySelectorAll('script,style,link,iframe,object,embed,video,audio,canvas,svg,form,input,button,textarea,select');
    for (var j = junk.length - 1; j >= 0; j--) {
        if (junk[j].parentNode) junk[j].parentNode.removeChild(junk[j]);
    }
    
    var images = wrap.querySelectorAll('img');
    for (var k = images.length - 1; k >= 0; k--) {
        if (images[k].parentNode) images[k].parentNode.replaceChild(document.createTextNode('［图片］'), images[k]);
    }
    
    var links = wrap.querySelectorAll('a');
    for (var m = links.length - 1; m >= 0; m--) {
        var link = links[m];
        while (link.firstChild) link.parentNode.insertBefore(link.firstChild, link);
        if (link.parentNode) link.parentNode.removeChild(link);
    }
    
    var all = wrap.querySelectorAll('*');
    for (var n = 0; n < all.length; n++) {
        var el = all[n];
        var names = [];
        for (var a = 0; a < el.attributes.length; a++) names.push(el.attributes[a].name);
        for (var b = 0; b < names.length; b++) {
            var attrName = names[b].toLowerCase();
            var attrValue = el.getAttribute(names[b]) || '';
            if (attrName.indexOf('on') === 0 ||
                /blob:|javascript:|data:/i.test(attrValue) ||
                (attrName === 'style' && /url\(/i.test(attrValue))) {
                el.removeAttribute(names[b]);
            }
        }
    }
    return wrap.innerHTML;
}

// 单章页面：标题 + 卷名/书名 + 正文段落
function buildChmChapterPage(info) {
    var content = info.contentHtml || '<p>（本章暂无正文）</p>';
    var css = 'body{margin:0;padding:24px 28px 48px 28px;background:#faf8f4;color:#1f2328;font-family:"Microsoft YaHei","PingFang SC",SimSun,serif;font-size:15px;line-height:1.9;}' +
        '.chm-back{margin-bottom:14px;font-size:12px;}' +
        '.chm-back a{color:#8a6a3a;text-decoration:none;}' +
        'h1{margin:0 0 6px 0;font-size:22px;line-height:1.5;}' +
        '.chm-meta{margin-bottom:20px;padding-bottom:10px;border-bottom:1px solid #e2ddd4;font-size:12px;color:#8a8078;}' +
        '.chm-content p{margin:0 0 12px 0;text-indent:2em;}' +
        '.chm-content img{max-width:100%;}';
    return '<!DOCTYPE html>\n<html lang="zh-CN">\n<head>\n<meta charset="utf-8">\n' +
        '<title>' + chmEscapeHtml(info.title) + ' - ' + chmEscapeHtml(info.bookTitle) + '</title>\n' +
        '<style>' + css + '</style>\n</head>\n<body>\n' +
        '<div class="chm-back"><a href="index.html">返回目录</a></div>\n' +
        '<h1>' + chmEscapeHtml(info.title) + '</h1>\n' +
        '<div class="chm-meta">' + chmEscapeHtml(info.bookTitle) + ' · ' + chmEscapeHtml(info.volumeName) + '</div>\n' +
        '<div class="chm-content">' + content + '</div>\n' +
        '</body>\n</html>';
}

// 首页目录：书名封面（可带背景图 + 半透明遮罩）+ 按卷分组的 CSS Grid 章节格子
function buildChmIndexPage(info) {
    var lines = [];
    lines.push('<!DOCTYPE html>');
    lines.push('<html lang="zh-CN">');
    lines.push('<head>');
    lines.push('<meta charset="utf-8">');
    lines.push('<title>' + chmEscapeHtml(info.bookTitle) + '</title>');
    lines.push('<style>');
    lines.push('body{margin:0;padding:0;background:#faf8f4;color:#1f2328;font-family:"Microsoft YaHei","PingFang SC",SimSun,serif;font-size:15px;line-height:1.8;}');
    lines.push('.chm-cover{position:relative;padding:56px 40px;color:#ffffff;background-color:#3f3830;background-size:cover;background-position:center center;background-repeat:no-repeat;}');
    lines.push('.chm-cover-mask{position:absolute;top:0;right:0;bottom:0;left:0;background:rgba(0,0,0,0.45);}');
    lines.push('.chm-cover-inner{position:relative;z-index:1;}');
    lines.push('.chm-cover h1{margin:0 0 8px 0;font-size:30px;line-height:1.4;letter-spacing:1px;text-shadow:0 1px 3px rgba(0,0,0,0.45);}');
    lines.push('.chm-cover p{margin:0;font-size:13px;color:rgba(255,255,255,0.88);}');
    lines.push('.chm-body{padding:28px 40px 56px 40px;}');
    lines.push('.chm-volume{margin-bottom:28px;}');
    lines.push('.chm-volume-title{margin:0 0 12px 0;padding-bottom:8px;border-bottom:1px solid #e2ddd4;font-size:16px;font-weight:700;color:#5a4a36;}');
    lines.push('.chm-grid{display:grid;grid-template-columns: repeat(' + info.columns + ', 1fr);gap:12px;}');
    lines.push('.chm-cell{display:block;padding:12px 14px;border:1px solid #e2ddd4;background:#ffffff;color:#1f2328;text-decoration:none;font-size:14px;line-height:1.6;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}');
    lines.push('.chm-cell:hover{border-color:#8a6a3a;background:#fdfaf4;}');
    lines.push('.chm-empty{margin:0;font-size:13px;color:#8a8078;}');
    lines.push('</style>');
    lines.push('</head>');
    lines.push('<body>');
    lines.push('<div class="chm-cover"' + (info.bgPath ? ' style="background-image:url(\'' + chmEscapeHtml(info.bgPath) + '\');"' : '') + '>');
    lines.push('<div class="chm-cover-mask"></div>');
    lines.push('<div class="chm-cover-inner">');
    lines.push('<h1>' + chmEscapeHtml(info.coverTitle) + '</h1>');
    lines.push('<p>共 ' + info.sections.length + ' 卷 · ' + info.totalChapters + ' 章</p>');
    lines.push('</div>');
    lines.push('</div>');
    lines.push('<div class="chm-body">');
    for (var i = 0; i < info.sections.length; i++) {
        var section = info.sections[i];
        lines.push('<div class="chm-volume">');
        lines.push('<h2 class="chm-volume-title">' + chmEscapeHtml(section.name) + '</h2>');
        if (!section.items.length) {
            lines.push('<p class="chm-empty">（本卷暂无章节）</p>');
        } else {
            lines.push('<div class="chm-grid">');
            for (var k = 0; k < section.items.length; k++) {
                var item = section.items[k];
                lines.push('<a class="chm-cell" href="' + chmEscapeHtml(item.path) + '" title="' + chmEscapeHtml(item.title) + '">' + chmEscapeHtml(item.title) + '</a>');
            }
            lines.push('</div>');
        }
        lines.push('</div>');
    }
    lines.push('</div>');
    lines.push('</body>');
    lines.push('</html>');
    return lines.join('\n');
}

function chmImageExtension(file) {
    var type = String((file && file.type) || '').toLowerCase();
    if (type === 'image/jpeg' || type === 'image/jpg') return 'jpg';
    if (type === 'image/gif') return 'gif';
    if (type === 'image/webp') return 'webp';
    if (type === 'image/bmp') return 'bmp';
    return 'png';
}

function readImageFileAsBytes(file, callback) {
    var reader = new FileReader();
    reader.onload = function() {
        try { callback(null, new Uint8Array(reader.result)); }
        catch (err) { callback(err); }
    };
    reader.onerror = function() { callback(reader.error || new Error('文件读取失败')); };
    reader.readAsArrayBuffer(file);
}

// Uint8Array → Base64（分块，避免超长参数爆栈）
function uint8ToBase64(bytes) {
    var chunk = 0x8000;
    var parts = [];
    for (var i = 0; i < bytes.length; i += chunk) {
        parts.push(String.fromCharCode.apply(null, bytes.subarray(i, i + chunk)));
    }
    return btoa(parts.join(''));
}

// 保存 CHM：Electron 走 save-binary-file IPC；浏览器降级为 Blob 下载
function saveChmFile(fileName, bytes, callback) {
    callback = callback || function() {};
    if (window.electron && typeof window.electron.saveBinaryFile === 'function') {
        var base64;
        try { base64 = uint8ToBase64(bytes); }
        catch (err) { callback(err); return; }
        window.electron.saveBinaryFile(fileName, base64, 'chm').then(function(result) {
            if (result && result.success) callback(null, { success: true, filePath: result.filePath });
            else if (result && result.canceled) callback(null, { canceled: true });
            else callback(new Error((result && result.error) || '保存失败'));
        }, function(err) {
            callback(err || new Error('保存失败'));
        });
        return;
    }
    try {
        var blob = new Blob([bytes], { type: 'application/x-chm' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(function() { try { URL.revokeObjectURL(url); } catch (e) {} }, 3000);
        callback(null, { success: true, filePath: fileName, downloaded: true });
    } catch (err) {
        callback(err);
    }
}

// 导出全书为 CHM 电子书
function exportToChm(config) {
    config = config || {};
    var toast = function(message, type) {
        if (typeof wpsToast === 'function') wpsToast(message, type);
        else console.log(message);
    };
    
    if (!window.WpsChmWriter || typeof window.WpsChmWriter.build !== 'function') {
        toast('CHM 生成器未加载（js/chm-writer.js），无法导出', 'error');
        return;
    }
    var book = typeof getCurrentBook === 'function' ? getCurrentBook() : null;
    if (!book) { toast('请先打开一本书籍', 'warn'); return; }
    
    var bookTitle = String(book.title == null ? '' : book.title).trim();
    if (!bookTitle) { toast('书名不能为空，请先填写书名后再导出 CHM', 'warn'); return; }
    
    var columns = parseInt(config.columns, 10);
    if (!(columns >= 1 && columns <= 8)) columns = 3;
    
    var coverTitle = String(config.coverTitle == null ? '' : config.coverTitle).trim() || bookTitle;
    
    var sourceVolumes = book.volumes || [];
    var volumes = [];
    var totalChapters = 0;
    var untitledCount = 0;
    var emptyCount = 0;
    for (var v = 0; v < sourceVolumes.length; v++) {
        var vol = sourceVolumes[v] || {};
        var volName = String(vol.name == null ? '' : vol.name).trim() || ('第' + (v + 1) + '卷');
        var chapters = [];
        var list = vol.chapters || [];
        for (var c = 0; c < list.length; c++) {
            var chapter = list[c] || {};
            var chapterTitle = String(chapter.title == null ? '' : chapter.title).trim();
            if (!chapterTitle) {
                chapterTitle = '第' + (c + 1) + '章';
                untitledCount++;
            }
            var contentHtml = sanitizeChmChapterContent(chapter.content);
            if (!contentHtml) emptyCount++;
            chapters.push({ title: chapterTitle, contentHtml: contentHtml });
            totalChapters++;
        }
        volumes.push({ name: volName, chapters: chapters });
    }
    if (!totalChapters) { toast('这本书还没有任何章节，无法导出 CHM', 'warn'); return; }
    
    var fileName = sanitizeFileName(coverTitle) + '.chm';
    
    function buildAndSave(bgBytes, bgPath) {
        var files = [];
        var sections = [];
        var hhc = [];
        var pageNo = 0;
        for (var i = 0; i < volumes.length; i++) {
            var volume = volumes[i];
            var items = [];
            var nodes = [];
            for (var j = 0; j < volume.chapters.length; j++) {
                pageNo++;
                var pagePath = 'ch_' + pageNo + '.html';
                files.push({
                    path: pagePath,
                    data: buildChmChapterPage({
                        bookTitle: bookTitle,
                        volumeName: volume.name,
                        title: volume.chapters[j].title,
                        contentHtml: volume.chapters[j].contentHtml
                    })
                });
                items.push({ title: volume.chapters[j].title, path: pagePath });
                nodes.push({ title: volume.chapters[j].title, path: pagePath, children: [] });
            }
            sections.push({ name: volume.name, items: items });
            hhc.push({ title: volume.name, path: '', children: nodes });
        }
        files.unshift({
            path: 'index.html',
            data: buildChmIndexPage({
                bookTitle: bookTitle,
                coverTitle: coverTitle,
                columns: columns,
                sections: sections,
                totalChapters: totalChapters,
                bgPath: bgPath || ''
            })
        });
        if (bgBytes && bgPath) files.push({ path: bgPath, data: bgBytes });
        
        var bin = null;
        try {
            bin = window.WpsChmWriter.build(files, {
                title: coverTitle,
                defaultPage: 'index.html',
                hhc: hhc
            });
        } catch (err) {
            toast('CHM 生成失败：' + ((err && err.message) || err), 'error');
            return;
        }
        if (!bin || !bin.length) { toast('CHM 生成失败：写入器返回空数据', 'error'); return; }
        
        if (untitledCount || emptyCount) {
            var notes = [];
            if (untitledCount) notes.push(untitledCount + ' 个章节无标题（已按序编号）');
            if (emptyCount) notes.push(emptyCount + ' 个章节无正文（已写占位段落）');
            toast('CHM 提示：' + notes.join('，'), 'warn');
        }
        
        saveChmFile(fileName, bin, function(err, result) {
            if (err) { toast('CHM 保存失败：' + ((err && err.message) || err), 'error'); return; }
            if (result && result.canceled) { toast('已取消保存 CHM', 'warn'); return; }
            toast('已导出 CHM：' + fileName);
        });
    }
    
    var bgFile = config.bgFile || null;
    if (!bgFile) { buildAndSave(null, ''); return; }
    readImageFileAsBytes(bgFile, function(err, bytes) {
        if (err) { toast('读取首页背景图片失败：' + ((err && err.message) || err), 'error'); return; }
        if (!bytes || !bytes.length) { toast('首页背景图片内容为空，已改用纯色背景', 'warn'); buildAndSave(null, ''); return; }
        buildAndSave(bytes, 'images/bg.' + chmImageExtension(bgFile));
    });
}

// 导出当前章节（支持 TXT 和 DOCX）
function exportChapter(format) {
    if (typeof getCurrentChapter !== 'function') { 
        alert('请先打开一本书籍'); 
        return; 
    }
    var ch = getCurrentChapter();
    if (!ch) { 
        alert('没有找到当前章节'); 
        return; 
    }
    var book = getCurrentBook();
    var vol = getCurrentVolume();
    var content = ch.content || '';
    
    if (format === 'docx') {
        exportToDocxLocal(content, book.title, vol.name, ch.title);
        return;
    }
    
    // TXT 格式
    var textContent = content.replace(/<[^>]*>/g, '');
    var header = '【' + book.title + '】\n';
    header += '分卷：' + vol.name + '\n';
    header += '章节：' + ch.title + '\n';
    header += '导出时间：' + new Date().toLocaleString() + '\n';
    header += '='.repeat(50) + '\n\n';
    var fullContent = header + textContent;
    
    var fileName = (book ? book.title + '_' : '') + (vol ? vol.name + '_' : '') + (ch.title || '章节') + '.txt';
    fileName = fileName.replace(/[\\/:*?"<>|]/g, '_');
    
    // 使用 Electron 保存文件
    if (window.electron && window.electron.saveFile) {
        window.electron.saveFile(fileName, fullContent, 'txt').then(function(result) {
            if (result.success) {
                alert('导出成功：' + result.filePath);
            } else if (!result.canceled) {
                alert('导出失败');
            }
        });
    } else {
        // 降级方案：浏览器下载
        var blob = new Blob([fullContent], { type: 'text/plain;charset=utf-8' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url; 
        a.download = fileName; 
        a.click();
        URL.revokeObjectURL(url);
        alert('导出成功：' + fileName);
    }
}

// 检查 JSZip 是否可用
function isJSZipAvailable() {
    return typeof JSZip !== 'undefined';
}

// 导出全书（支持 TXT 压缩包和 DOCX 文件夹结构）
function exportBookWithStructure(format) {
    var book = typeof getCurrentBook === 'function' ? getCurrentBook() : null;
    if (!book) { 
        alert('请先打开一本书籍'); 
        return; 
    }
    if (!book.volumes || book.volumes.length === 0) { 
        alert('没有找到分卷和章节'); 
        return; 
    }
    
    if (format === 'docx') {
        // DOCX 格式：导出为文件夹结构的 ZIP 压缩包
        exportBookToDocxFolderStructure(book);
        return;
    }
    
    // TXT 格式：创建 ZIP 压缩包
    if (!isJSZipAvailable()) {
        alert('JSZip 库未加载，请确保 jszip.min.js 文件存在于项目根目录');
        return;
    }
    
    var zip = new JSZip();
    var bookName = sanitizeFileName(book.title);
    
    for (var v = 0; v < book.volumes.length; v++) {
        var vol = book.volumes[v];
        var volName = sanitizeFileName(vol.name);
        for (var c = 0; c < vol.chapters.length; c++) {
            var ch = vol.chapters[c];
            var chName = sanitizeFileName(ch.title);
            var content = ch.content || '';
            var textContent = content.replace(/<[^>]*>/g, '');
            var header = '【' + book.title + '】\n';
            header += '分卷：' + vol.name + '\n';
            header += '章节：' + ch.title + '\n';
            header += '='.repeat(50) + '\n\n';
            var fullContent = header + textContent;
            zip.file(bookName + '/' + volName + '/' + chName + '.txt', fullContent);
        }
    }
    
    zip.generateAsync({ type: 'blob' }).then(function(blob) {
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = bookName + '.zip';
        a.click();
        URL.revokeObjectURL(url);
        alert('全书导出成功！共 ' + countTotalChapters(book) + ' 章');
    }).catch(function(err) { 
        alert('导出失败：' + err.message); 
    });
}

// 导出全书为 DOCX 文件夹结构（每个章节独立一个 .docx 文件）
function exportBookToDocxFolderStructure(book) {
    if (!isJSZipAvailable()) {
        alert('JSZip 库未加载，请确保 jszip.min.js 文件存在于项目根目录');
        return;
    }
    
    var zip = new JSZip();
    var bookName = sanitizeFileName(book.title);
    var totalChapters = 0;
    
    for (var v = 0; v < book.volumes.length; v++) {
        var vol = book.volumes[v];
        var volName = sanitizeFileName(vol.name);
        
        for (var c = 0; c < vol.chapters.length; c++) {
            var ch = vol.chapters[c];
            var chName = sanitizeFileName(ch.title);
            var content = ch.content || '';
            
            // 为每个章节生成单独的 DOCX 文件
            var docxContent = generateSingleChapterDocx(book.title, vol.name, ch.title, content);
            
            // 按照「书名/分卷/章节.docx」的路径存储
            var filePath = bookName + '/' + volName + '/' + chName + '.docx';
            zip.file(filePath, docxContent);
            totalChapters++;
        }
    }
    
    // 如果没有任何章节，提示错误
    if (totalChapters === 0) {
        alert('没有找到任何章节内容');
        return;
    }
    
    zip.generateAsync({ type: 'blob' }).then(function(blob) {
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = bookName + '_全书.zip';
        a.click();
        URL.revokeObjectURL(url);
        alert('DOCX 全书导出成功！共 ' + totalChapters + ' 个章节文件\n\n保存为 ZIP 压缩包，解压后即可看到按「书名/分卷/章节」组织的 DOCX 文件');
    }).catch(function(err) { 
        alert('导出失败：' + err.message); 
    });
}

// 生成单个章节的 DOCX 文件内容（返回 Blob）
function generateSingleChapterDocx(bookTitle, volName, chapterTitle, content) {
    // 提取纯文本：先把块级结束标签和 <br> 转成换行，否则 detached 元素的 innerText 可能没有分段
    var tempDiv = document.createElement('div');
    tempDiv.innerHTML = String(content || '')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/(p|div|h[1-6]|li|blockquote|tr)>/gi, '\n');
    var textContent = tempDiv.textContent || tempDiv.innerText || '';
    
    // 处理段落
    var paragraphs = textContent.split(/\n+/);
    var paraXml = '';
    for (var i = 0; i < paragraphs.length; i++) {
        var paraText = paragraphs[i].trim();
        if (paraText === '') continue;
        // 转义 XML 特殊字符
        paraText = paraText.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        // 首行缩进2字符
        paraXml += '<w:p><w:pPr><w:ind w:firstLine="480"/></w:pPr><w:r><w:t>' + paraText + '</w:t></w:r></w:p>';
    }
    
    // 构建 DOCX 的 XML 结构
    var docXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">\n' +
        '<w:body>\n' +
        // 书籍标题
        '<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="48"/></w:rPr><w:t>' + escapeXml(bookTitle) + '</w:t></w:r></w:p>' +
        // 分卷和章节标题
        '<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="32"/></w:rPr><w:t>' + escapeXml(volName) + '</w:t></w:r></w:p>' +
        '<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="28"/></w:rPr><w:t>' + escapeXml(chapterTitle) + '</w:t></w:r></w:p>' +
        '<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:t>导出时间：' + new Date().toLocaleString() + '</w:t></w:r></w:p>' +
        '<w:p><w:r><w:t/></w:r></w:p>' +
        paraXml +
        '</w:body>\n' +
        '</w:document>';
    
    // 创建 ZIP 对象并生成 DOCX
    var zip = new JSZip();
    
    // 添加 [Content_Types].xml
    zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/></Types>');
    
    // 添加 _rels/.rels
    var relsXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>';
    zip.folder('_rels').file('.rels', relsXml);
    
    // 添加 word/_rels/document.xml.rels
    var docRelsXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>';
    zip.folder('word').folder('_rels').file('document.xml.rels', docRelsXml);
    
    // 添加 word/document.xml
    zip.folder('word').file('document.xml', docXml);
    
    // 返回 ZIP 生成的 Blob（作为 DOCX 文件）
    return zip.generateAsync({ type: 'blob' });
}

// 原有的单个章节 DOCX 导出（保持兼容）
function exportToDocxLocal(content, bookTitle, volName, chapterTitle) {
    if (!isJSZipAvailable()) {
        alert('JSZip 库未加载，请确保 jszip.min.js 文件存在于项目根目录');
        return;
    }
    
    generateSingleChapterDocx(bookTitle, volName, chapterTitle, content).then(function(blob) {
        var fileName = sanitizeFileName(bookTitle + '_' + volName + '_' + chapterTitle) + '.docx';
        
        if (window.electron && window.electron.saveFile) {
            // 将 Blob 转换为 base64
            var reader = new FileReader();
            reader.onload = function() {
                var base64 = reader.result.split(',')[1];
                window.electron.saveFile(fileName, base64, 'docx').then(function(result) {
                    if (result.success) {
                        alert('导出成功：' + result.filePath);
                    } else if (!result.canceled) {
                        alert('导出失败');
                    }
                });
            };
            reader.readAsDataURL(blob);
        } else {
            var url = URL.createObjectURL(blob);
            var a = document.createElement('a');
            a.href = url;
            a.download = fileName;
            a.click();
            URL.revokeObjectURL(url);
            alert('导出成功：' + fileName);
        }
    }).catch(function(err) {
        alert('导出失败：' + err.message);
    });
}

// 原有的合并版全书 DOCX 导出（如果需要保留，可以注释掉，或者重命名）
function exportBookToDocxLocal(book) {
    // 这个函数现在被 exportBookToDocxFolderStructure 替代
    // 如果不需要可以删除，或者保留作为备用
    exportBookToDocxFolderStructure(book);
}

// 创建 DOCX ZIP 文件（核心函数）
function createDocxZip(docXmlContent, fileName) {
    if (!isJSZipAvailable()) {
        alert('JSZip 库未加载，请确保 jszip.min.js 文件存在于项目根目录');
        return;
    }
    
    var zip = new JSZip();
    
    // 添加 [Content_Types].xml
    zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/></Types>');
    
    // 添加 _rels/.rels
    var relsXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>';
    zip.folder('_rels').file('.rels', relsXml);
    
    // 添加 word/_rels/document.xml.rels
    var docRelsXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>';
    zip.folder('word').folder('_rels').file('document.xml.rels', docRelsXml);
    
    // 添加 word/document.xml
    zip.folder('word').file('document.xml', docXmlContent);
    
    // 生成并下载
    zip.generateAsync({ type: 'base64' }).then(function(base64Data) {
        var finalFileName = fileName || 'document.docx';
        
        if (window.electron && window.electron.saveFile) {
            window.electron.saveFile(finalFileName, base64Data, 'docx').then(function(result) {
                if (result.success) {
                    alert('导出成功：' + result.filePath);
                } else if (!result.canceled) {
                    alert('导出失败');
                }
            });
        } else {
            // 降级方案：浏览器下载
            var blob = base64ToBlob(base64Data, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
            var url = URL.createObjectURL(blob);
            var a = document.createElement('a');
            a.href = url; 
            a.download = finalFileName; 
            a.click();
            URL.revokeObjectURL(url);
            alert('导出成功：' + finalFileName);
        }
    }).catch(function(err) {
        alert('导出失败：' + err.message);
    });
}

// base64 转 Blob
function base64ToBlob(base64, mime) {
    var byteCharacters = atob(base64);
    var byteNumbers = new Array(byteCharacters.length);
    for (var i = 0; i < byteCharacters.length; i++) {
        byteNumbers[i] = byteCharacters.charCodeAt(i);
    }
    var byteArray = new Uint8Array(byteNumbers);
    return new Blob([byteArray], { type: mime });
}

// 转义 XML 特殊字符
function escapeXml(str) {
    if (!str) return '';
    return str.replace(/&/g, '&amp;')
              .replace(/</g, '&lt;')
              .replace(/>/g, '&gt;')
              .replace(/"/g, '&quot;')
              .replace(/'/g, '&apos;');
}

// 清理文件名
function sanitizeFileName(name) {
    if (!name) return '未命名';
    return name.replace(/[\\/:*?"<>|]/g, '_').replace(/\s+$/g, '');
}

// 统计全书章节总数
function countTotalChapters(book) {
    var count = 0;
    if (book && book.volumes) {
        for (var v = 0; v < book.volumes.length; v++) {
            var vol = book.volumes[v];
            if (vol && vol.chapters) {
                count += vol.chapters.length;
            }
        }
    }
    return count;
}

// ========== 闭关面板 ==========
function openSeclusionPanel() {
    var panel = document.getElementById('seclusionSlidePanel');
    if (panel) { panel.remove(); return; }

    var mainToolbar = document.getElementById('mainToolbar');
    var toolbarRect = mainToolbar && mainToolbar.classList.contains('visible')
        ? mainToolbar.getBoundingClientRect() : null;
    var topPos = toolbarRect && toolbarRect.height > 0 ? Math.round(toolbarRect.bottom) : 80;

    var html = '<div id="seclusionSlidePanel" style="position: fixed; right: 0; top: ' + topPos + 'px; width: 340px; height: calc(100vh - ' + topPos + 'px); background: var(--panel-bg, rgba(255, 255, 255, 0.95)); backdrop-filter: blur(8px); border-radius: 0px; z-index: 1000; display: flex; flex-direction: column; animation: wpsSlideInRight 0.24s ease-out;">' +
        '<div class="right-slide-panel-header" style="padding: 16px; border-bottom: 1px solid var(--border-color, rgba(0,0,0,0.1)); display: flex; justify-content: space-between; align-items: center;"><h3 style="margin:0;">闭关修炼</h3><button class="right-slide-panel-close" style="background:none; border:none; font-size:20px; cursor:pointer; color: var(--text-color, #333);">✕</button></div>' +
        '<div class="right-slide-panel-content" style="flex:1; overflow-y:auto; padding: 20px;">' +
        '<label style="display:block; margin-bottom:8px;">🎯 目标字数：</label><input type="number" id="seclusionGoal" value="3000" min="1" style="width:100%; margin-bottom:16px; padding:8px; border-radius:6px; border:1px solid #ddd;">' +
        '<label style="display:block; margin-bottom:8px;">⏱️ 自动出关时间：</label>' +
        '<div style="display:flex; gap:8px; margin-bottom:16px;">' +
        '<input type="number" id="seclusionTimeout" value="60" min="0" style="flex:1; padding:8px; border-radius:6px; border:1px solid #ddd;">' +
        '<select id="seclusionTimeoutUnit" style="width:96px; padding:8px; border-radius:6px; border:1px solid #ddd;"><option value="minute" selected>分钟</option><option value="hour">小时</option></select>' +
        '</div>' +
        '<div style="font-size:12px; color:#888; margin-bottom:16px; line-height:1.6;">💡 闭关 = 全屏专注：软件内不能关闭窗口，先点右下角「结束闭关」才退得出去（任务管理器/关机不受限制）。时间填 0 表示不限时。</div>' +
        '<button id="startSeclusionBtn" class="btn-primary" style="width:100%; padding:10px; margin-top:4px; background:#9b784e; color:white; border:none; border-radius:8px; cursor:pointer;">开始闭关</button>' +
        '<button id="stopSeclusionBtn" class="btn-danger" style="width:100%; padding:10px; margin-top:8px; background:#dc3545; color:white; border:none; border-radius:8px; cursor:pointer; display:none;">结束闭关</button></div></div>';

    document.body.insertAdjacentHTML('beforeend', html);
    var panelEl = document.getElementById('seclusionSlidePanel');
    panelEl.querySelector('.right-slide-panel-close').onclick = function () { panelEl.remove(); };
    panelEl.querySelector('#startSeclusionBtn').onclick = function () { startSeclusion(); panelEl.remove(); };
    panelEl.querySelector('#stopSeclusionBtn').onclick = function () { endSeclusion(false); panelEl.remove(); };
}

var seclusionActive = false, seclusionTimer = null, seclusionCheckInterval = null;
var seclusionStartWords = 0, seclusionGoalWords = 0, seclusionDeadline = 0;

function seclusionTimestamp() {
    return Date.now();
}

function startSeclusion() {
    var goalInput = document.getElementById('seclusionGoal');
    var timeoutInput = document.getElementById('seclusionTimeout');
    var unitSelect = document.getElementById('seclusionTimeoutUnit');
    var goal = goalInput ? parseInt(goalInput.value, 10) : 3000;
    var timeoutValue = timeoutInput ? parseFloat(timeoutInput.value) : 0;
    var unit = unitSelect ? unitSelect.value : 'minute';
    if (isNaN(goal) || goal <= 0) { wpsToast('请输入有效目标字数', 'error'); return; }
    if (isNaN(timeoutValue) || timeoutValue < 0) timeoutValue = 0;

    seclusionActive = true;
    seclusionGoalWords = goal;
    seclusionStartWords = getCurrentWordCount();
    var timeoutMs = timeoutValue * (unit === 'hour' ? 3600000 : 60000);
    seclusionDeadline = timeoutMs > 0 ? seclusionTimestamp() + timeoutMs : 0;

    // 全屏 + 软件内禁止退出（主进程拦截 close）
    if (window.electron && window.electron.setSeclusion) {
        window.electron.setSeclusion(true);
    }
    if (window.electron && window.electron.onSeclusionBlocked) {
        window.electron.onSeclusionBlocked(function () {
            wpsToast('闭关中不能关闭窗口，请先点「结束闭关」', 'warn');
        });
    }

    renderSeclusionHud();

    if (seclusionTimer) clearTimeout(seclusionTimer);
    if (seclusionCheckInterval) clearInterval(seclusionCheckInterval);
    seclusionCheckInterval = setInterval(function () {
        if (!seclusionActive) { clearInterval(seclusionCheckInterval); return; }
        var written = getCurrentWordCount() - seclusionStartWords;
        var percent = Math.min(100, Math.max(0, written / seclusionGoalWords * 100));
        var fill = document.getElementById('seclusionHudFill');
        var countEl = document.getElementById('seclusionHudCount');
        var leftEl = document.getElementById('seclusionHudLeft');
        if (fill) fill.style.width = percent + '%';
        if (countEl) countEl.textContent = written + ' / ' + seclusionGoalWords + ' 字';
        if (leftEl) {
            if (seclusionDeadline) {
                var remain = Math.max(0, seclusionDeadline - seclusionTimestamp());
                var totalSec = Math.floor(remain / 1000);
                var hh = Math.floor(totalSec / 3600);
                var mm = Math.floor((totalSec % 3600) / 60);
                var ss = totalSec % 60;
                leftEl.textContent = '剩余 ' + (hh > 0 ? hh + ' 时 ' : '') + mm + ' 分 ' + ss + ' 秒';
            } else {
                leftEl.textContent = '不限时';
            }
        }
        if (written >= seclusionGoalWords) {
            endSeclusion(true);
            wpsToast('恭喜！闭关目标已完成 ' + written + ' 字');
        } else if (seclusionDeadline && seclusionTimestamp() >= seclusionDeadline) {
            endSeclusion(false);
            wpsToast('时间到，已自动出关');
        }
    }, 1000);

    wpsToast('闭关开始：全屏专注中，先在右下角点「结束闭关」才能退出');
}

function renderSeclusionHud() {
    var old = document.getElementById('seclusionHud');
    if (old) old.remove();

    // 闭关提示放在底部状态栏里（稿费右边），不再用悬浮卡片挡住正文
    var hud = document.createElement('span');
    hud.id = 'seclusionHud';
    hud.style.cssText = 'display:inline-flex;align-items:center;gap:8px;padding:2px 10px;border-radius:999px;' +
        'background:rgba(155,120,78,0.14);color:#8a6a3a;font-size:12px;white-space:nowrap;line-height:1.8;';
    hud.innerHTML =
        '<strong style="font-size:12px;">闭关中</strong>' +
        '<span id="seclusionHudCount">0 / ' + seclusionGoalWords + ' 字</span>' +
        '<span id="seclusionHudLeft" style="opacity:.8;">不限时</span>' +
        '<span style="display:inline-block;width:56px;height:4px;background:rgba(0,0,0,0.12);border-radius:999px;overflow:hidden;">' +
        '<span id="seclusionHudFill" style="display:block;height:100%;width:0%;background:#6f9f57;border-radius:999px;transition:width .3s ease;"></span></span>' +
        '<button id="seclusionHudStop" type="button" style="border:none;background:#dc3545;color:#fff;border-radius:999px;padding:1px 10px;font-size:11px;cursor:pointer;">结束闭关</button>';

    var statusRow = document.querySelector('.status-bar > div');
    if (statusRow) {
        statusRow.appendChild(hud);
    } else {
        // 没打开书籍（没有状态栏）时退回右下角悬浮，保证一定看得到
        hud.style.cssText += 'position:fixed;right:24px;bottom:24px;z-index:100002;padding:6px 12px;background:rgba(28,28,32,0.92);color:#fff;box-shadow:0 16px 40px rgba(0,0,0,0.35);';
        hud.querySelector('strong').style.color = '#fff';
        document.body.appendChild(hud);
    }

    var stopBtn = document.getElementById('seclusionHudStop');
    if (stopBtn) stopBtn.onclick = function () { endSeclusion(false); };
}

function endSeclusion(success) {
    seclusionActive = false;
    if (seclusionTimer) { clearTimeout(seclusionTimer); seclusionTimer = null; }
    if (seclusionCheckInterval) { clearInterval(seclusionCheckInterval); seclusionCheckInterval = null; }
    if (window.electron && window.electron.setSeclusion) window.electron.setSeclusion(false);
    var hud = document.getElementById('seclusionHud');
    if (hud) hud.remove();
    var startBtn = document.getElementById('startSeclusionBtn');
    var stopBtn = document.getElementById('stopSeclusionBtn');
    if (startBtn) startBtn.style.display = 'block';
    if (stopBtn) stopBtn.style.display = 'none';
    var progressDiv = document.getElementById('seclusionProgress');
    if (progressDiv) progressDiv.style.display = 'none';
    if (!success) wpsToast('闭关已结束');
}

function getCurrentWordCount() {
    if (typeof getCurrentChapter === 'function') {
        var ch = getCurrentChapter();
        if (ch && ch.content) return ch.content.replace(/<[^>]*>/g, '').length;
    }
    var editor = document.getElementById('editor');
    if (editor) return editor.innerText.length;
    return 0;
}

// ========== 查找替换 - 增强版（支持正则表达式） ==========

// ========== 查找替换 - 增强版（支持正则表达式） ==========

function openFindReplacePanel() {
    var existingWin = document.getElementById('findReplaceFloatWin');
    if (existingWin) { 
        existingWin.style.display = 'flex'; 
        existingWin.style.zIndex = '10000'; 
        return; 
    }
    
    var rightSidebar = document.getElementById('rightSidebar');
    var rightSidebarRect = rightSidebar ? rightSidebar.getBoundingClientRect() : null;
    var leftPos = rightSidebarRect ? (rightSidebarRect.left - 440) : (window.innerWidth - 460);
    var topPos = rightSidebarRect ? (rightSidebarRect.top + 50) : 150;
    
    var win = document.createElement('div');
    win.id = 'findReplaceFloatWin';
    win.style.cssText = 'position: fixed; top: ' + topPos + 'px; left: ' + leftPos + 'px; width: 400px; background: var(--panel-bg, rgba(255, 255, 255, 0.95)); backdrop-filter: blur(8px); border-radius: 0px; box-shadow: 0 8px 28px rgba(0,0,0,0.25); z-index: 10000; overflow: hidden; cursor: move;';
    
    win.innerHTML = `
        <!-- 内容区（带右上角关闭按钮） -->
        <div style="padding: 14px 16px; position: relative;">
            <!-- 右上角关闭按钮 -->
            <button class="find-close-btn" title="关闭查找面板" style="position: absolute; top: 6px; right: 6px; background: none; border: none; font-size: 16px; cursor: pointer; opacity: 0.6; padding: 3px 6px; border-radius: 4px; color: var(--text-color, #666); z-index: 10; transition: opacity 0.2s;">✕</button>
            
            <!-- 查找行 -->
            <div style="margin-bottom: 8px; display: flex; align-items: center; gap: 10px;">
                <label style="font-size: 13px; font-weight: 500; min-width: 36px; color: var(--text-color, #666); flex-shrink: 0;">查找</label>
                <input type="text" id="findTextFloat" placeholder="输入查找词..." style="flex: 1; padding: 6px 10px; border: 1px solid var(--border-color, #ddd); border-radius: 4px; font-size: 13px; background: var(--input-bg, #f8f8f8); color: var(--text-color, #333); outline: none; transition: border-color 0.2s; min-width: 0;">
            </div>
            
            <!-- 替换行 -->
            <div style="margin-bottom: 10px; display: flex; align-items: center; gap: 10px;">
                <label style="font-size: 13px; font-weight: 500; min-width: 36px; color: var(--text-color, #666); flex-shrink: 0;">替换</label>
                <input type="text" id="replaceTextFloat" placeholder="替换词为空时，执行删除" style="flex: 1; padding: 6px 10px; border: 1px solid var(--border-color, #ddd); border-radius: 4px; font-size: 13px; background: var(--input-bg, #f8f8f8); color: var(--text-color, #333); outline: none; transition: border-color 0.2s; min-width: 0;">
            </div>
            
            <!-- 选项行 -->
            <div style="display: flex; gap: 14px; flex-wrap: wrap; align-items: center; margin-bottom: 10px; padding: 6px 0; border-top: 1px solid var(--border-color, rgba(0,0,0,0.05)); border-bottom: 1px solid var(--border-color, rgba(0,0,0,0.05));">
                <label style="display: flex; align-items: center; gap: 4px; font-size: 12px; cursor: pointer; color: var(--text-color, #666);">
                    <input type="checkbox" id="regexCheckbox" style="margin: 0;"> 正则
                </label>
                <label style="display: flex; align-items: center; gap: 4px; font-size: 12px; cursor: pointer; color: var(--text-color, #666);">
                    <input type="checkbox" id="caseSensitiveCheckbox" style="margin: 0;"> 区分大小写
                </label>
                <label style="display: flex; align-items: center; gap: 4px; font-size: 12px; cursor: pointer; color: var(--text-color, #666);">
                    <input type="checkbox" id="wholeWordCheckbox" style="margin: 0;"> 全字匹配
                </label>
                <button id="findHelpBtn" title="正则表达式帮助" style="background: none; border: none; cursor: pointer; font-size: 13px; opacity: 0.4; padding: 2px 6px; border-radius: 4px; margin-left: auto; color: var(--text-color, #666);">❓</button>
            </div>
            
            <!-- 按钮行 -->
            <div style="display: flex; gap: 4px; flex-wrap: wrap; align-items: center;">
                <button id="findCountBtn" style="padding: 3px 10px; font-size: 11px; background: #6c757d; color: white; border: none; border-radius: 3px; cursor: pointer; white-space: nowrap;">📊 统计</button>
                <button id="replaceCurrentBtn" style="padding: 3px 10px; font-size: 11px; background: #6c757d; color: white; border: none; border-radius: 3px; cursor: pointer; white-space: nowrap;">替换</button>
                <button id="replaceChapterBtn" style="padding: 3px 10px; font-size: 11px; background: #6c757d; color: white; border: none; border-radius: 3px; cursor: pointer; white-space: nowrap;">本章替换</button>
                <button id="replaceAllBtn" style="padding: 3px 10px; font-size: 11px; background: #dc3545; color: white; border: none; border-radius: 3px; cursor: pointer; white-space: nowrap;">全书替换</button>
            </div>
            
            <!-- 搜索结果区域 -->
            <div id="searchResultArea" style="margin-top: 10px; padding: 8px 10px; background: var(--result-bg, #f8f8f8); border-radius: 4px; display: none; max-height: 180px; overflow-y: auto; font-size: 12px; white-space: pre-wrap; word-break: break-all; color: var(--text-color, #666); border: 1px solid var(--border-color, rgba(0,0,0,0.05));"></div>
            
            <!-- 正则表达式帮助 -->
            <div id="regexHelpArea" style="margin-top: 8px; padding: 8px 10px; background: rgba(155,120,78,0.06); border-radius: 4px; display: none; font-size: 11px; color: #666; max-height: 130px; overflow-y: auto; border: 1px solid rgba(155,120,78,0.1);">
                <div style="font-weight: 600; color: #9b784e; margin-bottom: 4px; font-size: 12px;">📖 正则表达式语法</div>
                <div style="display: grid; grid-template-columns: 1fr 2fr; gap: 2px 10px; font-size: 11px;">
                    <span><code style="background: rgba(0,0,0,0.05); padding: 1px 5px; border-radius: 2px; font-size: 11px;">.</code></span>
                    <span>匹配任意字符</span>
                    <span><code style="background: rgba(0,0,0,0.05); padding: 1px 5px; border-radius: 2px; font-size: 11px;">*</code></span>
                    <span>零次或多次</span>
                    <span><code style="background: rgba(0,0,0,0.05); padding: 1px 5px; border-radius: 2px; font-size: 11px;">+</code></span>
                    <span>一次或多次</span>
                    <span><code style="background: rgba(0,0,0,0.05); padding: 1px 5px; border-radius: 2px; font-size: 11px;">?</code></span>
                    <span>零次或一次</span>
                    <span><code style="background: rgba(0,0,0,0.05); padding: 1px 5px; border-radius: 2px; font-size: 11px;">\d</code></span>
                    <span>数字 [0-9]</span>
                    <span><code style="background: rgba(0,0,0,0.05); padding: 1px 5px; border-radius: 2px; font-size: 11px;">\w</code></span>
                    <span>字母数字下划线</span>
                    <span><code style="background: rgba(0,0,0,0.05); padding: 1px 5px; border-radius: 2px; font-size: 11px;">\s</code></span>
                    <span>空白字符</span>
                    <span><code style="background: rgba(0,0,0,0.05); padding: 1px 5px; border-radius: 2px; font-size: 11px;">[abc]</code></span>
                    <span>匹配 a/b/c</span>
                    <span><code style="background: rgba(0,0,0,0.05); padding: 1px 5px; border-radius: 2px; font-size: 11px;">$1</code></span>
                    <span>替换引用捕获组</span>
                </div>
            </div>
        </div>
    `;
    document.body.appendChild(win);
    
    // ===== 拖拽功能 =====
    var isDragging = false;
    var offsetX = 0;
    var offsetY = 0;
    
    win.addEventListener('mousedown', function(e) {
        // 如果点击的是按钮（含图标 span）或输入框，不触发拖拽
        if ((e.target.closest && e.target.closest('button, input, label, select')) ||
            e.target.tagName === 'BUTTON' || e.target.tagName === 'INPUT' || e.target.tagName === 'LABEL' || e.target.tagName === 'SELECT') {
            return;
        }
        isDragging = true;
        var rect = win.getBoundingClientRect();
        offsetX = e.clientX - rect.left;
        offsetY = e.clientY - rect.top;
        win.style.cursor = 'grabbing';
        win.style.transition = 'none';
        e.preventDefault();
    });
    
    document.addEventListener('mousemove', function(e) {
        if (!isDragging) return;
        var newLeft = e.clientX - offsetX;
        var newTop = e.clientY - offsetY;
        newLeft = Math.max(0, Math.min(newLeft, window.innerWidth - win.offsetWidth));
        newTop = Math.max(0, Math.min(newTop, window.innerHeight - win.offsetHeight));
        win.style.left = newLeft + 'px';
        win.style.top = newTop + 'px';
    });
    
    document.addEventListener('mouseup', function() {
        if (isDragging) {
            isDragging = false;
            win.style.cursor = 'move';
        }
    });
    
    // 鼠标移入时显示可拖动光标
    win.addEventListener('mouseenter', function() {
        win.style.cursor = 'move';
    });
    
    // 关闭按钮
    win.querySelector('.find-close-btn').onclick = function() { 
        win.style.display = 'none'; 
    };
    
    // 正则表达式帮助按钮
    document.getElementById('findHelpBtn').onclick = function() {
        var helpArea = document.getElementById('regexHelpArea');
        if (helpArea.style.display === 'block') {
            helpArea.style.display = 'none';
        } else {
            helpArea.style.display = 'block';
        }
    };
    
    // 获取搜索选项
    function getSearchOptions() {
        return {
            regex: document.getElementById('regexCheckbox').checked,
            caseSensitive: document.getElementById('caseSensitiveCheckbox').checked,
            wholeWord: document.getElementById('wholeWordCheckbox').checked
        };
    }
    
    // 构建正则表达式
    function buildRegex(findText, options) {
        if (!findText) return null;
        var pattern = findText;
        if (!options.regex) {
            pattern = pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        }
        if (options.wholeWord) {
            pattern = '\\b' + pattern + '\\b';
        }
        var flags = 'g';
        if (!options.caseSensitive) {
            flags += 'i';
        }
        try {
            return new RegExp(pattern, flags);
        } catch(e) {
            return null;
        }
    }
    
    // 统计匹配数量
    function countMatches(text, findText, options) {
        if (!findText || !text) return 0;
        var regex = buildRegex(findText, options);
        if (!regex) return 0;
        var matches = text.match(regex);
        return matches ? matches.length : 0;
    }
    
    // 统计按钮
    document.getElementById('findCountBtn').onclick = function() {
        var findText = document.getElementById('findTextFloat').value;
        var editor = document.getElementById('editor');
        if (!editor || !findText) {
            alert('请输入查找内容');
            return;
        }
        var options = getSearchOptions();
        var content = editor.innerHTML;
        var tempDiv = document.createElement('div');
        tempDiv.innerHTML = content;
        var textContent = tempDiv.innerText;
        
        var count = countMatches(textContent, findText, options);
        var resultArea = document.getElementById('searchResultArea');
        resultArea.style.display = 'block';
        
        if (count === 0) {
            resultArea.innerHTML = '❌ 未找到匹配内容';
            resultArea.style.color = '#dc3545';
        } else {
            var regex = buildRegex(findText, options);
            if (regex) {
                var matches = textContent.match(regex);
                var preview = '✅ 找到 <strong>' + count + '</strong> 处匹配';
                if (matches && matches.length > 0) {
                    preview += '<br><br><span style="font-size:11px;color:#888;">匹配示例：</span><br>';
                    var shown = 0;
                    var matchIterator = textContent.matchAll(regex);
                    for (var m of matchIterator) {
                        if (shown >= 3) break;
                        var idx = m.index;
                        var start = Math.max(0, idx - 20);
                        var end = Math.min(textContent.length, idx + m[0].length + 20);
                        var context = textContent.substring(start, end);
                        if (start > 0) context = '...' + context;
                        if (end < textContent.length) context = context + '...';
                        var highlighted = context.replace(regex, function(match) {
                            return '<mark style="background:#ffeb3b;padding:0 4px;border-radius:2px;">' + match + '</mark>';
                        });
                        preview += '<div style="font-size:11px;color:#666;margin:2px 0;padding:2px 6px;background:rgba(0,0,0,0.03);border-radius:3px;">' + highlighted + '</div>';
                        shown++;
                    }
                }
                resultArea.innerHTML = preview;
                resultArea.style.color = 'var(--text-color, #333)';
            }
        }
    };
    
    // 替换当前（单个替换）
    document.getElementById('replaceCurrentBtn').onclick = function() {
        var findText = document.getElementById('findTextFloat').value;
        var replaceText = document.getElementById('replaceTextFloat').value;
        var editor = document.getElementById('editor');
        if (!editor || !findText) { alert('请输入查找内容'); return; }
        var options = getSearchOptions();
        var content = editor.innerHTML;
        var tempDiv = document.createElement('div');
        tempDiv.innerHTML = content;
        var textContent = tempDiv.innerText;
        
        var regex = buildRegex(findText, options);
        if (!regex) { alert('正则表达式无效'); return; }
        
        if (regex.test(textContent)) {
            var match = regex.exec(textContent);
            if (match) {
                var newContent = textContent.replace(regex, replaceText);
                var formattedHtml = newContent.replace(/\n/g, '<br>');
                formattedHtml = '<p>' + formattedHtml.replace(/<br><br>/g, '</p><p>') + '</p>';
                formattedHtml = formattedHtml.replace(/<p><\/p>/g, '');
                editor.innerHTML = formattedHtml;
                if (typeof saveCurrentChapter === 'function') saveCurrentChapter();
                var resultArea = document.getElementById('searchResultArea');
                resultArea.style.display = 'block';
                resultArea.innerHTML = '✅ 已替换 1 处';
                resultArea.style.color = '#28a745';
            }
        } else {
            alert('未找到匹配内容');
        }
    };
    
    // 本章替换
    document.getElementById('replaceChapterBtn').onclick = function() {
        var findText = document.getElementById('findTextFloat').value;
        var replaceText = document.getElementById('replaceTextFloat').value;
        var editor = document.getElementById('editor');
        if (!editor || !findText) { alert('请输入查找内容'); return; }
        var options = getSearchOptions();
        var content = editor.innerHTML;
        var tempDiv = document.createElement('div');
        tempDiv.innerHTML = content;
        var textContent = tempDiv.innerText;
        
        var regex = buildRegex(findText, options);
        if (!regex) { alert('正则表达式无效'); return; }
        
        var matches = textContent.match(regex);
        var count = matches ? matches.length : 0;
        if (count > 0) {
            var newContent = textContent.replace(regex, replaceText);
            var formattedHtml = newContent.replace(/\n/g, '<br>');
            formattedHtml = '<p>' + formattedHtml.replace(/<br><br>/g, '</p><p>') + '</p>';
            formattedHtml = formattedHtml.replace(/<p><\/p>/g, '');
            editor.innerHTML = formattedHtml;
            if (typeof saveCurrentChapter === 'function') saveCurrentChapter();
            var resultArea = document.getElementById('searchResultArea');
            resultArea.style.display = 'block';
            resultArea.innerHTML = '✅ 已替换 ' + count + ' 处';
            resultArea.style.color = '#28a745';
        } else {
            alert('未找到匹配内容');
        }
    };
    
    // 全书替换
    document.getElementById('replaceAllBtn').onclick = function() {
        var findText = document.getElementById('findTextFloat').value;
        var replaceText = document.getElementById('replaceTextFloat').value;
        if (!findText) { alert('请输入查找内容'); return; }
        var options = getSearchOptions();
        var regex = buildRegex(findText, options);
        if (!regex) { alert('正则表达式无效'); return; }
        
        var totalCount = 0;
        var bookList = books;
        for (var i = 0; i < bookList.length; i++) {
            var book = bookList[i];
            if (book.volumes) {
                for (var j = 0; j < book.volumes.length; j++) {
                    var vol = book.volumes[j];
                    if (vol.chapters) {
                        for (var k = 0; k < vol.chapters.length; k++) {
                            var ch = vol.chapters[k];
                            if (ch.content) {
                                var tempDiv = document.createElement('div');
                                tempDiv.innerHTML = ch.content;
                                var textContent = tempDiv.innerText;
                                var matches = textContent.match(regex);
                                if (matches && matches.length > 0) {
                                    var newContent = textContent.replace(regex, replaceText);
                                    var formattedHtml = newContent.replace(/\n/g, '<br>');
                                    formattedHtml = '<p>' + formattedHtml.replace(/<br><br>/g, '</p><p>') + '</p>';
                                    formattedHtml = formattedHtml.replace(/<p><\/p>/g, '');
                                    ch.content = formattedHtml;
                                    totalCount += matches.length;
                                }
                            }
                        }
                    }
                }
            }
        }
        
        if (totalCount > 0) {
            if (typeof saveAllData === 'function') saveAllData();
            if (typeof renderCurrentChapter === 'function') renderCurrentChapter();
            if (typeof updateWordCount === 'function') updateWordCount();
            var resultArea = document.getElementById('searchResultArea');
            resultArea.style.display = 'block';
            resultArea.innerHTML = '✅ 全书已替换 ' + totalCount + ' 处';
            resultArea.style.color = '#28a745';
            alert('全书已替换 ' + totalCount + ' 处');
        } else {
            alert('未找到匹配内容');
        }
    };
    
    // 快捷键：Ctrl+Enter 执行查找统计
    document.getElementById('findTextFloat').addEventListener('keydown', function(e) {
        if (e.key === 'Enter') {
            e.preventDefault();
            document.getElementById('findCountBtn').click();
        }
    });
    
    // 切换正则表达式时，自动显示帮助
    document.getElementById('regexCheckbox').addEventListener('change', function() {
        var helpArea = document.getElementById('regexHelpArea');
        if (this.checked) {
            helpArea.style.display = 'block';
        } else {
            helpArea.style.display = 'none';
        }
    });
    
    // 输入框聚焦时边框高亮
    win.querySelectorAll('input[type="text"]').forEach(function(input) {
        input.addEventListener('focus', function() {
            this.style.borderColor = '#9b784e';
        });
        input.addEventListener('blur', function() {
            this.style.borderColor = 'var(--border-color, #ddd)';
        });
    });
    
    win.style.display = 'flex';
}

// ========== 双栏模式 ==========
function toggleDualMode() {
    var editor = document.getElementById('editor');
    if (!editor) { alert('请先打开一本书籍'); return; }
    var editorContainer = editor.parentElement;
    var existingDual = document.getElementById('dualEditorContainer');
    if (existingDual) { existingDual.remove(); editor.style.display = 'block'; return; }
    
    var originalContent = editor.innerHTML;
    var currentFontSize = editor.style.fontSize || localStorage.getItem('editor_font_size') + 'px' || '14px';
    var currentLineHeight = editor.style.lineHeight || localStorage.getItem('editor_line_height') || '1.8';
    var currentFontFamily = editor.style.fontFamily || localStorage.getItem('editor_font_family') || 'system-ui';
    editor.style.display = 'none';
    
    var dualHtml = '<div id="dualEditorContainer" style="display:flex; flex:1; height:100%; width:100%; position:relative;">' +
        '<div id="dualLeft" contenteditable="true" style="flex:1; overflow:auto; padding:16px; outline:none; line-height:' + currentLineHeight + '; font-size:' + currentFontSize + '; font-family:' + currentFontFamily + '; background: var(--panel-bg, rgba(255,255,255,0.9)); color: var(--text-color, #333);">' + originalContent + '</div>' +
        '<div id="dualResizeHandle" style="width:4px; cursor:col-resize; background:rgba(0,122,255,0.3);"></div>' +
        '<div id="dualRight" contenteditable="true" style="flex:1; overflow:auto; padding:16px; outline:none; line-height:1.4; font-size:13px; font-family:system-ui; background: var(--panel-bg, rgba(255,255,255,0.9)); color: var(--text-color, #333);">' + originalContent + '</div>' +
        '<button id="exitDualBtn" style="position:absolute; bottom:16px; right:16px; padding:6px 12px; background:#dc3545; color:white; border:none; border-radius:16px; cursor:pointer; z-index:10;">退出</button></div>';
    editorContainer.insertAdjacentHTML('beforeend', dualHtml);
    
    var leftArea = document.getElementById('dualLeft'), rightArea = document.getElementById('dualRight');
    var resizeHandle = document.getElementById('dualResizeHandle'), isResizing = false, startX = 0, startLeftWidth = 0, containerWidth = 0;
    resizeHandle.addEventListener('mousedown', function(e) {
        e.preventDefault(); isResizing = true; startX = e.clientX; startLeftWidth = leftArea.getBoundingClientRect().width;
        containerWidth = leftArea.parentElement.clientWidth; document.body.style.cursor = 'col-resize'; document.body.style.userSelect = 'none';
    });
    document.addEventListener('mousemove', function(e) {
        if (!isResizing) return;
        var deltaX = e.clientX - startX, newLeftWidth = startLeftWidth + deltaX, percent = (newLeftWidth / containerWidth) * 100;
        if (percent < 20) percent = 20; if (percent > 80) percent = 80;
        leftArea.style.flex = percent; rightArea.style.flex = 100 - percent;
    });
    document.addEventListener('mouseup', function() { if (isResizing) { isResizing = false; document.body.style.cursor = ''; document.body.style.userSelect = ''; } });
    resizeHandle.addEventListener('mouseover', function() { this.style.background = '#007aff'; });
    resizeHandle.addEventListener('mouseout', function() { this.style.background = 'rgba(0,122,255,0.3)'; });
    
    leftArea.addEventListener('input', function() { rightArea.innerHTML = this.innerHTML; editor.innerHTML = this.innerHTML; if (typeof saveCurrentChapter === 'function') saveCurrentChapter(); });
    rightArea.addEventListener('input', function() { leftArea.innerHTML = this.innerHTML; editor.innerHTML = this.innerHTML; if (typeof saveCurrentChapter === 'function') saveCurrentChapter(); });
    document.getElementById('exitDualBtn').onclick = function() { document.getElementById('dualEditorContainer').remove(); editor.style.display = 'block'; if (typeof saveCurrentChapter === 'function') saveCurrentChapter(); };
}

// ========== 备忘录模式 ==========
function toggleMemoMode() {
    var editor = document.getElementById('editor');
    if (!editor) { alert('请先打开一本书籍'); return; }
    var editorContainer = editor.parentElement;
    var existingMemo = document.getElementById('memoEditorContainer');
    if (existingMemo) { existingMemo.remove(); editor.style.display = 'block'; return; }
    
    var currentFontSize = editor.style.fontSize || localStorage.getItem('editor_font_size') + 'px' || '14px';
    var currentLineHeight = editor.style.lineHeight || localStorage.getItem('editor_line_height') || '1.8';
    var currentFontFamily = editor.style.fontFamily || localStorage.getItem('editor_font_family') || 'system-ui';
    var currentBook = typeof getCurrentBook === 'function' ? getCurrentBook() : null;
    var memoKey = 'memo_content_' + (currentBook ? currentBook.id : 'global');
    var savedMemo = localStorage.getItem(memoKey) || '';
    var originalContent = editor.innerHTML;
    editor.style.display = 'none';
    
    var memoHtml = '<div id="memoEditorContainer" style="display:flex; flex:1; height:100%; width:100%; position:relative;">' +
        '<div id="memoLeft" contenteditable="true" style="flex:1; overflow:auto; padding:16px; outline:none; line-height:' + currentLineHeight + '; font-size:' + currentFontSize + '; font-family:' + currentFontFamily + '; background: var(--panel-bg, rgba(255,255,255,0.9)); color: var(--text-color, #333);">' + originalContent + '</div>' +
        '<div id="memoResizeHandle" style="width:4px; cursor:col-resize; background:rgba(0,122,255,0.3);"></div>' +
        '<div id="memoRight" contenteditable="true" style="flex:1; overflow:auto; padding:16px; outline:none; line-height:1.6; font-size:14px; font-family:system-ui; background: var(--panel-bg, rgba(255,255,248,0.95)); color: var(--text-color, #333);">' + (savedMemo || '备忘录\n\n在这里记录灵感、待办事项、人物设定等...') + '</div>' +
        '<button id="exitMemoBtn" style="position:absolute; bottom:16px; right:16px; padding:6px 12px; background:#dc3545; color:white; border:none; border-radius:16px; cursor:pointer; z-index:10;">退出</button></div>';
    editorContainer.insertAdjacentHTML('beforeend', memoHtml);
    
    var leftArea = document.getElementById('memoLeft'), rightArea = document.getElementById('memoRight');
    var resizeHandle = document.getElementById('memoResizeHandle'), isResizing = false, startX = 0, startLeftWidth = 0, containerWidth = 0;
    resizeHandle.addEventListener('mousedown', function(e) {
        e.preventDefault(); isResizing = true; startX = e.clientX; startLeftWidth = leftArea.getBoundingClientRect().width;
        containerWidth = leftArea.parentElement.clientWidth; document.body.style.cursor = 'col-resize'; document.body.style.userSelect = 'none';
    });
    document.addEventListener('mousemove', function(e) {
        if (!isResizing) return;
        var deltaX = e.clientX - startX, newLeftWidth = startLeftWidth + deltaX, percent = (newLeftWidth / containerWidth) * 100;
        if (percent < 20) percent = 20; if (percent > 80) percent = 80;
        leftArea.style.flex = percent; rightArea.style.flex = 100 - percent;
    });
    document.addEventListener('mouseup', function() { if (isResizing) { isResizing = false; document.body.style.cursor = ''; document.body.style.userSelect = ''; } });
    resizeHandle.addEventListener('mouseover', function() { this.style.background = '#007aff'; });
    resizeHandle.addEventListener('mouseout', function() { this.style.background = 'rgba(0,122,255,0.3)'; });
    
    leftArea.addEventListener('input', function() { editor.innerHTML = this.innerHTML; if (typeof saveCurrentChapter === 'function') saveCurrentChapter(); });
    rightArea.addEventListener('input', function() { localStorage.setItem(memoKey, this.innerHTML); });
    document.getElementById('exitMemoBtn').onclick = function() {
        localStorage.setItem(memoKey, rightArea.innerHTML);
        document.getElementById('memoEditorContainer').remove();
        editor.style.display = 'block';
        if (typeof saveCurrentChapter === 'function') saveCurrentChapter();
    };
}

// ========== 工具栏按钮绑定 ==========
function bindToolbarButtons() {
    var btns = document.querySelectorAll('.toolbar-btn');
    for (var i = 0; i < btns.length; i++) {
        var btn = btns[i];
        var action = btn.getAttribute('data-action');
        if (action) {
            btn.onclick = (function(a) { return function() { handleToolbarAction(a); }; })(action);
        }
    }
    console.log('工具栏已绑定，按钮数量:', btns.length);
}

function escapeHtml(str) {
    if (!str) return '';
    return str.replace(/[&<>]/g, function(m) { if (m === '&') return '&amp;'; if (m === '<') return '&lt;'; if (m === '>') return '&gt;'; return m; });
}

// 延迟绑定，确保 DOM 加载完成
setTimeout(bindToolbarButtons, 500);
// ========== 工具栏拖拽排序功能 ==========

var toolbarDragSource = null;
var toolbarDragIndex = -1;

// 初始化工具栏拖拽排序
function initToolbarDragSort() {
    var toolbar = document.getElementById('mainToolbar');
    if (!toolbar) {
        console.log('工具栏未找到，稍后重试');
        setTimeout(initToolbarDragSort, 500);
        return;
    }
    
    var buttons = toolbar.querySelectorAll('.toolbar-btn');
    console.log('找到 ' + buttons.length + ' 个按钮，正在添加拖拽功能...');
    
    for (var i = 0; i < buttons.length; i++) {
        var btn = buttons[i];
        btn.setAttribute('draggable', 'true');
        btn.setAttribute('data-drag-index', i);
        
        btn.removeEventListener('dragstart', toolbarDragStart);
        btn.removeEventListener('dragend', toolbarDragEnd);
        btn.removeEventListener('dragover', toolbarDragOver);
        btn.removeEventListener('drop', toolbarDrop);
        
        btn.addEventListener('dragstart', toolbarDragStart);
        btn.addEventListener('dragend', toolbarDragEnd);
        btn.addEventListener('dragover', toolbarDragOver);
        btn.addEventListener('drop', toolbarDrop);
    }
    
    console.log('工具栏拖拽排序已初始化完成');
}

function toolbarDragStart(e) {
    console.log('dragstart 触发', this.getAttribute('data-action'));
    toolbarDragSource = this;
    toolbarDragIndex = parseInt(this.getAttribute('data-drag-index'));
    e.dataTransfer.setData('text/plain', toolbarDragIndex);
    e.dataTransfer.effectAllowed = 'move';
    this.style.opacity = '0.5';
}

function toolbarDragEnd(e) {
    this.style.opacity = '';
    toolbarDragSource = null;
    toolbarDragIndex = -1;
    saveToolbarOrder();
}

function toolbarDragOver(e) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (toolbarDragSource && toolbarDragSource !== this) {
        this.style.borderLeft = '2px solid #007aff';
    }
}

function toolbarDrop(e) {
    e.preventDefault();
    this.style.borderLeft = '';
    
    if (!toolbarDragSource || toolbarDragSource === this) return;
    
    var toolbar = document.getElementById('mainToolbar');
    var sourceIndex = toolbarDragIndex;
    var targetIndex = parseInt(this.getAttribute('data-drag-index'));
    
    if (isNaN(sourceIndex) || isNaN(targetIndex)) return;
    
    var buttons = Array.from(toolbar.querySelectorAll('.toolbar-btn'));
    var movedButton = buttons[sourceIndex];
    
    if (sourceIndex < targetIndex) {
        for (var i = sourceIndex; i < targetIndex; i++) {
            buttons[i] = buttons[i + 1];
        }
        buttons[targetIndex] = movedButton;
    } else {
        for (var i = sourceIndex; i > targetIndex; i--) {
            buttons[i] = buttons[i - 1];
        }
        buttons[targetIndex] = movedButton;
    }
    
    for (var i = 0; i < buttons.length; i++) {
        buttons[i].setAttribute('data-drag-index', i);
        toolbar.appendChild(buttons[i]);
    }
    
    // 重新绑定按钮事件
    var newButtons = toolbar.querySelectorAll('.toolbar-btn');
    for (var i = 0; i < newButtons.length; i++) {
        var btn = newButtons[i];
        var action = btn.getAttribute('data-action');
        if (action) {
            btn.onclick = (function(a) { 
                return function() { handleToolbarAction(a); }; 
            })(action);
        }
    }
    
    saveToolbarOrder();
}

function getButtonIndex(btn) {
    var toolbar = document.getElementById('mainToolbar');
    if (!toolbar) return -1;
    var buttons = toolbar.querySelectorAll('.toolbar-btn');
    for (var i = 0; i < buttons.length; i++) {
        if (buttons[i] === btn) return i;
    }
    return -1;
}

function saveToolbarOrder() {
    var toolbar = document.getElementById('mainToolbar');
    if (!toolbar) return;
    
    var buttons = toolbar.querySelectorAll('.toolbar-btn');
    var order = [];
    for (var i = 0; i < buttons.length; i++) {
        var action = buttons[i].getAttribute('data-action');
        if (action) {
            order.push(action);
        }
    }
    localStorage.setItem('toolbar_button_order', JSON.stringify(order));
    console.log('工具栏顺序已保存', order);
}

function loadToolbarOrder() {
    var savedOrder = localStorage.getItem('toolbar_button_order');
    if (!savedOrder) return false;
    try {
        var order = JSON.parse(savedOrder);
        var toolbar = document.getElementById('mainToolbar');
        if (!toolbar) return false;
        
        var buttonMap = {};
        var buttons = toolbar.querySelectorAll('.toolbar-btn');
        for (var i = 0; i < buttons.length; i++) {
            var btn = buttons[i];
            var action = btn.getAttribute('data-action');
            if (action) {
                buttonMap[action] = btn;
            }
        }
        
        for (var i = 0; i < order.length; i++) {
            var action = order[i];
            if (buttonMap[action]) {
                toolbar.appendChild(buttonMap[action]);
            }
        }
        
        // 重新绑定事件
        var newButtons = toolbar.querySelectorAll('.toolbar-btn');
        for (var i = 0; i < newButtons.length; i++) {
            var btn = newButtons[i];
            var action = btn.getAttribute('data-action');
            if (action) {
                btn.onclick = (function(a) { 
                    return function() { handleToolbarAction(a); }; 
                })(action);
            }
        }
        
        return true;
    } catch(e) {
        return false;
    }
}

// 重置工具栏到默认顺序
function resetToolbarOrder() {
    var defaultOrder = [
        'import', 'importImage', 'fullscreen', 'theme', 'font', 'clean', 
        'format', 'find', 'proofread', 'dual', 'seclusion', 
        'memo', 'save', 'export', 'sidebar'
    ];
    
    var toolbar = document.getElementById('mainToolbar');
    if (!toolbar) return;
    
    var buttonMap = {};
    var buttons = toolbar.querySelectorAll('.toolbar-btn');
    for (var i = 0; i < buttons.length; i++) {
        var btn = buttons[i];
        var action = btn.getAttribute('data-action');
        if (action) {
            buttonMap[action] = btn;
        }
    }
    
    for (var i = 0; i < defaultOrder.length; i++) {
        var action = defaultOrder[i];
        if (buttonMap[action]) {
            toolbar.appendChild(buttonMap[action]);
        }
    }
    
    // 重新绑定事件
    var newButtons = toolbar.querySelectorAll('.toolbar-btn');
    for (var i = 0; i < newButtons.length; i++) {
        var btn = newButtons[i];
        var action = btn.getAttribute('data-action');
        if (action) {
            btn.onclick = (function(a) { 
                return function() { handleToolbarAction(a); }; 
            })(action);
        }
    }
    
    localStorage.removeItem('toolbar_button_order');
    alert('工具栏已重置为默认顺序');
}

// 添加重置提示
function addToolbarResetHint() {
    var toolbar = document.getElementById('mainToolbar');
    if (!toolbar) return;
    
    toolbar.style.position = 'relative';
    
    toolbar.addEventListener('dblclick', function(e) {
        if (!e.target.classList.contains('toolbar-btn')) {
            if (confirm('重置工具栏到默认顺序？')) {
                resetToolbarOrder();
            }
        }
    });
    
    var tip = document.createElement('div');
    tip.className = 'toolbar-drag-tip';
    tip.style.cssText = 'position: absolute; right: 8px; top: 50%; transform: translateY(-50%); font-size: 10px; color: #999; opacity: 0.5; pointer-events: none;';
    tip.textContent = '💡 拖拽按钮可调整顺序，双击空白处重置';
    toolbar.appendChild(tip);
}

// 初始化拖拽排序（页面加载时）
setTimeout(function() {
    loadToolbarOrder();
    initToolbarDragSort();
    addToolbarResetHint();
    console.log('拖拽排序模块启动完成');
}, 500);
// ===== 工具栏单行横向滚动 =====
// 窄窗口不再折成两行：按钮保持一行，滚轮在工具栏上直接横向滚动。
function initToolbarHorizontalScroll() {
    var toolbar = document.getElementById('mainToolbar');
    if (!toolbar || toolbar.dataset.hScrollReady === '1') return;
    toolbar.dataset.hScrollReady = '1';

    function updateOverflow() {
        var max = toolbar.scrollWidth - toolbar.clientWidth;
        toolbar.classList.toggle('is-overflowing', max > 1);
    }

    toolbar.addEventListener('wheel', function(e) {
        if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
        var max = toolbar.scrollWidth - toolbar.clientWidth;
        if (max <= 1) return;
        var delta = e.deltaY;
        if (e.deltaMode === 1) delta *= 16;
        else if (e.deltaMode === 2) delta *= toolbar.clientWidth;
        if (!delta) return;
        if ((delta < 0 && toolbar.scrollLeft <= 0) || (delta > 0 && toolbar.scrollLeft >= max - 1)) return;
        e.preventDefault();
        toolbar.scrollLeft = Math.max(0, Math.min(max, toolbar.scrollLeft + delta));
    }, { passive: false });

    if (window.ResizeObserver) {
        try {
            new ResizeObserver(updateOverflow).observe(toolbar);
        } catch (e) {}
    }
    window.addEventListener('resize', updateOverflow);
    setTimeout(updateOverflow, 0);
    setTimeout(updateOverflow, 600);
}

setTimeout(initToolbarHorizontalScroll, 650);
setTimeout(initToolbarHorizontalScroll, 1600);

// ========== 编辑器网格线（实线 / 虚线 / 点线） ==========
function applyEditorGridStyle(style) {
    if (!document.body) return;
    if (!style || style === 'none') {
        document.body.removeAttribute('data-grid-lines');
    } else {
        document.body.setAttribute('data-grid-lines', style);
    }
    syncEditorGridMetrics();
}

// 让网格线高度跟随当前编辑器的行高（随字号、行高设置变化）
function syncEditorGridMetrics() {
    var style = localStorage.getItem('editor_grid_style') || 'none';
    if (!document.body || style === 'none') return;
    var editors = document.querySelectorAll('.editor-content');
    for (var i = 0; i < editors.length; i++) {
        var el = editors[i];
        var lh = parseFloat(getComputedStyle(el).lineHeight);
        if (!lh || isNaN(lh)) {
            lh = (parseFloat(getComputedStyle(el).fontSize) || 16) * 1.8;
        }
        el.style.setProperty('--editor-grid-line-h', lh + 'px');
    }
}

(function() {
    var saved = localStorage.getItem('editor_grid_style');
    if (!saved || saved === 'none') return;
    if (document.body) {
        applyEditorGridStyle(saved);
    } else {
        document.addEventListener('DOMContentLoaded', function() { applyEditorGridStyle(saved); });
    }
})();

// ========== 回车自动添加空行（排版设置里开启后生效） ==========
document.addEventListener('keydown', function(e) {
    if (e.key !== 'Enter' || e.isComposing) return;
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    var editor = document.getElementById('editor');
    if (!editor || document.activeElement !== editor) return;
    if (typeof loadFormatSettingsFromLocal !== 'function') return;
    var formatSettings = loadFormatSettingsFromLocal();
    if (!formatSettings || !formatSettings.autoSpace) return;
    var blankLines = parseInt(formatSettings.spaceLines, 10);
    if (!blankLines || blankLines < 1) blankLines = 1;
    e.preventDefault();
    var html = '';
    for (var i = 0; i <= blankLines; i++) html += '<br>';
    document.execCommand('insertHTML', false, html);
    if (typeof updateWordCount === 'function') updateWordCount();
    if (typeof saveCurrentChapter === 'function') saveCurrentChapter();
});
