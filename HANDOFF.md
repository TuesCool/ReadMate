# 交接说明

## 当前状态

ReadMate v0.1.0 已上线到 GitHub，并且**已经构建出可安装的 APK**。

| 项 | 值 |
| --- | --- |
| 仓库 | <https://github.com/TuesCool/ReadMate>（Public） |
| 分支 | `main` |
| HEAD | `12a6157` |
| APK | `dist/app-debug.apk`，4.68 MB |
| 构建记录 | <https://github.com/TuesCool/ReadMate/actions/runs/48778598923>（成功） |

冒烟测试 47 项全部通过，全部 JS 文件通过语法校验，EPUB 产物通过结构校验。

**还没做的**：APK 没有在真机上装过。本机没有 `adb`、没有 Android SDK，也没有连手机，所以「能不能装、能不能启动、跨域是否真的绕过、热更新是否生效」都还没有验证。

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

- 文件：`dist/app-debug.apk`（已在 `.gitignore` 里，不入库）
- 大小：4.68 MB
- 签名：Debug 签名，**不能上架应用商店**，只用于安装测试
- 结构已核对：472 个条目，含 `AndroidManifest.xml`、`classes.dex`（多 dex）、`resources.arsc`、`assets/public/index.html`
- 每次推 `main` 或打 `v*` 标签，Actions 都会重新构建并上传 `readmate-debug-apk` 产物

重新下载：

```powershell
$env:GH_CONFIG_DIR = "$env:APPDATA\GitHub CLI"
& $gh run download --repo TuesCool/ReadMate --name readmate-debug-apk --dir dist
```

要发布正式版需要自己配签名密钥，Debug APK 直接上架会被拒。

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

第一次推送触发的工作流**失败**了，原因是 `actions/setup-node` 配了 `cache: npm`，但仓库里没有 `package-lock.json`。已修：

- 去掉 `cache: npm`，`npm ci` 改成 `npm install --no-audit --no-fund`
- 动作升级到 Node 24 运行时：`checkout@v5`、`setup-node@v5`、`setup-java@v5`、`upload-artifact@v6`（`upload-artifact@v4` / `v5` 还是 node20，runner 已弃用）

改完第二次运行成功，用时约 2 分 10 秒。

如果以后又加回 npm 缓存，记得先提交 `package-lock.json`。

## 未验证能力

下面这些**没有验证**，不要当成已完成：

| 能力 | 状态 | 说明 |
| --- | --- | --- |
| APK 真机安装与启动 | **未验证** | 只核对了包结构。装上后能否启动、界面是否正常，都要真机看 |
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
5. 配正式签名，准备发布。
6. 按 `docs/ITERATIONS.md` 里的 v0.2 / v0.3 / v0.4 计划继续。

## 改动时的注意事项

- **改了 `app/` 下的文件后要重新生成热更新清单**：`npm run manifest`。清单里的 `bytes` 与 `sha256` 不对，热更新会在校验阶段中止。
- **清单不含 `sw.js`**。Service Worker 自身不参与热更新，改它要靠发新包。
- **不要把 `sync.pass`、`sync.token` 写进导出**。`S.exportDoc()` 已经清了，别绕过它。
- **脚本是经典脚本，不是 ES module**。这是为了 `file://` 能直接打开，加载顺序固定为 core → data → export → services → views → views2 → app。
- **示例数据只用公版经典**。不要换成真实书籍的引文。
- **新增视图时注意事件是委托的**：行为写在 `data-act` / `data-input` / `data-change` / `data-form` 上，处理器在 `app.js` 的 `H[...]` 与 `A.form` 里。
- **推 `main` 会自动触发 APK 构建**，不需要手动点 workflow_dispatch。

## 自建账号服务

ReadMate 不提供服务端，只定义客户端怎么说话。契约在 `docs/REFERENCES.md`：

- `POST {base}/auth/login` → `{ token, user: { name } }`
- `GET / PUT {base}/readmate-sync.json`，带 `Authorization: Bearer <token>`

远端文档结构与 `S.exportDoc()` 一致，必须有 `books` 与 `notes` 两个数组，否则客户端报「远端数据格式不正确」。
