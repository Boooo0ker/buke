import { NextRequest, NextResponse } from "next/server";
import { collectAndEvaluateTopics } from "@/lib/agents/topicEvaluator";
import {
  completeScanSession,
  createScanSession,
  failScanSession,
  listScanSessions,
  saveTopicCandidates
} from "@/lib/repositories/topicPoolRepository";
import {
  createDefaultTopicScanConfig,
  defaultTopicCategories
} from "@/lib/topicPool/topicQueryPlan";
import type { TopicCategory } from "@/lib/types/topicPool";
import type { TimeRangePreset } from "@/lib/utils/dateParsing";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as {
    timeWindowHours?: number;
    timeRange?: TimeRangePreset;
    startTime?: string | null;
    endTime?: string | null;
    categories?: TopicCategory[];
    maxResultsPerCategory?: number;
  };

  const timeRange = normalizeTimeRange(body.timeRange);

  const config = createDefaultTopicScanConfig({
    timeWindowHours: normalizeWindow(body.timeWindowHours),
    timeRange,
    startTime: body.startTime ?? undefined,
    endTime: body.endTime ?? undefined,
    categories: body.categories?.length ? body.categories : defaultTopicCategories,
    maxResultsPerCategory: Math.min(
      10,
      Math.max(1, body.maxResultsPerCategory ?? 5)
    )
  });

  const sessionId = await createScanSession(config);

  try {
    const result = await collectAndEvaluateTopics({ scanSessionId: sessionId, config });
    await saveTopicCandidates(sessionId, result.candidates);
    await completeScanSession(sessionId, {
      queryPlan: result.queryPlan,
      totalRawResults: result.totalRawResults,
      deduplicatedTopicCount: result.candidates.length
    });

    return NextResponse.json({
      sessionId,
      topics: result.candidates,
      stats: {
        totalRawResults: result.totalRawResults,
        deduplicatedTopicCount: result.candidates.length
      },
      timeFilter: result.timeFilter
        ? {
            timeRange: result.timeFilter.timeRange,
            timeZone: result.timeFilter.timeZone,
            nowBeijing: result.timeFilter.nowBeijing,
            startTime: result.timeFilter.startTime,
            endTime: result.timeFilter.endTime,
            excludedCount: result.timeFilter.excludedCount
          }
        : null
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "选题池扫描失败";
    await failScanSession(sessionId, message);
    return NextResponse.json({ error: message, sessionId }, { status: 500 });
  }
}

export async function GET() {
  const sessions = await listScanSessions(20);
  return NextResponse.json({ sessions });
}

function normalizeWindow(value?: number): 24 | 48 | 72 | 168 | 720 {
  if (value === 24 || value === 48 || value === 72 || value === 168 || value === 720) {
    return value;
  }
  return 168;
}

function normalizeTimeRange(value?: string): TimeRangePreset | undefined {
  if (
    value === "24h" ||
    value === "48h" ||
    value === "7d" ||
    value === "30d" ||
    value === "custom"
  ) {
    return value;
  }
  return undefined;
}
