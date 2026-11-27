# 图床 · ImageHost

OTools 的独立图床插件（独立仓库，与宿主 `OTools` 仓平级）。拖入图片或粘贴截图，选一个图床，复制链接。

## 能力

- **免费图床（免配置）**：Catbox / Litterbox、Uguu、TmpFiles、Temp.sh、x0.at。
- **免费图床（需免费令牌）**：Imgur（Client-ID）、SM.MS（API Token）、GitHub 图床（PAT + 仓库，jsDelivr 加速）。
- **自建对象存储**：阿里云 OSS（SigV1）、腾讯云 COS（v5 签名）、七牛云（上传凭证）、AWS S3 及 S3 兼容服务（R2 / MinIO 等，SigV4，支持 path-style）。
- 上传前压缩为 WebP（最大边 / 质量可调）、文件名规则（`{name}-{yyyyMMddHHmmss}` 等）、URL / Markdown / HTML / BBCode 四种链接格式、本地历史与搜索。

不提供删除远端文件、账号体系或云端文件管理。

## 快速开始

1. 在 OTools 插件市场安装「图床」，或开发模式下用 `npm run dev`（端口 6584）打开。
2. 顶部选择图床；匿名图床直接可用，令牌图床先在 ⚙ 设置中填凭据。
3. 拖入图片 / 粘贴剪贴板截图 / 点击选择文件 → 自动上传 → 右侧复制所需格式的链接。图片可拖到面板**任意位置**（会出现「松开即可上传」遮罩），也可多张一次拖入。

开发预览可加 `?mock=1` 使用模拟响应；`?mock=1&fail=catbox` 可模拟失败提示。

## 配置说明

| 图床 | 必填项 |
|---|---|
| Imgur | Imgur 应用 Client ID |
| SM.MS | 账号生成的 API Token（若服务端要求 Bearer，勾选设置中的 Bearer 开关） |
| GitHub | PAT（`repo` 权限）+ 仓库所有者 + 仓库名；分支默认 `main`，默认用 jsDelivr 链接 |
| 阿里云 OSS | AccessKeyId / SecretKey、Bucket、Endpoint（如 `oss-cn-hangzhou.aliyuncs.com`）；可选访问域名与路径前缀 |
| 腾讯云 COS | SecretId / SecretKey、Bucket、Region；可选 Endpoint / 域名 / 前缀 |
| 七牛云 | AccessKey / SecretKey、Bucket、绑定加速域名；上传域名留空用 `upload.qiniup.com` |
| S3 兼容 | AccessKey / SecretKey、Bucket、Region、Endpoint；R2 可用 `auto` 地域，MinIO 勾 path-style 并填 `localhost:9000` |

> 密钥只保存在本机 localStorage，界面掩码显示；设置页「清空全部密钥」（需二次确认）可一次移除。不要在多用户设备上保存密钥。

## 隐私与网络

- 网络请求按优先级尝试三条通道：宿主 `otools_host_http_send`（`window.otools.invoke`，支持系统代理）→ 直连 Tauri `invokeTauri`（兼容老宿主 apiVersion<2）→ 浏览器 `fetch`（纯预览/有 CORS 的图床兜底）；全失败时按真实原因归类并显示每一条通道的失败详情。
- 哈希/HMAC 使用纯 JS 实现，不依赖 WebCrypto；不使用任何厂商 SDK，不上传除目标图床以外的任何服务。

## 开发

```bash
npm ci
npm run dev          # http://127.0.0.1:6584
npm run test:src     # 逻辑单测（签名/ multipart / 链接 / 配置 / provider）
npm test             # 发布脚本回归测试
npm run typecheck
npm run build
npm run pack         # dist-pack/otools-imagehost-0.1.4.oplg + SHA256SUMS + meta.json
npm run preview      # 静态托管 dist/（6585）
npm run market:preflight
```

签名正确性用 `node:crypto` 独立参考实现交叉校验；真实上传与签名被服务端接受属于手工验证，记录见 `docs/VERIFICATION.md`。

## 发布

仓库需先配三件套：`release` environment、`XYCLOUD_PAT` secret、仓库变量 `OTOOLS_PUBLISH_MARKET=true`。推送轻量标签 `v0.1.4` 触发 `release-plugin.yml`，单合包 `.oplg`（`packageMode=0`）上传 Release 并上架；不要移动已发布过的标签。

## 排错

- **「宿主 HTTP 通道不可用」**：确认 OTools ≥ 0.9.0；DEV 浏览器预览会回退 `fetch`，遇 CORS 属预期。
- **Catbox 上传失败**：该站近期可能临时关闭匿名上传，换用 Litterbox / Uguu / x0.at。
- **`SignatureDoesNotMatch`**：核对 Endpoint/Region、Bucket、对象前缀与域名；MinIO/R2 切 path-style；签名只签 `host`，端口要写进 Endpoint。
- **WebP 未生效**：个别 webview 不支持 canvas WebP 编码，插件会提示并退回原图。
- **文件过大**：单图硬上限 20MB（base64 IPC 限制），可调小压缩后的最大边。

规格见 `docs/SPEC.md`，第三方声明见 `THIRD_PARTY_NOTICES.md`。
