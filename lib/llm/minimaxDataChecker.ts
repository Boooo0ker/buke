import { z } from "zod";
import { createMiniMaxJsonCompletion } from "@/lib/llm/minimaxClient";
import {
  buildXinshiyeDataCheckerUserPrompt,
  xinshiyeDataCheckerSystemPrompt
} from "@/lib/prompts/xinshiyeDataCheckerPrompt";
import type {
  ClaimVerification,
  DataCheckReport,
  FreshnessCheckConfig,
  FreshnessCheckResult,
  SourceDocument
} from "@/lib/types/article";
import { hasFutureExplicitDateSignal } from "@/lib/utils/dateParsing";
import {
  calculateSourceAgeHours,
  isWithinCoreDataWindow
} from "@/lib/utils/sourceFreshness";

const claimSchema = z.object({
  id: z.string().catch("claim-unknown"),
  claim: z.string().catch(""),
  category: z.enum([
    "event",
    "company",
    "product",
    "technology",
    "performance_data",
    "time",
    "commercialization",
    "customer",
    "finance",
    "market",
    "industry_analysis",
    "other"
  ]).catch("other"),
  importance: z.enum(["core", "supporting", "analysis"]).catch("supporting"),
  sourceDocumentId: z.string().optional(),
  evidenceQuote: z.string().optional(),
  verificationStatus: z.enum([
    "supported_by_source_text",
    "supported_but_requires_external_verification",
    "unsupported_by_source_text",
    "not_a_factual_claim",
    "blocked_as_overstated",
    "blocked_by_48h_rule"
  ]).catch("unsupported_by_source_text"),
  sourceOrigin: z.enum([
    "official_source",
    "user_source_document",
    "user_raw_material",
    "web_source",
    "model_generated",
    "unknown"
  ]).optional(),
  sourceMatched: z.boolean().optional(),
  matchedEvidence: z.string().optional(),
  userVerified: z.boolean().optional(),
  materialTrustLevel: z.enum([
    "reference_only",
    "raw_lead",
    "user_verified",
    "primary_excerpt"
  ]).optional(),
  sourceGrade: z.enum(["A", "B", "C", "D", "unknown"]).optional(),
  attributionType: z.enum([
    "official_policy",
    "company_disclosure",
    "exchange_filing",
    "industry_statistics",
    "media_report",
    "institution_estimate",
    "public_information",
    "current_available_information",
    "unattributable"
  ]).optional(),
  publicAttribution: z.string().optional(),
  decision: z.enum([
    "keep_exact",
    "keep_with_public_attribution",
    "downgrade_to_qualitative",
    "move_to_info_boundary",
    "delete"
  ]).optional(),
  safeWording: z.string().optional(),
  reason: z.string().optional(),
  canRemainInDraft: z.boolean().catch(false),
  riskLevel: z.enum(["low", "medium", "high"]).catch("medium"),
  issue: z.string().catch(""),
  revisionSuggestion: z.string().catch("")
});

const dataCheckerSchema = z.object({
  claims: z.array(claimSchema).catch([]),
  overallRiskLevel: z.enum(["low", "medium", "high"]).catch("medium"),
  sourceTextCheckPassed: z.boolean().catch(false),
  requiresManualVerification: z.boolean().catch(true),
  publicationRecommendation: z.enum([
    "continue_editorial_review",
    "revise_before_review",
    "blocked_until_sources_added"
  ]).catch("revise_before_review"),
  summary: z.string().catch(""),
  mandatoryRevisions: z.array(z.string()).catch([]),
  manualVerificationChecklist: z.array(z.string()).catch([])
});

const verificationScope =
  "仅对照用户提供的来源文本检查文章陈述是否有材料支撑；未自动访问外部链接，未完成外部事实核验。";

const publicAttributionMap = {
  official_policy: ["公开政策显示", "根据地方主管部门公开信息"],
  company_disclosure: ["据企业公开信息", "公司公开资料显示"],
  exchange_filing: ["据公告披露", "上市公司公告显示"],
  industry_statistics: ["据行业统计", "行业资料显示"],
  media_report: ["据公开报道", "据媒体报道"],
  institution_estimate: ["据机构测算", "据研报口径"],
  public_information: ["公开资料显示", "公开资料中"],
  current_available_information: ["从现有资料看", "相关资料提及"],
  unattributable: ["不得进入正文，只能进入信息边界"]
} as const;

export async function checkDraftWithMiniMax(input: {
  rawMaterial: string;
  sourceDocuments: SourceDocument[];
  materialAssessment?: DataCheckPromptContext["materialAssessment"];
  editorialBrief?: DataCheckPromptContext["editorialBrief"];
  draftTitle: string;
  draftContent: string;
  taskCreatedAt: string;
  freshnessCheckConfig: FreshnessCheckConfig;
}) {
  const checkedAt = new Date().toISOString();
  const completion = await createMiniMaxJsonCompletion({
    agentKind: "dataChecker",
    systemPrompt: xinshiyeDataCheckerSystemPrompt,
    userPrompt: buildXinshiyeDataCheckerUserPrompt({
      ...input,
      checkedAt
    }),
    temperature: 0.2
  });

  try {
    const parsed = dataCheckerSchema.parse(parseJsonWithLightRepair(completion.jsonText));
    const sanitizedParsed = sanitizeModelDateHorizonFindings(parsed, checkedAt);
    const extractedClaims = applyFreshnessRules({
      claims: sanitizedParsed.claims,
      sourceDocuments: input.sourceDocuments,
      checkedAt,
      freshnessCheckConfig: input.freshnessCheckConfig
    });
    const blockedClaimsCount = extractedClaims.filter((claim) =>
      ["unsupported_by_source_text", "blocked_as_overstated", "blocked_by_48h_rule"].includes(
        claim.verificationStatus
      )
    ).length;
    const riskyClaimsCount = extractedClaims.filter(
      (claim) => claim.riskLevel !== "low"
    ).length;
    const staleCoreDataCount = extractedClaims.filter(
      (claim) => claim.verificationStatus === "blocked_by_48h_rule"
    ).length;
    const supportedClaimsCount = extractedClaims.filter((claim) =>
      ["supported_by_source_text", "supported_but_requires_external_verification"].includes(
        claim.verificationStatus
      )
    ).length;
    const freshnessCheckResult = getFreshnessResult({
      claims: extractedClaims,
      sourceDocuments: input.sourceDocuments,
      freshnessCheckConfig: input.freshnessCheckConfig
    });
    const hasEmptySources = input.sourceDocuments.every(
      (source) => !source.content.trim()
    );
    const report: DataCheckReport = {
      checkedAt,
      checkerType: "minimax_source_text_check",
      verificationScope,
      externalVerificationPerformed: false,
      freshnessCheckEnabled: input.freshnessCheckConfig.enabled,
      freshnessWindowHours: input.freshnessCheckConfig.enabled
        ? input.freshnessCheckConfig.windowHours
        : undefined,
      freshnessCheckResult,
      extractedClaims,
      supportedClaimsCount,
      riskyClaimsCount,
      blockedClaimsCount,
      staleCoreDataCount,
      overallRiskLevel:
        blockedClaimsCount > 0 || hasEmptySources
          ? "high"
          : sanitizedParsed.overallRiskLevel,
      sourceTextCheckPassed:
        !hasEmptySources &&
        blockedClaimsCount === 0 &&
        sanitizedParsed.sourceTextCheckPassed,
      requiresManualVerification: true,
      publicationRecommendation:
        hasEmptySources || blockedClaimsCount > 0
          ? "blocked_until_sources_added"
          : sanitizedParsed.publicationRecommendation,
      summary: hasEmptySources
        ? "缺少可供核验的来源原文，请粘贴公告、报道、采访或报告正文后重新执行。"
        : sanitizedParsed.summary,
      mandatoryRevisions: hasEmptySources
        ? [
            "缺少可供核验的来源原文，请粘贴公告、报道、采访或报告正文后重新执行。"
          ]
        : withDateQualityRevisions(
            sanitizedParsed.mandatoryRevisions,
            input.sourceDocuments,
            checkedAt
          ),
      manualVerificationChecklist: withDateQualityChecklist(
        sanitizedParsed.manualVerificationChecklist,
        input.sourceDocuments,
        checkedAt
      )
    };

    return { report, model: completion.model };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "未知解析错误";
    throw new Error(`数据官返回内容无法解析: ${errorMessage}。请重新执行核验。`);
  }
}

function parseJsonWithLightRepair(jsonText: string) {
  try {
    return JSON.parse(jsonText);
  } catch {
    const repaired = jsonText
      .replace(/,\s*([}\]])/g, "$1")
      .replace(/[“”]/g, "\"")
      .replace(/[‘’]/g, "'");
    return JSON.parse(repaired);
  }
}

type DataCheckPromptContext = Parameters<
  typeof buildXinshiyeDataCheckerUserPrompt
>[0];

function applyFreshnessRules({
  claims,
  sourceDocuments,
  checkedAt,
  freshnessCheckConfig
}: {
  claims: z.infer<typeof claimSchema>[];
  sourceDocuments: SourceDocument[];
  checkedAt: string;
  freshnessCheckConfig: FreshnessCheckConfig;
}): ClaimVerification[] {
  return claims.map((claim) => {
    const matchedFallback = findSourceEvidenceForClaim(claim, sourceDocuments);
    const source = sourceDocuments.find(
      (item) => item.id === claim.sourceDocumentId
    ) ?? matchedFallback?.source;
    const evidenceQuote =
      claim.evidenceQuote ?? claim.matchedEvidence ?? matchedFallback?.evidence;
    const sourceMatched = Boolean(evidenceQuote);
    const verificationStatus =
      sourceMatched && claim.verificationStatus === "unsupported_by_source_text"
        ? "supported_but_requires_external_verification"
        : claim.verificationStatus;
    const materialTrustLevel =
      claim.materialTrustLevel ?? source?.materialTrustLevel ?? "raw_lead";
    const attributionType =
      claim.attributionType ?? inferAttributionType(source, materialTrustLevel);
    const sourceOrigin =
      claim.sourceOrigin ??
      inferSourceOrigin({ claim, source, sourceMatched });
    const sourceGrade =
      claim.sourceGrade ??
      inferSourceGrade({
        sourceOrigin,
        source,
        materialTrustLevel,
        sourceMatched
      });
    const decision =
      claim.decision ??
      inferClaimDecision({
        verificationStatus,
        sourceOrigin,
        sourceGrade,
        materialTrustLevel,
        sourceMatched,
        importance: claim.importance
      });
    const publicAttribution =
      claim.publicAttribution ?? publicAttributionMap[attributionType][0];
    const base: ClaimVerification = {
      ...claim,
      verificationStatus,
      sourceDocumentId: claim.sourceDocumentId ?? source?.id,
      evidenceQuote,
      sourceOrigin,
      sourceMatched,
      matchedEvidence: claim.matchedEvidence ?? evidenceQuote,
      userVerified:
        claim.userVerified ??
        (materialTrustLevel === "user_verified" ||
          materialTrustLevel === "primary_excerpt"),
      materialTrustLevel,
      sourceGrade,
      attributionType,
      publicAttribution,
      decision,
      safeWording:
        sanitizeInternalAttribution(
          claim.safeWording ||
            buildSafeWording({
              claim: claim.claim,
              decision,
              publicAttribution
            })
        ),
      reason:
        claim.reason ||
        buildDecisionReason({
          sourceOrigin,
          sourceGrade,
          materialTrustLevel,
          sourceMatched
        }),
      revisionSuggestion: sanitizeInternalAttribution(claim.revisionSuggestion),
      canRemainInDraft:
        claim.canRemainInDraft ||
        decision === "keep_exact" ||
        decision === "keep_with_public_attribution" ||
        decision === "downgrade_to_qualitative",
      canBeUsedAsCoreData:
        (verificationStatus === "supported_by_source_text" ||
          verificationStatus === "supported_but_requires_external_verification") &&
        decision !== "move_to_info_boundary" &&
        decision !== "delete" &&
        sourceGrade !== "unknown" &&
        sourceOrigin !== "model_generated"
    };

    if (
      source?.publishedAt &&
      calculateSourceAgeHours(source.publishedAt, checkedAt) ===
        Number.POSITIVE_INFINITY
    ) {
      return {
        ...base,
        verificationStatus: "blocked_by_48h_rule",
        isWithin48Hours: false,
        canRemainInDraft: false,
        canBeUsedAsCoreData: false,
        decision: "move_to_info_boundary",
        safeWording: "移入“信息边界与待核验项”，待修正来源发布时间后再判断是否可进入正文。",
        riskLevel: "high",
        issue:
          "来源发布时间晚于本次核验时间，不能作为当前事实依据。请确认来源日期是否填写错误。",
      revisionSuggestion:
          "修正来源发布时间，或补充已真实发布且时间可核验的公开来源后重新核验。"
      };
    }

    if (!freshnessCheckConfig.enabled || claim.importance !== "core") {
      return base;
    }

    if (!source?.publishedAt) {
      return {
        ...base,
        isWithin48Hours: false,
        canBeUsedAsCoreData: false,
        decision:
          base.decision === "keep_exact"
            ? "keep_with_public_attribution"
            : base.decision,
        riskLevel: base.riskLevel === "low" ? "medium" : base.riskLevel,
        issue: `${base.issue} 已启用时效核验，但来源缺少发布时间，请补充来源时间。`.trim()
      };
    }

    const fresh = isWithinCoreDataWindow(
      source.publishedAt,
      checkedAt,
      freshnessCheckConfig.windowHours
    );

    if (fresh) {
      return { ...base, isWithin48Hours: true };
    }

    return {
      ...base,
      verificationStatus: "blocked_by_48h_rule",
      isWithin48Hours: false,
      canBeUsedAsCoreData: false,
      decision: "move_to_info_boundary",
      safeWording: "作为历史披露或待核验项处理，不作为最新核心数据直接发布。",
      riskLevel: "high",
      issue:
        "该来源超过 48 小时时效窗口，不得作为最新核心数据直接发布。",
      revisionSuggestion:
        base.revisionSuggestion ||
        "改写为历史披露或补充 48 小时内的新来源后再作为最新核心依据。"
    };
  });
}

function sanitizeInternalAttribution(content: string) {
  return content
    .replace(/据材料口径/g, "从现有资料看")
    .replace(/据材料/g, "从现有资料看")
    .replace(/据来源文本/g, "公开资料显示")
    .replace(/据用户提供资料/g, "公开资料显示")
    .replace(/根据上传文件/g, "从现有资料看")
    .replace(/素材显示/g, "相关资料提及")
    .replace(/来源文本显示/g, "公开资料显示")
    .replace(/用户素材显示/g, "相关资料提及")
    .replace(/C\s*级信源/g, "相关资料")
    .replace(/C\s*级线索/g, "相关资料")
    .replace(/文章工坊判断/g, "从现有信息看");
}

function getFreshnessResult({
  claims,
  sourceDocuments,
  freshnessCheckConfig
}: {
  claims: ClaimVerification[];
  sourceDocuments: SourceDocument[];
  freshnessCheckConfig: FreshnessCheckConfig;
}): FreshnessCheckResult {
  if (!freshnessCheckConfig.enabled) {
    return "not_enabled";
  }

  const coreClaims = claims.filter((claim) => claim.importance === "core");

  if (!coreClaims.length) {
    return "not_applicable";
  }

  if (
    coreClaims.some((claim) => {
      const source = sourceDocuments.find(
        (item) => item.id === claim.sourceDocumentId
      );
      return !source?.publishedAt;
    })
  ) {
    return "missing_published_at";
  }

  return coreClaims.some(
    (claim) => claim.verificationStatus === "blocked_by_48h_rule"
  )
    ? "failed"
    : "passed";
}

function inferSourceOrigin({
  claim,
  source,
  sourceMatched
}: {
  claim: z.infer<typeof claimSchema>;
  source?: SourceDocument;
  sourceMatched: boolean;
}): ClaimVerification["sourceOrigin"] {
  if (!sourceMatched) {
    return claim.verificationStatus === "unsupported_by_source_text"
      ? "model_generated"
      : "unknown";
  }

  if (!source) {
    return "user_raw_material";
  }

  if (source.origin === "web_research_adopted" || source.externallyFetched) {
    return "web_source";
  }

  if (
    source.sourceType === "company_announcement" ||
    source.sourceType === "financial_report"
  ) {
    return "official_source";
  }

  if (source.id === "source-material" || source.sourceType === "user_material") {
    return "user_raw_material";
  }

  return "user_source_document";
}

function findSourceEvidenceForClaim(
  claim: z.infer<typeof claimSchema>,
  sourceDocuments: SourceDocument[]
) {
  const numericTokens =
    claim.claim.match(
      /\d+(?:\.\d+)?\s*(?:%|亿元|万亿元|亿美元|亿|万|nm|纳米|TOPS|GB\/s|W|kW|MW|GW|年|月|日)?/gi
    ) ?? [];
  const uniqueTokens = Array.from(
    new Set(numericTokens.map((token) => token.trim()))
  ).filter((token) => token.length >= 2);

  if (!uniqueTokens.length) {
    return undefined;
  }

  for (const source of sourceDocuments) {
    const content = source.content || "";
    const token = uniqueTokens.find((item) => content.includes(item));
    if (!token) {
      continue;
    }
    const index = content.indexOf(token);
    const start = Math.max(0, index - 40);
    const end = Math.min(content.length, index + token.length + 60);
    return {
      source,
      evidence: content.slice(start, end).trim()
    };
  }

  return undefined;
}

function inferSourceGrade({
  sourceOrigin,
  source,
  materialTrustLevel,
  sourceMatched
}: {
  sourceOrigin: ClaimVerification["sourceOrigin"];
  source?: SourceDocument;
  materialTrustLevel: NonNullable<ClaimVerification["materialTrustLevel"]>;
  sourceMatched: boolean;
}): ClaimVerification["sourceGrade"] {
  if (!sourceMatched) {
    return sourceOrigin === "model_generated" ? "D" : "unknown";
  }
  if (materialTrustLevel === "primary_excerpt") {
    return "A";
  }
  if (materialTrustLevel === "user_verified") {
    return "B";
  }
  if (materialTrustLevel === "reference_only") {
    return "C";
  }
  if (sourceOrigin === "official_source") {
    return "A";
  }
  if (sourceOrigin === "web_source") {
    return source?.reliabilityTier?.startsWith("A_") ? "A" : "B";
  }
  if (sourceOrigin === "user_source_document") {
    return "B";
  }
  if (sourceOrigin === "user_raw_material") {
    return "C";
  }
  return "unknown";
}

function inferAttributionType(
  source: SourceDocument | undefined,
  materialTrustLevel: NonNullable<ClaimVerification["materialTrustLevel"]>
): ClaimVerification["attributionType"] {
  if (materialTrustLevel === "reference_only") {
    return "unattributable";
  }
  if (!source) {
    return "current_available_information";
  }
  if (source.sourceType === "company_announcement") {
    return "company_disclosure";
  }
  if (source.sourceType === "financial_report") {
    return "exchange_filing";
  }
  if (source.sourceType === "media_report") {
    return "media_report";
  }
  if (source.sourceType === "interview_transcript") {
    return "public_information";
  }
  return source.sourceType === "user_material"
    ? "current_available_information"
    : "public_information";
}

function inferClaimDecision({
  verificationStatus,
  sourceOrigin,
  sourceGrade,
  materialTrustLevel,
  sourceMatched,
  importance
}: {
  verificationStatus: ClaimVerification["verificationStatus"];
  sourceOrigin: ClaimVerification["sourceOrigin"];
  sourceGrade: ClaimVerification["sourceGrade"];
  materialTrustLevel: NonNullable<ClaimVerification["materialTrustLevel"]>;
  sourceMatched: boolean;
  importance: ClaimVerification["importance"];
}): ClaimVerification["decision"] {
  if (materialTrustLevel === "reference_only") {
    return "move_to_info_boundary";
  }
  if (verificationStatus === "blocked_as_overstated") {
    return "downgrade_to_qualitative";
  }
  if (!sourceMatched || sourceOrigin === "model_generated") {
    return importance === "core" ? "delete" : "move_to_info_boundary";
  }
  if (sourceGrade === "A") {
    return "keep_exact";
  }
  if (sourceGrade === "B") {
    return "keep_with_public_attribution";
  }
  if (sourceGrade === "C") {
    return "downgrade_to_qualitative";
  }
  return importance === "core" ? "move_to_info_boundary" : "delete";
}

function buildSafeWording({
  claim,
  decision,
  publicAttribution
}: {
  claim: string;
  decision: ClaimVerification["decision"];
  publicAttribution: string;
}) {
  if (decision === "keep_exact") {
    return `${publicAttribution}，${claim}`;
  }
  if (decision === "keep_with_public_attribution") {
    return `${publicAttribution}，${claim}；具体统计口径仍需以权威披露为准。`;
  }
  if (decision === "downgrade_to_qualitative") {
    return "从现有资料看，相关指标已形成一定规模，但不宜在正文主叙事中写死具体数字。";
  }
  if (decision === "move_to_info_boundary") {
    return "移入“信息边界与待核验项”，等待权威来源补强。";
  }
  return "删除该数据，不进入发布稿正文。";
}

function buildDecisionReason({
  sourceOrigin,
  sourceGrade,
  materialTrustLevel,
  sourceMatched
}: {
  sourceOrigin: ClaimVerification["sourceOrigin"];
  sourceGrade: ClaimVerification["sourceGrade"];
  materialTrustLevel: NonNullable<ClaimVerification["materialTrustLevel"]>;
  sourceMatched: boolean;
}) {
  if (!sourceMatched) {
    return "该数据未在用户素材、来源文本或外部来源中匹配，不能作为正文核心事实。";
  }
  if (materialTrustLevel === "reference_only") {
    return "该来源被标记为仅供参考，不得进入正文事实。";
  }
  return `该数据来源识别为 ${sourceOrigin}，可信度等级 ${sourceGrade}，可按对应公开化口径处理。`;
}

type ParsedDataCheckerReport = z.infer<typeof dataCheckerSchema>;

function sanitizeModelDateHorizonFindings(
  report: ParsedDataCheckerReport,
  checkedAt: string
): ParsedDataCheckerReport {
  const checkedDate = new Date(checkedAt);
  const claims = report.claims.map((claim) => {
    const dateText = [
      claim.claim,
      claim.evidenceQuote ?? "",
      claim.issue,
      claim.revisionSuggestion
    ].join("\n");

    if (!isDateHorizonHallucination(dateText, checkedDate)) {
      return claim;
    }

    return {
      ...claim,
      verificationStatus: claim.evidenceQuote
        ? ("supported_but_requires_external_verification" as const)
        : claim.verificationStatus,
      canRemainInDraft: claim.evidenceQuote ? true : claim.canRemainInDraft,
      riskLevel: claim.evidenceQuote ? ("medium" as const) : claim.riskLevel,
      issue: claim.evidenceQuote
        ? "日期表述已在来源文本中出现；是否属于最新事实由系统时效规则和人工核验确认。"
        : claim.issue,
      revisionSuggestion: claim.evidenceQuote
        ? "保留来源限定语，发布前核对原始链接和发布时间。"
        : claim.revisionSuggestion
    };
  });

  return {
    ...report,
    claims,
    mandatoryRevisions: filterDateHorizonHallucinations(
      report.mandatoryRevisions,
      checkedDate
    ),
    manualVerificationChecklist: filterDateHorizonHallucinations(
      report.manualVerificationChecklist,
      checkedDate
    )
  };
}

function filterDateHorizonHallucinations(items: string[], checkedAt: Date) {
  return items.filter((item) => !isDateHorizonHallucination(item, checkedAt));
}

function isDateHorizonHallucination(text: string, checkedAt: Date) {
  return (
    /(尚未到来|未来日期|日期.*未来|发布时间.*未来|截至\s*\d{4}年?\d{0,2}月?)/.test(
      text
    ) && !hasFutureExplicitDateSignal(text, checkedAt)
  );
}

function withDateQualityRevisions(
  revisions: string[],
  sourceDocuments: SourceDocument[],
  checkedAt: string
) {
  const invalidSources = getFutureDatedSources(sourceDocuments, checkedAt);
  if (!invalidSources.length) {
    return revisions;
  }

  return [
    ...revisions,
    `以下来源发布时间晚于本次核验时间，需先修正或替换：${invalidSources.join("、")}`
  ];
}

function withDateQualityChecklist(
  checklist: string[],
  sourceDocuments: SourceDocument[],
  checkedAt: string
) {
  const invalidSources = getFutureDatedSources(sourceDocuments, checkedAt);
  if (!invalidSources.length) {
    return checklist;
  }

  return [
    ...checklist,
    "核对来源发布日期、页面发布时间与系统核验时间是否一致，避免把未发布或误填年份的材料当作最新依据。"
  ];
}

function getFutureDatedSources(
  sourceDocuments: SourceDocument[],
  checkedAt: string
) {
  return sourceDocuments
    .filter(
      (source) =>
        source.publishedAt &&
        calculateSourceAgeHours(source.publishedAt, checkedAt) ===
          Number.POSITIVE_INFINITY
    )
    .map((source) => source.title || source.id);
}
