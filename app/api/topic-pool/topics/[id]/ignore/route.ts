import { NextRequest, NextResponse } from "next/server";
import { markTopicIgnored } from "@/lib/repositories/topicPoolRepository";

export const runtime = "nodejs";

export async function PATCH(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  await markTopicIgnored(id);
  return NextResponse.json({ ok: true });
}
