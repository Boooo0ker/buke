import { classifySource } from "@/lib/research/sourcePolicy";
import type { TavilyNewsResult } from "@/lib/search/types";
import type { TopicSource, TopicSourceTier } from "@/lib/types/topicPool";

export function classifyTopicSource(result: TavilyNewsResult): TopicSource {
  const classified = classifySource(result.domain, result.title, result.rawContent);
  const sourceTier = mapReliabilityTier(classified.reliabilityTier);

  return {
    id: result.id,
    title: result.title,
    publisher: result.publisher,
    url: result.url,
    domain: result.domain,
    publishedAt: result.publishedAt,
    retrievedAt: result.retrievedAt,
    rawContent: result.rawContent,
    evidenceSnippets: extractTopicEvidence(result.rawContent || result.content),
    sourceType: normalizeSourceType(classified.sourceType),
    sourceTier,
    tierReason: buildTierReason(sourceTier, classified.reliabilityReason),
    isPrimarySource: sourceTier === "A_primary_official",
    canSupportArticleCreation:
      sourceTier === "A_primary_official" ||
      sourceTier === "B_authoritative_original"
  };
}

export function canTopicSourceCreateArticle(tier: TopicSourceTier): boolean {
  return tier === "A_primary_official" || tier === "B_authoritative_original";
}

function mapReliabilityTier(tier: string): TopicSourceTier {
  if (tier === "A_primary_official") {
    return "A_primary_official";
  }
  if (tier === "B_authoritative_secondary") {
    return "B_authoritative_original";
  }
  if (tier === "D_rejected") {
    return "D_rejected";
  }
  return "C_lead_only";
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

function extractTopicEvidence(content: string): string[] {
  return content
    .split(/[。.!！？?]\s*/)
    .map((item) => item.trim())
    .filter((item) => item.length >= 24 && item.length <= 260)
    .slice(0, 3);
}
