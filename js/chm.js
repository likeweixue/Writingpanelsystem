/*!
 * chm.js —— 纯 JS 实现的 CHM（Microsoft Compiled HTML Help / ITSF 格式）解析器
 *
 * 不依赖任何第三方库，浏览器（window.WpsChm）与 Node（require）通用。
 *
 * 解析流程：
 *   ITSF 头 -> 头段表(2 项) -> 目录段(ITSP + PMGL/PMGI 分块) -> 内容段 0
 *   -> ::DataSpace/Storage/<段名>/Content + ControlData(LZXC) + ResetTable
 *   -> LZX 解压（window bits 16 / 每 2 个 32K 帧重置状态机）
 *   -> 目录条目切片 -> 文本按 meta/charset 或 GBK 解码 -> .hhc/.hhk 目录树
 *
 * 用法：
 *   var h = WpsChm.open(arrayBuffer);
 *   if (h.error) { ... }
 *   h.files            // [{ path, size, section }]
 *   h.getFile('a.html')// Uint8Array
 *   h.getText('a.html')// string
 *   h.getIndex()       // [{ title, path, children: [...] }]
 */
(function (root) {
  'use strict';

  /* =======================================================================
   * 一、基础工具
   * ===================================================================== */

  var SIG_ITSF = 0x46535449; // 'ITSF'（小端读取后的值）
  var SIG_ITSP = 0x50535449; // 'ITSP'
  var SIG_PMGL = 0x4C474D50; // 'PMGL'
  var SIG_PMGI = 0x49474D50; // 'PMGI'
  var SIG_LZXC = 0x43585A4C; // 'LZXC'

  function chmError(msg) {
    var e = new Error(msg);
    e.isChmError = true;
    return e;
  }

  function toBytes(input) {
    if (!input) throw chmError('空的 CHM 数据');
    if (input instanceof Uint8Array) return input;
    if (typeof ArrayBuffer !== 'undefined' && input instanceof ArrayBuffer) return new Uint8Array(input);
    if (input.buffer && typeof input.byteLength === 'number' && input.buffer instanceof ArrayBuffer) {
      // Buffer / TypedArray / DataView
      return new Uint8Array(input.buffer, input.byteOffset || 0, input.byteLength);
    }
    if (Array.isArray(input)) return new Uint8Array(input);
    throw chmError('不支持的输入类型，请传入 Uint8Array 或 ArrayBuffer');
  }

  function hex(n) {
    return '0x' + (n >>> 0).toString(16);
  }

  /* 轻量字节读取器（小端） */
  function Reader(bytes) {
    this.b = bytes;
    this.length = bytes.length;
  }
  Reader.prototype.check = function (off, len) {
    if (off < 0 || off + len > this.length) {
      throw chmError('读取越界：offset=' + hex(off) + ' len=' + len + ' 文件大小=' + this.length);
    }
  };
  Reader.prototype.u8 = function (off) { this.check(off, 1); return this.b[off]; };
  Reader.prototype.u16 = function (off) {
    this.check(off, 2);
    return this.b[off] | (this.b[off + 1] << 8);
  };
  Reader.prototype.u32 = function (off) {
    this.check(off, 4);
    return (this.b[off] | (this.b[off + 1] << 8) | (this.b[off + 2] << 16) | (this.b[off + 3] << 24)) >>> 0;
  };
  Reader.prototype.i32 = function (off) { return this.u32(off) | 0; };
  Reader.prototype.u64 = function (off) {
    this.check(off, 8);
    var lo = this.u32(off);
    var hi = this.u32(off + 4);
    if (hi > 0x200000) throw chmError('64 位偏移过大：' + hex(hi) + ':' + hex(lo));
    return hi * 4294967296 + lo;
  };
  Reader.prototype.ascii = function (off, len) {
    this.check(off, len);
    var s = '';
    for (var i = 0; i < len; i++) s += String.fromCharCode(this.b[off + i]);
    return s;
  };
  Reader.prototype.utf8 = function (off, len) {
    this.check(off, len);
    var slice = this.b.subarray(off, off + len);
    if (typeof TextDecoder !== 'undefined') {
      try { return new TextDecoder('utf-8').decode(slice); } catch (e) { /* fallthrough */ }
    }
    var s = '';
    for (var i = 0; i < slice.length; i++) {
      var c = slice[i];
      if (c < 0x80) s += String.fromCharCode(c);
      else if (c >= 0xC0 && c < 0xE0 && i + 1 < slice.length) {
        s += String.fromCharCode(((c & 0x1F) << 6) | (slice[++i] & 0x3F));
      } else if (c >= 0xE0 && c < 0xF0 && i + 2 < slice.length) {
        s += String.fromCharCode(((c & 0x0F) << 12) | ((slice[i + 1] & 0x3F) << 6) | (slice[i + 2] & 0x3F));
        i += 2;
      } else if (c >= 0xF0 && i + 3 < slice.length) {
        var cp = ((c & 0x07) << 18) | ((slice[i + 1] & 0x3F) << 12) | ((slice[i + 2] & 0x3F) << 6) | (slice[i + 3] & 0x3F);
        i += 3;
        cp -= 0x10000;
        s += String.fromCharCode(0xD800 + (cp >> 10), 0xDC00 + (cp & 0x3FF));
      } else {
        s += '\uFFFD';
      }
    }
    return s;
  };

  /* ENCINT：变长整数。高位表示"还有后续字节"，字节按大端顺序存放。
   * 例：$EA $15 -> ((0xEA & 0x7F) << 7) | 0x15 = 0x3515 */
  Reader.prototype.encint = function (pos, limit) {
    var val = 0;
    var count = 0;
    var b;
    do {
      if (pos >= limit) throw chmError('ENCINT 越界');
      b = this.b[pos++];
      val = val * 128 + (b & 0x7F);
      count++;
      if (count > 6) throw chmError('ENCINT 编码异常');
    } while (b & 0x80);
    return { value: val, pos: pos };
  };

  /* =======================================================================
   * 二、LZX 解压器（等价于 libmspack lzxd 的实现）
   * ===================================================================== */

  var LZX_MIN_MATCH = 2;
  var LZX_NUM_CHARS = 256;
  var LZX_NUM_PRIMARY_LENGTHS = 7;
  var LZX_NUM_SECONDARY_LENGTHS = 249;
  var LZX_PRETREE_NUM_ELEMENTS = 20;
  var LZX_ALIGNED_NUM_ELEMENTS = 8;
  var LZX_FRAME_SIZE = 32768;
  var LZX_BLOCKTYPE_VERBATIM = 1;
  var LZX_BLOCKTYPE_ALIGNED = 2;
  var LZX_BLOCKTYPE_UNCOMPRESSED = 3;

  /* 位置槽数量表：window bits 15..25 */
  var POSITION_SLOTS = [30, 32, 34, 36, 38, 42, 50, 66, 98, 162, 290];

  /* extra_bits / position_base 按公式生成：
   * extra_bits[i] = 0 (i<4) ; floor(i/2)-1 (4<=i<36) ; 17 (i>=36)
   * position_base[0] = 0 ; position_base[i] = position_base[i-1] + (1 << extra_bits[i-1]) */
  var EXTRA_BITS = new Uint8Array(290);
  var POSITION_BASE = new Int32Array(290);
  (function () {
    var i;
    for (i = 0; i < 290; i++) {
      EXTRA_BITS[i] = i < 4 ? 0 : (i < 36 ? Math.floor(i / 2) - 1 : 17);
    }
    POSITION_BASE[0] = 0;
    for (i = 1; i < 290; i++) POSITION_BASE[i] = POSITION_BASE[i - 1] + (1 << EXTRA_BITS[i - 1]);
  })();

  /* ---- 位读取器：把输入看作 16 位小端整数序列，从高位往低位取 ---- */
  function BitStream(bytes, startPos) {
    this.b = bytes;
    this.start = startPos;
    this.pos = startPos;      // 下一个待装入缓存的字节
    this.bitbuf = 0;          // 位缓存（高位为下一个待取位）
    this.bitcount = 0;
    this.consumed = 0;        // 已消费位数（相对 start），用于 16 位对齐
    this.eof = false;
  }
  BitStream.prototype.ensure = function (n) {
    while (this.bitcount < n) {
      var b0 = 0, b1 = 0;
      if (this.pos < this.b.length) b0 = this.b[this.pos++]; else this.eof = true;
      if (this.pos < this.b.length) b1 = this.b[this.pos++]; else this.eof = true;
      this.bitbuf = ((this.bitbuf << 16) | (b1 << 8) | b0) >>> 0;
      this.bitcount += 16;
    }
  };
  BitStream.prototype.bits = function (n) {
    if (n === 0) return 0;
    this.ensure(n);
    var v = (this.bitbuf >>> (this.bitcount - n)) & ((1 << n) - 1);
    this.bitcount -= n;
    this.consumed += n;
    return v;
  };
  BitStream.prototype.bit = function () {
    return this.bits(1);
  };
  /* 丢弃到 16 位（字）边界，与 libmspack 的 frame 重对齐等价 */
  BitStream.prototype.align16 = function () {
    if (this.bitcount > 0) this.ensure(16);
    var rem = this.bitcount & 15;
    if (rem) {
      this.bitcount -= rem;
      this.consumed += rem;
    }
  };
  /* 丢弃到字节边界 */
  BitStream.prototype.alignByte = function () {
    var rem = this.consumed & 7;
    if (rem) this.bits(8 - rem);
  };
  /* 丢弃整个位缓存，后续直接从字节流读取（未压缩块用） */
  BitStream.prototype.resetBuffer = function () {
    this.bitbuf = 0;
    this.bitcount = 0;
    this.consumed = (this.pos - this.start) * 8;
  };
  BitStream.prototype.readRaw = function (n) {
    var out = new Uint8Array(n);
    for (var i = 0; i < n; i++) {
      if (this.pos >= this.b.length) throw chmError('LZX 未压缩块数据不足');
      out[i] = this.b[this.pos++];
    }
    this.consumed = (this.pos - this.start) * 8;
    return out;
  };

  /* ---- 规范 Huffman 解码表（按码长逐位下降，无需查表） ---- */
  function HuffTable(lengths, count) {
    var counts = new Int32Array(17);
    var i, len, maxLen = 0;
    for (i = 0; i < count; i++) {
      len = lengths[i];
      if (len > 16) throw chmError('Huffman 码长非法：' + len);
      counts[len]++;
      if (len > maxLen) maxLen = len;
    }
    counts[0] = 0;
    this.counts = counts;
    this.firstCode = new Int32Array(17);
    this.firstIndex = new Int32Array(17);
    this.symbols = new Int32Array(count);
    var code = 0, idx = 0;
    for (len = 1; len <= 16; len++) {
      this.firstCode[len] = code;
      this.firstIndex[len] = idx;
      idx += counts[len];
      code = (code + counts[len]) << 1;
    }
    var fill = new Int32Array(17);
    for (len = 1; len <= 16; len++) fill[len] = this.firstIndex[len];
    for (i = 0; i < count; i++) {
      len = lengths[i];
      if (len) this.symbols[fill[len]++] = i;
    }
    this.maxLen = maxLen;
    this.empty = maxLen === 0;
  }
  HuffTable.prototype.decode = function (bs) {
    var code = 0;
    var counts = this.counts, firstCode = this.firstCode, symbols = this.symbols, firstIndex = this.firstIndex;
    for (var len = 1; len <= this.maxLen; len++) {
      code = (code << 1) | bs.bit();
      var c = counts[len];
      if (c && (code - firstCode[len]) < c) {
        return symbols[firstIndex[len] + (code - firstCode[len])];
      }
    }
    throw chmError('LZX Huffman 解码失败（无效码字）');
  };

  /* ---- 读取码长表（pre-tree + RLE 差分） ---- */
  function readLengths(bs, lens, first, last) {
    var i;
    var preLen = new Uint8Array(LZX_PRETREE_NUM_ELEMENTS);
    for (i = 0; i < LZX_PRETREE_NUM_ELEMENTS; i++) preLen[i] = bs.bits(4);
    var preTable = new HuffTable(preLen, LZX_PRETREE_NUM_ELEMENTS);

    var x = first;
    while (x < last) {
      var z = preTable.decode(bs);
      if (z === 17) {
        var run17 = bs.bits(4) + 4;
        while (run17-- > 0 && x < last) lens[x++] = 0;
      } else if (z === 18) {
        var run18 = bs.bits(5) + 20;
        while (run18-- > 0 && x < last) lens[x++] = 0;
      } else if (z === 19) {
        var run19 = bs.bits(1) + 4;
        var z2 = preTable.decode(bs);
        var v = lens[x] - z2; if (v < 0) v += 17;
        while (run19-- > 0 && x < last) lens[x++] = v;
      } else {
        var nv = lens[x] - z; if (nv < 0) nv += 17;
        lens[x++] = nv;
      }
    }
  }

  /* E8（Intel 调用地址）还原，仅当流里出现字面量 0xE8 且 intel_filesize != 0 时使用 */
  function e8Transform(out, start, frameSize, curpos, filesize) {
    var dataEnd = start + frameSize - 10;
    var p = start;
    while (p < dataEnd) {
      if (out[p++] !== 0xE8) { curpos++; continue; }
      var absOff = (out[p] | (out[p + 1] << 8) | (out[p + 2] << 16) | (out[p + 3] << 24));
      if (absOff >= -curpos && absOff < filesize) {
        var relOff = absOff >= 0 ? (absOff - curpos) : (absOff + filesize);
        out[p] = relOff & 0xFF;
        out[p + 1] = (relOff >> 8) & 0xFF;
        out[p + 2] = (relOff >> 16) & 0xFF;
        out[p + 3] = (relOff >> 24) & 0xFF;
      }
      p += 4;
      curpos += 5;
    }
  }

  /**
   * 解压一段 CHM 压缩数据（连续流，从头解到底）。
   * @param {Uint8Array} bytes    整个文件字节
   * @param {number} startPos     压缩流在文件中的起始偏移
   * @param {number} outLength    期望输出长度（已按 reset interval 向上取整）
   * @param {number} windowBits   LZX 窗口位数（CHM 通常 16）
   * @param {number} resetFrames  reset interval（单位：32KB 帧）
   * @param {object} log          可选的调试日志收集器
   */
  function lzxDecompress(bytes, startPos, outLength, windowBits, resetFrames, log) {
    var windowSize = 1 << windowBits;
    var numOffsets = POSITION_SLOTS[windowBits - 15] << 3;
    var mainElements = LZX_NUM_CHARS + numOffsets;

    var window = new Uint8Array(windowSize);
    var out = new Uint8Array(outLength);
    var mainLen = new Uint8Array(mainElements);
    var lengthLen = new Uint8Array(LZX_NUM_SECONDARY_LENGTHS + 1);
    var alignedLen = new Uint8Array(LZX_ALIGNED_NUM_ELEMENTS);

    var bs = new BitStream(bytes, startPos);

    var R0 = 1, R1 = 1, R2 = 1;
    var headerRead = false;
    var intelFilesize = 0;
    var intelStarted = false;
    var blockType = 0;
    var blockLength = 0;
    var blockRemaining = 0;
    var mainTable = null, lengthTable = null, alignedTable = null;

    var framePosn = 0;
    var windowPosn = 0;
    var frame = 0;
    var offset = 0;      // 已输出字节数
    var blocks = 0, frames = 0, resets = 0;

    function resetState() {
      R0 = 1; R1 = 1; R2 = 1;
      headerRead = false;
      blockRemaining = 0;
      blockType = 0;
      for (var i = 0; i < mainElements; i++) mainLen[i] = 0;
      for (i = 0; i < LZX_NUM_SECONDARY_LENGTHS; i++) lengthLen[i] = 0;
      resets++;
    }

    while (offset < outLength) {
      /* 每 resetFrames 个帧，LZX 状态机完全重置 */
      if (resetFrames > 0 && (frame % resetFrames) === 0) {
        if (blockRemaining) {
          // 格式瑕疵，尽量继续
          if (log) log.push('警告：reset 时块内仍剩 ' + blockRemaining + ' 字节');
        }
        resetState();
      }

      /* 流头部：1 bit 标志 + 可选 32bit intel filesize */
      if (!headerRead) {
        if (bs.bit()) {
          var hi = bs.bits(16);
          var lo = bs.bits(16);
          intelFilesize = (hi << 16) | lo;
        } else {
          intelFilesize = 0;
        }
        headerRead = true;
      }

      var frameSize = Math.min(LZX_FRAME_SIZE, outLength - offset);
      var bytesTodo = framePosn + frameSize - windowPosn;

      while (bytesTodo > 0) {
        if (blockRemaining === 0) {
          /* 奇数长度的未压缩块之后要补齐一个字节 */
          if (blockType === LZX_BLOCKTYPE_UNCOMPRESSED && (blockLength & 1)) {
            bs.resetBuffer();
            bs.readRaw(1);
          }
          blockType = bs.bits(3);
          var blHi = bs.bits(16);
          var blLo = bs.bits(8);
          blockLength = (blHi << 8) | blLo;
          blockRemaining = blockLength;
          blocks++;

          if (blockType === LZX_BLOCKTYPE_ALIGNED) {
            for (var ai = 0; ai < LZX_ALIGNED_NUM_ELEMENTS; ai++) alignedLen[ai] = bs.bits(3);
            alignedTable = new HuffTable(alignedLen, LZX_ALIGNED_NUM_ELEMENTS);
            /* fallthrough 到 verbatim */
          }
          if (blockType === LZX_BLOCKTYPE_ALIGNED || blockType === LZX_BLOCKTYPE_VERBATIM) {
            readLengths(bs, mainLen, 0, LZX_NUM_CHARS);
            readLengths(bs, mainLen, LZX_NUM_CHARS, mainElements);
            mainTable = new HuffTable(mainLen, mainElements);
            if (mainLen[0xE8] !== 0) intelStarted = true;
            readLengths(bs, lengthLen, 0, LZX_NUM_SECONDARY_LENGTHS);
            lengthTable = new HuffTable(lengthLen, LZX_NUM_SECONDARY_LENGTHS);
          } else if (blockType === LZX_BLOCKTYPE_UNCOMPRESSED) {
            intelStarted = true;
            bs.resetBuffer();
            var raw = bs.readRaw(12);
            R0 = (raw[0] | (raw[1] << 8) | (raw[2] << 16) | (raw[3] << 24)) >>> 0;
            R1 = (raw[4] | (raw[5] << 8) | (raw[6] << 16) | (raw[7] << 24)) >>> 0;
            R2 = (raw[8] | (raw[9] << 8) | (raw[10] << 16) | (raw[11] << 24)) >>> 0;
            if (R0 >= windowSize || R1 >= windowSize || R2 >= windowSize) {
              throw chmError('LZX 未压缩块 R0/R1/R2 超出窗口');
            }
          } else {
            throw chmError('LZX 非法块类型：' + blockType + '（位置 ' + hex(bs.pos) + '）');
          }
        }

        var thisRun = Math.min(blockRemaining, bytesTodo);
        bytesTodo -= thisRun;
        blockRemaining -= thisRun;

        if (blockType === LZX_BLOCKTYPE_UNCOMPRESSED) {
          var need = thisRun;
          bs.resetBuffer();
          while (need > 0) {
            var chunk = Math.min(need, 4096);
            var rb = bs.readRaw(chunk);
            window.set(rb, windowPosn);
            windowPosn += chunk;
            need -= chunk;
          }
        } else {
          while (thisRun > 0) {
            var mainElement = mainTable.decode(bs);
            if (mainElement < LZX_NUM_CHARS) {
              window[windowPosn++] = mainElement;
              thisRun--;
            } else {
              mainElement -= LZX_NUM_CHARS;
              var matchLength = mainElement & LZX_NUM_PRIMARY_LENGTHS;
              if (matchLength === LZX_NUM_PRIMARY_LENGTHS) {
                if (!lengthTable || lengthTable.empty) throw chmError('LZX 需要长度树但长度树为空');
                matchLength += lengthTable.decode(bs);
              }
              matchLength += LZX_MIN_MATCH;

              var matchOffset = mainElement >> 3;
              if (matchOffset === 0) {
                matchOffset = R0;
              } else if (matchOffset === 1) {
                matchOffset = R1; R1 = R0; R0 = matchOffset;
              } else if (matchOffset === 2) {
                matchOffset = R2; R2 = R0; R0 = matchOffset;
              } else {
                var extra = matchOffset >= 36 ? 17 : EXTRA_BITS[matchOffset];
                matchOffset = POSITION_BASE[matchOffset] - 2;
                if (extra >= 3 && blockType === LZX_BLOCKTYPE_ALIGNED) {
                  if (extra > 3) matchOffset += bs.bits(extra - 3) << 3;
                  matchOffset += alignedTable.decode(bs);
                } else if (extra) {
                  matchOffset += bs.bits(extra);
                }
                R2 = R1; R1 = R0; R0 = matchOffset;
              }

              if (windowPosn + matchLength > windowSize) {
                throw chmError('LZX 匹配越出窗口边界（windowPosn=' + windowPosn + ' len=' + matchLength + '）');
              }
              if (matchOffset > windowPosn && matchOffset > offset) {
                // 参考数据越界（流损坏）
                throw chmError('LZX 匹配偏移超出已解压数据（offset=' + matchOffset + '）');
              }

              var dest = windowPosn;
              var remaining = matchLength;
              var src;
              if (matchOffset > windowPosn) {
                var j = matchOffset - windowPosn;
                if (j > windowSize) throw chmError('LZX 匹配偏移超出窗口');
                src = windowSize - j;
                if (j < remaining) {
                  remaining -= j;
                  while (j-- > 0) window[dest++] = window[src++];
                  src = 0;
                }
                while (remaining-- > 0) window[dest++] = window[src++];
              } else {
                src = windowPosn - matchOffset;
                while (remaining-- > 0) window[dest++] = window[src++];
              }
              thisRun -= matchLength;
              windowPosn += matchLength;
            }
          }
        }

        /* 匹配跨过 thisRun 边界（正常现象，修正块剩余量） */
        if (thisRun < 0) {
          if (-thisRun > blockRemaining) {
            throw chmError('LZX 解码超出块末尾 ' + (-thisRun) + ' 字节（块剩余 ' + blockRemaining + '）');
          }
          blockRemaining -= -thisRun;
        }
      }

      if (windowPosn - framePosn !== frameSize) {
        throw chmError('LZX 帧长度不符：得到 ' + (windowPosn - framePosn) + '，期望 ' + frameSize);
      }

      /* 帧边界：输入重新对齐到 16 位 */
      bs.align16();

      /* 拷出这一帧 */
      out.set(window.subarray(framePosn, framePosn + frameSize), offset);

      /* E8 调用地址还原 */
      if (intelStarted && intelFilesize && frame < 32768 && frameSize > 10) {
        e8Transform(out, offset, frameSize, offset, intelFilesize);
      }

      offset += frameSize;
      framePosn += frameSize;
      frame++;
      frames++;
      if (windowPosn === windowSize) windowPosn = 0;
      if (framePosn === windowSize) framePosn = 0;
    }

    if (log) log.push('LZX 完成：输出 ' + offset + ' 字节，' + blocks + ' 个块，' + frames + ' 帧，' + resets + ' 次状态重置');
    return out;
  }

  /* =======================================================================
   * 三、CHM 结构解析
   * ===================================================================== */

  function parseItsf(r) {
    var sig = r.u32(0);
    if (sig !== SIG_ITSF) throw chmError('不是有效的 CHM 文件（缺少 ITSF 标识）');
    var version = r.u32(4);
    if (version !== 2 && version !== 3) {
      throw chmError('暂不支持的 CHM 版本 ' + version + '（仅支持 ITSF v2 / v3）');
    }
    var headerLen = r.u32(8);
    if (headerLen < 0x60) throw chmError('ITSF 头长度异常：' + hex(headerLen));

    /* 头段表：2 项，每项 16 字节（QWORD 偏移 + QWORD 长度） */
    var sec0 = { offset: r.u64(0x38), length: r.u64(0x40) };
    var sec1 = { offset: r.u64(0x48), length: r.u64(0x50) };

    var contentOffset;
    if (version >= 3) {
      contentOffset = r.u64(0x58);
    } else {
      contentOffset = sec1.offset + sec1.length;
    }
    if (!contentOffset || contentOffset >= r.length) {
      throw chmError('内容段偏移非法：' + hex(contentOffset));
    }
    return {
      version: version,
      headerLen: headerLen,
      langId: r.u32(0x14),
      fileSizeSection: sec0,
      dirSection: sec1,
      contentOffset: contentOffset
    };
  }

  /* 目录段：ITSP 头 + PMGL/PMGI 分块 */
  function parseDirectory(r, itsf, log) {
    var base = itsf.dirSection.offset;
    if (r.u32(base) !== SIG_ITSP) throw chmError('目录段缺少 ITSP 标识（偏移 ' + hex(base) + '）');
    var dirVersion = r.u32(base + 4);
    var dirHeaderLen = r.u32(base + 8);
    var chunkSize = r.u32(base + 0x10);
    var density = r.u32(base + 0x14);
    var depth = r.u32(base + 0x18);
    var rootIndexChunk = r.i32(base + 0x1C);
    var firstListingChunk = r.u32(base + 0x20);
    var lastListingChunk = r.u32(base + 0x24);
    var numChunks = r.u32(base + 0x2C);

    if (chunkSize <= 0 || chunkSize > 0x10000) throw chmError('目录分块大小异常：' + chunkSize);
    if (!dirHeaderLen || dirHeaderLen > itsf.dirSection.length) throw chmError('目录头长度异常');

    var chunkBase = base + dirHeaderLen;
    var quickrefDensity = 1 + (1 << density);
    var entries = [];
    var chunkNo = firstListingChunk;
    var guard = 0;

    while (chunkNo !== 0xFFFFFFFF && guard++ < Math.min(4096 + numChunks, 65536)) {
      var chunkOff = chunkBase + chunkNo * chunkSize;
      if (chunkOff + chunkSize > r.length) {
        throw chmError('目录分块越界：chunk ' + chunkNo + ' @ ' + hex(chunkOff));
      }
      var sig = r.u32(chunkOff);
      if (sig !== SIG_PMGL) {
        /* PMGL 链由每块头部的 "下一块编号" 串起来，遇到非 PMGL 视为链结束 */
        if (entries.length) break;
        throw chmError('目录分块标识异常：' + hex(sig) + ' @ ' + hex(chunkOff));
      }
      var nextChunk = r.u32(chunkOff + 0x10);
      var chunkEnd = chunkOff + chunkSize;
      var numEntries = r.u16(chunkEnd - 2);
      var p = chunkOff + 0x14;
      var entryLimit = chunkEnd - 2;
      var parsed = 0;
      while (parsed < numEntries && p < entryLimit) {
        var nameLenRes = r.encint(p, entryLimit);
        var nameLen = nameLenRes.value;
        p = nameLenRes.pos;
        if (nameLen === 0 || p + nameLen > entryLimit) break;
        var name = r.utf8(p, nameLen);
        p += nameLen;
        var secRes = r.encint(p, entryLimit); p = secRes.pos;
        var offRes = r.encint(p, entryLimit); p = offRes.pos;
        var lenRes = r.encint(p, entryLimit); p = lenRes.pos;
        entries.push({
          rawName: name,
          section: secRes.value,
          offset: offRes.value,
          length: lenRes.value
        });
        parsed++;
      }
      chunkNo = nextChunk;
    }

    if (!entries.length) throw chmError('CHM 目录为空');
    if (log) log.push('目录：' + entries.length + ' 个条目，' + (depth > 1 ? '含 PMGI 索引' : '单块') + '，density=' + quickrefDensity);
    return entries;
  }

  /* 读取一个目录条目在文件中的原始字节（仅用于 section 0，即未压缩段） */
  function sliceSection0(r, itsf, off, len) {
    var start = itsf.contentOffset + off;
    if (start < 0 || len < 0 || start + len > r.length) {
      throw chmError('段 0 数据越界：offset=' + hex(off) + ' len=' + len);
    }
    return r.b.subarray(start, start + len);
  }

  /* 解析 ::DataSpace/NameList，得到各内容段名称（Uncompressed / MSCompressed ...） */
  function parseNameList(bytes) {
    var r = new Reader(bytes);
    var names = [];
    if (bytes.length < 4) return names;
    var numEntries = r.u16(2);
    var p = 4;
    for (var i = 0; i < numEntries && p + 2 <= bytes.length; i++) {
      var wordLen = r.u16(p); p += 2;
      var s = '';
      for (var k = 0; k < wordLen && p + 1 < bytes.length; k++) {
        s += String.fromCharCode(r.u16(p));
        p += 2;
      }
      if (p + 1 < bytes.length) p += 2; // 结尾 0
      names.push(s);
    }
    return names;
  }

  /* LZXC 控制块 */
  function parseControlData(bytes) {
    var r = new Reader(bytes);
    if (bytes.length < 0x18) throw chmError('ControlData 长度不足');
    var count = r.u32(0);
    if (r.u32(4) !== SIG_LZXC) throw chmError('暂不支持的压缩方式（ControlData 缺少 LZXC 标识，可能是其它压缩/加密变体）');
    var version = r.u32(8);
    var resetInterval = r.u32(12);
    var windowSize = r.u32(16);
    var cacheSize = r.u32(20);
    if (version === 2) {
      resetInterval *= LZX_FRAME_SIZE;
      windowSize *= LZX_FRAME_SIZE;
    } else if (version !== 1) {
      throw chmError('暂不支持的 LZXC 版本 ' + version);
    }
    var windowBits = 0;
    switch (windowSize) {
      case 0x008000: windowBits = 15; break;
      case 0x010000: windowBits = 16; break;
      case 0x020000: windowBits = 17; break;
      case 0x040000: windowBits = 18; break;
      case 0x080000: windowBits = 19; break;
      case 0x100000: windowBits = 20; break;
      case 0x200000: windowBits = 21; break;
      default: throw chmError('暂不支持的 LZX 窗口大小 ' + hex(windowSize));
    }
    if (!resetInterval || resetInterval % LZX_FRAME_SIZE) throw chmError('LZX reset interval 异常：' + resetInterval);
    return {
      version: version,
      count: count,
      resetInterval: resetInterval,
      resetFrames: resetInterval / LZX_FRAME_SIZE,
      windowSize: windowSize,
      windowBits: windowBits,
      cacheSize: cacheSize
    };
  }

  /* ResetTable：给出未压缩总长度与各 32K 块在压缩流中的起点 */
  function parseResetTable(bytes) {
    var r = new Reader(bytes);
    var numEntries = r.u32(4);
    var entrySize = r.u32(8);
    var headerLen = r.u32(12);
    var uncompressedLen = r.u64(0x10);
    var compressedLen = r.u64(0x18);
    var blockSize = r.u64(0x20);
    var offsets = [];
    if (entrySize === 8 && headerLen + numEntries * entrySize <= bytes.length) {
      for (var i = 0; i < numEntries; i++) offsets.push(r.u64(headerLen + i * entrySize));
    }
    return {
      numEntries: numEntries,
      uncompressedLen: uncompressedLen,
      compressedLen: compressedLen,
      blockSize: blockSize || LZX_FRAME_SIZE,
      offsets: offsets
    };
  }

  /* =======================================================================
   * 四、编码 / 文本解码
   * ===================================================================== */

  var decoderFailed = {};

  function getDecoder(label) {
    if (typeof TextDecoder === 'undefined') return null;
    if (decoderFailed[label]) return null;
    try {
      return new TextDecoder(label, { fatal: false });
    } catch (e) {
      decoderFailed[label] = true;
      return null;
    }
  }

  function normalizeCharset(cs) {
    cs = String(cs || '').trim().toLowerCase().replace(/^["']|["']$/g, '');
    if (!cs) return '';
    if (cs === 'utf8' || cs === 'utf-8' || cs === 'unicode-1-1-utf-8') return 'utf-8';
    if (cs === 'gb2312' || cs === 'gb_2312' || cs === 'gbk' || cs === 'x-gbk' || cs === 'cp936' ||
        cs === 'ms936' || cs === 'windows-936' || cs === 'gb18030' || cs === 'euc-cn') return 'gb18030';
    if (cs === 'big5' || cs === 'big5-hkscs') return 'big5';
    return cs;
  }

  function decodeWith(bytes, label) {
    var dec = getDecoder(label);
    if (!dec) return null;
    try { return dec.decode(bytes); } catch (e) { return null; }
  }

  function sniffMetaCharset(bytes) {
    var head = '';
    var n = Math.min(bytes.length, 4096);
    for (var i = 0; i < n; i++) {
      var c = bytes[i];
      head += c < 0x80 ? String.fromCharCode(c) : ' ';
    }
    var m = /<meta[^>]+charset\s*=\s*["']?\s*([\w.:-]+)/i.exec(head);
    if (m) return normalizeCharset(m[1]);
    m = /<\?xml[^>]+encoding\s*=\s*["']([\w.:-]+)/i.exec(head);
    if (m) return normalizeCharset(m[1]);
    return '';
  }

  function isValidUtf8(bytes) {
    var dec = getDecoder('utf-8');
    if (!dec) return false;
    // fatal 版 TextDecoder 才能判定非法序列
    try {
      var strict = new TextDecoder('utf-8', { fatal: true });
      strict.decode(bytes);
      return true;
    } catch (e) {
      return false;
    }
  }

  function decodeTextBytes(bytes) {
    if (!bytes || !bytes.length) return '';
    /* BOM */
    if (bytes.length >= 3 && bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF) {
      return (decodeWith(bytes.subarray(3), 'utf-8') || '');
    }
    if (bytes.length >= 2 && bytes[0] === 0xFF && bytes[1] === 0xFE) {
      return (decodeWith(bytes.subarray(2), 'utf-16le') || '');
    }
    if (bytes.length >= 2 && bytes[0] === 0xFE && bytes[1] === 0xFF) {
      return (decodeWith(bytes.subarray(2), 'utf-16be') || '');
    }
    /* HTML meta charset */
    var declared = sniffMetaCharset(bytes);
    if (declared) {
      var t = decodeWith(bytes, declared);
      if (t != null) return t;
    }
    /* 能通过严格 UTF-8 校验就按 UTF-8（避免把 UTF-8 中文当 GBK 解成乱码） */
    if (isValidUtf8(bytes)) {
      var u = decodeWith(bytes, 'utf-8');
      if (u != null) return u;
    }
    /* CHM 里的中文多为 GBK/GB2312 */
    var gb = decodeWith(bytes, 'gb18030') || decodeWith(bytes, 'gbk');
    if (gb != null) return gb;
    return decodeWith(bytes, 'utf-8') || '';
  }

  /* =======================================================================
   * 五、.hhc / .hhk 目录树解析
   * ===================================================================== */

  function stripAnchor(p) {
    if (!p) return '';
    var i = p.indexOf('#');
    var base = i >= 0 ? p.substring(0, i) : p;
    base = base.replace(/\\/g, '/');
    try { base = decodeURIComponent(base); } catch (e) { /* keep */ }
    return base;
  }

  function makeNode(title, path, parent) {
    return { title: title || '', path: path || '', children: [], parent: parent || null };
  }

  function parseHhc(html) {
    var root = makeNode('', '', null);
    /* 层级栈：每一层记录该层的"容器节点"和"最近的 LI 节点"。
     * .hhc 常见写法是 <LI>节点<UL>子项</UL><UL>子项</UL>...（并列多个 UL
     * 都挂在同一个 LI 下），因此关闭 UL 后要回到该层，并保留 lastLi。 */
    var stack = [{ owner: root, lastLi: null }];
    var inHead = false;

    var tagRe = /<\s*(\/?)\s*(ul|li|object|param|head|body|html)\b([^>]*)>/gi;
    var m;
    while ((m = tagRe.exec(html)) !== null) {
      var closing = m[1] === '/';
      var tag = m[2].toLowerCase();
      var attrs = m[3] || '';
      var top = stack[stack.length - 1];

      if (tag === 'head') { inHead = !closing; continue; }
      if (inHead) continue;

      if (tag === 'ul') {
        if (closing) {
          if (stack.length > 1) stack.pop();
          continue;
        }
        var owner = top.lastLi || top.owner;
        stack.push({ owner: owner, lastLi: null });
        continue;
      }
      if (tag === 'li') {
        if (!closing) {
          var node = makeNode('', '', top.owner);
          top.owner.children.push(node);
          top.lastLi = node;
        }
        continue;
      }
      if (tag === 'param' && top.lastLi) {
        var nameM = /name\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs);
        var valueM = /value\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs);
        if (!nameM || !valueM) continue;
        var pname = (nameM[2] !== undefined ? nameM[2] : nameM[3] !== undefined ? nameM[3] : nameM[4]) || '';
        var pvalue = valueM[2] !== undefined ? valueM[2] : valueM[3] !== undefined ? valueM[3] : valueM[4];
        pvalue = pvalue == null ? '' : pvalue;
        pname = pname.toLowerCase();
        if (pname === 'name') {
          top.lastLi.title = pvalue;
          top.lastLi.hasName = true;
        } else if (pname === 'keyword') {
          /* .hhk（索引）里标题用的是 Keyword，Name 优先 */
          if (!top.lastLi.hasName) top.lastLi.title = pvalue;
        } else if (pname === 'local') {
          top.lastLi.path = stripAnchor(pvalue);
        }
        continue;
      }
    }

    /* 清理：去掉空节点，向上提升有子节点但无内容的层级 */
    function cleanup(nodes) {
      var out = [];
      for (var i = 0; i < nodes.length; i++) {
        var n = nodes[i];
        var kids = cleanup(n.children);
        var node = { title: n.title || '', path: n.path || '', children: kids };
        if (!node.title && node.path) node.title = node.path.split('/').pop() || node.path;
        if (!node.title && !node.path && !kids.length) continue;
        if (!node.title && kids.length) node.title = '（未命名）';
        out.push(node);
      }
      return out;
    }
    return cleanup(root.children);
  }

  function titleFromPath(p) {
    var base = p.split('/').pop() || p;
    return base.replace(/\.[^.]+$/, '') || base;
  }

  /* 无 .hhc/.hhk 时：按目录层级构造兜底文件树 */
  function buildFileTree(files) {
    var root = { title: '', path: '', children: [], dirs: {} };
    for (var i = 0; i < files.length; i++) {
      var path = files[i].path;
      var parts = path.split('/');
      var node = root;
      for (var k = 0; k < parts.length - 1; k++) {
        var name = parts[k];
        if (!name) continue;
        if (!node.dirs[name]) {
          var dir = { title: name, path: '', children: [], dirs: {} };
          node.dirs[name] = dir;
          node.children.push(dir);
        }
        node = node.dirs[name];
      }
      var leaf = parts[parts.length - 1];
      if (!leaf) continue;
      node.children.push({ title: titleFromPath(leaf), path: path, children: [] });
    }
    function strip(nodes) {
      var out = [];
      for (var i = 0; i < nodes.length; i++) {
        var n = nodes[i];
        var kids = strip(n.children);
        if (!n.path && !kids.length) continue;
        out.push({ title: n.title, path: n.path, children: kids });
      }
      return out;
    }
    return strip(root.children);
  }

  /* =======================================================================
   * 六、对外 API
   * ===================================================================== */

  function open(buffer) {
    var log = [];
    var handle = {
      error: null,
      version: 0,
      langId: 0,
      files: [],
      sections: [],
      stats: { entryCount: 0, htmlCount: 0, hasHhc: false, hasHhk: false },
      getFile: function () { return null; },
      getText: function () { return ''; },
      getIndex: function () { return []; },
      has: function () { return false; },
      log: log
    };

    var r, itsf, entries;
    try {
      var bytes = toBytes(buffer);
      r = new Reader(bytes);
      itsf = parseItsf(r);
      entries = parseDirectory(r, itsf, log);
    } catch (e) {
      handle.error = (e && e.message) ? e.message : 'CHM 解析失败';
      return handle;
    }

    handle.version = itsf.version;
    handle.langId = itsf.langId;
    handle.contentOffset = itsf.contentOffset;

    /* 建立名称索引：'foo/bar.html' -> entry；内部文件保留 '::xxx' 前缀 */
    var byPath = {};
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i];
      var isInternal = e.rawName.indexOf('::') === 0;
      e.path = isInternal ? e.rawName : e.rawName.replace(/^\/+/, '');
      e.internal = isInternal;
      e.isDir = !isInternal && /\/$/.test(e.rawName);
      byPath[e.path.toLowerCase()] = e;
      /* 目录条目（以 / 结尾、长度为 0）不算文件 */
      if (!isInternal && !e.isDir && e.path) {
        handle.files.push({ path: e.path, size: e.length, section: e.section, offset: e.offset });
      }
    }
    handle.files.sort(function (a, b) { return a.path < b.path ? -1 : a.path > b.path ? 1 : 0; });
    handle.stats.entryCount = entries.length;

    handle.stats.htmlCount = handle.files.filter(function (f) { return /\.html?$/i.test(f.path); }).length;
    handle.stats.hasHhc = false;
    handle.stats.hasHhk = false;
    for (var fi = 0; fi < handle.files.length; fi++) {
      if (/\.hhc$/i.test(handle.files[fi].path)) handle.stats.hasHhc = true;
      if (/\.hhk$/i.test(handle.files[fi].path)) handle.stats.hasHhk = true;
    }

    /* ---- 段数据（懒加载 + 缓存） ---- */
    var sectionCache = {};
    var nameListCache = null;
    var fatalSectionError = null;

    function readSection0Entry(entry) {
      return sliceSection0(r, itsf, entry.offset, entry.length);
    }

    function getSectionNames() {
      if (nameListCache) return nameListCache;
      nameListCache = [];
      var nl = byPath['::dataspace/namelist'];
      if (nl) {
        try {
          nameListCache = parseNameList(section0Bytes(nl));
        } catch (err) {
          log.push('NameList 解析失败：' + err.message);
        }
      }
      if (!nameListCache.length) nameListCache = ['Uncompressed', 'MSCompressed'];
      return nameListCache;
    }

    function section0Bytes(entry) {
      if (entry.section !== 0) throw chmError('内部文件不在段 0：' + entry.path);
      return readSection0Entry(entry);
    }

    function findInternal(path) {
      return byPath[path.toLowerCase()] || null;
    }

    /* 解压第 n 个内容段（n >= 1） */
    function loadCompressedSection(sectionIndex) {
      var names = getSectionNames();
      var name = names[sectionIndex] || ('Section' + sectionIndex);
      var prefix = '::DataSpace/Storage/' + name + '/';
      var contentEntry = findInternal(prefix + 'Content');
      if (!contentEntry) throw chmError('找不到压缩数据 ' + prefix + 'Content');
      var controlEntry = findInternal(prefix + 'ControlData');
      if (!controlEntry) throw chmError('找不到压缩控制块 ' + prefix + 'ControlData');

      var controlBytes = section0Bytes(controlEntry);
      var control = parseControlData(controlBytes);

      var resetTable = null;
      var known = Object.keys(byPath);
      for (var k = 0; k < known.length; k++) {
        if (known[k].indexOf(prefix.toLowerCase() + 'transform/') === 0 && /\/instancedata\/resettable$/.test(known[k])) {
          resetTable = parseResetTable(section0Bytes(byPath[known[k]]));
          break;
        }
      }

      var outLength;
      if (resetTable && resetTable.uncompressedLen) {
        outLength = resetTable.uncompressedLen;
      } else {
        var spanEntry = findInternal(prefix + 'SpanInfo');
        if (!spanEntry) throw chmError('找不到 ' + prefix + 'SpanInfo，且无 ResetTable');
        var spanBytes = section0Bytes(spanEntry);
        outLength = spanBytes.length >= 8 ? new Reader(spanBytes).u64(0) : 0;
      }
      if (!outLength) throw chmError('无法确定解压后长度');
      /* 未压缩数据会被补齐到 reset interval 边界 */
      outLength = Math.ceil(outLength / control.resetInterval) * control.resetInterval;

      var streamStart = itsf.contentOffset + contentEntry.offset;
      log.push('段 ' + sectionIndex + '（' + name + '）：压缩 ' + contentEntry.length +
        ' 字节 @' + hex(contentEntry.offset) + '，解压后 ' + outLength +
        ' 字节，window=' + control.windowBits + ' bits，reset='
        + control.resetInterval + ' 字节/' + control.resetFrames + ' 帧');

      var data = lzxDecompress(r.b, streamStart, outLength, control.windowBits, control.resetFrames, log);
      return { name: name, data: data, control: control, resetTable: resetTable };
    }

    function getSectionData(sectionIndex) {
      if (sectionIndex === 0) throw chmError('段 0 无需解压');
      if (sectionCache[sectionIndex]) return sectionCache[sectionIndex];
      if (fatalSectionError) throw fatalSectionError;
      try {
        var sec = loadCompressedSection(sectionIndex);
        sectionCache[sectionIndex] = sec;
        handle.sections[sectionIndex] = { name: sec.name, size: sec.data.length };
        return sec;
      } catch (err) {
        fatalSectionError = err;
        log.push('解压失败：' + err.message);
        throw err;
      }
    }

    /* ---- 对外方法 ---- */
    function resolveEntry(path) {
      if (path == null) return null;
      var p = String(path).replace(/\\/g, '/').replace(/^\/+/, '');
      /* 去掉页内锚点，但保留形如 "#SYSTEM" 的内部文件名 */
      var i = p.indexOf('#');
      if (i > 0) p = p.substring(0, i);
      var e = byPath[p.toLowerCase()] || byPath[p] || byPath[('/' + p).toLowerCase()] ||
              byPath[('::' + p).toLowerCase()];
      if (e) return e;
      try {
        var dec = decodeURIComponent(p);
        e = byPath[dec.toLowerCase()];
        if (e) return e;
      } catch (err) { /* ignore */ }
      return null;
    }

    handle.has = function (path) { return !!resolveEntry(path); };

    handle.getFile = function (path) {
      try {
        var entry = resolveEntry(path);
        if (!entry) {
          handle.error = '文件不存在：' + path;
          return null;
        }
        if (entry.section === 0) {
          return sliceSection0(r, itsf, entry.offset, entry.length);
        }
        var sec = getSectionData(entry.section);
        var start = entry.offset;
        var end = start + entry.length;
        if (start < 0 || end > sec.data.length) {
          handle.error = '条目数据越界：' + path + '（' + start + '+' + entry.length + ' > ' + sec.data.length + '）';
          return null;
        }
        return sec.data.subarray(start, end);
      } catch (err) {
        handle.error = '读取失败：' + (err && err.message ? err.message : err);
        return null;
      }
    };

    handle.getText = function (path) {
      var bytes = handle.getFile(path);
      if (!bytes) return '';
      return decodeTextBytes(bytes);
    };

    var indexCache = null;
    handle.getIndex = function () {
      if (indexCache) return indexCache;
      var hhc = null, hhk = null;
      for (var i = 0; i < handle.files.length; i++) {
        var p = handle.files[i].path;
        if (/\.hhc$/i.test(p) && !hhc) hhc = p;
        if (/\.hhk$/i.test(p) && !hhk) hhk = p;
      }
      try {
        if (hhc) {
          var tree = parseHhc(handle.getText(hhc));
          if (tree.length) {
            indexCache = tree;
            return indexCache;
          }
        }
        if (hhk) {
          var tree2 = parseHhc(handle.getText(hhk));
          if (tree2.length) {
            indexCache = tree2;
            return indexCache;
          }
        }
      } catch (err) {
        log.push('目录文件解析失败：' + (err && err.message ? err.message : err));
      }
      var userFiles = handle.files.filter(function (f) { return !/\.hh[ck]$/i.test(f.path); });
      indexCache = buildFileTree(userFiles);
      return indexCache;
    };

    return handle;
  }

  var WpsChm = {
    open: open,
    /** 便捷：直接从 ArrayBuffer 取某个文件的文本 */
    readText: function (buffer, path) {
      var h = open(buffer);
      if (h.error) return null;
      return h.getText(path);
    },
    isChm: function (buffer) {
      try {
        var b = toBytes(buffer);
        return b.length > 4 && (b[0] === 0x49 && b[1] === 0x54 && b[2] === 0x53 && b[3] === 0x46);
      } catch (e) {
        return false;
      }
    }
  };

  if (typeof window !== 'undefined') {
    window.WpsChm = WpsChm;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = WpsChm;
  }
  if (typeof root !== 'undefined' && root && !root.WpsChm) {
    root.WpsChm = WpsChm;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this));
