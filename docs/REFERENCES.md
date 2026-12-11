# 参考资料与接口契约

只列本轮实际核实过的来源。核实方式：抓取页面或接口元数据，不是凭记忆。

## 微信读书 Skill 网关

- 网关：`POST https://i.weread.qq.com/api/agent/gateway`
- 请求头：`Authorization: Bearer <wrk-xxx>`、`Content-Type: application/json`
- 请求体：平铺 JSON —— `api_name` + 业务参数 + `skill_version`（当前 `1.0.6`）
- 回包：带 `errcode`；`upgrade_info` 是非阻塞的升级提示，不影响本次结果
- 接口清单：`{"api_name": "/_list"}`
- API Key 领取：<https://weread.qq.com/r/weread-skills>
- 官方仓库：<https://github.com/Tencent/WeChatReading>

### 用到的接口

| api_name | 关键参数 | 关键返回 |
| --- | --- | --- |
| `/user/notebooks` | `count`（默认 20，取 100）、`lastSort`、`hasMore` | `books[]`：每项含 `sort`、`noteCount`、`reviewCount`、`markedStatus`，以及 `book{title, author, cover, category, readerLink, deepLink}` |
| `/book/bookmarklist` | `bookId` | `updated[]{bookmarkId, chapterUid, markText, range, colorStyle, createTime}`、`chapters[]`、`book` |
| `/review/list/mine` | `bookid`（**小写**）、`synckey`、`count` | 个人想法列表 |
| `/book/info` | `bookId` | 书籍元信息 |
| `/book/chapterinfo` | `bookId` | 章节目录（用于把 `chapterUid` 映射成章节名） |
| `/book/getprogress` | `bookId` | `book.progress` |
| `/readdata/detail` | `mode` | 阅读统计（`overall` / `monthly`） |
| `/store/search` | `keyword`、`scope`、`context` | 书城搜索 |
| `/shelf/sync` | — | 书架全量 |

### 剪贴板导出格式

微信读书 App「导出笔记 → 复制到剪贴板」的文本结构（据 `mtfront/weread-notion` 的 `weread.py`）：

```
《书名》
◆ 章节名
>> 划线原文
★ 书评
想法>划线
```

- 首行是书名。
- `◆` 后是章节。
- `>>` 后是划线。
- `★` 后是书评。
- `想法>划线` 这一行，首个 `>` 左侧是想法、右侧是划线。
- 需要清理的噪声：`￼`、`[插图]`。

## Booko

- 官网：<https://booko.cc/>
- 导入帮助：<https://booko.cc/docs/import-reading-notes/>

本项目对齐的 Booko 功能：多平台导入、按书整理、卡片式回顾、随机回顾、每日回顾通知、收集箱、合集（多对多）、检索、封面墙与书架（多选 / 批量删除）、笔记编辑与批量删除、分享卡片图、Markdown 导出、跳回原书章节、阅读进度。

Booko 的定位是本地优先、不需注册、iCloud 同步。ReadMate 保持「本地优先 + 不需注册」，但把云同步换成 WebDAV 或自建账号服务，这样 Android 也能用。

**没有对齐**的 Booko 能力：系统桌面小组件、Apple Watch、快捷指令、iCloud 同步。

## Capacitor

核实方式：查 npm dist-tags。

| 包 | 版本 |
| --- | --- |
| `@capacitor/core` | 9.0.0 |
| `@capacitor/android` | 9.1.1 |
| `@capacitor/cli` | 9.x |
| `@capacitor/filesystem` | 9.0.0 |
| `@capacitor/browser` | 9.0.2 |
| `@capacitor/local-notifications` | 9.0.0 |

环境要求与行为：

- Node ≥ 24。
- npm 12 默认阻止依赖的 install scripts（CI 里要留意）。
- Android 工程：AGP 9.4.1 / Gradle 9.8.2 / compileSdk 37 / minSdk 26 / `sourceCompatibility JavaVersion.VERSION_21`。
- Android Studio 2026.1.4 及以上。
- SystemBars 的 `insetsHandling` 默认 `native`，不再注入 `--safe-area-inset-*` CSS 变量，所以安全区用 `env(safe-area-inset-*)`。
- `CapacitorHttp` 已内置于 core，通过 `capacitor.config.json` 的 `plugins.CapacitorHttp.enabled` 开启 —— 这是 APK 内绕过跨域的关键。

文档：

- <https://capacitorjs.com/docs/apis/http>
- <https://capacitorjs.com/docs/getting-started/environment-setup>
- <https://registry.npmjs.org/@capacitor/filesystem>

## 开源实现（参考解析逻辑）

- <https://github.com/zhaohongxuan/obsidian-weread-plugin>
- <https://github.com/gnixner/weread-import>
- <https://github.com/yihong0618/weread2notion>
- <http://xie.io/2021/04/21/微信读书笔记处理.html>
- <https://quotabl.app/guides/my-clippings>（Kindle `My Clippings.txt` 格式）

## 自建账号服务契约

ReadMate 不提供服务端，只定义客户端怎么和服务端说话。实现任何兼容服务即可。

**登录**

```
POST {base}/auth/login
Content-Type: application/json

{ "email": "...", "password": "..." }
```

```json
{ "token": "...", "user": { "name": "..." } }
```

客户端校验：响应里必须有 `token`，否则报「登录响应里没有 token」。

**同步**

```
GET {base}/readmate-sync.json
Authorization: Bearer <token>
```

返回 ReadMate 状态文档（与本地 `S.exportDoc()` 同结构），远端不存在时返回 404。

```
PUT {base}/readmate-sync.json
Authorization: Bearer <token>
Content-Type: application/json

{ ...状态文档... }
```

**合并规则**：按笔记 id 合并；同 id 取 `updatedAt` 较新者；只在一侧存在的保留。合并不产生重复，不丢数据。

**安全约定**：`sync.pass` 与 `sync.token` 不写进导出的备份文件。

## WebDAV 约定

- 地址直接填到文件，例如 `https://dav.example.com/readmate-sync.json`。
- 认证用 HTTP Basic。
- 探测：先 `GET`；404 视为空远端；2xx 视为已有数据。
- 写入：`PUT` 整个 JSON。
- 账号密码只存在本机。

## 推送渠道契约

所有渠道的正文都是 `title + "\n\n" + body`。发送后检查 HTTP 状态码（401 / 403 报「推送地址或密钥无效」），并尽量解析响应里的 `errcode` / `code` / `StatusCode`，非 0 即视为失败。

| 渠道 | 请求 |
| --- | --- |
| 通用 Webhook（默认） | `POST <url>`，body `{"app":"ReadMate","title":"...","body":"...","sentAt":"<ISO>"}`；填了签名密钥时附带请求头 `X-ReadMate-Token: <key>` |
| 企业微信机器人 | `POST <url>`，body `{"msgtype":"text","text":{"content":"..."}}` |
| 飞书机器人 | `POST <url>`，body `{"msg_type":"text","content":{"text":"..."}}` |
| 钉钉机器人 | `POST <url>`，body `{"msgtype":"text","text":{"content":"..."}}` |
| Bark | `POST {url 或 https://api.day.app}/push`，body `{"device_key":"<key>","title":"...","body":"...","group":"ReadMate"}` |
| Server酱 | `POST {url 或 https://sctapi.ftqq.com}/{SendKey}.send`，`application/x-www-form-urlencoded`，字段 `title`、`desp` |

另有**本地每日通知**：不联网，用 `@capacitor/local-notifications` 排程，不依赖上面任何渠道。

## 大模型约定

OpenAI 兼容的 `/chat/completions`：

```
POST {base}/chat/completions
Authorization: Bearer <key>
Content-Type: application/json

{ "model": "...", "temperature": 0.7, "messages": [{ "role": "...", "content": "..." }] }
```

响应取 `choices[0].message.content`。

## 热更新清单格式

`app/updates/manifest.json`：

```json
{
  "version": "0.1.0",
  "releasedAt": "2026-12-11T11:18:30.181Z",
  "notes": ["..."],
  "files": [
    { "path": "index.html", "bytes": 1234, "sha256": "..." }
  ]
}
```

- 清单**不含** `sw.js` —— Service Worker 自身不参与热更新。
- 应用时逐文件校验 `bytes` 与 `sha256`，任一不符即中止，不写入缓存，所以不会留下半更新状态。
- 校验通过后写入 `readmate-app` 缓存，并在 `readmate-meta` 里记下已装版本，然后重载。
- 缓存优先：命中缓存直接返回，不走网络。
- `/updates/` 与 `sw.js` 恒走网络。

由 `npm run manifest` 生成。
