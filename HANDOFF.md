# 交接说明

## 当前状态

ReadMate v0.1.0 的应用代码、工程配置、测试脚本与文档都已写完。冒烟测试 47 项全部通过，全部 JS 文件通过语法校验，EPUB 产物通过结构校验。

本地仓库已经 `git init -b main`、提交完成、`origin` 已指向 `https://github.com/TuesCool/ReadMate.git`。

**没有做的两件事**：

1. 没有产出 APK —— 构建环境不在本机，只能靠仓库里的 GitHub Actions 工作流。
2. 没有创建远端仓库，也没有推送 —— 本机没有 `gh`，也没有 GitHub 令牌，我无法调用 GitHub 接口建库。`https://github.com/TuesCool/ReadMate` 目前返回 404，需要你在网页上建一个空仓库，然后推一次。步骤见「远端仓库」。

## 本机环境（实测）

| 工具 | 状态 |
| --- | --- |
| git | 可用，`Z:\SOFTWARE\Install package\Git\install package\Git\cmd\git.exe`（v2.56.1.windows.1） |
| git 身份 | **空**。`user.name` 与 `user.email` 都没有值 |
| node / npm | PATH 上没有 |
| Java / Gradle / Android SDK / adb / flutter | 都没有，`JAVA_HOME`、`ANDROID_HOME`、`ANDROID_SDK_ROOT` 均为空 |
| gh | 没有 |
| GitHub 凭据 | 没有。凭据助手是 Git Credential Manager，但没有存 github.com 的凭据 |
| GitHub 账号 | `TuesCool` 是**个人账号**（不是组织），目前 8 个公开仓库，没有 ReadMate |

### 没有 Node 也能跑测试

Open Design 自带的 Electron 可以当 Node 用：

```powershell
$env:ELECTRON_RUN_AS_NODE='1'
$node = "Z:\SOFTWARE\Install package\Opendesign go\Open Design\Open Design.exe"
& $node scripts\smoke.js
```

这样得到的是 Node v24.15.0。注意该二进制下的 `node --check` 不输出且返回非零，校验语法要用 `new vm.Script(src, { filename })`。

## 远端仓库

目标位置是账号 **TuesCool** 下的 `ReadMate`：<https://github.com/TuesCool/ReadMate>

本地已经做好三件事：

- 分支是 `main`，和 `.github/workflows/android-apk.yml` 里监听 `main` 对得上。
- 已经用一次性参数提交（见「提交身份」）。
- `origin` 已经指向 `https://github.com/TuesCool/ReadMate.git`。

**只差一步：远端仓库本身还没建。** 本机没有 `gh`，也没有 GitHub 令牌，我无法替你调用 GitHub 接口建库。请你建一个空仓库：

1. 打开 <https://github.com/new>
2. Owner 选 **TuesCool**，Repository name 填 **ReadMate**
3. **不要**勾选 Add a README / .gitignore / license —— 仓库里已经有这些文件，勾了会冲突
4. Visibility 按需要选 Public 或 Private
5. Create repository

建好之后推送：

```powershell
$git = "Z:\SOFTWARE\Install package\Git\install package\Git\cmd\git.exe"
& $git -C ReadMate push -u origin main
```

推送时会弹 GitHub 登录窗口（凭据助手是 Git Credential Manager），登录一次即可。

## 提交身份

本机 git 的 `user.name` / `user.email` 是空的，我没有用 `git config` 去改它。提交时用的是一次性参数，身份取自你给的 GitHub 账号：

```
user.name  = TuesCool
user.email = TuesCool@users.noreply.github.com
```

这是 GitHub 的 noreply 邮箱格式，不会暴露真实邮箱。如果你想换成自己的邮箱，改完再 amend：

```powershell
& $git -C ReadMate -c user.name="你的名字" -c user.email="你的邮箱" commit --amend --reset-author --no-edit
```

## 仓库内容

首次提交包含 27 个文件：

- `app/`：应用本体（`index.html`、`css/`、`js/` 七个脚本、`sw.js`、`manifest.webmanifest`、`icons/`、`updates/manifest.json`）
- `scripts/`：`serve.js`、`smoke.js`、`make-update-manifest.js`、`windows-app.ps1`
- `docs/`：`REQUIREMENTS.md`、`ITERATIONS.md`、`REFERENCES.md`
- 根目录：`README.md`、`HANDOFF.md`、`package.json`、`capacitor.config.json`、`.gitignore`、`.gitattributes`
- `.github/workflows/android-apk.yml`

仓库带了 `.gitignore`（忽略 `node_modules/`、`android/`、`ios/`、`dist/`、`*.keystore`、`*.jks`，以及编辑器生成的 `*.artifact.json`、`.od-frames/`、`.od-skills/`）和 `.gitattributes`（统一 LF，避免 `app/updates/manifest.json` 里的 sha256 在 Windows 与 Linux 上不一致）。

`android/` 不入库 —— 由 Actions 工作流在构建时生成。

## 构建 APK

推到 GitHub 之后：Actions → **Android APK** → Run workflow。产物在本次运行的 Artifacts 里，名字是 `readmate-debug-apk`。

工作流做的事：

1. 检出代码，装 Node 24 与 Temurin JDK 21。
2. `npm ci`。
3. `npx cap doctor`。
4. 仓库里没有 `android/` 时执行 `npx cap add android`。
5. `npx cap sync android`。
6. `cd android && ./gradlew assembleDebug --no-daemon`。
7. 上传 `android/app/build/outputs/apk/debug/*.apk`。

npm 12 默认阻止依赖的 install scripts，如果 `npm ci` 在工作流里失败，先看是不是这个原因。

要发布正式包，还需要自己配签名。Debug APK 不能直接上架。

## 未验证能力

下面这些**本轮没有验证**，不要当成已完成：

| 能力 | 状态 | 说明 |
| --- | --- | --- |
| 微信读书连接器 | 未实测 | 没有真实 API Key。字段映射与分页边界是按文档写的，实际响应可能有出入 |
| 浏览器直连微信读书网关 | 未验证 | 很可能被跨域拦截。兜底是设置里的「代理地址」和粘贴导入 |
| APK 内跨域绕过 | 未验证 | 依赖 `CapacitorHttp.enabled`，真机才能确认 |
| APK 内热更新 | 未验证 | SW 在 `https://localhost` 下的行为、以及 WebView 对 `caches` 的支持都要真机看 |
| APK 内打印 PDF | 未验证 | 走的是浏览器打印，WebView 里不一定可用 |
| 后台定时推送 | 未验证 | 现在是「打开应用时检查今天是否已推」，不是真正的后台定时 |
| 本地每日通知 | 未验证 | 依赖 `@capacitor/local-notifications`，真机才能确认 |
| WebDAV / 自建服务同步 | 未实测 | 没有真实服务端；合并逻辑只跑过单测 |
| 各推送渠道 | 未实测 | 请求格式按各家文档写，没有真实 webhook |
| 大模型接口 | 未实测 | 只验证了请求地址拼装 |
| iOS 壳 | 未实现 | 需要 `npx cap add ios` 与 Xcode |
| 系统桌面小组件 / Apple Watch / 快捷指令 | 未实现 | 需要原生代码，不是 Web 能做的 |
| Windows 桌面壳 | 未实测 | `scripts/windows-app.ps1` 写好了但没跑过 |
| 分享卡片图的中文字体 | 未验证 | 取系统默认字体，不同设备观感会不同 |

## 与 prototype 技能约定的偏离

交付物是真实产品，不是预览原型，所以：

- **没有套手机外壳**。`.od-frames/android.html` 没有使用。应用自己就是响应式的，桌面是侧边栏、手机是底部标签栏。
- 布局原语块内联在 `app/index.html` 的 `<style>` 里，作为第一个规则集（`@layer od-layout`），`app/css/app.css` 跟在后面。

## 后续任务

按优先级：

1. 在 <https://github.com/new> 建空仓库 `TuesCool/ReadMate`，然后 `git push -u origin main`（步骤见「远端仓库」）。
2. 跑一次 Actions，拿到第一个 APK，真机装上。
3. 用真实 API Key 走一遍一键导入，修正字段映射和分页边界。
4. 真机验证热更新、打印 PDF、本地通知。
5. 给浏览器直连失败做更明确的引导。
6. 按 `docs/ITERATIONS.md` 里的 v0.2 / v0.3 / v0.4 计划继续。

## 改动时的注意事项

- **改了 `app/` 下的文件后要重新生成热更新清单**：`npm run manifest`。清单里的 `bytes` 与 `sha256` 不对，热更新会在校验阶段中止。
- **清单不含 `sw.js`**。Service Worker 自身不参与热更新，改它要靠发新包。
- **不要把 `sync.pass`、`sync.token` 写进导出**。`S.exportDoc()` 已经清了，别绕过它。
- **脚本是经典脚本，不是 ES module**。这是为了 `file://` 能直接打开，加载顺序固定为 core → data → export → services → views → views2 → app。
- **示例数据只用公版经典**。不要换成真实书籍的引文。
- **新增视图时注意事件是委托的**：行为写在 `data-act` / `data-input` / `data-change` / `data-form` 上，处理器在 `app.js` 的 `H[...]` 与 `A.form` 里。

## 自建账号服务

ReadMate 不提供服务端，只定义客户端怎么说话。契约在 `docs/REFERENCES.md`：

- `POST {base}/auth/login` → `{ token, user: { name } }`
- `GET / PUT {base}/readmate-sync.json`，带 `Authorization: Bearer <token>`

远端文档结构与 `S.exportDoc()` 一致，必须有 `books` 与 `notes` 两个数组，否则客户端报「远端数据格式不正确」。
