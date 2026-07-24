import { useState } from "react";
import type {
  ArticleTask,
  ExternalSourceCandidate,
  ResearchSessionSummary
} from "@/lib/types/article";
import { ResearchPanel } from "./ResearchPanel";

type ArticleResultProps = {
  task: ArticleTask | null;
  articleVersions?: ArticleVersionPreview[];
  selectedVersionNumber?: number | null;
  onSelectVersion?: (versionNumber: number) => void;
  researchSessions?: ResearchSessionSummary[];
  candidatesBySession?: Record<string, ExternalSourceCandidate[]>;
  onStartResearch?: () => void;
  onAdoptCandidates?: (sessionId: string, candidateIds: string[]) => void;
  onGenerateVersion?: (sessionId: string) => void;
  onRefreshSessions?: () => void;
  isRunning?: boolean;
  researchError?: string;
};

export type ArticleVersionPreview = {
  id: string;
  versionNumber: number;
  title: string;
  body: string;
  generationModel: string | null;
  generatedBy: string;
  isCurrent: boolean;
  parentVersionId?: string | null;
  createdFrom?: string;
  revisionInstruction?: string | null;
  changeSummary?: string[];
  modifiedSections?: string[];
  verificationStatus?: string;
  riskLevel?: string;
  lead?: string;
  conclusion?: string;
  createdAt: string;
};

type TabId =
  | "facts"
  | "knowledge"
  | "brief"
  | "angle"
  | "titles"
  | "outline"
  | "draft"
  | "inspection"
  | "rules"
  | "data"
  | "research"
  | "traffic"
  | "judge"
  | "risk";

const tabs: { id: TabId; label: string }[] = [
  { id: "facts", label: "素材事实" },
  { id: "knowledge", label: "知识背景" },
  { id: "brief", label: "总编简报" },
  { id: "angle", label: "选题角度" },
  { id: "titles", label: "推荐标题" },
  { id: "outline", label: "文章提纲" },
  { id: "draft", label: "正文" },
  { id: "inspection", label: "内部审稿结果" },
  { id: "rules", label: "规则闸门" },
  { id: "data", label: "数据核验" },
  { id: "research", label: "补充研究" },
  { id: "traffic", label: "流量优化" },
  { id: "judge", label: "裁判结果" },
  { id: "risk", label: "风险提示" }
];

export function ArticleResult({
  task,
  articleVersions = [],
  selectedVersionNumber,
  onSelectVersion,
  researchSessions = [],
  candidatesBySession = {},
  onStartResearch,
  onAdoptCandidates,
  onGenerateVersion,
  onRefreshSessions,
  isRunning = false,
  researchError = ""
}: ArticleResultProps) {
  const [activeTab, setActiveTab] = useState<TabId>("draft");
  const [draftView, setDraftView] = useState<"quality" | "first">("quality");
  const firstDraftVersion = articleVersions.find(
    (version) => version.id === task?.firstDraftVersionId
  );
  const qualityVersion = articleVersions.find(
    (version) => version.id === task?.qualityCheckedVersionId
  );
  const selectedArticleVersion = articleVersions.find(
    (version) => version.versionNumber === selectedVersionNumber
  );
  const displayedDraft =
    draftView === "first" && firstDraftVersion
      ? firstDraftVersion.body
      : selectedArticleVersion?.body || qualityVersion?.body || task?.draftContent || "";
  const displayedTitle =
    draftView === "first" && firstDraftVersion
      ? firstDraftVersion.title
      : selectedArticleVersion?.title || qualityVersion?.title || task?.draftTitle || "";
  const draftWordCount = displayedDraft
    ? displayedDraft.replace(/\s/g, "").length
    : 0;

  async function copyDraft() {
    if (!displayedDraft || !navigator.clipboard) {
      return;
    }

    await navigator.clipboard.writeText(displayedDraft);
  }

  return (
    <section className="rounded border border-line bg-white p-5 shadow-soft">
      <div className="flex flex-wrap gap-2 border-b border-line pb-4">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`rounded px-3 py-2 text-sm font-semibold transition ${
              activeTab === tab.id
                ? "bg-ink text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="mt-5 min-h-[540px]">
        {activeTab === "facts" && (
          <Panel title="素材事实卡片">
            {task?.materialAssessment ? (
              <div className="space-y-5">
                <div className="rounded border border-line bg-slate-50 p-4">
                  <p><strong>核心事件：</strong>{task.materialAssessment.keyEvent}</p>
                  <p><strong>涉及企业：</strong>{task.materialAssessment.companiesMentioned.join("、") || "未明确"}</p>
                  <p><strong>产品或技术：</strong>{task.materialAssessment.productsOrTechnologies.join("、") || "未明确"}</p>
                </div>
                <div className="space-y-3">
                  {task.materialAssessment.facts.map((fact) => (
                    <div key={fact.id} className="rounded border border-line p-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <strong>{fact.claim}</strong>
                        <span className="rounded bg-slate-100 px-2 py-1 text-xs text-slate-600">
                          {fact.verificationStatus}
                        </span>
                      </div>
                      <p className="mt-2 text-slate-600">原文证据：{fact.evidenceQuote}</p>
                      <p className="mt-1 text-slate-500">{fact.note}</p>
                    </div>
                  ))}
                </div>
                <ListBlock title="缺失信息" items={task.materialAssessment.missingInformation} />
                <ListBlock title="待核验内容" items={task.materialAssessment.riskWarnings} />
                {task.factLedger && <FactLedgerPanel task={task} />}
              </div>
            ) : (
              "选择真实内容生产模式并运行后，这里会显示素材事实、原文证据和待核验信息。"
            )}
          </Panel>
        )}

        {activeTab === "knowledge" && (
          <Panel title="Obsidian 知识库背景">
            {task?.knowledgeVaultContext ? (
              <div className="space-y-5">
                <div className="rounded border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900">
                  <strong>使用边界：</strong>
                  {task.knowledgeVaultContext.factBoundary}
                </div>
                <div className="rounded border border-line bg-slate-50 p-4">
                  <p>
                    <strong>知识库路径：</strong>
                    {task.knowledgeVaultContext.vaultPath}
                  </p>
                  <p>
                    <strong>读取时间：</strong>
                    {new Date(task.knowledgeVaultContext.retrievedAt).toLocaleString()}
                  </p>
                  <p>
                    <strong>检索关键词：</strong>
                    {task.knowledgeVaultContext.queryTerms.join("、") || "未提取到明确关键词"}
                  </p>
                </div>
                <div>
                  <h4 className="mb-2 font-semibold">召回页面</h4>
                  {task.knowledgeVaultContext.matchedPages.length ? (
                    <div className="space-y-3">
                      {task.knowledgeVaultContext.matchedPages.map((page) => (
                        <div key={page.path} className="rounded border border-line p-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <strong>{page.title}</strong>
                            <span className="rounded bg-slate-100 px-2 py-1 text-xs text-slate-600">
                              score {page.score}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-slate-500">{page.path}</p>
                          <p className="mt-2 text-sm leading-6 text-slate-700">
                            {page.excerpt}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-slate-600">没有召回强相关页面。</p>
                  )}
                </div>
                <div>
                  <h4 className="mb-2 font-semibold">建议补充来源</h4>
                  <ListBlock
                    title=""
                    items={task.knowledgeVaultContext.suggestedResearchGaps}
                  />
                </div>
              </div>
            ) : (
              "工作流运行到总编阶段前，会自动读取 Obsidian 知识库背景。若这里为空，请确认 knowledge-vault 目录存在。"
            )}
          </Panel>
        )}

        {activeTab === "brief" && (
          <Panel title="总编简报">
            {task?.editorialBrief ? (
              <div className="space-y-4">
                <p><strong>是否建议写：</strong>{task.editorialBrief.recommendedToWrite ? "是" : "否"}</p>
                <p><strong>原因：</strong>{task.editorialBrief.reason}</p>
                <p><strong>推荐角度：</strong>{task.editorialBrief.selectedAngle}</p>
                <p><strong>目标读者：</strong>{task.editorialBrief.targetAudience}</p>
                <p><strong>文章模式：</strong>{formatArticleMode(task.editorialBrief.articleMode)}</p>
                <p><strong>信心等级：</strong>{formatConfidence(task.editorialBrief.confidenceLevel)}</p>
                <p><strong>发布标签：</strong>{task.editorialBrief.publishLabel ?? "产业观察"}</p>
                <p><strong>核心问题：</strong>{task.editorialBrief.coreQuestion}</p>
                <p><strong>文章定位：</strong>{task.editorialBrief.contentPositioning}</p>
                <ListBlock title="可写观点" items={task.editorialBrief.supportedClaims} />
                <ListBlock title="禁止扩大解读的观点" items={task.editorialBrief.claimsToAvoid} />
                <ListBlock title="待补充资料" items={task.editorialBrief.additionalResearchNeeded} />
                <ListBlock title="标题方向" items={task.editorialBrief.proposedTitles} />
                <ListBlock title="建议提纲" items={task.editorialBrief.suggestedOutline} />
              </div>
            ) : (
              "选择真实内容生产模式并运行后，这里会显示总编选题简报。"
            )}
          </Panel>
        )}

        {activeTab === "angle" && (
          <Panel title="选题角度">
            {task?.blockedReason ||
              task?.selectedAngle ||
              "工作流运行后显示总编推荐角度。"}
          </Panel>
        )}

        {activeTab === "titles" && (
          <Panel title="推荐标题">
            <RecommendedTitlesPanel task={task} />
          </Panel>
        )}

        {activeTab === "outline" && (
          <Panel title="文章提纲">
            <pre className="whitespace-pre-wrap text-sm leading-7 text-slate-700">
              {task?.outline || "工作流运行后显示文章提纲。"}
            </pre>
          </Panel>
        )}

        {activeTab === "draft" && (
          <article>
            <div className="flex flex-col gap-3 border-b border-line pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-lg font-semibold">
                  {draftView === "first" ? "Writer 原始初稿" : "质量检查版本"}
                </h3>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-slate-500">
                  <span
                    className={`rounded px-2 py-1 text-xs font-semibold ${
                      task?.isRealDraft
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {task?.isRealDraft ? "MiniMax 正式稿" : "尚未生成正式稿"}
                  </span>
                  <span>v{task?.currentVersion ?? 0}</span>
                  <span>当前字数 {draftWordCount}</span>
                  {task?.isRealDraft && (
                    <>
                      <span>模型：{task.generationModel}</span>
                      <span>生成模式：正式稿</span>
                    </>
                  )}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setDraftView("quality")}
                    className={`rounded px-3 py-2 text-xs font-semibold ${
                      draftView === "quality"
                        ? "bg-ink text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    质量版本
                  </button>
                  <button
                    type="button"
                    onClick={() => setDraftView("first")}
                    disabled={!firstDraftVersion}
                    className={`rounded px-3 py-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${
                      draftView === "first"
                        ? "bg-ink text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    Writer 原始初稿
                  </button>
                </div>
                {articleVersions.length > 0 && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                    <span className="text-slate-500">历史版本</span>
                    {articleVersions.map((version) => (
                      <button
                        key={version.id}
                        type="button"
                        onClick={() => onSelectVersion?.(version.versionNumber)}
                        className={`rounded px-2 py-1 text-xs font-semibold ${
                          selectedVersionNumber === version.versionNumber
                            ? "bg-ink text-white"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                      >
                        V{version.versionNumber}
                        {version.isCurrent ? " 当前" : ""}
                      </button>
                    ))}
                  </div>
                )}
                {selectedVersionNumber && articleVersions.length > 0 && (
                  <VersionMeta
                    versions={articleVersions}
                    selectedVersionNumber={selectedVersionNumber}
                  />
                )}
              </div>
              <button
                type="button"
                onClick={copyDraft}
                disabled={!displayedDraft}
                className="rounded bg-signal px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                复制正文
              </button>
            </div>
            {displayedDraft ? (
              <>
                {task?.isRealDraft && draftView === "quality" && (
                  <div className="mt-5 rounded border border-emerald-200 bg-emerald-50 p-4 text-sm leading-6 text-emerald-800">
                    当前默认展示的是内部审稿与风险改写后的质量版本；可切换查看 Writer 原始初稿。
                  </div>
                )}
                <div className="mt-5 max-w-3xl text-sm leading-8 text-slate-700">
                  {displayedDraft.split("\n\n").map((paragraph, index) =>
                    paragraph.startsWith("# ") ? (
                      <h2 key={index} className="mb-4 text-2xl font-semibold text-ink">
                        {paragraph.replace("# ", "") || displayedTitle}
                      </h2>
                    ) : (
                      <p key={index} className="mb-4">
                        {paragraph}
                      </p>
                    )
                  )}
                </div>
                <div className="mt-6 rounded border border-dashed border-line bg-slate-50 p-4">
                  <p className="text-sm font-semibold text-slate-700">
                    后续能力：保存为优秀案例 / 记录编辑反馈 / 纳入知识库
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {["保存为优秀案例", "记录编辑反馈", "纳入知识库"].map(
                      (label) => (
                        <button
                          key={label}
                          type="button"
                          disabled
                          className="rounded border border-line bg-white px-3 py-2 text-xs font-semibold text-slate-400"
                        >
                          {label}
                        </button>
                      )
                    )}
                  </div>
                </div>
              </>
            ) : (
              <EmptyState>点击“创建正式稿”后显示文章正文。</EmptyState>
            )}
          </article>
        )}

        {activeTab === "inspection" && (
          <Panel title="内部审稿结果">
            {task?.draftInspectionReport ? (
              <DraftInspectionPanel task={task} />
            ) : (
              "Writer 生成正文后，这里会显示内部审稿结论、命中片段和风险改写记录。"
            )}
          </Panel>
        )}

        {activeTab === "data" && (
          <Panel title="数据核验">
            {task?.dataCheckReport ? (
              <DataCheckPanel task={task} />
            ) : task?.sources.length ? (
              <div className="space-y-3">
                {task.sources.map((source) => (
                  <div key={source.id} className="rounded border border-line p-3">
                    <div className="flex items-center justify-between gap-3">
                      <strong className="text-sm">{source.title}</strong>
                      <span className="text-xs">
                        {source.verified ? "已核实" : "未核实"}
                      </span>
                    </div>
                    <p className="mt-2 text-sm leading-6 text-slate-600">
                      {source.publisher} · {source.confidence} ·{" "}
                      {source.isCoreData ? "可作为核心数据" : "不建议作为核心数据"}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">{source.note}</p>
                  </div>
                ))}
              </div>
            ) : (
              "工作流运行后显示数据核验结果。"
            )}
          </Panel>
        )}

        {activeTab === "rules" && (
          <Panel title="编辑规则闸门">
            {task?.ruleGuardReport ? (
              <RuleGuardPanel task={task} />
            ) : (
              "Writer 生成正文后，这里会显示禁用事实、技术分类和重复结论检查结果。"
            )}
          </Panel>
        )}

        {activeTab === "research" && (
          <Panel title="联网补充研究">
            <ResearchPanel
              taskId={task?.id ?? null}
              isRunning={isRunning}
              sessions={researchSessions}
              candidatesBySession={candidatesBySession}
              onStartResearch={onStartResearch ?? (() => {})}
              onAdoptCandidates={onAdoptCandidates ?? (() => {})}
              onGenerateVersion={onGenerateVersion ?? (() => {})}
              onRefreshSessions={onRefreshSessions ?? (() => {})}
              researchError={researchError}
            />
          </Panel>
        )}

        {activeTab === "traffic" && (
          <Panel title="流量优化">
            <pre className="whitespace-pre-wrap text-sm leading-7 text-slate-700">
              {findOutput(task, "traffic") || "工作流运行后显示流量优化建议。"}
            </pre>
          </Panel>
        )}

        {activeTab === "judge" && (
          <Panel title="裁判结果">
            <pre className="whitespace-pre-wrap text-sm leading-7 text-slate-700">
              {findOutput(task, "judge") || "工作流运行后显示裁判结果。"}
            </pre>
          </Panel>
        )}

        {activeTab === "risk" && (
          <Panel title="发布前必须完成的事实核验">
            <ListBlock
              title="风险与待补充信息"
              items={[
                ...(task?.factLedger?.informationBoundary ?? []),
                ...(task?.materialAssessment?.riskWarnings ?? []),
                ...(task?.editorialBrief?.additionalResearchNeeded ?? []),
                ...(task?.factualWarnings ?? []),
                ...(task?.ruleGuardReport?.violations.map(
                  (violation) => `${violation.reason}：${violation.rewrite}`
                ) ?? []),
                ...(task?.techTaxonomyReport?.issues.map(
                  (issue) => `${issue.term}：${issue.recommendation}`
                ) ?? []),
                ...(task?.riskRewriteReport?.movedToBoundary ?? [])
              ]}
            />
          </Panel>
        )}
      </div>
    </section>
  );
}

function RuleGuardPanel({ task }: { task: ArticleTask }) {
  const report = task.ruleGuardReport;

  if (!report) {
    return null;
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-3 md:grid-cols-3">
        <StatusLine label="闸门决策" value={formatRuleDecision(report.decision)} />
        <StatusLine label="命中规则" value={`${report.violations.length} 条`} />
        <StatusLine label="检查时间" value={new Date(report.checkedAt).toLocaleString()} />
      </div>
      <div className="rounded border border-line bg-slate-50 p-4 text-sm leading-6 text-slate-700">
        {report.summary}
      </div>
      {report.violations.length ? (
        <div className="space-y-3">
          {report.violations.map((violation) => (
            <div key={violation.id} className="rounded border border-line p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded px-2 py-1 text-xs font-semibold ${ruleLevelClass(violation.level)}`}>
                  {formatRuleLevel(violation.level)}
                </span>
                <span className="rounded bg-slate-100 px-2 py-1 text-xs text-slate-600">
                  {violation.ruleType}
                </span>
                <span className="text-xs text-slate-500">
                  位置 {violation.startIndex}-{violation.endIndex}
                </span>
              </div>
              <p className="mt-3 font-semibold text-slate-800">
                {violation.reason}
              </p>
              <p className="mt-2 rounded bg-rose-50 p-3 text-sm leading-6 text-rose-800">
                原文：{violation.matchedText}
              </p>
              {violation.context && (
                <p className="mt-2 text-xs leading-5 text-slate-500">
                  上下文：{violation.context}
                </p>
              )}
              <p className="mt-2 rounded bg-emerald-50 p-3 text-sm leading-6 text-emerald-800">
                建议替代表达：{violation.rewrite}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {["采纳改写", "移入信息边界", "删除"].map((label) => (
                  <button
                    key={label}
                    type="button"
                    disabled
                    className="rounded border border-line bg-white px-3 py-2 text-xs font-semibold text-slate-400"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState>未命中禁用事实、错误技术分类或重复结论硬规则。</EmptyState>
      )}
    </div>
  );
}

function DraftInspectionPanel({ task }: { task: ArticleTask }) {
  const report = task.draftInspectionReport;

  if (!report) {
    return null;
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-3 md:grid-cols-3">
        <StatusLine
          label="审稿结论"
          value={formatInspectionDecision(report.overallDecision)}
        />
        <StatusLine label="评分" value={`${report.score}`} />
        <StatusLine
          label="审稿版本"
          value={report.inspectedVersion === "revised_draft" ? "改写后复审" : "Writer 初稿"}
        />
      </div>
      <div className="space-y-3">
        {report.issues.length ? (
          report.issues.map((issue, index) => (
            <div key={`${issue.type}-${index}`} className="rounded border border-line p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded px-2 py-1 text-xs font-semibold ${issueSeverityClass(issue.severity)}`}>
                  {formatIssueSeverity(issue.severity)}
                </span>
                <span className="rounded bg-slate-100 px-2 py-1 text-xs text-slate-600">
                  {formatIssueType(issue.type)}
                </span>
                {issue.shouldMoveToInfoBoundary && (
                  <span className="rounded bg-amber-100 px-2 py-1 text-xs font-semibold text-amber-700">
                    移入信息边界
                  </span>
                )}
              </div>
              <p className="mt-3 rounded bg-rose-50 p-3 text-sm leading-6 text-rose-800">
                命中文本：{issue.span || "未提供具体片段"}
              </p>
              <p className="mt-2 text-sm leading-6 text-slate-700">
                问题原因：{issue.reason || "未提供"}
              </p>
              <p className="mt-2 rounded bg-emerald-50 p-3 text-sm leading-6 text-emerald-800">
                修改建议：{issue.fixInstruction || "未提供"}
              </p>
            </div>
          ))
        ) : (
          <EmptyState>内部审稿未发现需要阻断的问题。</EmptyState>
        )}
      </div>
      <div>
        <h4 className="text-sm font-semibold text-ink">RiskRewriter 修改记录</h4>
        {task.riskRewriteReport?.changes?.length ? (
          <div className="mt-3 space-y-3">
            {task.riskRewriteReport.changes.map((change, index) => (
              <div key={`${change.original}-${index}`} className="rounded border border-line p-4">
                <p className="text-sm font-semibold text-slate-800">
                  {change.reason || "风险改写"}
                </p>
                <p className="mt-2 rounded bg-rose-50 p-3 text-sm leading-6 text-rose-800">
                  原文：{change.original || "未提供"}
                </p>
                <p className="mt-2 rounded bg-emerald-50 p-3 text-sm leading-6 text-emerald-800">
                  改后：{change.revised || "未提供"}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-2 text-sm text-slate-500">
            暂无改写记录，可能是首次审稿已通过或模型未返回具体变更项。
          </p>
        )}
      </div>
      <ListBlock
        title="仍需人工核验"
        items={task.riskRewriteReport?.remainingRisks ?? []}
      />
    </div>
  );
}

function FactLedgerPanel({ task }: { task: ArticleTask }) {
  if (!task.factLedger) {
    return null;
  }

  return (
    <div className="rounded border border-line bg-white p-4">
      <h4 className="text-sm font-semibold text-ink">事实台账</h4>
      <p className="mt-2 text-sm leading-6 text-slate-600">
        {task.factLedger.summary}
      </p>
      <div className="mt-3 space-y-2">
        {task.factLedger.claims.map((claim) => (
          <div key={claim.id} className="rounded border border-slate-200 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold">{claim.claim}</span>
              <span className={`rounded px-2 py-1 text-xs font-semibold ${claimStatusClass(claim.status)}`}>
                {claim.status}
              </span>
              <span className="rounded bg-slate-100 px-2 py-1 text-xs text-slate-600">
                {claim.sourceGrade}级
              </span>
            </div>
            <p className="mt-2 text-xs leading-5 text-slate-500">
              证据：{claim.evidence || "无"}
            </p>
            <p className="mt-1 text-xs leading-5 text-slate-500">
              可写：{claim.allowedWording || "未给出"}；禁写：
              {claim.forbiddenWording || "未给出"}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

function RecommendedTitlesPanel({ task }: { task: ArticleTask | null }) {
  const trafficTitles = extractTrafficRecommendedTitles(
    findOutput(task, "traffic")
  );
  const groups = [
    {
      title: "当前推荐标题",
      items: uniqueStrings(task?.proposedTitles ?? [])
    },
    {
      title: "总编标题方向",
      items: uniqueStrings(task?.editorialBrief?.proposedTitles ?? [])
    },
    {
      title: "流量官优化标题",
      items: uniqueStrings(trafficTitles)
    }
  ].filter((group) => group.items.length > 0);

  if (!groups.length) {
    return <>工作流运行后显示推荐标题。</>;
  }

  return (
    <div className="space-y-5">
      {groups.map((group) => (
        <div key={group.title}>
          <h4 className="text-sm font-semibold text-ink">{group.title}</h4>
          <div className="mt-2 space-y-2">
            {group.items.map((title, index) => (
              <div
                key={`${group.title}-${title}`}
                className="rounded border border-line bg-slate-50 px-3 py-2 text-sm leading-6 text-slate-700"
              >
                {index + 1}. {title}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function extractTrafficRecommendedTitles(output: string) {
  if (!output) {
    return [];
  }

  const lines = output.split("\n").map((line) => line.trim()).filter(Boolean);
  const startIndex = lines.findIndex((line) => line.startsWith("推荐标题"));
  if (startIndex < 0) {
    return [];
  }

  const titles: string[] = [];
  for (const line of lines.slice(startIndex + 1)) {
    if (line.startsWith("视频号") || line.startsWith("黄金开头")) {
      break;
    }
    const title = line.replace(/^\d+[.、]\s*/, "").trim();
    if (title) {
      titles.push(title);
    }
  }
  return titles;
}

function uniqueStrings(items: string[]) {
  return Array.from(new Set(items.map((item) => item.trim()).filter(Boolean)));
}

function VersionMeta({
  versions,
  selectedVersionNumber
}: {
  versions: ArticleVersionPreview[];
  selectedVersionNumber: number;
}) {
  const selected = versions.find(
    (version) => version.versionNumber === selectedVersionNumber
  );
  const parent = selected?.parentVersionId
    ? versions.find((version) => version.id === selected.parentVersionId)
    : null;

  if (!selected) {
    return null;
  }

  return (
    <div className="mt-3 rounded border border-line bg-slate-50 p-3 text-xs leading-5 text-slate-600">
      <p>
        {selected.createdFrom === "chat_revision"
          ? `来源：基于 V${parent?.versionNumber ?? "?"} 对话修改`
          : selected.createdFrom === "full_rerun"
            ? "来源：重新运行全流程"
            : "来源：初始生成稿"}
      </p>
      <p>核验状态：{formatVerification(selected.verificationStatus)}</p>
      <p>风险等级：{formatRisk(selected.riskLevel ?? "unknown")}</p>
      {selected.revisionInstruction && (
        <p>用户修改指令：{selected.revisionInstruction}</p>
      )}
      {selected.changeSummary?.length ? (
        <p>修改摘要：{selected.changeSummary.join("；")}</p>
      ) : null}
      {parent && (
        <details className="mt-2">
          <summary className="cursor-pointer font-semibold text-slate-700">
            与 V{parent.versionNumber} 对比
          </summary>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <div className="rounded border border-line bg-white p-3">
              <p className="font-semibold">V{parent.versionNumber}</p>
              <p className="mt-2 font-semibold">{parent.title}</p>
              <p className="mt-2 whitespace-pre-wrap">{parent.body}</p>
            </div>
            <div className="rounded border border-line bg-white p-3">
              <p className="font-semibold">V{selected.versionNumber}</p>
              <p className="mt-2 font-semibold">{selected.title}</p>
              <p className="mt-2 whitespace-pre-wrap">{selected.body}</p>
            </div>
          </div>
        </details>
      )}
    </div>
  );
}

function Panel({
  title,
  children
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <article>
      <h3 className="text-lg font-semibold">{title}</h3>
      <div className="mt-4 text-sm leading-7 text-slate-700">{children}</div>
    </article>
  );
}

function EmptyState({ children }: { children: React.ReactNode }) {
  return (
    <div className="mt-5 flex min-h-[420px] items-center justify-center rounded border border-dashed border-line bg-slate-50 text-sm text-slate-500">
      {children}
    </div>
  );
}

function ListBlock({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <h4 className="text-sm font-semibold text-ink">{title}</h4>
      {items.length ? (
        <ul className="mt-2 space-y-2 text-sm leading-6 text-slate-600">
          {items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-slate-500">暂无</p>
      )}
    </div>
  );
}

function DataCheckPanel({ task }: { task: ArticleTask }) {
  const report = task.dataCheckReport;

  if (!report) {
    return null;
  }

  return (
    <div className="space-y-5">
      <div className="rounded border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-800">
        当前仅完成来源文本对照核验，未自动访问外部链接，也未完成独立事实验证。
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <StatusLine label="来源文本核对" value="已完成" />
        <StatusLine label="外部链接核验" value="未进行" />
        <StatusLine
          label="48 小时核心时效核验"
          value={formatFreshnessResult(report.freshnessCheckResult)}
        />
        <StatusLine label="风险等级" value={formatRisk(report.overallRiskLevel)} />
        <StatusLine
          label="发布建议"
          value={
            task.publicationReadiness === "blocked_by_data_risk"
              ? "数据风险未解除，不可发布"
              : report.publicationRecommendation === "continue_editorial_review"
                ? "可继续编辑审核"
                : "修改后再审核"
          }
        />
      </div>
      {report.freshnessCheckEnabled ? (
        <div className="rounded border border-line bg-slate-50 p-3 text-sm text-slate-600">
          时效窗口：{report.freshnessWindowHours} 小时；结果：
          {formatFreshnessResult(report.freshnessCheckResult)}
        </div>
      ) : (
        <div className="rounded border border-line bg-slate-50 p-3 text-sm text-slate-600">
          48 小时核心时效核验：未启用。当前文章仍执行来源文本支持检查与事实风险检查。
        </div>
      )}
      <div className="space-y-3">
        {report.extractedClaims.map((claim) => (
          <div key={claim.id} className="rounded border border-line p-3">
            <div className="flex flex-wrap items-center gap-2">
              <strong>{claim.claim}</strong>
              <span className={`rounded px-2 py-1 text-xs ${claimStatusClass(claim.verificationStatus)}`}>
                {claimStatusLabel(claim.verificationStatus)}
              </span>
              <span className="rounded bg-slate-100 px-2 py-1 text-xs text-slate-600">
                {claim.riskLevel}
              </span>
            </div>
            <p className="mt-2 text-slate-600">证据片段：{claim.evidenceQuote || "无"}</p>
            <div className="mt-2 grid gap-2 rounded bg-slate-50 p-3 text-xs leading-5 text-slate-600 md:grid-cols-2">
              <p>数据来源：{formatClaimSourceOrigin(claim.sourceOrigin)}</p>
              <p>可信度等级：{claim.sourceGrade}</p>
              <p>sourceOrigin：{claim.sourceOrigin}</p>
              <p>sourceGrade：{claim.sourceGrade}</p>
              <p>是否匹配来源：{claim.sourceMatched ? "是" : "否"}</p>
              <p>仍需官方核验：{claim.userVerified ? "否" : "是"}</p>
              <p>对外信源表达：{claim.publicAttribution || "未给出"}</p>
              <p>处理决策：{formatClaimDecision(claim.decision)}</p>
              <p className="md:col-span-2">
                matchedEvidence：{claim.matchedEvidence || "无"}
              </p>
              <p className="md:col-span-2">
                建议表达：{claim.safeWording || "未给出"}
              </p>
            </div>
            <p className="mt-1 text-slate-500">
              类型：{claim.category}；重要程度：{claim.importance}；48 小时：
              {claim.isWithin48Hours === undefined
                ? "未启用或不适用"
                : claim.isWithin48Hours
                  ? "通过"
                  : "不通过"}
              ；外部核验：未进行
            </p>
            <p className="mt-1 text-slate-600">问题：{claim.issue || "暂无"}</p>
            <p className="mt-1 text-slate-600">修改建议：{claim.revisionSuggestion || "暂无"}</p>
          </div>
        ))}
      </div>
      <ListBlock title="必改问题" items={report.mandatoryRevisions} />
      <ListBlock title="人工核验清单" items={report.manualVerificationChecklist} />
    </div>
  );
}

function StatusLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-line bg-slate-50 p-3">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-1 font-semibold text-slate-800">{value}</p>
    </div>
  );
}

function formatFreshnessResult(result: string) {
  const labels: Record<string, string> = {
    not_enabled: "未启用",
    passed: "通过",
    failed: "不通过",
    missing_published_at: "无发布时间",
    not_applicable: "不适用"
  };
  return labels[result] ?? result;
}

function formatVerification(status?: string) {
  const labels: Record<string, string> = {
    not_checked: "未完成",
    source_text_checked: "已完成",
    requires_revision: "需修改后复核"
  };
  return labels[status ?? ""] ?? "未完成";
}

function formatRisk(risk: string) {
  if (risk === "low") {
    return "低";
  }
  if (risk === "medium") {
    return "中";
  }
  if (risk === "high") {
    return "高";
  }
  return "未核验";
}

function formatClaimSourceOrigin(origin: string) {
  const labels: Record<string, string> = {
    official_source: "官方/一手公开来源",
    user_source_document: "用户来源文本",
    user_raw_material: "用户素材",
    web_source: "外部检索来源",
    model_generated: "模型生成",
    unknown: "未知"
  };
  return labels[origin] ?? origin;
}

function formatClaimDecision(decision: string) {
  const labels: Record<string, string> = {
    keep_exact: "保留精确数字",
    keep_with_public_attribution: "保留并使用公开信源表达",
    downgrade_to_qualitative: "降级为定性表达",
    move_to_info_boundary: "移入信息边界",
    delete: "删除"
  };
  return labels[decision] ?? decision;
}

function formatRuleDecision(decision: string) {
  const labels: Record<string, string> = {
    pass: "通过",
    rewrite_required: "需改写",
    manual_review: "人工审核",
    rejected: "打回"
  };
  return labels[decision] ?? decision;
}

function formatRuleLevel(level: string) {
  const labels: Record<string, string> = {
    block: "阻断",
    manual_review: "人工审核",
    rewrite: "需改写"
  };
  return labels[level] ?? level;
}

function formatInspectionDecision(decision: string) {
  const labels: Record<string, string> = {
    pass: "通过",
    rewrite_required: "需改写",
    manual_review: "人工审核",
    rejected: "打回"
  };
  return labels[decision] ?? decision;
}

function formatIssueSeverity(severity: string) {
  const labels: Record<string, string> = {
    low: "低",
    medium: "中",
    high: "高"
  };
  return labels[severity] ?? severity;
}

function issueSeverityClass(severity: string) {
  if (severity === "high") {
    return "bg-rose-100 text-rose-700";
  }
  if (severity === "medium") {
    return "bg-amber-100 text-amber-700";
  }
  return "bg-emerald-100 text-emerald-700";
}

function formatIssueType(type: string) {
  const labels: Record<string, string> = {
    taxonomy_error: "技术分类错误",
    unverified_product_status: "未核验产品状态",
    unsupported_data: "数据缺少来源",
    overclaim: "过度外推",
    source_boundary: "来源边界",
    style_quality: "文风质量",
    structure_repetition: "结构重复",
    hedging_overuse: "不确定表达过多",
    ai_like_expression: "AI 味表达"
  };
  return labels[type] ?? type;
}

function ruleLevelClass(level: string) {
  if (level === "block") {
    return "bg-rose-100 text-rose-700";
  }
  if (level === "manual_review") {
    return "bg-amber-100 text-amber-700";
  }
  return "bg-blue-100 text-blue-700";
}

function formatArticleMode(mode?: string) {
  const labels: Record<string, string> = {
    verified_news: "核验新闻",
    signal_observation: "线索观察",
    industry_analysis: "产业分析",
    tech_explainer: "技术解释",
    company_profile: "公司画像",
    sales_lead_brief: "销售线索简报"
  };
  return labels[mode ?? ""] ?? "线索观察";
}

function formatConfidence(level?: string) {
  const labels: Record<string, string> = {
    high: "高",
    medium: "中",
    low: "低"
  };
  return labels[level ?? ""] ?? "中";
}

function claimStatusLabel(status: string) {
  const labels: Record<string, string> = {
    supported_by_source_text: "来源文本支持",
    supported_but_requires_external_verification: "来源支持，需外部核验",
    unsupported_by_source_text: "来源文本不支持",
    not_a_factual_claim: "非事实陈述",
    blocked_as_overstated: "夸大表述",
    blocked_by_48h_rule: "48 小时规则阻断"
  };
  return labels[status] ?? status;
}

function claimStatusClass(status: string) {
  if (status === "supported_by_source_text" || status === "supported") {
    return "bg-emerald-100 text-emerald-700";
  }
  if (
    status === "supported_but_requires_external_verification" ||
    status === "partially_supported"
  ) {
    return "bg-amber-100 text-amber-700";
  }
  if (status === "blocked_by_48h_rule") {
    return "bg-orange-100 text-orange-700";
  }
  if (status === "not_a_factual_claim") {
    return "bg-slate-100 text-slate-600";
  }
  return "bg-rose-100 text-rose-700";
}

function findOutput(task: ArticleTask | null, agentId: string) {
  return task?.agentRuns.find((run) => run.agentId === agentId)?.output ?? "";
}
