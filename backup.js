// ========== 备份引擎（主进程） ==========
// 目录结构（与产品约定一致）：
//   <备份根>/<书名>/<2026年12月27日>/<2026年12月27日02时33分42秒>/<分卷>/<章节>.txt
//   <备份根>/<书名>/<大纲|角色|设定|时间线|笔记|词典>/<2026年12月27日>/<2026年12月27日02时33分42秒>/xxx.txt
//   （每本书的大纲 / 设定 / 词典等都在自己的书籍文件夹里，互不混淆）
// 可选：
//   - 加密：每个 .txt 写成 WPSENC1 头 + AES-256-GCM 密文
//   - 增量（类 git）：只在 <书名>/当前版本/ 保留最新文本，改动按内容哈希存进 <备份根>/.wpsgit/objects，
//     每次备份往 .wpsgit/log.json 追加一条 {时间, 每个文件 +新增/-删除 行数}

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ENC_HEADER = 'WPSENC1';

function pad2(n) { return n < 10 ? '0' + n : String(n); }

function sanitizeFileName(name) {
    var s = String(name == null ? '' : name).replace(/[\\/:*?"<>|\r\n\t]/g, '_').trim();
    if (!s) s = '未命名';
    // Windows 保留名/超长名兜底
    if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(s)) s = '_' + s;
    return s.slice(0, 80);
}

function stamp(date) {
    var d = date || new Date();
    var y = d.getFullYear(), m = d.getMonth() + 1, day = d.getDate();
    var hh = pad2(d.getHours()), mm = pad2(d.getMinutes()), ss = pad2(d.getSeconds());
    return {
        dateName: y + '年' + m + '月' + day + '日',
        timeName: y + '年' + m + '月' + day + '日' + hh + '时' + mm + '分' + ss + '秒',
        iso: d.toISOString()
    };
}

// ---------- 加密 ----------
function deriveKey(password, salt) {
    return crypto.scryptSync(String(password), salt, 32);
}

function encryptText(text, password) {
    var salt = crypto.randomBytes(16);
    var iv = crypto.randomBytes(12);
    var cipher = crypto.createCipheriv('aes-256-gcm', deriveKey(password, salt), iv);
    var enc = Buffer.concat([cipher.update(Buffer.from(text, 'utf8')), cipher.final()]);
    var payload = Buffer.concat([salt, iv, cipher.getAuthTag(), enc]);
    return ENC_HEADER + '\n' + payload.toString('base64');
}

function decryptText(raw, password) {
    var body = String(raw).replace(/^WPSENC1\r?\n/, '');
    var buf = Buffer.from(body, 'base64');
    var salt = buf.subarray(0, 16);
    var iv = buf.subarray(16, 28);
    var tag = buf.subarray(28, 44);
    var data = buf.subarray(44);
    var decipher = crypto.createDecipheriv('aes-256-gcm', deriveKey(password, salt), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}

function isEncrypted(raw) {
    return typeof raw === 'string' && raw.indexOf(ENC_HEADER) === 0;
}

// ---------- 写入 ----------
function writeTextFile(filePath, content, options) {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    var text = options && options.encrypt
        ? encryptText(String(content == null ? '' : content), options.password)
        : String(content == null ? '' : content);
    fs.writeFileSync(filePath, text, 'utf8');
    return text;
}

function stripHtml(html) {
    return String(html || '')
        .replace(/<\s*br\s*\/?>/gi, '\n')
        .replace(/<\/(p|div|h[1-6]|li)>/gi, '\n')
        .replace(/<[^>]*>/g, '')
        .replace(/&nbsp;/g, ' ')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
}

function countWords(text) {
    return String(text || '').replace(/\s/g, '').length;
}

// ---------- 增量（类 git） ----------
function hashOf(text) {
    return crypto.createHash('sha1').update(String(text)).digest('hex');
}

function readJson(filePath, fallback) {
    try { return JSON.parse(fs.readFileSync(filePath, 'utf8')); }
    catch (e) { return fallback; }
}

function writeJson(filePath, data) {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

function diffStat(oldText, newText) {
    var oldLines = oldText ? oldText.split('\n') : [];
    var newLines = newText ? newText.split('\n') : [];
    var oldSet = {};
    var newSet = {};
    oldLines.forEach(function (l) { oldSet[l] = (oldSet[l] || 0) + 1; });
    newLines.forEach(function (l) { newSet[l] = (newSet[l] || 0) + 1; });
    var added = 0, removed = 0;
    Object.keys(newSet).forEach(function (l) {
        added += Math.max(0, newSet[l] - (oldSet[l] || 0));
    });
    Object.keys(oldSet).forEach(function (l) {
        removed += Math.max(0, oldSet[l] - (newSet[l] || 0));
    });
    return { added: added, removed: removed, lines: newLines.length };
}

function gitRoot(rootPath) {
    return path.join(rootPath, '.wpsgit');
}

function objectPath(rootPath, hash) {
    return path.join(gitRoot(rootPath), 'objects', hash.slice(0, 2), hash.slice(2));
}

function saveObject(rootPath, hash, text) {
    var p = objectPath(rootPath, hash);
    if (fs.existsSync(p)) return false;
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, text, 'utf8');
    return true;
}

function readObject(rootPath, hash) {
    try { return fs.readFileSync(objectPath(rootPath, hash), 'utf8'); }
    catch (e) { return ''; }
}

// ---------- 主流程 ----------
// payload = {
//   rootPath, books: [...], extras: [{ folder, files: [{ name, content }] }],
//   options: { encrypt, password, git }
// }
function runBackup(payload) {
    var options = Object.assign({ encrypt: false, password: '', git: false }, (payload && payload.options) || {});
    var rootPath = (payload && payload.rootPath) || '';
    if (!rootPath) throw new Error('备份路径为空');
    if (options.encrypt && !options.password) throw new Error('开启加密时必须设置备份密码');

    var now = stamp();
    var written = 0;
    var stats = [];           // git 模式：每个文件的增减统计
    var logFile = path.join(gitRoot(rootPath), 'log.json');

    fs.mkdirSync(rootPath, { recursive: true });

    var books = (payload && payload.books) || [];
    books.forEach(function (book) {
        var bookDir = path.join(rootPath, sanitizeFileName(book.title || '未命名书籍'));
        var targetDir = options.git
            ? path.join(bookDir, '当前版本')
            : path.join(bookDir, now.dateName, now.timeName);

        var totalWords = 0, chapterCount = 0;
        (book.volumes || []).forEach(function (vol) {
            (vol.chapters || []).forEach(function (ch) {
                var text = stripHtml(ch.content);
                var rel = path.join('chapters', sanitizeFileName(vol.name || '正文'), sanitizeFileName(ch.title || '未命名章节') + '.txt');
                var header = '【' + (book.title || '') + '】' + (vol.name || '') + ' - ' + (ch.title || '') + '\n' +
                    '备份时间：' + new Date().toLocaleString() + '\n' +
                    '字数：' + countWords(text) + '\n' +
                    '='.repeat(50) + '\n\n';
                var body = header + text;

                if (options.git) {
                    var full = path.join(targetDir, rel);
                    var old = '';
                    try { old = fs.readFileSync(full, 'utf8'); } catch (e) {}
                    var oldBody = old.indexOf('='.repeat(50)) >= 0 ? old.slice(old.indexOf('='.repeat(50)) + 50).replace(/^\r?\n/, '') : old;
                    var stat = diffStat(oldBody, text);
                    if (old !== body) {
                        writeTextFile(full, body, { encrypt: false });
                        saveObject(rootPath, hashOf(text), text);
                        written++;
                    }
                    if (stat.added || stat.removed) {
                        stats.push({ file: sanitizeFileName(book.title || '') + '/' + rel, added: stat.added, removed: stat.removed });
                    }
                } else {
                    writeTextFile(path.join(targetDir, rel), body, options);
                    written++;
                }
                totalWords += countWords(text);
                chapterCount++;
            });
        });

        writeTextFile(path.join(targetDir, '_book_info.txt'),
            JSON.stringify({
                title: book.title || '',
                desc: book.desc || '',
                backupTime: new Date().toLocaleString(),
                totalChapters: chapterCount,
                totalWords: totalWords
            }, null, 2), options);
        written++;
    });

    ((payload && payload.extras) || []).forEach(function (group) {
        // 每本书的资料（大纲 / 设定 / 词典 / 角色 / 时间线 / 笔记）放进各自的书籍文件夹，
        // 不再统一堆在备份根目录下，避免多本书的资料混在一起
        var baseDir = group.book
            ? path.join(rootPath, sanitizeFileName(group.book))
            : rootPath;
        var groupDir = path.join(baseDir, sanitizeFileName(group.folder || '其他'));
        var targetDir = options.git
            ? path.join(groupDir, '当前版本')
            : path.join(groupDir, now.dateName, now.timeName);
        (group.files || []).forEach(function (file) {
            writeTextFile(path.join(targetDir, sanitizeFileName(file.name || '未命名') + '.txt'), file.content || '', options);
            written++;
        });
    });

    var summary = {
        success: true,
        path: rootPath,
        time: now.iso,
        timeLabel: now.timeName,
        files: written,
        mode: options.git ? 'git' : 'snapshot',
        encrypted: !!options.encrypt,
        changes: stats,
        added: stats.reduce(function (a, s) { return a + s.added; }, 0),
        removed: stats.reduce(function (a, s) { return a + s.removed; }, 0)
    };

    if (options.git) {
        var log = readJson(logFile, { entries: [] });
        if (!Array.isArray(log.entries)) log.entries = [];
        log.entries.push({
            time: now.iso,
            label: now.timeName,
            books: books.length,
            files: written,
            added: summary.added,
            removed: summary.removed,
            changes: stats.slice(0, 200)
        });
        // 只保留最近 500 条记录，避免日志无限增长
        if (log.entries.length > 500) log.entries = log.entries.slice(-500);
        writeJson(logFile, log);
    }

    return summary;
}

function readBackupLog(rootPath) {
    var log = readJson(path.join(gitRoot(rootPath || ''), 'log.json'), { entries: [] });
    return Array.isArray(log.entries) ? log.entries.slice().reverse() : [];
}

// 把某个加密备份目录解密成同级 <名字>_解密 目录
function decryptDirectory(dirPath, password) {
    var outDir = dirPath.replace(/[\\/]+$/, '') + '_解密';
    var count = 0;
    (function walk(dir) {
        var list;
        try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
        list.forEach(function (item) {
            var full = path.join(dir, item.name);
            if (item.isDirectory()) { walk(full); return; }
            var raw = fs.readFileSync(full, 'utf8');
            var rel = path.relative(dirPath, full);
            var target = path.join(outDir, rel);
            fs.mkdirSync(path.dirname(target), { recursive: true });
            if (isEncrypted(raw)) {
                try {
                    fs.writeFileSync(target, decryptText(raw, password), 'utf8');
                    count++;
                } catch (e) {
                    throw new Error('密码不正确，或文件已损坏：' + item.name);
                }
            } else {
                fs.writeFileSync(target, raw, 'utf8');
            }
        });
    })(dirPath);
    return { success: true, path: outDir, count: count };
}

module.exports = {
    runBackup: runBackup,
    readBackupLog: readBackupLog,
    decryptDirectory: decryptDirectory,
    isEncrypted: isEncrypted,
    sanitizeFileName: sanitizeFileName
};