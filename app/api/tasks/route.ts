import { listTasks } from "@/lib/repositories/editorialTaskRepository";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const limit = Number(url.searchParams.get("limit") ?? 20);
  const status = url.searchParams.get("status") ?? undefined;
  const workflowMode = url.searchParams.get("workflowMode") ?? undefined;
  const includeArchived = url.searchParams.get("includeArchived") === "true";

  const tasks = await listTasks({
    limit: Number.isFinite(limit) ? Math.min(Math.max(limit, 1), 100) : 20,
    status,
    workflowMode,
    includeArchived
  });

  return Response.json({ tasks });
}
