import { retrieveStyleContext } from "@/lib/hermes/hermesClient";
import { prisma } from "@/lib/db/prisma";
import type { HermesStyleContextRequest } from "@/lib/hermes/types";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = (await request.json().catch(() => null)) as
    | Partial<HermesStyleContextRequest>
    | null;

  const context = await retrieveStyleContext({
    taskId: id,
    articleType: body?.articleType ?? "deep_article",
    topic: body?.topic ?? "半导体行业文章",
    selectedAngle: body?.selectedAngle,
    styleTags: Array.isArray(body?.styleTags) ? body.styleTags : [],
    purpose: body?.purpose ?? "writer_generation"
  });

  await prisma.editorialTask.update({
    where: { id },
    data: {
      hermesStyleEnabled: true,
      hermesLastContextJson: JSON.stringify(context),
      hermesLastRetrievedAt: new Date(context.retrievedAt)
    }
  });

  return Response.json({ context });
}
