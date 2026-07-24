import { getRevisionThread } from "@/lib/repositories/revisionRepository";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ threadId: string }> }
) {
  const { threadId } = await params;
  const thread = await getRevisionThread(threadId);

  if (!thread) {
    return Response.json({ error: "修改对话不存在" }, { status: 404 });
  }

  return Response.json({ thread });
}
