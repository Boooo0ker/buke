import { getTaskDetail } from "@/lib/repositories/editorialTaskRepository";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const detail = await getTaskDetail(id);

  if (!detail) {
    return Response.json({ error: "任务不存在" }, { status: 404 });
  }

  return Response.json(detail);
}
