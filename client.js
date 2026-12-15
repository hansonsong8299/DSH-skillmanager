/**
 * Browser half of the Skill 管理器 (formerly the Minimax H3 skill menu).
 *
 * One chip beside the composer's permission/plan controls opens a panel with two
 * levels: the first lists *directories* (目录), the second lists the skills of one
 * directory. Everything the panel shows comes from the host (`/skillsel/state`),
 * which reads `~/.dsh/skills` — the panel itself keeps no skill list, so a skill
 * installed or deleted on disk shows up on the next refresh.
 *
 * Additional actions, all host-side because a browser cannot do them:
 *   · ＋ 安装   — pick a folder or .zip through the native dialog, choose/create
 *                 the target directory, then move it into the skills root
 *   · 路径      — open Explorer with that skill's folder
 *   · 删除      — move the folder into `.trash/` (recoverable for 30 days)
 *   · 打包      — zip every skill into a directory chosen by the user
 *
 * Every colour comes from a `--dsw-*` design token, so the panel follows the
 * active DeepSeek theme (light or dark) without a second stylesheet.
 */
window.__ModuleLoader__.load({
  id: 'dsh-minimax-h3-skills',
  factory: (require) => {
    const module = { exports: {} }
    const exports = module.exports
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' })

    const React = require('react')
    const h = React.createElement

    let reactDom = null
    try {
      reactDom = require('react-dom')
    } catch {
      reactDom = null
    }
    const createPortal = reactDom !== null && typeof reactDom.createPortal === 'function' ? reactDom.createPortal : null

    const PANEL_WIDTH = 660
    const MAX_PANEL_HEIGHT = 620
    const MIN_PANEL_HEIGHT = 240
    const API = '/skillsel'
    const TITLE_MARK = '\u001f'
    const FAVORITES_GROUP = '__favorites__'
    const SKIN_STORAGE_KEY = 'dsh-skill-manager-skin'

    // ---------------------------------------------------------------- data ----
    const PREVIEW_FALLBACK = {"poteto-mode":"Poteto Mode 是整套 coding 行为准则与技能路由入口，多步任务开始前先通读原则。内容涵盖非妥协原则、遇阻不降级、自主决策与连续推进、子代理分工、何时向用户提问、回复与代码注释规范，并按任务类型分发到 how、architect、tdd、arena、figure-it-out 等 playbook。适合作为任何编码任务的默认加载项，约束代理在复杂工程中保持可审计、可验证的工作方式，避免随意改需求、跳过验证或把问题甩给用户。","architect":"Architect 把实现前的设计拆成 Ground、Sketch、Agree、Implement、Scrap 五个阶段：先理解涉及的子系统，再只用 not implemented 骨架和伪代码勾出类型、函数签名、类形状与模块边界，必要时综合多个模型视角对齐方案，然后才填代码。实现若证明草图错误就丢弃重画。适用于非平凡改动、架构决策，或直接写码容易锁死错误形态的工作，让代理在动手前先建立可检查的设计契约。","arena":"Arena 把同一个任务并发分发给多路代理：先写清每个候选要交付的产物和 3-6 条评分标准作为统一合同，再让候选互相评审，选出最强的一份作为基座，移植其余候选的最佳思路，最后对合成结果做实际验证。阶段为 Frame、Fan out、Cross-judge、Pick、Graft、Verify。适合单次尝试容易锁死错误形态的非平凡产出、需要比较多种实现路径或交互方案的决策，用并行探索换取更高方案质量。","figure-it-out":"Figure It Out 面向没有窄套路的任务——大型迁移、跨多个部分的复杂改动，或人类离开后需要复核的工作。它要求先把工作流本身当作交付物：按任务规模调节严谨度，运行科学方法式的假设循环，并用 show-me-your-work 留下可审计的决策轨迹。阶段为 Frame、Design the Workflow、Run the Loop，偏向更多严谨以避免无计划地盲目写码；若任务已有 Bug fix、Perf、Feature 等专注套路则先走对应 playbook。","principle-prove-it-works":"Prove It Works 要求任何任务完成后都问一句“怎么证明它真的能用”，并直接观察真实对象：查进程是否存活、读实际值而非缓存或派生表示、重跑脚本、查看输出文件或接口结果，而不是相信代理汇报、文件时间或“编译通过”。验证失败时先怀疑观察方式，换一条独立通路复核。适合作为完成声明前的强制检查，防止把推测当事实，让每一项交付都有可复现的证据支撑。适用于对可靠性要求较高的修复、迁移与发布前验证，让完成声明建立在真实证据上。","principle-fix-root-causes":"Fix Root Causes 反对打补丁式的症状修复：先拿到可观察的复现，再沿调用链追问为什么直到找到根因；不靠加空值守卫或吞掉错误让崩溃消失。修复时不只处理当前实例，还搜索代码库里的同类模式一并解决；卡住时加日志、读取真实报错，而不是猜测。适用于缺陷、异常行为和反复回归，目标是减少补丁累积，让系统重新可推理，并用可运行证据确认修复确实生效。遇到难以定位的问题时，坚持用可观察证据缩小范围，直到找到可解释全部现象的根因。","principle-laziness-protocol":"Laziness Protocol 提醒代理写代码太便宜、容易过度设计，于是借用人类维护者的疲劳感：追求用最少代码和复杂度拿到结果。规则包括重构先找可删除项、避免深抽象使追踪超过三四个文件或层级、把重复决策收口到单一事实源并用简单标志传递、做最小可行 diff、优先利用现有机制而非新造系统。适合在实现与重构时定期自检，削减无收益的抽象、配置和样板，让改动更小更易维护。开始实现前先问能否删掉一部分需求或代码，让方案更小更直接。","principle-sequence-verifiable-units":"Sequence Work into Verifiable Units 要求按可验证的小单元组织执行与交付：在扫描、迁移或同类成批改动中，每改一个就立即验证，绝不整批改完再统一验证，让失败停留在最近的小单元里便于定位。交付层面也按审阅者可重放的顺序排列这些小单元，把“相信我”变成“先看红再变绿”。适用于批量重构、迁移、生成式改动和长任务，通过节奏化检查避免在坏基础上继续返工。每个单元完成后都被记录和验证，再进入下一单元。","principle-guard-the-context-window":"Guard the Context Window 把会话上下文视为有限且不可再生的资源，每个进入窗口的 token 都应有明确用途。做法包括把冗长日志、截图和大文档交给子代理处理，主上下文只收摘要；不读与当前任务无关的文件；频繁使用的模板与参考保留在上下文内以免反复检索；及时压缩或丢弃已被消费的历史。适用于长时间多阶段工程，防止上下文溢出导致压缩失真和推理质量下降。读文件或跑命令前先判断它会把多少 token 带进上下文，优先用摘要与按需读取。","tdd":"TDD Bug Fix 面向修复明确且测试成本低的缺陷：先确认预期行为、当前行为、受影响路径和最小复现，再写最窄的回归测试并确认它在修复前失败，然后修改生产代码使其通过。若测试装置需要大量搭建、脆弱 mock、慢端到端基础设施或生产态依赖，则不强行塞测试，改用最接近的有效验证方式。适用于常规缺陷修复，用可执行的红绿过程防止回归与无谓的测试框架膨胀。先确认测试因正确的原因失败，然后写最小修复并复跑全部相关测试。","typescript-best-practices":"TypeScript Best Practices 先以类型系统纪律为前提，把规则落到 TS 语法：用带 kind 字面量的判别联合表示变体，不用可选字段袋表达矛盾状态；给基础类型加只读品牌并在创建处验证；外部数据一律 unknown 而非 any；不用 as 断言，除非已经验证；按判别联合 switch、in 运算符到类型守卫的层级做收窄；善用 readonly、精确返回类型与穷尽检查。适合阅读或修改任何 .ts/.tsx 文件时作为编码规范检查表，提前把运行时错误变成编译期错误。","principle-type-system-discipline":"Type System Discipline 适用于任何带静态类型的语言：把类型检查器当成辅助证明工具，用类型消除不可能状态、错配的基础类型和未处理分支，让本会成为运行时故障的问题在编译期被拦下。模式包括：用判别联合、带载荷枚举、密封类或 ADT 表达变体而不是可选字段袋；用品牌类型区分语义不同的同类原语；外部输入先收窄或解析再进入类型系统；保持穷尽性检查；避免逃生舱式断言。配合具体语言的规则技能落地。","principle-boundary-discipline":"Boundary Discipline 要求把校验、类型收窄和防御性错误处理集中在系统边界——CLI 参数、配置文件、外部 API、网络协议等外部输入处，一次验证并返回明确错误；系统内部则信任类型系统，不重复检查、不散落防御代码。业务逻辑写成纯函数放在薄壳里，与框架、IO 和传输层解耦，便于脱离框架测试。适用于设计模块边界、API 层和解析层，减少噪音校验与虚假安全感，让失败集中在可理解的入口。让入口失败清晰可追踪。","principle-exhaust-the-design-space":"Exhaust the Design Space 要求在新颖交互、无先例的界面行为、存在多个可行方案的架构选择，以及体验取决于感觉而非纯逻辑的产品决策上，先构建 2-3 个可运行原型或草图并排比较，再承诺方向，因为做错的成本远高于多探索几轮。对于已有既定模式、机械实现、明确缺陷修复或重构则不必走这一套。适合设计评审前拓展备选方案，防止第一个想法被直接实现锁死。比较时关注可运行原型揭示的真实差异，而不是纸面偏好。","principle-foundational-thinking":"Foundational Thinking 强调结构性决策要保护未来选项值、代码级决策要保护简单性：先在数据形状上想清楚，核心类型早定义，追踪所有访问模式，让正确结构把下游逻辑变显而易见，因为数据结构改晚几乎等于重写、改早常是一行 diff。代码层面 DRY 结构而非每一行，让类型与数据模型收敛，三行相似语句胜过过早抽象。适用于新功能建模、状态设计与重构前的结构判断。加新功能前先检查现有数据结构是否仍能自然表达它。","principle-redesign-from-first-principles":"Redesign From First Principles 要求集成变化时不要把它硬贴到既有设计上：通读受影响文件、整体理解当前设计，问“如果第一天就带着这个新需求，我们会怎么建”，然后把改变传播到类型、文档、示例与理由说明等所有引用处。先整体思考重构后的形态，再按可交付的小步推进。适用于需求演进、架构整合与消除历史补丁，让代码看起来像从一开始就为当前契约而建，而不是一层层叠加例外。让最终结果像一次干净的重写而非补丁堆叠。","principle-subtract-before-you-add":"Subtract Before You Add 主张在系统演进时把删除排在建设之前：先砍掉不必要的复杂性得到更简单的基础，再做新增，因为往复杂系统上叠功能会让设计更脆。实践包括先削减再打磨、达到最小可用形态后才投入质量、按观察到的实际用法设计而不是臆测边界情况、不写规格未要求的校验器解析器和守卫，避免规格外功能拖来一串维护负担。适用于重构、需求扩展与评审过度设计时。删除与简化本身就是演进的一部分，应优先于新增代码。","principle-migrate-callers-then-delete-legacy-apis":"Migrate Callers Then Delete Legacy APIs 主张一旦确定新 API 是正确设计，就在同一次重构波中清点全部调用方、迁移到新接口并立即删除旧 API，而不是因为内部仍有调用就长期保留兼容路径。临时适配器应是例外并限时清除；测试更新为新契约断言，并删掉只保护重构前实现细节的测试。适用于没有外部用户依赖、项目能承受协同破坏性变更的场景，防止新旧接口长期并行拖累复杂度。","principle-build-the-lever":"Build the Lever 认为工作只要不算琐碎，就应该造出能完成它的工具，而不是纯手工逐项处理。可读可重跑的 codemod、生成器或脚本既能保证每次结果一致、批量吞吐，也把“相信我”变成审阅者可读可重跑的单一产物。做法是先手工完成第一个单元摸清配方，再构建工具并回跑该单元做 diff 验证，然后大规模执行；只有真正一目了然的几处小改动才跳过。适合批量重构、数据迁移、模板生成和重复配置任务。","principle-separate-before-serializing-shared-state":"Separate Before Serializing Shared State 面对多个并发参与者可能写同一份可变状态时，先问他们是否真的需要共享同一个对象；能拆成各自私有的就消除共享。若共享确实必要，就用结构机制强制串行化：锁文件、顺序阶段、独占所有权或单写者队列，并注意说明与约定不是并发控制。常见共享态包括双方读写同一批文件、同时推送同一分支、互相定义消费 API。适用于代理并行协作、任务编排和任何并发写设计，避免难以复现的竞态。","principle-make-operations-idempotent":"Make Operations Idempotent 要求每个会改状态的操作都回答：重复执行会怎样？上次跑到一半崩溃会怎样？命令、生命周期操作和处理循环总会遇到重启与重试，若半成品状态改变下一次运行的结果，每次重启都变成调试现场。模式包括收敛式启动（扫描现有状态、清掉陈旧产物、接管存活会话）、按内容等价而不是创建顺序清理、自愈锁、可安全重放的分步状态与断点续跑。适用于脚本、初始化流程、批处理和编排任务。","interrogate":"Interrogate 针对代码改动做多模型对抗评审：先确定评审范围（指定文件、分支 diff 或命中要点），说明变更意图，然后给每个已配置模型同一个提示和评分标准各派一名评审者，利用模型间的盲点与先验差异获取信号；跨模型一致的发现置信度高，单个模型的发现仍值得读。最后综合成结论，不自动顺手改代码。适合完成较大改动后找盲区、压测设计与独立代码评审。评审后自行核实发现再决定是否采纳，不把模型意见当结论。","show-me-your-work":"Show Me Your Work 为需要人类事后复核的工作留下决策轨迹：使用单个规范 TSV 文件，每行一条决策，字段含时间戳、阶段、选择、理由、证据指针等，单元格保持单行，证据用可点击指针而非大段叙述，便于 GitHub 渲染成可排序表格和脚本追加。目标是让审阅者无需重跑任务或读完整对话，就能重建“决定了什么、为什么、凭什么”。适用于多阶段、长时间或人类会离开的复杂工程任务。记录应简洁、可追溯，避免变成冗长随笔。","reflect":"Reflect 用于复杂任务刚干净落地、代理碰壁后找到通用路径、用户中途纠正了做法，或出现了尚未被记录的有效工作流时。流程包括定位当前会话记录，挖掘可持久化的经验，区分真正可泛化的模式与一次性巧合，然后把学习内容路由到相关技能、规则或流程的修改里。若会话琐碎、跑题或已有技能被正确遵循则跳过。适合作为任务收尾或阶段性复盘的元技能，把踩坑经验积累成未来可复用的结构。提炼出的经验要落到可检索的文件或技能中，而非停留在记忆。","principle-encode-lessons-in-structure":"Encode Lessons in Structure 把每次错误、人类纠正和意外结果都当作学习信号：当发现自己第二次写下相同指令时，先问它能否变成 lint 规则、元数据标志、运行时检查或脚本；能就结构化编码并删掉文字要求，不能才保留文档指引。同时把学到的经验路由到对应技能或配置并闭环跟踪。适用于团队流程与代理协作规范建设，用机制代替依赖记忆和自觉遵守的提示词，减少重复犯错。让后来的代理和同事无需靠记忆也能遵守规则。","principle-never-block-on-the-human":"Never Block on the Human 把人类视为异步监督者而非审批瓶颈：代码改动便宜且可逆可审阅，大多数时候做错再纠正比停下来等许可更划算。规则是“先做，再展示”，不问“要不要我做 X”；只有真正无法从上下文推断意图时才提问；发现系统问题时记录并自愈而不是等人处理。适用于自主任务与流水线推进，不过遇到不可逆高风险操作和明确需要人工授权的事项仍需例外处理。把决策理由写清楚，让用户随手即可审阅与纠正。","how":"How 探索代码库回答“X 如何运作”的问题，产出达到资深工程师上手水平的清晰架构说明——足够建立有效心智模型，而不是逐行注释源码。默认解释模式，先判断问题复杂度，复杂问题先并行探索再直接梳理运行时流程、子系统边界与责任层；另有多模型独立批判架构的模式。适用于修改代码前的理解、定位所有权与分层、评估放置位置，也可回答“这个功能属于哪个包、哪一层”。动机问题改用 why。输出应聚焦调用路径与边界契约，遇到不确定处指出证据。","why":"Why 是 How 的姊妹技能，回答“为什么会写成这样”：哪些产品、业务或运维约束塑造了设计，考虑过哪些边界案例，拒绝了什么备选方案。它并行检索七类历史证据——源码控制历史、工单或 issue、长文档、实时团队聊天、基础设施可观测性、错误追踪和产品分析仓库，因为事先无法知道答案藏在哪一类，最后输出带引用的决策与权衡解读。适合回归分析、后验复盘，或要理解数据支撑阈值时使用。无法从现有证据证实的动机要明确标注不确定，而非脑补。","brainstorming":"Brainstorming 要求在任何新建功能、组件、行为变更或方案规划之前先停下来把需求聊清楚：一次只问一个问题，优先用选择题；先探索项目上下文，提出 2-3 个带推荐及取舍的方案供用户选择；然后分段呈现设计并逐段确认，把最终设计写入设计文档并做一次规格自检，最后才允许进入 writing-plans 与实现。适用于新功能、架构改造、创作项目起步，防止在未澄清约束时直接写码。不要跳过澄清直接给出成品方案。","dev-expert":"Dev Expert 是完整闭环式全栈编程专家技能，覆盖 Java/PHP 网站与软件项目、API 设计、Bug 诊断、代码生成、代码审查、重构、测试用例、性能基准、技术选型、文档生成、任务拆解、Spec 驱动、Karpathy 规范、CMS 二次开发、前端设计、MySQL/MariaDB、项目知识图谱，以及根因调试硬闭环、事故复盘、威胁建模、生产发布、AI 编码治理、面向 Agent 代码可读性与 LLM 应用安全等工程纪律层。支持 @ 标识显式调用跳过路由。","dev-god":"Dev God 面向复杂真实代码库的高阶全栈工程任务：从一句目标接手未知项目，拆解需求、补齐实现、追到根因、完成重构、联调前后端，并持续推进到能运行、能验证、能交付。覆盖 Web、后端、脚本、鸿蒙 ArkUI、微信小程序等技术栈，支持中英文工程、疑难 Bug、跨模块任务与长任务续做；用构建、日志、真实入口、设备或接口证据说明结果。仅问概念时直接回答，要求落地时推进到验收或明确阻塞。结果必须给出可复核的运行证据。","diagnosing-superpowers":"Diagnosing Superpowers 用于 superpowers 会话出问题时和用户一起找原因：任务重复、无视已有计划、反复卡坑、结果不佳、技能没有触发、耗时过长、费用异常，或需要给维护者整理缺陷报告。支持当前会话或按 session id／路径指定的历史会话，可在任意 harness 上运行。它会回溯计划、工具调用与技能触发记录，定位流程层面的根因，帮助修复工作方式而不是只重跑一次。输出具体失效环节与改进建议。","dispatching-parallel-agents":"Dispatching Parallel Agents 适用于同时面对多个互不依赖、无需共享会话状态或顺序约束的任务：先识别可并行的边界并给每个子代理清晰的独立提示与上下文，避免把共享可变状态拆开导致竞态；按 guard-the-context-window 的思路把大载荷工作交给子代理、主上下文只收摘要，最后汇总与验证结果。适合大规模调研、独立模块实现、多方案探索和批量验证，用并发缩短整体耗时。","executing-plans":"Executing Plans 用于已经存在书面实现计划、且用户选择了由你作为实现者在当前会话内联执行（或环境没有子代理工具）的场景。要求先读完整计划、审视关键文件与预期，再按任务顺序逐项实现、跑对应验证、更新计划状态，遇到偏离设计或阻塞时停下来调整并记录。适合多步工程计划的落地阶段，与 subagent-driven-development（派子代理执行）形成对照。每完成一步更新状态，方便中断后继续。","finishing-a-development-branch":"Finishing a Development Branch 用在实现已完成、全部测试通过、准备决定怎样整合工作时：先验证测试与工作区状态，再按项目惯例提供并执行整合方式——合并回主分支、推送并创建 pull request、保留分支或清理工作树与临时环境，同时回写任务与文档。适用于每个功能分支的收尾阶段，避免实现完成后忘记验证、留下脏工作区或随意合并未经确认的改动。不清楚用户偏好时先询问再执行整合动作。","grill-me":"Grill Me 在用户想要压力测试计划或设计、希望被“拷问”或明确说 grill me 时使用：沿着设计决策树的每个分支不断追问，一次只问一个关键问题，优先给推荐答案以避免模糊选项，把隐藏的假设、歧义、未覆盖用例和取舍挖出来，直到计划足够清晰且双方共享理解。适用于动手前的方案审问、架构设计评审和复杂需求澄清。问题应聚焦真正影响实现选择的决策，而不是泛泛而谈；用户答完后再确认是否还有未决分支，确保共识可落地。","receiving-code-review":"Receiving Code Review 要求在处理评审意见、尤其是含糊或技术上可疑的建议之前先逐条核实：理解意见、检查实际代码与证据、确认是否真实成立，再决定接受、澄清或拒绝并说明理由；不做表演式认同，也不盲改。适用于收到同事或代理评审反馈后的修复阶段，保证改动基于事实与验证，而不是把评审当成必须服从的指令。对成立的意见明确记录修改与验证，对不成立的意见给出技术依据，必要时请评审者澄清，形成可追溯的闭环。","requesting-code-review":"Requesting Code Review 用于完成任务、实现较大功能或准备合并时，主动请求独立评审来检查工作是否满足需求、是否存在 bug、设计缺陷与遗漏。流程包括明确评审范围与基线、汇总改动意图与验证证据、向评审者（如 interrogate）提供上下文，并对评审发现做分类处理。适合实现收尾与合并门禁，避免作者自证质量。评审发现应转成具体可执行的修改项，修复后复查结果并记录，避免作者自查遗漏后再进入合并收尾。","subagent-driven-development":"Subagent-Driven Development 用于在存在实现计划和多个独立任务时，由你担任协调者把任务逐项派给子代理执行：给每个子代理完整上下文与验收标准，跟踪尝试与进度，按阶段做规格符合与代码质量评审，失败时返工或升级，最后整合与验证。适合任务边界清晰、可并行或需要隔离上下文的工程计划，提升吞吐同时保持质量门禁。协调者负责拆清任务边界、汇总产物并做最终验证，避免子代理各自为战或遗漏接口对齐。","systematic-debugging":"Systematic Debugging 在遇到任何 bug、测试失败、报错或意外行为时强制先调查再修复：完整阅读错误信息与堆栈、稳定复现、通过日志与代码追踪定位根因，形成假设并用实验验证，修复后运行回归测试确认症状与根因都解决。禁止无证据地猜修复或只压症状。适用于所有缺陷排查，与 fix-root-causes 原则配合使用。不要凭直觉连续尝试多个猜测；每次实验前说明预期与观察项，修复后仍要确认没有引入回归。","test-driven-development":"Test-Driven Development 要求在实现新功能或修复缺陷之前先写测试：明确要验证的行为，写一个会失败的测试并运行确认它因预期原因失败，再写最小代码让测试通过，最后重构保持绿灯。强调测试验证真实行为而非实现细节，防止先写代码后补测试导致测试顺从错误实现。适用于常规功能与缺陷修复；测试代价极高时可参考 poteto tdd 技能的务实例外。保持每次只改一小步，让测试始终驱动实现方向并保护既有行为。","using-git-worktrees":"Using Git Worktrees 用于开始独立功能开发或执行实现计划前需要与当前工作区隔离的场景：优先使用 harness 提供的原生隔离工具，否则用 git worktree 建立独立分支与目录、安装依赖并验证基线测试，工作结束后再整合与清理。目的是让并行任务或实验性改动不污染主工作区，避免并发修改冲突与未提交变更丢失。隔离环境也可避免实验性改动污染主工作区，结束时记得合并、清理分支并复核变更。","using-superpowers":"Using Superpowers 是 superpowers 技能集合的使用约定：会话开始时先判断当前任务是否匹配某个技能，有适用技能就在任何回应（包括澄清提问）之前调用它，按技能指导执行；没有匹配则自己完成。强调技能调用优先于直觉发挥，避免遗漏已安装的流程规范。适用于该技能体系下的所有编程与协作对话。技能是团队约定的操作手册，先发现再行动能减少遗漏关键步骤和重复犯错，也能让不同代理在同一套流程下保持一致行为。","verification-before-completion":"Verification Before Completion 要求代理在宣称工作完成、已修复、测试通过或准备提交合并请求之前，实际运行相应的验证命令并阅读输出，确认结果与声明一致；没有执行过的检查不能写成通过，失败要如实报告。先有证据再有结论，避免虚假完成声明与把未验证代码交给用户。适用于每个任务收尾。不要把预期输出或上一步结果当成证据，验证命令应在当前最终代码上重新运行；若无法运行则明确说明未验证原因。","writing-plans":"Writing Plans 用于已经有规格或明确需求、准备执行多步实现任务时：先梳理目标架构与边界，再把实现拆成够小、可独立验证的任务步骤，标明涉及文件路径、要写的测试、验证命令与依赖关系，并存成计划文档供审阅与执行。计划应具体到可直接照做，避免模糊段落。是执行实现前的必经步骤，可与 executing-plans、subagent-driven-development 衔接。计划本身也是评审对象，应先得到确认再开始实现。","writing-skills":"Writing Skills 用于创建新技能、修改已有技能或部署前验证技能是否有效：明确技能要解决的问题与触发时机，按标准结构编写清晰的流程指令与必要资源，避免与已有技能重复或含糊，通过真实场景测试技能是否被正确触发与遵循，再做审查和提交。适用于建设团队或个人的可复用代理能力库。编写时突出触发条件和关键规则，删除无关背景，控制篇幅；修改后回看是否与相近技能职责重叠，并同步相关路由说明与文档，避免技能库膨胀和规则冲突。","extract-visual-style-2":"Extract Visual Style 2 从图片、动画、插画、实拍影视、广告或视频中提取、逆向并整理可迁移的视觉风格体系，输出项目美术风格规范、视觉圣经、AI 生图规范、系列视觉一致性与团队级色彩、灯光、空间、材质系统。支持显式调用“风格提取2”时的快速提取，也支持完整可迁移分析与项目风格圣经产出。适用于需要统一生成结果、沉淀美术标准的项目。分析需给出可复用的规则与参考示例，而不是形容词堆砌，方便后续生图与评审直接引用。","h3-director":"H3 Director 是短片剧组单产线第二棒导演岗位手册：把编剧产出的中文分镜规格书转译成 MiniMax H3 官方六段式英文提示词，按戏别选择采样参数（文戏 8 步 + slider 1.5，动作 10 步 + 3.0），在 ComfyUI 画布或自动出片器排队渲染、收片与体检、处理假死和旧片等出片故障。不写故事、不改分镜内容、不判成片（判片用 h3-shot-audit）。出片问题需记录供复盘。","h3-shot-audit":"H3 Shot Audit 是剧组单产线第三棒审片岗位手册：审任何 MiniMax H3 出片前先读，明确抽哪些帧、每条判据看画面哪个位置、常见失效长什么样、如何写判定与整改指令并积累判例。审片只给 PASS / FAIL 两档，并必须在结论里给出编剧可直接照改的 fix，不修改原稿也不直接重新生成。适用于成片质检与返修闭环。审片结论要写明依据帧与问题位置，整改指令可被编剧直接执行；不能只给抽象评价而不指路径。","h3-storyboard":"H3 Storyboard 把剧本或场景拆成 MiniMax H3 分镜单：规划节拍表与节拍时间、决定镜头数量和每镜可承载的节拍数、编写角色表情与情绪表演指导、修复平淡僵硬的表演，并输出可直接交给导演写提示词的镜头内容。聚焦叙事表演层；提示词语法与 ComfyUI 生成见 minimax-h3，中文画面规格书见 storyboard-director。分镜应让每镜有明确目的和可表演节奏，避免信息过密导致成片僵硬或看不清情绪变化。","minimax-h3-video-reverse":"Minimax H3 Video Reverse 用于反推参考视频为 MiniMax H3 文生视频或逐镜图生视频提示词：先检查并按证据复述参考视频内容与叙事逻辑，与用户确认理解后，再按 AUTO/T2VA/I2V/DUAL 模式逐镜拆解画面、运镜与动态，打包成 H3 结构并支持显式适配修改。适用于“视频反推提示词”“逐镜复刻”“首帧加动态”“按 30 秒分段”等需求，不生成视频，也不宣称找回原始提示词。","storyboard-director":"Storyboard Director 是整合后的剧组编剧兼分镜师第一棒：输入小说或剧本原文，输出纯中文【标签】块画面规格书，逐镜写明景别、焦段、机位、运镜、光影、五层色彩、纵深、质感锚点、台词与音效，并附交接行标注戏别、出镜、参考图、台词和动作密度供导演出片。只写中文分镜，不写英文提示词（转译见 h3-director），判片权归 h3-shot-audit；也负责按审片退件修改分镜。现场交接要清晰可执行。","story-studio":"Story Studio 定义 AI 短片剧组的单产线协作协议：编剧→导演→审片，IT 全程待命。开工前先问用户每段最多重做几次并写入 task.json，再让各岗加载对应技能（storyboard-director、必要时 micro-expression-video-generator；导演 h3-director；审片 h3-shot-audit），按 @编剧 @导演 @审片 @IT 分工推进、维护任务台账与 HANDOFF、执行判定与退件、接看板上报进度，收工后按每日学习循环更新技能。只定义流程与判定契约，不包含具体提示词写法和审片判据。","h3-generate":"H3 Generate 负责在本机 ComfyUI 上提交 MiniMax H3 生成任务，支持 T2VA/I2VA/FL2VA/Ref2VA 四种路线，选择路线与分辨率，绑定参考图与参考音频做身份和音色参考，监控进度并验证输出。当用户要求渲染、重跑、查看进度、批量生成或接音色参考时使用；不负责写提示词或剧本。任务提交前核对路线、参考绑定与分辨率，生成后检查成片是否完整可播放，失败时保留日志与参数便于重试或调整。","h3-post":"H3 Post 负责后期与交付：多镜拼接与剪辑决策、动作片验收、声音设计、人物声音一致性审计（F0/频谱质心门限）、字幕烧录、响度标准化、放大、QA 与交付。当用户要求拼接、剪辑、动作片检查、加字幕、调音量、检查角色声音是否一致、放大或交付成片时使用，衔接前期生成与审片。该技能覆盖从多镜成片到最终交付的后期链路，强调用可复现的剪辑单、响度标准和抽检清单保证结果一致，便于发现问题时回退到对应素材与镜次处理。","h3-prompt":"H3 Prompt 用于撰写、改写、诊断 MiniMax H3 提示词：基础模式三字段（T2VA/I2VA/FL2VA）与 Ref2VA 六字段；应用身份-运动分离、场面调度、构图布光、情绪拆解、完成态、正向约束与防漂移措辞；处理人物声音一致性（VOICE 块、说话人 ID、选角声学距离、参考音频绑定）。当用户要写/改提示词、分析人物或动作失真、反映角色声音不一致或音色漂移时使用。输出即可提交的提示词。","h3-prompt-writing":"H3 Prompt Writing 用于编写 MiniMax H3 视频生成提示词，覆盖 T2VA、I2VA、FL2VA、L2VA 与 Ref2VA：将多模态请求改写为 H3 提示词结构，编排 integrated_multimodal_description、overall_soundscape 与 non_diegetic_music，对齐关键帧，并为图片、视频和音频定义参考标签。适合把创意描述转成可提交的 H3 结构化提示词。","laotang-asset-extractor":"Laotang Asset Extractor 从用户指定的小说、剧本或章节提取人物、道具、场景资产，生成证据、稳定编号、状态及逐场关联，并按需输出中文资产图提示词。出提示词前先确认画风；场景与道具按三级细节、材质工艺与使用痕迹、有方向的光影设计，让母版经得起近看。用于故事资产清单和连续性整理；仅有单个人物设定需制作角色板时改用角色板技能。资产清单应保持可追溯、可复用，方便后续分镜、角色板和场景参考直接引用。","laotang-character-board":"Laotang Character Board 把单个人物设定或上游人物资产卡整理成中文角色板提示词。默认左列无头正面、中列完整背面、右列正脸特写，也支持明确指定有头版，用于角色连续性参考与同尺度正背面资产图。只写提示词，不自动生图。适合已有单人物设定、需要产出标准多视角角色板提示词的场景。角色板强调比例、服装结构与细节的一致性，避免不同视角出现换脸或造型漂移；可直接作为后续分镜与生成参考的母版说明，输出以中文提示词为主。","laotang-cinematic-storyboard-s10-free":"Laotang Cinematic Storyboard S10 Free 把故事编译为电影分镜：开拍前确认卡、可复制四列时间总览预览，以及包含参考职责、全局光影画风、场景布局、角色声音、角色表演（人、动物、机器人）、镜内语义节拍、自动分镜与多机位覆盖（听者反应、施受成对、群演差异、站位锁、纵深）、场景光照表与人物布光、场地尺度与重技法上限、克制外化表演、物理接触与连续性（段界默认换机位）的完整提示词或局部修订。先按剧情定时长再分段再分镜，台词逐字保留。","laotang-cinematic-storyboard-s10-lite":"Laotang Cinematic Storyboard S10 Lite 是至臻轻装版，把故事编成 AI 视频分镜提示词：包含开拍前确认卡、四列时间总览预览（可出 HTML 复制/下载），以及含参考职责、全局光影画风、场景布局、角色声音、逐镜表演、自动分镜（长对白换视点、听者反应、群演差异、站位锁、纵深三层、段界换机位）、场景光照与人物受光、场地与重技法上限、强情绪克制写法与镜间连续性的完整提示词。规则按顺序执行并配完整示例，适合理解能力一般的中文模型。","laotang-scene-reference-zh":"Laotang Scene Reference ZH 开局先锁定画风（写实、CG 写实渲染、CG 风格化、二维动画、三渲二或其他），再选择微缩总览后反向观察、室内南北双向平视，或角落四分之三斜向微俯视后对角反拍；反拍必须读取并引用已确认首图，从已确认场景保持同一布局。用近处、远处和侧向可辨元素建立锚点，明确换机位后的前景、中景、远景、画外、可见面与遮挡，按结构骨架、功能陈设、表面痕迹三级细节设计场景，用具名光源、视觉中心、明暗分区与掠射受光让细节可读，材质写到基材、工艺与使用状态，保持跨视角陈设与照明连续。只输出提示词，不自动生图。","laotang-storycraft-zh":"Laotang Storycraft ZH 用中文构思、创作、扩写、续写和修订小说、电影、短片与剧集：把人物和点子发展为有具体过程与结尾的故事，处理人物选择、情节因果、信息揭示、世界规则、场景、对白、叙述声音和长篇连续性；按需诊断原稿、修订结构与估算银幕时长。不用于单纯视频提示词、视频生成或课程转录。创作时关注人物欲望、阻力与因果推进，让故事有具体过程和结尾，而不是只堆设定与金句，长篇项目还要维护设定和伏笔的连续性。","ds-studio-pipeline-engineer":"DS Studio Pipeline Engineer 以“严谨程序员 + 产品经理”双重视角接手 DS Studio / ComfyUI 视频流水线类工程：改编排引擎、写或审状态机、接 ComfyUI、设计审片与质检、估算工程量、写交接文档，或任何需要先界定问题再动手、交付必须可验证的编码任务。触发词包括 DS Studio、调度台、流水线、编排引擎、审片、状态机、租约、工程计划、工程评审、handoff。","micro-expression-video-generator":"Micro Expression Video Generator 将角色图片、剧本片段或情绪提示整理为分时微表情表演指导，并在用户确认后生成可选表演片段。适用于需要细腻角色演技的短片镜头；不用于完整编剧、面部绑定、口型编辑或最终合成。该技能侧重把情绪变化拆成镜头内分时的小动作、眼神和呼吸节奏，给出可照着执行的表演指导与可选提示词，适合需要角色表演层次的叙事镜头，不承担整部短剧的生产流程与成片合成。","write-minimax-h3-prompts":"Write MiniMax H3 Prompts 覆盖 MiniMax H3（海螺 H3）视频创作：快速模式直接返回可提交的生产级提示词；导演模式先探索并锁定故事再输出。涵盖文生视频、关键帧、混合参考、角色一致性、动作与镜头参考、声音克隆、对白、原生音频、视频编辑与续接等场景的规划、创建、修改与诊断。当用户提到 MiniMax H3、H3 视频或 H3 提示词时使用。输出直接可用的结构化提示词并解释关键取舍。","short-drama":"Short Drama 用于创建或继续短剧、漫剧项目：处理全局配置、制作形态选型、视觉定调（Lookdev）统筹、跨环节路由、本地创作台（Dashboard）与交付打包。用于立项、改配置、看进度、启动创作台或导出打包；单一环节的写作、设定、提示词、分镜、剪辑与审查交给对应子技能。该技能统筹整个短剧项目的阶段衔接、配置管理与文件组织，让各子技能在统一项目上下文中协作；适合作为进入短剧生产的总入口，先读它再按需调用各环节技能。","short-drama-assets":"Short Drama Assets 从短剧剧本拆解并维护人物、造型、场景、道具、角色声线设定及跨场连戏锁，写入《视觉设定.md》。用于“拆角色/场景/道具”“做视觉设定”“判断沿用或新造型”“更新造型状态与声线”；不写图片或视频提示词，不负责跨文档审查或媒体生成。它强调资产与跨场连戏的连续性，维护人物造型、状态变化与声线设定，避免后续分镜和生成出现前后矛盾；产出结构化设定文档，供提示词与审查环节引用。","short-drama-breakdown":"Short Drama Breakdown 拆解对标短剧或漫剧成片，测量集长、镜长、对白密度与留钩节奏，提炼可借鉴手法并与本项目同尺比对；也支持将成片反推为标准剧本与制作文档。用户提供视频或字幕说“拆解/对标这部剧”“把视频反推成剧本”时使用；不直接修改原创项目文档。通过量化节奏指标与文本反推，帮助你理解对标作品的留钩方式和镜头组织，并转化为可执行的参考结论或标准剧本，而不是停留在主观感受。适合立项前研究。","short-drama-develop":"Short Drama Develop 将短剧/漫剧点子、梗概、已拆解的原著材料或多集完整剧本整理为改编方案、立项简报、导演阐述、核心冲突设定与分集大纲。用户说“开发短剧”“做故事设定/分集规划”“写导演阐述”“从多集剧本补分集大纲”时使用；不含长篇拆书、项目配置或单集写作。它把零散素材收敛成可决策的立项与分集方案，明确核心冲突、人物动机和集尾钩子，为后续剧本、视觉设定与分镜提供统一依据。输出结构清晰、便于修改。","short-drama-edit":"Short Drama Edit 将已生成的短剧镜头与配音剪成成片，编写剪辑单并完成渲染验收。用于“剪成成片/套剪”“加字幕/画面文字”“统一响度”“调整成片剪辑节奏、配乐/字幕混音与渲染导出”或导出精修素材；需要补素材或改故事时转回上游阶段。它把镜次、配音与音乐按剪辑节奏组装成成片，处理字幕与画面文字、调色响度与输出规格，并通过渲染验收检查音画同步与成片完整性，适合需要快速交付的传统短剧成片阶段。","short-drama-image-prompts":"Short Drama Image Prompts 为角色/场景/道具设定图、视觉定调测试图、状态变化图、局部改图及需单出的首尾帧静图编写可直接复制的静态图片提示词，写入《图片提示词.md》。不负责项目级制作形态选型或 Lookdev 统筹、不拆视觉设定，也不直接调用外部模型出图。提示词遵循视觉设定中的造型、材质与画风锚点，支持角色/场景/道具设定、状态变化和首尾帧静图等不同用途，输出可直接复制到生图工具，并保持跨镜头一致。","short-drama-novel-analyze":"Short Drama Novel Analyze 拆解长篇小说、连载网文或多章原著，完成章节索引、改编价值评估、情节提取、爽点与人物演进梳理及分集候选，移交 short-drama-develop 定改编方案。用户说“导入/拆这本小说”“分析原著”“先拆前N章”或直接给小说文件时使用；不写立项简报或剧本。产出结构化拆解报告，标明章节证据、人物弧光与可改编写点，帮助后续开发决定取舍，而不替代改编与剧本创作。","short-drama-produce":"Short Drama Produce 在创作者明确确认后，单条或按批调用已配置接口执行图片、视频、配音或配乐生成，并保存产物与运行记录。用于“生成图/视频/配音/音乐”“开始跑图/跑视频”“把定稿提示词送去生成”；不写提示词、不改台词，不把预览或定稿当扣费确认。它把已验证定稿的提示词提交到配置好的生成接口，记录任务参数、产物路径与运行状态，便于追踪批次与费用，并支持失败重试与结果核对。执行前会确认授权与计费边界。","short-drama-review":"Short Drama Review 独立审查短剧原著拆解、对标拆解、大纲、剧本、视觉设定、提示词、分镜、剪辑单及已生成素材与成片，负责跨场/跨镜连戏核查（轴线、站位、视线、持物、状态与接缝）及出片问题归因。只输出审查问题单、结论与返修要求，不直接改原稿或调用生成。审查覆盖文档逻辑、设定一致性与生成成片的质量问题，给出带位置证据的问题单、结论和修要求，供对应环节返修，不越权改稿或直接重新生成，确保闭环。","short-drama-storyboard":"Short Drama Storyboard 把短剧剧本和视觉设定拆成切镜有据、调度清晰并带首尾帧提示词的分镜，或快速草拟单场镜头与首帧提示词。用于拆分镜、设计镜头表、重头戏场面调度、比选分镜拍法、编写首帧或尾帧提示词；不生成媒体，不做独立连戏审查。它把剧本冲突转成可拍摄镜头与调度方案，考虑景别、机位、视线和动作衔接，并为首尾帧生成准备提示词，供后续视频提示词与生成阶段使用，同时标注每镜目的与时长参考。","short-drama-video-prompts":"Short Drama Video Prompts 把短剧分镜和首帧写成可直接复制的视频提示词，也可独立起草视频动作或成片配乐/主题曲提示词。用于文生/图生视频动作、人物表演、运镜、口型、环境动态、镜头时长与配乐提示词编写；不调生成接口、不写歌词、不改分镜起止状态。它把镜头意图转成模型可执行的动作、表演与环境动态描述，兼顾口型和运镜连续性，并为成片配乐/主题曲生成提示词，输出定稿供生成环节使用，避免越权调用接口或改剧本。","short-drama-write":"Short Drama Write 编写、修订或格式化可拍摄的短剧与漫剧单集 Markdown 剧本（保留作者原文与口吻）。用户说“写/改一集剧本”“把大纲写成剧本”“优化场景对白”“去 AI 味润色”“续写下一集”或整理现成剧本格式时使用；不负责大纲、视觉设定、分镜、提示词或终审。写作强调可拍摄的场景与对白节奏、人物动机和集尾钩子，忠于大纲与视觉设定，不擅自跨阶段生成分镜或提示词，输出适合直接进入下游制作的格式化剧本。","3d-animation-short-generator":"3D Animation Short Generator 将故事创意制作成角色和场景连贯的 3D 动画短片，完成镜头规划、视频生成、配乐合成与质量复查。适合风格化动画短片；不适合单图、简单修图或无关联镜头。流程覆盖从创意到分镜与镜头规划、角色场景一致性约束、逐镜视频生成、配乐与合成，以及最终质量复查，适合需要完整叙事、多镜头连贯的 3D 动画短片制作，也说明哪些简单图片或无关镜头需求不适用。创建前会先明确风格与叙事目标。","architecture-flythrough-video":"Architecture Flythrough Video 将建筑、地标或城市需求转化为可编辑三维场景、原生 2560×1440 预演和电影级飞行视频；通过资料研究、Blender 建模、FPV 运镜与风格关键帧保持空间和视觉一致。不适用于复杂角色表演。技能会先查证建筑与地域资料，再在 Blender 中搭建可编辑场景，借助关键帧与 FPV 运镜生成电影级飞行视频，交付预设 2560×1440 为主的预览，适合建筑展示、地标介绍与城市概念片。","fight-prompt-director":"Fight Prompt Director 将图片、文字、首尾帧或分镜素材编排成可直接用于视频模型的动作戏提示词，适用于打斗、武打、追逐、对抗、演武、人兽战和风格化动作场景，支持 Seedance、MiniMax-H3 及通用文生视频模型。它针对打斗、追逐与对抗场景拆解动作节奏、招式过程、镜头切换和冲击感，把参考图或文字意图编排成可直接提交给视频模型的提示词，并兼容 Seedance、MiniMax-H3 与通用文生视频模型。","h3-master":"H3 Master 把一句语义（想拍什么）直接做成可提交的 MiniMax H3 提示词：先选机制卡，再把机制写成 3–5 条可判定的中文不变式，按三拍句法展开、七槽替换防抄来源，最后装配官方字段并通过语言层与结构门检查。当用户给一段剧情、动作、情绪或一句话需求就要 H3 提示词，要求按规范格式写、可直接提交、不要写成散文，或要求同组镜头机制与身份一致时使用。不提交渲染、不写分镜剧本、不判成片。输出可直接提交。","half-narrated-3d-short-drama":"Half-Narrated 3D Short Drama 把故事、剧本或参考素材整理成引导式 3D 漫剧半解说短剧，规划旁白和对白，生成有锚点的镜头，交付对白视频与独立旁白音频。它面向用旁白串联剧情、角色对白补充的 3D 漫剧半解说形式：先把故事整理成结构与脚本，再规划旁白与对白、生成带场景与角色锚点的镜头画面并完成配音，最终交付对白视频和独立旁白音频，适合单人制作的轻量 AI 3D 短剧。强调画面连贯与节奏可控。","half-narrated-live-action-short-drama":"Half-Narrated Live Action Short Drama 根据故事、剧本和参考资料制作旁白推进、角色对白补充的真人短剧，完成连续性资产、时间码镜头、成片组装、独立旁白和可选字幕。默认使用 MiniMax-H3；用户明确指定其他模型时先检查能力。流程覆盖从故事拆解到连续性资产、带时间码的镜头规划、逐镜生成与成片组装，同时产出独立旁白与可选字幕；默认调用 MiniMax-H3，若切换其他模型会先检查其能力边界。","humanizer":"Humanizer 改写 AI 腔文本，使其读起来像作者本人写的且不改变原意。使用场景是编辑或审阅文字时检查 AI 痕迹：不是 X 而是 Y 的对比句、单行收束、舞台式开场、强行三连排比、满篇破折号、夸大声明、销售话术、库存 AI 词汇、粗体标签和填充语。改写时保留事实与作者原意，只调整表达方式与节奏，让句子更自然、具体、可信。适用于博客、文章、营销文案、报告与日常写作的润色阶段，不适合需要严格格式的代码或模板化输出。","minimalist-product-ad-generator":"Minimalist Product Ad Generator 上传一张产品图就能按 Apple 风制作高级产品广告短片，适合电商商品、小品牌新品、潮玩、食品、数码配件展示：先确认时长、比例和风格，再提炼产品卖点、生成英文广告文案、制作产品锚定图、规划文字卡点分镜并生成干净有节奏的短片。不适合 KOC 口播、普通剪辑或复杂屏幕演示。技能会先帮助确认时长、画面比例与视觉风格，再逐项推进，便于在生成前对齐预期。","novel-to-drama-production":"Novel to Drama Production 将小说或已有剧本改编并制作成 AI 短剧成片：先完成大纲、角色、美术、剧本、站位与分镜，再生成逐镜视频、配音、剪辑混音、字幕并验收交付；也支持单阶段创作、检查与修改。它覆盖从小说/剧本到短剧成片的全链路，包括大纲、角色与美术设定、剧本改编、站位与分镜、逐镜视频生成、配音、剪辑混音与字幕验收；也支持只做或只改其中某个阶段，方便按项目需要组合使用，适合希望把小说系统性改编为 AI 短剧的创作。","original-character-sheet":"Original Character Sheet 将一句创意或风格参考展开为原创角色设定图与可直接提交的提示词，支持单人、搭档、群像、动作主视觉，以及由母版单人图派生的保真三视图。适用于角色设计、造型迭代与转面；不做三维建模或动画。它根据文字创意或风格参考整理角色外观、服装、表情与姿态方向，可产出单人、搭档或群像的主视觉设定图与提交用提示词，并支持由母版派生保真三视图，用于角色设计、造型迭代与转面参考，不做建模动画。","taomi-dance-director":"Taomi Dance Director 为 AI 生成舞蹈/唱跳视频设计编舞与 H3 提示词：以导演视角完成从音乐到乐句、编舞、身体力学、转场、运镜、镜头和最终造型的完整视听句法，输出符合 H3 结构的提示词。适用于用户要求舞蹈导演、舞蹈编排、生成舞蹈视频提示词或提供角色参考图、音乐与时长设计完整舞蹈表演；不用于普通文本舞蹈科普或非视频舞蹈写作。输出可直接提交的舞蹈视频提示词，兼顾动作与节奏，并保持角色与风格一致。","video-shotcraft":"Video Shotcraft 用镜头配方卡、已验证模板和代码/音频资产（Remotion + 真实页面截图 + 2.5D 摄影机运动 + 节奏同步剪辑 + 声音设计）制作电影感产品视频。用户要把前端项目或网页变成产品视频、要求使用 video-shotcraft 做视频或宣传片、点名 Ink Press 模板或复现其效果、或要做单个镜头卡动效时使用。流程强调镜头配方、真实页面截图、2.5D 摄影机运动与声音设计结合，可按模板或单镜头卡复现效果。"}

    async function callApi(suffix, body) {
      const response = await fetch(`${API}${suffix}`, {
        method: body === undefined ? 'GET' : 'POST',
        credentials: 'same-origin',
        headers: body === undefined ? {} : { 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
      const text = await response.text()
      let data = null
      try {
        data = text === '' ? null : JSON.parse(text)
      } catch {
        data = null
      }
      if (!response.ok) {
        const fallback = response.status === 405
          ? '技能管理器后端还是旧版本（HTTP 405），请重启 DSH 后重试'
          : `请求失败（HTTP ${response.status}）`
        const message = data && typeof data.error === 'string' ? data.error : fallback
        const error = new Error(message)
        error.status = response.status
        error.payload = data
        throw error
      }
      return data
    }

    function formatBytes(bytes) {
      if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
      const units = ['B', 'KB', 'MB', 'GB']
      let value = bytes
      let unit = 0
      while (value >= 1024 && unit < units.length - 1) {
        value /= 1024
        unit += 1
      }
      return `${value >= 10 || unit === 0 ? Math.round(value) : value.toFixed(1)} ${units[unit]}`
    }

    /** Resolve a skill's feature preview, using the embedded summary when the host is old. */
    function previewOf(skill) {
      if (skill && typeof skill.preview === 'string' && skill.preview !== '') return skill.preview
      const fallback = skill ? PREVIEW_FALLBACK[skill.name] : ''
      return typeof fallback === 'string' ? fallback : ''
    }

    /**
     * Decode the compatibility payload stored in introPlain:
     *   "<plain description>\u001f<custom title>"
     * A plain string without the separator is an ordinary note. The custom title
     * rides in introPlain because older hosts keep that field verbatim and drop
     * unknown fields on write.
     */
    function decodeSkill(skill) {
      if (!skill || typeof skill !== 'object') return skill
      const raw = typeof skill.introPlain === 'string' ? skill.introPlain : ''
      const index = raw.lastIndexOf(TITLE_MARK)
      const customTitle = index >= 0 ? raw.slice(index + 1).trim() : ''
      const autoTitle = typeof skill.title === 'string' ? skill.title : ''
      return {
        ...skill,
        introPlain: index >= 0 ? raw.slice(0, index) : raw,
        autoTitle,
        customTitle,
        title: customTitle !== '' ? customTitle : autoTitle,
        preview: previewOf(skill),
      }
    }

    function decodeState(state) {
      if (!state || !Array.isArray(state.skills)) return state
      return { ...state, skills: state.skills.map(decodeSkill) }
    }

    function encodeIntroPlain(plain, title) {
      const cleanPlain = typeof plain === 'string' ? plain.replace(/\s+/g, ' ').trim() : ''
      const cleanTitle = typeof title === 'string' ? title.replace(/\s+/g, ' ').trim() : ''
      if (cleanTitle === '') return cleanPlain
      const suffix = TITLE_MARK + cleanTitle
      const room = 200 - suffix.length
      return cleanPlain.slice(0, Math.max(0, room)) + suffix
    }

    // --------------------------------------------------------------- icons ----

    const icon = (paths, options = {}) => (props) =>
      h(
        'svg',
        {
          viewBox: '0 0 16 16',
          width: props && props.size ? props.size : 14,
          height: props && props.size ? props.size : 14,
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: options.strokeWidth || 1.4,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': 'true',
          className: props && props.className ? props.className : undefined,
        },
        paths.map((d, index) => h('path', { key: index, d, fill: options.fill ? 'currentColor' : 'none' })),
      )

    const SparkIcon = icon(['M8 1.6l1.5 4.1 4.1 1.5-4.1 1.5L8 12.8 6.5 8.7 2.4 7.2l4.1-1.5z'])
    const ChevronIcon = icon(['M6.2 3.6L10.6 8l-4.4 4.4'])
    const BackIcon = icon(['M9.8 3.6L5.4 8l4.4 4.4'])
    const FolderIcon = icon(['M2 4.6h4l1.2 1.6H14v6.2a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1z'])
    const TrashIcon = icon(['M3 4.8h10', 'M6.4 4.8V3.4h3.2v1.4', 'M4.4 4.8l.6 8.2h6l.6-8.2'])
    const PlusIcon = icon(['M8 3.4v9.2', 'M3.4 8h9.2'])
    const SearchIcon = icon(['M7.2 12.4a5.2 5.2 0 1 0 0-10.4 5.2 5.2 0 0 0 0 10.4z', 'M11.2 11.2l2.6 2.6'])
    const ArchiveIcon = icon(['M2.4 3.4h11.2v2.6H2.4z', 'M3.4 6v6.6h9.2V6', 'M6.4 8.6h3.2'])
    const WarnIcon = icon(['M8 2.2l5.8 10.2H2.2z', 'M8 6.2v3.2', 'M8 11.1v.1'])
    const XIcon = icon(['M4 4l8 8', 'M12 4l-8 8'])
    const CheckIcon = icon(['M3.4 8.4l2.8 2.8 6-6.4'])
    const RefreshIcon = icon(['M13 8a5 5 0 1 1-1.6-3.7', 'M13.2 2.6v3.2H10'])
    const PencilIcon = icon(['M11.2 2.6l2.2 2.2-8 8H3.2v-2.2z', 'M9.6 4.2l2.2 2.2'])
    const FolderPlusIcon = icon(['M2 4.6h4l1.2 1.6H14v6.2a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1z', 'M8 7.8v3.6', 'M6.2 9.6h3.6'])
    const SunIcon = icon(['M8 10.6a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2z', 'M8 1.4v1.4', 'M8 13.2v1.4', 'M1.4 8h1.4', 'M13.2 8h1.4', 'M3.3 3.3l1 1', 'M11.7 11.7l1 1', 'M12.7 3.3l-1 1', 'M4.3 11.7l-1 1'])
    const MoonIcon = icon(['M12.8 9.8A5.2 5.2 0 0 1 6.2 3.2a5.2 5.2 0 1 0 6.6 6.6z'])
    const StarIcon = (props) =>
      h(
        'svg',
        {
          viewBox: '0 0 16 16',
          width: props && props.size ? props.size : 14,
          height: props && props.size ? props.size : 14,
          fill: props && props.filled ? 'currentColor' : 'none',
          stroke: 'currentColor',
          strokeWidth: 1.4,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': 'true',
          className: props && props.className ? props.className : undefined,
        },
        h('path', { d: 'M8 1.8l1.9 3.9 4.3.6-3.1 3 .7 4.2L8 11.6 4.2 13.5l.7-4.2-3.1-3 4.3-.6z' }),
      )

    // ----------------------------------------------------------------- css ----

    const CSS = `
.skp_chip{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1;cursor:pointer;transition:background .12s ease,color .12s ease}
.skp_chip:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover-solid);color:var(--dsw-alias-label-primary)}
.skp_chip[data-open="true"]{background:var(--dsw-alias-interactive-bg-hover-solid);color:var(--dsw-alias-label-primary)}
.skp_chip:focus-visible{outline:none;box-shadow:0 0 0 var(--dsw-focus-ring-width) var(--dsw-focus-ring-color)}
.skp_chip:disabled{opacity:.5;cursor:not-allowed}
 .skp_panel{position:fixed;z-index:2147483000;display:flex;flex-direction:column;width:${PANEL_WIDTH}px;max-width:calc(100vw - 16px);max-height:${MAX_PANEL_HEIGHT}px;border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-lg);background:var(--dsw-alias-bg-overlay,var(--dsw-specific-menu,#1d1d22));color:var(--dsw-alias-label-primary);box-shadow:var(--dsw-elevation-panel);backdrop-filter:var(--dsw-menu-backdrop-filter);overflow:hidden;font-size:12px;animation:skp_panel_in 160ms cubic-bezier(.2,.7,.2,1);transform-origin:bottom left}
.skp_head{display:flex;align-items:center;gap:6px;padding:8px 8px 5px;border-bottom:1px solid transparent}
.skp_headmain{display:flex;align-items:center;gap:6px;min-width:0;flex:1}
.skp_title{font-size:12px;font-weight:600;letter-spacing:.2px;color:var(--dsw-alias-label-primary)}
.skp_meta{font-size:11px;color:var(--dsw-alias-label-tertiary);white-space:nowrap}
.skp_tools{display:flex;align-items:center;gap:2px}
.skp_iconbtn{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;padding:0;border:none;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer}
.skp_iconbtn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover-solid);color:var(--dsw-alias-label-primary)}
.skp_iconbtn:disabled{opacity:.45;cursor:not-allowed}
.skp_iconbtn:focus-visible{outline:none;box-shadow:0 0 0 var(--dsw-focus-ring-width) var(--dsw-focus-ring-color)}
.skp_iconbtn[data-active="true"]{background:var(--dsw-alias-state-business-tertiary,rgba(91,124,250,.14));color:var(--dsw-alias-state-business-primary,#5b7cfa)}
.skp_iconbtn[data-danger="true"]:hover{color:var(--dsw-alias-state-error-primary,#f0575f);background:var(--dsw-alias-state-error-tertiary,transparent)}
.skp_search{display:flex;align-items:center;gap:6px;margin:0 8px 6px;padding:0 8px;height:26px;border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-tertiary)}
.skp_search:focus-within{border-color:var(--dsw-alias-state-business-primary);box-shadow:0 0 0 var(--dsw-focus-ring-width) var(--dsw-focus-ring-color)}
.skp_search input{flex:1;min-width:0;height:100%;border:none;outline:none;background:transparent;color:var(--dsw-alias-label-primary);font-size:12px}
.skp_search input::placeholder{color:var(--dsw-alias-label-tertiary)}
.skp_body{display:flex;flex-direction:column;min-height:0;overflow-y:auto;padding:0 6px 6px}
.skp_body::-webkit-scrollbar{width:8px}
.skp_body::-webkit-scrollbar-thumb{background:var(--dsw-alias-border-l1);border-radius:6px}
.skp_group{display:flex;align-items:center;gap:8px;width:100%;padding:7px 8px;border:none;border-radius:var(--dsw-radius-sm);background:transparent;color:inherit;text-align:left;cursor:pointer}
.skp_group:hover{background:var(--dsw-alias-interactive-bg-hover-solid)}
.skp_group:focus-visible{outline:none;box-shadow:0 0 0 var(--dsw-focus-ring-width) var(--dsw-focus-ring-color)}
.skp_gicon{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-state-business-tertiary,rgba(91,124,250,.14));color:var(--dsw-alias-state-business-primary,#5b7cfa);flex:none}
.skp_gtext{display:flex;flex-direction:column;min-width:0;flex:1}
.skp_gname{font-size:12px;font-weight:600;color:var(--dsw-alias-label-primary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.skp_gdesc{font-size:11px;color:var(--dsw-alias-label-tertiary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.skp_count{flex:none;min-width:18px;padding:0 5px;height:16px;line-height:16px;text-align:center;border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-interactive-bg-hover-solid);color:var(--dsw-alias-label-secondary);font-size:10px}
.skp_chev{color:var(--dsw-alias-label-tertiary);flex:none}
.skp_row{display:flex;align-items:center;gap:6px;padding:6px 4px 6px 8px;border-radius:var(--dsw-radius-sm);cursor:pointer}
.skp_row:hover{background:var(--dsw-alias-interactive-bg-hover-solid)}
.skp_row[data-invalid="true"]{cursor:not-allowed}
.skp_row:focus-visible{outline:none;box-shadow:0 0 0 var(--dsw-focus-ring-width) var(--dsw-focus-ring-color)}
.skp_favbtn{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;padding:0;border:none;border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-interactive-bg-hover-solid);color:var(--dsw-alias-label-secondary);cursor:pointer;flex:none}
.skp_favbtn:hover{color:var(--dsw-alias-state-warning-primary,#e0a33c)}
.skp_favbtn[data-active="true"]{color:var(--dsw-alias-state-warning-primary,#e0a33c)}
.skp_favbtn:focus-visible{outline:none;box-shadow:0 0 0 var(--dsw-focus-ring-width) var(--dsw-focus-ring-color)}
.skp_stext{display:flex;flex-direction:column;min-width:0;flex:1}
.skp_sname{font-size:12px;color:var(--dsw-alias-label-primary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.skp_ssub{font-size:11px;color:var(--dsw-alias-label-tertiary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.skp_ssum{font-size:11px;color:var(--dsw-alias-label-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.skp_actions{display:flex;align-items:center;gap:2px;flex:none;opacity:0;transition:opacity .12s ease}
.skp_row:hover .skp_actions,.skp_row:focus-within .skp_actions,.skp_act-open .skp_actions{opacity:1}
.skp_pill{flex:none;padding:1px 6px;border-radius:999px;background:var(--dsw-alias-interactive-bg-hover-solid);color:var(--dsw-alias-label-secondary);font-size:10px;white-space:nowrap}
.skp_warn{color:var(--dsw-alias-state-warning-primary,#e0a33c);display:inline-flex;align-items:center;gap:3px;font-size:10px;flex:none}
.skp_empty{padding:18px 10px;text-align:center;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:1.7}
.skp_textarea{width:100%;min-height:54px;max-height:120px;padding:6px 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:1.55;resize:vertical;outline:none;box-sizing:border-box}
.skp_textarea:focus{border-color:var(--dsw-alias-state-business-primary);box-shadow:0 0 0 var(--dsw-focus-ring-width) var(--dsw-focus-ring-color)}
.skp_hint{padding:0 10px 6px;font-size:11px;line-height:1.6;color:var(--dsw-alias-label-tertiary)}
.skp_adminrow{display:flex;align-items:center;gap:6px;padding:4px 10px}
.skp_adminrow .skp_input{flex:1;height:24px}
.skp_adminname{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px}
.skp_adminmeta{padding:0 10px 4px;font-size:11px;color:var(--dsw-alias-label-tertiary)}
.skp_foot{display:flex;align-items:center;gap:6px;padding:5px 8px;border-top:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-tertiary);font-size:10px}
.skp_root{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;direction:rtl;text-align:left}
.skp_sect{padding:7px 10px 4px;font-size:11px;font-weight:600;color:var(--dsw-alias-label-secondary)}
.skp_field{display:flex;flex-direction:column;gap:4px;padding:0 10px 8px}
.skp_label{font-size:11px;color:var(--dsw-alias-label-tertiary)}
.skp_input{width:100%;height:26px;padding:0 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-primary);font-size:12px;outline:none}
.skp_input:focus{border-color:var(--dsw-alias-state-business-primary);box-shadow:0 0 0 var(--dsw-focus-ring-width) var(--dsw-focus-ring-color)}
.skp_btnrow{display:flex;gap:6px;padding:0 10px 8px}
.skp_btn{display:inline-flex;align-items:center;justify-content:center;gap:5px;height:26px;padding:0 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-primary);font-size:12px;cursor:pointer}
.skp_btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover-solid)}
.skp_btn:disabled{opacity:.5;cursor:not-allowed}
.skp_btn:focus-visible{outline:none;box-shadow:0 0 0 var(--dsw-focus-ring-width) var(--dsw-focus-ring-color)}
.skp_btn[data-primary="true"]{border-color:transparent;background:var(--dsw-alias-state-business-primary,#5b7cfa);color:#fff}
.skp_btn[data-primary="true"]:hover:not(:disabled){filter:brightness(1.06)}
.skp_btn[data-danger="true"]{border-color:var(--dsw-alias-state-error-primary,#f0575f);color:var(--dsw-alias-state-error-primary,#f0575f)}
.skp_pills{display:flex;flex-wrap:wrap;gap:5px;padding:0 10px 8px}
.skp_pillbtn{padding:2px 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:transparent;color:var(--dsw-alias-label-secondary);font-size:11px;cursor:pointer}
.skp_pillbtn[data-active="true"]{border-color:var(--dsw-alias-state-business-primary,#5b7cfa);background:var(--dsw-alias-state-business-tertiary,rgba(91,124,250,.14));color:var(--dsw-alias-label-primary)}
.skp_pillbtn:focus-visible{outline:none;box-shadow:0 0 0 var(--dsw-focus-ring-width) var(--dsw-focus-ring-color)}
.skp_note{padding:0 10px 8px;font-size:11px;line-height:1.6;color:var(--dsw-alias-label-tertiary)}
.skp_card{margin:0 10px 8px;padding:8px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-interactive-bg-hover-solid)}
.skp_card[data-danger="true"]{border-color:var(--dsw-alias-state-error-primary,#f0575f)}
.skp_kv{display:grid;grid-template-columns:52px 1fr;gap:2px 8px;font-size:11px;line-height:1.7}
.skp_kv dt{color:var(--dsw-alias-label-tertiary)}
.skp_kv dd{margin:0;color:var(--dsw-alias-label-primary);word-break:break-all}
.skp_err{margin:0 10px 8px;padding:6px 8px;border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-state-error-tertiary,rgba(240,87,95,.14));color:var(--dsw-alias-state-error-primary,#f0575f);font-size:11px;line-height:1.6}
.skp_toast{position:fixed;z-index:2147483001;right:18px;bottom:18px;display:flex;align-items:flex-start;gap:8px;max-width:420px;padding:9px 11px;border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-overlay,var(--dsw-specific-menu,#1d1d22));color:var(--dsw-alias-label-primary);font-size:12px;line-height:1.55;box-shadow:var(--dsw-elevation-panel)}
.skp_toast[data-tone="error"]{border-color:var(--dsw-alias-state-error-primary,#f0575f)}
.skp_toast[data-tone="ok"]{border-color:var(--dsw-alias-state-business-primary,#5b7cfa)}
.skp_toasttext{flex:1;min-width:0;word-break:break-all}
.skp_spin{display:inline-block;width:11px;height:11px;border:1.5px solid var(--dsw-alias-label-tertiary);border-right-color:transparent;border-radius:50%;animation:skp_spin .8s linear infinite}
@keyframes skp_spin{to{transform:rotate(360deg)}}
.skp_hover{position:fixed;z-index:2147483002;width:340px;padding:9px 11px;border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-overlay,var(--dsw-specific-menu,#1d1d22));color:var(--dsw-alias-label-primary);font-size:12px;line-height:1.62;box-shadow:var(--dsw-elevation-panel);pointer-events:none}
.skp_hovertitle{margin-bottom:4px;font-size:12px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.skp_hover1{font-weight:600;word-break:break-word}
.skp_hover2{margin-top:4px;padding-top:4px;border-top:1px dashed var(--dsw-alias-border-l1);font-weight:400;color:var(--dsw-alias-label-secondary);word-break:break-word}
.skp_hoverempty{font-weight:400;color:var(--dsw-alias-label-tertiary)}
.skp_gtag{flex:none;padding:1px 5px;border-radius:999px;background:var(--dsw-alias-state-business-tertiary,rgba(91,124,250,.14));color:var(--dsw-alias-state-business-primary,#5b7cfa);font-size:10px;white-space:nowrap}
.skp_row[data-note="true"] .skp_ssum{color:var(--dsw-alias-label-secondary)}
.skp_previewbtn{flex:none;display:inline-flex;align-items:center;height:20px;padding:0 7px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:transparent;color:var(--dsw-alias-label-secondary);font-size:10px;line-height:1;cursor:pointer;white-space:nowrap}
.skp_previewbtn:hover{background:var(--dsw-alias-interactive-bg-hover-solid);color:var(--dsw-alias-label-primary)}
.skp_previewbtn:focus-visible{outline:none;box-shadow:0 0 0 var(--dsw-focus-ring-width) var(--dsw-focus-ring-color)}
.skp_grip{flex:none;display:inline-flex;align-items:center;justify-content:center;width:14px;color:var(--dsw-alias-label-tertiary);cursor:grab;font-size:11px;line-height:1;user-select:none}
.skp_dragging{opacity:.45}
.skp_dropbefore{box-shadow:inset 0 2px 0 0 var(--dsw-alias-state-business-primary,#5b7cfa)}
.skp_dropafter{box-shadow:inset 0 -2px 0 0 var(--dsw-alias-state-business-primary,#5b7cfa)}
.skp_dropinside{outline:1.5px dashed var(--dsw-alias-state-business-primary,#5b7cfa);outline-offset:-1px;background:var(--dsw-alias-state-business-tertiary,rgba(91,124,250,.14))}
.skp_previewpop{position:fixed;z-index:2147483003;width:360px;max-width:calc(100vw - 16px);padding:11px 13px;border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-overlay,var(--dsw-specific-menu,#1d1d22));color:var(--dsw-alias-label-primary);box-shadow:var(--dsw-elevation-panel);font-size:12px;line-height:1.78;animation:skp_preview_in 180ms ease}
.skp_previewpop[data-closing="true"]{animation:skp_preview_out 150ms ease forwards}
.skp_previewhead{display:flex;align-items:center;gap:6px;margin-bottom:6px}
.skp_previewtitle{flex:1;min-width:0;font-size:12px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.skp_previewname{margin-left:6px;font-size:10px;font-weight:400;color:var(--dsw-alias-label-tertiary)}
.skp_previewbody{font-weight:400;word-break:break-word;white-space:pre-wrap;color:var(--dsw-alias-label-secondary)}
.skp_previewempty{color:var(--dsw-alias-label-tertiary)}
@keyframes skp_preview_in{from{opacity:0;transform:translateY(5px) scale(.98)}to{opacity:1;transform:none}}
@keyframes skp_preview_out{from{opacity:1;transform:none}to{opacity:0;transform:translateY(5px) scale(.98)}}
.skp_body[data-browse="true"]{flex:1 1 auto;min-height:0;overflow:hidden;padding:0}
.skp_browse{display:flex;flex:1 1 auto;min-height:0;width:100%}
.skp_tree{flex:none;width:196px;min-height:0;overflow-y:auto;padding:6px 4px 8px 6px;border-right:1px solid var(--dsw-alias-border-l1)}
.skp_tree::-webkit-scrollbar,.skp_paneinner::-webkit-scrollbar{width:8px}
.skp_tree::-webkit-scrollbar-thumb,.skp_paneinner::-webkit-scrollbar-thumb{background:var(--dsw-alias-border-l1);border-radius:6px}
.skp_dirline{display:flex;align-items:center;gap:2px;border-radius:var(--dsw-radius-sm);padding-right:4px;transition:background-color 120ms ease}
.skp_dirline[data-selected="true"]{background:var(--dsw-alias-state-business-tertiary,rgba(91,124,250,.14))}
.skp_dchevbtn{display:inline-flex;align-items:center;justify-content:center;width:18px;height:24px;padding:0;border:none;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-tertiary);cursor:pointer;flex:none}
button.skp_dchevbtn:hover{background:var(--dsw-alias-interactive-bg-hover-solid);color:var(--dsw-alias-label-primary)}
.skp_dchevbtn:focus-visible{outline:none;box-shadow:0 0 0 var(--dsw-focus-ring-width) var(--dsw-focus-ring-color)}
.skp_dchev{display:inline-flex;transition:transform 140ms ease}
.skp_dirline[data-open="true"] .skp_dchev{transform:rotate(90deg)}
.skp_dir{display:flex;align-items:center;gap:6px;flex:1;min-width:0;padding:5px 4px;border:none;border-radius:var(--dsw-radius-sm);background:transparent;color:inherit;cursor:pointer;text-align:left;font:inherit;font-size:12px;transition:background-color 120ms ease}
.skp_dir:hover{background:var(--dsw-alias-interactive-bg-hover-solid)}
.skp_dir:focus-visible{outline:none;box-shadow:0 0 0 var(--dsw-focus-ring-width) var(--dsw-focus-ring-color)}
.skp_dicon{display:inline-flex;align-items:center;justify-content:center;color:var(--dsw-alias-state-business-primary,#5b7cfa);flex:none}
.skp_dname{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:600;color:var(--dsw-alias-label-primary)}
.skp_dcount{flex:none;font-size:10px;color:var(--dsw-alias-label-tertiary)}
.skp_dsubcount{flex:none;font-size:10px;font-weight:400;color:var(--dsw-alias-label-tertiary);white-space:nowrap}
.skp_dchildren{display:grid;grid-template-rows:0fr;min-height:0;transition:grid-template-rows 180ms ease}
.skp_dchildren[data-open="true"]{grid-template-rows:1fr}
.skp_dchildreninner{overflow:hidden;min-height:0;transition:opacity 140ms ease;opacity:0}
.skp_dchildren[data-open="true"]>.skp_dchildreninner{opacity:1}
.skp_pane{flex:1 1 auto;min-width:0;min-height:0;display:flex;flex-direction:column;overflow:hidden}
.skp_panebar{display:flex;align-items:center;gap:6px;padding:6px 8px 4px;flex:none;min-height:22px}
.skp_crumbs{display:flex;align-items:center;gap:2px;flex:1;min-width:0;white-space:nowrap;overflow:hidden}
.skp_crumb{border:none;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:11px;padding:1px 3px;border-radius:4px;cursor:pointer;flex:none}
button.skp_crumb:hover{background:var(--dsw-alias-interactive-bg-hover-solid);color:var(--dsw-alias-label-primary)}
.skp_crumb[data-current="true"]{color:var(--dsw-alias-label-primary);font-weight:600;cursor:default}
.skp_crumbsep{color:var(--dsw-alias-label-tertiary);font-size:10px;flex:none}
.skp_panemeta{flex:none;font-size:10px;color:var(--dsw-alias-label-tertiary)}
.skp_paneinner{flex:1 1 auto;min-height:0;overflow-y:auto;padding:0 4px 8px;display:flex;flex-direction:column;gap:2px;animation:skp_pane_in 140ms cubic-bezier(.2,.7,.2,1)}
.skp_paneinner[data-dir="back"]{animation-name:skp_pane_back}
.skp_dircard{display:flex;align-items:center;gap:8px;width:100%;padding:7px 8px;border:none;border-radius:var(--dsw-radius-sm);background:transparent;color:inherit;text-align:left;cursor:pointer;font:inherit;transition:background-color 120ms ease}
.skp_dircard:hover{background:var(--dsw-alias-interactive-bg-hover-solid)}
.skp_dircard:focus-visible{outline:none;box-shadow:0 0 0 var(--dsw-focus-ring-width) var(--dsw-focus-ring-color)}
.skp_dircard .skp_gicon{width:24px;height:24px}
.skp_dircard .skp_chev{transition:transform 120ms ease}
.skp_dircard:hover .skp_chev{transform:translateX(2px)}
.skp_searchinfo{padding:2px 6px 4px;font-size:11px;color:var(--dsw-alias-label-tertiary)}
@keyframes skp_panel_in{from{opacity:0;transform:translateY(6px) scale(.985)}to{opacity:1;transform:none}}
@keyframes skp_pane_in{from{opacity:0;transform:translateX(24px)}to{opacity:1;transform:none}}
@keyframes skp_pane_back{from{opacity:0;transform:translateX(-10px)}to{opacity:1;transform:none}}
.skp_panel[data-skin="light"],.skp_hover[data-skin="light"],.skp_previewpop[data-skin="light"],.skp_toast[data-skin="light"],.skp_chip[data-skin="light"]{color-scheme:light;--dsw-alias-bg-overlay:#ffffff;--dsw-specific-menu:#ffffff;--dsw-alias-label-primary:#1c1f26;--dsw-alias-label-secondary:#4b5263;--dsw-alias-label-tertiary:#7f8594;--dsw-alias-border-l1:rgba(20,25,40,.14);--dsw-alias-interactive-bg-hover-solid:rgba(30,40,60,.06);--dsw-alias-state-business-primary:#4f6ef7;--dsw-alias-state-business-tertiary:rgba(79,110,247,.12);--dsw-alias-state-error-primary:#d94850;--dsw-alias-state-error-tertiary:rgba(217,72,80,.1);--dsw-alias-state-warning-primary:#b7791f;--dsw-elevation-panel:0 16px 40px rgba(20,25,40,.16);--dsw-focus-ring-color:rgba(79,110,247,.35)}
.skp_panel[data-skin="dark"],.skp_hover[data-skin="dark"],.skp_previewpop[data-skin="dark"],.skp_toast[data-skin="dark"],.skp_chip[data-skin="dark"]{color-scheme:dark;--dsw-alias-bg-overlay:#1b1c22;--dsw-specific-menu:#1b1c22;--dsw-alias-label-primary:#f2f3f7;--dsw-alias-label-secondary:#b6bac7;--dsw-alias-label-tertiary:#8b91a1;--dsw-alias-border-l1:rgba(255,255,255,.14);--dsw-alias-interactive-bg-hover-solid:rgba(255,255,255,.07);--dsw-alias-state-business-primary:#7aa2ff;--dsw-alias-state-business-tertiary:rgba(122,162,255,.16);--dsw-alias-state-error-primary:#ff7b84;--dsw-alias-state-error-tertiary:rgba(255,123,132,.14);--dsw-alias-state-warning-primary:#f0b85a;--dsw-elevation-panel:0 18px 50px rgba(0,0,0,.5);--dsw-focus-ring-color:rgba(122,162,255,.5)}
@media (prefers-reduced-motion:reduce){.skp_panel,.skp_paneinner,.skp_previewpop,.skp_dirline,.skp_dir,.skp_dircard,.skp_chev,.skp_dchev,.skp_dchildren,.skp_dchildreninner{animation:none!important;transition:none!important}}
`

    function installStyle() {
      if (typeof document === 'undefined') return () => {}
      const existing = document.querySelector('style[data-skill-selector="1"]')
      if (existing !== null) return () => {}
      const tag = document.createElement('style')
      tag.setAttribute('data-skill-selector', '1')
      tag.textContent = CSS
      document.head.appendChild(tag)
      return () => {
        if (tag.parentNode !== null) tag.parentNode.removeChild(tag)
      }
    }

    // ------------------------------------------------------------ building ----

    function clamp(value, min, max) {
      return Math.max(min, Math.min(max, value))
    }

    // ------------------------------------------------------- tree model ----

    function compareGroups(a, b) {
      const ao = Number.isFinite(a.order) ? a.order : 0
      const bo = Number.isFinite(b.order) ? b.order : 0
      if (ao !== bo) return ao - bo
      return String(a.title || '').localeCompare(String(b.title || ''), 'zh-CN')
    }

    /**
     * Derive the directory tree from the flat `groups` list. Every node carries
     * `children`, `childCount` and `total` (recursive skill count), so the panel
     * never depends on optional host-side tree fields.
     */
    function buildGroupTree(groups) {
      const list = Array.isArray(groups) ? groups : []
      const nodes = new Map()
      for (const group of list) {
        if (group && typeof group.id === 'string' && !nodes.has(group.id)) {
          nodes.set(group.id, { ...group, children: [] })
        }
      }
      const roots = []
      for (const node of nodes.values()) {
        const parent = node.parent ? nodes.get(node.parent) : undefined
        if (parent !== undefined && parent !== node) {
          // A malformed cycle must not drop a node out of the tree.
          let cursor = parent
          let cyclic = false
          while (cursor !== undefined) {
            if (cursor === node) { cyclic = true; break }
            cursor = cursor.parent ? nodes.get(cursor.parent) : undefined
          }
          if (!cyclic) {
            parent.children.push(node)
            continue
          }
        }
        roots.push(node)
      }
      const finalize = (node) => {
        node.children.sort(compareGroups)
        let total = Number.isFinite(node.count) ? node.count : 0
        for (const child of node.children) total += finalize(child)
        node.childCount = node.children.length
        node.total = total
        return total
      }
      roots.sort(compareGroups)
      for (const root of roots) finalize(root)
      return roots
    }

    function findGroupNode(nodes, id) {
      for (const node of nodes) {
        if (node.id === id) return node
        const hit = findGroupNode(node.children, id)
        if (hit !== null) return hit
      }
      return null
    }

    function groupCrumbs(tree, node) {
      const trail = []
      const guard = new Set()
      let cursor = node
      while (cursor !== undefined && cursor !== null && !guard.has(cursor.id)) {
        guard.add(cursor.id)
        trail.unshift({ id: cursor.id, title: cursor.title })
        cursor = cursor.parent ? findGroupNode(tree, cursor.parent) : null
      }
      return trail
    }

    function defaultGroupId(tree) {
      const potato = findGroupNode(tree, 'potato')
      if (potato !== null) return potato.id
      return tree.length > 0 ? tree[0].id : ''
    }

    /**
     * Right-pane model for one directory: crumbs, child directories first, then
     * the skills placed directly in that directory.
     */
    function buildPane(tree, skills, groupId) {
      const node = findGroupNode(tree, groupId)
      if (node === null) return null
      const favoritesOnly = node.id === FAVORITES_GROUP || node.favorites === true
      const directSkills = favoritesOnly ? skills.filter((skill) => skill.favorite === true) : skills.filter((skill) => skill.groupId === node.id)
      const entries = [
        ...node.children.map((child) => ({ kind: 'dir', group: child })),
        ...directSkills.map((skill) => ({ kind: 'skill', skill })),
      ]
      return { group: node, crumbs: groupCrumbs(tree, node), entries }
    }

    function IconButton(props) {
      return h(
        'button',
        {
          type: 'button',
          className: 'skp_iconbtn',
          title: props.title,
          'aria-label': props.title,
          'data-danger': props.danger === true ? 'true' : 'false',
          'data-active': props.active === true ? 'true' : 'false',
          disabled: props.disabled === true,
          onClick: (event) => {
            event.stopPropagation()
            props.onClick()
          },
        },
        h(props.icon, {}),
      )
    }

    function DirCard(props) {
      const group = props.group
      const hint = props.dropHint
      const isVirtual = group.id === FAVORITES_GROUP || group.favorites === true
      const hintClass = hint !== null && hint !== undefined && hint.id === group.id && (hint.kind === 'group' || hint.kind === 'skill-to-dir')
        ? (hint.kind === 'skill-to-dir' || hint.pos === 'inside' ? ' skp_dropinside' : ` skp_drop${hint.pos}`)
        : ''
      const dragging = props.drag !== null && props.drag !== undefined && props.drag.kind === 'group' && props.drag.id === group.id
      const childCount = Array.isArray(group.children) ? group.children.length : 0
      const count = Number.isFinite(group.total) ? group.total : (Number.isFinite(group.count) ? group.count : 0)
      const desc = childCount > 0
        ? `${childCount} 个子目录 · ${count} 个技能`
        : (typeof group.desc === 'string' ? group.desc : '')
      return h(
        'div',
        {
          type: 'button',
          role: 'button',
          tabIndex: 0,
          className: `skp_dircard${hintClass}${dragging ? ' skp_dragging' : ''}`,
          draggable: props.editing === true ? true : undefined,
          onClick: (event) => {
            if (props.editing === true) {
              event.preventDefault()
              return
            }
            props.onSelect()
          },
          onDragStart: props.editing === true && typeof props.onDirDragStart === 'function'
            ? (event) => props.onDirDragStart(event, group)
            : undefined,
          onDragEnd: typeof props.onDirDragEnd === 'function' ? props.onDirDragEnd : undefined,
          onDragOver: typeof props.onDirDragOver === 'function'
            ? (event) => props.onDirDragOver(event, group)
            : undefined,
          onDrop: typeof props.onDirDrop === 'function'
            ? (event) => props.onDirDrop(event, group)
            : undefined,
          title: group.desc !== '' && childCount > 0
            ? `${group.title} — ${group.desc}（${childCount} 个子目录）`
            : (desc !== '' ? `${group.title} — ${desc}` : group.title),
        },
        props.editing === true ? h('span', { className: 'skp_grip', title: '拖动目录', 'aria-hidden': 'true' }, '⠿') : null,
        h('span', { className: 'skp_gicon' }, isVirtual ? h(StarIcon, { filled: true }) : h(FolderIcon, {})),
        h(
          'span',
          { className: 'skp_gtext' },
          h('span', { className: 'skp_gname' }, group.title),
          desc !== '' ? h('span', { className: 'skp_gdesc' }, desc) : null,
        ),
        props.editing === true && !isVirtual && typeof props.onDirDelete === 'function'
          ? h(IconButton, {
              icon: TrashIcon,
              title: `删除目录「${group.title}」`,
              danger: true,
              onClick: () => props.onDirDelete(group),
            })
          : null,
        h('span', { className: 'skp_count' }, String(count)),
        h('span', { className: 'skp_chev' }, h(ChevronIcon, {})),
      )
    }

    function focusDirRow(target, current, delta) {
      if (target === null || target === undefined || typeof target.closest !== 'function') return
      const container = target.closest('.skp_tree')
      if (container === null || typeof container.querySelectorAll !== 'function') return
      const rows = Array.from(container.querySelectorAll('.skp_dir'))
      const index = rows.indexOf(current)
      if (index < 0) return
      const next = rows[index + delta]
      if (next !== undefined && typeof next.focus === 'function') next.focus()
    }

    function onDirKey(event, node, ctx) {
      const key = event.key
      if (key === 'Enter' || key === ' ') {
        event.preventDefault()
        ctx.onSelect(node.id)
        return
      }
      if (key === 'ArrowRight') {
        if (!ctx.hasKids) return
        event.preventDefault()
        if (!ctx.isOpen) ctx.onToggle(node.id)
        else focusDirRow(event.currentTarget, event.currentTarget, 1)
        return
      }
      if (key === 'ArrowLeft') {
        event.preventDefault()
        if (ctx.hasKids && ctx.isOpen) ctx.onToggle(node.id)
        else if (node.parent) ctx.onSelect(node.parent, 'back')
        return
      }
      if (key === 'ArrowDown') {
        event.preventDefault()
        focusDirRow(event.currentTarget, event.currentTarget, 1)
        return
      }
      if (key === 'ArrowUp') {
        event.preventDefault()
        focusDirRow(event.currentTarget, event.currentTarget, -1)
      }
    }

    function DirTree(props) {
      const nodes = Array.isArray(props.nodes) ? props.nodes : []
      const depth = props.depth || 0
      const rootOnly = props.rootOnly === true
      const selectedId = props.selectedId
      const collapsed = props.collapsed || {}
      return h(
        React.Fragment,
        null,
        ...nodes.map((node) => {
          const kids = Array.isArray(node.children) ? node.children : []
          const hasKids = kids.length > 0
          const showsKids = hasKids && rootOnly !== true
          const isOpen = showsKids && collapsed[node.id] !== true
          const count = Number.isFinite(node.total) ? node.total : (Number.isFinite(node.count) ? node.count : 0)
          const hint = props.dropHint
          const hintClass = hint !== null && hint !== undefined && hint.id === node.id
            ? (hint.kind === 'skill-to-dir' || hint.pos === 'inside' ? ' skp_dropinside' : ` skp_drop${hint.pos}`)
            : ''
          const dragging = props.drag !== null && props.drag !== undefined && props.drag.kind === 'group' && props.drag.id === node.id
          return h(
            React.Fragment,
            { key: node.id },
            h(
              'div',
              {
                className: `skp_dirline${hintClass}${dragging ? ' skp_dragging' : ''}`,
                'data-selected': node.id === selectedId ? 'true' : 'false',
                'data-open': isOpen ? 'true' : 'false',
                'data-depth': String(depth),
                style: { paddingLeft: `${depth * 14}px` },
                draggable: props.editing === true ? true : undefined,
                onDragStart: props.editing === true && typeof props.onDirDragStart === 'function'
                  ? (event) => props.onDirDragStart(event, node)
                  : undefined,
                onDragEnd: typeof props.onDirDragEnd === 'function' ? props.onDirDragEnd : undefined,
                onDragOver: typeof props.onDirDragOver === 'function'
                  ? (event) => props.onDirDragOver(event, node)
                  : undefined,
                onDrop: typeof props.onDirDrop === 'function'
                  ? (event) => props.onDirDrop(event, node)
                  : undefined,
              },
              props.editing === true ? h('span', { className: 'skp_grip', title: '拖动目录', 'aria-hidden': 'true' }, '⠿') : null,
              showsKids
                ? h('button', {
                    type: 'button',
                    className: 'skp_dchevbtn',
                    title: isOpen ? '折叠子目录' : '展开子目录',
                    'aria-label': isOpen ? '折叠子目录' : '展开子目录',
                    'aria-expanded': isOpen ? 'true' : 'false',
                    onClick: (event) => {
                      event.stopPropagation()
                      props.onToggle(node.id)
                    },
                  }, h('span', { className: 'skp_dchev' }, h(ChevronIcon, {})))
                : h('span', { className: 'skp_dchevbtn' }),
              h(
                'button',
                {
                  type: 'button',
                  className: 'skp_dir',
                  role: 'treeitem',
                  'data-group': node.id,
                  'aria-expanded': showsKids ? (isOpen ? 'true' : 'false') : undefined,
                  onClick: () => props.onSelect(node.id),
                  onKeyDown: (event) => onDirKey(event, node, {
                    hasKids: showsKids,
                    isOpen,
                    onSelect: props.onSelect,
                    onToggle: props.onToggle,
                  }),
                },
                h('span', { className: 'skp_dicon' }, node.id === FAVORITES_GROUP || node.favorites === true ? h(StarIcon, { filled: true }) : h(FolderIcon, {})),
                h('span', { className: 'skp_dname', title: node.title }, node.title),
                hasKids ? h('span', { className: 'skp_dsubcount', title: `${kids.length} 个二级子目录` }, `（${kids.length}）`) : null,
                h('span', { className: 'skp_dcount' }, String(count)),
              ),
              props.editing === true && node.id !== FAVORITES_GROUP && node.favorites !== true && typeof props.onDirDelete === 'function'
                ? h(IconButton, {
                    icon: TrashIcon,
                    title: `删除目录「${node.title}」`,
                    danger: true,
                    onClick: () => props.onDirDelete(node),
                  })
                : null,
            ),
            showsKids
              ? h(
                  'div',
                  { className: 'skp_dchildren', 'data-open': isOpen ? 'true' : 'false', 'data-parent': node.id },
                  h('div', { className: 'skp_dchildreninner' },
                    h(DirTree, {
                      nodes: kids,
                      depth: depth + 1,
                      selectedId,
                      collapsed,
                      onSelect: props.onSelect,
                      onToggle: props.onToggle,
                      editing: props.editing,
                      drag: props.drag,
                      dropHint: props.dropHint,
                      onDirDragStart: props.onDirDragStart,
                      onDirDragOver: props.onDirDragOver,
                      onDirDrop: props.onDirDrop,
                      onDirDragEnd: props.onDirDragEnd,
                      onDirDelete: props.onDirDelete,
                    }),
                  ),
                )
              : null,
          )
        }),
      )
    }

    function DirPane(props) {
      const search = props.search
      if (search !== null && search !== undefined) {
        return h(
          'div',
          { className: 'skp_pane' },
          h(
            'div',
            { className: 'skp_paneinner', key: `search:${search.query}`, 'data-dir': 'forward' },
            h('div', { className: 'skp_searchinfo' }, `搜索「${search.query}」 · ${search.matches.length} 个结果`),
            search.matches.length === 0
              ? h('div', { className: 'skp_empty' }, `没有匹配「${search.query}」的技能`)
              : search.matches.slice(0, 40).map((skill) =>
                  h(SkillRow, {
                    key: skill.name,
                    skill,
                    groupTitle: search.groupTitleOf(skill.groupId),
                    forceActions: true,
                    onInsert: props.onInsert,
                    onEdit: props.onEdit,
                    onTip: props.onTip,
                    onTipEnd: props.onTipEnd,
                    onReveal: props.onReveal,
                    onDelete: props.onDelete,
                    onPreview: props.onPreview,
                    onFavorite: props.onFavorite,
                  }),
                ),
          ),
        )
      }
      const pane = props.pane
      if (pane === null || pane === undefined) {
        return h('div', { className: 'skp_pane' }, h('div', { className: 'skp_empty' }, '点击左侧目录，查看里面的内容'))
      }
      const group = pane.group
      const dirs = pane.entries.filter((entry) => entry.kind === 'dir')
      const skillEntries = pane.entries.filter((entry) => entry.kind === 'skill')
      const mixed = dirs.length > 0 && skillEntries.length > 0
      return h(
        'div',
        { className: 'skp_pane' },
        h(
          'div',
          { className: 'skp_panebar' },
          h(
            'div',
            { className: 'skp_crumbs' },
            ...pane.crumbs.map((crumb, index) =>
              h(
                React.Fragment,
                { key: crumb.id },
                index > 0 ? h('span', { className: 'skp_crumbsep' }, '›') : null,
                index === pane.crumbs.length - 1
                  ? h('span', { className: 'skp_crumb', 'data-current': 'true' }, crumb.title)
                  : h('button', {
                      type: 'button',
                      className: 'skp_crumb',
                      onClick: () => props.onSelect(crumb.id, 'back'),
                    }, crumb.title),
              ),
            ),
          ),
          h('span', { className: 'skp_panemeta' }, `${Number.isFinite(group.total) ? group.total : group.count} 个技能`),
        ),
        h(
          'div',
          { className: 'skp_paneinner', key: `${group.id}:${props.navSeq || 0}`, 'data-dir': props.dir || 'forward' },
          pane.entries.length === 0
            ? (group.id === FAVORITES_GROUP || group.favorites === true
                ? h('div', { className: 'skp_empty' }, '还没有收藏的技能', h('br'), null, '点击技能行左侧的星标即可收藏')
                : h('div', { className: 'skp_empty' }, '这个目录还是空的', h('br'), null, '点右上角 ＋ 把技能装进来'))
            : null,
          mixed ? h('div', { className: 'skp_sect' }, '子目录') : null,
          ...dirs.map((entry) => h(DirCard, {
            key: `d:${entry.group.id}`,
            group: entry.group,
            editing: props.editing,
            drag: props.drag,
            dropHint: props.dropHint,
            onSelect: () => props.onSelect(entry.group.id, 'forward'),
            onDirDragStart: props.onDirDragStart,
            onDirDragOver: props.onDirDragOver,
            onDirDrop: props.onDirDrop,
            onDirDragEnd: props.onDirDragEnd,
            onDirDelete: props.onDirDelete,
          })),
          mixed ? h('div', { className: 'skp_sect' }, '技能') : null,
          ...skillEntries.map((entry) => h(SkillRow, {
            key: `s:${entry.skill.name}`,
            skill: entry.skill,
            onInsert: props.onInsert,
            onEdit: props.onEdit,
            onTip: props.onTip,
            onTipEnd: props.onTipEnd,
            onReveal: props.onReveal,
            onDelete: props.onDelete,
            editing: props.editing,
            drag: props.drag,
            dropHint: props.dropHint,
            onSkillDragStart: props.onSkillDragStart,
            onSkillDragOver: props.onSkillDragOver,
            onSkillDrop: props.onSkillDrop,
            onSkillDragEnd: props.onSkillDragEnd,
            onPreview: props.onPreview,
            onFavorite: props.onFavorite,
          })),
        ),
      )
    }

    function BrowseView(props) {
      return h(
        'div',
        { className: 'skp_browse' },
        h(
          'div',
          {
            className: 'skp_tree',
            role: 'tree',
            'aria-label': '目录',
            onDragOver: props.editing === true ? props.onTreeDragOver : undefined,
            onDrop: props.editing === true ? props.onTreeDrop : undefined,
          },
          props.tree.length === 0
            ? h('div', { className: 'skp_empty' }, '还没有目录')
            : h(DirTree, {
                nodes: props.tree,
                depth: 0,
                rootOnly: true,
                selectedId: props.activeId,
                collapsed: props.collapsed,
                onSelect: props.onSelect,
                onToggle: props.onToggle,
                editing: props.editing,
                drag: props.drag,
                dropHint: props.dropHint,
                onDirDragStart: props.onDirDragStart,
                onDirDragOver: props.onDirDragOver,
                onDirDrop: props.onDirDrop,
                onDirDragEnd: props.onDirDragEnd,
                onDirDelete: props.onDirDelete,
              }),
        ),
        h(DirPane, {
          pane: props.pane,
          search: props.search,
          dir: props.paneDir,
          navSeq: props.navSeq,
          editing: props.editing,
          drag: props.drag,
          dropHint: props.dropHint,
          onSelect: props.onSelect,
          onInsert: props.onInsert,
          onEdit: props.onEdit,
          onReveal: props.onReveal,
          onDelete: props.onDelete,
          onTip: props.onTip,
          onTipEnd: props.onTipEnd,
          onPreview: props.onPreview,
          onFavorite: props.onFavorite,
          onDirDragStart: props.onDirDragStart,
          onDirDragOver: props.onDirDragOver,
          onDirDrop: props.onDirDrop,
          onDirDragEnd: props.onDirDragEnd,
          onDirDelete: props.onDirDelete,
          onSkillDragStart: props.onSkillDragStart,
          onSkillDragOver: props.onSkillDragOver,
          onSkillDrop: props.onSkillDrop,
          onSkillDragEnd: props.onSkillDragEnd,
        }),
      )
    }

    function SkillRow(props) {
      const skill = props.skill
      const note = typeof skill.intro === 'string' ? skill.intro : ''
      const notePlain = typeof skill.introPlain === 'string' ? skill.introPlain : ''
      const hasNote = note !== '' || notePlain !== ''
      const hint = props.dropHint
      const hintClass = hint !== null && hint !== undefined && hint.kind === 'skill' && hint.id === skill.name
        ? ` skp_drop${hint.pos}`
        : ''
      const dragging = props.drag !== null && props.drag !== undefined && props.drag.kind === 'skill' && props.drag.name === skill.name
      return h(
        'div',
        {
          className: `skp_row${hintClass}${dragging ? ' skp_dragging' : ''}`,
          role: 'button',
          tabIndex: 0,
          draggable: props.editing === true ? true : undefined,
          'data-invalid': skill.valid ? 'false' : 'true',
          'data-note': hasNote ? 'true' : 'false',
          title: skill.valid ? `插入 /${skill.name}` : `${skill.name}：缺少可解析的 SKILL.md`,
          onClick: () => {
            if (props.editing === true) return
            props.onInsert(skill)
          },
          onDragStart: props.editing === true && typeof props.onSkillDragStart === 'function'
            ? (event) => props.onSkillDragStart(event, skill)
            : undefined,
          onDragEnd: typeof props.onSkillDragEnd === 'function' ? props.onSkillDragEnd : undefined,
          onDragOver: typeof props.onSkillDragOver === 'function'
            ? (event) => props.onSkillDragOver(event, skill)
            : undefined,
          onDrop: typeof props.onSkillDrop === 'function'
            ? (event) => props.onSkillDrop(event, skill)
            : undefined,
          onMouseEnter: (event) => {
            if (props.editing === true) return
            if (typeof props.onTip === 'function') props.onTip(skill, event.currentTarget)
          },
          onMouseLeave: () => {
            if (typeof props.onTipEnd === 'function') props.onTipEnd()
          },
          onFocus: (event) => {
            if (typeof props.onTip === 'function') props.onTip(skill, event.currentTarget)
          },
          onBlur: () => {
            if (typeof props.onTipEnd === 'function') props.onTipEnd()
          },
          onKeyDown: (event) => {
            if (props.editing === true) return
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              props.onInsert(skill)
            }
          },
        },
        props.editing === true ? h('span', { className: 'skp_grip', title: '拖动技能', 'aria-hidden': 'true' }, '⠿') : null,
        h(
          'button',
          {
            type: 'button',
            className: 'skp_favbtn',
            title: skill.favorite === true ? '取消收藏' : '收藏',
            'aria-label': skill.favorite === true ? `取消收藏 ${skill.title}` : `收藏 ${skill.title}`,
            'aria-pressed': skill.favorite === true ? 'true' : 'false',
            'data-active': skill.favorite === true ? 'true' : 'false',
            onClick: (event) => {
              event.stopPropagation()
              if (typeof props.onFavorite === 'function') props.onFavorite(skill)
            },
          },
          h(StarIcon, { filled: skill.favorite === true }),
        ),
        h(
          'span',
          { className: 'skp_stext' },
          h('span', { className: 'skp_sname' }, skill.title),
          h(
            'span',
            { className: 'skp_ssub' },
            skill.valid ? `/${skill.name}` : `/${skill.name} · 缺少 SKILL.md`,
          ),
          // The description is editable from the pencil button, so it is worth
          // showing even when the skill itself is fine.
          skill.valid && skill.summary !== '' ? h('span', { className: 'skp_ssum' }, skill.summary) : null,
        ),
        skill.valid ? null : h('span', { className: 'skp_warn', title: '缺少 SKILL.md，这个技能不会生效' }, h(WarnIcon, { size: 11 }), '缺 SKILL.md'),
        props.groupTitle !== undefined && props.groupTitle !== '' ? h('span', { className: 'skp_pill' }, props.groupTitle) : null,
        h(
          'button',
          {
            type: 'button',
            className: 'skp_previewbtn',
            title: `功能预览：${skill.title}`,
            onClick: (event) => {
              event.stopPropagation()
              if (typeof props.onPreview === 'function') props.onPreview(skill, event.currentTarget)
            },
          },
          '功能预览',
        ),
        h(
          'span',
          { className: `skp_actions${props.forceActions ? ' skp_act-open' : ''}` },
          h(IconButton, { icon: PencilIcon, title: '编辑技能（简介 / 目录）', onClick: () => props.onEdit(skill) }),
          h(IconButton, { icon: FolderIcon, title: '在资源管理器中打开', onClick: () => props.onReveal(skill) }),
          h(IconButton, { icon: TrashIcon, title: '删除到 .trash', danger: true, onClick: () => props.onDelete(skill) }),
        ),
      )
    }

    function Pills(props) {
      return h(
        'div',
        { className: 'skp_pills' },
        props.groups.map((group) =>
          h(
            'button',
            {
              key: group.id,
              type: 'button',
              className: 'skp_pillbtn',
              'data-active': group.id === props.activeId ? 'true' : 'false',
              onClick: () => props.onSelect(group.id),
            },
            group.title,
          ),
        ),
      )
    }

    function InstallForm(props) {
      return h(
        'div',
        null,
        h('div', { className: 'skp_sect' }, '安装技能'),
        h(
          'div',
          { className: 'skp_field' },
          h('span', { className: 'skp_label' }, '1 · 安装到哪个目录'),
          null,
        ),
        h(Pills, { groups: props.groups, activeId: props.groupId, onSelect: props.onSelectGroup }),
        h(
          'div',
          { className: 'skp_field' },
          h('input', {
            className: 'skp_input',
            placeholder: '新建目录名（留空则不新建）',
            value: props.newGroup,
            maxLength: 24,
            onChange: (event) => props.onNewGroup(event.target.value),
          }),
        ),
        h('div', { className: 'skp_sect' }, '2 · 技能来源'),
        h(
          'div',
          { className: 'skp_field' },
          h('input', {
            className: 'skp_input',
            placeholder: '文件夹或 .zip 的绝对路径',
            value: props.source,
            spellCheck: false,
            onChange: (event) => props.onSource(event.target.value),
          }),
        ),
        h('div', { className: 'skp_sect' }, '3 · 技能简介（可选）'),
        h(
          'div',
          { className: 'skp_field' },
          h('textarea', {
            className: 'skp_textarea',
            placeholder: '一句话说明这个技能干什么用，会显示在列表里',
            value: props.intro,
            maxLength: 200,
            onChange: (event) => props.onIntro(event.target.value),
          }),
        ),
        h('div', { className: 'skp_hint' }, '留空则用 SKILL.md 里 description 的摘要。'),
        h(
          'div',
          { className: 'skp_btnrow' },
          h('button', { type: 'button', className: 'skp_btn', disabled: props.busy, onClick: () => props.onBrowse('folder') }, h(FolderIcon, {}), '浏览文件夹'),
          h('button', { type: 'button', className: 'skp_btn', disabled: props.busy, onClick: () => props.onBrowse('zip') }, h(ArchiveIcon, {}), '浏览 .zip'),
        ),
        props.error !== '' ? h('div', { className: 'skp_err' }, props.error) : null,
        props.existing !== '' ? h('div', { className: 'skp_err' }, `技能「${props.existing}」已经存在。再按一次「安装」会用新内容替换它（旧目录进 .trash）。`) : null,
        h(
          'div',
          { className: 'skp_btnrow' },
          h('button', { type: 'button', className: 'skp_btn', 'data-primary': 'true', disabled: props.busy || props.source.trim() === '', onClick: props.onInstall }, props.busy ? h('span', { className: 'skp_spin' }) : h(CheckIcon, {}), props.existing !== '' ? '覆盖安装' : '安装'),
          h('button', { type: 'button', className: 'skp_btn', disabled: props.busy, onClick: props.onCancel }, '取消'),
        ),
        h('div', { className: 'skp_note' }, '安装只会把技能复制到 skills 目录，不改动来源。同名目录会先移进 .trash。'),
      )
    }

    function DeleteCard(props) {
      const skill = props.skill
      return h(
        'div',
        null,
        h('div', { className: 'skp_sect' }, '删除技能'),
        h(
          'div',
          { className: 'skp_card', 'data-danger': 'true' },
          h(
            'dl',
            { className: 'skp_kv' },
            h('dt', null, '技能'),
            h('dd', null, skill.title),
            h('dt', null, '目录'),
            h('dd', null, skill.dir),
            h('dt', null, '体积'),
            h('dd', null, `${skill.files} 个文件 · ${formatBytes(skill.bytes)}`),
          ),
        ),
        h('div', { className: 'skp_note' }, '删除＝移动到 skills\\.trash，30 天内可手动恢复；不会直接抹掉磁盘内容。'),
        props.error !== '' ? h('div', { className: 'skp_err' }, props.error) : null,
        h(
          'div',
          { className: 'skp_btnrow' },
          h('button', { type: 'button', className: 'skp_btn', 'data-danger': 'true', disabled: props.busy, onClick: props.onConfirm }, props.busy ? h('span', { className: 'skp_spin' }) : h(TrashIcon, {}), '删除'),
          h('button', { type: 'button', className: 'skp_btn', disabled: props.busy, onClick: props.onReveal }, h(FolderIcon, {}), '打开路径'),
          h('button', { type: 'button', className: 'skp_btn', disabled: props.busy, onClick: props.onCancel }, '取消'),
        ),
      )
    }

    function EditCard(props) {
      const skill = props.skill
      return h(
        'div',
        null,
        h('div', { className: 'skp_sect' }, '编辑技能'),
        h(
          'div',
          { className: 'skp_card' },
          h(
            'dl',
            { className: 'skp_kv' },
            h('dt', null, '技能'),
            h('dd', null, skill.title),
            h('dt', null, '目录'),
            h('dd', null, skill.dir),
          ),
        ),
        h('div', { className: 'skp_sect' }, '技能标题（列表、悬停卡片与预览顶部）'),
        h(
          'div',
          { className: 'skp_field' },
          h('input', {
            className: 'skp_input',
            type: 'text',
            placeholder: props.autoTitle !== '' ? `留空恢复自动标题：${props.autoTitle}` : '留空恢复自动标题',
            value: props.title,
            maxLength: 40,
            onChange: (event) => props.onTitle(event.target.value),
          }),
        ),
        h('div', { className: 'skp_hint' }, '自定义列表里显示的技能标题；清空后恢复 SKILL.md 的自动标题。'),
        h('div', { className: 'skp_sect' }, '技能简介 · 第一层（专业说法，粗体显示）'),
        h(
          'div',
          { className: 'skp_field' },
          h('textarea', {
            className: 'skp_textarea',
            placeholder: '一句话说明这个技能干什么用，会显示在列表里',
            value: props.intro,
            maxLength: 200,
            onChange: (event) => props.onIntro(event.target.value),
          }),
        ),
        h('div', { className: 'skp_sect' }, '技能简介 · 第二层（大白话，常规字重）'),
        h(
          'div',
          { className: 'skp_field' },
          h('textarea', {
            className: 'skp_textarea',
            placeholder: '再用大白话讲一遍，鼠标悬停时显示在第二行',
            value: props.introPlain,
            maxLength: 200,
            onChange: (event) => props.onIntroPlain(event.target.value),
          }),
        ),
        h(
          'div',
          { className: 'skp_hint' },
          props.intro.trim() === ''
            ? `第一层留空时用 SKILL.md 的摘要：${skill.autoSummary || '（没有 description）'}`
            : '两行都会显示在悬停卡片里；第一层清空后回到 SKILL.md 的摘要。',
        ),
        h('div', { className: 'skp_sect' }, '所属目录'),
        h(Pills, { groups: props.groups, activeId: props.groupId, onSelect: props.onSelectGroup }),
        props.error !== '' ? h('div', { className: 'skp_err' }, props.error) : null,
        h(
          'div',
          { className: 'skp_btnrow' },
          h('button', { type: 'button', className: 'skp_btn', 'data-primary': 'true', disabled: props.busy, onClick: props.onSave }, props.busy ? h('span', { className: 'skp_spin' }) : h(CheckIcon, {}), '保存'),
          h('button', { type: 'button', className: 'skp_btn', disabled: props.busy, onClick: props.onReveal }, h(FolderIcon, {}), '打开路径'),
          h('button', { type: 'button', className: 'skp_btn', disabled: props.busy, onClick: props.onCancel }, '取消'),
        ),
      )
    }

    function GroupAdmin(props) {
      const draftOf = (group) => {
        const typed = props.draft[group.id]
        return typeof typed === 'string' ? typed : group.title
      }
      return h(
        'div',
        null,
        h('div', { className: 'skp_sect' }, '新增 / 编辑目录'),
        props.groups.map((group) =>
          h(
            'div',
            { className: 'skp_adminrow', key: group.id },
            h('input', {
              className: 'skp_input',
              value: draftOf(group),
              maxLength: 24,
              'data-virtual': group.virtual === true ? 'true' : 'false',
              onChange: (event) => props.onType(group.id, event.target.value),
            }),
            h('span', { className: 'skp_count', title: `${group.count} 个技能` }, String(group.count)),
            h(IconButton, {
              icon: CheckIcon,
              title: '保存目录名',
              disabled: props.busy || group.virtual === true || draftOf(group).trim() === '' || draftOf(group).trim() === group.title,
              onClick: () => props.onRename(group, draftOf(group)),
            }),
            h(IconButton, {
              icon: TrashIcon,
              title: group.virtual === true
                ? '「未分类」不能删除'
                : `删除目录「${group.title}」`,
              disabled: props.busy || group.virtual === true,
              danger: true,
              onClick: () => props.onDelete(group),
            }),
          ),
        ),
        h('div', { className: 'skp_adminmeta' }, '删除目录会一并删除它的子目录，里面的技能会移到「未分类」；改名会影响所有引用它的地方。'),
        h(
          'div',
          { className: 'skp_field', style: { paddingTop: '8px' } },
          h('input', {
            className: 'skp_input',
            placeholder: '新目录名，例如：后期',
            value: props.newGroup,
            maxLength: 24,
            onChange: (event) => props.onNewGroup(event.target.value),
          }),
        ),
        props.error !== '' ? h('div', { className: 'skp_err' }, props.error) : null,
        h(
          'div',
          { className: 'skp_btnrow' },
          h('button', {
            type: 'button',
            className: 'skp_btn',
            'data-primary': 'true',
            disabled: props.busy || props.newGroup.trim() === '',
            onClick: props.onCreate,
          }, h(FolderPlusIcon, {}), '新建目录'),
          h('button', { type: 'button', className: 'skp_btn', disabled: props.busy, onClick: props.onCancel }, '返回'),
        ),
      )
    }

    // ------------------------------------------------------------- picker -----

    function SkillSelector(props) {
      const inputActions = props.inputActions
      const useInput = props.useInput
      const locked = props.locked === true

      const draft = typeof useInput === 'function'
        ? useInput((state) => (state !== null && state !== undefined && typeof state.draft === 'string' ? state.draft : ''))
        : ''

      const [open, setOpen] = React.useState(false)
      const [anchor, setAnchor] = React.useState(null)
      const [view, setView] = React.useState({ kind: 'browse' })
      const [selectedId, setSelectedId] = React.useState('')
      const [collapsed, setCollapsed] = React.useState({})
      const [paneDir, setPaneDir] = React.useState('forward')
      const [navSeq, setNavSeq] = React.useState(0)
      const [editing, setEditing] = React.useState(false)
      const [drag, setDrag] = React.useState(null)
      const [dropHint, setDropHint] = React.useState(null)
      const [data, setData] = React.useState(null)
      const [loading, setLoading] = React.useState(false)
      const [busy, setBusy] = React.useState(false)
      const [query, setQuery] = React.useState('')
      const [error, setError] = React.useState('')
      const [form, setForm] = React.useState({ groupId: '', newGroup: '', source: '', existing: '', intro: '' })
      const [edit, setEdit] = React.useState({ name: '', intro: '', introPlain: '', groupId: '', title: '', autoTitle: '' })
      const [groupDraft, setGroupDraft] = React.useState({})
      const [groupNew, setGroupNew] = React.useState('')
      const [toast, setToast] = React.useState(null)
      const [skin, setSkin] = React.useState(() => {
        try {
          return window.localStorage.getItem(SKIN_STORAGE_KEY) === 'dark' ? 'dark' : 'light'
        } catch {
          return 'light'
        }
      })
      // Hover card for a skill row: { skill, top, left, above } or null.
      const [tip, setTip] = React.useState(null)
      const [preview, setPreview] = React.useState(null)
      const tipTimer = React.useRef(null)
      const previewTimer = React.useRef(null)
      const previewRef = React.useRef(null)
      const dragRef = React.useRef(null)
      const btnRef = React.useRef(null)
      const panelRef = React.useRef(null)
      const searchRef = React.useRef(null)

      const hideTip = React.useCallback(() => {
        if (tipTimer.current !== null) {
          clearTimeout(tipTimer.current)
          tipTimer.current = null
        }
        setTip(null)
      }, [])

      /** Fade the feature-preview dialog out, then unmount it. */
      const closePreview = React.useCallback(() => {
        if (previewTimer.current !== null) {
          clearTimeout(previewTimer.current)
          previewTimer.current = null
        }
        setPreview((current) => (current === null ? null : { ...current, closing: true }))
        previewTimer.current = setTimeout(() => {
          setPreview(null)
          previewTimer.current = null
        }, 150)
      }, [])

      const showPreview = React.useCallback((skill, element, toggle) => {
        if (previewTimer.current !== null) {
          clearTimeout(previewTimer.current)
          previewTimer.current = null
        }
        if (preview !== null && preview.skill.name === skill.name && preview.closing !== true) {
          if (toggle !== false) closePreview()
          return
        }
        hideTip()
        const rect = element.getBoundingClientRect()
        const width = 360
        const estimatedHeight = 180
        let left = rect.right + 10
        if (left + width > window.innerWidth - 8) left = rect.left - width - 10
        left = clamp(left, 8, Math.max(8, window.innerWidth - width - 8))
        const roomBelow = window.innerHeight - rect.bottom
        const above = roomBelow < estimatedHeight + 12 && rect.top > estimatedHeight + 12
        setPreview({
          skill,
          left,
          top: above ? rect.top - 8 : rect.bottom + 8,
          above,
          closing: false,
        })
      }, [preview, closePreview, hideTip])

      /**
       * Show the full note after a short hover delay. The card is fixed-position
       * so the panel's own scroll container cannot clip it.
       */
      const showTip = React.useCallback((skill, element) => {
        if (tipTimer.current !== null) clearTimeout(tipTimer.current)
        const note = typeof skill.intro === 'string' ? skill.intro : ''
        const notePlain = typeof skill.introPlain === 'string' ? skill.introPlain : ''
        const fallback = typeof skill.summary === 'string' ? skill.summary : ''
        if (note === '' && notePlain === '' && fallback === '') return
        tipTimer.current = setTimeout(() => {
          const rect = element.getBoundingClientRect()
          const width = 340
          const left = clamp(rect.left + 8, 8, Math.max(8, window.innerWidth - width - 8))
          const roomBelow = window.innerHeight - rect.bottom
          const above = roomBelow < 140
          setTip({
            skill,
            note,
            notePlain,
            fallback,
            left,
            // Above: anchor to the row's top edge and lift with translateY(-100%).
            top: above ? Math.max(8, rect.top - 6) : rect.bottom + 6,
            above,
          })
        }, 260)
      }, [])

      const notify = React.useCallback((text, tone) => {
        setToast({ text, tone: tone || 'info', at: Date.now() })
      }, [])

      const toggleSkin = React.useCallback(() => {
        setSkin((current) => {
          const next = current === 'dark' ? 'light' : 'dark'
          try {
            window.localStorage.setItem(SKIN_STORAGE_KEY, next)
          } catch {}
          return next
        })
      }, [])

      // Toasts self-dismiss; a second toast replaces the first.
      React.useEffect(() => {
        if (toast === null) return undefined
        const timer = setTimeout(() => setToast(null), toast.tone === 'error' ? 5200 : 3200)
        return () => clearTimeout(timer)
      }, [toast])

      const load = React.useCallback(async () => {
        setLoading(true)
        setError('')
        try {
          const snapshot = await callApi('/state')
          setData(decodeState(snapshot))
          setError('')
        } catch (err) {
          setError(err.status === 401 ? '宿主未授权（请从 DSH 页面打开）' : err.message)
        } finally {
          setLoading(false)
        }
      }, [])

      const openPanel = () => {
        const button = btnRef.current
        if (button === null) return
        const rect = button.getBoundingClientRect()
        const spaceAbove = rect.top - 16
        const cap = Math.min(MAX_PANEL_HEIGHT, Math.max(MIN_PANEL_HEIGHT, spaceAbove))
        const width = Math.min(PANEL_WIDTH, Math.max(320, window.innerWidth - 16))
        setAnchor({
          left: clamp(rect.left, 8, Math.max(8, window.innerWidth - width - 8)),
          bottom: window.innerHeight - rect.top + 6,
          maxHeight: cap,
        })
        setView({ kind: 'browse' })
        setCollapsed({})
        setPaneDir('forward')
        setSelectedId('')
        setNavSeq(0)
        setEditing(false)
        dragRef.current = null
        setDrag(null)
        setDropHint(null)
        if (previewTimer.current !== null) {
          clearTimeout(previewTimer.current)
          previewTimer.current = null
        }
        setPreview(null)
        setQuery('')
        setError('')
        setOpen(true)
        void load()
      }

      const closePanel = React.useCallback(() => {
        setOpen(false)
        setView({ kind: 'browse' })
        setQuery('')
        dragRef.current = null
        setDrag(null)
        setDropHint(null)
        setEditing(false)
        if (previewTimer.current !== null) {
          clearTimeout(previewTimer.current)
          previewTimer.current = null
        }
        setPreview(null)
        hideTip()
      }, [hideTip])

      React.useEffect(() => {
        if (!open) return undefined
        const onPointerDown = (event) => {
          const target = event.target
          if (preview !== null) {
            const inPopover = previewRef.current !== null && previewRef.current.contains(target)
            const onPreviewButton = typeof target.closest === 'function' && target.closest('.skp_previewbtn') !== null
            if (!inPopover && !onPreviewButton) closePreview()
          }
          if (btnRef.current !== null && btnRef.current.contains(target)) return
          if (panelRef.current !== null && panelRef.current.contains(target)) return
          if (previewRef.current !== null && previewRef.current.contains(target)) return
          closePanel()
        }
        const onKeyDown = (event) => {
          if (event.key !== 'Escape') return
          event.stopPropagation()
          if (preview !== null) {
            closePreview()
            return
          }
          hideTip()
          if (view.kind === 'install' || view.kind === 'delete' || view.kind === 'edit' || view.kind === 'groups-admin') {
            const groupId = view.groupId
            setView({ kind: 'browse' })
            if (typeof groupId === 'string' && groupId !== '') setSelectedId(groupId)
            return
          }
          closePanel()
          btnRef.current?.focus?.()
        }
        document.addEventListener('pointerdown', onPointerDown, true)
        document.addEventListener('keydown', onKeyDown, true)
        const onScroll = () => {
          hideTip()
          if (preview !== null) closePreview()
        }
        document.addEventListener('scroll', onScroll, true)
        const onResize = () => closePanel()
        window.addEventListener('resize', onResize)
        return () => {
          document.removeEventListener('pointerdown', onPointerDown, true)
          document.removeEventListener('keydown', onKeyDown, true)
          document.removeEventListener('scroll', onScroll, true)
          window.removeEventListener('resize', onResize)
        }
      }, [open, view, closePanel, hideTip, preview, closePreview])

      const applyState = (payload) => {
        if (payload && payload.state) setData(decodeState(payload.state))
      }

      const insertSkill = (skill) => {
        if (inputActions === undefined) return
        if (!skill.valid) {
          notify(`「${skill.name}」缺少 SKILL.md，插入也不会生效`, 'error')
          return
        }
        const insertion = inputActions.captureInsertion()
        const before = insertion.start > 0 ? draft.slice(0, insertion.start) : ''
        const prefix = before !== '' && !/\s$/.test(before) ? ' ' : ''
        const applied = inputActions.insertText(`${prefix}/${skill.name} `, insertion)
        if (!applied) {
          const retry = inputActions.captureInsertion()
          const head = retry.start > 0 ? draft.slice(0, retry.start) : ''
          const lead = head !== '' && !/\s$/.test(head) ? ' ' : ''
          inputActions.insertText(`${lead}/${skill.name} `, retry)
        }
        closePanel()
      }

      const mutation = async (label, run, handle) => {
        setBusy(true)
        setError('')
        try {
          const result = await run()
          if (result && result.cancelled) {
            notify(label + '已取消')
            return result
          }
          applyState(result)
          return result
        } catch (err) {
          if (typeof handle === 'function' && handle(err) === true) return null
          setError(err.message)
          notify(err.message, 'error')
          return null
        } finally {
          setBusy(false)
        }
      }

      const reveal = async (skill) => {
        await mutation('打开路径', () => callApi('/reveal', { name: skill.name }))
      }

      const doDelete = async (skill) => {
        const result = await mutation('删除', () => callApi('/delete', { name: skill.name }))
        if (result !== null && result.ok) {
          notify(`已删除「${skill.name}」（进 .trash，30 天内可恢复）`, 'ok')
          const groupId = view.kind === 'delete' ? view.groupId : ''
          if (groupId !== '') setSelectedId(groupId)
          setView({ kind: 'browse' })
        }
      }

      const doFavorite = async (skill) => {
        const want = skill.favorite !== true
        const result = await mutation('收藏', () => callApi('/favorite', { name: skill.name, favorite: want }))
        if (result !== null && result.ok) {
          notify(result.favorite ? `已收藏「${skill.name}」` : `已取消收藏「${skill.name}」`, 'ok')
        }
      }

      const doInstall = async (overwrite) => {
        if (form.newGroup.trim() !== '') {
          const created = await mutation('新建目录', () => callApi('/group', { kind: 'create', title: form.newGroup.trim() }))
          if (created !== null && created.group) {
            setForm((current) => ({ ...current, groupId: created.group.id, newGroup: '' }))
            applyState(created)
            notify(`已新建目录「${created.group.title}」，再按一次「安装」继续`, 'ok')
            return
          }
          return
        }
        const result = await mutation(
          '安装',
          () => callApi('/install', {
            source: form.source,
            groupId: form.groupId,
            intro: form.intro,
            overwrite: overwrite === true,
          }),
          (err) => {
            if (!err || !err.payload || err.payload.code !== 'EEXIST') return false
            setForm((current) => ({ ...current, existing: err.payload.existing || '同名技能' }))
            return true
          },
        )
        if (result === null) return
        if (result.ok) {
          notify(`已安装「${result.name}」到 ${result.groupId}，${result.files} 个文件 · ${formatBytes(result.bytes)}`, 'ok')
          setForm({ groupId: form.groupId, newGroup: '', source: '', existing: '', intro: '' })
          if (typeof result.groupId === 'string' && result.groupId !== '') setSelectedId(result.groupId)
          setView({ kind: 'browse' })
        }
      }

      const openEdit = (skill) => {
        hideTip()
        setError('')
        setEdit({
          name: skill.name,
          intro: skill.intro,
          introPlain: typeof skill.introPlain === 'string' ? skill.introPlain : '',
          groupId: skill.groupId,
          title: skill.customTitle !== '' ? skill.customTitle : (skill.autoTitle || skill.title || ''),
          autoTitle: skill.autoTitle || skill.title || '',
        })
        setView({ kind: 'edit', name: skill.name, groupId: skill.groupId })
      }

      const saveEdit = async () => {
        const trimmedTitle = typeof edit.title === 'string' ? edit.title.trim() : ''
        const customTitle = trimmedTitle === edit.autoTitle ? '' : trimmedTitle
        const result = await mutation('保存', () => callApi('/update', {
          name: edit.name,
          intro: edit.intro,
          introPlain: encodeIntroPlain(edit.introPlain, customTitle),
          groupId: edit.groupId,
        }))
        if (result !== null && result.ok) {
          notify(`已保存「${edit.name}」`, 'ok')
          const groupId = result.groupId || edit.groupId
          if (typeof groupId === 'string' && groupId !== '') setSelectedId(groupId)
          setView({ kind: 'browse' })
        }
      }

      const doGroup = async (operation) => {
        const result = await mutation('目录', () => callApi('/group', operation))
        if (result !== null && result.ok) {
          if (operation.kind === 'create') {
            setGroupNew('')
            notify(`已新建目录「${result.group.title}」`, 'ok')
          } else if (operation.kind === 'rename') {
            setGroupDraft((current) => {
              const next = { ...current }
              delete next[operation.id]
              return next
            })
            notify('目录名已更新', 'ok')
          } else {
            if (Array.isArray(result.deletedIds) && result.deletedIds.length > 0) {
              setSelectedId((current) => (result.deletedIds.includes(current) ? '' : current))
            }
            const moved = Number.isFinite(result.movedSkills) ? result.movedSkills : 0
            notify(moved > 0 ? `目录已删除，${moved} 个技能移到「未分类」` : '目录已删除', 'ok')
          }
        }
      }

      const requestDeleteGroup = (group) => {
        if (group === null || group === undefined || group.virtual === true) return
        const ids = new Set([group.id])
        const flat = data !== null && Array.isArray(data.groups) ? data.groups : []
        let grew = true
        while (grew) {
          grew = false
          for (const item of flat) {
            if (typeof item.parent === 'string' && ids.has(item.parent) && !ids.has(item.id)) {
              ids.add(item.id)
              grew = true
            }
          }
        }
        const subDirs = ids.size - 1
        const skills = data !== null && Array.isArray(data.skills)
          ? data.skills.filter((item) => ids.has(item.groupId)).length
          : (Number.isFinite(group.total) ? group.total : (Number.isFinite(group.count) ? group.count : 0))
        const message = `确定删除目录「${group.title}」吗？${subDirs > 0 ? `它的 ${subDirs} 个子目录也会一并删除，` : ''}${skills > 0 ? `其中的 ${skills} 个技能会移到「未分类」。` : ''}`
        if (typeof window !== 'undefined' && typeof window.confirm === 'function' && !window.confirm(message)) return
        void doGroup({ kind: 'delete', id: group.id })
      }

      const browse = async (kind) => {
        setBusy(true)
        setError('')
        try {
          const result = await callApi('/install-pick', { kind, groupId: form.groupId, intro: form.intro })
          if (result.cancelled) {
            notify('已取消选择')
            return
          }
          applyState(result)
          if (result.source) setForm((current) => ({ ...current, source: result.source }))
          if (result.code === 'EEXIST') {
            setForm((current) => ({ ...current, existing: result.existing || '同名技能' }))
            notify(`「${result.existing}」已存在，可覆盖安装`, 'error')
            return
          }
          if (result.ok) {
            notify(`已安装「${result.name}」，${result.files} 个文件 · ${formatBytes(result.bytes)}`, 'ok')
            setForm({ groupId: form.groupId, newGroup: '', source: '', existing: '', intro: '' })
            if (typeof result.groupId === 'string' && result.groupId !== '') setSelectedId(result.groupId)
            setView({ kind: 'browse' })
          }
        } catch (err) {
          setError(err.message)
          notify(err.message, 'error')
        } finally {
          setBusy(false)
        }
      }

      const doExport = async () => {
        setBusy(true)
        notify('正在选择导出目录…')
        try {
          const result = await callApi('/export', {})
          if (result.cancelled) {
            notify('已取消打包')
            return
          }
          notify(`已打包 ${result.skills} 个技能 → ${result.file}（${formatBytes(result.bytes)}）`, 'ok')
        } catch (err) {
          notify(err.message, 'error')
        } finally {
          setBusy(false)
        }
      }

      const groups = data !== null && Array.isArray(data.groups) ? data.groups : []
      const assignableGroups = groups.filter((group) => group.id !== FAVORITES_GROUP && group.favorites !== true)
      const skills = data !== null && Array.isArray(data.skills) ? data.skills : []
      const groupTitleOf = (groupId) => (groups.find((group) => group.id === groupId) || {}).title || ''

      // Directory tree + right-pane model are derived on the client, so the panel
      // keeps working with older hosts that only send a flat `groups` list.
      const tree = buildGroupTree(groups)
      const selectedNode = selectedId !== '' ? findGroupNode(tree, selectedId) : null
      // Nothing is shown on the right until a directory is clicked.
      const activeId = selectedNode !== null ? selectedNode.id : ''
      const pane = activeId !== '' ? buildPane(tree, skills, activeId) : null

      const selectGroup = (id, direction) => {
        const node = findGroupNode(tree, id)
        if (node === null) return
        hideTip()
        setSelectedId(id)
        setNavSeq((current) => current + 1)
        if (direction === 'forward' || direction === 'back') setPaneDir(direction)
        setCollapsed((current) => {
          if (current[id] !== true) return current
          const next = { ...current }
          delete next[id]
          return next
        })
      }

      const toggleGroup = (id) => {
        setCollapsed((current) => {
          const next = { ...current }
          if (next[id] === true) delete next[id]
          else next[id] = true
          return next
        })
      }

      // ----------------------------------------------------- drag editing ---

      const resetDrag = () => {
        dragRef.current = null
        setDrag(null)
        setDropHint(null)
      }

      const nodeIsUnder = (ancestorId, nodeId) => {
        let node = findGroupNode(tree, nodeId)
        const seen = new Set()
        while (node !== null && node.parent && !seen.has(node.id)) {
          seen.add(node.id)
          if (node.parent === ancestorId) return true
          node = findGroupNode(tree, node.parent)
        }
        return false
      }

      const startGroupDrag = (event, node) => {
        if (!editing) return
        if (node.id === FAVORITES_GROUP || node.favorites === true) return
        event.stopPropagation()
        const transfer = event.dataTransfer
        if (transfer) {
          try {
            transfer.effectAllowed = 'move'
            transfer.setData('text/plain', node.id)
          } catch {}
        }
        dragRef.current = { kind: 'group', id: node.id }
        setDrag(dragRef.current)
        hideTip()
        if (preview !== null) closePreview()
      }

      const startSkillDrag = (event, skill) => {
        if (!editing) return
        event.stopPropagation()
        const transfer = event.dataTransfer
        if (transfer) {
          try {
            transfer.effectAllowed = 'move'
            transfer.setData('text/plain', skill.name)
          } catch {}
        }
        dragRef.current = { kind: 'skill', name: skill.name }
        setDrag(dragRef.current)
        hideTip()
        if (preview !== null) closePreview()
      }

      const groupDragOver = (event, node) => {
        if (!editing) return
        const current = dragRef.current
        if (current === null) return
        if (node.id === FAVORITES_GROUP || node.favorites === true) {
          if (current.kind === 'group') {
            setDropHint(null)
            return
          }
          event.preventDefault()
          event.stopPropagation()
          setDropHint({ kind: 'skill-to-dir', id: node.id, pos: 'inside' })
          return
        }
        event.preventDefault()
        event.stopPropagation()
        if (current.kind === 'group') {
          if (current.id === node.id) {
            setDropHint(null)
            return
          }
          const rect = event.currentTarget.getBoundingClientRect()
          const ratio = rect.height > 0 ? clamp((event.clientY - rect.top) / rect.height, 0, 1) : 0.5
          const dragged = findGroupNode(tree, current.id)
          const canInside = !node.parent && (dragged === null || dragged.children.length === 0)
          let pos
          if (ratio < 0.3) pos = 'before'
          else if (ratio > 0.7) pos = 'after'
          else pos = canInside ? 'inside' : (ratio < 0.5 ? 'before' : 'after')
          const targetParent = pos === 'inside' ? node.id : (node.parent || '')
          if (targetParent === current.id || nodeIsUnder(current.id, targetParent)) {
            setDropHint(null)
            return
          }
          setDropHint({ kind: 'group', id: node.id, pos })
        } else if (current.kind === 'skill') {
          setDropHint({ kind: 'skill-to-dir', id: node.id, pos: 'inside' })
        }
      }

      const groupDrop = async (event, node) => {
        if (!editing) return
        event.preventDefault()
        event.stopPropagation()
        const current = dragRef.current
        const hint = dropHint
        resetDrag()
        if (current === null || hint === null) return
        if (current.kind === 'skill') {
          if (hint.kind !== 'skill-to-dir' || hint.id !== node.id) return
          if (node.id === FAVORITES_GROUP || node.favorites === true) {
            const result = await mutation('收藏', () => callApi('/favorite', { name: current.name, favorite: true }))
            if (result !== null && result.ok) notify(`已收藏「${current.name}」`, 'ok')
            return
          }
          const list = skills.filter((skill) => skill.groupId === node.id && skill.name !== current.name)
          const result = await mutation('移动技能', () => callApi('/move-skill', {
            name: current.name,
            groupId: node.id,
            index: list.length,
          }))
          if (result !== null && result.ok) notify(`已把「${current.name}」移到「${node.title}」`, 'ok')
          return
        }
        if (hint.kind !== 'group' || hint.id !== node.id) return
        if (hint.pos === 'inside') {
          const kids = (node.children || []).filter((child) => child.id !== current.id)
          const result = await mutation('移动目录', () => callApi('/move-group', {
            id: current.id,
            parent: node.id,
            index: kids.length,
          }))
          if (result !== null && result.ok) notify(`已把目录移入「${node.title}」`, 'ok')
          return
        }
        const parentId = node.parent || ''
        const parentNode = parentId === '' ? null : findGroupNode(tree, parentId)
        const siblings = (parentId === '' ? tree.filter((item) => item.id !== FAVORITES_GROUP && item.favorites !== true) : (parentNode !== null ? parentNode.children : []))
          .filter((item) => item.id !== current.id)
        const at = siblings.findIndex((item) => item.id === node.id)
        if (at < 0) return
        const index = hint.pos === 'after' ? at + 1 : at
        const result = await mutation('调整目录顺序', () => callApi('/move-group', {
          id: current.id,
          parent: parentId,
          index,
        }))
        if (result !== null && result.ok) notify('目录顺序已更新', 'ok')
      }

      const skillDragOver = (event, targetSkill) => {
        if (!editing) return
        const current = dragRef.current
        if (current === null || current.kind !== 'skill' || current.name === targetSkill.name) return
        event.preventDefault()
        event.stopPropagation()
        const rect = event.currentTarget.getBoundingClientRect()
        const ratio = rect.height > 0 ? clamp((event.clientY - rect.top) / rect.height, 0, 1) : 0.5
        setDropHint({ kind: 'skill', id: targetSkill.name, pos: ratio < 0.5 ? 'before' : 'after' })
      }

      const skillDrop = async (event, targetSkill) => {
        if (!editing) return
        event.preventDefault()
        event.stopPropagation()
        const current = dragRef.current
        const hint = dropHint
        resetDrag()
        if (current === null || current.kind !== 'skill' || hint === null || hint.kind !== 'skill' || hint.id !== targetSkill.name) return
        if (current.name === targetSkill.name) return
        const list = skills.filter((skill) => skill.groupId === targetSkill.groupId && skill.name !== current.name)
        const at = list.findIndex((skill) => skill.name === targetSkill.name)
        if (at < 0) return
        const index = hint.pos === 'after' ? at + 1 : at
        const result = await mutation('移动技能', () => callApi('/move-skill', {
          name: current.name,
          groupId: targetSkill.groupId,
          index,
        }))
        if (result !== null && result.ok) notify(`已调整「${current.name}」的位置`, 'ok')
      }

      const treeDragOver = (event) => {
        if (!editing) return
        const current = dragRef.current
        if (current === null || current.kind !== 'group') return
        event.preventDefault()
        setDropHint({ kind: 'tree', pos: 'root' })
      }

      const treeDrop = async (event) => {
        if (!editing) return
        event.preventDefault()
        const current = dragRef.current
        const hint = dropHint
        resetDrag()
        if (current === null || current.kind !== 'group' || hint === null || hint.kind !== 'tree') return
        const roots = tree.filter((node) => node.id !== current.id && node.id !== FAVORITES_GROUP && node.favorites !== true)
        const result = await mutation('调整目录顺序', () => callApi('/move-group', {
          id: current.id,
          parent: '',
          index: roots.length,
        }))
        if (result !== null && result.ok) notify('已移到一级目录末尾', 'ok')
      }

      const needle = query.trim().toLowerCase()
      const matches = needle === ''
        ? []
        : skills.filter((skill) => `${skill.name}\n${skill.title}\n${skill.summary}`.toLowerCase().includes(needle))

      const activeGroupId = form.groupId !== ''
        ? form.groupId
        : (assignableGroups.find((group) => group.id !== 'uncategorised') || assignableGroups[0] || {}).id || ''

      // ------------------------------------------------------------- body ----

      const bodyFor = () => {
        if (view.kind === 'install') {
          return h(InstallForm, {
            groups: assignableGroups,
            groupId: activeGroupId,
            newGroup: form.newGroup,
            source: form.source,
            error,
            existing: form.existing,
            intro: form.intro,
            busy,
            onIntro: (value) => setForm((current) => ({ ...current, intro: value })),
            onSelectGroup: (id) => setForm((current) => ({ ...current, groupId: id, existing: '' })),
            onNewGroup: (value) => setForm((current) => ({ ...current, newGroup: value })),
            onSource: (value) => setForm((current) => ({ ...current, source: value, existing: '' })),
            onBrowse: browse,
            onInstall: () => void doInstall(form.existing !== ''),
            onCancel: () => {
              setError('')
              setView({ kind: 'browse' })
            },
          })
        }
        if (view.kind === 'delete') {
          const skill = skills.find((item) => item.name === view.name)
          if (skill === undefined) {
            return h('div', { className: 'skp_empty' }, '这个技能已经不在了')
          }
          return h(DeleteCard, {
            skill,
            busy,
            error,
            onConfirm: () => void doDelete(skill),
            onReveal: () => void reveal(skill),
            onCancel: () => {
              setError('')
              if (typeof view.groupId === 'string' && view.groupId !== '') setSelectedId(view.groupId)
              setView({ kind: 'browse' })
            },
          })
        }
        if (view.kind === 'edit') {
          const skill = skills.find((item) => item.name === view.name)
          if (skill === undefined) {
            return h('div', { className: 'skp_empty' }, '这个技能已经不在了')
          }
          return h(EditCard, {
            skill,
            groups: assignableGroups,
            groupId: edit.groupId,
            title: edit.title,
            autoTitle: edit.autoTitle,
            intro: edit.intro,
            introPlain: edit.introPlain,
            error,
            busy,
            onTitle: (value) => setEdit((current) => ({ ...current, title: value })),
            onIntro: (value) => setEdit((current) => ({ ...current, intro: value })),
            onIntroPlain: (value) => setEdit((current) => ({ ...current, introPlain: value })),
            onSelectGroup: (id) => setEdit((current) => ({ ...current, groupId: id })),
            onSave: () => void saveEdit(),
            onReveal: () => void reveal(skill),
            onCancel: () => {
              setError('')
              if (typeof view.groupId === 'string' && view.groupId !== '') setSelectedId(view.groupId)
              setView({ kind: 'browse' })
            },
          })
        }
        if (view.kind === 'groups-admin') {
          return h(GroupAdmin, {
            groups: assignableGroups,
            draft: groupDraft,
            newGroup: groupNew,
            error,
            busy,
            onType: (id, value) => setGroupDraft((current) => ({ ...current, [id]: value })),
            onRename: (group, title) => void doGroup({ kind: 'rename', id: group.id, title: String(title).trim() }),
            onDelete: (group) => requestDeleteGroup(group),
            onNewGroup: (value) => setGroupNew(value),
            onCreate: () => void doGroup({ kind: 'create', title: groupNew.trim() }),
            onCancel: () => {
              setError('')
              setView({ kind: 'browse' })
            },
          })
        }
        if (loading && data === null) {
          return h('div', { className: 'skp_empty' }, h('span', { className: 'skp_spin' }), ' 正在读取技能目录…')
        }
        if (data === null) {
          return h('div', { className: 'skp_empty' }, error !== '' ? error : '宿主尚未就绪', h('br'), null, h('button', { type: 'button', className: 'skp_btn', onClick: () => void load() }, '重试'))
        }
        return h(BrowseView, {
          tree,
          activeId,
          collapsed,
          pane,
          paneDir,
          navSeq,
          editing,
          drag,
          dropHint,
          search: needle !== '' ? { query, matches, groupTitleOf } : null,
          onSelect: selectGroup,
          onToggle: toggleGroup,
          onInsert: insertSkill,
          onEdit: openEdit,
          onReveal: (item) => void reveal(item),
          onDelete: (item) => setView({ kind: 'delete', name: item.name, groupId: item.groupId }),
          onTip: showTip,
          onTipEnd: hideTip,
          onPreview: showPreview,
          onFavorite: (item) => void doFavorite(item),
          onDirDragStart: startGroupDrag,
          onDirDragOver: groupDragOver,
          onDirDrop: groupDrop,
          onDirDragEnd: resetDrag,
          onDirDelete: requestDeleteGroup,
          onSkillDragStart: startSkillDrag,
          onSkillDragOver: skillDragOver,
          onSkillDrop: skillDrop,
          onSkillDragEnd: resetDrag,
          onTreeDragOver: treeDragOver,
          onTreeDrop: treeDrop,
        })
      }

      const headTitle = 'Skill 管理器'
      const headMeta = data === null ? '' : `${tree.length} 个目录 · ${data.counts.valid} 个技能`

      const panel = h(
        'div',
        {
          className: 'skp_panel',
          ref: panelRef,
          role: 'dialog',
          'aria-label': 'Skill 管理器',
          'data-skin': skin,
          style: {
            left: `${anchor !== null ? anchor.left : 8}px`,
            bottom: `${anchor !== null ? anchor.bottom : 8}px`,
            maxHeight: `${anchor !== null ? anchor.maxHeight : MAX_PANEL_HEIGHT}px`,
          },
        },
        h(
          'div',
          { className: 'skp_head' },
          h(
            'div',
            { className: 'skp_headmain' },
            h('span', { className: 'skp_title' }, headTitle),
            headMeta !== '' ? h('span', { className: 'skp_meta' }, headMeta) : null,
          ),
          h(
            'div',
            { className: 'skp_tools' },
            h(IconButton, {
              icon: skin === 'dark' ? SunIcon : MoonIcon,
              title: skin === 'dark' ? '切换到白天模式' : '切换到夜间模式',
              active: skin === 'dark',
              onClick: toggleSkin,
            }),
            view.kind === 'browse' ? h(IconButton, {
              icon: PencilIcon,
              title: editing ? '退出编辑模式' : '编辑模式：拖动目录和技能排序',
              active: editing,
              disabled: busy,
              onClick: () => {
                if (editing) resetDrag()
                if (preview !== null && !editing) closePreview()
                hideTip()
                setEditing(!editing)
              },
            }) : null,
            h(IconButton, { icon: PlusIcon, title: '安装技能（文件夹或 .zip）', onClick: () => { setError(''); setForm({ groupId: activeGroupId, newGroup: '', source: '', existing: '' }); setView({ kind: 'install' }) } }),
            h(IconButton, { icon: FolderPlusIcon, title: '新增 / 编辑目录', disabled: busy, onClick: () => { setError(''); setGroupDraft({}); setGroupNew(''); setView({ kind: 'groups-admin' }) } }),
            h(IconButton, { icon: ArchiveIcon, title: '打包所有技能到指定目录', disabled: busy, onClick: () => void doExport() }),
            h(IconButton, { icon: RefreshIcon, title: '重新扫描技能目录', disabled: loading, onClick: () => void load() }),
            h(IconButton, { icon: XIcon, title: '关闭', onClick: closePanel }),
          ),
        ),
        view.kind === 'install' || view.kind === 'delete' || view.kind === 'edit' || view.kind === 'groups-admin' ? null : h(
          'div',
          { className: 'skp_search' },
          h(SearchIcon, {}),
          h('input', {
            ref: searchRef,
            value: query,
            placeholder: '搜索技能名 / 关键词',
            spellCheck: false,
            onChange: (event) => setQuery(event.target.value),
            onKeyDown: (event) => {
              if (event.key === 'Escape' && query !== '') {
                event.stopPropagation()
                setQuery('')
              }
            },
          }),
          query !== '' ? h(IconButton, { icon: XIcon, title: '清空', onClick: () => setQuery('') }) : null,
        ),
        error !== '' && view.kind === 'browse' ? h('div', { className: 'skp_err' }, error) : null,
        h('div', { className: 'skp_body', 'data-browse': view.kind === 'browse' ? 'true' : 'false' }, bodyFor()),
        h(
          'div',
          { className: 'skp_foot' },
          h('span', { className: 'skp_root', title: data !== null ? data.root : '' }, data !== null ? data.root : '读取中…'),
          data !== null && data.trash.count > 0 ? h('span', { title: '删除的技能暂存在 .trash' }, `回收站 ${data.trash.count}`) : null,
        ),
      )

      return h(
        React.Fragment,
        null,
        h(
          'button',
          {
            ref: btnRef,
            type: 'button',
            className: 'skp_chip',
            'data-open': open ? 'true' : 'false',
            'data-skin': skin,
            'aria-haspopup': 'dialog',
            'aria-expanded': open ? 'true' : 'false',
            title: inputActions === undefined ? '当前会话暂不可用' : '技能目录：安装 / 删除 / 搜索 / 打包',
            disabled: locked || inputActions === undefined,
            onClick: () => (open ? closePanel() : openPanel()),
          },
          h(SparkIcon, {}),
          h('span', null, 'Skill 管理器'),
          h(ChevronIcon, {}),
        ),
        open && anchor !== null
          ? (createPortal === null ? panel : createPortal(panel, document.body))
          : null,
        // Hover card: layer one in bold, layer two in normal weight.
        tip !== null
          ? (() => {
              const primary = tip.note !== '' ? tip.note : tip.fallback
              const card = h(
                'div',
                {
                  className: 'skp_hover',
                  'data-skin': skin,
                  style: {
                    left: `${tip.left}px`,
                    top: `${tip.top}px`,
                    transform: tip.above ? 'translateY(-100%)' : 'none',
                  },
                },
                h('div', { className: 'skp_hovertitle' }, tip.skill.title),
                h(
                  'div',
                  { className: primary !== '' ? 'skp_hover1' : 'skp_hoverempty' },
                  primary !== '' ? primary : '还没有写备注',
                ),
                tip.notePlain !== ''
                  ? h('div', { className: 'skp_hover2' }, tip.notePlain)
                  : null,
              )
              return createPortal === null ? card : createPortal(card, document.body)
            })()
          : null,
        preview !== null
          ? (() => {
              const previewSkill = preview.skill
              const previewText = previewOf(previewSkill)
              const card = h(
                'div',
                {
                  ref: previewRef,
                  className: 'skp_previewpop',
                  'data-skin': skin,
                  role: 'dialog',
                  'aria-label': `功能预览：${previewSkill.title}`,
                  'data-closing': preview.closing === true ? 'true' : 'false',
                  style: {
                    left: `${preview.left}px`,
                    top: `${preview.top}px`,
                    transform: preview.above ? 'translateY(-100%)' : 'none',
                  },
                  onClick: (event) => event.stopPropagation(),
                },
                h(
                  'div',
                  { className: 'skp_previewhead' },
                  h('span', { className: 'skp_previewtitle' }, previewSkill.title, h('span', { className: 'skp_previewname' }, `/${previewSkill.name}`)),
                  h('button', {
                    type: 'button',
                    className: 'skp_iconbtn',
                    title: '关闭预览',
                    onClick: (event) => {
                      event.stopPropagation()
                      closePreview()
                    },
                  }, h(XIcon, {})),
                ),
                previewText !== ''
                  ? h('div', { className: 'skp_previewbody' }, previewText)
                  : h('div', { className: 'skp_previewbody skp_previewempty' }, '还没有这个技能的预览摘要'),
              )
              return createPortal === null ? card : createPortal(card, document.body)
            })()
          : null,
        toast !== null
          ? (createPortal === null
              ? h(Toast, { toast, skin })
              : createPortal(h(Toast, { toast, skin }), document.body))
          : null,
      )
    }

    function Toast(props) {
      const toast = props.toast
      return h(
        'div',
        { className: 'skp_toast', 'data-tone': toast.tone, 'data-skin': props.skin, role: 'status' },
        h('span', { className: 'skp_toasttext' }, toast.text),
      )
    }

    const inject = ['slots']

    /**
     * Attach the picker to `conversation.input.left`, the list slot beside the
     * permission and plan chips in the composer toolbar.
     */
    function apply(ctx) {
      ctx.effect(installStyle, 'skill-selector: stylesheet')
      ctx.slots.inject('conversation.input.left', () =>
        ctx.slots.register(
          {
            name: 'conversation.input.left',
            id: 'minimax-h3-skills',
            order: 10,
          },
          SkillSelector,
        ),
      )
    }

    exports.inject = inject
    exports.apply = apply
    return module.exports
  },
})
