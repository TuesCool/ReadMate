# 交接说明

## 当前状态

ReadMate **v0.1.1** 已完成本地热修复与体验打磨（待推送与发版；线上最新已发布仍为 v0.1.0）：

| 项 | 值 |
| --- | --- |
| 仓库 | <https://github.com/TuesCool/ReadMate>（Public） |
| 当前版本 | `0.1.1`（`versionCode: 101`，CI 自动从 `package.json` 同步） |
| 分支 | `main`，推上去就会触发构建 |
| 上一发布页 | <https://github.com/TuesCool/ReadMate/releases/tag/v0.1.0> |
| 签名证书 | `CN=ReadMate, OU=Mobile, O=TuesCool, C=CN` |
| 证书指纹 | SHA-256 `7491f364b4848095cc1603f5534a1bcb7929cf63865c419f32448746efb479fe` |
| 证书有效期 | 2026-12-11 → 2056-12-03 |

v0.1.1 核心修复与验证状态：
- 修复 `app/js/services.js` 热更新文件校验误用 UTF-16 `res.text.length` 对比 UTF-8 `item.bytes` 导致含中文文件必拒的致命 Bug，改为精确 UTF-8 字节长度校验并与 SHA-256 共用同一份 `Uint8Array`。
- 补齐公开默认热更新源（`jsDelivr` 主源 + `raw.githubusercontent.com` 自动回退，零硬编码 PAT），保留用户自定义 `settings.update.url` 优先权；热更新写入 `index.html` 时同步更新 `./` 缓存键。
- 设置页分层折叠（常用 vs 高级折叠），修正 `<12px` 字号、四向 `safe-area-inset`、`<=430px` 手机视口与 `>=44px` 触控热区。
- 冒烟测试（`scripts/smoke.js`）、热更新 UTF-8 单测（`scripts/test-updater-utf8.mjs`）与 Playwright 390×844 移动端回归（含旧版 v0.1.0 IndexedDB / localStorage 零覆盖验证）全部通过。

**还没做的**：APK 没有在真机上装过。本机没有 `adb`、没有 Android SDK、也没有连手机，所以「能不能装、能不能启动、界面是否正常」都还没有验证。已核对的是：ZIP 结构、`AndroidManifest.xml` / `classes.dex` / `resources.arsc` 齐全、`assets/public/` 下 15 个 web 资源完整（热更新清单要求的 11 个文件一个不缺）、`apksigner verify` 通过且证书就是上面那把。

## 本机环境（实测）

| 工具 | 状态 |
| --- | --- |
| git | `Z:\SOFTWARE\Install package\Git\install package\Git\cmd\git.exe`（v2.56.1.windows.1） |
| git 身份 | **空**。`user.name` / `user.email` 都没有值 |
| node / npm | PATH 上没有 |
| Java / Gradle / Android SDK / adb / flutter | 都没有 |
| **gh** | **有**，`C:\Users\18709\AppData\Local\copilot-desktop-gh-2.103.3\gh.exe`（v2.103.3） |
| **GitHub 登录** | **已登录 `TuesCool`**，scope 含 `gist, read:org, repo, workflow` |

### 用 gh 的关键点

`gh` 不在 PATH 上，而且它的配置目录**不是默认位置**，直接跑会报「未登录」。必须先设环境变量：

```powershell
$gh = "C:\Users\18709\AppData\Local\copilot-desktop-gh-2.103.3\gh.exe"
$env:GH_CONFIG_DIR = "$env:APPDATA\GitHub CLI"     # 不设这个会认为未登录
& $gh auth status
```

令牌存在系统凭据管理器（`gh:github.com:TuesCool`），不要去读取或导出它的值。

### git 推送的认证

默认的凭据助手是 Git Credential Manager，但里面**没有** github.com 的条目，推送会卡在要用户名。用 `gh` 当助手即可：

```powershell
$git = "Z:\SOFTWARE\Install package\Git\install package\Git\cmd\git.exe"
$helper = 'credential.https://github.com.helper=!C:/Users/18709/AppData/Local/copilot-desktop-gh-2.103.3/gh.exe auth git-credential'
& $git -C ReadMate -c 'credential.helper=' -c $helper push origin main
```

`-c 'credential.helper='` 是为了先清空默认助手，否则两个助手会打架。

### 提交身份

git 身份为空，没有用 `git config` 去改它。每次提交用一次性参数：

```
user.name  = TuesCool
user.email = TuesCool@users.noreply.github.com
```

GitHub 的 noreply 格式，不暴露真实邮箱。

### 没有 Node 也能跑测试

Open Design 自带的 Electron 可以当 Node 用：

```powershell
$env:ELECTRON_RUN_AS_NODE='1'
$node = "Z:\SOFTWARE\Install package\Opendesign go\Open Design\Open Design.exe"
& $node scripts\smoke.js
```

得到 Node v24.15.0。注意该二进制下的 `node --check` 不输出且返回非零，校验语法要用 `new vm.Script(src, { filename })`。

## APK

- 文件：`dist/ReadMate-v0.1.0.apk`（`dist/` 已在 `.gitignore` 里，不入库）
- 大小：1.24 MB
- 签名：**正式签名**，V1 + V2 + V3 全开，`apksigner verify` 通过
- 结构已核对：469 个条目，含 `AndroidManifest.xml`、`classes.dex`、`resources.arsc`、`assets/public/` 下 15 个 web 资源
- 推 `main` 会构建并上传产物 `readmate-release-apk`；打 `v*` 标签还会自动建 GitHub Release 并挂上 APK

下载最新发布：

```powershell
$env:GH_CONFIG_DIR = "$env:APPDATA\GitHub CLI"
& $gh release download --repo TuesCool/ReadMate --pattern "ReadMate-*.apk" --dir dist
```

### 签名密钥（重要）

| 项 | 位置 |
| --- | --- |
| 密钥库文件 | `keystore/readmate-release.p12`（PKCS#12，RSA-4096） |
| 口令 | `keystore/PASSWORD.txt`（64 位十六进制随机值） |
| 密钥别名 | `readmate` |
| GitHub 密钥 | `RELEASE_KEYSTORE_B64`（密钥库 base64）、`RELEASE_KEYSTORE_PASS`（口令） |

**`keystore/` 已被 `.gitignore` 挡住，不在仓库里。** 这把钥匙就是 ReadMate 的身份：

- 丢了它，以后就无法给已安装的用户推送更新（Android 要求新版本必须用同一把钥匙签名）。
- 泄漏了它，别人就能伪造更新。

请把 `keystore/` 整个目录另外备份一份到安全的地方。仓库是公开的，但 GitHub 密钥是加密存储的，不会随产物或日志泄漏。

**换钥匙**：删掉 `keystore/`，用下面的命令重新生成，然后更新两个 GitHub 密钥。注意换了钥匙之后，老用户必须卸载重装才能升级。

```powershell
$ssl = "Z:\SOFTWARE\Install package\Git\install package\Git\usr\bin\openssl.exe"
$pw = (& $ssl rand -hex 32 | Out-String).Trim()
$pw | Set-Content -Encoding ASCII -NoNewline keystore\PASSWORD.txt
& $ssl req -x509 -newkey rsa:4096 -keyout keystore\key.pem -out keystore\cert.pem -days 10950 -nodes -subj "/CN=ReadMate/OU=Mobile/O=TuesCool/C=CN"
& $ssl pkcs12 -export -out keystore\readmate-release.p12 -inkey keystore\key.pem -in keystore\cert.pem -name readmate -passout "pass:$pw"
Remove-Item keystore\key.pem, keystore\cert.pem

$gh = "C:\Users\18709\AppData\Local\copilot-desktop-gh-2.103.3\gh.exe"
$env:GH_CONFIG_DIR = "$env:APPDATA\GitHub CLI"
[Convert]::ToBase64String([IO.File]::ReadAllBytes("keystore\readmate-release.p12")) | & $gh secret set RELEASE_KEYSTORE_B64 --repo TuesCool/ReadMate
Get-Content keystore\PASSWORD.txt -Raw | & $gh secret set RELEASE_KEYSTORE_PASS --repo TuesCool/ReadMate
```

## 仓库内容

27 个文件：

- `app/`：应用本体（`index.html`、`css/`、`js/` 七个脚本、`sw.js`、`manifest.webmanifest`、`icons/`、`updates/manifest.json`）
- `scripts/`：`serve.js`、`smoke.js`、`make-update-manifest.js`、`windows-app.ps1`
- `docs/`：`REQUIREMENTS.md`、`ITERATIONS.md`、`REFERENCES.md`
- 根目录：`README.md`、`HANDOFF.md`、`package.json`、`capacitor.config.json`、`.gitignore`、`.gitattributes`
- `.github/workflows/android-apk.yml`

`.gitignore` 忽略 `node_modules/`、`android/`、`ios/`、`dist/`、`*.keystore`、`*.jks`，以及编辑器生成的 `*.artifact.json`、`.od-frames/`、`.od-skills/`。

`.gitattributes` 统一 LF —— 否则 `app/updates/manifest.json` 里的 sha256 在 Windows 与 Linux 上会不一致，热更新校验会失败。

`android/` 不入库，由 Actions 在构建时生成。

## 工作流踩过的坑

1. 第一次推送触发的工作流**失败**了：`actions/setup-node` 配了 `cache: npm`，但仓库里没有 `package-lock.json`。去掉缓存、`npm ci` 改成 `npm install --no-audit --no-fund`。
2. 动作运行在已弃用的 Node 20 上。升到 `checkout@v5`、`setup-node@v5`、`setup-java@v5`、`upload-artifact@v6`（`upload-artifact` 的 v4 / v5 还是 node20）。
3. PowerShell 5.1 没有 `[RandomNumberGenerator]::Fill`，用它生成口令会静默得到一串重复字符。改用 `openssl rand -hex 32`。

如果以后又加回 npm 缓存，记得先提交 `package-lock.json`。

## 未验证能力

下面这些**没有验证**，不要当成已完成：

| 能力 | 状态 | 说明 |
| --- | --- | --- |
| APK 真机安装与启动 | **未验证** | 已核对包结构、签名、web 资源完整性。装上后能否启动、界面是否正常，都要真机看 |
| 微信读书连接器 | 未实测 | 没有真实 API Key。字段映射与分页边界按文档写的，实际响应可能有出入 |
| APK 内跨域绕过 | 未验证 | 依赖 `CapacitorHttp.enabled`，真机才能确认 |
| APK 内热更新 | 未验证 | SW 在 `https://localhost` 下的行为、WebView 对 `caches` 的支持都要真机看 |
| APK 内打印 PDF | 未验证 | 走浏览器打印，WebView 里不一定可用 |
| 后台定时推送 | 未验证 | 现在是「打开应用时检查今天是否已推」，不是真正的后台定时 |
| 本地每日通知 | 未验证 | 依赖 `@capacitor/local-notifications` |
| WebDAV / 自建服务同步 | 未实测 | 没有真实服务端；合并逻辑只跑过单测 |
| 各推送渠道 | 未实测 | 请求格式按各家文档写，没有真实 webhook |
| 大模型接口 | 未实测 | 只验证了请求地址拼装 |
| iOS 壳 | 未实现 | 需要 `npx cap add ios` 与 Xcode |
| 系统桌面小组件 / Apple Watch / 快捷指令 | 未实现 | 需要原生代码 |
| Windows 桌面壳 | 未实测 | `scripts/windows-app.ps1` 写好了但没跑过 |
| 分享卡片图的中文字体 | 未验证 | 取系统默认字体，不同设备观感会不同 |

## 与 prototype 技能约定的偏离

交付物是真实产品，不是预览原型，所以：

- **没有套手机外壳**。`.od-frames/android.html` 没有使用。应用自己就是响应式的，桌面是侧边栏、手机是底部标签栏。
- 布局原语块内联在 `app/index.html` 的 `<style>` 里，作为第一个规则集（`@layer od-layout`），`app/css/app.css` 跟在后面。

## 后续任务

按优先级：

1. **把 APK 装到真机**，确认能启动、界面正常、导入流程能走通。这是当前最大的未知。
2. 用真实 API Key 走一遍一键导入，修正字段映射和分页边界。
3. 真机验证热更新、打印 PDF、本地通知。
4. 给浏览器直连失败做更明确的引导。
5. 按 `docs/ITERATIONS.md` 里的 v0.2 / v0.3 / v0.4 计划继续。

## 改动时的注意事项

- **改了 `app/` 下的文件后要重新生成热更新清单**：`npm run manifest`。清单里的 `bytes` 与 `sha256` 不对，热更新会在校验阶段中止。
- **清单不含 `sw.js`**。Service Worker 自身不参与热更新，改它要靠发新包。
- **不要把 `sync.pass`、`sync.token` 写进导出**。`S.exportDoc()` 已经清了，别绕过它。
- **脚本是经典脚本，不是 ES module**。这是为了 `file://` 能直接打开，加载顺序固定为 core → data → export → services → views → views2 → app。
- **示例数据只用公版经典**。不要换成真实书籍的引文。
- **新增视图时注意事件是委托的**：行为写在 `data-act` / `data-input` / `data-change` / `data-form` 上，处理器在 `app.js` 的 `H[...]` 与 `A.form` 里。
- **推 `main` 会自动触发 APK 构建**；要出正式发布包，打 `v*` 标签。
- **`keystore/` 永远不要提交**。`.gitignore` 已经挡住，但换密钥后记得确认一遍 `git status` 是干净的。

## 自建账号服务

ReadMate 不提供服务端，只定义客户端怎么说话。契约在 `docs/REFERENCES.md`：

- `POST {base}/auth/login` → `{ token, user: { name } }`
- `GET / PUT {base}/readmate-sync.json`，带 `Authorization: Bearer <token>`

远端文档结构与 `S.exportDoc()` 一致，必须有 `books` 与 `notes` 两个数组，否则客户端报「远端数据格式不正确」。
