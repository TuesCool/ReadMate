/* ReadMate 服务层：账号与云同步、每日回顾推送、大模型、热更新 */
(function () {
  'use strict';

  var RM = window.RM;
  var U = RM.util;
  var S = RM.store;
  var Net = RM.net;

  function b64(str) {
    try {
      return btoa(unescape(encodeURIComponent(str)));
    } catch (e) {
      return btoa(str);
    }
  }

  function uniq(list) {
    var seen = {};
    return list.filter(function (x) {
      if (seen[x]) return false;
      seen[x] = true;
      return true;
    });
  }

  /* ------------------------------------------------------------------ 同步 */

  var Sync = (RM.sync = {});

  Sync.cfg = function () {
    return S.state.settings.sync || {};
  };

  Sync.remoteUrl = function () {
    return String(Sync.cfg().url || '').trim();
  };

  Sync.headers = function () {
    var c = Sync.cfg();
    var h = { 'Content-Type': 'application/json' };
    if (c.kind === 'webdav' && c.user) h.Authorization = 'Basic ' + b64(c.user + ':' + (c.pass || ''));
    else if (c.token) h.Authorization = 'Bearer ' + c.token;
    return h;
  };

  Sync.configured = function () {
    return !!Sync.remoteUrl();
  };

  Sync.probe = function (url, user, pass) {
    var h = {};
    if (user) h.Authorization = 'Basic ' + b64(user + ':' + (pass || ''));
    return Net.request(url, { method: 'GET', headers: h }).then(function (res) {
      if (res.status === 404) return { ok: true, empty: true };
      if (res.status === 401 || res.status === 403) throw new Error('账号或密码不正确');
      if (!res.ok) throw new Error('服务器返回 ' + res.status);
      return { ok: true, empty: !res.text };
    });
  };

  Sync.pull = function () {
    var url = Sync.remoteUrl();
    if (!url) return Promise.reject(new Error('尚未配置同步地址'));
    return Net.request(url, { method: 'GET', headers: Sync.headers() }).then(function (res) {
      if (res.status === 404) return null;
      if (res.status === 401 || res.status === 403) throw new Error('同步凭据无效');
      if (!res.ok) throw new Error('拉取失败：服务器返回 ' + res.status);
      if (!res.text) return null;
      var doc;
      try {
        doc = JSON.parse(res.text);
      } catch (e) {
        throw new Error('远端数据不是合法的 JSON');
      }
      if (!doc || !Array.isArray(doc.books) || !Array.isArray(doc.notes)) {
        throw new Error('远端数据格式不正确');
      }
      return doc;
    });
  };

  Sync.push = function (doc) {
    var url = Sync.remoteUrl();
    if (!url) return Promise.reject(new Error('尚未配置同步地址'));
    return Net.request(url, {
      method: 'PUT',
      headers: Sync.headers(),
      body: JSON.stringify(doc || S.exportDoc())
    }).then(function (res) {
      if (res.status === 401 || res.status === 403) throw new Error('同步凭据无效');
      if (!res.ok) throw new Error('推送失败：服务器返回 ' + res.status);
      return true;
    });
  };

  function newer(a, b) {
    var ta = (a && a.updatedAt) || 0;
    var tb = (b && b.updatedAt) || 0;
    return tb > ta ? b : a;
  }

  /* 按 id 合并两份数据，冲突时保留较新的一条 */
  Sync.merge = function (local, remote) {
    var books = {};
    var bookOrder = [];
    local.books.concat(remote.books || []).forEach(function (b) {
      if (!b || !b.id) return;
      if (!books[b.id]) {
        books[b.id] = b;
        bookOrder.push(b.id);
      } else {
        books[b.id] = newer(books[b.id], b);
      }
    });

    var localNotes = {};
    local.notes.forEach(function (n) {
      localNotes[n.id] = n;
    });
    var notes = {};
    var noteOrder = [];
    var added = 0;
    var updated = 0;
    local.notes.concat(remote.notes || []).forEach(function (n) {
      if (!n || !n.id) return;
      if (!notes[n.id]) {
        notes[n.id] = n;
        noteOrder.push(n.id);
        if (!localNotes[n.id]) added++;
        return;
      }
      var picked = newer(notes[n.id], n);
      if (picked !== notes[n.id]) {
        notes[n.id] = picked;
        if (localNotes[n.id]) updated++;
      }
    });

    var cols = {};
    var colOrder = [];
    (local.collections || []).concat(remote.collections || []).forEach(function (c) {
      if (!c || !c.id) return;
      if (!cols[c.id]) {
        cols[c.id] = { id: c.id, name: c.name, noteIds: (c.noteIds || []).slice(), createdAt: c.createdAt || 0 };
        colOrder.push(c.id);
        return;
      }
      cols[c.id].noteIds = uniq(cols[c.id].noteIds.concat(c.noteIds || []));
      cols[c.id].name = cols[c.id].name || c.name;
    });

    var chapters = {};
    Object.keys(local.chapters || {}).forEach(function (k) {
      chapters[k] = local.chapters[k];
    });
    Object.keys(remote.chapters || {}).forEach(function (k) {
      if (!chapters[k]) chapters[k] = remote.chapters[k];
    });

    var localStats = local.stats || null;
    var remoteStats = remote.stats || null;
    var stats =
      localStats && remoteStats
        ? (remoteStats.fetchedAt || 0) > (localStats.fetchedAt || 0)
          ? remoteStats
          : localStats
        : localStats || remoteStats;

    var doc = {
      books: bookOrder.map(function (id) {
        return books[id];
      }),
      notes: noteOrder.map(function (id) {
        return notes[id];
      }),
      collections: colOrder.map(function (id) {
        return cols[id];
      }),
      chapters: chapters,
      stats: stats,
      settings: local.settings,
      meta: {
        updatedAt: Math.max((local.meta && local.meta.updatedAt) || 0, (remote.meta && remote.meta.updatedAt) || 0),
        sample: !!(local.meta && local.meta.sample),
        lastImportAt: Math.max((local.meta && local.meta.lastImportAt) || 0, (remote.meta && remote.meta.lastImportAt) || 0),
        lastSyncAt: Date.now()
      }
    };
    return { doc: doc, added: added, updated: updated };
  };

  Sync.sync = function () {
    var cfg = Sync.cfg();
    if (!Sync.configured()) return Promise.reject(new Error('尚未配置同步地址'));
    var local = JSON.parse(JSON.stringify(S.state));
    var result = { pulled: false, added: 0, updated: 0, books: 0, notes: 0 };
    return Sync.pull()
      .then(function (remote) {
        if (!remote) return null;
        result.pulled = true;
        var merged = Sync.merge(local, remote);
        result.added = merged.added;
        result.updated = merged.updated;
        return S.replaceAll(merged.doc, 'sync');
      })
      .then(function () {
        return Sync.push(S.exportDoc());
      })
      .then(function () {
        cfg.lastAt = Date.now();
        cfg.rev = (cfg.rev || 0) + 1;
        cfg.lastError = '';
        result.books = S.state.books.length;
        result.notes = S.state.notes.length;
        S.changed('sync');
        return result;
      })
      .catch(function (err) {
        cfg.lastError = err && err.message ? err.message : String(err);
        S.changed('sync-error');
        throw err;
      });
  };

  /* ------------------------------------------------------------------ 账号 */

  var Acc = (RM.account = {});

  Acc.providers = [
    { id: 'weread', name: '微信读书', hint: '用官方 Skill API Key 登录，不需要密码' },
    { id: 'api', name: '自建账号服务', hint: '邮箱 + 密码，登录后可跨设备同步' },
    { id: 'webdav', name: 'WebDAV', hint: '用自己的网盘同步，不经过第三方账号' }
  ];

  Acc.current = function () {
    return S.state.settings.account || null;
  };

  Acc.loginWeread = function (key) {
    var clean = String(key || '').trim();
    if (!clean) return Promise.reject(new Error('请先填写 API Key'));
    return RM.weread.test(clean).then(function (info) {
      S.state.settings.wereadKey = clean;
      var acc = {
        provider: 'weread',
        name: '微信读书',
        books: info.totalBookCount || 0,
        notes: info.totalNoteCount || 0,
        at: Date.now()
      };
      S.state.settings.account = acc;
      S.changed('account');
      return acc;
    });
  };

  Acc.loginApi = function (base, email, password) {
    var root = String(base || '').trim().replace(/\/+$/, '');
    if (!root) return Promise.reject(new Error('请先填写服务地址'));
    return Net.json(root + '/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      json: { email: email, password: password }
    }).then(function (data) {
      if (!data || !data.token) throw new Error('登录响应里没有 token');
      var acc = {
        provider: 'api',
        name: (data.user && data.user.name) || email,
        email: email,
        base: root,
        token: data.token,
        at: Date.now()
      };
      S.state.settings.account = acc;
      var cfg = Sync.cfg();
      cfg.kind = 'api';
      cfg.url = root + '/readmate-sync.json';
      cfg.token = acc.token;
      S.changed('account');
      return acc;
    });
  };

  Acc.loginWebdav = function (url, user, pass) {
    var target = String(url || '').trim();
    if (!target) return Promise.reject(new Error('请先填写 WebDAV 文件地址'));
    return Sync.probe(target, user, pass).then(function (info) {
      var acc = {
        provider: 'webdav',
        name: user || 'WebDAV',
        url: target,
        at: Date.now(),
        empty: !!info.empty
      };
      S.state.settings.account = acc;
      var cfg = Sync.cfg();
      cfg.kind = 'webdav';
      cfg.url = target;
      cfg.user = user;
      cfg.pass = pass;
      S.changed('account');
      return acc;
    });
  };

  Acc.logout = function () {
    var acc = Acc.current();
    S.state.settings.account = null;
    if (acc && acc.provider === 'webdav') {
      var cfg = Sync.cfg();
      cfg.kind = 'none';
      cfg.pass = '';
      cfg.user = '';
      cfg.url = '';
    }
    if (acc && acc.provider === 'api') {
      var c = Sync.cfg();
      c.kind = 'none';
      c.token = '';
      c.url = '';
    }
    S.changed('account');
  };

  /* ------------------------------------------------------------------ 推送 */

  var Push = (RM.push = {});

  Push.kinds = [
    { id: 'webhook', name: '通用 Webhook', url: 'Webhook 地址', key: '签名密钥（可留空）', needUrl: true, needKey: false },
    { id: 'wecom', name: '企业微信机器人', url: '机器人 Webhook 地址', key: '（无需填写）', needUrl: true, needKey: false },
    { id: 'feishu', name: '飞书机器人', url: '机器人 Webhook 地址', key: '（无需填写）', needUrl: true, needKey: false },
    { id: 'dingtalk', name: '钉钉机器人', url: '机器人 Webhook 地址', key: '（无需填写）', needUrl: true, needKey: false },
    { id: 'bark', name: 'Bark', url: '服务器地址（留空用官方）', key: '设备 Key', needUrl: false, needKey: true },
    { id: 'serverchan', name: 'Server酱', url: '服务器地址（留空用官方）', key: 'SendKey', needUrl: false, needKey: true }
  ];

  Push.cfg = function () {
    return S.state.settings.push || {};
  };

  Push.kindInfo = function (id) {
    var found = Push.kinds[0];
    Push.kinds.forEach(function (k) {
      if (k.id === id) found = k;
    });
    return found;
  };

  Push.ready = function () {
    var c = Push.cfg();
    var info = Push.kindInfo(c.kind);
    if (info.needUrl && !String(c.url || '').trim()) return false;
    if (info.needKey && !String(c.key || '').trim()) return false;
    return true;
  };

  function form(obj) {
    return Object.keys(obj)
      .map(function (k) {
        return encodeURIComponent(k) + '=' + encodeURIComponent(obj[k]);
      })
      .join('&');
  }

  Push.send = function (title, body) {
    var c = Push.cfg();
    var kind = c.kind || 'webhook';
    var url = String(c.url || '').trim();
    var key = String(c.key || '').trim();
    var text = title + '\n\n' + body;
    var req;

    if (kind === 'wecom') {
      req = Net.request(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        json: { msgtype: 'text', text: { content: text } }
      });
    } else if (kind === 'feishu') {
      req = Net.request(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        json: { msg_type: 'text', content: { text: text } }
      });
    } else if (kind === 'dingtalk') {
      req = Net.request(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        json: { msgtype: 'text', text: { content: text } }
      });
    } else if (kind === 'bark') {
      req = Net.request((url || 'https://api.day.app') + '/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        json: { device_key: key, title: title, body: body, group: 'ReadMate' }
      });
    } else if (kind === 'serverchan') {
      req = Net.request((url || 'https://sctapi.ftqq.com') + '/' + key + '.send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form({ title: title, desp: body })
      });
    } else {
      var headers = { 'Content-Type': 'application/json' };
      if (key) headers['X-ReadMate-Token'] = key;
      req = Net.request(url, {
        method: 'POST',
        headers: headers,
        json: { app: 'ReadMate', title: title, body: body, sentAt: new Date().toISOString() }
      });
    }

    return req.then(function (res) {
      if (res.status === 401 || res.status === 403) throw new Error('推送地址或密钥无效');
      if (!res.ok) throw new Error('推送失败：服务器返回 ' + res.status);
      var data = null;
      try {
        data = res.text ? JSON.parse(res.text) : null;
      } catch (e) {
        data = null;
      }
      if (data) {
        var code = data.errcode != null ? data.errcode : data.code != null ? data.code : data.StatusCode;
        if (code != null && Number(code) !== 0) {
          throw new Error('推送失败：' + (data.errmsg || data.message || data.StatusMessage || '错误码 ' + code));
        }
      }
      return true;
    });
  };

  Push.pickNote = function () {
    var notes = S.state.notes.filter(function (n) {
      return !!n.text;
    });
    if (!notes.length) return null;
    var starred = notes.filter(function (n) {
      return n.starred;
    });
    var pool = starred.length ? starred : notes;
    return pool[Math.floor(Math.random() * pool.length)];
  };

  Push.compose = function (note) {
    var book = note.bookId ? S.getBook(note.bookId) : null;
    var lines = [];
    if (note.quote) {
      lines.push(note.quote);
      lines.push('');
      lines.push('想法：' + note.text);
    } else {
      lines.push(note.text);
    }
    lines.push('');
    lines.push(
      '——' +
        (book ? '《' + book.title + '》' + (book.author ? ' ' + book.author : '') : '随手记') +
        (note.createdAt ? ' · ' + U.fmtDate(note.createdAt) : '')
    );
    return lines.join('\n');
  };

  Push.daily = function () {
    var note = Push.pickNote();
    if (!note) return Promise.reject(new Error('还没有可以回顾的笔记'));
    return Push.send('ReadMate 每日回顾', Push.compose(note)).then(function () {
      var c = Push.cfg();
      c.lastSent = U.fmtDate(Date.now());
      S.changed('push');
      return note;
    });
  };

  /* 应用打开或回到前台时调用；到点且今天还没发过就发一条 */
  Push.maybeRun = function () {
    var c = Push.cfg();
    if (!c.enabled || !Push.ready()) return Promise.resolve(false);
    var now = new Date();
    if (c.lastSent === U.fmtDate(now.getTime())) return Promise.resolve(false);
    var hm = String(c.time || '09:00').split(':');
    var due = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      parseInt(hm[0], 10) || 9,
      parseInt(hm[1], 10) || 0,
      0
    );
    if (now.getTime() < due.getTime()) return Promise.resolve(false);
    return Push.daily().then(
      function () {
        return true;
      },
      function () {
        return false;
      }
    );
  };

  /* 本地定时通知（需要 APK 里的 LocalNotifications 插件） */
  Push.scheduleLocal = function () {
    var plugin = U.isNative() ? U.nativePlugin('LocalNotifications', 'schedule') : null;
    if (!plugin) return Promise.resolve({ ok: false, reason: '当前环境没有本地通知插件' });
    var c = Push.cfg();
    var hm = String(c.time || '09:00').split(':');
    var notification = {
      id: 9001,
      title: 'ReadMate 每日回顾',
      body: '打开看看今天抽到的那条笔记',
      schedule: { on: { hour: parseInt(hm[0], 10) || 9, minute: parseInt(hm[1], 10) || 0 }, allowWhileIdle: true }
    };
    var cancel = U.nativePlugin('LocalNotifications', 'cancel');
    var pre = cancel ? cancel.cancel({ notifications: [{ id: 9001 }] }).catch(function () {}) : Promise.resolve();
    return pre
      .then(function () {
        return plugin.schedule({ notifications: [notification] });
      })
      .then(
        function () {
          return { ok: true };
        },
        function (err) {
          return { ok: false, reason: err && err.message ? err.message : String(err) };
        }
      );
  };

  /* ------------------------------------------------------------------ 大模型 */

  var AI = (RM.ai = {});

  AI.cfg = function () {
    return S.state.settings.ai || {};
  };

  AI.ready = function () {
    var c = AI.cfg();
    return !!(String(c.base || '').trim() && String(c.key || '').trim());
  };

  AI.endpoint = function () {
    var base = String(AI.cfg().base || '').trim().replace(/\/+$/, '');
    if (/\/chat\/completions$/.test(base)) return base;
    if (/\/v\d+$/.test(base)) return base + '/chat/completions';
    return base + '/v1/chat/completions';
  };

  AI.chat = function (messages, opts) {
    opts = opts || {};
    var c = AI.cfg();
    if (!AI.ready()) return Promise.reject(new Error('尚未配置大模型'));
    return Net.json(AI.endpoint(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + c.key },
      json: {
        model: opts.model || c.model || 'gpt-4o-mini',
        temperature: typeof c.temperature === 'number' ? c.temperature : 0.7,
        messages: messages,
        stream: false
      },
      signal: opts.signal
    }).then(function (data) {
      var text =
        data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
      if (!text) throw new Error('模型没有返回内容');
      return String(text).trim();
    });
  };

  AI.test = function () {
    return AI.chat([{ role: 'user', content: '请只回复两个字：可用' }]);
  };

  AI.summarizeBook = function (bookId, opts) {
    var book = S.getBook(bookId);
    if (!book) return Promise.reject(new Error('找不到这本书'));
    var notes = S.notesOf(bookId).slice(0, 200);
    if (!notes.length) return Promise.reject(new Error('这本书还没有笔记'));
    var corpus = notes
      .map(function (n, i) {
        return (
          i +
          1 +
          '. ' +
          (n.chapterTitle ? '【' + n.chapterTitle + '】' : '') +
          (n.quote ? n.quote + ' ／ 想法：' + n.text : n.text)
        );
      })
      .join('\n');
    var prompt =
      '你在为一位读者整理读书笔记。下面是《' +
      book.title +
      '》' +
      (book.author ? '（' + book.author + '）' : '') +
      '的 ' +
      notes.length +
      ' 条划线与想法。\n请输出：\n1. 三句话以内的核心观点；\n2. 三到五个主题，每个主题一行，并附一句原文佐证；\n3. 一句可以带走的话。\n不要编造原文里没有的内容。\n\n笔记：\n' +
      corpus;
    return AI.chat([{ role: 'user', content: prompt }], opts).then(function (text) {
      S.patchBook(book.id, { ai: { text: text, at: Date.now(), model: AI.cfg().model || '' } });
      S.changed('ai');
      return text;
    });
  };

  AI.polish = function (text) {
    return AI.chat([
      {
        role: 'user',
        content:
          '请在不改变原意的前提下，把下面这段读书笔记润色得更通顺凝练。只输出润色后的正文，不要解释：\n\n' + text
      }
    ]);
  };

  AI.explain = function (note) {
    var body = note.quote ? note.quote + '\n\n我的想法：' + note.text : note.text;
    return AI.chat([
      {
        role: 'user',
        content:
          '请用三四句话解读下面这段读书笔记：它想说什么、可以怎样理解、有什么值得留意的张力。直接给解读，不要客套：\n\n' +
          body
      }
    ]);
  };

  /* ------------------------------------------------------------------ 热更新 */

  var Up = (RM.updater = {});

  var CACHE_NAME = 'readmate-app';
  var META_CACHE = 'readmate-meta';

  /* 公开仓库默认热更新源（零鉴权、零硬编码 Token；用户自定义 update.url 始终优先） */
  Up.DEFAULT_URL = 'https://cdn.jsdelivr.net/gh/TuesCool/ReadMate@main/app';
  Up.FALLBACK_URLS = [
    Up.DEFAULT_URL,
    'https://raw.githubusercontent.com/TuesCool/ReadMate/main/app'
  ];

  Up.utf8Bytes = function (text) {
    return new TextEncoder().encode(String(text == null ? '' : text));
  };

  Up.utf8ByteLength = function (text) {
    return Up.utf8Bytes(text).length;
  };

  Up.cfg = function () {
    return S.state.settings.update || {};
  };

  Up.customUrl = function () {
    return String(Up.cfg().url || '').trim();
  };

  Up.normalizeBase = function (url) {
    var s = String(url || '').trim();
    return s ? s.replace(/\/+$/, '') + '/' : '';
  };

  Up.baseUrl = function () {
    var custom = Up.customUrl();
    return Up.normalizeBase(custom || Up.DEFAULT_URL);
  };

  Up.candidateBases = function () {
    var custom = Up.customUrl();
    if (custom) return [Up.normalizeBase(custom)];
    return Up.FALLBACK_URLS.map(Up.normalizeBase);
  };

  Up.manifestUrl = function (baseOverride) {
    var base = baseOverride !== undefined ? Up.normalizeBase(baseOverride) : Up.baseUrl();
    return base + 'updates/manifest.json';
  };

  Up.canCache = function () {
    return typeof caches !== 'undefined' && !!window.crypto && !!window.crypto.subtle;
  };

  Up.check = function () {
    var bases = Up.candidateBases();
    var lastErr = null;

    function tryBase(idx) {
      if (idx >= bases.length) {
        return Promise.reject(lastErr || new Error('检查更新失败'));
      }
      var base = bases[idx];
      var url = new URL(Up.manifestUrl(base) + '?t=' + Date.now(), location.href).href;
      return Net.json(url, { method: 'GET' }).then(
        function (manifest) {
          if (!manifest || !manifest.version || !Array.isArray(manifest.files)) {
            throw new Error('更新清单格式不正确');
          }
          var cfg = Up.cfg();
          cfg.lastCheck = Date.now();
          var has = U.semverCompare(manifest.version, RM.VERSION) > 0;
          return { manifest: manifest, hasUpdate: has, current: RM.VERSION, url: url, baseUrl: base };
        },
        function (err) {
          lastErr = err;
          return tryBase(idx + 1);
        }
      );
    }

    return tryBase(0);
  };

  function hex(buffer) {
    var bytes = new Uint8Array(buffer);
    var out = '';
    for (var i = 0; i < bytes.length; i++) out += ('0' + bytes[i].toString(16)).slice(-2);
    return out;
  }

  function mimeOf(path) {
    if (/\.html$/.test(path)) return 'text/html; charset=utf-8';
    if (/\.js$/.test(path)) return 'text/javascript; charset=utf-8';
    if (/\.css$/.test(path)) return 'text/css; charset=utf-8';
    if (/\.json$/.test(path)) return 'application/json; charset=utf-8';
    if (/\.svg$/.test(path)) return 'image/svg+xml';
    if (/\.webmanifest$/.test(path)) return 'application/manifest+json';
    return 'text/plain; charset=utf-8';
  }

  /* 下载清单里的全部文件，校验通过后整体写入缓存；任何一步失败都放弃本次更新 */
  Up.apply = function (manifest, onProgress, opts) {
    if (!Up.canCache()) return Promise.reject(new Error('当前环境不支持离线缓存，无法热更新'));
    opts = opts || {};
    var base = opts.baseUrl ? Up.normalizeBase(opts.baseUrl) : Up.baseUrl();
    var files = manifest.files;
    var done = 0;
    var fetched = [];

    function step(i) {
      if (i >= files.length) return Promise.resolve();
      var item = files[i];
      var url = new URL(base + item.path.replace(/^\/+/, '') + '?t=' + Date.now(), location.href).href;
      return Net.request(url, { method: 'GET' }).then(function (res) {
        if (!res.ok) throw new Error('下载 ' + item.path + ' 失败：' + res.status);
        var encoded = Up.utf8Bytes(res.text);
        if (typeof item.bytes === 'number' && encoded.length !== item.bytes) {
          throw new Error(item.path + ' 的大小与清单不一致');
        }
        return window.crypto.subtle.digest('SHA-256', encoded).then(function (buf) {
          var digest = hex(buf);
          if (item.sha256 && digest !== item.sha256) throw new Error(item.path + ' 校验未通过');
          fetched.push({ path: item.path, text: res.text });
        });
      }).then(function () {
        done++;
        if (onProgress) onProgress(done, files.length, item.path);
        return step(i + 1);
      });
    }

    return step(0)
      .then(function () {
        return caches.open(CACHE_NAME);
      })
      .then(function (cache) {
        var chain = Promise.resolve();
        fetched.forEach(function (f) {
          chain = chain.then(function () {
            var cleanPath = f.path.replace(/^\/+/, '');
            var href = new URL(cleanPath, location.href).href;
            var headers = { 'Content-Type': mimeOf(cleanPath) };
            var putMain = cache.put(href, new Response(f.text, { headers: headers }));
            if (cleanPath === 'index.html') {
              return putMain.then(function () {
                return cache.put(new URL('./', location.href).href, new Response(f.text, { headers: headers }));
              });
            }
            return putMain;
          });
        });
        return chain;
      })
      .then(function () {
        return caches.open(META_CACHE);
      })
      .then(function (meta) {
        return meta.put(
          new URL('__meta__', location.href).href,
          new Response(JSON.stringify({ hot: manifest.version, at: Date.now() }), {
            headers: { 'Content-Type': 'application/json' }
          })
        );
      })
      .then(function () {
        var cfg = Up.cfg();
        cfg.installed = manifest.version;
        S.changed('update');
        return { version: manifest.version, files: fetched.length };
      });
  };

  Up.cacheName = CACHE_NAME;
  Up.metaCache = META_CACHE;
})();
