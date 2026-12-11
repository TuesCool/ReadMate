# ReadMate

把微信读书的划线与想法整理成一本书：一键导入、按 Booko 风格自动排版、卡片式回顾、多格式导出。

纯静态 Web 应用，用 Capacitor 封装成 Android APK。数据全部存在本机，不注册也能用。

仓库地址：<https://github.com/TuesCool/ReadMate>

**下载安装**：<https://github.com/TuesCool/ReadMate/releases/latest>（正式签名 APK）

```bash
git clone https://github.com/TuesCool/ReadMate.git
cd ReadMate
```

## 功能

| 能力 | 说明 |
| --- | --- |
| 一键导入 | 填入微信读书 API Key 后拉取全部笔记本、划线、想法、阅读进度；可选连书架一起导入 |
| 粘贴导入 | 微信读书 App「导出笔记 → 复制到剪贴板」的原文直接粘贴，自动识别书名 / 章节 / 划线 / 想法 |
| 文件导入 | Kindle `My Clippings.txt`、通用 Markdown / 纯文本 |
| 自动排版 | 中英文混排自动补空格、全半角标点规整、清除 `￼` 与 `[插图]` |
| 书库 | 封面墙与列表两种视图，可按最近更新 / 书名 / 笔记数排序，支持多选批量操作 |
| 书籍详情 | 按章节分组展示划线与想法，编辑、删除、星标、批量归类、单本导出 |
| 回顾 | 卡片式翻页、随机回顾、按书 / 全局 / 星标切换范围，可换背景、字体、对齐 |
| 收集箱 | 未归书的随手记，落进收集箱后随时归书 |
| 合集 | 多对多的笔记分组，可重命名、删除 |
| 检索 | 全局搜索书名、作者、章节、划线、想法，带最近搜索与范围切换 |
| 统计 | 阅读时长与笔记数量的总览、月度分布（需 API Key 联网拉取） |
| 导出 | Markdown、纯文本、HTML、打印 PDF、JSON 备份、EPUB、分享卡片图（PNG） |
| 云同步 | WebDAV 或自建账号服务，按笔记 id 合并，不覆盖 |
| 推送 | 企业微信 / 飞书 / 钉钉 / Bark / Server酱 / 自定义 Webhook，以及本地每日通知 |
| 大模型 | OpenAI 兼容接口，支持整书提炼、单条解读、文本润色 |
| 热更新 | Service Worker 缓存优先；`updates/manifest.json` 逐文件校验字节数与 SHA-256 后整包替换并重载 |
| 外观 | 浅色 / 深色 / 跟随系统，响应式适配手机与桌面 |

## 目录

```
ReadMate/
├─ app/                     应用本体（webDir，可直接静态托管）
│  ├─ index.html            入口
│  ├─ css/app.css           设计令牌与全部界面样式
│  ├─ js/core.js            工具、存储、状态仓库、检索
│  ├─ js/data.js            网络、微信读书网关、封面、解析器、导入管线、示例数据
│  ├─ js/export.js          Markdown / HTML / TXT / JSON / EPUB / ZIP / 卡片图 / 打印
│  ├─ js/services.js        云同步与账号、推送、大模型、热更新
│  ├─ js/views.js           视图 HTML
│  ├─ js/views2.js          设置、统计、导出中心与全部对话框
│  ├─ js/app.js             路由、渲染、事件委托、操作处理器、启动
│  ├─ sw.js                 Service Worker
│  ├─ manifest.webmanifest  PWA 清单
│  ├─ icons/icon.svg        图标
│  └─ updates/manifest.json 热更新清单
├─ scripts/
│  ├─ serve.js              零依赖本地静态服务器
│  ├─ smoke.js              冒烟测试（Node，零依赖）
│  ├─ make-update-manifest.js 生成热更新清单
│  └─ windows-app.ps1       Windows 桌面启动器
├─ docs/
│  ├─ REQUIREMENTS.md       需求
│  ├─ ITERATIONS.md         迭代记录
│  └─ REFERENCES.md         参考资料与接口契约
├─ .github/workflows/android-apk.yml  云端构建 APK
├─ capacitor.config.json
├─ package.json
└─ HANDOFF.md               交接说明
```

## 运行

应用是经典脚本（非 ES module），没有构建步骤。

**直接打开**：双击 `app/index.html`。功能完整可用，但 `file://` 下 Service Worker 不会注册，所以没有离线缓存和热更新。

**本地服务器**（推荐，需要 Node ≥ 24）：

```bash
npm run serve        # http://127.0.0.1:5173
```

**Windows 桌面窗口**：

```powershell
powershell -ExecutionPolicy Bypass -File scripts\windows-app.ps1
```

有 Node 时走本地服务器并用 Edge 的 `--app` 模式开成独立窗口；没有 Node 时退回 `file://`。

## 构建 APK

**直接下载安装**：<https://github.com/TuesCool/ReadMate/releases/latest>

APK 由 GitHub Actions 构建并用正式密钥签名。本仓库不提交 `android/` 目录：

1. 推 `main` 分支会自动构建，产物在本次运行的 Artifacts 里：`readmate-release-apk`。
2. 打 `v*` 标签会额外创建 GitHub Release，把签好名的 APK 挂上去。

工作流做的事：`npm install` → `npx cap doctor` → 缺少 `android/` 时 `npx cap add android` → `npx cap sync android` → `./gradlew assembleRelease --no-daemon` → `apksigner sign`（V1+V2+V3）→ `apksigner verify` → 上传。

签名密钥存在仓库密钥 `RELEASE_KEYSTORE_B64` / `RELEASE_KEYSTORE_PASS` 里，`keystore/` 目录被 `.gitignore` 挡住、不入库。**密钥丢了就无法给已安装的用户推送更新，请另外备份。**

需要的环境：Node 24、Temurin JDK 21。Capacitor 9 的 Android 工程用 AGP 9.4.1 / Gradle 9.8.2 / compileSdk 37 / minSdk 26。

本地构建（需要本机装好 JDK 21 与 Android SDK，且要自己准备签名密钥）：

```bash
npm install
npx cap add android      # 首次
npx cap sync android
cd android && ./gradlew assembleRelease
```

## 测试

```bash
npm run smoke           # 47 项：解析器、导入、视图、对话框、导出、服务、仓库
```

测试是零依赖的 Node 脚本，在 `scripts/smoke.js` 里用最小 DOM 桩加载 `app/js/*.js`，不需要浏览器。

改动 `app/` 下的文件后重新生成热更新清单：

```bash
npm run manifest
```

## 配置

全部配置在应用内「设置」页，写入本机存储：

- **微信读书**：API Key（在 <https://weread.qq.com/r/weread-skills> 领取）。浏览器直连可能被跨域拦截，此时可填「代理地址」，或改用粘贴导入。
- **云同步**：选 WebDAV 或自建账号服务，填地址与凭据。
- **推送**：选渠道并填 Webhook / 密钥。
- **大模型**：接口地址、API Key、模型名、温度。

导出备份时，`sync.pass` 与 `sync.token` 会被清空，不会写进备份文件。

## 已知限制

- APK 是正式签名，可以直接安装，但**还没有在真机上装过**，目前只核对了包结构、签名与资源完整性。
- 微信读书连接器没有用真实 API Key 实测过。
- 浏览器里直连微信读书网关可能因跨域失败；APK 内走 CapacitorHttp 不受此限。
- iOS 壳、系统桌面小组件、Apple Watch、快捷指令均未实现。
- APK 内的热更新、打印 PDF、后台定时推送未在真机验证。
- 分享卡片图依赖 Canvas，中文字体取系统默认字体，不同设备观感会有差异。

详见 `HANDOFF.md`。
