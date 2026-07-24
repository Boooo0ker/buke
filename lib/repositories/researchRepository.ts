import { prisma } from "@/lib/db/prisma";
import type {
  ExternalSourceCandidate,
  ResearchGap,
  ResearchSessionSummary,
  SourceDocument
} from "@/lib/types/article";

export async function createResearchSession(
  taskId: string,
  triggeredBy: string,
  gaps: ResearchGap[]
): Promise<string> {
  const id = `research-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  await prisma.researchSession.create({
    data: {
      id,
      taskId,
      triggeredBy,
      status: "searching",
      provider: "tavily",
      queryPlanJson: JSON.stringify({ gaps }),
      gapsJson: JSON.stringify(gaps)
    }
  });

  return id;
}

export async function updateResearchSession(
  sessionId: string,
  status: string,
  resultSummary?: string,
  errorMessage?: string
): Promise<void> {
  await prisma.researchSession.update({
    where: { id: sessionId },
    data: {
      status,
      resultSummary: resultSummary ?? null,
      errorMessage: errorMessage ?? null,
      updatedAt: new Date()
    }
  });
}

export async function saveExternalSourceCandidates(
  candidates: ExternalSourceCandidate[]
): Promise<void> {
  await prisma.savedExternalSourceCandidate.createMany({
    data: candidates.map((candidate) => ({
      id: candidate.id,
      sessionId: candidate.researchSessionId,
      taskId: candidate.taskId,
      gapId: candidate.gapId ?? null,
      title: candidate.title,
      publisher: candidate.publisher,
      url: candidate.url,
      domain: candidate.domain,
      publishedAt: candidate.publishedAt ? new Date(candidate.publishedAt) : null,
      retrievedAt: new Date(candidate.retrievedAt),
      sourceType: candidate.sourceType,
      reliabilityTier: candidate.reliabilityTier,
      reliabilityReason: candidate.reliabilityReason,
      rawContent: candidate.rawContent,
      evidenceSnippetsJson: JSON.stringify(candidate.evidenceSnippets),
      supportedGapIdsJson: JSON.stringify(candidate.supportedGapIds),
      recommendedForAdoption: candidate.recommendedForAdoption,
      adopted: candidate.adopted,
      adoptionReason: candidate.adoptionReason ?? null,
      externalRetrievalStatus: candidate.externalRetrievalStatus
    }))
  });
}

export async function getResearchSession(
  sessionId: string
): Promise<ResearchSessionSummary | null> {
  const session = await prisma.researchSession.findUnique({
    where: { id: sessionId },
    include: {
      candidates: true
    }
  });

  if (!session) {
    return null;
  }

  return {
    id: session.id,
    taskId: session.taskId,
    triggeredBy: session.triggeredBy,
    status: session.status as ResearchSessionSummary["status"],
    provider: session.provider,
    resultSummary: session.resultSummary ?? undefined,
    errorMessage: session.errorMessage ?? undefined,
    createdAt: session.createdAt.toISOString(),
    updatedAt: session.updatedAt.toISOString(),
    candidateCount: session.candidates.length,
    adoptedCount: session.candidates.filter((c) => c.adopted).length
  };
}

export async function getResearchSessionsForTask(
  taskId: string
): Promise<ResearchSessionSummary[]> {
  const sessions = await prisma.researchSession.findMany({
    where: { taskId },
    include: {
      candidates: true
    },
    orderBy: { createdAt: "desc" }
  });

  return sessions.map((session) => ({
    id: session.id,
    taskId: session.taskId,
    triggeredBy: session.triggeredBy,
    status: session.status as ResearchSessionSummary["status"],
    provider: session.provider,
    resultSummary: session.resultSummary ?? undefined,
    errorMessage: session.errorMessage ?? undefined,
    createdAt: session.createdAt.toISOString(),
    updatedAt: session.updatedAt.toISOString(),
    candidateCount: session.candidates.length,
    adoptedCount: session.candidates.filter((c) => c.adopted).length
  }));
}

export async function getCandidatesForSession(
  sessionId: string
): Promise<ExternalSourceCandidate[]> {
  const candidates = await prisma.savedExternalSourceCandidate.findMany({
    where: { sessionId },
    orderBy: { reliabilityTier: "asc" }
  });

  return candidates.map((candidate) => ({
    id: candidate.id,
    researchSessionId: candidate.sessionId,
    taskId: candidate.taskId,
    gapId: candidate.gapId ?? undefined,
    title: candidate.title,
    publisher: candidate.publisher,
    url: candidate.url,
    publishedAt: candidate.publishedAt?.toISOString(),
    retrievedAt: candidate.retrievedAt.toISOString(),
    domain: candidate.domain,
    sourceType: candidate.sourceType as ExternalSourceCandidate["sourceType"],
    reliabilityTier: candidate.reliabilityTier as ExternalSourceCandidate["reliabilityTier"],
    reliabilityReason: candidate.reliabilityReason,
    rawContent: candidate.rawContent,
    evidenceSnippets: parseStringArray(candidate.evidenceSnippetsJson),
    supportedGapIds: parseStringArray(candidate.supportedGapIdsJson),
    recommendedForAdoption: candidate.recommendedForAdoption,
    adopted: candidate.adopted,
    adoptionReason: candidate.adoptionReason ?? undefined,
    externalRetrievalStatus: candidate.externalRetrievalStatus as ExternalSourceCandidate["externalRetrievalStatus"]
  }));
}

export async function adoptCandidates(
  sessionId: string,
  taskId: string,
  candidateIds: string[],
  adoptionNote?: string
): Promise<SourceDocument[]> {
  // 验证候选来源属于当前任务和会话
  const candidates = await prisma.savedExternalSourceCandidate.findMany({
    where: {
      id: { in: candidateIds },
      sessionId,
      taskId
    }
  });

  if (candidates.length !== candidateIds.length) {
    throw new Error("部分候选来源不存在或不属于当前文章。");
  }

  // 验证来源等级
  const rejectedCandidates = candidates.filter(
    (c) => c.reliabilityTier === "C_lead_only" || c.reliabilityTier === "D_rejected"
  );
  if (rejectedCandidates.length > 0) {
    throw new Error("C 级或 D 级来源不能被采纳为核心来源。");
  }

  const now = new Date();
  const sourceDocuments: SourceDocument[] = [];

  await prisma.$transaction(async (tx) => {
    // 更新候选来源状态
    await tx.savedExternalSourceCandidate.updateMany({
      where: { id: { in: candidateIds } },
      data: {
        adopted: true,
        adoptionReason: adoptionNote ?? null
      }
    });

    // 创建 SourceDocument
    for (const candidate of candidates) {
      const sourceId = `source-research-${candidate.id}`;
      await tx.savedSourceDocument.create({
        data: {
          id: `${taskId}-${sourceId}`,
          taskId,
          title: candidate.title,
          sourceType: mapSourceType(candidate.sourceType),
          publisher: candidate.publisher,
          publishedAt: candidate.publishedAt,
          url: candidate.url,
          content: candidate.rawContent,
          externallyFetched: true,
          externalVerificationStatus: "externally_retrieved_pending_review",
          note: `联网检索来源，${candidate.reliabilityReason}`
        }
      });

      sourceDocuments.push({
        id: sourceId,
        title: candidate.title,
        sourceType: mapSourceType(candidate.sourceType) as SourceDocument["sourceType"],
        publisher: candidate.publisher,
        publishedAt: candidate.publishedAt?.toISOString(),
        url: candidate.url,
        content: candidate.rawContent,
        externallyFetched: true,
        externalVerificationStatus: "externally_retrieved_pending_review",
        note: `联网检索来源，${candidate.reliabilityReason}`,
        origin: "web_research_adopted",
        researchSessionId: sessionId,
        externalSourceCandidateId: candidate.id,
        reliabilityTier: candidate.reliabilityTier as SourceDocument["reliabilityTier"],
        retrievedAt: candidate.retrievedAt.toISOString(),
        adoptedByUser: true,
        adoptionNote: adoptionNote
      });
    }

    // 更新会话状态
    await tx.researchSession.update({
      where: { id: sessionId },
      data: {
        status: "sources_adopted",
        updatedAt: now
      }
    });
  });

  return sourceDocuments;
}

function mapSourceType(sourceType: string): string {
  const mapping: Record<string, string> = {
    company_announcement: "company_announcement",
    exchange_filing: "company_announcement",
    government_or_regulator: "other",
    standard_body: "other",
    financial_report: "financial_report",
    industry_institution: "other",
    mainstream_media: "media_report",
    professional_media: "media_report",
    aggregator: "other",
    unknown: "other"
  };
  return mapping[sourceType] ?? "other";
}

function parseStringArray(value: string): string[] {
  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}
