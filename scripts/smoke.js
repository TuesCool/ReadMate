/* ReadMate 冒烟测试：用最小 DOM 桩加载 app/js 下的脚本，检查解析、导入、视图、导出与服务层。
   用法：node scripts/smoke.js
   不依赖任何第三方包，也不会访问网络。 */
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const root = path.resolve(__dirname, '..', 'app', 'js');
const files = ['core.js', 'data.js', 'export.js', 'services.js', 'views.js', 'views2.js', 'app.js'];

function makeEl() {
  return {
    innerHTML: '',
    textContent: '',
    scrollTop: 0,
    scrollHeight: 0,
    style: {},
    classList: { add() {}, remove() {} },
    setAttribute() {},
    getAttribute() { return null; },
    removeAttribute() {},
    appendChild() {},
    removeChild() {},
    querySelector() { return null; },
    querySelectorAll() { return []; },
    addEventListener() {},
    showModal() {},
    close() {},
    getContext() { return null; }
  };
}

const sandbox = {
  console,
  setTimeout,
  clearTimeout,
  Blob,
  TextEncoder,
  TextDecoder,
  URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} },
  FormData: class { forEach() {} },
  AbortController: class {
    constructor() { this.signal = { aborted: false }; }
    abort() { this.signal.aborted = true; }
  },
  navigator: { clipboard: null, serviceWorker: { register: () => Promise.resolve() } },
  location: { hash: '', protocol: 'http:', href: 'http://localhost/index.html', reload() {} },
  fetch: () => Promise.reject(new Error('no network in test')),
  crypto: { subtle: { digest: () => Promise.resolve(new ArrayBuffer(32)) }, randomUUID: () => 'uuid' },
  btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
  atob: (s) => Buffer.from(s, 'base64').toString('binary')
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
sandbox.document = {
  readyState: 'complete',
  documentElement: { setAttribute() {} },
  body: { appendChild() {}, removeChild() {} },
  createElement: () => makeEl(),
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener() {},
  hidden: false
};
sandbox.matchMedia = () => ({ matches: false, addEventListener() {} });
sandbox.addEventListener = () => {};

const ctx = vm.createContext(sandbox);
for (const f of files) {
  vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
}

const RM = sandbox.RM;
const S = RM.store;
const V = RM.v;
const V2 = RM.v2;
const D = RM.dlg;
const E = RM.exporter;

let pass = 0;
let fail = 0;
function check(name, fn) {
  try {
    const r = fn();
    if (r === false) throw new Error('returned false');
    pass++;
    console.log('  ok   ' + name);
    return r;
  } catch (e) {
    fail++;
    console.log('  FAIL ' + name + ' :: ' + (e && e.message));
    return null;
  }
}

(async function run() {
  await S.init();

  console.log('[解析器]');
  const clip = [
    '论语',
    '孔子及其弟子',
    '12个笔记',
    '◆ 学而篇第一',
    '>> 学而时习之，不亦说乎？',
    '想法>吾日三省吾身。',
    '★ 这是书评',
    '◆ 为政篇第二',
    '>> 温故而知新，',
    '可以为师矣。'
  ].join('\n');
  check('wereadText', () => RM.parsers.wereadText(clip).items.length === 4);
  check('detect weread', () => RM.parsers.detect(clip) === 'weread');
  check('generic', () => RM.parsers.generic('# 第一章\n> 引用一句\n想法：我的看法').items.length === 1);

  const kindle = [
    '论语 (孔子)',
    '- Your Highlight on Location 10-12 | Added on Monday, March 4, 2024',
    '学而时习之',
    '==========',
    '论语 (孔子)',
    '- Your Note on Location 11 | Added on Monday, March 4, 2024',
    '这是我的想法',
    '=========='
  ].join('\n');
  check('kindle', () => RM.parsers.kindle(kindle).length === 1);

  console.log('[导入]');
  check('importText weread', () => RM.importer.importText(clip, {}));
  check('importText kindle', () => RM.importer.importText(kindle, {}));
  check('sample', () => RM.sample.load());

  const app = { ui: RM.app.ui, route: RM.app.route };
  const firstBook = S.state.books[0];

  console.log('[视图]');
  check('library', () => V.library(app).length > 100);
  app.ui.selMode = 'books';
  check('library selecting', () => V.library(app));
  app.ui.selMode = null;
  check('book', () => V.book(app, firstBook.id));
  check('book missing', () => V.book(app, 'nope'));
  check('review', () => V.review(app));
  check('inbox', () => V.inbox(app));
  app.ui.q = '学而';
  check('search', () => V.search(app));
  const col = S.createCollection('测试合集');
  S.toggleCollection(S.state.notes[0].id, col.id);
  check('collection', () => V.collection(app, col.id));
  check('stats', () => V2.stats(app));
  check('exportCenter', () => V2.exportCenter(app));
  check('settings', () => V2.settings(app));
  check('shell', () => RM.app.shell().length > 500);

  console.log('[对话框]');
  check('confirm', () => D.confirm({ title: 't', message: 'm' }));
  check('paste', () => D.paste());
  check('file', () => D.file());
  check('backup', () => D.backup());
  check('note', () => D.note(S.state.notes[0], null));
  check('book', () => D.book(firstBook));
  check('collections', () => D.collections([S.state.notes[0].id]));
  check('assign', () => D.assign(S.state.notes[0].id));
  check('exportBook', () => D.exportBook(firstBook));
  check('card', () => D.card(S.state.notes[0]));
  check('wereadImport', () => D.wereadImport());
  check('update', () => D.update({ manifest: { version: '0.2.0', files: [], notes: [] }, hasUpdate: true, current: '0.1.0' }));

  console.log('[导出]');
  const ids = [firstBook.id];
  check('markdown', () => E.markdown(ids, {}).length > 50);
  check('txt', () => E.txt(ids, {}).length > 50);
  check('html', () => E.html(ids, {}).indexOf('<!doctype html>') === 0);
  check('json', () => JSON.parse(E.json(ids)).books.length === 1);
  const epub = await E.epub(firstBook.id);
  const zb = new Uint8Array(await epub.arrayBuffer());
  check('epub zip', () => zb[0] === 0x50 && zb[1] === 0x4b);
  check('epub mimetype first', () => Buffer.from(zb.slice(30, 38)).toString('utf8') === 'mimetype');
  check('epub anchors', () => /<section class="ch" id="ch0">/.test(Buffer.from(zb).toString('utf8')));

  console.log('[服务]');
  check('merge', () => {
    const local = JSON.parse(JSON.stringify(S.state));
    const remote = JSON.parse(JSON.stringify(S.state));
    remote.notes.push({ id: 'remote-1', bookId: firstBook.id, kind: 'highlight', text: '远端新增', createdAt: Date.now(), updatedAt: Date.now() });
    remote.notes[0].text = '远端改动';
    remote.notes[0].updatedAt = Date.now() + 1000;
    const m = RM.sync.merge(local, remote);
    return m.added === 1 && m.updated === 1;
  });
  check('push compose', () => RM.push.compose(S.state.notes[0]).length > 10);
  check('ai endpoint', () => RM.ai.endpoint() === '/v1/chat/completions');
  check('updater manifestUrl default', () => RM.updater.manifestUrl() === RM.updater.DEFAULT_URL + '/updates/manifest.json');
  check('exportDoc strips secrets', () => {
    S.state.settings.wereadKey = 'wrk-secret';
    S.state.settings.ai.key = 'sk-secret';
    S.state.settings.sync.pass = 'pw';
    const doc = S.exportDoc();
    return !doc.settings.wereadKey && !doc.settings.ai.key && !doc.settings.sync.pass;
  });

  console.log('[仓库]');
  check('deleteNotes', () => {
    const before = S.state.notes.length;
    S.deleteNotes([S.state.notes[0].id]);
    return S.state.notes.length === before - 1;
  });
  check('clearSample', () => {
    S.clearSample();
    return S.state.books.every((b) => !b.sample);
  });
  check('reset', () => {
    S.reset();
    return S.state.books.length === 0 && S.state.notes.length === 0;
  });
  check('empty library', () => V.library(app).indexOf('书库还是空的') !== -1);

  console.log('\n结果: ' + pass + ' 通过, ' + fail + ' 失败');
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.error('测试脚本异常: ' + (e && e.stack ? e.stack : e));
  process.exit(2);
});
