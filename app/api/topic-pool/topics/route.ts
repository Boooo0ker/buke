import { NextRequest, NextResponse } from "next/server";
import {
  clearTopicCandidates,
  listTopicCandidates
} from "@/lib/repositories/topicPoolRepository";
import type { TopicSortBy } from "@/lib/types/topicPool";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const topics = await listTopicCandidates(buildFilters(params));

  return NextResponse.json({ topics });
}

export async function DELETE(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const deletedCount = await clearTopicCandidates(buildFilters(params));

  return NextResponse.json({ ok: true, deletedCount });
}

function buildFilters(params: URLSearchParams) {
  return {
    category: params.get("category") ?? undefined,
    sourceTier: params.get("sourceTier") ?? undefined,
    minScore: params.get("minScore")
      ? Number(params.get("minScore"))
      : undefined,
    sortBy: (params.get("sortBy") as TopicSortBy | null) ?? "score",
    status: params.get("status") ?? undefined,
    timeWindowHours: normalizeWindow(params.get("timeWindowHours")),
    limit: params.get("limit") ? Number(params.get("limit")) : 50
  };
}

function normalizeWindow(value: string | null): 24 | 48 | 72 | 168 | 720 | undefined {
  const parsed = Number(value);
  if (parsed === 24 || parsed === 48 || parsed === 72 || parsed === 168 || parsed === 720) {
    return parsed;
  }
  return undefined;
}
