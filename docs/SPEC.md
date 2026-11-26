# ImageHost 规格

## 目标 / 非目标

目标：在 OTools 宿主面板内完成「选图 → 上传 → 复制链接」闭环，覆盖三类后端：

1. 匿名免费图床（打开即用）；
2. 需要免费令牌的图床（Imgur / SM.MS / GitHub）；
3. 用户自己的对象存储（阿里云 OSS / 腾讯云 COS / 七牛云 / AWS S3 及 S3 兼容服务）。

非目标：删除远端文件、账号体系、并行上传队列、云端文件管理、OCR / 水印、插件间共享图床配置。

## 架构

```
src/
├── App.vue                 面板布局、串行上传队列、历史/结果编排
├── types.ts                统一类型（ProviderDescriptor / UploadContext / UploadError）
├── compression.ts          File → PreparedFile（canvas 缩放 / WebP / 改名）
├── filename.ts             {name}{ext}{yyyy}…{hash6}{index} 规则
├── multipart.ts            手工构造 multipart/form-data 字节体
├── transport.ts            otools_host_http_send / DEV fetch / mock
├── upload.ts               单文件上传编排 + 20MB IPC 上限
├── linker.ts               URL / Markdown / HTML / BBCode
├── config.ts history.ts    localStorage schema v1（注入 Storage 便于测试）
├── providers/
│   ├── free.ts token.ts custom.ts   数据驱动 descriptor（prepare / extract）
│   ├── common.ts            multipart / JSON / URL 校验助手
│   └── index.ts            注册表、开关与上传前校验
├── signers/
│   ├── crypto.ts           基于 @noble/hashes 的 SHA1/SHA256/HMAC/base64
│   └── oss/cos/qiniu/s3.ts 四套签名
└── mock/data.ts            ?mock=1 的离线响应（?fail=<provider> 注入失败）
```

新增一个图床 = 一个 `ProviderDescriptor` 对象 + 2 条 i18n；只有需要签名的新存储才增加 signer。

## Provider 矩阵（核验日期 2026-11-26）

| id | 认证 | 上传请求 | 响应 / 直链 | 限制 | 备注 |
|---|---|---|---|---|---|
| catbox | 可选 userhash | POST `catbox.moe/user/api.php`，`reqtype=fileupload` + `fileToUpload` | 纯文本 URL | 200MB，永久 | 近期有匿名上传临时关闭公告；非 URL 响应映射 `hint.catboxDisabled` |
| litterbox | 可选 userhash | POST `litterbox.catbox.moe/resources/internals/api.php`，`time` | 纯文本 URL | 200MB，1h/12h/24h/72h | |
| uguu | 无 | POST `uguu.se/upload`，`files[]` | JSON `files[0].url` | 128MiB，3h | |
| tmpfiles | 无 | POST `tmpfiles.org/api/v1/upload`，`file` + `expire` | JSON `data.url`，改写为 `/dl/` 直链 | 100MB，60–172800s | |
| tempsh | 无 | POST `temp.sh/upload`，`file` | 纯文本 URL | 3 天 | |
| x0at | 无 | POST `x0.at/`，`file` + `keep_name` | 纯文本 URL | ≤1GiB，按大小 3–100 天 | 0x0.st 的可用替代 |
| imgur | Client-ID | POST `api.imgur.com/3/image`，`image` | JSON `data.link` | 10MB | |
| smms | Token | POST `sm.ms/api/v2/upload`，`smfile` + `format=json` | JSON `data.url` | 10MB | 重复图 `success:false` 但 URL 有效，先取 URL |
| github | PAT | PUT `api.github.com/repos/{owner}/{repo}/contents/{path}`（JSON base64） | jsDelivr / raw | 100MB | 路径 `yyyy/MM/{name}` |
| oss | AK/SK | PUT `https://{bucket}.{endpoint}/{key}` | 自定义 domain 或默认桶域名 | 5GB | SigV1 |
| cos | SecretId/Key | PUT `https://{bucket}.cos.{region}.myqcloud.com/{key}` | 同上 | 5GB | 签名 v5，只签 host |
| qiniu | AK/SK | POST `upload.qiniup.com`，multipart `token`+`key`+`file` | `domain/{key}` | 5GB | 上传凭证 HMAC-SHA1 |
| s3 | AK/SK(/SessionToken) | PUT virtual-hosted 或 path-style | 自定义 domain 或桶域名 | 5GB | SigV4 |

> 免费图床可用性随时变化：插件逐家校验响应体是否为合法 URL，并在 SPEC 中标注核验日期；失败时提示换用备选，而不是笼统报错。

## 签名模板

- **OSS V1**：`stringToSign = PUT\n\n{Content-Type}\n{Date}\n/{bucket}/{key}`；`Authorization = OSS {AK}:{base64(HMAC-SHA1(SK, sts))}`；Date 为 RFC1123 GMT。
- **COS**：`keyTime = start;end`；`signKey = hex(HMAC-SHA1(SK, keyTime))`；`httpString = put\n/{key}\n\n{host}\n`；`sts = sha1\n{keyTime}\n{hex(SHA1(httpString))}\n`；`sig = hex(HMAC-SHA1(signKey, sts))`；`q-header-list=host`。
- **七牛**：`policy = base64url({"scope":bucket,"deadline":now+3600})`；`token = AK:hex(HMAC-SHA1(SK, policy)):policy`。
- **S3 SigV4**：`payloadHash = hex(SHA256(bytes))`；canonical headers = `host / x-amz-content-sha256 / x-amz-date`（+ session token）按字典序；`sts = AWS4-HMAC-SHA256\n{amzDate}\n{date}/{region}/s3/aws4_request\n{hex(SHA256(canonicalRequest))}`；签名密钥链 `AWS4{SK}` → date → region → s3 → aws4_request。

宿主 HTTP 从 URL 派生 Host 头，插件不得发送自定义 Host；COS/S3 签名使用的 `host` 严格取 `new URL(url).host`。对象 key 只允许安全 ASCII（文件名规则已清洗）。

## 数据流

```
File → prepareFile（可选缩放/WebP + 改名）→ checkProvider（开关/凭据/大小）
     → descriptor.prepare（multipart 或签名 PUT）→ transport.send
     → descriptor.extract（URL/JSON/直链改写）→ 结果链接 + localStorage 历史
```

生产环境必须走宿主 `otools_host_http_send`（`body_type:'binary'`，body 为标准 base64）；DEV 下 invoke 失败才回退 `fetch`，因多数图床无 CORS 头。单图硬上限 20MB（base64 IPC 约 27MB）。

## 本地存储 schema

- `otools:imagehost:config:v1`：`{schemaVersion:1, enabled, defaultProvider, credentials, fields, settings}`。
- `otools:imagehost:history:v1`：`HistoryEntry[]`（只存 URL 与元数据，不存图片字节）。
- 主题/语言键沿用宿主通用键：`otools:theme-mode`、`otools:theme-accent`、`otools:locale`。

文件名 token：`{name} {ext} {yyyy} {MM} {dd} {HH} {mm} {ss} {yyyyMMddHHmmss} {hash6} {index}`。

## 错误分类

`network / http / parse / config / disabled / too_large / unsupported / host_http_unavailable`，每类对应 i18n `error.*`；图床特有提示走 `hint.*`（如 `hint.catboxDisabled`、`hint.compressFallback`）。

## 安全模型

- 令牌 / AK / SK 只保存在本机 localStorage，界面掩码、不进日志、不进历史；设置页可一键清空。
- 哈希/HMAC 使用 `@noble/hashes` 纯 JS 实现，不依赖 WebCrypto（插件自定义协议 URL 的 secure-context 不确定）。
- 不使用任何图床厂商 SDK；只按公开 HTTP API 发请求。

## 验证矩阵

| 项目 | 自动化 | 手工 |
|---|---|---|
| SHA1/SHA256/HMAC 向量、base64 | ✅ node:crypto 交叉校验 | |
| OSS/COS/七牛/S3 签名 | ✅ 独立参考实现交叉校验 | ✅ 真实密钥小文件上传 |
| multipart 字节、链接格式、文件名、历史/配置、provider.extract | ✅ | |
| 打包完整性（加固 verify） | ✅ | |
| 免费图床真实上传、限流、可用性 | | ✅ 记录到 VERIFICATION.md |
| webview 粘贴/拖拽、WebP 编码、base64 IPC 体积 | | ✅ |

## 参考项目（仅调研，不复制代码）

- `joeyliu6/PicNexus`（Tauri 2 + Vue 3，Apache-2.0）：能力矩阵最接近，采用工厂+策略上传器、SQLite 历史、AES-GCM+Keyring。
- `imsheet/imsheet`（Tauri + Vue 3，COS 无服务端）、`amiaoapp/PicLite`（Tauri 2 + Rust，WebDAV/S3/R2/OSS）、`codexu/note-gen`（Tauri 笔记 + GitHub 图床）、`Sjj1024/s-hub`（Tauri 模板）。
