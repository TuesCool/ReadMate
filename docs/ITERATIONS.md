# 迭代记录

## v0.1.0 — 首个可用版本

### 做了什么

从零搭出完整应用，仓库名 `ReadMate`。

**基础**

- 纯静态 Web，经典脚本（非 ES module），`file://` 可直接打开；全局命名空间 `window.RM`。
- 单份状态对象存 IndexedDB（库 `readmate`），不可用时回退 localStorage，再不行用内存；500ms 防抖保存。
- 根节点事件委托，行为用 `data-act` / `data-input` / `data-change` / `data-form` 声明，不在模板里写内联脚本。
- Hash 路由：书库、回顾、收集箱、检索、设置、统计、导出，外加书籍详情与合集详情两个子路由。

**导入**

- 微信读书 Skill 网关客户端（`POST https://i.weread.qq.com/api/agent/gateway`，Bearer 认证，平铺 JSON 请求体）。
- 导入管线：笔记本列表 → 逐本拉划线 → 逐本拉想法 → 可选书架 → 封面缓存。
- 三套解析器：微信读书导出格式、Kindle `My Clippings.txt`、通用 Markdown / 纯文本；`detect` 自动判别。
- 自动排版：中西文之间补空格、标点规整、清除 `￼` 与 `[插图]`。

**整理与回顾**

- 封面墙 / 列表双视图，三种排序，多选批量删除、归类、导出。
- 书籍详情按章节分组；笔记可编辑、删除、星标、归集。
- 回顾卡片：翻页、随机、范围切换、样式可调。
- 收集箱、合集（多对多）、全局检索（带最近搜索与范围切换）、统计。

**导出**

- Markdown、纯文本、HTML、打印 PDF、JSON 备份。
- 自写 store-only ZIP + CRC32 生成 EPUB（含 `mimetype` 首位、`container.xml`、`content.opf`、`nav.xhtml`、章节锚点）。
- Canvas 渲染分享卡片图。

**服务**

- 云同步：WebDAV（Basic）与自建账号服务（Bearer），按笔记 id 合并。
- 推送：企业微信、飞书、钉钉、Bark、Server酱、自定义 Webhook，加本地每日通知。
- 大模型：OpenAI 兼容 `/chat/completions`，整书提炼、单条解读、文本润色、连接测试。
- 热更新：Service Worker 缓存优先 + `updates/manifest.json` 逐文件校验字节数与 SHA-256，整包替换后重载。
- 账号：微信读书 API Key 校验、自建服务登录、WebDAV 连接。

**界面**

- 设计令牌：中性冷白底、墨色文字、单一深青绿强调色；界面无衬线、书摘正文衬线；深色模式单独配色。
- 桌面侧边栏 + 手机底部标签栏；对话框统一用原生 `<dialog>`。
- 示例数据用公版经典（《论语》《道德经》《庄子》《孙子兵法》《诗经》），标记 `sample: true`，界面显示「示例数据」并可一键清除。

**工程**

- `scripts/smoke.js`：零依赖冒烟测试。
- `scripts/serve.js`：零依赖静态服务器。
- `scripts/make-update-manifest.js`：生成热更新清单。
- `scripts/windows-app.ps1`：Windows 桌面启动器。
- `.github/workflows/android-apk.yml`：云端构建 Debug APK。

### 验证结果

| 项目 | 结果 |
| --- | --- |
| 语法校验（7 个应用 JS + `sw.js` + 3 个脚本） | 全部通过 |
| `npm run smoke` | 47 通过，0 失败 |
| EPUB 结构 | zip 签名 `504b` 正确、`mimetype` 为首个条目、章节锚点 `id="ch0"` 存在、`nav.xhtml` 与 `content.opf` 齐备 |
| 导出备份不含密钥 | `sync.pass`、`sync.token` 已清空 |

冒烟测试覆盖：解析器 4 项、导入 3 项、视图 12 项、对话框 12 项、导出 7 项、服务 5 项、仓库 4 项，合计 47 项。

### 本轮修掉的问题

| 问题 | 表现 | 修法 |
| --- | --- | --- |
| EPUB 章节锚点 | 有一段死代码做了一次多余替换，`anchorIndex` 的赋值位置也不对 | 删掉冗余替换，把 `anchorIndex` 挪到实际使用处 |
| 封面选中态样式不生效 | CSS 写的是 `.tile[aria-selected]`，视图输出的是 `data-selected` | 统一为 `data-selected` |
| 检索页「清空」按钮时隐时现 | 只在有输入时才渲染 | 始终渲染；输入框加 `data-change="q-commit"` 提交最近搜索 |
| 导出中心的「含想法」开关 | 用了 `data-input`，不会触发 change | 改为 `data-change="exp-thoughts"` |
| 设置页账号名可能报错 | 直接读 `account.name`，未防御 `account` 为空 | 加防御 |
| 启动时存储标签 | `app.storageLabel` 在某些回退路径下未定义 | 加防御 |
| 主题切换 | 改了设置但没调 `applyTheme` | 切换时直接调用 `applyTheme` |
| 卡片对话框 | 打开后 `spec.note` 为空，切背景时重绘拿不到笔记 | 打开前把笔记挂到 `spec.note` |
| 启动时持久化判断 | 读的是错误的字段 | 改用 `S.persistKind === 'memory'` |
| 备份导出泄漏密钥 | `exportDoc()` 只清了微信读书 Key | 同时清空 `sync.pass` 与 `sync.token` |
| Promise 拒绝无人接 | 同步、推送、大模型、热更新、复制、保存等 12 处 fire-and-forget 调用没有拒绝处理，失败时静默 | 统一加 `fail` 提示；表单提交改为接住返回的 Promise；文件读取的空指针一并防住 |
| 热更新地址解析 | 清单里的相对路径在子目录部署时解析错 | 用 `new URL(base + path, location.href)` 解析绝对地址 |

### 上线与首个 APK

仓库建在 <https://github.com/TuesCool/ReadMate>（Public）。首次推送触发的工作流**失败**了：

| 问题 | 表现 | 修法 |
| --- | --- | --- |
| npm 缓存找不到锁文件 | `actions/setup-node` 配了 `cache: npm`，仓库里没有 `package-lock.json`，7 秒就失败 | 去掉 `cache: npm`，`npm ci` 改成 `npm install --no-audit --no-fund` |
| 动作运行在已弃用的 Node 20 | runner 警告 `checkout@v4`、`setup-node@v4` 被迫跑在 Node 24 上 | 升到 `checkout@v5`、`setup-node@v5`、`setup-java@v5`、`upload-artifact@v6` |

第二次运行成功（约 2 分 10 秒），产出 debug APK（4.68 MB，10 个 dex）。

### 正式签名与 v0.1.0 发布

debug 包不能上架，改成正式签名流水线：

- 本机用 OpenSSL 3.5.9 生成 PKCS#12 密钥库：RSA-4096、有效期 30 年（2026 → 2056）、别名 `readmate`、证书主体 `CN=ReadMate, OU=Mobile, O=TuesCool, C=CN`。
- 口令用 `openssl rand -hex 32` 生成。第一次用 `[RandomNumberGenerator]::Fill` 生成，但 PowerShell 5.1 没有这个方法，口令静默退化成 32 个重复字符 —— 已废弃重做。
- 密钥库与口令以 `RELEASE_KEYSTORE_B64` / `RELEASE_KEYSTORE_PASS` 存进仓库密钥；`keystore/` 目录加进 `.gitignore`，不入库。
- 工作流改成 `assembleRelease` → `apksigner sign`（V1+V2+V3）→ `apksigner verify --print-certs` → 打 `v*` 标签时自动建 GitHub Release。

打 `v0.1.0` 标签后构建成功（1 分 52 秒），发布 <https://github.com/TuesCool/ReadMate/releases/tag/v0.1.0>，产物 `ReadMate-v0.1.0.apk`（1.24 MB，1 个 dex）。

核对结果：469 个条目，`AndroidManifest.xml` / `classes.dex` / `resources.arsc` 齐全，`assets/public/` 下 15 个 web 资源完整（热更新清单要求的 11 个文件一个不缺），签名证书指纹 SHA-256 `7491f364b4848095cc1603f5534a1bcb7929cf63865c419f32448746efb479fe`，与 CI 打印的一致。

### 已知问题

见 `HANDOFF.md` 的「未验证能力」一节。最要紧的三条：

1. APK 没有在真机上装过 —— 已核对包结构、签名与资源完整性。
2. 微信读书连接器没有用真实 API Key 实测。
3. 浏览器直连微信读书网关可能被跨域拦截。

## 后续迭代计划

### v0.2 — 真机验证与构建闭环

- 把 APK 装到真机，确认能启动、界面正常、导入流程能走通。
- 用真实 API Key 走一遍一键导入，修正字段映射与分页边界。
- 真机验证热更新、打印 PDF、本地通知。
- 给浏览器直连失败的情况做更明确的引导（当前只有代理地址与粘贴导入两条路）。

### v0.3 — 平台扩展

- iOS 壳（`npx cap add ios`）。
- 系统桌面小组件：把「每日回顾」做成长按图标可见的快捷入口。
- 更多阅读平台直连：豆瓣阅读、掌阅、Kindle 同步。
- 全文索引升级：笔记量过万后改用 IndexedDB 索引而不是全量扫描。

### v0.4 — 体验打磨

- 回顾页的翻页手势。
- 卡片图模板市场（多套排版）。
- 书籍详情的阅读进度曲线。
