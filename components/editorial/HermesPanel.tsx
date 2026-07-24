import { useState } from "react";
import type { HermesStyleContext } from "@/lib/types/article";

type HermesStatus = {
  enabled: boolean;
  status: string;
  baseUrl: string;
  model: string;
  message: string;
};

type HermesPanelProps = {
  taskId: string | null;
  versionId: string | null;
  versionTitle: string;
  hermesStyleEnabled: boolean;
  hermesStyleContext?: HermesStyleContext;
  isFinalApprovedVersion?: boolean;
  adoptionReason?: string | null;
  onHermesStyleEnabledChange: (enabled: boolean) => void;
  onRefreshTask: () => Promise<void>;
};

export function HermesPanel({
  taskId,
  versionId,
  versionTitle,
  hermesStyleEnabled,
  hermesStyleContext,
  isFinalApprovedVersion,
  adoptionReason,
  onHermesStyleEnabledChange,
  onRefreshTask
}: HermesPanelProps) {
  const [status, setStatus] = useState<HermesStatus | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [reason, setReason] = useState(adoptionReason ?? "");
  const [styleTags, setStyleTags] = useState("技术导向, 表达克制");
  const [feedback, setFeedback] = useState("");
  const [message, setMessage] = useState("");

  async function checkStatus() {
    setIsLoading(true);
    try {
      const response = await fetch("/api/integrations/hermes/status");
      setStatus((await response.json()) as HermesStatus);
    } finally {
      setIsLoading(false);
    }
  }

  async function approve() {
    if (!taskId || !versionId) return;
    setMessage("");
    const response = await fetch(
      `/api/tasks/${taskId}/versions/${versionId}/approve`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          adoptionReason: reason,
          styleTags: splitList(styleTags),
          editorFeedback: splitList(feedback)
        })
      }
    );
    const payload = (await response.json().catch(() => null)) as
      | { error?: string }
      | null;
    if (!response.ok) {
      setMessage(payload?.error ?? "标记最终采用稿失败。");
      return;
    }
    setMessage("已标记为最终采用稿，尚未自动同步 Hermes。");
    await onRefreshTask();
  }

  async function sync(syncType: "editor_feedback" | "excellent_example") {
    if (!taskId || !versionId) return;
    if (!window.confirm("同步到 Hermes 调性记忆？\n\n系统将保存你确认的编辑经验与风格标签，用于后续文章生成。默认不会同步完整正文，也不会将文章中的事实数据作为长期知识保存。")) {
      return;
    }
    setMessage("");
    const response = await fetch(
      `/api/tasks/${taskId}/versions/${versionId}/hermes-sync`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          syncType,
          adoptionReason: reason,
          styleTags: splitList(styleTags),
          editorFeedback: splitList(feedback),
          selectedExcerpt: ""
        })
      }
    );
    const payload = (await response.json().catch(() => null)) as
      | { error?: string; duplicated?: boolean }
      | null;
    if (!response.ok) {
      setMessage(payload?.error ?? "Hermes 同步失败。");
      return;
    }
    setMessage(payload?.duplicated ? "相同内容已同步过 Hermes。" : "Hermes 同步成功。");
    await onRefreshTask();
  }

  return (
    <section className="rounded border border-line bg-white p-5 shadow-soft">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h3 className="text-lg font-semibold">Hermes 调性记忆</h3>
          <p className="mt-1 text-sm leading-6 text-slate-500">
            用于调性记忆、编辑反馈和优秀案例经验沉淀，不作为事实来源。
          </p>
        </div>
        <button
          type="button"
          onClick={checkStatus}
          disabled={isLoading}
          className="rounded border border-line bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          检测连接
        </button>
      </div>

      {status && (
        <p className="mt-3 rounded border border-line bg-slate-50 p-3 text-sm text-slate-600">
          {status.enabled ? status.status : "未启用"} · {status.model} ·{" "}
          {status.message}
        </p>
      )}

      <label className="mt-4 flex gap-3 rounded border border-line bg-slate-50 p-3 text-sm text-slate-700">
        <input
          type="checkbox"
          checked={hermesStyleEnabled}
          onChange={(event) => onHermesStyleEnabledChange(event.target.checked)}
          className="mt-1"
        />
        <span>
          <strong className="block">使用 Hermes 调性记忆优化本篇表达</strong>
          <span className="mt-1 block text-xs leading-5 text-slate-500">
            启用后，系统将在写作前调取已沉淀的风格规则与编辑经验。Hermes
            记忆不会作为当前文章的事实依据。
          </span>
        </span>
      </label>

      {hermesStyleContext && (
        <details className="mt-4 rounded border border-line bg-slate-50 p-3 text-sm">
          <summary className="cursor-pointer font-semibold text-slate-700">
            本次使用的调性记忆
          </summary>
          <ContextList title="推荐风格" items={hermesStyleContext.toneRules} />
          <ContextList title="禁用表达" items={hermesStyleContext.avoidPatterns} />
          <ContextList title="标题建议" items={hermesStyleContext.titleGuidance} />
          <ContextList title="结构建议" items={hermesStyleContext.structuralGuidance} />
          <ContextList
            title="参考经验"
            items={hermesStyleContext.relevantEditorialLessons}
          />
          <p className="mt-3 text-xs text-amber-700">
            以上内容仅用于写作风格指导，不属于当前文章事实来源。
          </p>
        </details>
      )}

      <div className="mt-5 rounded border border-line bg-slate-50 p-4">
        <p className="text-sm font-semibold text-slate-800">最终版本操作</p>
        <p className="mt-1 text-xs text-slate-500">
          当前版本：{versionTitle || "未选择版本"}
        </p>
        <input
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder="采用原因，必填"
          className="mt-3 w-full rounded border border-line px-3 py-2 text-sm"
        />
        <input
          value={styleTags}
          onChange={(event) => setStyleTags(event.target.value)}
          placeholder="风格标签，用逗号分隔"
          className="mt-3 w-full rounded border border-line px-3 py-2 text-sm"
        />
        <textarea
          value={feedback}
          onChange={(event) => setFeedback(event.target.value)}
          placeholder="编辑反馈，用换行或逗号分隔"
          className="mt-3 min-h-20 w-full rounded border border-line px-3 py-2 text-sm"
        />
        {message && <p className="mt-3 text-sm text-slate-600">{message}</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={approve}
            disabled={!taskId || !versionId || !reason.trim()}
            className="rounded bg-ink px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            标记为最终采用稿
          </button>
          <button
            type="button"
            onClick={() => sync("editor_feedback")}
            disabled={!isFinalApprovedVersion}
            className="rounded border border-line bg-white px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50"
          >
            同步编辑反馈到 Hermes
          </button>
          <button
            type="button"
            onClick={() => sync("excellent_example")}
            disabled={!isFinalApprovedVersion}
            className="rounded border border-line bg-white px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50"
          >
            标记为优秀案例并同步 Hermes
          </button>
        </div>
      </div>
    </section>
  );
}

function ContextList({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="mt-3">
      <p className="font-semibold text-slate-700">{title}</p>
      <ul className="mt-1 list-disc space-y-1 pl-5 text-slate-600">
        {items.length ? items.map((item) => <li key={item}>{item}</li>) : <li>暂无</li>}
      </ul>
    </div>
  );
}

function splitList(value: string) {
  return value
    .split(/[\n,，]/)
    .map((item) => item.trim())
    .filter(Boolean);
}
