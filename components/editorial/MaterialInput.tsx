import type {
  FreshnessCheckConfig,
  SourceDocument,
  SourceDocumentType
} from "@/lib/types/article";
import Link from "next/link";
import type { ReactNode } from "react";

type MaterialInputProps = {
  material: string;
  sourceDocuments: SourceDocument[];
  freshnessCheckConfig: FreshnessCheckConfig;
  isRunning: boolean;
  errorMessage: string;
  openedTaskId: string | null;
  onMaterialChange: (value: string) => void;
  onSourceDocumentsChange: (value: SourceDocument[]) => void;
  onFreshnessCheckConfigChange: (value: FreshnessCheckConfig) => void;
  onRun: () => void;
  onClear: () => void;
  onRerun: () => void;
  onNewArticle: () => void;
  runButtonLabel?: string;
  rerunHint?: string;
  historySlot?: ReactNode;
};

export function MaterialInput({
  material,
  sourceDocuments,
  freshnessCheckConfig,
  isRunning,
  errorMessage,
  openedTaskId,
  onMaterialChange,
  onSourceDocumentsChange,
  onFreshnessCheckConfigChange,
  onRun,
  onClear,
  onRerun,
  onNewArticle,
  runButtonLabel = "创建正式稿",
  rerunHint,
  historySlot
}: MaterialInputProps) {
  return (
    <aside className="flex min-h-screen flex-col bg-ink px-6 py-7 text-white">
      <div>
        <p className="text-sm text-blue-200">Xinshiye AI Desk</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-normal">
          芯师爷 AI 编辑部
        </h1>
      </div>

      <button
        type="button"
        onClick={onNewArticle}
        disabled={isRunning}
        className="mt-4 rounded border border-emerald-300/30 bg-emerald-300/10 px-4 py-2 text-sm font-semibold text-emerald-100 transition hover:bg-emerald-300/20 disabled:cursor-not-allowed disabled:opacity-50"
      >
        + 创建新文章
      </button>
      <nav className="mt-3 grid grid-cols-2 gap-2 text-xs">
        <Link
          href="/topic-pool"
          className="rounded border border-blue-200/20 bg-blue-300/10 px-3 py-2 text-center font-semibold text-blue-100 transition hover:bg-blue-300/20"
        >
          选题池
        </Link>
        <Link
          href="/write"
          className="rounded border border-blue-200/20 bg-blue-300/10 px-3 py-2 text-center font-semibold text-blue-100 transition hover:bg-blue-300/20"
        >
          素材写作
        </Link>
        <Link
          href="/"
          className="rounded border border-white/10 bg-white/5 px-3 py-2 text-center font-semibold text-slate-200 transition hover:bg-white/10"
        >
          模式选择
        </Link>
        <span className="rounded border border-white/10 bg-white/5 px-3 py-2 text-center text-slate-400">
          调性记忆
        </span>
      </nav>

      {historySlot}

      <section className="mt-10 flex flex-1 flex-col">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">用户素材写作区</h2>
          <span className="rounded bg-emerald-500/20 px-2 py-1 text-xs text-emerald-100">
            交付阶段
          </span>
        </div>

        {openedTaskId && (
          <div className="mt-3 rounded border border-amber-300/30 bg-amber-300/10 p-3 text-xs leading-5 text-amber-100">
            <strong>你当前正在编辑已有文章。</strong>
            点击&ldquo;重新运行当前文章&rdquo;将生成该文章的新版本。如果粘贴的是新的新闻素材或新的选题，请点击&ldquo;+ 创建新文章&rdquo;。
          </div>
        )}

        <textarea
          value={material}
          onChange={(event) => onMaterialChange(event.target.value)}
          className="mt-4 min-h-[420px] flex-1 resize-none rounded border border-white/10 bg-white/[0.08] p-4 text-sm leading-6 text-slate-100 outline-none transition placeholder:text-slate-400 focus:border-blue-300 focus:bg-white/[0.12]"
        />

        <div className="mt-4 grid grid-cols-2 gap-3 text-xs text-slate-300">
          <div className="rounded border border-white/10 bg-white/5 p-3">
            素材字数
            <strong className="mt-1 block text-lg text-white">
              {material.length}
            </strong>
          </div>
          <div className="rounded border border-white/10 bg-white/5 p-3">
            工作流
            <strong className="mt-1 block text-lg text-white">
              真实交付
            </strong>
          </div>
        </div>

        <div className="mt-5 rounded border border-white/10 bg-white/5 p-3">
          <p className="text-xs font-semibold text-slate-200">交付工作流</p>
          <p className="mt-3 text-xs leading-5 text-slate-300">
            素材整理、总编策划、正式稿生成和来源文本核验均走真实 MiniMax；流量优化与裁判基于真实产出和核验结果进行交付判断。
          </p>
          <p className="mt-3 rounded border border-amber-200/30 bg-amber-300/10 p-3 text-xs leading-5 text-amber-100">
            当前仍不会自动访问外部链接；数据官核对的是你提供的来源正文。进入发布前，编辑需要完成外部公告、网页或采访原文确认。
          </p>
        </div>

        <div className="mt-5 rounded border border-white/10 bg-white/5 p-3">
          <p className="text-xs font-semibold text-slate-200">核验来源材料</p>
          <p className="mt-2 text-xs leading-5 text-slate-300">
            数据官只核对你提供的原文内容。填写链接不会自动访问网页，后续接入外部抓取后才支持自动核验。
          </p>
          <button
            type="button"
            onClick={() => onSourceDocumentsChange([createSourceFromMaterial(material)])}
            className="mt-3 rounded bg-white/10 px-3 py-2 text-xs font-semibold text-blue-100 transition hover:bg-white/15"
          >
            使用当前素材作为核验来源
          </button>
          <button
            type="button"
            onClick={() =>
              onSourceDocumentsChange([
                ...sourceDocuments,
                createEmptySource(sourceDocuments.length)
              ].slice(0, 3))
            }
            disabled={sourceDocuments.length >= 3}
            className="ml-2 mt-3 rounded bg-white/10 px-3 py-2 text-xs font-semibold text-blue-100 transition hover:bg-white/15 disabled:opacity-50"
          >
            新增来源
          </button>
          <div className="mt-3 space-y-3">
            {sourceDocuments.map((source, index) => (
              <SourceDocumentCard
                key={source.id}
                source={source}
                onChange={(next) =>
                  onSourceDocumentsChange(
                    sourceDocuments.map((item, itemIndex) =>
                      itemIndex === index ? next : item
                    )
                  )
                }
              />
            ))}
          </div>
        </div>

        <label className="mt-5 flex gap-3 rounded border border-white/10 bg-white/5 p-3 text-sm text-slate-100">
          <input
            type="checkbox"
            checked={freshnessCheckConfig.enabled}
            onChange={(event) =>
              onFreshnessCheckConfigChange({
                enabled: event.target.checked,
                windowHours: 48,
                enabledByUser: event.target.checked
              })
            }
            className="mt-1"
          />
          <span>
            <strong className="block">启用 48 小时核心时效核验</strong>
            <span className="mt-1 block text-xs leading-5 text-slate-300">
              适用于快讯、热点追踪和强时效内容。勾选后，超过 48
              小时的来源数据不得作为最新核心数据直接使用。
            </span>
          </span>
        </label>

        {errorMessage && (
          <p className="mt-3 rounded border border-rose-300/30 bg-rose-500/15 p-3 text-sm text-rose-100">
            {errorMessage}
          </p>
        )}

        <div className="mt-5 grid gap-3">
          <button
            type="button"
            onClick={onRun}
            disabled={isRunning}
            className="rounded bg-signal px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-55"
          >
            {runButtonLabel}
          </button>
          {rerunHint && (
            <p className="rounded border border-blue-200/20 bg-blue-300/10 p-3 text-xs leading-5 text-blue-100">
              {rerunHint}
            </p>
          )}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={onClear}
              disabled={isRunning}
              className="rounded border border-white/10 bg-white/10 px-4 py-3 text-sm font-semibold text-white transition hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-55"
            >
              清空素材
            </button>
            <button
              type="button"
              onClick={onRerun}
              disabled={isRunning}
              className="rounded border border-blue-300/30 bg-blue-300/10 px-4 py-3 text-sm font-semibold text-blue-100 transition hover:bg-blue-300/15 disabled:cursor-not-allowed disabled:opacity-55"
            >
              重新运行
            </button>
          </div>
        </div>
      </section>
    </aside>
  );
}

function SourceDocumentCard({
  source,
  onChange
}: {
  source: SourceDocument;
  onChange: (value: SourceDocument) => void;
}) {
  return (
    <div className="rounded border border-white/10 bg-white/[0.06] p-3">
      <input
        value={source.title}
        onChange={(event) => onChange({ ...source, title: event.target.value })}
        placeholder="来源标题"
        className="w-full rounded border border-white/10 bg-white/10 px-3 py-2 text-xs text-white outline-none"
      />
      <div className="mt-2 grid grid-cols-2 gap-2">
        <select
          value={source.sourceType}
          onChange={(event) =>
            onChange({
              ...source,
              sourceType: event.target.value as SourceDocumentType
            })
          }
          className="rounded border border-white/10 bg-ink px-3 py-2 text-xs text-white"
        >
          <option value="company_announcement">企业公告</option>
          <option value="media_report">媒体报道</option>
          <option value="financial_report">财报</option>
          <option value="interview_transcript">采访原文</option>
          <option value="user_material">用户素材</option>
          <option value="other">其他</option>
        </select>
        <input
          value={source.publisher}
          onChange={(event) =>
            onChange({ ...source, publisher: event.target.value })
          }
          placeholder="发布主体"
          className="rounded border border-white/10 bg-white/10 px-3 py-2 text-xs text-white outline-none"
        />
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <input
          value={source.publishedAt ?? ""}
          onChange={(event) =>
            onChange({ ...source, publishedAt: event.target.value })
          }
          placeholder="发布时间"
          className="rounded border border-white/10 bg-white/10 px-3 py-2 text-xs text-white outline-none"
        />
        <input
          value={source.url ?? ""}
          onChange={(event) => onChange({ ...source, url: event.target.value })}
          placeholder="原始链接（可选）"
          className="rounded border border-white/10 bg-white/10 px-3 py-2 text-xs text-white outline-none"
        />
      </div>
      <select
        value={source.materialTrustLevel ?? "raw_lead"}
        onChange={(event) =>
          onChange({
            ...source,
            materialTrustLevel: event.target.value as SourceDocument["materialTrustLevel"]
          })
        }
        className="mt-2 w-full rounded border border-white/10 bg-ink px-3 py-2 text-xs text-white"
      >
        <option value="raw_lead">普通线索，需全面核验</option>
        <option value="user_verified">已人工核验，可作为 B 级来源</option>
        <option value="primary_excerpt">一手来源摘录，可作为 A/B 级来源</option>
        <option value="reference_only">仅供参考，不得进入正文事实</option>
      </select>
      <p className="mt-1 text-xs text-slate-400">当前仅记录链接，暂不自动访问。</p>
      <textarea
        value={source.content}
        onChange={(event) => onChange({ ...source, content: event.target.value })}
        placeholder="来源正文文本"
        className="mt-2 min-h-24 w-full resize-y rounded border border-white/10 bg-white/10 px-3 py-2 text-xs leading-5 text-white outline-none"
      />
      <input
        value={source.note}
        onChange={(event) => onChange({ ...source, note: event.target.value })}
        placeholder="备注"
        className="mt-2 w-full rounded border border-white/10 bg-white/10 px-3 py-2 text-xs text-white outline-none"
      />
    </div>
  );
}

function createSourceFromMaterial(material: string): SourceDocument {
  return {
    id: "source-material",
    title: "用户输入素材",
    sourceType: "user_material",
    publisher: "用户提供",
    content: material,
    externallyFetched: false,
    externalVerificationStatus: "not_performed",
    materialTrustLevel: "raw_lead",
    note: "当前仅进行来源文本对照，不代表外部事实已核实"
  };
}

function createEmptySource(index: number): SourceDocument {
  return {
    id: `source-${index + 1}`,
    title: "",
    sourceType: "user_material",
    publisher: "",
    content: "",
    externallyFetched: false,
    externalVerificationStatus: "not_performed",
    materialTrustLevel: "raw_lead",
    note: ""
  };
}
