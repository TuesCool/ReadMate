/* 生成 updates/manifest.json：列出全部热更新文件及其字节数与 SHA-256 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const appDir = path.resolve(process.argv[2] || '.');
const pkgPath = path.resolve(__dirname, '..', 'package.json');
const pkgVersion = fs.existsSync(pkgPath) ? JSON.parse(fs.readFileSync(pkgPath, 'utf8')).version : '0.1.1';
const version = process.argv[3] || pkgVersion;
const outPath = path.join(appDir, 'updates', 'manifest.json');
const notesArg = process.argv.slice(4);

function readLatestChangelogNotes(ver) {
  const clPath = path.resolve(__dirname, '..', 'CHANGELOG.md');
  if (!fs.existsSync(clPath)) return [];
  const text = fs.readFileSync(clPath, 'utf8').replace(/\r\n/g, '\n');
  const escaped = ver.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = text.match(new RegExp('^##\\s+v?' + escaped + '[^\\n]*\\n([\\s\\S]*?)(?=^##\\s|$)', 'm'));
  if (!m) return [];
  return m[1]
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => /^[-*]\s+/.test(line))
    .map((line) => line.replace(/^[-*]\s+/, '').trim())
    .filter(Boolean)
    .slice(0, 6);
}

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

const fallbackNotes = readLatestChangelogNotes(version);
const manifest = {
  version,
  releasedAt: new Date().toISOString(),
  notes: notesArg.length ? notesArg : fallbackNotes.length ? fallbackNotes : ['常规更新与体验优化'],
  files
};

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(manifest, null, 2) + '\n');
console.log('manifest written: ' + outPath + ' (' + files.length + ' files)');
