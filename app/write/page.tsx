"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { agentOrder } from "@/lib/agents/agentMeta";
import type {
  AgentRunRecord,
  ArticleTask,
  DataCheckReport,
  ExternalSourceCandidate,
  FreshnessCheckConfig,
  PassMode,
  ResearchSessionSummary,
  SourceDocument,
  SourceDocumentType,
  WorkflowMode,
  WorkflowStreamEvent
} from "@/lib/types/article";
import { ArticleResult } from "@/components/editorial/ArticleResult";
import {
  HistoryPanel,
  type HistoryTaskItem
} from "@/components/editorial/HistoryPanel";
import { HermesPanel } from "@/components/editorial/HermesPanel";
import { QualityPanel } from "@/components/editorial/QualityPanel";
import { ResearchPanel } from "@/components/editorial/ResearchPanel";
import { RevisionAssistant } from "@/components/editorial/RevisionAssistant";
import { TaskHeader } from "@/components/editorial/TaskHeader";
import { WorkflowStatus } from "@/components/editorial/WorkflowStatus";

type WriteStepId = "material" | "sources" | "running" | "draft" | "review" | "final";
type WriteStepProgress = "done" | "current" | "attention" | "pending";
type DocumentImportMode = "material" | "source";

type ImportedDocument = {
  filename: string;
  mimeType: string;
  extension: string;
  title: string;
  text: string;
  pageCount?: number;
  slideCount?: number;
};

const sourceDocumentLimit = 8;

const writeSteps: {
  id: WriteStepId;
  label: string;
  eyebrow: string;
  title: string;
  description: string;
}[] = [
  {
    id: "material",
    label: "素材",
    eyebrow: "Step 1",
    title: "先把素材放进来",
    description: "只处理新闻线索、采访纪要、公告摘录或内部材料。"
  },
  {
    id: "sources",
    label: "来源",
    eyebrow: "Step 2",
    title: "补充核验来源",
    description: "把关键原文、发布主体和时效要求整理清楚。"
  },
  {
    id: "running",
    label: "生成",
    eyebrow: "Step 3",
    title: "Agent 正在协作",
    description: "从事实抽取到正式稿生成，每个环节只展示必要状态。"
  },
  {
    id: "draft",
    label: "正文",
    eyebrow: "Step 4",
    title: "阅读和选择版本",
    description: "正文成为第一视觉重点，其他信息收进详情。"
  },
  {
    id: "review",
    label: "审校",
    eyebrow: "Step 5",
    title: "做发布前检查",
    description: "集中处理数据风险、补充研究和修改意见。"
  },
  {
    id: "final",
    label: "定稿",
    eyebrow: "Step 6",
    title: "确认交付和风格沉淀",
    description: "保存最终版本，并同步可复用的风格经验。"
  }
];

const defaultMaterial =
  "据产业链消息，国产半导体设备厂商近期在成熟制程晶圆厂验证中取得进展，刻蚀、薄膜沉积、清洗和量测设备进入更多产线测试。多家晶圆厂正在评估设备稳定性、良率贡献、售后响应和关键零部件供应能力。业内人士认为，国产设备竞争正在从“能否替代”转向“能否稳定量产和多厂复制”。";

export default function WritePage() {
  const [material, setMaterial] = useState(defaultMaterial);
  const passMode: PassMode = "success";
  const [workflowMode, setWorkflowMode] = useState<WorkflowMode>("minimax_verified_draft");
  const [sourceDocuments, setSourceDocuments] = useState<SourceDocument[]>([]);
  const [freshnessCheckConfig, setFreshnessCheckConfig] =
    useState<FreshnessCheckConfig>({
      enabled: false,
      windowHours: 48,
      enabledByUser: false
    });
  const [task, setTask] = useState<ArticleTask | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [expandedAgentId, setExpandedAgentId] = useState<string | null>(null);
  const [historyTasks, setHistoryTasks] = useState<HistoryTaskItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [openedTaskId, setOpenedTaskId] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState("尚未保存");
  const [articleVersions, setArticleVersions] = useState<SavedArticleVersion[]>(
    []
  );
  const [dataCheckReports, setDataCheckReports] = useState<SavedDataCheckReport[]>(
    []
  );
  const [selectedVersionNumber, setSelectedVersionNumber] = useState<
    number | null
  >(null);
  const [retryingAgentId, setRetryingAgentId] = useState<string | null>(null);
  const [researchSessions, setResearchSessions] = useState<
    ResearchSessionSummary[]
  >([]);
  const [candidatesBySession, setCandidatesBySession] = useState<
    Record<string, ExternalSourceCandidate[]>
  >({});
  const [researchError, setResearchError] = useState("");
  const [hermesStyleEnabled, setHermesStyleEnabled] = useState(false);
  const [articleLengthLimitInput, setArticleLengthLimitInput] = useState("");
  const [activeStepId, setActiveStepId] = useState<WriteStepId>("material");
  const [isImportingDocument, setIsImportingDocument] = useState(false);
  const [documentImportStatus, setDocumentImportStatus] = useState("");

  const agentRuns = useMemo(
    () => task?.agentRuns ?? createIdleRuns(),
    [task?.agentRuns]
  );
  const displayedTask = useMemo(
    () =>
      buildDisplayedTask(
        task,
        articleVersions,
        selectedVersionNumber,
        dataCheckReports
      ),
    [articleVersions, dataCheckReports, selectedVersionNumber, task]
  );

  useEffect(() => {
    void loadHistory();
    const params = new URLSearchParams(window.location.search);
    const taskId = params.get("taskId");
    const requestedStep = params.get("step");
    if (taskId) {
      void openTask(
        taskId,
        isWriteStepId(requestedStep) ? requestedStep : undefined
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function runWorkflow(sourceDocumentOverride?: SourceDocument[]) {
    const rawMaterial = material.trim();
    const documentsForRun = sourceDocumentOverride ?? sourceDocuments;
    const articleLengthLimit = parseArticleLengthLimit(
      articleLengthLimitInput
    );
    setErrorMessage("");

    if (!rawMaterial) {
      setErrorMessage("rawMaterial 不能为空");
      return;
    }

    if (rawMaterial.length < 20) {
      setErrorMessage("请输入更完整的新闻素材");
      return;
    }

    setIsRunning(true);
    setActiveStepId("running");
    setSaveStatus("正在保存……");

    try {
      const response = await fetch(
        openedTaskId
          ? `/api/tasks/${openedTaskId}/rerun`
          : "/api/workflows/article/run",
        {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rawMaterial,
          passMode,
          workflowMode,
          generationMode: "formal",
          articleLengthLimit: articleLengthLimit ?? null,
          sourceDocuments: documentsForRun,
          freshnessCheckConfig,
          hermesStyleEnabled,
          revisionCount: task?.revisionCount ?? 0
        })
        }
      );

      if (!response.ok || !response.body) {
        const payload = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(payload?.error ?? "任务创建失败");
      }

      const completedTaskId = await readWorkflowStream(response.body);
      setSaveStatus("已保存到本地数据库");
      await loadHistory();
      if (completedTaskId) {
        await openTask(completedTaskId);
      }
      setActiveStepId("draft");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "工作流执行失败");
      setSaveStatus("保存失败，请检查数据库连接");
      setActiveStepId("running");
    } finally {
      setIsRunning(false);
    }
  }

  function addSupplementalDataSource(source: SourceDocument) {
    const nextSources = [...sourceDocuments, source].slice(0, sourceDocumentLimit);
    setSourceDocuments(nextSources);
    setActiveStepId("sources");
  }

  function addSupplementalDataSourceAndRerun(source: SourceDocument) {
    const nextSources = [...sourceDocuments, source].slice(0, sourceDocumentLimit);
    setSourceDocuments(nextSources);
    void runWorkflow(nextSources);
  }

  async function loadHistory() {
    setHistoryLoading(true);
    try {
      const response = await fetch("/api/tasks?limit=20");
      if (!response.ok) {
        return;
      }
      const payload = (await response.json()) as { tasks: HistoryTaskItem[] };
      setHistoryTasks(payload.tasks);
    } finally {
      setHistoryLoading(false);
    }
  }

  async function openTask(taskId: string, preferredStep?: WriteStepId) {
    setErrorMessage("");
    const response = await fetch(`/api/tasks/${taskId}`);
    if (!response.ok) {
      setErrorMessage("历史任务打开失败");
      return;
    }
    const detail = (await response.json()) as SavedTaskDetail;
    setOpenedTaskId(taskId);
    setTask(detail.task);
    setMaterial(detail.task.rawMaterial);
    setWorkflowMode(detail.task.workflowMode);
    setSourceDocuments(detail.sourceDocuments);
    setFreshnessCheckConfig(detail.task.freshnessCheckConfig);
    setHermesStyleEnabled(detail.task.hermesStyleEnabled);
    setArticleLengthLimitInput(
      detail.task.articleLengthLimit ? String(detail.task.articleLengthLimit) : ""
    );
    setArticleVersions(detail.articleVersions);
    setDataCheckReports(detail.dataCheckReports);
    setSelectedVersionNumber(detail.task.currentVersion || null);
    setSaveStatus("已保存到本地数据库");
    setActiveStepId(
      preferredStep ?? (detail.task.currentVersion > 0 ? "draft" : "sources")
    );
    void refreshResearchSessions(taskId);
  }

  async function archiveTask(taskId: string) {
    const response = await fetch(`/api/tasks/${taskId}/archive`, {
      method: "PATCH"
    });
    if (!response.ok) {
      setErrorMessage("归档任务失败");
      return;
    }
    if (openedTaskId === taskId) {
      setOpenedTaskId(null);
    }
    await loadHistory();
  }

  async function refreshTaskAfterVersionCreated(
    taskId: string,
    versionNumber: number
  ) {
    await openTask(taskId);
    setSelectedVersionNumber(versionNumber);
    await loadHistory();
  }

  async function readWorkflowStream(stream: ReadableStream<Uint8Array>) {
    const reader = stream.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let latestTaskId: string | null = null;

    while (true) {
      const { value, done } = await reader.read();

      if (done) {
        break;
      }

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        if (!line.trim()) {
          continue;
        }

        const event = JSON.parse(line) as WorkflowStreamEvent;
        setTask(event.task);
        latestTaskId = event.task.id;
        setOpenedTaskId(event.task.id);
        if (event.task.currentVersion) {
          setSelectedVersionNumber(event.task.currentVersion);
        }

        if (event.event === "workflow_failed") {
          const failedRun = event.task.agentRuns.find(
            (run) => run.status === "failed"
          );
          setErrorMessage(
            failedRun?.errorMessage ?? "工作流执行失败，后续 Agent 已停止。"
          );
        }

        if (event.event === "workflow_blocked") {
          setErrorMessage(
            event.message ??
              event.task.blockedReason ??
              "当前素材不足以形成可靠选题。"
          );
        }

        if (event.event === "workflow_completed") {
          saveGenerationSummaryToLocalLedger(event.task);
        }
      }
    }

    return latestTaskId;
  }

  function clearMaterial() {
    setMaterial("");
    setErrorMessage("");
  }

  function toggleAgent(agentId: string) {
    setExpandedAgentId((current) => (current === agentId ? null : agentId));
  }

  function createNewArticle() {
    const hasContent = openedTaskId || material.trim().length > 0;
    if (hasContent) {
      const confirmed = window.confirm(
        "创建新文章？\n\n当前文章及历史版本将保留在文章库中。创建新文章后，素材、来源、正文、核验结果和修改对话将清空，新的文章版本将从 V1 开始。"
      );
      if (!confirmed) {
        return;
      }
    }

    setOpenedTaskId(null);
    setTask(null);
    setMaterial("");
    setSourceDocuments([]);
    setFreshnessCheckConfig({ enabled: false, windowHours: 48, enabledByUser: false });
    setArticleVersions([]);
    setDataCheckReports([]);
    setSelectedVersionNumber(null);
    setErrorMessage("");
    setSaveStatus("尚未保存");
    setResearchSessions([]);
    setCandidatesBySession({});
    setResearchError("");
    setHermesStyleEnabled(false);
    setArticleLengthLimitInput("");
    setActiveStepId("material");
  }

  async function startResearch() {
    if (!openedTaskId) {
      setResearchError("请先生成并保存文章，再进行联网补充研究。");
      return;
    }

    setResearchError("");
    setIsRunning(true);

    try {
      const response = await fetch(`/api/tasks/${openedTaskId}/research`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ triggeredBy: "manual" })
      });

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(payload?.error ?? "研究请求失败");
      }

      await response.json();

      await refreshResearchSessions();
    } catch (error) {
      setResearchError(
        error instanceof Error ? error.message : "联网研究失败"
      );
    } finally {
      setIsRunning(false);
    }
  }

  async function importDocument(file: File, mode: DocumentImportMode) {
    setIsImportingDocument(true);
    setErrorMessage("");
    setDocumentImportStatus(`正在导入 ${file.name}...`);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/documents/import", {
        method: "POST",
        body: formData
      });
      const payload = (await response.json().catch(() => null)) as
        | { document?: ImportedDocument; error?: string }
        | null;

      if (!response.ok || !payload?.document) {
        throw new Error(payload?.error ?? "文档导入失败");
      }

      const importedDocument = payload.document;

      if (mode === "material") {
        setMaterial((current) =>
          current.trim()
            ? `${current.trim()}\n\n【导入文档：${importedDocument.title}】\n${importedDocument.text}`
            : importedDocument.text
        );
        setDocumentImportStatus(`已导入 ${importedDocument.title} 到素材区`);
        return;
      }

      setSourceDocuments((current) => [
        ...current,
        createSourceFromImportedDocument(importedDocument, current.length)
      ].slice(0, sourceDocumentLimit));
      setDocumentImportStatus(`已导入 ${importedDocument.title} 为核验来源`);
    } catch (error) {
      const message = error instanceof Error ? error.message : "文档导入失败";
      setErrorMessage(message);
      setDocumentImportStatus("");
    } finally {
      setIsImportingDocument(false);
    }
  }

  async function refreshResearchSessions(taskIdOverride?: string) {
    const taskId = taskIdOverride ?? openedTaskId;
    if (!taskId) {
      return;
    }

    try {
      const response = await fetch(`/api/tasks/${taskId}/research`);
      if (!response.ok) {
        return;
      }

      const data = (await response.json()) as {
        sessions: (ResearchSessionSummary & {
          candidates: ExternalSourceCandidate[];
        })[];
      };

      const sessions = data.sessions.map(
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        ({ candidates, ...session }) => session
      );
      setResearchSessions(sessions);

      const newCandidatesBySession: Record<string, ExternalSourceCandidate[]> =
        {};
      for (const session of data.sessions) {
        newCandidatesBySession[session.id] = session.candidates;
      }
      setCandidatesBySession(newCandidatesBySession);
    } catch {
      // silently ignore refresh errors
    }
  }

  async function adoptCandidates(sessionId: string, candidateIds: string[]) {
    if (!openedTaskId) {
      return;
    }

    setResearchError("");
    setIsRunning(true);

    try {
      const response = await fetch(
        `/api/tasks/${openedTaskId}/research/${sessionId}/adopt`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ candidateIds })
        }
      );

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(payload?.error ?? "采纳来源失败");
      }

      await refreshResearchSessions();
      await loadHistory();
    } catch (error) {
      setResearchError(
        error instanceof Error ? error.message : "采纳来源失败"
      );
    } finally {
      setIsRunning(false);
    }
  }

  async function generateResearchVersion(sessionId: string) {
    if (!openedTaskId) {
      return;
    }

    setResearchError("");
    setIsRunning(true);

    try {
      const response = await fetch(
        `/api/tasks/${openedTaskId}/research/${sessionId}/generate-version`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" }
        }
      );

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(payload?.error ?? "生成补充版本失败");
      }

      const data = (await response.json()) as {
        version: { versionNumber: number };
        message: string;
      };

      await refreshTaskAfterVersionCreated(
        openedTaskId,
        data.version.versionNumber
      );
      await refreshResearchSessions();
    } catch (error) {
      setResearchError(
        error instanceof Error ? error.message : "生成补充版本失败"
      );
    } finally {
      setIsRunning(false);
    }
  }

  async function retryAgent(agentId: string) {
    if (!openedTaskId) {
      setErrorMessage("没有打开的任务，无法重试");
      return;
    }

    setRetryingAgentId(agentId);
    setErrorMessage("");

    try {
      const response = await fetch(`/api/tasks/${openedTaskId}/retry-agent`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agentId })
      });

      if (!response.ok || !response.body) {
        const payload = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(payload?.error ?? "重试请求失败");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.trim()) continue;

          const event = JSON.parse(line) as WorkflowStreamEvent;
          setTask(event.task);

          if (event.event === "workflow_failed") {
            const failedRun = event.task.agentRuns.find(
              (run) => run.status === "failed"
            );
            setErrorMessage(
              failedRun?.errorMessage ?? "重试执行失败"
            );
          }

          if (event.event === "workflow_blocked") {
            setErrorMessage(
              event.message ??
                event.task.blockedReason ??
                "重试后流程被阻断。"
            );
          }

          if (event.event === "workflow_completed") {
            saveGenerationSummaryToLocalLedger(event.task);
          }
        }
      }

      await loadHistory();
      await openTask(openedTaskId);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "重试执行失败");
    } finally {
      setRetryingAgentId(null);
    }
  }

  const activeStepIndex = Math.max(
    writeSteps.findIndex((step) => step.id === activeStepId),
    0
  );
  const activeStep = writeSteps[activeStepIndex];
  const stepProgress = useMemo(
    () =>
      getWriteStepProgress({
        material,
        sourceDocuments,
        task,
        articleVersions,
        isRunning
      }),
    [articleVersions, isRunning, material, sourceDocuments, task]
  );
  const selectedVersion =
    articleVersions.find(
      (version) => version.versionNumber === selectedVersionNumber
    ) ?? null;
  const canMoveForward =
    activeStepId !== "material" || material.trim().length >= 20;

  function goToNextStep() {
    setActiveStepId(
      writeSteps[Math.min(activeStepIndex + 1, writeSteps.length - 1)].id
    );
  }

  function goToPreviousStep() {
    setActiveStepId(writeSteps[Math.max(activeStepIndex - 1, 0)].id);
  }

  function navigateTo(path: string) {
    window.location.assign(path);
  }

  return (
    <main className="min-h-screen bg-[#eef3f8] text-slate-950">
      <header className="border-b border-slate-200 bg-white/90">
        <div className="mx-auto flex max-w-7xl flex-col gap-5 px-5 py-5 lg:px-8">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-sm font-semibold text-blue-700">
                Xinshiye AI Desk
              </p>
              <h1 className="mt-1 text-2xl font-semibold tracking-normal">
                芯师爷 AI 编辑部
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <button
                type="button"
                onClick={() => navigateTo("/topic-pool")}
                className="rounded border border-slate-200 bg-white px-3 py-2 font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
              >
                选题池
              </button>
              <button
                type="button"
                onClick={() => navigateTo("/generation-summary")}
                className="rounded border border-slate-200 bg-white px-3 py-2 font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
              >
                生成记录
              </button>
              <button
                type="button"
                onClick={() => navigateTo("/settings")}
                className="rounded border border-slate-200 bg-white px-3 py-2 font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
              >
                设置
              </button>
              <button
                type="button"
                onClick={createNewArticle}
                disabled={isRunning}
                className="rounded border border-slate-200 bg-white px-3 py-2 font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                新建文章
              </button>
              <span className="rounded bg-emerald-50 px-3 py-2 font-semibold text-emerald-700">
                {saveStatus}
              </span>
            </div>
          </div>

          <nav className="grid grid-cols-2 gap-2 rounded border border-slate-200 bg-slate-50 p-2 shadow-sm md:grid-cols-6">
            {writeSteps.map((step, index) => {
              const isActive = step.id === activeStepId;
              const progress = stepProgress[step.id];
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => setActiveStepId(step.id)}
                  className={`flex items-center gap-3 rounded px-3 py-3 text-left transition ${
                    isActive
                      ? "bg-slate-950 text-white shadow-sm"
                      : progress === "attention"
                        ? "bg-amber-50 text-amber-900 hover:bg-amber-100"
                        : "bg-white text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                      isActive
                        ? "bg-white text-slate-950"
                        : progress === "done"
                          ? "bg-emerald-100 text-emerald-700"
                          : progress === "current"
                            ? "bg-blue-100 text-blue-700"
                            : progress === "attention"
                              ? "bg-amber-100 text-amber-700"
                          : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {getStepProgressIcon(progress, index)}
                  </span>
                  <span>
                    <span className="block text-sm font-semibold">
                      {step.label}
                    </span>
                    <span
                      className={`block text-xs ${
                        isActive
                          ? "text-slate-300"
                          : progress === "attention"
                            ? "text-amber-700"
                            : progress === "current"
                              ? "text-blue-500"
                              : "text-slate-400"
                      }`}
                    >
                      {getStepProgressLabel(progress, step.eyebrow)}
                    </span>
                  </span>
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <section className="mx-auto grid max-w-7xl gap-5 px-5 py-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:px-8">
        <div className="min-h-[680px] rounded border border-slate-200 bg-white shadow-soft">
          <div className="border-b border-slate-200 px-6 py-5">
            <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
              <div>
                <p className="text-sm font-semibold text-blue-700">
                  {activeStep.eyebrow}
                </p>
                <h2 className="mt-1 text-2xl font-semibold tracking-normal">
                  {activeStep.title}
                </h2>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
                  {activeStep.description}
                </p>
              </div>
              <span className="w-fit rounded bg-slate-100 px-3 py-2 text-sm font-semibold text-slate-600">
                {activeStepIndex + 1} / {writeSteps.length}
              </span>
            </div>
          </div>

          <div className="px-6 py-6">
            {activeStepId === "material" && (
              <MaterialStepPanel
                material={material}
                isRunning={isRunning}
                isImportingDocument={isImportingDocument}
                documentImportStatus={documentImportStatus}
                errorMessage={errorMessage}
                openedTaskId={openedTaskId}
                hermesStyleEnabled={hermesStyleEnabled}
                articleLengthLimitInput={articleLengthLimitInput}
                onMaterialChange={setMaterial}
                onImportDocument={importDocument}
                onClear={clearMaterial}
                onHermesStyleEnabledChange={setHermesStyleEnabled}
                onArticleLengthLimitInputChange={setArticleLengthLimitInput}
              />
            )}
            {activeStepId === "sources" && (
              <SourcesStepPanel
                material={material}
                sourceDocuments={sourceDocuments}
                freshnessCheckConfig={freshnessCheckConfig}
                isImportingDocument={isImportingDocument}
                documentImportStatus={documentImportStatus}
                onImportDocument={importDocument}
                onSourceDocumentsChange={setSourceDocuments}
                onFreshnessCheckConfigChange={setFreshnessCheckConfig}
              />
            )}
            {activeStepId === "running" && (
              <WorkflowStatus
                agentRuns={agentRuns}
                expandedAgentId={expandedAgentId}
                onToggleAgent={toggleAgent}
                onRetryAgent={retryAgent}
                retryingAgentId={retryingAgentId}
              />
            )}
            {activeStepId === "draft" && (
              <div className="space-y-5">
                <TaskHeader task={task} />
                <ArticleResult
                  task={displayedTask}
                  articleVersions={articleVersions}
                  selectedVersionNumber={selectedVersionNumber}
                  onSelectVersion={setSelectedVersionNumber}
                  researchSessions={researchSessions}
                  candidatesBySession={candidatesBySession}
                  onStartResearch={startResearch}
                  onAdoptCandidates={adoptCandidates}
                  onGenerateVersion={generateResearchVersion}
                  onRefreshSessions={refreshResearchSessions}
                  isRunning={isRunning}
                  researchError={researchError}
                />
              </div>
            )}
            {activeStepId === "review" && (
              <div className="space-y-5">
                <ResearchPanel
                  taskId={openedTaskId}
                  isRunning={isRunning}
                  sessions={researchSessions}
                  candidatesBySession={candidatesBySession}
                  onStartResearch={startResearch}
                  onAdoptCandidates={adoptCandidates}
                  onGenerateVersion={generateResearchVersion}
                  onRefreshSessions={refreshResearchSessions}
                  researchError={researchError}
                />
                <RevisionAssistant
                  taskId={openedTaskId}
                  selectedVersion={selectedVersion}
                  freshnessCheckConfig={freshnessCheckConfig}
                  onVersionCreated={refreshTaskAfterVersionCreated}
                />
                <QualityPanel
                  task={task}
                  isRunning={isRunning}
                  onAddSupplementalData={addSupplementalDataSource}
                  onAddSupplementalDataAndRerun={addSupplementalDataSourceAndRerun}
                />
              </div>
            )}
            {activeStepId === "final" && (
              <div className="space-y-5">
                <section className="rounded border border-blue-100 bg-blue-50 p-4">
                  <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                    <div>
                      <h3 className="text-base font-semibold text-slate-950">
                        文章生成总结
                      </h3>
                      <p className="mt-1 text-sm leading-6 text-slate-600">
                        定稿后可到生成记录页维护文章类别、可用性、不可用原因和编辑备注。
                      </p>
                    </div>
                    <Link
                      href="/generation-summary"
                      className="w-fit rounded bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-700"
                    >
                      查看生成记录
                    </Link>
                  </div>
                </section>
                <HermesPanel
                  taskId={openedTaskId}
                  versionId={selectedVersion?.id ?? null}
                  versionTitle={selectedVersion?.title ?? ""}
                  hermesStyleEnabled={hermesStyleEnabled}
                  hermesStyleContext={displayedTask?.hermesStyleContext}
                  isFinalApprovedVersion={selectedVersion?.isFinalApprovedVersion}
                  adoptionReason={selectedVersion?.adoptionReason}
                  onHermesStyleEnabledChange={setHermesStyleEnabled}
                  onRefreshTask={async () => {
                    if (openedTaskId) await openTask(openedTaskId);
                  }}
                />
              </div>
            )}
          </div>

          <div className="flex flex-col gap-3 border-t border-slate-200 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
            <button
              type="button"
              onClick={goToPreviousStep}
              disabled={activeStepIndex === 0}
              className="rounded border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              上一步
            </button>
            <div className="flex flex-col gap-3 sm:flex-row">
              {activeStepId === "material" && (
                <button
                  type="button"
                  onClick={goToNextStep}
                  disabled={!canMoveForward}
                  className="rounded bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  下一步：补充来源
                </button>
              )}
              {activeStepId === "sources" && (
                <button
                  type="button"
                  onClick={() => void runWorkflow()}
                  disabled={isRunning}
                  className="rounded bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {openedTaskId ? "重新生成正式稿" : "开始生成正式稿"}
                </button>
              )}
              {activeStepId !== "material" && activeStepId !== "sources" && (
                <button
                  type="button"
                  onClick={goToNextStep}
                  disabled={activeStepIndex === writeSteps.length - 1}
                  className="rounded bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  下一步
                </button>
              )}
            </div>
          </div>
        </div>

        <aside className="space-y-5">
          <div className="rounded border border-slate-200 bg-white p-5 shadow-soft">
            <p className="text-sm font-semibold text-slate-900">当前文章</p>
            <h3 className="mt-3 text-lg font-semibold leading-7">
              {displayedTask?.draftTitle || "新文章"}
            </h3>
            <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
              <SideStat label="素材字数" value={String(material.length)} />
              <SideStat label="来源" value={`${sourceDocuments.length} 个`} />
              <SideStat label="版本" value={`V${displayedTask?.currentVersion ?? 0}`} />
              <SideStat label="状态" value={formatTaskStatus(displayedTask?.status)} />
            </dl>
            {openedTaskId && (
              <p className="mt-4 rounded border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-800">
                当前正在编辑已有文章。重新生成会在当前文章下创建新版本；处理新选题请先新建文章。
              </p>
            )}
          </div>

          <div className="rounded border border-slate-200 bg-slate-950 p-4 shadow-soft">
            <HistoryPanel
              tasks={historyTasks}
              activeTaskId={openedTaskId}
              isLoading={historyLoading}
              onRefresh={loadHistory}
              onOpenTask={openTask}
              onArchiveTask={archiveTask}
            />
          </div>
        </aside>
      </section>
    </main>
  );
}

function MaterialStepPanel({
  material,
  isRunning,
  isImportingDocument,
  documentImportStatus,
  errorMessage,
  openedTaskId,
  hermesStyleEnabled,
  articleLengthLimitInput,
  onMaterialChange,
  onImportDocument,
  onClear,
  onHermesStyleEnabledChange,
  onArticleLengthLimitInputChange
}: {
  material: string;
  isRunning: boolean;
  isImportingDocument: boolean;
  documentImportStatus: string;
  errorMessage: string;
  openedTaskId: string | null;
  hermesStyleEnabled: boolean;
  articleLengthLimitInput: string;
  onMaterialChange: (value: string) => void;
  onImportDocument: (file: File, mode: DocumentImportMode) => void;
  onClear: () => void;
  onHermesStyleEnabledChange: (enabled: boolean) => void;
  onArticleLengthLimitInputChange: (value: string) => void;
}) {
  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_280px]">
      <div>
        {openedTaskId && (
          <div className="mb-4 rounded border border-amber-200 bg-amber-50 p-3 text-sm leading-6 text-amber-800">
            你当前正在编辑已有文章。重新生成会创建新版本；如果是新的新闻选题，请先点击右上角新建文章。
          </div>
        )}
        <label className="text-sm font-semibold text-slate-800">新闻素材</label>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <DocumentImportButton
            mode="material"
            isImporting={isImportingDocument}
            onImport={onImportDocument}
          >
            导入文档到素材
          </DocumentImportButton>
          {documentImportStatus && (
            <span className="text-sm text-slate-500">{documentImportStatus}</span>
          )}
        </div>
        <textarea
          value={material}
          onChange={(event) => onMaterialChange(event.target.value)}
          className="mt-3 min-h-[430px] w-full resize-none rounded border border-slate-200 bg-slate-50 p-4 text-base leading-8 text-slate-800 outline-none transition focus:border-blue-400 focus:bg-white"
        />
        {errorMessage && (
          <p className="mt-3 rounded border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
            {errorMessage}
          </p>
        )}
      </div>
      <div className="space-y-4">
        <div className="rounded border border-slate-200 bg-white p-4">
          <p className="text-sm font-semibold text-slate-900">输入检查</p>
          <div className="mt-4 space-y-3 text-sm text-slate-600">
            <CheckLine label="素材长度充足" muted={material.trim().length < 20} />
            <CheckLine label="包含核心事件" muted={!material.trim()} />
            <CheckLine label="下一步补充原文来源" muted />
          </div>
        </div>
        <label className="flex gap-3 rounded border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={hermesStyleEnabled}
            onChange={(event) => onHermesStyleEnabledChange(event.target.checked)}
            className="mt-1"
          />
          <span>
            <strong className="block text-slate-900">使用 Hermes 调性记忆</strong>
            <span className="mt-1 block text-xs leading-5 text-slate-500">
              用已沉淀的风格规则优化表达，不作为事实来源。
            </span>
          </span>
        </label>
        <label className="block rounded border border-slate-200 bg-white p-4 text-sm text-slate-700">
          <span className="block font-semibold text-slate-900">目标篇幅</span>
          <span className="mt-1 block text-xs leading-5 text-slate-500">
            可选。留空则不限制篇幅；填写后只影响 Writer 正文字数。
          </span>
          <div className="mt-3 flex items-center gap-2">
            <input
              type="number"
              min={300}
              max={12000}
              step={100}
              inputMode="numeric"
              value={articleLengthLimitInput}
              onChange={(event) =>
                onArticleLengthLimitInputChange(event.target.value)
              }
              placeholder="不限制"
              className="min-w-0 flex-1 rounded border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-blue-400 focus:bg-white"
            />
            <span className="shrink-0 text-xs text-slate-500">字</span>
          </div>
        </label>
        <button
          type="button"
          onClick={onClear}
          disabled={isRunning}
          className="w-full rounded border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          清空素材
        </button>
      </div>
    </div>
  );
}

function SourcesStepPanel({
  material,
  sourceDocuments,
  freshnessCheckConfig,
  isImportingDocument,
  documentImportStatus,
  onImportDocument,
  onSourceDocumentsChange,
  onFreshnessCheckConfigChange
}: {
  material: string;
  sourceDocuments: SourceDocument[];
  freshnessCheckConfig: FreshnessCheckConfig;
  isImportingDocument: boolean;
  documentImportStatus: string;
  onImportDocument: (file: File, mode: DocumentImportMode) => void;
  onSourceDocumentsChange: (value: SourceDocument[]) => void;
  onFreshnessCheckConfigChange: (value: FreshnessCheckConfig) => void;
}) {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => onSourceDocumentsChange([createSourceFromMaterial(material)])}
          className="rounded border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-100"
        >
          使用当前素材作为核验来源
        </button>
        <button
          type="button"
          onClick={() =>
            onSourceDocumentsChange([
              ...sourceDocuments,
              createEmptySource(sourceDocuments.length)
            ].slice(0, sourceDocumentLimit))
          }
          disabled={sourceDocuments.length >= sourceDocumentLimit}
          className="rounded border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
        >
          + 新增来源材料
        </button>
        <DocumentImportButton
          mode="source"
          isImporting={isImportingDocument}
          onImport={onImportDocument}
        >
          导入 Word / PDF / PPT
        </DocumentImportButton>
      </div>

      {documentImportStatus && (
        <p className="rounded border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-700">
          {documentImportStatus}
        </p>
      )}

      <div className="grid gap-4 xl:grid-cols-2">
        {sourceDocuments.length ? (
          sourceDocuments.map((source, index) => (
            <SourceDocumentEditor
              key={source.id}
              source={source}
              onChange={(next) =>
                onSourceDocumentsChange(
                  sourceDocuments.map((item, itemIndex) =>
                    itemIndex === index ? next : item
                  )
                )
              }
              onRemove={() =>
                onSourceDocumentsChange(
                  sourceDocuments.filter((_, itemIndex) => itemIndex !== index)
                )
              }
            />
          ))
        ) : (
          <div className="rounded border border-dashed border-slate-300 bg-slate-50 p-6 text-sm leading-6 text-slate-500 xl:col-span-2">
            还没有核验来源。可以直接使用当前素材作为来源，也可以新增公告、采访原文、财报或媒体报道。
          </div>
        )}
      </div>

      <label className="flex gap-3 rounded border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
        <input
          type="checkbox"
          checked={freshnessCheckConfig.enabled}
          onChange={(event) =>
            onFreshnessCheckConfigChange({
              enabled: event.target.checked,
              windowHours: 48,
              enabledByUser: event.target.checked
            })
          }
          className="mt-1"
        />
        <span>
          <strong className="block text-slate-900">启用 48 小时核心时效核验</strong>
          <span className="mt-1 block text-xs leading-5 text-slate-500">
            适用于快讯、热点追踪和强时效内容。超过 48 小时的来源数据不得作为最新核心数据直接使用。
          </span>
        </span>
      </label>
    </div>
  );
}

function DocumentImportButton({
  mode,
  isImporting,
  onImport,
  children
}: {
  mode: DocumentImportMode;
  isImporting: boolean;
  onImport: (file: File, mode: DocumentImportMode) => void;
  children: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={isImporting}
        className="rounded border border-blue-200 bg-blue-50 px-4 py-3 text-sm font-semibold text-blue-700 transition hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isImporting ? "正在导入..." : children}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,.docx,.pptx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.presentationml.presentation"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) {
            onImport(file, mode);
          }
        }}
      />
    </>
  );
}

function SourceDocumentEditor({
  source,
  onChange,
  onRemove
}: {
  source: SourceDocument;
  onChange: (value: SourceDocument) => void;
  onRemove: () => void;
}) {
  return (
    <div className="rounded border border-slate-200 bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-slate-900">核验来源</p>
          <p className="mt-1 text-xs text-slate-500">
            提交后会尝试读取网页正文；抓取失败时继续使用手填文本。
          </p>
        </div>
        <button
          type="button"
          onClick={onRemove}
          className="rounded border border-rose-200 px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50"
        >
          移除
        </button>
      </div>
      <input
        value={source.title}
        onChange={(event) => onChange({ ...source, title: event.target.value })}
        placeholder="来源标题"
        className="mt-3 w-full rounded border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-400"
      />
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <select
          value={source.sourceType}
          onChange={(event) =>
            onChange({
              ...source,
              sourceType: event.target.value as SourceDocumentType
            })
          }
          className="rounded border border-slate-200 px-3 py-2 text-sm"
        >
          <option value="company_announcement">企业公告</option>
          <option value="media_report">媒体报道</option>
          <option value="financial_report">财报</option>
          <option value="interview_transcript">采访原文</option>
          <option value="user_material">用户素材</option>
          <option value="other">其他</option>
        </select>
        <input
          value={source.publisher}
          onChange={(event) =>
            onChange({ ...source, publisher: event.target.value })
          }
          placeholder="发布主体"
          className="rounded border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-400"
        />
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <input
          value={source.publishedAt ?? ""}
          onChange={(event) =>
            onChange({ ...source, publishedAt: event.target.value })
          }
          placeholder="发布时间"
          className="rounded border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-400"
        />
        <input
          value={source.url ?? ""}
          onChange={(event) => onChange({ ...source, url: event.target.value })}
          placeholder="原始链接（可选）"
          className="rounded border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-400"
        />
      </div>
      <select
        value={source.materialTrustLevel ?? "raw_lead"}
        onChange={(event) =>
          onChange({
            ...source,
            materialTrustLevel: event.target.value as SourceDocument["materialTrustLevel"]
          })
        }
        className="mt-3 w-full rounded border border-slate-200 px-3 py-2 text-sm"
      >
        <option value="raw_lead">普通线索，需全面核验</option>
        <option value="user_verified">已人工核验，可作为 B 级来源</option>
        <option value="primary_excerpt">一手来源摘录，可作为 A/B 级来源</option>
        <option value="reference_only">仅供参考，不得进入正文事实</option>
      </select>
      <textarea
        value={source.content}
        onChange={(event) => onChange({ ...source, content: event.target.value })}
        placeholder="来源正文文本"
        className="mt-3 min-h-28 w-full resize-y rounded border border-slate-200 px-3 py-2 text-sm leading-6 outline-none focus:border-blue-400"
      />
      <input
        value={source.note}
        onChange={(event) => onChange({ ...source, note: event.target.value })}
        placeholder="备注"
        className="mt-3 w-full rounded border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-400"
      />
    </div>
  );
}

function CheckLine({ label, muted = false }: { label: string; muted?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <span
        className={`flex h-5 w-5 items-center justify-center rounded-full text-xs ${
          muted ? "bg-amber-100 text-amber-700" : "bg-emerald-100 text-emerald-700"
        }`}
      >
        {muted ? "!" : "✓"}
      </span>
      <span>{label}</span>
    </div>
  );
}

function SideStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-slate-200 bg-slate-50 p-3">
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="mt-1 font-semibold text-slate-900">{value}</dd>
    </div>
  );
}

function createSourceFromMaterial(material: string): SourceDocument {
  return {
    id: "source-material",
    title: "用户输入素材",
    sourceType: "user_material",
    publisher: "用户提供",
    content: material,
    externallyFetched: false,
    externalVerificationStatus: "not_performed",
    materialTrustLevel: "raw_lead",
    note: "当前仅进行来源文本对照，不代表外部事实已核实"
  };
}

function createEmptySource(index: number): SourceDocument {
  return {
    id: `source-${index + 1}`,
    title: "",
    sourceType: "user_material",
    publisher: "",
    content: "",
    externallyFetched: false,
    externalVerificationStatus: "not_performed",
    materialTrustLevel: "raw_lead",
    note: ""
  };
}

function createSourceFromImportedDocument(
  document: ImportedDocument,
  index: number
): SourceDocument {
  return {
    id: `source-import-${Date.now()}-${index + 1}`,
    title: document.title || document.filename,
    sourceType: inferSourceTypeFromDocument(document),
    publisher: "文档导入",
    content: document.text,
    externallyFetched: false,
    externalVerificationStatus: "not_performed",
    materialTrustLevel: "raw_lead",
    note: buildImportedDocumentNote(document)
  };
}

function inferSourceTypeFromDocument(document: ImportedDocument): SourceDocumentType {
  const name = `${document.title} ${document.filename}`.toLowerCase();
  if (name.includes("公告") || name.includes("announcement")) {
    return "company_announcement";
  }
  if (name.includes("财报") || name.includes("年报") || name.includes("季报")) {
    return "financial_report";
  }
  if (name.includes("采访") || name.includes("访谈")) {
    return "interview_transcript";
  }
  return "other";
}

function buildImportedDocumentNote(document: ImportedDocument): string {
  const details = [
    `导入文件：${document.filename}`,
    document.pageCount ? `页数：${document.pageCount}` : "",
    document.slideCount ? `幻灯片：${document.slideCount}` : ""
  ].filter(Boolean);

  return details.join("；");
}

function formatTaskStatus(status?: string) {
  const labels: Record<string, string> = {
    draft: "草稿",
    running: "运行中",
    passed: "已通过",
    rejected: "已打回",
    manual_review: "人工介入",
    blocked: "被阻断",
    failed: "失败"
  };
  return status ? labels[status] ?? status : "未生成";
}

function getWriteStepProgress({
  material,
  sourceDocuments,
  task,
  articleVersions,
  isRunning
}: {
  material: string;
  sourceDocuments: SourceDocument[];
  task: ArticleTask | null;
  articleVersions: SavedArticleVersion[];
  isRunning: boolean;
}): Record<WriteStepId, WriteStepProgress> {
  const hasEnoughMaterial = material.trim().length >= 20 || Boolean(task);
  const hasSources =
    sourceDocuments.length > 0 || (task?.sourceDocuments.length ?? 0) > 0;
  const hasRunningAgent =
    isRunning ||
    task?.status === "running" ||
    task?.agentRuns.some((run) => run.status === "running") === true;
  const hasWorkflowIssue =
    task?.status === "failed" ||
    task?.status === "blocked" ||
    task?.agentRuns.some(
      (run) => run.status === "failed" || run.status === "rejected"
    ) === true;
  const hasDraft =
    Boolean(task?.currentVersion) && Boolean(task?.draftContent.trim());
  const hasReviewReport =
    Boolean(task?.dataCheckReport) || task?.publicationReadiness !== "not_checked";
  const needsReviewAction =
    task?.status === "rejected" ||
    task?.status === "manual_review" ||
    task?.publicationReadiness === "blocked_by_data_risk" ||
    task?.requiresManualVerification === true;
  const hasFinalApprovedVersion = articleVersions.some(
    (version) => version.isFinalApprovedVersion
  );
  const hasSyncedKnowledge =
    task?.knowledgeBaseStatus === "approved_for_knowledge_base";

  return {
    material: hasEnoughMaterial ? "done" : "current",
    sources: hasSources ? "done" : hasEnoughMaterial ? "current" : "pending",
    running: hasWorkflowIssue
      ? "attention"
      : hasDraft
        ? "done"
        : hasRunningAgent
          ? "current"
          : "pending",
    draft: hasDraft ? "done" : "pending",
    review: hasReviewReport
      ? needsReviewAction
        ? "attention"
        : "done"
      : hasDraft
        ? "current"
        : "pending",
    final:
      hasFinalApprovedVersion || hasSyncedKnowledge
        ? "done"
        : hasReviewReport && !needsReviewAction
          ? "current"
          : "pending"
  };
}

function getStepProgressIcon(progress: WriteStepProgress, index: number) {
  if (progress === "done") return "✓";
  if (progress === "attention") return "!";
  return index + 1;
}

function getStepProgressLabel(progress: WriteStepProgress, fallback: string) {
  const labels: Record<WriteStepProgress, string> = {
    done: "已完成",
    current: "当前",
    attention: "待处理",
    pending: fallback
  };
  return labels[progress];
}

function isWriteStepId(value: string | null): value is WriteStepId {
  return writeSteps.some((step) => step.id === value);
}

function createIdleRuns(): AgentRunRecord[] {
  return agentOrder.map((agentId) => ({
    agentId,
    status: "idle",
    executionProvider: "minimax",
    startedAt: null,
    finishedAt: null,
    durationMs: null,
    summary: "",
    output: "",
    errorMessage: null
  }));
}

type SavedArticleVersion = {
  id: string;
  versionNumber: number;
  title: string;
  lead?: string;
  body: string;
  conclusion?: string;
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

type SavedTaskDetail = {
  task: ArticleTask;
  sourceDocuments: SourceDocument[];
  articleVersions: SavedArticleVersion[];
  dataCheckReports: SavedDataCheckReport[];
};

type SavedDataCheckReport = {
  articleVersionId: string | null;
  report: unknown;
};

function buildDisplayedTask(
  task: ArticleTask | null,
  versions: SavedArticleVersion[],
  selectedVersionNumber: number | null,
  reports: SavedDataCheckReport[]
): ArticleTask | null {
  if (
    !task ||
    !selectedVersionNumber ||
    selectedVersionNumber === task.currentVersion
  ) {
    return task;
  }

  const version = versions.find(
    (item) => item.versionNumber === selectedVersionNumber
  );
  if (!version) {
    return task;
  }

  const versionReport = reports.find(
    (report) => report.articleVersionId === version.id
  )?.report;

  return {
    ...task,
    draftTitle: version.title,
    draftContent: version.body,
    currentVersion: version.versionNumber,
    generationProvider: version.generatedBy === "minimax" ? "minimax" : "mock",
    generationModel: version.generationModel ?? undefined,
    isRealDraft: version.generatedBy === "minimax",
    factualWarnings: version.factualWarnings,
    dataCheckReport: isDataCheckReport(versionReport)
      ? versionReport
      : task.dataCheckReport,
    publicationReadiness:
      isDataCheckReport(versionReport) && versionReport.overallRiskLevel === "high"
        ? "blocked_by_data_risk"
        : task.publicationReadiness
  };
}

function parseArticleLengthLimit(value: string): number | undefined {
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }

  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return undefined;
  }

  return Math.round(parsed);
}

function isDataCheckReport(value: unknown): value is DataCheckReport {
  return (
    typeof value === "object" &&
    value !== null &&
    "checkerType" in value &&
    "extractedClaims" in value
  );
}

type SummaryArticleCategory =
  | "快讯"
  | "深度分析"
  | "产业观察"
  | "公司动态"
  | "技术解读"
  | "政策解读"
  | "投融资"
  | "展会活动"
  | "招商线索"
  | "其他";

type StoredArticleGenerationSummary = {
  id: string;
  articleId: string;
  title: string;
  generatedAt: string;
  category: SummaryArticleCategory;
  sourceType?: "manual_input" | "news_search" | "uploaded_material" | "web_research" | "mixed";
  sourceSummary?: string;
  writingSkill?: string;
  modelUsed?: string;
  webSearchEnabled: boolean;
  timeRangeEnabled?: boolean;
  timeRange?: {
    startTime?: string;
    endTime?: string;
  };
  finalScore?: number;
  qualityLevel?: "excellent" | "good" | "average" | "poor";
  usable: boolean | null;
  unusableReasonTags?: string[];
  unusableReason?: string;
  status: "generated" | "usable" | "unusable" | "needs_revision" | "published";
  editorNote?: string;
  createdAt: string;
  updatedAt: string;
};

const generationSummaryStorageKey = "xinshiye.articleGenerationSummaries.v1";

function saveGenerationSummaryToLocalLedger(task: ArticleTask) {
  if (typeof window === "undefined" || !task.draftContent) {
    return;
  }

  const now = getCurrentBeijingIso();
  const nextSummary = buildGenerationSummary(task, now);

  try {
    const storedValue = window.localStorage.getItem(generationSummaryStorageKey);
    const currentSummaries = parseStoredSummaries(storedValue);
    const existingSummary = currentSummaries.find(
      (summary) => summary.articleId === task.id
    );
    const mergedSummary: StoredArticleGenerationSummary = existingSummary
      ? {
          ...existingSummary,
          ...nextSummary,
          id: existingSummary.id,
          usable: existingSummary.usable,
          unusableReasonTags: existingSummary.unusableReasonTags,
          unusableReason: existingSummary.unusableReason,
          status:
            existingSummary.status === "generated"
              ? nextSummary.status
              : existingSummary.status,
          editorNote: existingSummary.editorNote,
          createdAt: existingSummary.createdAt,
          updatedAt: now
        }
      : nextSummary;
    const nextSummaries = [
      mergedSummary,
      ...currentSummaries.filter((summary) => summary.articleId !== task.id)
    ];

    window.localStorage.setItem(
      generationSummaryStorageKey,
      JSON.stringify(nextSummaries)
    );
    void fetch("/api/generation-summaries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(mergedSummary)
    }).catch(() => undefined);
  } catch {
    // 本地台账写入失败不应影响文章生成主流程。
  }
}

function buildGenerationSummary(
  task: ArticleTask,
  now: string
): StoredArticleGenerationSummary {
  const generatedAt = task.updatedAt || now;

  return {
    id: `summary-${task.id}`,
    articleId: task.id,
    title: task.draftTitle || inferTitleFromDraft(task.draftContent) || "未命名文章",
    generatedAt: toBeijingIso(generatedAt),
    category: inferSummaryCategory(task),
    sourceType: inferSummarySourceType(task),
    sourceSummary: buildSourceSummary(task),
    writingSkill: getWritingSkillLabel(task.workflowMode),
    modelUsed: task.generationModel ?? task.generationProvider,
    webSearchEnabled:
      task.freshnessCheckConfig.enabled ||
      task.adoptedExternalSourceCount > 0 ||
      task.researchStatus === "sources_adopted",
    timeRangeEnabled: task.freshnessCheckConfig.enabled,
    timeRange: task.freshnessCheckConfig.enabled
      ? {
          endTime: toBeijingIso(generatedAt)
        }
      : undefined,
    finalScore: normalizeSummaryScore(task.qualityScore?.totalScore),
    qualityLevel: getQualityLevel(normalizeSummaryScore(task.qualityScore?.totalScore)),
    usable: null,
    status: "generated",
    editorNote: "",
    createdAt: now,
    updatedAt: now
  };
}

function parseStoredSummaries(value: string | null): StoredArticleGenerationSummary[] {
  if (!value) {
    return [];
  }

  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter(isStoredArticleGenerationSummary)
      : [];
  } catch {
    return [];
  }
}

function isStoredArticleGenerationSummary(
  value: unknown
): value is StoredArticleGenerationSummary {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    "articleId" in value &&
    "title" in value
  );
}

function inferSummaryCategory(task: ArticleTask): SummaryArticleCategory {
  if (task.publishLabel === "产业观察") {
    return "产业观察";
  }

  if (task.articleMode === "verified_news") {
    return "快讯";
  }
  if (task.articleMode === "industry_analysis") {
    return "深度分析";
  }
  if (task.articleMode === "tech_explainer") {
    return "技术解读";
  }
  if (task.articleMode === "company_profile") {
    return "公司动态";
  }
  if (task.articleMode === "sales_lead_brief") {
    return "招商线索";
  }

  const material = `${task.rawMaterial}\n${task.draftTitle}`.toLowerCase();
  if (material.includes("融资") || material.includes("ipo") || material.includes("上市")) {
    return "投融资";
  }
  if (material.includes("政策") || material.includes("工信部")) {
    return "政策解读";
  }
  if (material.includes("展会") || material.includes("峰会")) {
    return "展会活动";
  }

  return "其他";
}

function inferSummarySourceType(
  task: ArticleTask
): StoredArticleGenerationSummary["sourceType"] {
  const hasWebSearch =
    task.freshnessCheckConfig.enabled ||
    task.adoptedExternalSourceCount > 0 ||
    task.researchStatus === "sources_adopted";
  const hasSourceDocuments = task.sourceDocuments.length > 0;

  if (hasWebSearch && hasSourceDocuments) {
    return "mixed";
  }
  if (hasWebSearch) {
    return "web_research";
  }
  if (
    task.sourceDocuments.some((source) =>
      ["company_announcement", "financial_report", "media_report"].includes(
        source.sourceType
      )
    )
  ) {
    return "uploaded_material";
  }
  return "manual_input";
}

function buildSourceSummary(task: ArticleTask) {
  const sourceCount = task.sourceDocuments.length;
  const webSearchText =
    task.freshnessCheckConfig.enabled || task.adoptedExternalSourceCount > 0
      ? "已启用联网补充"
      : "未启用联网补充";

  if (!sourceCount) {
    return `来自用户手动输入素材，${webSearchText}。`;
  }

  const sourceTitles = task.sourceDocuments
    .slice(0, 3)
    .map((source) => source.title)
    .join("、");

  return `包含 ${sourceCount} 个素材/核验来源：${sourceTitles || "未命名来源"}，${webSearchText}。`;
}

function getWritingSkillLabel(workflowMode: string) {
  if (workflowMode === "minimax_verified_draft") {
    return "Minimax Verified Draft";
  }
  if (workflowMode === "minimax_core") {
    return "Minimax Core Workflow";
  }
  if (workflowMode === "writer_only") {
    return "Writer Only";
  }
  return workflowMode;
}

function normalizeSummaryScore(score?: number) {
  if (typeof score !== "number" || !Number.isFinite(score)) {
    return undefined;
  }

  const normalized = score > 10 ? score / 10 : score;
  return Math.round(normalized * 10) / 10;
}

function getQualityLevel(
  score?: number
): StoredArticleGenerationSummary["qualityLevel"] {
  if (typeof score !== "number") {
    return undefined;
  }
  if (score >= 9) {
    return "excellent";
  }
  if (score >= 7.5) {
    return "good";
  }
  if (score >= 6) {
    return "average";
  }
  return "poor";
}

function inferTitleFromDraft(content: string) {
  return content
    .split("\n")
    .map((line) => line.replace(/^#\s*/, "").trim())
    .find(Boolean);
}

function getCurrentBeijingIso() {
  const beijingTime = new Date(Date.now() + 8 * 60 * 60 * 1000);
  return `${beijingTime.toISOString().slice(0, 19)}+08:00`;
}

function toBeijingIso(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return getCurrentBeijingIso();
  }

  const beijingTime = new Date(date.getTime() + 8 * 60 * 60 * 1000);
  return `${beijingTime.toISOString().slice(0, 19)}+08:00`;
}
