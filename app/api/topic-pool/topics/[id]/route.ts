import { NextRequest, NextResponse } from "next/server";
import {
  deleteTopicCandidate,
  getTopicCandidateDetail
} from "@/lib/repositories/topicPoolRepository";

export const runtime = "nodejs";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const topic = await getTopicCandidateDetail(id);

  if (!topic) {
    return NextResponse.json({ error: "选题不存在" }, { status: 404 });
  }

  return NextResponse.json({ topic });
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  await deleteTopicCandidate(id);
  return NextResponse.json({ ok: true });
}
