/* ReadMate 热更新 UTF-8 字节校验与默认更新源单元测试
   用法：node scripts/test-updater-utf8.mjs
   覆盖场景：
   1. 纯 ASCII 文件字节与 SHA-256 校验通过
   2. 含中文多字节 HTML / JS 文件（UTF-16 length != UTF-8 bytes）校验通过
   3. 篡改字节长度的文件被拒收且不污染缓存
   4. 同字节数但篡改内容的 SHA-256 不匹配文件被拒收且不污染缓存
   5. 默认公开更新源兜底（jsDelivr 失败时自动回退 raw.githubusercontent.com，零 PAT）
   6. 用户已配置自定义 update.url 时绝不覆盖且仅请求自定义源
   7. index.html 热更新同步写入 ./ 与 index.html 两个缓存键
   8. 仓库当前 app/updates/manifest.json 与磁盘实际文件 UTF-8 bytes / sha256 一致 */

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..');
const appRoot = path.join(repoRoot, 'app');

function sha256Hex(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function makeMockCaches() {
  const stores = new Map();
  return {
    stores,
    async open(name) {
      if (!stores.has(name)) stores.set(name, new Map());
      const map = stores.get(name);
      return {
        async put(key, res) {
          map.set(String(key), res);
        },
        async match(key) {
          return map.get(String(key));
        }
      };
    }
  };
}

function createRuntime(fetchImpl) {
  const mockCaches = makeMockCaches();
  const sandbox = {
    console,
    setTimeout,
    clearTimeout,
    Blob,
    Response,
    TextEncoder,
    TextDecoder,
    URL,
    caches: mockCaches,
    crypto: {
      subtle: crypto.webcrypto.subtle,
      randomUUID: () => crypto.randomUUID()
    },
    navigator: {},
    location: { href: 'https://localhost/index.html', protocol: 'https:', hash: '' },
    fetch: fetchImpl,
    btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
    atob: (s) => Buffer.from(s, 'base64').toString('binary')
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.document = {
    readyState: 'complete',
    documentElement: { setAttribute() {} },
    addEventListener() {}
  };

  const ctx = vm.createContext(sandbox);
  for (const rel of ['core.js', 'data.js', 'services.js']) {
    const src = fs.readFileSync(path.join(appRoot, 'js', rel), 'utf8');
    vm.runInContext(src, ctx, { filename: rel });
  }
  return { RM: sandbox.RM, mockCaches };
}

function makeResponse(text, status = 200) {
  return Promise.resolve({
    status,
    ok: status >= 200 && status < 300,
    async text() {
      return text;
    }
  });
}

let passed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log('  PASS ' + name);
  } catch (err) {
    console.error('  FAIL ' + name + ' :: ' + (err && err.stack ? err.stack : err));
    process.exitCode = 1;
  }
}

console.log('[ReadMate Updater UTF-8 Unit Tests]');

await test('1. 纯 ASCII 文件字节长度与 SHA-256 校验通过', async () => {
  const asciiJs = 'console.log("readmate ok");\n';
  const buf = Buffer.from(asciiJs, 'utf8');
  const { RM, mockCaches } = createRuntime(async () => makeResponse(asciiJs));
  await RM.store.init();

  const manifest = {
    version: '0.1.2',
    files: [{ path: 'js/ascii.js', bytes: buf.length, sha256: sha256Hex(buf) }]
  };
  const res = await RM.updater.apply(manifest);
  assert.equal(res.version, '0.1.2');
  assert.equal(res.files, 1);
  assert.equal(RM.updater.utf8ByteLength(asciiJs), buf.length);
  assert.ok(mockCaches.stores.get('readmate-app').has('https://localhost/js/ascii.js'));
});

await test('2. 含中文多字节 HTML 与 JS 文件校验通过（UTF-16 长度 != UTF-8 字节数）', async () => {
  const zhHtml = '<!doctype html><html lang="zh-CN"><title>ReadMate · 微信读书笔记整理</title><body>书架与回顾</body></html>\n';
  const zhJs = '/* 中文注释：验证多字节 UTF-8 字节长度与哈希 */\nvar msg = "学而时习之，不亦说乎？📖";\n';
  const htmlBuf = Buffer.from(zhHtml, 'utf8');
  const jsBuf = Buffer.from(zhJs, 'utf8');

  // 确保测试用例本身确实存在 UTF-16 与 UTF-8 长度差异
  assert.notEqual(zhHtml.length, htmlBuf.length, 'HTML 应包含多字节中文');
  assert.notEqual(zhJs.length, jsBuf.length, 'JS 应包含多字节中文与 Emoji');

  const filesByPath = {
    'index.html': zhHtml,
    'js/zh.js': zhJs
  };
  const { RM, mockCaches } = createRuntime(async (url) => {
    const clean = new URL(url).pathname;
    if (clean.endsWith('/index.html')) return makeResponse(filesByPath['index.html']);
    if (clean.endsWith('/js/zh.js')) return makeResponse(filesByPath['js/zh.js']);
    return makeResponse('not found', 404);
  });
  await RM.store.init();

  const manifest = {
    version: '0.1.2',
    files: [
      { path: 'index.html', bytes: htmlBuf.length, sha256: sha256Hex(htmlBuf) },
      { path: 'js/zh.js', bytes: jsBuf.length, sha256: sha256Hex(jsBuf) }
    ]
  };
  const progress = [];
  const res = await RM.updater.apply(manifest, (done, total, p) => progress.push(`${done}/${total}:${p}`));
  assert.equal(res.files, 2);
  assert.deepEqual(progress, ['1/2:index.html', '2/2:js/zh.js']);

  // 验证 index.html 同步刷新了 ./ 入口缓存，避免 SW 命中旧首页
  const appCache = mockCaches.stores.get('readmate-app');
  assert.ok(appCache.has('https://localhost/index.html'));
  assert.ok(appCache.has('https://localhost/'));
  assert.ok(appCache.has('https://localhost/js/zh.js'));
});

await test('3. 篡改字节长度时立即拒收且不写入缓存', async () => {
  const payload = '/* 中文内容 */ const x = "读书笔记";\n';
  const realBuf = Buffer.from(payload, 'utf8');
  const { RM, mockCaches } = createRuntime(async () => makeResponse(payload + 'extra'));
  await RM.store.init();

  const manifest = {
    version: '0.1.2',
    files: [{ path: 'js/core.js', bytes: realBuf.length, sha256: sha256Hex(realBuf) }]
  };
  await assert.rejects(() => RM.updater.apply(manifest), /大小与清单不一致/);
  assert.equal(mockCaches.stores.has('readmate-app'), false);
});

await test('4. 同字节长度但内容被篡改（SHA-256 不匹配）时拒收且不写入缓存', async () => {
  const good = 'const title = "阅读伴侣";\n';
  const tampered = 'const title = "阅读被改";\n';
  const goodBuf = Buffer.from(good, 'utf8');
  const tamperedBuf = Buffer.from(tampered, 'utf8');
  assert.equal(goodBuf.length, tamperedBuf.length);

  const { RM, mockCaches } = createRuntime(async () => makeResponse(tampered));
  await RM.store.init();

  const manifest = {
    version: '0.1.2',
    files: [{ path: 'js/core.js', bytes: goodBuf.length, sha256: sha256Hex(goodBuf) }]
  };
  await assert.rejects(() => RM.updater.apply(manifest), /校验未通过/);
  assert.equal(mockCaches.stores.has('readmate-app'), false);
});

await test('5. 默认公开更新源兜底与镜像自动回退（零硬编码 PAT）', async () => {
  const requested = [];
  const fakeManifest = JSON.stringify({ version: '0.2.0', notes: ['测试更新'], files: [] });
  const { RM } = createRuntime(async (url) => {
    requested.push(String(url));
    // 模拟首个默认源（jsDelivr）临时不可用，自动回退到 raw.githubusercontent.com
    if (String(url).includes('cdn.jsdelivr.net')) {
      return makeResponse('service unavailable', 503);
    }
    return makeResponse(fakeManifest, 200);
  });
  await RM.store.init();

  assert.equal(RM.store.state.settings.update.url, '');
  assert.equal(RM.updater.baseUrl(), 'https://cdn.jsdelivr.net/gh/TuesCool/ReadMate@main/app/');
  assert.ok(!JSON.stringify(RM.updater.FALLBACK_URLS).includes('ghp_'));
  assert.ok(!JSON.stringify(RM.updater.FALLBACK_URLS).includes('github_pat_'));

  const info = await RM.updater.check();
  assert.equal(info.hasUpdate, true);
  assert.equal(info.manifest.version, '0.2.0');
  assert.equal(info.baseUrl, 'https://raw.githubusercontent.com/TuesCool/ReadMate/main/app/');
  assert.equal(requested.length, 2);
  assert.ok(requested[0].startsWith('https://cdn.jsdelivr.net/gh/TuesCool/ReadMate@main/app/updates/manifest.json'));
  assert.ok(requested[1].startsWith('https://raw.githubusercontent.com/TuesCool/ReadMate/main/app/updates/manifest.json'));
  // 确保默认兜底绝不修改用户存储里的 settings.update.url
  assert.equal(RM.store.state.settings.update.url, '');
});

await test('6. 用户已手填自定义 update.url 时绝不覆盖且仅使用自定义源', async () => {
  const requested = [];
  const customBase = 'https://my-mirror.example.com/readmate-app';
  const fakeManifest = JSON.stringify({ version: '0.1.9', files: [] });
  const { RM } = createRuntime(async (url) => {
    requested.push(String(url));
    return makeResponse(fakeManifest, 200);
  });
  await RM.store.init();
  RM.store.state.settings.update.url = customBase;

  assert.equal(RM.updater.baseUrl(), customBase + '/');
  assert.equal(RM.updater.manifestUrl(), customBase + '/updates/manifest.json');
  assert.deepEqual(Array.from(RM.updater.candidateBases()), [customBase + '/']);

  const info = await RM.updater.check();
  assert.equal(info.baseUrl, customBase + '/');
  assert.equal(requested.length, 1);
  assert.ok(requested[0].startsWith(customBase + '/updates/manifest.json'));
  assert.equal(RM.store.state.settings.update.url, customBase);
});

await test('7. 仓库 app/updates/manifest.json 与实际文件 UTF-8 字节数和 SHA-256 完全一致', async () => {
  const manifestPath = path.join(appRoot, 'updates', 'manifest.json');
  const pkg = JSON.parse(fs.readFileSync(path.join(repoRoot, 'package.json'), 'utf8'));
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

  assert.equal(manifest.version, pkg.version, 'manifest.version 必须与 package.json 一致');
  assert.ok(Array.isArray(manifest.files) && manifest.files.length >= 11);

  for (const item of manifest.files) {
    const abs = path.join(appRoot, item.path);
    const buf = fs.readFileSync(abs);
    const text = buf.toString('utf8');
    const encoded = new TextEncoder().encode(text);
    assert.equal(encoded.length, buf.length, `${item.path} TextEncoder UTF-8 长度与磁盘字节应一致`);
    assert.equal(item.bytes, buf.length, `${item.path} manifest.bytes 应与实际 UTF-8 字节一致`);
    assert.equal(item.sha256, sha256Hex(buf), `${item.path} manifest.sha256 应与实际文件一致`);
  }
});

console.log(`\n全部热更新测试完成：${passed} 项通过${process.exitCode ? '（存在失败）' : ''}`);
