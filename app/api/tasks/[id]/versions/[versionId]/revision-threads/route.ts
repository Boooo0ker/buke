import { createRevisionThread } from "@/lib/repositories/revisionRepository";

export const runtime = "nodejs";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string; versionId: string }> }
) {
  const { id, versionId } = await params;
  const thread = await createRevisionThread(id, versionId);

  return Response.json({ threadId: thread.id, thread });
}
