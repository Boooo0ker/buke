"use client";

import { useState } from "react";
import type {
  ArticleTask,
  SourceDocument,
  SourceDocumentType
} from "@/lib/types/article";

type QualityPanelProps = {
  task: ArticleTask | null;
  isRunning?: boolean;
  onAddSupplementalData?: (source: SourceDocument) => void;
  onAddSupplementalDataAndRerun?: (source: SourceDocument) => void;
};

const scoreItems = [
  { key: "titleScore", label: "标题" },
  { key: "structureScore", label: "结构" },
  { key: "dataScore", label: "数据" },
  { key: "readabilityScore", label: "阅读" },
  { key: "lengthScore", label: "篇幅" }
] as const;

export function QualityPanel({
  task,
  isRunning = false,
  onAddSupplementalData,
  onAddSupplementalDataAndRerun
}: QualityPanelProps) {
  const score = task?.qualityScore;
  const manualReview = task?.status === "manual_review";
  const shouldShowSupplementWindow =
    Boolean(score) && (!score?.passed || (score?.dataScore ?? 10) < 7.5);

  return (
    <section className="rounded border border-line bg-white p-5 shadow-soft">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-medium text-signal">Quality Gate</p>
          <h3 className="mt-1 text-lg font-semibold">质检结果面板</h3>
        </div>
        <div className="text-sm text-slate-500">
          revisionCount：<strong className="text-ink">{task?.revisionCount ?? 0}</strong>
        </div>
      </div>

      {score ? (
        <div className="mt-5 grid gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
          <div className="space-y-3">
            {scoreItems.map((item) => (
              <div key={item.key}>
                <div className="flex justify-between text-sm">
                  <span>{item.label}</span>
                  <strong>{score[item.key].toFixed(1)}</strong>
                </div>
                <div className="mt-2 h-2 rounded bg-slate-100">
                  <div
                    className="h-2 rounded bg-signal"
                    style={{ width: `${score[item.key] * 10}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="rounded border border-line bg-slate-50 p-4">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-sm text-slate-500">加权总分</span>
              <strong className="text-3xl text-ink">{score.totalScore.toFixed(1)}</strong>
              <span
                className={`rounded px-2 py-1 text-xs font-semibold ${
                  score.passed
                    ? "bg-emerald-100 text-emerald-700"
                    : manualReview
                      ? "bg-rose-100 text-rose-700"
                      : "bg-orange-100 text-orange-700"
                }`}
              >
                {score.passed ? "通过" : manualReview ? "建议人工介入" : "打回"}
              </span>
            </div>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <div>
                <h4 className="text-sm font-semibold">打回原因</h4>
                <ul className="mt-2 space-y-2 text-sm leading-6 text-slate-600">
                  {score.reasons.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h4 className="text-sm font-semibold">修改建议</h4>
                <ul className="mt-2 space-y-2 text-sm leading-6 text-slate-600">
                  {score.revisionSuggestions.map((suggestion) => (
                    <li key={suggestion}>{suggestion}</li>
                  ))}
                </ul>
              </div>
            </div>
            {manualReview && (
              <div className="mt-4 rounded border border-rose-200 bg-rose-50 p-3 text-sm font-semibold text-rose-700">
                连续两轮未达标，建议人工介入
              </div>
            )}
            {task?.isRealDraft && (
              <div className="mt-4 rounded border border-amber-200 bg-amber-50 p-3 text-sm leading-6 text-amber-800">
                裁判基于真实初稿、来源文本核验报告和发布准备状态自动判断；外部事实确认仍需编辑在发布前完成。
              </div>
            )}
            {shouldShowSupplementWindow && (
              <SupplementalDataWindow
                isRunning={isRunning}
                onAdd={onAddSupplementalData}
                onAddAndRerun={onAddSupplementalDataAndRerun}
              />
            )}
          </div>
        </div>
      ) : (
        <div className="mt-5 rounded border border-dashed border-line bg-slate-50 p-6 text-sm text-slate-500">
          工作流完成裁判步骤后显示五项评分、加权总分和最终裁定。
        </div>
      )}
    </section>
  );
}

function SupplementalDataWindow({
  isRunning,
  onAdd,
  onAddAndRerun
}: {
  isRunning: boolean;
  onAdd?: (source: SourceDocument) => void;
  onAddAndRerun?: (source: SourceDocument) => void;
}) {
  const [title, setTitle] = useState("");
  const [sourceType, setSourceType] =
    useState<SourceDocumentType>("financial_report");
  const [publisher, setPublisher] = useState("");
  const [publishedAt, setPublishedAt] = useState("");
  const [url, setUrl] = useState("");
  const [content, setContent] = useState("");
  const [status, setStatus] = useState("");

  const canSave = content.trim().length >= 20;

  function buildSource(): SourceDocument {
    return {
      id: `source-supplement-${Date.now()}`,
      title: title.trim() || "编辑补充关键数据",
      sourceType,
      publisher: publisher.trim() || "编辑补充",
      publishedAt: publishedAt.trim() || undefined,
      url: url.trim() || undefined,
      content: content.trim(),
      externallyFetched: false,
      externalVerificationStatus: "not_performed",
      note: "由编辑在裁判数据分偏低后补充，用于下一轮数据官核验。"
    };
  }

  function resetForm() {
    setTitle("");
    setPublisher("");
    setPublishedAt("");
    setUrl("");
    setContent("");
  }

  function saveOnly() {
    if (!canSave || !onAdd) {
      return;
    }
    onAdd(buildSource());
    resetForm();
    setStatus("已加入核验来源，可在来源步骤继续编辑。");
  }

  function saveAndRerun() {
    if (!canSave || !onAddAndRerun) {
      return;
    }
    onAddAndRerun(buildSource());
    resetForm();
    setStatus("已加入核验来源，正在重新运行。");
  }

  return (
    <div className="mt-4 rounded border border-blue-200 bg-blue-50 p-4">
      <div className="flex flex-col gap-1">
        <h4 className="text-sm font-semibold text-blue-900">补充数据窗口</h4>
        <p className="text-sm leading-6 text-blue-700">
          粘贴公告、财报、采访原文或权威报道里的关键数据。保存后会作为新的核验来源参与下一轮数据官与裁判判断。
        </p>
      </div>

      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="来源标题"
          className="rounded border border-blue-100 bg-white px-3 py-2 text-sm outline-none focus:border-blue-400"
        />
        <select
          value={sourceType}
          onChange={(event) =>
            setSourceType(event.target.value as SourceDocumentType)
          }
          className="rounded border border-blue-100 bg-white px-3 py-2 text-sm outline-none focus:border-blue-400"
        >
          <option value="financial_report">财报</option>
          <option value="company_announcement">企业公告</option>
          <option value="media_report">媒体报道</option>
          <option value="interview_transcript">采访原文</option>
          <option value="user_material">用户素材</option>
          <option value="other">其他</option>
        </select>
        <input
          value={publisher}
          onChange={(event) => setPublisher(event.target.value)}
          placeholder="发布主体"
          className="rounded border border-blue-100 bg-white px-3 py-2 text-sm outline-none focus:border-blue-400"
        />
        <input
          value={publishedAt}
          onChange={(event) => setPublishedAt(event.target.value)}
          placeholder="发布时间"
          className="rounded border border-blue-100 bg-white px-3 py-2 text-sm outline-none focus:border-blue-400"
        />
        <input
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          placeholder="原始链接（可选）"
          className="rounded border border-blue-100 bg-white px-3 py-2 text-sm outline-none focus:border-blue-400 md:col-span-2"
        />
      </div>

      <textarea
        value={content}
        onChange={(event) => setContent(event.target.value)}
        placeholder="补充数据正文，例如公告原文、财报段落、数据口径说明、发布日期和出处。"
        className="mt-3 min-h-32 w-full resize-y rounded border border-blue-100 bg-white px-3 py-2 text-sm leading-6 outline-none focus:border-blue-400"
      />

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={saveOnly}
          disabled={!canSave || isRunning}
          className="rounded border border-blue-200 bg-white px-4 py-2 text-sm font-semibold text-blue-700 transition hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50"
        >
          保存为核验来源
        </button>
        <button
          type="button"
          onClick={saveAndRerun}
          disabled={!canSave || isRunning}
          className="rounded bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          保存并重新运行
        </button>
        {status && <span className="text-sm text-blue-700">{status}</span>}
      </div>
    </div>
  );
}
