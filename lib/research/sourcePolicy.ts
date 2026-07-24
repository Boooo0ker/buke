import type { SourceReliabilityTier } from "@/lib/types/article";
import {
  primaryOfficialDomains,
  authoritativeSecondaryDomains,
  blockedDomains
} from "./trustedDomains";

type SourceClassification = {
  sourceType: string;
  reliabilityTier: SourceReliabilityTier;
  reliabilityReason: string;
};

export function classifySource(
  domain: string,
  title: string,
  content: string
): SourceClassification {
  const normalizedDomain = normalizeDomain(domain);

  // 检查是否在封禁列表中
  if (isBlockedDomain(normalizedDomain)) {
    return {
      sourceType: "unknown",
      reliabilityTier: "D_rejected",
      reliabilityReason: "该域名在封禁列表中，可能是自媒体或不可靠来源"
    };
  }

  // 检查是否为一级来源
  if (isPrimaryDomain(normalizedDomain)) {
    return {
      sourceType: classifySourceType(normalizedDomain, title),
      reliabilityTier: "A_primary_official",
      reliabilityReason: "来自官方或一手来源域名"
    };
  }

  // 检查是否为二级来源
  if (isAuthoritativeSecondaryDomain(normalizedDomain)) {
    return {
      sourceType: classifySourceType(normalizedDomain, title),
      reliabilityTier: "B_authoritative_secondary",
      reliabilityReason: "来自权威二手来源域名"
    };
  }

  const attribution = inferTrustedAttribution(title, content);
  if (attribution) {
    return {
      sourceType: classifySourceType(attribution.domain, title),
      reliabilityTier: "B_authoritative_secondary",
      reliabilityReason: attribution.reason
    };
  }

  // 基于内容判断
  const contentBasedClassification = classifyByContent(
    normalizedDomain,
    title,
    content
  );
  if (contentBasedClassification) {
    return contentBasedClassification;
  }

  // 默认为线索来源
  return {
    sourceType: "unknown",
    reliabilityTier: "C_lead_only",
    reliabilityReason: "无法确认来源可靠性，仅可作为线索"
  };
}

function normalizeDomain(domain: string): string {
  return domain
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .split("/")[0];
}

function isPrimaryDomain(domain: string): boolean {
  return primaryOfficialDomains.some(
    (d) => domain === d || domain.endsWith(`.${d}`)
  );
}

function isAuthoritativeSecondaryDomain(domain: string): boolean {
  return authoritativeSecondaryDomains.some(
    (d) => domain === d || domain.endsWith(`.${d}`)
  );
}

function isBlockedDomain(domain: string): boolean {
  return blockedDomains.some(
    (d) => domain === d || domain.endsWith(`.${d}`)
  );
}

function inferTrustedAttribution(
  title: string,
  content: string
): { domain: string; reason: string } | null {
  const text = `${title}\n${content}`;
  const directDomain = findMentionedTrustedDomain(text);
  if (directDomain) {
    const sourceRole = isPrimaryDomain(directDomain) ? "一手来源" : "权威来源";
    return {
      domain: directDomain,
      reason: `当前页面不是可信原始域名，但标题或正文明确标注 ${directDomain}（${sourceRole}）；可作为候选核验材料，仍建议回溯原文链接。`
    };
  }

  const namedSource = findNamedTrustedSource(text);
  if (namedSource) {
    const sourceRole = isPrimaryDomain(namedSource.domain) ? "一手来源" : "权威来源";
    return {
      domain: namedSource.domain,
      reason: `当前页面不是可信原始域名，但标题或正文明确归因于${namedSource.name}（${sourceRole}）；可作为候选核验材料，仍建议回溯原文链接。`
    };
  }

  return null;
}

function findMentionedTrustedDomain(text: string): string | null {
  const lowerText = text.toLowerCase();
  const trustedDomains = [
    ...primaryOfficialDomains,
    ...authoritativeSecondaryDomains
  ];

  return trustedDomains.find((domain) => lowerText.includes(domain)) ?? null;
}

function findNamedTrustedSource(text: string): { name: string; domain: string } | null {
  const sourceAliases: { name: string; domain: string; aliases: string[] }[] = [
    { name: "央视网", domain: "cctv.com", aliases: ["央视网", "央视新闻"] },
    { name: "新华社", domain: "xinhuanet.com", aliases: ["新华社", "新华网"] },
    { name: "人民网", domain: "people.com.cn", aliases: ["人民网"] },
    { name: "证券时报", domain: "stcn.com", aliases: ["证券时报"] },
    { name: "财联社", domain: "cls.cn", aliases: ["财联社"] },
    { name: "上海证券报", domain: "cnstock.com", aliases: ["上海证券报", "上证报"] },
    { name: "第一财经", domain: "yicai.com", aliases: ["第一财经"] },
    { name: "财新", domain: "caixin.com", aliases: ["财新"] },
    { name: "界面新闻", domain: "jiemian.com", aliases: ["界面新闻"] },
    { name: "澎湃新闻", domain: "thepaper.cn", aliases: ["澎湃新闻"] },
    { name: "路透社", domain: "reuters.com", aliases: ["路透", "路透社", "Reuters"] },
    { name: "彭博", domain: "bloomberg.com", aliases: ["彭博", "Bloomberg"] },
    { name: "华尔街日报", domain: "wsj.com", aliases: ["华尔街日报", "WSJ"] }
  ];
  return sourceAliases.find((source) =>
    source.aliases.some((alias) =>
      text.includes(alias) &&
      (
        hasAttributionCueNearAlias(text, alias) ||
        hasNewswireCueNearAlias(text, alias) ||
        hasTitleSourceMarker(text, alias)
      )
    )
  ) ?? null;
}

function hasAttributionCueNearAlias(text: string, alias: string): boolean {
  const index = text.indexOf(alias);
  if (index < 0) {
    return false;
  }

  const before = text.slice(Math.max(0, index - 12), index);
  const after = text.slice(index + alias.length, index + alias.length + 12);

  return /(来源|转载自|转自|据|来自|原文|摘自|综合)\s*[:：]?\s*$/.test(before) ||
    /^\s*(报道|消息|发布|援引|称|显示)/.test(after);
}

function hasNewswireCueNearAlias(text: string, alias: string): boolean {
  const index = text.indexOf(alias);
  if (index < 0) {
    return false;
  }

  const after = text.slice(index + alias.length, index + alias.length + 24);
  return /^\s*(?:[，,、]?\s*)?(?:\d{1,2}月\d{1,2}日)?\s*(?:电|讯|记者|报道|消息)/.test(after);
}

function hasTitleSourceMarker(text: string, alias: string): boolean {
  return text.includes(`_${alias}`) ||
    text.includes(`-${alias}`) ||
    text.includes(`｜${alias}`) ||
    text.includes(`|${alias}`) ||
    text.includes(`（${alias}`) ||
    text.includes(`(${alias}`);
}

function classifySourceType(domain: string, title: string): string {
  if (
    domain.includes("sse.com") ||
    domain.includes("szse.cn") ||
    domain.includes("cninfo.com.cn") ||
    domain.includes("hkex.com") ||
    domain.includes("hkexnews.hk") ||
    domain.includes("sec.gov") ||
    domain.includes("nasdaq.com") ||
    domain.includes("nyse.com")
  ) {
    return "exchange_filing";
  }
  if (
    domain.includes("gov.cn") ||
    domain.includes("bis.doc.gov") ||
    domain.includes("commerce.gov") ||
    domain.includes("whitehouse.gov") ||
    domain.includes("federalregister.gov") ||
    domain.includes("europa.eu")
  ) {
    return "government_or_regulator";
  }
  if (domain.includes("iso.org") || domain.includes("ieee.org")) {
    return "standard_body";
  }
  if (
    title.includes("公告") ||
    title.includes("Announcement") ||
    title.includes("Press Release")
  ) {
    return "company_announcement";
  }
  if (title.includes("财报") || title.includes("Annual Report")) {
    return "financial_report";
  }
  if (title.includes("研究") || title.includes("Report")) {
    return "industry_institution";
  }
  return "mainstream_media";
}

function classifyByContent(
  domain: string,
  title: string,
  content: string
): SourceClassification | null {
  const lowerTitle = title.toLowerCase();
  const lowerContent = content.toLowerCase();

  // 检查是否为官方公告
  if (
    lowerTitle.includes("official") ||
    lowerTitle.includes("官网") ||
    lowerContent.includes("根据公司公告")
  ) {
    return {
      sourceType: "company_announcement",
      reliabilityTier: "A_primary_official",
      reliabilityReason: "内容表明为官方公告"
    };
  }

  // 检查是否为权威媒体报道
  if (
    lowerContent.includes("本报记者") ||
    lowerContent.includes("记者调查") ||
    lowerContent.includes("独家报道")
  ) {
    return {
      sourceType: "mainstream_media",
      reliabilityTier: "B_authoritative_secondary",
      reliabilityReason: "内容表明为媒体原创报道"
    };
  }

  // 检查是否为转载
  if (
    lowerContent.includes("来源：") ||
    lowerContent.includes("转自") ||
    (lowerContent.includes("据") && lowerContent.includes("报道"))
  ) {
    return {
      sourceType: "aggregator",
      reliabilityTier: "C_lead_only",
      reliabilityReason: "内容表明为转载文章"
    };
  }

  return null;
}

export function canBeUsedAsCoreEvidence(tier: SourceReliabilityTier): boolean {
  return tier === "A_primary_official" || tier === "B_authoritative_secondary";
}

export function canBeAdopted(tier: SourceReliabilityTier): boolean {
  return tier !== "D_rejected";
}

export function getTierLabel(tier: SourceReliabilityTier): string {
  const labels: Record<SourceReliabilityTier, string> = {
    A_primary_official: "官方 / 一手来源",
    B_authoritative_secondary: "权威二手来源",
    C_lead_only: "线索来源",
    D_rejected: "不建议使用"
  };
  return labels[tier] ?? tier;
}

export function getTierColor(tier: SourceReliabilityTier): string {
  const colors: Record<SourceReliabilityTier, string> = {
    A_primary_official: "border-green-300 bg-green-50",
    B_authoritative_secondary: "border-blue-300 bg-blue-50",
    C_lead_only: "border-gray-300 bg-gray-50",
    D_rejected: "border-red-300 bg-red-50"
  };
  return colors[tier] ?? "border-gray-300 bg-gray-50";
}
