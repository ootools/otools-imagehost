# Third-party notices

本插件为独立仓库，运行时依赖以下开源项目（版本见 `package.json` / `package-lock.json`）：

| 依赖 | 许可 | 用途 |
|---|---|---|
| Vue 3 | MIT | UI 框架 |
| Vite | MIT | 构建工具 |
| TypeScript | Apache-2.0 | 类型检查 |
| otools-plugin-sdk | MIT | 宿主 `invoke` / 外部链接 API |
| @noble/hashes | MIT | SHA-1 / SHA-256 / HMAC 纯 JS 实现 |

开发依赖 `@vitejs/plugin-vue`（MIT）、`vue-tsc`（MIT）、`@types/node`（MIT）。

本插件**不 vendored 任何图床厂商 SDK 代码**，只按下列公开 HTTP API 文档实现请求与签名：

- Catbox API：https://catbox.moe/tools.php
- Uguu API：https://uguu.se/api
- TmpFiles API：https://tmpfiles.org/api
- Temp.sh：https://temp.sh/
- x0.at：https://x0.at/
- Imgur API：https://apidocs.imgur.com/
- SM.MS API：https://doc.sm.ms/
- GitHub REST API（contents）：https://docs.github.com/en/rest/repos/contents
- 阿里云 OSS 签名 V1：https://www.alibabacloud.com/help/oss/developer-reference/signature-v1
- 腾讯云 COS 签名 v5：https://www.tencentcloud.com/document/product/436/7778
- 七牛云上传凭证：https://developer.qiniu.com/kodo/1201/upload-token
- AWS Signature V4：https://docs.aws.amazon.com/AmazonS3/latest/API/sig-v4-authenticating-requests.html

各图床的名称与商标归各自所有者；插件仅提供上传客户端功能，不隶属于任何图床服务。
