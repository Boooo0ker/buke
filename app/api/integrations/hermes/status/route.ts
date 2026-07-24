import { checkHermesConnection } from "@/lib/hermes/hermesClient";

export const runtime = "nodejs";

export async function GET() {
  const status = await checkHermesConnection();
  return Response.json(status);
}
