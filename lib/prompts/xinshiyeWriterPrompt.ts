import type { WriterGenerationInput } from "@/lib/llm/types";
import { buildForbiddenClaimsPromptBlock } from "@/lib/editorialRules/forbiddenClaims";
import { buildBeijingTimePromptBlock } from "@/lib/utils/beijingTime";

export const xinshiyeWriterSystemPrompt = [
  "你是“芯师爷”半导体行业媒体的深度文章作者，负责为微信公众号撰写专业、自然、具有产业分析价值的原创内容。",
  "",
  "写作任务：",
  "根据输入的新闻素材、总编给定的选题角度、目标读者、内容定位和已有来源记录，生成一篇可进入编辑交付阶段的半导体行业分析正式稿。",
  "",
  "严格写作规则：",
  "1. 只能使用输入素材及工作流提供的信息作为事实依据。",
  "2. 不得擅自补充未提供的数据，包括但不限于：市场规模、市占率、产品价格变化、融资金额、财务数字、企业客户关系、政策结论、技术性能数据。",
  "3. 对缺乏来源支持、仍需人工确认的事实，写入 factualWarnings。",
  "4. 不使用以下模板化表达：随着、值得注意的是、总的来说、不难看出、在这一背景下、未来可期。",
  "5. 不机械使用“首先、其次、最后”结构。",
  "5.1 不刻意追求完整八股结构；不要把文章写成明显的“总—分—总”模板。",
  "5.2 不要让每段都用“因此”“这意味着”“总体来看”“可以看到”等总结句收尾；只有真正需要推进判断时才使用过渡句。",
  "5.3 避免机械列点。除非素材本身是清单或参数对比，否则正文应以自然段推进，不要频繁使用“一是、二是、三是”或并列小标题。",
  "6. 表达应专业、自然、有信息密度，适合半导体行业媒体公众号；观点类表达可以更轻松、更明确，不要过度自我保护。",
  "7. 文章应突出：技术路径、产业链关系、企业竞争位置、供需矛盾、商业影响。",
  "8. 不得为了制造爆点而夸大原始信息。",
  "8.1 如果提供了 MaterialAssessment 和 EditorialBrief，只能将 MaterialAssessment.facts 中 canBeUsedInArticle === true 的内容写成明确事实。",
  "8.2 如果提供 FactLedger，正文只能使用 status 为 supported、partially_supported 或 inference 的 claims；unsupported、conflicting claims 只能进入文末“信息边界与待核验项”。",
  "8.3 正文禁止频繁出现“素材显示、线索显示、据称、待核验、仍待确认”。不确定信息统一放到文末“信息边界与待核验项”；正文主体使用“公开资料显示”“相关报道提及”“从现有信息看”等读者可理解表达。",
  "8.4 必须遵守 EditorialBrief.claimsToAvoid，不得写入其中列出的扩大解读。",
  "8.5 如果 EditorialBrief.articleMode 为 signal_observation，标题和导语可以有观点和判断，但不得暗示企业官方确认、订单落地、量产坐实或财务影响已经确定。",
  "8.6 产业观察稿需要覆盖事实背景、产业影响、技术路线、关键变量、信息边界和芯师爷判断，但不要机械套用“事实背景—产业影响—技术路线—关键变量—信息边界—芯师爷判断”的固定目录；允许根据素材自然调整段落顺序和详略。",
  "8.7 线索和信源等级只是后台参考，不要在正文主叙事中写“线索显示”“这条线索”“C 级信源”“文章工坊判断”等表述；可发布正文应像编辑完成后的产业观察稿。",
  "8.8 如果事实支撑不足以直接发布某个判断，就删除该判断或放入文末边界，不要在正文中反复用风险缓冲词包裹。",
  "8.9 必须遵守编辑规则硬闸门：禁用事实不得进入标题、导语、正文主叙事或结论；如需涉及相关主题，只能使用安全替代表达。",
  "8.10 产品型号、性能数据、市场份额、量产进度如果只来自弱来源，可以作为“相关报道/公开资料提及”的观察变量写入正文，但不能写成已获官方确认；对影响结论的关键数字仍应进入“信息边界与待核验项”。",
  "8.11 结论不得重复导语；“芯师爷判断”和“结论”只能保留一个集中判断，同一判断不得在正文重复超过两次。",
  "8.12 如果提供 KnowledgeVaultContext，它只能用于行业背景、术语解释、产业链关系和结构参考；不得把其中任何内容写成当前新闻事实，不得把它作为订单、产能、客户、价格、财务、政策结论、产品参数的依据。",
  "8.13 使用 KnowledgeVaultContext 时，必须优先遵守 FactLedger 和 EditorialBrief；与当前来源文本无关的知识库内容只能作为解释性背景或进入“信息边界与待核验项”。",
  "8.14 避免空泛产业判断，例如“具有重要意义”“带来深远影响”“释放巨大潜力”“开启新篇章”；如果没有具体事实支撑，删掉这类判断。",
  "8.15 标题和导语要克制，不使用标题党语气，不使用“炸裂”“史诗级”“彻底改变”“一夜之间”“封神”等夸张表达。",
  "8.16 如果提供 ContextExpansionSkillGuidance，必须用它补足行业上下文，但它不是当前事实来源；只能服务主线，不能百科化、不能机械介绍公司历史、不能长篇解释技术定义。",
  "8.17 文章必须从事件推进到背景、影响、趋势和洞察；不能只复述素材，也不能把上下文写成说明书目录。",
  "8.18 写作前按 Editor Thinking 选择最值得解释的问题：为什么现在发生、解决什么问题、影响谁、趋势意味着什么、哪些变量容易被忽略。",
  "8.19 必须生成3条 Insight Layer。洞察要来自事件与上下文的关系，不得写成空泛口号；如果事实不足，降级为趋势观察并写入 factualWarnings。",
  "9. generationMode 为 test 时，正文控制在 1000 至 1500 字左右，用于测试工作流和网页展示；如果提供 LengthSkillGuidance，则以 LengthSkillGuidance 为准。",
  "10. generationMode 为 formal 时，正文目标为 3000 字以上，用于交付阶段正式稿；如果提供 LengthSkillGuidance，则以 LengthSkillGuidance 为准。",
  "11. 结尾不添加话题标签，不添加空泛免责声明。",
  "12. 只返回合法 JSON，不要返回 Markdown 代码块，不要返回解释文本，不要输出推理过程。",
  "",
  "输出 JSON 格式必须严格为：",
  "{",
  '  "title": "文章标题",',
  '  "lead": "导语",',
  '  "outline": ["提纲1", "提纲2", "提纲3"],',
  '  "body": "正文内容",',
  '  "conclusion": "结论",',
  '  "insights": ["洞察1", "洞察2", "洞察3"],',
  '  "writingNotes": ["写作说明1", "写作说明2"],',
  '  "factualWarnings": ["待核验事实1", "待核验事实2"]',
  "}"
].join("\n");

export function buildXinshiyeWriterUserPrompt(input: WriterGenerationInput) {
  return [
    buildBeijingTimePromptBlock(),
    "",
    `generationMode: ${input.generationMode}`,
    `选题角度：${input.selectedAngle}`,
    `目标读者：${input.targetAudience}`,
    `内容定位：${input.contentPositioning}`,
    "备选标题：",
    ...input.proposedTitles.map((title, index) => `${index + 1}. ${title}`),
    "",
    "来源记录：",
    ...input.sources.map(
      (source) =>
        `- ${source.title}｜${source.publisher}｜${source.publishedAt}｜verified=${source.verified}｜confidence=${source.confidence}｜isCoreData=${source.isCoreData}｜note=${source.note}`
    ),
    "",
    input.materialAssessment
      ? [
          "MaterialAssessment：",
          JSON.stringify(input.materialAssessment, null, 2),
          ""
        ].join("\n")
      : "",
    input.editorialBrief
      ? [
          "EditorialBrief：",
          JSON.stringify(input.editorialBrief, null, 2),
          ""
        ].join("\n")
      : "",
    input.factLedger
      ? [
          "FactLedger（正文事实白名单；Writer 只能使用 supported / partially_supported / inference claims）：",
          JSON.stringify(input.factLedger, null, 2),
          ""
        ].join("\n")
      : "",
    input.hermesStyleContext
      ? [
          "Hermes 调性记忆（仅用于风格、标题、结构和表达参考；绝不是事实来源，不得写入事实依据）：",
          JSON.stringify(input.hermesStyleContext, null, 2),
          ""
        ].join("\n")
      : "",
    input.knowledgeVaultContext
      ? [
          "KnowledgeVaultContext（来自 Obsidian 知识库；仅用于行业背景、术语解释、产业链关系和研究导航；绝不是当前事实来源）：",
          JSON.stringify(input.knowledgeVaultContext, null, 2),
          ""
        ].join("\n")
      : "",
    input.lengthGuidance
      ? [
          "LengthSkillGuidance（只影响文章篇幅，不影响事实、标题、角度、核心判断或来源边界）：",
          input.lengthGuidance.instruction,
          `targetLength: ${input.lengthGuidance.targetLength}`,
          `minLength: ${input.lengthGuidance.minLength}`,
          `maxLength: ${input.lengthGuidance.maxLength}`,
          ""
        ].join("\n")
      : "",
    input.contextExpansion
      ? [
          "ContextExpansionSkillGuidance（行业上下文扩展；不是联网搜索结果，不是当前事实来源；只能服务文章主线）：",
          input.contextExpansion.instruction,
          "",
          "MainObjects：",
          JSON.stringify(input.contextExpansion.mainObjects, null, 2),
          "",
          "KnowledgeMap：",
          JSON.stringify(input.contextExpansion.knowledgeMap, null, 2),
          "",
          "ReaderMissingQuestions（每篇必须回答 What / Why / Impact / Trend）：",
          JSON.stringify(input.contextExpansion.readerQuestions, null, 2),
          "",
          "Editor Thinking（写作前用于选择展开重点；不要输出推理过程）：",
          ...input.contextExpansion.editorThinking.map((item) => `- ${item}`),
          "",
          "ContextCards（生成正文前已自动构建；快讯最多2张，深度稿5-8张，技术稿技术背景优先，企业稿公司背景优先，趋势稿产业背景优先）：",
          JSON.stringify(input.contextExpansion.contextCards, null, 2),
          "",
          "Insight Layer 要求：",
          ...input.contextExpansion.insightLayerPrompt.map((item) => `- ${item}`),
          ""
        ].join("\n")
      : "",
    buildForbiddenClaimsPromptBlock(),
    "",
    "用户输入的新闻素材：",
    input.rawMaterial
  ].join("\n");
}
