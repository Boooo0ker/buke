import type { WorkflowMode } from "@/lib/types/article";

export type HistoryTaskItem = {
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

type HistoryPanelProps = {
  tasks: HistoryTaskItem[];
  activeTaskId: string | null;
  isLoading: boolean;
  onRefresh: () => void;
  onOpenTask: (taskId: string) => void;
  onArchiveTask: (taskId: string) => void;
};

export function HistoryPanel({
  tasks,
  activeTaskId,
  isLoading,
  onRefresh,
  onOpenTask,
  onArchiveTask
}: HistoryPanelProps) {
  return (
    <section className="mt-6 rounded border border-white/10 bg-white/5 p-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-slate-200">文章库</p>
          <p className="mt-1 text-xs text-slate-400">最近 20 篇独立文章</p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={isLoading}
          className="rounded bg-white/10 px-3 py-2 text-xs font-semibold text-blue-100 transition hover:bg-white/15 disabled:opacity-50"
        >
          刷新
        </button>
      </div>

      <div className="mt-3 max-h-80 space-y-2 overflow-auto pr-1">
        {tasks.length ? (
          tasks.map((task) => (
            <article
              key={task.id}
              className={`rounded border p-3 text-xs transition ${
                activeTaskId === task.id
                  ? "border-blue-300 bg-blue-300/10"
                  : "border-white/10 bg-white/[0.04]"
              }`}
            >
              <button
                type="button"
                onClick={() => onOpenTask(task.id)}
                className="block w-full text-left"
              >
                <strong className="line-clamp-2 text-sm text-white">
                  {task.currentTitle || "未生成正文"}
                </strong>
                <span className="mt-2 block text-slate-300">
                  {formatWorkflowMode(task.workflowMode as WorkflowMode)} · v
                  {task.currentVersion} · {formatStatus(task.status)}
                </span>
                <span className="mt-1 block text-slate-400">
                  {formatReadiness(task.publicationReadiness)}
                </span>
              </button>
              <div className="mt-2 flex items-center justify-between gap-2 text-slate-500">
                <span>{formatDate(task.updatedAt)}</span>
                <button
                  type="button"
                  onClick={() => onArchiveTask(task.id)}
                  className="rounded bg-white/10 px-2 py-1 text-[11px] font-semibold text-slate-300 hover:bg-white/15"
                >
                  归档
                </button>
              </div>
            </article>
          ))
        ) : (
          <p className="rounded border border-white/10 bg-white/[0.04] p-3 text-xs text-slate-400">
            暂无本地历史任务。
          </p>
        )}
      </div>
    </section>
  );
}

function formatWorkflowMode(mode: WorkflowMode) {
  const labels: Record<WorkflowMode, string> = {
    mock: "历史演示流程",
    writer_only: "历史 Writer 流程",
    minimax_core: "历史核心链路",
    minimax_verified_draft: "交付真实流程"
  };
  return labels[mode] ?? mode;
}

function formatStatus(status: string) {
  const labels: Record<string, string> = {
    draft: "草稿",
    running: "运行中",
    passed: "已通过",
    rejected: "已打回",
    manual_review: "人工介入",
    blocked: "素材不足被阻断",
    failed: "运行失败"
  };
  return labels[status] ?? status;
}

function formatReadiness(readiness: string) {
  const labels: Record<string, string> = {
    not_checked: "尚未核验",
    source_text_checked: "已完成来源文本对照核验",
    requires_manual_verification: "待人工外部核验",
    blocked_by_data_risk: "数据风险未解除"
  };
  return labels[readiness] ?? readiness;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}
