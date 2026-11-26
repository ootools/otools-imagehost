# 验证记录

本文件记录**无法离线自动化**的项目；自动化结果见 `npm run test:src` / `npm test` / `npm run pack` 的输出。

## 已完成（2026-11-26）

- 42 项源码单测通过：HMAC/SHA 向量、OSS/COS/七牛/S3 签名与 `node:crypto` 参考实现交叉校验、multipart 字节、链接格式、文件名规则、配置/历史、13 个 provider 的 extract、mock 响应。
- 19 项发布脚本测试通过（含加固 verify 的重复键 / 大小写别名端到端用例）。
- `npm run build`（vue-tsc + vite）通过。
- 打包与加固校验通过：`dist-pack/otools-imagehost-0.1.0.oplg`（6 条目，60KB），SHA256SUMS 匹配，包内 manifest 与目录一致，无 `devUrl`/`quickDev`。

## 待手工验证（需在真实宿主 / 真实账号下执行）

| 项目 | 步骤 | 期望 |
|---|---|---|
| webview 粘贴截图 | 宿主打开插件，复制一张图片后 ⌘V | 自动进入上传队列 |
| 拖拽上传 | 从 Finder 拖图片到面板 | 自动进入上传队列 |
| WebP 压缩 | 拖入 >2048px PNG，默认设置上传 | 上传文件体积明显变小；若不支持出现 `hint.compressFallback` |
| 宿主 HTTP | 断开代理/开启系统代理各测一次 | 请求走宿主通道，代理设置生效 |
| 免费图床真实上传 | 依次选 catbox / litterbox / uguu / tmpfiles / temp.sh / x0.at 各传一张 | 返回可访问直链；catbox 若停传出现明确提示 |
| Imgur / SM.MS / GitHub | 填各自免费凭据后上传 | 返回直链；SM.MS 重复图仍能拿到 URL |
| 阿里云 OSS | 填 AK/SK/Bucket/Endpoint，传一张 | PUT 200，公网域名可访问 |
| 腾讯云 COS | 填 SecretId/Key/Bucket/Region，传一张 | PUT 200，域名可访问；无 `SignatureDoesNotMatch` |
| 七牛云 | 填 AK/SK/Bucket/域名，传一张 | 返回 200，JSON key 对应直链可访问 |
| AWS S3 / R2 / MinIO | 填 AK/SK/Bucket/Region/Endpoint，AWS 用 virtual-hosted、R2/MinIO 用 path-style | PUT 200，签名被接受 |
| 明暗主题 / 强调色 | 切换宿主主题与强调色 | 插件配色跟随 |
| 历史 / 复制 | 多次上传后搜索、复制、清空 | 链接可粘贴使用，历史上限生效 |

## 已知外部风险

- 免费图床可能因滥用临时关闭匿名上传或调整字段；每个 provider 的 `extract` 都有 URL 校验，失败提示指向备选服务。
- 0x0.st 已公告暂停上传，未接入。
- 大图经 base64 JSON 通过 Tauri IPC，实测上限需在本机确认；当前硬上限 20MB。
- webview 对 `canvas.toBlob('image/webp')` 的支持因平台而异；失败自动回退原图。
