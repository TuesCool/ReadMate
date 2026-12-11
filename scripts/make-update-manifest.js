/* 生成 updates/manifest.json：列出全部热更新文件及其字节数与 SHA-256 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const appDir = path.resolve(process.argv[2] || '.');
const version = process.argv[3] || '0.1.0';
const outPath = path.join(appDir, 'updates', 'manifest.json');
const notesArg = process.argv.slice(4);

const FILES = [
  'index.html',
  'css/app.css',
  'js/core.js',
  'js/data.js',
  'js/export.js',
  'js/services.js',
  'js/views.js',
  'js/views2.js',
  'js/app.js',
  'manifest.webmanifest',
  'icons/icon.svg'
];

const files = FILES.filter((f) => fs.existsSync(path.join(appDir, f))).map((f) => {
  const buf = fs.readFileSync(path.join(appDir, f));
  return {
    path: f,
    bytes: buf.length,
    sha256: crypto.createHash('sha256').update(buf).digest('hex')
  };
});

const manifest = {
  version,
  releasedAt: new Date().toISOString(),
  notes: notesArg.length ? notesArg : ['首个可用版本'],
  files
};

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(manifest, null, 2) + '\n');
console.log('manifest written: ' + outPath + ' (' + files.length + ' files)');
