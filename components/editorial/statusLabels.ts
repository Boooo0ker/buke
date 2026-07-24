import type { AgentStatus, ArticleTaskStatus } from "@/lib/types/article";

export const agentStatusLabel: Record<AgentStatus, string> = {
  idle: "等待中",
  running: "运行中",
  completed: "已完成",
  failed: "失败",
  rejected: "被打回"
};

export const taskStatusLabel: Record<ArticleTaskStatus, string> = {
  draft: "草稿",
  running: "运行中",
  passed: "已通过",
  rejected: "已打回",
  manual_review: "人工介入",
  blocked: "已阻断",
  failed: "失败"
};

export function agentStatusClass(status: AgentStatus) {
  const classes: Record<AgentStatus, string> = {
    idle: "bg-slate-200 text-slate-600",
    running: "bg-blue-100 text-blue-700",
    completed: "bg-emerald-100 text-emerald-700",
    failed: "bg-rose-100 text-rose-700",
    rejected: "bg-orange-100 text-orange-700"
  };
  return classes[status];
}

export function taskStatusClass(status: ArticleTaskStatus) {
  const classes: Record<ArticleTaskStatus, string> = {
    draft: "bg-slate-100 text-slate-700",
    running: "bg-blue-100 text-blue-700",
    passed: "bg-emerald-100 text-emerald-700",
    rejected: "bg-orange-100 text-orange-700",
    manual_review: "bg-rose-100 text-rose-700",
    blocked: "bg-amber-100 text-amber-700",
    failed: "bg-rose-100 text-rose-700"
  };
  return classes[status];
}

export function formatDuration(durationMs: number | null) {
  if (durationMs === null) {
    return "-";
  }

  if (durationMs < 1000) {
    return `${durationMs}ms`;
  }

  return `${(durationMs / 1000).toFixed(1)}s`;
}
