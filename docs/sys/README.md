# BTC / ETH 信号建议系统文档包

本目录用于沉淀当前项目的可执行文档，范围以“BTC / ETH 信号建议、裁决、推送、复盘、知识沉淀”为主。

当前约束：
- 不做半自动下单执行
- 不做回测框架
- 不做 JWT 用户体系
- 当前仅支持 BTC / ETH

文档索引：
- [01-系统总览.md](01-系统总览.md)
- [02-完整使用文档.md](02-完整使用文档.md)
- [03-测试与验收文档.md](03-测试与验收文档.md)
- [04-系统架构图.md](04-系统架构图.md)
- [05-排障与运行状态说明.md](05-排障与运行状态说明.md)
- [06-功能完成度与后续清单.md](06-功能完成度与后续清单.md)
- [07-功能说明.md](07-功能说明.md)
- [08-操作文档.md](08-操作文档.md)

快速开始：
1. 执行 `./scripts/dev-up.sh`
2. 执行 `./scripts/dev-seed-demo-data.sh`
3. 打开 [http://localhost:3000](http://localhost:3000)
4. 使用固定测试 token：`btc-agent-local-test-token`

固定测试 token 位置：
- 后端源文件：[test-token.ts](../../app/api/src/common/auth/test-token.ts)
- 前端默认回退值：
  - [api.ts](../../app/web/src/lib/api.ts)
  - [realtime.ts](../../app/web/src/lib/realtime.ts)
