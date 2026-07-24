import { prisma } from "@/lib/db/prisma";
import type {
  TopicCandidate,
  TopicCategory,
  TopicScanConfig,
  TopicScanSession,
  TopicSortBy,
  TopicSource,
  TopicSourceTier,
  TopicStatus
} from "@/lib/types/topicPool";
import {
  getPublishedAfter,
  hasFreshExplicitDateSignal,
  isFreshByPublishedAtAndContentDate
} from "@/lib/utils/dateParsing";

export type TopicCandidateListFilters = {
  category?: string;
  sourceTier?: string;
  minScore?: number;
  sortBy?: TopicSortBy;
  status?: string;
  timeWindowHours?: number;
  limit?: number;
};

export type TopicScanSessionSummary = {
  id: string;
  status: string;
  provider: string;
  timeWindowHours: number;
  startedAt: string;
  completedAt: string | null;
  totalRawResults: number;
  deduplicatedTopicCount: number;
  errorMessage: string | null;
};

export async function createScanSession(
  config: TopicScanConfig
): Promise<string> {
  const id = `topic-scan-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const now = new Date();

  await prisma.topicScanSession.create({
    data: {
      id,
      status: "running",
      provider: config.searchProvider,
      timeWindowHours: config.timeWindowHours,
      categoriesJson: serialize(config.categories),
      queryPlanJson: "[]",
      startedAt: now
    }
  });

  return id;
}

export async function completeScanSession(
  sessionId: string,
  stats: {
    queryPlan: string[];
    totalRawResults: number;
    deduplicatedTopicCount: number;
  }
): Promise<void> {
  await prisma.topicScanSession.update({
    where: { id: sessionId },
    data: {
      status: "completed",
      completedAt: new Date(),
      queryPlanJson: serialize(stats.queryPlan),
      totalRawResults: stats.totalRawResults,
      deduplicatedTopicCount: stats.deduplicatedTopicCount
    }
  });
}

export async function failScanSession(
  sessionId: string,
  errorMessage: string
): Promise<void> {
  await prisma.topicScanSession.update({
    where: { id: sessionId },
    data: {
      status: "failed",
      completedAt: new Date(),
      errorMessage
    }
  });
}

export async function saveTopicCandidates(
  sessionId: string,
  candidates: TopicCandidate[]
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    // 删除同 cluster 的旧候选，避免跨扫描重复堆积
    const clusterKeys = [...new Set(candidates.map((c) => c.eventClusterKey).filter(Boolean))];
    if (clusterKeys.length > 0) {
      const oldIds = await tx.savedTopicCandidate.findMany({
        where: { eventClusterKey: { in: clusterKeys } },
        select: { id: true }
      });
      const idsToDelete = oldIds.map((r) => r.id);
      if (idsToDelete.length > 0) {
        await tx.savedTopicSource.deleteMany({
          where: { topicCandidateId: { in: idsToDelete } }
        });
        await tx.savedTopicCandidate.deleteMany({
          where: { id: { in: idsToDelete } }
        });
      }
    }

    for (const candidate of candidates) {
      await tx.savedTopicCandidate.create({
        data: {
          id: candidate.id,
          scanSessionId: sessionId,
          eventClusterKey: candidate.eventClusterKey,
          category: candidate.category,
          status: candidate.status,
          headline: candidate.headline,
          eventSummary: candidate.eventSummary,
          companiesMentionedJson: serialize(candidate.companiesMentioned),
          productsOrTechnologiesJson: serialize(candidate.productsOrTechnologies),
          primarySourceId: candidate.primarySourceId ?? null,
          bestSourceTier: candidate.bestSourceTier,
          publishedAt: candidate.publishedAt ? new Date(candidate.publishedAt) : null,
          scoreTotal: candidate.topicScore.totalScore,
          scoreBreakdownJson: serialize(candidate.topicScore),
          recommendedAngle: candidate.recommendedAngle,
          proposedTitlesJson: serialize(candidate.proposedTitles),
          platformSuitabilityJson: serialize(candidate.platformSuitability),
          factsAvailableJson: serialize(candidate.factsAvailable),
          informationGapsJson: serialize(candidate.informationGaps),
          riskWarningsJson: serialize(candidate.riskWarnings),
          relatedArticleTaskId: candidate.relatedArticleTaskId ?? null
        }
      });

      await tx.savedTopicSource.createMany({
        data: candidate.sources.map((source) => ({
          id: `${candidate.id}-${source.id}`,
          topicCandidateId: candidate.id,
          title: source.title,
          publisher: source.publisher,
          url: source.url,
          domain: source.domain,
          publishedAt: source.publishedAt ? new Date(source.publishedAt) : null,
          retrievedAt: new Date(source.retrievedAt),
          rawContent: source.rawContent,
          evidenceSnippetsJson: serialize(source.evidenceSnippets),
          sourceType: source.sourceType,
          sourceTier: source.sourceTier,
          tierReason: source.tierReason,
          isPrimarySource: source.isPrimarySource,
          canSupportArticleCreation: source.canSupportArticleCreation
        }))
      });
    }
  });
}

export async function listTopicCandidates(
  filters: TopicCandidateListFilters = {}
): Promise<TopicCandidate[]> {
  const records = await prisma.savedTopicCandidate.findMany({
    where: buildTopicCandidateWhere(filters),
    include: { sources: true },
    orderBy: getTopicOrderBy(filters.sortBy),
    take: filters.timeWindowHours ? (filters.limit ?? 50) * 3 : filters.limit ?? 50
  });

  const candidates = records.map(toTopicCandidate);
  const freshCandidates = filters.timeWindowHours
    ? candidates.filter((candidate) =>
        isFreshTopicCandidate(candidate, filters.timeWindowHours ?? 48)
      )
    : candidates;

  // 跨扫描去重：按 eventClusterKey 合并，保留最高分 + 聚合来源
  const deduped = deduplicateCandidatesByClusterKey(freshCandidates);

  return deduped.slice(0, filters.limit ?? 50);
}

export async function getTopicCandidateDetail(
  topicId: string
): Promise<TopicCandidate | null> {
  const record = await prisma.savedTopicCandidate.findUnique({
    where: { id: topicId },
    include: { sources: true }
  });

  return record ? toTopicCandidate(record) : null;
}

export async function markTopicIgnored(topicId: string): Promise<void> {
  await prisma.savedTopicCandidate.update({
    where: { id: topicId },
    data: { status: "ignored" }
  });
}

export async function deleteTopicCandidate(topicId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.savedTopicSource.deleteMany({
      where: { topicCandidateId: topicId }
    });
    await tx.savedTopicCandidate.deleteMany({
      where: { id: topicId }
    });
  });
}

export async function clearTopicCandidates(
  filters: TopicCandidateListFilters = {}
): Promise<number> {
  const records = await prisma.savedTopicCandidate.findMany({
    where: buildTopicCandidateWhere(filters),
    select: { id: true }
  });
  const ids = records.map((record) => record.id);

  if (ids.length === 0) {
    return 0;
  }

  await prisma.$transaction(async (tx) => {
    await tx.savedTopicSource.deleteMany({
      where: { topicCandidateId: { in: ids } }
    });
    await tx.savedTopicCandidate.deleteMany({
      where: { id: { in: ids } }
    });
  });

  return ids.length;
}

export async function linkTopicToArticle(
  topicId: string,
  taskId: string
): Promise<void> {
  await prisma.savedTopicCandidate.update({
    where: { id: topicId },
    data: {
      status: "article_created",
      relatedArticleTaskId: taskId
    }
  });
}

export async function listScanSessions(
  limit = 20
): Promise<TopicScanSessionSummary[]> {
  const sessions = await prisma.topicScanSession.findMany({
    orderBy: { startedAt: "desc" },
    take: limit
  });

  return sessions.map((session) => ({
    id: session.id,
    status: session.status,
    provider: session.provider,
    timeWindowHours: session.timeWindowHours,
    startedAt: session.startedAt.toISOString(),
    completedAt: session.completedAt?.toISOString() ?? null,
    totalRawResults: session.totalRawResults,
    deduplicatedTopicCount: session.deduplicatedTopicCount,
    errorMessage: session.errorMessage
  }));
}

export async function getScanSession(
  sessionId: string
): Promise<TopicScanSession | null> {
  const session = await prisma.topicScanSession.findUnique({
    where: { id: sessionId }
  });
  if (!session) {
    return null;
  }
  return {
    id: session.id,
    status: session.status as TopicScanSession["status"],
    provider: session.provider as TopicScanSession["provider"],
    config: {
      timeWindowHours: normalizeWindowHours(session.timeWindowHours),
      categories: parseStringArray(session.categoriesJson) as TopicCategory[],
      maxResultsPerCategory: 5,
      includeOfficialPriority: true,
      includeAuthoritativeMedia: true,
      searchProvider: session.provider as TopicScanConfig["searchProvider"]
    },
    queryPlan: parseStringArray(session.queryPlanJson),
    startedAt: session.startedAt.toISOString(),
    completedAt: session.completedAt?.toISOString(),
    totalRawResults: session.totalRawResults,
    deduplicatedTopicCount: session.deduplicatedTopicCount,
    errorMessage: session.errorMessage ?? undefined
  };
}

type TopicRecord = Awaited<
  ReturnType<typeof prisma.savedTopicCandidate.findFirst>
> & {
  sources: Array<{
    id: string;
    title: string;
    publisher: string;
    url: string;
    domain: string;
    publishedAt: Date | null;
    retrievedAt: Date;
    rawContent: string;
    evidenceSnippetsJson: string;
    sourceType: string;
    sourceTier: string;
    tierReason: string;
    isPrimarySource: boolean;
    canSupportArticleCreation: boolean;
  }>;
};

function toTopicCandidate(record: NonNullable<TopicRecord>): TopicCandidate {
  const sources: TopicSource[] = record.sources.map((source) => {
    const sourceTier = normalizeStoredSourceTier(source.sourceTier);
    const sourceType = normalizeSourceType(source.sourceType);

    return {
      id: source.id.replace(`${record.id}-`, ""),
      title: source.title,
      publisher: source.publisher,
      url: source.url,
      domain: source.domain,
      publishedAt: source.publishedAt?.toISOString(),
      retrievedAt: source.retrievedAt.toISOString(),
      rawContent: source.rawContent,
      evidenceSnippets: parseStringArray(source.evidenceSnippetsJson),
      sourceType,
      sourceTier,
      tierReason: source.tierReason || buildTierReason(sourceTier, "已按入库时的信源评级展示"),
      isPrimarySource: source.isPrimarySource,
      canSupportArticleCreation: source.canSupportArticleCreation
    };
  });

  const bestSourceTier = deriveBestSourceTier(sources);
  const topicScore = normalizeTopicScoreWarnings(
    parseJson(record.scoreBreakdownJson) as TopicCandidate["topicScore"],
    bestSourceTier
  );

  return {
    id: record.id,
    scanSessionId: record.scanSessionId,
    eventClusterKey: record.eventClusterKey,
    category: record.category as TopicCategory,
    status: record.status as TopicStatus,
    headline: record.headline,
    eventSummary: record.eventSummary,
    companiesMentioned: parseStringArray(record.companiesMentionedJson),
    productsOrTechnologies: parseStringArray(record.productsOrTechnologiesJson),
    primarySourceId: record.primarySourceId ?? undefined,
    sources,
    bestSourceTier,
    publishedAt: record.publishedAt?.toISOString(),
    topicScore,
    recommendedAngle: record.recommendedAngle,
    proposedTitles: parseStringArray(record.proposedTitlesJson),
    platformSuitability: parseStringArray(record.platformSuitabilityJson) as TopicCandidate["platformSuitability"],
    factsAvailable: parseStringArray(record.factsAvailableJson),
    informationGaps: parseStringArray(record.informationGapsJson),
    riskWarnings: normalizeRiskWarnings(parseStringArray(record.riskWarningsJson), bestSourceTier),
    relatedArticleTaskId: record.relatedArticleTaskId ?? undefined,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString()
  };
}

function normalizeTopicScoreWarnings(
  topicScore: TopicCandidate["topicScore"],
  bestSourceTier: TopicSourceTier
): TopicCandidate["topicScore"] {
  if (bestSourceTier === "C_lead_only" || bestSourceTier === "D_rejected") {
    return topicScore;
  }

  return {
    ...topicScore,
    scoreWarnings: normalizeRiskWarnings(topicScore.scoreWarnings, bestSourceTier)
  };
}

function normalizeRiskWarnings(
  warnings: string[],
  bestSourceTier: TopicSourceTier
): string[] {
  if (bestSourceTier === "C_lead_only" || bestSourceTier === "D_rejected") {
    return warnings;
  }

  return warnings.map((warning) =>
    warning.includes("C级信源") || warning.includes("C级")
      ? warning.replace(
          /C级信源|信源等级为C级|C级/g,
          "已识别权威媒体归因"
        )
      : warning
  );
}

function normalizeStoredSourceTier(tier: string): TopicSourceTier {
  const allowed: TopicSourceTier[] = [
    "A_primary_official",
    "B_authoritative_original",
    "C_lead_only",
    "D_rejected"
  ];
  return allowed.includes(tier as TopicSourceTier)
    ? (tier as TopicSourceTier)
    : "C_lead_only";
}

function normalizeSourceType(value: string): TopicSource["sourceType"] {
  const allowed: TopicSource["sourceType"][] = [
    "company_announcement",
    "exchange_filing",
    "government_or_regulator",
    "standard_body",
    "financial_report",
    "industry_institution",
    "mainstream_media",
    "professional_media",
    "aggregator",
    "unknown"
  ];
  return allowed.includes(value as TopicSource["sourceType"])
    ? (value as TopicSource["sourceType"])
    : "unknown";
}

function buildTierReason(tier: TopicSourceTier, baseReason: string): string {
  if (tier === "A_primary_official") {
    return `${baseReason}；可作为候选一手来源，仍需编辑人工确认。`;
  }
  if (tier === "B_authoritative_original") {
    return `${baseReason}；可作为文章入口，关键商业事实仍建议寻找一手来源。`;
  }
  if (tier === "C_lead_only") {
    return `${baseReason}；仅作为线索，需寻找原始来源后再创建正式文章。`;
  }
  return `${baseReason}；默认不进入正式选题列表。`;
}

function deriveBestSourceTier(sources: TopicSource[]): TopicSourceTier {
  const rank: Record<TopicSourceTier, number> = {
    A_primary_official: 4,
    B_authoritative_original: 3,
    C_lead_only: 2,
    D_rejected: 1
  };

  return sources
    .map((source) => source.sourceTier)
    .sort((a, b) => rank[b] - rank[a])[0] ?? "C_lead_only";
}

/**
 * 跨扫描去重：按 eventClusterKey 合并重复候选。
 * 同 cluster 的候选保留最高分那条，来源列表合并。
 */
function deduplicateCandidatesByClusterKey(
  candidates: TopicCandidate[]
): TopicCandidate[] {
  const groups = new Map<string, TopicCandidate>();

  for (const candidate of candidates) {
    const key = candidate.eventClusterKey || candidate.headline;
    const existing = groups.get(key);

    if (!existing) {
      groups.set(key, candidate);
      continue;
    }

    // 合并来源：新来源 URL 追加到已有列表
    const seenUrls = new Set(existing.sources.map((s) => s.url));
    const newSources = candidate.sources.filter((s) => !seenUrls.has(s.url));
    const mergedSources = [...existing.sources, ...newSources];

    // 保留更高分的候选（如果新分数 ≤ 旧分数，保持旧候选的 headline 等信息）
    const stronger =
      candidate.topicScore.totalScore > existing.topicScore.totalScore
        ? candidate
        : existing;

    groups.set(key, {
      ...stronger,
      sources: mergedSources,
      bestSourceTier: deriveBestSourceTier(mergedSources),
      primarySourceId:
        mergedSources.find((s) => s.sourceTier === "A_primary_official")?.id ??
        mergedSources[0]?.id,
      riskWarnings: [...new Set([...existing.riskWarnings, ...candidate.riskWarnings])],
      informationGaps: [...new Set([...existing.informationGaps, ...candidate.informationGaps])],
      updatedAt: new Date().toISOString()
    });
  }

  return Array.from(groups.values());
}

function getTopicOrderBy(sortBy: TopicSortBy = "score") {
  if (sortBy === "publishedAt") {
    return [{ publishedAt: "desc" as const }, { scoreTotal: "desc" as const }];
  }
  if (sortBy === "sourceTier") {
    return [{ bestSourceTier: "asc" as const }, { scoreTotal: "desc" as const }];
  }
  if (sortBy === "industryImpact") {
    return [{ scoreTotal: "desc" as const }];
  }
  if (sortBy === "businessValue") {
    return [{ scoreTotal: "desc" as const }];
  }
  return [{ scoreTotal: "desc" as const }, { publishedAt: "desc" as const }];
}

function buildTopicCandidateWhere(filters: TopicCandidateListFilters = {}) {
  return {
    ...(filters.category && filters.category !== "all"
      ? { category: filters.category }
      : {}),
    ...(filters.sourceTier ? { bestSourceTier: filters.sourceTier } : {}),
    ...(filters.status ? { status: filters.status } : { status: { not: "ignored" } }),
    ...(filters.minScore ? { scoreTotal: { gte: filters.minScore } } : {}),
    ...(filters.timeWindowHours
      ? { publishedAt: { gte: getPublishedAfter(filters.timeWindowHours) } }
      : {}),
    bestSourceTier: filters.sourceTier ?? { not: "D_rejected" }
  };
}

function isFreshTopicCandidate(
  candidate: TopicCandidate,
  timeWindowHours: number
): boolean {
  return candidate.sources.some((source) =>
    canSourceEnterLatestTopicPool(source, timeWindowHours)
  );
}

function canSourceEnterLatestTopicPool(
  source: TopicSource,
  timeWindowHours: number
): boolean {
  const content = [source.title, source.rawContent, ...source.evidenceSnippets].join("\n");
  if (!isFreshByPublishedAtAndContentDate(source.publishedAt, content, timeWindowHours)) {
    return false;
  }

  if (
    source.sourceTier === "A_primary_official" ||
    source.sourceTier === "B_authoritative_original"
  ) {
    return true;
  }

  if (source.tierReason.includes("DeepSeek QuickSearch")) {
    return true;
  }

  return hasFreshExplicitDateSignal(content, timeWindowHours);
}

function normalizeWindowHours(value: number): 24 | 48 | 72 | 168 {
  return value === 24 || value === 48 || value === 72 || value === 168
    ? value
    : 24;
}

function serialize(value: unknown) {
  return JSON.stringify(value);
}

function parseJson(value: string): unknown {
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}

function parseStringArray(value: string): string[] {
  const parsed = parseJson(value);
  return Array.isArray(parsed)
    ? parsed.filter((item): item is string => typeof item === "string")
    : [];
}
