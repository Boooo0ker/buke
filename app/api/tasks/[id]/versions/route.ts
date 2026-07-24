import { listVersionsForTask } from "@/lib/repositories/articleVersionRepository";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const versions = await listVersionsForTask(id);

  return Response.json({ versions });
}
