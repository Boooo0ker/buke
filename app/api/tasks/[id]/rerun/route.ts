import {
  createArticleTask,
  runArticleWorkflow
} from "@/lib/workflows/articleWorkflow";
import { getTaskDetail } from "@/lib/repositories/editorialTaskRepository";
import { enrichSourceDocumentsWithWebText } from "@/lib/utils/sourceDocumentFetcher";
import type {
  FreshnessCheckConfig,
  GenerationMode,
  PassMode,
  SourceDocument,
  WorkflowMode,
  WorkflowStreamEvent
} from "@/lib/types/article";

type RerunRequestBody = {
  rawMaterial?: unknown;
  passMode?: unknown;
  workflowMode?: unknown;
  articleLengthLimit?: unknown;
  sourceDocuments?: unknown;
  freshnessCheckConfig?: unknown;
  hermesStyleEnabled?: unknown;
};

const encoder = new TextEncoder();

export const runtime = "nodejs";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const detail = await getTaskDetail(id);

  if (!detail) {
    return Response.json({ error: "任务不存在" }, { status: 404 });
  }

  const body = (await request.json().catch(() => null)) as RerunRequestBody | null;
  const rawMaterial =
    typeof body?.rawMaterial === "string" && body.rawMaterial.trim()
      ? body.rawMaterial.trim()
      : detail.task.rawMaterial;
  const workflowMode = normalizeWorkflowMode();
  const passMode = normalizePassMode(body?.passMode);
  const articleLengthLimit = normalizeArticleLengthLimit(
    body?.articleLengthLimit,
    detail.task.articleLengthLimit
  );
  const sourceDocuments = await enrichSourceDocumentsWithWebText(
    normalizeSourceDocuments(body?.sourceDocuments) ?? detail.sourceDocuments
  );
  const freshnessCheckConfig = normalizeFreshnessCheckConfig(
    body?.freshnessCheckConfig,
    detail.task.freshnessCheckConfig
  );
  const hermesStyleEnabled =
    body?.hermesStyleEnabled === true || detail.task.hermesStyleEnabled;

  if (!rawMaterial) {
    return Response.json({ error: "rawMaterial 不能为空" }, { status: 400 });
  }

  const stream = new ReadableStream({
    async start(controller) {
      try {
        for await (const event of runArticleWorkflow({
          taskId: id,
          createdAt: detail.task.createdAt,
          rawMaterial,
          passMode,
          workflowMode,
          generationMode: "formal",
          articleLengthLimit,
          sourceDocuments,
          freshnessCheckConfig,
          hermesStyleEnabled,
          revisionCount: detail.task.revisionCount,
          currentVersion: detail.task.currentVersion
        })) {
          controller.enqueue(encoder.encode(formatEvent(event)));
        }
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "工作流执行失败";
        const failedTask = {
          ...createArticleTask({
            taskId: id,
            createdAt: detail.task.createdAt,
            rawMaterial,
            revisionCount: detail.task.revisionCount,
            currentVersion: detail.task.currentVersion,
            workflowMode,
            generationMode: "formal" as GenerationMode,
            articleLengthLimit,
            sourceDocuments,
            freshnessCheckConfig,
            hermesStyleEnabled
          }),
          status: "failed" as const,
          updatedAt: new Date().toISOString()
        };
        controller.enqueue(
          encoder.encode(
            formatEvent({
              event: "workflow_failed",
              task: failedTask,
              message
            })
          )
        );
      } finally {
        controller.close();
      }
    }
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive"
    }
  });
}

function normalizePassMode(value: unknown): PassMode {
  return value === "fail" ? "fail" : "success";
}

function normalizeWorkflowMode(): WorkflowMode {
  return "minimax_verified_draft";
}

function normalizeArticleLengthLimit(
  value: unknown,
  fallback?: number
): number | undefined {
  if (value === null || value === "") {
    return undefined;
  }

  if (typeof value === "undefined") {
    return fallback;
  }

  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    return undefined;
  }

  return Math.round(value);
}

function normalizeSourceDocuments(value: unknown): SourceDocument[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }

  return value.slice(0, 8).map((item, index) => {
    const record = typeof item === "object" && item !== null ? item : {};
    const source = record as Record<string, unknown>;
    return {
      id: typeof source.id === "string" ? source.id : `source-${index + 1}`,
      title: typeof source.title === "string" ? source.title : "未命名来源",
      sourceType:
        source.sourceType === "company_announcement" ||
        source.sourceType === "media_report" ||
        source.sourceType === "financial_report" ||
        source.sourceType === "interview_transcript" ||
        source.sourceType === "user_material" ||
        source.sourceType === "other"
          ? source.sourceType
          : "user_material",
      publisher:
        typeof source.publisher === "string" ? source.publisher : "用户提供",
      publishedAt:
        typeof source.publishedAt === "string" ? source.publishedAt : undefined,
      url: typeof source.url === "string" ? source.url : undefined,
      content: typeof source.content === "string" ? source.content : "",
      externallyFetched: false,
      externalVerificationStatus: "not_performed",
      materialTrustLevel:
        source.materialTrustLevel === "reference_only" ||
        source.materialTrustLevel === "raw_lead" ||
        source.materialTrustLevel === "user_verified" ||
        source.materialTrustLevel === "primary_excerpt"
          ? source.materialTrustLevel
          : "raw_lead",
      note:
        typeof source.note === "string"
          ? source.note
          : "当前仅进行来源文本对照，不代表外部事实已核实"
    };
  });
}

function normalizeFreshnessCheckConfig(
  value: unknown,
  fallback: FreshnessCheckConfig
): FreshnessCheckConfig {
  if (typeof value !== "object" || value === null) {
    return fallback;
  }

  const record = value as Record<string, unknown>;
  const enabled = record.enabled === true && record.enabledByUser === true;

  return {
    enabled,
    windowHours: 48,
    enabledByUser: enabled,
    reason: typeof record.reason === "string" ? record.reason : undefined
  };
}

function formatEvent(event: WorkflowStreamEvent) {
  return `${JSON.stringify(event)}\n`;
}
