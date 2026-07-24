import type {
  ArticleTask,
  DataCheckReport,
  ExternalSourceCandidate,
  ResearchGap,
  ResearchGapCategory,
  ResearchReview,
  SourceDocument
} from "@/lib/types/article";
import { getSearchProvider } from "@/lib/search/searchProvider";
import { analyzeResearchResults } from "@/lib/llm/minimaxResearch";
import { getResearchSourceDomains } from "@/lib/research/sourceChannels";

/** 情报搜索时额外定向的信源（确保权威中文媒体覆盖） */
const RESEARCH_SOURCE_QUERIES = [
  "财联社",
  "第一财经",
  "证券时报",
  "界面新闻",
  "新华社",
  "每日经济新闻",
  "21世纪经济报道",
  "科创板日报"
];

export async function runResearchAgent(input: {
  task: ArticleTask;
  sourceDocuments: SourceDocument[];
  dataCheckReport?: DataCheckReport;
  sessionId: string;
}): Promise<ResearchReview> {
  const gaps = extractResearchGaps(input.task, input.dataCheckReport);

  if (gaps.length === 0) {
    return {
      sessionId: input.sessionId,
      summary: "当前文章没有发现明显的资料缺口。",
      searchedGaps: [],
      candidates: [],
      recommendedCandidateIds: [],
      unresolvedGaps: [],
      conflictWarnings: [],
      nextAction: "provide_more_manual_material"
    };
  }

  const searchProvider = getSearchProvider();
  const allCandidates: ExternalSourceCandidate[] = [];
  const searchedGapIds: string[] = [];

  // 缺口按优先级排序：core → supporting → optional
  const rankedGaps = [
    ...gaps.filter((g) => g.importance === "core"),
    ...gaps.filter((g) => g.importance === "supporting"),
    ...gaps.filter((g) => g.importance === "optional").slice(0, 2)
  ];

  for (const gap of rankedGaps) {
    // 每个缺口生成多条搜索词：实体定向 + 信源定向 + 原始推荐词
    const queries = buildGapQueries(gap, input.task);
    const maxResults = gap.importance === "core"
      ? input.task.researchConfig.maxResults
      : Math.max(3, Math.ceil(input.task.researchConfig.maxResults / 2));

    let gapHasResults = false;

    for (const query of queries) {
      try {
        const candidates = await searchProvider.searchForSources({
          taskId: input.task.id,
          sessionId: input.sessionId,
          query,
          gap,
          maxResults,
          preferredDomains: getResearchSourceDomains(gap.category),
          topic: inferTopicFromGap(gap.category)
        });
        if (candidates.length > 0) {
          gapHasResults = true;
          allCandidates.push(...candidates);
        }
      } catch (error) {
        console.error(`搜索缺口 ${gap.id} / "${query.slice(0, 60)}" 失败:`, error);
      }
    }

    if (gapHasResults) {
      searchedGapIds.push(gap.id);
    }
  }

  // 去重
  const uniqueCandidates = normalizeCandidateIds(deduplicateCandidates(allCandidates));

  // 使用 MiniMax 分析结果
  const review = await analyzeResearchResults({
    task: input.task,
    sourceDocuments: input.sourceDocuments,
    dataCheckReport: input.dataCheckReport,
    gaps,
    candidates: uniqueCandidates,
    sessionId: input.sessionId
  });

  return review;
}

/**
 * 为缺口生成多条搜索词。
 * 策略：实体词搜索 → 信源定向搜索 → 原始推荐兜底
 */
function buildGapQueries(gap: ResearchGap, task: ArticleTask): string[] {
  const queries: string[] = [];
  const entities = extractKeyEntities(task.rawMaterial);
  const primaryEntity = entities[0];

  // 1. 实体 + 类别词：例如 "英伟达 财报 公告"
  if (primaryEntity) {
    const categoryTerm = getCategorySearchTerm(gap.category);
    queries.push(`${primaryEntity} ${categoryTerm}`);
  }

  // 2. 信源定向：例如 "财联社 英伟达"
  const sourceSample = pickRandomSources(RESEARCH_SOURCE_QUERIES, 3);
  for (const source of sourceSample) {
    const term = primaryEntity ?? getCategorySearchTerm(gap.category);
    queries.push(`${source} ${term}`);
  }

  // 3. 原始推荐查询（兜底）
  if (gap.recommendedQuery && gap.recommendedQuery.length > 3) {
    queries.push(gap.recommendedQuery);
  }

  return [...new Set(queries)].slice(0, 6);
}

/** 从素材中提取关键实体（公司名、技术名、产品名） */
function extractKeyEntities(text: string): string[] {
  const entities: string[] = [];

  const companyNames = [
    "英伟达", "NVIDIA", "台积电", "TSMC", "三星", "SK海力士", "SK hynix",
    "美光", "Micron", "华为", "中芯国际", "SMIC", "长江存储", "长鑫存储",
    "北方华创", "中微公司", "ASML", "应用材料", "泛林", "Lam Research",
    "东京电子", "AMD", "Intel", "英特尔", "高通", "Qualcomm", "博通",
    "Broadcom", "Marvell", "联发科", "海力士", "铠侠", "Kioxia",
    "西部数据", "比亚迪", "特斯拉", "SpaceX", "苹果", "Apple",
    "微软", "Microsoft", "Google", "谷歌", "Meta", "Amazon", "亚马逊"
  ];

  for (const name of companyNames) {
    if (text.toLowerCase().includes(name.toLowerCase())) {
      entities.push(name);
    }
  }

  const techTerms = [
    "HBM4", "HBM3E", "HBM3", "HBM", "DRAM", "NAND", "GPU", "NPU", "TPU",
    "Chiplet", "CoWoS", "先进封装", "光刻机", "EUV", "DUV", "EDA",
    "3nm", "5nm", "7nm", "SiC", "GaN", "IGBT", "MCU"
  ];

  for (const term of techTerms) {
    if (text.toLowerCase().includes(term.toLowerCase())) {
      entities.push(term);
    }
  }

  return [...new Set(entities)];
}

/** 缺口类别 → 搜索类别词 */
function getCategorySearchTerm(category: ResearchGapCategory): string {
  switch (category) {
    case "missing_financial_source":
      return "财报 营收 公告";
    case "missing_company_confirmation":
      return "官方 确认 宣布";
    case "missing_original_source":
      return "公告 原文 发布";
    case "missing_publish_time":
      return "发布 时间 宣布";
    case "missing_product_parameter":
      return "参数 规格 发布";
    case "missing_market_context":
      return "市场 产业 分析";
    case "missing_comparison_basis":
      return "对比 数据 基准";
    case "missing_customer_evidence":
      return "客户 订单 签约";
    default:
      return "半导体 发布";
  }
}

function pickRandomSources(sources: string[], count: number): string[] {
  const shuffled = [...sources].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count);
}

function extractResearchGaps(
  task: ArticleTask,
  dataCheckReport?: DataCheckReport
): ResearchGap[] {
  const gaps: ResearchGap[] = [];
  const entities = extractKeyEntities(task.rawMaterial);
  const entityContext = entities.slice(0, 3).join(" ") || "半导体";

  // ── 从 DataCheckReport 提取 ──────────────────────────────
  if (dataCheckReport) {
    const unsupportedClaims = dataCheckReport.extractedClaims.filter(
      (c) => c.verificationStatus === "unsupported_by_source_text"
    );
    if (unsupportedClaims.length > 0) {
      const claimSample = unsupportedClaims
        .slice(0, 3)
        .map((c) => c.claim.slice(0, 60))
        .join(" ");
      gaps.push({
        id: "gap-unsupported-claims",
        category: "missing_original_source",
        description: `有 ${unsupportedClaims.length} 条陈述缺少来源支撑`,
        importance: "core",
        recommendedQuery: `${entityContext} ${claimSample.slice(0, 80)} 公告 原文`,
        allowedSourceTiers: ["A_primary_official", "B_authoritative_secondary"],
        status: "open"
      });
    }

    const externalVerificationNeeded = dataCheckReport.extractedClaims.filter(
      (c) => c.verificationStatus === "supported_but_requires_external_verification"
    );
    if (externalVerificationNeeded.length > 0) {
      gaps.push({
        id: "gap-external-verification",
        category: "missing_company_confirmation",
        description: `有 ${externalVerificationNeeded.length} 条陈述需要外部验证`,
        importance: "core",
        recommendedQuery: `${entityContext} 官方 确认 宣布`,
        allowedSourceTiers: ["A_primary_official"],
        status: "open"
      });
    }

    const highRiskClaims = dataCheckReport.extractedClaims.filter(
      (c) => c.riskLevel === "high"
    );
    if (highRiskClaims.length > 0) {
      gaps.push({
        id: "gap-high-risk",
        category: "missing_financial_source",
        description: `有 ${highRiskClaims.length} 条高风险陈述需要一手来源支撑`,
        importance: "core",
        recommendedQuery: `${entityContext} 财报 营收 公告`,
        allowedSourceTiers: ["A_primary_official"],
        status: "open"
      });
    }
  }

  // ── 从 Scout 素材评估提取 ──────────────────────────────
  if (task.materialAssessment) {
    const assessment = task.materialAssessment;

    // 待补充信息 → 直接转为搜索缺口
    if (assessment.missingInformation.length > 0) {
      for (const item of assessment.missingInformation.slice(0, 5)) {
        gaps.push({
          id: `gap-scout-missing-${hashText(item)}`,
          category: inferGapCategoryFromText(item),
          description: item,
          importance: "supporting",
          recommendedQuery: `${entityContext} ${item.slice(0, 80)}`,
          allowedSourceTiers: ["A_primary_official", "B_authoritative_secondary"],
          status: "open"
        });
      }
    }

    // 未证实或需外部验证的事实陈述 → 需要原始来源
    const unverifiedFacts = assessment.facts.filter(
      (f) =>
        f.verificationStatus === "unverified" ||
        f.verificationStatus === "requires_external_verification"
    );
    if (unverifiedFacts.length > 0 && !gaps.some((g) => g.id === "gap-unsupported-claims")) {
      const factSample = unverifiedFacts
        .slice(0, 3)
        .map((f) => f.claim.slice(0, 60))
        .join(" ");
      gaps.push({
        id: "gap-scout-unverified",
        category: "missing_original_source",
        description: `有 ${unverifiedFacts.length} 条事实未经证实，需要原始来源`,
        importance: "core",
        recommendedQuery: `${entityContext} ${factSample.slice(0, 80)}`,
        allowedSourceTiers: ["A_primary_official", "B_authoritative_secondary"],
        status: "open"
      });
    }
  }

  // ── 从原始素材文本提取 ──────────────────────────────
  const material = task.rawMaterial;
  if (material.includes("据") && material.includes("消息")) {
    gaps.push({
      id: "gap-rumor",
      category: "missing_original_source",
      description: "素材中包含未经证实的消息",
      importance: "core",
      recommendedQuery: `${entityContext} 官方 公告 发布`,
      allowedSourceTiers: ["A_primary_official"],
      status: "open"
    });
  }

  return gaps;
}

/** 从待补充信息文本推断缺口类别 */
function inferGapCategoryFromText(text: string): ResearchGapCategory {
  const lower = text.toLowerCase();
  if (lower.includes("财务") || lower.includes("营收") || lower.includes("财报") || lower.includes("利润")) {
    return "missing_financial_source";
  }
  if (lower.includes("确认") || lower.includes("官方") || lower.includes("公告") || lower.includes("宣布")) {
    return "missing_company_confirmation";
  }
  if (lower.includes("来源") || lower.includes("原文") || lower.includes("出处")) {
    return "missing_original_source";
  }
  if (lower.includes("时间") || lower.includes("日期") || lower.includes("发布")) {
    return "missing_publish_time";
  }
  if (lower.includes("参数") || lower.includes("规格") || lower.includes("性能")) {
    return "missing_product_parameter";
  }
  if (lower.includes("市场") || lower.includes("背景") || lower.includes("产业")) {
    return "missing_market_context";
  }
  if (lower.includes("对比") || lower.includes("基准") || lower.includes("比较")) {
    return "missing_comparison_basis";
  }
  if (lower.includes("客户") || lower.includes("订单") || lower.includes("签约")) {
    return "missing_customer_evidence";
  }
  return "other";
}

function inferTopicFromGap(
  category: ResearchGapCategory
): "general" | "news" | "finance" {
  if (
    category === "missing_financial_source" ||
    category === "missing_company_confirmation"
  ) {
    return "finance";
  }
  if (
    category === "missing_original_source" ||
    category === "missing_publish_time"
  ) {
    return "news";
  }
  return "general";
}

function deduplicateCandidates(
  candidates: ExternalSourceCandidate[]
): ExternalSourceCandidate[] {
  const seen = new Set<string>();
  return candidates.filter((candidate) => {
    if (seen.has(candidate.url)) {
      return false;
    }
    seen.add(candidate.url);
    return true;
  });
}

function normalizeCandidateIds(
  candidates: ExternalSourceCandidate[]
): ExternalSourceCandidate[] {
  const seen = new Set<string>();

  return candidates.map((candidate, index) => {
    const baseId = [
      "candidate",
      candidate.researchSessionId,
      candidate.gapId ?? "general",
      hashText(`${candidate.url}-${index}`)
    ].join("-");

    let id = baseId;
    let suffix = 2;
    while (seen.has(id)) {
      id = `${baseId}-${suffix}`;
      suffix += 1;
    }
    seen.add(id);

    return {
      ...candidate,
      id
    };
  });
}

function hashText(value: string): string {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash << 5) - hash + value.charCodeAt(index);
    hash |= 0;
  }
  return Math.abs(hash).toString(36);
}
