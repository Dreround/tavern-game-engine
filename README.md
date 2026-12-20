# Tavern Game Engine

面向 SillyTavern 的规则驱动游戏引擎。目标：从角色卡或世界设定生成可验证规则包，由确定性引擎负责结算，AI 负责意图识别与叙事。

**当前状态：已提供 SillyTavern UI 扩展入口（实验版），真实酒馆尚未验证；支持模板试玩及实验性一键名称适配。**

## 酒馆安装（实验版）
在扩展 → 安装扩展中输入仓库 URL。当前仓库为私有，酒馆所在机器需具备 GitHub Git 读取权限；也可将完整仓库复制到 data/<user-handle>/extensions/tavern-game-engine 后重启酒馆。点击右下角游戏引擎。无需 Python 或额外网页服务器。实验性 generateRaw 接口已接入，真实酒馆及本地模型未验证。

## 独立开发测试工作台（非插件运行要求）

仅独立工作台示例使用 Python 3 启动静态服务器；自动化测试使用 Node.js 20+。

```bash
git clone https://github.com/Dreround/tavern-game-engine.git
cd tavern-game-engine/src
python -m http.server 8000
```

访问 http://localhost:8000，选择末日求生或生活模拟，输入随机种子并开始。支持 JSON 导入、浏览器 V4 本地存档（SHA-256 校验、引擎版本检查）、回放验证、待执行任务及实体显示。

## 已实现

- 声明式状态、动作、条件、概率事件、胜负规则。
- 确定性随机数、状态边界、资源转移、动作历史回放。
- 延迟任务、按 key 取消、到期条件复检。
- 动态实体模板、独立属性、实例 ID、生成和销毁。
- 按实例生成合法行动，拒绝已删除目标；支持实体属性前置条件。
- 玩家到实体的有向关系、关系条件、边界及实体删除清理。
- 静态校验：矛盾条件、字段范围、事件依赖环、零概率前置事件及依赖排斥冲突。
- 事件依赖、排斥条件、冷却时间、触发次数上限及历史状态。
- NPC 按周期、优先级、全局及自身条件自主行动，竞争共享资源。
- 末日求生：探索、据点加固、净水制作、搜救、治疗及安抚幸存者，幸存者自主进食和协助搜集材料，无线电求救与补给事件链，幸存者友谊关系。
- 生活模拟：工作、学习、休息。

## 测试

在仓库根目录运行：

```bash
node src/test-packs.mjs
node src/test-delayed.mjs
node src/test-task-lifecycle.mjs
node src/test-entities.mjs
node src/test-targets.mjs
node src/test-npc.mjs
node src/test-events.mjs
node src/test-relations.mjs
node src/test-validation.mjs
node src/test-save.mjs
```

最新静态校验五类非法规则拒绝测试通过，两规则包各100种子终局及回放回归通过。实际执行环境为 JS 隔离环境，以 JSON 深拷贝替代 structuredClone；此前 GitHub Actions run 50564596573 已成功；新增存档测试尚待 CI 确认，隔离环境使用模拟摘要验证存档逻辑。浏览器尚未实测。历史结果见 [PROGRESS.md](PROGRESS.md)。

V3 存档保留原 localStorage 键，不自动迁移；V4 保存完整规则包、种子及行动历史，读取时重新编译与回放。SHA-256 用于损坏检测，不是防作弊签名。

## 目录

- src/engine.mjs：通用引擎
- src/survival.json、src/life.json：规则包
- src/index.html：独立工作台
- src/test-*.mjs：测试
- examples/survival/：早期原型
- docs/：设计及开发文档

## 路线与限制

下一步：NPC 间关系、NPC 决策公平性、更完整的状态空间可达性校验、存档迁移；之后实现 SillyTavern 适配、AI 编译器及独立试玩质量门禁。关系写入暂仅支持玩家到实体，NPC 间关系尚未实现。事件按声明顺序执行，依赖可在同一时间步满足；排斥为单向历史条件，已检测前置依赖环，但尚无完整状态空间可达性证明。当前 NPC 按实例创建顺序结算，同优先级按规则声明顺序选择；非定向实体效果仍选择首个匹配实例；延迟实体效果暂拒绝；尚无完整安全审计及真实环境验证。

## 文档

- [产品需求](docs/REQUIREMENTS.md)
- [游戏设计](docs/GAME_DESIGN.md)
- [技术架构](docs/ARCHITECTURE.md)
- [开发计划](docs/DEVELOPMENT.md)
- [开发规范](AGENTS.md)
- [进度](PROGRESS.md)

## 本地模型
仅依赖本地 Qwen 35B 级模型，采用模板化分批编译、严格校验及有限修复。详见 [适配规范](docs/LOCAL_MODEL.md)。工作台新增事件与关系面板，真实模型及浏览器尚未实测。

## 自动慢编译原型
src/local-model.mjs 提供串行 OpenAI-compatible JSON 请求；src/compiler.mjs 自动提取摘要、改写最多5个模板行动名称、有限修复、静态校验及20种子试玩。当前仅名称适配，不生成新机制；已接入实验性一键UI及酒馆适配器，真实Qwen尚未测试。运行 node src/test-compiler.mjs。

酒馆一键生成读取当前角色及内嵌启用世界书条目，调用当前 generateRaw 接口，自动编译并试玩；暂固定生存模板、仅改写名称，不读取外部世界书。取消仅在请求返回后生效，尚无后端中断。测试 node src/test-tavern.mjs。

玩法提示词可选：支持生存、生活、经营三类模板；明确关键词优先，否则模型分类，失败按设定回退。经营模板含采集、出售、建设、招募和生产。当前尚不支持完整多势力策略或混合机制，编译器仍仅适配行动名称。测试 node src/test-genre.mjs。

增量编译基础：src/upgrade.mjs 支持追加字段、模板、关系、行动、事件，保留原状态并按补丁/行动日志回放。尚未接入存档、AI或酒馆UI。详见 [热编译设计](docs/HOT_COMPILATION.md)，测试 node src/test-upgrade.mjs。

V5 版本化存档基础：src/versioned-save.mjs 保存初始规则、种子及行动/补丁日志，SHA-256 校验并跨版本回放；升级门禁从当前状态执行12种行动策略偏移模拟，拒绝死锁及超预算。尚未替换酒馆V4存档。测试 node src/test-versioned-save.mjs。

AI 增量编译：src/patch-compiler.mjs 接收自然语言、当前规则及状态，生成追加补丁，最多3次尝试，自动调用迁移及模拟门禁，失败拒绝，不改变正式状态。测试 node src/test-patch-compiler.mjs。尚未接入酒馆设计模式，真实Qwen未测。

酒馆实验性设计模式已接入：开始游戏→进入设计模式→输入扩展需求→自动编译与试玩→应用候选规则→返回游戏。V5存档按当前角色/聊天标识分键，旧V4保留但不自动迁移。真实酒馆、Qwen及跨聊天隔离仍待验证；当前不要在运行中切换聊天。

规则补丁支持按ID受限修改行动/事件属性（如概率、耗时、条件、效果）；rollbackVersion 回退至最近补丁之前，丢弃该补丁及之后行动。暂未接入酒馆回滚按钮；测试 node src/test-rollback.mjs。

酒馆设计模式新增回滚按钮（确认后撤销最近补丁及后续行动）。内存会话按群组/角色/聊天标识隔离，切换时取消编译并检查会话代次；无聊天时拒绝操作。新存档键包含群组标识，旧双元素V5键暂未迁移。真实酒馆接口及切换行为待联调。

快速运行AI：自然语言行动入口仅允许匹配合法行动ID，无法匹配则澄清；引擎先结算并记日志，模型再根据事实叙事，失败回退。事实面板保留真实数值。真实Qwen未测，叙事语义尚无自动事实校验。测试 node src/test-runtime-ai.mjs。

通用空间基础：src/spatial.mjs 将地点图编译为普通DSL字段、移动行动、地点条件；支持有向道路、耗时、资源效果、地点行动/事件及起点可达性检查。现有模板不变，空间包可通过spatialPack构建；酒馆显示当前位置。尚未接入AI地图生成、NPC位置或地图编辑。测试 node src/test-spatial.mjs。

空间实体：map.entities 按模板指定 start 与 local（默认true）；NPC拥有独立location，同地点才允许目标行动。周期行为可指定 from/destination，经道路验证后编译为位置变化。测试 node src/test-spatial-entities.mjs。NPC移动目前为周期瞬时变化，不模拟道路耗时/成本。

库存基础：src/inventory.mjs 将物品、仓库、重量容量、有限库存、配方及固定数量转移编译为DSL；inventoryView提供展示数据。现有模板未默认启用。直接修改库存字段的热补丁尚未受专门保护，暂不用于AI热更新。装备、动态实体库存、交易定价及区域恢复待开发。测试 node src/test-inventory.mjs。

装备基础：src/equipment.mjs 支持装备栏、持有检查、卸下、装备物品转移限制及属性增益查询。引擎行动提交及规则迁移检查库存重量与装备持有不变量。增益尚未参与战斗结算；耐久、临时状态及完整热补丁静态保护待实现。测试 node src/test-equipment.mjs。

战斗基础：src/combat.mjs 生成目标攻击/防御行动；引擎使用种子随机命中、攻防差值、装备增益、存活反击及死亡目标过滤。支持空间实体同地限制。测试 node src/test-combat.mjs。尚无撤退、战利品、独立战斗时间或默认模板接入；死亡实体仍保留。

战斗生命周期：敌人模板 deathField 为零时停止周期自主行为；可选 loot:{store,items} 生成尸体搜刮行动，检查库存容量，领取后移除实体，防止重复领取。测试 node src/test-combat-loot.mjs。独立撤退与强制战斗状态尚未实现。

任务基础：src/quest.mjs 支持条件发现、接受、目标与提交条件、一次性奖励、任务依赖、相对期限及任务进度查询。隐藏任务不出现在questView中，但原始调试字段仍可见。测试 node src/test-quest.mjs。尚未接入默认模板或AI编译。

集成参考游戏：酒馆入口“医疗救援参考游戏”无需模型即可启动。制作长矛→装备→医院→接受任务→攻击感染者→搜刮药品→救援医生→返回→提交。测试 node src/test-integrated-survival.mjs。固定两地点、单任务、72小时超时失败；生命归零仅限制攻击，不是独立失败条件，尚无强制战斗。

慢编译升级：自动提取摘要、适配名称、生成最多5个新字段、5个新行动和5个新事件。每阶段最多3次尝试，静态检查和多策略回放通过后才接受；失败保留上一有效规则包。生成效果仅允许修改 gen_ 字段，尚不能自动组合地图、库存、战斗和任务模块。测试 node src/test-compiler.mjs。

高级机制自动编译：src/mechanisms.mjs 注册 inventory、equipment、spatial、combat、quests，模型选择后按固定依赖顺序生成配置，每阶段校验、试玩及回退。测试 node src/test-mechanisms.mjs。战斗依赖已有实体模板，当前慢编译尚不能生成实体模板；胜负目标仍来自基础模板。

世界生成：慢编译新增实体模板、关系字段、一次性遭遇事件与胜利目标阶段。新目标不能初始达成，必须至少有一次自动试玩获胜；保留原失败条件。测试 node src/test-generated-world.mjs。尚未生成NPC自主行为、关系交互或验证目标与全部机制关联。

质量评价器 src/quality.mjs：三类确定性策略，统计胜负、行动覆盖、未观察到的事件、选择率、获胜行动序列及回放异常。node src/test-quality.mjs。未观察不等于不可达；暂不作为编译发布门槛。

质量优化器 src/quality-optimize.mjs：独立调用，最多两次模型修复，允许调整生成行动耗时或生成事件概率，只有试玩通过、胜局不减少且评价分提升才接受。尚未接入一键编译。

一键编译自动执行质量评价与有限修复，返回 report（ready/warning/partial、质量指标、修复记录、阶段记录），酒馆面板显示报告。回退时只评价不修复；报告暂不随存档持久化。

本地模型验收（开发工具，非插件依赖）：设置 TGE_ENDPOINT=http://127.0.0.1:8000/v1/chat/completions、TGE_MODEL 为实际模型名，运行 node scripts/model-benchmark.mjs。输出 model-benchmark-report.json，检查 JSON、完整慢编译（含质量修复能力）、意图、回放及调用耗时。仅允许回环地址，远程模型可使用本地隧道。TGE_JSON=1 启用 JSON 模式。

插件模型连接改为显式本地回环 OpenAI 兼容接口及模型名称，提供连接诊断；不再使用酒馆当前模型自动路由。推理服务需允许酒馆页面的 CORS 请求；远程部署需本地隧道。回环代理自身是否转发云端无法验证。

角色卡读取保留更多文本字段及内嵌世界书，最多50万字符；超过6000字符自动分段摘要与分层汇总，失败停止生成，不静默截断。外部世界书、实体去重及缓存尚未实现。

一键生成支持可关闭的本地推理响应缓存，按接口、模型名称、编译器版本及完整请求匹配，最多256条/400万字符。重启编译时重放命中响应，非阶段状态快照；缓存含角色卡文本，提供清除按钮。模型权重同名变更需手动清除。

外部世界书通过 SillyTavern release 的 getContext().loadWorldInfo 读取角色主世界书、聊天世界书及玩家填写的额外名称；精确重复条目去重，禁用条目排除。全局、人格及角色辅助世界书暂需手动填写名称。参考 https://github.com/SillyTavern/SillyTavern/blob/release/public/scripts/st-context.js 。

游戏界面动态显示属性、合法行动及耗时消耗、背包、装备、任务、人物与事件日志；原始状态及编译报告移入折叠调试区。当前人物仅显示模板与ID，未实现完整可见性隔离或地图绘制。

慢编译在生成NPC模板后自动生成周期自主行为及定向人物关系交互，最多各3条；行为仅修改自身属性，交互仅修改生成的关系。人物面板展示属性及玩家关系，尚未实现完整可见性隔离。

NPC周期行为支持可选utility需求评分，先按priority排序，同优先级按加权需求缺口选择；同分保持声明顺序。旧规则无utility时行为不变。

NPC定向行动支持exchange数组，每项{field,attribute,amount}，正数玩家向NPC转移，负数反向转移；双方余额与容量均满足才可执行。仅普通数值资源，不支持背包重量联动或动态定价，暂未接入自动编译。

NPC慢编译阶段支持exchange交易与赠送规则，交易面板显示玩家资源变化；仅普通数值资源，尚未接入负重背包。

慢编译按阶段裁剪上下文，基础字段、命名、NPC、目标阶段仅传必要数据；高级机制暂保留完整上下文。真实Qwen能力仍需基准测试。

商人组件接受id/name/currency/goods/restockHours，自动组装商人、购买行动、一次性出现及周期补货。慢编译在商贸关键词且有money且无现有交易时尝试组件。仅现有普通资源，补货为外部供给。

组件注册表统一支持merchant与exploration；探索组件接受耗时、资源成本、固定收益及每次行动独立概率风险，自动展开规则。探索关键词触发可选编译阶段。暂不包含地图绑定及随机收益。

needs组件支持最多4个新需求字段，按小时衰减、耗尽惩罚、付费或免费恢复；恢复先结算再推进时间。关键词触发可选编译，暂不自动合并已有同义需求。

新增events及interactions高层组件：全局AND条件、行动、概率、前置/互斥、次数与冷却；人物关系门槛、资源成本及关系变化。暂不支持直接关系触发全局事件、OR或延迟组件。

story组件将事件与互斥选项展开为状态字段及行动，后续场景可引用选择状态。暂不强制暂停普通行动；负数变化按普通引擎截断，不是资源支付条件。

行动和事件可选guard支持有限深度all/any/not及全局字段、指定模板任一NPC的玩家关系比较。原when仍为AND且与guard同时满足。暂不支持指定实例绑定、任务/延迟条件专用接口。

剧情选项支持显式cost、urgent及later。紧急剧情存在合法选项时屏蔽普通行动，组件要求至少一个免费选项；延迟从行动开始计时。普通changes仍按截断处理。
