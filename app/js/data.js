/* ReadMate 数据层：网络传输、微信读书官方网关客户端、导入管线、文本解析、示例数据 */
(function () {
  'use strict';

  var RM = window.RM;
  var U = RM.util;
  var S = RM.store;

  /* ------------------------------------------------------------------ 网络 */

  var Net = (RM.net = {});

  function networkError(err) {
    if (err && err.name === 'AbortError') return U.abortError();
    var msg = err && err.message ? err.message : String(err);
    return new Error(
      '网络请求失败。若在浏览器里直接打开本页面，可能是跨域限制；请改用 APK，或在设置里配置代理地址。详情：' + msg
    );
  }

  Net.request = function (url, opts) {
    opts = opts || {};
    var method = opts.method || 'GET';
    var headers = opts.headers || {};
    var signal = opts.signal;
    if (signal && signal.aborted) return Promise.reject(U.abortError());

    var native = U.isNative() ? U.nativePlugin('CapacitorHttp', 'request') : null;

    var p;
    if (native) {
      var nativeOpts = { url: url, method: method, headers: headers, responseType: 'text' };
      if (opts.json !== undefined) nativeOpts.data = opts.json;
      else if (opts.body !== undefined) nativeOpts.data = opts.body;
      p = native.request(nativeOpts).then(function (res) {
        var text = typeof res.data === 'string' ? res.data : JSON.stringify(res.data);
        return { status: res.status || 0, ok: (res.status || 0) >= 200 && (res.status || 0) < 300, text: text };
      });
    } else {
      var init = { method: method, headers: headers };
      if (signal) init.signal = signal;
      if (opts.json !== undefined) init.body = JSON.stringify(opts.json);
      else if (opts.body !== undefined) init.body = opts.body;
      p = fetch(url, init).then(function (res) {
        return res.text().then(function (text) {
          return { status: res.status, ok: res.ok, text: text };
        });
      });
    }

    return p.catch(function (err) {
      throw networkError(err);
    });
  };

  Net.json = function (url, opts) {
    return Net.request(url, opts).then(function (res) {
      var data = null;
      try {
        data = res.text ? JSON.parse(res.text) : null;
      } catch (e) {
        data = null;
      }
      if (!res.ok) {
        var detail = data && (data.errmsg || data.message || data.error) ? data.errmsg || data.message || data.error : '';
        throw new Error('接口返回 ' + res.status + (detail ? '：' + detail : ''));
      }
      if (data === null) throw new Error('接口返回的内容不是 JSON');
      return data;
    });
  };

  /* ------------------------------------------------------------------ 微信读书网关 */

  var W = (RM.weread = {});

  W.key = function () {
    return String(S.state.settings.wereadKey || '').trim();
  };

  W.proxy = function () {
    return String(S.state.settings.proxyUrl || '').trim();
  };

  W.endpoint = function () {
    return W.proxy() || RM.GATEWAY;
  };

  W.call = function (apiName, params, opts) {
    opts = opts || {};
    var key = opts.key || W.key();
    if (!key) return Promise.reject(new Error('尚未填写微信读书 API Key'));
    var body = { api_name: apiName, skill_version: RM.SKILL_VERSION };
    Object.keys(params || {}).forEach(function (k) {
      body[k] = params[k];
    });
    return Net.json(W.endpoint(), {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      json: body,
      signal: opts.signal
    }).then(function (data) {
      if (data && data.errcode !== undefined && data.errcode !== null && Number(data.errcode) !== 0) {
        throw new Error(data.errmsg || data.msg || '微信读书接口返回错误 ' + data.errcode);
      }
      if (data && data.upgrade_info) W.upgradeInfo = data.upgrade_info;
      return data;
    });
  };

  W.test = function (key) {
    return W.call('/user/notebooks', { count: 1 }, { key: key }).then(function (data) {
      return {
        ok: true,
        totalBookCount: data.totalBookCount || 0,
        totalNoteCount: data.totalNoteCount || 0
      };
    });
  };

  W.allNotebooks = function (opts) {
    opts = opts || {};
    var out = [];
    var lastSort = 0;
    var guard = 0;
    function page() {
      if (opts.signal && opts.signal.aborted) return Promise.reject(U.abortError());
      var params = { count: 100 };
      if (lastSort) params.lastSort = lastSort;
      return W.call('/user/notebooks', params, opts).then(function (data) {
        var books = data.books || [];
        books.forEach(function (b) {
          out.push(b);
        });
        if (opts.onPage) opts.onPage(out.length, data.totalBookCount || 0);
        if (books.length) lastSort = books[books.length - 1].sort;
        guard++;
        if (Number(data.hasMore) === 1 && books.length && guard < 200) return page();
        return out;
      });
    }
    return page();
  };

  W.bookmarks = function (bookId, opts) {
    return W.call('/book/bookmarklist', { bookId: bookId }, opts);
  };

  W.myReviews = function (bookId, synckey, opts) {
    var params = { bookid: bookId, count: 50 };
    if (synckey) params.synckey = synckey;
    return W.call('/review/list/mine', params, opts);
  };

  W.allMyReviews = function (bookId, opts) {
    var out = [];
    var synckey = 0;
    var guard = 0;
    function page() {
      if (opts && opts.signal && opts.signal.aborted) return Promise.reject(U.abortError());
      return W.myReviews(bookId, synckey, opts).then(function (data) {
        var list = data.reviews || [];
        list.forEach(function (r) {
          out.push(r.review || r);
        });
        guard++;
        if (Number(data.hasMore) === 1 && list.length && guard < 100) {
          synckey = data.synckey || 0;
          if (!synckey) return out;
          return page();
        }
        return out;
      });
    }
    return page();
  };

  W.bookInfo = function (bookId, opts) {
    return W.call('/book/info', { bookId: bookId }, opts);
  };

  W.progress = function (bookId, opts) {
    return W.call('/book/getprogress', { bookId: bookId }, opts);
  };

  W.chapterInfo = function (bookId, opts) {
    return W.call('/book/chapterinfo', { bookId: bookId }, opts);
  };

  W.shelf = function (opts) {
    return W.call('/shelf/sync', {}, opts);
  };

  W.readData = function (mode, opts) {
    return W.call('/readdata/detail', { mode: mode }, opts);
  };

  W.storeSearch = function (keyword, opts) {
    return W.call('/store/search', { keyword: keyword, scope: 10, context: keyword }, opts);
  };

  /* ------------------------------------------------------------------ 封面 */

  var COVER_COLORS = ['#0f3d36', '#14213d', '#2f4858', '#3a2f4a', '#4a2f2f', '#263238'];

  function svgCover(title, author) {
    var color = COVER_COLORS[U.hash(title) % COVER_COLORS.length];
    var t = String(title || '未命名');
    var lines = [];
    var size = t.length > 8 ? 5 : 6;
    for (var i = 0; i < t.length && lines.length < 4; i += size) lines.push(t.slice(i, i + size));
    var tspans = lines
      .map(function (ln, idx) {
        return '<tspan x="36" y="' + (150 + idx * 44) + '">' + U.esc(ln) + '</tspan>';
      })
      .join('');
    var svg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 400" width="300" height="400">' +
      '<rect width="300" height="400" fill="' + color + '"/>' +
      '<rect x="22" y="0" width="1" height="400" fill="#ffffff" opacity="0.25"/>' +
      '<text font-family="Songti SC, Noto Serif SC, SimSun, serif" font-size="34" font-weight="600" fill="#ffffff">' +
      tspans +
      '</text>' +
      '<text x="36" y="356" font-family="PingFang SC, Noto Sans SC, Microsoft YaHei, sans-serif" font-size="16" fill="#ffffff" opacity="0.82">' +
      U.esc(String(author || '').slice(0, 16)) +
      '</text>' +
      '</svg>';
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  var Covers = (RM.covers = { urls: {} });

  Covers.placeholder = function (title, author) {
    return svgCover(title, author);
  };

  Covers.src = function (book) {
    if (!book) return '';
    if (Covers.urls[book.id]) return Covers.urls[book.id];
    return book.cover || svgCover(book.title, book.author);
  };

  Covers.cache = function (book) {
    if (!book || !book.cover || Covers.urls[book.id] || Covers.pending[book.id]) return Promise.resolve();
    if (!/^https?:/i.test(book.cover)) return Promise.resolve();
    Covers.pending[book.id] = true;
    return fetch(book.cover)
      .then(function (res) {
        if (!res.ok) throw new Error('封面下载失败');
        return res.blob();
      })
      .then(function (blob) {
        return RM.db.set('cover:' + book.id, blob).then(function () {
          Covers.urls[book.id] = URL.createObjectURL(blob);
        });
      })
      .catch(function () {
        /* 回退为远程地址或占位封面 */
      })
      .then(function () {
        delete Covers.pending[book.id];
      });
  };

  Covers.pending = {};

  Covers.hydrate = function (root) {
    if (!root) return;
    var imgs = root.querySelectorAll('img[data-cover-id]');
    Array.prototype.forEach.call(imgs, function (img) {
      var id = img.getAttribute('data-cover-id');
      if (Covers.urls[id]) {
        img.src = Covers.urls[id];
        return;
      }
      RM.db
        .get('cover:' + id)
        .then(function (blob) {
          if (blob && !Covers.urls[id]) {
            Covers.urls[id] = URL.createObjectURL(blob);
            img.src = Covers.urls[id];
          }
        })
        .catch(function () {
          /* 保持原地址 */
        });
    });
  };

  /* ------------------------------------------------------------------ 解析器 */

  var P = (RM.parsers = {});

  function finishHead(head) {
    var title = '';
    var author = '';
    if (head.length) title = head[0].replace(/^《/, '').replace(/》$/, '').trim();
    for (var i = 1; i < head.length; i++) {
      var h = head[i];
      if (/^\d+\s*个?笔记/.test(h)) continue;
      if (/阅读周期|阅读时长|开始时间|结束时间/.test(h)) continue;
      if (h.length <= 40) {
        author = h;
        break;
      }
    }
    return { title: title, author: author };
  }

  /* 微信读书 App「导出笔记 → 复制到剪贴板」的纯文本 */
  P.wereadText = function (text) {
    var lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
    var head = [];
    var items = [];
    var chapter = '';
    var cur = null;
    var headerDone = false;

    for (var i = 0; i < lines.length; i++) {
      var t = lines[i].trim();
      if (!headerDone) {
        if (!t) continue;
        if (t.charAt(0) === '◆' || t.indexOf('>>') === 0 || t.charAt(0) === '★') headerDone = true;
        else {
          head.push(t);
          continue;
        }
      }
      if (!t) continue;
      if (t.charAt(0) === '◆') {
        chapter = t.replace(/^◆+\s*/, '');
        cur = null;
        continue;
      }
      if (t.indexOf('>>') === 0) {
        cur = { chapter: chapter, kind: 'highlight', text: t.slice(2).trim(), thought: '' };
        items.push(cur);
        continue;
      }
      if (t.charAt(0) === '★') {
        cur = { chapter: chapter, kind: 'review', text: t.slice(1).trim(), thought: '' };
        items.push(cur);
        continue;
      }
      var gt = t.indexOf('>');
      if (gt > 0) {
        cur = {
          chapter: chapter,
          kind: 'highlight',
          text: t.slice(gt + 1).trim(),
          thought: t.slice(0, gt).trim()
        };
        items.push(cur);
        continue;
      }
      if (cur && !/[。！？!?…”」』）)]$/.test(cur.text)) {
        cur.text += t;
      } else {
        cur = { chapter: chapter, kind: 'highlight', text: t, thought: '' };
        items.push(cur);
      }
    }

    var meta = finishHead(head);
    return { title: meta.title, author: meta.author, items: items.filter(function (it) { return it.text; }) };
  };

  function parseRange(str) {
    var m = String(str || '').match(/(\d+)\s*-\s*(\d+)/);
    if (m) return [parseInt(m[1], 10), parseInt(m[2], 10)];
    var single = String(str || '').match(/(\d+)/);
    if (single) return [parseInt(single[1], 10), parseInt(single[1], 10)];
    return null;
  }

  /* Kindle My Clippings.txt */
  P.kindle = function (text) {
    var blocks = String(text || '').split(/\n?={5,}\n?/);
    var books = {};
    blocks.forEach(function (block) {
      var lines = block
        .split('\n')
        .map(function (s) {
          return s.trim();
        })
        .filter(function (s) {
          return s.length;
        });
      if (lines.length < 2) return;
      var head = lines[0];
      var m = head.match(/^(.*?)\s*\(([^)]*)\)\s*$/);
      var title = m ? m[1].trim() : head.trim();
      var author = m ? m[2].trim() : '';
      var meta = lines[1];
      if (!/^[-—]/.test(meta)) return;
      if (/Bookmark|书签/.test(meta)) return;
      var isNote = /Note|笔记|想法|批注/.test(meta);
      var loc = (meta.match(/(?:Location|位置)\s*([\d-]+)/) || [])[1] || '';
      var dateM = meta.match(/Added on\s+(.+)$/i) || meta.match(/添加于\s*(.+)$/);
      var ts = 0;
      if (dateM) {
        var parsed = Date.parse(dateM[1].trim());
        if (!isNaN(parsed)) ts = parsed;
      }
      var body = U.typeset(lines.slice(2).join('\n'));
      if (!body) return;
      var key = U.normKey(title, author);
      if (!books[key]) books[key] = { title: title, author: author, items: [] };
      var items = books[key].items;
      if (isNote) {
        var target = null;
        var nr = parseRange(loc);
        for (var i = items.length - 1; i >= 0; i--) {
          var r = parseRange(items[i].range);
          if (nr && r && nr[0] >= r[0] && nr[0] <= r[1]) {
            target = items[i];
            break;
          }
        }
        if (target) target.thought = target.thought ? target.thought + '\n' + body : body;
        else items.push({ chapter: '', kind: 'thought', text: body, thought: '', range: loc, createdAt: ts });
        return;
      }
      items.push({ chapter: '', kind: 'highlight', text: body, thought: '', range: loc, createdAt: ts });
    });
    return Object.keys(books).map(function (k) {
      return books[k];
    });
  };

  /* 得到 / 豆瓣阅读 / 掌阅 等粘贴文本的容错解析 */
  P.generic = function (text) {
    var lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
    var head = [];
    var items = [];
    var chapter = '';
    var cur = null;
    var headerDone = false;
    var chapterRe = /^(◆+|#{1,6}\s|第[一二三四五六七八九十百零0-9]+[章节回篇卷])/;
    var thoughtRe = /^(想法|点评|批注|笔记|我的想法|批注)[:：]\s*/;

    for (var i = 0; i < lines.length; i++) {
      var t = lines[i].trim();
      if (!headerDone) {
        if (!t) continue;
        if (chapterRe.test(t) || t.indexOf('>>') === 0 || t.charAt(0) === '>' || thoughtRe.test(t)) headerDone = true;
        else {
          head.push(t);
          continue;
        }
      }
      if (!t) continue;
      if (chapterRe.test(t)) {
        chapter = t.replace(/^[◆#\s]+/, '');
        cur = null;
        continue;
      }
      if (thoughtRe.test(t)) {
        var body = t.replace(thoughtRe, '');
        if (cur) cur.thought = cur.thought ? cur.thought + '\n' + body : body;
        else items.push({ chapter: chapter, kind: 'thought', text: body, thought: '' });
        continue;
      }
      if (t.indexOf('>>') === 0) {
        cur = { chapter: chapter, kind: 'highlight', text: t.slice(2).trim(), thought: '' };
        items.push(cur);
        continue;
      }
      if (t.charAt(0) === '>' || t.charAt(0) === '｜') {
        cur = { chapter: chapter, kind: 'highlight', text: t.replace(/^[>｜]\s*/, ''), thought: '' };
        items.push(cur);
        continue;
      }
      cur = { chapter: chapter, kind: 'highlight', text: t, thought: '' };
      items.push(cur);
    }

    var meta = finishHead(head);
    return { title: meta.title, author: meta.author, items: items.filter(function (it) { return it.text; }) };
  };

  P.detect = function (text) {
    var sample = String(text || '').slice(0, 4000);
    if (/^={5,}$/m.test(sample) && /(Highlight|标注|高亮|Location|位置)/.test(sample)) return 'kindle';
    if (/◆/.test(sample) || /^>>/m.test(sample)) return 'weread';
    return 'generic';
  };

  /* ------------------------------------------------------------------ 导入 */

  var I = (RM.importer = {});

  function noteId(prefix, bookKey, text, chapter) {
    return prefix + ':' + bookKey + ':' + U.hash((chapter || '') + '|' + text) + ':' + text.length;
  }

  /* 把解析结果写入仓库（粘贴 / Kindle / 通用文本） */
  I.importParsed = function (parsed, opts) {
    opts = opts || {};
    var source = opts.source || 'paste';
    var list = Array.isArray(parsed) ? parsed : [parsed];
    var report = { books: 0, added: 0, updated: 0, skipped: 0 };
    list.forEach(function (b) {
      if (!b || !b.items || !b.items.length) return;
      var title = b.title || opts.title || '未命名';
      var author = b.author || opts.author || '';
      var up = S.upsertBook({
        id: 'bk:' + U.normKey(title, author),
        source: source,
        title: title,
        author: author,
        cover: opts.cover || '',
        sample: false
      });
      report.books++;
      var key = U.normKey(title, author);
      var notes = [];
      b.items.forEach(function (it, idx) {
        var chapterTitle = it.chapter || '';
        var chapterIdx = chapterTitle ? U.hash(chapterTitle) % 100000 : null;
        if (it.kind === 'thought' && !it.thought) {
          notes.push({
            id: noteId('ps', key, it.text, chapterTitle),
            bookId: up.book.id,
            kind: 'thought',
            chapterTitle: chapterTitle,
            chapterIdx: chapterIdx,
            text: U.typeset(it.text),
            createdAt: it.createdAt || Date.now() + idx
          });
          return;
        }
        notes.push({
          id: noteId('ps', key, it.text, chapterTitle),
          bookId: up.book.id,
          kind: it.kind === 'review' ? 'review' : 'highlight',
          chapterTitle: chapterTitle,
          chapterIdx: chapterIdx,
          text: U.typeset(it.text),
          createdAt: it.createdAt || Date.now() + idx
        });
        if (it.thought) {
          notes.push({
            id: noteId('pt', key, it.thought + '|' + it.text, chapterTitle),
            bookId: up.book.id,
            kind: 'thought',
            chapterTitle: chapterTitle,
            chapterIdx: chapterIdx,
            text: U.typeset(it.thought),
            quote: U.typeset(it.text),
            createdAt: it.createdAt || Date.now() + idx
          });
        }
      });
      var res = S.upsertNotes(notes);
      report.added += res.added;
      report.updated += res.updated;
      report.skipped += res.skipped;
    });
    S.state.meta.lastImportAt = Date.now();
    S.changed('import');
    return report;
  };

  I.importText = function (text, opts) {
    var kind = (opts && opts.kind) || P.detect(text);
    var parsed = kind === 'kindle' ? P.kindle(text) : kind === 'weread' ? P.wereadText(text) : P.generic(text);
    return I.importParsed(parsed, { source: kind === 'kindle' ? 'kindle' : 'paste' });
  };

  /* 微信读书一键导入：笔记本 → 逐本拉取划线、想法、进度 */
  I.importWeread = function (opts) {
    opts = opts || {};
    var key = opts.key || W.key();
    var signal = opts.signal;
    var onProgress = opts.onProgress || function () {};
    var report = { books: 0, added: 0, updated: 0, skipped: 0, failed: [], startedAt: Date.now() };
    var ctx = { key: key, signal: signal };

    function tick(phase, done, total, title) {
      onProgress({ phase: phase, done: done, total: total, title: title || '', report: report });
    }

    function guard() {
      if (signal && signal.aborted) throw U.abortError();
    }

    return W.allNotebooks({
      key: key,
      signal: signal,
      onPage: function (n, total) {
        tick('notebooks', n, total, '');
      }
    })
      .then(function (notebooks) {
        var targets = notebooks.filter(function (n) {
          return (n.noteCount || 0) + (n.reviewCount || 0) > 0;
        });
        var total = targets.length;
        var done = 0;

        function next(i) {
          if (i >= targets.length) return Promise.resolve();
          guard();
          var item = targets[i];
          var meta = item.book || {};
          var bookId = item.bookId;
          tick('book', done, total, meta.title || bookId);
          return W.bookmarks(bookId, ctx)
            .then(function (bm) {
              return U.sleep(160).then(function () {
                return W.allMyReviews(bookId, ctx);
              }).then(function (reviews) {
                return { bm: bm, reviews: reviews };
              });
            })
            .then(function (data) {
              return W.progress(bookId, ctx)
                .then(function (p) {
                  return { bm: data.bm, reviews: data.reviews, progress: p };
                })
                .catch(function () {
                  return { bm: data.bm, reviews: data.reviews, progress: null };
                });
            })
            .then(function (data) {
              var bm = data.bm || {};
              var info = bm.book && bm.book.title ? bm.book : meta;
              var chapters = bm.chapters || [];
              var chapterMap = {};
              chapters.forEach(function (c) {
                chapterMap[c.chapterUid] = c;
              });
              var prog = data.progress && data.progress.book ? data.progress.book : null;
              var up = S.upsertBook({
                id: 'wr:' + bookId,
                source: 'weread',
                sourceId: bookId,
                title: info.title || meta.title || '未命名',
                author: info.author || meta.author || '',
                cover: info.cover || meta.cover || '',
                category: info.category || meta.category || '',
                publisher: info.publisher || '',
                isbn: info.isbn || '',
                intro: info.intro || '',
                readerLink: info.readerLink || meta.readerLink || '',
                deepLink: info.deepLink || meta.deepLink || '',
                progress: prog ? prog.progress : null,
                finished: prog ? prog.progress === 100 : Number(item.markedStatus) === 1,
                lastReadAt: prog && prog.updateTime ? prog.updateTime * 1000 : 0,
                sample: false
              });
              var book = up.book;
              S.state.chapters[book.id] = chapters.map(function (c) {
                return { uid: c.chapterUid, idx: c.chapterIdx, title: c.title, level: c.level || 1 };
              });
              var notes = [];
              (bm.updated || []).forEach(function (b) {
                var ch = chapterMap[b.chapterUid] || {};
                notes.push({
                  id: 'wr:' + bookId + ':' + b.bookmarkId,
                  sourceId: String(b.bookmarkId),
                  bookId: book.id,
                  kind: 'highlight',
                  chapterUid: b.chapterUid,
                  chapterIdx: ch.chapterIdx == null ? null : ch.chapterIdx,
                  chapterTitle: ch.title || '',
                  text: U.typeset(b.markText),
                  range: b.range || '',
                  colorStyle: b.colorStyle,
                  createdAt: b.createTime ? b.createTime * 1000 : Date.now()
                });
              });
              data.reviews.forEach(function (r) {
                var ch = chapterMap[r.chapterUid] || {};
                var hasQuote = !!(r.abstract && r.range);
                notes.push({
                  id: 'wr:' + bookId + ':' + r.reviewId,
                  sourceId: String(r.reviewId),
                  bookId: book.id,
                  kind: hasQuote ? 'thought' : r.chapterUid ? 'thought' : 'review',
                  chapterUid: r.chapterUid || null,
                  chapterIdx: r.chapterIdx == null ? (ch.chapterIdx == null ? null : ch.chapterIdx) : r.chapterIdx,
                  chapterTitle: r.chapterName || ch.title || '',
                  text: U.typeset(r.content),
                  quote: hasQuote ? U.typeset(r.abstract) : '',
                  range: r.range || '',
                  star: r.star,
                  createdAt: r.createTime ? r.createTime * 1000 : Date.now()
                });
              });
              var res = S.upsertNotes(notes);
              report.books++;
              report.added += res.added;
              report.updated += res.updated;
              report.skipped += res.skipped;
              Covers.cache(book);
            })
            .catch(function (err) {
              if (err && err.name === 'AbortError') throw err;
              report.failed.push({ title: meta.title || bookId, reason: err.message || String(err) });
            })
            .then(function () {
              done++;
              tick('book', done, total, meta.title || '');
              return next(i + 1);
            });
        }
        return next(0);
      })
      .then(function () {
        if (!opts.withShelf) return null;
        tick('shelf', 0, 1, '');
        return W.shelf(ctx).then(function (shelf) {
          (shelf.books || []).forEach(function (b) {
            S.upsertBook({
              id: 'wr:' + b.bookId,
              source: 'weread',
              sourceId: b.bookId,
              title: b.title,
              author: b.author,
              cover: b.cover,
              category: b.category,
              readerLink: b.readerLink,
              deepLink: b.deepLink,
              finished: Number(b.finishReading) === 1,
              lastReadAt: b.readUpdateTime ? b.readUpdateTime * 1000 : 0,
              sample: false
            });
          });
          report.shelfBooks = (shelf.books || []).length;
          report.shelfAlbums = (shelf.albums || []).length;
        });
      })
      .then(function () {
        if (opts.withStats === false) return null;
        tick('stats', 0, 1, '');
        return W.readData('overall', ctx)
          .then(function (overall) {
            return W.readData('monthly', ctx).then(
              function (monthly) {
                S.state.stats = { overall: overall, monthly: monthly, fetchedAt: Date.now() };
              },
              function () {
                S.state.stats = { overall: overall, monthly: null, fetchedAt: Date.now() };
              }
            );
          })
          .catch(function () {
            /* 阅读统计为可选数据，失败不影响导入 */
          });
      })
      .then(function () {
        S.state.meta.lastImportAt = Date.now();
        report.finishedAt = Date.now();
        S.changed('import');
        tick('done', report.books, report.books, '');
        return report;
      });
  };

  I.restore = function (doc, opts) {
    opts = opts || {};
    if (!doc || !Array.isArray(doc.books) || !Array.isArray(doc.notes)) {
      throw new Error('这不是 ReadMate 备份文件');
    }
    if (opts.replace) {
      var next = {
        books: doc.books,
        notes: doc.notes,
        collections: doc.collections || [],
        chapters: doc.chapters || {},
        stats: doc.stats || null,
        settings: doc.settings || {},
        meta: doc.meta || {}
      };
      return S.replaceAll(next, 'restore').then(function () {
        return { books: next.books.length, notes: next.notes.length, replaced: true };
      });
    }
    doc.books.forEach(function (b) {
      S.upsertBook(b);
    });
    var res = S.upsertNotes(doc.notes);
    (doc.collections || []).forEach(function (c) {
      var exists = false;
      S.state.collections.forEach(function (x) {
        if (x.id === c.id) exists = true;
      });
      if (!exists) S.state.collections.push({ id: c.id, name: c.name, noteIds: c.noteIds || [], createdAt: c.createdAt || Date.now() });
    });
    S.changed('restore');
    return Promise.resolve({ books: doc.books.length, notes: res.added + res.updated, replaced: false });
  };

  /* ------------------------------------------------------------------ 示例数据 */

  var Sample = (RM.sample = {});

  Sample.build = function () {
    var defs = [
      {
        title: '论语',
        author: '孔子及其弟子',
        category: '经典',
        chapters: [
          {
            title: '学而篇第一',
            items: [
              { text: '学而时习之，不亦说乎？', thought: '「习」不是复习，是把学到的东西用出来。' },
              { text: '吾日三省吾身。', thought: '省的是三件事：为人谋是否尽力、与朋友交是否守信、所学是否常常温习。' }
            ]
          },
          {
            title: '为政篇第二',
            items: [
              { text: '温故而知新，可以为师矣。' },
              { text: '学而不思则罔，思而不学则殆。', thought: '只读不想是搬运，只想不读是空转。' }
            ]
          },
          {
            title: '里仁篇第四',
            items: [{ text: '知之者不如好之者，好之者不如乐之者。' }]
          }
        ]
      },
      {
        title: '道德经',
        author: '老子',
        category: '经典',
        chapters: [
          { title: '第一章', items: [{ text: '道可道，非常道。' }] },
          { title: '第八章', items: [{ text: '上善若水。水善利万物而不争。' }] },
          {
            title: '第六十四章',
            items: [{ text: '千里之行，始于足下。', thought: '把大目标拆成今天就能做完的一件小事。' }]
          }
        ]
      },
      {
        title: '庄子',
        author: '庄周',
        category: '经典',
        chapters: [
          {
            title: '逍遥游',
            items: [{ text: '北冥有鱼，其名为鲲。' }, { text: '吾生也有涯，而知也无涯。' }]
          },
          {
            title: '秋水',
            items: [{ text: '子非鱼，安知鱼之乐？', thought: '提醒自己别急着替别人下判断。' }]
          }
        ]
      },
      {
        title: '孙子兵法',
        author: '孙武',
        category: '经典',
        chapters: [
          {
            title: '谋攻篇',
            items: [{ text: '知彼知己，百战不殆。' }, { text: '不战而屈人之兵，善之善者也。' }]
          }
        ]
      },
      {
        title: '诗经',
        author: '佚名',
        category: '经典',
        chapters: [
          { title: '关雎', items: [{ text: '关关雎鸠，在河之洲。' }] },
          { title: '蒹葭', items: [{ text: '蒹葭苍苍，白露为霜。' }] }
        ]
      }
    ];

    var books = [];
    var notes = [];
    var now = Date.now();
    defs.forEach(function (d, bi) {
      var id = 'sample:' + U.normKey(d.title, d.author);
      books.push({
        id: id,
        source: 'sample',
        title: d.title,
        author: d.author,
        cover: svgCover(d.title, d.author),
        category: d.category,
        sample: true,
        createdAt: now - (defs.length - bi) * 86400000
      });
      d.chapters.forEach(function (c, ci) {
        c.items.forEach(function (it, ii) {
          var created = now - (bi * 3 + ci * 5 + ii) * 3600000;
          notes.push({
            id: 'sample:' + id + ':' + ci + ':' + ii,
            bookId: id,
            kind: 'highlight',
            chapterIdx: ci,
            chapterTitle: c.title,
            text: it.text,
            createdAt: created,
            sample: true
          });
          if (it.thought) {
            notes.push({
              id: 'sample:t:' + id + ':' + ci + ':' + ii,
              bookId: id,
              kind: 'thought',
              chapterIdx: ci,
              chapterTitle: c.title,
              text: it.thought,
              quote: it.text,
              createdAt: created + 1000,
              sample: true
            });
          }
        });
      });
    });
    return { books: books, notes: notes };
  };

  Sample.load = function () {
    var data = Sample.build();
    data.books.forEach(function (b) {
      S.upsertBook(b);
    });
    S.upsertNotes(data.notes);
    S.state.meta.sample = true;
    S.changed('sample');
    return { books: data.books.length, notes: data.notes.length };
  };
})();
