/*!
 * chm-writer.js —— 纯 JS 实现的 CHM（Microsoft Compiled HTML Help / ITSF 格式）生成器
 *
 * 不依赖任何第三方库，浏览器（window.WpsChmWriter）与 Node（require）通用。
 *
 * 生成的整体布局（与真实 CHM 一致，可被 js/chm.js 直接读回）：
 *   0x00  ITSF 头（0x60 字节，版本 3，语言 0x804）
 *   0x60  "文件长度段"（FileSizeHeader：magic 0x000001FE + QWORD 文件总长）
 *   0x78  目录段（ITSP 头 0x54 字节 + 若干 0x1000 字节的 PMGL 块）
 *   之后  内容段 0（未压缩，所有文件字节顺序排列）
 *
 * 所有文件都放在「未压缩段 0」（目录条目的 section 字段恒为 0，偏移直接定位到
 * 文件字节），因此只需要一个目录段链，不涉及 PMGI 索引块，也不需要 LZX 压缩。
 *
 * 用法：
 *   var bin = WpsChmWriter.build(
 *     [{ path: 'index.html', data: '<html>…</html>' }, { path: 'img/a.png', data: bytes }],
 *     { title: '我的手册', defaultPage: 'index.html', hhc: [{ title, path, children }] }
 *   );
 *   // bin 是 Uint8Array（完整 .chm 二进制）
 */
(function (root) {
  'use strict';

  /* =======================================================================
   * 一、常量
   * ===================================================================== */

  var ITSF_HEADER_LEN = 0x60;   // ITSF 头长度
  var FILESIZE_LEN = 0x18;      // "文件长度段"长度
  var DIR_HEADER_LEN = 0x54;    // ITSP 头长度
  var CHUNK_SIZE = 0x1000;      // 目录块大小（PMGL）
  var DENSITY = 2;              // quickref 密度
  var QUICKREF_GROUP = 1 + (1 << DENSITY); // 每 5 个条目一个 quickref 槽
  var LANG_ZH_CN = 0x804;       // 简体中文 LCID
  var ENTRY_BASE = 0x14;        // PMGL 块内条目起始偏移
  var ENTRY_STATE_IN_TOC = 6;   // #TOPICS 条目状态：在目录中
  var DEFAULT_TOC_NAME = 'toc.hhc';
  var WINDOW_NAME = 'Main';

  /* 真实 CHM 里 ITSF / ITSP 头使用的固定 GUID 字节 */
  var GUID_ITSF_1 = [0x10, 0xFD, 0x01, 0x7C, 0xAA, 0x7B, 0xD0, 0x11,
                     0x9E, 0x0C, 0x00, 0xA0, 0xC9, 0x22, 0xE6, 0xEC];
  var GUID_ITSF_2 = [0x11, 0xFD, 0x01, 0x7C, 0xAA, 0x7B, 0xD0, 0x11,
                     0x9E, 0x0C, 0x00, 0xA0, 0xC9, 0x22, 0xE6, 0xEC];
  var GUID_ITSP = [0x6A, 0x92, 0x02, 0x5D, 0x2E, 0x21, 0xD0, 0x11,
                   0x9D, 0xF9, 0x00, 0xA0, 0xC9, 0x22, 0xE6, 0xEC];

  /* =======================================================================
   * 二、基础工具
   * ===================================================================== */

  function fail(msg) {
    throw new Error('[chm-writer] ' + msg);
  }

  /* UTF-8 编码（优先用 TextEncoder，退回手写实现） */
  var textEncoder = null;
  function utf8Encode(str) {
    var s = String(str == null ? '' : str);
    if (typeof TextEncoder !== 'undefined') {
      if (!textEncoder) textEncoder = new TextEncoder();
      return textEncoder.encode(s);
    }
    var out = [];
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c < 0x80) {
        out.push(c);
      } else if (c < 0x800) {
        out.push(0xC0 | (c >> 6), 0x80 | (c & 0x3F));
      } else if (c >= 0xD800 && c <= 0xDBFF && i + 1 < s.length) {
        var cp = 0x10000 + ((c - 0xD800) << 10) + (s.charCodeAt(++i) - 0xDC00);
        out.push(0xF0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3F),
                 0x80 | ((cp >> 6) & 0x3F), 0x80 | (cp & 0x3F));
      } else {
        out.push(0xE0 | (c >> 12), 0x80 | ((c >> 6) & 0x3F), 0x80 | (c & 0x3F));
      }
    }
    return new Uint8Array(out);
  }

  /* 把字符串 / Uint8Array / ArrayBuffer / 普通数组统一成 Uint8Array */
  function toBytes(data, what) {
    if (data == null) return new Uint8Array(0);
    if (data instanceof Uint8Array) return data;
    if (typeof data === 'string') return utf8Encode(data);
    if (typeof ArrayBuffer !== 'undefined' && data instanceof ArrayBuffer) return new Uint8Array(data);
    if (typeof ArrayBuffer !== 'undefined' && data.buffer instanceof ArrayBuffer &&
        typeof data.byteLength === 'number') {
      return new Uint8Array(data.buffer, data.byteOffset || 0, data.byteLength);
    }
    if (Array.isArray(data)) return new Uint8Array(data);
    fail('无法识别的数据内容（' + (what || '?') + '），请传字符串或 Uint8Array');
  }

  function asciiBytes(str) {
    var out = new Uint8Array(str.length);
    for (var i = 0; i < str.length; i++) out[i] = str.charCodeAt(i) & 0xFF;
    return out;
  }

  /* 可增长的字节缓冲区（小端写入） */
  function Buf(size) {
    this.a = new Uint8Array(size || 256);
    this.n = 0;
  }
  Buf.prototype.room = function (extra) {
    if (this.n + extra <= this.a.length) return;
    var cap = this.a.length * 2;
    while (cap < this.n + extra) cap *= 2;
    var next = new Uint8Array(cap);
    next.set(this.a.subarray(0, this.n));
    this.a = next;
  };
  Buf.prototype.u8 = function (v) {
    this.room(1);
    this.a[this.n++] = v & 0xFF;
    return this;
  };
  Buf.prototype.u16 = function (v) {
    this.room(2);
    this.a[this.n++] = v & 0xFF;
    this.a[this.n++] = (v >>> 8) & 0xFF;
    return this;
  };
  Buf.prototype.u32 = function (v) {
    this.room(4);
    var x = v >>> 0;
    this.a[this.n++] = x & 0xFF;
    this.a[this.n++] = (x >>> 8) & 0xFF;
    this.a[this.n++] = (x >>> 16) & 0xFF;
    this.a[this.n++] = (x >>> 24) & 0xFF;
    return this;
  };
  /* 64 位小端（受 JS number 精度限制，实际文件不会超过 2^53） */
  Buf.prototype.u64 = function (v) {
    var lo = v % 4294967296;
    var hi = Math.floor(v / 4294967296);
    return this.u32(lo).u32(hi);
  };
  Buf.prototype.bytes = function (b) {
    if (!b || !b.length) return this;
    this.room(b.length);
    this.a.set(b, this.n);
    this.n += b.length;
    return this;
  };
  Buf.prototype.ascii = function (s) {
    return this.bytes(asciiBytes(s));
  };
  /* NUL 结尾的 UTF-8 字符串 */
  Buf.prototype.cstr = function (s) {
    return this.bytes(utf8Encode(s)).u8(0);
  };
  /* 以 0 填充到绝对长度 n */
  Buf.prototype.pad = function (n) {
    if (n <= this.n) return this;
    this.room(n - this.n);
    this.n = n;
    return this;
  };
  Buf.prototype.out = function () {
    return this.a.slice(0, this.n);
  };

  /* ENCINT：CHM 目录块使用的变长整数——7 位一组、**大端**顺序（高位在前），
   * 除最后一个字节外最高位都置 1。与 js/chm.js 的读取端完全对应：
   *   val = val * 128 + (byte & 0x7F)      直到某字节最高位为 0 */
  function encintTo(buf, value) {
    var v = Math.floor(Number(value) || 0);
    if (v < 0) fail('ENCINT 不支持负数：' + value);
    var groups = [v % 128];
    v = Math.floor(v / 128);
    while (v > 0) {
      groups.push(v % 128);
      v = Math.floor(v / 128);
    }
    for (var i = groups.length - 1; i >= 0; i--) {
      buf.u8(i === 0 ? groups[i] : (groups[i] | 0x80));
    }
    return buf;
  }

  function unixNow() {
    return Math.floor(Date.now() / 1000);
  }

  /* FILETIME（1601 起 100ns）拆成高低 32 位 */
  function filetime() {
    var ms = Date.now() + 11644473600000;
    if (typeof BigInt === 'function') {
      var v = BigInt(ms) * BigInt(10000);
      return {
        lo: Number(v & BigInt(0xFFFFFFFF)),
        hi: Number(v >> BigInt(32))
      };
    }
    return {
      lo: (ms * 10000) % 4294967296,
      hi: Math.floor(ms * 10000 / 4294967296)
    };
  }

  /* =======================================================================
   * 三、路径处理
   * ===================================================================== */

  function normalizePath(p) {
    var s = String(p == null ? '' : p).replace(/\\/g, '/');
    s = s.replace(/^\/+/, '');
    if (!s) fail('文件路径不能为空');
    if (/^[A-Za-z]:/.test(s)) fail('文件路径必须是相对路径：' + p);
    var parts = s.split('/');
    var out = [];
    for (var i = 0; i < parts.length; i++) {
      var seg = parts[i];
      if (!seg || seg === '.') continue;
      if (seg === '..') fail('文件路径不能包含 ".."：' + p);
      out.push(seg);
    }
    if (!out.length) fail('文件路径不能为空');
    return out.join('/');
  }

  /* 名字比较：CHM 目录按「转大写后逐字节比较」排序 */
  function foldByte(c) {
    return (c >= 0x61 && c <= 0x7A) ? (c - 0x20) : c;
  }

  function compareName(a, b) {
    var n = Math.min(a.length, b.length);
    for (var i = 0; i < n; i++) {
      var x = foldByte(a[i]);
      var y = foldByte(b[i]);
      if (x !== y) return x - y;
    }
    return a.length - b.length;
  }

  function byEntryName(a, b) {
    return compareName(a.nameBytes, b.nameBytes);
  }

  /* =======================================================================
   * 四、内部文件：#STRINGS / #TOPICS / #URLSTR / #URLTBL / #WINDOWS /
   *     #SYSTEM / #IDXHDR / #ITBITS / ::DataSpace/NameList
   * ===================================================================== */

  /* #STRINGS：NUL 结尾的 UTF-8 字符串池，偏移 0 固定是空串（表示"没有"）。
   * 真实编译器的字符串按 4096 字节分块，且不允许字符串跨块；这里同样处理：
   * 若剩余空间放不下，先补 0 到下一块开头再写。 */
  function Strings() {
    this.buf = new Buf(4096);
    this.buf.u8(0);            // 空串
    this.index = {};
    this.index[''] = 0;
  }
  Strings.prototype.off = function (s) {
    var text = String(s == null ? '' : s);
    if (Object.prototype.hasOwnProperty.call(this.index, text)) return this.index[text];
    var bytes = utf8Encode(text);
    var pos = this.buf.n % CHUNK_SIZE;
    if (pos !== 0 && pos + bytes.length + 1 > CHUNK_SIZE) {
      this.buf.pad(this.buf.n + (CHUNK_SIZE - pos));
    }
    var off = this.buf.n;
    this.buf.bytes(bytes).u8(0);
    this.index[text] = off;
    return off;
  };
  Strings.prototype.data = function () {
    return this.buf.out();
  };

  /* #URLTBL：每块 4096 字节装 341 个 12 字节条目，块尾 0xFFC 处写 4096 */
  var URLTBL_PER_BLOCK = 341;
  function urlTblOffsetOf(index) {
    return (index % URLTBL_PER_BLOCK) * 12 +
      Math.floor(index / URLTBL_PER_BLOCK) * CHUNK_SIZE;
  }
  function buildUrlTbl(topicCount) {
    var blocks = Math.max(1, Math.ceil(topicCount / URLTBL_PER_BLOCK));
    var buf = new Buf(blocks * CHUNK_SIZE);
    buf.pad(blocks * CHUNK_SIZE);
    for (var i = 0; i < blocks; i++) {
      var at = i * CHUNK_SIZE + 0xFFC;
      buf.a[at] = 0x00;
      buf.a[at + 1] = 0x10;   // 0x1000 = 4096
      buf.a[at + 2] = 0;
      buf.a[at + 3] = 0;
    }
    return buf;
  }
  function writeUrlTblEntry(buf, index, topicIndex, urlStrOff) {
    var at = urlTblOffsetOf(index);
    var vals = [index + 1, topicIndex, urlStrOff];
    for (var k = 0; k < 3; k++) {
      var v = vals[k] >>> 0;
      buf.a[at + k * 4] = v & 0xFF;
      buf.a[at + k * 4 + 1] = (v >>> 8) & 0xFF;
      buf.a[at + k * 4 + 2] = (v >>> 16) & 0xFF;
      buf.a[at + k * 4 + 3] = (v >>> 24) & 0xFF;
    }
  }

  /* #URLSTR：1 个未知字节 + 若干条目（URL 串偏移 + FrameName 串偏移 + Local 串） */
  function buildUrlStr(paths, strings) {
    var buf = new Buf(64 + paths.length * 32);
    buf.u8(0);
    var offsets = [];
    for (var i = 0; i < paths.length; i++) {
      offsets.push(buf.n);
      buf.u32(strings.off(paths[i]));  // URL（#STRINGS 偏移）
      buf.u32(0);                      // FrameName（无）
      buf.cstr(paths[i]);              // Local
    }
    return { data: buf.out(), offsets: offsets };
  }

  /* #TOPICS：每 16 字节一个条目 */
  function buildTopics(topics) {
    var buf = new Buf(topics.length * 16 + 16);
    for (var i = 0; i < topics.length; i++) {
      buf.u32(0);                    // 0x00 #TOCIDX 偏移（无二进制目录）
      buf.u32(topics[i].titleOff);   // 0x04 #STRINGS 标题偏移
      buf.u32(topics[i].urlTblOff);  // 0x08 #URLTBL 条目偏移
      buf.u16(ENTRY_STATE_IN_TOC);   // 0x0C 状态：在目录中
      buf.u16(0);                    // 0x0E
    }
    return buf.out();
  }

  /* #WINDOWS：4 字节条目数 + 4 字节条目长度 + 196 字节的 HH_WINTYPE 结构 */
  function buildWindows(off) {
    var entrySize = 196;
    var e = new Uint8Array(entrySize);
    function put(pos, value) {
      var v = value >>> 0;
      e[pos] = v & 0xFF;
      e[pos + 1] = (v >>> 8) & 0xFF;
      e[pos + 2] = (v >>> 16) & 0xFF;
      e[pos + 3] = (v >>> 24) & 0xFF;
    }
    put(0x00, entrySize);     // 结构大小
    put(0x04, 0);             // fUniCodeStrings
    put(0x08, off.name);      // 窗口类型名（#STRINGS 偏移）
    put(0x0C, 0x00000002);    // 有效字段标志：仅"导航窗格样式"
    put(0x10, 1);             // 导航窗格样式 = 1（三窗格）
    put(0x14, off.title);     // 窗口标题
    put(0x60, off.tocFile);   // 目录文件
    put(0x64, off.indexFile); // 索引文件
    put(0x68, off.homeFile);  // 默认页
    put(0x98, 30);            // cHistory
    var buf = new Buf(entrySize + 8);
    buf.u32(1).u32(entrySize).bytes(e);
    return buf.out();
  }

  /* #SYSTEM：DWORD 版本号 + 若干 (code, len, data) 记录 */
  function buildSystem(o) {
    var buf = new Buf(1024);
    buf.u32(3); // 版本 3（兼容 1.1+）

    function record(code, data) {
      buf.u16(code).u16(data.length).bytes(data);
    }
    function recordText(code, text) {
      record(code, ntsBytes(text));
    }
    function ntsBytes(text) {
      var b = utf8Encode(text);
      var out = new Uint8Array(b.length + 1);
      out.set(b, 0);
      return out;
    }

    /* 10：编译时间（time_t） */
    var t = new Buf(4);
    t.u32(o.unixTime);
    record(10, t.out());

    /* 9：编译器标识 */
    recordText(9, 'HHA Version 4.74.8702');

    /* 4：36 字节的语言/特性结构 */
    var c4 = new Buf(36);
    c4.u32(o.langId);   // LCID
    c4.u32(1);          // 使用 DBCS
    c4.u32(0);          // 全文检索关闭
    c4.u32(0);          // KLinks
    c4.u32(0);          // ALinks
    c4.u32(o.filetimeLo);
    c4.u32(o.filetimeHi);
    c4.u32(0);
    c4.u32(0);
    record(4, c4.out());

    /* 2：默认页；3：标题；6：编译出的文件名（CHM 文件名主干） */
    record(2, ntsBytes(o.defaultPage));
    record(3, ntsBytes(o.title));
    record(6, ntsBytes(o.compiledName));
    /* 5：默认窗口名 */
    record(5, ntsBytes(o.windowName));
    /* 0：目录（.hhc）文件；1：索引（.hhk）文件 */
    if (o.tocFile) record(0, ntsBytes(o.tocFile));
    if (o.indexFile) record(1, ntsBytes(o.indexFile));
    /* 12：信息类型数量 */
    var c12 = new Buf(4);
    c12.u32(0);
    record(12, c12.out());
    /* 13：#IDXHDR 的完整内容 */
    record(13, o.idxHdr);
    return buf.out();
  }

  /* #IDXHDR：固定 4096 字节，开头是 "T#SM" */
  function buildIdxHdr(o) {
    var buf = new Buf(4096);
    buf.ascii('T#SM');
    buf.u32(o.timestamp);      // 时间戳/校验
    buf.u32(1);                // 未知（固定 1）
    buf.u32(o.topicCount);     // 目录节点数（含目录/索引文件）
    buf.u32(0);
    buf.u32(0xFFFFFFFF);       // ImageList 字符串偏移（-1 = 无）
    buf.u32(0);
    buf.u32(1);                // ImageType = Folder
    buf.u32(0xFFFFFFFF);       // Background
    buf.u32(0xFFFFFFFF);       // Foreground
    buf.u32(0xFFFFFFFF);       // Font
    buf.u32(0xFFFFFFFF);       // WindowStyles
    buf.u32(0xFFFFFFFF);       // ExWindowStyles
    buf.u32(0xFFFFFFFF);       // 未知
    buf.u32(0xFFFFFFFF);       // FrameName
    buf.u32(0xFFFFFFFF);       // WindowName
    buf.u32(0);                // 信息类型数量
    buf.u32(1);                // 未知（真实文件常见 1）
    buf.u32(0);                // [MERGE FILES] 数量
    buf.u32(0);
    buf.pad(4096);
    return buf.out();
  }

  /* ::DataSpace/NameList：全部内容都在未压缩段，因此只列 "Uncompressed" */
  function buildNameList(names) {
    var buf = new Buf(64);
    buf.u16(0);              // 未知（固定 0）
    buf.u16(names.length);   // 名称个数
    for (var i = 0; i < names.length; i++) {
      var chars = String(names[i]);
      buf.u16(chars.length);
      for (var k = 0; k < chars.length; k++) buf.u16(chars.charCodeAt(k));
      buf.u16(0);            // 结尾 0
    }
    return buf.out();
  }

  /* =======================================================================
   * 五、.hhc 目录树
   * ===================================================================== */

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* 规范化外部传入的树：{title, path, children} */
  function normalizeTree(nodes) {
    var out = [];
    if (!nodes) return out;
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i] || {};
      out.push({
        title: n.title == null ? '' : String(n.title),
        path: n.path == null ? '' : String(n.path),
        children: normalizeTree(n.children)
      });
    }
    return out;
  }

  /* 没有 .hhc 时的兜底树：按目录层级组织文件 */
  function deriveTree(paths) {
    var root = { title: '', path: '', children: [], dirs: {} };
    for (var i = 0; i < paths.length; i++) {
      var parts = paths[i].split('/');
      var node = root;
      for (var k = 0; k < parts.length - 1; k++) {
        var dirName = parts[k];
        if (!node.dirs[dirName]) {
          var dir = { title: dirName, path: '', children: [], dirs: {} };
          node.dirs[dirName] = dir;
          node.children.push(dir);
        }
        node = node.dirs[dirName];
      }
      var leaf = parts[parts.length - 1];
      node.children.push({
        title: leaf.replace(/\.[^.]+$/, '') || leaf,
        path: paths[i],
        children: []
      });
    }
    function strip(nodes) {
      var out = [];
      for (var j = 0; j < nodes.length; j++) {
        var n = nodes[j];
        out.push({ title: n.title, path: n.path, children: strip(n.children) });
      }
      return out;
    }
    return strip(root.children);
  }

  function renderTree(nodes, lines) {
    if (!nodes || !nodes.length) return;
    lines.push('<UL>');
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      var head = '<LI>';
      if (n.title || n.path) {
        head += '<OBJECT type="text/sitemap">';
        if (n.title) head += '<param name="Name" value="' + escapeHtml(n.title) + '">';
        if (n.path) head += '<param name="Local" value="' + escapeHtml(n.path) + '">';
        head += '</OBJECT>';
      }
      lines.push(head);
      renderTree(n.children, lines);
      lines.push('</LI>');
    }
    lines.push('</UL>');
  }

  function buildHhc(tree, title) {
    var lines = [];
    lines.push('<!DOCTYPE HTML PUBLIC "-//IETF//DTD HTML//EN">');
    lines.push('<HTML><HEAD>');
    lines.push('<meta http-equiv="Content-Type" content="text/html; charset=utf-8">');
    lines.push('<meta name="GENERATOR" content="WpsChmWriter">');
    lines.push('<TITLE>' + escapeHtml(title) + '</TITLE>');
    lines.push('</HEAD><BODY>');
    lines.push('<OBJECT type="text/site properties"><param name="ImageType" value="Folder"></OBJECT>');
    renderTree(tree, lines);
    lines.push('</BODY></HTML>');
    return lines.join('\n');
  }

  /* 收集树里 path -> title 的映射，供 #TOPICS 使用 */
  function collectTitles(nodes, map) {
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      if (n.path && !Object.prototype.hasOwnProperty.call(map, n.path)) map[n.path] = n.title;
      collectTitles(n.children, map);
    }
    return map;
  }

  function countNodes(nodes) {
    var total = 0;
    for (var i = 0; i < nodes.length; i++) total += 1 + countNodes(nodes[i].children);
    return total;
  }

  /* =======================================================================
   * 六、HTML 的 UTF-8 声明
   * ===================================================================== */

  /* 若 HTML 里没有声明字符集，则在 <head> 后补一个 <meta charset="utf-8">。
   * 已声明过的文件内容保持原样（保证字节级不变）。 */
  function ensureCharsetMeta(bytes) {
    var probe = '';
    var n = Math.min(bytes.length, 2048);
    for (var i = 0; i < n; i++) probe += String.fromCharCode(bytes[i]);
    if (/charset\s*=/i.test(probe)) return bytes;

    var meta = '<meta charset="utf-8">';
    var at = -1;
    var headMatch = /<head\b[^>]*>/i.exec(probe);
    if (headMatch) {
      at = headMatch.index + headMatch[0].length;
    } else {
      var htmlMatch = /<html\b[^>]*>/i.exec(probe);
      if (htmlMatch) {
        at = htmlMatch.index + htmlMatch[0].length;
      } else {
        var docMatch = /<!doctype[^>]*>/i.exec(probe);
        at = docMatch ? docMatch.index + docMatch[0].length : 0;
      }
    }
    if (at < 0 || at > bytes.length) at = 0;

    var insert = utf8Encode(meta);
    var out = new Uint8Array(bytes.length + insert.length);
    out.set(bytes.subarray(0, at), 0);
    out.set(insert, at);
    out.set(bytes.subarray(at), at + insert.length);
    return out;
  }

  /* =======================================================================
   * 七、目录段（ITSP + PMGL）
   * ===================================================================== */

  function encodeEntry(nameBytes, section, offset, length) {
    var buf = new Buf(nameBytes.length + 24);
    encintTo(buf, nameBytes.length);
    buf.bytes(nameBytes);
    encintTo(buf, section);
    encintTo(buf, offset);
    encintTo(buf, length);
    return buf.out();
  }

  /* 一个 PMGL 块：0x14 字节块头 + 条目 + 补 0 + quickref 表 + 条目数 */
  function Chunk(number) {
    this.number = number;
    this.parts = [];
    this.offsets = [];   // 每个条目相对块首的偏移
    this.size = 0;
    this.count = 0;
  }
  Chunk.prototype.canAdd = function (entryLen) {
    var count = this.count + 1;
    var newSize = this.size + entryLen;
    var free = CHUNK_SIZE - ENTRY_BASE - newSize;
    /* quickref 槽数 = floor((count-1) / 组大小)，需要 2*(槽数+1) 字节 */
    var slots = count > 1 ? Math.floor((count - 1) / QUICKREF_GROUP) : 0;
    return free >= 2 * (slots + 1);
  };
  Chunk.prototype.add = function (entryBytes) {
    this.offsets[this.count] = ENTRY_BASE + this.size;
    this.parts.push(entryBytes);
    this.size += entryBytes.length;
    this.count++;
  };
  Chunk.prototype.serialize = function (prev, next) {
    var buf = new Buf(CHUNK_SIZE);
    buf.ascii('PMGL');
    buf.u32(CHUNK_SIZE - ENTRY_BASE - this.size);  // 剩余空间
    buf.u32(0);                                    // 未知（固定 0）
    buf.u32(prev);                                 // 前一块编号
    buf.u32(next);                                 // 后一块编号
    for (var i = 0; i < this.parts.length; i++) buf.bytes(this.parts[i]);

    var slots = this.count > 1 ? Math.floor((this.count - 1) / QUICKREF_GROUP) : 0;
    var quickrefStart = CHUNK_SIZE - 2 * (slots + 1);
    buf.pad(quickrefStart);
    /* quickref 从"最大索引"往小写：第 k 个槽指向条目 k*组大小（k 从 slots 递减到 1） */
    for (var k = slots; k >= 1; k--) buf.u16(this.offsets[k * QUICKREF_GROUP]);
    buf.u16(this.count);   // 块内条目数（块尾最后 2 字节）
    return buf.out();
  };

  /* 把所有条目切成 PMGL 块，返回 { data, chunkCount } */
  function buildDirSection(entries) {
    var chunks = [];
    var current = new Chunk(0);
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i];
      var bytes = encodeEntry(e.nameBytes, 0, e.offset, e.length);
      if (bytes.length + ENTRY_BASE + 2 > CHUNK_SIZE) {
        fail('单个目录条目过大（' + e.path + '，名字 ' + e.nameBytes.length + ' 字节）');
      }
      if (!current.canAdd(bytes.length)) {
        chunks.push(current);
        current = new Chunk(chunks.length);
      }
      current.add(bytes);
    }
    if (current.count > 0 || !chunks.length) chunks.push(current);

    var buf = new Buf(DIR_HEADER_LEN + chunks.length * CHUNK_SIZE);
    /* ITSP 头（0x54 字节） */
    buf.ascii('ITSP');
    buf.u32(1);                                   // 版本
    buf.u32(DIR_HEADER_LEN);                      // 头长度
    buf.u32(0x0A);                                // 未知（真实文件为 0x0A）
    buf.u32(CHUNK_SIZE);                          // 块大小
    buf.u32(DENSITY);                             // quickref 密度
    buf.u32(1);                                   // 索引树深度：1（无 PMGI）
    buf.u32(0xFFFFFFFF);                          // 根索引块编号：无
    buf.u32(0);                                   // 首个 PMGL 块编号
    buf.u32(chunks.length - 1);                   // 末个 PMGL 块编号
    buf.u32(0xFFFFFFFF);                          // 未知（真实文件为 -1）
    buf.u32(chunks.length);                       // 块总数
    buf.u32(LANG_ZH_CN);                          // 语言
    buf.bytes(new Uint8Array(GUID_ITSP));         // GUID
    buf.u32(DIR_HEADER_LEN);                      // 头长度（重复）
    buf.u32(0xFFFFFFFF).u32(0xFFFFFFFF).u32(0xFFFFFFFF);

    for (var c = 0; c < chunks.length; c++) {
      var prev = c === 0 ? 0xFFFFFFFF : c - 1;
      var next = c === chunks.length - 1 ? 0xFFFFFFFF : c + 1;
      buf.bytes(chunks[c].serialize(prev, next));
    }
    return { data: buf.out(), chunkCount: chunks.length };
  }

  /* =======================================================================
   * 八、主流程
   * ===================================================================== */

  function normalizeFiles(files) {
    if (!files || !files.length) fail('文件列表为空');
    var out = [];
    var seen = {};
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      if (!f || f.path == null) fail('第 ' + i + ' 项缺少 path');
      var path = normalizePath(f.path);
      if (path.charAt(0) === '#' || path.indexOf('::') === 0) {
        fail('路径不能以 "#" 或 "::" 开头（与 CHM 内部文件冲突）：' + path);
      }
      var key = path.toLowerCase();
      if (Object.prototype.hasOwnProperty.call(seen, key)) {
        fail('文件路径重复（CHM 路径不区分大小写）：' + path);
      }
      seen[key] = true;
      var data = toBytes(f.data, path);
      if (/\.html?$/i.test(path)) data = ensureCharsetMeta(data);
      out.push({ path: path, data: data });
    }
    return out;
  }

  function hasPath(list, path) {
    var key = String(path).toLowerCase();
    for (var i = 0; i < list.length; i++) {
      if (list[i].path.toLowerCase() === key) return true;
    }
    return false;
  }

  function uniquePath(list, preferred) {
    var base = normalizePath(preferred);
    if (!hasPath(list, base)) return base;
    var dot = base.lastIndexOf('.');
    var stem = dot > 0 ? base.substring(0, dot) : base;
    var ext = dot > 0 ? base.substring(dot) : '';
    for (var i = 1; i < 1000; i++) {
      var candidate = stem + '_' + i + ext;
      if (!hasPath(list, candidate)) return candidate;
    }
    fail('无法为目录文件找到不冲突的名字：' + preferred);
  }

  function pickDefaultPage(files, requested) {
    if (requested) {
      var want = normalizePath(requested);
      if (!hasPath(files, want)) fail('默认页不在文件列表中：' + requested);
      return want;
    }
    var key = 'index.html';
    for (var i = 0; i < files.length; i++) {
      if (files[i].path.toLowerCase() === key) return files[i].path;
    }
    for (var k = 0; k < files.length; k++) {
      if (/\.html?$/i.test(files[k].path)) return files[k].path;
    }
    return files[0].path;
  }

  function build(files, options) {
    var opts = options || {};
    var list = normalizeFiles(files);

    /* ---- 标题 / 默认页 ---- */
    var title = opts.title == null ? '未命名手册' : String(opts.title);
    var defaultPage = pickDefaultPage(list, opts.defaultPage);

    /* ---- .hhc 目录树 ---- */
    var existedToc = null;
    for (var i = 0; i < list.length; i++) {
      if (/\.hhc$/i.test(list[i].path)) { existedToc = list[i].path; break; }
    }
    var tree = null;
    var tocPath = existedToc;
    if (!tocPath) {
      tree = opts.hhc ? normalizeTree(opts.hhc) : deriveTree(list.map(function (f) { return f.path; }));
      tocPath = uniquePath(list, opts.hhcName || DEFAULT_TOC_NAME);
      list.push({ path: tocPath, data: utf8Encode(buildHhc(tree, title)) });
    } else if (opts.hhc) {
      tree = normalizeTree(opts.hhc);
    }

    /* 目录条目一律以 "/" 开头（内部文件自带 "::"），并按名字排序 */
    var entries = [];
    for (var e = 0; e < list.length; e++) {
      entries.push({ path: list[e].path, name: '/' + list[e].path, data: list[e].data });
    }

    var titleMap = tree ? collectTitles(tree, {}) : {};

    /* ---- 主题（#TOPICS / #URLSTR / #URLTBL） ---- */
    var topicFiles = [];
    for (var t = 0; t < list.length; t++) {
      if (/\.html?$/i.test(list[t].path)) topicFiles.push(list[t].path);
    }
    var strings = new Strings();
    var urlStr = buildUrlStr(topicFiles, strings);
    var urlTbl = buildUrlTbl(topicFiles.length);
    var topics = [];
    for (var u = 0; u < topicFiles.length; u++) {
      var p = topicFiles[u];
      var label = Object.prototype.hasOwnProperty.call(titleMap, p) && titleMap[p]
        ? titleMap[p]
        : (p.split('/').pop() || p).replace(/\.[^.]+$/, '');
      topics.push({
        titleOff: strings.off(label),
        urlStrOff: urlStr.offsets[u],
        urlTblOff: urlTblOffsetOf(u)
      });
      writeUrlTblEntry(urlTbl, u, u, urlStr.offsets[u]);
    }

    /* ---- #WINDOWS 需要的字符串 ---- */
    var winStrings = {
      name: strings.off(WINDOW_NAME),
      title: strings.off(title),
      tocFile: strings.off(tocPath),
      indexFile: 0,
      homeFile: strings.off(defaultPage)
    };

    /* ---- #IDXHDR / #SYSTEM ---- */
    var ft = filetime();
    var topicCount = tree ? countNodes(tree) : topicFiles.length;
    var idxHdr = buildIdxHdr({
      timestamp: unixNow(),
      topicCount: topicCount
    });
    var system = buildSystem({
      langId: LANG_ZH_CN,
      unixTime: unixNow(),
      filetimeLo: ft.lo,
      filetimeHi: ft.hi,
      title: title,
      defaultPage: defaultPage,
      compiledName: ((opts.compiledName || title) + '').toLowerCase().replace(/[\\/:*?"<>|\s]+/g, '_'),
      windowName: WINDOW_NAME,
      tocFile: tocPath,
      indexFile: '',
      idxHdr: idxHdr
    });

    /* ---- 内部文件条目 ---- */
    var internals = [
      { name: '/', data: new Uint8Array(0) },
      { name: '/#IDXHDR', data: idxHdr },
      { name: '/#ITBITS', data: new Uint8Array(0) },
      { name: '/#STRINGS', data: strings.data() },
      { name: '/#SYSTEM', data: system },
      { name: '/#TOPICS', data: buildTopics(topics) },
      { name: '/#URLSTR', data: urlStr.data },
      { name: '/#URLTBL', data: urlTbl.out() },
      { name: '/#WINDOWS', data: buildWindows(winStrings) },
      { name: '::DataSpace/NameList', data: buildNameList(['Uncompressed']) }
    ];
    for (var n = 0; n < internals.length; n++) {
      entries.push({
        path: internals[n].name,
        name: internals[n].name,
        data: internals[n].data
      });
    }

    /* ---- 按名字排序（PMGL 是排序目录，必须按 CHM 的比较规则排） ---- */
    for (var s = 0; s < entries.length; s++) entries[s].nameBytes = utf8Encode(entries[s].name);
    entries.sort(byEntryName);

    /* ---- 内容段布局：偏移相对内容段起点 ---- */
    var contentLen = 0;
    for (var o2 = 0; o2 < entries.length; o2++) {
      entries[o2].offset = contentLen;
      entries[o2].length = entries[o2].data.length;
      contentLen += entries[o2].data.length;
    }

    /* ---- 目录段 ---- */
    var dir = buildDirSection(entries);
    var dirOffset = ITSF_HEADER_LEN + FILESIZE_LEN;
    var contentOffset = dirOffset + dir.data.length;
    var totalSize = contentOffset + contentLen;

    var out = new Uint8Array(totalSize);

    /* ITSF 头 */
    var head = new Buf(ITSF_HEADER_LEN);
    head.ascii('ITSF');
    head.u32(3);                        // 版本
    head.u32(ITSF_HEADER_LEN);          // 头长度
    head.u32(1);                        // 未知（固定 1）
    head.u32(unixNow());                // 时间戳
    head.u32(LANG_ZH_CN);               // 语言：简体中文
    head.bytes(new Uint8Array(GUID_ITSF_1));
    head.bytes(new Uint8Array(GUID_ITSF_2));
    head.u64(ITSF_HEADER_LEN);          // 段 0 偏移（文件长度段）
    head.u64(FILESIZE_LEN);             // 段 0 长度
    head.u64(dirOffset);                // 段 1（目录段）偏移
    head.u64(dir.data.length);          // 段 1 长度
    head.u64(contentOffset);            // 内容段偏移
    out.set(head.out(), 0);

    /* 文件长度段 */
    var fileSize = new Buf(FILESIZE_LEN);
    fileSize.u32(0x000001FE);
    fileSize.u32(0);
    fileSize.u64(totalSize);
    fileSize.pad(FILESIZE_LEN);
    out.set(fileSize.out(), ITSF_HEADER_LEN);

    /* 目录段 */
    out.set(dir.data, dirOffset);

    /* 内容段 */
    for (var w = 0; w < entries.length; w++) {
      if (entries[w].data.length) {
        out.set(entries[w].data, contentOffset + entries[w].offset);
      }
    }
    return out;
  }

  /* =======================================================================
   * 九、导出
   * ===================================================================== */

  var WpsChmWriter = {
    build: build,
    version: '1.0.0'
  };

  if (typeof window !== 'undefined') window.WpsChmWriter = WpsChmWriter;
  if (typeof module !== 'undefined' && module.exports) module.exports = WpsChmWriter;
  if (typeof root !== 'undefined' && root && !root.WpsChmWriter) root.WpsChmWriter = WpsChmWriter;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this));
