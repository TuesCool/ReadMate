/* ReadMate 应用层：路由、渲染、事件委托、对话框、导入导出与各类操作 */
(function () {
  'use strict';

  var RM = window.RM;
  var U = RM.util;
  var S = RM.store;
  var V = RM.v;
  var V2 = RM.v2;
  var D = RM.dlg;
  var E = RM.exporter;

  var A = (RM.app = {
    route: { tab: 'library', bookId: null, collectionId: null },
    stack: [],
    ui: {
      selMode: null,
      sel: { books: {}, notes: {} },
      q: '',
      scope: 'all',
      reviewIdx: 0,
      reviewPanel: false,
      exp: { format: 'md', scope: 'all', picks: {}, thoughts: true },
      expBookFormat: 'md',
      dialog: null,
      cardBlob: null,
      importLog: [],
      paused: false,
      folds: {}
    }
  });

  function I(name, cls) {
    return U.icon(name, cls);
  }

  function esc(v) {
    return U.esc(v == null ? '' : v);
  }

  function noteById(id) {
    for (var i = 0; i < S.state.notes.length; i++) {
      if (S.state.notes[i].id === id) return S.state.notes[i];
    }
    return null;
  }

  function formValues(form) {
    var out = {};
    new FormData(form).forEach(function (v, k) {
      out[k] = v;
    });
    return out;
  }

  A.noteById = noteById;

  /* ------------------------------------------------------------------ 主题与路由 */

  A.applyTheme = function () {
    var t = S.state.settings.theme || 'auto';
    var dark =
      t === 'dark' ||
      (t === 'auto' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  };

  var TABS = [
    { tab: 'library', name: '书库', icon: 'library' },
    { tab: 'review', name: '回顾', icon: 'cards' },
    { tab: 'inbox', name: '收集箱', icon: 'inbox' },
    { tab: 'search', name: '检索', icon: 'search' },
    { tab: 'settings', name: '设置', icon: 'settings' }
  ];

  var EXTRA = [
    { tab: 'stats', name: '统计', icon: 'stats' },
    { tab: 'export', name: '导出', icon: 'download' }
  ];

  A.parseHash = function (h) {
    var raw = String(h || '').replace(/^#\/?/, '');
    var parts = raw.split('/');
    var tab = decodeURIComponent(parts[0] || 'library');
    if (tab === 'book') {
      return { tab: 'book', bookId: decodeURIComponent(parts.slice(1).join('/')), collectionId: null };
    }
    if (tab === 'collection') {
      return { tab: 'collection', bookId: null, collectionId: decodeURIComponent(parts.slice(1).join('/')) };
    }
    var allowed = ['library', 'review', 'inbox', 'search', 'settings', 'stats', 'export'];
    return { tab: allowed.indexOf(tab) === -1 ? 'library' : tab, bookId: null, collectionId: null };
  };

  A.hashOf = function (r) {
    if (r.tab === 'book') return '#/book/' + encodeURIComponent(r.bookId || '');
    if (r.tab === 'collection') return '#/collection/' + encodeURIComponent(r.collectionId || '');
    return '#/' + r.tab;
  };

  A.resetSel = function () {
    A.ui.selMode = null;
    A.ui.sel.books = {};
    A.ui.sel.notes = {};
  };

  A.go = function (route, opts) {
    var next = {
      tab: route.tab || 'library',
      bookId: route.bookId || null,
      collectionId: route.collectionId || null
    };
    if (!opts || !opts.replace) {
      A.stack.push(A.route);
      if (A.stack.length > 40) A.stack.shift();
    }
    A.route = next;
    A.syncHash();
    A.resetSel();
    A.render();
  };

  A.back = function () {
    var prev = A.stack.pop();
    A.route = prev || { tab: 'library', bookId: null, collectionId: null };
    A.syncHash();
    A.resetSel();
    A.render();
  };

  A.syncHash = function () {
    var h = A.hashOf(A.route);
    if (location.hash !== h) {
      A.ui.ignoreHash = true;
      location.hash = h;
    }
  };

  function onHash() {
    if (A.ui.ignoreHash) {
      A.ui.ignoreHash = false;
      return;
    }
    A.route = A.parseHash(location.hash);
    A.stack = [];
    A.resetSel();
    A.render();
  }

  /* ------------------------------------------------------------------ 渲染 */

  A.storageLabel = function () {
    if (S.persistKind === 'indexeddb') return 'IndexedDB';
    if (S.persistKind === 'localstorage') return '本地存储';
    return '内存（刷新后会丢失）';
  };

  function navButton(item, current) {
    return (
      '<button type="button" data-act="nav" data-value="' +
      item.tab +
      '"' +
      (item.tab === current ? ' aria-current="page"' : '') +
      '>' +
      I(item.icon) +
      '<span>' +
      item.name +
      '</span></button>'
    );
  }

  A.topbar = function () {
    var r = A.route;
    var title = '';
    var left = '<span class="od-spacer"></span>';
    var right = '<span class="od-spacer"></span>';

    if (r.tab === 'book') {
      var b = S.getBook(r.bookId);
      title = b ? b.title : '书籍';
      left = '<button type="button" class="icon-btn" data-act="back" aria-label="返回">' + I('back') + '</button>';
      right =
        '<button type="button" class="icon-btn" data-act="book-export" data-id="' +
        esc(r.bookId) +
        '" aria-label="导出">' +
        I('download') +
        '</button>';
    } else if (r.tab === 'collection') {
      title = '合集';
      left = '<button type="button" class="icon-btn" data-act="back" aria-label="返回">' + I('back') + '</button>';
    } else if (r.tab === 'review') {
      title = '回顾';
    } else if (r.tab === 'inbox') {
      title = '收集箱';
      right = '<button type="button" class="icon-btn" data-act="note-add" aria-label="记一条想法">' + I('plus') + '</button>';
    } else if (r.tab === 'search') {
      title = '检索';
    } else if (r.tab === 'settings') {
      title = '设置';
    } else if (r.tab === 'stats') {
      title = '阅读统计';
      left = '<button type="button" class="icon-btn" data-act="back" aria-label="返回">' + I('back') + '</button>';
    } else if (r.tab === 'export') {
      title = '导出中心';
      left = '<button type="button" class="icon-btn" data-act="back" aria-label="返回">' + I('back') + '</button>';
    } else {
      title = '书库';
      right =
        '<button type="button" class="icon-btn" data-act="import-weread-open" aria-label="导入">' +
        I('upload') +
        '</button>' +
        '<button type="button" class="icon-btn" data-act="book-new" aria-label="新增书籍">' +
        I('plus') +
        '</button>';
    }

    return (
      '<header class="topbar">' +
      left +
      '<h1 class="od-fill od-truncate">' +
      esc(title) +
      '</h1>' +
      right +
      '</header>'
    );
  };

  A.viewHtml = function () {
    var r = A.route;
    if (r.tab === 'book') return V.book(A, r.bookId);
    if (r.tab === 'collection') return V.collection(A, r.collectionId);
    if (r.tab === 'review') return V.review(A);
    if (r.tab === 'inbox') return V.inbox(A);
    if (r.tab === 'search') return V.search(A);
    if (r.tab === 'settings') return V2.settings(A);
    if (r.tab === 'stats') return V2.stats(A);
    if (r.tab === 'export') return V2.exportCenter(A);
    return V.library(A);
  };

  A.shell = function () {
    var current = A.route.tab === 'book' || A.route.tab === 'collection' ? 'library' : A.route.tab;
    var side =
      '<aside class="side"><div class="brand"><span class="mark">' +
      I('book2') +
      '</span>ReadMate</div><nav>' +
      TABS.map(function (t) {
        return navButton(t, current);
      }).join('') +
      '<div class="side-sep"></div>' +
      EXTRA.map(function (t) {
        return navButton(t, current);
      }).join('') +
      '</nav><div class="side-foot"><span>版本 ' +
      esc(RM.VERSION) +
      '</span><span>' +
      S.state.books.length +
      ' 本书 · ' +
      S.state.notes.length +
      ' 条笔记</span></div></aside>';

    var tabbar =
      '<nav class="tabbar" aria-label="主导航">' +
      TABS.map(function (t) {
        return navButton(t, current);
      }).join('') +
      '</nav>';

    return (
      '<div class="app">' +
      side +
      '<div class="main">' +
      A.topbar() +
      '<main id="view" class="view od-scroll" tabindex="-1">' +
      A.viewHtml() +
      '</main>' +
      tabbar +
      '</div></div>'
    );
  };

  A.render = function () {
    A.applyTheme();
    var root = document.getElementById('app');
    if (!root) return;
    root.innerHTML = A.shell();
    RM.covers.hydrate(root);
    var view = document.getElementById('view');
    if (view) view.scrollTop = 0;
  };

  A.refresh = function () {
    var view = document.getElementById('view');
    if (!view) {
      A.render();
      return;
    }
    var top = view.scrollTop;
    var active = document.activeElement;
    var keepId = active && active.id ? active.id : '';
    var caret = active && typeof active.selectionStart === 'number' ? active.selectionStart : null;
    var foldEls = view.querySelectorAll ? view.querySelectorAll('details[data-fold]') : [];
    Array.prototype.forEach.call(foldEls, function (d) {
      A.ui.folds[d.getAttribute('data-fold')] = !!d.open;
    });
    view.innerHTML = A.viewHtml();
    RM.covers.hydrate(view);
    view.scrollTop = top;
    if (keepId) {
      var el = document.getElementById(keepId);
      if (el && el !== active) {
        try {
          el.focus();
          if (caret != null && el.setSelectionRange) el.setSelectionRange(caret, caret);
        } catch (e) {
          /* 某些输入框不支持设置光标 */
        }
      }
    }
  };

  function refreshSearch() {
    var box = document.getElementById('search-results');
    if (!box) return;
    box.innerHTML = V.searchResults(A);
    RM.covers.hydrate(box);
  }

  /* ------------------------------------------------------------------ 对话框与提示 */

  function dialogEl() {
    return document.getElementById('dlg');
  }

  A.openDialog = function (spec) {
    var el = dialogEl();
    if (!el) return;
    A.ui.dialog = spec;
    el.innerHTML =
      '<div class="dlg-head"><h2 id="dlg-title">' +
      esc(spec.title) +
      '</h2><button type="button" class="icon-btn" data-act="dlg-close" aria-label="关闭">' +
      I('close') +
      '</button></div><div class="dlg-body">' +
      spec.body +
      '</div>' +
      (spec.foot ? '<div class="dlg-foot">' + spec.foot + '</div>' : '');
    if (typeof el.showModal === 'function') {
      if (!el.open) el.showModal();
    } else {
      el.setAttribute('open', 'open');
    }
    if (spec.onMount) spec.onMount(el);
  };

  A.closeDialog = function () {
    var el = dialogEl();
    if (!el) return;
    if (el.open && typeof el.close === 'function') el.close();
    else el.removeAttribute('open');
    A.ui.dialog = null;
  };

  A.confirm = function (o) {
    var spec = D.confirm(o);
    spec.onConfirm = o.onConfirm;
    A.openDialog(spec);
  };

  A.toast = function (msg, kind) {
    var box = document.getElementById('toasts');
    if (!box) return;
    var el = document.createElement('div');
    el.className = 'toast';
    if (kind) el.setAttribute('data-kind', kind);
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(
      function () {
        if (el.parentNode) el.parentNode.removeChild(el);
      },
      kind === 'error' ? 5200 : 2600
    );
  };

  function fail(e) {
    A.toast(e && e.message ? e.message : String(e), 'error');
  }

  /* ------------------------------------------------------------------ 设置写入 */

  A.setSetting = function (path, value) {
    var parts = String(path || '').split('.');
    var target = S.state.settings;
    for (var i = 0; i < parts.length - 1; i++) {
      if (typeof target[parts[i]] !== 'object' || !target[parts[i]]) target[parts[i]] = {};
      target = target[parts[i]];
    }
    var key = parts[parts.length - 1];
    if (key === 'temperature') value = parseFloat(value) || 0;
    target[key] = value;
    S.state.meta.updatedAt = Date.now();
    S.save();
  };

  /* ------------------------------------------------------------------ 导出辅助 */

  function saveText(name, text, mime) {
    return E.saveBlob(name, new Blob([text], { type: mime + ';charset=utf-8' }));
  }

  function notesMarkdown(ids) {
    var out = [];
    ids.forEach(function (id) {
      var n = noteById(id);
      if (!n) return;
      var book = n.bookId ? S.getBook(n.bookId) : null;
      if (n.quote) {
        out.push('> ' + n.quote.replace(/\n/g, '\n> ') + '\n');
        out.push('**想法**：' + n.text + '\n');
      } else if (n.kind === 'highlight') {
        out.push('> ' + n.text.replace(/\n/g, '\n> ') + '\n');
      } else {
        out.push('**想法**：' + n.text + '\n');
      }
      out.push(
        '——' + (book ? '《' + book.title + '》' : '随手记') + (n.chapterTitle ? ' · ' + n.chapterTitle : '') + '\n'
      );
    });
    return out.join('\n');
  }

  function cardStyle() {
    var r = S.state.settings.review;
    return { bg: r.bg, font: r.font, align: r.align, showDate: r.showDate };
  }

  function drawCard(note) {
    return E.cardImage(note, cardStyle()).then(function (blob) {
      A.ui.cardBlob = blob;
      var canvas = document.getElementById('card-canvas');
      if (!canvas || !blob) return;
      var url = URL.createObjectURL(blob);
      var img = new Image();
      img.onload = function () {
        var ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
      };
      img.src = url;
    });
  }

  function appendLog(text) {
    A.ui.importLog.push(text);
    if (A.ui.importLog.length > 60) A.ui.importLog.shift();
    var log = document.getElementById('imp-log');
    if (!log) return;
    log.innerHTML = A.ui.importLog
      .map(function (l) {
        return '<div>' + esc(l) + '</div>';
      })
      .join('');
    log.scrollTop = log.scrollHeight;
  }

  function updateImport(p) {
    var fill = document.getElementById('imp-fill');
    var status = document.getElementById('imp-status');
    if (!fill || !status) return;
    var total = Math.max(p.total || 1, 1);
    var pct = 0;
    if (p.phase === 'notebooks') pct = p.total ? Math.round((p.done / p.total) * 100) : 12;
    else if (p.phase === 'book') pct = Math.round((p.done / total) * 100);
    else pct = 100;
    fill.style.width = pct + '%';
    if (p.phase === 'notebooks') {
      status.textContent = '正在获取笔记本列表：' + p.done + (p.total ? ' / ' + p.total : '') + ' 本';
    } else if (p.phase === 'book') {
      status.textContent = '正在导入《' + p.title + '》 ' + p.done + ' / ' + p.total;
      if (p.title && p.done > 0) appendLog('✓ ' + p.title);
    } else if (p.phase === 'shelf') {
      status.textContent = '正在同步书架…';
    } else if (p.phase === 'stats') {
      status.textContent = '正在获取阅读数据…';
    } else {
      status.textContent = '导入完成';
    }
  }

  /* ------------------------------------------------------------------ 操作 */

  var H = {};

  H['nav'] = function (el) {
    A.go({ tab: el.dataset.value });
  };

  H['back'] = function () {
    A.back();
  };

  H['dlg-close'] = function () {
    A.closeDialog();
  };

  H['dlg-confirm'] = function () {
    var spec = A.ui.dialog;
    A.closeDialog();
    if (spec && spec.onConfirm) spec.onConfirm();
  };

  H['theme'] = function (el) {
    S.state.settings.theme = el.dataset.value;
    A.applyTheme();
    S.changed('settings');
  };

  H['lib-view'] = function (el) {
    S.state.settings.libraryView = el.dataset.value;
    S.changed('settings');
  };

  H['lib-sort'] = function (el) {
    S.state.settings.librarySort = el.dataset.value;
    S.changed('settings');
  };

  H['lib-select'] = function () {
    A.ui.selMode = A.ui.selMode === 'books' ? null : 'books';
    A.ui.sel.books = {};
    A.refresh();
  };

  H['note-select'] = function () {
    A.ui.selMode = A.ui.selMode === 'notes' ? null : 'notes';
    A.ui.sel.notes = {};
    A.refresh();
  };

  H['sel-clear'] = function () {
    A.resetSel();
    A.refresh();
  };

  H['book-open'] = function (el) {
    A.go({ tab: 'book', bookId: el.dataset.id });
  };

  H['book-pick'] = function (el) {
    var id = el.dataset.id;
    if (A.ui.sel.books[id]) delete A.ui.sel.books[id];
    else A.ui.sel.books[id] = true;
    A.refresh();
  };

  H['note-pick'] = function (el) {
    var id = el.dataset.id;
    if (A.ui.sel.notes[id]) delete A.ui.sel.notes[id];
    else A.ui.sel.notes[id] = true;
    A.refresh();
  };

  H['book-new'] = function () {
    A.openDialog(D.book(null));
  };

  H['book-edit'] = function (el) {
    var b = S.getBook(el.dataset.id);
    if (b) A.openDialog(D.book(b));
  };

  H['book-delete'] = function (el) {
    var b = S.getBook(el.dataset.id);
    if (!b) return;
    A.confirm({
      title: '删除《' + b.title + '》',
      message: '这本书的 ' + S.noteCount(b.id) + ' 条笔记会一起删除，无法恢复。',
      ok: '删除',
      danger: true,
      onConfirm: function () {
        S.deleteBooks([b.id]);
        S.changed('books');
        A.toast('已删除');
        A.back();
      }
    });
  };

  H['book-export'] = function (el) {
    var b = S.getBook(el.dataset.id);
    if (b) {
      A.ui.expBookFormat = 'md';
      A.openDialog(D.exportBook(b));
    }
  };

  H['exp-book-format'] = function (el) {
    A.ui.expBookFormat = el.dataset.value;
    var chips = document.querySelectorAll('[data-act="exp-book-format"]');
    Array.prototype.forEach.call(chips, function (c) {
      c.setAttribute('aria-pressed', c === el ? 'true' : 'false');
    });
  };

  H['exp-book-run'] = function (el) {
    var book = S.getBook(el.dataset.id);
    if (!book) return;
    var box = document.getElementById('exp-thoughts');
    var opts = { withThoughts: !box || box.checked };
    var fmt = A.ui.expBookFormat;
    var name = U.safeFile(book.title);
    if (fmt === 'epub') {
      A.closeDialog();
      return E.epub(book.id).then(function (blob) {
        return E.saveBlob(name + '.epub', blob);
      }).then(function () {
        A.toast('已导出 EPUB');
      });
    }
    if (fmt === 'print') {
      A.closeDialog();
      E.print(E.html([book.id], opts));
      return;
    }
    if (fmt === 'md') return saveText(name + '.md', E.markdown([book.id], opts), 'text/markdown').then(closeAndToast);
    if (fmt === 'html') return saveText(name + '.html', E.html([book.id], opts), 'text/html').then(closeAndToast);
    return saveText(name + '.txt', E.txt([book.id], opts), 'text/plain').then(closeAndToast);

    function closeAndToast() {
      A.closeDialog();
      A.toast('已导出');
    }
  };

  H['book-ai'] = function (el) {
    var id = el.dataset.id;
    var spec = D.ai('AI 提炼');
    spec.onMount = function () {
      RM.ai.summarizeBook(id).then(
        function (text) {
          var out = document.getElementById('ai-out');
          if (out) out.textContent = text;
        },
        function (err) {
          var out = document.getElementById('ai-out');
          if (out) out.textContent = '生成失败：' + (err.message || err);
        }
      );
    };
    A.openDialog(spec);
  };

  H['book-ai-copy'] = function (el) {
    var b = S.getBook(el.dataset.id);
    if (b && b.ai && b.ai.text) {
      U.copy(b.ai.text).then(function () {
        A.toast('已复制');
      }, fail);
    }
  };

  H['book-link'] = function (el) {
    var b = S.getBook(el.dataset.id);
    if (!b) return;
    var url = U.isNative() && b.deepLink ? b.deepLink : b.readerLink || b.deepLink;
    if (!url) return A.toast('这本书没有原书链接');
    if (U.isNative() && /^https?:/.test(url)) {
      var browser = U.nativePlugin('Browser', 'open');
      if (browser) return browser.open({ url: url });
    }
    window.open(url, '_blank', 'noopener');
  };

  H['note-add'] = function (el) {
    A.openDialog(D.note(null, el && el.dataset ? el.dataset.id : null));
  };

  H['note-star'] = function (el) {
    var n = noteById(el.dataset.id);
    if (!n) return;
    S.updateNote(n.id, { starred: !n.starred });
    S.changed('note');
  };

  H['note-copy'] = function (el) {
    var n = noteById(el.dataset.id);
    if (!n) return;
    var book = n.bookId ? S.getBook(n.bookId) : null;
    var parts = [];
    if (n.quote) parts.push(n.quote, '', '想法：' + n.text);
    else parts.push(n.text);
    parts.push('', '——' + (book ? '《' + book.title + '》' : '随手记'));
    U.copy(parts.join('\n')).then(function () {
      A.toast('已复制');
    }, fail);
  };

  H['note-card'] = function (el) {
    var n = noteById(el.dataset.id);
    if (!n) return;
    var spec = D.card(n);
    spec.note = n;
    spec.onMount = function () {
      drawCard(n).catch(fail);
    };
    A.openDialog(spec);
  };

  H['card-bg'] = function (el) {
    S.state.settings.review.bg = el.dataset.value;
    S.save();
    var chips = document.querySelectorAll('[data-act="card-bg"]');
    Array.prototype.forEach.call(chips, function (c) {
      c.setAttribute('aria-pressed', c === el ? 'true' : 'false');
    });
    var n = A.ui.dialog && A.ui.dialog.note;
    if (n) drawCard(n).catch(fail);
  };

  H['card-save'] = function (el) {
    var n = noteById(el.dataset.id);
    if (!A.ui.cardBlob) return A.toast('卡片还没生成完', 'error');
    var title = n && n.bookId ? S.bookTitle(n.bookId) : 'ReadMate';
    E.saveBlob(U.safeFile(title) + '-卡片.png', A.ui.cardBlob).then(function () {
      A.toast('已保存图片');
    }, fail);
  };

  H['note-edit'] = function (el) {
    var n = noteById(el.dataset.id);
    if (n) A.openDialog(D.note(n, n.bookId));
  };

  H['note-del'] = function (el) {
    var n = noteById(el.dataset.id);
    if (!n) return;
    A.confirm({
      title: '删除这条笔记',
      message: '删除后无法恢复。',
      ok: '删除',
      danger: true,
      onConfirm: function () {
        S.deleteNotes([n.id]);
        S.changed('note');
        A.toast('已删除');
      }
    });
  };

  H['note-col'] = function (el) {
    var ids = [el.dataset.id];
    var spec = D.collections(ids);
    spec.noteIds = ids;
    A.openDialog(spec);
  };

  H['batch-col'] = function () {
    var ids = Object.keys(A.ui.sel.notes);
    if (!ids.length) return A.toast('先选几条笔记');
    var spec = D.collections(ids);
    spec.noteIds = ids;
    A.openDialog(spec);
  };

  H['note-assign'] = function (el) {
    A.openDialog(D.assign(el.dataset.id));
  };

  H['assign-pick'] = function (el) {
    S.updateNote(el.dataset.id, { bookId: el.dataset.value });
    S.changed('note');
    A.closeDialog();
    A.toast('已归类');
  };

  H['note-ai'] = function (el) {
    var n = noteById(el.dataset.id);
    if (!n) return;
    var spec = D.ai('大模型解读');
    spec.onMount = function () {
      RM.ai.explain(n).then(
        function (text) {
          var out = document.getElementById('ai-out');
          if (out) out.textContent = text;
        },
        function (err) {
          var out = document.getElementById('ai-out');
          if (out) out.textContent = '生成失败：' + (err.message || err);
        }
      );
    };
    A.openDialog(spec);
  };

  H['ai-copy'] = function () {
    var out = document.getElementById('ai-out');
    if (out) U.copy(out.textContent).then(function () { A.toast('已复制'); }, fail);
  };

  H['col-open'] = function (el) {
    A.go({ tab: 'collection', collectionId: el.dataset.id });
  };

  H['col-create'] = function () {
    A.openDialog(D.collectionName(null));
  };

  H['col-rename'] = function (el) {
    var col = null;
    S.state.collections.forEach(function (c) {
      if (c.id === el.dataset.id) col = c;
    });
    if (col) A.openDialog(D.collectionName(col));
  };

  H['col-delete'] = function (el) {
    var id = el.dataset.id;
    A.confirm({
      title: '删除合集',
      message: '合集里的笔记会保留，只是不再属于这个合集。',
      ok: '删除',
      danger: true,
      onConfirm: function () {
        S.deleteCollection(id);
        S.changed('collection');
        A.toast('已删除合集');
        A.back();
      }
    });
  };

  H['batch-delete'] = function () {
    var kind = A.ui.selMode === 'books' ? 'books' : 'notes';
    var ids = Object.keys(A.ui.sel[kind]);
    if (!ids.length) return A.toast('还没有选中任何内容');
    A.confirm({
      title: '删除 ' + ids.length + ' 项',
      message: kind === 'books' ? '选中的书及其笔记都会被删除，无法恢复。' : '选中的笔记会被删除，无法恢复。',
      ok: '删除',
      danger: true,
      onConfirm: function () {
        if (kind === 'books') S.deleteBooks(ids);
        else S.deleteNotes(ids);
        A.resetSel();
        S.changed('batch');
        A.toast('已删除 ' + ids.length + ' 项');
      }
    });
  };

  H['batch-export'] = function () {
    if (A.ui.selMode === 'books') {
      var picks = {};
      Object.keys(A.ui.sel.books).forEach(function (id) {
        picks[id] = true;
      });
      A.ui.exp.scope = 'pick';
      A.ui.exp.picks = picks;
      A.go({ tab: 'export' });
      return;
    }
    var ids = Object.keys(A.ui.sel.notes);
    if (!ids.length) return A.toast('先选几条笔记');
    saveText('ReadMate-笔记.md', notesMarkdown(ids), 'text/markdown').then(function () {
      A.toast('已导出 ' + ids.length + ' 条笔记');
    }, fail);
  };

  H['rv-prev'] = function () {
    var n = V.reviewList(A).length;
    if (!n) return;
    A.ui.reviewIdx = (A.ui.reviewIdx - 1 + n) % n;
    A.refresh();
  };

  H['rv-next'] = function () {
    var n = V.reviewList(A).length;
    if (!n) return;
    A.ui.reviewIdx = (A.ui.reviewIdx + 1) % n;
    A.refresh();
  };

  H['rv-random'] = function () {
    var n = V.reviewList(A).length;
    if (!n) return;
    A.ui.reviewIdx = Math.floor(Math.random() * n);
    A.refresh();
  };

  H['rv-style'] = function () {
    A.ui.reviewPanel = !A.ui.reviewPanel;
    A.refresh();
  };

  H['rv-scope'] = function (el) {
    S.state.settings.review.scope = el.dataset.value;
    A.ui.reviewIdx = 0;
    S.changed('settings');
  };

  H['rv-order'] = function (el) {
    S.state.settings.review.order = el.dataset.value;
    A.ui.reviewIdx = 0;
    S.changed('settings');
  };

  H['rv-bg'] = function (el) {
    S.state.settings.review.bg = el.dataset.value;
    S.changed('settings');
  };

  H['rv-font'] = function (el) {
    S.state.settings.review.font = el.dataset.value;
    S.changed('settings');
  };

  H['rv-align'] = function (el) {
    S.state.settings.review.align = el.dataset.value;
    S.changed('settings');
  };

  H['rv-date'] = function () {
    var r = S.state.settings.review;
    r.showDate = !r.showDate;
    S.changed('settings');
  };

  H['sr-scope'] = function (el) {
    A.ui.scope = el.dataset.value;
    A.refresh();
  };

  H['sr-clear'] = function () {
    A.ui.q = '';
    A.refresh();
  };

  H['sr-recent'] = function (el) {
    A.ui.q = el.dataset.value;
    A.refresh();
  };

  H['sr-recent-clear'] = function () {
    S.state.settings.recent = [];
    S.changed('settings');
  };

  H['exp-format'] = function (el) {
    A.ui.exp.format = el.dataset.value;
    A.refresh();
  };

  H['exp-scope'] = function (el) {
    A.ui.exp.scope = el.dataset.value;
    A.refresh();
  };

  H['exp-open'] = function () {
    A.go({ tab: 'export' });
  };

  H['stats-open'] = function () {
    A.go({ tab: 'stats' });
  };

  H['exp-run'] = function () {
    var exp = A.ui.exp;
    var ids = exp.scope === 'pick' ? Object.keys(exp.picks) : null;
    if (exp.scope === 'pick' && (!ids || !ids.length)) return A.toast('先选几本书');
    var opts = { withThoughts: exp.thoughts };
    var stamp = U.fmtDate(Date.now());
    if (exp.format === 'md') return saveText('ReadMate-笔记-' + stamp + '.md', E.markdown(ids, opts), 'text/markdown').then(done);
    if (exp.format === 'html') return saveText('ReadMate-笔记-' + stamp + '.html', E.html(ids, opts), 'text/html').then(done);
    if (exp.format === 'txt') return saveText('ReadMate-笔记-' + stamp + '.txt', E.txt(ids, opts), 'text/plain').then(done);
    return saveText('ReadMate-备份-' + stamp + '.json', E.json(ids), 'application/json').then(done);

    function done() {
      A.toast('已导出');
    }
  };

  H['backup-export'] = function () {
    saveText('ReadMate-备份-' + U.fmtDate(Date.now()) + '.json', E.json(null), 'application/json').then(function () {
      A.toast('已导出完整备份');
    }, fail);
  };

  H['open-paste'] = function () {
    A.openDialog(D.paste());
  };

  H['open-file'] = function () {
    A.openDialog(D.file());
  };

  H['open-backup'] = function () {
    A.openDialog(D.backup());
  };

  H['weread-test'] = function () {
    var key = S.state.settings.wereadKey;
    if (!key) return A.toast('先填写 API Key', 'error');
    A.toast('正在测试连接…');
    RM.weread.test(key).then(function (info) {
      A.toast('连接成功：' + info.totalBookCount + ' 本书，' + info.totalNoteCount + ' 条笔记');
    }, fail);
  };

  H['import-weread-open'] = function () {
    A.ui.importLog = [];
    A.openDialog(D.wereadImport());
  };

  H['imp-start'] = function () {
    var key = S.state.settings.wereadKey;
    if (!key) return A.toast('先在设置里填写微信读书 API Key', 'error');
    var shelf = document.getElementById('imp-shelf');
    var ctrl = window.AbortController ? new AbortController() : { signal: null, abort: function () {} };
    A.ui.importAbort = ctrl;
    var startBtn = document.querySelector('[data-act="imp-start"]');
    if (startBtn) startBtn.disabled = true;
    A.ui.importLog = [];
    appendLog('开始导入');
    RM.importer
      .importWeread({
        key: key,
        signal: ctrl.signal,
        withShelf: !!(shelf && shelf.checked),
        onProgress: updateImport
      })
      .then(function (report) {
        var status = document.getElementById('imp-status');
        var msg =
          '导入完成：' + report.books + ' 本书，新增 ' + report.added + ' 条，更新 ' + report.updated + ' 条';
        if (report.failed && report.failed.length) msg += '，失败 ' + report.failed.length + ' 本';
        if (status) status.textContent = msg;
        (report.failed || []).forEach(function (f) {
          appendLog('✗ ' + f.title + '：' + f.reason);
        });
        var foot = document.querySelector('#dlg .dlg-foot');
        if (foot) foot.innerHTML = '<button type="button" class="btn btn-primary" data-act="dlg-close">完成</button>';
        A.toast('导入完成');
      })
      .catch(function (err) {
        var status = document.getElementById('imp-status');
        if (status) status.textContent = '导入中断：' + (err && err.message ? err.message : err);
        var startBtn2 = document.querySelector('[data-act="imp-start"]');
        if (startBtn2) startBtn2.disabled = false;
        if (err && err.name !== 'AbortError') A.toast(err.message || String(err), 'error');
      });
  };

  H['imp-cancel'] = function () {
    if (A.ui.importAbort) A.ui.importAbort.abort();
    A.closeDialog();
  };

  H['load-sample'] = function () {
    var res = RM.sample.load();
    A.toast('已载入 ' + res.books + ' 本示例书');
  };

  H['clear-sample'] = function () {
    S.clearSample();
    S.changed('sample');
    A.toast('已清除示例数据');
  };

  H['reset-all'] = function () {
    A.confirm({
      title: '清空全部数据',
      message: '所有书籍、笔记与合集都会被删除，账号与设置保留。建议先导出备份。',
      ok: '清空',
      danger: true,
      onConfirm: function () {
        S.reset();
        A.toast('已清空');
        A.go({ tab: 'library' }, { replace: true });
      }
    });
  };

  H['logout'] = function () {
    A.confirm({
      title: '退出登录',
      message: '退出后需要重新填写凭据，本地数据不会受影响。',
      ok: '退出',
      onConfirm: function () {
        RM.account.logout();
        A.toast('已退出');
      }
    });
  };

  H['sync-now'] = function () {
    A.toast('正在同步…');
    RM.sync.sync().then(function (res) {
      A.toast('同步完成：新增 ' + res.added + ' 条，更新 ' + res.updated + ' 条');
    }, fail);
  };

  H['sync-pull'] = function () {
    A.toast('正在拉取…');
    RM.sync
      .pull()
      .then(function (remote) {
        if (!remote) {
          A.toast('远端还没有数据');
          return null;
        }
        var merged = RM.sync.merge(JSON.parse(JSON.stringify(S.state)), remote);
        return S.replaceAll(merged.doc, 'sync').then(function () {
          A.toast('已拉取：新增 ' + merged.added + ' 条，更新 ' + merged.updated + ' 条');
        });
      })
      .catch(function (err) {
        A.toast(err.message || String(err), 'error');
      });
  };

  H['push-test'] = function () {
    if (!RM.push.ready()) return A.toast('先把渠道地址或密钥填好', 'error');
    RM.push.send('ReadMate 测试', '这是一条测试推送，收到说明配置没问题。').then(function () {
      A.toast('已发送');
    }, fail);
  };

  H['push-local'] = function () {
    RM.push.scheduleLocal().then(function (res) {
      if (res.ok) A.toast('已设置每日本地通知');
      else A.toast('未设置：' + res.reason, 'error');
    }, fail);
  };

  H['ai-test'] = function () {
    if (!RM.ai.ready()) return A.toast('先填写接口地址和 API Key', 'error');
    A.toast('正在测试…');
    RM.ai.test().then(function (text) {
      A.toast('模型回复：' + text.slice(0, 20));
    }, fail);
  };

  H['update-check'] = function () {
    A.toast('正在检查更新…');
    RM.updater.check().then(function (info) {
      A.ui.pendingUpdate = info.manifest;
      A.ui.pendingUpdateBase = info.baseUrl || '';
      A.openDialog(D.update(info));
    }, fail);
  };

  H['update-apply'] = function () {
    var manifest = A.ui.pendingUpdate;
    if (!manifest) return;
    var fill = document.getElementById('upd-fill');
    var status = document.getElementById('upd-status');
    var bar = fill && fill.parentNode;
    if (bar) bar.hidden = false;
    var btn = document.querySelector('[data-act="update-apply"]');
    if (btn) btn.disabled = true;
    RM.updater
      .apply(
        manifest,
        function (done, total, path) {
          if (fill) fill.style.width = Math.round((done / total) * 100) + '%';
          if (status) status.textContent = '已校验 ' + done + ' / ' + total + '：' + path;
        },
        { baseUrl: A.ui.pendingUpdateBase || '' }
      )
      .then(function () {
        if (status) status.textContent = '更新完成，正在重新加载…';
        setTimeout(function () {
          location.reload();
        }, 600);
      })
      .catch(function (err) {
        if (status) status.textContent = '更新失败：' + (err.message || err);
        if (btn) btn.disabled = false;
      });
  };

  H['stats-refresh'] = function () {
    var key = S.state.settings.wereadKey;
    if (!key) return A.toast('先在设置里填写微信读书 API Key', 'error');
    A.toast('正在拉取…');
    var ctx = { key: key };
    RM.weread
      .readData('overall', ctx)
      .then(function (overall) {
        return RM.weread.readData('monthly', ctx).then(
          function (monthly) {
            S.state.stats = { overall: overall, monthly: monthly, fetchedAt: Date.now() };
          },
          function () {
            S.state.stats = { overall: overall, monthly: null, fetchedAt: Date.now() };
          }
        );
      })
      .then(function () {
        S.changed('stats');
        A.toast('已更新阅读数据');
      })
      .catch(fail);
  };

  A.act = function (name, el, ev) {
    var fn = H[name];
    if (!fn) return;
    try {
      var r = fn(el, ev);
      if (r && typeof r.catch === 'function') {
        r.catch(function (e) {
          if (e && e.name === 'AbortError') return;
          A.toast(e && e.message ? e.message : String(e), 'error');
        });
      }
    } catch (e) {
      A.toast(e && e.message ? e.message : String(e), 'error');
    }
  };

  /* ------------------------------------------------------------------ 表单 */

  A.form = function (name, form) {
    var v = formValues(form);

    if (name === 'paste-import') {
      var text = String(v.text || '').trim();
      if (!text) return A.toast('先粘贴内容', 'error');
      var res = RM.importer.importText(text, { kind: v.kind === 'auto' ? undefined : v.kind });
      A.closeDialog();
      A.toast('导入 ' + res.books + ' 本书，新增 ' + res.added + ' 条');
      return;
    }

    if (name === 'file-import') {
      var input = form.querySelector('input[type="file"]');
      var file = input && input.files ? input.files[0] : null;
      if (!file) return A.toast('先选一个文件', 'error');
      return U.readFileText(file).then(function (t) {
        var r = RM.importer.importText(t, {});
        A.closeDialog();
        A.toast('导入 ' + r.books + ' 本书，新增 ' + r.added + ' 条');
      });
    }

    if (name === 'backup-restore') {
      var input2 = form.querySelector('input[type="file"]');
      var f = input2 && input2.files ? input2.files[0] : null;
      if (!f) return A.toast('先选一个备份文件', 'error');
      return U.readFileText(f)
        .then(function (t) {
          return RM.importer.restore(JSON.parse(t), { replace: !!v.replace });
        })
        .then(function (res) {
          A.closeDialog();
          A.toast(res.replaced ? '已替换为备份数据' : '已合并 ' + res.notes + ' 条笔记');
        });
    }

    if (name === 'note-save') {
      var text2 = U.typeset(v.text || '');
      if (!text2) return A.toast('内容不能为空', 'error');
      var quote = U.typeset(v.quote || '');
      var patch = {
        kind: v.kind || 'highlight',
        bookId: v.bookId || null,
        chapterTitle: v.chapterTitle || '',
        text: text2,
        quote: quote,
        starred: !!v.starred
      };
      if (v.id) {
        S.updateNote(v.id, patch);
      } else {
        var note = S.addThought(patch);
        if (patch.starred) S.updateNote(note.id, { starred: true });
      }
      S.changed('note');
      A.closeDialog();
      A.toast('已保存');
      return;
    }

    if (name === 'book-save') {
      if (v.id) {
        var p = { title: v.title, author: v.author, category: v.category, intro: v.intro };
        if (v.cover) p.cover = v.cover;
        S.patchBook(v.id, p);
      } else {
        S.upsertBook({
          id: U.uid('bk'),
          source: 'manual',
          title: v.title,
          author: v.author,
          category: v.category,
          cover: v.cover || '',
          intro: v.intro,
          sample: false
        });
      }
      S.changed('book');
      A.closeDialog();
      A.toast('已保存');
      return;
    }

    if (name === 'col-create') {
      var col = S.createCollection(v.name);
      var ids = (A.ui.dialog && A.ui.dialog.noteIds) || [];
      ids.forEach(function (id) {
        S.toggleCollection(id, col.id);
      });
      S.changed('collection');
      A.toast('已新建「' + col.name + '」');
      if (A.ui.dialog && A.ui.dialog.noteIds) {
        var spec = D.collections(ids);
        spec.noteIds = ids;
        A.openDialog(spec);
      }
      return;
    }

    if (name === 'col-rename') {
      if (v.id) S.renameCollection(v.id, v.name);
      else S.createCollection(v.name);
      S.changed('collection');
      A.closeDialog();
      A.toast('已保存');
      return;
    }

    if (name === 'account-weread') {
      return RM.account.loginWeread(v.key).then(function () {
        A.toast('已登录微信读书');
      });
    }

    if (name === 'account-api') {
      return RM.account.loginApi(v.base, v.email, v.password).then(function (acc) {
        A.toast('已登录：' + acc.name);
      });
    }

    if (name === 'account-webdav') {
      return RM.account.loginWebdav(v.url, v.user, v.pass).then(function () {
        A.toast('已连接 WebDAV');
      });
    }
  };

  /* ------------------------------------------------------------------ 事件 */

  function onClick(ev) {
    var el = ev.target && ev.target.closest ? ev.target.closest('[data-act]') : null;
    if (!el || el.disabled) return;
    A.act(el.getAttribute('data-act'), el, ev);
  }

  function onInput(ev) {
    var el = ev.target;
    if (!el || !el.getAttribute) return;
    var name = el.getAttribute('data-input');
    if (name === 'q') {
      A.ui.q = el.value;
      refreshSearch();
      return;
    }
    if (name === 'set') {
      A.setSetting(el.getAttribute('data-key'), el.value);
    }
  }

  function onChange(ev) {
    var el = ev.target;
    if (!el || !el.getAttribute) return;
    var name = el.getAttribute('data-change');
    if (name === 'set') {
      A.setSetting(el.getAttribute('data-key'), el.type === 'checkbox' ? el.checked : el.value);
      if (el.tagName === 'SELECT') A.refresh();
      return;
    }
    if (name === 'exp-pick') {
      var id = el.getAttribute('data-id');
      if (el.checked) A.ui.exp.picks[id] = true;
      else delete A.ui.exp.picks[id];
      return;
    }
    if (name === 'exp-thoughts') {
      A.ui.exp.thoughts = el.checked;
      return;
    }
    if (name === 'col-toggle') {
      var colId = el.getAttribute('data-id');
      var ids = (A.ui.dialog && A.ui.dialog.noteIds) || [];
      ids.forEach(function (nid) {
        if (el.checked) {
          var col = null;
          S.state.collections.forEach(function (c) {
            if (c.id === colId) col = c;
          });
          if (col && (col.noteIds || []).indexOf(nid) === -1) S.toggleCollection(nid, colId);
        } else {
          S.toggleCollection(nid, colId);
        }
      });
      S.changed('collection');
      return;
    }
    if (name === 'q-commit') {
      RM.search.pushRecent(el.value);
      S.save();
    }
  }

  function onSubmit(ev) {
    var form = ev.target && ev.target.closest ? ev.target.closest('[data-form]') : null;
    if (!form) return;
    ev.preventDefault();
    var r;
    try {
      r = A.form(form.getAttribute('data-form'), form);
    } catch (e) {
      A.toast(e && e.message ? e.message : String(e), 'error');
      return;
    }
    Promise.resolve(r).catch(function (e) {
      A.toast(e && e.message ? e.message : String(e), 'error');
    });
  }

  /* ------------------------------------------------------------------ 启动 */

  A.registerSW = function () {
    if (!('serviceWorker' in navigator)) return;
    if (location.protocol === 'file:') return;
    navigator.serviceWorker.register('sw.js').catch(function () {
      /* 离线缓存不可用时照常运行 */
    });
  };

  A.startTimers = function () {
    setTimeout(function () {
      RM.push.maybeRun();
    }, 4000);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) return;
      RM.push.maybeRun();
      if (S.state.settings.sync && S.state.settings.sync.auto && RM.sync.configured()) {
        RM.sync.sync().catch(function () {
          /* 自动同步失败不打扰用户 */
        });
      }
    });
    if (window.matchMedia) {
      var mq = window.matchMedia('(prefers-color-scheme: dark)');
      if (mq.addEventListener) mq.addEventListener('change', A.applyTheme);
    }
  };

  A.boot = function () {
    document.addEventListener('click', onClick);
    document.addEventListener('input', onInput);
    document.addEventListener('change', onChange);
    document.addEventListener('submit', onSubmit);
    window.addEventListener('hashchange', onHash);

    var dlg = dialogEl();
    if (dlg) {
      dlg.addEventListener('cancel', function (ev) {
        ev.preventDefault();
        if (A.ui.importAbort) A.ui.importAbort.abort();
        A.closeDialog();
      });
      dlg.addEventListener('click', function (ev) {
        if (ev.target === dlg) A.closeDialog();
      });
    }

    S.on(function () {
      if (A.ui.paused) return;
      A.refresh();
    });

    return S.init().then(function () {
      A.route = A.parseHash(location.hash);
      A.render();
      A.registerSW();
      A.startTimers();
      if (S.persistKind === 'memory') A.toast('本地存储不可用，数据可能无法保存', 'error');
      return S.state;
    });
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', A.boot);
  } else {
    A.boot();
  }
})();
