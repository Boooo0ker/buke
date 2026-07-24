import type { AgentRunRecord } from "@/lib/types/article";
import type { AgentMeta } from "@/lib/agents/agentMeta";
import {
  agentStatusClass,
  agentStatusLabel,
  formatDuration
} from "./statusLabels";

type AgentCardProps = {
  meta: AgentMeta;
  run: AgentRunRecord;
  expanded: boolean;
  onToggle: () => void;
  onRetry?: (agentId: string) => void;
  isRetrying?: boolean;
};

export function AgentCard({ meta, run, expanded, onToggle, onRetry, isRetrying }: AgentCardProps) {
  return (
    <article className="rounded border border-line bg-slate-50 p-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold">{meta.name}</h3>
          <p className="mt-1 text-xs text-slate-500">{meta.role}</p>
        </div>
        <span
          className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium ${agentStatusClass(run.status)}`}
        >
          {run.status === "running" && (
            <span className="h-2 w-2 animate-pulse rounded-full bg-blue-600" />
          )}
          {agentStatusLabel[run.status]}
        </span>
      </div>

      <span
        className={`mt-3 inline-flex rounded px-2 py-1 text-xs font-semibold ${
          run.executionProvider === "minimax"
            ? "bg-emerald-100 text-emerald-700"
            : "bg-slate-200 text-slate-600"
        }`}
      >
        {run.executionProvider === "minimax" ? "真实执行" : "历史演示"}
      </span>

      <dl className="mt-3 grid grid-cols-2 gap-2 text-xs text-slate-500">
        <div>
          <dt>开始时间</dt>
          <dd className="mt-1 text-slate-700">{formatTime(run.startedAt)}</dd>
        </div>
        <div>
          <dt>完成时间</dt>
          <dd className="mt-1 text-slate-700">{formatTime(run.finishedAt)}</dd>
        </div>
        <div>
          <dt>耗时</dt>
          <dd className="mt-1 text-slate-700">{formatDuration(run.durationMs)}</dd>
        </div>
        <div>
          <dt>输出状态</dt>
          <dd className="mt-1 text-slate-700">
            {run.errorMessage ? "有错误" : run.output ? "已生成" : "待生成"}
          </dd>
        </div>
      </dl>

      <p className="mt-3 text-sm leading-6 text-slate-600">
        {run.summary || "等待工作流执行。"}
      </p>

      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={onToggle}
          className="rounded border border-line bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-signal hover:text-signal"
        >
          {expanded ? "收起完整输出" : "展开查看完整输出"}
        </button>

        {run.status === "failed" && onRetry && (
          <button
            type="button"
            onClick={() => onRetry(meta.id)}
            disabled={isRetrying}
            className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700 transition hover:bg-amber-100 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isRetrying ? "重试中..." : "重试此步骤"}
          </button>
        )}
      </div>

      {expanded && (
        <pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap rounded border border-line bg-white p-3 text-xs leading-5 text-slate-700">
          {run.errorMessage || run.output || "暂无完整输出。"}
        </pre>
      )}
    </article>
  );
}

function formatTime(value: string | null) {
  if (!value) {
    return "-";
  }

  return new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  }).format(new Date(value));
}
