"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

type ArticleCategory =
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

type UnusableReason =
  | "数据不可靠"
  | "选题价值弱"
  | "标题不够好"
  | "结构混乱"
  | "AI味重"
  | "内容重复"
  | "事实错误"
  | "其他";

type ArticleGenerationSummary = {
  id: string;

  articleId: string;
  title: string;

  generatedAt: string;
  category: ArticleCategory;

  sourceType?:
    | "manual_input"
    | "news_search"
    | "uploaded_material"
    | "web_research"
    | "mixed";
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
  unusableReasonTags?: UnusableReason[];
  unusableReason?: string;

  status: "generated" | "usable" | "unusable" | "needs_revision" | "published";

  editorNote?: string;

  createdAt: string;
  updatedAt: string;
};

type StatusFilter = ArticleGenerationSummary["status"] | "all";
type UsableFilter = "all" | "usable" | "unusable" | "pending";
type TimeFilter = "all" | "today" | "7d";
type WebSearchFilter = "all" | "enabled" | "disabled";

const categoryLabels: Record<ArticleCategory, string> = {
  快讯: "快讯",
  深度分析: "深度分析",
  产业观察: "产业观察",
  公司动态: "公司动态",
  技术解读: "技术解读",
  政策解读: "政策解读",
  投融资: "投融资",
  展会活动: "展会活动",
  招商线索: "招商线索",
  其他: "其他"
};

const articleCategories = Object.keys(categoryLabels) as ArticleCategory[];
const unusableReasonOptions: UnusableReason[] = [
  "数据不可靠",
  "选题价值弱",
  "标题不够好",
  "结构混乱",
  "AI味重",
  "内容重复",
  "事实错误",
  "其他"
];

const sourceTypeLabels: Record<NonNullable<ArticleGenerationSummary["sourceType"]>, string> = {
  manual_input: "手动输入",
  news_search: "新闻搜索",
  uploaded_material: "上传材料",
  web_research: "联网研究",
  mixed: "混合来源"
};

const statusLabels: Record<ArticleGenerationSummary["status"], string> = {
  generated: "待确认",
  usable: "可用",
  unusable: "不可用",
  needs_revision: "需返修",
  published: "已发布"
};

const qualityLabels: Record<NonNullable<ArticleGenerationSummary["qualityLevel"]>, string> = {
  excellent: "优秀",
  good: "良好",
  average: "一般",
  poor: "较差"
};

const storageKey = "xinshiye.articleGenerationSummaries.v1";

const initialSummaries: ArticleGenerationSummary[] = [
  {
    id: "summary-1007",
    articleId: "article-615-1007",
    title: "国产刻蚀设备进入多厂验证，量产稳定性成为下一道门槛",
    generatedAt: "2026-06-16T14:36:18+08:00",
    category: "产业观察",
    sourceType: "mixed",
    sourceSummary:
      "来自用户粘贴的产业链纪要、两家设备公司公告摘录，以及联网补充的公开招标信息。",
    writingSkill: "Minimax Verified Draft",
    modelUsed: "abab6.5s-chat",
    webSearchEnabled: true,
    timeRangeEnabled: true,
    timeRange: {
      startTime: "2026-06-14T00:00:00+08:00",
      endTime: "2026-06-16T14:36:18+08:00"
    },
    finalScore: 8.6,
    qualityLevel: "good",
    usable: true,
    status: "usable",
    editorNote: "适合做行业观察稿，需保留“验证中”措辞，避免写成规模导入。",
    createdAt: "2026-06-16T14:36:25+08:00",
    updatedAt: "2026-06-16T14:47:10+08:00"
  },
  {
    id: "summary-1006",
    articleId: "article-615-1006",
    title: "HBM 产能竞争进入新阶段，先进封装供给成为关键变量",
    generatedAt: "2026-06-16T11:20:02+08:00",
    category: "深度分析",
    sourceType: "news_search",
    sourceSummary:
      "选题池扫描到三篇外媒报道，并采用企业财报电话会公开信息做交叉核验。",
    writingSkill: "Topic Radar + Core Workflow",
    modelUsed: "deepseek-reasoner",
    webSearchEnabled: true,
    timeRangeEnabled: true,
    timeRange: {
      startTime: "2026-06-09T00:00:00+08:00",
      endTime: "2026-06-16T11:20:02+08:00"
    },
    finalScore: 9.2,
    qualityLevel: "excellent",
    usable: true,
    status: "published",
    editorNote: "结构完整，适合公众号主文。标题可继续压缩。",
    createdAt: "2026-06-16T11:20:10+08:00",
    updatedAt: "2026-06-16T12:05:43+08:00"
  },
  {
    id: "summary-1005",
    articleId: "article-615-1005",
    title: "某车规 MCU 厂商获新订单，国产替代叙事仍需更多证据",
    generatedAt: "2026-06-15T18:08:44+08:00",
    category: "公司动态",
    sourceType: "manual_input",
    sourceSummary: "用户手动输入一段渠道消息，未提供原始公告、客户名称或订单规模。",
    writingSkill: "Writer Only",
    modelUsed: "gpt-4.1-mini",
    webSearchEnabled: false,
    timeRangeEnabled: false,
    finalScore: 5.8,
    qualityLevel: "average",
    usable: false,
    unusableReasonTags: ["数据不可靠", "事实错误"],
    unusableReason: "核心客户和订单金额均无可核验证据，发布风险较高。",
    status: "unusable",
    editorNote: "可改成内部选题线索，不建议直接成稿。",
    createdAt: "2026-06-15T18:08:52+08:00",
    updatedAt: "2026-06-15T18:25:36+08:00"
  },
  {
    id: "summary-1004",
    articleId: "article-615-1004",
    title: "晶圆厂资本开支回暖，成熟制程设备订单先感知",
    generatedAt: "2026-06-15T15:12:27+08:00",
    category: "技术解读",
    sourceType: "uploaded_material",
    sourceSummary:
      "上传的券商研报摘要、企业年报节选和行业协会月度数据。部分数据口径不一致。",
    writingSkill: "Hermes Style + Data Checker",
    modelUsed: "abab6.5s-chat",
    webSearchEnabled: false,
    timeRangeEnabled: false,
    finalScore: 7.3,
    qualityLevel: "good",
    usable: null,
    status: "needs_revision",
    unusableReason: "",
    editorNote: "需要把全球和中国大陆口径分开，避免一组数字混用。",
    createdAt: "2026-06-15T15:12:35+08:00",
    updatedAt: "2026-06-15T16:04:11+08:00"
  }
];

export default function GenerationSummaryPreviewPage() {
  const [summaries, setSummaries] = useState(initialSummaries);
  const [selectedId, setSelectedId] = useState(initialSummaries[0].id);
  const [hasLoadedLocalData, setHasLoadedLocalData] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<ArticleCategory | "all">("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [usableFilter, setUsableFilter] = useState<UsableFilter>("all");
  const [timeFilter, setTimeFilter] = useState<TimeFilter>("all");
  const [webSearchFilter, setWebSearchFilter] = useState<WebSearchFilter>("all");
  const [minScore, setMinScore] = useState(0);

  const filteredSummaries = useMemo(
    () =>
      summaries.filter((summary) => {
        const categoryMatched =
          categoryFilter === "all" || summary.category === categoryFilter;
        const statusMatched =
          statusFilter === "all" || summary.status === statusFilter;
        const usableMatched =
          usableFilter === "all" ||
          (usableFilter === "usable" && summary.usable === true) ||
          (usableFilter === "unusable" && summary.usable === false) ||
          (usableFilter === "pending" && summary.usable === null);
        const webSearchMatched =
          webSearchFilter === "all" ||
          (webSearchFilter === "enabled" && summary.webSearchEnabled) ||
          (webSearchFilter === "disabled" && !summary.webSearchEnabled);
        const scoreMatched = (summary.finalScore ?? 0) >= minScore;
        const timeMatched = isWithinTimeFilter(summary.generatedAt, timeFilter);

        return (
          categoryMatched &&
          statusMatched &&
          usableMatched &&
          webSearchMatched &&
          scoreMatched &&
          timeMatched
        );
      }),
    [categoryFilter, minScore, statusFilter, summaries, timeFilter, usableFilter, webSearchFilter]
  );

  const selectedSummary =
    summaries.find((summary) => summary.id === selectedId) ??
    summaries[0] ??
    initialSummaries[0];

  useEffect(() => {
    void loadSummariesFromServer();
    setHasLoadedLocalData(true);
    // 页面首次进入时只拉取一次台账。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    function refreshLocalLedger() {
      void loadSummariesFromServer();
    }

    window.addEventListener("focus", refreshLocalLedger);
    window.addEventListener("storage", refreshLocalLedger);

    return () => {
      window.removeEventListener("focus", refreshLocalLedger);
      window.removeEventListener("storage", refreshLocalLedger);
    };
    // 只注册一次窗口刷新监听，内部读取最新服务端台账。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!hasLoadedLocalData) {
      return;
    }
    window.localStorage.setItem(storageKey, JSON.stringify(summaries));
  }, [hasLoadedLocalData, summaries]);

  const stats = useMemo(() => {
    const total = summaries.length;
    const usableCount = summaries.filter((item) => item.usable === true).length;
    const publishedCount = summaries.filter((item) => item.status === "published").length;
    const averageScore =
      summaries.reduce((totalScore, item) => totalScore + (item.finalScore ?? 0), 0) /
      Math.max(total, 1);
    const webEnabled = summaries.filter((item) => item.webSearchEnabled);
    const webDisabled = summaries.filter((item) => !item.webSearchEnabled);

    return {
      total,
      usableRate: Math.round((usableCount / Math.max(total, 1)) * 100),
      publishedCount,
      averageScore: averageScore.toFixed(1),
      webEnabledUsableRate: getUsableRate(webEnabled),
      webDisabledUsableRate: getUsableRate(webDisabled)
    };
  }, [summaries]);

  const categoryStats = useMemo(
    () =>
      articleCategories
        .map((category) => {
          const records = summaries.filter((summary) => summary.category === category);
          const usableCount = records.filter((summary) => summary.usable === true).length;
          return {
            category,
            total: records.length,
            usableCount,
            usableRate: getUsableRate(records)
          };
        })
        .filter((item) => item.total > 0),
    [summaries]
  );

  function updateSelectedSummary(
    patch: Partial<ArticleGenerationSummary>
  ) {
    setSummaries((current) => {
      const nextSummaries = current.map((summary) =>
        summary.id === selectedSummary.id
          ? {
              ...summary,
              ...patch,
              updatedAt: new Date().toISOString()
            }
          : summary
      );
      persistSummariesToLocalLedger(nextSummaries);
      void syncSummaryPatch(selectedSummary.id, patch).catch(() => undefined);
      return nextSummaries;
    });
  }

  function markUsable(usable: boolean | null) {
    const nextStatus =
      usable === true ? "usable" : usable === false ? "unusable" : "generated";
    updateSelectedSummary({
      usable,
      status: nextStatus,
      unusableReason: usable === false ? selectedSummary.unusableReason : ""
    });
  }

  function toggleUnusableReason(reason: UnusableReason) {
    const currentReasons = selectedSummary.unusableReasonTags ?? [];
    const nextReasons = currentReasons.includes(reason)
      ? currentReasons.filter((item) => item !== reason)
      : [...currentReasons, reason];

    updateSelectedSummary({
      unusableReasonTags: nextReasons,
      usable: nextReasons.length > 0 ? false : selectedSummary.usable,
      status: nextReasons.length > 0 ? "unusable" : selectedSummary.status
    });
  }

  function deleteSummary(summaryId: string) {
    setSummaries((current) => {
      if (current.length <= 1) {
        return current;
      }
      const nextSummaries = current.filter((summary) => summary.id !== summaryId);
      if (selectedId === summaryId) {
        setSelectedId(nextSummaries[0]?.id ?? "");
      }
      persistSummariesToLocalLedger(nextSummaries);
      void fetch(`/api/generation-summaries/${summaryId}`, {
        method: "DELETE"
      }).catch(() => undefined);
      return nextSummaries;
    });
  }

  function exportSummary(summary: ArticleGenerationSummary) {
    const payload = JSON.stringify(summary, null, 2);
    const blob = new Blob([payload], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${summary.id}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  function resetSampleData() {
    persistSummariesToLocalLedger(initialSummaries);
    setSummaries(initialSummaries);
    setSelectedId(initialSummaries[0].id);
    void resetServerSampleData(summaries);
  }

  function addGeneratedSample() {
    const now = getCurrentBeijingIso();
    const newSummary: ArticleGenerationSummary = {
      id: `summary-${Date.now()}`,
      articleId: `article-${Date.now()}`,
      title: "新生成文章的生产数据记录",
      generatedAt: now,
      category: "其他",
      sourceType: "manual_input",
      sourceSummary: "模拟文章生成完成后自动沉淀的结构化记录，等待编辑确认类别和可用性。",
      writingSkill: "xinshiye-writing",
      modelUsed: "未记录",
      webSearchEnabled: false,
      timeRangeEnabled: false,
      finalScore: 8.2,
      qualityLevel: "good",
      usable: null,
      status: "generated",
      editorNote: "",
      createdAt: now,
      updatedAt: now
    };

    setSummaries((current) => {
      const nextSummaries = [newSummary, ...current];
      persistSummariesToLocalLedger(nextSummaries);
      return nextSummaries;
    });
    setSelectedId(newSummary.id);
    void fetch("/api/generation-summaries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newSummary)
    }).catch(() => undefined);
  }

  async function loadSummariesFromServer() {
    try {
      const response = await fetch("/api/generation-summaries", {
        cache: "no-store"
      });
      if (!response.ok) {
        loadSummariesFromLocalLedger();
        return;
      }

      const data = (await response.json()) as {
        summaries?: ArticleGenerationSummary[];
      };
      if (data.summaries?.length) {
        setSummaries(data.summaries);
        persistSummariesToLocalLedger(data.summaries);
        setSelectedId((current) =>
          data.summaries?.some((summary) => summary.id === current)
            ? current
            : data.summaries?.[0]?.id ?? initialSummaries[0].id
        );
        return;
      }
      loadSummariesFromLocalLedger();
    } catch {
      loadSummariesFromLocalLedger();
    }
  }

  function loadSummariesFromLocalLedger() {
    try {
      const storedValue = window.localStorage.getItem(storageKey);
      if (!storedValue) {
        return;
      }

      const parsed = JSON.parse(storedValue) as ArticleGenerationSummary[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        setSummaries(parsed);
        setSelectedId((current) =>
          parsed.some((summary) => summary.id === current)
            ? current
            : parsed[0].id
        );
      }
    } catch {
      window.localStorage.removeItem(storageKey);
    }
  }

  function persistSummariesToLocalLedger(
    nextSummaries: ArticleGenerationSummary[]
  ) {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(nextSummaries));
    } catch {
      // 本地台账写入失败不影响当前页面编辑。
    }
  }

  async function syncSummaryPatch(
    id: string,
    patch: Partial<ArticleGenerationSummary>
  ) {
    await fetch(`/api/generation-summaries/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch)
    });
  }

  async function resetServerSampleData(
    currentSummaries: ArticleGenerationSummary[]
  ) {
    try {
      await Promise.all(
        currentSummaries.map((summary) =>
          fetch(`/api/generation-summaries/${summary.id}`, { method: "DELETE" })
        )
      );
      await Promise.all(
        initialSummaries.map((summary) =>
          fetch("/api/generation-summaries", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(summary)
          })
        )
      );
    } catch {
      // 保留当前页面的本地样例。
    }
  }

  return (
    <main className="min-h-screen bg-panel text-slate-900">
      <header className="border-b border-line bg-ink px-5 py-5 text-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm text-blue-200">Xinshiye AI Desk Preview</p>
              <h1 className="mt-1 text-2xl font-semibold tracking-normal md:text-3xl">
                文章生成总结归类
              </h1>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={addGeneratedSample}
                className="rounded bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-500"
              >
                新增模拟记录
              </button>
              <button
                type="button"
                onClick={resetSampleData}
                className="rounded border border-slate-600 px-4 py-2 text-sm font-semibold text-slate-100 transition hover:border-slate-300"
              >
                重置样例
              </button>
              <button
                type="button"
                onClick={() => exportSummary(selectedSummary)}
                className="rounded border border-slate-600 px-4 py-2 text-sm font-semibold text-slate-100 transition hover:border-slate-300"
              >
                导出当前
              </button>
              <Link
                href="/"
                className="rounded border border-slate-600 px-4 py-2 text-sm font-semibold text-slate-100 transition hover:border-slate-300"
              >
                返回首页
              </Link>
            </div>
          </div>

        </div>
      </header>

      <section className="mx-auto max-w-7xl px-5 py-6">
        <div className="grid gap-4 md:grid-cols-4">
          <Metric label="生成记录" value={`${stats.total} 条`} note="本页为预览样例" tone="blue" />
          <Metric label="可用率" value={`${stats.usableRate}%`} note="已人工确认" tone="emerald" />
          <Metric label="平均评分" value={`${stats.averageScore}`} note="按最终评分计算" tone="amber" />
          <Metric label="已发布" value={`${stats.publishedCount} 篇`} note="状态进入发布池" tone="slate" />
        </div>

        <div className="mt-5 grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1.05fr)_minmax(420px,0.95fr)]">
          <section className="min-w-0 rounded border border-line bg-white p-5 shadow-soft">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-4">
              <div>
                <h2 className="text-xl font-semibold tracking-normal">生成记录列表</h2>
                <p className="mt-1 text-sm leading-6 text-slate-600">
                  用于追踪不同文章类型、来源、Skill 和模型组合的产出表现。
                </p>
              </div>
              <div className="flex min-w-0 flex-wrap gap-2">
                <Select
                  label="类别"
                  value={categoryFilter}
                  onChange={(value) => setCategoryFilter(value as ArticleCategory | "all")}
                  options={[
                    { value: "all", label: "全部类别" },
                    ...Object.entries(categoryLabels).map(([value, label]) => ({
                      value,
                      label
                    }))
                  ]}
                />
                <Select
                  label="状态"
                  value={statusFilter}
                  onChange={(value) => setStatusFilter(value as StatusFilter)}
                  options={[
                    { value: "all", label: "全部状态" },
                    ...Object.entries(statusLabels).map(([value, label]) => ({
                      value,
                      label
                    }))
                  ]}
                />
                <Select
                  label="可用性"
                  value={usableFilter}
                  onChange={(value) => setUsableFilter(value as UsableFilter)}
                  options={[
                    { value: "all", label: "全部" },
                    { value: "usable", label: "可用" },
                    { value: "unusable", label: "不可用" },
                    { value: "pending", label: "待确认" }
                  ]}
                />
                <Select
                  label="时间"
                  value={timeFilter}
                  onChange={(value) => setTimeFilter(value as TimeFilter)}
                  options={[
                    { value: "all", label: "全部时间" },
                    { value: "today", label: "今天" },
                    { value: "7d", label: "近 7 天" }
                  ]}
                />
                <Select
                  label="联网"
                  value={webSearchFilter}
                  onChange={(value) => setWebSearchFilter(value as WebSearchFilter)}
                  options={[
                    { value: "all", label: "全部" },
                    { value: "enabled", label: "已开启" },
                    { value: "disabled", label: "未开启" }
                  ]}
                />
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-slate-500">
                    最低评分
                  </span>
                  <input
                    type="number"
                    min="0"
                    max="10"
                    step="0.5"
                    value={minScore}
                    onChange={(event) => setMinScore(Number(event.target.value) || 0)}
                    className="h-10 w-24 rounded border border-line bg-white px-3 text-sm outline-none transition focus:border-signal"
                  />
                </label>
              </div>
            </div>

            <div className="mt-4 space-y-3">
              {filteredSummaries.map((summary) => (
                <article
                  key={summary.id}
                  className={`min-w-0 rounded border p-4 transition ${
                    summary.id === selectedSummary.id
                      ? "border-signal bg-blue-50"
                      : "border-line bg-white hover:border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedId(summary.id)}
                    className="block w-full text-left"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone="blue">{categoryLabels[summary.category]}</Badge>
                          <Badge tone={statusTone(summary.status)}>
                            {statusLabels[summary.status]}
                          </Badge>
                          <Badge tone={usableTone(summary.usable)}>
                            {usableLabel(summary.usable)}
                          </Badge>
                        </div>
                        <h3 className="mt-3 text-base font-semibold tracking-normal text-slate-950">
                          {summary.title}
                        </h3>
                        <p className="mt-2 line-clamp-2 text-sm leading-6 text-slate-600">
                          {summary.sourceSummary}
                        </p>
                      </div>
                      <div className="w-24 shrink-0 rounded border border-line bg-white px-3 py-2 text-center">
                        <p className="text-xs text-slate-500">最终评分</p>
                        <p className="mt-1 text-2xl font-semibold text-slate-950">
                          {summary.finalScore ?? "--"}
                        </p>
                      </div>
                    </div>
                  </button>
                  <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-500">
                    <span>{formatDateTime(summary.generatedAt)}</span>
                    <span>{summary.writingSkill}</span>
                    <span>{summary.webSearchEnabled ? "已联网" : "未联网"}</span>
                    <span>{summary.modelUsed}</span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <SmallActionButton onClick={() => setSelectedId(summary.id)}>
                      查看
                    </SmallActionButton>
                    <SmallActionButton onClick={() => setSelectedId(summary.id)}>
                      编辑
                    </SmallActionButton>
                    <SmallActionButton onClick={() => exportSummary(summary)}>
                      导出
                    </SmallActionButton>
                    <SmallActionButton
                      danger
                      onClick={() => deleteSummary(summary.id)}
                    >
                      删除
                    </SmallActionButton>
                  </div>
                </article>
              ))}

              {!filteredSummaries.length && (
                <div className="rounded border border-dashed border-line bg-slate-50 p-8 text-center text-sm text-slate-500">
                  当前筛选下没有记录。
                </div>
              )}
            </div>

            <div className="mt-5 grid gap-3 border-t border-line pt-5 md:grid-cols-2">
              <section className="rounded border border-line bg-slate-50 p-4">
                <h3 className="text-sm font-semibold text-slate-900">文章类别统计</h3>
                <div className="mt-3 space-y-2">
                  {categoryStats.map((item) => (
                    <div
                      key={item.category}
                      className="flex flex-wrap items-center justify-between gap-2 rounded border border-line bg-white px-3 py-2 text-sm"
                    >
                      <span className="font-semibold text-slate-800">
                        {categoryLabels[item.category]}
                      </span>
                      <span className="text-slate-600">
                        生成 {item.total} 篇，可用 {item.usableCount} 篇，可用率 {item.usableRate}%
                      </span>
                    </div>
                  ))}
                </div>
              </section>
              <section className="rounded border border-line bg-slate-50 p-4">
                <h3 className="text-sm font-semibold text-slate-900">
                  联网搜索可用率对比
                </h3>
                <div className="mt-3 grid gap-2">
                  <RateRow label="已开启联网搜索" rate={stats.webEnabledUsableRate} />
                  <RateRow label="未开启联网搜索" rate={stats.webDisabledUsableRate} />
                </div>
              </section>
            </div>
          </section>

          <aside className="min-w-0 rounded border border-line bg-white p-5 shadow-soft">
            <div className="border-b border-line pb-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="slate">文章生成总结</Badge>
                <Badge tone="blue">ArticleGenerationSummary</Badge>
                <Badge tone={statusTone(selectedSummary.status)}>
                  {statusLabels[selectedSummary.status]}
                </Badge>
              </div>
              <h2 className="mt-3 text-xl font-semibold tracking-normal">
                {selectedSummary.title}
              </h2>
              <p className="mt-2 text-sm text-slate-500">
                记录 ID：{selectedSummary.id} · 文章 ID：{selectedSummary.articleId}
              </p>
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <Field label="生成时间" value={formatDateTime(selectedSummary.generatedAt)} />
              <label className="rounded border border-line bg-slate-50 px-3 py-2">
                <span className="text-xs text-slate-500">文章类别</span>
                <select
                  value={selectedSummary.category}
                  onChange={(event) =>
                    updateSelectedSummary({
                      category: event.target.value as ArticleCategory
                    })
                  }
                  className="mt-1 w-full rounded border border-line bg-white px-2 py-1 text-sm font-semibold text-slate-900 outline-none transition focus:border-signal"
                >
                  {articleCategories.map((category) => (
                    <option key={category} value={category}>
                      {categoryLabels[category]}
                    </option>
                  ))}
                </select>
              </label>
              <Field
                label="文章来源"
                value={
                  selectedSummary.sourceType
                    ? sourceTypeLabels[selectedSummary.sourceType]
                    : "未记录"
                }
              />
              <Field label="写作 Skill" value={selectedSummary.writingSkill ?? "未记录"} />
              <Field label="模型" value={selectedSummary.modelUsed ?? "未记录"} />
              <Field
                label="联网搜索"
                value={selectedSummary.webSearchEnabled ? "开启" : "关闭"}
              />
              <Field
                label="时间范围"
                value={
                  selectedSummary.timeRangeEnabled && selectedSummary.timeRange
                    ? `${formatShortDate(selectedSummary.timeRange.startTime)} 至 ${formatShortDate(
                        selectedSummary.timeRange.endTime
                      )}`
                    : "未启用"
                }
              />
              <Field
                label="质量等级"
                value={
                  selectedSummary.qualityLevel
                    ? qualityLabels[selectedSummary.qualityLevel]
                    : "未评分"
                }
              />
            </div>

            <div className="mt-5 rounded border border-line bg-slate-50 p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-slate-900">人工可用性确认</p>
                  <p className="mt-1 text-xs leading-5 text-slate-500">
                    文章正文不进入此模块，只沉淀生产表现和编辑判断。
                  </p>
                </div>
                <div className="rounded border border-line bg-white px-3 py-2 text-center">
                  <p className="text-xs text-slate-500">评分</p>
                  <p className="text-xl font-semibold">{selectedSummary.finalScore ?? "--"}</p>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2">
                <ToggleButton
                  active={selectedSummary.usable === true}
                  onClick={() => markUsable(true)}
                >
                  可用
                </ToggleButton>
                <ToggleButton
                  active={selectedSummary.usable === false}
                  onClick={() => markUsable(false)}
                >
                  不可用
                </ToggleButton>
                <ToggleButton
                  active={selectedSummary.usable === null}
                  onClick={() => markUsable(null)}
                >
                  待确认
                </ToggleButton>
              </div>

              <div className="mt-4">
                <p className="text-sm font-semibold text-slate-800">不可用原因</p>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {unusableReasonOptions.map((reason) => (
                    <label
                      key={reason}
                      className="flex min-h-10 items-center gap-2 rounded border border-line bg-white px-3 py-2 text-sm text-slate-700"
                    >
                      <input
                        type="checkbox"
                        checked={selectedSummary.unusableReasonTags?.includes(reason) ?? false}
                        onChange={() => toggleUnusableReason(reason)}
                        className="h-4 w-4 accent-blue-600"
                      />
                      <span>{reason}</span>
                    </label>
                  ))}
                </div>
                <textarea
                  value={selectedSummary.unusableReason ?? ""}
                  onChange={(event) =>
                    updateSelectedSummary({ unusableReason: event.target.value })
                  }
                  className="mt-3 min-h-20 w-full resize-none rounded border border-line bg-white px-3 py-2 text-sm leading-6 outline-none transition focus:border-signal"
                  placeholder="其他说明：如来源不足、数据口径冲突、时效过期、表述风险高"
                />
              </div>

              <label className="mt-4 block">
                <span className="text-sm font-semibold text-slate-800">编辑备注</span>
                <textarea
                  value={selectedSummary.editorNote ?? ""}
                  onChange={(event) =>
                    updateSelectedSummary({ editorNote: event.target.value })
                  }
                  className="mt-2 min-h-24 w-full resize-none rounded border border-line bg-white px-3 py-2 text-sm leading-6 outline-none transition focus:border-signal"
                  placeholder="记录适合发布的平台、需要返修的部分、后续复盘标签等"
                />
              </label>

              <label className="mt-4 block">
                <span className="text-sm font-semibold text-slate-800">文章状态</span>
                <select
                  value={selectedSummary.status}
                  onChange={(event) =>
                    updateSelectedSummary({
                      status: event.target.value as ArticleGenerationSummary["status"]
                    })
                  }
                  className="mt-2 w-full rounded border border-line bg-white px-3 py-2 text-sm outline-none transition focus:border-signal"
                >
                  {Object.entries(statusLabels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="mt-5 rounded border border-line p-4">
              <h3 className="text-sm font-semibold text-slate-900">来源摘要</h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                {selectedSummary.sourceSummary}
              </p>
            </div>

            <div className="mt-5 overflow-hidden rounded border border-line">
              <div className="border-b border-line bg-slate-100 px-4 py-3 text-sm font-semibold">
                结构化记录预览
              </div>
              <pre className="max-h-72 max-w-full overflow-auto bg-slate-950 p-4 text-xs leading-5 text-slate-100">
                {JSON.stringify(selectedSummary, null, 2)}
              </pre>
            </div>
          </aside>
        </div>
      </section>
    </main>
  );
}

function Metric({
  label,
  value,
  note,
  tone
}: {
  label: string;
  value: string;
  note: string;
  tone: "blue" | "emerald" | "amber" | "slate";
}) {
  const toneClass = {
    blue: "border-blue-100 bg-blue-50 text-blue-700",
    emerald: "border-emerald-100 bg-emerald-50 text-emerald-700",
    amber: "border-amber-100 bg-amber-50 text-amber-700",
    slate: "border-slate-200 bg-slate-100 text-slate-700"
  }[tone];

  return (
    <div className="rounded border border-line bg-white p-4 shadow-soft">
      <span className={`rounded border px-2 py-1 text-xs font-semibold ${toneClass}`}>
        {label}
      </span>
      <p className="mt-3 text-3xl font-semibold tracking-normal text-slate-950">
        {value}
      </p>
      <p className="mt-1 text-sm text-slate-500">{note}</p>
    </div>
  );
}

function Select({
  label,
  value,
  options,
  onChange
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold text-slate-500">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-10 max-w-full rounded border border-line bg-white px-3 text-sm outline-none transition focus:border-signal"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-line bg-slate-50 px-3 py-2">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-1 break-words text-sm font-semibold text-slate-900">{value}</p>
    </div>
  );
}

function Badge({
  tone,
  children
}: {
  tone: "blue" | "emerald" | "amber" | "rose" | "slate";
  children: React.ReactNode;
}) {
  const toneClass = {
    blue: "bg-blue-50 text-blue-700 border-blue-100",
    emerald: "bg-emerald-50 text-emerald-700 border-emerald-100",
    amber: "bg-amber-50 text-amber-700 border-amber-100",
    rose: "bg-rose-50 text-rose-700 border-rose-100",
    slate: "bg-slate-100 text-slate-700 border-slate-200"
  }[tone];

  return (
    <span className={`rounded border px-2 py-1 text-xs font-semibold ${toneClass}`}>
      {children}
    </span>
  );
}

function ToggleButton({
  active,
  onClick,
  children
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`h-10 rounded border px-3 text-sm font-semibold transition ${
        active
          ? "border-signal bg-signal text-white"
          : "border-line bg-white text-slate-700 hover:border-slate-300"
      }`}
    >
      {children}
    </button>
  );
}

function SmallActionButton({
  children,
  danger = false,
  onClick
}: {
  children: React.ReactNode;
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded border px-3 py-2 text-xs font-semibold transition ${
        danger
          ? "border-rose-100 bg-rose-50 text-rose-700 hover:bg-rose-100"
          : "border-line bg-white text-slate-700 hover:bg-slate-100"
      }`}
    >
      {children}
    </button>
  );
}

function RateRow({ label, rate }: { label: string; rate: number }) {
  return (
    <div className="rounded border border-line bg-white px-3 py-3">
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="font-semibold text-slate-800">{label}</span>
        <span className="text-slate-600">{rate}%</span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded bg-slate-100">
        <div
          className="h-full rounded bg-signal"
          style={{ width: `${Math.min(Math.max(rate, 0), 100)}%` }}
        />
      </div>
    </div>
  );
}

function statusTone(
  status: ArticleGenerationSummary["status"]
): "blue" | "emerald" | "amber" | "rose" | "slate" {
  if (status === "published" || status === "usable") {
    return "emerald";
  }
  if (status === "unusable") {
    return "rose";
  }
  if (status === "needs_revision") {
    return "amber";
  }
  return "slate";
}

function usableTone(usable: ArticleGenerationSummary["usable"]) {
  if (usable === true) {
    return "emerald";
  }
  if (usable === false) {
    return "rose";
  }
  return "amber";
}

function usableLabel(usable: ArticleGenerationSummary["usable"]) {
  if (usable === true) {
    return "可用";
  }
  if (usable === false) {
    return "不可用";
  }
  return "待确认";
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}

function formatShortDate(value?: string) {
  if (!value) {
    return "未记录";
  }

  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit"
  }).format(new Date(value));
}

function getUsableRate(records: ArticleGenerationSummary[]) {
  if (!records.length) {
    return 0;
  }

  const usableCount = records.filter((record) => record.usable === true).length;
  return Math.round((usableCount / records.length) * 100);
}

function isWithinTimeFilter(value: string, filter: TimeFilter) {
  if (filter === "all") {
    return true;
  }

  const generatedTime = new Date(value).getTime();
  const now = new Date("2026-06-16T23:59:59+08:00").getTime();

  if (filter === "today") {
    const startOfDay = new Date("2026-06-16T00:00:00+08:00").getTime();
    return generatedTime >= startOfDay && generatedTime <= now;
  }

  const sevenDaysAgo = now - 7 * 24 * 60 * 60 * 1000;
  return generatedTime >= sevenDaysAgo && generatedTime <= now;
}

function getCurrentBeijingIso() {
  const beijingTime = new Date(Date.now() + 8 * 60 * 60 * 1000);
  return `${beijingTime.toISOString().slice(0, 19)}+08:00`;
}
