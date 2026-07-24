import { useMemo, useState } from "react";
import type { DataCheckReport, FreshnessCheckConfig } from "@/lib/types/article";
import type { ArticleVersionPreview } from "./ArticleResult";

type RevisionAssistantProps = {
  taskId: string | null;
  selectedVersion: ArticleVersionPreview | null;
  freshnessCheckConfig: FreshnessCheckConfig;
  onVersionCreated: (taskId: string, versionNumber: number) => Promise<void>;
};

type RevisionMessage = {
  id: string;
  role: string;
  action: string;
  content: string;
  metadata: unknown;
  linkedArticleVersionId: string | null;
  createdAt: string;
};

type RevisionThread = {
  id: string;
  messages: RevisionMessage[];
};

const quickPrompts = [
  "标题更有传播力",
  "导语更直接",
  "降低 AI 味",
  "强化技术分析",
  "改成投资者视角",
  "压缩篇幅",
  "改成视频号口播方向"
];

export function RevisionAssistant({
  taskId,
  selectedVersion,
  freshnessCheckConfig,
  onVersionCreated
}: RevisionAssistantProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [thread, setThread] = useState<RevisionThread | null>(null);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [notice, setNotice] = useState("");
  const [lastReport, setLastReport] = useState<DataCheckReport | null>(null);

  const canOpen = Boolean(taskId && selectedVersion);
  const riskLabel = useMemo(() => {
    if (selectedVersion?.riskLevel === "high") {
      return "高风险";
    }
    if (selectedVersion?.riskLevel === "medium") {
      return "中风险";
    }
    if (selectedVersion?.riskLevel === "low") {
      return "低风险";
    }
    return "未核验";
  }, [selectedVersion?.riskLevel]);

  async function openPanel() {
    if (!taskId || !selectedVersion) {
      return;
    }

    setIsOpen(true);
    setNotice("");
    setLastReport(null);
    setIsLoading(true);
    try {
      const response = await fetch(
        `/api/tasks/${taskId}/versions/${selectedVersion.id}/revision-threads`,
        { method: "POST" }
      );
      const payload = (await response.json()) as { thread: RevisionThread };
      setThread(payload.thread);
    } catch {
      setNotice("对话修改线程创建失败。");
    } finally {
      setIsLoading(false);
    }
  }

  async function send(action: "suggest" | "create_version") {
    if (!thread || !input.trim() || !taskId) {
      return;
    }

    setIsLoading(true);
    setNotice(
      action === "create_version"
        ? "正在调用 MiniMax 修改文章并重新核验..."
        : "正在生成修改建议..."
    );
    try {
      const response = await fetch(`/api/revision-threads/${thread.id}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: input,
          action,
          freshnessCheckConfig
        })
      });
      const payload = (await response.json()) as {
        thread?: RevisionThread;
        version?: ArticleVersionPreview;
        dataCheckReport?: DataCheckReport;
        error?: string;
      };
      if (!response.ok) {
        throw new Error(payload.error ?? "对话修改失败");
      }

      if (payload.thread) {
        setThread(payload.thread);
      }
      if (payload.dataCheckReport) {
        setLastReport(payload.dataCheckReport);
      }
      setNotice(
        action === "create_version"
          ? `已生成 V${payload.version?.versionNumber ?? ""}，并完成来源文本对照核验。`
          : "修改建议已保存。"
      );
      setInput("");
      if (action === "create_version" && payload.version) {
        await onVersionCreated(taskId, payload.version.versionNumber);
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "对话修改失败");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <section className="rounded border border-line bg-white p-5 shadow-soft">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-lg font-semibold">对话修改助手</h3>
          <p className="mt-1 text-sm text-slate-500">
            基于已保存版本局部修改，不重新运行 Scout / Editor / Writer 全流程。
          </p>
        </div>
        <button
          type="button"
          onClick={openPanel}
          disabled={!canOpen || isLoading}
          className="rounded bg-ink px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          对话修改
        </button>
      </div>

      {isOpen && selectedVersion && (
        <div className="mt-5 grid gap-5 lg:grid-cols-[260px_minmax(0,1fr)]">
          <aside className="rounded border border-line bg-slate-50 p-4 text-sm">
            <p className="text-xs text-slate-500">当前基于版本</p>
            <p className="mt-1 font-semibold text-ink">V{selectedVersion.versionNumber}</p>
            <p className="mt-3 text-xs text-slate-500">生成时间</p>
            <p className="mt-1 text-slate-700">
              {new Date(selectedVersion.createdAt).toLocaleString("zh-CN")}
            </p>
            <p className="mt-3 text-xs text-slate-500">核验状态</p>
            <p className="mt-1 text-slate-700">
              {formatVerification(selectedVersion.verificationStatus)}
            </p>
            <p className="mt-3 text-xs text-slate-500">风险等级</p>
            <p className="mt-1 text-slate-700">{riskLabel}</p>
            <p className="mt-3 text-xs text-slate-500">是否最新版本</p>
            <p className="mt-1 text-slate-700">
              {selectedVersion.isCurrent ? "是" : "否"}
            </p>
          </aside>

          <div className="space-y-4">
            <div className="max-h-80 space-y-3 overflow-auto rounded border border-line bg-slate-50 p-4">
              {thread?.messages.length ? (
                thread.messages.map((message) => (
                  <div
                    key={message.id}
                    className={`rounded p-3 text-sm leading-6 ${
                      message.role === "user"
                        ? "bg-white text-slate-800"
                        : "bg-blue-50 text-slate-700"
                    }`}
                  >
                    <p className="text-xs font-semibold text-slate-500">
                      {message.role === "user" ? "你" : "AI 修改编辑"} ·{" "}
                      {formatAction(message.action)}
                    </p>
                    <p className="mt-1 whitespace-pre-wrap">{message.content}</p>
                    <BlockedRequests metadata={message.metadata} />
                  </div>
                ))
              ) : (
                <p className="text-sm text-slate-500">暂无对话消息。</p>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {quickPrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => setInput(prompt)}
                  className="rounded bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200"
                >
                  {prompt}
                </button>
              ))}
            </div>

            <textarea
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="请输入修改要求，例如：标题更有产业冲突感；导语压缩到100字以内；删除模板化表达；增加技术分析，但不要新增未提供的数据。"
              className="min-h-28 w-full resize-none rounded border border-line p-3 text-sm leading-6 outline-none focus:border-signal"
            />
            <p className="rounded border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-800">
              生成新版本将调用 MiniMax 修改与数据核验能力，并产生相应额度消耗。新增来源或修改原始事实时，请使用“重新运行全流程”。
            </p>
            {notice && (
              <p className="rounded border border-line bg-slate-50 p-3 text-sm text-slate-600">
                {notice}
              </p>
            )}
            {lastReport && (
              <p className="rounded border border-line bg-slate-50 p-3 text-sm text-slate-600">
                新版本核验：风险等级 {formatRisk(lastReport.overallRiskLevel)}，
                阻断陈述 {lastReport.blockedClaimsCount} 条。
              </p>
            )}
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => send("suggest")}
                disabled={isLoading || !input.trim()}
                className="rounded border border-line bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                仅给修改建议
              </button>
              <button
                type="button"
                onClick={() => send("create_version")}
                disabled={isLoading || !input.trim()}
                className="rounded bg-signal px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                应用修改并生成新版本
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function BlockedRequests({ metadata }: { metadata: unknown }) {
  const blockedRequests =
    typeof metadata === "object" && metadata !== null && "blockedRequests" in metadata
      ? (metadata as { blockedRequests?: unknown }).blockedRequests
      : null;

  if (!Array.isArray(blockedRequests) || blockedRequests.length === 0) {
    return null;
  }

  return (
    <div className="mt-2 rounded border border-rose-200 bg-rose-50 p-2 text-xs text-rose-700">
      <strong>已拦截的无来源请求：</strong>
      {blockedRequests.filter((item): item is string => typeof item === "string").join("；")}
    </div>
  );
}

function formatVerification(status?: string) {
  const labels: Record<string, string> = {
    not_checked: "未完成",
    source_text_checked: "来源文本核验已完成",
    requires_revision: "需修改后复核"
  };
  return labels[status ?? ""] ?? "未完成";
}

function formatAction(action: string) {
  const labels: Record<string, string> = {
    suggest: "修改建议",
    create_version: "生成版本",
    version_created: "新版本",
    verification_result: "核验结果"
  };
  return labels[action] ?? action;
}

function formatRisk(risk: string) {
  return risk === "low" ? "低" : risk === "medium" ? "中" : "高";
}
