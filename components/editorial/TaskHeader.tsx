import type { ArticleTask } from "@/lib/types/article";
import { taskStatusClass, taskStatusLabel } from "./statusLabels";

type TaskHeaderProps = {
  task: ArticleTask | null;
};

export function TaskHeader({ task }: TaskHeaderProps) {
  const status = task?.status ?? "draft";

  if (!task) {
    return (
      <header className="flex flex-col gap-4 border-b border-line pb-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <p className="text-sm font-medium text-signal">科技媒体后台</p>
          <h2 className="mt-2 text-2xl font-semibold">新文章工作区</h2>
          <p className="mt-1 text-sm text-slate-500">
            请粘贴新素材并运行工作流。首次生成后，该文章将以 V1 保存到文章库。
          </p>
        </div>
      </header>
    );
  }

  return (
    <header className="flex flex-col gap-4 border-b border-line pb-5 lg:flex-row lg:items-center lg:justify-between">
      <div>
        <p className="text-sm font-medium text-signal">科技媒体后台</p>
        <h2 className="mt-2 text-2xl font-semibold">
          {task.draftTitle || "芯师爷 AI 编辑部"}
        </h2>
      </div>

      <div className="grid gap-3 text-sm sm:grid-cols-4">
        <div className="rounded border border-line bg-white px-4 py-3 shadow-soft">
          <p className="text-xs text-slate-500">文章编号</p>
          <p className="mt-1 max-w-44 truncate font-semibold">
            {task.id.slice(0, 12)}...
          </p>
        </div>
        <div className="rounded border border-line bg-white px-4 py-3 shadow-soft">
          <p className="text-xs text-slate-500">文章状态</p>
          <span
            className={`mt-1 inline-flex rounded px-2 py-1 text-xs font-semibold ${taskStatusClass(status)}`}
          >
            {taskStatusLabel[status]}
          </span>
        </div>
        <div className="rounded border border-line bg-white px-4 py-3 shadow-soft">
          <p className="text-xs text-slate-500">当前版本</p>
          <p className="mt-1 font-semibold">V{task.currentVersion}</p>
        </div>
        <div className="rounded border border-line bg-white px-4 py-3 shadow-soft">
          <p className="text-xs text-slate-500">发布状态</p>
          <p className="mt-1 max-w-52 text-sm font-semibold text-slate-800">
            {getPublicationMessage(task)}
          </p>
        </div>
      </div>
    </header>
  );
}

function getPublicationMessage(task: ArticleTask | null) {
  if (!task?.isRealDataChecker) {
    return "尚未完成真实数据核验";
  }

  if (task.publicationReadiness === "blocked_by_data_risk") {
    if (task.dataCheckReport?.freshnessCheckResult === "failed") {
      return "核心时效数据超过 48 小时窗口，不得作为最新核心数据直接发布。";
    }
    return "数据风险未解除，不可发布。";
  }

  return "已完成来源文本对照核验，待人工完成外部事实核验后进入发布审核。";
}
