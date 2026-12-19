# tavern-game-engine

AI 驱动的确定性模拟游戏引擎，面向 TT 酒馆（SillyTavern）。

用户提供角色卡或世界观，AI 在慢编译期生成规则包，确定性引擎在快运行期负责游戏结算，LLM 仅解析意图及生成叙事。

## 设计文档
- [产品需求规格](docs/REQUIREMENTS.md)
- [游戏机制设计](docs/GAME_DESIGN.md)
- [技术架构设计](docs/ARCHITECTURE.md)

## 当前状态
v0.1 设计基线，待评审，尚未实现代码。建议先验证生活模拟，再扩展末日生存及复杂 SLG。技术选型、酒馆接口及验收阈值待验证。
