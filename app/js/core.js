/* ReadMate 核心：工具函数、图标、存储、状态仓库、检索索引 */
(function () {
  'use strict';

  var RM = (window.RM = window.RM || {});

  RM.VERSION = '0.1.0';
  RM.SCHEMA = 1;
  RM.SKILL_VERSION = '1.0.6';
  RM.GATEWAY = 'https://i.weread.qq.com/api/agent/gateway';

  /* ------------------------------------------------------------------ 工具 */

  var U = (RM.util = {});

  var ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

  U.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ESC[c];
    });
  };

  U.uid = function (prefix) {
    return (
      (prefix || 'id') + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8)
    );
  };

  U.sleep = function (ms) {
    return new Promise(function (resolve) {
      setTimeout(resolve, ms);
    });
  };

  U.debounce = function (fn, ms) {
    var timer = null;
    return function () {
      var args = arguments;
      var ctx = this;
      clearTimeout(timer);
      timer = setTimeout(function () {
        fn.apply(ctx, args);
      }, ms);
    };
  };

  U.pad = function (n) {
    return (n < 10 ? '0' : '') + n;
  };

  U.fmtDate = function (ts) {
    if (!ts) return '';
    var d = new Date(ts);
    return d.getFullYear() + '-' + U.pad(d.getMonth() + 1) + '-' + U.pad(d.getDate());
  };

  U.fmtDateTime = function (ts) {
    if (!ts) return '';
    var d = new Date(ts);
    return (
      U.fmtDate(ts) + ' ' + U.pad(d.getHours()) + ':' + U.pad(d.getMinutes())
    );
  };

  U.fmtMonthDay = function (ts) {
    if (!ts) return '';
    var d = new Date(ts);
    return d.getMonth() + 1 + '月' + d.getDate() + '日';
  };

  U.fmtDuration = function (sec) {
    var s = Math.max(0, Math.round(sec || 0));
    var h = Math.floor(s / 3600);
    var m = Math.round((s % 3600) / 60);
    if (h > 0) return h + ' 小时 ' + m + ' 分钟';
    if (m > 0) return m + ' 分钟';
    return s + ' 秒';
  };

  U.semverCompare = function (a, b) {
    var pa = String(a || '0').split('.');
    var pb = String(b || '0').split('.');
    for (var i = 0; i < 3; i++) {
      var na = parseInt(pa[i] || '0', 10);
      var nb = parseInt(pb[i] || '0', 10);
      if (na !== nb) return na > nb ? 1 : -1;
    }
    return 0;
  };

  U.hash = function (str) {
    var h = 0;
    var s = String(str || '');
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
    return Math.abs(h);
  };

  U.safeFile = function (name) {
    var out = String(name || '')
      .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_')
      .replace(/\s+/g, ' ')
      .trim();
    return out.slice(0, 80) || 'untitled';
  };

  U.normKey = function (title, author) {
    return (
      String(title || '')
        .toLowerCase()
        .replace(/[\s《》〈〉「」『』（）()【】\[\]]/g, '') +
      '|' +
      String(author || '')
        .toLowerCase()
        .replace(/[\s《》〈〉「」『』（）()【】\[\]]/g, '')
    );
  };

  /* 自动排版预处理：清理不可见字符、统一换行、压缩空行 */
  U.typeset = function (text) {
    if (text == null) return '';
    return String(text)
      .replace(/[\u200B-\u200D\uFEFF\u00AD\uFFFC]/g, '')
      .replace(/\[插图\]/g, '')
      .replace(/\u2028|\u2029/g, '\n')
      .replace(/\r\n?/g, '\n')
      .replace(/[ \t\u3000]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  };

  U.mark = function (text, tokens) {
    var raw = String(text == null ? '' : text);
    if (!tokens || !tokens.length) return U.esc(raw);
    var ranges = [];
    var lower = raw.toLowerCase();
    tokens.forEach(function (tk) {
      if (!tk) return;
      var from = 0;
      var idx = lower.indexOf(tk, from);
      while (idx !== -1) {
        ranges.push([idx, idx + tk.length]);
        from = idx + tk.length;
        idx = lower.indexOf(tk, from);
      }
    });
    if (!ranges.length) return U.esc(raw);
    ranges.sort(function (a, b) {
      return a[0] - b[0];
    });
    var merged = [ranges[0]];
    for (var i = 1; i < ranges.length; i++) {
      var last = merged[merged.length - 1];
      if (ranges[i][0] <= last[1]) last[1] = Math.max(last[1], ranges[i][1]);
      else merged.push(ranges[i]);
    }
    var out = '';
    var pos = 0;
    merged.forEach(function (r) {
      out += U.esc(raw.slice(pos, r[0])) + '<mark>' + U.esc(raw.slice(r[0], r[1])) + '</mark>';
      pos = r[1];
    });
    return out + U.esc(raw.slice(pos));
  };

  U.copy = function (text) {
    var value = String(text || '');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(value).catch(function () {
        return U.copyFallback(value);
      });
    }
    return U.copyFallback(value);
  };

  U.copyFallback = function (value) {
    return new Promise(function (resolve, reject) {
      try {
        var ta = document.createElement('textarea');
        ta.value = value;
        ta.setAttribute('readonly', 'readonly');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        if (ok) resolve();
        else reject(new Error('浏览器拒绝了复制请求'));
      } catch (e) {
        reject(e);
      }
    });
  };

  U.download = function (filename, blob) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 2000);
  };

  U.readFileText = function (file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () {
        resolve(String(reader.result || ''));
      };
      reader.onerror = function () {
        reject(new Error('读取文件失败'));
      };
      reader.readAsText(file, 'utf-8');
    });
  };

  U.nativePlugin = function (name, method) {
    try {
      var cap = window.Capacitor;
      if (!cap || !cap.Plugins || !cap.Plugins[name]) return null;
      var plugin = cap.Plugins[name];
      if (method && typeof plugin[method] !== 'function') return null;
      return plugin;
    } catch (e) {
      return null;
    }
  };

  U.isNative = function () {
    try {
      return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
    } catch (e) {
      return false;
    }
  };

  U.abortError = function () {
    var e = new Error('已取消');
    e.name = 'AbortError';
    return e;
  };

  /* ------------------------------------------------------------------ 图标 */

  var ICONS = {
    library:
      '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>',
    cards: '<rect x="5" y="3.5" width="14" height="17" rx="2"/><path d="M9 8h6M9 12h6"/>',
    inbox:
      '<path d="M3.5 13.5h4.2l1.3 2.6h6l1.3-2.6h4.2"/><path d="M5.2 5.2h13.6l1.7 8.3v4.3a2 2 0 0 1-2 2H5.5a2 2 0 0 1-2-2v-4.3z"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.4-4.4"/>',
    settings:
      '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    trash:
      '<path d="M4 7h16M9.5 7V5h5v2M6.5 7l.9 12.1a2 2 0 0 0 2 1.9h5.2a2 2 0 0 0 2-1.9L17.5 7"/>',
    download: '<path d="M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 20h14"/>',
    upload: '<path d="M12 20V9M7.5 12.5L12 8l4.5 4.5M5 4h14"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.4 5.7"/><path d="M20 5v6h-6"/>',
    share: '<path d="M12 15V4M8 8l4-4 4 4M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
    star: '<path d="M12 3.8l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>',
    book: '<path d="M5 4.5h9.5a3 3 0 0 1 3 3V20H8a3 3 0 0 1-3-3z"/><path d="M5 4.5V17"/><path d="M8 20h9.5"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    chevron: '<path d="M9 6l6 6-6 6"/>',
    filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
    list: '<path d="M8 6h12M8 12h12M8 18h12"/><path d="M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>',
    cloud:
      '<path d="M7.5 18.5a4.5 4.5 0 0 1-.7-8.95 6 6 0 0 1 11.6 1.5 3.8 3.8 0 0 1-.6 7.45z"/>',
    spark:
      '<path d="M12 4l1.7 4.6L18 10.3l-4.3 1.7L12 16.6l-1.7-4.6L6 10.3l4.3-1.7z"/><path d="M18.5 15.5l.7 1.9 1.9.7-1.9.7-.7 1.9-.7-1.9-1.9-.7 1.9-.7z"/>',
    link:
      '<path d="M10.5 13.5a4 4 0 0 0 5.7 0l2.6-2.6a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M13.5 10.5a4 4 0 0 0-5.7 0l-2.6 2.6a4 4 0 0 0 5.7 5.7l1-1"/>',
    image:
      '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M4.5 17l4.8-4.6 3.6 3.4 2.6-2.4 4 3.6"/>',
    edit: '<path d="M4.5 19.5h4L19 9a2.1 2.1 0 0 0-3-3L5.5 16.5z"/><path d="M14.5 6.5l3 3"/>',
    folder:
      '<path d="M4 7a2 2 0 0 1 2-2h3.6l2 2.2H18a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/>',
    alert: '<path d="M12 4.5l8.5 14.5h-17z"/><path d="M12 10v4M12 16.6h.01"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8h.01"/>',
    lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8.2 10.5V8a3.8 3.8 0 0 1 7.6 0v2.5"/>',
    user: '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 19.5a7.5 7.5 0 0 1 15 0"/>',
    key: '<circle cx="8" cy="15.5" r="3.5"/><path d="M10.5 13L19 4.5M16 7.5l2.5 2.5"/>',
    bell: '<path d="M6.5 17V11a5.5 5.5 0 0 1 11 0v6l1.5 2h-14z"/><path d="M10 21h4"/>',
    sort: '<path d="M7 5v14M7 19l-3-3M7 5l3 3M17 19V5M17 5l3 3M17 19l-3-3"/>',
    moon: '<path d="M20 14.2A8.2 8.2 0 1 1 9.8 4a6.6 6.6 0 0 0 10.2 10.2z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4"/>',
    external:
      '<path d="M14 5h5v5M19 5l-8 8"/><path d="M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/>',
    stats: '<path d="M5 20V11M12 20V5M19 20v-6"/>',
    doc: '<path d="M6.5 3.5h7l4.5 4.5V20a1 1 0 0 1-1 1h-10a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1z"/><path d="M13.5 3.5V8H18"/>',
    sync:
      '<path d="M4 12a8 8 0 0 1 13.7-5.6L20 8.5"/><path d="M20 4v4.5h-4.5"/><path d="M20 12a8 8 0 0 1-13.7 5.6L4 15.5"/><path d="M4 20v-4.5h4.5"/>',
    book2: '<path d="M4.5 5.5h6a2.5 2.5 0 0 1 2.5 2.5v11a2 2 0 0 0-2-2h-6.5z"/><path d="M19.5 5.5h-6A2.5 2.5 0 0 0 11 8v11a2 2 0 0 1 2-2h6.5z"/>'
  };

  U.icon = function (name, cls) {
    var body = ICONS[name];
    if (!body) body = ICONS.info;
    return (
      '<svg class="od-icon' +
      (cls ? ' ' + cls : '') +
      '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
      body +
      '</svg>'
    );
  };

  /* ------------------------------------------------------------------ 存储 */

  var DB = (RM.db = { kind: 'memory', mem: {} });

  function idbOpen() {
    return new Promise(function (resolve, reject) {
      var req = indexedDB.open('readmate', 1);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
      };
      req.onsuccess = function () {
        resolve(req.result);
      };
      req.onerror = function () {
        reject(req.error || new Error('IndexedDB 打开失败'));
      };
    });
  }

  DB.init = function () {
    if (!('indexedDB' in window)) {
      DB.kind = 'memory';
      return Promise.resolve(DB.kind);
    }
    return idbOpen()
      .then(function (db) {
        DB.handle = db;
        DB.kind = 'indexeddb';
        return DB.kind;
      })
      .catch(function () {
        DB.kind = 'memory';
        return DB.kind;
      });
  };

  DB.get = function (key) {
    if (DB.kind === 'indexeddb') {
      return new Promise(function (resolve, reject) {
        var tx = DB.handle.transaction('kv', 'readonly');
        var rq = tx.objectStore('kv').get(key);
        rq.onsuccess = function () {
          resolve(rq.result);
        };
        rq.onerror = function () {
          reject(rq.error);
        };
      });
    }
    if (DB.kind === 'localstorage') {
      try {
        var raw = localStorage.getItem('readmate:' + key);
        return Promise.resolve(raw ? JSON.parse(raw) : undefined);
      } catch (e) {
        return Promise.resolve(undefined);
      }
    }
    return Promise.resolve(DB.mem[key]);
  };

  DB.set = function (key, value) {
    if (DB.kind === 'indexeddb') {
      return new Promise(function (resolve, reject) {
        var tx = DB.handle.transaction('kv', 'readwrite');
        tx.objectStore('kv').put(value, key);
        tx.oncomplete = function () {
          resolve();
        };
        tx.onerror = function () {
          reject(tx.error);
        };
      });
    }
    if (DB.kind === 'localstorage') {
      try {
        localStorage.setItem('readmate:' + key, JSON.stringify(value));
      } catch (e) {
        /* 容量不足时保留内存副本 */
      }
      DB.mem[key] = value;
      return Promise.resolve();
    }
    DB.mem[key] = value;
    return Promise.resolve();
  };

  DB.del = function (key) {
    if (DB.kind === 'indexeddb') {
      return new Promise(function (resolve) {
        var tx = DB.handle.transaction('kv', 'readwrite');
        tx.objectStore('kv').delete(key);
        tx.oncomplete = function () {
          resolve();
        };
        tx.onerror = function () {
          resolve();
        };
      });
    }
    if (DB.kind === 'localstorage') {
      try {
        localStorage.removeItem('readmate:' + key);
      } catch (e) {
        /* ignore */
      }
    }
    delete DB.mem[key];
    return Promise.resolve();
  };

  /* ------------------------------------------------------------------ 仓库 */

  var DEFAULT_SETTINGS = {
    theme: 'auto',
    libraryView: 'grid',
    librarySort: 'recent',
    wereadKey: '',
    proxyUrl: '',
    review: { scope: 'all', order: 'random', bg: 'paper', font: 'serif', align: 'left', showDate: true },
    account: null,
    sync: { kind: 'none', url: '', user: '', pass: '', token: '', auto: false, lastAt: 0, rev: 0, lastError: '' },
    push: { enabled: false, kind: 'webhook', url: '', key: '', time: '09:00', lastSent: '', local: false },
    ai: { base: '', key: '', model: '', temperature: 0.7 },
    update: { url: '', lastCheck: 0, installed: '' },
    recent: []
  };

  function emptyState() {
    return {
      schema: RM.SCHEMA,
      books: [],
      notes: [],
      collections: [],
      chapters: {},
      stats: null,
      settings: JSON.parse(JSON.stringify(DEFAULT_SETTINGS)),
      meta: { updatedAt: Date.now(), sample: false, lastImportAt: 0, lastSyncAt: 0 }
    };
  }

  function mergeSettings(base, incoming) {
    var out = JSON.parse(JSON.stringify(base));
    if (!incoming || typeof incoming !== 'object') return out;
    Object.keys(incoming).forEach(function (k) {
      var v = incoming[k];
      if (v && typeof v === 'object' && !Array.isArray(v) && out[k] && typeof out[k] === 'object') {
        out[k] = mergeSettings(out[k], v);
      } else if (v !== undefined) {
        out[k] = v;
      }
    });
    return out;
  }

  var S = (RM.store = {
    state: emptyState(),
    listeners: [],
    ready: false,
    persistKind: 'memory'
  });

  var saveTimer = null;

  S.on = function (fn) {
    S.listeners.push(fn);
  };

  S.emit = function (reason) {
    RM.search.index = null;
    S.listeners.forEach(function (fn) {
      try {
        fn(reason);
      } catch (e) {
        if (window.console) console.error(e);
      }
    });
  };

  S.init = function () {
    return RM.db
      .init()
      .then(function (kind) {
        S.persistKind = kind;
        return RM.db.get('state');
      })
      .then(function (loaded) {
        if (loaded && loaded.schema) {
          var base = emptyState();
          base.books = Array.isArray(loaded.books) ? loaded.books : [];
          base.notes = Array.isArray(loaded.notes) ? loaded.notes : [];
          base.collections = Array.isArray(loaded.collections) ? loaded.collections : [];
          base.chapters = loaded.chapters && typeof loaded.chapters === 'object' ? loaded.chapters : {};
          base.stats = loaded.stats || null;
          base.settings = mergeSettings(DEFAULT_SETTINGS, loaded.settings);
          base.meta = mergeSettings(base.meta, loaded.meta);
          S.state = base;
        }
        S.ready = true;
        return S.state;
      });
  };

  S.save = function () {
    clearTimeout(saveTimer);
    return RM.db.set('state', S.state).catch(function () {
      /* 保留内存状态 */
    });
  };

  S.changed = function (reason) {
    S.state.meta.updatedAt = Date.now();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      S.save();
    }, 500);
    S.emit(reason || 'change');
  };

  S.replaceAll = function (next, reason) {
    var base = emptyState();
    base.books = Array.isArray(next.books) ? next.books : [];
    base.notes = Array.isArray(next.notes) ? next.notes : [];
    base.collections = Array.isArray(next.collections) ? next.collections : [];
    base.chapters = next.chapters && typeof next.chapters === 'object' ? next.chapters : {};
    base.stats = next.stats || null;
    base.settings = mergeSettings(DEFAULT_SETTINGS, next.settings);
    base.meta = mergeSettings(base.meta, next.meta);
    S.state = base;
    S.changed(reason || 'replace');
    return S.save();
  };

  S.reset = function () {
    var keep = S.state.settings;
    S.state = emptyState();
    S.state.settings = keep;
    S.changed('reset');
    return S.save();
  };

  /* ---- 查询 ---- */

  S.getBook = function (id) {
    for (var i = 0; i < S.state.books.length; i++) {
      if (S.state.books[i].id === id) return S.state.books[i];
    }
    return null;
  };

  S.bookTitle = function (id) {
    var b = S.getBook(id);
    return b ? b.title : '';
  };

  S.notesOf = function (bookId) {
    return S.state.notes
      .filter(function (n) {
        return n.bookId === bookId;
      })
      .sort(function (a, b) {
        var ca = a.chapterIdx == null ? 9999 : a.chapterIdx;
        var cb = b.chapterIdx == null ? 9999 : b.chapterIdx;
        if (ca !== cb) return ca - cb;
        return (a.createdAt || 0) - (b.createdAt || 0);
      });
  };

  S.counts = function () {
    var books = S.state.books.length;
    var highlights = 0;
    var thoughts = 0;
    var starred = 0;
    var inbox = 0;
    S.state.notes.forEach(function (n) {
      if (n.kind === 'highlight') highlights++;
      else thoughts++;
      if (n.starred) starred++;
      if (!n.bookId) inbox++;
    });
    return {
      books: books,
      notes: S.state.notes.length,
      highlights: highlights,
      thoughts: thoughts,
      starred: starred,
      inbox: inbox,
      collections: S.state.collections.length
    };
  };

  S.noteCount = function (bookId) {
    var c = 0;
    for (var i = 0; i < S.state.notes.length; i++) {
      if (S.state.notes[i].bookId === bookId) c++;
    }
    return c;
  };

  S.collectionsOf = function (noteId) {
    return S.state.collections.filter(function (c) {
      return (c.noteIds || []).indexOf(noteId) !== -1;
    });
  };

  S.notesInCollection = function (colId) {
    var col = null;
    S.state.collections.forEach(function (c) {
      if (c.id === colId) col = c;
    });
    if (!col) return [];
    var ids = col.noteIds || [];
    return S.state.notes.filter(function (n) {
      return ids.indexOf(n.id) !== -1;
    });
  };

  /* ---- 写入 ---- */

  function findBookMatch(book) {
    var i;
    for (i = 0; i < S.state.books.length; i++) {
      if (S.state.books[i].id === book.id) return S.state.books[i];
    }
    var key = U.normKey(book.title, book.author);
    for (i = 0; i < S.state.books.length; i++) {
      var b = S.state.books[i];
      if (U.normKey(b.title, b.author) === key) return b;
    }
    return null;
  }

  S.upsertBook = function (book) {
    var now = Date.now();
    var existing = findBookMatch(book);
    if (existing) {
      var changed = false;
      ['title', 'author', 'cover', 'category', 'publisher', 'isbn', 'intro', 'readerLink', 'deepLink'].forEach(
        function (k) {
          if (book[k] && book[k] !== existing[k]) {
            existing[k] = book[k];
            changed = true;
          }
        }
      );
      if (typeof book.progress === 'number' && book.progress !== existing.progress) {
        existing.progress = book.progress;
        changed = true;
      }
      if (book.finished !== undefined && book.finished !== existing.finished) {
        existing.finished = book.finished;
        changed = true;
      }
      if (book.lastReadAt && book.lastReadAt !== existing.lastReadAt) {
        existing.lastReadAt = book.lastReadAt;
        changed = true;
      }
      if (book.sample === false && existing.sample) {
        existing.sample = false;
        changed = true;
      }
      if (changed) existing.updatedAt = now;
      return { book: existing, created: false, changed: changed };
    }
    var fresh = {
      id: book.id || U.uid('bk'),
      source: book.source || 'manual',
      sourceId: book.sourceId || '',
      title: book.title || '未命名',
      author: book.author || '',
      cover: book.cover || '',
      category: book.category || '',
      publisher: book.publisher || '',
      isbn: book.isbn || '',
      intro: book.intro || '',
      readerLink: book.readerLink || '',
      deepLink: book.deepLink || '',
      progress: typeof book.progress === 'number' ? book.progress : null,
      finished: !!book.finished,
      lastReadAt: book.lastReadAt || 0,
      sample: !!book.sample,
      createdAt: book.createdAt || now,
      updatedAt: now
    };
    S.state.books.push(fresh);
    return { book: fresh, created: true, changed: true };
  };

  S.patchBook = function (id, patch) {
    var book = S.getBook(id);
    if (!book) return null;
    Object.keys(patch || {}).forEach(function (k) {
      book[k] = patch[k];
    });
    book.updatedAt = Date.now();
    return book;
  };

  S.upsertNotes = function (list) {
    var added = 0;
    var updated = 0;
    var skipped = 0;
    var index = {};
    S.state.notes.forEach(function (n) {
      index[n.id] = n;
    });
    list.forEach(function (raw) {
      if (!raw || !raw.id || !raw.text) {
        skipped++;
        return;
      }
      var existing = index[raw.id];
      if (!existing && raw.sourceId && raw.bookId) {
        for (var i = 0; i < S.state.notes.length; i++) {
          var cand = S.state.notes[i];
          if (cand.sourceId === raw.sourceId && cand.bookId === raw.bookId) {
            existing = cand;
            break;
          }
        }
      }
      if (existing) {
        var fields = ['text', 'quote', 'chapterTitle', 'chapterUid', 'chapterIdx', 'range', 'kind', 'bookId'];
        var diff = false;
        fields.forEach(function (k) {
          if (raw[k] !== undefined && raw[k] !== existing[k]) {
            existing[k] = raw[k];
            diff = true;
          }
        });
        if (diff) {
          existing.updatedAt = Date.now();
          updated++;
        } else {
          skipped++;
        }
        return;
      }
      var note = {
        id: raw.id,
        sourceId: raw.sourceId || '',
        bookId: raw.bookId || null,
        kind: raw.kind || 'highlight',
        chapterUid: raw.chapterUid == null ? null : raw.chapterUid,
        chapterIdx: raw.chapterIdx == null ? null : raw.chapterIdx,
        chapterTitle: raw.chapterTitle || '',
        text: raw.text,
        quote: raw.quote || '',
        range: raw.range || '',
        colorStyle: raw.colorStyle == null ? null : raw.colorStyle,
        star: raw.star == null ? null : raw.star,
        starred: !!raw.starred,
        sample: !!raw.sample,
        createdAt: raw.createdAt || Date.now(),
        updatedAt: Date.now()
      };
      S.state.notes.push(note);
      index[note.id] = note;
      added++;
    });
    return { added: added, updated: updated, skipped: skipped };
  };

  S.updateNote = function (id, patch) {
    for (var i = 0; i < S.state.notes.length; i++) {
      if (S.state.notes[i].id === id) {
        Object.keys(patch).forEach(function (k) {
          S.state.notes[i][k] = patch[k];
        });
        S.state.notes[i].updatedAt = Date.now();
        return S.state.notes[i];
      }
    }
    return null;
  };

  S.deleteNotes = function (ids) {
    var set = {};
    ids.forEach(function (id) {
      set[id] = true;
    });
    S.state.notes = S.state.notes.filter(function (n) {
      return !set[n.id];
    });
    S.state.collections.forEach(function (c) {
      c.noteIds = (c.noteIds || []).filter(function (id) {
        return !set[id];
      });
    });
  };

  S.deleteBooks = function (ids) {
    var set = {};
    ids.forEach(function (id) {
      set[id] = true;
    });
    var removedNotes = {};
    S.state.notes = S.state.notes.filter(function (n) {
      if (n.bookId && set[n.bookId]) {
        removedNotes[n.id] = true;
        return false;
      }
      return true;
    });
    S.state.books = S.state.books.filter(function (b) {
      return !set[b.id];
    });
    S.state.collections.forEach(function (c) {
      c.noteIds = (c.noteIds || []).filter(function (id) {
        return !removedNotes[id];
      });
    });
    Object.keys(set).forEach(function (id) {
      delete S.state.chapters[id];
    });
  };

  S.createCollection = function (name) {
    var col = { id: U.uid('col'), name: String(name || '').trim() || '未命名合集', noteIds: [], createdAt: Date.now() };
    S.state.collections.push(col);
    return col;
  };

  S.deleteCollection = function (id) {
    S.state.collections = S.state.collections.filter(function (c) {
      return c.id !== id;
    });
  };

  S.renameCollection = function (id, name) {
    S.state.collections.forEach(function (c) {
      if (c.id === id) c.name = String(name || '').trim() || c.name;
    });
  };

  S.toggleCollection = function (noteId, colId) {
    var col = null;
    S.state.collections.forEach(function (c) {
      if (c.id === colId) col = c;
    });
    if (!col) return;
    col.noteIds = col.noteIds || [];
    var i = col.noteIds.indexOf(noteId);
    if (i === -1) col.noteIds.push(noteId);
    else col.noteIds.splice(i, 1);
  };

  S.addThought = function (payload) {
    var now = Date.now();
    var note = {
      id: U.uid('nt'),
      sourceId: '',
      bookId: payload.bookId || null,
      kind: payload.kind || 'thought',
      chapterUid: null,
      chapterIdx: null,
      chapterTitle: payload.chapterTitle || '',
      text: U.typeset(payload.text),
      quote: U.typeset(payload.quote || ''),
      range: '',
      colorStyle: null,
      star: null,
      starred: false,
      sample: false,
      createdAt: now,
      updatedAt: now
    };
    S.state.notes.push(note);
    return note;
  };

  S.clearSample = function () {
    var sampleBookIds = {};
    S.state.books.forEach(function (b) {
      if (b.sample) sampleBookIds[b.id] = true;
    });
    S.state.books = S.state.books.filter(function (b) {
      return !b.sample;
    });
    S.state.notes = S.state.notes.filter(function (n) {
      return !n.sample && !(n.bookId && sampleBookIds[n.bookId]);
    });
    S.state.meta.sample = false;
  };

  S.exportDoc = function () {
    var doc = JSON.parse(JSON.stringify(S.state));
    if (doc.settings) {
      doc.settings.wereadKey = '';
      doc.settings.account = null;
      if (doc.settings.ai) doc.settings.ai.key = '';
      if (doc.settings.push) doc.settings.push.key = '';
      if (doc.settings.sync) {
        doc.settings.sync.pass = '';
        doc.settings.sync.token = '';
      }
    }
    doc.app = 'ReadMate';
    doc.version = RM.VERSION;
    return doc;
  };

  /* ------------------------------------------------------------------ 检索 */

  var Search = (RM.search = { index: null });

  Search.tokens = function (q) {
    return String(q || '')
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 8);
  };

  Search.match = function (hay, tokens) {
    for (var i = 0; i < tokens.length; i++) {
      if (hay.indexOf(tokens[i]) === -1) return false;
    }
    return true;
  };

  Search.build = function () {
    var books = {};
    S.state.books.forEach(function (b) {
      books[b.id] = b;
    });
    var bookIdx = S.state.books.map(function (b) {
      return {
        id: b.id,
        hay: (b.title + ' ' + b.author + ' ' + (b.category || '')).toLowerCase()
      };
    });
    var noteIdx = S.state.notes.map(function (n) {
      var b = n.bookId ? books[n.bookId] : null;
      return {
        id: n.id,
        hay: (
          n.text +
          ' ' +
          (n.quote || '') +
          ' ' +
          (n.chapterTitle || '') +
          ' ' +
          (b ? b.title + ' ' + b.author : '')
        ).toLowerCase()
      };
    });
    Search.index = { books: bookIdx, notes: noteIdx };
    return Search.index;
  };

  Search.query = function (q, limit) {
    var tokens = Search.tokens(q);
    if (!tokens.length) return { books: [], notes: [], tokens: tokens };
    if (!Search.index) Search.build();
    var max = limit || 60;
    var books = [];
    var notes = [];
    Search.index.books.forEach(function (entry) {
      if (books.length < max && Search.match(entry.hay, tokens)) books.push(S.getBook(entry.id));
    });
    var byId = {};
    S.state.notes.forEach(function (n) {
      byId[n.id] = n;
    });
    Search.index.notes.forEach(function (entry) {
      if (notes.length < max && Search.match(entry.hay, tokens)) notes.push(byId[entry.id]);
    });
    return { books: books, notes: notes, tokens: tokens };
  };

  Search.suggest = function (q, limit) {
    var res = Search.query(q, limit || 6);
    var out = [];
    res.books.slice(0, limit || 6).forEach(function (b) {
      out.push({ kind: 'book', label: b.title, sub: b.author, id: b.id });
    });
    if (out.length < (limit || 6)) {
      res.notes.slice(0, (limit || 6) - out.length).forEach(function (n) {
        out.push({ kind: 'note', label: n.text.slice(0, 28), sub: S.bookTitle(n.bookId), id: n.id });
      });
    }
    return out;
  };

  Search.pushRecent = function (q) {
    var text = String(q || '').trim();
    if (!text) return;
    var recent = S.state.settings.recent || [];
    recent = recent.filter(function (x) {
      return x !== text;
    });
    recent.unshift(text);
    S.state.settings.recent = recent.slice(0, 8);
  };
})();
