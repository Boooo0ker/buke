"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function ModeSelectPage() {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const taskId = params.get("taskId");

    if (taskId) {
      window.location.replace(`/write?taskId=${taskId}`);
    }
  }, []);

  return (
    <main className="min-h-screen bg-panel text-slate-900">
      <header className="border-b border-line bg-ink px-6 py-6 text-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-2">
          <p className="text-sm text-blue-200">Xinshiye AI Desk</p>
          <h1 className="text-3xl font-semibold tracking-normal">
            芯师爷 AI 编辑部
          </h1>
          <p className="max-w-2xl text-sm leading-6 text-slate-300">
            先选择写作入口：已有素材直接进入写作台；需要系统联网找线索，进入选题池。
          </p>
        </div>
      </header>

      <section className="mx-auto grid max-w-6xl gap-5 px-5 py-8 md:grid-cols-4">
        <ModeCard
          href="/write"
          label="用户提供素材"
          title="素材写作台"
          description="适合你已经有新闻线索、采访纪要、公告原文、链接摘录或内部材料，需要直接生成文章。"
          buttonLabel="进入素材写作"
          tone="blue"
        />
        <ModeCard
          href="/topic-pool"
          label="网上寻找素材"
          title="选题池"
          description="适合还没有明确素材，需要先扫描近期半导体行业新闻，再筛选来源并导入写作流程。"
          buttonLabel="进入选题池"
          tone="emerald"
        />
        <ModeCard
          href="/settings"
          label="系统配置"
          title="设置"
          description="修改 LLM 供应商、接口地址、默认模型和各 Agent 使用的模型。"
          buttonLabel="进入设置"
          tone="slate"
        />
        <ModeCard
          href="/generation-summary"
          label="生产台账"
          title="生成记录"
          description="查看文章生成后的结构化总结，按类别、来源、可用性和评分复盘产出效果。"
          buttonLabel="查看生成记录"
          tone="slate"
        />
      </section>
    </main>
  );
}

function ModeCard({
  href,
  label,
  title,
  description,
  buttonLabel,
  tone
}: {
  href: string;
  label: string;
  title: string;
  description: string;
  buttonLabel: string;
  tone: "blue" | "emerald" | "slate";
}) {
  const toneClass =
    tone === "blue"
      ? "bg-blue-50 text-blue-700 border-blue-100"
      : tone === "emerald"
        ? "bg-emerald-50 text-emerald-700 border-emerald-100"
        : "bg-slate-100 text-slate-700 border-slate-200";
  const buttonClass =
    tone === "blue"
      ? "bg-signal hover:bg-blue-700"
      : tone === "emerald"
        ? "bg-emerald-600 hover:bg-emerald-500"
        : "bg-slate-900 hover:bg-slate-700";

  return (
    <article className="flex min-h-[280px] flex-col justify-between rounded border border-line bg-white p-6 shadow-soft">
      <div>
        <span className={`rounded border px-3 py-1 text-xs font-semibold ${toneClass}`}>
          {label}
        </span>
        <h2 className="mt-5 text-2xl font-semibold tracking-normal text-slate-900">
          {title}
        </h2>
        <p className="mt-3 text-sm leading-6 text-slate-600">{description}</p>
      </div>
      <Link
        href={href}
        className={`mt-8 inline-flex w-fit rounded px-4 py-3 text-sm font-semibold text-white transition ${buttonClass}`}
      >
        {buttonLabel}
      </Link>
    </article>
  );
}
