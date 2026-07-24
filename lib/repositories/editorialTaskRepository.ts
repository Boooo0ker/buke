import { prisma } from "@/lib/db/prisma";
import type {
  AgentRunRecord,
  ArticleTask,
  SourceDocument
} from "@/lib/types/article";

export type TaskListItem = {
  id: string;
  currentTitle: string | null;
  workflowMode: string;
  status: string;
  publicationReadiness: string;
  currentVersion: number;
  revisionCount: number;
  createdAt: string;
  updatedAt: string;
  isArchived: boolean;
};

export type SavedArticleVersionItem = {
  id: string;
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
  workflowRunId: string | null;
};

export type SavedWorkflowRunItem = {
  id: string;
  workflowMode: string;
  passMode: string;
  generationMode: string;
  status: string;
  startedAt: string;
  finishedAt: string | null;
  errorMessage: string | null;
  blockedReason: string | null;
};

export type SavedDataCheckReportItem = {
  id: string;
  workflowRunId: string | null;
  articleVersionId: string | null;
  checkedAt: string;
  overallRiskLevel: string;
  publicationRecommendation: string;
  publicationReadiness: string;
  freshnessCheckEnabled: boolean;
  freshnessCheckResult: string;
  report: unknown;
};

export type SavedTaskDetail = {
  task: ArticleTask;
  sourceDocuments: SourceDocument[];
  workflowRuns: SavedWorkflowRunItem[];
  articleVersions: SavedArticleVersionItem[];
  dataCheckReports: SavedDataCheckReportItem[];
};

type ListTaskOptions = {
  limit?: number;
  status?: string;
  workflowMode?: string;
  includeArchived?: boolean;
};

export async function createTask(
  task: ArticleTask,
  sourceDocuments: SourceDocument[]
): Promise<void> {
  const snapshotJson = serialize(task);

  await prisma.$transaction(async (tx) => {
    await tx.editorialTask.upsert({
      where: { id: task.id },
      create: {
        id: task.id,
        createdAt: new Date(task.createdAt),
        updatedAt: new Date(task.updatedAt),
        status: task.status,
        workflowMode: task.workflowMode,
        generationMode: task.generationMode,
        rawMaterial: task.rawMaterial,
        currentTitle: task.draftTitle || null,
        currentVersion: task.currentVersion,
        revisionCount: task.revisionCount,
        publicationReadiness: task.publicationReadiness,
        requiresManualVerification: task.requiresManualVerification,
        blockedReason: task.blockedReason ?? null,
        freshnessCheckEnabled: task.freshnessCheckConfig.enabled,
        freshnessWindowHours: task.freshnessCheckConfig.windowHours,
        hermesStyleEnabled: task.hermesStyleEnabled,
        hermesLastContextJson: task.hermesStyleContext
          ? serialize(task.hermesStyleContext)
          : null,
        hermesLastRetrievedAt: task.hermesLastRetrievedAt
          ? new Date(task.hermesLastRetrievedAt)
          : null,
        feedbackStatus: task.feedbackStatus,
        knowledgeBaseStatus: task.knowledgeBaseStatus,
        editorFeedbackJson: serialize(task.editorFeedback),
        styleTagsJson: serialize(task.styleTags),
        knowledgeTagsJson: serialize(task.knowledgeTags),
        performanceMetricsJson: serialize(task.performanceMetrics),
        snapshotJson
      },
      update: {
        updatedAt: new Date(task.updatedAt),
        status: task.status,
        workflowMode: task.workflowMode,
        generationMode: task.generationMode,
        rawMaterial: task.rawMaterial,
        currentTitle: task.draftTitle || null,
        currentVersion: task.currentVersion,
        revisionCount: task.revisionCount,
        publicationReadiness: task.publicationReadiness,
        requiresManualVerification: task.requiresManualVerification,
        blockedReason: task.blockedReason ?? null,
        freshnessCheckEnabled: task.freshnessCheckConfig.enabled,
        freshnessWindowHours: task.freshnessCheckConfig.windowHours,
        hermesStyleEnabled: task.hermesStyleEnabled,
        hermesLastContextJson: task.hermesStyleContext
          ? serialize(task.hermesStyleContext)
          : null,
        hermesLastRetrievedAt: task.hermesLastRetrievedAt
          ? new Date(task.hermesLastRetrievedAt)
          : null,
        feedbackStatus: task.feedbackStatus,
        knowledgeBaseStatus: task.knowledgeBaseStatus,
        editorFeedbackJson: serialize(task.editorFeedback),
        styleTagsJson: serialize(task.styleTags),
        knowledgeTagsJson: serialize(task.knowledgeTags),
        performanceMetricsJson: serialize(task.performanceMetrics),
        snapshotJson
      }
    });

    await tx.savedSourceDocument.deleteMany({ where: { taskId: task.id } });
    await tx.savedSourceDocument.createMany({
      data: sourceDocuments.map((source, index) => ({
        id: `${task.id}-${source.id || `source-${index + 1}`}`,
        taskId: task.id,
        title: source.title,
        sourceType: source.sourceType,
        publisher: source.publisher,
        publishedAt: source.publishedAt ? new Date(source.publishedAt) : null,
        url: source.url || null,
        content: source.content,
        externallyFetched: false,
        externalVerificationStatus: "not_performed",
        note: source.note
      }))
    });
  });
}

export async function updateTaskSnapshot(task: ArticleTask): Promise<void> {
  await prisma.editorialTask.update({
    where: { id: task.id },
    data: taskUpdateData(task)
  });
}

export async function createWorkflowRun(
  taskId: string,
  task: ArticleTask,
  passMode = "success"
): Promise<string> {
  const id = `run-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  await prisma.$transaction([
    prisma.workflowRun.create({
      data: {
        id,
        taskId,
        workflowMode: task.workflowMode,
        passMode,
        generationMode: task.generationMode,
        status: "running",
        startedAt: new Date(),
        runSnapshotJson: serialize(task)
      }
    }),
    prisma.editorialTask.update({
      where: { id: taskId },
      data: { workflowRunCount: { increment: 1 } }
    })
  ]);

  return id;
}

export async function updateWorkflowRun(
  runId: string,
  task: ArticleTask
): Promise<void> {
  const failedRun = task.agentRuns.find((run) => run.status === "failed");

  await prisma.workflowRun.update({
    where: { id: runId },
    data: {
      status: task.status,
      finishedAt:
        task.status === "running" || task.agentRuns.some((run) => run.status === "running")
          ? null
          : new Date(task.updatedAt),
      errorMessage: failedRun?.errorMessage ?? null,
      blockedReason: task.blockedReason ?? null,
      runSnapshotJson: serialize(task)
    }
  });
}

export async function saveAgentRun(
  runId: string,
  agentRun: AgentRunRecord,
  executionType: "mock" | "minimax"
): Promise<void> {
  await prisma.savedAgentRun.upsert({
    where: {
      workflowRunId_agentId: {
        workflowRunId: runId,
        agentId: agentRun.agentId
      }
    },
    create: {
      id: `${runId}-${agentRun.agentId}`,
      workflowRunId: runId,
      agentId: agentRun.agentId,
      status: agentRun.status,
      executionType,
      startedAt: agentRun.startedAt ? new Date(agentRun.startedAt) : null,
      finishedAt: agentRun.finishedAt ? new Date(agentRun.finishedAt) : null,
      durationMs: agentRun.durationMs,
      summary: agentRun.summary,
      outputJson: serialize({ output: agentRun.output }),
      errorMessage: agentRun.errorMessage
    },
    update: {
      status: agentRun.status,
      executionType,
      startedAt: agentRun.startedAt ? new Date(agentRun.startedAt) : null,
      finishedAt: agentRun.finishedAt ? new Date(agentRun.finishedAt) : null,
      durationMs: agentRun.durationMs,
      summary: agentRun.summary,
      outputJson: serialize({ output: agentRun.output }),
      errorMessage: agentRun.errorMessage
    }
  });
}

export async function getNextVersionNumber(taskId: string): Promise<number> {
  const latest = await prisma.articleVersion.findFirst({
    where: { taskId },
    orderBy: { versionNumber: "desc" },
    select: { versionNumber: true }
  });
  return (latest?.versionNumber ?? 0) + 1;
}

export async function saveArticleVersion(
  taskId: string,
  runId: string | null,
  task: ArticleTask
): Promise<string | null> {
  if (!task.draftContent) {
    return null;
  }

  const versionNumber = await getNextVersionNumber(taskId);
  const versionId = `version-${taskId}-${versionNumber}`;
  const contentParts = splitDraft(task.draftContent);

  await prisma.$transaction(async (tx) => {
    await tx.articleVersion.updateMany({
      where: { taskId },
      data: { isCurrent: false }
    });
    await tx.articleVersion.upsert({
      where: {
        taskId_versionNumber: {
          taskId,
          versionNumber
        }
      },
      create: {
        id: versionId,
        taskId,
        workflowRunId: runId ?? null,
        versionNumber,
        title: task.draftTitle || contentParts.title || "未命名正文",
        lead: contentParts.lead,
        outlineJson: serialize(outlineToArray(task.outline)),
        body: task.draftContent,
        conclusion: contentParts.conclusion,
        writingNotesJson: "[]",
        factualWarningsJson: serialize(task.factualWarnings),
        generatedBy: task.generationProvider,
        generationModel: task.generationModel ?? null,
        createdFrom: versionNumber === 1 ? "initial_workflow" : "full_rerun",
        verificationStatus: "not_checked",
        riskLevel: "unknown",
        hermesContextUsed: Boolean(task.hermesStyleContext),
        hermesStyleContextJson: task.hermesStyleContext
          ? serialize(task.hermesStyleContext)
          : null,
        hermesContextRetrievedAt: task.hermesLastRetrievedAt
          ? new Date(task.hermesLastRetrievedAt)
          : null,
        isCurrent: true
      },
      update: {
        workflowRunId: runId,
        title: task.draftTitle || contentParts.title || "未命名正文",
        lead: contentParts.lead,
        outlineJson: serialize(outlineToArray(task.outline)),
        body: task.draftContent,
        conclusion: contentParts.conclusion,
        writingNotesJson: "[]",
        factualWarningsJson: serialize(task.factualWarnings),
        generatedBy: task.generationProvider,
        generationModel: task.generationModel ?? null,
        createdFrom: versionNumber === 1 ? "initial_workflow" : "full_rerun",
        hermesContextUsed: Boolean(task.hermesStyleContext),
        hermesStyleContextJson: task.hermesStyleContext
          ? serialize(task.hermesStyleContext)
          : null,
        hermesContextRetrievedAt: task.hermesLastRetrievedAt
          ? new Date(task.hermesLastRetrievedAt)
          : null,
        isCurrent: true
      }
    });
  });

  return versionId;
}

export async function saveDataCheckReport(
  taskId: string,
  runId: string | null,
  task: ArticleTask
): Promise<void> {
  if (!task.dataCheckReport || !task.isRealDataChecker) {
    return;
  }

  const currentVersion = await prisma.articleVersion.findFirst({
    where: { taskId, isCurrent: true },
    select: { id: true }
  });

  await prisma.savedDataCheckReport.create({
    data: {
      id: `data-check-${runId ?? "retry"}-${Date.now()}`,
      taskId,
      workflowRunId: runId ?? null,
      articleVersionId: currentVersion?.id ?? null,
      checkedAt: new Date(task.dataCheckReport.checkedAt),
      checkerType: task.dataCheckReport.checkerType,
      overallRiskLevel: task.dataCheckReport.overallRiskLevel,
      publicationRecommendation: task.dataCheckReport.publicationRecommendation,
      publicationReadiness: task.publicationReadiness,
      sourceTextCheckPassed: task.dataCheckReport.sourceTextCheckPassed,
      requiresManualVerification: task.dataCheckReport.requiresManualVerification,
      externalVerificationPerformed: false,
      freshnessCheckEnabled: task.dataCheckReport.freshnessCheckEnabled,
      freshnessCheckResult: task.dataCheckReport.freshnessCheckResult,
      supportedClaimsCount: task.dataCheckReport.supportedClaimsCount,
      riskyClaimsCount: task.dataCheckReport.riskyClaimsCount,
      blockedClaimsCount: task.dataCheckReport.blockedClaimsCount,
      staleCoreDataCount: task.dataCheckReport.staleCoreDataCount,
      reportJson: serialize(task.dataCheckReport)
    }
  });
}

export async function listTasks(
  options: ListTaskOptions = {}
): Promise<TaskListItem[]> {
  const tasks = await prisma.editorialTask.findMany({
    where: {
      ...(options.status ? { status: options.status } : {}),
      ...(options.workflowMode ? { workflowMode: options.workflowMode } : {}),
      ...(options.includeArchived ? {} : { isArchived: false })
    },
    orderBy: { updatedAt: "desc" },
    take: options.limit ?? 20
  });

  return tasks.map((task) => ({
    id: task.id,
    currentTitle: task.currentTitle,
    workflowMode: task.workflowMode,
    status: task.status,
    publicationReadiness: task.publicationReadiness,
    currentVersion: task.currentVersion,
    revisionCount: task.revisionCount,
    createdAt: task.createdAt.toISOString(),
    updatedAt: task.updatedAt.toISOString(),
    isArchived: task.isArchived
  }));
}

export async function getTaskDetail(
  taskId: string
): Promise<SavedTaskDetail | null> {
  const record = await prisma.editorialTask.findUnique({
    where: { id: taskId },
    include: {
      sourceDocuments: { orderBy: { createdAt: "asc" } },
      workflowRuns: { orderBy: { startedAt: "desc" } },
      articleVersions: { orderBy: { versionNumber: "desc" } },
      dataCheckReports: { orderBy: { createdAt: "desc" } }
    }
  });

  if (!record) {
    return null;
  }

  const task = parseArticleTask(record.snapshotJson);
  if (!task) {
    return null;
  }
  const snapshotSourcesById = new Map(
    task.sourceDocuments.map((source) => [source.id, source])
  );

  return {
    task,
    sourceDocuments: record.sourceDocuments.map((source) => {
      const id = source.id.replace(`${taskId}-`, "");
      const snapshotSource = snapshotSourcesById.get(id);
      return {
        id,
        title: source.title,
        sourceType: source.sourceType as SourceDocument["sourceType"],
        publisher: source.publisher,
        publishedAt: source.publishedAt?.toISOString(),
        url: source.url ?? undefined,
        content: source.content,
        externallyFetched: false,
        externalVerificationStatus: "not_performed",
        note: source.note,
        materialTrustLevel: snapshotSource?.materialTrustLevel ?? "raw_lead",
        origin: snapshotSource?.origin,
        reliabilityTier: snapshotSource?.reliabilityTier,
        adoptedByUser: snapshotSource?.adoptedByUser
      };
    }),
    workflowRuns: record.workflowRuns.map((run) => ({
      id: run.id,
      workflowMode: run.workflowMode,
      passMode: run.passMode,
      generationMode: run.generationMode,
      status: run.status,
      startedAt: run.startedAt.toISOString(),
      finishedAt: run.finishedAt?.toISOString() ?? null,
      errorMessage: run.errorMessage,
      blockedReason: run.blockedReason
    })),
    articleVersions: record.articleVersions.map((version) => ({
      id: version.id,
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
      createdAt: version.createdAt.toISOString(),
      workflowRunId: version.workflowRunId
    })),
    dataCheckReports: record.dataCheckReports.map((report) => ({
      id: report.id,
      workflowRunId: report.workflowRunId,
      articleVersionId: report.articleVersionId,
      checkedAt: report.checkedAt.toISOString(),
      overallRiskLevel: report.overallRiskLevel,
      publicationRecommendation: report.publicationRecommendation,
      publicationReadiness: report.publicationReadiness,
      freshnessCheckEnabled: report.freshnessCheckEnabled,
      freshnessCheckResult: report.freshnessCheckResult,
      report: parseJson(report.reportJson)
    }))
  };
}

export async function archiveTask(taskId: string): Promise<void> {
  await prisma.editorialTask.update({
    where: { id: taskId },
    data: {
      isArchived: true,
      archivedAt: new Date()
    }
  });
}

export async function validateVersionBelongsToTask(
  taskId: string,
  versionId: string
): Promise<boolean> {
  const version = await prisma.articleVersion.findFirst({
    where: {
      id: versionId,
      taskId
    },
    select: { id: true }
  });
  return version !== null;
}

function taskUpdateData(task: ArticleTask) {
  return {
    updatedAt: new Date(task.updatedAt),
    status: task.status,
    workflowMode: task.workflowMode,
    generationMode: task.generationMode,
    rawMaterial: task.rawMaterial,
    currentTitle: task.draftTitle || null,
    currentVersion: task.currentVersion,
    revisionCount: task.revisionCount,
    publicationReadiness: task.publicationReadiness,
    requiresManualVerification: task.requiresManualVerification,
    blockedReason: task.blockedReason ?? null,
    freshnessCheckEnabled: task.freshnessCheckConfig.enabled,
    freshnessWindowHours: task.freshnessCheckConfig.windowHours,
    hermesStyleEnabled: task.hermesStyleEnabled,
    hermesLastContextJson: task.hermesStyleContext
      ? serialize(task.hermesStyleContext)
      : null,
    hermesLastRetrievedAt: task.hermesLastRetrievedAt
      ? new Date(task.hermesLastRetrievedAt)
      : null,
    feedbackStatus: task.feedbackStatus,
    knowledgeBaseStatus: task.knowledgeBaseStatus,
    editorFeedbackJson: serialize(task.editorFeedback),
    styleTagsJson: serialize(task.styleTags),
    knowledgeTagsJson: serialize(task.knowledgeTags),
    performanceMetricsJson: serialize(task.performanceMetrics),
    snapshotJson: serialize(task)
  };
}

function splitDraft(content: string) {
  const paragraphs = content
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);

  return {
    title: paragraphs[0]?.replace(/^#\s*/, "") ?? "",
    lead: paragraphs[1] ?? "",
    conclusion: paragraphs.at(-1) ?? ""
  };
}

function outlineToArray(outline: string) {
  return outline
    .split("\n")
    .map((line) => line.replace(/^[-\d.、\s]+/, "").trim())
    .filter(Boolean);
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

function parseArticleTask(value: string): ArticleTask | null {
  const parsed = parseJson(value);
  if (!isArticleTaskLike(parsed)) {
    return null;
  }
  return parsed;
}

function isArticleTaskLike(value: unknown): value is ArticleTask {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    "rawMaterial" in value &&
    "agentRuns" in value
  );
}
