import { archiveTask } from "@/lib/repositories/editorialTaskRepository";

export const runtime = "nodejs";

export async function PATCH(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  await archiveTask(id);

  return Response.json({ ok: true });
}
