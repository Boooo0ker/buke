import { assessMaterialWithMiniMax } from "@/lib/llm/minimaxScout";
import { getSearchProvider } from "@/lib/search/searchProvider";
import { getResearchSourceDomains } from "@/lib/research/sourceChannels";
import { enrichSourceDocumentsWithWebText } from "@/lib/utils/sourceDocumentFetcher";
import { createMiniMaxJsonCompletion } from "@/lib/llm/minimaxClient";
import type {
  ArticleTask,
  ExternalSourceCandidate,
  MaterialAssessment,
  SourceDocument,
  SourceRecord
} from "@/lib/types/article";

export type ScoutResult = {
  summary: string;
  output: string;
  sources: SourceRecord[];
  materialAssessment?: MaterialAssessment;
  model?: string;
  isRealScout: boolean;
  /** 联网搜索发现的补充来源 */
  discoveredSources: ExternalSourceCandidate[];
};

/** 发现型搜索词模板——帮助发掘标题未覆盖的明星企业、产业链关联、市场背景 */
const DISCOVERY_QUERY_TEMPLATES = [
  (entity: string) => `${entity} 最新 动态 半导体`,
  (entity: string) => `${entity} 产业链 供应商 客户`,
  (entity: string) => `${entity} 竞争对手 市场 格局`,
  (entity: string) => `${entity} 财报 订单 扩产`,
  (entity: string) => `${entity} 技术 突破 发布`,
];

export async function runScout(task: ArticleTask): Promise<ScoutResult> {
  const baseResult = await runMiniMaxScout(task);
  const assessment = baseResult.materialAssessment;

  if (!assessment) {
    return baseResult;
  }

  // 1. 联网搜索
  const discoveredSources = await searchAndDiscover(task, assessment);

  // 2. 读取搜索结果的内容（不是只有链接）
  const readResults = await readDiscoveredContent(discoveredSources.slice(0, 6));

  // 3. 用 MiniMax 从读取的内容中提取可用的补充事实
  const supplementaryFacts = await extractSupplementaryFacts(
    task.rawMaterial,
    assessment,
    readResults
  );

  // 4. 输出合并：原评估 + 搜索结果摘要 + 提取的补充事实
  const enrichedOutput = buildEnrichedOutput(baseResult, discoveredSources, supplementaryFacts);

  return {
    ...baseResult,
    output: enrichedOutput,
    discoveredSources
  };
}

async function runMiniMaxScout(task: ArticleTask): Promise<ScoutResult> {
  const result = await assessMaterialWithMiniMax(task.rawMaterial);
  const assessment = result.assessment;
  const output = [
    "MiniMax 真实素材整理",
    `摘要：${assessment.summary}`,
    `核心事件：${assessment.keyEvent}`,
    `涉及企业：${assessment.companiesMentioned.join("、") || "未明确"}`,
    `产品或技术：${assessment.productsOrTechnologies.join("、") || "未明确"}`,
    "可使用事实：",
    ...assessment.facts.map(
      (fact) =>
        `- ${fact.claim}｜${fact.verificationStatus}｜证据："${fact.evidenceQuote}"｜${fact.note}`
    ),
    "待补充信息：",
    ...(assessment.missingInformation.length
      ? assessment.missingInformation.map((item) => `- ${item}`)
      : ["- 暂无"]),
    "风险提示：",
    ...(assessment.riskWarnings.length
      ? assessment.riskWarnings.map((item) => `- ${item}`)
      : ["- 暂无"]),
    "",
    "事实边界：本步骤仅整理用户输入素材，不联网搜索，不创造来源、日期、企业关系或市场影响结论。"
  ].join("\n");

  return {
    summary: `MiniMax 情报员已完成素材事实整理，模型：${result.model}`,
    output,
    sources: [],
    materialAssessment: assessment,
    model: result.model,
    isRealScout: true,
    discoveredSources: []
  };
}

/**
 * 联网搜索：补待补充信息 + 发散发现关联内容。
 * 搜索策略：
 *   1. 逐一搜索 missingInformation 中的待补充项
 *   2. 对已提及的企业/技术，用发现型模板搜索标题外的关联信息
 *   3. 信源定向搜索确保权威媒体覆盖
 */
async function searchAndDiscover(
  task: ArticleTask,
  assessment: MaterialAssessment
): Promise<ExternalSourceCandidate[]> {
  const provider = getSearchProvider();
  const allCandidates: ExternalSourceCandidate[] = [];
  const searchSessionId = `scout-${Date.now()}`;

  // 构建搜索词列表
  const queries: string[] = [];

  // 1. 待补充信息搜索词
  const entities = [
    ...assessment.companiesMentioned,
    ...assessment.productsOrTechnologies
  ];
  const primaryEntity = entities[0] ?? "半导体";

  for (const item of assessment.missingInformation.slice(0, 4)) {
    queries.push(`${primaryEntity} ${item.slice(0, 80)}`);
  }

  // 2. 发散发现：对每个已提及企业用不同模板搜索
  for (const entity of assessment.companiesMentioned.slice(0, 3)) {
    for (const template of DISCOVERY_QUERY_TEMPLATES.slice(0, 2)) {
      queries.push(template(entity));
    }
  }

  // 如果还没有足够查询，用关键产品/技术词补
  if (queries.length < 3 && assessment.productsOrTechnologies.length > 0) {
    const tech = assessment.productsOrTechnologies[0];
    queries.push(`${tech} 半导体 最新 动态`);
  }

  // 3. 信源定向（确保财联社等权威源覆盖）
  const AUTHORITATIVE_SOURCES = ["财联社", "第一财经", "证券时报"];
  for (const source of AUTHORITATIVE_SOURCES.slice(0, 2)) {
    queries.push(`${source} ${primaryEntity}`);
  }

  // 去重
  const uniqueQueries = [...new Set(queries)].slice(0, 10);

  // 逐个搜索
  for (const query of uniqueQueries) {
    try {
      const candidates = await provider.searchForSources({
        taskId: task.id,
        sessionId: searchSessionId,
        query,
        gap: {
          id: "scout-discovery",
          category: "other",
          description: query,
          importance: "supporting",
          recommendedQuery: query,
          allowedSourceTiers: ["A_primary_official", "B_authoritative_secondary", "C_lead_only"],
          status: "open"
        },
        maxResults: 4,
        preferredDomains: getResearchSourceDomains("missing_original_source"),
        topic: "news"
      });
      allCandidates.push(...candidates);
    } catch (error) {
      console.error(`情报员发现搜索 "${query.slice(0, 50)}" 失败:`, error);
    }
  }

  // URL 去重
  const seen = new Set<string>();
  return allCandidates.filter((c) => {
    if (seen.has(c.url)) return false;
    seen.add(c.url);
    return true;
  }).slice(0, 20);
}

/** 搜索结果包含的内容文本 */
type ReadResult = {
  title: string;
  url: string;
  publisher: string;
  content: string;
};

/**
 * 读取搜索结果网页的实际正文内容。
 * 用已有的 sourceDocumentFetcher 抓取并提取可读文本。
 */
async function readDiscoveredContent(
  sources: ExternalSourceCandidate[]
): Promise<ReadResult[]> {
  const docs: SourceDocument[] = sources.map((s) => ({
    id: `scout-read-${s.id}`,
    title: s.title,
    publisher: s.publisher || s.domain,
    url: s.url,
    content: s.rawContent || "",
    publishedAt: s.publishedAt,
    retrievedAt: s.retrievedAt,
    sourceType: "mainstream_media" as SourceDocument["sourceType"],
    reliabilityTier: s.reliabilityTier as SourceDocument["reliabilityTier"],
    externallyFetched: false,
    externalVerificationStatus: "not_performed" as SourceDocument["externalVerificationStatus"],
    note: ""
  }));

  const enriched = await enrichSourceDocumentsWithWebText(docs);

  return enriched
    .filter((d) => d.content.length >= 200)
    .map((d) => ({
      title: d.title,
      url: d.url || "",
      publisher: d.publisher,
      content: d.content
    }));
}

/**
 * 用 MiniMax 从读取的网页内容中提取可用的补充事实。
 * 聚焦于：输入素材中没有提到的明星企业、产业链关联、市场背景、最新动态。
 */
async function extractSupplementaryFacts(
  rawMaterial: string,
  assessment: MaterialAssessment,
  readResults: ReadResult[]
): Promise<string> {
  if (readResults.length === 0) {
    return "";
  }

  const articlesText = readResults
    .map(
      (r, i) =>
        `[来源${i + 1}] ${r.publisher} — ${r.title}\n${r.content.slice(0, 3000)}`
    )
    .join("\n\n---\n\n");

  const systemPrompt = `你是一个半导体产业情报分析助手。用户提供了一篇新闻素材和多篇联网搜索到的相关文章。

请从搜索到的文章中提取以下信息，用简洁的 bullet points 列出：

1. **素材中未提及的明星企业**：搜索材料中出现的、但用户素材没提到的重要公司（半导体产业链企业优先）
2. **产业链上下游关联**：涉及哪些供应商、客户、竞争对手
3. **市场背景与最新动态**：相关行业趋势、近期数据、政策变化
4. **可补充的关键数据**：营收数字、市场份额、产能数据、时间节点等

规则：
- 每条信息注明来源（如"据财联社"、"据第一财经"）
- 只提取与用户素材主题相关的内容
- 不编造任何信息，如果搜索材料中没有就写"未发现"
- 输出控制在 500 字以内`;

  const userPrompt = [
    "## 用户素材",
    rawMaterial.slice(0, 3000),
    "",
    `核心事件：${assessment.keyEvent}`,
    `涉及企业：${assessment.companiesMentioned.join("、")}`,
    "",
    "## 联网搜索结果（已读取全文）",
    articlesText
  ].join("\n");

  try {
    const completion = await createMiniMaxJsonCompletion({
      agentKind: "scout",
      systemPrompt,
      userPrompt,
      temperature: 0.3
    });

    // Scout client 返回 JSON，但这里我们只要纯文本提取结果
    // 从 JSON response 中提取文本，或者直接使用 raw output
    const text = completion.jsonText;
    // 尝试解析 JSON，失败就返回原始文本
    try {
      const parsed = JSON.parse(text);
      return typeof parsed === "string" ? parsed : (parsed.summary || parsed.text || text);
    } catch {
      return text;
    }
  } catch (error) {
    console.error("提取补充事实失败:", error);
    return "";
  }
}

/** 将搜索发现和补充事实追加到 Scout 输出文本中 */
function buildEnrichedOutput(
  base: ScoutResult,
  discovered: ExternalSourceCandidate[],
  supplementaryFacts: string
): string {
  let output = base.output;

  // 替换旧的事实边界声明
  const enrichedBoundary = [
    "事实边界：本步骤已整理用户输入素材，并联网搜索 + 读取了相关文章全文。",
    "以下补充信息来自真实搜索结果的正文提取，可供下游 Agent 参考使用。",
    "不创造来源、日期、企业关系或市场影响结论。"
  ].join("");

  output = output.replace(
    /事实边界：.*$/m,
    enrichedBoundary
  );

  if (discovered.length === 0 && !supplementaryFacts) {
    return output;
  }

  // 追加 MiniMax 从已读内容中提取的补充事实
  if (supplementaryFacts) {
    output += [
      "",
      "── 联网搜索补充事实（已读取全文后提取） ──",
      supplementaryFacts
    ].join("\n");
  }

  // 追加搜索结果链接列表（供验证）
  if (discovered.length > 0) {
    output += [
      "",
      "── 搜索来源链接 ──",
      ...discovered.slice(0, 10).map(
        (c, i) =>
          `${i + 1}. [${c.publisher || c.domain}] ${c.title} ${c.url}`
      ),
      `共发现 ${discovered.length} 条相关来源`
    ].join("\n");
  }

  return output;
}
