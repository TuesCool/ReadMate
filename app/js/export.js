/* ReadMate 导出引擎：Markdown / HTML / TXT / JSON / EPUB / 卡片图 / 打印 */
(function () {
  'use strict';

  var RM = window.RM;
  var U = RM.util;
  var S = RM.store;

  var E = (RM.exporter = {});

  var SOURCE_LABEL = { weread: '微信读书', kindle: 'Kindle', paste: '粘贴导入', sample: '示例数据', manual: '手动' };

  E.sourceLabel = function (src) {
    return SOURCE_LABEL[src] || '导入';
  };

  /* 按章节分组，并把想法挂到对应划线下 */
  E.groupBook = function (bookId) {
    var notes = S.notesOf(bookId);
    var chapters = [];
    var map = {};

    function bucket(n) {
      var key = (n.chapterIdx == null ? 'x' : n.chapterIdx) + '|' + (n.chapterTitle || '');
      if (!map[key]) {
        map[key] = {
          title: n.chapterTitle || '未分章',
          idx: n.chapterIdx == null ? 9999 : n.chapterIdx,
          highlights: [],
          standalone: []
        };
        chapters.push(map[key]);
      }
      return map[key];
    }

    notes.forEach(function (n) {
      if (n.kind === 'highlight') bucket(n).highlights.push({ note: n, thoughts: [] });
    });

    notes.forEach(function (n) {
      if (n.kind === 'highlight') return;
      var b = bucket(n);
      var target = null;
      if (n.quote) {
        b.highlights.forEach(function (h) {
          if (!target && h.note.text === n.quote) target = h;
          if (!target && n.range && h.note.range && h.note.range === n.range) target = h;
        });
      }
      if (target) target.thoughts.push(n);
      else b.standalone.push(n);
    });

    chapters.sort(function (a, b) {
      return a.idx - b.idx;
    });
    return chapters;
  };

  E.bookStats = function (bookId) {
    var notes = S.notesOf(bookId);
    var h = 0;
    var t = 0;
    notes.forEach(function (n) {
      if (n.kind === 'highlight') h++;
      else t++;
    });
    return { total: notes.length, highlights: h, thoughts: t };
  };

  function yamlValue(v) {
    return '"' + String(v == null ? '' : v).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
  }

  function booksOf(bookIds) {
    if (!bookIds || !bookIds.length) return S.state.books.slice();
    return S.state.books.filter(function (b) {
      return bookIds.indexOf(b.id) !== -1;
    });
  }

  E.fileName = function (book, ext) {
    return U.safeFile(book.title) + (ext ? '.' + ext : '');
  };

  /* ------------------------------------------------------------ Markdown */

  E.markdown = function (bookIds, opts) {
    opts = opts || {};
    var withThoughts = opts.withThoughts !== false;
    var out = [];
    booksOf(bookIds).forEach(function (book, bi) {
      var stats = E.bookStats(book.id);
      if (bi > 0) out.push('\n\n---\n');
      if (opts.withMeta !== false) {
        out.push('---\n');
        out.push('title: ' + yamlValue(book.title) + '\n');
        out.push('author: ' + yamlValue(book.author) + '\n');
        out.push('source: ' + yamlValue(E.sourceLabel(book.source)) + '\n');
        if (book.category) out.push('category: ' + yamlValue(book.category) + '\n');
        if (book.progress != null) out.push('progress: ' + book.progress + '\n');
        out.push('notes: ' + stats.total + '\n');
        out.push('exportedAt: ' + yamlValue(U.fmtDateTime(Date.now())) + '\n');
        out.push('---\n\n');
      }
      out.push('# ' + book.title + '\n\n');
      if (book.author) out.push(book.author + '\n\n');
      E.groupBook(book.id).forEach(function (ch) {
        out.push('## ' + ch.title + '\n\n');
        ch.highlights.forEach(function (h) {
          out.push('> ' + h.note.text.replace(/\n/g, '\n> ') + '\n\n');
          if (withThoughts) {
            h.thoughts.forEach(function (t) {
              out.push('**想法**：' + t.text.replace(/\n/g, '\n\n') + '\n\n');
            });
          }
        });
        if (withThoughts) {
          ch.standalone.forEach(function (t) {
            out.push('**' + (t.kind === 'review' ? '书评' : '想法') + '**：' + t.text + '\n\n');
          });
        }
      });
    });
    return out.join('');
  };

  /* ------------------------------------------------------------ TXT */

  E.txt = function (bookIds, opts) {
    opts = opts || {};
    var out = [];
    booksOf(bookIds).forEach(function (book, bi) {
      if (bi > 0) out.push('\n\n====================\n\n');
      out.push('《' + book.title + '》\n');
      if (book.author) out.push(book.author + '\n');
      out.push('来源：' + E.sourceLabel(book.source) + '　导出时间：' + U.fmtDateTime(Date.now()) + '\n\n');
      E.groupBook(book.id).forEach(function (ch) {
        out.push('◆ ' + ch.title + '\n\n');
        ch.highlights.forEach(function (h) {
          out.push('>> ' + h.note.text + '\n');
          if (opts.withThoughts !== false) {
            h.thoughts.forEach(function (t) {
              out.push('　　想法：' + t.text + '\n');
            });
          }
          out.push('\n');
        });
        if (opts.withThoughts !== false) {
          ch.standalone.forEach(function (t) {
            out.push('　　' + (t.kind === 'review' ? '书评' : '想法') + '：' + t.text + '\n\n');
          });
        }
      });
    });
    return out.join('');
  };

  /* ------------------------------------------------------------ HTML（自动排版） */

  function htmlBody(bookIds, opts) {
    var out = [];
    booksOf(bookIds).forEach(function (book, bi) {
      var stats = E.bookStats(book.id);
      out.push('<article class="book"' + (bi > 0 ? ' style="page-break-before:always"' : '') + '>');
      out.push('<header class="bh"><h1>' + U.esc(book.title) + '</h1>');
      if (book.author) out.push('<p class="author">' + U.esc(book.author) + '</p>');
      out.push(
        '<p class="meta">' +
          U.esc(E.sourceLabel(book.source)) +
          (book.category ? ' · ' + U.esc(book.category) : '') +
          (book.progress != null ? ' · 进度 ' + book.progress + '%' : '') +
          ' · ' +
          stats.total +
          ' 条笔记</p></header>'
      );
      E.groupBook(book.id).forEach(function (ch) {
        out.push('<section class="ch"><h2>' + U.esc(ch.title) + '</h2>');
        ch.highlights.forEach(function (h) {
          out.push('<blockquote>' + U.esc(h.note.text).replace(/\n/g, '<br>') + '</blockquote>');
          if (opts.withThoughts !== false) {
            h.thoughts.forEach(function (t) {
              out.push('<p class="th"><span>想法</span>' + U.esc(t.text).replace(/\n/g, '<br>') + '</p>');
            });
          }
        });
        if (opts.withThoughts !== false) {
          ch.standalone.forEach(function (t) {
            out.push('<p class="th"><span>' + (t.kind === 'review' ? '书评' : '想法') + '</span>' + U.esc(t.text).replace(/\n/g, '<br>') + '</p>');
          });
        }
        out.push('</section>');
      });
      out.push('</article>');
    });
    return out.join('\n');
  }

  E.html = function (bookIds, opts) {
    opts = opts || {};
    var css = [
      'body{margin:0;background:#f5f6f7;color:#16191c;font-family:"PingFang SC","Noto Sans SC","Microsoft YaHei",system-ui,sans-serif;line-height:1.7}',
      '.wrap{max-width:760px;margin:0 auto;padding:48px 24px 96px}',
      '.book+.book{margin-top:64px;border-top:1px solid #dfe3e6;padding-top:48px}',
      'h1{font-size:28px;line-height:1.3;margin:0 0 8px}',
      '.author{margin:0 0 4px;color:#3c434a}',
      '.meta{margin:0 0 32px;color:#5f686f;font-size:13px}',
      'h2{font-size:15px;color:#5f686f;border-bottom:1px solid #dfe3e6;padding-bottom:8px;margin:32px 0 16px}',
      'blockquote{margin:0 0 16px;padding:0 0 0 12px;border-left:2px solid #bbd8d3;font-family:"Songti SC","Noto Serif SC",SimSun,Georgia,serif;font-size:17px;line-height:1.8}',
      '.th{margin:0 0 20px;padding:12px;background:#eef0f2;border-radius:8px;font-size:14px;color:#3c434a}',
      '.th span{display:block;font-size:12px;color:#5f686f;font-weight:600;margin-bottom:2px}',
      '@media print{body{background:#fff}.wrap{padding:0}.book+.book{page-break-before:always}}'
    ].join('');
    return (
      '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<title>' +
      U.esc(opts.title || 'ReadMate 读书笔记') +
      '</title><style>' +
      css +
      '</style></head><body><div class="wrap">' +
      htmlBody(bookIds, opts) +
      '</div></body></html>'
    );
  };

  E.print = function (html) {
    var iframe = document.createElement('iframe');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);
    var win = iframe.contentWindow;
    win.document.open();
    win.document.write(html);
    win.document.close();
    setTimeout(function () {
      try {
        win.focus();
        win.print();
      } catch (e) {
        /* 某些环境不支持打印 */
      }
      setTimeout(function () {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 1500);
    }, 400);
  };

  /* ------------------------------------------------------------ JSON */

  E.json = function (bookIds) {
    var doc = S.exportDoc();
    if (bookIds && bookIds.length) {
      doc.books = doc.books.filter(function (b) {
        return bookIds.indexOf(b.id) !== -1;
      });
      doc.notes = doc.notes.filter(function (n) {
        return n.bookId && bookIds.indexOf(n.bookId) !== -1;
      });
      doc.collections = [];
    }
    return JSON.stringify(doc, null, 2);
  };

  /* ------------------------------------------------------------ ZIP（仅存储，无压缩） */

  var CRC_TABLE = null;

  function crc32(bytes) {
    if (!CRC_TABLE) {
      CRC_TABLE = new Uint32Array(256);
      for (var n = 0; n < 256; n++) {
        var c = n;
        for (var k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        CRC_TABLE[n] = c >>> 0;
      }
    }
    var crc = 0xffffffff;
    for (var i = 0; i < bytes.length; i++) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
  }

  function utf8(str) {
    return new TextEncoder().encode(str);
  }

  function zipStore(files) {
    var chunks = [];
    var central = [];
    var offset = 0;
    var now = new Date();
    var dosTime = ((now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)) & 0xffff;
    var dosDate = (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xffff;

    files.forEach(function (f) {
      var nameBytes = utf8(f.name);
      var data = f.data;
      var crc = crc32(data);

      var local = new Uint8Array(30 + nameBytes.length);
      var dv = new DataView(local.buffer);
      dv.setUint32(0, 0x04034b50, true);
      dv.setUint16(4, 20, true);
      dv.setUint16(6, 0x0800, true);
      dv.setUint16(8, 0, true);
      dv.setUint16(10, dosTime, true);
      dv.setUint16(12, dosDate, true);
      dv.setUint32(14, crc, true);
      dv.setUint32(18, data.length, true);
      dv.setUint32(22, data.length, true);
      dv.setUint16(26, nameBytes.length, true);
      dv.setUint16(28, 0, true);
      local.set(nameBytes, 30);
      chunks.push(local, data);

      var head = new Uint8Array(46 + nameBytes.length);
      var cv = new DataView(head.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, dosTime, true);
      cv.setUint16(14, dosDate, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      head.set(nameBytes, 46);
      central.push(head);

      offset += local.length + data.length;
    });

    var centralSize = 0;
    central.forEach(function (c) {
      centralSize += c.length;
    });

    var eocd = new Uint8Array(22);
    var ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    return new Blob(chunks.concat(central, [eocd]), { type: 'application/zip' });
  }

  E.zip = zipStore;

  /* ------------------------------------------------------------ EPUB */

  function uuid() {
    if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID();
    return U.uid('uuid') + '-' + Date.now().toString(16);
  }

  E.epub = function (bookId) {
    var book = S.getBook(bookId);
    if (!book) return Promise.reject(new Error('找不到这本书'));
    var id = 'urn:uuid:' + uuid();
    var modified = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    var chapters = E.groupBook(book.id);
    var body = htmlBody([book.id], { withThoughts: true });

    var tocItems = chapters
      .map(function (ch, i) {
        return (
          '<li><a href="content.xhtml#ch' + i + '">' + U.esc(ch.title) + '</a></li>'
        );
      })
      .join('');

    var content =
      '<?xml version="1.0" encoding="utf-8"?>' +
      '<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="zh-CN"><head><title>' +
      U.esc(book.title) +
      '</title><link rel="stylesheet" type="text/css" href="style.css"/></head><body>' +
      body +
      '</body></html>';

    /* 给每个章节加上锚点，便于目录跳转 */
    var anchorIndex = 0;
    var withAnchors = content.replace(/<section class="ch">/g, function () {
      return '<section class="ch" id="ch' + (anchorIndex++) + '">';
    });

    var opf =
      '<?xml version="1.0" encoding="utf-8"?>' +
      '<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid">' +
      '<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">' +
      '<dc:identifier id="bookid">' + id + '</dc:identifier>' +
      '<dc:title>' + U.esc(book.title) + '</dc:title>' +
      '<dc:creator>' + U.esc(book.author || '佚名') + '</dc:creator>' +
      '<dc:language>zh-CN</dc:language>' +
      '<meta property="dcterms:modified">' + modified + '</meta>' +
      '</metadata><manifest>' +
      '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>' +
      '<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>' +
      '<item id="css" href="style.css" media-type="text/css"/>' +
      '<item id="content" href="content.xhtml" media-type="application/xhtml+xml"/>' +
      '</manifest><spine toc="ncx"><itemref idref="content"/></spine></package>';

    var ncx =
      '<?xml version="1.0" encoding="utf-8"?>' +
      '<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><head>' +
      '<meta name="dtb:uid" content="' + id + '"/></head><docTitle><text>' +
      U.esc(book.title) +
      '</text></docTitle><navMap>' +
      chapters
        .map(function (ch, i) {
          return (
            '<navPoint id="np' + i + '" playOrder="' + (i + 1) + '"><navLabel><text>' +
            U.esc(ch.title) +
            '</text></navLabel><content src="content.xhtml#ch' + i + '"/></navPoint>'
          );
        })
        .join('') +
      '</navMap></ncx>';

    var nav =
      '<?xml version="1.0" encoding="utf-8"?>' +
      '<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="zh-CN">' +
      '<head><title>目录</title><link rel="stylesheet" type="text/css" href="style.css"/></head><body>' +
      '<nav epub:type="toc" id="toc"><h1>目录</h1><ol>' + tocItems + '</ol></nav></body></html>';

    var css =
      'body{font-family:"Songti SC","Noto Serif SC",SimSun,serif;line-height:1.8;margin:0 5%}' +
      'h1{font-size:1.5em;margin:1em 0 .3em}h2{font-size:1em;color:#555;border-bottom:1px solid #ddd;padding-bottom:.3em;margin:1.6em 0 .8em}' +
      'blockquote{margin:0 0 1em;padding-left:.8em;border-left:2px solid #bbd8d3}' +
      '.th{margin:0 0 1.2em;padding:.6em;background:#f2f3f4;border-radius:4px;font-size:.92em}' +
      '.th span{display:block;font-size:.8em;color:#666;font-weight:600}' +
      '.bh .author{color:#444;margin:.2em 0}.bh .meta{color:#666;font-size:.85em;margin-bottom:1.5em}';

    var container =
      '<?xml version="1.0" encoding="utf-8"?>' +
      '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">' +
      '<rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>';

    var files = [
      { name: 'mimetype', data: utf8('application/epub+zip') },
      { name: 'META-INF/container.xml', data: utf8(container) },
      { name: 'OEBPS/content.opf', data: utf8(opf) },
      { name: 'OEBPS/toc.ncx', data: utf8(ncx) },
      { name: 'OEBPS/nav.xhtml', data: utf8(nav) },
      { name: 'OEBPS/style.css', data: utf8(css) },
      { name: 'OEBPS/content.xhtml', data: utf8(withAnchors) }
    ];
    return Promise.resolve(zipStore(files));
  };

  /* ------------------------------------------------------------ 卡片图 */

  var CARD_BG = {
    paper: { bg: '#ffffff', ink: '#16191c', sub: '#5f686f' },
    ink: { bg: '#1b1d21', ink: '#f2f4f5', sub: '#b8c0c6' },
    pine: { bg: '#0f3d36', ink: '#eef6f4', sub: '#b7d3cd' },
    navy: { bg: '#14213d', ink: '#eef1f7', sub: '#b9c3d6' },
    slate: { bg: '#2f4858', ink: '#f0f4f6', sub: '#c1d0d9' }
  };

  E.cardPresets = CARD_BG;

  function tokenize(str) {
    var tokens = [];
    var buf = '';
    for (var i = 0; i < str.length; i++) {
      var ch = str.charAt(i);
      if (/[A-Za-z0-9'’\-]/.test(ch)) {
        buf += ch;
      } else {
        if (buf) {
          tokens.push(buf);
          buf = '';
        }
        tokens.push(ch);
      }
    }
    if (buf) tokens.push(buf);
    return tokens;
  }

  function wrap(ctx, text, maxWidth) {
    var lines = [];
    String(text)
      .split('\n')
      .forEach(function (para) {
        if (!para) {
          lines.push('');
          return;
        }
        var line = '';
        tokenize(para).forEach(function (tk) {
          var test = line + tk;
          if (ctx.measureText(test).width > maxWidth && line) {
            lines.push(line.replace(/\s+$/, ''));
            line = tk.replace(/^\s+/, '');
          } else {
            line = test;
          }
        });
        lines.push(line);
      });
    return lines;
  }

  E.cardImage = function (note, style) {
    style = style || {};
    var preset = CARD_BG[style.bg] || CARD_BG.paper;
    var W = 1080;
    var H = 1350;
    var pad = 96;
    var canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = preset.bg;
    ctx.fillRect(0, 0, W, H);

    var book = note.bookId ? S.getBook(note.bookId) : null;
    var text = note.kind === 'thought' && note.quote ? note.quote : note.text;
    var thought = note.kind === 'thought' && note.quote ? note.text : '';

    var family =
      style.font === 'sans'
        ? '"PingFang SC","Noto Sans SC","Microsoft YaHei",sans-serif'
        : '"Songti SC","Noto Serif SC","SimSun",Georgia,serif';

    var maxWidth = W - pad * 2;
    var sizes = [72, 60, 50, 42, 36];
    var chosen = sizes[sizes.length - 1];
    var lines = [];
    for (var i = 0; i < sizes.length; i++) {
      ctx.font = '500 ' + sizes[i] + 'px ' + family;
      lines = wrap(ctx, text, maxWidth);
      var total = lines.length * sizes[i] * 1.7 + (thought ? 120 : 0);
      if (total < H - pad * 2 - 260) {
        chosen = sizes[i];
        break;
      }
    }
    ctx.font = '500 ' + chosen + 'px ' + family;
    lines = wrap(ctx, text, maxWidth);
    if (lines.length > 16) lines = lines.slice(0, 16);

    var lineHeight = chosen * 1.7;
    var blockHeight = lines.length * lineHeight;
    var y = Math.max(pad + 40, (H - blockHeight) / 2 - 60);

    ctx.fillStyle = preset.ink;
    ctx.textBaseline = 'top';
    ctx.textAlign = style.align === 'center' ? 'center' : 'left';
    var x = style.align === 'center' ? W / 2 : pad;
    lines.forEach(function (ln, idx) {
      ctx.fillText(ln, x, y + idx * lineHeight);
    });

    var cursorY = y + blockHeight + 48;
    if (thought) {
      ctx.font = '400 32px "PingFang SC","Noto Sans SC",sans-serif';
      ctx.fillStyle = preset.sub;
      var tLines = wrap(ctx, '想法：' + thought, maxWidth).slice(0, 4);
      tLines.forEach(function (ln, idx) {
        ctx.fillText(ln, x, cursorY + idx * 46);
      });
      cursorY += tLines.length * 46 + 24;
    }

    ctx.textAlign = style.align === 'center' ? 'center' : 'left';
    ctx.font = '600 34px "PingFang SC","Noto Sans SC",sans-serif';
    ctx.fillStyle = preset.ink;
    var title = book ? book.title : '随手记';
    ctx.fillText(title, x, H - pad - 96);
    ctx.font = '400 26px "PingFang SC","Noto Sans SC",sans-serif';
    ctx.fillStyle = preset.sub;
    var sub = book && book.author ? book.author : '';
    if (style.showDate !== false && note.createdAt) {
      sub = (sub ? sub + ' · ' : '') + U.fmtDate(note.createdAt);
    }
    ctx.fillText(sub, x, H - pad - 52);

    return new Promise(function (resolve) {
      if (canvas.toBlob) canvas.toBlob(resolve, 'image/png');
      else resolve(null);
    });
  };

  E.saveBlob = function (filename, blob) {
    if (!blob) return Promise.reject(new Error('生成文件失败'));
    var fs = U.isNative() ? U.nativePlugin('Filesystem', 'writeFile') : null;
    if (fs) {
      return blobToBase64(blob).then(function (b64) {
        return fs.writeFile({ path: filename, data: b64, directory: 'DOCUMENT', recursive: true });
      });
    }
    U.download(filename, blob);
    return Promise.resolve();
  };

  function blobToBase64(blob) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () {
        resolve(String(reader.result).split(',')[1] || '');
      };
      reader.onerror = function () {
        reject(new Error('读取数据失败'));
      };
      reader.readAsDataURL(blob);
    });
  }

  E.blobToBase64 = blobToBase64;
})();
