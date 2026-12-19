# 开发约束
先阅读 docs/REQUIREMENTS.md、GAME_DESIGN.md、ARCHITECTURE.md 和 PROGRESS.md。
核心引擎独立于 LLM、UI 和酒馆。禁止运行期模型写状态；规则声明式、引用可验证、随机可复现、事务幂等。任何新机制必须有测试，失败不得静默发布。不得提交密钥。修改规则契约须记录兼容性与迁移。每次提交更新进度，明确未验证事项。优先完成末日求生离线 demo，再扩展通用 DSL 和酒馆适配。