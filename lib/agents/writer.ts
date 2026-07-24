import { generateMiniMaxWriterDraft } from "@/lib/llm/minimaxWriter";
import {
  getEnvLlmSettings,
  readRuntimeLlmSettings
} from "@/lib/llm/runtimeSettings";
import { getSearchProvider } from "@/lib/search/searchProvider";
import { runContextExpansionSkill } from "@/lib/skills/contextExpansionSkill";
import { runLengthSkill } from "@/lib/skills/lengthSkill";
import { buildBeijingTimePromptBlock } from "@/lib/utils/beijingTime";
import type {
  ArticleTask,
  WorkflowMode
} from "@/lib/types/article";

export type WriterResult = {
  summary: string;
  output: string;
  draftTitle: string;
  outline: string;
  draftContent: string;
  factualWarnings: string[];
  currentVersion: number;
  generationProvider: ArticleTask["generationProvider"];
  generationModel?: string;
  isRealDraft: boolean;
};

export async function runWriter(
  task: ArticleTask,
  workflowMode: WorkflowMode
): Promise<WriterResult> {
  return runMiniMaxWriter(task, workflowMode);
}

async function runMiniMaxWriter(
  task: ArticleTask,
  workflowMode: WorkflowMode
): Promise<WriterResult> {
  const currentVersion = task.currentVersion + 1;
  if (workflowMode === "minimax_core") {
    if (!task.materialAssessment || !task.editorialBrief) {
      throw new Error("缺少真实情报员或总编结果，无法调用 MiniMax Writer。");
    }
  }

  const mergedWarnings = [
    ...(task.materialAssessment?.riskWarnings ?? []),
    ...(task.editorialBrief?.additionalResearchNeeded ?? [])
  ];
  const lengthGuidance = runLengthSkill({
    targetLength: task.articleLengthLimit
  });
  const contextExpansion = runContextExpansionSkill({
    rawMaterial: task.rawMaterial,
    selectedAngle: task.selectedAngle,
    contentPositioning: task.contentPositioning,
    articleMode: task.articleMode,
    editorialBrief: task.editorialBrief
  });

  // 笔杆子之前补充搜索：针对情报员识别的"待补充信息"做联网搜索
  const enrichment = await enrichRawMaterialWithMissingInfoSearch(task);

  const result = await generateMiniMaxWriterDraft({
    rawMaterial: enrichment.rawMaterial,
    selectedAngle: task.selectedAngle,
    targetAudience: task.targetAudience,
    contentPositioning: task.contentPositioning,
    proposedTitles: task.proposedTitles,
    sources: task.sources,
    materialAssessment: task.materialAssessment,
    editorialBrief: task.editorialBrief,
    factLedger: task.factLedger,
    hermesStyleContext: task.hermesStyleContext,
    knowledgeVaultContext: task.knowledgeVaultContext,
    lengthGuidance: lengthGuidance ?? undefined,
    contextExpansion,
    generationMode: task.generationMode
  });
  const factualWarnings = Array.from(
    new Set([...mergedWarnings, ...result.factualWarnings])
  );
  const outline = result.outline.join("\n");
  const draftContent = [
    `# ${result.title}`,
    "",
    result.lead,
    "",
    result.body,
    "",
    "## 芯师爷洞察",
    "",
    ...result.insights.map((insight, index) => `${index + 1}. ${insight}`),
    "",
    `结论：${result.conclusion}`
  ].join("\n");
  const output = [
    `主标题：${result.title}`,
    `导语：${result.lead}`,
    "文章提纲：",
    ...result.outline.map((item, index) => `${index + 1}. ${item}`),
    "",
    "正文内容：",
    draftContent,
    "",
    `当前版本号：v${currentVersion}`,
    `生成模型：${result.model}`,
    "生成说明：",
    ...[
      ...result.writingNotes,
      enrichment.supplementUsed
        ? `联网补充搜索已完成，针对 ${enrichment.searchedItems} 条待补充信息搜索并注入 Writer`
        : "未触发联网补充搜索（无待补充信息或搜索失败）",
      `Context Expansion Skill 已启用，使用 ${contextExpansion.contextCards.length} 张 ContextCards。`
    ].map((note) => `- ${note}`),
    "洞察层：",
    ...result.insights.map((insight, index) => `- 洞察${index + 1}：${insight}`),
    "事实风险提示：",
    ...(factualWarnings.length
      ? factualWarnings.map((warning) => `- ${warning}`)
      : ["- MiniMax 未返回具体风险项，但发布前仍需人工核验事实与数据。"]),
    "",
    ...(enrichment.supplementUsed
      ? [
          "── 联网补充搜索结果（已注入 Writer）──",
          enrichment.supplementText.slice(0, 3000),
          ""
        ]
      : []),
    "当前正文由 MiniMax Writer 按交付阶段真实生成；数据官已完成来源文本核验，发布前仍需编辑完成外部事实确认。"
  ].join("\n");

  return {
    summary: `MiniMax Writer 已生成正式稿，模型：${result.model}`,
    output,
    draftTitle: result.title,
    outline,
    draftContent,
    factualWarnings,
    currentVersion,
    generationProvider: "minimax",
    generationModel: result.model,
    isRealDraft: true
  };
}

type EnrichmentResult = {
  rawMaterial: string;
  supplementText: string;
  supplementUsed: boolean;
  searchedItems: string;
};

/**
 * 笔杆子之前补充搜索：使用 DeepSeek 联网搜索，
 * 从素材中自动提取搜索关键词，搜索并返回详细内容，
 * 注入到 rawMaterial 中供 Writer 使用。
 *
 * 完全不依赖 materialAssessment——即使 Scout 未产出评估结果，
 * 也会从 rawMaterial / editorialBrief / selectedAngle 中推导搜索项。
 */
async function enrichRawMaterialWithMissingInfoSearch(
  task: ArticleTask
): Promise<EnrichmentResult> {
  // 从所有可用来源推导搜索关键词
  const searchItems = deriveSearchItemsFromTask(task);
  console.log("[Writer enrich] 搜索项:", searchItems);

  if (searchItems.length === 0) {
    console.log("[Writer enrich] 未触发：无可用搜索项（rawMaterial/assessment 均为空）");
    return {
      rawMaterial: task.rawMaterial,
      supplementText: "",
      supplementUsed: false,
      searchedItems: ""
    };
  }

  const query = searchItems.join(" ").slice(0, 400);

  let searchResults = "";

  try {
    console.log("[Writer enrich] 开始 DeepSeek 搜索:", query.slice(0, 100));
    searchResults = await searchWithDeepSeek(query, searchItems);
    if (searchResults) {
      console.log("[Writer enrich] 搜索成功，返回", searchResults.length, "字");
    } else {
      console.log("[Writer enrich] 搜索返回空内容");
    }
  } catch (searchError) {
    console.warn(
      `[Writer enrich] DeepSeek 搜索异常:`,
      searchError instanceof Error ? searchError.message : searchError
    );
  }

  if (!searchResults) {
    try {
      console.log("[Writer enrich] 开始公开新闻兜底搜索:", query.slice(0, 100));
      searchResults = await searchWithConfiguredSearchProvider(query);
      if (searchResults) {
        console.log("[Writer enrich] 公开新闻兜底搜索成功，返回", searchResults.length, "字");
      }
    } catch (fallbackError) {
      console.warn(
        "[Writer enrich] 公开新闻兜底搜索异常:",
        fallbackError instanceof Error ? fallbackError.message : fallbackError
      );
    }
  }

  if (!searchResults) {
    console.log("[Writer enrich] 未触发：搜索无结果");
    return {
      rawMaterial: task.rawMaterial,
      supplementText: "",
      supplementUsed: false,
      searchedItems: searchItems.join("、")
    };
  }

  const supplementBlock = [
    "## 补充搜索材料（Writer 写作前联网补充搜索）",
    `搜索时间：${new Date().toISOString()}`,
    `搜索项：${searchItems.join("、")}`,
    "",
    searchResults
  ].join("\n");

  console.log("[Writer enrich] ✅ 补充搜索完成，已注入 Writer rawMaterial");

  return {
    rawMaterial: [task.rawMaterial, "", supplementBlock].join("\n"),
    supplementText: supplementBlock,
    supplementUsed: true,
    searchedItems: searchItems.join("、")
  };
}

/**
 * 从 task 的所有可用信息中推导搜索关键词。
 * 优先级：materialAssessment.missingInformation → materialAssessment.keyEvent/企业/产品 →
 *   editorialBrief → selectedAngle → rawMaterial 关键词提取
 */
function deriveSearchItemsFromTask(task: ArticleTask): string[] {
  const assessment = task.materialAssessment;

  // 1. 情报员明确列出的待补充信息
  if (assessment?.missingInformation?.length) {
    console.log("[Writer enrich] 使用 missingInformation:", assessment.missingInformation.slice(0, 3));
    return assessment.missingInformation.slice(0, 5);
  }

  // 2. 从 keyEvent + 企业 + 产品生成
  if (assessment) {
    const items: string[] = [];
    if (assessment.keyEvent) {
      items.push(assessment.keyEvent);
    }
    for (const company of (assessment.companiesMentioned || []).slice(0, 3)) {
      items.push(`${company} 最新动态 半导体`);
    }
    for (const tech of (assessment.productsOrTechnologies || []).slice(0, 2)) {
      items.push(`${tech} 半导体 进展`);
    }
    if (items.length > 0) {
      console.log("[Writer enrich] 从 assessment 生成:", items.slice(0, 3));
      return items.slice(0, 5);
    }
  }

  // 3. 从 editorialBrief / selectedAngle 生成
  if (task.selectedAngle || task.editorialBrief?.coreQuestion) {
    const items: string[] = [];
    if (task.selectedAngle) {
      items.push(task.selectedAngle);
    }
    if (task.editorialBrief?.coreQuestion) {
      items.push(task.editorialBrief.coreQuestion);
    }
    if (items.length > 0) {
      console.log("[Writer enrich] 从 editorialBrief 生成:", items.slice(0, 3));
      return items.slice(0, 5);
    }
  }

  // 4. 兜底：从 rawMaterial 中提取关键实体作为搜索词
  const rawText = task.rawMaterial.slice(0, 2000);
  const companyMatches = rawText.match(
    /(?:英伟达|NVIDIA|台积电|TSMC|三星|SK海力士|美光|华为|中芯|长江存储|长鑫|北方华创|中微|英特尔|AMD|高通|博通|Marvell|英飞凌|ST意法|TI德州|瑞萨|安森美|onsemi|纳微|Navitas|寒武纪|海光|摩尔线程|壁仞|燧原|天数智芯|Graphcore|Cerebras|Groq)/gi
  ) || [];
  const techMatches = rawText.match(
    /(?:AI芯片|GPU|HBM|DRAM|NAND|先进封装|Chiplet|CoWoS|光刻机|EDA|氮化镓|GaN|碳化硅|SiC|IGBT|MCU|RISC-V|chiplet|3nm|5nm|7nm)/gi
  ) || [];

  const items: string[] = [];
  const seen = new Set<string>();
  for (const m of [...companyMatches, ...techMatches]) {
    const lower = m.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      items.push(`${m} 半导体 最新动态`);
    }
  }

  if (items.length > 0) {
    console.log("[Writer enrich] 从 rawMaterial 提取:", items.slice(0, 3));
    return items.slice(0, 5);
  }

  console.log("[Writer enrich] 无法从任何来源生成搜索项");
  if (process.env.FORCE_WRITER_WEB_SEARCH === "true") {
    const fallback = [
      task.selectedAngle,
      task.editorialBrief?.coreQuestion,
      task.draftTitle,
      task.rawMaterial.slice(0, 120)
    ]
      .filter(Boolean)
      .join(" ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 160);

    if (fallback) {
      console.log("[Writer enrich] 强制模式兜底搜索:", fallback);
      return [fallback];
    }
  }
  return [];
}

/**
 * 调用 DeepSeek Chat API（enable_search=true）搜索并返回详细内容。
 * DeepSeek 在国内可用，能返回带正文的搜索结果。
 */
async function searchWithDeepSeek(
  query: string,
  missingItems: string[]
): Promise<string> {
  const runtimeSettings = await readRuntimeLlmSettings();
  const envSettings = getEnvLlmSettings();
  const apiKey =
    process.env.LLM_API_KEY ||
    process.env.DEEPSEEK_API_KEY ||
    runtimeSettings.apiKey ||
    envSettings.apiKey ||
    "";
  const baseURL = (
    process.env.LLM_BASE_URL ||
    process.env.DEEPSEEK_BASE_URL ||
    runtimeSettings.baseURL ||
    envSettings.baseURL ||
    "https://api.deepseek.com"
  ).replace(/\/+$/, "");
  const model =
    process.env.LLM_MODEL ||
    process.env.DEEPSEEK_MODEL ||
    runtimeSettings.writerModel ||
    runtimeSettings.model ||
    envSettings.writerModel ||
    envSettings.model ||
    "deepseek-v4-flash";

  if (!apiKey || apiKey === "your_llm_api_key_here") {
    return "";
  }

  const response = await fetch(`${baseURL}/chat/completions`, {
    method: "POST",
    signal: AbortSignal.timeout(45_000),
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model,
      messages: [
        {
          role: "system",
          content: [
            "你是一个半导体产业的搜索助手。请联网搜索用户的问题，返回详细的搜索结果。",
            "",
            buildBeijingTimePromptBlock(),
            "",
            "要求：",
            "- 必须启用联网搜索，不要凭记忆回答",
            "- 当前日期以上方 currentDateBeijing 为准，不要把今天当成过去",
            "- 对每个搜索结果，保留标题、来源、发布日期和正文摘要",
            "- 优先财联社、第一财经、证券时报、新华社等权威来源",
            "- 正文摘要要尽量详细（500字以上），不要只写一两句话",
            "- 如果有具体数据（营收、份额、产能、时间节点），务必保留",
            "- 只返回搜索到的内容，不要编造信息"
          ].join("\n")
        },
        {
          role: "user",
          content: [
            `请联网搜索以下问题的详细信息：`,
            "",
            `核心事件：${query.slice(0, 200)}`,
            "",
            "需要补充的信息：",
            ...missingItems.map((item) => `- ${item}`),
            "",
            "请尽可能详细地返回搜索到的内容，包括具体数据、企业名称、时间节点等。"
          ].join("\n")
        }
      ],
      enable_search: true,
      stream: false,
      max_tokens: 4000,
      temperature: 0.1
    })
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    throw new Error(`DeepSeek 搜索失败: ${response.status} ${errorText}`);
  }

  const data = (await response.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const content = data.choices?.[0]?.message?.content || "";

  if (content.length < 100) {
    throw new Error("DeepSeek 搜索返回内容过短");
  }

  return content;
}

async function searchWithConfiguredSearchProvider(query: string): Promise<string> {
  const provider = getSearchProvider();

  if (!provider.searchNews) {
    console.warn("[Writer enrich] 当前搜索 Provider 不支持新闻搜索，跳过公开新闻兜底。");
    return "";
  }

  const results = await provider.searchNews({
    sessionId: `writer-enrich-${Date.now()}`,
    query,
    maxResults: 6,
    timeWindowHours: 168
  });

  const usableResults = results.filter((result) => result.title || result.content);
  if (usableResults.length === 0) {
    return "";
  }

  return [
    "### 公开新闻搜索结果",
    ...usableResults.map((result, index) =>
      [
        `${index + 1}. ${result.title || "未命名结果"}`,
        `来源：${result.publisher || result.domain || "未知来源"}`,
        result.publishedAt ? `发布时间：${result.publishedAt}` : "",
        result.url ? `链接：${result.url}` : "",
        `摘要：${result.rawContent || result.content || ""}`
      ]
        .filter(Boolean)
        .join("\n")
    )
  ].join("\n\n");
}
