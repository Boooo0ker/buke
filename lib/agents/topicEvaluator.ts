import { getSearchProvider } from "@/lib/search/searchProvider";
import { buildTopicQueryPlan } from "@/lib/topicPool/topicQueryPlan";
import { deduplicateTopicCandidates } from "@/lib/topicPool/topicDeduplicator";
import { classifyTopicSource } from "@/lib/topicPool/topicSourcePolicy";
import {
  isWithinTimeWindow,
  filterByTimeRange,
  type TimeFilterResult
} from "@/lib/utils/dateParsing";
import { fetchArticleText } from "@/lib/utils/sourceDocumentFetcher";
import type {
  TopicCandidate,
  TopicCategory,
  TopicScanConfig,
  TopicSource,
  TopicSourceTier
} from "@/lib/types/topicPool";

const specialImpactTerms = [
  "AI芯片",
  "GPU",
  "HBM",
  "DRAM",
  "NAND",
  "光模块",
  "硅光",
  "先进封装",
  "光刻机",
  "EDA"
];

export async function collectAndEvaluateTopics(input: {
  scanSessionId: string;
  config: TopicScanConfig;
}): Promise<{
  queryPlan: string[];
  totalRawResults: number;
  candidates: TopicCandidate[];
  timeFilter?: TimeFilterResult<TopicSource>;
}> {
  const queryPlan = buildTopicQueryPlan(input.config);
  const provider = getSearchProvider();

  if (!provider.searchNews) {
    throw new Error("当前 DeepSeek 搜索 Provider 不支持新闻选题扫描。");
  }

  const rawSources: TopicSource[] = [];
  const rawUrls = new Set<string>();
  const searchErrors: string[] = [];

  for (const query of queryPlan) {
    try {
      const results = await provider.searchNews({
        sessionId: input.scanSessionId,
        query,
        maxResults: input.config.maxResultsPerCategory,
        timeWindowHours: input.config.timeWindowHours
      });

      for (const result of results) {
        rawUrls.add(result.url);
        rawSources.push(
          normalizeQuickSearchSource(classifyTopicSource(result))
        );
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "搜索请求失败";
      searchErrors.push(`${query.slice(0, 80)}: ${message}`);
      console.warn("QuickSearch 搜索失败，已跳过：", message);
    }
  }

  // ─── 时间过滤层 ──────────────────────────────────────────────
  // 优先使用前端传入的 timeRange 精确过滤，兜底保留旧版 timeWindowHours 逻辑
  let timeFilter: TimeFilterResult<TopicSource> | undefined;
  let allSources: TopicSource[];
  let outsideWindowCount = 0;

  if (input.config.timeRange) {
    timeFilter = filterByTimeRange(rawSources, input.config.timeRange, {
      startTime: input.config.startTime,
      endTime: input.config.endTime
    });
    allSources = timeFilter.results;
  } else {
    // 向后兼容：旧版 timeWindowHours 逐条判断
    const passed: TopicSource[] = [];
    for (const source of rawSources) {
      if (isWithinTimeWindow(source.publishedAt, input.config.timeWindowHours)) {
        passed.push(source);
      } else {
        outsideWindowCount += 1;
      }
    }
    allSources = passed;
  }

  if (allSources.length === 0 && searchErrors.length > 0) {
    throw new Error(`DeepSeek 快速搜索失败：${searchErrors.slice(0, 3).join("；")}`);
  }
  if (allSources.length === 0 && (outsideWindowCount > 0 || (timeFilter && timeFilter.excludedCount > 0))) {
    const excluded = timeFilter ? timeFilter.excludedCount : outsideWindowCount;
    const label = input.config.timeRange
      ? `输入的时间范围（${input.config.timeRange}：${timeFilter?.startTime ?? "?"} ~ ${timeFilter?.endTime ?? "?"}）`
      : `最近 ${input.config.timeWindowHours} 小时扫描窗口`;
    throw new Error(
      `搜索有返回 ${rawSources.length} 条原始结果，${excluded} 条不在${label}内，已按条件过滤。`
    );
  }
  if (allSources.length === 0 && rawUrls.size > 0) {
    throw new Error("DeepSeek 有返回原始结果，但全部被来源可靠性规则过滤。请更换关键词或放宽来源规则。");
  }

  // ─── 新闻信号过滤：剔除分析/盘点/投资类文章，只保留即时新闻 ───
  const newsFilteredSources = allSources.filter(isNewsSignal);
  const articleFilteredCount = allSources.length - newsFilteredSources.length;

  if (newsFilteredSources.length === 0 && articleFilteredCount > 0) {
    throw new Error(
      `搜索返回 ${allSources.length} 条结果，但全部为分析/盘点/投资类文章，已被过滤。请使用更具体的新闻关键词重新扫描。`
    );
  }

  const uniqueSources = deduplicateSources(newsFilteredSources);

  // 抓取搜索结果 URL 的网页正文，替换搜索摘要
  const enrichedSources = await enrichTopicSourcesWithWebText(uniqueSources);

  const now = new Date().toISOString();
  const candidates = enrichedSources.map((source, index) =>
    buildQuickSearchCandidate({
      source,
      index,
      scanSessionId: input.scanSessionId,
      categories: input.config.categories,
      now
    })
  );

  return {
    queryPlan,
    totalRawResults: rawUrls.size,
    candidates: deduplicateTopicCandidates(candidates),
    timeFilter
  };
}

/**
 * 批量抓取搜索结果 URL 的网页正文，替换搜索摘要。
 * 限制并发数避免压垮目标服务器。
 */
async function enrichTopicSourcesWithWebText(
  sources: TopicSource[]
): Promise<TopicSource[]> {
  const CONCURRENCY = 4;
  const results: TopicSource[] = [];

  for (let i = 0; i < sources.length; i += CONCURRENCY) {
    const batch = sources.slice(i, i + CONCURRENCY);
    const batchResults = await Promise.all(
      batch.map((source) => enrichOneTopicSource(source))
    );
    results.push(...batchResults);
  }

  return results;
}

async function enrichOneTopicSource(source: TopicSource): Promise<TopicSource> {
  if (!source.url || !isHttpUrl(source.url)) {
    return source;
  }

  try {
    const fetched = await fetchArticleText(source.url);
    if (fetched.content.length >= 300) {
      const snippet = fetched.content.slice(0, 200).replace(/\s+/g, " ");
      return {
        ...source,
        rawContent: fetched.content.slice(0, 5000),
        evidenceSnippets: [
          snippet,
          ...source.evidenceSnippets
        ].slice(0, 5),
        tierReason: appendTopicSourceNote(source.tierReason, "已自动读取网页正文")
      };
    }
    return {
      ...source,
      tierReason: appendTopicSourceNote(source.tierReason, "已尝试读取网页但未提取到足够正文")
    };
  } catch {
    // 抓取失败保留原有搜索摘要
    return source;
  }
}

function appendTopicSourceNote(reason: string, note: string): string {
  if (reason.includes("已自动读取网页正文") || reason.includes("已尝试读取网页但未提取到足够正文")) {
    return reason;
  }
  return `${reason}；${note}`;
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function buildQuickSearchCandidate(input: {
  source: TopicSource;
  index: number;
  scanSessionId: string;
  categories: TopicCategory[];
  now: string;
}): TopicCandidate {
  const category = inferCategory(input.source, input.categories);
  const importance = scoreImportance(input.source);
  const technologies = extractTechnologies(input.source);
  const industryImpact = buildIndustryImpact(technologies);
  const summary = trimToLength(
    input.source.evidenceSnippets[0] || input.source.rawContent || input.source.title,
    100
  );
  const canCreate = canSupportArticle(input.source.sourceTier);
  const source: TopicSource = {
    ...input.source
  };

  return {
    id: `topic-${input.scanSessionId}-quick-${input.index + 1}`,
    scanSessionId: input.scanSessionId,
    eventClusterKey: normalizeClusterKey(input.source.title),
    category,
    status: "new",
    headline: input.source.title,
    eventSummary: [
      `标题：${source.title}`,
      `时间：${input.source.publishedAt ? new Date(input.source.publishedAt).toLocaleString("zh-CN") : "时间待确认（按检索时间入池）"}`,
      `来源：${source.publisher || source.domain}`,
      `摘要：${summary}`,
      `重要性：${"★".repeat(importance)}${"☆".repeat(5 - importance)}`,
      industryImpact ? `行业影响：${industryImpact}` : ""
    ].filter(Boolean).join("\n"),
    companiesMentioned: extractCompanies(source),
    productsOrTechnologies: technologies,
    primarySourceId: source.id,
    sources: [source],
    bestSourceTier: source.sourceTier,
    publishedAt: source.publishedAt,
    topicScore: buildScore(source, importance, canCreate),
    recommendedAngle: buildRecommendedAngle(source, industryImpact),
    proposedTitles: [
      input.source.title,
      `${input.source.title}，哪些信息值得继续核验？`,
      `从最新动态看${technologies[0] ?? "半导体"}变化`
    ].slice(0, 3),
    platformSuitability: ["wechat_article", "breaking_news"],
    factsAvailable: canCreate ? [summary] : [],
    informationGaps: [
      "回读原文确认发布时间、发布主体和关键数据。",
      "同一事件建议补充最早来源或更权威来源。",
      "C级来源只能作线索，不直接进入正式事实。"
    ],
    riskWarnings: canCreate
      ? ["DeepSeek 快速搜索结果已结构化，发布前仍需编辑回读原文。"]
      : ["当前为 C 级线索，不能单独支撑正式文章。"],
    createdAt: input.now,
    updatedAt: input.now
  };
}

function deduplicateSources(sources: TopicSource[]): TopicSource[] {
  const seen = new Set<string>();
  return sources.filter((source) => {
    const key = source.url || source.title;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function normalizeQuickSearchSource(source: TopicSource): TopicSource {
  if (source.sourceTier !== "D_rejected") {
    return {
      ...source,
      tierReason: appendQuickSearchTierReason(source.tierReason)
    };
  }

  return {
    ...source,
    sourceTier: "C_lead_only",
    tierReason:
      "搜索返回的可访问线索，来源未进入 A/B 白名单，仅作为 C 级线索展示；正式写作前需回读原文并补充权威来源。",
    isPrimarySource: false,
    canSupportArticleCreation: false
  };
}

function appendQuickSearchTierReason(reason: string) {
  const suffix = "Google News 搜索返回的可访问线索，发布前需回读原文核验。";
  return reason.includes("Google News") || reason.includes("DeepSeek QuickSearch")
    ? reason
    : `${reason}；${suffix}`;
}

function scoreImportance(source: TopicSource): 1 | 2 | 3 | 4 | 5 {
  let score = source.sourceTier === "A_primary_official"
    ? 4
    : source.sourceTier === "B_authoritative_original"
      ? 4
      : 3;
  const text = `${source.title}\n${source.rawContent}`;
  if (/英伟达|NVIDIA|台积电|TSMC|华为|中芯国际|HBM|GPU|AI芯片|出口管制|先进封装/i.test(text)) {
    score += 1;
  }
  return Math.min(5, Math.max(1, score)) as 1 | 2 | 3 | 4 | 5;
}

function buildScore(
  source: TopicSource,
  importance: number,
  canCreate: boolean
): TopicCandidate["topicScore"] {
  const timeliness = source.publishedAt ? 14 : 10;
  const industryImpact = Math.min(20, importance * 4);
  const dataCompleteness = canCreate ? 7 : 3;
  const score = {
    timeliness,
    industryImpact,
    communicationHook: Math.min(15, importance * 3),
    readerRelevance: Math.min(15, importance * 3),
    titleAndVideoPotential: Math.min(10, importance * 2),
    dataCompleteness,
    chinaSupplyChainAngle: /中国|国产|华为|中芯|长江存储|长鑫|北方华创|中微/.test(`${source.title}\n${source.rawContent}`) ? 8 : 4,
    businessValue: Math.min(5, Math.max(2, importance))
  };
  const totalScore = Object.values(score).reduce((sum, value) => sum + value, 0);
  return {
    ...score,
    totalScore,
    scoreReason: [
      "QuickSearch：基于 DeepSeek API 联网结果、来源等级、关键词相关性和时效性快速评分。",
      `重要性：${"★".repeat(importance)}${"☆".repeat(5 - importance)}。`
    ],
    scoreWarnings: canCreate
      ? ["快搜结果可用于写作补强，仍需回读原文确认。"]
      : ["C级来源只作线索，正式写作前需补充A/B来源。"]
  };
}

function buildRecommendedAngle(source: TopicSource, industryImpact: string) {
  return industryImpact
    ? `先核验原文，再围绕“${industryImpact}”补强文章背景。`
    : "先核验原文，再判断是否适合作为文章补充材料。";
}

function buildIndustryImpact(technologies: string[]) {
  const matched = technologies.find((item) => specialImpactTerms.includes(item));
  if (!matched) return "";
  if (matched === "HBM" || matched === "DRAM" || matched === "NAND") {
    return "可能影响存储供需、AI服务器成本和相关厂商产能判断。";
  }
  if (matched === "AI芯片" || matched === "GPU") {
    return "可能提升AI芯片和算力基础设施赛道关注度。";
  }
  if (matched === "先进封装") {
    return "可能影响封测、载板、HBM与AI芯片供应链判断。";
  }
  if (matched === "光刻机" || matched === "EDA") {
    return "可能影响国产替代和关键工具链关注度。";
  }
  return `${matched} 相关动态可能影响半导体产业链关注度。`;
}

function inferCategory(source: TopicSource, categories: TopicCategory[]): TopicCategory {
  const text = `${source.title}\n${source.rawContent}`;
  if (/HBM|DRAM|NAND|存储/i.test(text)) return "memory_hbm";
  if (/先进封装|Chiplet|CoWoS|UCIe/i.test(text)) return "advanced_packaging";
  if (/晶圆|foundry|fab|代工/i.test(text)) return "foundry";
  if (/设备|材料|光刻|刻蚀/i.test(text)) return "equipment_materials";
  if (/EDA|IP|设计工具/i.test(text)) return "eda_ip";
  if (/汽车|MCU|ADAS|SiC/i.test(text)) return "automotive_chip";
  if (/融资|IPO|上市|并购/i.test(text)) return "fundraising_listing";
  if (/财报|业绩|订单|营收|指引/i.test(text)) return "earnings_orders";
  if (/政策|出口|管制|供应链|制裁/i.test(text)) return "policy_supply_chain";
  if (/AI|GPU|ASIC|NPU|算力|芯片/i.test(text)) return "ai_chip";
  return categories[0] ?? "other";
}

function extractCompanies(source: TopicSource) {
  const text = `${source.title}\n${source.rawContent}`;
  return [
    "英伟达",
    "NVIDIA",
    "台积电",
    "TSMC",
    "三星",
    "SK海力士",
    "美光",
    "华为",
    "中芯国际",
    "长江存储",
    "长鑫存储",
    "北方华创",
    "中微公司"
  ].filter((item) => text.toLowerCase().includes(item.toLowerCase())).slice(0, 5);
}

function extractTechnologies(source: TopicSource) {
  const text = `${source.title}\n${source.rawContent}`;
  return [
    "AI芯片",
    "GPU",
    "HBM",
    "DRAM",
    "NAND",
    "光模块",
    "硅光",
    "先进封装",
    "光刻机",
    "EDA",
    "Chiplet",
    "CoWoS",
    "晶圆制造"
  ].filter((item) => text.toLowerCase().includes(item.toLowerCase())).slice(0, 6);
}

function trimToLength(value: string, maxLength: number) {
  const normalized = value.trim().replace(/\s+/g, " ");
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, maxLength).replace(/[，,。.\s]+$/g, "")}...`;
}

function normalizeClusterKey(value: string): string {
  return value
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);
}

function canSupportArticle(tier: TopicSourceTier) {
  return tier === "A_primary_official" || tier === "B_authoritative_original";
}

// ─── 新闻信号识别 ───────────────────────────────────────────────

/**
 * 新闻正向信号词（标题含这些词更可能是即时新闻）
 */
const NEWS_SIGNALS = [
  "宣布", "发布", "推出", "量产", "签署", "收购", "并购",
  "财报", "营收", "订单", "突破", "上市", "IPO", "融资",
  "涨价", "降价", "扩产", "建厂", "投产", "出货", "交付",
  "获批", "通过", "限制", "制裁", "管制", "更新", "升级",
  "达成", "合作", "投资", "注资", "分拆", "裁员", "任命"
];

/**
 * 文章/分析负向信号词（标题含这些词更像是分析文章而非新闻）
 */
const ARTICLE_SIGNALS = [
  "分析", "深度", "盘点", "展望", "趋势", "预测", "解读",
  "如何", "为什么", "为何", "指南", "攻略", "揭秘",
  "背后", "逻辑", "启示", "前景", "格局", "变局",
  "意味着", "怎么看", "影响", "挑战", "机遇",
  "？", "?", "怎样", "什么"
];

/**
 * 投资/股票类信号词（纯交易分析 → 排除；但需要结合新闻信号一起判断）
 */
const INVESTMENT_SIGNALS = [
  "股票", "股价", "估值", "涨跌", "牛股",
  "投资策略", "持仓", "抄底", "反弹", "技术分析",
  "K线", "MACD"
];

/**
 * 标题是否像即时新闻（而非分析/盘点/投资文章）。
 * 投资信号只在没有任何新闻信号时才会排除文章；
 * 分析信号权重超过新闻信号时排除。
 */
function isNewsSignal(source: TopicSource): boolean {
  const title = source.title ?? "";
  const content = (source.rawContent ?? "").slice(0, 200);
  const text = `${title} ${content}`;

  const newsHits = NEWS_SIGNALS.filter((s) => text.includes(s)).length;
  const articleHits = ARTICLE_SIGNALS.filter((s) => title.includes(s)).length;
  const investHits = INVESTMENT_SIGNALS.filter((s) => title.includes(s)).length;

  // 纯投资/股票分析（有投资信号但零新闻信号）→ 排除
  if (investHits > 0 && newsHits === 0) return false;

  // 分析信号 > 新闻信号 → 排除（分析/盘点文）
  if (articleHits > newsHits) return false;

  // 标题含问号且无新闻信号 → 大概率是分析文
  if (/[？?]/.test(title) && newsHits === 0) return false;

  // 无任何信号 → 放行（短标题可能是突发新闻）
  return true;
}
