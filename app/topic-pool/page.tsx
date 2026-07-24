"use client";

import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import type {
  TopicCandidate,
  TopicCategory,
  TopicSortBy,
  TopicSource
} from "@/lib/types/topicPool";

type TopicScanSessionSummary = {
  id: string;
  status: string;
  provider: string;
  timeWindowHours: number;
  startedAt: string;
  completedAt: string | null;
  totalRawResults: number;
  deduplicatedTopicCount: number;
  errorMessage: string | null;
};

type TopicPoolStepId = "scan" | "select" | "import";

type ManualImportedSource = {
  id: string;
  title: string;
  publisher: string;
  url: string;
  publishedAt: string;
  sourceTier: "A_primary_official" | "B_authoritative_original";
  rawContent: string;
};

const topicPoolSteps: {
  id: TopicPoolStepId;
  label: string;
  eyebrow: string;
  title: string;
  description: string;
}[] = [
  {
    id: "scan",
    label: "扫描",
    eyebrow: "Step 1",
    title: "先刷新选题池",
    description: "按时间范围、行业分类和信源策略扫描近期半导体新闻。"
  },
  {
    id: "select",
    label: "筛选",
    eyebrow: "Step 2",
    title: "选择值得写的选题",
    description: "比较潜力分、信源等级、产业价值和事实风险。"
  },
  {
    id: "import",
    label: "导入",
    eyebrow: "Step 3",
    title: "确认导入素材",
    description: "选择可作为核验材料的来源，然后进入写作流程。"
  }
];

const categories: { value: TopicCategory | "all"; label: string }[] = [
  { value: "all", label: "全部" },
  { value: "ai_chip", label: "AI芯片" },
  { value: "memory_hbm", label: "存储与HBM" },
  { value: "advanced_packaging", label: "先进封装" },
  { value: "foundry", label: "晶圆制造" },
  { value: "equipment_materials", label: "设备与材料" },
  { value: "eda_ip", label: "EDA与IP" },
  { value: "automotive_chip", label: "汽车芯片" },
  { value: "fundraising_listing", label: "融资上市" },
  { value: "earnings_orders", label: "财报订单" },
  { value: "policy_supply_chain", label: "政策与供应链" }
];

const sortOptions: { value: TopicSortBy; label: string }[] = [
  { value: "score", label: "爆款潜力最高" },
  { value: "publishedAt", label: "最新发布" },
  { value: "sourceTier", label: "信源等级最高" },
  { value: "industryImpact", label: "行业影响力最高" },
  { value: "businessValue", label: "招商价值最高" }
];

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export default function TopicPoolPage() {
  const [topics, setTopics] = useState<TopicCandidate[]>([]);
  const [sessions, setSessions] = useState<TopicScanSessionSummary[]>([]);
  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(null);
  const [timeWindowHours, setTimeWindowHours] = useState<24 | 48 | 72 | 168>(168);
  const [category, setCategory] = useState<TopicCategory | "all">("all");
  const [sortBy, setSortBy] = useState<TopicSortBy>("publishedAt");
  const [minScore, setMinScore] = useState(0);
  const [isScanning, setIsScanning] = useState(false);
  const [isCreatingArticle, setIsCreatingArticle] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [activeStepId, setActiveStepId] = useState<TopicPoolStepId>("scan");

  const selectedTopic = useMemo(
    () => topics.find((topic) => topic.id === selectedTopicId) ?? topics[0],
    [selectedTopicId, topics]
  );
  const latestSession = sessions[0];

  useEffect(() => {
    void loadTopics();
    void loadScans();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category, sortBy, minScore, timeWindowHours]);

  async function loadTopics() {
    const params = buildTopicListParams();
    const response = await fetch(`/api/topic-pool/topics?${params.toString()}`);
    if (!response.ok) {
      return;
    }
    const payload = (await response.json()) as { topics: TopicCandidate[] };
    setTopics(payload.topics);
    if (!selectedTopicId && payload.topics[0]) {
      setSelectedTopicId(payload.topics[0].id);
    }
  }

  async function loadScans() {
    const nextSessions = await fetchScanSessions();
    if (nextSessions) {
      setSessions(nextSessions);
    }
  }

  async function scanTopics() {
    setIsScanning(true);
    setErrorMessage("");
    const scanRequestedAt = Date.now();
    try {
      const response = await fetch("/api/topic-pool/scans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          timeWindowHours,
          maxResultsPerCategory: 5,
          categories: categories
            .filter((item) => item.value !== "all")
            .map((item) => item.value)
        })
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(payload?.error ?? "选题池扫描失败");
      }
      await loadTopics();
      await loadScans();
      setActiveStepId("select");
    } catch (error) {
      const recovered = await recoverCompletedScan(scanRequestedAt);
      if (!recovered) {
        setErrorMessage(error instanceof Error ? error.message : "选题池扫描失败");
      }
    } finally {
      setIsScanning(false);
    }
  }

  async function fetchScanSessions() {
    const response = await fetch("/api/topic-pool/scans");
    if (!response.ok) {
      return null;
    }
    const payload = (await response.json()) as { sessions: TopicScanSessionSummary[] };
    return payload.sessions;
  }

  async function recoverCompletedScan(scanRequestedAt: number) {
    for (let attempt = 0; attempt < 20; attempt += 1) {
      await wait(2000);
      const nextSessions = await fetchScanSessions();
      if (!nextSessions) {
        continue;
      }
      setSessions(nextSessions);
      const matchingSession = nextSessions.find(
        (session) => new Date(session.startedAt).getTime() >= scanRequestedAt - 5000
      );
      if (matchingSession?.status === "completed") {
        await loadTopics();
        setErrorMessage("");
        setActiveStepId("select");
        return true;
      }
      if (matchingSession?.status === "failed") {
        setErrorMessage(matchingSession.errorMessage ?? "选题池扫描失败");
        return true;
      }
    }
    return false;
  }

  async function ignoreTopic(topicId: string) {
    await fetch(`/api/topic-pool/topics/${topicId}/ignore`, { method: "PATCH" });
    await loadTopics();
  }

  async function deleteTopic(topic: TopicCandidate) {
    const confirmed = window.confirm(
      `确定删除这条选题？\n\n${topic.headline}\n\n删除后会同时移除它的来源记录。`
    );
    if (!confirmed) {
      return;
    }

    setErrorMessage("");
    const response = await fetch(`/api/topic-pool/topics/${topic.id}`, {
      method: "DELETE"
    });
    if (!response.ok) {
      setErrorMessage("删除选题失败，请稍后重试。");
      return;
    }
    setSelectedTopicId((current) => (current === topic.id ? null : current));
    await loadTopics();
  }

  async function clearCurrentTopics() {
    const confirmed = window.confirm(
      `确定清空当前筛选范围内的历史新闻？\n\n范围：${timeWindowLabel(timeWindowHours)} · ${categoryLabel(category)} · 最低潜力分 ${minScore}\n\n该操作会删除匹配选题及其来源记录。`
    );
    if (!confirmed) {
      return;
    }

    setErrorMessage("");
    const params = buildTopicListParams();
    const response = await fetch(`/api/topic-pool/topics?${params.toString()}`, {
      method: "DELETE"
    });
    const payload = (await response.json().catch(() => null)) as {
      deletedCount?: number;
      error?: string;
    } | null;

    if (!response.ok) {
      setErrorMessage(payload?.error ?? "清空历史新闻失败，请稍后重试。");
      return;
    }

    setSelectedTopicId(null);
    await loadTopics();
    await loadScans();
  }

  function buildTopicListParams() {
    const params = new URLSearchParams({
      sortBy,
      limit: "50",
      minScore: String(minScore),
      timeWindowHours: String(timeWindowHours)
    });
    if (category !== "all") {
      params.set("category", category);
    }
    return params;
  }

  async function createArticle(
    topic: TopicCandidate,
    selectedSourceIds?: string[],
    manualSources: ManualImportedSource[] = []
  ) {
    const selectedSources = topic.sources.filter((source) =>
      selectedSourceIds?.length
        ? selectedSourceIds.includes(source.id)
        : source.canSupportArticleCreation
    );
    const validManualSources = manualSources.filter(
      (source) => source.title.trim() && source.rawContent.trim()
    );
    if (selectedSources.length === 0 && validManualSources.length === 0) {
      setErrorMessage("请至少选择 1 个来源或线索，再导入素材进入写作流程。");
      return;
    }
    const clueCount = selectedSources.filter(
      (source) => !source.canSupportArticleCreation
    ).length;

    const confirmed = window.confirm(
      `${topic.status === "article_created" ? "该选题已经生成过文章，是否重新导入所选素材并生成一篇新的独立文章？" : "导入所选素材并启动写作流程？"}\n\n${topic.headline}\n\n将使用 ${selectedSources.length + validManualSources.length} 个材料生成新的独立文章，版本从 V1 开始。${validManualSources.length > 0 ? `\n\n其中 ${validManualSources.length} 个为你手动添加的 A/B 级资源。` : ""}${clueCount > 0 ? `\n\n其中 ${clueCount} 个为内部观察素材，可生成产业观察稿；正文不会暴露信源等级，也不会写成官方确认。` : ""}`
    );
    if (!confirmed) {
      return;
    }

    setIsCreatingArticle(true);
    setErrorMessage("");
    try {
      const response = await fetch(
        `/api/topic-pool/topics/${topic.id}/create-article`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            selectedSourceIds: selectedSources.map((source) => source.id),
            manualSources: validManualSources,
            freshnessCheckConfig: {
              enabled: true,
              windowHours: 48,
              enabledByUser: true
            },
            useHermesStyleMemory: false
          })
        }
      );
      const payload = (await response.json().catch(() => null)) as {
        taskId?: string;
        error?: string;
      } | null;
      if (!response.ok || !payload?.taskId) {
        throw new Error(payload?.error ?? "导入素材失败");
      }
      window.location.href = `/write?taskId=${payload.taskId}&step=sources`;
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "导入素材失败");
    } finally {
      setIsCreatingArticle(false);
    }
  }

  const activeStepIndex = Math.max(
    topicPoolSteps.findIndex((step) => step.id === activeStepId),
    0
  );
  const activeStep = topicPoolSteps[activeStepIndex];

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
                选题池 Topic Radar
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Link
                href="/write"
                className="rounded border border-slate-200 bg-white px-3 py-2 font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
              >
                素材写作
              </Link>
              <Link
                href="/settings"
                className="rounded border border-slate-200 bg-white px-3 py-2 font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
              >
                设置
              </Link>
              <span className="rounded bg-emerald-50 px-3 py-2 font-semibold text-emerald-700">
                最近刷新：
                {latestSession?.completedAt
                  ? new Date(latestSession.completedAt).toLocaleString()
                  : "暂无"}
              </span>
            </div>
          </div>

          <nav className="grid grid-cols-3 gap-2 rounded border border-slate-200 bg-slate-50 p-2 shadow-sm">
            {topicPoolSteps.map((step, index) => {
              const isActive = step.id === activeStepId;
              const isDone = index < activeStepIndex;
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => setActiveStepId(step.id)}
                  className={`flex items-center gap-3 rounded px-3 py-3 text-left transition ${
                    isActive
                      ? "bg-slate-950 text-white shadow-sm"
                      : "bg-white text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                      isActive
                        ? "bg-white text-slate-950"
                        : isDone
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {isDone ? "✓" : index + 1}
                  </span>
                  <span>
                    <span className="block text-sm font-semibold">
                      {step.label}
                    </span>
                    <span
                      className={`block text-xs ${
                        isActive ? "text-slate-300" : "text-slate-400"
                      }`}
                    >
                      {step.eyebrow}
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
                {activeStepIndex + 1} / {topicPoolSteps.length}
              </span>
            </div>
          </div>

          <div className="px-6 py-6">
            {errorMessage && (
              <div className="mb-5 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {errorMessage}
              </div>
            )}

            {activeStepId === "scan" && (
              <TopicScanStep
                timeWindowHours={timeWindowHours}
                category={category}
                sortBy={sortBy}
                minScore={minScore}
                isScanning={isScanning}
                topicsCount={topics.length}
                sessions={sessions}
                onTimeWindowHoursChange={setTimeWindowHours}
                onCategoryChange={setCategory}
                onSortByChange={setSortBy}
                onMinScoreChange={setMinScore}
                onScan={scanTopics}
                onLoadScans={loadScans}
                onClearCurrentTopics={clearCurrentTopics}
              />
            )}

            {activeStepId === "select" && (
              <section className="space-y-4">
                {/* 筛选控件 */}
                <div className="flex flex-wrap items-end gap-3 rounded border border-slate-200 bg-slate-50 p-4">
                  <label className="text-xs font-semibold text-slate-500">
                    时间
                    <select
                      value={timeWindowHours}
                      onChange={(e) =>
                        setTimeWindowHours(Number(e.target.value) as 24 | 48 | 72 | 168)
                      }
                      className="mt-1 block rounded border border-slate-200 px-2 py-1.5 text-sm"
                    >
                      <option value={24}>24小时</option>
                      <option value={48}>48小时</option>
                      <option value={72}>72小时</option>
                      <option value={168}>7天</option>
                    </select>
                  </label>
                  <label className="text-xs font-semibold text-slate-500">
                    分类
                    <select
                      value={category}
                      onChange={(e) =>
                        setCategory(e.target.value as TopicCategory | "all")
                      }
                      className="mt-1 block rounded border border-slate-200 px-2 py-1.5 text-sm"
                    >
                      {categories.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs font-semibold text-slate-500">
                    排序
                    <select
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as TopicSortBy)}
                      className="mt-1 block rounded border border-slate-200 px-2 py-1.5 text-sm"
                    >
                      {sortOptions.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs font-semibold text-slate-500">
                    最低分：{minScore}
                    <input
                      type="range"
                      min={0}
                      max={90}
                      step={10}
                      value={minScore}
                      onChange={(e) => setMinScore(Number(e.target.value))}
                      className="mt-1 block w-24"
                    />
                  </label>
                  <span className="rounded bg-blue-50 px-2 py-1.5 text-xs font-semibold text-blue-700">
                    {topics.length} 条
                  </span>
                </div>

                {topics.length === 0 && (
                  <div className="rounded border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm text-slate-500">
                    当前筛选条件下暂无选题。尝试扩大时间范围或降低最低潜力分。
                  </div>
                )}
                {topics.map((topic) => (
                  <TopicCard
                    key={topic.id}
                    topic={topic}
                    active={topic.id === selectedTopic?.id}
                    onSelect={() => {
                      setSelectedTopicId(topic.id);
                      setActiveStepId("import");
                    }}
                    onCreate={() => createArticle(topic)}
                    onIgnore={() => ignoreTopic(topic.id)}
                    onDelete={() => deleteTopic(topic)}
                    isCreating={isCreatingArticle}
                  />
                ))}
              </section>
            )}

            {activeStepId === "import" && (
              <TopicDetail
                topic={selectedTopic}
                onCreate={createArticle}
                isCreating={isCreatingArticle}
              />
            )}
          </div>
        </div>

        <aside className="h-fit rounded border border-slate-200 bg-white p-5 shadow-soft">
          <p className="text-sm font-semibold text-slate-900">当前选题</p>
          <h3 className="mt-3 text-lg font-semibold leading-7">
            {selectedTopic?.headline ?? "尚未选择选题"}
          </h3>
          <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
            <TopicStat label="候选" value={`${topics.length} 条`} />
            <TopicStat
              label="潜力分"
              value={selectedTopic ? String(selectedTopic.topicScore.totalScore) : "-"}
            />
            <TopicStat
              label="来源"
              value={selectedTopic ? `${selectedTopic.sources.length} 个` : "-"}
            />
            <TopicStat
              label="信源"
              value={selectedTopic ? tierLabel(selectedTopic.bestSourceTier) : "-"}
            />
          </dl>
          <div className="mt-5 rounded border border-slate-200 bg-slate-50 p-4">
            <p className="text-sm font-semibold text-slate-800">下一件事</p>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              {activeStepId === "scan"
                ? "刷新或调整筛选条件，然后进入候选列表。"
                : activeStepId === "select"
                  ? "选择一条值得写的选题，确认信源和风险。"
                  : "选择可导入来源，并进入写作流程。"}
            </p>
          </div>
        </aside>
      </section>
    </main>
  );
}

function TopicScanStep({
  timeWindowHours,
  category,
  sortBy,
  minScore,
  isScanning,
  topicsCount,
  sessions,
  onTimeWindowHoursChange,
  onCategoryChange,
  onSortByChange,
  onMinScoreChange,
  onScan,
  onLoadScans,
  onClearCurrentTopics
}: {
  timeWindowHours: 24 | 48 | 72 | 168;
  category: TopicCategory | "all";
  sortBy: TopicSortBy;
  minScore: number;
  isScanning: boolean;
  topicsCount: number;
  sessions: TopicScanSessionSummary[];
  onTimeWindowHoursChange: (value: 24 | 48 | 72 | 168) => void;
  onCategoryChange: (value: TopicCategory | "all") => void;
  onSortByChange: (value: TopicSortBy) => void;
  onMinScoreChange: (value: number) => void;
  onScan: () => void;
  onLoadScans: () => void;
  onClearCurrentTopics: () => void;
}) {
  return (
    <div className="grid gap-5 xl:grid-cols-[300px_minmax(0,1fr)]">
      <aside className="rounded border border-slate-200 bg-slate-50 p-4">
        <h3 className="font-semibold text-slate-900">扫描条件</h3>
        <label className="mt-4 block text-xs font-semibold text-slate-500">
          时间范围
          <select
            value={timeWindowHours}
            onChange={(event) =>
              onTimeWindowHoursChange(
                Number(event.target.value) as 24 | 48 | 72 | 168
              )
            }
            className="mt-2 w-full rounded border border-slate-200 px-3 py-2 text-sm"
          >
            <option value={24}>最近24小时</option>
            <option value={48}>最近48小时</option>
            <option value={72}>最近72小时</option>
            <option value={168}>最近7天</option>
          </select>
        </label>
        <label className="mt-4 block text-xs font-semibold text-slate-500">
          分类
          <select
            value={category}
            onChange={(event) =>
              onCategoryChange(event.target.value as TopicCategory | "all")
            }
            className="mt-2 w-full rounded border border-slate-200 px-3 py-2 text-sm"
          >
            {categories.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <label className="mt-4 block text-xs font-semibold text-slate-500">
          排序
          <select
            value={sortBy}
            onChange={(event) => onSortByChange(event.target.value as TopicSortBy)}
            className="mt-2 w-full rounded border border-slate-200 px-3 py-2 text-sm"
          >
            {sortOptions.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <label className="mt-4 block text-xs font-semibold text-slate-500">
          最低潜力分：{minScore}
          <input
            type="range"
            min={0}
            max={90}
            step={10}
            value={minScore}
            onChange={(event) => onMinScoreChange(Number(event.target.value))}
            className="mt-2 w-full"
          />
        </label>
        <button
          type="button"
          onClick={onScan}
          disabled={isScanning}
          className="mt-5 w-full rounded bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isScanning ? "正在刷新…" : `刷新${timeWindowLabel(timeWindowHours)}选题池`}
        </button>
      </aside>

      <section className="rounded border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h3 className="text-lg font-semibold text-slate-950">扫描结果</h3>
            <p className="mt-1 text-sm leading-6 text-slate-500">
              自动采集将在接入 OpenClaw 定时任务后开放；当前可手动刷新并查看历史扫描。
            </p>
          </div>
          <span className="w-fit rounded bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-700">
            {topicsCount} 条候选
          </span>
        </div>
        <div className="mt-5 grid gap-3 md:grid-cols-3">
          <ScanStat label="候选选题" value={String(topicsCount)} />
          <ScanStat label="历史扫描" value={String(sessions.length)} />
          <ScanStat
            label="当前范围"
            value={`${timeWindowLabel(timeWindowHours)}`}
          />
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onLoadScans}
            className="rounded border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
          >
            查看历史扫描记录
          </button>
          <button
            type="button"
            disabled
            className="rounded border border-slate-200 bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-400"
          >
            配置关注领域
          </button>
          <button
            type="button"
            onClick={onClearCurrentTopics}
            disabled={topicsCount === 0}
            className="rounded border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:border-slate-200 disabled:text-slate-300 disabled:hover:bg-white"
          >
            清空当前历史新闻
          </button>
        </div>
        <div className="mt-5 space-y-3">
          {sessions.slice(0, 3).map((session) => (
            <div
              key={session.id}
              className="rounded border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-800">
                  {session.provider} · {timeWindowLabel(session.timeWindowHours as 24 | 48 | 72 | 168)}
                </span>
                <span>{session.status}</span>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                原始 {session.totalRawResults} 条 · 去重 {session.deduplicatedTopicCount} 条
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function ScanStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-slate-200 bg-slate-50 p-4">
      <p className="text-xs font-semibold text-slate-500">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-slate-950">{value}</p>
    </div>
  );
}

function TopicStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-slate-200 bg-slate-50 p-3">
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="mt-1 font-semibold text-slate-900">{value}</dd>
    </div>
  );
}

function TopicCard({
  topic,
  active,
  onSelect,
  onCreate,
  onIgnore,
  onDelete,
  isCreating
}: {
  topic: TopicCandidate;
  active: boolean;
  onSelect: () => void;
  onCreate: () => void;
  onIgnore: () => void;
  onDelete: () => void;
  isCreating: boolean;
}) {
  const canCreate = topic.bestSourceTier === "A_primary_official" ||
    topic.bestSourceTier === "B_authoritative_original";

  return (
    <article
      className={`rounded border bg-white p-4 shadow-soft transition ${
        active ? "border-blue-300" : "border-line"
      }`}
    >
      <button type="button" onClick={onSelect} className="block w-full text-left">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap gap-2 text-xs">
              <span className="rounded bg-blue-50 px-2 py-1 font-semibold text-blue-700">
                {topic.topicScore.totalScore} / 100
              </span>
              <span className="rounded bg-slate-100 px-2 py-1 text-slate-600">
                {tierLabel(topic.bestSourceTier)}
              </span>
              <span className="rounded bg-slate-100 px-2 py-1 text-slate-600">
                {categoryLabel(topic.category)}
              </span>
              <span className="rounded bg-slate-100 px-2 py-1 text-slate-600">
                {statusLabel(topic.status)}
              </span>
            </div>
            <h2 className="mt-3 text-lg font-semibold text-slate-900">
              {topic.headline}
            </h2>
          </div>
          <span className="text-xs text-slate-500">
            {topic.publishedAt
              ? new Date(topic.publishedAt).toLocaleString()
              : "发布时间待确认"}
          </span>
        </div>
        <p className="mt-3 text-sm leading-6 text-slate-600">
          {topic.eventSummary}
        </p>
        <div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-600">
          {topic.companiesMentioned.slice(0, 4).map((item) => (
            <span key={item} className="rounded bg-emerald-50 px-2 py-1 text-emerald-700">
              {item}
            </span>
          ))}
          {topic.productsOrTechnologies.slice(0, 4).map((item) => (
            <span key={item} className="rounded bg-amber-50 px-2 py-1 text-amber-700">
              {item}
            </span>
          ))}
        </div>
        <p className="mt-3 text-sm text-slate-700">
          <strong>推荐角度：</strong>
          {topic.recommendedAngle || "待编辑判断"}
        </p>
        <p className="mt-2 text-xs text-slate-500">
          共发现 {topic.sources.length} 个相关来源，已合并展示。
        </p>
      </button>
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onSelect}
          className="rounded border border-line px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
        >
          查看来源
        </button>
        <button
          type="button"
          onClick={onSelect}
          className="rounded border border-line px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
        >
          查看评分依据
        </button>
        <button
          type="button"
          onClick={onSelect}
          className="rounded border border-line px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
        >
          生成选题简报
        </button>
        <button
          type="button"
          onClick={onCreate}
          disabled={!canCreate || isCreating}
          className="rounded bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          {canCreate
              ? "创建新文章"
              : "寻找原始来源后再创建文章"}
        </button>
        <button
          type="button"
          onClick={onIgnore}
          className="rounded border border-line px-3 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-50"
        >
          标记不关注
        </button>
        <button
          type="button"
          onClick={onDelete}
          className="rounded border border-red-200 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50"
        >
          删除
        </button>
      </div>
      {topic.relatedArticleTaskId && (
        <a
          href={`/write?taskId=${topic.relatedArticleTaskId}`}
          className="mt-3 inline-flex rounded bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700"
        >
          已生成文章：查看 V1
        </a>
      )}
    </article>
  );
}

function TopicDetail({
  topic,
  onCreate,
  isCreating
}: {
  topic?: TopicCandidate;
  onCreate: (
    topic: TopicCandidate,
    selectedSourceIds?: string[],
    manualSources?: ManualImportedSource[]
  ) => void;
  isCreating: boolean;
}) {
  const recommendedSourceIds = useMemo(
    () =>
      topic?.sources
        .filter((source) => source.canSupportArticleCreation)
        .map((source) => source.id) ?? [],
    [topic]
  );
  const importableSourceIds = useMemo(
    () =>
      topic?.sources
        .filter((source) => source.sourceTier !== "D_rejected")
        .map((source) => source.id) ?? [],
    [topic]
  );
  const [selectedSourceIds, setSelectedSourceIds] = useState<string[]>([]);
  const [manualSources, setManualSources] = useState<ManualImportedSource[]>([]);

  useEffect(() => {
    setSelectedSourceIds(recommendedSourceIds.slice(0, 3));
    setManualSources([]);
  }, [recommendedSourceIds, topic?.id]);

  if (!topic) {
    return (
      <aside className="h-fit rounded border border-line bg-white p-5 text-sm text-slate-500 shadow-soft">
        选择一条选题查看详情。
      </aside>
    );
  }

  const selectedImportableCount = selectedSourceIds.filter((id) =>
    importableSourceIds.includes(id)
  ).length;
  const selectedClueCount = selectedSourceIds.filter((id) =>
    topic.sources.some(
      (source) => source.id === id && !source.canSupportArticleCreation
    )
  ).length;
  const validManualSourceCount = manualSources.filter(
    (source) => source.title.trim() && source.rawContent.trim()
  ).length;
  const totalImportCount = selectedImportableCount + validManualSourceCount;

  function toggleSource(sourceId: string) {
    setSelectedSourceIds((current) =>
      current.includes(sourceId)
        ? current.filter((id) => id !== sourceId)
        : [...current, sourceId]
    );
  }

  function addManualSource() {
    setManualSources((current) => [
      ...current,
      {
        id: `manual-source-${Date.now()}-${current.length + 1}`,
        title: "",
        publisher: "",
        url: "",
        publishedAt: "",
        sourceTier: "B_authoritative_original",
        rawContent: ""
      }
    ]);
  }

  function updateManualSource(
    sourceId: string,
    updates: Partial<ManualImportedSource>
  ) {
    setManualSources((current) =>
      current.map((source) =>
        source.id === sourceId ? { ...source, ...updates } : source
      )
    );
  }

  function removeManualSource(sourceId: string) {
    setManualSources((current) =>
      current.filter((source) => source.id !== sourceId)
    );
  }

  return (
    <aside className="h-fit rounded border border-line bg-white p-5 shadow-soft">
      <h2 className="text-lg font-semibold text-slate-900">选题详情</h2>
      <p className="mt-3 text-sm leading-6 text-slate-600">{topic.eventSummary}</p>
      <DetailBlock title="导入素材">
        <div className="rounded border border-blue-100 bg-blue-50 p-3 text-xs leading-5 text-blue-800">
          A/B 级来源可作为候选核验材料；内部观察素材也可以导入，用于生成产业观察稿，正文会避免写成官方确认。
        </div>
      {selectedClueCount > 0 && (
          <div className="mt-3 rounded border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-800">
            已选择 {selectedClueCount} 个内部观察素材。导入后会写入素材，正文不会暴露信源等级。
          </div>
        )}
        {topic.status === "article_created" && topic.relatedArticleTaskId && (
          <div className="mt-3 rounded border border-blue-200 bg-blue-50 p-3 text-xs leading-5 text-blue-800">
            这条选题已经生成过文章。可以查看已有文章，也可以重新导入所选素材生成一篇新的独立文章。
          </div>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSelectedSourceIds(recommendedSourceIds.slice(0, 3))}
            className="rounded border border-line px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            选择推荐来源
          </button>
          <button
            type="button"
            onClick={() => setSelectedSourceIds(importableSourceIds)}
            className="rounded border border-line px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            全选含线索
          </button>
          <button
            type="button"
            onClick={() => setSelectedSourceIds([])}
            className="rounded border border-line px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            清空选择
          </button>
        </div>
      </DetailBlock>
      <DetailBlock title="手动添加 A/B 资源">
        <div className="rounded border border-emerald-100 bg-emerald-50 p-3 text-xs leading-5 text-emerald-800">
          适合把你在外部找到的公告、原文报道、会议资料或权威媒体原创稿加入核验材料。标题和正文摘录为必填。
        </div>
        <div className="mt-3 space-y-3">
          {manualSources.map((source, index) => (
            <ManualSourceEditor
              key={source.id}
              source={source}
              index={index}
              onChange={(updates) => updateManualSource(source.id, updates)}
              onRemove={() => removeManualSource(source.id)}
            />
          ))}
        </div>
        <button
          type="button"
          onClick={addManualSource}
          className="mt-3 rounded border border-emerald-200 bg-white px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
        >
          添加 A/B 级资源
        </button>
      </DetailBlock>
      <DetailBlock title="多来源列表">
        <div className="space-y-3">
          {topic.sources.map((source) => (
            <SourceItem
              key={source.id}
              source={source}
              selected={selectedSourceIds.includes(source.id)}
              onToggle={() => toggleSource(source.id)}
            />
          ))}
        </div>
      </DetailBlock>
      <DetailBlock title="评分拆解">
        <ScoreLine label="时效性" value={topic.topicScore.timeliness} max={15} />
        <ScoreLine label="行业影响力" value={topic.topicScore.industryImpact} max={20} />
        <ScoreLine label="传播冲突性" value={topic.topicScore.communicationHook} max={15} />
        <ScoreLine label="读者关联度" value={topic.topicScore.readerRelevance} max={15} />
        <ScoreLine label="标题与短视频空间" value={topic.topicScore.titleAndVideoPotential} max={10} />
        <ScoreLine label="数据完整度" value={topic.topicScore.dataCompleteness} max={10} />
        <ScoreLine label="国产产业链角度" value={topic.topicScore.chinaSupplyChainAngle} max={10} />
        <ScoreLine label="招商与客户价值" value={topic.topicScore.businessValue} max={5} />
        <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-slate-600">
          {topic.topicScore.scoreReason.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      </DetailBlock>
      <DetailBlock title="推荐标题方向">
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-600">
          {topic.proposedTitles.map((title) => (
            <li key={title}>{title}</li>
          ))}
        </ul>
      </DetailBlock>
      <DetailBlock title="事实风险提示">
        <ul className="list-disc space-y-1 pl-5 text-sm text-amber-700">
          {[...topic.riskWarnings, ...topic.topicScore.scoreWarnings].map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </DetailBlock>
      <button
        type="button"
        onClick={() => onCreate(topic, selectedSourceIds, manualSources)}
        disabled={
          isCreating ||
          totalImportCount === 0 ||
          (topic.bestSourceTier === "D_rejected" && validManualSourceCount === 0)
        }
        className="mt-5 w-full rounded bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:bg-slate-300"
      >
        {isCreating
          ? "正在导入到写作台..."
          : topic.status === "article_created"
            ? `重新导入 ${totalImportCount} 个素材生成新文章`
            : `导入 ${totalImportCount} 个素材到写作台`}
      </button>
      {topic.relatedArticleTaskId && (
        <a
          href={`/write?taskId=${topic.relatedArticleTaskId}`}
          className="mt-3 block w-full rounded border border-blue-200 bg-white px-4 py-2 text-center text-sm font-semibold text-blue-700 hover:bg-blue-50"
        >
          查看已生成文章
        </a>
      )}
    </aside>
  );
}

function DetailBlock({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-5 border-t border-line pt-4">
      <h3 className="text-sm font-semibold text-slate-800">{title}</h3>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function ManualSourceEditor({
  source,
  index,
  onChange,
  onRemove
}: {
  source: ManualImportedSource;
  index: number;
  onChange: (updates: Partial<ManualImportedSource>) => void;
  onRemove: () => void;
}) {
  return (
    <div className="rounded border border-line bg-slate-50 p-3">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-semibold text-slate-700">
          手动资源 {index + 1}
        </span>
        <button
          type="button"
          onClick={onRemove}
          className="rounded border border-red-200 bg-white px-2 py-1 text-xs font-semibold text-red-600 hover:bg-red-50"
        >
          移除
        </button>
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <input
          value={source.title}
          onChange={(event) => onChange({ title: event.target.value })}
          placeholder="资源标题"
          className="rounded border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-blue-300"
        />
        <input
          value={source.publisher}
          onChange={(event) => onChange({ publisher: event.target.value })}
          placeholder="发布主体"
          className="rounded border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-blue-300"
        />
        <select
          value={source.sourceTier}
          onChange={(event) =>
            onChange({
              sourceTier: event.target
                .value as ManualImportedSource["sourceTier"]
            })
          }
          className="rounded border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-blue-300"
        >
          <option value="A_primary_official">A 官方/一手</option>
          <option value="B_authoritative_original">B 权威原创</option>
        </select>
        <input
          value={source.publishedAt}
          onChange={(event) => onChange({ publishedAt: event.target.value })}
          placeholder="发布时间"
          className="rounded border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-blue-300"
        />
      </div>
      <input
        value={source.url}
        onChange={(event) => onChange({ url: event.target.value })}
        placeholder="原始链接"
        className="mt-2 w-full rounded border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-blue-300"
      />
      <textarea
        value={source.rawContent}
        onChange={(event) => onChange({ rawContent: event.target.value })}
        placeholder="粘贴正文摘录、公告原文或关键段落"
        className="mt-2 min-h-28 w-full resize-y rounded border border-slate-200 bg-white px-3 py-2 text-xs leading-5 text-slate-800 outline-none focus:border-blue-300"
      />
    </div>
  );
}

function SourceItem({
  source,
  selected,
  onToggle
}: {
  source: TopicSource;
  selected?: boolean;
  onToggle?: () => void;
}) {
  const selectable = source.sourceTier !== "D_rejected" && Boolean(onToggle);
  const isClue = !source.canSupportArticleCreation;

  return (
    <div className="rounded border border-line bg-slate-50 p-3">
      <div className="flex items-center justify-between gap-3 text-xs">
        <label className="flex min-w-0 items-center gap-2">
          {onToggle && (
            <input
              type="checkbox"
              checked={Boolean(selected)}
              onChange={onToggle}
              disabled={!selectable}
              className="h-4 w-4"
            />
          )}
          <span className="rounded bg-white px-2 py-1 font-semibold text-slate-700">
            {tierLabel(source.sourceTier)}
          </span>
        </label>
        <span className="text-slate-500">{source.publisher}</span>
      </div>
      <a
        href={source.url}
        target="_blank"
        rel="noreferrer"
        className="mt-2 block text-sm font-semibold text-blue-700 hover:underline"
      >
        {source.title}
      </a>
      <p className="mt-2 text-xs leading-5 text-slate-500">
        {source.tierReason}
      </p>
      {onToggle && isClue && selectable && (
        <p className="mt-2 text-xs text-amber-700">
          可导入为产业观察素材，正文会避免写成官方确认。
        </p>
      )}
      {onToggle && !selectable && (
        <p className="mt-2 text-xs text-red-600">
          该来源不建议使用，暂不允许导入。
        </p>
      )}
    </div>
  );
}

function ScoreLine({ label, value, max }: { label: string; value: number; max: number }) {
  return (
    <div className="mt-2 flex items-center justify-between text-xs text-slate-600">
      <span>{label}</span>
      <span className="font-semibold text-slate-800">
        {value} / {max}
      </span>
    </div>
  );
}

function tierLabel(tier: string) {
  const labels: Record<string, string> = {
    A_primary_official: "A 官方/一手",
    B_authoritative_original: "B 权威原创",
    C_lead_only: "C 线索",
    D_rejected: "D 不建议"
  };
  return labels[tier] ?? tier;
}

function categoryLabel(category: string) {
  return categories.find((item) => item.value === category)?.label ?? category;
}

function statusLabel(status: string) {
  const labels: Record<string, string> = {
    new: "新发现",
    reviewed: "已查看",
    selected: "已选中",
    article_created: "已创建文章",
    ignored: "已忽略",
    expired: "已过期"
  };
  return labels[status] ?? status;
}

function timeWindowLabel(hours: 24 | 48 | 72 | 168) {
  if (hours === 168) {
    return "7天";
  }
  return `${hours}小时`;
}
