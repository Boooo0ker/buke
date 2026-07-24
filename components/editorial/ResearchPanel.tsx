import { useState } from "react";
import type {
  ExternalSourceCandidate,
  ResearchSessionSummary
} from "@/lib/types/article";

type ResearchPanelProps = {
  taskId: string | null;
  isRunning: boolean;
  sessions: ResearchSessionSummary[];
  candidatesBySession: Record<string, ExternalSourceCandidate[]>;
  onStartResearch: () => void;
  onAdoptCandidates: (sessionId: string, candidateIds: string[]) => void;
  onGenerateVersion: (sessionId: string) => void;
  onRefreshSessions: () => void;
  researchError: string;
};

export function ResearchPanel({
  taskId,
  isRunning,
  sessions,
  candidatesBySession,
  onStartResearch,
  onAdoptCandidates,
  onGenerateVersion,
  onRefreshSessions,
  researchError
}: ResearchPanelProps) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [expandedCandidateId, setExpandedCandidateId] = useState<string | null>(
    null
  );

  const latestSession = sessions[0] ?? null;
  const latestCandidates = latestSession
    ? candidatesBySession[latestSession.id] ?? []
    : [];

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  function selectRecommended() {
    const recommendedIds = latestCandidates
      .filter((c) => c.recommendedForAdoption && c.reliabilityTier !== "D_rejected")
      .map((c) => c.id);
    setSelectedIds(new Set(recommendedIds));
  }

  function handleAdopt() {
    if (!latestSession || selectedIds.size === 0) {
      return;
    }
    onAdoptCandidates(latestSession.id, Array.from(selectedIds));
    setSelectedIds(new Set());
  }

  function handleGenerate() {
    if (!latestSession) {
      return;
    }
    onGenerateVersion(latestSession.id);
  }

  if (!taskId) {
    return (
      <div className="flex min-h-[420px] items-center justify-center rounded border border-dashed border-line bg-slate-50 text-sm text-slate-500">
        请先生成并保存文章，再进行联网补充研究。
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onStartResearch}
          disabled={isRunning}
          className="rounded bg-signal px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isRunning ? "正在搜索..." : "联网补充资料"}
        </button>
        <button
          type="button"
          onClick={onRefreshSessions}
          disabled={isRunning}
          className="rounded border border-line bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
        >
          刷新
        </button>
        {latestSession && (
          <span className="text-xs text-slate-500">
            最近会话：{formatSessionStatus(latestSession.status)} ·{" "}
            {latestSession.candidateCount} 个候选 ·{" "}
            {latestSession.adoptedCount} 个已采纳
          </span>
        )}
      </div>

      {researchError && (
        <div className="rounded border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {researchError}
        </div>
      )}

      {latestSession?.status === "searching" && (
        <div className="rounded border border-blue-200 bg-blue-50 p-4 text-sm text-blue-700">
          正在联网搜索可靠信源，请稍候...
        </div>
      )}

      {latestSession?.status === "failed" && (
        <div className="rounded border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          搜索失败：{latestSession.errorMessage ?? "未知错误"}
        </div>
      )}

      {latestSession?.status === "results_ready" && latestCandidates.length > 0 && (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={selectRecommended}
              className="rounded border border-line bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
            >
              选择推荐来源
            </button>
            <button
              type="button"
              onClick={handleAdopt}
              disabled={selectedIds.size === 0}
              className="rounded bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              采纳选中来源 ({selectedIds.size})
            </button>
            <span className="text-xs text-slate-500">
              A/B 级来源可采纳为核心证据，C 级仅作线索
            </span>
          </div>

          <div className="space-y-3">
            {latestCandidates.map((candidate) => (
              <CandidateCard
                key={candidate.id}
                candidate={candidate}
                selected={selectedIds.has(candidate.id)}
                expanded={expandedCandidateId === candidate.id}
                onSelect={() => toggleSelect(candidate.id)}
                onToggle={() =>
                  setExpandedCandidateId((prev) =>
                    prev === candidate.id ? null : candidate.id
                  )
                }
              />
            ))}
          </div>
        </>
      )}

      {latestSession?.status === "sources_adopted" && (
        <>
          <div className="rounded border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
            已采纳 {latestSession.adoptedCount} 个来源。
            {latestSession.resultSummary && (
              <p className="mt-2 text-emerald-600">
                {latestSession.resultSummary}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={handleGenerate}
            disabled={isRunning}
            className="rounded bg-signal px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            采纳来源并生成补充版
          </button>
          {latestCandidates.length > 0 && (
            <div className="space-y-3">
              <h4 className="text-sm font-semibold text-slate-700">
                已采纳来源
              </h4>
              {latestCandidates
                .filter((c) => c.adopted)
                .map((candidate) => (
                  <CandidateCard
                    key={candidate.id}
                    candidate={candidate}
                    selected={false}
                    expanded={expandedCandidateId === candidate.id}
                    onSelect={() => {}}
                    onToggle={() =>
                      setExpandedCandidateId((prev) =>
                        prev === candidate.id ? null : candidate.id
                      )
                    }
                    disabled
                  />
                ))}
            </div>
          )}
        </>
      )}

      {sessions.length > 1 && (
        <div className="border-t border-line pt-4">
          <h4 className="text-sm font-semibold text-slate-700">历史研究会话</h4>
          <div className="mt-2 space-y-2">
            {sessions.slice(1).map((session) => (
              <div
                key={session.id}
                className="rounded border border-line bg-slate-50 p-3 text-xs text-slate-600"
              >
                <div className="flex items-center justify-between">
                  <span>{formatSessionStatus(session.status)}</span>
                  <span>
                    {session.candidateCount} 个候选 · {session.adoptedCount} 个采纳
                  </span>
                </div>
                {session.resultSummary && (
                  <p className="mt-1 text-slate-500">{session.resultSummary}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function CandidateCard({
  candidate,
  selected,
  expanded,
  onSelect,
  onToggle,
  disabled = false
}: {
  candidate: ExternalSourceCandidate;
  selected: boolean;
  expanded: boolean;
  onSelect: () => void;
  onToggle: () => void;
  disabled?: boolean;
}) {
  const tierColor = getTierColorClass(candidate.reliabilityTier);
  const tierLabel = getTierLabel(candidate.reliabilityTier);
  const canAdopt =
    candidate.reliabilityTier !== "D_rejected" &&
    candidate.externalRetrievalStatus === "retrieved";

  return (
    <div
      className={`rounded border p-4 transition ${tierColor} ${
        selected ? "ring-2 ring-signal ring-offset-1" : ""
      }`}
    >
      <div className="flex items-start gap-3">
        {!disabled && canAdopt && (
          <input
            type="checkbox"
            checked={selected}
            onChange={onSelect}
            className="mt-1"
          />
        )}
        <div className="flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onToggle}
              className="text-left text-sm font-semibold text-ink hover:underline"
            >
              {candidate.title}
            </button>
            <span
              className={`rounded px-2 py-0.5 text-xs font-semibold ${getTierBadgeClass(candidate.reliabilityTier)}`}
            >
              {tierLabel}
            </span>
            {candidate.recommendedForAdoption && (
              <span className="rounded bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                推荐采纳
              </span>
            )}
            {candidate.adopted && (
              <span className="rounded bg-blue-100 px-2 py-0.5 text-xs font-semibold text-blue-700">
                已采纳
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {candidate.publisher} · {candidate.domain}
            {" · "}
            {candidate.publishedAt
              ? new Date(candidate.publishedAt).toLocaleDateString("zh-CN")
              : "发布时间待确认"}
          </p>
          {candidate.evidenceSnippets.length > 0 && (
            <p className="mt-2 text-xs leading-5 text-slate-600">
              {candidate.evidenceSnippets[0]}
            </p>
          )}
          <p className="mt-1 text-xs text-slate-400">
            {candidate.reliabilityReason}
          </p>
        </div>
      </div>
      {expanded && (
        <div className="mt-3 border-t border-line/50 pt-3">
          {candidate.url && (
            <p className="text-xs text-slate-500">
              链接：
              <a
                href={candidate.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-signal hover:underline"
              >
                {candidate.url}
              </a>
            </p>
          )}
          {candidate.rawContent && (
            <div className="mt-2 max-h-48 overflow-y-auto rounded border border-line bg-white p-3 text-xs leading-5 text-slate-600">
              {candidate.rawContent.slice(0, 2000)}
              {candidate.rawContent.length > 2000 && "..."}
            </div>
          )}
          {candidate.evidenceSnippets.length > 1 && (
            <div className="mt-2 space-y-1">
              <p className="text-xs font-semibold text-slate-600">更多证据片段：</p>
              {candidate.evidenceSnippets.slice(1).map((snippet, i) => (
                <p key={i} className="text-xs text-slate-500">
                  {snippet}
                </p>
              ))}
            </div>
          )}
          <p className="mt-2 text-xs text-slate-400">
            来源类型：{candidate.sourceType} · 检索状态：{candidate.externalRetrievalStatus}
          </p>
        </div>
      )}
    </div>
  );
}

function formatSessionStatus(status: string): string {
  const labels: Record<string, string> = {
    not_requested: "未请求",
    searching: "搜索中",
    results_ready: "结果就绪",
    sources_adopted: "已采纳来源",
    failed: "搜索失败"
  };
  return labels[status] ?? status;
}

function getTierColorClass(tier: string): string {
  const colors: Record<string, string> = {
    A_primary_official: "border-green-300 bg-green-50",
    B_authoritative_secondary: "border-blue-300 bg-blue-50",
    C_lead_only: "border-gray-300 bg-gray-50",
    D_rejected: "border-red-300 bg-red-50"
  };
  return colors[tier] ?? "border-gray-300 bg-gray-50";
}

function getTierBadgeClass(tier: string): string {
  const classes: Record<string, string> = {
    A_primary_official: "bg-green-100 text-green-700",
    B_authoritative_secondary: "bg-blue-100 text-blue-700",
    C_lead_only: "bg-gray-100 text-gray-600",
    D_rejected: "bg-red-100 text-red-700"
  };
  return classes[tier] ?? "bg-gray-100 text-gray-600";
}

function getTierLabel(tier: string): string {
  const labels: Record<string, string> = {
    A_primary_official: "A 级",
    B_authoritative_secondary: "B 级",
    C_lead_only: "C 级",
    D_rejected: "D 级"
  };
  return labels[tier] ?? tier;
}
