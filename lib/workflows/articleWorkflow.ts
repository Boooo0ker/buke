import { agentOrder } from "@/lib/agents/agentMeta";
import { runDataChecker } from "@/lib/agents/dataChecker";
import { runDraftInspector } from "@/lib/agents/draftInspector";
import { runEditor } from "@/lib/agents/editor";
import { runFactLedger } from "@/lib/agents/factLedger";
import { runJudge } from "@/lib/agents/judge";
import { runRiskRewriter } from "@/lib/agents/riskRewriter";
import { runRuleGuard } from "@/lib/agents/ruleGuard";
import { runScout } from "@/lib/agents/scout";
import { runTraffic } from "@/lib/agents/traffic";
import { runWriter } from "@/lib/agents/writer";
import { retrieveStyleContext } from "@/lib/hermes/hermesClient";
import { retrieveKnowledgeVaultContext } from "@/lib/knowledge/knowledgeVault";
import {
  createTask,
  createWorkflowRun,
  saveAgentRun,
  saveArticleVersion,
  saveDataCheckReport,
  updateTaskSnapshot,
  updateWorkflowRun
} from "@/lib/repositories/editorialTaskRepository";
import type {
  AgentId,
  AgentRunRecord,
  ArticleTask,
  GenerationMode,
  GenerationProvider,
  PassMode,
  SourceDocument,
  FreshnessCheckConfig,
  WorkflowMode,
  WorkflowStreamEvent,
  WriterMode
} from "@/lib/types/article";

export type RunArticleWorkflowOptions = {
  taskId?: string;
  rawMaterial: string;
  passMode: PassMode;
  workflowMode?: WorkflowMode;
  generationMode?: GenerationMode;
  articleLengthLimit?: number;
  sourceDocuments?: SourceDocument[];
  freshnessCheckConfig?: FreshnessCheckConfig;
  hermesStyleEnabled?: boolean;
  revisionCount?: number;
  currentVersion?: number;
  createdAt?: string;
  delayMs?: number;
};

export type AgentExecutionResult = {
  taskPatch: Partial<ArticleTask>;
  summary: string;
  output: string;
  status?: AgentRunRecord["status"];
};

const DEFAULT_DELAY_MS = 550;

export function createArticleTask({
  taskId,
  rawMaterial,
  revisionCount = 0,
  currentVersion = 0,
  createdAt,
  workflowMode = "minimax_verified_draft",
  generationMode = "formal",
  articleLengthLimit,
  sourceDocuments,
  freshnessCheckConfig,
  hermesStyleEnabled = false
}: {
  taskId?: string;
  rawMaterial: string;
  revisionCount?: number;
  currentVersion?: number;
  createdAt?: string;
  workflowMode?: WorkflowMode;
  generationMode?: GenerationMode;
  articleLengthLimit?: number;
  sourceDocuments?: SourceDocument[];
  freshnessCheckConfig?: FreshnessCheckConfig;
  hermesStyleEnabled?: boolean;
}): ArticleTask {
  const now = new Date().toISOString();
  const writerMode = getWriterMode();

  return {
    id: taskId ?? `task-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: createdAt ?? now,
    updatedAt: now,
    status: "draft",
    contentType: "deep_article",
    rawMaterial,
    workflowMode,
    writerMode,
    generationMode,
    generationProvider: "minimax",
    articleLengthLimit,
    draftTitle: "",
    isRealScout: false,
    isRealEditor: false,
    selectedAngle: "",
    articleMode: "signal_observation",
    confidenceLevel: "medium",
    publishLabel: "产业观察",
    targetAudience: "",
    contentPositioning: "",
    proposedTitles: [],
    outline: "",
    draftContent: "",
    factualWarnings: [],
    isRealDraft: false,
    sourceDocuments: normalizeSourceDocuments(rawMaterial, sourceDocuments),
    dataCheckReport: undefined,
    isRealDataChecker: false,
    publicationReadiness: "not_checked",
    freshnessCheckConfig:
      freshnessCheckConfig ?? {
        enabled: false,
        windowHours: 48,
        enabledByUser: false
      },
    blockedReason: undefined,
    requiresManualVerification: false,
    sources: [],
    qualityScore: null,
    revisionCount,
    currentVersion,
    feedbackStatus: "none",
    editorFeedback: [],
    finalApprovedContent: undefined,
    styleTags: [],
    knowledgeTags: [],
    performanceMetrics: {},
    knowledgeBaseStatus: "not_saved",
    hermesStyleEnabled,
    hermesStyleContext: undefined,
    hermesLastRetrievedAt: undefined,
    knowledgeVaultContext: undefined,
    agentRuns: agentOrder.map((agentId) =>
      createIdleRun(agentId, getAgentProvider())
    ),
    researchConfig: {
      enabled: false,
      triggerMode: "manual_only",
      provider: "tavily",
      maxResults: 8,
      allowPrimarySources: true,
      allowAuthoritativeSecondarySources: true,
      requireUserApprovalBeforeUse: true
    },
    researchStatus: "not_requested",
    adoptedExternalSourceCount: 0
  };
}

export async function* runArticleWorkflow({
  taskId,
  rawMaterial,
  passMode,
  workflowMode = "minimax_verified_draft",
  generationMode = "formal",
  articleLengthLimit,
  sourceDocuments,
  freshnessCheckConfig,
  hermesStyleEnabled = false,
  revisionCount = 0,
  currentVersion = 0,
  createdAt,
  delayMs = DEFAULT_DELAY_MS
}: RunArticleWorkflowOptions): AsyncGenerator<WorkflowStreamEvent> {
  let task: ArticleTask = {
    ...createArticleTask({
      taskId,
      rawMaterial,
      revisionCount,
      currentVersion,
      createdAt,
      workflowMode,
      generationMode,
      articleLengthLimit,
      sourceDocuments,
      freshnessCheckConfig,
      hermesStyleEnabled
    }),
    status: "running"
  };
  const normalizedSources = task.sourceDocuments;

  await createTask(task, normalizedSources);
  const workflowRunId = await createWorkflowRun(task.id, task, passMode);

  // 固定顺序推进 Agent，真实模式失败或素材阻断时立即停止后续步骤。
  for (const agentId of agentOrder) {
    const startedAt = new Date().toISOString();
    task = updateAgentRun(task, agentId, {
      status: "running",
      startedAt,
      finishedAt: null,
      durationMs: null,
      errorMessage: null
    });

    await updateTaskSnapshot(task);
    await updateWorkflowRun(workflowRunId, task);
    yield { event: "agent_started", agentId, task };
    await wait(delayMs);

    try {
      if (agentId === "editor" || agentId === "writer") {
        task = await loadKnowledgeVaultContextIfNeeded(task);
        task = await loadHermesContextIfNeeded(task);
      }
      const result = await executeAgent(agentId, task, passMode, workflowMode);
      const finishedAt = new Date().toISOString();
      const durationMs = Math.max(
        1,
        new Date(finishedAt).getTime() - new Date(startedAt).getTime()
      );

      task = {
        ...task,
        ...result.taskPatch,
        updatedAt: finishedAt
      };
      task = updateAgentRun(task, agentId, {
        status: result.status ?? "completed",
        finishedAt,
        durationMs,
        summary: result.summary,
        output: result.output,
        errorMessage: null
      });

      yield { event: "agent_completed", agentId, task };
      await persistAgentCompletion(workflowRunId, agentId, task);

      if (task.status === "blocked") {
        await updateTaskSnapshot(task);
        await updateWorkflowRun(workflowRunId, task);
        yield {
          event: "workflow_blocked",
          agentId,
          task,
          message: task.blockedReason
        };
        return;
      }
    } catch (error) {
      const finishedAt = new Date().toISOString();
      const message =
        error instanceof Error ? error.message : "未知工作流错误";

      task = {
        ...task,
        status: "failed",
        updatedAt: finishedAt
      };
      task = updateAgentRun(task, agentId, {
        status: "failed",
        finishedAt,
        durationMs: new Date(finishedAt).getTime() - new Date(startedAt).getTime(),
        summary: "执行失败，后续 Agent 已停止。",
        output: "",
        errorMessage: message
      });

      await persistAgentCompletion(workflowRunId, agentId, task);
      await updateTaskSnapshot(task);
      await updateWorkflowRun(workflowRunId, task);
      yield { event: "workflow_failed", agentId, task, message };
      return;
    }
  }

  await updateTaskSnapshot(task);
  await updateWorkflowRun(workflowRunId, task);
  yield { event: "workflow_completed", task };
}

export async function persistAgentCompletion(
  workflowRunId: string,
  agentId: AgentId,
  task: ArticleTask
) {
  const agentRun = task.agentRuns.find((run) => run.agentId === agentId);
  if (!agentRun) {
    return;
  }

  await saveAgentRun(workflowRunId, agentRun, agentRun.executionProvider);
  if (agentId === "writer" && agentRun.status === "completed") {
    const firstDraftVersionId = await saveArticleVersion(task.id, workflowRunId, task);
    if (firstDraftVersionId) {
      task.firstDraftVersionId = firstDraftVersionId;
    }
  }
  if (agentId === "riskRewriter" && agentRun.status === "completed") {
    if (task.riskRewriteReport?.changed === false && task.firstDraftVersionId) {
      task.qualityCheckedVersionId = task.firstDraftVersionId;
    } else {
      const qualityCheckedVersionId = await saveArticleVersion(task.id, workflowRunId, task);
      if (qualityCheckedVersionId) {
        task.qualityCheckedVersionId = qualityCheckedVersionId;
      }
    }
  }
  if (agentId === "dataChecker" && agentRun.status === "completed") {
    await saveDataCheckReport(task.id, workflowRunId, task);
  }
  await updateTaskSnapshot(task);
  await updateWorkflowRun(workflowRunId, task);
}

export async function loadHermesContextIfNeeded(task: ArticleTask): Promise<ArticleTask> {
  if (!task.hermesStyleEnabled || task.hermesStyleContext) {
    return task;
  }

  try {
    const context = await retrieveStyleContext({
      taskId: task.id,
      articleType: task.contentType,
      topic:
        task.materialAssessment?.keyEvent ||
        task.selectedAngle ||
        task.rawMaterial.slice(0, 80),
      selectedAngle: task.selectedAngle || undefined,
      styleTags: task.styleTags,
      purpose: "writer_generation"
    });

    return {
      ...task,
      hermesStyleContext: context,
      hermesLastRetrievedAt: context.retrievedAt
    };
  } catch {
    // Hermes 是非阻断调性记忆，失败时继续 MiniMax 主流程。
    return {
      ...task,
      hermesStyleContext: undefined,
      hermesLastRetrievedAt: undefined
    };
  }
}

export async function loadKnowledgeVaultContextIfNeeded(
  task: ArticleTask
): Promise<ArticleTask> {
  if (task.knowledgeVaultContext) {
    return task;
  }

  const context = await retrieveKnowledgeVaultContext(task);
  if (!context) {
    return task;
  }

  return {
    ...task,
    knowledgeVaultContext: context,
    knowledgeTags: Array.from(
      new Set([
        ...task.knowledgeTags,
        ...context.matchedPages.map((page) => page.title).slice(0, 6)
      ])
    )
  };
}

export async function executeAgent(
  agentId: AgentId,
  task: ArticleTask,
  passMode: PassMode,
  workflowMode: WorkflowMode
): Promise<AgentExecutionResult> {
  if (agentId === "scout") {
    const result = await runScout(task);
    const patch: Partial<ArticleTask> = {
      sources: result.sources,
      isRealScout: result.isRealScout
    };

    if (result.materialAssessment) {
      patch.materialAssessment = isTopicPoolClueTask(task)
        ? {
            ...result.materialAssessment,
            enoughForArticlePlanning: true,
            riskWarnings: Array.from(
              new Set([
                ...result.materialAssessment.riskWarnings,
                "该素材来自选题池内部观察素材；正文不要暴露信源等级或后台判断，使用读者可理解的公开化表达，发布前仍需补充原始来源或外部确认。"
              ])
            )
          }
        : result.materialAssessment;
      patch.requiresManualVerification = true;
    }

    if (
      result.materialAssessment &&
      !result.materialAssessment.enoughForArticlePlanning &&
      !isTopicPoolClueTask(task)
    ) {
      patch.status = "blocked";
      patch.blockedReason =
        "当前素材不足以形成可靠选题。请补充新闻全文、企业公告、发布时间、数据来源或产品信息后重新生成。";
      patch.factualWarnings = result.materialAssessment.riskWarnings;
    }

    return {
      taskPatch: patch,
      summary: result.summary,
      output: result.output
    };
  }

  if (agentId === "editor") {
    const result = await runEditor(task);
    const patch: Partial<ArticleTask> = {
      selectedAngle: result.selectedAngle,
      articleMode: result.editorialBrief?.articleMode,
      confidenceLevel: result.editorialBrief?.confidenceLevel,
      publishLabel: result.editorialBrief?.publishLabel,
      targetAudience: result.targetAudience,
      contentPositioning: result.contentPositioning,
      proposedTitles: result.proposedTitles,
      outline: result.outline,
      editorialBrief: result.editorialBrief,
      isRealEditor: result.isRealEditor
    };

    if (
      result.editorialBrief &&
      !result.editorialBrief.recommendedToWrite &&
      !isTopicPoolClueTask(task)
    ) {
      patch.status = "blocked";
      patch.blockedReason = result.editorialBrief.reason;
      patch.factualWarnings = result.editorialBrief.additionalResearchNeeded;
    }

    if (
      result.editorialBrief &&
      !result.editorialBrief.recommendedToWrite &&
      isTopicPoolClueTask(task)
    ) {
      patch.editorialBrief = {
        ...result.editorialBrief,
        recommendedToWrite: true,
        reason: [
          result.editorialBrief.reason,
          "该任务来自选题池内部观察素材，系统将改为产业观察稿；正文不暴露后台信源判断，也不写成官方确认。"
        ].filter(Boolean).join("；"),
        contentPositioning:
          result.editorialBrief.contentPositioning || "产业观察稿"
      };
      patch.contentPositioning =
        patch.editorialBrief.contentPositioning;
      patch.factualWarnings = result.editorialBrief.additionalResearchNeeded;
    }

    return {
      taskPatch: patch,
      summary: result.summary,
      output: result.output
    };
  }

  if (agentId === "writer") {
    const result = await runWriter(task, workflowMode);

    return {
      taskPatch: {
        draftTitle: result.draftTitle,
        outline: result.outline,
        draftContent: result.draftContent,
        factualWarnings: result.factualWarnings,
        currentVersion: result.currentVersion,
        generationProvider: result.generationProvider,
        generationModel: result.generationModel,
        isRealDraft: result.isRealDraft,
        requiresManualVerification: result.isRealDraft
      },
      summary: result.summary,
      output: result.output
    };
  }

  if (agentId === "draftInspector") {
    const result = await runDraftInspector(task, "first_draft");
    return {
      taskPatch: {
        draftInspectionReport: result.draftInspectionReport,
        generationModel: result.generationModel ?? task.generationModel,
        requiresManualVerification:
          task.requiresManualVerification ||
          result.draftInspectionReport.overallDecision !== "pass"
      },
      summary: result.summary,
      output: result.output
    };
  }

  if (agentId === "ruleGuard") {
    const result = runRuleGuard(task);
    return {
      taskPatch: {
        ruleGuardReport: result.ruleGuardReport,
        requiresManualVerification:
          task.requiresManualVerification ||
          result.ruleGuardReport.decision !== "pass"
      },
      status: result.ruleGuardReport.decision === "rejected"
        ? "rejected"
        : "completed",
      summary: result.summary,
      output: result.output
    };
  }

  if (agentId === "factLedger") {
    const result = await runFactLedger(task);
    return {
      taskPatch: {
        factLedger: result.factLedger,
        generationModel: result.generationModel ?? task.generationModel,
        requiresManualVerification: true
      },
      summary: result.summary,
      output: result.output
    };
  }

  if (agentId === "dataChecker") {
    const result = await runDataChecker(task);
    return {
      taskPatch: {
        sources: result.sources,
        dataCheckReport: result.dataCheckReport,
        isRealDataChecker: result.isRealDataChecker,
        publicationReadiness: result.publicationReadiness,
        generationModel: result.generationModel ?? task.generationModel
      },
      summary: result.summary,
      output: result.output
    };
  }

  if (agentId === "riskRewriter") {
    const result = await runRiskRewriter(task);
    return {
      taskPatch: {
        riskRewriteReport: result.riskRewriteReport,
        draftTitle: result.draftTitle,
        draftContent: result.draftContent,
        factualWarnings: result.factualWarnings,
        currentVersion: result.riskRewriteReport.changed
          ? task.currentVersion + 1
          : task.currentVersion,
        generationModel: result.generationModel ?? task.generationModel,
        requiresManualVerification: true
      },
      summary: result.summary,
      output: result.output
    };
  }

  if (agentId === "draftInspectorReview") {
    if (task.draftInspectionReport?.overallDecision === "pass") {
      return {
        taskPatch: {
          qualityCheckedVersionId:
            task.qualityCheckedVersionId ?? task.firstDraftVersionId
        },
        summary: "首次内部审稿已通过，无需复审。",
        output: "首次内部审稿结论为 pass，firstDraft 直接进入 DataChecker。"
      };
    }

    const result = await runDraftInspector(task, "revised_draft");
    const hasHighSeverityIssue = result.draftInspectionReport.issues.some(
      (issue) => issue.severity === "high"
    );

    return {
      taskPatch: {
        draftInspectionReport: result.draftInspectionReport,
        status: hasHighSeverityIssue ? "manual_review" : task.status,
        requiresManualVerification:
          task.requiresManualVerification ||
          result.draftInspectionReport.overallDecision !== "pass" ||
          hasHighSeverityIssue,
        generationModel: result.generationModel ?? task.generationModel
      },
      summary: hasHighSeverityIssue
        ? `${result.summary} 复审仍存在 high 问题，已标记人工复核。`
        : result.summary,
      output: result.output
    };
  }

  if (agentId === "traffic") {
    const result = runTraffic(task);
    return {
      taskPatch: { proposedTitles: result.proposedTitles },
      summary: result.summary,
      output: result.output
    };
  }

  const result = runJudge(task);
  const protectedReadiness = task.publicationReadiness;
  return {
    taskPatch: {
      qualityScore: result.qualityScore,
      status: result.status,
      revisionCount: result.revisionCount,
      publicationReadiness: protectedReadiness
    },
    status: result.status === "rejected" || result.status === "manual_review"
      ? "rejected"
      : "completed",
    summary: result.summary,
    output: result.output
  };
}

function createIdleRun(
  agentId: AgentId,
  executionProvider: GenerationProvider
): AgentRunRecord {
  return {
    agentId,
    status: "idle",
    executionProvider,
    startedAt: null,
    finishedAt: null,
    durationMs: null,
    summary: "",
    output: "",
    errorMessage: null
  };
}

function updateAgentRun(
  task: ArticleTask,
  agentId: AgentId,
  patch: Partial<AgentRunRecord>
): ArticleTask {
  return {
    ...task,
    updatedAt: new Date().toISOString(),
    agentRuns: task.agentRuns.map((run) =>
      run.agentId === agentId ? { ...run, ...patch } : run
    )
  };
}

function getWriterMode(): WriterMode {
  return "minimax";
}

function getAgentProvider(): GenerationProvider {
  return "minimax";
}

function normalizeSourceDocuments(
  rawMaterial: string,
  sourceDocuments?: SourceDocument[]
): SourceDocument[] {
  const sanitized = (sourceDocuments ?? []).slice(0, 8).map((source, index) => ({
    ...source,
    id: source.id || `source-${index + 1}`,
    externallyFetched: source.externallyFetched === true,
    externalVerificationStatus: source.externalVerificationStatus,
    materialTrustLevel: source.materialTrustLevel ?? "raw_lead"
  }));

  if (sanitized.length) {
    return sanitized;
  }

  return [
    {
      id: "source-default",
      title: "用户输入素材",
      sourceType: "user_material",
      publisher: "用户提供",
      content: rawMaterial,
      externallyFetched: false,
      externalVerificationStatus: "not_performed",
      materialTrustLevel: "raw_lead",
      note: "当前仅进行来源文本对照，不代表外部事实已核实"
    }
  ];
}

function isTopicPoolClueTask(task: ArticleTask) {
  return (
    task.rawMaterial.includes("选题标题：") ||
    task.rawMaterial.includes("来源材料：") ||
    task.rawMaterial.includes("信源等级：") ||
    task.rawMaterial.includes("线索待核验") ||
    task.sourceDocuments.some((source) =>
      source.title.includes("线索待核验") ||
      source.note.includes("C 级线索") ||
      source.content.includes("【风险提示】该来源被系统评为 C 级线索")
    )
  );
}

function wait(delayMs: number) {
  return new Promise((resolve) => {
    setTimeout(resolve, delayMs);
  });
}
