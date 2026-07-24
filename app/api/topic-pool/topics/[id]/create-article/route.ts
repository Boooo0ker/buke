import { NextRequest, NextResponse } from "next/server";
import { createArticleTask } from "@/lib/workflows/articleWorkflow";
import { createTask } from "@/lib/repositories/editorialTaskRepository";
import {
  getTopicCandidateDetail,
  linkTopicToArticle
} from "@/lib/repositories/topicPoolRepository";
import { enrichSourceDocumentsWithWebText } from "@/lib/utils/sourceDocumentFetcher";
import type {
  FreshnessCheckConfig,
  SourceDocument,
} from "@/lib/types/article";

type ManualImportedSource = {
  id?: string;
  title?: string;
  publisher?: string;
  url?: string;
  publishedAt?: string;
  sourceTier?: "A_primary_official" | "B_authoritative_original";
  rawContent?: string;
};

export const runtime = "nodejs";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = (await request.json().catch(() => ({}))) as {
    selectedSourceIds?: string[];
    manualSources?: ManualImportedSource[];
    freshnessCheckConfig?: FreshnessCheckConfig;
    useHermesStyleMemory?: boolean;
  };

  const topic = await getTopicCandidateDetail(id);
  if (!topic) {
    return NextResponse.json({ error: "选题不存在" }, { status: 404 });
  }

  const selected = topic.sources.filter((source) =>
    body.selectedSourceIds?.length
      ? body.selectedSourceIds.includes(source.id)
      : source.canSupportArticleCreation
  );
  const manualSources = normalizeManualSources(body.manualSources);

  if (selected.length === 0 && manualSources.length === 0) {
    return NextResponse.json(
      { error: "请至少选择 1 个来源或线索，再导入素材进入写作流程。" },
      { status: 400 }
    );
  }

  const selectedSourceDocuments = selected.map(
    (source, index): SourceDocument => ({
      id: `topic-source-${index + 1}`,
      title: source.canSupportArticleCreation
        ? source.title
        : `[线索待核验] ${source.title}`,
      sourceType: mapSourceType(source.sourceType),
      publisher: source.publisher,
      publishedAt: source.publishedAt,
      url: source.url,
      content: buildSourceDocumentContent(source),
      externallyFetched: false,
      externalVerificationStatus: "not_performed",
      note: source.canSupportArticleCreation
        ? `来自选题池 ${topic.id} 的候选来源；仅保存来源文本，不代表外部人工核实。`
        : `来自选题池 ${topic.id} 的内部观察素材；可用于产业观察稿，正文不得暴露内部信源等级或写成官方确认。`
    })
  );
  const manualSourceDocuments = manualSources.map(
    (source, index): SourceDocument => ({
      id: `manual-topic-source-${index + 1}`,
      title: source.title,
      sourceType: source.sourceTier === "A_primary_official" ? "other" : "media_report",
      publisher: source.publisher || "手动添加来源",
      publishedAt: source.publishedAt || undefined,
      url: source.url || undefined,
      content: source.rawContent,
      externallyFetched: false,
      externalVerificationStatus: "not_performed",
      note: `编辑手动添加的 ${source.sourceTier === "A_primary_official" ? "A 官方/一手" : "B 权威原创"}资源；仅保存来源文本，不代表外部人工核实。`
    })
  );
  const sourceDocuments = await enrichSourceDocumentsWithWebText([
    ...selectedSourceDocuments,
    ...manualSourceDocuments
  ]);
  const rawMaterial = buildRawMaterialFromTopic(
    topic.headline,
    topic.eventSummary,
    buildRawMaterialSources(selected, manualSources, sourceDocuments)
  );

  const task = createArticleTask({
    rawMaterial,
    workflowMode: "minimax_verified_draft",
    generationMode: "formal",
    sourceDocuments,
    freshnessCheckConfig:
      body.freshnessCheckConfig ?? {
        enabled: true,
        windowHours: 48,
        enabledByUser: true
      },
    hermesStyleEnabled: body.useHermesStyleMemory === true,
    currentVersion: 0,
    revisionCount: 0
  });

  await createTask(task, task.sourceDocuments);
  await linkTopicToArticle(topic.id, task.id);

  return NextResponse.json({
    taskId: task.id,
    task,
    message: "已从选题导入素材，请在写作台确认来源后开始生成正式稿。"
  });
}

function buildRawMaterialSources(
  selectedSources: {
    title: string;
    publisher: string;
    rawContent: string;
    sourceTier: string;
    tierReason: string;
    canSupportArticleCreation: boolean;
  }[],
  manualSources: Required<ManualImportedSource>[],
  sourceDocuments: SourceDocument[]
) {
  return sourceDocuments.map((document, index) => {
    const selected = selectedSources[index];
    if (selected) {
      return {
        title: document.title || selected.title,
        publisher: document.publisher || selected.publisher,
        rawContent: document.content || selected.rawContent,
        sourceTier: selected.sourceTier,
        tierReason: selected.tierReason,
        canSupportArticleCreation: selected.canSupportArticleCreation
      };
    }

    const manual = manualSources[index - selectedSources.length];
    const sourceTier = manual?.sourceTier ?? "B_authoritative_original";
    return {
      title: document.title || manual?.title || "手动添加来源",
      publisher: document.publisher || manual?.publisher || "手动添加来源",
      rawContent: document.content || manual?.rawContent || "",
      sourceTier,
      tierReason:
        sourceTier === "A_primary_official"
          ? "编辑手动标记为 A 官方/一手资源，仍需发布前人工确认。"
          : "编辑手动标记为 B 权威原创资源，关键商业事实仍建议回溯一手来源。",
      canSupportArticleCreation: true
    };
  });
}

function buildRawMaterialFromTopic(
  headline: string,
  summary: string,
  sources: {
    title: string;
    publisher: string;
    rawContent: string;
    sourceTier: string;
    tierReason: string;
    canSupportArticleCreation: boolean;
  }[]
) {
  return [
    `选题标题：${headline}`,
    `事件摘要：${summary}`,
    "写作模式：选题池产业观察稿。即使来源存在内部风险等级，也不要把信源等级、线索标签或文章工坊内部判断写给读者；正文使用“公开资料显示”“相关报道提及”“从现有信息看”等媒体化表达，不写成官方确认或已坐实事实。",
    "交付要求：先写成读者能看懂的完整文章；缺失的原始公告、发布时间、企业确认、数据口径和外部来源放入发布前核验清单。",
    "来源材料：",
    ...sources.map(
      (source, index) =>
        [
          `【来源 ${index + 1}】${source.publisher} - ${source.title}`,
          `信源等级：${source.sourceTier}`,
          source.canSupportArticleCreation
            ? "使用提示：可作为候选核验材料，仍需编辑确认。"
            : `内部提示：该材料需避免写成官方确认或已坐实事实；正文不要暴露信源等级。${source.tierReason}`,
          source.rawContent
        ].join("\n")
    )
  ].join("\n\n");
}

function buildSourceDocumentContent(source: {
  rawContent: string;
  sourceTier: string;
  tierReason: string;
  canSupportArticleCreation: boolean;
}) {
  if (source.canSupportArticleCreation) {
    return source.rawContent;
  }

  return [
    "【内部提示】该材料可作为产业观察稿素材，但不得在正文暴露内部信源等级，也不得写成官方确认或已坐实事实。",
    `【内部评估】${source.tierReason}`,
    "",
    source.rawContent
  ].join("\n");
}

function normalizeManualSources(value: unknown): Required<ManualImportedSource>[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .slice(0, 5)
    .map((source) => {
      if (!source || typeof source !== "object") {
        return null;
      }
      const item = source as ManualImportedSource;
      const title = sanitizeText(item.title, 200);
      const rawContent = sanitizeText(item.rawContent, 50_000);
      if (!title || !rawContent) {
        return null;
      }
      const sourceTier =
        item.sourceTier === "A_primary_official"
          ? "A_primary_official"
          : "B_authoritative_original";
      return {
        id: sanitizeText(item.id, 120) || `manual-${Date.now()}`,
        title,
        publisher: sanitizeText(item.publisher, 120),
        url: sanitizeText(item.url, 500),
        publishedAt: sanitizeText(item.publishedAt, 80),
        sourceTier,
        rawContent
      };
    })
    .filter((source): source is Required<ManualImportedSource> => Boolean(source));
}

function sanitizeText(value: unknown, maxLength: number): string {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function mapSourceType(value: string): SourceDocument["sourceType"] {
  if (
    value === "company_announcement" ||
    value === "financial_report" ||
    value === "interview_transcript" ||
    value === "user_material" ||
    value === "other"
  ) {
    return value;
  }
  if (value === "mainstream_media" || value === "professional_media") {
    return "media_report";
  }
  return "other";
}
