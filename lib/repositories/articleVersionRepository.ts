import { prisma } from "@/lib/db/prisma";
import { getNextVersionNumber } from "@/lib/repositories/editorialTaskRepository";
import type {
  ArticleTask,
  DataCheckReport,
  PublicationReadiness
} from "@/lib/types/article";

export type ArticleVersionDetail = {
  id: string;
  taskId: string;
  workflowRunId: string | null;
  versionNumber: number;
  title: string;
  lead: string;
  outline: string[];
  body: string;
  conclusion: string;
  writingNotes: string[];
  factualWarnings: string[];
  generatedBy: string;
  generationModel: string | null;
  isCurrent: boolean;
  hermesContextUsed: boolean;
  hermesSyncStatus: string;
  isFinalApprovedVersion: boolean;
  adoptionReason: string | null;
  parentVersionId: string | null;
  createdFrom: string;
  revisionThreadId: string | null;
  revisionInstruction: string | null;
  changeSummary: string[];
  modifiedSections: string[];
  verificationStatus: string;
  riskLevel: string;
  createdAt: string;
};

export async function listVersionsForTask(
  taskId: string
): Promise<ArticleVersionDetail[]> {
  const versions = await prisma.articleVersion.findMany({
    where: { taskId },
    orderBy: { versionNumber: "desc" }
  });

  return versions.map(toVersionDetail);
}

export async function getArticleVersion(
  versionId: string
): Promise<ArticleVersionDetail | null> {
  const version = await prisma.articleVersion.findUnique({
    where: { id: versionId }
  });

  return version ? toVersionDetail(version) : null;
}

export async function createChatRevisionVersion(params: {
  task: ArticleTask;
  baseVersionId: string;
  revisionThreadId?: string | null;
  revisionInstruction: string;
  createdFrom?: string;
  title: string;
  lead: string;
  outline: string[];
  body: string;
  conclusion: string;
  writingNotes: string[];
  factualWarnings: string[];
  generatedBy: "minimax";
  generationModel: string;
  changeSummary: string[];
  modifiedSections: string[];
}): Promise<ArticleVersionDetail> {
  const versionNumber = await getNextVersionNumber(params.task.id);
  const versionId = `version-${params.task.id}-${versionNumber}`;
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    await tx.articleVersion.updateMany({
      where: { taskId: params.task.id },
      data: { isCurrent: false }
    });

    await tx.articleVersion.create({
      data: {
        id: versionId,
        taskId: params.task.id,
        workflowRunId: null,
        versionNumber,
        title: params.title,
        lead: params.lead,
        outlineJson: serialize(params.outline),
        body: params.body,
        conclusion: params.conclusion,
        writingNotesJson: serialize(params.writingNotes),
        factualWarningsJson: serialize(params.factualWarnings),
        generatedBy: params.generatedBy,
        generationModel: params.generationModel,
        isCurrent: true,
        parentVersionId: params.baseVersionId,
        createdFrom: params.createdFrom ?? "chat_revision",
        revisionThreadId: params.revisionThreadId ?? null,
        revisionInstruction: params.revisionInstruction,
        changeSummaryJson: serialize(params.changeSummary),
        modifiedSectionsJson: serialize(params.modifiedSections),
        verificationStatus: "not_checked",
        riskLevel: "unknown",
        hermesContextUsed: Boolean(params.task.hermesStyleContext),
        hermesStyleContextJson: params.task.hermesStyleContext
          ? serialize(params.task.hermesStyleContext)
          : null,
        hermesContextRetrievedAt: params.task.hermesLastRetrievedAt
          ? new Date(params.task.hermesLastRetrievedAt)
          : null,
        createdAt: now
      }
    });

    await tx.editorialTask.update({
      where: { id: params.task.id },
      data: {
        updatedAt: now,
        currentTitle: params.title,
        currentVersion: versionNumber,
        snapshotJson: serialize({
          ...params.task,
          updatedAt: now.toISOString(),
          draftTitle: params.title,
          outline: params.outline.join("\n"),
          draftContent: params.body,
          factualWarnings: params.factualWarnings,
          generationProvider: "minimax",
          generationModel: params.generationModel,
          isRealDraft: true,
          currentVersion: versionNumber
        } satisfies ArticleTask)
      }
    });
  });

  const version = await getArticleVersion(versionId);
  if (!version) {
    throw new Error("新版本保存失败。");
  }

  return version;
}

export async function saveVersionDataCheckReport(params: {
  task: ArticleTask;
  versionId: string;
  report: DataCheckReport;
  publicationReadiness: PublicationReadiness;
}): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.savedDataCheckReport.create({
      data: {
        id: `data-check-${params.versionId}-${Date.now()}`,
        taskId: params.task.id,
        workflowRunId: null,
        articleVersionId: params.versionId,
        checkedAt: new Date(params.report.checkedAt),
        checkerType: params.report.checkerType,
        overallRiskLevel: params.report.overallRiskLevel,
        publicationRecommendation: params.report.publicationRecommendation,
        publicationReadiness: params.publicationReadiness,
        sourceTextCheckPassed: params.report.sourceTextCheckPassed,
        requiresManualVerification: params.report.requiresManualVerification,
        externalVerificationPerformed: false,
        freshnessCheckEnabled: params.report.freshnessCheckEnabled,
        freshnessCheckResult: params.report.freshnessCheckResult,
        supportedClaimsCount: params.report.supportedClaimsCount,
        riskyClaimsCount: params.report.riskyClaimsCount,
        blockedClaimsCount: params.report.blockedClaimsCount,
        staleCoreDataCount: params.report.staleCoreDataCount,
        reportJson: serialize(params.report)
      }
    });

    await tx.articleVersion.update({
      where: { id: params.versionId },
      data: {
        verificationStatus: params.report.sourceTextCheckPassed
          ? "source_text_checked"
          : "requires_revision",
        riskLevel: params.report.overallRiskLevel
      }
    });

    await tx.editorialTask.update({
      where: { id: params.task.id },
      data: {
        updatedAt: new Date(),
        publicationReadiness: params.publicationReadiness,
        requiresManualVerification: true,
        snapshotJson: serialize({
          ...params.task,
          updatedAt: new Date().toISOString(),
          publicationReadiness: params.publicationReadiness,
          requiresManualVerification: true,
          dataCheckReport: params.report,
          isRealDataChecker: true
        } satisfies ArticleTask)
      }
    });
  });
}

export async function updateVersionVerificationResult(
  versionId: string,
  report: DataCheckReport
): Promise<void> {
  await prisma.articleVersion.update({
    where: { id: versionId },
    data: {
      verificationStatus: report.sourceTextCheckPassed
        ? "source_text_checked"
        : "requires_revision",
      riskLevel: report.overallRiskLevel
    }
  });
}

type ArticleVersionRecord = Awaited<
  ReturnType<typeof prisma.articleVersion.findFirst>
>;

function toVersionDetail(
  version: NonNullable<ArticleVersionRecord>
): ArticleVersionDetail {
  return {
    id: version.id,
    taskId: version.taskId,
    workflowRunId: version.workflowRunId,
    versionNumber: version.versionNumber,
    title: version.title,
    lead: version.lead,
    outline: parseStringArray(version.outlineJson),
    body: version.body,
    conclusion: version.conclusion,
    writingNotes: parseStringArray(version.writingNotesJson),
    factualWarnings: parseStringArray(version.factualWarningsJson),
    generatedBy: version.generatedBy,
    generationModel: version.generationModel,
    isCurrent: version.isCurrent,
    hermesContextUsed: version.hermesContextUsed,
    hermesSyncStatus: version.hermesSyncStatus,
    isFinalApprovedVersion: version.isFinalApprovedVersion,
    adoptionReason: version.adoptionReason,
    parentVersionId: version.parentVersionId,
    createdFrom: version.createdFrom,
    revisionThreadId: version.revisionThreadId,
    revisionInstruction: version.revisionInstruction,
    changeSummary: parseStringArray(version.changeSummaryJson),
    modifiedSections: parseStringArray(version.modifiedSectionsJson),
    verificationStatus: version.verificationStatus,
    riskLevel: version.riskLevel,
    createdAt: version.createdAt.toISOString()
  };
}

function serialize(value: unknown) {
  return JSON.stringify(value);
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
