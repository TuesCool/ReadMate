/* ReadMate 视图（一）：共享片段、书库、书籍详情、回顾、收集箱、检索、合集 */
(function () {
  'use strict';

  var RM = window.RM;
  var U = RM.util;
  var S = RM.store;
  var E = RM.exporter;

  var V = (RM.v = {});

  function I(name, cls) {
    return U.icon(name, cls);
  }

  function chip(act, value, label, pressed, cls) {
    return (
      '<button type="button" class="chip' +
      (cls ? ' ' + cls : '') +
      '" data-act="' +
      act +
      '" data-value="' +
      U.esc(value) +
      '" aria-pressed="' +
      (pressed ? 'true' : 'false') +
      '">' +
      label +
      '</button>'
    );
  }

  function iconBtn(act, id, icon, label, pressed) {
    return (
      '<button type="button" class="icon-btn" data-act="' +
      act +
      '" data-id="' +
      U.esc(id) +
      '"' +
      (pressed !== undefined ? ' aria-pressed="' + (pressed ? 'true' : 'false') + '"' : '') +
      ' aria-label="' +
      U.esc(label) +
      '" title="' +
      U.esc(label) +
      '">' +
      I(icon) +
      '</button>'
    );
  }

  V.iconBtn = iconBtn;
  V.chip = chip;

  /* ------------------------------------------------------------------ 片段 */

  V.cover = function (book, cls) {
    if (!book) return '';
    return (
      '<span class="cover' +
      (cls ? ' ' + cls : '') +
      '"><img data-cover-id="' +
      U.esc(book.id) +
      '" src="' +
      U.esc(RM.covers.src(book)) +
      '" alt="' +
      U.esc('《' + book.title + '》封面') +
      '" loading="lazy" decoding="async"></span>'
    );
  };

  V.thumb = function (book) {
    if (!book) return '<span class="thumb"></span>';
    return (
      '<span class="thumb"><img data-cover-id="' +
      U.esc(book.id) +
      '" src="' +
      U.esc(RM.covers.src(book)) +
      '" alt="" loading="lazy" decoding="async"></span>'
    );
  };

  V.empty = function (icon, title, text, actions) {
    var out = '<div class="empty">' + I(icon) + '<h2>' + U.esc(title) + '</h2><p>' + U.esc(text) + '</p>';
    if (actions && actions.length) {
      out += '<div class="od-cluster" style="--od-gap:8px;justify-content:center;margin-top:8px">';
      actions.forEach(function (a) {
        out +=
          '<button type="button" class="btn' +
          (a.primary ? ' btn-primary' : '') +
          '" data-act="' +
          a.act +
          '"' +
          (a.value ? ' data-value="' + U.esc(a.value) + '"' : '') +
          '>' +
          (a.icon ? I(a.icon) : '') +
          U.esc(a.label) +
          '</button>';
      });
      out += '</div>';
    }
    return out + '</div>';
  };

  V.sampleBanner = function () {
    if (!S.state.meta.sample) return '';
    return (
      '<div class="banner">' +
      I('info') +
      '<div class="od-fill">当前包含示例数据，只用来预览界面，随时可以清掉。</div>' +
      '<button type="button" class="btn" data-act="clear-sample">清除示例</button></div>'
    );
  };

  V.noteActions = function (note, o) {
    o = o || {};
    var list = o.actions || ['star', 'copy', 'card', 'col', 'edit', 'del'];
    var out = '';
    if (o.selectable) {
      out += iconBtn('note-pick', note.id, 'check', '选择这条笔记', !!o.selected);
    }
    list.forEach(function (a) {
      if (a === 'star') out += iconBtn('note-star', note.id, 'star', note.starred ? '取消星标' : '加星标', !!note.starred);
      else if (a === 'copy') out += iconBtn('note-copy', note.id, 'copy', '复制');
      else if (a === 'card') out += iconBtn('note-card', note.id, 'image', '生成卡片图');
      else if (a === 'col') out += iconBtn('note-col', note.id, 'folder', '加入合集');
      else if (a === 'edit') out += iconBtn('note-edit', note.id, 'edit', '编辑');
      else if (a === 'del') out += iconBtn('note-del', note.id, 'trash', '删除');
      else if (a === 'ai') out += iconBtn('note-ai', note.id, 'spark', '让大模型解读');
      else if (a === 'assign') out += iconBtn('note-assign', note.id, 'book', '归到某本书');
    });
    return out;
  };

  /* 一条笔记卡片。o.noQuote 用于「想法紧跟划线」的嵌套场景，不重复显示原文 */
  V.note = function (note, o) {
    o = o || {};
    var tokens = o.tokens || null;
    var book = note.bookId ? S.getBook(note.bookId) : null;
    var kindLabel = note.kind === 'review' ? '书评' : '想法';
    var body = '';

    if (!o.noQuote && note.quote) {
      body += '<div class="quote">' + U.mark(note.quote, tokens) + '</div>';
      body += '<div class="thought"><span class="k">' + kindLabel + '</span>' + U.mark(note.text, tokens) + '</div>';
    } else if (!o.noQuote && note.kind === 'highlight') {
      body += '<div class="quote">' + U.mark(note.text, tokens) + '</div>';
    } else {
      body += '<div class="thought"><span class="k">' + kindLabel + '</span>' + U.mark(note.text, tokens) + '</div>';
    }

    var foot = '<div class="note-foot">';
    if (o.showBook && book) {
      foot +=
        '<button type="button" class="link-btn" data-act="book-open" data-id="' +
        U.esc(book.id) +
        '">《' +
        U.esc(book.title) +
        '》</button>';
    }
    if (note.chapterTitle && !o.noQuote) foot += '<span class="badge">' + U.esc(note.chapterTitle) + '</span>';
    if (note.sample) foot += '<span class="badge badge-sample">示例</span>';
    if (note.createdAt) foot += '<span>' + U.esc(U.fmtDate(note.createdAt)) + '</span>';
    foot += '<div class="actions">' + V.noteActions(note, o) + '</div></div>';

    var attrs = ' data-note-id="' + U.esc(note.id) + '"';
    if (o.selectable) attrs += ' data-selected="' + (o.selected ? 'true' : 'false') + '"';
    return '<article class="note"' + attrs + '>' + body + foot + '</article>';
  };

  V.subNote = function (note, o) {
    o = o || {};
    return (
      '<div class="note-sub">' +
      V.note(note, {
        tokens: o.tokens,
        noQuote: true,
        selectable: o.selectable,
        selected: o.selected,
        actions: o.actions || ['star', 'edit', 'del']
      }) +
      '</div>'
    );
  };

  V.batchbar = function (app, kind) {
    var n = Object.keys(app.ui.sel[kind] || {}).length;
    var out = '<div class="batchbar"><span class="od-fill">已选 ' + n + ' 项</span>';
    out += '<button type="button" class="btn" data-act="batch-export">' + I('download') + '导出</button>';
    if (kind === 'notes') out += '<button type="button" class="btn" data-act="batch-col">' + I('folder') + '加入合集</button>';
    out += '<button type="button" class="btn btn-danger" data-act="batch-delete">' + I('trash') + '删除</button>';
    out += '<button type="button" class="btn btn-quiet" data-act="sel-clear">取消</button></div>';
    return out;
  };

  /* ------------------------------------------------------------------ 书库 */

  function sortedBooks(sort) {
    var books = S.state.books.slice();
    books.sort(function (a, b) {
      if (sort === 'title') return String(a.title).localeCompare(String(b.title), 'zh-Hans-CN');
      if (sort === 'notes') return S.noteCount(b.id) - S.noteCount(a.id);
      return (b.lastReadAt || b.updatedAt || b.createdAt || 0) - (a.lastReadAt || a.updatedAt || a.createdAt || 0);
    });
    return books;
  }

  V.sortedBooks = sortedBooks;

  function bookTile(book, selecting, picked) {
    var act = selecting ? 'book-pick' : 'book-open';
    return (
      '<button type="button" class="tile" data-act="' +
      act +
      '" data-id="' +
      U.esc(book.id) +
      '"' +
      (selecting ? ' data-selected="' + (picked ? 'true' : 'false') + '" aria-pressed="' + (picked ? 'true' : 'false') + '"' : '') +
      '>' +
      V.cover(book) +
      '<span class="name od-clamp-2">' +
      U.esc(book.title) +
      '</span>' +
      '<span class="meta od-truncate">' +
      U.esc(book.author || '佚名') +
      ' · ' +
      S.noteCount(book.id) +
      ' 条</span>' +
      (selecting ? '<span class="pick">' + (picked ? I('check') : '') + '</span>' : '') +
      '</button>'
    );
  }

  function bookRow(book, selecting, picked) {
    var act = selecting ? 'book-pick' : 'book-open';
    return (
      '<button type="button" class="row" data-act="' +
      act +
      '" data-id="' +
      U.esc(book.id) +
      '"' +
      (selecting ? ' data-selected="' + (picked ? 'true' : 'false') + '" aria-pressed="' + (picked ? 'true' : 'false') + '"' : '') +
      '>' +
      V.thumb(book) +
      '<span class="od-cell od-fill"><span class="name od-truncate">' +
      U.esc(book.title) +
      '</span><span class="meta od-truncate">' +
      U.esc(book.author || '佚名') +
      (book.category ? ' · ' + U.esc(book.category) : '') +
      '</span></span>' +
      '<span class="badge">' +
      S.noteCount(book.id) +
      ' 条</span>' +
      (selecting ? '<span class="pick-inline">' + (picked ? I('check') : '') + '</span>' : '') +
      '</button>'
    );
  }

  V.library = function (app) {
    var st = S.state.settings;
    var view = st.libraryView || 'grid';
    var sort = st.librarySort || 'recent';
    var selecting = app.ui.selMode === 'books';
    var books = sortedBooks(sort);
    var out = V.sampleBanner();

    out += '<div class="toolbar">';
    out += chip('lib-sort', 'recent', '最近', sort === 'recent');
    out += chip('lib-sort', 'title', '书名', sort === 'title');
    out += chip('lib-sort', 'notes', '笔记多', sort === 'notes');
    out += '<span class="od-fill"></span>';
    out += chip('lib-view', 'grid', I('library'), view === 'grid', 'chip-icon');
    out += chip('lib-view', 'list', I('list'), view === 'list', 'chip-icon');
    out += '<button type="button" class="chip" data-act="lib-select" aria-pressed="' + (selecting ? 'true' : 'false') + '">' +
      (selecting ? '完成' : '选择') +
      '</button>';
    out += '</div>';

    if (!books.length) {
      out += V.empty('library', '书库还是空的', '从微信读书一键导入，或者把别处复制的笔记粘贴进来。', [
        { act: 'import-weread-open', label: '导入微信读书', primary: true, icon: 'cloud' },
        { act: 'open-paste', label: '粘贴导入', icon: 'doc' },
        { act: 'load-sample', label: '载入示例数据' }
      ]);
      return out;
    }

    if (view === 'list') {
      out += '<div class="list">';
      books.forEach(function (b) {
        out += bookRow(b, selecting, !!app.ui.sel.books[b.id]);
      });
      out += '</div>';
    } else {
      out += '<div class="grid">';
      books.forEach(function (b) {
        out += bookTile(b, selecting, !!app.ui.sel.books[b.id]);
      });
      out += '</div>';
    }

    if (selecting) out += V.batchbar(app, 'books');

    var cols = S.state.collections;
    out += '<h2 class="section-title">合集</h2>';
    if (!cols.length) {
      out += '<p class="hint">把不同书里的笔记归到同一个合集，方便按主题重读。</p>';
    } else {
      out += '<div class="od-cluster" style="--od-gap:8px">';
      cols.forEach(function (c) {
        out +=
          '<button type="button" class="chip" data-act="col-open" data-id="' +
          U.esc(c.id) +
          '">' +
          I('folder') +
          U.esc(c.name) +
          ' · ' +
          (c.noteIds || []).length +
          '</button>';
      });
      out += '</div>';
    }
    out += '<div class="toolbar" style="margin-top:12px"><button type="button" class="btn" data-act="col-create">' +
      I('plus') +
      '新建合集</button></div>';

    return out;
  };

  /* ------------------------------------------------------------------ 书籍详情 */

  V.book = function (app, bookId) {
    var book = S.getBook(bookId);
    if (!book) {
      return V.empty('book', '找不到这本书', '它可能已经被删掉了。', [{ act: 'back', label: '返回书库' }]);
    }
    var stats = E.bookStats(book.id);
    var groups = E.groupBook(book.id);
    var selecting = app.ui.selMode === 'notes';
    var sel = app.ui.sel.notes;
    var out = '';

    out += '<div class="book-hero">' + V.cover(book) + '<div class="info">';
    out += '<h2>' + U.esc(book.title) + '</h2>';
    if (book.author) out += '<p class="author">' + U.esc(book.author) + '</p>';
    out += '<div class="facts">';
    out += '<span class="badge">' + U.esc(E.sourceLabel(book.source)) + '</span>';
    if (book.category) out += '<span class="badge">' + U.esc(book.category) + '</span>';
    if (book.progress != null) out += '<span class="badge badge-accent">进度 ' + book.progress + '%</span>';
    if (book.finished) out += '<span class="badge badge-accent">已读完</span>';
    out += '<span class="badge">划线 ' + stats.highlights + '</span>';
    out += '<span class="badge">想法 ' + stats.thoughts + '</span>';
    if (book.sample) out += '<span class="badge badge-sample">示例</span>';
    out += '</div>';
    out += '<div class="od-cluster" style="--od-gap:8px">';
    out += '<button type="button" class="btn btn-primary" data-act="book-export" data-id="' + U.esc(book.id) + '">' + I('download') + '导出</button>';
    out += '<button type="button" class="btn" data-act="note-add" data-id="' + U.esc(book.id) + '">' + I('plus') + '记一条</button>';
    if (RM.ai.ready()) out += '<button type="button" class="btn" data-act="book-ai" data-id="' + U.esc(book.id) + '">' + I('spark') + 'AI 提炼</button>';
    if (book.readerLink || book.deepLink) {
      out += '<button type="button" class="btn" data-act="book-link" data-id="' + U.esc(book.id) + '">' + I('external') + '打开原书</button>';
    }
    out += '<button type="button" class="btn btn-quiet" data-act="book-edit" data-id="' + U.esc(book.id) + '">' + I('edit') + '编辑</button>';
    out += '<button type="button" class="btn btn-quiet" data-act="book-delete" data-id="' + U.esc(book.id) + '">' + I('trash') + '删除</button>';
    out += '</div></div></div>';

    if (book.intro) out += '<p class="intro od-clamp-3">' + U.esc(book.intro) + '</p>';

    if (book.ai && book.ai.text) {
      out += '<section class="card ai-box"><div class="od-row"><span class="od-fill"><strong>AI 提炼</strong>' +
        (book.ai.at ? ' · ' + U.esc(U.fmtDate(book.ai.at)) : '') +
        (book.ai.model ? ' · ' + U.esc(book.ai.model) : '') +
        '</span><button type="button" class="btn btn-quiet" data-act="book-ai-copy" data-id="' + U.esc(book.id) + '">' + I('copy') + '复制</button></div>' +
        '<div class="ai-text">' + U.esc(book.ai.text) + '</div></section>';
    }

    out += '<div class="toolbar"><span class="od-fill">' + stats.total + ' 条笔记</span>' +
      '<button type="button" class="chip" data-act="note-select" aria-pressed="' + (selecting ? 'true' : 'false') + '">' +
      (selecting ? '完成' : '选择') +
      '</button></div>';

    if (!stats.total) {
      out += V.empty('doc', '这本书还没有笔记', '可以手动记一条，或者回到设置里重新导入。', [
        { act: 'note-add', value: book.id, label: '记一条', primary: true, icon: 'plus' }
      ]);
      return out;
    }

    groups.forEach(function (ch) {
      out += '<section class="chapter"><h3>' + U.esc(ch.title) + '</h3>';
      ch.highlights.forEach(function (h) {
        out += V.note(h.note, { selectable: selecting, selected: !!sel[h.note.id] });
        h.thoughts.forEach(function (t) {
          out += V.subNote(t, { selectable: selecting, selected: !!sel[t.id] });
        });
      });
      ch.standalone.forEach(function (t) {
        out += V.note(t, { selectable: selecting, selected: !!sel[t.id] });
      });
      out += '</section>';
    });

    if (selecting) out += V.batchbar(app, 'notes');
    return out;
  };

  /* ------------------------------------------------------------------ 合集 */

  V.collection = function (app, colId) {
    var col = null;
    S.state.collections.forEach(function (c) {
      if (c.id === colId) col = c;
    });
    if (!col) {
      return V.empty('folder', '找不到这个合集', '它可能已经被删掉了。', [{ act: 'back', label: '返回书库' }]);
    }
    var notes = S.notesInCollection(colId);
    var selecting = app.ui.selMode === 'notes';
    var sel = app.ui.sel.notes;
    var out = '<section class="card"><div class="od-row"><span class="od-fill"><strong>' + U.esc(col.name) + '</strong> · ' + notes.length + ' 条</span>' +
      '<button type="button" class="btn btn-quiet" data-act="col-rename" data-id="' + U.esc(col.id) + '">' + I('edit') + '重命名</button>' +
      '<button type="button" class="btn btn-quiet" data-act="col-delete" data-id="' + U.esc(col.id) + '">' + I('trash') + '删除</button></div></section>';

    out += '<div class="toolbar"><span class="od-fill"></span>' +
      '<button type="button" class="chip" data-act="note-select" aria-pressed="' + (selecting ? 'true' : 'false') + '">' +
      (selecting ? '完成' : '选择') + '</button></div>';

    if (!notes.length) {
      out += V.empty('folder', '合集里还没有笔记', '在任意笔记上点文件夹图标，就能把它收进来。', []);
      return out;
    }
    notes.forEach(function (n) {
      out += V.note(n, { showBook: true, selectable: selecting, selected: !!sel[n.id] });
    });
    if (selecting) out += V.batchbar(app, 'notes');
    return out;
  };

  /* ------------------------------------------------------------------ 回顾 */

  V.reviewList = function (app) {
    var r = S.state.settings.review;
    var notes = S.state.notes.filter(function (n) {
      if (!n.text) return false;
      if (r.scope === 'highlight') return n.kind === 'highlight';
      if (r.scope === 'thought') return n.kind !== 'highlight';
      if (r.scope === 'starred') return !!n.starred;
      if (r.scope === 'book' && app.route.bookId) return n.bookId === app.route.bookId;
      return true;
    });
    if (r.order === 'new') {
      notes.sort(function (a, b) {
        return (b.createdAt || 0) - (a.createdAt || 0);
      });
    } else if (r.order === 'old') {
      notes.sort(function (a, b) {
        return (a.createdAt || 0) - (b.createdAt || 0);
      });
    } else {
      var seed = U.hash(U.fmtDate(Date.now()));
      notes.sort(function (a, b) {
        return (U.hash(a.id + seed) % 1000) - (U.hash(b.id + seed) % 1000);
      });
    }
    return notes;
  };

  var SWATCH = { paper: '#ffffff', ink: '#1b1d21', pine: '#0f3d36', navy: '#14213d', slate: '#2f4858' };
  var SWATCH_NAME = { paper: '纸白', ink: '墨黑', pine: '松绿', navy: '夜蓝', slate: '石青' };

  V.review = function (app) {
    var r = S.state.settings.review;
    var list = V.reviewList(app);
    var out = '<div class="toolbar">';
    out += chip('rv-scope', 'all', '全部', r.scope === 'all');
    out += chip('rv-scope', 'highlight', '划线', r.scope === 'highlight');
    out += chip('rv-scope', 'thought', '想法', r.scope === 'thought');
    out += chip('rv-scope', 'starred', '星标', r.scope === 'starred');
    out += '<span class="od-fill"></span>';
    out += chip('rv-order', 'random', '随机', r.order === 'random');
    out += chip('rv-order', 'new', '最新', r.order === 'new');
    out += chip('rv-order', 'old', '最早', r.order === 'old');
    out += '<button type="button" class="chip" data-act="rv-style" aria-pressed="' + (app.ui.reviewPanel ? 'true' : 'false') + '">样式</button>';
    out += '</div>';

    if (!list.length) {
      out += V.empty('cards', '没有可以回顾的笔记', '先导入一些笔记，或者把回顾范围调宽一点。', [
        { act: 'rv-scope', value: 'all', label: '看全部' }
      ]);
      return out;
    }

    var idx = Math.min(Math.max(app.ui.reviewIdx || 0, 0), list.length - 1);
    var note = list[idx];
    var book = note.bookId ? S.getBook(note.bookId) : null;
    var main = note.quote || note.text;
    var size = main.length > 220 ? 'xs' : main.length > 110 ? 'sm' : 'md';

    out += '<div class="review">';
    out +=
      '<article class="rcard" data-bg="' +
      U.esc(r.bg) +
      '" data-font="' +
      U.esc(r.font) +
      '" data-align="' +
      U.esc(r.align) +
      '" data-size="' +
      size +
      '">';
    out += '<div class="text">' + U.esc(main) + '</div>';
    if (note.quote) out += '<div class="rcard-thought"><span class="k">想法</span>' + U.esc(note.text) + '</div>';
    out += '<div class="src"><span class="b">' + (book ? '《' + U.esc(book.title) + '》' : '随手记') + '</span><span>' +
      (book && book.author ? U.esc(book.author) : '') +
      (r.showDate && note.createdAt ? (book && book.author ? ' · ' : '') + U.esc(U.fmtDate(note.createdAt)) : '') +
      '</span></div>';
    out += '</article>';

    out += '<div class="review-bar">';
    out += '<button type="button" class="btn btn-icon" data-act="rv-prev" aria-label="上一条">' + I('back') + '</button>';
    out += '<button type="button" class="btn" data-act="rv-random">' + I('refresh') + '换一条</button>';
    out += '<button type="button" class="btn btn-icon" data-act="rv-next" aria-label="下一条">' + I('chevron') + '</button>';
    out += '</div>';

    out += '<div class="review-bar">';
    out += '<button type="button" class="btn btn-quiet" data-act="note-star" data-id="' + U.esc(note.id) + '" aria-pressed="' + (note.starred ? 'true' : 'false') + '">' + I('star') + (note.starred ? '已星标' : '星标') + '</button>';
    out += '<button type="button" class="btn btn-quiet" data-act="note-copy" data-id="' + U.esc(note.id) + '">' + I('copy') + '复制</button>';
    out += '<button type="button" class="btn btn-quiet" data-act="note-card" data-id="' + U.esc(note.id) + '">' + I('image') + '卡片图</button>';
    if (RM.ai.ready()) out += '<button type="button" class="btn btn-quiet" data-act="note-ai" data-id="' + U.esc(note.id) + '">' + I('spark') + '解读</button>';
    if (book) out += '<button type="button" class="btn btn-quiet" data-act="book-open" data-id="' + U.esc(book.id) + '">' + I('book') + '原书</button>';
    out += '</div>';

    out += '<p class="hint">' + (idx + 1) + ' / ' + list.length + '</p>';

    if (app.ui.reviewPanel) {
      out += '<section class="card style-panel"><h3 class="section-title">卡片样式</h3>';
      out += '<div class="swatches">';
      Object.keys(SWATCH).forEach(function (k) {
        out +=
          '<button type="button" class="swatch" data-act="rv-bg" data-value="' +
          k +
          '" aria-pressed="' +
          (r.bg === k ? 'true' : 'false') +
          '" aria-label="' +
          SWATCH_NAME[k] +
          '" title="' +
          SWATCH_NAME[k] +
          '" style="background:' +
          SWATCH[k] +
          '"></button>';
      });
      out += '</div>';
      out += '<div class="toolbar" style="margin-top:12px">';
      out += chip('rv-font', 'serif', '衬线', r.font === 'serif');
      out += chip('rv-font', 'sans', '无衬线', r.font === 'sans');
      out += '<span class="od-fill"></span>';
      out += chip('rv-align', 'left', '左对齐', r.align === 'left');
      out += chip('rv-align', 'center', '居中', r.align === 'center');
      out += '<span class="od-fill"></span>';
      out += chip('rv-date', 'toggle', r.showDate ? '显示日期' : '隐藏日期', r.showDate);
      out += '</div></section>';
    }

    out += '</div>';
    return out;
  };

  /* ------------------------------------------------------------------ 收集箱 */

  V.inbox = function (app) {
    var notes = S.state.notes
      .filter(function (n) {
        return !n.bookId;
      })
      .sort(function (a, b) {
        return (b.createdAt || 0) - (a.createdAt || 0);
      });
    var selecting = app.ui.selMode === 'notes';
    var out =
      '<div class="toolbar"><span class="od-fill">' +
      notes.length +
      ' 条待归类</span><button type="button" class="btn btn-primary" data-act="note-add">' +
      I('plus') +
      '记一条想法</button></div>';

    if (!notes.length) {
      out += V.empty('inbox', '收集箱是空的', '随手记下的想法先放这里，之后再归到某本书。', [
        { act: 'note-add', label: '记一条想法', primary: true, icon: 'plus' }
      ]);
      return out;
    }
    notes.forEach(function (n) {
      out += V.note(n, {
        selectable: selecting,
        selected: !!app.ui.sel.notes[n.id],
        actions: ['star', 'copy', 'card', 'assign', 'edit', 'del']
      });
    });
    if (selecting) out += V.batchbar(app, 'notes');
    return out;
  };

  /* ------------------------------------------------------------------ 检索 */

  V.search = function (app) {
    var ui = app.ui;
    var out = '<div class="field searchbox"><label class="sr-only" for="q">搜索</label>' +
      '<input id="q" type="search" data-input="q" data-change="q-commit" value="' + U.esc(ui.q) + '" placeholder="搜书名、作者、划线、想法" autocomplete="off" enterkeyhint="search"></div>';
    out += '<div class="toolbar">';
    out += chip('sr-scope', 'all', '全部', ui.scope === 'all');
    out += chip('sr-scope', 'books', '书', ui.scope === 'books');
    out += chip('sr-scope', 'notes', '笔记', ui.scope === 'notes');
    out += '<span class="od-fill"></span>';
    out += '<button type="button" class="chip" data-act="sr-clear">清空</button>';
    out += '</div>';
    out += '<div id="search-results">' + V.searchResults(app) + '</div>';
    return out;
  };

  V.searchResults = function (app) {
    var ui = app.ui;
    var q = String(ui.q || '').trim();
    if (!q) {
      var recent = S.state.settings.recent || [];
      var out = '';
      if (recent.length) {
        out += '<h2 class="section-title">最近搜索</h2><div class="od-cluster" style="--od-gap:8px">';
        recent.forEach(function (r) {
          out += '<button type="button" class="chip" data-act="sr-recent" data-value="' + U.esc(r) + '">' + U.esc(r) + '</button>';
        });
        out += '</div><div class="toolbar" style="margin-top:12px"><button type="button" class="btn btn-quiet" data-act="sr-recent-clear">清空记录</button></div>';
      }
      out += '<p class="hint">输入任意关键词开始检索，书名、作者、章节、划线与想法都会被搜到。</p>';
      return out;
    }

    var res = RM.search.query(q, 80);
    var out2 = '';
    if (ui.scope !== 'notes' && res.books.length) {
      out2 += '<h2 class="section-title">书 · ' + res.books.length + '</h2><div class="list">';
      res.books.slice(0, 20).forEach(function (b) {
        out2 += bookRow(b, false, false);
      });
      out2 += '</div>';
    }
    if (ui.scope !== 'books' && res.notes.length) {
      out2 += '<h2 class="section-title">笔记 · ' + res.notes.length + '</h2>';
      res.notes.forEach(function (n) {
        out2 += V.note(n, { tokens: res.tokens, showBook: true });
      });
    }
    if (!out2) {
      out2 += V.empty('search', '没有找到相关内容', '换个关键词试试，或者只搜其中一部分。', []);
    }
    return out2;
  };
})();
