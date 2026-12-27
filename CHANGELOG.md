# Changelog

所有对 ReadMate 的重要变更都记录在此文件中。格式遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)。

## v0.1.1 — 2026-12-27

### 修复
- **热更新 UTF-8 字节校验致命缺陷**：修复 `app/js/services.js` 中 `RM.updater.apply` 使用 UTF-16 字符串长度（`res.text.length`）比对 UTF-8 字节数（`item.bytes`）导致含中文资源文件必然校验失败的问题，改为统一通过 `new TextEncoder().encode(res.text)` 计算精确 UTF-8 字节长度并复用于 SHA-256 摘要校验。
- **热更新首页根路径缓存同步**：写入 `index.html` 至离线缓存时同步刷新根路径 `./`，避免 Service Worker 命中旧版入口页。

### 新增与优化
- **默认公开热更新源（零硬编码密钥）**：为未配置 `settings.update.url` 的新老用户提供公开仓库默认更新源（`jsDelivr` 主源 + `raw.githubusercontent.com` 自动回退），不写入或覆盖用户已填写的自定义地址。
- **设置页分层折叠与移动端精修**：将账号/云同步、每日回顾推送（企业微信/飞书/钉钉/Bark/Server酱）、大模型、网络代理与自定义更新源、示例与数据管理收拢为按需展开折叠区，首屏聚焦微信读书导入、导入导出、外观与更新；修正统计图 `<12px` 字号至 `12px`，补齐 `env(safe-area-inset-*)` 四向安全区与 `<=430px` 窄屏适配，主操作与导航触控热区均满足 `>=44px`。
- **自动化测试与 CI 发布同步**：新增 `scripts/test-updater-utf8.mjs` 单元测试；更新 `.github/workflows/android-apk.yml`，在构建前自动运行冒烟与热更新单测、刷新 `app/updates/manifest.json`、按 `package.json` 同步 Android `versionCode`/`versionName`（严格保留 `appId: "cc.readmate.app"` 与 `androidScheme: "https"`）并在 Release 中附带 `manifest.json`。

### 数据兼容性
- 100% 保留 `capacitor.config.json` 的 `appId: "cc.readmate.app"` 与 `server.androidScheme: "https"`，保留 IndexedDB `readmate` v1（store `kv` -> key `'state'`）、`localStorage` 降级前缀 `readmate:` 与 `RM.SCHEMA = 1` 合并逻辑，升级零数据丢失。

## v0.1.0 — 2026-12-11

- 首个可用版本：微信读书官方 Skill API 一键导入、Kindle/文本粘贴导入、Booko 风格章节排版、卡片式每日回顾、Markdown/HTML/TXT/JSON/EPUB 导出、正式签名 Android APK 发布。
