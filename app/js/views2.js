/* ReadMate 视图（二）：统计、导出中心、设置、对话框内容 */
(function () {
  'use strict';

  var RM = window.RM;
  var U = RM.util;
  var S = RM.store;
  var E = RM.exporter;

  var V2 = (RM.v2 = {});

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

  function esc(v) {
    return U.esc(v == null ? '' : v);
  }

  /* ------------------------------------------------------------------ 表单片段 */

  function setField(label, path, value, o) {
    o = o || {};
    var id = 'f-' + String(path).replace(/[^\w]+/g, '-');
    var tag;
    if (o.type === 'textarea') {
      tag =
        '<textarea id="' +
        id +
        '" data-input="set" data-key="' +
        path +
        '" rows="' +
        (o.rows || 3) +
        '" placeholder="' +
        esc(o.placeholder) +
        '">' +
        esc(value) +
        '</textarea>';
    } else if (o.type === 'select') {
      tag = '<select id="' + id + '" data-change="set" data-key="' + path + '">';
      (o.options || []).forEach(function (opt) {
        tag +=
          '<option value="' +
          esc(opt.value) +
          '"' +
          (String(opt.value) === String(value) ? ' selected' : '') +
          '>' +
          esc(opt.label) +
          '</option>';
      });
      tag += '</select>';
    } else {
      tag =
        '<input id="' +
        id +
        '" type="' +
        (o.type || 'text') +
        '" data-input="set" data-key="' +
        path +
        '" value="' +
        esc(value) +
        '" placeholder="' +
        esc(o.placeholder) +
        '"' +
        (o.attrs || '') +
        '>';
    }
    return (
      '<div class="field"><label for="' +
      id +
      '">' +
      esc(label) +
      '</label>' +
      tag +
      (o.help ? '<span class="help">' + esc(o.help) + '</span>' : '') +
      '</div>'
    );
  }

  function switchRow(path, checked, title, desc) {
    return (
      '<label class="switch-row"><span class="od-cell od-fill"><span class="title">' +
      esc(title) +
      '</span>' +
      (desc ? '<span class="desc">' + esc(desc) + '</span>' : '') +
      '</span><input type="checkbox" data-change="set" data-key="' +
      path +
      '"' +
      (checked ? ' checked' : '') +
      '></label>'
    );
  }

  V2.setField = setField;
  V2.switchRow = switchRow;

  /* ------------------------------------------------------------------ 统计 */

  var STAT_LABEL = {
    readTime: '阅读时长（秒）',
    readDay: '阅读天数',
    readBook: '阅读本数',
    readNotes: '笔记数',
    noteCount: '笔记数',
    bookCount: '书籍数',
    totalReadTime: '累计阅读时长（秒）',
    dayCount: '阅读天数',
    weekCount: '阅读周数',
    monthCount: '阅读月数',
    longestRead: '最长连续阅读（天）'
  };

  function numericRows(obj) {
    if (!obj || typeof obj !== 'object') return [];
    return Object.keys(obj)
      .filter(function (k) {
        return typeof obj[k] === 'number' && isFinite(obj[k]) && !/id$|uid|time$|stamp/i.test(k);
      })
      .map(function (k) {
        return { key: k, label: STAT_LABEL[k] || k, value: obj[k] };
      });
  }

  function monthChart(months) {
    var n = months.length;
    var W = 640;
    var H = 180;
    var padL = 8;
    var padR = 8;
    var padT = 10;
    var padB = 26;
    var slot = (W - padL - padR) / Math.max(n, 1);
    var max = 1;
    months.forEach(function (m) {
      if (m.value > max) max = m.value;
    });
    var bars = '';
    months.forEach(function (m, i) {
      var bh = Math.round((H - padT - padB) * (m.value / max));
      var x = padL + i * slot + slot * 0.18;
      var bw = slot * 0.64;
      bars +=
        '<rect class="bar" x="' +
        x.toFixed(1) +
        '" y="' +
        (H - padB - bh) +
        '" width="' +
        bw.toFixed(1) +
        '" height="' +
        bh +
        '" rx="3"><title>' +
        esc(m.label + '：' + m.value + ' 条') +
        '</title></rect>';
      if (n <= 6 || i % 2 === 0) {
        bars +=
          '<text class="lbl" x="' +
          (x + bw / 2).toFixed(1) +
          '" y="' +
          (H - 8) +
          '" text-anchor="middle">' +
          esc(m.label) +
          '</text>';
      }
    });
    return (
      '<svg class="chart" viewBox="0 0 ' +
      W +
      ' ' +
      H +
      '" role="img" aria-label="每月笔记数量">' +
      '<line class="axis" x1="' +
      padL +
      '" y1="' +
      (H - padB) +
      '" x2="' +
      (W - padR) +
      '" y2="' +
      (H - padB) +
      '"/>' +
      bars +
      '</svg>'
    );
  }

  function bars(items) {
    var max = 1;
    items.forEach(function (it) {
      if (it.value > max) max = it.value;
    });
    var out = '<div class="bars">';
    items.forEach(function (it) {
      out +=
        '<div class="item"><div class="head"><span class="od-truncate">' +
        esc(it.label) +
        '</span><span class="od-nowrap">' +
        it.value +
        '</span></div><div class="track"><div class="fill" style="width:' +
        Math.round((it.value / max) * 100) +
        '%"></div></div></div>';
    });
    return out + '</div>';
  }

  V2.stats = function () {
    var counts = S.counts();
    var out = '<div class="stats">';
    out += '<div class="stat"><div class="n">' + counts.books + '</div><div class="c">本书</div></div>';
    out += '<div class="stat"><div class="n">' + counts.highlights + '</div><div class="c">条划线</div></div>';
    out += '<div class="stat"><div class="n">' + counts.thoughts + '</div><div class="c">条想法</div></div>';
    out += '<div class="stat"><div class="n">' + counts.starred + '</div><div class="c">条星标</div></div>';
    out += '<div class="stat"><div class="n">' + counts.collections + '</div><div class="c">个合集</div></div>';
    out += '</div>';

    var byMonth = {};
    S.state.notes.forEach(function (n) {
      if (!n.createdAt) return;
      var d = new Date(n.createdAt);
      var key = d.getFullYear() + '-' + U.pad(d.getMonth() + 1);
      byMonth[key] = (byMonth[key] || 0) + 1;
    });
    var months = Object.keys(byMonth)
      .sort()
      .slice(-12)
      .map(function (k) {
        return { label: k.slice(2), value: byMonth[k] };
      });
    out += '<h2 class="section-title">每月新增笔记</h2>';
    out += months.length ? '<section class="card">' + monthChart(months) + '</section>' : '<p class="hint">还没有带时间的笔记。</p>';

    var topBooks = S.state.books
      .map(function (b) {
        return { label: b.title, value: S.noteCount(b.id), id: b.id };
      })
      .filter(function (x) {
        return x.value > 0;
      })
      .sort(function (a, b) {
        return b.value - a.value;
      })
      .slice(0, 8);
    out += '<h2 class="section-title">笔记最多的书</h2>';
    out += topBooks.length
      ? '<section class="card">' + bars(topBooks) + '</section>'
      : '<p class="hint">还没有笔记。</p>';

    var bySource = {};
    S.state.books.forEach(function (b) {
      var k = E.sourceLabel(b.source);
      bySource[k] = (bySource[k] || 0) + 1;
    });
    var sources = Object.keys(bySource).map(function (k) {
      return { label: k, value: bySource[k] };
    });
    if (sources.length) {
      out += '<h2 class="section-title">来源分布</h2><section class="card">' + bars(sources) + '</section>';
    }

    var stats = S.state.stats;
    out += '<h2 class="section-title">微信读书阅读数据</h2>';
    if (stats && stats.overall) {
      var rows = numericRows(stats.overall).slice(0, 8);
      out += '<section class="card">';
      if (rows.length) {
        out += '<div class="kvs">';
        rows.forEach(function (r) {
          out += '<div class="kv"><span class="k">' + esc(r.label) + '</span><span class="v">' + r.value + '</span></div>';
        });
        out += '</div>';
      } else {
        out += '<p class="hint">已获取阅读数据，但没有可展示的数值字段。</p>';
      }
      out +=
        '<p class="hint">获取时间：' +
        esc(U.fmtDateTime(stats.fetchedAt)) +
        '。字段名来自微信读书接口，未做改写。</p></section>';
    } else {
      out += '<p class="hint">导入微信读书笔记时会顺带拉取阅读数据。</p>';
    }

    out += '<div class="toolbar" style="margin-top:16px"><button type="button" class="btn" data-act="stats-refresh">' +
      I('refresh') +
      '重新拉取阅读数据</button></div>';
    return out;
  };

  /* ------------------------------------------------------------------ 导出中心 */

  var FORMATS = [
    { id: 'md', name: 'Markdown', hint: '适合 Obsidian、Notion、Typora' },
    { id: 'html', name: 'HTML', hint: '自动排版，可直接发给别人' },
    { id: 'txt', name: '纯文本', hint: '与微信读书导出格式一致' },
    { id: 'json', name: 'JSON', hint: 'ReadMate 备份格式，可再导入' }
  ];

  V2.formats = FORMATS;

  V2.exportCenter = function (app) {
    var exp = app.ui.exp;
    var books = RM.v.sortedBooks('recent');
    var out = '<section class="card"><h3 class="section-title">格式</h3><div class="od-cluster" style="--od-gap:8px">';
    FORMATS.forEach(function (f) {
      out += chip('exp-format', f.id, f.name, exp.format === f.id);
    });
    out += '</div><p class="hint">';
    FORMATS.forEach(function (f) {
      if (f.id === exp.format) out += esc(f.hint);
    });
    out += '</p>';
    out +=
      '<label class="switch-row"><span class="od-cell od-fill"><span class="title">包含想法</span>' +
      '<span class="desc">关掉后只导出划线原文</span></span>' +
      '<input type="checkbox" data-change="exp-thoughts"' +
      (exp.thoughts ? ' checked' : '') +
      '></label>';
    out += '</section>';

    out += '<h2 class="section-title">范围</h2>';
    out += '<div class="toolbar">';
    out += chip('exp-scope', 'all', '全部书（' + books.length + '）', exp.scope === 'all');
    out += chip('exp-scope', 'pick', '手动选择', exp.scope === 'pick');
    out += '<span class="od-fill"></span>';
    out += '<button type="button" class="btn btn-primary" data-act="exp-run">' + I('download') + '开始导出</button>';
    out += '</div>';

    if (exp.scope === 'pick') {
      out += '<div class="pick-list">';
      books.forEach(function (b) {
        var on = !!exp.picks[b.id];
        out +=
          '<label class="pick-item"><input type="checkbox" data-change="exp-pick" data-id="' +
          esc(b.id) +
          '"' +
          (on ? ' checked' : '') +
          '><span class="od-cell od-fill"><span class="n od-truncate">' +
          esc(b.title) +
          '</span><span class="m od-truncate">' +
          esc(b.author || '佚名') +
          ' · ' +
          S.noteCount(b.id) +
          ' 条</span></span></label>';
      });
      out += '</div>';
    }

    out += '<h2 class="section-title">单本书的其他格式</h2>';
    out += '<p class="hint">EPUB 与打印成 PDF 需要先选定一本书，在书库打开那本书后点「导出」。</p>';
    return out;
  };

  /* ------------------------------------------------------------------ 设置 */

  function foldBox(key, title, desc, badgeText, badgeAccent, body, open) {
    return (
      '<details class="fold" data-fold="' +
      esc(key) +
      '"' +
      (open ? ' open' : '') +
      '><summary class="fold-head">' +
      '<span class="od-cell od-fill"><span class="fold-title">' +
      esc(title) +
      '</span>' +
      (desc ? '<span class="fold-desc">' + esc(desc) + '</span>' : '') +
      '</span>' +
      (badgeText
        ? '<span class="badge' + (badgeAccent ? ' badge-accent' : '') + '">' + esc(badgeText) + '</span>'
        : '') +
      I('chevron', 'fold-arrow') +
      '</summary><div class="fold-body">' +
      body +
      '</div></details>'
    );
  }

  V2.settings = function (app) {
    var st = S.state.settings;
    var acc = RM.account.current();
    var folds = (app && app.ui && app.ui.folds) || {};
    var sync = st.sync || {};
    var push = st.push || {};
    var kind = RM.push.kindInfo(push.kind);
    var ai = st.ai || {};
    var up = st.update || {};
    var out = '';

    /* ==================== 常用设置 ==================== */

    /* 微信读书 */
    out += '<h2 class="section-title">常用设置</h2>';
    out += '<section class="card settings-card">';
    out += '<div class="card-head"><h3>微信读书导入</h3>' +
      (st.wereadKey ? '<span class="badge badge-accent">已填 Key</span>' : '<span class="badge">未连接</span>') +
      '</div>';
    out += setField('API Key', 'wereadKey', st.wereadKey, {
      type: 'password',
      placeholder: 'wrk-...',
      help: '在 weread.qq.com/r/weread-skills 获取，只保存在这台设备上。'
    });
    out += '<div class="od-cluster" style="--od-gap:8px">';
    out += '<button type="button" class="btn btn-primary" data-act="import-weread-open">' + I('cloud') + '一键导入</button>';
    out += '<button type="button" class="btn" data-act="weread-test">' + I('check') + '测试连接</button>';
    out += '</div>';
    if (RM.weread.upgradeInfo) {
      out += '<p class="hint">接口提示：' + esc(typeof RM.weread.upgradeInfo === 'string' ? RM.weread.upgradeInfo : JSON.stringify(RM.weread.upgradeInfo)) + '</p>';
    }
    out += '</section>';

    /* 导入与导出 */
    out += '<section class="card settings-card">';
    out += '<div class="card-head"><h3>导入与导出</h3></div>';
    out += '<div class="od-cluster" style="--od-gap:8px">';
    out += '<button type="button" class="btn" data-act="open-paste">' + I('doc') + '粘贴文本</button>';
    out += '<button type="button" class="btn" data-act="open-file">' + I('upload') + '从文件导入</button>';
    out += '<button type="button" class="btn" data-act="open-backup">' + I('sync') + '恢复备份</button>';
    out += '</div>';
    out += '<div class="od-cluster" style="--od-gap:8px;margin-top:10px">';
    out += '<button type="button" class="btn" data-act="exp-open">' + I('download') + '导出中心</button>';
    out += '<button type="button" class="btn" data-act="backup-export">' + I('doc') + '导出备份</button>';
    out += '<button type="button" class="btn" data-act="stats-open">' + I('stats') + '阅读统计</button>';
    out += '</div>';
    out += '<p class="hint">支持微信读书剪贴板、Kindle My Clippings.txt 与通用引用文本。</p>';
    out += '</section>';

    /* 外观 */
    out += '<section class="card settings-card">';
    out += '<div class="card-head"><h3>外观与书架</h3></div>';
    out += '<div class="toolbar">';
    out += chip('theme', 'auto', '跟随系统', st.theme === 'auto');
    out += chip('theme', 'light', '浅色', st.theme === 'light');
    out += chip('theme', 'dark', '深色', st.theme === 'dark');
    out += '</div>';
    out += '<div class="toolbar" style="margin-bottom:0">';
    out += chip('lib-view', 'grid', '封面墙', (st.libraryView || 'grid') === 'grid');
    out += chip('lib-view', 'list', '列表', st.libraryView === 'list');
    out += '</div></section>';

    /* 更新与版本 */
    out += '<section class="card settings-card">';
    out += '<div class="card-head"><h3>版本与更新</h3><span class="badge">v' + esc(RM.VERSION) + '</span></div>';
    out += '<div class="kvs" style="margin-bottom:12px">';
    out += '<div class="kv"><span class="k">当前版本</span><span class="v">v' + esc(RM.VERSION) + (up.installed ? '（热更新 ' + esc(up.installed) + '）' : '') + '</span></div>';
    out += '<div class="kv"><span class="k">更新源</span><span class="v">' + esc(RM.updater.customUrl() ? '自定义地址' : '公开默认源') + '</span></div>';
    out += '<div class="kv"><span class="k">本地存储</span><span class="v">' + esc(app && app.storageLabel ? app.storageLabel() : S.persistKind) + ' · v' + RM.SCHEMA + '</span></div>';
    out += '</div>';
    out += '<div class="od-cluster" style="--od-gap:8px">';
    out += '<button type="button" class="btn btn-primary" data-act="update-check">' + I('refresh') + '检查更新</button>';
    out += '</div>';
    out += '<p class="hint">' +
      (up.lastCheck ? '上次检查：' + esc(U.fmtDateTime(up.lastCheck)) + '。' : '') +
      '每次热更新都会校验文件 UTF-8 字节数与 SHA-256，全部通过才替换。</p>';
    out += '</section>';

    /* ==================== 高级配置（按需展开） ==================== */

    out += '<h2 class="section-title">高级配置（按需展开）</h2>';
    out += '<div class="fold-group">';

    /* 1. 账号与云同步 */
    var syncBody = '';
    if (acc) {
      var providerName = acc.provider;
      RM.account.providers.forEach(function (p) {
        if (p.id === acc.provider) providerName = p.name;
      });
      syncBody += '<div class="od-row" style="margin-bottom:12px"><span class="od-cell od-fill"><span class="title">' + esc(acc.name) + '</span>' +
        '<span class="desc">' + esc(providerName) +
        (acc.books != null ? ' · ' + acc.books + ' 本书' : '') +
        (acc.notes != null ? ' · ' + acc.notes + ' 条笔记' : '') +
        (acc.at ? ' · 登录于 ' + esc(U.fmtDateTime(acc.at)) : '') +
        '</span></span><button type="button" class="btn" data-act="logout">退出</button></div>';
      syncBody += '<p class="hint" style="margin-bottom:12px">登录状态只保存在本机，导出备份时不会带上任何凭据。</p>';
    } else {
      syncBody += '<p class="hint" style="margin-bottom:12px">可按需登录微信读书、自建服务或 WebDAV 跨设备同步。</p>';
      syncBody += '<form data-form="account-weread"><div class="field"><label>微信读书 API Key</label>' +
        '<input type="password" name="key" placeholder="wrk-..." autocomplete="off"></div>' +
        '<button type="submit" class="btn">登录微信读书</button></form>';
      syncBody += '<hr class="sep">';
      syncBody += '<form data-form="account-api"><div class="field"><label>自建账号服务地址</label>' +
        '<input type="url" name="base" placeholder="https://your-server.example.com"></div>' +
        '<div class="field-row"><div class="field"><label>邮箱</label><input type="email" name="email" autocomplete="username"></div>' +
        '<div class="field"><label>密码</label><input type="password" name="password" autocomplete="current-password"></div></div>' +
        '<button type="submit" class="btn">登录账号服务</button></form>';
      syncBody += '<hr class="sep">';
      syncBody += '<form data-form="account-webdav"><div class="field"><label>WebDAV 文件地址</label>' +
        '<input type="url" name="url" placeholder="https://dav.example.com/readmate-sync.json"></div>' +
        '<div class="field-row"><div class="field"><label>用户名</label><input type="text" name="user" autocomplete="username"></div>' +
        '<div class="field"><label>密码</label><input type="password" name="pass" autocomplete="current-password"></div></div>' +
        '<button type="submit" class="btn">连接 WebDAV</button></form>';
    }
    syncBody += '<hr class="sep">';
    syncBody += setField('同步方式', 'sync.kind', sync.kind, {
      type: 'select',
      options: [
        { value: 'none', label: '不同步' },
        { value: 'webdav', label: 'WebDAV（Basic 认证）' },
        { value: 'api', label: '自建账号服务（Bearer）' }
      ]
    });
    syncBody += setField('同步文件地址', 'sync.url', sync.url, {
      type: 'url',
      placeholder: 'https://dav.example.com/readmate-sync.json',
      help: '整个书库会作为一个 JSON 文件上传到这个地址。'
    });
    if (sync.kind === 'webdav') {
      syncBody += '<div class="field-row">';
      syncBody += setField('用户名', 'sync.user', sync.user, { attrs: ' autocomplete="username"' });
      syncBody += setField('密码', 'sync.pass', sync.pass, { type: 'password', attrs: ' autocomplete="current-password"' });
      syncBody += '</div>';
    } else if (sync.kind === 'api') {
      syncBody += setField('访问令牌', 'sync.token', sync.token, { type: 'password' });
    }
    syncBody += switchRow('sync.auto', !!sync.auto, '打开应用时自动同步', '只在应用启动和回到前台时触发');
    syncBody += '<div class="od-cluster" style="--od-gap:8px;margin-top:12px">';
    syncBody += '<button type="button" class="btn btn-primary" data-act="sync-now">' + I('sync') + '立即同步</button>';
    syncBody += '<button type="button" class="btn" data-act="sync-pull">' + I('download') + '只拉取</button>';
    syncBody += '</div>';
    syncBody += '<p class="hint">' +
      (sync.lastAt ? '上次同步：' + esc(U.fmtDateTime(sync.lastAt)) + '（第 ' + (sync.rev || 1) + ' 版）' : '还没有同步过。') +
      (sync.lastError ? ' 最近一次失败：' + esc(sync.lastError) : '') +
      '</p>';

    var syncBadge = acc || RM.sync.configured() ? '已配置' : '未配置';
    out += foldBox(
      'sync',
      '账号与云同步',
      'WebDAV 或自建账号服务跨设备合并',
      syncBadge,
      !!(acc || RM.sync.configured()),
      syncBody,
      !!folds.sync
    );

    /* 2. 每日回顾推送 */
    var pushBody = '';
    pushBody += switchRow('push.enabled', !!push.enabled, '开启每日回顾', '到点后随机抽一条笔记发到你配置的渠道');
    pushBody += setField('渠道', 'push.kind', push.kind, {
      type: 'select',
      options: RM.push.kinds.map(function (k) {
        return { value: k.id, label: k.name };
      })
    });
    pushBody += setField(kind.url, 'push.url', push.url, { type: 'url', placeholder: 'https://' });
    pushBody += setField(kind.key, 'push.key', push.key, { type: kind.needKey ? 'text' : 'password' });
    pushBody += setField('发送时间', 'push.time', push.time, { type: 'time' });
    pushBody += '<div class="od-cluster" style="--od-gap:8px">';
    pushBody += '<button type="button" class="btn" data-act="push-test">' + I('bell') + '发送测试</button>';
    pushBody += '<button type="button" class="btn" data-act="push-local">' + I('clock') + '设置本地通知</button>';
    pushBody += '</div>';
    pushBody += '<p class="hint">推送在应用打开或回到前台时触发；后台定时提醒请在 APK 里点「设置本地通知」。' +
      (push.lastSent ? ' 上次发送：' + esc(push.lastSent) : '') +
      '</p>';

    out += foldBox(
      'push',
      '每日回顾推送',
      '企业微信、飞书、钉钉、Bark、Server酱与本地通知',
      push.enabled ? '已开启' : '未开启',
      !!push.enabled,
      pushBody,
      !!folds.push
    );

    /* 3. 大模型 */
    var aiBody = '';
    aiBody += setField('接口地址', 'ai.base', ai.base, {
      type: 'url',
      placeholder: 'https://api.openai.com/v1',
      help: 'OpenAI 兼容接口，填到 /v1 即可。'
    });
    aiBody += setField('API Key', 'ai.key', ai.key, { type: 'password' });
    aiBody += '<div class="field-row">';
    aiBody += setField('模型', 'ai.model', ai.model, { placeholder: 'gpt-4o-mini' });
    aiBody += setField('温度', 'ai.temperature', ai.temperature, { type: 'number', attrs: ' min="0" max="2" step="0.1"' });
    aiBody += '</div>';
    aiBody += '<button type="button" class="btn" data-act="ai-test">' + I('spark') + '测试模型</button>';
    aiBody += '<p class="hint">配置后，书籍详情出现「AI 提炼」，单条笔记支持「解读」。</p>';

    out += foldBox(
      'ai',
      '大模型（AI 提炼与解读）',
      '连接自定义 OpenAI 兼容接口',
      RM.ai.ready() ? '已配置' : '未配置',
      RM.ai.ready(),
      aiBody,
      !!folds.ai
    );

    /* 4. 代理与自定义更新源 */
    var netBody = '';
    netBody += setField('微信读书代理地址（可选）', 'proxyUrl', st.proxyUrl, {
      type: 'url',
      placeholder: 'https://your-proxy.example.com/weread',
      help: '浏览器直连会被跨域拦截时使用；APK 内无需配置代理。'
    });
    netBody += setField('自定义热更新源（可选）', 'update.url', up.url, {
      type: 'url',
      placeholder: RM.updater.DEFAULT_URL,
      help: '留空自动使用公开默认更新源（TuesCool/ReadMate），填写后会优先使用你的自定义地址。'
    });

    var hasCustomNet = !!(String(st.proxyUrl || '').trim() || RM.updater.customUrl());
    out += foldBox(
      'network',
      '网络代理与自定义更新源',
      'CORS 代理与自定义静态更新清单地址',
      hasCustomNet ? '自定义' : '默认公开源',
      hasCustomNet,
      netBody,
      !!folds.network
    );

    /* 5. 数据与示例管理 */
    var dataBody = '';
    dataBody += '<div class="od-cluster" style="--od-gap:8px">';
    dataBody += '<button type="button" class="btn" data-act="load-sample">载入示例数据</button>';
    dataBody += '<button type="button" class="btn" data-act="clear-sample">清除示例数据</button>';
    dataBody += '<button type="button" class="btn btn-danger" data-act="reset-all">' + I('trash') + '清空全部数据</button>';
    dataBody += '</div>';
    dataBody += '<p class="hint">运行环境：' + esc(U.isNative() ? '原生应用' : '浏览器') + '。数据仅保存在本机，ReadMate 与微信读书官方无关联。</p>';

    out += foldBox(
      'data',
      '示例与数据管理',
      '示例书库切换、本地数据重置与关于说明',
      '',
      false,
      dataBody,
      !!folds.data
    );

    out += '</div>';

    return out;
  };

  /* ------------------------------------------------------------------ 对话框 */

  var D = (RM.dlg = {});

  D.confirm = function (o) {
    return {
      title: o.title || '确认',
      body: '<p class="dlg-text">' + esc(o.message || '') + '</p>',
      foot:
        '<button type="button" class="btn" data-act="dlg-close">取消</button>' +
        '<button type="button" class="btn ' +
        (o.danger ? 'btn-danger' : 'btn-primary') +
        '" data-act="dlg-confirm">' +
        esc(o.ok || '确定') +
        '</button>'
    };
  };

  D.paste = function () {
    return {
      title: '粘贴导入',
      body:
        '<form data-form="paste-import" id="paste-form">' +
        '<div class="field"><label for="paste-text">笔记文本</label>' +
        '<textarea id="paste-text" name="text" rows="10" placeholder="把微信读书导出的笔记整段粘贴到这里"></textarea>' +
        '<span class="help">第一行是书名，随后是作者；带 ◆ 的是章节，带 >> 的是划线。</span></div>' +
        '<div class="field"><label for="paste-kind">格式</label><select id="paste-kind" name="kind">' +
        '<option value="auto">自动识别</option><option value="weread">微信读书</option>' +
        '<option value="kindle">Kindle</option><option value="generic">通用文本</option></select></div>' +
        '</form>',
      foot:
        '<button type="button" class="btn" data-act="dlg-close">取消</button>' +
        '<button type="submit" form="paste-form" class="btn btn-primary">导入</button>'
    };
  };

  D.file = function () {
    return {
      title: '从文件导入',
      body:
        '<form data-form="file-import" id="file-form">' +
        '<div class="field"><label for="file-input">选择文本文件</label>' +
        '<input id="file-input" type="file" name="file" accept=".txt,.md,.text,text/plain">' +
        '<span class="help">Kindle 的 My Clippings.txt 可以直接选。</span></div>' +
        '</form>',
      foot:
        '<button type="button" class="btn" data-act="dlg-close">取消</button>' +
        '<button type="submit" form="file-form" class="btn btn-primary">导入</button>'
    };
  };

  D.backup = function () {
    return {
      title: '恢复备份',
      body:
        '<form data-form="backup-restore" id="backup-form">' +
        '<div class="field"><label for="backup-input">备份文件</label>' +
        '<input id="backup-input" type="file" name="file" accept=".json,application/json">' +
        '<span class="help">ReadMate 导出的 JSON 备份。</span></div>' +
        '<label class="switch-row"><span class="od-cell od-fill"><span class="title">替换现有数据</span>' +
        '<span class="desc">关掉时会与现有数据合并</span></span>' +
        '<input type="checkbox" name="replace"></label>' +
        '</form>',
      foot:
        '<button type="button" class="btn" data-act="dlg-close">取消</button>' +
        '<button type="submit" form="backup-form" class="btn btn-primary">恢复</button>'
    };
  };

  D.note = function (note, bookId) {
    var books = S.state.books;
    var cur = note ? note.bookId || '' : bookId || '';
    var opts = '<option value="">（不归到任何书，放进收集箱）</option>';
    books.forEach(function (b) {
      opts += '<option value="' + esc(b.id) + '"' + (b.id === cur ? ' selected' : '') + '>' + esc(b.title) + '</option>';
    });
    return {
      title: note ? '编辑笔记' : '记一条',
      body:
        '<form data-form="note-save" id="note-form">' +
        '<input type="hidden" name="id" value="' + esc(note ? note.id : '') + '">' +
        '<div class="field-row">' +
        '<div class="field"><label for="note-kind">类型</label><select id="note-kind" name="kind">' +
        '<option value="highlight"' + (note && note.kind === 'highlight' ? ' selected' : '') + '>划线</option>' +
        '<option value="thought"' + (note && note.kind === 'thought' ? ' selected' : '') + '>想法</option>' +
        '<option value="review"' + (note && note.kind === 'review' ? ' selected' : '') + '>书评</option>' +
        '</select></div>' +
        '<div class="field"><label for="note-book">所属书</label><select id="note-book" name="bookId">' + opts + '</select></div>' +
        '</div>' +
        '<div class="field"><label for="note-chapter">章节</label>' +
        '<input id="note-chapter" type="text" name="chapterTitle" value="' + esc(note ? note.chapterTitle : '') + '" placeholder="例如：学而篇第一"></div>' +
        '<div class="field"><label for="note-quote">原文（想法的引用，可留空）</label>' +
        '<textarea id="note-quote" name="quote" rows="3" placeholder="想法对应的划线原文">' + esc(note ? note.quote : '') + '</textarea></div>' +
        '<div class="field"><label for="note-text">内容</label>' +
        '<textarea id="note-text" name="text" rows="5" required>' + esc(note ? note.text : '') + '</textarea></div>' +
        '<label class="switch-row"><span class="od-cell od-fill"><span class="title">星标</span></span>' +
        '<input type="checkbox" name="starred"' + (note && note.starred ? ' checked' : '') + '></label>' +
        '</form>',
      foot:
        (note
          ? '<button type="button" class="btn btn-danger" data-act="note-del" data-id="' + esc(note.id) + '">删除</button>'
          : '') +
        '<button type="button" class="btn" data-act="dlg-close">取消</button>' +
        '<button type="submit" form="note-form" class="btn btn-primary">保存</button>'
    };
  };

  D.book = function (book) {
    return {
      title: book ? '编辑书籍' : '新增书籍',
      body:
        '<form data-form="book-save" id="book-form">' +
        '<input type="hidden" name="id" value="' + esc(book ? book.id : '') + '">' +
        '<div class="field"><label for="book-title">书名</label>' +
        '<input id="book-title" type="text" name="title" required value="' + esc(book ? book.title : '') + '"></div>' +
        '<div class="field-row">' +
        '<div class="field"><label for="book-author">作者</label>' +
        '<input id="book-author" type="text" name="author" value="' + esc(book ? book.author : '') + '"></div>' +
        '<div class="field"><label for="book-category">分类</label>' +
        '<input id="book-category" type="text" name="category" value="' + esc(book ? book.category : '') + '"></div>' +
        '</div>' +
        '<div class="field"><label for="book-cover">封面地址</label>' +
        '<input id="book-cover" type="url" name="cover" value="' + esc(book && /^https?:/.test(book.cover || '') ? book.cover : '') + '" placeholder="https://...">' +
        '<span class="help">留空时使用自动生成的封面。</span></div>' +
        '<div class="field"><label for="book-intro">简介</label>' +
        '<textarea id="book-intro" name="intro" rows="4">' + esc(book ? book.intro : '') + '</textarea></div>' +
        '</form>',
      foot:
        '<button type="button" class="btn" data-act="dlg-close">取消</button>' +
        '<button type="submit" form="book-form" class="btn btn-primary">保存</button>'
    };
  };

  D.collections = function (noteIds) {
    var body =
      '<div class="pick-list">';
    S.state.collections.forEach(function (c) {
      var on = false;
      (noteIds || []).forEach(function (id) {
        if ((c.noteIds || []).indexOf(id) !== -1) on = true;
      });
      body +=
        '<label class="pick-item"><input type="checkbox" data-change="col-toggle" data-id="' +
        esc(c.id) +
        '"' +
        (on ? ' checked' : '') +
        '><span class="od-cell od-fill"><span class="n">' +
        esc(c.name) +
        '</span><span class="m">' +
        (c.noteIds || []).length +
        ' 条</span></span></label>';
    });
    if (!S.state.collections.length) body += '<p class="hint">还没有合集，先在下面新建一个。</p>';
    body += '</div>';
    body +=
      '<form data-form="col-create" id="col-form" style="margin-top:16px">' +
      '<div class="field"><label for="col-name">新建合集</label>' +
      '<input id="col-name" type="text" name="name" placeholder="例如：关于时间"></div>' +
      '<button type="submit" class="btn">新建</button></form>';
    return {
      title: '加入合集',
      body: body,
      foot: '<button type="button" class="btn btn-primary" data-act="dlg-close">完成</button>'
    };
  };

  D.collectionName = function (col) {
    return {
      title: col ? '重命名合集' : '新建合集',
      body:
        '<form data-form="col-rename" id="colname-form">' +
        '<input type="hidden" name="id" value="' + esc(col ? col.id : '') + '">' +
        '<div class="field"><label for="colname">名称</label>' +
        '<input id="colname" type="text" name="name" required value="' + esc(col ? col.name : '') + '"></div>' +
        '</form>',
      foot:
        '<button type="button" class="btn" data-act="dlg-close">取消</button>' +
        '<button type="submit" form="colname-form" class="btn btn-primary">保存</button>'
    };
  };

  D.assign = function (noteId) {
    var body = '<div class="pick-list">';
    S.state.books.forEach(function (b) {
      body +=
        '<button type="button" class="pick-item" data-act="assign-pick" data-id="' +
        esc(noteId) +
        '" data-value="' +
        esc(b.id) +
        '"><span class="od-cell od-fill"><span class="n od-truncate">' +
        esc(b.title) +
        '</span><span class="m od-truncate">' +
        esc(b.author || '佚名') +
        '</span></span>' +
        I('chevron') +
        '</button>';
    });
    body += '</div>';
    if (!S.state.books.length) body = '<p class="hint">书库里还没有书，先导入或者新增一本。</p>';
    return {
      title: '归到哪本书',
      body: body,
      foot: '<button type="button" class="btn" data-act="dlg-close">取消</button>'
    };
  };

  D.exportBook = function (book) {
    return {
      title: '导出《' + book.title + '》',
      body:
        '<div class="od-cluster" style="--od-gap:8px">' +
        chip('exp-book-format', 'md', 'Markdown', true) +
        chip('exp-book-format', 'html', 'HTML', false) +
        chip('exp-book-format', 'txt', '纯文本', false) +
        chip('exp-book-format', 'epub', 'EPUB', false) +
        chip('exp-book-format', 'print', '打印 / PDF', false) +
        '</div>' +
        '<label class="switch-row"><span class="od-cell od-fill"><span class="title">包含想法</span></span>' +
        '<input type="checkbox" id="exp-thoughts" checked></label>' +
        '<p class="hint">EPUB 会带目录，可在任意阅读器里打开；打印需要系统打印服务。</p>',
      foot:
        '<button type="button" class="btn" data-act="dlg-close">取消</button>' +
        '<button type="button" class="btn btn-primary" data-act="exp-book-run" data-id="' + esc(book.id) + '">导出</button>'
    };
  };

  D.card = function (note) {
    var r = S.state.settings.review;
    return {
      title: '卡片图',
      body:
        '<div class="card-preview"><canvas id="card-canvas" width="540" height="675"></canvas></div>' +
        '<div class="swatches" style="margin-top:12px">' +
        Object.keys(E.cardPresets)
          .map(function (k) {
            return (
              '<button type="button" class="swatch" data-act="card-bg" data-value="' +
              k +
              '" aria-pressed="' +
              (r.bg === k ? 'true' : 'false') +
              '" aria-label="' +
              k +
              '" style="background:' +
              E.cardPresets[k].bg +
              ';border-color:' +
              (E.cardPresets[k].bg === '#ffffff' ? 'var(--line)' : E.cardPresets[k].bg) +
              '"></button>'
            );
          })
          .join('') +
        '</div>' +
        '<p class="hint">卡片按当前回顾样式生成，1080 × 1350，保存后可以直接分享。</p>',
      foot:
        '<button type="button" class="btn" data-act="dlg-close">关闭</button>' +
        '<button type="button" class="btn btn-primary" data-act="card-save" data-id="' + esc(note.id) + '">' +
        I('download') +
        '保存图片</button>'
    };
  };

  D.ai = function (title) {
    return {
      title: title || '大模型',
      body: '<div class="ai-text" id="ai-out">正在生成…</div>',
      foot:
        '<button type="button" class="btn" data-act="dlg-close">关闭</button>' +
        '<button type="button" class="btn btn-primary" data-act="ai-copy">复制</button>'
    };
  };

  D.wereadImport = function () {
    return {
      title: '从微信读书导入',
      body:
        '<div class="progress"><div class="fill" id="imp-fill" style="width:0%"></div></div>' +
        '<p class="hint" id="imp-status">准备中…</p>' +
        '<div class="log" id="imp-log"></div>' +
        '<label class="switch-row"><span class="od-cell od-fill"><span class="title">同时同步书架</span>' +
        '<span class="desc">把没有笔记的书也收进书库</span></span><input type="checkbox" id="imp-shelf"></label>',
      foot:
        '<button type="button" class="btn" data-act="imp-cancel">取消</button>' +
        '<button type="button" class="btn btn-primary" data-act="imp-start">开始导入</button>'
    };
  };

  D.update = function (info) {
    var m = info.manifest;
    return {
      title: info.hasUpdate ? '发现新版本 ' + m.version : '已是最新版本',
      body:
        '<p class="dlg-text">当前版本 ' + esc(info.current) + '，远端版本 ' + esc(m.version) + '。</p>' +
        (m.notes && m.notes.length
          ? '<ul class="notes-list">' + m.notes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul>'
          : '') +
        '<div class="progress" hidden><div class="fill" id="upd-fill" style="width:0%"></div></div>' +
        '<p class="hint" id="upd-status">共 ' + m.files.length + ' 个文件，更新前会逐个校验 SHA-256。</p>',
      foot:
        '<button type="button" class="btn" data-act="dlg-close">关闭</button>' +
        (info.hasUpdate ? '<button type="button" class="btn btn-primary" data-act="update-apply">立即更新</button>' : '')
    };
  };
})();
